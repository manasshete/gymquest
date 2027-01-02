/** A single, short tactile confirmation. Native wrapper support is optional;
 * browser Vibration API is best effort. Never affect successful set logging. */
declare global {
  interface Window { GymQuestHaptics?: { completeSet(): void } }
}
export function confirmSetFeedback(enabled:boolean) {
  if(!enabled||typeof window==='undefined')return
  try {
    if(window.GymQuestHaptics){window.GymQuestHaptics.completeSet();return}
    if(typeof navigator.vibrate==='function')navigator.vibrate(14)
  } catch { /* unsupported device, permission or system preference */ }
}
