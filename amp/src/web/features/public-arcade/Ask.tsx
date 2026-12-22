import { useEffect, useId } from "react";
import { count } from "../../../public-arcade/count";
import type { Ask as AskKind } from "../../../public-arcade/contracts";
import { keepSignUpIntent } from "../../lib/program-choice";
import { Button, buttonClass } from "../../ui/Button";
import { scrimRef } from "../../ui/scrim";
import game from "../games/Game.module.css";
import { takeAlong } from "./kept";
import styles from "./PublicArcade.module.css";

/** Whether this browser is signed in to AMP, by the gate's word on the page
 * (web/library-gate.ts). */
export const signedInHere = () =>
  document.documentElement.getAttribute("data-ask") === "member";

/**
 * An ask, over the paused game or the avatar maker: what happened, one line
 * to the grown-up, the way into AMP, and always a way on without it. It is
 * put up only between rounds (GamePlayer.tsx).
 *
 * `earns`: whether an account made now earns play with right answers
 * (public-arcade/contracts.ts `PublicShelf`); never promised when it does not.
 */
export function Ask({
  page,
  kind,
  title,
  earns,
  after,
  on,
  onOn,
}: {
  page: string;
  kind: Exclude<AskKind, "member">;
  title: string;
  earns: string | null;
  /** A last line, for whoever goes on without an account. */
  after?: string;
  /** The way on without one. */
  on: string;
  onOn: () => void;
}) {
  const member = signedInHere();
  const counted = member ? "member" : kind;
  const titleId = useId();
  useEffect(
    () => count({ page, what: "asked", ask: counted }),
    [page, counted],
  );
  const line = member
    ? earns && `In AMP, ${earns}.`
    : earns
      ? `Grown-ups: with a free AMP account, ${earns}.`
      : "Grown-ups: AMP teaches math one problem at a time. Starting is free.";
  const join = (
    <a
      className={
        kind === "limit"
          ? `${buttonClass("primary")} ${styles.join}`
          : `${buttonClass("secondary")} ${styles.joinLater}`
      }
      href={member ? "/" : "/sign-up"}
      data-arcade-join=""
      onClick={() => {
        count({ page, what: "taken", ask: counted });
        if (member) return;
        takeAlong();
        // Why this sign-up, for its words and its count, kept for the tab
        // (lib/program-choice.ts). Its words say right answers earn play,
        // so where they do not, this is a plain free start.
        keepSignUpIntent({ entry: earns ? "pitch-arcade" : "pitch-try", free: true });
      }}
    >
      {member ? "Practice in AMP" : "Make a free account"}
    </a>
  );
  const goOn = (
    <Button
      autoFocus
      variant={kind === "limit" ? "secondary" : "primary"}
      onClick={onOn}
      data-arcade-on=""
    >
      {on}
    </Button>
  );
  return (
    <div className={game.held} data-scrim="" ref={scrimRef}>
      <div
        className={styles.ask}
        role="dialog"
        aria-labelledby={titleId}
        data-arcade-ask={counted}
      >
        <h2 id={titleId}>{title}</h2>
        {line && <p>{line}</p>}
        {after && <p>{after}</p>}
        <div className={styles.ways}>
          {kind === "limit" ? join : goOn}
          {kind === "limit" ? goOn : join}
        </div>
      </div>
    </div>
  );
}
