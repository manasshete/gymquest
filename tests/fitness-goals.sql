begin;
insert into auth.users(id,email) values ('a1000000-0000-0000-0000-000000000001','fitness-a@example.invalid'),('a1000000-0000-0000-0000-000000000002','fitness-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
insert into public.gymquest_progress(user_id, entry_key,payload) values
 ('a1000000-0000-0000-0000-000000000001','fitness:profile','{"age":25,"heightCm":175,"startingKg":70,"startingDay":"2026-12-31","sex":"Male equation","activity":"Moderately active","goal":"Build muscle","experience":"Beginner","equipment":"Full gym","days":4,"estimateCalories":true,"targetKg":75,"proteinGoal":100}'),
 ('a1000000-0000-0000-0000-000000000001','food:abc','{"id":"abc","day":"2026-12-31","meal":"Lunch","name":"Rice","kcal":450,"protein":18}');
do $test$
declare p jsonb;
begin
 if (select count(*) from public.gymquest_progress where entry_key in ('fitness:profile','food:abc'))<>2 then raise exception 'own records unavailable'; end if;
 select payload into p from public.gymquest_progress where entry_key='fitness:profile';
 begin
  update public.gymquest_progress set payload=p||'{"targetKg":35}'::jsonb where entry_key='fitness:profile';
  raise exception 'underweight target accepted';
 exception when check_violation then null; end;
 begin
  update public.gymquest_progress set payload=p||'{"age":19}'::jsonb where entry_key='fitness:profile';
  raise exception 'minor target accepted';
 exception when check_violation then null; end;
 begin
  update public.gymquest_progress set payload='{"id":"abc","day":"2026-02-30","meal":"Lunch","name":"Rice","kcal":450}' where entry_key='food:abc';
  raise exception 'invalid date accepted';
 exception when check_violation then null; end;
 begin
  update public.gymquest_progress set payload='{"id":"wrong","day":"2026-12-31","meal":"Lunch","name":"Rice","kcal":450}' where entry_key='food:abc';
  raise exception 'invalid identity accepted';
 exception when check_violation then null; end;
 begin
  update public.gymquest_progress set payload='{"id":"abc","day":"2026-12-31","meal":"Lunch","name":"Rice","kcal":-1}' where entry_key='food:abc';
  raise exception 'negative kcal accepted';
 exception when check_violation then null; end;
 begin
  insert into public.gymquest_progress(user_id,entry_key,payload) values ('a1000000-0000-0000-0000-000000000002','fitness:profile',p);
  raise exception 'foreign write allowed';
 exception when insufficient_privilege then null; end;
end
$test$;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000002',true);
do $test$ begin
 if exists(select from public.gymquest_progress where entry_key in ('fitness:profile','food:abc')) then raise exception 'foreign read allowed'; end if;
end $test$;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
update public.gymquest_progress set payload=null where entry_key='food:abc';
do $test$ begin
 if not exists(select from public.gymquest_progress where entry_key='food:abc' and payload is null) then raise exception 'missing tombstone'; end if;
end $test$;
reset role;
rollback;
