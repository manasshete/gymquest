# Coach and training insights

Implemented locally as a deterministic recommendation engine, not an AI integration. All computation is based on the athlete's private local view of saved workout records. No network requests or health credentials are required.

- Last seven calendar days compared with the prior seven: distinct training days, completed sets, recorded workout duration, known-load working-set volume, and actual timed/distance data when present. Unchecked or missing values are not counted as performance. The engine excludes warm-ups from working-set volume; an explicit zero added load is not the athlete's bodyweight.
- Rep progression requires two independent recent sessions (under 28 days old), matching planned rep range and working-set count, a consistent known load, complete working sets, and no high recorded effort/failure/drop sets. Consider one extra controlled rep inside the existing range at the same load; consider the smallest available load increase (maximum 5%) only after all working sets hit the upper bound twice. The text conditions any increase on comfort and controlled form. There is no automated training plan adjustment; unusual, insufficient, stale, or incomparable data produce hold/log suggestions.
- Consecutive workout dates are a calendar signal only. They cannot assess physical readiness or physiological recovery. No invented readiness/recovery score, health diagnosis, or personalized injury treatment.
- The existing deterministic trainer remains unchanged; recommendations are surfaced below the generation controls in TrainerPanel. Existing stored history and plan schema are unchanged.

## Future AI work (not implemented or advertised)

A real AI workout review could be a distinct opt-in workflow after an authorized inference provider is configured. Send a minimal, user-approved, privacy-safe aggregate (not email, notes, account identity, medical or image data) to a protected server endpoint with authentication, input-schema validation, rate limits, spend limits and no provider keys in the browser/APK. Ground model output in versioned deterministic workout metrics, surface evidence and uncertainty, let users reject recommendations, and ensure fallback remains useful if inference fails. Do not make clinical, injury, body composition or physiological recovery claims. The current implementation makes no inference API calls.

## Verification

Run `npm test`, `tsc --noEmit`, and `vite build`. Eleven unit tests cover ranges, two-session progression, incomplete/legacy records, warm-ups, RPE/failure/drop, changed targets/loads, stale history, rep progress, bodyweight zero, duration/distance, date-window/dedup/per-side math and date-only rest wording. No real user history modified in tests.
