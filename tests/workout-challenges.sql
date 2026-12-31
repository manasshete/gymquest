-- Isolated fixture; run inside a disposable database/rollback.
do $test$
declare
 me uuid:=gen_random_uuid(); buddy uuid:=gen_random_uuid();
 pending uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 rid uuid:=gen_random_uuid(); pending_rid uuid:=gen_random_uuid();
 result jsonb; entry jsonb; rejected boolean;
 log jsonb:=jsonb_build_object('day',current_date::text,'workout',jsonb_build_object('name','Private workout'),'done',jsonb_build_array('0-0'),'notes','private note');
begin
 insert into auth.users(id,email) values(me,me||'@example.invalid'),(buddy,buddy||'@example.invalid'),(pending,pending||'@example.invalid'),(stranger,stranger||'@example.invalid');
 insert into gq_social.profiles(id,name) values(me,'Me'),(buddy,'Buddy'),(pending,'Pending'),(stranger,'Stranger');
 insert into gq_social.rooms(id,owner) values(rid,me),(pending_rid,me);
 insert into gq_social.members values(rid,me,true),(rid,buddy,true),(pending_rid,me,true),(pending_rid,pending,false);
 if has_function_privilege('anon','public.gymquest_workout_challenges(text,uuid,text,integer,text)','execute')
   or has_table_privilege('authenticated','gq_social.workout_challenges','select')
   or has_function_privilege('authenticated','gq_social.workout_challenge_count(uuid,timestamptz,text)','execute')
   or not (select relrowsecurity from pg_class where oid='gq_social.workout_challenges'::regclass)
 then raise exception 'Unexpected permissions'; end if;
 perform set_config('request.jwt.claim.sub',me::text,true);
 result:=public.gymquest_workout_challenges();
 if jsonb_array_length(result)<>1 or result#>>'{0,state}'<>'available' then raise exception 'Unexpected eligible friends %',result; end if;
 rejected:=false;
 begin perform public.gymquest_workout_challenges('invite',pending_rid); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'Pending friend invited'; end if;
 result:=public.gymquest_workout_challenges('invite',rid,'battle',6,'UTC');
 if result#>>'{0,state}'<>'sent' or result#>>'{0,mine}' is not null then raise exception 'Invite state or disclosure %',result; end if;
 rejected:=false;
 begin perform public.gymquest_workout_challenges('accept',rid); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'Challenger accepted own challenge'; end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 if jsonb_array_length(public.gymquest_workout_challenges())<>0 then raise exception 'Stranger sees challenge'; end if;
 rejected:=false;
 begin perform public.gymquest_workout_challenges('accept',rid); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'Stranger accepted'; end if;
 perform set_config('request.jwt.claim.sub',buddy::text,true);
 result:=public.gymquest_workout_challenges();
 if result#>>'{0,state}'<>'invited' or result#>>'{0,theirs}' is not null then raise exception 'Premature score disclosure'; end if;
 result:=public.gymquest_workout_challenges('accept',rid);
 if result#>>'{0,state}'<>'active' or result#>>'{0,mine}'<>'0' then raise exception 'Acceptance failed %',result; end if;
 -- Old row; historical import; empty or deleted workouts; check-ins do not score.
 insert into public.gymquest_progress(user_id,entry_key,payload,created_at) values
 (me,'log:old',log,now()-interval '1 day'),
 (me,'log:historical',jsonb_set(log,'{day}',to_jsonb((current_date-1)::text)),now()),
 (me,'log:empty',jsonb_set(log,'{done}','[]'::jsonb),now()),
 (me,'log:deleted',null,now()),
 (me,'check:fixture','true',now()),
 (me,'log:valid',log,now()),(buddy,'log:valid',log,now());
 result:=public.gymquest_workout_challenges();
 if result#>>'{0,mine}'<>'1' or result#>>'{0,theirs}'<>'1' or position('private note' in result::text)>0 or position('Private workout' in result::text)>0 then raise exception 'Wrong score or private data %',result; end if;
 update public.gymquest_progress set payload=log where user_id=me and entry_key='log:valid';
 if public.gymquest_workout_challenges()#>>'{0,theirs}'<>'1' then raise exception 'Duplicate scored twice'; end if;
 update public.gymquest_progress set payload=null where user_id=me and entry_key='log:valid';
 if public.gymquest_workout_challenges()#>>'{0,theirs}'<>'0' then raise exception 'Deleted workout still counted'; end if;
 -- Move the fixture beyond its finish and verify later edits cannot change the saved result.
 update gq_social.workout_challenges set starts=now()-interval '169 hours' where room=rid;
 update public.gymquest_progress set payload=null where user_id=buddy and entry_key='log:valid';
 result:=public.gymquest_workout_challenges();
 if result#>>'{0,state}'<>'finished' or result#>>'{0,mine}'<>'1' then raise exception 'Finished result changed %',result; end if;
 result:=public.gymquest_workout_challenges('invite',rid,'goal',8,'UTC');
 if result#>>'{0,mode}'<>'goal' or result#>>'{0,target}'<>'8' then raise exception 'Shared goal rematch failed'; end if;
 perform set_config('request.jwt.claim.sub',me::text,true);
 result:=public.gymquest_workout_challenges('accept',rid);
 if result#>>'{0,mine}'<>'0' or result#>>'{0,theirs}'<>'0' then raise exception 'Rematch did not reset score'; end if;
 perform public.gymquest_workout_challenges('leave',rid);
 if public.gymquest_workout_challenges()#>>'{0,state}'<>'available' then raise exception 'Leave failed'; end if;
 delete from gq_social.rooms where id=rid;
 if jsonb_array_length(public.gymquest_workout_challenges())<>0 then raise exception 'Removed friend still visible'; end if;
end;
$test$;
