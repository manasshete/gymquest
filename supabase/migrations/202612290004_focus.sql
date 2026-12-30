begin;
alter table public.gymquest_progress
  drop constraint gymquest_progress_entry_key_check,
  add constraint gymquest_progress_entry_key_check check (
    length(entry_key) <= 128 and (
      entry_key ~ '^(log|habit|check):[a-zA-Z0-9:_-]+$'
      or entry_key ~ '^focus:[a-zA-Z0-9_-]+$'
      or entry_key ~ '^focusday:[a-zA-Z0-9_-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );
commit;
