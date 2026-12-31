# GymQuest — functional parity tracker
**Baseline audit: 31 December 2026.** Intent: meet the functional quality of Hevy without copying branding, artwork, layout, copy or proprietary assets. Read [official-source benchmark](docs/research/hevy-benchmark.md) and [baseline code and every screen audit](docs/research/gymquest-baseline.md). Those reports document source links, evidence scope and detailed screen-level gaps. Public product research is not a native device hands-on test.

Status: **Existing** means baseline code exists (not a physical-device claim); **In progress** means implementation underway, not shipped; **Partial** means a real subset exists; **Open** means not implemented; **Platform** means unavailable without native and external service setup; **Verified** requires integration + tests on this branch. Never mark an unfinished feature complete.

| Domain | Capability | Baseline | Overhaul status |
|---|---|---|---|
| Calisthenics | Six paths, 35 levels, two starter sessions, equipment filter and coaching cues | Open | Verified in mobile Chrome and model tests. All 36 distinct movements now have offline video or clearly labeled illustrated motion guides; physical Android verification remains open. |
| Calisthenics | Skill goals, readiness checklist, manual levels and practice dates | Open | Verified device-local choices. One date per skill, without reminders. Unlocks are self-reported. |
| Calisthenics | Reps, holds, previous values, session history, best sets and consistency | Partial | Verified with real browser logging, recovery and sync fixtures. History uses practice workout IDs. Physical Android testing remains open. |
| Logging | Live weight/reps, editable unfinished sets, previous values, notes | Existing | Verified in browser and model tests |
| Logging | Set type (warm-up/failure/drop), RPE, time, distance | Open | Verified, backwards-compatible optional fields |
| Logging | Supersets, safe reorder/replace, configurable persistent rest | Partial | Verified for solo sessions; shared workout shapes protected |
| Logging | Crash recovery, offline cache, progress sync | Partial | Browser reload/recovery and sync serialization verified; native process-kill not tested |
| Logging | Session notes, finish confirmation, edit summary, PRs | Partial | Verified log note edit, PR summary, save as routine; full historical set editing open |
| Library | Routine CRUD, schedule, split plans, explorer | Existing | Verified in existing and browser tests |
| Library | Folders, duplicate, share/import routines | Open | Folder filtering/create/delete and JSON import verified; per-card duplicate/share/move controls removed at owner request; existing metadata preserved; private per-entity routine/folder synchronization verified in tests, production migration required |
| Library | Comprehensive exercises, custom templates, primary+secondary muscle metadata, filters, history | Partial | Verified 88 catalog exercises and custom templates; private custom templates sync verified in tests, not exhaustive |
| Library | Original/licensed visual demonstrations + true muscle visualization | Partial | 115 offline video guides cover all 88 catalog exercises and built-in plans; filmed, synthetic, and original illustrated movement guides are labeled separately. Existing stills are playback fallbacks; no videos for unknown custom movements. |
| Analytics | Calendar, frequency, duration and volume, interactive ranges | Partial | Verified real log-derived charts and calendar drilldown |
| Analytics | Strength trend, e1RM and PRs, muscle group distribution | Open | Verified; warmups excluded from working volume and strength PRs |
| Analytics | Private body measurements, historical trend | Open | Verified six supported measurements, private sync and RLS; production migration required |
| Social | Accepted friends, profile, activity, XP, calls, chats/groups | Existing | Preserve privacy, regressions and deep links |
| Social | Discovery, follows, explicit workout feed posts | Partial | Verified opt-in Home and Friends feeds, follow/remove |
| Social | Weekly friend workout XP battle and shared target | Existing on PR #3 | Live since Dec 31, signed web update verified |
| Social | Likes, comments, follower lists, detailed post views, routine sharing | Open/partial | Verified likes/comments/profile and owner-scoped connections, routine JSON import retained; per-card sharing removed at owner request; richer post detail/replies open |
| Social | Notification inbox, moderation, report/block, per-post visibility | Partial | Verified bounded in-app inbox/read receipts, comment removal; report/block and finer visibility open |
| Settings | Account login/reset/signout, notification preferences | Existing | Regression required |
| Settings | Theme, weight/distance units, timer defaults | Partial | Verified per-device preferences, canonical storage and unit roundtrip |
| Settings | Data import/export, privacy controls, account management | Partial | Verified append-only workout JSON and safe CSV export; account deletion/change credentials and other formats open |
| Integrations | Health Connect, Apple HealthKit, wearables, Strava, widgets, BLE HR | Platform | Open, no fake connection UI |
| Coach | Personalized equipment, experience and frequency rule-based trainer | Existing | Keep; do not mislabel as AI |
| Coach | History-based progressive overload, recovery insights, adaptive suggestions | Open | Verified history-derived conservative recommendations and calendar recovery guidance; no readiness score |
| Coach | Hosted model-driven analysis | Open | Needs provider integration, consent, server-only keys, output validation |
| Design | Cohesive typography, surfaces, color, nav, dialog states | Partial | Verified Questline design across responsive routes/themes; optional onboarding and branded startup |
| Motion | Reduced motion, accessible microinteractions, completion states | Partial | Verified CSS reduced-motion/feedback and browser workout achievements |
| Motion | Gestural sheets, draggable reorder, chart transitions, skeleton states, haptics | Partial | Reorder interaction and charts implemented; advanced sheets, native haptics and performance measuring open |
| Native | Android signed updates, notifications, permission bridge | Existing | Verify update/real device |
| Native | Native iOS, 60 FPS on mid-tier actual devices | Platform | Unverified; no iOS target |

## Core release status

Core web and signed Android content release candidate; native APK version remains 1.9.0 until a native build is required. Routine library sync extends the existing owner-only progress queue; plan selection and preferences remain device-local. Full parity is **not** claimed. Native integrations, external AI provider, physical-device tests, comprehensive catalog/media, advanced gestures and complete account/moderation work remain separate gates.

## Additional benchmark items
- Plate calculator, ramped warm-up calculator, prior values by routine or all history, yearly records and monthly/yearly reports.
- Explicit exercise measurement classes and canonical units; warm-up exclusion and truthful strength vs estimated values.
- Workout post details, social comparison, follow requests, exercise/gym leaderboard, optional opt-in gym tagging (never silently infer location).
- Import validated Strong-compatible CSV, export private records, wearables/BLE/health integrations only if authorized on real devices.
- Lock-screen live controls, widgets and device-specific haptics are distinct native work.

## Screen quality gate
All 26 requested screens and additional discovered routes are tracked in the [screen audit](docs/research/gymquest-baseline.md#screen-by-screen-inventory-and-target-roadmap).
Each must be checked at 320, 390, 768 and desktop widths, light/dark/large-text/reduced-motion, keyboard and screen-reader navigation. For real data workflows check auth, cancellation, loading/empty/error, offline and retry. Native permissions/background/refresh require actual device tests.

## Goal-based GymQuest nutrition extension
Optional fitness profile, BMI screening, conservative energy estimates, target weight,
user-entered protein goals, manual dated food diary, and target-oriented training
recommendations implemented alongside existing routines. See [Fitness Goals](docs/FITNESS_GOALS.md).
No food lookup/database, calorie burn sensor, or health-platform integration is implied.
