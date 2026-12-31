# Routine sync integration
Run the real hooks and routine screen in isolated browser contexts (not live accounts).

```sh
VITE_SUPABASE_URL=https://library-fixture.invalid VITE_SUPABASE_PUBLISHABLE_KEY=test-fixture-only npm run dev -- --host 127.0.0.1 --port 4185
CHROMIUM_EXECUTABLE=/path/to/chromium python tests/library-sync-smoke/run.py
```

Requires Python Playwright and Chromium. Requests are intercepted in each
browser context; the fixture cannot write to production. The actual SQL schema,
key checks, conflict mode and RLS are tested independently by applying the
repository migrations in a disposable PostgreSQL database and running
`tests/library-sync.sql`. Test authentication is provided by the disposable
database's auth fixture; push and external integrations are disabled there.
