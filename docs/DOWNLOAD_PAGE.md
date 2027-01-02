# Public download page

The current marketing page is built from `download/index.html` at `/download/`. The root route remains the workout app. The primary Android download serves the existing signed `GymQuest.apk` and version text is generated from `android/release.json`; do not suggest a new native release is available before the version and APK change together.

The light landing page uses the original Questline light app theme, deep forest typography, quiet lime accents and white cards. IntersectionObserver triggers single-run rise/fade animations on the hero, feature cards and preview sections, with no hidden-state dependency on JavaScript and reduced-motion support.

The five WebP screens in `download/screens/` were captured from the Jan 2, 2027 production-source build using a light-mode guest Chromium profile at a 390 × 844 viewport. The strength and nutrition figures are example fixture values, not real account data; the page labels the screens accordingly. Refresh these screenshots after major UI changes, using an isolated guest profile. Never capture a real athlete's private data for marketing.

The landing page describes released functionality only. Exercise guides include filmed and illustrated demonstrations; energy targets are estimates; offline logging is supported but cloud sync and social features require a connection. Native iOS is not available.

Validation: `npm test`, TypeScript, Vite production bundle, portable web build, APK SHA-256 metadata validation, and `python tests/download-page-smoke.py` (Chromium via CHROMIUM_EXECUTABLE). The browser test checks 320, 390, 430 (125% text), 768 and 1280px widths, images, disclosure accessibility, correct release version, a byte-identical APK download and browser-app navigation.
