/**
 * `/dev/personas`, development only: sign in as any person of the local design
 * preview in one click (`persona-list.ts`, seeded by
 * `scripts/design-personas.ts`). It signs out, signs in through the ordinary
 * email sign-in, forgets this device's remembered learner and place, and loads
 * the app fresh, so nothing of the last person carries over.
 *
 * "New user", at the top, is a brand-new account on every click, made by the
 * real sign-up, so first-run testing never needs a reseed.
 */
import { useEffect, useState } from "react";
import { accountClient } from "../../account-client";
import { accessSession } from "../../auth";
import { homeDestination } from "../home/destination";
import {
  NEW_USER_CONFIRM_PATH,
  PERSONA_PASSPHRASE,
  PREVIEW_PERSONAS,
  newUserEmail,
  personaEmail,
  type PersonaGroup,
  type PreviewPersona,
} from "./persona-list";
import styles from "./PersonaSwitcher.module.css";

const groups: PersonaGroup[] = ["Adults", "Families", "Teaching"];
const NEW_USER = "new-user";
const SIGNED_OUT = "signed-out";

// Development-only identity replacement: sign out and sign in before a full
// reload. It must also recover a preview whose /me renewal cannot finish.
const post = (path: string, body: unknown) =>
  fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Forgets this device's last person, then loads the new one's own place
 * (`destination.ts`, what sign-in opens): never `/`, which would only offer
 * it. `home` is a persona's fixed screen, when it has one. */
async function openFresh(home: string) {
  // A development setting (`amp.dev.*`: the look picked in /dev/avatar) is
  // the developer's, not the person's: it outlives a change of persona.
  const kept = Object.entries(localStorage).filter(([key]) =>
    key.startsWith("amp.dev."),
  );
  localStorage.clear();
  for (const [key, value] of kept) localStorage.setItem(key, value);
  sessionStorage.clear();
  location.assign(home === "/" ? await destination() : home);
}
/** The signed-in account's destination, or `/` when it can't be read. */
async function destination() {
  const session = await accessSession();
  if (!session) return "/";
  return homeDestination(session).catch((error) => {
    console.warn("The persona's place didn't load; opening /", error);
    return "/";
  });
}

/** Signs out whoever is signed in; with nobody signed in, that's a no-op
 * the switch carries on past. */
const signOutFirst = () =>
  post("/api/auth/sign-out", {}).catch((error: unknown) =>
    console.warn("Sign-out before switching persona didn’t finish", error),
  );

/** A brand-new account, in exactly a real person's state after signing up:
 * the sign-up screen's own call (`SignInScreen.tsx`: no name, return to "/"),
 * then the address confirmed as the emailed link confirms it (the dev
 * server's NEW_USER_CONFIRM_PATH), then its destination, as sign-up opens
 * it: "What brings you to AMP?" (/start). */
async function signUpNewUser() {
  await signOutFirst();
  const email = newUserEmail();
  const created = await accountClient.signUp.email({
    name: "",
    email,
    password: PERSONA_PASSPHRASE,
    callbackURL: "/",
  });
  if (created.error)
    throw new Error(
      `Sign-up failed (${created.error.status}): ${created.error.message ?? created.error.statusText} [${email}]`,
    );
  const confirmed = await post(NEW_USER_CONFIRM_PATH, { email });
  if (!confirmed.ok) {
    const { error } = (await confirmed.json().catch((cause: unknown) => {
      console.warn("The dev server's confirmation answer isn't JSON", cause);
      return {};
    })) as {
      error?: string;
    };
    throw new Error(
      `New account not confirmed (${confirmed.status}): ${error ?? "the dev server did not answer"} [${email}]`,
    );
  }
  // Where confirmation comes first (production settings), sign-up issues no
  // session; the confirmed address now signs in, as the link would.
  if (!created.data?.token) {
    const signedIn = await accountClient.signIn.email({
      email,
      password: PERSONA_PASSPHRASE,
      callbackURL: "/",
    });
    if (signedIn.error)
      throw new Error(
        `New account could not sign in (${signedIn.error.status}): ${signedIn.error.message ?? signedIn.error.statusText} [${email}]`,
      );
  }
  await openFresh("/");
}

