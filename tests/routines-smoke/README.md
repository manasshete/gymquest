# Mobile-width routine library smoke test

This optional browser check requires Python Playwright and a Chromium installation. Start the Vite dev server without Supabase environment variables (guest mode; do not use production accounts).

```sh
npm run dev -- --host 127.0.0.1 --port 4185
# In another terminal:
GYMQUEST_TEST_URL=http://127.0.0.1:4185 python tests/routines-smoke/test_library.py
```

Set `CHROMIUM_EXECUTABLE` if using a non-default Chromium installation and `GYMQUEST_SCREENSHOT` to capture the exercised picker. Test data remains in a disposable browser context, not on the user's account. The check covers folder creation/removal, assignment, duplication, routine text export/import, persistence of a custom exercise across reloads, and browsing exercise details/history independently.
