/*
 * Stands in for `react` in the open library's script only
 * (scripts/build-library.tsx). The library sets why a tab signs up
 * through web/lib/program-choice.ts, which also holds a React hook the
 * library never calls; the hook throws here, loudly, if it ever does.
 */
export function useSyncExternalStore(): never {
  throw new Error("AMP library: React was used; this script has no React");
}
