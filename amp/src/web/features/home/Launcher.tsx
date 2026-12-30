import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { meOptions } from "../../lib/query";
import { forSession, useSessionOrNull } from "../../lib/session";
import { buttonClass } from "../../ui/Button";
import { LoadingScreen } from "../../ui/LoadingScreen";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { WaveMark } from "../../ui/WaveMark";
import { StudentWaiting } from "../practice/StudentWaiting";
import { choosePlace, usePlaces } from "../navigation/PlaceSwitcher";
import { rememberedPlace } from "../onboarding/place-memory";
import { launches, type Launch } from "./destination";
import styles from "./Launcher.module.css";

/**
 * `/` signed in: only reached by typing the bare address or an old
 * bookmark (every way in opens its destination itself). An account with
 * one place, or one school and its classes, never sees it: the route opens
 * it (app/sign-in-gate.ts `toOnlyPlace`). An account that hasn't started is
 * welcomed, with one way on: its first question at /start. Anyone with
 * several places sees them, the one last used first, each with what it is.
 */
export function Launcher() {
  const me = useQuery(forSession(useSessionOrNull(), meOptions)).data;
  const account = me?.signedIn ? me : null;
  const { groups, loading } = usePlaces(account);
  // A school's student who can't practice yet (in no class, no seat,
  // practice not started or ended) is told why here, never offered a practice that only
  // says so: the school's word for it, else no seat for a learner who can't
  // practice (as practice itself decides, app/LegacyApp.tsx).
  const own =
    account?.account.kind === "student"
      ? account.family.learners.find((learner) => !learner.deletedAt)
      : undefined;
  const gate =
    account?.account.kind === "student"
      ? (account.school?.practice ??
        (own?.canPractice === false ? "seat" : undefined))
      : undefined;
  if (account && gate)
    return <StudentWaiting gate={gate} className={account.school?.className} />;
  if (!account || loading) return <LoadingScreen overlay />;
  const all = launches(account, groups, rememberedPlace(account.account.id));
  const open = (launch: Launch) => {
    if (launch.place) choosePlace(account, launch.place);
  };
  if (all.length === 1 && all[0]!.id === "start")
    return (
      <Page width="narrow" data-launcher="" className={styles.welcome}>
        <WaveMark className={styles.mark} />
        <PageHeader title="Welcome to AMP" />
        <p className={styles.line}>
          Math at your own level, from counting to precalculus.
        </p>
        <Link
          to="/start"
          className={`${buttonClass("primary")} ${styles.primary}`}
          data-launch="start"
        >
          Get started
        </Link>
      </Page>
    );
  return (
    <Page width="narrow" data-launcher="">
      <PageHeader title="Welcome back" />
      <ul className={styles.places} aria-label="Your places">
        {all.map((launch) => (
          <li key={launch.id}>
            {/* The whole row opens it. */}
            <Link
              to="/$"
              params={{ _splat: launch.path }}
              className={styles.place}

              aria-label={launch.label}
              onClick={() => open(launch)}
              data-launch={launch.id}
            >
              <span className={styles.text}>
                <span className={styles.name}>{launch.name}</span>
                {launch.detail && (
                  <span className={styles.detail}>{launch.detail}</span>
                )}
              </span>
              <svg
                viewBox="0 0 24 24"
                className={styles.chevron}
                aria-hidden="true"
              >
                <path d="m9 6 6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
