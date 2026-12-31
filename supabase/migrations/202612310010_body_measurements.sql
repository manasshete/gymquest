begin;
-- Same owner-only storage, conflict handling and deletion tombstones as workout logs.
-- No new grants, public endpoints, shared summaries or analytics telemetry.
alter table public.gymquest_progress
  drop constraint gymquest_progress_entry_key_check,
  add constraint gymquest_progress_entry_key_check check (
    length(entry_key) <= 128 and (
      entry_key ~ '^(log|habit|check):[a-zA-Z0-9:_-]+$'
      or entry_key ~ '^focus:[a-zA-Z0-9_-]+$'
      or entry_key ~ '^focusday:[a-zA-Z0-9_-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or entry_key ~ '^measure:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

-- Validate measurement payloads only, leaving all existing row types unchanged.
-- The null payload represents a user-deletion that remains synced across devices.
create function gq_social.gymquest_valid_measurement(entry_key text, payload jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
set datestyle = 'ISO, YMD'
as $$
declare
  field text;
  value jsonb;
  value_number numeric;
  field_count integer := 0;
begin
  if entry_key not like 'measure:%' or payload is null then return true; end if;
  if pg_catalog.jsonb_typeof(payload) <> 'object' or
     pg_catalog.jsonb_typeof(payload -> 'day') is distinct from 'string' or
     payload ->> 'day' is distinct from pg_catalog.split_part(entry_key, ':', 2) then
    return false;
  end if;
  begin
    if (payload ->> 'day')::date::text <> (payload ->> 'day') then return false; end if;
  exception when invalid_datetime_format or datetime_field_overflow then return false;
  end;
  for field, value in select item.key, item.value from pg_catalog.jsonb_each(payload) item loop
    if field = 'day' then continue; end if;
    if field not in ('weightKg','waistCm','chestCm','hipsCm','armCm','thighCm') or
       pg_catalog.jsonb_typeof(value) <> 'number' then return false; end if;
    value_number := (value #>> '{}')::numeric;
    if value_number <= 0 or value_number > (case when field = 'weightKg' then 1000 else 500 end) then
      return false;
    end if;
    field_count := field_count + 1;
  end loop;
  return field_count > 0;
end;
$$;
revoke all on function gq_social.gymquest_valid_measurement(text, jsonb) from public, anon;
grant execute on function gq_social.gymquest_valid_measurement(text, jsonb) to authenticated;
alter table public.gymquest_progress
  add constraint gymquest_progress_measurement_payload_check
  check (gq_social.gymquest_valid_measurement(entry_key, payload));
notify pgrst, 'reload schema';
commit;
