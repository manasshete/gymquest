# GymQuest release verification log

## Calisthenics on the 1.9.1 baseline

- Node 24.20.0 ran all 86 tests successfully with `npm test`. The new cases cover stable IDs, export and import, measured sets, omitted values, partial sessions, consistency, interval recovery, repeatable levels, the six-day split, sync retry XP and encrypted account isolation.
- `npm run build:web` passed TypeScript, Vite, portable packaging and APK metadata validation. Vite reported a 710 kB main bundle. The isolated ESLint configuration passed with zero errors and one existing unused directive warning in Calls.tsx.
- `tests/calisthenics-smoke.py` passed on a guest production build in Chrome with touch emulation and reduced motion. Both themes passed at 320 × 820 with 125% root text and 430 × 820 with default text. Checks included goal and date selection, equipment filtering, holds, rest, reload recovery, offline finish, history, trends, reps, assistance notes, previous values, active-session protection and unchanged gym plans. Screenshots were reviewed and a narrow card layout issue was fixed before rerunning.
- To repeat the browser checks, serve a guest build with both Vite Supabase variables empty. Point `GYMQUEST_URL` at that server and set `CHROMIUM_EXECUTABLE` for a local Chrome installation. Run the script with Python Playwright. Screenshots go to a temporary directory.
- No schema changes. The account and sync tests use isolated fixtures. Live account writes and physical Android installation were outside this run. Production signing uses the existing server key. Verify downloaded `mobile.gq` and `mobile.html` together with `tests/SignedPageTest.java` and the Android `SignedPage` class.

The following reflects observed checks; fixture tests do not prove live mobile push or physical FPS.

## Baseline — 1.9.0 plus separate workout challenges
- 31 existing Node tests, TypeScript and Vite/portable build passed on the challenge branch.
- Disposable PostgreSQL: acceptance, privacy boundaries, strangers/anon, historical/duplicate/deleted log scores, freeze/rematch/leave; existing friend activity regression passed.
- Mobile width Chromium actual Friends route with isolated transport fixture: invite shared target, cancel, accept XP battle, score refresh, leave; no horizontal overflow.
- Production schema check for challenge migration: RLS, authenticated RPC, anon denied, no raw access, both triggers present.
- Physical-phone ringing and FCM background delivery from 1.9.0 remain unverified. No native iOS target.

## Gates for each overhaul workstream
| Test | Required evidence | Status |
|---|---|---|
| Lint/type/build | Reproducible commands and exit codes | Pending integrated branch |
| Legacy log/model/sync | old JSON, pending edits, duplicate sync, cache recovery | Pending |
| Workout logger | logging types/previous/reorder/replace/timer/notes/finish | Pending |
| Routines/library | folder CRUD/duplicate/import validation/exercise picker | Pending |
| Analytics | correct calculations from known logs, empty states, measurement CRUD + private sync | Pending |
| Social | consent, auth, stranger denial, likes/comments, old call and challenges | Pending |
| Visual | 320/390/768/desktop widths, dark/light/reduced motion, before/after images | Pending |
| Performance | Real device frame timing (target 60 FPS), CPU/memory, slow network | Not measured |
| Accessibility | Keyboard/focus, contrast, touch targets, screen reader, large text | Pending |
| Android | Original certificate match, upgrade without data loss, physical calls | Pending |
| iOS/native integrations | Real build/permissions and device round trips | Blocked until native targets/devices |
| Deployment | DB migrations, production health and signed mobile.gq, APK hash | Pending overhaul |

## Integrated release candidate — 31 December 2026
- TypeScript/Vite/portable build passed; 80 Node tests passed, including legacy logs, advanced logging, routine/folder import, muscle classification, body measurements and sync, coach and preferences, portability safety.
- Lint: isolated TypeScript 6 parser because app compiler uses TS7. Run `npm --prefix tools/lint ci` then `npm run lint`; zero errors and one pre-existing unused eslint-disable warning in Calls.tsx.
- Five disposable PostgreSQL suites together: athletes, social engagement, workout challenges, friend activity, body measurements; activity inbox sixth suite independently passed and integrated test pending.
- Responsive production-build guest route browser checks passed in both themes at 320/390/768/1280 with reduced motion. Mobile tests saved a set and resumed after reload. Final integrated onboarding + kg/lb round trip, configured rest, new record, editable note, new routine in mobile browser passed.
- Advanced tracking and portability mobile browser checks passed against integrated build. Social feed fixture passed actual Friends route with likes/comments/following/follower management, no production account. Independent analytics and muscle-map mobile tests passed with fixture/guest transport.
- Production deployment and native device verification remain a separate tracked release gate.
- Browser evidence uses guest or isolated fixture data; not real athlete records or a claim of physical-device push delivery/60 FPS.

