import { useCallback, useState } from "react";

/*
 * That games are on, said once. They start on for a family's own children
 * and for an adult learning for themselves (docs/rewards.md, "Where rewards
 * start"), so the first time one of their screens shows games it says so,
 * with the ways to limit or stop them beside it. This device keeps that the
 * account has seen it.
 */
const key = (account: string) => `amp.games-told.${account}`;

/** Whether this account has already been told, on this device. */
export function gamesTold(account: string): boolean {
  try {
    return localStorage.getItem(key(account)) !== null;
  } catch (error) {
    console.warn("Whether games were shown couldn’t be read", error);
    return true;
  }
}

/** `news`: say it on this visit, all of it (the words never change while
 * they are read). `seen` goes on the block: told once it has been on
 * screen, not before. */
export function useGamesNews(account: string): {
  news: boolean;
  seen: (element: HTMLElement | null) => (() => void) | undefined;
} {
  const [news] = useState(() => !gamesTold(account));
  const seen = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !news) return undefined;
      const watch = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          watch.disconnect();
          try {
            localStorage.setItem(key(account), "1");
          } catch (error) {
            console.warn("Games will be shown as new again", error);
          }
        },
        { threshold: 0.75 },
      );
      watch.observe(element);
      return () => watch.disconnect();
    },
    [account, news],
  );
  return { news, seen };
}
