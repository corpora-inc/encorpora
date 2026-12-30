import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useSession } from "../../../lib/session";
import { familyHref } from "../redirects";
import { useAskAbout } from "./about";
import { AskMark } from "./AskMark";
import type { Prepared } from "./api";
import styles from "./AskMark.module.css";

/** The way in to Ask AMP (BarEntry.tsx) in words, where a parent reads about their kids: a line
 * that looks like the question box it opens, and one question ready to send. */
export const AskLine = ({
  family,
  only = false,
  child,
  ready = [],
}: {
  family: string;
  /** The family has one child. */
  only?: boolean;
  /** On a child's page: the questions start with them. */
  child?: { id: string; name: string };
  /** Questions to have ready, the most useful first (ready.ts). */
  ready?: readonly Prepared[];
}) => (
  <div className={styles.ask}>
    <Link
      to="/$"
      params={{ _splat: familyHref(family, "ask") }}
      className={styles.askLine}
      data-ask-line=""
      onClick={() => useAskAbout.getState().set(child?.id ?? null)}
    >
      <span className={styles.orb}>
        <AskMark />
      </span>
      {child
        ? `Ask about ${child.name}’s math`
        : only
          ? "Ask about your child’s math"
          : "Ask about your kids’ math"}
    </Link>
    <AskReady family={family} child={child?.id} questions={ready} />
  </div>
);

/** One question, sent with one tap (which question it is and whose, never
 * its words: ai/insights/ready.ts); its answer opens in Ask AMP. What is sent
 * is said right under it, in the words Ask AMP itself says it, because the
 * tap passes by the screen that does. */
function AskReady({
  family,
  child,
  questions,
}: {
  family: string;
  child: string | undefined;
  questions: readonly Prepared[];
}) {
  const session = useSession();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  // Chosen as the page opens: an answer coming in never changes the words
  // under the parent's finger.
  const [question] = useState(() => {
    const { sent } = useAskAbout.getState();
    return questions.find((entry) => !sent.includes(entry.words));
  });
  if (!question) return null;
  const send = async () => {
    if (sending) return;
    setSending(true);
    const about = useAskAbout.getState();
    about.set(child ?? null);
    try {
      const { askReady } = await import("./ask-ready");
      await askReady(session, family, question);
      about.send(question.words);
    } catch (error) {
      // Ask AMP opens all the same, with its own questions to tap.
      console.error("The ready question wasn’t sent", error);
    }
    await navigate({
      to: "/$",
      params: { _splat: familyHref(family, "ask") },
    });
  };
  return (
    <>
      <button
        type="button"
        className={styles.ready}
        aria-busy={sending || undefined}
        data-ask-ready=""
        onClick={() => void send()}
      >
        <span>{question.words}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 19V5M6 11l6-6 6 6" />
        </svg>
      </button>
      <p className={styles.sentLine}>
        AI answers from your kids’ records, sent without their names.
      </p>
    </>
  );
}
