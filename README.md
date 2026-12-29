# GymQuest

GymQuest tracks workouts, daily habits, streaks and weekly goals. It stores progress locally.

## Android

Download [GymQuest.apk](GymQuest.apk) on an Android 8.0 or newer phone and open it in Files to install. The app works offline and keeps its own workout history.

To rebuild the APK on Windows, install Node.js 24, JDK 24 and Android SDK Platform 36 with Build Tools 36.0.0. Run `npm ci` and then `./android/build.ps1` in PowerShell. The script signs the APK and checks its signature and alignment. Keep the signing files in `%LOCALAPPDATA%\GymQuest\signing` available for updates.

## Browser

Open **GymQuest.html** in a modern browser. It includes the app, fonts and artwork and works offline. Keep the same file path and browser profile to keep using the same progress. The development server and standalone file have separate browser storage. Clearing site data or ending a private browsing session can erase your progress.

## Getting started

- Select **Start Workout** to preview the routine, then **Begin Workout** to start timing. Tap a set number when you complete that set. Pause the timer before leaving if you want time away to be excluded.
- Use **Swap** for one day or **Edit plan** for a repeating Monday–Sunday schedule. Set your target separately using **Weekly Goal**.
- Open **Workouts** to create a routine or select one and choose **Edit workout**. Updates affect future sessions. History keeps the exercises you originally recorded.
- Change the sample display name and avatar color from the profile button. Use the sliders beside **Daily Habits** to customize your checklist.

## Development

Use Node.js 24 and npm. Run `npm ci` to install the locked dependencies and `npm run dev` to start Vite.

`npm test` checks date handling, scheduling, streaks, XP and timing. `npm run build` type-checks the project, builds the static web app under `dist` and regenerates the portable file in the project root.

The app uses React, TypeScript, Lucide and locally bundled fonts. The banner generation prompt is in [ART.md](ART.md).
