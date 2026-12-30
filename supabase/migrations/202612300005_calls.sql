begin;
-- Only accepted direct friends may call. No media is stored; SDP is cleared on end.
create table gq_social.calls (
  id uuid primary key default gen_random_uuid(),
  room uuid not null references gq_social.rooms on delete cascade,
  caller uuid not null references gq_social.profiles on delete cascade,
  callee uuid not null references gq_social.profiles on delete cascade,
  mode text not null check (mode in ('voice','video')),
  state text not null default 'ringing' check (state in ('ringing','accepted','ended','declined')),
  offer text, answer text,
  expires timestamptz not null,
  created timestamptz not null default now(),
  caller_seen timestamptz not null default now(),
  callee_seen timestamptz not null default now(),
  check (caller <> callee)
);
create index on gq_social.calls(caller, expires);
create index on gq_social.calls(callee, expires);
create index on gq_social.calls(expires);
revoke all on gq_social.calls from public, anon, authenticated;
alter table gq_social.calls enable row level security;
create function public.gymquest_calls(op text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  rid uuid := (args->>'room')::uuid;
  cid uuid := (args->>'call')::uuid;
  other uuid;
  c gq_social.calls;
  sdp text := args->>'sdp';
  kind text := args->>'mode';
  result jsonb;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  -- Scrub abandoned signaling data without retaining a call transcript.
  delete from gq_social.calls where expires <= now() or
    (state='accepted' and (caller_seen<now()-interval '45 seconds' or callee_seen<now()-interval '45 seconds'));
  if op = 'list' then
    select to_jsonb(x) || jsonb_build_object('name',p.name) into result
      from gq_social.calls x join gq_social.profiles p on p.id=case when x.caller=me then x.callee else x.caller end
      where (x.caller=me or x.callee=me) and x.expires>now() and x.state in ('ringing','accepted')
        and gq_social.friends(x.caller,x.callee)
      order by x.created desc limit 1;
    return coalesce(result,'null'::jsonb);
  elsif op = 'start' then
    select m.person into other from gq_social.rooms r
      join gq_social.members a on a.room=r.id and a.person=me and a.accepted
      join gq_social.members m on m.room=r.id and m.person<>me and m.accepted
      where r.id=rid and r.title is null;
    if other is null then raise exception 'Accepted friends only.'; end if;
    if kind is null or kind not in ('voice','video') or coalesce(length(sdp),0) not between 1 and 65536
      then raise exception 'Invalid call.'; end if;
    -- Lock both accounts in a consistent order, including calls across different rooms.
    perform pg_advisory_xact_lock(hashtextextended(least(me,other)::text,1542));
    perform pg_advisory_xact_lock(hashtextextended(greatest(me,other)::text,1542));
    if exists(select 1 from gq_social.calls x where x.expires>now() and x.state in ('ringing','accepted')
      and (x.caller in (me,other) or x.callee in (me,other))) then raise exception 'Someone is already in a call.'; end if;
    if (select count(*) from gq_social.calls where caller=me and created>now()-interval '1 minute') >= 5
      then raise exception 'Please wait before calling again.'; end if;
    insert into gq_social.calls(room,caller,callee,mode,offer,expires)
      values(rid,me,other,kind,sdp,now()+interval '60 seconds') returning * into c;
  else
    select * into c from gq_social.calls where id=cid and (caller=me or callee=me)
      and expires>now() for update;
    if c.id is null or not gq_social.friends(c.caller,c.callee) then raise exception 'Call unavailable.'; end if;
    if op='accept' and c.callee=me and c.state='ringing' then
      if coalesce(length(sdp),0) not between 1 and 65536 then raise exception 'Invalid answer.'; end if;
      update gq_social.calls set state='accepted',answer=sdp,callee_seen=now(),expires=now()+interval '2 hours'
        where id=cid returning * into c;
    elsif op='decline' and c.callee=me and c.state='ringing' then
      update gq_social.calls set state='declined',offer=null,answer=null,expires=now()+interval '1 minute'
        where id=cid returning * into c;
    elsif op='end' and c.state in ('ringing','accepted') then
      update gq_social.calls set state='ended',offer=null,answer=null,expires=now()+interval '1 minute'
        where id=cid returning * into c;
    elsif op='get' and c.state in ('ringing','accepted') then
      update gq_social.calls set caller_seen=case when caller=me then now() else caller_seen end,
        callee_seen=case when callee=me then now() else callee_seen end
        where id=cid returning * into c;
    elsif op <> 'get' then raise exception 'Invalid call action.';
    end if;
  end if;
  select to_jsonb(c) || jsonb_build_object('name',p.name) into result from gq_social.profiles p
    where p.id=case when c.caller=me then c.callee else c.caller end;
  return result;
end;
$$;
revoke all on function public.gymquest_calls(text,jsonb) from public,anon;
grant execute on function public.gymquest_calls(text,jsonb) to authenticated;
-- Optional TURN credentials are time-limited and signed in the database. Never ship the shared secret.
create function public.gymquest_call_ice(room_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  secret text;
  urls text;
  username text;
  servers jsonb := '[{"urls":"stun:stun.l.google.com:19302"}]'::jsonb;
begin
  if me is null or not exists (
    select 1 from gq_social.rooms r
    join gq_social.members a on a.room=r.id and a.person=me and a.accepted
    join gq_social.members b on b.room=r.id and b.person<>me and b.accepted
    where r.id=room_id and r.title is null
  ) then raise exception 'Accepted friends only.'; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='gymquest_turn_secret';
  select decrypted_secret into urls from vault.decrypted_secrets where name='gymquest_turn_urls';
  if secret is not null and urls is not null then
    username := extract(epoch from now()+interval '3 hours')::bigint::text || ':' || me::text;
    servers := servers || jsonb_build_array(jsonb_build_object('urls',string_to_array(urls,','),
      'username',username,'credential',encode(extensions.hmac(username,secret,'sha1'),'base64')));
  end if;
  return servers;
end;
$$;
revoke all on function public.gymquest_call_ice(uuid) from public,anon;
grant execute on function public.gymquest_call_ice(uuid) to authenticated;
-- Send a privacy-preserving, short-lived Android notification through the existing FCM pipeline.
alter table gq_social.push_events add column call_id uuid references gq_social.calls on delete cascade;
create or replace function public.gymquest_claim_push(event_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
  with claimed as (
    delete from gq_social.push_events where id=event_id
    returning id,kind,room,recipients,created,call_id
  )
  select jsonb_build_object('kind',e.kind,'room',e.room,'event',e.id,
    'targets',jsonb_agg(jsonb_build_object('recipient',d.person,'token',d.token)))
    from claimed e
    join gq_social.members m on m.room=e.room and m.person=any(e.recipients)
    join gq_social.devices d on d.person=m.person
    where e.created>now()-interval '5 minutes' and d.refreshed>now()-interval '90 days'
      and (case when e.kind='request' then not m.accepted else m.accepted end)
      and (e.kind<>'call' or exists (
        select 1 from gq_social.calls c where c.id=e.call_id and c.state='ringing'
        and c.expires>now() and c.callee=m.person and gq_social.friends(c.caller,c.callee)
      ))
    group by e.id,e.kind,e.room
$$;
create function gq_social.notify_call() returns trigger
language plpgsql security definer set search_path = '' as $$
declare event_id uuid; secret text;
begin
  if not exists (select 1 from gq_social.devices where person=new.callee
    and refreshed>now()-interval '90 days') then return new; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='gymquest_push_secret';
  if secret is null then return new; end if;
  insert into gq_social.push_events(kind,room,recipients,call_id)
    values('call',new.room,array[new.callee],new.id) returning id into event_id;
  perform net.http_post(url := 'https://gymquest-woad.vercel.app/api/push',
    headers := jsonb_build_object('Content-Type','application/json',
      'X-GymQuest-Signature',encode(extensions.hmac(event_id::text,secret,'sha256'),'hex')),
    body := jsonb_build_object('event',event_id),timeout_milliseconds := 15000);
  return new;
exception when others then
  raise warning 'GymQuest call notification enqueue failed (%)',sqlstate;
  return new;
end;
$$;
revoke all on function gq_social.notify_call() from public,anon,authenticated;
create trigger push_call after insert on gq_social.calls for each row execute function gq_social.notify_call();
notify pgrst, 'reload schema';
commit;
