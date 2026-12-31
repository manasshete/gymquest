# Fitness goals and food diary

Open Home, Workouts, Progress or Profile → **Fitness goals & nutrition**. Users
can choose their own goal, days, training experience, equipment, age, height,
weight and usual activity. Sex is optional and used only for the energy
equation, not for BMI or exercise selection. Nothing is required at sign-in.

- BMI = kilograms / metres². Standard adult categories are shown only from
  age 20; this is a screening estimate, not a diagnosis or body-fat measure.
- Optional energy estimate: Mifflin–St Jeor resting energy multiplied by a
  rough activity factor (1.25/1.4/1.6/1.8), rounded to 50 kcal. For eligible
  adults, the initial muscle-building or fat-loss estimate adjusts by at most
  200 kcal; maintenance applies to other goals. No reduction below BMI 20 or
  after reaching a weight-loss target. No automatic estimate beyond validated
  age range, when sex is unspecified, when disabled, at BMI below 18.5, or
  if the result falls outside the conservative 1,600–4,500 estimate range.
  These are guardrails for the feature, not universal safe-intake limits.
  Do not use automated targets during pregnancy, breastfeeding, recovery
  from disordered eating or clinician-directed dietary care.
- Goal weight and personal protein target are optional. No automatic target
  for minors; no attempt to infer a body-fat percentage or promise a weight
  change deadline. No calorie rewards or exercise compensation.
- Recommended schedules reuse the tested Trainer generator (goal,
  equipment, experience, number of days). BMI alone never selects training
  intensity. Preview, save routines only, or confirm applying the schedule.
  Existing saved workouts, date-specific overrides, skill plans and history
  remain intact. Applying while a session is active is disabled.
- Add, edit or remove food entries for a selected day. Calories and optional
  protein are label/manual estimates; unlogged days are not zero intake.
  A seven-day history is available; targets apply to today, not retrospectively.
  No verified food database, barcode scanning or exercise calorie-burn sensor.
- The existing body-measurement history supplies the latest logged weight.
  Editing non-weight profile fields does not create a weigh-in.
- Signed-in account profile and each food entry sync through the existing
  encrypted local cache and owner-only progress table; deletion is a synced
  tombstone. Independent food entries merge; edits to the same entry use the
  last successful write. Guest data stays local. Food entries and measurements
  are not shared with friends. Clearing the fitness profile does not delete
  existing food or measurement history. Each food entry can be removed.
  Routine definitions sync via the existing library system; the active
  repeating schedule remains device-local.

## Sources
- [CDC BMI: formula, use and limitations](https://www.cdc.gov/bmi/about/index.html)
- [Mifflin et al. (1990), original resting energy equation](https://pubmed.ncbi.nlm.nih.gov/2305711/)
- [NIDDK Body Weight Planner: eligible population and limitations](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner)
- [Physical Activity Guidelines for Americans](https://odphp.health.gov/sites/default/files/2019-09/Physical_Activity_Guidelines_2nd_edition.pdf)

## Checks
- Unit tests: `npm test`, including fitness profile validation, BMI/energy,
  daily totals, recommendation mapping, private sync and deletion.
- SQL: `tests/fitness-goals.sql` in a disposable migrated database. Covers
  owner access, another account denial, input validation and tombstones.
- Browser: `CHROMIUM_EXECUTABLE=/path/to/chromium python tests/fitness-goals-smoke.py`.
  Uses local guest fixtures only. No physical device test implied.
