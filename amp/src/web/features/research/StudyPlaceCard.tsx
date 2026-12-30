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
    more: "Progress is kept.",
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

/** Tells the server the card is on the screen, once, while the page is the
 * one being looked at: for an account with no confirmed address this card
 * is the only notice, and its days run from when it was shown
 * (src/research/place.ts `placeShown`). A failure is tried again the next
 * time the card is shown; until one succeeds the place can't lapse. */
export function usePlaceShown(unseen: boolean) {
  const session = useSession();
  const current = useRef(session);
  current.current = session;
  useEffect(() => {
    if (!unseen) return;
    let told = false;
    const tell = () => {
      if (told || document.visibilityState !== "visible") return;
      told = true;
      // Nothing here is the person's to do or to read: the failure is
      // logged, and the card says so again the next time it is shown.
      placeShown(current.current).catch((failure: unknown) => {
        reportError(failure, "record that the study place card was shown");
        told = false;
      });
    };
    tell();
    document.addEventListener("visibilitychange", tell);
    return () => document.removeEventListener("visibilitychange", tell);
  }, [unseen]);
}

/**
 * The place rule's word on an adult's home (docs/research-join.md, "Keeping
 * a place"): after the notice, that the place is held and what keeps it;
 * after a lapse, that it lapsed, that progress is kept, and the one button
 * that takes it back. The mails' link lands here. A card in the page's own
 * flow, decided from `/me`, never where a child is signed in. With every
 * place taken, the card says what the study page says. Shown, it says so
 * to the server when the notice is one no screen had shown (`usePlaceShown`).
 */
export function StudyPlaceCard({ me }: { me: SignedInMe }) {
  const { busy, full, error, restore, dismiss } = useRestorePlace();
  const place = me.research?.sharing ? me.research.place : undefined;
  const shows = !!place && !isStudentDevice();
  usePlaceShown(shows && "held" in place && place.unseen === true);
  if (!place || !shows) return null;
  const lapsed = "lapsed" in place;
  const words = full
    ? placeWords.full
    : lapsed
      ? placeWords.lapsed(place.lapsed)
      : placeWords.held(place.held);
  return (
    <section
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
