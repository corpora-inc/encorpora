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

/** A line's longest: two lines on a phone held upright. */
const LINE = 64;
/** "A and B" when the whole line stays within two lines, else "A". */
const and = (titles: readonly string[], line: (named: string) => string) => {
  const both = titles.length > 1 ? line(`${titles[0]} and ${titles[1]}`) : "";
  return both && both.length <= LINE ? both : line(titles[0] ?? "");
};

/** The progress lines, most telling first, at most `max`. Each says
 * something the title (the problems done) doesn't: a rise, a skill learned,
 * the answers right without help, what was practiced. When nothing does,
 * there are none, never a filler that restates the count. */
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
      and(
        progress.learned.map((s) => s.title),
        (named) => `${who} learned ${named} without help.`,
      ),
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
      and(
        progress.practiced.map((s) => s.title),
        (named) => `${who} practiced ${named}.`,
      ),
    );
  return lines.slice(0, max);
}

/** A checkpoint's title, the learner's own: the count. */
export const checkpointTitle = (at: number) => `${at} problems done.`;

/** The grown-up view's title, on the first result and every checkpoint. */
export const grownUpTitle = (name: string) => `${name}’s math so far`;

/** The grown-up view's one sentence on what AMP is doing. */
export const grownUpAbout = (name: string) =>
  `AMP finds ${name}’s level in each part of math and picks every next problem from it.`;
