begin;

-- No direct client access. One recoverable offline cache key per authenticated account.
create table gq_social.cache_keys (
  person uuid primary key references auth.users on delete cascade,
  secret text not null default encode(extensions.gen_random_bytes(32),'base64')
);
create table gq_social.action_windows (
  person uuid references auth.users on delete cascade,
  action text not null,
  since timestamptz not null,
  used integer not null,
  primary key (person, action)
);
revoke all on gq_social.cache_keys, gq_social.action_windows from public, anon, authenticated;

create function public.gymquest_cache_key(account_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or me is distinct from account_id then raise exception 'Sign in again.'; end if;
  insert into gq_social.cache_keys(person) values(me) on conflict do nothing;
  return (select secret from gq_social.cache_keys where person = me);
end;
$$;
revoke all on function public.gymquest_cache_key(uuid) from public, anon, authenticated;
grant execute on function public.gymquest_cache_key(uuid) to authenticated;

-- Scrub the exact default created by prior clients, including truncated prefixes.
update gq_social.profiles p set name = 'Athlete'
  from auth.users u where p.id = u.id and lower(btrim(p.name)) = lower(btrim(left(split_part(u.email,'@',1),20)));

create or replace function public.gymquest_social(op text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  rid uuid := (args->>'room')::uuid;
  target uuid := (args->>'person')::uuid;
  sid uuid := (args->>'session')::uuid;
  plan jsonb := args->'workout';
  move jsonb;
  total integer := 0;
  r gq_social.rooms;
  s gq_social.sessions;
  is_member boolean;
  result jsonb;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  -- Count only committed writes. The upsert serializes concurrent requests.
  if op in ('add','invite','group','send','start') then
    insert into gq_social.action_windows as w(person, action, since, used)
      values (me, op, now(), 1)
      on conflict (person, action) do update set
        since = case when w.since <= now() - interval '1 minute' then now() else w.since end,
        used = case when w.since <= now() - interval '1 minute' then 1 else w.used + 1 end
      returning used into total;
    if total > (case op when 'send' then 60 when 'start' then 6 else 10 end) then
      raise exception 'Please wait a minute before trying again.';
    end if;
    total := 0;
  end if;
  if op = 'profile' then
    insert into gq_social.profiles(id, name) values (me,
      case when exists (
        select 1 from auth.users u where u.id = me and
        lower(btrim(args->>'name')) = lower(btrim(left(split_part(u.email,'@',1),20)))
      ) then 'Athlete' else btrim(args->>'name') end)
      on conflict (id) do update set name = excluded.name where profiles.name <> excluded.name
        and (excluded.name <> 'Athlete' or args->>'explicit' = 'true');
  elsif op = 'add' then
    select id into target from gq_social.profiles where code = upper(args->>'code');
    if target is null or target = me then raise exception 'Check your friend code.'; end if;
    -- Serialize simultaneous requests from the same pair.
    perform pg_advisory_xact_lock(hashtextextended(least(me,target)::text || greatest(me,target)::text, 0));
    if exists (select 1 from gq_social.rooms d
      join gq_social.members a on a.room = d.id and a.person = me
      join gq_social.members b on b.room = d.id and b.person = target
      where d.title is null) then raise exception 'You already have a connection or request.'; end if;
    insert into gq_social.rooms(owner) values (me) returning id into rid;
    insert into gq_social.members values (rid, me, true), (rid, target, false);
  elsif op = 'group' then
    if jsonb_array_length(args->'people') > 50 then raise exception 'Invite up to 50 friends at a time.'; end if;
    if nullif(btrim(args->>'title'), '') is null then raise exception 'Enter a group name.'; end if;
    insert into gq_social.rooms(owner, title) values (me, btrim(args->>'title')) returning id into rid;
    insert into gq_social.members values (rid, me, true);
    for target in select value::uuid from jsonb_array_elements_text(args->'people') loop
      if not gq_social.friends(me, target) then raise exception 'Invite friends only.'; end if;
      insert into gq_social.members values (rid, target, false);
    end loop;
  elsif op <> 'list' then
    select d.* into r from gq_social.rooms d
      join gq_social.members m on m.room = d.id and m.person = me
      where d.id = rid for update of d;
    if r.id is null then raise exception 'Conversation unavailable.'; end if;
    select m.accepted into is_member from gq_social.members m where m.room = rid and m.person = me;
    if op = 'accept' and not is_member then
      if r.title is not null and not gq_social.friends(me, r.owner) then
        raise exception 'This invitation is no longer valid.';
      end if;
      update gq_social.members set accepted = true where room = rid and person = me;
    elsif op = 'leave' then
      if r.title is null or r.owner = me then
        delete from gq_social.rooms where id = rid;
      else
        update gq_social.participants set status = 'left'
          where person = me and session_id in (select id from gq_social.sessions where room = rid);
        update gq_social.sessions set ended = now() where room = rid and host = me and ended is null;
        delete from gq_social.members where room = rid and person = me;
      end if;
    elsif not is_member or (r.title is null and not exists (
      select 1 from gq_social.members where room = rid and person <> me and accepted
    )) then raise exception 'Accept the invitation first.';
    elsif op = 'invite' and r.title is not null and r.owner = me then
      if not gq_social.friends(me, target) then raise exception 'Invite friends only.'; end if;
      insert into gq_social.members values (rid, target, false) on conflict do nothing;
    elsif op = 'send' then
      insert into gq_social.messages(room, sender, body) values (rid, me, btrim(args->>'body'));
    elsif op = 'read' then
      select coalesce(jsonb_agg(to_jsonb(msg) order by msg.id), '[]') into result from (
        select id, sender, sent, body from gq_social.messages
        where room = rid and id < coalesce((args->>'before')::bigint, 9223372036854775807)
        order by id desc limit 50
      ) msg;
      return result;
    elsif op = 'start' then
      if jsonb_typeof(plan) <> 'object' or length(plan::text) > 20000
        or coalesce(length(btrim(plan->>'name')),0) not between 1 and 32
        or coalesce((plan->>'minutes')::int,0) not between 1 and 600
        or coalesce(jsonb_array_length(plan->'moves'),0) not between 1 and 50 then
        raise exception 'Choose a workout with up to 50 exercises.';
      end if;
      for move in select value from jsonb_array_elements(plan->'moves') loop
        if coalesce(length(btrim(move->>'name')),0) not between 1 and 40
          or coalesce((move->>'sets')::int,0) not between 1 and 12
          or coalesce(move->>'reps','') !~ '^[1-9][0-9]{0,2}([–-][1-9][0-9]{0,2})?$'
          or coalesce(jsonb_typeof(move->'perSide'),'boolean') <> 'boolean' then
          raise exception 'Check the exercise details.';
        end if;
        total := total + (move->>'sets')::int;
      end loop;
      update gq_social.sessions set ended = now() where room = rid and ended is null
        and started <= now() - interval '12 hours';
      if exists (select 1 from gq_social.sessions where room = rid and ended is null) then
        raise exception 'A workout is already running.';
      end if;
      insert into gq_social.sessions(room,host,workout,sets) values (rid,me,plan,total) returning id into sid;
      insert into gq_social.participants(session_id,person) values (sid,me);
    elsif op in ('join','progress','end') then
      select * into s from gq_social.sessions where id = sid and room = rid and ended is null
        and started > now() - interval '12 hours';
      if s.id is null then raise exception 'This session has ended.'; end if;
      if op = 'end' and s.host = me then
        update gq_social.sessions set ended = now() where id = sid;
      elsif op = 'join' then
        insert into gq_social.participants(session_id,person) values (sid,me)
          on conflict (session_id,person) do update set status = 'training', completed = 0, done = '[]'
          where participants.status = 'left';
        if not found then raise exception 'You already joined this workout.'; end if;
      elsif op = 'progress' then
        if coalesce((args->>'completed')::integer,-1) not between 0 and s.sets
          or coalesce(args->>'status','') not in ('training','finished','left') then
          raise exception 'Invalid workout progress.';
        end if;
        if args ? 'done' and (jsonb_array_length(args->'done') <> (args->>'completed')::int
          or length((args->'done')::text) > 8000 or exists (
            select 1 from jsonb_array_elements_text(args->'done') as item(key)
            where key is null or key !~ '^[0-9]{1,2}-[0-9]{1,2}$'
              or (split_part(key,'-',2))::int >= coalesce(
                (s.workout->'moves'->(split_part(key,'-',1))::int->>'sets')::int,0)
          ) or (select count(distinct key) from jsonb_array_elements_text(args->'done') as item(key))
            <> (args->>'completed')::int) then raise exception 'Invalid set list.'; end if;
        update gq_social.participants set completed = (args->>'completed')::integer, status = args->>'status',
          done = coalesce(args->'done','[]')
          where session_id = sid and person = me and status = 'training';
        if not found then raise exception 'You are no longer training in this session.'; end if;
      else raise exception 'Only the host can end this session.';
      end if;
    else raise exception 'Action unavailable.';
    end if;
  end if;

  select jsonb_build_object('code',p.code,'rooms',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',d.id,'title',d.title,'owner',d.owner,'accepted',m.accepted,
      'members',(select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'accepted',v.accepted))
        from gq_social.members v join gq_social.profiles u on u.id = v.person
        where v.room = d.id and (v.person = me or v.person = d.owner
          or (m.accepted and (v.accepted or d.owner = me)))),
      'session',(select jsonb_build_object('id',t.id,'host',t.host,'workout',t.workout,'sets',t.sets,
        'people',(select jsonb_agg(jsonb_build_object('id',k.person,'completed',k.completed,'status',k.status,
          'done',case when k.person = me then k.done end))
          from gq_social.participants k where k.session_id = t.id and k.status <> 'left'))
        from gq_social.sessions t where t.room = d.id and t.ended is null
          and t.started > now() - interval '12 hours' and m.accepted)
    ) order by d.created desc)
    from gq_social.members m join gq_social.rooms d on d.id = m.room where m.person = me
  ),'[]')) into result from gq_social.profiles p where p.id = me;
  return result;
end;
$$;
revoke all on function public.gymquest_social(text,jsonb) from public, anon, authenticated;
grant execute on function public.gymquest_social(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
