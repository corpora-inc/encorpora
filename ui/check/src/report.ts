// What a person reads: each fault once, with the sizes it was found at.

import { RULES, SIZES } from "./rules.ts";
import type { Finding, Report } from "./run.ts";

interface Line {
  screen: string;
  rule: string;
  when: string;
  what: string;
  fault: string;
  sizes: string[];
}

/** A measurement differs from size to size: a number standing alone, outside quoted words, is left out of the comparison.
 *  A number that is part of a name (`account2`, `"Step 2"`) is the name. */
function unmeasured(text: string): string {
  return text.split('"').map((part, i) => (i % 2 === 1 ? part : part.replace(/(?<![\w#.-])-?\d+(\.\d+)?(?![\w-])/g, "#"))).join('"');
}

/** One fault found at many sizes is one line. The screen and the element are compared exactly. */
export function gather(findings: Finding[]): Line[] {
  const lines = new Map<string, Line>();
  for (const f of findings) {
    const key = [f.screen, f.rule, unmeasured(f.when), f.rule === "layout-shift" ? unmeasured(f.what) : f.what, unmeasured(f.fault)].join("\u0000");
    const line = lines.get(key);
    if (line) {
      if (!line.sizes.includes(f.size)) line.sizes.push(f.size);
    } else lines.set(key, { screen: f.screen, rule: f.rule, when: f.when, what: f.what, fault: f.fault, sizes: [f.size] });
  }
  const order = new Map(RULES.map((rule, i) => [rule.id as string, i]));
  return [...lines.values()].sort((a, b) => a.screen.localeCompare(b.screen) || (order.get(a.rule) ?? 0) - (order.get(b.rule) ?? 0));
}

function sizes(found: string[], judged: number): string {
  if (found.length === judged && judged > 1) return "every size";
  const order = SIZES.map((s) => s.name);
  return [...found].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(", ");
}

export function render(report: Report): string {
  const out: string[] = [];
  const screens = [...new Set(report.judged.map((j) => j.screen))];
  const lines = gather(report.findings);
  for (const screen of screens) {
    const judged = report.judged.filter((j) => j.screen === screen).length;
    const mine = lines.filter((line) => line.screen === screen);
    out.push(`${mine.length === 0 ? "pass" : "FAIL"}  ${report.product} · ${screen}  (${judged} size${judged === 1 ? "" : "s"})`);
    for (const line of mine) {
      out.push(`      ${line.rule}: ${line.what} ${line.fault}`);
      out.push(`        ${line.when}; at ${sizes(line.sizes, judged)}`);
    }
  }
  for (const excuse of report.excuses) out.push(`excused  ${excuse.rule}: ${excuse.selector} (${excuse.why})`);
  const failed = new Set(lines.map((line) => line.rule));
  const seconds = Math.round(report.judged.reduce((sum, j) => sum + j.ms, 0) / 1000);
  out.push("");
  out.push(
    lines.length === 0
      ? `ui-check: pass. ${screens.length} screen${screens.length === 1 ? "" : "s"}, ${report.judged.length} screen-sizes, ${RULES.length} rules, ${seconds} s of judging.`
      : `ui-check: FAIL. ${lines.length} fault${lines.length === 1 ? "" : "s"} under ${failed.size} rule${failed.size === 1 ? "" : "s"} (${[...failed].join(", ")}) in ${screens.length} screen${screens.length === 1 ? "" : "s"}, ${report.judged.length} screen-sizes.`,
  );
  return out.join("\n");
}
