/**
 * Seconds of banked time as a learner sees them (docs/rewards.md, "What a
 * child sees"): points or coins (`display.pointsPerSecond` each second),
 * or minutes. Rounded down: the screen never shows more than is there.
 * The server's `display` says which.
 */
export type DisplayUnit = "points" | "minutes" | "coins";
export type Display = { unit: DisplayUnit; pointsPerSecond: number };

const SECONDS_PER_MINUTE = 60;

/** The number shown for `seconds`. */
export function shownAmount(seconds: number, display: Display): number {
  const whole = Math.max(0, seconds);
  return display.unit === "minutes"
    ? Math.floor(whole / SECONDS_PER_MINUTE)
    : Math.floor(whole * display.pointsPerSecond);
}

/** "420 points", "7 minutes", "1 coin". */
export function shownWords(seconds: number, display: Display): string {
  const n = shownAmount(seconds, display);
  const unit =
    display.unit === "minutes"
      ? "minute"
      : display.unit === "coins"
        ? "coin"
        : "point";
  return `${n.toLocaleString("en-US")} ${n === 1 ? unit : `${unit}s`}`;
}

/** How far the market is: "300 points more open the market", "1 point more
 * opens the market". */
export const wordsToOpen = (seconds: number, display: Display): string =>
  `${shownWords(seconds, display)} more ${shownAmount(seconds, display) === 1 ? "opens" : "open"} the market`;

/** What a right answer paid, as the badge flashes it: "+60", "+1 min". */
export function shownGain(seconds: number, display: Display): string {
  if (display.unit !== "minutes") return `+${shownAmount(seconds, display)}`;
  return seconds % SECONDS_PER_MINUTE === 0
    ? `+${seconds / SECONDS_PER_MINUTE} min`
    : `+${Math.max(0, Math.round(seconds))} s`;
}

/** For an adult's screens only (a family's Today and Games page, a class's
 * report): what a learner has toward the market's entry minimum, as time,
 * "3 of 10 min". A learner's own screens say the bank in its display unit
 * (`shownWords`), never as minutes of anything. */
export const savedWords = (seconds: number, entrySeconds: number): string => {
  const minutes = Math.floor(Math.max(0, seconds) / SECONDS_PER_MINUTE);
  const goal = Math.round(entrySeconds / SECONDS_PER_MINUTE);
  return goal > 0 ? `${minutes} of ${goal} min` : `${minutes} min`;
};

/** A count of real time, for a countdown: `9:05`, `1:00:00`. */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / SECONDS_PER_MINUTE);
  const rest = String(whole % SECONDS_PER_MINUTE).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

/** The same time in words, for a screen reader: by the minute, then by the
 * second in the last minute. */
export function spokenTime(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  if (whole === 0) return "No time left";
  if (whole < SECONDS_PER_MINUTE)
    return `${whole} ${whole === 1 ? "second" : "seconds"} left`;
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} left`;
}
