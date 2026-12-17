/**
 * The board's arithmetic, checked without rendering: every line whose sides are
 * plain numbers must be true. "19·6=114" passes, "19·6=104" is a problem.
 * Lines with a letter (x=6, 5x+3=18) are left to the reviewer.
 *
 *   npx tsx film/mathcheck.ts <template-id> [...]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "../src/math/expr";
import { checkLine, plain } from "../src/math/arithmetic-line";
import type { Script } from "./schema";

export { checkLine, plain };

/** The letters in a line, after colors and words are gone. */
const letters = (tex: string) => new Set((tex.replace(/\\(?:text|mathrm)\{[^{}]*\}/g, " ").replace(/\\[a-zA-Z]+/g, " ").match(/[a-zA-Z]/g) ?? []));
/** The same line with one letter replaced by a number. */
const substitute = (tex: string, v: string, value: number) =>
  tex.replace(/\\[a-zA-Z]+/g, (m) => m.replace(new RegExp(v, "g"), "\u0000")).replace(new RegExp(`(\\d)\\s*${v}`, "g"), `$1*(${value})`).replace(new RegExp(v, "g"), `(${value})`).replace(/\u0000/g, v);

/**
 * Every false line in a screenplay. Arithmetic lines must be true; in a worked
 * example, every line in one letter must hold for that example's answer (for one
 * of its answers, when there are two). Struck-out work (\cancel, or a line a
 * "strike" action names) is a mistake on purpose and is skipped. A header's
 * formula is a line of the board too: its arithmetic must be true, and it is
 * held to the answer of each column written under it. A general form
 * (y - y_1 = m(x - x_1), Ax + By = C) has more than one letter and is left alone,
 * as any such line is.
 */
export function mathProblems(script: Script) {
  const out: string[] = [];
  let col: { tex: string; si: number }[] = [];
  /** The header up now, and the one the column being written is under (taken with its first line). */
  type Head = { tex?: string; si: number; keep?: boolean };
  let head: Head | null = null, colHead: Head | null = null;
  const flush = () => {
    if (col.length && colHead?.tex) col.push({ tex: colHead.tex, si: colHead.si });
    // the column's answers: lines like "x=-6" or "x=2 or x=-3"
    const answers = new Map<string, number[]>();
    for (const { tex } of col) {
      const t = tex.replace(/\\(?:ca|cw|cg|cb|cv|cm)\{([^{}]*)\}/g, "$1");
      for (const piece of t.split(/\\(?:text|mathrm)\{\s*or\s*\}|\\quad|\\qquad|,/)) {
        const m = piece.replace(/\\[,;: !]/g, "").match(/^\s*([a-zA-Z])\s*=\s*([^=]+)$/);
        if (!m) continue;
        const e = plain(m[2]!);
        if (!e) continue;
        try { const v = compile(e)(0); if (Number.isFinite(v)) answers.set(m[1]!, [...(answers.get(m[1]!) ?? []), v]); } catch { /* not a number */ }
      }
    }
    for (const { tex, si } of col) {
      const ls = [...letters(tex)];
      if (ls.length !== 1 || !answers.has(ls[0]!) || !/=/.test(tex) || /,/.test(tex)) continue;
      const v = ls[0]!, values = answers.get(v)!;
      if (!values.some((x) => checkLine(substitute(tex, v, x)) === null)) out.push(`Shot ${si + 1}: the board line "${tex}" is false for ${v} = ${values.join(" or ")}, the answer it leads to. Fix the step.`);
    }
    col = [];
    colHead = null;
  };
  const struck = new Set<string>(script.shots.flatMap((shot) => shot.beats.flatMap((b) => ((b.do ?? []) as any[]).filter((a) => a.do === "strike").map((a) => a.target))));
  script.shots.forEach((shot, si) => {
    // a header ends with its shot, unless it keeps
    if (head && !head.keep) head = null;
    for (const b of shot.beats) for (const a of (b.do ?? []) as any[]) {
      if (a.do === "clear") flush();
      if (a.do === "header") {
        head = a.off ? null : { tex: a.tex, si, keep: a.keep };
        const p = a.tex ? checkLine(a.tex) : null;
        if (p) out.push(`Shot ${si + 1}: the header ${p}. Fix the arithmetic.`);
      }
      if ((a.do === "write" || a.do === "answer") && !/\\cancel/.test(a.tex) && !(a.id && struck.has(a.id))) {
        if (!col.length) colHead = head;
        const p = checkLine(a.tex);
        if (p) out.push(`Shot ${si + 1}: the board line ${p}. Fix the arithmetic.`);
        col.push({ tex: a.tex, si });
      }
    }
  });
  flush();
  return out;
}

if (process.argv[1]?.endsWith("mathcheck.ts")) {
  const here = new URL(".", import.meta.url).pathname;
  let bad = 0;
  for (const id of process.argv.slice(2)) {
    const s = JSON.parse(readFileSync(join(here, "lessons", `${id}.json`), "utf8")) as Script;
    const p = mathProblems(s);
    bad += p.length;
    console.log(p.length ? `${id}:\n- ${p.join("\n- ")}` : `${id}: ok`);
  }
  process.exitCode = bad ? 1 : 0;
}
