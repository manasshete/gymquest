-- One row per workout, habit definition, or daily check. Null payloads retain deletions
-- so an older device cannot recreate records during its first upload.
create table public.gymquest_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_key text not null check (entry_key ~ '^(log|habit|check):[a-zA-Z0-9:_-]+$' and length(entry_key) <= 128),
  payload jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, entry_key)
);

alter table public.gymquest_progress enable row level security;
revoke all on public.gymquest_progress from public, anon, authenticated;
grant select, insert, update on public.gymquest_progress to authenticated;

create policy "Account owns progress" on public.gymquest_progress
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
