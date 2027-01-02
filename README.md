# GymQuest

GymQuest helps you plan training days, log sets and build daily habits on your phone or computer.

[Download page and app preview](https://gymquest-woad.vercel.app/download/) · [Open the web app](https://gymquest-woad.vercel.app/) · [Download the Android APK](https://github.com/manasshete/gymquest/releases/latest/download/GymQuest.apk) · [View releases](https://github.com/manasshete/gymquest/releases)

## Screenshots

| Dashboard | Exercise guide | Progress |
| :---: | :---: | :---: |
| [<img src="docs/screenshots/dashboard.png" width="250" alt="GymQuest dashboard with today's workout, streak and weekly schedule">](docs/screenshots/dashboard.png) | [<img src="docs/screenshots/exercise-guide.png" width="250" alt="Incline press guide with start and finish photos and instructions">](docs/screenshots/exercise-guide.png) | [<img src="docs/screenshots/progress.png" width="250" alt="Weekly sets chart and all-time training totals">](docs/screenshots/progress.png) |

## Features

### Questline overhaul
- Original dark/light visual system with system appearance, optional training setup, kg/lb and km/mi display preferences and persistent timer defaults.
- Advanced workout tracking: warm-up, working, failure and drop sets, RPE, strength/timed/distance modes, paired supersets, safe exercise reorder/replace, notes, configurable rest, record highlights and save-as-routine.
- Routine folders, duplication, validated JSON sharing/import, 88 catalog exercises and reusable custom entries, original schematic muscle groups and completed-set history.
- Calendar and interactive training charts, real strength/e1RM records and private body measurements, authenticated sync with existing owner-only rules.
- Opt-in Home and Friends workout feed, likes/comments, follower management, in-app activity inbox, private friend challenges and existing calls/groups.
- Private workout JSON backup/append-only restore and spreadsheet-safe completed-set CSV export. Explainable history-based coach suggestions are rules-based, not a hosted AI model.
- See [implementation](IMPLEMENTATION.md), [feature parity](FEATURE_PARITY.md), [design system](DESIGN_SYSTEM.md), [testing](TESTING.md) for status and honest limitations. Native iOS/health integrations and hardware-level performance are not verified features.

### Workout planning

- **Daily dashboard** shows today's workout or rest day, habit checklist, streak and weekly goal. Resume an active session from the home screen.
- **Workout library** includes Upper Body, Lower Body, Push Day, Pull Day, Full Body and Core routines. Search by workout or exercise name.
- **Custom routines** let you create, edit and delete workouts. Set an estimated duration, exercises, sets, rep targets or ranges, and per-side instructions.
- **Weekly calendar** lets you browse weeks, edit your repeating plan or swap a single date for another workout or a rest day.
- **Personalized Trainer** builds a weekly plan using your goal, experience, available equipment, and training days. Find it under **Workouts → Explore Routines**. Preview the plan, save its routines, or apply it to this device's repeating schedule.

### Workout splits

Open **Workouts → Choose workout split** to preview a plan and adjust individual days. Saving a split sets your weekly goal to the number of training days. New profiles start with the four-day upper/lower rotation beginning today.

| Split | Default training days |
| --- | --- |
| Upper / Lower · 4 days | Mon Upper A, Tue Lower A, Thu Upper B, Fri Lower B |
| Full body · 3 days | Mon Full A, Wed Full B, Fri Full C |
| Push / Pull / Legs · 3 days | Mon Push, Wed Pull, Fri Legs |
| Push / Pull / Legs · 6 days | Mon and Thu Push, Tue and Fri Pull, Wed and Sat Legs |

### Training and progress

- **Workout timer** supports pause and resume. Check off individual sets, add or remove unfinished sets for individual exercises, and save a partially completed session or discard it. Completed sets are protected; shared sessions keep their original set counts.
- **History** shows the date, duration, exercises and completed sets for each saved workout. You can review or delete entries. Editing a routine preserves the original session details.
- **Statistics** show all-time totals and weekly charts for workouts, sets and minutes. Browse earlier weeks to compare training days.
- **Weekly goals and streaks** track distinct workout days. Choose a target of one to seven days per week and see how many consecutive days you've trained.
- **Daily habits** start with water, protein and sleep goals. Add or remove habits, customize names and icons, and check them off each day.
- **XP and levels** award 100 XP per saved workout and 10 XP per daily habit checkmark. Every 500 XP earns a new level.

### Accounts and sync

- **Supabase Auth** supports email and password registration, sign-in, sign-out and password resets.
- **Cross-device progress** syncs saved workouts, habit lists and daily checkmarks under your account. Check **Profile** for sync status. Offline changes are saved locally and retried when you reconnect.
- **Private device storage** encrypts each account's offline records and removes the local unlock key at sign-out. Your first login on a device after this upgrade needs internet to secure your existing account data. Guest records without an account stay separate and cannot be imported into a signed-in account.
- **Personal profile** lets you edit your name, pick an initials color or use a cropped JPEG, PNG or WebP photo up to 15 MB. Profile settings, active sessions, workout templates and schedules stay on each device.

## Friends and shared workouts

Open **Friends** while signed in. Share your friend code or enter a friend's code and send a request. After they accept, open their conversation to chat. Use **Groups → New group** to invite friends to a private group.

**Friends XP leaderboard and profiles:** enable *Share my workout activity* to rank by synced XP (100 per logged workout, 10 per daily habit check). Accepted friends can see your level, current workout and recent exercise summaries; sharing is off by default and can be turned off at any time. Notes, weights, habit names and other private data are never included. Current workout status expires automatically if your device stops refreshing it.

**Weekly workout challenges:** in Friends, invite an accepted friend to a seven-day XP battle (100 challenge XP per newly synced workout with a completed set) or a shared target of 4, 6, or 8 workouts. The challenge starts only after acceptance. Scores are private between participants; habit check-ins, previous days of history, notes, and weights are excluded. Expired results stay frozen until a rematch. Workout logs are self-reported.

**Incoming calls:** Android uses the system ringtone on the new call-specific notification channel, with a bounded ring and stop events. OS notification permissions, existing channel preferences and Do Not Disturb are respected. Both updated clients and the new push migration support call IDs and remote cancellation. Real-device delivery and audible ring behavior should be checked on a pair of phones; browser and disposable database tests do not establish FCM delivery.
Choose a workout in a conversation and tap **Start session**. Other members can tap **Join session** and track their own sets. Chat and participant counts refresh every few seconds while online. Each person saves their own workout to History. The host can end the shared session at any time. Sessions expire after 12 hours.

### Voice and video calls (1.8.0)

Open an accepted friend's conversation and choose Voice call or Video call. The recipient may accept or decline; camera and microphone are only opened after an explicit action. Calls use WebRTC with authenticated, short-lived signaling via Supabase. Media is not recorded or stored by GymQuest. Calls can be ended, muted, or have the camera switched off. Calls require an online connection and a supported browser or Android 1.8.0+. The Android notification opens the app to answer; it is not a persistent background call service. Calls end when the app leaves the foreground. Ringing expires after 60 seconds.

Apply the calls migration before publishing the new web build. Direct connections can work via STUN; for reliable calls across different networks, configure your own TURN relay with time-limited credentials: set Supabase Vault secrets `gymquest_turn_urls` (comma-separated TURN/TURNS URLs) and `gymquest_turn_secret` (coturn static-auth-secret). Do not put the secret into browser variables or the APK. Incoming Android notifications use the existing Firebase push service and expire quickly. Verify a voice and video call on separate devices and networks, including permissions denied, decline, timeout and mutual hang-up, before publishing a signed APK.

## Android

Download [GymQuest.apk](https://gymquest-woad.vercel.app/GymQuest.apk) on an Android 8.0 or newer phone and open it in Files to install. Install over the previous version to keep your data. Open it online once for each account to migrate its local cache.

GymQuest checks for web updates on launch and when you return to the Android app. Finish any open form or workout dialog before reopening it. The last downloaded build is available offline. Sign-in and account creation require a connection.

Android 1.6.0 and later check for new Android releases on launch and offer **Update now** on Home. You can also use **Profile → Check for updates**. The app downloads the signed APK from the production site and checks its package, version, checksum and signing certificate. Android asks you to approve installation and may first ask you to allow installs from GymQuest.

Install 1.7.0 to enable signature checks for automatic web updates. The app verifies each downloaded and cached page against the bundled public key, rejects older builds and falls back to the APK's bundled page if the cache is invalid. Earlier versions continue to receive the compatibility page until upgraded.

Android 1.4.0 adds push notifications for friend requests, direct and group messages, and shared workout starts. Sign in and allow notifications on a phone with Google Play services. Use **Profile → Notifications** to manage the three channels. Requests open Friends, and messages and workout alerts open the relevant conversation. Alerts omit message text.

Android 1.4.1 adds a short GymQuest chime for all three notification types. **Profile → Test notification sound** sends a local test through the Messages channel. Android controls notification volume, silent mode and custom channel sounds.

Android 1.5.0 adds on-device reminders at roughly 8 AM, noon, 4 PM and 8 PM local time. Use **Profile → Daily reminders** to switch planned workouts and habit check-ins on or off independently. GymQuest skips rest days, completed workouts and habits already checked in for the day. Reminders use the last plan saved on the phone and work offline. Android may delay delivery to conserve battery.

To rebuild the APK on Windows, install Node.js 24, JDK 24, Gradle 8.14.3 and Android SDK Platform 36 with Build Tools 36.0.0. Set `GRADLE_HOME` or extract Gradle under `%LOCALAPPDATA%\GymQuest`. Place the Firebase Android client configuration for `app.gymquest.tracker` in `android/google-services.json` or `%LOCALAPPDATA%\GymQuest\google-services.json`. Run `npm ci` and then `./android/build.ps1` in PowerShell. The script signs the APK and checks its signature and alignment. Keep the signing files in `%LOCALAPPDATA%\GymQuest\signing` available for updates.

## Browser

Open **GymQuest.html** in a modern browser. It includes the app, fonts and artwork. Keep the same file path and browser profile to keep using the same progress. The development server and standalone file have separate browser storage. Clearing site data or ending a private browsing session can erase your progress.

## Getting started

- Select **Start Workout** to preview the routine, then **Begin Workout** to start timing. Tap a set number when you complete that set. Pause the timer before leaving if you want time away to be excluded.
- Use **Swap** for one day or **Edit plan** for a repeating Monday–Sunday schedule. Set your target separately using **Weekly Goal**.
- For exercises marked **per side**, complete both sides before checking the set.
- The schedules adapt ideas from [Jeff Cavaliere](https://youtu.be/E91hwT81nTQ) and [Trainer Winny](https://youtu.be/hr3EHoYt-tM). Exercise choices and rep ranges draw on [Will Tennyson and Jeff Nippard](https://youtu.be/XFpT41748hM) and [the written breakdown](https://fitnessvolt.com/jeff-nippard-best-exercises-every-muscle-group/). GymQuest supplies the set counts, estimated durations and additional hinge, calf and core work.
- Open **Workouts** to create a routine or select one and choose **Edit workout**. Updates affect future sessions. History keeps the exercises you originally recorded.
- Open **Profile**, tap the picture, then choose a photo or an initials color and select **Save Profile**. The photo is stored locally for this account. Android photo selection requires version 1.3 or later. Use the sliders beside **Daily Habits** to customize your checklist.

## Development

Use Node.js 24 and npm. Run `npm ci` to install the locked dependencies and `npm run dev` to start Vite.

Apply the SQL files in `supabase/migrations` in filename order when setting up a new Supabase project. The social migration stores conversations and sessions in a private schema and exposes authenticated actions through `gymquest_social`.

For push delivery, enable Firebase Cloud Messaging HTTP v1 and configure the Vercel production secret `GYMQUEST_FCM_ACCOUNT` with the service account JSON. Set `GYMQUEST_PUSH_SECRET` in Vercel and store the same random value in Supabase Vault as `gymquest_push_secret`. The push migration uses pg_net to call `/api/push` after commit. For a different deployment, update the webhook URL in the migration and the Firebase project ID in `api/push.js`. Keep server credentials outside the repository and Android build.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` to enable login in development. With both variables absent, the local app uses the original offline profile. Vercel provides the public values through the Supabase integration. Push to `main` to deploy the website, signed Android update at `/mobile.gq` and legacy `/mobile.html`. The Android WebView permits requests to the configured Supabase host, so switching projects requires updating the host in MainActivity and the signing script and rebuilding the APK.

Production builds use the sensitive server variable `GYMQUEST_MOBILE_SIGNING_KEY` (base64 PKCS#8 RSA-3072). Keep it outside Git and client variables. It is separate from the APK keystore. The public key in `scripts/mobile-public.txt` is compiled into Android. Changing it requires a new APK. The signing script fails production builds if the key is absent or mismatched. Protect deploy access because production builds can sign updates.

The privacy migration restricts offline keys to the signed-in owner and limits social writes per account per minute to 60 messages, 6 workout starts, and 10 each of friend requests, group creations and group invitations. Run `tests/privacy.sql` in a disposable database transaction with rollback after applying migrations. The Android signature regression test uses `tests/SignedPageTest.java` and a signed build in `dist`.

`npm test` checks date handling, scheduling, streaks, XP and timing. `npm run build` type-checks the project, builds the static web app under `dist` and regenerates the portable file in the project root.

The app uses React, TypeScript, Lucide and locally bundled fonts. The banner generation prompt is in [ART.md](ART.md).
