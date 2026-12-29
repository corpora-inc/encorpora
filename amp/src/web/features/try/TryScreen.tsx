import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { GradeBand } from "../../../curriculum/types";
import { gradeNumber } from "../../../learning/frontier";
import {
  visitStarts,
  VISIT_ANSWERS,
  type VisitStart,
} from "../../../learning/visit-start";
import { visitStartNames } from "../../../learning/visit-start-names";
import { calculatorAllowed } from "../../../math/calculator";
import type { Step } from "../../../math/scene/timeline";
import type { Outcome } from "../../../server/repository";
import type { ProgressSnapshot } from "../../../server/progress";
import { authStep } from "../../app/auth-links";
import { RootLink, useToRoot } from "../../nav/root";
import { brand } from "../../../brand";
import { learningCatalogOptions } from "../../learning-transport";
import { track } from "../../lib/analytics";
import { forgetHelp, helpUsedBefore } from "../../lib/help-events";
import { logAhead } from "../../lib/ahead";
import { keepSignUpIntent } from "../../lib/program-choice";
import {
  PracticeWorkspace,
  usePracticeViewport,
} from "../../PracticeWorkspace";
import { BrandMark } from "../../ui/BrandMark";
import { buttonClass } from "../../ui/Button";
import { Loading } from "../../ui/Loading";
import { Page } from "../../ui/Page";
import { PageHeader } from "../../ui/PageHeader";
import { TilePicker } from "../../ui/TileChoice";
import { Toast } from "../../ui/Toast";
import { LevelDots } from "../level/LevelDots";
import { AnswerFeedback } from "../practice/AnswerFeedback";
import { canListen } from "../practice/Listen";
import {
  answer,
  lessonFor,
  nextProblem,
  readServed,
  visitRefusal,
  visitResult,
  type Served,
  type VisitResultData,
} from "./api";
import {
  clearVisit,
  heldVisit,
  holdVisit,
  type HeldVisit,
} from "./visit-store";
import { VisitResult } from "./VisitResult";
import styles from "./Try.module.css";

type Phase = "choose" | "loading" | "practice" | "result";
type Attempt = {
  requestId: string;
  response: string;
  hintViewed?: true;
  help?: string[];
};
type Next = Promise<{ served: Served; raw: unknown }>;

const SOMETHING_FAILED =
  "That didn’t go through. Check your connection and try again.";

/**
 * `/try-it`: answering before an account (docs/parent-signup.md). "Where
 * should practice start?", then the first session a new learner answers,
 * on the practice screen itself (`PracticeWorkspace`, `AnswerFeedback`),
 * then where practice starts. The answers stay in this browser
 * (`visit-store.ts`) until a free account keeps them.
 *
 * Where visits are off, or this address has started too many, the visitor
 * goes on to sign-up as Try it free always did: no error to read.
 */
