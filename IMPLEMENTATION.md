# GymQuest premium overhaul — implementation plan

## Calisthenics on the 1.9.1 baseline

Workouts → Calisthenics opens six skill paths with 35 levels and two beginner workouts. See the [implementation plan](docs/CALISTHENICS.md). The route uses the existing Workouts tab. The module creates ordinary workout snapshots at preview time, with stable IDs and unique log IDs at finish. It never inserts templates into the routine library or writes the weekly plan, swaps or gym goal.

The optional `Data.practice` field keeps a goal, chosen levels, readiness checks, self-reports and one date per skill in the existing local account cache. Dates appear in the directory without notification scheduling. The signed-in progress queue syncs finished logs through the existing owner-scoped policy. No SQL migration is needed. A different device can derive history from those logs and choose its own levels.

The dashboard uses completed sets from known practice IDs. It groups best recorded sets by exercise and unit, counts distinct practice days in the last 28 days and shows up to eight recent sessions and trend points. A partial session counts once. A completed set without a measurement contributes no personal best. The exercise note carries assistance details, so users should compare like-for-like conditions.

The release uses the existing web build and Vercel signing step. Android 1.9.1 receives the signed page through its normal updater. The APK, trust anchor and signing identity are retained.

**Goal:** an original, polished fitness product with comprehensive feasible parity. No production replacement before an integrated, tested release gate. Retain 1.9.0 accounts, local encrypted cache, Supabase progress and private social workflows, APK signing trust anchor and Android deep links.

## Release workstreams
1. **Benchmark and audit** — complete baseline research and source audit: [Hevy](docs/research/hevy-benchmark.md), [GymQuest](docs/research/gymquest-baseline.md), [feature parity](FEATURE_PARITY.md). Native screenshots and exact Hevy animation timings not measured.
2. **Foundation/design** — semantic token system, appearance, responsive navigation, reusable sheets/buttons/form states, accessible loading/errors, reduce motion, baseline visual evidence. Integrated and responsive-browser verified.
3. **Workout fundamentals** — backward-compatible set metadata, index mapping, replacement/reorder safeguards, active persistence, rest timers, notes, finish validation. Integrated and browser/model verified. Keep old shared session protocol until safe compatible version.
4. **Routines/library** — folder, duplication, validated share/import, exercise catalog, filters/custom exercises/history; document provenance. Integrated and browser/model verified; private routine/folder/custom exercise sync implemented using the existing progress queue with separate entity IDs and tombstones. Production migration required. Owner requested simple cards: no visible duplicate, share or move-to-folder actions; existing routine data is preserved.
5. **Analytics/measurements** — real log-derived totals, PR/e1RM, charts, muscle distribution, private measurement sync; additive data migration. Integrated, disposable RLS and browser verified.
6. **Social and privacy** — preserve existing calls, XP and challenges, opt-in feed, add follow lists/comments/likes and notifications with auth/RLS and moderation rules. Integrated likes/comments, connections and activity inbox; report/block and richer post visibility remain open.
7. **Settings, coach and accessibility** — unit conversions canonical storage, persistence, import/export, account flows, safe history-informed progressive overload; model-driven coach contingent on actual backend configuration; no fake AI. Integrated manual theme, unit conversions, rest preference, backup/import and real rules-based coach; hosted AI and account-management expansion remain open.
8. **Native and integrations** — Android physical device test and matching signed APK, iOS native feasibility/setup, Health Connect/HealthKit real consent, widgets/watch/BLE/Strava as platform permits. Planned; hardware/platform access required.
9. **Release certification** — run functional, SQL, E2E and device tests, capture before/after every view; verify deployment and rollback, migration compatibility and signed HTML. No incomplete features shipped.

## Integration rules
- Do not copy Hevy assets, proprietary layouts or descriptions. Use original GymQuest visual identity.
- Existing data fields remain readable and optional new fields tolerate old rows. No destructive migrations. No silently public profile or health data. Metrics must be derived from real log records; explain gaps rather than invent values.
- Keep production branch separate from feature implementation. Test database/RLS with disposable fixtures. Never use real user data/screenshots for testing. Follow migration first, preview, main, verify actual signed web content; new APK only when signed with existing cert.
- Mark status based on tests, not writing code. Update FEATURE_PARITY.md, DESIGN_SYSTEM.md and TESTING.md throughout.

## Release candidate scope and next milestones
Core web candidate combines the original Questline system, opt-in onboarding, logging, routines, 88 exercise entries, original muscle maps, analytics, measurements, friends/home feed, like/comment and follower management, activity inbox, settings, and local-history coach. No native code changed; existing signed Android clients receive mobile content after production verification. Do not claim a new APK version.
Remaining technically/legally constrained work: native Health Connect/iOS HealthKit, watches/widgets/Strava/BLE, native iOS app/signing, real device test and FPS profiling, full exercise media catalog, synchronized schedule/preferences and legacy pre-sync deletions, advanced sheet/swipe/haptics, complete account management and social safety moderation, actual model-provider-backed AI. These are not shown as working features without implementation and validation.


## Private library synchronization

Migration `202612310013_library_sync.sql` adds routine, folder, assignment and custom-exercise keys to the existing owner-only progress table. It does not add public grants or touch logs and social records. Existing Android/web clients ignore unknown keys; update both devices before editing from both. Encrypted legacy account caches import only missing locally added/edited entities once; untouched preloaded routines need no upload. Imports cannot overwrite existing records or deletion tombstones. New changes are queued offline individually and retried by the existing progress sync. Independent entity changes merge; simultaneous edits to the same entity use the last successful explicit server write. No whole-library overwrite is performed. Deleted folders unfile their routines; deleted routine IDs clear only corresponding schedule references, never active sessions or historical logs. The weekly plan and date overrides otherwise remain local, as do preferences and skill choices. Routine order is local. Existing deletions before this migration cannot reliably be inferred from missing old cache values; those are not automatically uploaded as deletions.

The migration is additive to the data model and backward compatible with older clients; release migration first, then signed web content. Local test role isolation, import conflict/tombstone, model and browser coverage must pass before production; no live account data is used for tests.


## Exercise video guides
Shared playback for workout previews, active logging, the exercise picker/library and Calisthenics. The 115 bundled audio-free MP4s cover the 88-entry catalog, built-in schedules and all 36 distinct skill/practice movements. They comprise 26 licensed filmed clips, 20 expressly labeled synthetic clips and 69 original illustrated motion guides; see [source credits](docs/EXERCISE_VIDEO_CREDITS.md). The player has explicit controls, no autoplay or external fetches, and releases its local Blob URL when closed. Unsupported custom exercise names are not given fake demonstrations. The signed Android page is checked against the native 12 MiB cap. No workouts, logs, plans, data sync or native permission changes.

## Fast between-set logging (community feedback)
The focused strength-workout view offers one large, reachable action for the next unfinished set. It proposes the last completed working set of that same exercise, or the matching recorded set from the previous session. The exact load and repetitions are visible before confirmation; planned rep targets, missing records, timed/distance activities, RPE and special-set metadata are never silently copied. Editing either suggested measurement retains the other until the user changes it. A confirmed tap writes actual canonical values, completes the set and uses the existing rest/superset policy in one state update. Undo restores the prior draft and only the rest timer created by that tap. A short debounce guards accidental duplicate taps. No database migration or new native permission is involved.
