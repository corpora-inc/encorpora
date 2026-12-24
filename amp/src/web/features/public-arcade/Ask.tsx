import { useEffect } from "react";
import { LIMIT_WAYS } from "../../../public-arcade/asks";
import { count } from "../../../public-arcade/count";
import type { Ask as AskKind } from "../../../public-arcade/contracts";
import { FROM_GAMES } from "../../lib/clean-arrival";
import { Button, buttonClass } from "../../ui/Button";
import { Dialog } from "../../ui/house";
import { scrimRef } from "../../ui/scrim";
import styles from "./PublicArcade.module.css";
import { signingUp, wayHref } from "./ways";

/** Whether this browser is signed in to AMP, by the gate's word on the page
 * (web/library-gate.ts). */
export const signedInHere = () =>
  document.documentElement.getAttribute("data-ask") === "member";

/**
 * An ask, over the paused game or the avatar maker: what happened, one line
 * to the grown-up, the way into AMP, and always a way on without it. In a
 * game it is put up between rounds, or when the free play is over
 * (GamePlayer.tsx). The last one has every way on (asks.ts `LIMIT_WAYS`).
 *
 * It is for the grown-up and leads to upright pages, so it reads the way the
 * device is held: its player renders it beside the screen (the bar and the
 * stage, which a landscape game's page turns on an upright phone:
 * features/games/Game.module.css), never inside it, over the whole player,
 * and puts that screen out of reach (`inert`) while it is up.
 *
 * It is the house's dialog (ui/house.ts), opened in the player (`within`):
 * the focus stays in it until it is answered. Its own buttons answer it; a
 * touch outside it does nothing (a child's stray touch must not put away
 * what is said to the grown-up), and Escape is the way on without an
 * account, as that button is.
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
  within,
}: {
  page: string;
  kind: Exclude<AskKind, "member">;
  title: string;
  earns: string | null;
  /** The player's own line, before the grown-up's. */
  after?: string;
  /** The way on without one. */
  on: string;
  onOn: () => void;
  /** The player it is over: its root, from state (not shown until it is
   * there). */
  within: HTMLElement | null;
}) {
  const member = signedInHere();
  const counted = member ? "member" : kind;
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
      href={member ? `/${FROM_GAMES}` : wayHref("account")}
      data-arcade-join=""
      onClick={() => {
        count({ page, what: "taken", ask: counted });
        if (!member) signingUp(earns !== null);
      }}
    >
      {member ? "Practice in AMP" : "Make a free account"}
    </a>
  );
  const goOn = (
    <Button
      data-focus=""
      variant={kind === "limit" ? "secondary" : "primary"}
      onClick={onOn}
      data-arcade-on=""
    >
      {on}
    </Button>
  );
  return (
    <Dialog
      open
      onClose={onOn}
      title={title}
      // Its own buttons are its ways out.
      close={null}
      held
      container={within}
      scrimRef={scrimRef}
      className={styles.ask}
      classes={{
        scrim: styles.over,
        frame: styles.askFrame,
        head: styles.askHead,
      }}
      marks={{ "data-arcade-ask": counted }}
    >
      {after && <p>{after}</p>}
      {line && <p>{line}</p>}
      <div className={styles.ways}>
        {kind === "limit" ? join : goOn}
        {kind === "limit" ? goOn : join}
      </div>
      {kind === "limit" && !member && (
        <ul className={styles.more}>
          {LIMIT_WAYS.map(({ way, ask, link }) => (
            <li key={way}>
              <a
                href={wayHref(way)}
                onClick={() => count({ page, what: "taken", ask })}
              >
                {link}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