export function TryScreen() {
  const navigate = useNavigate();
  const toRoot = useToRoot();
  const [stored] = useState(heldVisit);
  const [visit, setVisit] = useState<HeldVisit | null>(stored);
  const [phase, setPhase] = useState<Phase>(
    !stored
      ? "choose"
      : stored.entries.length >= VISIT_ANSWERS
        ? "result"
        : "loading",
  );
  const [start, setStart] = useState<VisitStart | null>(null);
  const [served, setServed] = useState<Served | null>(null);
  const [response, setResponse] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [hint, setHint] = useState("");
  const [hintCue, setHintCue] = useState<{
    problemId: string;
    steps: Step[];
  } | null>(null);
  const [pending, setPending] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<VisitResultData | null>(null);
  const [resultFailed, setResultFailed] = useState(false);
  const upcoming = useRef<Next | null>(null);
  const catalog = useQuery(learningCatalogOptions);
  usePracticeViewport(phase === "practice");

  /** Visits are off here, or busy from this address: sign-up instead. */
  const fallBack = (reason: "unavailable" | "busy") => {
    track("visit_unavailable", { reason });
    keepSignUpIntent({ entry: "pitch-try" });
    void navigate({ ...authStep("sign-up"), replace: true });
  };
  /** A failure: sign-up when visits can't go on here, the start again when
   * this visit's answers no longer stand, else the message. */
  const visitFailed = (cause: unknown) => {
    const refusal = visitRefusal(cause);
    if (refusal === "unavailable" || refusal === "busy")
      return fallBack(refusal);
    if (refusal === "complete") return showResult();
    if (refusal === "ended") {
      console.warn("This visit no longer stands; starting again", cause);
      clearVisit();
      setVisit(null);
      setServed(null);
      setPhase("choose");
      return;
    }
    console.error("A visit request failed", cause);
    setError(SOMETHING_FAILED);
  };
  const show = (next: Served, raw: unknown, base: HeldVisit) => {
    const held: HeldVisit = {
      ...base,
      nonce: next.nonce,
      open: { served: raw, sealed: next.sealed, index: next.index },
    };
    holdVisit(held);
    setVisit(held);
    setServed(next);
    setResponse("");
    setOutcome(null);
    setProgress(null);
    setHint("");
    setHintCue(null);
    setPending(null);
    setPhase("practice");
  };
  const ask = (base: {
    start: VisitStart;
    nonce?: string;
    entries: HeldVisit["entries"];
  }): Next => nextProblem(base);

  // A visit held from before: its open problem again, else its next one.
  useEffect(() => {
    if (!stored || stored.entries.length >= VISIT_ANSWERS) {
      if (stored) void loadResult(stored);
      return;
    }
    track("visit_resume");
    const reopen = stored.open
      ? readServed(stored.open.served).then((served) => ({
          served,
          raw: stored.open!.served,
        }))
      : ask(stored);
    reopen
      .then(({ served, raw }) => show(served, raw, stored))
      .catch((cause: unknown) => {
        // A stored problem that can't be shown: ask for it again.
        if (stored.open) {
          console.warn("The stored problem couldn't be shown", cause);
          return ask({ ...stored })
            .then(({ served, raw }) => show(served, raw, stored))
            .catch(visitFailed);
        }
        visitFailed(cause);
      });
  }, []);

  /** The choice is the start: the chosen tile stays marked while the first
   * problem arrives. A failure clears the mark, and the tiles choose again. */
  async function begin(chosen: VisitStart) {
    if (busy) return;
    setStart(chosen);
    setBusy(true);
    setError("");
    track("visit_start", { start: chosen });
    try {
      const { served, raw } = await ask({ start: chosen, entries: [] });
      show(served, raw, {
        start: chosen,
        nonce: served.nonce,
        entries: [],
        open: null,
      });
    } catch (cause) {
      setStart(null);
      visitFailed(cause);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!visit || !served || busy) return;
    const problem = served.problem;
    const help = helpUsedBefore(problem.id);
    const attempt: Attempt = pending ?? {
      requestId: crypto.randomUUID(),
      response,
      ...(problem.hintSupport && hint ? { hintViewed: true as const } : {}),
      ...(help.length ? { help } : {}),
    };
    setPending(attempt);
    setBusy(true);
    setError("");
    try {
      const answered = await answer(visit, served.sealed, {
        problemId: problem.id,
        ...attempt,
      });
      forgetHelp(problem.id);
      const entries = answered.entry
        ? [...visit.entries, answered.entry]
        : visit.entries;
      const held: HeldVisit = { ...visit, entries, open: null };
      holdVisit(held);
      setVisit(held);
      setOutcome(answered.outcome);
      setProgress(answered.progress ?? null);
      setPending(null);
      track("visit_answer", {
        answered: Math.min(VISIT_ANSWERS, Math.max(1, entries.length)),
      });
      // The next problem is planned now, from this answer.
      upcoming.current = entries.length < VISIT_ANSWERS ? ask(held) : null;
      upcoming.current?.catch((cause: unknown) =>
        logAhead("The next problem didn't load ahead", cause),
      );
    } catch (cause) {
      setPending(null);
      visitFailed(cause);
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    if (!visit || busy) return;
    if (visit.entries.length >= VISIT_ANSWERS) return showResult();
    setBusy(true);
    setError("");
    try {
      const ahead = upcoming.current ?? ask(visit);
      upcoming.current = null;
      const { served, raw } = await ahead.catch((cause: unknown) => {
        logAhead("The next problem didn't arrive ahead; asking again", cause);
        return ask(visit);
      });
      show(served, raw, visit);
    } catch (cause) {
      visitFailed(cause);
    } finally {
      setBusy(false);
    }
  }

  function showResult() {
    setPhase("result");
    if (visit) void loadResult(visit);
  }
  async function loadResult(held: HeldVisit) {
    setResultFailed(false);
    try {
      const read = await visitResult(held);
      // What it names next is what practice opens on once this is kept.
      if (read.next && heldVisit()?.nonce === held.nonce) {
        const planned = { ...held, next: read.next };
        holdVisit(planned);
        setVisit(planned);
      }
      setResult(read);
      track("visit_result_view");
    } catch (cause) {
      const refusal = visitRefusal(cause);
      if (refusal) return visitFailed(cause);
      console.error("The visit's result didn't load", cause);
      setResultFailed(true);
    }
  }

  const signIn = () => {
    track("visit_sign_in_click");
    keepSignUpIntent(null);
    void navigate(authStep("sign-in"));
  };
  const keep = (from?: "explain") => {
    track("visit_keep_click", { to: "account", ...(from && { from }) });
    keepSignUpIntent({ entry: "pitch-try" });
    void navigate(authStep("sign-up"));
  };
  /** The study: its page applies, signs up and comes back to it; joined,
   * a new account's first stop keeps these answers ("Who answered these?"). */
  const study = () => {
    track("visit_keep_click", { to: "study" });
    void navigate({ to: "/research/pilot" });
  };

  if (phase === "practice" && served && visit) {
    const problem = served.problem;
    const skill = catalog.data?.skills.find(
      (entry: { id: string }) => entry.id === problem.skillId,
    ) as { title?: string; strand?: string; gradeBand?: string } | undefined;
    return (
      <div className="shell app-shell practice-shell immersive" data-visit="">
        <PracticeWorkspace
          key={problem.id}
          problem={problem}
          skillTitle={skill?.title}
          strand={skill?.strand}
          lesson={
            catalog.data?.lessons.find((entry: { templateIds: string[] }) =>
              entry.templateIds.includes(problem.templateId),
            ) ?? served.lesson
          }
          listen={canListen(skill?.gradeBand)}
          calculator={calculatorAllowed(
            { id: problem.templateId },
            skill?.strand,
            gradeNumber[skill?.gradeBand as GradeBand] ?? 0,
          )}
          navigation={
            <RootLink
              className="workspace-level"
              aria-label="AMP home"
              data-visit-home=""
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 11.5 12 5l8 6.5M6.5 10v9.5h11V10" />
              </svg>
              <span className="workspace-level-label" aria-hidden="true">
                AMP
              </span>
            </RootLink>
          }
          exit={() => toRoot()}
          exitHref="/"
          status={<LevelDots answered={visit.entries.length} />}
          explainWall={{
            signUp: () => keep("explain"),
            signIn,
          }}
          response={response}
          setResponse={setResponse}
          outcome={outcome}
          answerFeedback={
            outcome &&
            catalog.data && (
              <AnswerFeedback
                key={outcome.id}
                outcome={outcome}
                finding={Math.min(VISIT_ANSWERS, visit.entries.length)}
                warmUp
                skills={catalog.data.skills}
                templates={catalog.data.templates}
                identity={["visit", visit.nonce]}
                loadProgress={async () => {
                  if (!progress)
                    throw new Error("No progress with this answer");
                  return progress;
                }}
                busy={busy}
              />
            )
          }
          hint={hint}
          hintCue={hintCue}
          busy={busy}
          pending={!!pending}
          error={error}
          clearError={() => setError("")}
          submit={() => void submit()}
          next={() => void next()}
          requestHint={() => {
            const support = problem.hintSupport;
            if (!support) {
              console.warn("This problem came without its hint");
              return;
            }
            setHint(support.hint);
            setHintCue(
              support.cue
                ? { problemId: problem.id, steps: support.cue }
                : null,
            );
          }}
          requestLesson={async () => {
            const read = await lessonFor(visit, served.index, served.sealed);
            const updated = { ...served, sealed: read.sealed };
            setServed(updated);
            const held: HeldVisit = {
              ...visit,
              open: visit.open && { ...visit.open, sealed: read.sealed },
            };
            holdVisit(held);
            setVisit(held);
            return read.lesson;
          }}
        />
      </div>
    );
  }

  return (
    <div data-visit="">
      <header className={styles.bar}>
        <RootLink
          className={styles.brand}
          aria-label={`${brand.name} ${brand.expansion}, home`}
        >
          <BrandMark />
        </RootLink>
        <Link
          {...authStep("sign-in")}
          onClick={() => {
            track("visit_sign_in_click");
            keepSignUpIntent(null);
          }}
          className={buttonClass("quiet", styles.signIn)}
        >
          Sign in
        </Link>
      </header>
      <Page>
        {phase === "choose" ? (
          <div className={styles.body} data-visit-start="">
            <PageHeader
              title="Where should practice start?"
              subtitle="Choose the closest to begin. Practice adjusts with every answer."
            />
            <TilePicker
              label="Where should practice start?"
              tiles={visitStarts.map((id) => ({
                value: id,
                label: visitStartNames[id],
              }))}
              value={start}
              onChange={(id) => void begin(id)}
              columns={{ narrow: 2, wide: 4 }}
              disabled={busy}
            />
            <p className={styles.hint}>
              {`${VISIT_ANSWERS} warm-up problems, no account needed.`}
            </p>
          </div>
        ) : phase === "result" ? (
          <VisitResult
            result={result}
            failed={resultFailed && !!visit}
            retry={() => {
              if (visit) void loadResult(visit);
            }}
            keep={() => keep()}
            study={study}
          />
        ) : (
          <Loading />
        )}
      </Page>
      <Toast
        message={phase === "practice" ? "" : error}
        onDismiss={() => setError("")}
      />
    </div>
  );
}
