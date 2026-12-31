begin;
-- Extend the existing private per-account store. No new grants, social reads,
-- table rewrites, log changes or public visibility. Old clients ignore new keys.
alter table public.gymquest_progress
  drop constraint gymquest_progress_entry_key_check,
  add constraint gymquest_progress_entry_key_check check (
    (length(entry_key) <= 128 and (
      entry_key ~ '^(log|habit|check):[a-zA-Z0-9:_-]+$'
      or entry_key ~ '^focus:[a-zA-Z0-9_-]+$'
      or entry_key ~ '^focusday:[a-zA-Z0-9_-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or entry_key ~ '^measure:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    ))
    or entry_key ~ '^(libroutine|libfolder|libassign):[a-zA-Z0-9_-]{1,120}$'
    or entry_key ~ '^libexercise:([0-9a-f]{2}){1,160}$'
  );

-- NULL means a durable deletion, not an absent record. First-time imports
-- use ON CONFLICT DO NOTHING so they cannot resurrect tombstoned IDs.
alter table public.gymquest_progress
  add constraint gymquest_progress_library_payload_check check (
    entry_key !~ '^lib(routine|folder|assign|exercise):'
    or payload is null
    or (
      jsonb_typeof(payload) = 'object'
      and octet_length(payload::text) <= 131072
      and case
        when entry_key like 'libroutine:%' then
          jsonb_typeof(payload->'id') = 'string'
          and payload->>'id' = split_part(entry_key, ':', 2)
          and jsonb_typeof(payload->'name') = 'string'
          and jsonb_typeof(payload->'minutes') = 'number'
          and jsonb_typeof(payload->'moves') = 'array'
        when entry_key like 'libfolder:%' then
          jsonb_typeof(payload->'id') = 'string'
          and payload->>'id' = split_part(entry_key, ':', 2)
          and jsonb_typeof(payload->'name') = 'string'
        when entry_key like 'libassign:%' then
          jsonb_typeof(payload->'folderId') = 'string'
          and payload->>'folderId' ~ '^[a-zA-Z0-9_-]{1,120}$'
        when entry_key like 'libexercise:%' then
          jsonb_typeof(payload->'name') = 'string'
          and jsonb_typeof(payload->'muscle') = 'string'
          and jsonb_typeof(payload->'equipment') = 'string'
          and payload->'custom' = 'true'::jsonb
        else false
      end is true
    )
  );
notify pgrst, 'reload schema';
commit;
