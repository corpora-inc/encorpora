import { useEffect, useRef, useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { pilotPage } from "../../../research/report";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { isStudentDevice } from "../../lib/student-device";
import { Button } from "../../ui/Button";
import { Toast } from "../../ui/Toast";
import card from "../ask/Ask.module.css";
import { placeShown, restorePlace } from "./api";

const DAY = new Intl.DateTimeFormat(undefined, {
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});
/** "January 28", from the server's calendar day (`YYYY-MM-DD`): the day
 * the mail named, whatever zone this browser is in. */
export const placeDay = (day: string) =>
  DAY.format(new Date(`${day}T12:00:00Z`));

/** What the place rule says to an account, in the words its mails use
 * (docs/research-join.md, "Keeping a place"). */
export const placeWords = {
  held: (day: string) => ({
    fact: `Your study place is held until ${placeDay(day)}.`,
    more: "One answered problem keeps it.",
  }),
  lapsed: (day: string) => ({
    fact: `Your study place lapsed on ${placeDay(day)}.`,
    // True of an account that deleted its learning data too.
    more: "A lapse deletes nothing.",
  }),
  restore: "Take your place back",
  /** Every place taken: the study page's own words. */
  full: {
    fact: pilotPage.form.full.heading,
    more: pilotPage.form.full.body,
  },
} as const;

/** Takes a lapsed place back: one press, and what it came to. Shared by the
 * card and Account, Privacy. */
export function useRestorePlace() {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const [error, setError] = useState("");
  const restore = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setFull("full" in (await restorePlace(session)));
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "take the study place back",
          fallback: "That didn’t go through. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, full, error, restore, dismiss: () => setError("") };
}

/** How much of the words must be inside the window, and for how long,
 * before they count as shown: most of them, held a moment. A card that is
 * drawn below the fold, or scrolled past, was not read. */
export const SHOWN_SHARE = 0.6;
export const SHOWN_MS = 1000;

/** Where in an element's box, as shares of its width and height, the page
 * is asked what is on top: the middle first, then toward each corner. */
const LOOKS = [
  [0.5, 0.5],
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
] as const;

/** Whether the element can be read where it is in the window: at its
 * middle, and at most of `LOOKS` (the same share as `SHOWN_SHARE`), inside
 * the part of its box the window shows, the topmost thing on the page is
 * the element or inside it. An overlay open over the page (the pay sheet
 * over an adult's home, features/pay/hosts.tsx), a dialog or a scrim covers
 * it; a bar fixed to an edge of the window over a strip of it does not.
 * Anything that takes the page out of reach (`inert`, `aria-hidden`)
 * covers it too. A browser that cannot say what is on top never says
 * uncovered. */
export function uncovered(node: Element): boolean {
  if (typeof document.elementFromPoint !== "function") return false;
  if (node.closest('[inert],[aria-hidden="true"]')) return false;
  const box = node.getBoundingClientRect();
  const left = Math.max(box.left, 0);
  const top = Math.max(box.top, 0);
  const width = Math.min(box.right, window.innerWidth) - left;
  const height = Math.min(box.bottom, window.innerHeight) - top;
  if (width < 1 || height < 1) return false;
  const clear = LOOKS.map(([x, y]) => {
    const onTop = document.elementFromPoint(left + width * x, top + height * y);
    return !!onTop && node.contains(onTop);
  });
  return (
    clear[0]! &&
    clear.filter(Boolean).length >= Math.ceil(LOOKS.length * SHOWN_SHARE)
  );
}

/** Tells the server the place's words were shown, once: for an account with
 * no confirmed address they are the only notice, and its days run from when
 * they were seen (src/research/place.ts `placeShown`). Seen means the
 * element the returned ref is on is itself inside the window of a tab that
 * is being looked at, most of it, with nothing over it, for a moment: drawn
 * on a page is not enough, since on a class's Today the card sits under the
 * class, and an overlay can be open over an adult's home (`uncovered`). A
 * browser that cannot say so never counts, and a failure is tried again the
 * next time the words come into view; until one succeeds the place can't
 * lapse. */
export function usePlaceShown<E extends Element>(unseen: boolean) {
  const session = useSession();
  const current = useRef(session);
  current.current = session;
  const [node, setNode] = useState<E | null>(null);
  useEffect(() => {
    if (!unseen || !node || typeof IntersectionObserver === "undefined") return;
    let told = false;
    let inView = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      if (!inView || document.visibilityState !== "visible") {
        clearTimeout(timer);
        timer = undefined;
        return;
      }
      if (told || timer !== undefined) return;
      // The moment counts only when nothing covers the words at its start
      // and at its end. Covered, they are looked at again a moment later:
      // nothing else says when an overlay closes.
      const clear = uncovered(node);
      timer = setTimeout(() => {
        timer = undefined;
        if (!clear || !uncovered(node)) {
          settle();
          return;
        }
        told = true;
        // Nothing here is the person's to do or to read: the failure is
        // logged, and the words say so again the next time they are seen.
        placeShown(current.current).catch((failure: unknown) => {
          reportError(failure, "record that the study place card was shown");
          told = false;
        });
      }, SHOWN_MS);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        inView =
          !!entry &&
          entry.isIntersecting &&
          entry.intersectionRatio >= SHOWN_SHARE;
        settle();
      },
      { threshold: [0, SHOWN_SHARE, 1] },
    );
    observer.observe(node);
    document.addEventListener("visibilitychange", settle);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", settle);
      clearTimeout(timer);
    };
  }, [unseen, node]);
  return setNode;
}

/**
 * The place rule's word on an adult's home (docs/research-join.md, "Keeping
 * a place"): after the notice, that the place is held and what keeps it;
 * after a lapse, that it lapsed, that a lapse deletes nothing, and the one button
 * that takes it back. The mails' link lands here. A card in the page's own
 * flow, decided from `/me`, never where a child is signed in. With every
 * place taken, the card says what the study page says. Shown, it says so
 * to the server when the notice is one no screen had shown (`usePlaceShown`).
 */
export function StudyPlaceCard({ me }: { me: SignedInMe }) {
  const { busy, full, error, restore, dismiss } = useRestorePlace();
  const place = me.research?.sharing ? me.research.place : undefined;
  const shows = !!place && !isStudentDevice();
  const shown = usePlaceShown<HTMLElement>(
    shows && "held" in place && place.unseen === true,
  );
  if (!place || !shows) return null;
  const lapsed = "lapsed" in place;
  const words = full
    ? placeWords.full
    : lapsed
      ? placeWords.lapsed(place.lapsed)
      : placeWords.held(place.held);
  return (
    <section
      ref={shown}
      className={card.card}
      data-study-place={full ? "full" : lapsed ? "lapsed" : "held"}
      aria-labelledby="study-place"
    >
      <h2 id="study-place" className={card.fact}>
        {words.fact}
      </h2>
      <p className={card.offer}>{words.more}</p>
      {lapsed && !full && (
        <div className={card.actions}>
          <Button
            variant="primary"
            className={card.action}
            aria-busy={busy || undefined}
            data-study-place-restore=""
            onClick={() => void restore()}
          >
            {placeWords.restore}
          </Button>
        </div>
      )}
      <Toast message={error} onDismiss={dismiss} />
    </section>
  );
}
