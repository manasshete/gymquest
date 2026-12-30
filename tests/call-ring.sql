-- Disposable DB only. The http_post implementation must be stubbed.
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  r uuid := gen_random_uuid();
  c jsonb; ring_event uuid; stop_event uuid; cid uuid;
  push jsonb;
begin
  insert into vault.decrypted_secrets(name,decrypted_secret) values('gymquest_push_secret','test-only');
  insert into auth.users(id,email) values(a,a||'@example.invalid'),(b,b||'@example.invalid');
  insert into gq_social.profiles(id,name) values(a,'Caller'),(b,'Friend');
  insert into gq_social.rooms(id,owner) values(r,a);
  insert into gq_social.members values(r,a,true),(r,b,true);
  insert into gq_social.devices(installation,person,token) values(gen_random_uuid(),b,repeat('t',40));
  perform set_config('request.jwt.claim.sub',a::text,true);
  c:=public.gymquest_calls('start',jsonb_build_object('room',r,'mode','voice','sdp','offer'));
  cid:=(c->>'id')::uuid;
  select id into ring_event from gq_social.push_events where kind='call' and push_events.call_id=cid;
  push:=public.gymquest_claim_push(ring_event);
  if push is null or push->>'call'<>cid::text or (push->>'expires')::bigint<=extract(epoch from now())*1000
    or push#>>'{targets,0,recipient}'<>b::text then raise exception 'Missing ring data or incorrect recipient'; end if;
  perform public.gymquest_calls('end',jsonb_build_object('call',cid));
  select id into stop_event from gq_social.push_events where kind='call_stop' and push_events.call_id=cid;
  push:=public.gymquest_claim_push(stop_event);
  if push is null or push->>'call'<>cid::text or push->>'kind'<>'call_stop' or push#>>'{targets,0,recipient}'<>b::text
    then raise exception 'Missing or incorrect cancellation for background ringing'; end if;
  c:=public.gymquest_calls('start',jsonb_build_object('room',r,'mode','voice','sdp','new offer'));
  cid:=(c->>'id')::uuid;
  select id into ring_event from gq_social.push_events where kind='call' and push_events.call_id=cid;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.gymquest_calls('decline',jsonb_build_object('call',cid));
  if public.gymquest_claim_push(ring_event) is not null then raise exception 'Stale ring after decline'; end if;
  select id into stop_event from gq_social.push_events where kind='call_stop' and push_events.call_id=cid;
  if public.gymquest_claim_push(stop_event)->>'kind'<>'call_stop' then raise exception 'No cancellation after decline'; end if;
end;
$test$;
