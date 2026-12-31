Start Vite with an isolated fixture, not production credentials:
`VITE_SUPABASE_URL=https://fitness-fixture.invalid VITE_SUPABASE_PUBLISHABLE_KEY=fixture npm run dev -- --host 127.0.0.1 --port 4185`.
Then run `CHROMIUM_EXECUTABLE=/path/to/chromium python tests/fitness-sync-smoke/run.py`.
The harness uses the real encrypted cache and progress sync with mocked PostgREST.
Actual database RLS and constraints are tested separately in fitness-goals.sql.
