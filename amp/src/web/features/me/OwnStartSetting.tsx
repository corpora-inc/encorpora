import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  adultStartPhrases,
  OWN_PRACTICE_MIN_AGE,
  type AdultStart,
} from "../../../learning/starting-point";
import { useSession } from "../../lib/session";
import { AppError } from "../../lib/AppError";
import { buttonClass } from "../../ui/Button";
import { Toast } from "../../ui/Toast";
import { YearField } from "../../ui/YearField";
import { useChangeOwnStart } from "./api";
import pages from "../account/AccountPages.module.css";

/** The newest year offered is one own practice allows (`ownPracticeAllowed`:
 * a full year past the minimum age); the oldest is the year before "Adult"
 * (ui/YearField's, the year 25 years ago). */
const OWN_YOUNGEST = OWN_PRACTICE_MIN_AGE + 1;
const ADULT_AGE = 25;

/**
 * Account → Learners, the adult's own practice: where it starts, and the
 * year they were born, given again to correct it (Q-57). The year sets the
 * start as it did when they began; the learner still keeps no birth year,
 * and every answer stays. Their levels and record are one link away.
 */
export function OwnStartSetting({
  start,
}: {
  start: AdultStart | null | undefined;
}) {
  const session = useSession();
  const change = useChangeOwnStart(session);
  const [saved, setSaved] = useState("");
  const failure =
    change.error instanceof AppError
      ? change.error.message
      : change.error
        ? "Your start didn’t change. Check your connection, then try again."
        : "";
  const choose = (year: number) => {
    change.reset();
    change.mutate(year, {
      onSuccess: ({ start: next }) =>
        setSaved(`Practice now begins with ${adultStartPhrases[next]}.`),
      onError: (error) =>
        console.error("The start of own practice did not change", error),
    });
  };
  return (
    <>
      <p className={pages.quietLine} data-own-start={start ?? ""}>
        {start
          ? "Set from the year you were born."
          : "Your birth year sets where practice starts."}
      </p>
      <div className={pages.detailActions}>
        <Link to="/me" className={buttonClass("secondary")}>
          Your levels
        </Link>
        {/* The app's one birth-year picker, anchored to this button. Own
            practice starts at 13, so only years it allows are offered;
            older than the years shown is "Adult". The learner keeps no birth year,
            so nothing is shown as chosen. */}
        <span data-own-birth-year="">
          <YearField
            button="Change birth year"
            label="Your birth year"
            value=""
            adult
            youngest={OWN_YOUNGEST}
            count={ADULT_AGE - OWN_YOUNGEST}
            busy={change.isPending}
            onChange={(year) => choose(Number(year))}
          />
        </span>
      </div>
      <Toast message={failure} onDismiss={() => change.reset()} />
      <Toast message={saved} tone="status" onDismiss={() => setSaved("")} />
    </>
  );
}
