-- Apply the migration first. Run this inside a transaction and roll back.
do $test$
declare
  athlete uuid := gen_random_uuid();
  follower uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  athlete_handle text := 'test_' || left(replace(athlete::text, '-', ''), 12);
  result jsonb;
begin
  insert into auth.users(id,email) values
    (athlete,athlete || '@example.invalid'), (follower,follower || '@example.invalid'),
    (stranger,stranger || '@example.invalid');
  if has_function_privilege('anon','public.gymquest_athletes(text,text,uuid)','execute')
    or has_table_privilege('authenticated','gq_social.workout_posts','select') then
    raise exception 'Unexpected direct access';
  end if;
  perform set_config('request.jwt.claim.sub', athlete::text, true);
  perform public.gymquest_athletes('enable', athlete_handle);
  insert into public.gymquest_progress(user_id,entry_key,payload)
    values (athlete,'log:fixture','{"workout":{"name":"Test workout"},"done":["0-0"],"notes":{"0":"private note"}}');
  perform public.gymquest_athletes('publish','log:fixture');
  perform set_config('request.jwt.claim.sub', follower::text, true);
  result := public.gymquest_athletes('list', athlete_handle);
  if result #>> '{athletes,0,id}' is distinct from athlete::text or result->'feed' <> '[]'::jsonb then
    raise exception 'Discovery or feed privacy failed';
  end if;
  perform public.gymquest_athletes('follow','',athlete);
  result := public.gymquest_athletes('list',athlete_handle);
  if result#>>'{feed,0,name}' is distinct from 'Test workout'
    or result#>>'{feed,0,own_key}' is not null or position('private note' in result::text) > 0 then
    raise exception 'Follow feed returned incorrect data';
  end if;
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  begin
    perform public.gymquest_athletes('publish','log:fixture');
    raise exception 'Non-owner publication succeeded';
  exception when raise_exception then
    if sqlerrm <> 'Enable athlete discovery before sharing workouts.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',athlete::text,true);
  perform public.gymquest_athletes('disable');
  perform set_config('request.jwt.claim.sub',follower::text,true);
  result := public.gymquest_athletes('list',athlete_handle);
  if result->'feed' <> '[]'::jsonb or result->'athletes' <> '[]'::jsonb then
    raise exception 'Opt-out did not hide the athlete and posts';
  end if;
end;
$test$;
