-- Run in a disposable database transaction with rollback after migrations.
do $test$
declare
  owner_id uuid:=gen_random_uuid();
  follower_id uuid:=gen_random_uuid();
  private_id uuid:=gen_random_uuid();
  friend_id uuid:=gen_random_uuid();
  stranger_id uuid:=gen_random_uuid();
  room_id uuid:=gen_random_uuid();
  owner_handle text:='owner_'||left(replace(owner_id::text,'-',''),12);
  follower_handle text:='fan_'||left(replace(follower_id::text,'-',''),12);
  result jsonb;
  fixture_post uuid;
  other_post uuid;
  comment_ref uuid:=gen_random_uuid();
  like_event text;
  other_event text;
  follow_event text;
begin
  insert into auth.users(id,email) values (owner_id,owner_id||'@example.invalid'),
    (follower_id,follower_id||'@example.invalid'),(private_id,private_id||'@example.invalid'),
    (friend_id,friend_id||'@example.invalid'),(stranger_id,stranger_id||'@example.invalid');
  insert into gq_social.profiles(id,name) values(owner_id,'Inbox Owner'),(friend_id,'Training Buddy');
  insert into gq_social.rooms(id,owner) values(room_id,owner_id);
  insert into gq_social.members(room,person,accepted) values(room_id,owner_id,true),(room_id,friend_id,true);
  if has_function_privilege('anon','public.gymquest_activity_inbox(text,text,integer)','execute') or
     not has_function_privilege('authenticated','public.gymquest_activity_inbox(text,text,integer)','execute') or
     has_function_privilege('authenticated','gq_social.activity_events(uuid)','execute') or
     has_table_privilege('authenticated','gq_social.activity_read','select') or
     has_table_privilege('authenticated','gq_social.activity_read','insert') then
    raise exception 'Inbox grants leaked private state';
  end if;
  perform set_config('request.jwt.claim.sub','',true);
  begin
    perform public.gymquest_activity_inbox();
    raise exception 'Unauthenticated inbox returned';
  exception when raise_exception then
    if sqlerrm<>'Sign in first.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.gymquest_athletes('enable',owner_handle);
  insert into public.gymquest_progress(user_id,entry_key,payload) values(owner_id,'log:inbox',
    '{"workout":{"name":"Inbox workout"},"done":["0-0"],"notes":{"0":"private workout note"},"sets":{"0-0":{"kg":99}}}');
  perform public.gymquest_athletes('publish','log:inbox');
  select p.id into fixture_post from gq_social.workout_posts p where p.athlete=owner_id and p.entry_key='log:inbox';
  perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
  perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>gen_random_uuid(),comment_body=>'Own comment');
  result:=public.gymquest_activity_inbox();
  if (result->>'total')::int<>0 then raise exception 'Own activity incorrectly notifies owner'; end if;

  perform set_config('request.jwt.claim.sub',private_id::text,true);
  perform public.gymquest_athletes('follow','',owner_id);
  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  perform public.gymquest_athletes('enable',follower_handle);
  perform public.gymquest_athletes('follow','',owner_id);
  perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
  perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>comment_ref,comment_body=>'Private comment body');
  insert into public.gymquest_progress(user_id,entry_key,payload) values(follower_id,'log:inbox2',
    '{"workout":{"name":"Follower workout"},"done":["0-0"]}');
  perform public.gymquest_athletes('publish','log:inbox2');
  select p.id into other_post from gq_social.workout_posts p where p.athlete=follower_id and p.entry_key='log:inbox2';

  perform set_config('request.jwt.claim.sub',friend_id::text,true);
  perform public.gymquest_workout_challenges('invite',room_id,'goal',6,'UTC');
  perform public.gymquest_challenges('invite',room_id,'UTC');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.gymquest_athletes('follow','',follower_id);
  perform public.gymquest_social_feed('like',wanted_post=>other_post);
  result:=public.gymquest_activity_inbox(page_size=>1);
  if (result->>'total')::int<>5 or (result->>'unread')::int<>5 or jsonb_array_length(result->'items')<>1 then raise exception 'Inbox limit/count wrong: %',result; end if;
  result:=public.gymquest_activity_inbox();
  if position('private workout note' in result::text)>0 or position('Private comment body' in result::text)>0
    or position(private_id::text in result::text)>0 or position(follower_id::text in result::text)>0
    or position(fixture_post::text in result::text)>0 or position('example.invalid' in result::text)>0 then
    raise exception 'Inbox exposed private source data';
  end if;
  if not exists(select 1 from jsonb_array_elements(result->'items') i where i->>'kind'='follow' and i->>'actor'='@'||follower_handle)
    or not exists(select 1 from jsonb_array_elements(result->'items') i where i->>'kind'='workout_challenge' and i->>'actor'='Training Buddy'
      and i->>'mode'='goal' and (i->>'target')::int=6)
    or not exists(select 1 from jsonb_array_elements(result->'items') i where i->>'kind'='habit_challenge') then raise exception 'Missing derived event'; end if;
  select i->>'id' into like_event from jsonb_array_elements(result->'items') i where i->>'kind'='like';
  select i->>'id' into follow_event from jsonb_array_elements(result->'items') i where i->>'kind'='follow';
  result:=public.gymquest_activity_inbox('read',like_event);
  if (result->>'unread')::int<>4 or not exists(select 1 from jsonb_array_elements(result->'items') i where i->>'id'=like_event and (i->>'read')::boolean) then raise exception 'Single read failed'; end if;
  result:=public.gymquest_activity_inbox('read',like_event);
  if (result->>'unread')::int<>4 then raise exception 'Repeated acknowledgement was not idempotent'; end if;

  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  result:=public.gymquest_activity_inbox();
  if (result->>'total')::int<>2 or (result->>'unread')::int<>2 then raise exception 'Independent follower unread state wrong'; end if;
  select i->>'id' into other_event from jsonb_array_elements(result->'items') i where i->>'kind'='like';
  begin
    perform public.gymquest_activity_inbox('read',like_event);
    raise exception 'Other account acknowledged private event';
  exception when raise_exception then
    if sqlerrm<>'Activity unavailable.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',stranger_id::text,true);
  result:=public.gymquest_activity_inbox();
  if (result->>'total')::int<>0 or (result->>'unread')::int<>0 then raise exception 'Stranger inbox disclosed activity'; end if;
  begin
    perform public.gymquest_activity_inbox('read',other_event);
    raise exception 'Stranger acknowledged private event';
  exception when raise_exception then
    if sqlerrm<>'Activity unavailable.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  result:=public.gymquest_activity_inbox('read_all');
  if (result->>'unread')::int<>0 then raise exception 'Mark all failed'; end if;
  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  if (public.gymquest_activity_inbox()->>'unread')::int<>2 then raise exception 'Mark all changed another account'; end if;
  perform public.gymquest_social_feed('comment',wanted_post=>fixture_post,wanted_comment=>gen_random_uuid(),comment_body=>'New event');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  result:=public.gymquest_activity_inbox();
  if (result->>'unread')::int<>1 or (result->>'total')::int<>6 then raise exception 'Post-ack event not unread'; end if;
  perform public.gymquest_social_feed('remove_comment',wanted_post=>fixture_post,wanted_comment=>comment_ref);
  if (public.gymquest_activity_inbox()->>'total')::int<>5 then raise exception 'Deleted comment retained notification'; end if;
  perform public.gymquest_workout_challenges('accept',room_id);
  perform public.gymquest_challenges('cancel',room_id);
  result:=public.gymquest_activity_inbox();
  if (result->>'total')::int<>3 or exists(select 1 from jsonb_array_elements(result->'items') i where i->>'kind' like '%challenge') then
    raise exception 'Accepted/cancelled invitation retained';
  end if;
  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  perform public.gymquest_social_feed('unlike',wanted_post=>fixture_post);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if (public.gymquest_activity_inbox()->>'total')::int<>2 then raise exception 'Unlike retained notification'; end if;
  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  perform public.gymquest_athletes('unfollow','',owner_id);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if (public.gymquest_activity_inbox()->>'total')::int<>0 then raise exception 'Unfollow retained interaction/follow activity'; end if;
  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  perform public.gymquest_athletes('follow','',owner_id);
  -- Model a later transaction time for a repeated event in this single test transaction.
  update gq_social.follows f set created=now()+interval '1 second' where f.follower=follower_id and f.athlete=owner_id;
  perform public.gymquest_social_feed('like',wanted_post=>fixture_post);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  result:=public.gymquest_activity_inbox();
  if not exists(select 1 from jsonb_array_elements(result->'items') i where i->>'kind'='follow' and i->>'id'<>follow_event
      and not (i->>'read')::boolean) then raise exception 'Re-follow did not get a new unread event'; end if;
  update public.gymquest_progress set payload=null where user_id=owner_id and entry_key='log:inbox';
  result:=public.gymquest_activity_inbox();
  if (result->>'total')::int<>1 or result#>>'{items,0,kind}'<>'follow' then raise exception 'Deleted workout retained activity'; end if;
  perform set_config('request.jwt.claim.sub',follower_id::text,true);
  perform public.gymquest_athletes('disable');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if (public.gymquest_activity_inbox()->>'total')::int<>0 then raise exception 'Hidden actor retained identifier in inbox'; end if;

  -- Outstanding invite is visible only to the accepted friend and disappears
  -- when it expires or friendship is removed.
  perform set_config('request.jwt.claim.sub',friend_id::text,true);
  perform public.gymquest_challenges('invite',room_id,'UTC');
  update gq_social.habit_challenges c set invited=now()-interval '8 days' where c.room=room_id;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if (public.gymquest_activity_inbox()->>'total')::int<>0 then raise exception 'Expired invitation still visible'; end if;
  update gq_social.habit_challenges c set invited=now() where c.room=room_id;
  if (public.gymquest_activity_inbox()->>'total')::int<>1 then raise exception 'Current invite not visible'; end if;
  delete from gq_social.members m where m.room=room_id and m.person=friend_id;
  if (public.gymquest_activity_inbox()->>'total')::int<>0 then raise exception 'Former friend still identified in challenge'; end if;
  if exists(select 1 from gq_social.activity_read r where r.person=stranger_id) then raise exception 'Unauthorized read receipt created'; end if;
end;
$test$;
