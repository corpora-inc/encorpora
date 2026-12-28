import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { publicOrigin } from "../../../../app/route-head";
import { standing } from "../../../../lib/AppError";
import { buttonClass } from "../../../../ui/Button";
import { CopyButton } from "../../../../ui/CopyButton";
import { QrCode } from "../../../../ui/QrCode";
import { CodeTiles } from "../../join/CodeTiles";
import { joinLink } from "../../join/JoinWays";
import { presenceOptions, useStaffSession } from "../api";
import styles from "./FirstDay.module.css";

/** How often the first day asks who has arrived. */
export const FIRST_DAY_POLL_MS = 5000;

/** Where students type the code, as the board says it (locally too). */
const joinHost = () =>
  import.meta.env.DEV ? new URL(publicOrigin).host : location.host;

/**
 * A class no one has practiced in yet (docs/design/ia.md, rule 7): one
 * centred column about the one thing to do, getting students signed in. The
 * code as the board draws it, the board itself, and cards for students who
 * would rather scan. The page turns into Today by itself at the first
 * answer (TodayScreen asks again while this shows).
 */
export function FirstDay({
  place,
  code,
  cards,
  students,
  more,
}: {
  place: { org: string; class: string };
  code: string;
  /** May print sign-in cards here. */
  cards: boolean;
  students: number;
  /** A quiet choice under it: what the class is on. */
  more?: ReactNode;
}) {
  const session = useStaffSession();
  const here =
    standing(
      useQuery({
        ...presenceOptions(session, place),
        refetchInterval: FIRST_DAY_POLL_MS,
      }),
    )?.students.filter((student) => student.here).length ?? 0;
  const link = joinLink(code);
  return (
    <section
      className={styles.day}
      aria-labelledby="first-day"
      data-first-day=""
    >
      <h2 id="first-day" className={styles.lead}>
        Your students sign in with this code
      </h2>
      <div className={styles.ways}>
        <p
          className={styles.code}
          role="img"
          aria-label={`Class code ${[...code].join(" ")}`}
          data-class-code={code}
        >
          <CodeTiles code={code} solid />
        </p>
        <QrCode
          className={styles.qr}
          value={link}
          label="QR code that opens this class’s sign-in"
        />
      </div>
      <p className={styles.how}>
        At <strong translate="no">{joinHost()}/join</strong> they type it, tap
        their name and pick three pictures.
      </p>
      <div className={styles.actions}>
        <Link
          to="/school/$org/classes/$class/start"
          params={place}
          className={buttonClass("primary")}
          data-primary
        >
          Show it on the board
        </Link>
        {cards && (
          <Link
            to="/school/$org/classes/$class/cards"
            params={place}
            search={{}}
            className={buttonClass("secondary")}
          >
            Print sign-in cards
          </Link>
        )}
        <CopyButton text={link} label="Copy link" copied="Link copied" />
      </div>
      {/* Its line is always held: the first arrival moves nothing. */}
      <p className={styles.here} role="status">
        {here ? `${here} of ${students} signed in` : "\u00a0"}
      </p>
      {more && <div className={styles.more}>{more}</div>}
    </section>
  );
}
