# GymQuest release verification log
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
