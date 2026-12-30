begin;

create table gq_social.athletes (
  person uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  listed boolean not null default true
);
create table gq_social.follows (
  follower uuid references auth.users(id) on delete cascade,
  athlete uuid references gq_social.athletes(person) on delete cascade,
  created timestamptz not null default now(),
  primary key (follower, athlete),
  check (follower <> athlete)
);
create table gq_social.workout_posts (
  athlete uuid references gq_social.athletes(person) on delete cascade,
  entry_key text not null,
  posted timestamptz not null default now(),
  primary key (athlete, entry_key),
  foreign key (athlete, entry_key) references public.gymquest_progress(user_id, entry_key) on delete cascade
);
revoke all on gq_social.athletes, gq_social.follows, gq_social.workout_posts from public, anon, authenticated;

create function public.gymquest_athletes(op text, query text default '', target uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  term text := coalesce(lower(btrim(query)), '');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if op = 'enable' then
    if term !~ '^[a-z0-9_]{3,20}$' or exists (
      select 1 from auth.users u where u.id = me and lower(split_part(u.email, '@', 1)) = term
    ) then raise exception 'Choose a different handle with 3 to 20 letters, numbers or underscores.'; end if;
    begin
      insert into gq_social.athletes(person, handle) values (me, term)
        on conflict (person) do update set handle = excluded.handle, listed = true;
    exception when unique_violation then
      raise exception 'That handle is already in use.';
    end;
  elsif op = 'disable' then
    update gq_social.athletes set listed = false where person = me;
    delete from gq_social.follows where athlete = me;
    delete from gq_social.workout_posts where athlete = me;
  elsif op = 'follow' then
    perform 1 from gq_social.athletes a where a.person = target and a.listed and a.person <> me for share;
    if not found then raise exception 'This athlete is unavailable.'; end if;
    insert into gq_social.follows(follower, athlete) values(me, target) on conflict do nothing;
  elsif op = 'unfollow' then
    delete from gq_social.follows where follower = me and athlete = target;
  elsif op = 'publish' then
    perform 1 from gq_social.athletes where person = me and listed for share;
    if not found then raise exception 'Enable athlete discovery before sharing workouts.'; end if;
    insert into gq_social.workout_posts(athlete, entry_key)
      select me, p.entry_key from public.gymquest_progress p
      where p.user_id = me and p.entry_key = term and p.entry_key like 'log:%'
        and jsonb_typeof(p.payload->'workout'->'name') = 'string'
        and jsonb_typeof(p.payload->'done') = 'array'
      on conflict do nothing;
    if not found and not exists (
      select 1 from gq_social.workout_posts where athlete = me and entry_key = term
    ) then raise exception 'Wait for this workout to finish syncing before sharing it.'; end if;
    return 'true'::jsonb;
  elsif op = 'unpublish' then
    delete from gq_social.workout_posts where athlete = me and entry_key = term;
    return 'true'::jsonb;
  elsif op is distinct from 'list' then
    raise exception 'Action unavailable.';
  end if;

  return jsonb_build_object(
    'handle', (select a.handle from gq_social.athletes a where a.person = me),
    'listed', coalesce((select a.listed from gq_social.athletes a where a.person = me), false),
    'athletes', coalesce((select jsonb_agg(to_jsonb(people)) from (
      select a.person as id, a.handle, f.follower is not null as following
      from gq_social.athletes a
      left join gq_social.follows f on f.athlete = a.person and f.follower = me
      where a.listed and a.person <> me and position(left(term, 20) in a.handle) > 0
      order by f.follower is null, a.handle limit 30
    ) people), '[]'::jsonb),
    'feed', coalesce((select jsonb_agg(to_jsonb(posts)) from (
      select a.handle, w.posted, left(p.payload->'workout'->>'name', 32) as name,
        jsonb_array_length(p.payload->'done') as sets,
        case when a.person = me then w.entry_key end as own_key
      from gq_social.workout_posts w
      join gq_social.athletes a on a.person = w.athlete and a.listed
      join public.gymquest_progress p on p.user_id = w.athlete and p.entry_key = w.entry_key
      where (w.athlete = me or exists (
        select 1 from gq_social.follows f where f.follower = me and f.athlete = w.athlete
      )) and jsonb_typeof(p.payload->'workout'->'name') = 'string'
        and jsonb_typeof(p.payload->'done') = 'array'
      order by w.posted desc limit 30
    ) posts), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.gymquest_athletes(text,text,uuid) from public, anon, authenticated;
grant execute on function public.gymquest_athletes(text,text,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
