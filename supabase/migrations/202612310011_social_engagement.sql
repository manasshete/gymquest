begin;

-- Keep existing workout post key and API for older Android/web clients; expose an
-- opaque public post identifier rather than the owner's internal workout-log key.
alter table gq_social.workout_posts add column id uuid not null default gen_random_uuid();
alter table gq_social.workout_posts add constraint workout_posts_id_unique unique(id);
create index workout_posts_feed_order on gq_social.workout_posts(posted desc, id desc);

create table gq_social.workout_likes (
  post_id uuid references gq_social.workout_posts(id) on delete cascade,
  athlete uuid references gq_social.athletes(person) on delete cascade,
  created timestamptz not null default now(),
  primary key(post_id, athlete)
);
create table gq_social.workout_comments (
  id uuid primary key,
  post_id uuid not null references gq_social.workout_posts(id) on delete cascade,
  athlete uuid not null references gq_social.athletes(person) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created timestamptz not null default now()
);
create index workout_likes_actor on gq_social.workout_likes(athlete);
create index workout_comments_actor on gq_social.workout_comments(athlete);
create index workout_comments_thread on gq_social.workout_comments(post_id, created desc, id desc);
create index follows_athlete on gq_social.follows(athlete, follower);
alter table gq_social.workout_likes enable row level security;
alter table gq_social.workout_comments enable row level security;
revoke all on gq_social.workout_likes, gq_social.workout_comments from public, anon, authenticated;

-- Engagement is consent-based. Leaving a following relationship removes the
-- person's interactions with that athlete's posts. Hiding discovery also
-- removes outbound engagement, so a later opt-in cannot resurrect it.
create function gq_social.clear_unfollowed_engagement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from gq_social.workout_likes l using gq_social.workout_posts p
    where p.id = l.post_id and p.athlete = old.athlete and l.athlete = old.follower;
  delete from gq_social.workout_comments c using gq_social.workout_posts p
    where p.id = c.post_id and p.athlete = old.athlete and c.athlete = old.follower;
  return old;
end;
$$;
create trigger unfollow_clears_workout_engagement after delete on gq_social.follows
  for each row execute function gq_social.clear_unfollowed_engagement();

create function gq_social.clear_hidden_engagement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from gq_social.workout_likes where athlete = new.person;
  delete from gq_social.workout_comments where athlete = new.person;
  -- The legacy disable RPC already deletes inbound followers and posts; enforce
  -- this at the state transition too, including a future account-management RPC.
  delete from gq_social.follows where athlete = new.person;
  delete from gq_social.workout_posts where athlete = new.person;
  return new;
end;
$$;
create trigger hidden_athlete_clears_engagement after update of listed on gq_social.athletes
  for each row when (old.listed and not new.listed) execute function gq_social.clear_hidden_engagement();

-- A normal sync represents deletion with a null payload, not a row deletion.
-- Remove the publication and engagement when a logged workout is deleted.
create function gq_social.clear_deleted_workout_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from gq_social.workout_posts where athlete = new.user_id and entry_key = new.entry_key;
  return new;
end;
$$;
create trigger deleted_workout_clears_post after update of payload on public.gymquest_progress
  for each row when (new.entry_key like 'log:%' and (new.payload is null or
    jsonb_typeof(new.payload->'workout'->'name') is distinct from 'string' or
    jsonb_typeof(new.payload->'done') is distinct from 'array'))
  execute function gq_social.clear_deleted_workout_post();

-- Clean pre-existing invalid/tombstoned publications without modifying logs.
delete from gq_social.workout_posts p where not exists (
  select 1 from public.gymquest_progress w
  where w.user_id = p.athlete and w.entry_key = p.entry_key
    and jsonb_typeof(w.payload->'workout'->'name') = 'string'
    and jsonb_typeof(w.payload->'done') = 'array'
);

create function gq_social.check_workout_publication() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Serialize publication against deletion of the underlying workout log.
  perform 1 from public.gymquest_progress w where w.user_id = new.athlete and w.entry_key = new.entry_key
    and jsonb_typeof(w.payload->'workout'->'name') = 'string'
    and jsonb_typeof(w.payload->'done') = 'array' for share;
  if not found then raise exception 'Workout unavailable.'; end if;
  return new;
end;
$$;
create trigger published_workout_valid before insert on gq_social.workout_posts
  for each row execute function gq_social.check_workout_publication();

create function gq_social.can_see_workout_post(viewer uuid, wanted_post uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from gq_social.workout_posts p
    join gq_social.athletes a on a.person = p.athlete and a.listed
    join public.gymquest_progress w on w.user_id = p.athlete and w.entry_key = p.entry_key
    where p.id = wanted_post
      and (viewer = p.athlete or exists (select 1 from gq_social.follows f
        where f.follower = viewer and f.athlete = p.athlete))
      and jsonb_typeof(w.payload->'workout'->'name') = 'string'
      and jsonb_typeof(w.payload->'done') = 'array'
  );
$$;

