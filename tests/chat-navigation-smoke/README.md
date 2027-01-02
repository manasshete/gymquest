# Chat navigation regression

The focused Friends directory must not hide the full-screen conversation. This test signs into disposable fixture accounts in an actual browser and intercepts the fake Supabase transport. No production user, messages, or servers are used.

Run in the same local network namespace:
```sh
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=fixture npm run dev -- --host 127.0.0.1 --port 4182
CHROMIUM_EXECUTABLE=/path/to/chromium python tests/chat-navigation-smoke/run.py
```
For a portable build, build with the same fixture values, run `node scripts/portable.mjs dist/mobile.html`, serve dist, and set `GYMQUEST_CHAT_URL=http://127.0.0.1:4182/mobile.html`.

Checks: direct friend chat visible and composer usable; fixture send confirmed once; details open/close; list and bottom navigation return; group conversation and browser back; deep links and reload; a pending invitation never reads chat. The regression failed before this fix because the full-screen conversation was present in the DOM but its parent was `display: none`. Runs at 320px dark, 430px light and 1280px dark.
