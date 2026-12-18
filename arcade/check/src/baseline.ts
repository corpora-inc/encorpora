// The check's unit of script work, the same on every machine.
//
// One baseline loop is BASELINE_ROUNDS rounds of a fixed integer loop: about
// 1.0 ms on the reference machine (an Apple M-series Mac, Chrome for Testing
// 156, unthrottled). A game's script cost is its main-thread script time per
// frame divided by the time one baseline loop takes on the same machine under
// the same slowdown, so a slower machine slows both and the ratio stays put.
//
// No DOM here: the fixtures import it to burn a fixed amount of work too.

/** Rounds of `baselineWork` that take about 1.0 ms on the reference machine. */
export const BASELINE_ROUNDS = 115_000

/** The loop itself; `probe.ts` repeats it inline, since it runs in the frame. */
export function baselineWork(rounds: number, seed = 1): number {
  let x = seed
  for (let i = 0; i < rounds; i++) x = (x * 1_103_515_245 + 12_345) % 2_147_483_648
  return x
}
