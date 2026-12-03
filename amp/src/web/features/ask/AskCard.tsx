import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { SignedInMe } from "../../../account/contracts";
import { track } from "../../lib/analytics";
import { meOptions } from "../../lib/query";
import { useSessionOrNull } from "../../lib/session";
import { isStudentDevice } from "../../lib/student-device";
import { Button, buttonClass } from "../../ui/Button";
import { usePlansHref } from "../plans/href";
import { usePlanPrices, useProgramOnSale } from "../plans/offers";
import {
  buyableLearners,
  localDay,
  milestoneOf,
  planAskPersona,
  schoolAskShown,
  type AskMoment,
  type AskPersona,
} from "./rule";
import { useAskStore, useDismissedToday } from "./store";
import { askFact, askOffer, useAskShown } from "./words";
import styles from "./Ask.module.css";

/*
 * The one ask to buy (docs/commerce-experience.md, "Asking"): a small card
 * in the page, never a pop-up, at a moment the person has just seen what AMP
 * does. Who sees one is `features/ask/rule.ts`; "Not now" sets it aside for
 * the rest of the day on this device. It is decided from what the screen
 * already has (`/me`, this device's memory), so it is there from the first
 * frame and moves nothing; only its price line waits on the plans, in a
 * reserved line.
 */

type Learner = SignedInMe["family"]["learners"][number];

/* The milestone card (25 or 50 of the free problems) a screen an adult
   reads shows, decided from `/me` and this device's memory so the screen
   lays out with it from its first frame. Never where a child is looking: a
   parent's Today, an adult's own record, a child's page in an adult's
   session. */

export type MilestoneAsk = { learnerId: string; moment: "25" | "50" };

/** The milestone ask for `learnerId`, or for the first of the account's
 * learners that has one (`learnerId` undefined); null when none is due. */
export function useMilestoneAsk(
  me: SignedInMe | null | undefined,
  learnerId?: string,
): MilestoneAsk | null {
  const session = useSessionOrNull();
  const account = session?.accountId ?? "";
  const set = useAskStore((state) => state.dismissed[account]);
  if (!me || !session || session.accountId.startsWith("school:")) return null;
  if (!planAskPersona(me, { child: isStudentDevice() })) return null;
  const today = localDay();
  for (const learner of buyableLearners(me)) {
    if (learnerId !== undefined && learner.id !== learnerId) continue;
    const moment = milestoneOf(learner);
    if (moment && set?.[moment] !== today)
      return { learnerId: learner.id, moment };
  }
  return null;
}

/**
 * An ask for a plan at `moment`, about `learnerId` (the adult's own when it
 * is theirs). Renders nothing for anyone the rule leaves out. The first
 * session's result screen renders `<AskCard moment="first-result"
 * learnerId={learnerId} />` in its slot.
 */
export function AskCard({
  moment,
  learnerId,
}: {
  moment: Exclude<AskMoment, "100">;
  learnerId?: string;
}) {
  const session = useSessionOrNull();
  const me = useQuery({
    ...meOptions(session ?? { accountId: "", token: "" }),
    enabled: !!session,
  }).data;
  const account = me?.signedIn ? me : null;
  const child =
    !session || session.accountId.startsWith("school:") || isStudentDevice();
  const persona = account ? planAskPersona(account, { child }) : null;
  const learner = account?.family.learners.find(
    (entry) => entry.id === learnerId,
  );
  const dismissed = useDismissedToday(session?.accountId ?? "", moment);
  const shown =
    !!persona &&
    persona !== "teacher" &&
    !dismissed &&
    // A milestone is the learner's own; the workbook ask follows their
    // first workbook.
    (moment === "25" || moment === "50"
      ? !!learner && milestoneOf(learner) === moment
      : moment === "workbook"
        ? (learner?.freeAllowance?.workbooks.made ?? 0) >= 1
        : true);
  useAskShown(moment, shown ? persona : null, `${moment}:${learnerId ?? ""}`);
  if (!shown || !account || !session) return null;
  return (
    <PlanAsk
      account={session.accountId}
      moment={moment}
      persona={persona}
      learner={learner}
      me={account}
    />
  );
}

function PlanAsk({
  account,
  moment,
  persona,
  learner,
  me,
}: {
  account: string;
  moment: Exclude<AskMoment, "100">;
  persona: Exclude<AskPersona, "teacher">;
  learner: Learner | undefined;
  me: SignedInMe;
}) {
  const prices = usePlanPrices();
  const funds = useProgramOnSale(me);
  const plans = usePlansHref();
  const dismiss = useAskStore((state) => state.dismiss);
  const opening = useAskStore((state) => state.openingPlans);
  const waiting = prices.pending || funds.pending;
  const offer = waiting ? null : askOffer(persona, prices.offers, funds.program);
  return (
    <section
      className={styles.card}
      data-ask={moment}
      data-persona={persona}
      aria-label="A plan"
    >
      <p className={styles.fact}>{askFact(moment, persona, learner)}</p>
      {/* The line is held while the plans load, so nothing moves. */}
      <p
        className={`${styles.offer} ${waiting ? "amp-skeleton" : ""}`}
        aria-busy={waiting || undefined}
        data-ask-offer=""
      >
        {offer ?? "\u00a0"}
      </p>
      <div className={styles.actions}>
        <Link
          to="/$"
          params={{ _splat: plans.slice(1) }}
          className={buttonClass("primary", styles.action)}
          data-ask-plans=""
          onClick={() => {
            opening("ask");
            track("ask_click", { moment, persona, to: "plans" });
          }}
        >
          See plans
        </Link>
        <Button
          variant="quiet"
          className={styles.action}
          data-ask-dismiss=""
          onClick={() => {
            track("ask_dismiss", { moment, persona });
            dismiss(account, moment);
          }}
        >
          Not now
        </Button>
      </div>
    </section>
  );
}

/** The school ask, for a teacher whose class is in a pilot: AMP for every
 * class, at `/schools` (where a school buys or joins the study). */
export function SchoolAsk({ demo }: { demo: boolean }) {
  const session = useSessionOrNull();
  const me = useQuery({
    ...meOptions(session ?? { accountId: "", token: "" }),
    enabled: !!session,
  }).data;
  const account = me?.signedIn ? me : null;
  const child =
    !session || session.accountId.startsWith("school:") || isStudentDevice();
  const shown =
    !!account && !!session && schoolAskShown(account, { child, demo });
  const dismissed = useDismissedToday(session?.accountId ?? "", "school");
  const dismiss = useAskStore((state) => state.dismiss);
  const visible = shown && !dismissed;
  useAskShown("first-result", visible ? "teacher" : null, "school");
  if (!visible || !session) return null;
  return (
    <section
      className={styles.card}
      data-ask="school"
      data-persona="teacher"
      aria-label="AMP for your school"
    >
      <p className={styles.fact}>Bring AMP to your school.</p>
      <p className={styles.offer}>
        Every class at its own level, with school and district reports.
      </p>
      <div className={styles.actions}>
        <Link
          to="/schools"
          hash="ways"
          className={buttonClass("primary", styles.action)}
          data-ask-schools=""
          onClick={() =>
            track("ask_click", {
              moment: "first-result",
              persona: "teacher",
              to: "schools",
            })
          }
        >
          For schools
        </Link>
        <Button
          variant="quiet"
          className={styles.action}
          data-ask-dismiss=""
          onClick={() => {
            track("ask_dismiss", { moment: "first-result", persona: "teacher" });
            dismiss(session.accountId, "school");
          }}
        >
          Not now
        </Button>
      </div>
    </section>
  );
}
