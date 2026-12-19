/**
 * A browser check's own time limit. Past it the check says so, with its
 * name, and exits 1, whatever it was waiting on: a click that never lands,
 * a server that never answers, or a handle a close left open after its last
 * line. Exiting runs the fixtures' exit handlers, which stop the servers
 * they started (app-shell-fixture.ts, persona-stack.ts).
 *
 * Without one, a stuck check holds its CI lane until GitHub cancels the job
 * at its own limit (the rewards lane ran 75 minutes on 2026-12-19 after its
 * first check had passed), and the job says only that it was cancelled.
 *
 * The timer is unref'd: a check that finishes exits as it would without it.
 */
export function timeLimit(name: string, minutes: number) {
  const started = Date.now();
  setTimeout(() => {
    console.error(
      `${name}: ran past its ${minutes}-minute limit (${Math.round((Date.now() - started) / 60_000)} min) and was stopped`,
    );
    process.exit(1);
  }, minutes * 60_000).unref();
}
