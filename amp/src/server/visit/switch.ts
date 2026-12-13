/**
 * Whether a visitor may answer before an account on this server
 * (docs/parent-signup.md, "Answering before an account"): `AMP_VISITS=on`.
 * Off unless it says so. Since 2026-12-12 Try it free asks for the free
 * account first, as it did before 2026-12-05; the visit stays, behind this
 * switch.
 *
 * Off, no visit starts or goes on: `GET /api/v1/visit` and the routes that
 * serve, grade and teach a visit's problems answer 503 `visit_unavailable`,
 * and `/api/v1/auth-config` says `visits: false`, so Try it free goes to
 * sign-up with nothing to wait for. A visit a browser already holds still
 * shows its result and can still be kept by a new account while the visit
 * keys stand: nobody who answered is left at a dead end.
 *
 * Anything but "on", "off" or unset stops the server: a typo never quietly
 * decides.
 */
export function visitsSwitch(env: NodeJS.ProcessEnv): boolean {
  const value = env.AMP_VISITS?.trim().toLowerCase();
  if (!value || value === "off") return false;
  if (value === "on") return true;
  throw new Error(
    `AMP_VISITS must be "on" or "off" (unset is off), not ${JSON.stringify(env.AMP_VISITS)}`,
  );
}
