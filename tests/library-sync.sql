-- Disposable SQL integration using the actual progress table, all migrations,
-- RLS and constraints. No production user records.
begin;
insert into auth.users(id,email) values
 ('a1000000-0000-0000-0000-000000000001','library-a@example.invalid'),
 ('a1000000-0000-0000-0000-000000000002','library-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
insert into public.gymquest_progress(user_id,entry_key,payload) values
 ('a1000000-0000-0000-0000-000000000001','libroutine:mine','{"id":"mine","name":"My routine","minutes":20,"moves":[{"name":"Pull-up","sets":3,"reps":5}]}'),
 ('a1000000-0000-0000-0000-000000000001','libfolder:mine','{"id":"mine","name":"My folder"}'),
 ('a1000000-0000-0000-0000-000000000001','libassign:mine','{"folderId":"mine"}'),
 ('a1000000-0000-0000-0000-000000000001','libexercise:6d6f7665','{"name":"move","muscle":"Core","equipment":"Other","custom":true}');
update public.gymquest_progress set payload=null where entry_key='libroutine:mine';
insert into public.gymquest_progress(user_id,entry_key,payload) values
 ('a1000000-0000-0000-0000-000000000001','libroutine:mine','{"id":"mine","name":"Outdated","minutes":20,"moves":[]}')
 on conflict(user_id,entry_key) do nothing;
do $test$
begin
 if (select count(*) from public.gymquest_progress where entry_key like 'lib%') <> 4 then raise exception 'Owner cannot read library'; end if;
 if exists(select from public.gymquest_progress where entry_key='libroutine:mine' and payload is not null) then raise exception 'Stale import revived a deleted routine'; end if;
 begin
  insert into public.gymquest_progress(user_id,entry_key,payload) values ('a1000000-0000-0000-0000-000000000001','libroutine:bad','{"id":"wrong","name":"Bad","minutes":20,"moves":[]}');
  raise exception 'Mismatched routine ID accepted';
 exception when check_violation then null;
 end;
 begin
  insert into public.gymquest_progress(user_id,entry_key,payload) values ('a1000000-0000-0000-0000-000000000001','libfolder:bad','{}');
  raise exception 'Missing folder fields accepted';
 exception when check_violation then null;
 end;
 begin
  insert into public.gymquest_progress(user_id,entry_key,payload) values ('a1000000-0000-0000-0000-000000000002','libfolder:foreign','{"id":"foreign","name":"Foreign"}');
  raise exception 'Foreign write accepted';
 exception when insufficient_privilege then null;
 end;
 begin
  delete from public.gymquest_progress where entry_key='libroutine:mine';
  raise exception 'Authenticated hard delete accepted';
 exception when insufficient_privilege then null;
 end;
end $test$;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000002',true);
do $test$
begin
 if exists(select from public.gymquest_progress where entry_key like 'lib%') then raise exception 'Foreign library visible'; end if;
 update public.gymquest_progress set payload=null where user_id='a1000000-0000-0000-0000-000000000001';
 if found then raise exception 'Foreign update succeeded'; end if;
end $test$;
insert into public.gymquest_progress(user_id,entry_key,payload) values
 ('a1000000-0000-0000-0000-000000000002','libfolder:mine','{"id":"mine","name":"Independent folder"}');
reset role;
set local role anon;
do $test$ begin
 begin
  perform * from public.gymquest_progress;
  raise exception 'Anon library read succeeded';
 exception when insufficient_privilege then null;
 end;
end $test$;
rollback;
