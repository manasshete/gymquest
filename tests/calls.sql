-- Run after the GymQuest migrations in a disposable transaction, then roll back.
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  r uuid := gen_random_uuid();
  room2 uuid := gen_random_uuid();
  c jsonb; call_id uuid;
begin
  insert into auth.users(id,email) values(a,a||'@example.invalid'),(b,b||'@example.invalid'),(stranger,stranger||'@example.invalid');
  insert into gq_social.profiles(id,name) values(a,'Caller'),(b,'Friend'),(stranger,'Stranger');
  insert into gq_social.rooms(id,owner) values(r,a),(room2,a);
  insert into gq_social.members values(r,a,true),(r,b,false),(room2,a,true),(room2,stranger,true);
  perform set_config('request.jwt.claim.sub',a::text,true);
  begin
    perform public.gymquest_calls('start',jsonb_build_object('room',r,'mode','voice','sdp','offer'));
    raise exception 'Unaccepted request allowed';
  exception when raise_exception then if sqlerrm<>'Accepted friends only.' then raise; end if; end;
  update gq_social.members set accepted=true where room=r and person=b;
  c:=public.gymquest_calls('start',jsonb_build_object('room',r,'mode','video','sdp','offer'));
  call_id:=(c->>'id')::uuid;
  if c->>'state'<>'ringing' then raise exception 'Missing ringing state'; end if;
  begin
    perform public.gymquest_calls('start',jsonb_build_object('room',room2,'mode','voice','sdp','offer2'));
    raise exception 'Concurrent call allowed';
  exception when raise_exception then if sqlerrm<>'Someone is already in a call.' then raise; end if; end;
  begin
    perform public.gymquest_calls('accept',jsonb_build_object('call',call_id,'sdp','bad answer'));
    raise exception 'Caller answered their call';
  exception when raise_exception then if sqlerrm<>'Invalid call action.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  if public.gymquest_calls('list')<>'null'::jsonb then raise exception 'Stranger saw a call'; end if;
  begin
    perform public.gymquest_calls('get',jsonb_build_object('call',call_id));
    raise exception 'Stranger read SDP';
  exception when raise_exception then if sqlerrm<>'Call unavailable.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if public.gymquest_calls('list')->>'offer'<>'offer' then raise exception 'Recipient did not receive offer'; end if;
  c:=public.gymquest_calls('accept',jsonb_build_object('call',call_id,'sdp','answer'));
  if c->>'state'<>'accepted' then raise exception 'Call not accepted'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  if public.gymquest_calls('get',jsonb_build_object('call',call_id))->>'answer'<>'answer' then raise exception 'No answer'; end if;
  c:=public.gymquest_calls('end',jsonb_build_object('call',call_id));
  if c->>'state'<>'ended' or c->>'offer' is not null or c->>'answer' is not null then raise exception 'SDP retained'; end if;
  c:=public.gymquest_calls('start',jsonb_build_object('room',r,'mode','voice','sdp','new offer'));
  call_id:=(c->>'id')::uuid;
  perform set_config('request.jwt.claim.sub',b::text,true);
  c:=public.gymquest_calls('decline',jsonb_build_object('call',call_id));
  if c->>'state'<>'declined' or c->>'offer' is not null then raise exception 'Declining retained offer'; end if;
  if jsonb_array_length(public.gymquest_call_ice(r))<1 then raise exception 'ICE configuration missing'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  c:=public.gymquest_calls('start',jsonb_build_object('room',r,'mode','voice','sdp','old offer'));
  call_id:=(c->>'id')::uuid;
  update gq_social.calls set expires=now()-interval '1 second' where gq_social.calls.id=(c->>'id')::uuid;
  if public.gymquest_calls('list')<>'null'::jsonb then raise exception 'Expired call still active'; end if;
end;
$test$;
