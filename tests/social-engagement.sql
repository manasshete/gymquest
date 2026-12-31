-- Execute after the migration in a disposable database / transaction with rollback.
do $test$
declare
  author uuid := gen_random_uuid();
  follower uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  private_follower uuid := gen_random_uuid();
  another uuid := gen_random_uuid();
  author_handle text := 'author_' || left(replace(author::text,'-',''),10);
  follower_handle text := 'follower_' || left(replace(follower::text,'-',''),9);
  stranger_handle text := 'stranger_' || left(replace(stranger::text,'-',''),9);
  result jsonb;
  fixture_post uuid;
  comment_id uuid := gen_random_uuid();
  other_comment uuid := gen_random_uuid();
  second_post uuid;
begin
  insert into auth.users(id,email) values
    (author,author || '@example.invalid'),(follower,follower || '@example.invalid'),
    (stranger,stranger || '@example.invalid'),(private_follower,private_follower || '@example.invalid'),
    (another,another || '@example.invalid');
  if has_function_privilege('anon','public.gymquest_social_feed(text,uuid,uuid,uuid,text,timestamptz,uuid,integer)','execute')
    or has_function_privilege('anon','public.gymquest_athlete_connections(text,text,text,uuid,integer)','execute')
    or not has_function_privilege('authenticated','public.gymquest_social_feed(text,uuid,uuid,uuid,text,timestamptz,uuid,integer)','execute')
    or not has_function_privilege('authenticated','public.gymquest_athlete_connections(text,text,text,uuid,integer)','execute')
    or has_table_privilege('authenticated','gq_social.workout_likes','select')
    or has_table_privilege('authenticated','gq_social.workout_comments','insert')
    or has_function_privilege('authenticated','gq_social.can_see_workout_post(uuid,uuid)','execute') then
    raise exception 'Unexpected access permissions';
  end if;
  perform set_config('request.jwt.claim.sub','',true);
  begin
    perform public.gymquest_social_feed('list');
    raise exception 'Unauthenticated feed succeeded';
  exception when raise_exception then
    if sqlerrm <> 'Sign in first.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',author::text,true);
  perform public.gymquest_athletes('enable',author_handle);
  insert into public.gymquest_progress(user_id,entry_key,payload) values
    (author,'log:fixture','{"workout":{"name":"Visible workout"},"done":["0-0","0-1"],"notes":{"0":"private note"},"sets":{"0-0":{"kg":151,"reps":10}}}'),
    (author,'log:second','{"workout":{"name":"Second workout"},"done":["0-0"]}'),
    (author,'log:private','{"workout":{"name":"Secret workout"},"done":["0-0"]}');
  perform public.gymquest_athletes('publish','log:fixture');
  perform public.gymquest_athletes('publish','log:second');
  select id into fixture_post from gq_social.workout_posts where athlete=author and entry_key='log:fixture';
  select id into second_post from gq_social.workout_posts where athlete=author and entry_key='log:second';
  if fixture_post is null or second_post is null or second_post=fixture_post then raise exception 'Opaque post ID missing'; end if;

  perform set_config('request.jwt.claim.sub',stranger::text,true);
  perform public.gymquest_athletes('enable',stranger_handle);
  result := public.gymquest_social_feed('list',profile_id=>author);
  if result#>>'{profile,handle}' is distinct from author_handle or result->'posts'<>'[]'::jsonb then
    raise exception 'Discoverable profile should not expose follower-only posts';
  end if;
  begin
    perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
    raise exception 'Stranger reacted';
  exception when raise_exception then
    if sqlerrm<>'Workout post unavailable.' then raise; end if;
  end;
  begin
    perform public.gymquest_social_feed('comments',wanted_post=>fixture_post);
    raise exception 'Stranger read comments';
  exception when raise_exception then
    if sqlerrm<>'Workout post unavailable.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub',private_follower::text,true);
  perform public.gymquest_athletes('follow','',author);
  result := public.gymquest_social_feed('list',profile_id=>author);
  if jsonb_array_length(result->'posts')<>2 or (result->>'can_engage')::boolean then raise exception 'Private follower read policy failed'; end if;
  begin
    perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
    raise exception 'Private follower leaked engagement';
  exception when raise_exception then
    if sqlerrm<>'Enable athlete discovery before reacting or commenting.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub',follower::text,true);
  perform public.gymquest_athletes('enable',follower_handle);
  perform public.gymquest_athletes('follow','',author);
  result := public.gymquest_social_feed('list',page_size=>1);
  if jsonb_array_length(result->'posts')<>1 or not (result->>'can_engage')::boolean or
    result#>>'{posts,0,own_key}' is not null or position('private note' in result::text)>0 or
    position('Secret workout' in result::text)>0 or position('151' in result#>>'{posts,0,name}')>0 then
    raise exception 'Feed privacy, stable pagination or consent failed';
  end if;
  result := public.gymquest_social_feed('list',before_at=>(result#>>'{posts,0,posted}')::timestamptz,
    before_id=>(result#>>'{posts,0,id}')::uuid,page_size=>1);
  if jsonb_array_length(result->'posts')<>1 then raise exception 'Cursor skipped second workout'; end if;
  perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
  result := public.gymquest_social_feed('like',wanted_post=>fixture_post);
  if (result->>'likes')::int<>1 or not (result->>'liked')::boolean then raise exception 'Duplicate like or wrong state'; end if;
  result := public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>comment_id,comment_body=>'  Great workout!  ');
  if (result->>'comments')::int<>1 then raise exception 'Comment failed'; end if;
  result := public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>comment_id,comment_body=>'Great workout!');
  if (result->>'comments')::int<>1 then raise exception 'Duplicate comment retry'; end if;
  begin
    perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>gen_random_uuid(),comment_body=>repeat('a',501));
    raise exception 'Long comment accepted';
  exception when raise_exception then
    if sqlerrm<>'Enter a comment of 1 to 500 characters.' then raise; end if;
  end;
  result := public.gymquest_social_feed('comments',wanted_post=>fixture_post);
  if result#>>'{comments,0,body}'<>'Great workout!' or result#>>'{comments,0,handle}'<>follower_handle
     or not (result#>>'{comments,0,can_remove}')::boolean then raise exception 'Author comment missing'; end if;
  if position(follower::text in result::text)>0 or position('example.invalid' in result::text)>0 then raise exception 'Comment leaked private identity'; end if;

  perform set_config('request.jwt.claim.sub',stranger::text,true);
  perform public.gymquest_athletes('follow','',author);
  result := public.gymquest_social_feed('comments',wanted_post=>fixture_post);
  if (result#>>'{comments,0,can_remove}')::boolean then raise exception 'Reader may delete other comments'; end if;
  begin
    perform public.gymquest_social_feed('remove_comment',wanted_post=>fixture_post,wanted_comment=>comment_id);
    raise exception 'Reader removed a foreign comment';
  exception when raise_exception then
    if sqlerrm<>'Comment unavailable.' then raise; end if;
  end;
  perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>other_comment,comment_body=>'Keep it up!');
  perform public.gymquest_social_feed('remove_comment',wanted_post=>fixture_post,wanted_comment=>other_comment);

  perform set_config('request.jwt.claim.sub',author::text,true);
  result := public.gymquest_athlete_connections(direction=>'followers');
  if (result->>'followers')::int<>3 or jsonb_array_length(result->'people')<>2 or position(private_follower::text in result::text)>0 then
    raise exception 'Follower list privacy failed';
  end if;
  result := public.gymquest_social_feed('remove_comment',wanted_post=>fixture_post,wanted_comment=>comment_id);
  if (result->>'comments')::int<>0 then raise exception 'Post owner moderation failed'; end if;
  perform public.gymquest_athlete_connections('remove_follower','followers',target=>follower);
  if exists(select 1 from gq_social.workout_likes l where l.post_id=fixture_post and l.athlete=follower) then raise exception 'Removed follower like retained'; end if;

  perform set_config('request.jwt.claim.sub',follower::text,true);
  result := public.gymquest_social_feed('list',profile_id=>author);
  if result->'posts'<>'[]'::jsonb then raise exception 'Removed follower still sees workouts'; end if;
  perform public.gymquest_athletes('follow','',author);
  perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
  perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>gen_random_uuid(),comment_body=>'Nice!');
  result := public.gymquest_athlete_connections(direction=>'following');
  if (result->>'following')::int<>1 or result#>>'{people,0,handle}'<>author_handle then raise exception 'Following view missing'; end if;
  perform public.gymquest_athletes('disable');
  if exists(select 1 from gq_social.workout_likes l where l.athlete=follower) or
     exists(select 1 from gq_social.workout_comments c where c.athlete=follower) then
    raise exception 'Hidden commenter engagement retained';
  end if;

  perform set_config('request.jwt.claim.sub',stranger::text,true);
  perform public.gymquest_social_feed('like',wanted_post=>second_post);
  perform public.gymquest_athletes('unfollow','',author);
  if exists(select 1 from gq_social.workout_likes l where l.post_id=second_post and l.athlete=stranger) then
    raise exception 'Unfollowing retained engagement';
  end if;
  perform public.gymquest_athletes('follow','',author);
  perform public.gymquest_social_feed('like',wanted_post=>second_post);
  perform public.gymquest_social_feed('comment',wanted_post=>second_post,wanted_comment=>gen_random_uuid(),comment_body=>'Great!');
  perform set_config('request.jwt.claim.sub',author::text,true);
  update public.gymquest_progress set payload=null where user_id=author and entry_key='log:second';
  if exists(select 1 from gq_social.workout_posts p where p.id=second_post) or
    exists(select 1 from gq_social.workout_likes l where l.post_id=second_post) or
    exists(select 1 from gq_social.workout_comments c where c.post_id=second_post) then
    raise exception 'Deleted log retained shared summary or engagement';
  end if;
  perform public.gymquest_athletes('unpublish','log:fixture');
  if exists(select 1 from gq_social.workout_posts p where p.id=fixture_post) then raise exception 'Unshare failed'; end if;

  -- Rate limit writes (the transaction window is intentionally seeded).
  insert into public.gymquest_progress(user_id,entry_key,payload) values
    (author,'log:ratelimit','{"workout":{"name":"Rate limit"},"done":["0-0"]}');
  perform public.gymquest_athletes('publish','log:ratelimit');
  select id into fixture_post from gq_social.workout_posts where athlete=author and entry_key='log:ratelimit';
  insert into gq_social.action_windows(person,action,since,used) values(author,'workout_feed:comment',now(),10)
    on conflict(person,action) do update set used=10,since=now();
  begin
    perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>gen_random_uuid(),comment_body=>'Rate-limited');
    raise exception 'Comment rate limit bypassed';
  exception when raise_exception then
    if sqlerrm<>'Please wait a minute before trying again.' then raise; end if;
  end;
  perform public.gymquest_athletes('disable');
  if exists(select 1 from gq_social.workout_posts p where p.athlete=author) then raise exception 'Opt-out kept publications'; end if;
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  begin
    perform public.gymquest_social_feed('list',profile_id=>author);
    raise exception 'Hidden profile returned';
  exception when raise_exception then
    if sqlerrm<>'Athlete unavailable.' then raise; end if;
  end;
end;
$test$;