/** Nobody signed in: the pitch, as a visitor opens it. */
async function showPitch() {
  await signOutFirst();
  await openFresh("/");
}

async function signInAs(persona: PreviewPersona) {
  await signOutFirst();
  // A class's student signs in with their printed card, as at school.
  if (persona.card) return openFresh(`/c#${persona.card}`);
  const response = await post("/api/auth/sign-in/email", {
    email: personaEmail(persona.slug),
    password: PERSONA_PASSPHRASE,
  });
  if (!response.ok)
    throw new Error(
      `${persona.name} could not sign in (${response.status}). Seed the preview: scripts/design-preview.sh reseed`,
    );
  await openFresh(persona.home);
}

/** What this preview has that production has not yet, newest first, in each
 * change's own words (scripts/dev-changes.ts). After everything else on the
 * page, so arriving moves nothing. */
function LatestChanges() {
  const [changes, setChanges] = useState<
    readonly { at: string; what: string }[]
  >([]);
  useEffect(() => {
    let live = true;
    const read = () =>
      fetch("/__amp-dev/changes")
        .then((response) => (response.ok ? response.json() : { changes: [] }))
        .then((body: { changes?: { at: string; what: string }[] }) => {
          if (live) setChanges(body.changes ?? []);
        })
        .catch((failure: unknown) =>
          console.error("Latest changes didn’t load", failure),
        );
    void read();
    const timer = setInterval(read, 30_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  if (!changes.length) return null;
  const when = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <section className={styles.changes} aria-labelledby="latest-changes">
      <h2 id="latest-changes">Latest changes</h2>
      <ol>
        {changes.map((change) => (
          <li key={change.at + change.what}>
            <time dateTime={change.at}>{when.format(new Date(change.at))}</time>
            <span>{change.what}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PersonaSwitcher() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    work().catch((failure: Error) => {
      console.error(failure);
      setError(failure.message);
      setBusy(null);
    });
  };
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>Design preview</h1>
        <p>
          Sign in as anyone below. Everyone is made up; this page exists only in
          development.
        </p>
      </header>
      <button
        type="button"
        className={styles.newUser}
        aria-busy={busy === NEW_USER || undefined}
        disabled={!!busy}
        onClick={() => start(NEW_USER, signUpNewUser)}
      >
        <span className={styles.label}>New user</span>
        <span className={styles.stage}>
          A brand-new account, just signed up: “What brings you to AMP?”
        </span>
      </button>
      <div className={styles.error} role="alert" title={error ?? undefined}>
        {error}
      </div>
      {groups.map((group) => (
        <section key={group} className={styles.group}>
          <h2>{group}</h2>
          <ul>
            {PREVIEW_PERSONAS.filter(
              (p) => p.group === group && p.switcher !== false,
            ).map((p) => (
              <li key={p.slug}>
                <button
                  type="button"
                  className={styles.person}
                  aria-busy={busy === p.slug || undefined}
                  disabled={!!busy}
                  onClick={() => start(p.slug, () => signInAs(p))}
                >
                  <span className={styles.label}>{p.label}</span>
                  <span className={styles.stage}>{p.stage}</span>
                  <span className={styles.who}>
                    {p.card
                      ? `${p.name} · a printed card`
                      : `${p.name} · ${personaEmail(p.slug)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <footer className={styles.footer}>
        {/* Signed out, as a visitor meets it: whoever is signed in signs
            out first, then the pitch loads fresh. */}
        <a
          href="/"
          aria-busy={busy === SIGNED_OUT || undefined}
          onClick={(event) => {
            event.preventDefault();
            if (busy) return;
            start(SIGNED_OUT, showPitch);
          }}
        >
          Signed out: the pitch
        </a>
        <a href="/schools">The school page</a>
      </footer>
      <LatestChanges />
    </main>
  );
}
