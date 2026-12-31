# Activity inbox mobile UI smoke
Uses the actual inbox component with an entirely local, disposable RPC fixture; no production events, users or notifications are accessed. The `tests/activity-inbox.sql` suite separately verifies PostgreSQL identity and privacy checks.

Start Vite with fake local environment variables in the same network namespace:

```sh
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=fixture npm run dev -- --host 127.0.0.1 --port 4183
python tests/activity-inbox-smoke/run.py
```

Use Python Playwright with its Chromium, or provide an installed executable via `GYMQUEST_CHROMIUM_PATH`. Set `GYMQUEST_INBOX_SCREENSHOT` to save an optional screenshot.
