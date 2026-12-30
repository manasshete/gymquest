begin;
-- A direct friendship owns one current challenge or its most recent result.
create table gq_social.habit_challenges (
  room uuid primary key references gq_social.rooms on delete cascade,
  challenger uuid not null references gq_social.profiles on delete cascade,
  opponent uuid not null references gq_social.profiles on delete cascade,
  invited timestamptz not null default now(),
  zone text not null,
  starts date,
  challenger_score integer not null default 0,
  opponent_score integer not null default 0,
  check (challenger <> opponent)
);
create index on gq_social.habit_challenges (challenger);
create index on gq_social.habit_challenges (opponent);
revoke all on gq_social.habit_challenges from public, anon, authenticated;

-- Only successful check-ins on existing habits qualify. Count each date once.
create function gq_social.habit_score(player uuid, first_day date, last_day date)
returns integer language sql stable set search_path = '' as $$
  select count(distinct split_part(d.entry_key, ':', 3))::integer
  from public.gymquest_progress d
  join public.gymquest_progress h on h.user_id = d.user_id
    and h.entry_key = 'focus:' || split_part(d.entry_key, ':', 2)
    and h.payload is not null
  where d.user_id = player and d.entry_key like 'focusday:%' and d.payload = 'true'::jsonb
    and split_part(d.entry_key, ':', 3) between first_day::text and last_day::text
$$;

-- Keep only aggregate scores in the social schema. Corrections during the challenge
-- update the score, and later edits to personal history leave the result intact.
create function gq_social.update_habit_score() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c gq_social.habit_challenges;
  today date;
begin
  for c in select * from gq_social.habit_challenges
    where (challenger = new.user_id or opponent = new.user_id)
      and (now() at time zone zone)::date between starts and starts + 6
    order by room for update
  loop
    today := (now() at time zone c.zone)::date;
    if c.challenger = new.user_id then
      update gq_social.habit_challenges set challenger_score = gq_social.habit_score(new.user_id, c.starts, today)
        where room = c.room;
    else
      update gq_social.habit_challenges set opponent_score = gq_social.habit_score(new.user_id, c.starts, today)
        where room = c.room;
    end if;
  end loop;
  return new;
end;
$$;
create trigger update_habit_score after insert or update of payload on public.gymquest_progress
  for each row when (new.entry_key like 'focusday:%' or new.entry_key like 'focus:%')
  execute function gq_social.update_habit_score();

create function public.gymquest_challenges(op text default 'list', room_id uuid default null,
  time_zone text default 'UTC') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  friend uuid;
  c gq_social.habit_challenges;
  today date;
  result jsonb;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if op <> 'list' then
    select other.person into friend from gq_social.rooms r
      join gq_social.members mine on mine.room = r.id and mine.person = me and mine.accepted
      join gq_social.members other on other.room = r.id and other.person <> me and other.accepted
      where r.id = room_id and r.title is null for update of r;
    if friend is null then raise exception 'Choose an accepted friend.'; end if;
    select * into c from gq_social.habit_challenges where room = room_id for update;
    if c.starts is null and c.invited < now() - interval '7 days' then
      delete from gq_social.habit_challenges where room = room_id;
      c := null;
    end if;
    if op = 'invite' then
      if c.room is not null and (c.starts is null or (now() at time zone c.zone)::date <= c.starts + 6) then
        raise exception 'You already have a challenge with this friend.';
      end if;
      if not exists (select 1 from pg_catalog.pg_timezone_names where name = time_zone) then
        raise exception 'Your time zone is unavailable.';
      end if;
      delete from gq_social.habit_challenges where room = room_id;
      insert into gq_social.habit_challenges(room,challenger,opponent,zone)
        values (room_id,me,friend,time_zone);
    elsif op = 'accept' and c.opponent = me and c.starts is null then
      today := (now() at time zone c.zone)::date;
      update gq_social.habit_challenges set starts = today,
        challenger_score = gq_social.habit_score(friend, today, today),
        opponent_score = gq_social.habit_score(me, today, today)
        where room = room_id;
    elsif op = 'cancel' and c.room is not null and c.starts is null then
      delete from gq_social.habit_challenges where room = room_id;
    elsif op = 'leave' and c.starts is not null and (now() at time zone c.zone)::date <= c.starts + 6 then
      delete from gq_social.habit_challenges where room = room_id;
    else
      raise exception 'This challenge is no longer available.';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'room', r.id, 'name', p.name,
    'state', case when h.room is null then 'available'
      when h.starts is null then case when h.challenger = me then 'sent' else 'invited' end
      when (now() at time zone h.zone)::date <= h.starts + 6 then 'active' else 'finished' end,
    'end', h.starts + 6, 'zone', h.zone,
    'mine', case when h.challenger = me then h.challenger_score else h.opponent_score end,
    'theirs', case when h.challenger = me then h.opponent_score else h.challenger_score end
  ) order by p.name, r.id), '[]') into result
  from gq_social.rooms r
  join gq_social.members mine on mine.room = r.id and mine.person = me and mine.accepted
  join gq_social.members other on other.room = r.id and other.person <> me and other.accepted
  join gq_social.profiles p on p.id = other.person
  left join gq_social.habit_challenges h on h.room = r.id
    and (h.starts is not null or h.invited >= now() - interval '7 days')
  where r.title is null;
  return result;
end;
$$;
revoke all on function gq_social.habit_score(uuid,date,date) from public, anon, authenticated;
revoke all on function gq_social.update_habit_score() from public, anon, authenticated;
revoke all on function public.gymquest_challenges(text,uuid,text) from public, anon, authenticated;
grant execute on function public.gymquest_challenges(text,uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
