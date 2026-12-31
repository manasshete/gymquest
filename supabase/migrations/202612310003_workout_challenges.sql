begin;
-- Workout challenges are independent of the existing private habit challenges.
-- One current challenge per accepted one-to-one friendship.
create table gq_social.workout_challenges (
 room uuid primary key references gq_social.rooms(id) on delete cascade,
 challenger uuid not null references gq_social.profiles(id) on delete cascade,
 opponent uuid not null references gq_social.profiles(id) on delete cascade,
 mode text not null check(mode in ('battle','goal')),
 target integer not null check(target in (4,6,8)),
 invited timestamptz not null default now(),
 starts timestamptz,
 zone text not null,
 challenger_count integer not null default 0,
 opponent_count integer not null default 0,
 check(challenger<>opponent)
);
alter table gq_social.workout_challenges enable row level security;
revoke all on gq_social.workout_challenges from public,anon,authenticated;
create index on gq_social.workout_challenges(challenger);
create index on gq_social.workout_challenges(opponent);

-- Count completed, synced workout logs, not habit check-ins, and exclude older
-- history imported after acceptance. A log is self-reported, not proof of exercise.
create function gq_social.workout_challenge_count(player uuid, started timestamptz, tz text)
returns integer language sql stable set search_path='' as $$
 select count(*)::integer from public.gymquest_progress
 where user_id=player and entry_key like 'log:%'
   and created_at>=started and created_at<started+interval '168 hours'
   and payload->>'day' between (started at time zone tz)::date::text
     and least((now() at time zone tz)::date, ((started+interval '168 hours') at time zone tz)::date)::text
   and jsonb_typeof(payload->'workout')='object'
   and case when jsonb_typeof(payload->'done')='array' then jsonb_array_length(payload->'done')>0 else false end
$$;

-- Keep the aggregate live during the competition and freeze the final result.
-- Lock challenge rows in a consistent order to serialize simultaneous updates.
create function gq_social.refresh_workout_challenge() returns trigger
language plpgsql security definer set search_path='' as $$
declare c gq_social.workout_challenges; player uuid;
begin
 player:=case when tg_op='DELETE' then old.user_id else new.user_id end;
 for c in select * from gq_social.workout_challenges
  where (challenger=player or opponent=player) and starts<=now()
   and now()<starts+interval '168 hours' order by room for update
 loop
  if c.challenger=player then
   update gq_social.workout_challenges
    set challenger_count=gq_social.workout_challenge_count(player,c.starts,c.zone) where room=c.room;
  else
   update gq_social.workout_challenges
    set opponent_count=gq_social.workout_challenge_count(player,c.starts,c.zone) where room=c.room;
  end if;
 end loop;
 return null;
end;
$$;
create trigger refresh_workout_challenge_write after insert or update on public.gymquest_progress
 for each row when (new.entry_key like 'log:%') execute function gq_social.refresh_workout_challenge();
create trigger refresh_workout_challenge_delete after delete on public.gymquest_progress
 for each row when (old.entry_key like 'log:%') execute function gq_social.refresh_workout_challenge();

create function public.gymquest_workout_challenges(op text default 'list', room_id uuid default null,
 challenge_mode text default 'battle', goal integer default 6, time_zone text default 'UTC')
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); friend uuid; c gq_social.workout_challenges; result jsonb;
begin
 if me is null then raise exception 'Sign in first.'; end if;
 if op is distinct from 'list' then
  select other.person into friend from gq_social.rooms r
   join gq_social.members mine on mine.room=r.id and mine.person=me and mine.accepted
   join gq_social.members other on other.room=r.id and other.person<>me and other.accepted
   where r.id=room_id and r.title is null and gq_social.friends(me,other.person) for update of r;
  if friend is null then raise exception 'Choose an accepted friend.'; end if;
  select * into c from gq_social.workout_challenges where room=room_id for update;
  if c.starts is null and c.invited<now()-interval '7 days' then
   delete from gq_social.workout_challenges where room=room_id; c:=null;
  end if;
  if op='invite' then
   if challenge_mode is null or challenge_mode not in ('battle','goal') or goal is null or goal not in (4,6,8)
    or not exists(select 1 from pg_catalog.pg_timezone_names where name=time_zone)
    then raise exception 'Choose a valid challenge.'; end if;
   if c.room is not null and (c.starts is null or now()<c.starts+interval '168 hours') then
    raise exception 'You already have a challenge with this friend.'; end if;
   delete from gq_social.workout_challenges where room=room_id;
   insert into gq_social.workout_challenges(room,challenger,opponent,mode,target,zone)
    values(room_id,me,friend,challenge_mode,goal,time_zone);
  elsif op='accept' and c.opponent=me and c.starts is null then
   update gq_social.workout_challenges set starts=now(),challenger_count=0,opponent_count=0 where room=room_id;
  elsif op='cancel' and c.room is not null and c.starts is null then
   delete from gq_social.workout_challenges where room=room_id;
  elsif op='leave' and c.starts is not null and now()<c.starts+interval '168 hours' then
   delete from gq_social.workout_challenges where room=room_id;
  else raise exception 'This challenge is no longer available.';
  end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'room',r.id,'name',p.name,
  'state',case when h.room is null then 'available'
   when h.starts is null then case when h.challenger=me then 'sent' else 'invited' end
   when now()<h.starts+interval '168 hours' then 'active' else 'finished' end,
  'mode',h.mode,'target',h.target,'end',h.starts+interval '168 hours',
  'mine',case when h.starts is not null then case when h.challenger=me then h.challenger_count else h.opponent_count end end,
  'theirs',case when h.starts is not null then case when h.challenger=me then h.opponent_count else h.challenger_count end end
 ) order by p.name,r.id),'[]'::jsonb) into result
 from gq_social.rooms r
 join gq_social.members mine on mine.room=r.id and mine.person=me and mine.accepted
 join gq_social.members other on other.room=r.id and other.person<>me and other.accepted
 join gq_social.profiles p on p.id=other.person
 left join gq_social.workout_challenges h on h.room=r.id
  and (h.starts is not null or h.invited>=now()-interval '7 days')
  and ((h.challenger=me and h.opponent=other.person) or (h.opponent=me and h.challenger=other.person))
 where r.title is null and gq_social.friends(me,other.person);
 return result;
end;
$$;
revoke all on function gq_social.workout_challenge_count(uuid,timestamptz,text) from public,anon,authenticated;
revoke all on function gq_social.refresh_workout_challenge() from public,anon,authenticated;
revoke all on function public.gymquest_workout_challenges(text,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.gymquest_workout_challenges(text,uuid,text,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
