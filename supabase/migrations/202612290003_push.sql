begin;
create extension if not exists pg_net with schema extensions;

create table gq_social.devices (
  installation uuid primary key,
  person uuid not null references auth.users on delete cascade,
  token text unique not null check (length(token) between 20 and 4096),
  refreshed timestamptz not null default now()
);
create index on gq_social.devices (person);
revoke all on gq_social.devices from public, anon, authenticated;

-- The client can only register its own account, and never reads another device's token.
create function public.gymquest_device(installation_id uuid, push_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if push_token is null then
    delete from gq_social.devices where installation = installation_id and person = me;
    return;
  end if;
  delete from gq_social.devices where token = push_token and installation <> installation_id;
  insert into gq_social.devices(installation,person,token) values (installation_id,me,push_token)
    on conflict (installation) do update set person = me, token = excluded.token, refreshed = now();
end;
$$;
revoke all on function public.gymquest_device(uuid,text) from public, anon, authenticated;
grant execute on function public.gymquest_device(uuid,text) to authenticated;

-- The HTTP queue contains only a signed, single-use identifier. Device data stays private.
create table gq_social.push_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  room uuid not null references gq_social.rooms on delete cascade,
  recipients uuid[] not null,
  created timestamptz not null default now()
);
create index on gq_social.push_events (created);
revoke all on gq_social.push_events from public, anon, authenticated;

create function public.gymquest_claim_push(event_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
  with claimed as (
    delete from gq_social.push_events where id = event_id
    returning id, kind, room, recipients, created
  )
  select jsonb_build_object('kind',e.kind,'room',e.room,'event',e.id,
      'targets',jsonb_agg(jsonb_build_object('recipient',d.person,'token',d.token)))
    from claimed e
    join gq_social.members m on m.room = e.room and m.person = any(e.recipients)
    join gq_social.devices d on d.person = m.person
    where e.created > now() - interval '5 minutes' and d.refreshed > now() - interval '90 days'
      and (case when e.kind = 'request' then not m.accepted else m.accepted end)
    group by e.id,e.kind,e.room
$$;
revoke all on function public.gymquest_claim_push(uuid) from public, anon, authenticated;
grant execute on function public.gymquest_claim_push(uuid) to service_role;

-- pg_net starts the request after commit. An unavailable provider must never undo a chat or workout.
create function gq_social.notify_devices() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  event_kind text;
  actor uuid;
  requested uuid;
  room_id uuid := new.room;
  recipients uuid[];
  event_id uuid;
  secret text;
begin
  if tg_table_name = 'members' then
    select owner into actor from gq_social.rooms where id = room_id and title is null;
    if actor is null then return new; end if;
    event_kind := 'request';
    requested := new.person;
  elsif tg_table_name = 'messages' then
    actor := new.sender;
    event_kind := 'message';
  else
    actor := new.host;
    event_kind := 'workout';
  end if;
  select array_agg(distinct d.person) into recipients
    from gq_social.members m join gq_social.devices d on d.person = m.person
    where m.room = room_id and m.person <> actor
      and (case when event_kind = 'request' then m.person = requested else m.accepted end)
      and d.refreshed > now() - interval '90 days';
  if recipients is null then return new; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'gymquest_push_secret';
  if secret is null then return new; end if;
  delete from gq_social.push_events where created < now() - interval '5 minutes';
  insert into gq_social.push_events(kind, room, recipients)
    values (event_kind,room_id,recipients) returning id into event_id;
  perform net.http_post(
    url := 'https://gymquest-woad.vercel.app/api/push',
    headers := jsonb_build_object('Content-Type','application/json',
      'X-GymQuest-Signature',encode(extensions.hmac(event_id::text,secret,'sha256'),'hex')),
    body := jsonb_build_object('event',event_id),
    timeout_milliseconds := 15000
  );
  return new;
exception when others then
  raise warning 'GymQuest notification enqueue failed (%)', sqlstate;
  return new;
end;
$$;
revoke all on function gq_social.notify_devices() from public, anon, authenticated;
create trigger push_request after insert on gq_social.members
  for each row when (not new.accepted) execute function gq_social.notify_devices();
create trigger push_message after insert on gq_social.messages
  for each row execute function gq_social.notify_devices();
create trigger push_workout after insert on gq_social.sessions
  for each row execute function gq_social.notify_devices();
notify pgrst, 'reload schema';
commit;
