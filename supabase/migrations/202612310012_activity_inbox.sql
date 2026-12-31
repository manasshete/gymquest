begin;

-- Store only an account-scoped acknowledgement of an opaque event key. The
-- inbox itself is derived from still-visible live events: deleting a post,
-- comment, like, following relationship, or challenge removes the inbox item.
create table gq_social.activity_read (
  person uuid references auth.users(id) on delete cascade,
  event_id text check (event_id ~ '^[a-f0-9]{32}$'),
  seen_at timestamptz not null default now(),
  primary key(person,event_id)
);
alter table gq_social.activity_read enable row level security;
revoke all on gq_social.activity_read from public,anon,authenticated;
create index workout_likes_activity_order on gq_social.workout_likes(post_id,created desc);
create index follows_activity_order on gq_social.follows(athlete,created desc);

-- No raw log IDs, comments, habit names, scores, weights, emails, or actor
-- UUIDs are returned. Discovery-disabled followers are not identified in the
-- inbox; accepted friendship is necessary to identify a challenge sender.
-- Event identity includes the timestamp so a relike/refollow/rematch is a new
-- event, not an already-read event from an earlier interaction.
create function gq_social.activity_events(viewer uuid)
returns table(id text,kind text,occurred timestamptz,actor text,workout text,mode text,target integer)
language sql stable set search_path = '' as $$
  select md5('like:'||p.id::text||':'||l.athlete::text||':'||extract(epoch from l.created)::text),
    'like',l.created,'@'||a.handle,left(w.payload->'workout'->>'name',32),null::text,null::int
  from gq_social.workout_posts p
  join gq_social.athletes owner on owner.person=p.athlete and owner.listed
  join gq_social.workout_likes l on l.post_id=p.id
  join gq_social.athletes a on a.person=l.athlete and a.listed
  join gq_social.follows f on f.follower=l.athlete and f.athlete=p.athlete
  join public.gymquest_progress w on w.user_id=p.athlete and w.entry_key=p.entry_key
  where p.athlete=viewer and l.athlete<>viewer and l.created>=now()-interval '30 days'
    and jsonb_typeof(w.payload->'workout'->'name')='string' and jsonb_typeof(w.payload->'done')='array'
  union all
  select md5('comment:'||c.id::text||':'||extract(epoch from c.created)::text),
    'comment',c.created,'@'||a.handle,left(w.payload->'workout'->>'name',32),null::text,null::int
  from gq_social.workout_posts p
  join gq_social.athletes owner on owner.person=p.athlete and owner.listed
  join gq_social.workout_comments c on c.post_id=p.id
  join gq_social.athletes a on a.person=c.athlete and a.listed
  join gq_social.follows f on f.follower=c.athlete and f.athlete=p.athlete
  join public.gymquest_progress w on w.user_id=p.athlete and w.entry_key=p.entry_key
  where p.athlete=viewer and c.athlete<>viewer and c.created>=now()-interval '30 days'
    and jsonb_typeof(w.payload->'workout'->'name')='string' and jsonb_typeof(w.payload->'done')='array'
  union all
  select md5('follow:'||f.athlete::text||':'||f.follower::text||':'||extract(epoch from f.created)::text),
    'follow',f.created,'@'||a.handle,null::text,null::text,null::int
  from gq_social.follows f
  join gq_social.athletes owner on owner.person=f.athlete and owner.listed
  join gq_social.athletes a on a.person=f.follower and a.listed
  where f.athlete=viewer and f.follower<>viewer and f.created>=now()-interval '30 days'
  union all
  select md5('workout_challenge:'||c.room::text||':'||c.challenger::text||':'||c.opponent::text||':'||extract(epoch from c.invited)::text),
    'workout_challenge',c.invited,sender.name,null::text,c.mode,case when c.mode='goal' then c.target end
  from gq_social.workout_challenges c
  join gq_social.rooms r on r.id=c.room and r.title is null
  join gq_social.profiles sender on sender.id=c.challenger
  join gq_social.members m on m.room=c.room and m.person=viewer and m.accepted
  join gq_social.members other on other.room=c.room and other.person=c.challenger and other.accepted
  where c.opponent=viewer and c.challenger<>viewer and c.starts is null
    and c.invited>=now()-interval '7 days'
  union all
  select md5('habit_challenge:'||c.room::text||':'||c.challenger::text||':'||c.opponent::text||':'||extract(epoch from c.invited)::text),
    'habit_challenge',c.invited,sender.name,null::text,null::text,null::int
  from gq_social.habit_challenges c
  join gq_social.rooms r on r.id=c.room and r.title is null
  join gq_social.profiles sender on sender.id=c.challenger
  join gq_social.members m on m.room=c.room and m.person=viewer and m.accepted
  join gq_social.members other on other.room=c.room and other.person=c.challenger and other.accepted
  where c.opponent=viewer and c.challenger<>viewer and c.starts is null
    and c.invited>=now()-interval '7 days';
$$;

create function public.gymquest_activity_inbox(
  op text default 'list', wanted_event text default null, page_size integer default 30
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  events jsonb;
  result jsonb;
  unread_count integer;
  count_used integer;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if op is null or op not in ('list','read','read_all') or page_size is null or page_size not between 1 and 100 then
    raise exception 'Invalid inbox request.';
  end if;
  -- Bound the inbox to the newest 100 still-visible events in the last 30
  -- days. Challenge invites leave the inbox when accepted, declined, or expired.
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred desc,e.id desc),'[]'::jsonb)
    into events from (
      select * from gq_social.activity_events(me)
      order by occurred desc,id desc limit 100
    ) e;
  if op='read' and not exists(select 1 from jsonb_array_elements(events) item where item->>'id'=wanted_event) then
    raise exception 'Activity unavailable.';
  end if;
  if op in ('read','read_all') then
    -- Bound repetitive writes and expire old acknowledgements; the table stores
    -- no notification text or actor identifiers, even when the event disappears.
    insert into gq_social.action_windows as w(person,action,since,used)
      values(me,'inbox:'||op,now(),1)
      on conflict(person,action) do update set
        since = case when w.since<=now()-interval '1 minute' then now() else w.since end,
        used = case when w.since<=now()-interval '1 minute' then 1 else w.used+1 end
      returning used into count_used;
    if count_used>60 then raise exception 'Please wait a minute before trying again.'; end if;
    delete from gq_social.activity_read where person=me and seen_at<now()-interval '31 days';
    insert into gq_social.activity_read(person,event_id)
      select me,item->>'id' from jsonb_array_elements(events) item
      where op='read_all' or item->>'id'=wanted_event
      on conflict(person,event_id) do nothing;
  end if;
  select count(*)::int into unread_count from jsonb_array_elements(events) item
    where not exists(select 1 from gq_social.activity_read r where r.person=me and r.event_id=item->>'id');
  select coalesce(jsonb_agg(item || jsonb_build_object('read',exists(
      select 1 from gq_social.activity_read r where r.person=me and r.event_id=item->>'id'
    )) order by ord),'[]'::jsonb) into result
    from (select value as item,ord from jsonb_array_elements(events) with ordinality as x(value,ord)
      order by ord limit page_size) page;
  return jsonb_build_object('items',result,'unread',unread_count,'total',jsonb_array_length(events));
end;
$$;

revoke all on function gq_social.activity_events(uuid) from public,anon,authenticated;
revoke all on function public.gymquest_activity_inbox(text,text,integer) from public,anon,authenticated;
grant execute on function public.gymquest_activity_inbox(text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
