# Data portability browser smoke

Test against a local **guest-mode** GymQuest development server (without Supabase credentials) after the panel is wired into Profile. Install Python Playwright and Chromium.

```sh
npm run dev -- --host 127.0.0.1 --port 4184
# In a second terminal:
python tests/data-portability-smoke/browser.py
```

Optional variables: `CHROMIUM_PATH` points to an available executable, `GYMQUEST_TEST_URL` overrides the local test origin, and `GYMQUEST_SCREENSHOT` saves an optional screenshot. Every run uses an isolated browser profile and disposable JSON files. No real account or data is accessed.
