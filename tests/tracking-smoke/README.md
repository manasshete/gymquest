# Advanced workout browser smoke

Run only against an isolated guest-mode GymQuest development server (no Supabase credentials) with Python Playwright and a compatible Chromium installed:

```sh
npm run dev -- --host 127.0.0.1 --port 4183
# In another terminal:
python tests/tracking-smoke/browser.py
```

Optional environment variables: `CHROMIUM_PATH` points to an existing Chromium executable, `GYMQUEST_TEST_URL` overrides the local server origin, and `GYMQUEST_SCREENSHOT` writes the end-of-test summary screenshot.

The test creates an isolated browser profile, enters actual workout values, validates superset/rest behavior, reorders exercises and verifies remapped values, records weight/reps/set type/RPE/distance/duration, reloads an unfinished workout, and saves it to history. It asserts that the original saved routine was not modified and no browser runtime errors occurred. It does not test real-device gestures, push notifications, or signed-in Supabase synchronization.
