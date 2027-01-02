# GymQuest Design System — Questline

## Calisthenics

The Workouts entry opens a nested route using the existing tab highlight. A forest header holds the current goal, and a lime segment marks the selected level. Each path uses a text label and numbered position so color carries no unique information. Readiness checks and self-reported unlocks use native checkboxes. The history bars show actual values with dates and units alongside them.

The layout uses the shared surface, border, field, text and accent tokens. Skill cards stack on narrow screens and can form two columns when space permits. The module inherits reduced motion, preserves 44 px control targets and uses scalable text. Mobile Chrome checks covered both themes at 320 px with 125% root text and 430 px with default text.


Status: foundation implemented on the existing React/Vite UI. Page-specific flows,
new domain features, native iOS and Android device validation must be tracked
separately. This is an original visual system, not a recreation of Hevy.

## Audit and design direction

The existing UI uses dark teal backgrounds, translucent light glass cards,
shadow-heavy pill controls and inconsistent hard-coded colors across forms,
chat, authentication, habit scoring, calls, and friend profiles. Existing
navigation labels disappear on unselected mobile tabs and modal forms can
feel crowded on a phone. Some states rely on color and several controls have
small touch areas. Preserve all existing application actions, local workout
recovery, progress synchronization, authentication and user data.

Questline gives GymQuest a calm, performance-oriented training ledger identity:
neutral deep forest surfaces, crisp off-white labels, an electric lime accent,
and warm amber for achievement/time signals. Use the app's own existing
exercise imagery only; do not reuse competitor artwork, branding or designs.
Prefer clear hierarchy and concise labels over decorative gradients.

## Token system

`src/design-system.css` owns semantic tokens and shared primitives, loaded by
`src/style.css`. Legacy variable aliases remain during the migration; all new
component styles should use the `--gq-*` tokens rather than literal hex values.
CSS specificity is intentionally scoped using `:root` so existing component
styles can retain their layout and stable selectors during the migration.

| Role | Dark | Light | Usage |
| --- | --- | --- | --- |
| Canvas | #101114 | #f1f4ef | Page background |
| Surface | #1b1d23 | #ffffff | Cards, dialogs, navigation |
| Raised | #252830 | #ebf1e9 | Secondary control, grouped items |
| Field | #15171b | #f5f8f3 | Text entry, grouped selector |
| Border | #424650 | #bac8bc | Separators, outlines (not sole focus signal) |
| Text | #f2f4f8 | #172820 | Primary text |
| Secondary | #b8beca | #3d5547 | Body copy |
| Muted | #a4adbb | #4f6758 | Placeholder and subdued descriptions |
| Accent | #b5f276 | #285c39 | Primary action, selected tab |
| Accent ink | #18270f | #ffffff | Text on primary action |
| Success | #83dfa1 | #21633b | Completed set/status |
| Warning | #f5c876 | #855512 | Timer and achievement |
| Danger | #ffb0a5 | #97362a | Error/alert text |
| Danger fill | #a93327 | #a93327 | Destructive action (white text) |

The original forest-green light theme is unchanged. The dark theme uses neutral midnight charcoal surfaces, cool-gray text and the existing lime brand accent.

Theme defaults follow the device `prefers-color-scheme`; explicit
`html[data-theme="light"]` and `html[data-theme="dark"]` override the system.
The manual theme selector is in Profile → Preferences.

Spacing steps: 4, 8, 12, 16, 24 and 32 px. Small controls 10 px radius, cards
16 px, sheets 24 px. Semantic spacing prevents one-off margins. Use DM Sans
Variable, already locally bundled; headings are bolder and more compact,
body copy has 1.6 line height, numeric metrics use tabular numerals. Default
input font 16 px avoids iOS zoom on editing.

## Reusable primitives and usage

- `.card`, `.stat`, `.profileCard`: surface, border, padding, restrained shadow.
- `.primary`, `.secondary`, `.danger`, `.textBtn`: consistent text color,
  component states and approximately 44 px touch target for primary actions.
  Add icon and meaningful accessible label for icon-only actions.
- `.row`, `.actions`, `.sectionHead`, `.library`: retain existing layout
  utilities and responsive grid breakpoints.
- `dialog` / `.modal`: capped scrollable desktop dialog and mobile bottom sheet
  with dynamic viewport height, safe-area bottom inset, accessible native focus
  behavior and explicit close action. Native swipe dismiss is **not**
  implemented.
- `nav`: five stable equal-width mobile slots, persistent labels, selected
  state, safe-area aware fixed positioning; desktop retains horizontal links.
- `.setRow`, `.numbers`, `.exerciseGuide`: set completion check mark and
  tinted state, previous values, expandable exercise guides. Completion never
  depends on color alone; the app keeps its existing check icon and
  `aria-pressed` semantics.
- `.chart`, `.meter`, `.scores`: consistent training metrics, numeric
  alignment, chart colors and motion on value changes.
- `.socialTabs`, `.activityRank`, `.challengeCard`, `.chat`, `.callPanel`:
  shared palette and semantic states for friend flows.
- Reusable motion: `gq-page-in`, `gq-sheet-in`, `gq-fade`, `gq-grow`,
  `gq-confirm`. Prefer transform and opacity, avoid high-cost paint effects.
  Use fast (140 ms), normal (220 ms) and enter (290 ms) duration with
  `--gq-ease`. Reduced-motion query disables animations and transforms on
  interaction. The animated meter and chart height are limited to small
  isolated regions. No measured 60 FPS claim is made.

## Accessibility and engineering rules

- Use semantic HTML and native form controls. Preserve keyboard navigation,
  screen-reader labels and selected/pressed states. A high-contrast visible
  focus ring, role-based error text and labels complement non-color state
  indicators. Button text must remain actionable and not imply unavailable
  functionality.
- Validate at 320, 390, 768 and desktop widths. Respect safe areas and dynamic
  viewports. Avoid horizontal overflow and fixed heights that clip the keyboard.
  Small icon/tertiary controls still require an individual touch-target audit.
- New text/background token combinations must meet WCAG AA 4.5:1 for body text;
  textual alerts and filled-button text should also satisfy this. Borders are
  decorative, with focus rings and labels for interactive identification.
- For a new screen, compose the shared primitives first. Extract any new
  repeated patterns into scoped components and CSS using these tokens. No
  placeholder controls or fake data in the app.
- Full gesture-driven navigation, drag-and-drop, native haptics, pull-to-refresh,
  shared-element transitions, skeleton loading, chart interaction, native
  accessibility audit and measured frame pacing require feature-specific
  implementation and physical-device testing; not claimed by this foundation.


## Library sync
The existing compact routine cards remain unchanged. Account sync uses the existing Profile sync state and retry indicator, not extra duplicate/share/move controls. Folder deletions leave workouts available unfiled; routine deletions do not remove recorded history. No new prompts are introduced for ordinary offline retries.


## Exercise video
Use a compact inline expandable “Watch demo” action beside the exercise name. The same accessible controls and dark neutral video surface serve the workout and skill screens. Keep technique cues, source/license and media type immediately beneath the player. Explicit playback only; closing releases the player. Existing position illustrations appear only when a video cannot play. Unknown custom exercise names show no false media button.
