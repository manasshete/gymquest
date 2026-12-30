begin;
-- Private by default; explicitly opted-in workout summaries only.
create table gq_social.friend_activity (
 person uuid primary key references gq_social.profiles(id) on delete cascade,
 sharing boolean not null default false, live jsonb, live_until timestamptz
);
alter table gq_social.friend_activity enable row level security;
revoke all on gq_social.friend_activity from public, anon, authenticated;
create function public.gymquest_friend_activity(op text, share boolean default null, activity jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); snapshot jsonb;
begin
 if me is null then raise exception 'Sign in first.'; end if;
 if op = 'sharing' then
  if share is null or not exists(select 1 from gq_social.profiles where id=me) then raise exception 'Profile unavailable.'; end if;
  insert into gq_social.friend_activity(person,sharing) values(me,share)
   on conflict(person) do update set sharing=excluded.sharing,live=null,live_until=null;
 elsif op = 'heartbeat' then
  if activity is not null then
   if jsonb_typeof(activity) is distinct from 'object' or length(activity::text)>10000
    or jsonb_typeof(activity->'name') is distinct from 'string' or length(activity->>'name') not between 1 and 80
    or jsonb_typeof(activity->'exercises') is distinct from 'array' then raise exception 'Invalid activity.'; end if;
   if jsonb_array_length(activity->'exercises')>50 then raise exception 'Invalid activity.'; end if;
   select jsonb_build_object('name',left(activity->>'name',80),'exercises',
    coalesce(jsonb_agg(left(v #>> '{}',80) order by ord),'[]'::jsonb)) into snapshot
   from jsonb_array_elements(activity->'exercises') with ordinality as x(v,ord) where jsonb_typeof(v)='string';
  end if;
  update gq_social.friend_activity set live=snapshot,live_until=case when snapshot is not null then now()+interval '2 minutes' end
   where person=me and sharing;
  return jsonb_build_object('sharing',coalesce((select sharing from gq_social.friend_activity where person=me),false));
 elsif op is distinct from 'list' then raise exception 'Action unavailable.';
 end if;
 return jsonb_build_object('sharing',coalesce((select sharing from gq_social.friend_activity where person=me),false),
 'people',coalesce((
 select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'sharing',coalesce(a.sharing,false),
  'xp',case when p.id=me or a.sharing then coalesce(t.xp,0) end,
  'workouts',case when p.id=me or a.sharing then coalesce(t.workouts,0) end,
  'live',case when (p.id=me or a.sharing) and a.live_until>now() then a.live end,
  'recent',case when p.id=me or a.sharing then coalesce(r.recent,'[]'::jsonb) end
 ) order by p.name,p.id)
 from gq_social.profiles p left join gq_social.friend_activity a on a.person=p.id
 left join lateral (
  select count(*) filter(where entry_key like 'log:%' and jsonb_typeof(payload->'workout')='object' and jsonb_typeof(payload->'done')='array')*100+
   count(*) filter(where entry_key like 'check:%' and payload='true'::jsonb)*10 xp,
   count(*) filter(where entry_key like 'log:%' and jsonb_typeof(payload->'workout')='object' and jsonb_typeof(payload->'done')='array') workouts
  from public.gymquest_progress where user_id=p.id and (p.id=me or a.sharing)
 ) t on true
 left join lateral (
  select jsonb_agg(to_jsonb(logs)-'created_at' order by logs.day desc, logs.created_at desc) recent from (
   select left(x.payload->>'day',10) as "day",left(x.payload->'workout'->>'name',80) name,
    jsonb_array_length(x.payload->'done') sets,x.created_at,
    coalesce((select jsonb_agg(left(m->>'name',80) order by ord)
     from jsonb_array_elements(case when jsonb_typeof(x.payload->'workout'->'moves')='array'
       then x.payload->'workout'->'moves' else '[]'::jsonb end) with ordinality as y(m,ord)
     where ord<=50 and jsonb_typeof(m->'name')='string'),'[]'::jsonb) exercises
   from public.gymquest_progress x where x.user_id=p.id and (p.id=me or a.sharing)
    and x.entry_key like 'log:%' and jsonb_typeof(x.payload->'workout'->'name')='string'
    and jsonb_typeof(x.payload->'done')='array' and x.payload->>'day' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   order by x.payload->>'day' desc,x.created_at desc limit 5
  ) logs
 ) r on true
 where p.id=me or gq_social.friends(me,p.id)
 ),'[]'::jsonb));
end;
$$;
revoke all on function public.gymquest_friend_activity(text,boolean,jsonb) from public, anon, authenticated;
grant execute on function public.gymquest_friend_activity(text,boolean,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
