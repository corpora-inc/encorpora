import { useCallback, useState } from "react";
import { z } from "zod";
import type { Me } from "../../../account/contracts";
import type { AuthSession } from "../../auth";
import { request } from "../../lib/api";
import { meOptions, queryClient } from "../../lib/query";

/*
 * That games are on, said once. They start on for a family's own children
 * and for an adult learning for themselves (docs/rewards.md, "Where rewards
 * start"), so the first time one of their screens shows games it says so,
 * with the ways to limit or stop them beside it. The account keeps that it
 * has seen it (`/me` `gamesTold`, server account/told.ts), so no second
 * device or second screen of theirs says it again.
 */

/** Whether this account has already been told, on any device. */
export const gamesTold = (me: Me | undefined): boolean =>
  !!me?.signedIn && me.gamesTold === true;

/** Where this page is saying it now. Seen or not, it stays said there, in
 * its place, until its reader acts on it or loads AMP again: a child's
 * practice and back must not move what they were reading. */
let saying: string | null = null;
const place = (account: string, shelf: string) => `${account} ${shelf}`;
export const stillSaying = (account: string, shelf: string) =>
  saying === place(account, shelf);

/** Tells the account's record, and this page's copy of it. */
async function tell(session: AuthSession) {
  const { queryKey } = meOptions(session);
  if (gamesTold(queryClient.getQueryData<Me>(queryKey))) return;
  queryClient.setQueryData<Me>(queryKey, (me) =>
    me?.signedIn ? { ...me, gamesTold: true } : me,
  );
  await request("/me/told", z.object({ told: z.literal("games") }), {
    token: session.token,
    body: { notice: "games" },
  });
}

/** `news`: say it on this visit, all of it (the words never change while
 * they are read). `seen` goes on the block: told once it has been on
 * screen, not before. `done` when they set limits or turn games off. */
export function useGamesNews(
  session: AuthSession,
  shelf: string,
): {
  news: boolean;
  seen: (element: HTMLElement | null) => (() => void) | undefined;
  done: () => void;
} {
  const account = session.accountId;
  const [news] = useState(() => {
    const said = gamesTold(
      queryClient.getQueryData<Me>(meOptions(session).queryKey),
    );
    return !said || stillSaying(account, shelf);
  });
  const told = useCallback(() => {
    tell(session).catch((error: unknown) =>
      console.warn("Games will be shown as new again", error),
    );
  }, [session]);
  const seen = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !news) return undefined;
      const watch = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          watch.disconnect();
          saying = place(account, shelf);
          told();
        },
        { threshold: 0.75 },
      );
      watch.observe(element);
      return () => watch.disconnect();
    },
    [account, shelf, news, told],
  );
  const done = useCallback(() => {
    if (!news) return;
    saying = null;
    told();
  }, [news, told]);
  return { news, seen, done };
}
