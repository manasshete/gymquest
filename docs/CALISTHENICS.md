# Calisthenics implementation plan

Baseline is main at 7a42905. Workouts lists the routine library and split chooser. A new link will open a nested Workouts route with a skill directory, individual paths and short sessions. The weekly plan, day overrides, saved routines and profile goal stay independent.

- Define six paths with permanent skill and stage keys. Map each practice to an ordinary Workout with a reserved ID. Use the same preview, active session, previous-set values, interval and rest timers, notes, summary, history and XP as gym sessions.
- Reuse the catalog for matching exercise names and the analytics completed-set validator for practice records. Keep repetitions and seconds separate. Show per-exercise best sets, recent logged values and practice days. Never advance a level from a log.
- Store the selected goal, current stages, readiness checks, self-reports and practice dates in the optional local Data snapshot. This follows the account-specific encrypted cache and guest isolation. Dates are personal plans, without push reminders. Finished sessions use the existing authenticated log queue, keyed by user and log ID. No new tables, sync keys or migrations are required.
- Test the six-day split, offline recovery, sync retries, export, narrow layouts and both themes. Verify production Android metadata and the signed payload using the bundled trust anchor. Release web content through main with the existing Vercel signing configuration. Keep the 1.9.1 APK.

Readiness suggestions are coaching prompts, not validated thresholds. General guidance on warming up, technique and stopping with pain follows [Mayo Clinic](https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842). Advanced practice calls for qualified supervision and a safe setup.
