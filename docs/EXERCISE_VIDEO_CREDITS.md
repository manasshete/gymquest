# GymQuest exercise demonstrations
All playback is silent H.264 MP4 bundled in the web build and signed Android page. No external video streams, video tracking or account data is required. The video opens only when the user expands the guide. The existing licensed/owned still guide is retained solely as a playback-error fallback. Custom movement names without an exact match remain written-guidance-only.

## Sources and rights
The per-clip manifest at [src/media/manifest.json](../src/media/manifest.json) records the exact exercise aliases, origin URL, author, title/type, license, license link and duration. Every clip is visibly labeled in the player. The manifest and this document serve as attribution for offline players too.

- **26 filmed clips** from [wger](https://wger.de/) exercise video records, credited to the listed author (Goulart), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Videos were resized, compressed, and capped at 30 seconds; derived clips remain CC BY-SA 4.0. The original URLs and corresponding exercise detail pages are preserved in the manifest.
- **20 synthetic movement clips** from [namnq/workout-free-videos v2.2.0](https://github.com/namnq/workout-free-videos/tree/v2.2.0), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The publisher explicitly describes them as AI-generated. They are visually labeled as such rather than presented as human footage. Source SHA-256 values were checked before resizing and compression.
- **69 original illustrated position/movement guides** made for GymQuest, generated from its own joint diagrams using [scripts/create-exercise-illustrations.py](../scripts/create-exercise-illustrations.py). They explain the positions from the existing written cues and do not represent live coaching, precise biomechanical modeling or a demonstrated safe entry/exit. Advanced movements retain the existing coach/spotting warnings. For isometric exercises, the static position is intentional. The app does not claim a film of a human for these exercises.

No clips contain an audio track. All are bundled local media, not YouTube embeds or copied Hevy artwork.

## Integration
115 unique clips map to the entire 88-entry exercise catalog, all built-in plans/splits, and all 36 distinct calisthenics and beginner-practice movements. The same player is used by normal workout previews, live exercise logging, the exercise library and calisthenics stage pages. Aliases match normalized names; a new custom exercise does not receive an unrelated clip. Media uses an in-memory Blob URL and releases it when the guide is closed/unmounted. Android's existing restricted WebView accepts the signed portable HTML, so no native network-permission or APK-signing changes are necessary. The signed payload is limited to 12 MiB by the installed APK.

The original media remains separable from application code; only the applicable clip licenses govern the licensed media. See the license links in the per-clip manifest.
