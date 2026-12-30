-- Run inside a transaction and roll back.
do $test$
declare
 me uuid := gen_random_uuid(); friend uuid := gen_random_uuid();
 pending uuid := gen_random_uuid(); stranger uuid := gen_random_uuid();
 room_id uuid := gen_random_uuid(); pending_room uuid := gen_random_uuid();
 result jsonb; row jsonb;
begin
 insert into auth.users(id,email) values(me,me||'@example.invalid'),(friend,friend||'@example.invalid'),(pending,pending||'@example.invalid'),(stranger,stranger||'@example.invalid');
 insert into gq_social.profiles(id,name) values(me,'Me'),(friend,'Friend'),(pending,'Pending'),(stranger,'Stranger');
 insert into gq_social.rooms(id,owner) values(room_id,me),(pending_room,me);
 insert into gq_social.members values(room_id,me,true),(room_id,friend,true),(pending_room,me,true),(pending_room,pending,false);
 insert into public.gymquest_progress(user_id,entry_key,payload) values
  (friend,'log:fixture','{"day":"2026-12-31","workout":{"name":"Legs","moves":[{"name":"Squat","sets":3,"reps":10}]},"done":["0-0"],"notes":{"0":"private note"},"sets":{"0-0":{"kg":75}}}'),
  (friend,'check:2026-12-31:private-habit','true'),(friend,'check:2026-12-30:deleted',null),
  (friend,'log:deleted',null);
 if has_function_privilege('anon','public.gymquest_friend_activity(text,boolean,jsonb)','execute')
   or has_table_privilege('authenticated','gq_social.friend_activity','select') then raise exception 'Unexpected permissions'; end if;
 perform set_config('request.jwt.claim.sub',me::text,true);
 result := public.gymquest_friend_activity('list');
 select v into row from jsonb_array_elements(result->'people') v where v->>'id'=friend::text;
 if row is null or row->>'xp' is not null or row->>'recent' is not null or jsonb_array_length(result->'people')<>2 then raise exception 'Private or unaccepted account disclosed'; end if;
 perform set_config('request.jwt.claim.sub',friend::text,true);
 perform public.gymquest_friend_activity('sharing',true);
 perform public.gymquest_friend_activity('heartbeat',null,'{"name":"Upper body","exercises":["Bench"],"private":"bad-secret"}');
 perform set_config('request.jwt.claim.sub',me::text,true);
 result := public.gymquest_friend_activity('list');
 select v into row from jsonb_array_elements(result->'people') v where v->>'id'=friend::text;
 if row->>'xp' is distinct from '110' or row->>'workouts' is distinct from '1'
  or row#>>'{recent,0,exercises,0}' is distinct from 'Squat' or row#>>'{live,name}' is distinct from 'Upper body'
  or position('private note' in row::text)>0 or position('private-habit' in row::text)>0 or position('bad-secret' in row::text)>0
  or position('"kg"' in row::text)>0 then raise exception 'Incorrect XP or summary privacy %',row; end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 result := public.gymquest_friend_activity('list');
 if jsonb_array_length(result->'people')<>1 or position(friend::text in result::text)>0 then raise exception 'Stranger access allowed'; end if;
 update gq_social.friend_activity set live_until=now()-interval '1 second' where person=friend;
 perform set_config('request.jwt.claim.sub',me::text,true);
 result := public.gymquest_friend_activity('list');
 select v into row from jsonb_array_elements(result->'people') v where v->>'id'=friend::text;
 if row->>'live' is not null then raise exception 'Expired activity visible'; end if;
 perform set_config('request.jwt.claim.sub',friend::text,true);
 perform public.gymquest_friend_activity('sharing',false);
 perform public.gymquest_friend_activity('heartbeat',null,'{"name":"secret","exercises":["secret"]}');
 perform set_config('request.jwt.claim.sub',me::text,true);
 result:=public.gymquest_friend_activity('list');
 select v into row from jsonb_array_elements(result->'people') v where v->>'id'=friend::text;
 if row->>'xp' is not null or row->>'live' is not null or row->>'recent' is not null then raise exception 'Opt-out failed'; end if;
 delete from gq_social.rooms where id=room_id;
 result:=public.gymquest_friend_activity('list');
 if jsonb_array_length(result->'people')<>1 then raise exception 'Removed friend visible'; end if;
end;
$test$;