-- Feed and comments are cursor-paged; only authenticated followers and post
-- owners can read opted-in summaries. Actors must enable discovery before
-- making their handle and interactions visible to other eligible readers.
create function public.gymquest_social_feed(
  op text default 'list', wanted_post uuid default null, profile_id uuid default null,
  wanted_comment uuid default null, comment_body text default null,
  before_at timestamptz default null, before_id uuid default null, page_size integer default 20
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner_id uuid;
  count_used integer;
  visible_profile jsonb;
  may_engage boolean;
  result jsonb;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if page_size is null or page_size not between 1 and 30 or
    (before_at is null) <> (before_id is null) then raise exception 'Invalid page.'; end if;
  if op is null then raise exception 'Action unavailable.'; end if;
  select coalesce((select listed from gq_social.athletes where person = me), false) into may_engage;

  if op = 'list' then
    if profile_id is not null then
      select jsonb_build_object('id',a.person,'handle',a.handle,'own',a.person = me,
        'following',exists(select 1 from gq_social.follows f where f.follower = me and f.athlete = a.person))
        into visible_profile from gq_social.athletes a where a.person = profile_id and a.listed;
      if visible_profile is null then raise exception 'Athlete unavailable.'; end if;
    end if;
    select coalesce(jsonb_agg(to_jsonb(item) order by item.posted desc,item.id desc), '[]'::jsonb)
      into result from (
      select p.id, a.person as athlete_id, a.handle, p.posted,
        left(w.payload->'workout'->>'name',32) as name,
        jsonb_array_length(w.payload->'done') as sets,
        p.athlete = me as own,
        case when p.athlete = me then p.entry_key end as own_key,
        (select count(*) from gq_social.workout_likes l where l.post_id = p.id) as likes,
        exists(select 1 from gq_social.workout_likes l where l.post_id = p.id and l.athlete = me) as liked,
        (select count(*) from gq_social.workout_comments c where c.post_id = p.id) as comments
      from gq_social.workout_posts p
      join gq_social.athletes a on a.person = p.athlete and a.listed
      join public.gymquest_progress w on w.user_id = p.athlete and w.entry_key = p.entry_key
      where (profile_id is null or p.athlete = profile_id)
        and (p.athlete = me or exists(select 1 from gq_social.follows f where f.follower=me and f.athlete=p.athlete))
        and jsonb_typeof(w.payload->'workout'->'name') = 'string'
        and jsonb_typeof(w.payload->'done') = 'array'
        and (before_at is null or (p.posted,p.id) < (before_at,before_id))
      order by p.posted desc,p.id desc limit page_size
    ) item;
    return jsonb_build_object('posts',result,'profile',visible_profile,'can_engage',may_engage);
  end if;

  -- Return a uniform unavailable error for nonexistent or nonvisible posts.
  if not gq_social.can_see_workout_post(me,wanted_post) then raise exception 'Workout post unavailable.'; end if;

  if op = 'comments' then
    select coalesce(jsonb_agg(to_jsonb(item) order by item.created desc,item.id desc),'[]'::jsonb)
      into result from (
      select c.id, a.handle, c.body, c.created, c.athlete = me as own,
        (c.athlete = me or p.athlete = me) as can_remove
      from gq_social.workout_comments c
      join gq_social.athletes a on a.person = c.athlete and a.listed
      join gq_social.workout_posts p on p.id = c.post_id
      where c.post_id = wanted_post and (before_at is null or (c.created,c.id)<(before_at,before_id))
      order by c.created desc,c.id desc limit page_size
    ) item;
    return jsonb_build_object('comments',result,'can_engage',may_engage);
  end if;

  if op not in ('like','unlike','comment','remove_comment') then raise exception 'Action unavailable.'; end if;
  if op in ('like','comment') and not may_engage then raise exception 'Enable athlete discovery before reacting or commenting.'; end if;
  if op = 'comment' and (wanted_comment is null or coalesce(char_length(btrim(comment_body)),0) not between 1 and 500) then
    raise exception 'Enter a comment of 1 to 500 characters.';
  end if;

  -- Hold actor/owner profile and relationship locks until commit, so disabling
  -- discovery/unfollowing cannot race with a new interaction. The cleanup
  -- triggers run after the transition and erase previous interactions.
  select p.athlete into owner_id from gq_social.workout_posts p where p.id = wanted_post;
  perform 1 from gq_social.athletes a where a.person in (me,owner_id) order by a.person for share;
  if not gq_social.can_see_workout_post(me,wanted_post) then raise exception 'Workout post unavailable.'; end if;
  perform 1 from gq_social.workout_posts p where p.id = wanted_post for share;
  if not found then raise exception 'Workout post unavailable.'; end if;
  if owner_id is distinct from me then
    perform 1 from gq_social.follows f where f.follower = me and f.athlete = owner_id for share;
    if not found then raise exception 'Workout post unavailable.'; end if;
  end if;
  if op in ('like','comment') and not exists(select 1 from gq_social.athletes a where a.person=me and a.listed) then
    raise exception 'Enable athlete discovery before reacting or commenting.';
  end if;

  -- Transactional limits per action, also applied to deletion and unlikes.
  insert into gq_social.action_windows as w(person,action,since,used)
    values(me,'workout_feed:'||op,now(),1)
    on conflict(person,action) do update set
      since = case when w.since <= now()-interval '1 minute' then now() else w.since end,
      used = case when w.since <= now()-interval '1 minute' then 1 else w.used+1 end
    returning used into count_used;
  if count_used > (case when op = 'comment' then 10 else 30 end) then
    raise exception 'Please wait a minute before trying again.';
  end if;

  if op = 'like' then
    insert into gq_social.workout_likes(post_id,athlete) values(wanted_post,me) on conflict do nothing;
  elsif op = 'unlike' then
    delete from gq_social.workout_likes l where l.post_id = wanted_post and l.athlete = me;
  elsif op = 'comment' then
    insert into gq_social.workout_comments(id,post_id,athlete,body)
      values(wanted_comment,wanted_post,me,btrim(comment_body)) on conflict(id) do nothing;
    if not exists (select 1 from gq_social.workout_comments c where c.id=wanted_comment
      and c.post_id=wanted_post and c.athlete=me and c.body=btrim(comment_body)) then
      raise exception 'Comment unavailable.';
    end if;
  elsif op = 'remove_comment' then
    delete from gq_social.workout_comments c where c.id = wanted_comment and c.post_id = wanted_post
      and (c.athlete = me or owner_id = me);
    if not found then raise exception 'Comment unavailable.'; end if;
  end if;
  return jsonb_build_object(
    'likes',(select count(*) from gq_social.workout_likes l where l.post_id = wanted_post),
    'liked',exists(select 1 from gq_social.workout_likes l where l.post_id=wanted_post and l.athlete=me),
    'comments',(select count(*) from gq_social.workout_comments c where c.post_id=wanted_post)
  );
end;
$$;

-- Connections are intentionally account-scoped, not published to strangers.
-- Followers who never opted into discovery remain anonymous; no private UUID,
-- real name, email or other profile detail is returned for them.
create function public.gymquest_athlete_connections(
  op text default 'list', direction text default 'following', after_handle text default '',
  target uuid default null, page_size integer default 20
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result jsonb;
  count_used integer;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if direction is null or direction not in ('following','followers') or
    page_size is null or page_size not between 1 and 30 or
    after_handle is null or length(after_handle)>20 then raise exception 'Invalid page.'; end if;
  if op = 'remove_follower' then
    if not exists(select 1 from gq_social.athletes a where a.person=target and a.listed) then
      raise exception 'Follower unavailable.';
    end if;
    insert into gq_social.action_windows as w(person,action,since,used)
      values(me,'remove_follower',now(),1)
      on conflict(person,action) do update set
        since = case when w.since <= now()-interval '1 minute' then now() else w.since end,
        used = case when w.since <= now()-interval '1 minute' then 1 else w.used+1 end
      returning used into count_used;
    if count_used > 30 then raise exception 'Please wait a minute before trying again.'; end if;
    delete from gq_social.follows f where f.athlete=me and f.follower=target;
    if not found then raise exception 'Follower unavailable.'; end if;
  elsif op is distinct from 'list' then raise exception 'Action unavailable.';
  end if;
  select coalesce(jsonb_agg(to_jsonb(item) order by item.handle),'[]'::jsonb) into result from (
    select a.person as id,a.handle,exists(select 1 from gq_social.follows f where f.follower=me and f.athlete=a.person) as following
    from gq_social.athletes a
    where a.listed and a.handle > after_handle and (
      (direction='following' and exists(select 1 from gq_social.follows f where f.follower=me and f.athlete=a.person))
      or (direction='followers' and exists(select 1 from gq_social.follows f where f.athlete=me and f.follower=a.person)))
    order by a.handle limit page_size
  ) item;
  return jsonb_build_object(
    'people',result,
    'following',(select count(*) from gq_social.follows f where f.follower=me),
    'followers',(select count(*) from gq_social.follows f where f.athlete=me)
  );
end;
$$;

revoke all on function gq_social.clear_unfollowed_engagement() from public, anon, authenticated;
revoke all on function gq_social.clear_hidden_engagement() from public, anon, authenticated;
revoke all on function gq_social.clear_deleted_workout_post() from public, anon, authenticated;
revoke all on function gq_social.check_workout_publication() from public, anon, authenticated;
revoke all on function gq_social.can_see_workout_post(uuid,uuid) from public, anon, authenticated;
revoke all on function public.gymquest_social_feed(text,uuid,uuid,uuid,text,timestamptz,uuid,integer) from public,anon,authenticated;
revoke all on function public.gymquest_athlete_connections(text,text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.gymquest_social_feed(text,uuid,uuid,uuid,text,timestamptz,uuid,integer) to authenticated;
grant execute on function public.gymquest_athlete_connections(text,text,text,uuid,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
