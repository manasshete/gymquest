-- Run inside a transaction and roll back. No persistent accounts or notification devices.
do $test$
declare
  host_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  guest_id uuid := gen_random_uuid();
  room_id uuid := gen_random_uuid();
  directory jsonb;
  first_key text;
begin
  insert into auth.users(id,email) values
    (host_id,host_id || '@example.invalid'), (member_id,member_id || '@example.invalid'),
    (guest_id,guest_id || '@example.invalid');
  perform set_config('request.jwt.claim.sub', host_id::text, true);
  first_key := public.gymquest_cache_key(host_id);
  if length(decode(first_key,'base64')) <> 32 or public.gymquest_cache_key(host_id) is distinct from first_key
    then raise exception 'Invalid cache key lifecycle'; end if;
  begin
    perform public.gymquest_cache_key(guest_id);
    raise exception 'Foreign cache key request succeeded';
  exception when raise_exception then
    if sqlerrm <> 'Sign in again.' then raise; end if;
  end;
  perform public.gymquest_social('profile',jsonb_build_object('name',left(host_id::text,20)));
  if (select name from gq_social.profiles where id=host_id) is distinct from 'Athlete'
    then raise exception 'Email prefix was published'; end if;
  insert into gq_social.profiles(id,name) values(member_id,'Member'), (guest_id,'Guest');
  insert into gq_social.rooms(id,owner,title) values(room_id,host_id,'Team');
  insert into gq_social.members values(room_id,host_id,true),(room_id,member_id,true),(room_id,guest_id,false);
  perform set_config('request.jwt.claim.sub',guest_id::text,true);
  directory := public.gymquest_social('list');
  if position(member_id::text in directory::text) <> 0 or jsonb_array_length(directory#>'{rooms,0,members}') <> 2
    then raise exception 'Invitation revealed roster'; end if;
  if public.gymquest_cache_key(guest_id) = first_key then raise exception 'Duplicate keys'; end if;
  update gq_social.members set accepted=true where room=room_id and person=guest_id;
  directory := public.gymquest_social('list');
  if jsonb_array_length(directory#>'{rooms,0,members}') <> 3 then raise exception 'Missing roster'; end if;
  perform public.gymquest_social('send',jsonb_build_object('room',room_id,'body','test'));
  update gq_social.action_windows set used=60 where person=guest_id and action='send';
  begin
    perform public.gymquest_social('send',jsonb_build_object('room',room_id,'body','test'));
    raise exception 'Rate limit was ignored';
  exception when raise_exception then
    if sqlerrm <> 'Please wait a minute before trying again.' then raise; end if;
  end;
end;
$test$;
