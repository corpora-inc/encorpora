import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { SignedInMe } from "../../../account/contracts";
import { track } from "../../lib/analytics";
import { meOptions } from "../../lib/query";
import { useSessionOrNull } from "../../lib/session";
import { isStudentDevice } from "../../lib/student-device";
import { Button, buttonClass } from "../../ui/Button";
import type { Checkpoint } from "../../../learning/checkpoints";
import { pricesOptions } from "../billing/prices";
import { checkpointOptions } from "../level/api";
import { progressLines } from "../level/checkpoint-words";
import { usePlanSheetHref } from "../pay/link";
import { openingPay } from "../pay/opened-from";
import { usePlanPrices, useProgramOnSale } from "../plans/offers";
import { SUPPORT_EMAIL } from "../support/support-email";
import {
  buyableLearners,
  checkpointOf,
  planAskPersona,
  schoolAskShown,
  type AskMoment,
  type AskPersona,
} from "./rule";
import { stillSetAside, useAskStore, useDismissed } from "./store";
import { askFact, askOffer, useAskShown } from "./words";
import styles from "./Ask.module.css";

/*
 * The one ask to buy (docs/commerce-experience.md, "Asking"): a small card
 * in the page, never a pop-up, at a moment the person has just seen what AMP
 * does. Who sees one is `features/ask/rule.ts`; "Not now" sets it aside on
 * this device (a checkpoint's until the next checkpoint, features/ask/
 * store.ts). It is decided from what the screen already has (`/me`, this
 * device's memory), so it is there from the first frame and moves nothing;
 * only its price line, and on a parent's screens its progress line, wait on
 * the server, each in a reserved line.
 */

type Learner = SignedInMe["family"]["learners"][number];
type CardMoment = Exclude<AskMoment, "100">;

/* The checkpoint card a screen an adult reads shows (the first result's
   until 20 free problems, then the latest checkpoint's), decided from `/me`
   and this device's memory so the screen lays out with it from its first
   frame. Never where a child is looking: a parent's Today, an adult's own
   record, a child's page in an adult's session. */

export type CheckpointAsk = {
  learnerId: string;
  moment: ReturnType<typeof checkpointOf> & string;
};

/** The checkpoint ask for `learnerId`, or for the first of the account's
 * learners that has one (`learnerId` undefined); null when none is due.
 * What its card shows (the price, the program, the progress line) is read
 * first, so the card lays out whole and never grows under the reader; until
 * then `ask` is null and `deciding` true, and a screen with the card holds
 * its loading state so the card never pushes what is under it. */
export function useCheckpointAskDecision(
  me: SignedInMe | null | undefined,
  learnerId?: string,
): { ask: CheckpointAsk | null; deciding: boolean } {
  const session = useSessionOrNull();
  const account = session?.accountId ?? "";
  const set = useAskStore((state) => state.dismissed[account]);
  let due: CheckpointAsk | null = null;
  if (
    me &&
    session &&
    !session.accountId.startsWith("school:") &&
    planAskPersona(me, { child: isStudentDevice() })
  )
    for (const learner of buyableLearners(me)) {
      if (learnerId !== undefined && learner.id !== learnerId) continue;
      const moment = checkpointOf(learner);
      if (moment && !stillSetAside(moment, set?.[moment])) {
        due = { learnerId: learner.id, moment };
        break;
      }
    }
  const point = due && isCheckpoint(due.moment) ? due : null;
  const prices = useQuery({ ...pricesOptions, enabled: !!due });
  const funds = useProgramOnSale(due ? me : null);
  const progress = useQuery({
    ...checkpointOptions(
      session ?? { accountId: "", token: "" },
      point?.learnerId ?? "",
      (point ? Number(point.moment) : 20) as Checkpoint,
    ),
    enabled: !!point && !!session,
  });
  const ready =
    !prices.isPending && !funds.pending && (!point || !progress.isPending);
  // Decided once per moment: the card's own reads mounting again (a failed
  // price list refetches on mount, and a read with no data goes back to
  // pending) never take the card away or put its screen back to loading.
  const key = due ? `${due.learnerId}:${due.moment}` : null;
  const [decided, setDecided] = useState<string | null>(null);
  if (ready && key && decided !== key) setDecided(key);
  const settled = ready || (!!key && decided === key);
  return { ask: settled ? due : null, deciding: !!due && !settled };
}

/** "20" … "90". */
const isCheckpoint = (moment: CardMoment) => /^\d+$/.test(moment);

