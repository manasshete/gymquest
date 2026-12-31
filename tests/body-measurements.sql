-- Apply normal migrations first. Run against a disposable database or inside
-- a rollback. Verify payload validation and actual authenticated RLS behavior.
begin;
insert into auth.users(id,email) values
  ('a1000000-0000-0000-0000-000000000001','measurement-a@example.invalid'),
  ('a1000000-0000-0000-0000-000000000002','measurement-b@example.invalid');

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
insert into public.gymquest_progress(user_id, entry_key, payload) values
  ('a1000000-0000-0000-0000-000000000001','measure:2026-12-30','{"day":"2026-12-30","weightKg":61.2,"waistCm":79}');
do $test$
begin
  if (select payload->>'weightKg' from public.gymquest_progress where entry_key='measure:2026-12-30') is distinct from '61.2' then
    raise exception 'Own measurement unavailable';
  end if;
  begin
    insert into public.gymquest_progress(user_id,entry_key,payload) values
      ('a1000000-0000-0000-0000-000000000002','measure:2026-12-29','{"day":"2026-12-29","weightKg":50}');
    raise exception 'Foreign measurement write succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.gymquest_progress(user_id,entry_key,payload) values
      ('a1000000-0000-0000-0000-000000000001','measure:2026-12-29','{"day":"2026-12-28","weightKg":50}');
    raise exception 'Wrong payload date accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.gymquest_progress(user_id,entry_key,payload) values
      ('a1000000-0000-0000-0000-000000000001','measure:2026-12-29','{"day":"2026-12-29","weightKg":"50"}');
    raise exception 'Wrong payload type accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.gymquest_progress(user_id,entry_key,payload) values
      ('a1000000-0000-0000-0000-000000000001','measure:2026-02-30','{"day":"2026-02-30","weightKg":60}');
    raise exception 'Impossible date accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.gymquest_progress(user_id,entry_key,payload) values
      ('a1000000-0000-0000-0000-000000000001','measure:2026-12-29','{"day":"2026-12-29","other":2}');
    raise exception 'Unknown measurement field accepted';
  exception when check_violation then null;
  end;
end
$test$;

-- An independent authenticated account still cannot see the first user's row.
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000002',true);
do $test$
begin
  if exists(select from public.gymquest_progress where entry_key='measure:2026-12-30') then
    raise exception 'Another account read private measurements';
  end if;
end
$test$;
insert into public.gymquest_progress(user_id,entry_key,payload) values
 ('a1000000-0000-0000-0000-000000000002','measure:2026-12-30','{"day":"2026-12-30","weightKg":65}');
do $test$
begin
  if (select count(*) from public.gymquest_progress where entry_key='measure:2026-12-30') <> 1 then
    raise exception 'Own measurements should remain distinct';
  end if;
end
$test$;

-- Deletion is an account-owned tombstone; older devices cannot restore it.
update public.gymquest_progress set payload=null where entry_key='measure:2026-12-30';
do $test$
begin
  if not exists(select from public.gymquest_progress where entry_key='measure:2026-12-30' and payload is null) then
    raise exception 'Tombstone not retained';
  end if;
end
$test$;
reset role;
rollback;
