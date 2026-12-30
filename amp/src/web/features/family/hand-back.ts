import { useEffect, useState } from "react";
import type { FamilyDashboard } from "./api";

/*
 * What a child just did, said once as the device comes back to their parent:
 * "Pip: 9 problems, 7 right". It is the difference between the child's own
 * week figures (their row on Today) before the hand-over and after it, so it
 * says nothing the parent can't read there. This tab only.
 */
const SLOT = "amp.hand-back.v1";
type Before = {
  family: string;
  learner: string;
  /** The week the figures are for: another week's are never subtracted. */
  from: string;
  problems: number;
  correct: number;
};

/** The child's figures as practice starts on this device. */
export function noteHandOver(
  board: FamilyDashboard | undefined,
  learner: string,
) {
  const week = board?.children.find((child) => child.id === learner)?.week;
  try {
    if (!board || !week) return sessionStorage.removeItem(SLOT);
    const before: Before = {
      family: board.familyId,
      learner,
      from: board.week.from,
      problems: week.problems,
      correct: week.correct,
    };
    sessionStorage.setItem(SLOT, JSON.stringify(before));
  } catch (error) {
    console.warn("What a child does next won’t be said", error);
  }
}

function noted(): Before | null {
  try {
    return JSON.parse(sessionStorage.getItem(SLOT) ?? "null") as Before | null;
  } catch (error) {
    console.warn("What a child just did wasn’t read", error);
    return null;
  }
}

const count = (n: number) => (n === 1 ? "1 problem" : `${n} problems`);

export function handBackWords(
  before: Before,
  board: FamilyDashboard,
): string | null {
  const child = board.children.find((entry) => entry.id === before.learner);
  if (!child || board.familyId !== before.family) return null;
  if (board.week.from !== before.from) return null;
  const problems = child.week.problems - before.problems;
  const correct = child.week.correct - before.correct;
  if (problems < 1 || correct < 0 || correct > problems) return null;
  return `${child.name}: ${count(problems)}, ${correct} right`;
}

/** The line, once: read as the screen opens, said when the figures are
 * fresh, then let go. */
export function useHandBack(
  board: FamilyDashboard | undefined,
  settled: boolean,
) {
  const [before] = useState(noted);
  const [words, setWords] = useState<string | null>(null);
  if (before && board && settled && words === null)
    setWords(handBackWords(before, board) ?? "");
  const said = words !== null;
  useEffect(() => {
    if (!said) return;
    try {
      sessionStorage.removeItem(SLOT);
    } catch (error) {
      console.warn("What a child just did stays noted", error);
    }
  }, [said]);
  return { words: words ?? "", done: () => setWords("") };
}
