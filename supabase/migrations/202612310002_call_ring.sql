begin;
-- A call invitation's ID is stable across foreground polling and Android pushes.
-- Include its absolute expiration so delayed FCM messages cannot extend the ring.
create or replace function public.gymquest_claim_push(event_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
  with claimed as (
    delete from gq_social.push_events where id=event_id
    returning id,kind,room,recipients,created,call_id
  )
  select jsonb_build_object('kind',e.kind,'room',e.room,'event',e.id,
    'call',e.call_id,'expires',(extract(epoch from c.expires)*1000)::bigint,
    'targets',jsonb_agg(jsonb_build_object('recipient',d.person,'token',d.token)))
    from claimed e
    join gq_social.members m on m.room=e.room and m.person=any(e.recipients)
    join gq_social.devices d on d.person=m.person
    left join gq_social.calls c on c.id=e.call_id
    where e.created>now()-interval '5 minutes' and d.refreshed>now()-interval '90 days'
      and (case when e.kind='request' then not m.accepted else m.accepted end)
      and (case
        when e.kind='call' then c.state='ringing' and c.expires>now()
          and c.callee=m.person and gq_social.friends(c.caller,c.callee)
        when e.kind='call_stop' then c.state in ('accepted','ended','declined') and c.callee=m.person
        else true end)
    group by e.id,e.kind,e.room,e.call_id,c.expires
$$;

-- The callee may have several devices: cancel their invitation notification when
-- anyone accepts, declines, or cancels. No SDP, contact names or other call data leave the database.
create function gq_social.notify_call_stop() returns trigger
language plpgsql security definer set search_path = '' as $$
declare event_id uuid; secret text;
begin
  if old.state <> 'ringing' or new.state = 'ringing' then return new; end if;
  if not exists (select 1 from gq_social.devices where person=new.callee
    and refreshed>now()-interval '90 days') then return new; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='gymquest_push_secret';
  if secret is null then return new; end if;
  insert into gq_social.push_events(kind,room,recipients,call_id)
    values('call_stop',new.room,array[new.callee],new.id) returning id into event_id;
  perform net.http_post(url := 'https://gymquest-woad.vercel.app/api/push',
    headers := jsonb_build_object('Content-Type','application/json',
      'X-GymQuest-Signature',encode(extensions.hmac(event_id::text,secret,'sha256'),'hex')),
    body := jsonb_build_object('event',event_id),timeout_milliseconds := 15000);
  return new;
exception when others then
  raise warning 'GymQuest call cancellation notification enqueue failed (%)',sqlstate;
  return new;
end;
$$;
revoke all on function gq_social.notify_call_stop() from public,anon,authenticated;
create trigger push_call_stop after update of state on gq_social.calls
  for each row when (old.state='ringing' and new.state<>'ringing')
  execute function gq_social.notify_call_stop();
notify pgrst, 'reload schema';
commit;
