# Mobile social feed UI smoke

This test exercises the actual GymQuest Friends page in Chromium at a 390px mobile viewport with disposable fixture responses. It does not log into production or create actual posts, follows, or comments. The independent `../social-engagement.sql` suite tests the real PostgreSQL functions and permission boundaries.

1. Install Python Playwright and its Chromium browser (or set `GYMQUEST_CHROMIUM_PATH` to an installed compatible Chromium executable).
2. Start Vite with **only fake local configuration** in the same network namespace: `VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=fixture npm run dev -- --host 127.0.0.1 --port 4182`.
3. Run `python tests/social-feed-smoke/run.py`. Optional `GYMQUEST_SOCIAL_SCREENSHOT=/tmp/social-feed.png` captures the final fixture screen.

Checks: like and unlike, write and remove a comment, open athlete profile, follow/unfollow, remove follower, and no horizontal overflow. The test is intentionally independent of real data and does not assert live push delivery or native Android/iOS behavior.