### Owner-only routine library sync (2026-12-31)
- 94 Node tests passed, including new per-entity merging, tombstoned deletion, stale import, independent concurrent edits, malformed row safety, encrypted legacy migration and separate accounts.
- TypeScript and Vite/portable Android web content build passed; ESLint passed with no errors (one existing unused-disable warning in Calls.tsx).
- Disposable PostgreSQL (PGlite, actual repository migrations; HTTP push disabled) passed the library RLS, validation, private-account, tombstone and import-conflict suite plus existing body measurement, friend activity, social engagement, activity inbox, workout challenge and call-ring SQL suites.
- The real RoutineManager/useProgress browser harness exercised independent device caches, imported routine, folder and Unicode-safe custom exercise identity, offline rename and reload/retry, folder deletion and unfiled routine. The REST exchange used an isolated fixture, not production user records.
- Guest mobile routine library and workout split selection/reload regression tests passed. Live two-device authentication/network behavior and native physical-device tests remain separate verification gates.
- Calisthenics mobile regression passed four dark/light 320/430px and enlarged-text combinations; card readability passed all ten 320–1280px dark/light combinations.

### Exercise video guides (2026-12-31)
- 96 Node tests passed, including all 88 library exercises, all built-in workout/program/split exercises and every calisthenics stage or starter mapped by exact normalized name.
- All 115 bundled MP4 files were inspected with ffprobe: H.264, playable durations, video-only (no audio stream). Reviewed sampled start/mid/end frames for every filmed, synthetic and original illustrated clip. Credits and source/license are bundled in the manifest.
- TypeScript, lint (no errors, one pre-existing Calls.tsx warning), Vite and portable builds passed. The local signed-page candidate is 10,739,238 bytes, under Android's 12 MiB limit, now enforced by the signing step.
- Actual Chromium playback passed for the production-format web build **and** portable HTML, 320px dark/430px light: routine video plays and releases on close, playback-error still fallback, exercise-library and Calisthenics videos, including original illustrations, load and play. No external network requests in the isolated guest workflow.
- A physical Android phone was not available to test its decoder directly; the existing APK remains unchanged. The original diagrams are illustrative, not filmed coaching or precise biomechanics.

### Fitness goals and food diary (2026-12-31)
- 102 automated tests pass, including BMI/energy guardrails, target-plan mapping, daily food totals, private account queue/tombstones.
- TypeScript, Vite, portable Android HTML and lint checks passed (one pre-existing Calls.tsx warning).
- Disposable PostgreSQL fitness, measurement and library migration suites pass, including authenticated ownership, invalid inputs and deleted-entry tombstones.
- Mobile-width guest UI/portable HTML tested in both themes; see `tests/fitness-goals-smoke.py`. No physical-device, dietary diagnosis or food-database claims.
- Two-browser `tests/fitness-sync-smoke/run.py` against isolated PostgREST transport passed: profile/food cross-cache sync, offline encrypted reload, independent food entries, deletion and profile removal preserving diary records.

### Fast between-set logging (2027-01-02)
- 118 Node tests passed, including five new cases covering history/current-set selection, explicit empty and manual values, stale candidates, exact unit storage, incomplete/special records, shared/superset rest policy and Undo.
- TypeScript, Vite and portable builds passed. Actual-browser touch smoke tests at 320px dark, 390px light portable HTML and 430px dark confirmed one-tap logging and rest, immediate persisted values, rapid duplicate prevention, reload/recovery, Undo, single-field adjustment retaining the other metric and no horizontal overflow.
- A physical-phone, sweaty-hand timed test is still required before claiming the five-second target in actual gym conditions.
- Existing polished workout UI smoke passed 320px dark, 430px light portable and desktop; lint passed with the single existing Calls.tsx warning.
