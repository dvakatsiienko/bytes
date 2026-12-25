/**
 * How far one more repeat of a held arrow key takes what he holds, in px of his screen. By the clock and not by the count: how
 * often a key repeats is set on each mac. It begins as fast as single steps go and never gets faster than he can stop.
 */
export const farBy = (heldMs: number, sinceMs: number) => {
  const later = Math.min(1, Math.max(0, heldMs - EVEN_MS) / FASTER_MS);

  return ((SLOW + (FAST - SLOW) * later) * Math.min(sinceMs, LATE_MS)) / 1000;
};
/** in screen px a second */
const SLOW = 120;
const FAST = 560;
const EVEN_MS = 500;
const FASTER_MS = 1500;
/** a page that stood still for longer makes no leap */
const LATE_MS = 120;