/**
 * An ask for a plan at `moment`, about `learnerId` (the adult's own when it
 * is theirs). Renders nothing for anyone the rule leaves out. The first
 * result and each checkpoint over practice render it in their slot,
 * `quiet` (their own "Keep practicing" leads); a parent's screens render it
 * with `progress`, the checkpoint's first line about the learner above it.
 */
export function AskCard({
  moment,
  learnerId,
  quiet = false,
  progress = false,
}: {
  moment: CardMoment;
  learnerId?: string;
  quiet?: boolean;
  progress?: boolean;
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
  const dismissed = useDismissed(session?.accountId ?? "", moment);
  const shown =
    !!persona &&
    persona !== "teacher" &&
    !dismissed &&
    // A checkpoint is the learner's own; the workbook ask follows their
    // first workbook.
    (isCheckpoint(moment)
      ? !!learner && checkpointOf(learner) === moment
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
      quiet={quiet}
      progress={progress && isCheckpoint(moment)}
    />
  );
}

function PlanAsk({
  account,
  moment,
  persona,
  learner,
  me,
  quiet,
  progress,
}: {
  account: string;
  moment: CardMoment;
  persona: Exclude<AskPersona, "teacher">;
  learner: Learner | undefined;
  me: SignedInMe;
  quiet: boolean;
  progress: boolean;
}) {
  const prices = usePlanPrices();
  const funds = useProgramOnSale(me);
  const sheet = usePlanSheetHref(learner?.id);
  const dismiss = useAskStore((state) => state.dismiss);
  const waiting = prices.pending || funds.pending;
  const offer = waiting
    ? null
    : askOffer(persona, prices.offers, funds.program, isCheckpoint(moment));
  // The program's refund terms and the scholarship line wait on the program.
  const fact = askFact(moment, persona, learner, funds);
  return (
    <section
      className={styles.card}
      data-ask={moment}
      data-persona={persona}
      aria-label="A plan"
    >
      {progress && learner && (
        <ProgressLine
          account={account}
          learner={learner}
          at={Number(moment) as Parameters<typeof checkpointOptions>[2]}
        />
      )}
      <AskFact fact={fact} />
      {/* The line is held while the plans load, so nothing moves. */}
      <p
        className={`${styles.offer} ${waiting ? "amp-skeleton" : ""}`}
        aria-busy={waiting || undefined}
        data-ask-offer=""
      >
        {offer ?? "\u00a0"}
      </p>
      <div className={styles.actions}>
        {sheet && (
          <Link
            to="/$"
            params={{ _splat: sheet.slice(1) }}
            className={buttonClass(
              quiet ? "secondary" : "primary",
              styles.action,
            )}
            data-ask-plans=""
            onClick={() => {
              openingPay("ask");
              track("ask_click", { moment, persona, to: "pay" });
            }}
          >
            See plans
          </Link>
        )}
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

/** An ask's one line, its support address a link to write to. */
export function AskFact({ fact }: { fact: string }) {
  const [before, after] = fact.split(SUPPORT_EMAIL);
  return (
    <p className={styles.fact} data-ask-fact="">
      {after === undefined ? (
        fact
      ) : (
        <>
          {before}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          {after}
        </>
      )}
    </p>
  );
}

/** On a parent's screens, what the learner did since the last checkpoint,
 * in one line held while it loads. */
function ProgressLine({
  account,
  learner,
  at,
}: {
  account: string;
  learner: Learner;
  at: Parameters<typeof checkpointOptions>[2];
}) {
  const session = useSessionOrNull();
  const progress = useQuery({
    ...checkpointOptions(
      session ?? { accountId: account, token: "" },
      learner.id,
      at,
    ),
    enabled: !!session,
  });
  useEffect(() => {
    if (progress.error)
      console.error("A checkpoint’s progress didn’t load", progress.error);
  }, [progress.error]);
  const line = progress.data
    ? progressLines(
        progress.data,
        learner.adult
          ? { kind: "own" }
          : { kind: "grown-up", name: learner.name },
        1,
      )[0]
    : null;
  return (
    <p
      className={`${styles.progress} ${progress.isPending ? "amp-skeleton" : ""}`}
      aria-busy={progress.isPending || undefined}
      data-ask-progress=""
    >
      {line ?? "\u00a0"}
    </p>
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
  const dismissed = useDismissed(session?.accountId ?? "", "school");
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
            track("ask_dismiss", {
              moment: "first-result",
              persona: "teacher",
            });
            dismiss(session.accountId, "school");
          }}
        >
          Not now
        </Button>
      </div>
    </section>
  );
}
