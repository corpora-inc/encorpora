import type { CheckpointProgress } from "../../../learning/checkpoint-progress";
import { gradeName } from "../../../learning/level-check";

/*
 * What a checkpoint says about the practice since the last one
 * (learning/checkpoints.ts), from the server's account of it
 * (server/checkpoint.ts). Only what happened: a rise, a skill learned
 * without help, the answers right without help when they are most of them,
 * what was practiced. Never a fall, never a judgment; a child reads no grade.
 */

/** Who reads it: the adult about their own practice, a child about theirs,
 * or a grown-up about the child (`name`). */
export type CheckpointReader =
  { kind: "own" } | { kind: "child" } | { kind: "grown-up"; name: string };

const and = (titles: readonly string[]) =>
  titles.length > 1 ? `${titles[0]} and ${titles[1]}` : (titles[0] ?? "");

/** The progress lines, most telling first, at most `max`. There is always
 * one: the problems done, when nothing else is true to say. */
export function progressLines(
  progress: CheckpointProgress,
  reader: CheckpointReader,
  max = 2,
): string[] {
  const who = reader.kind === "grown-up" ? reader.name : "You";
  const lines: string[] = [];
  const rise = progress.rises[0];
  if (rise) {
    const from = gradeName(rise.from);
    const to = gradeName(rise.to);
    lines.push(
      reader.kind !== "child" && from !== to
        ? `${who} moved up in ${rise.title}: ${from} to ${to}.`
        : `${who} moved up in ${rise.title}.`,
    );
  }
  if (progress.learned.length)
    lines.push(
      `${who} learned ${and(progress.learned.map((s) => s.title))} without help.`,
    );
  const { independent, answered } = progress;
  if (independent > 0 && independent * 2 >= answered)
    lines.push(
      reader.kind === "child"
        ? `${who} got ${independent} right without help.`
        : `${who} got ${independent} of the last ${answered} right without help.`,
    );
  if (progress.practiced.length)
    lines.push(
      `${who} practiced ${and(progress.practiced.map((s) => s.title))}.`,
    );
  if (!lines.length)
    lines.push(`${progress.at - progress.since} more problems done.`);
  return lines.slice(0, max);
}

/** The checkpoint's title: the count, or whose it is for a grown-up. */
export const checkpointTitle = (at: number, reader: CheckpointReader) =>
  reader.kind === "grown-up"
    ? `${reader.name} after ${at} problems`
    : `${at} problems done.`;
