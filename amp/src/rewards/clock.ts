/**
 * A market visit's clock, read from the server (docs/rewards.md, "A visit").
 *
 * The server owns every clock: a visit and a game each end at a time it set.
 * It answers with whole seconds left (rounded up), and the screen counts down
 * from the moment that answer arrived. That count can only run late, never
 * early: the answer is already a little old when it lands, and the server
 * rounds up. So when the count reaches zero the server's clock has too. Each
 * screen still asks again every few seconds and on focus, and the newest
 * answer always wins.
 *
 * Nothing here decides a balance, a price or how long anything lasts.
 */

/** When a server clock reading runs out, on this device's clock (ms). */
export function deadlineOf(remainingSeconds: number, readAt: number): number {
  return readAt + Math.max(0, remainingSeconds) * 1000;
}

/** Whole seconds left before `deadline`, never below zero. */
export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** `9:05`, `0:42`, `1:00:00`: a countdown that keeps its width per unit. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

/** The same time in words, for a screen reader: said by the minute, then
 * by the second in the last minute. */
export function spokenClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  if (whole === 0) return "No time left";
  if (whole < 60)
    return `${whole} ${whole === 1 ? "second" : "seconds"} left`;
  const minutes = Math.ceil(whole / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} left`;
}
