// What a person reads: each fault once, with the sizes it was found at; and which faults fail the run.

import { EVERY_SIZE, RULES } from "./rules.ts";
import type { Finding, Report } from "./run.ts";
import type { Known } from "./screens.ts";

export interface Line {
  screen: string;
  rule: string;
  when: string;
  what: string;
  fault: string;
  sizes: string[];
}

/** A measurement differs from size to size: a number standing alone, outside quoted words, is left out of the comparison.
 *  A number that is part of a name (`account2`, `"Step 2"`) is the name. */
export function unmeasured(text: string): string {
  return text.split('"').map((part, i) => (i % 2 === 1 ? part : part.replace(/(?<![\w#.-])-?\d+(\.\d+)?(?![\w-])/g, "#"))).join('"');
}

/** What makes two findings the same fault. The screen and the element are compared exactly. */
export function same(f: Finding): string {
  return [f.screen, f.rule, unmeasured(f.when), f.rule === "layout-shift" ? unmeasured(f.what) : f.what, unmeasured(f.fault)].join("\u0000");
}

/** One fault found at many sizes is one line. */
export function gather(findings: Finding[]): Line[] {
  const lines = new Map<string, Line>();
  for (const f of findings) {
    const key = same(f);
    const line = lines.get(key);
    if (line) {
      if (!line.sizes.includes(f.size)) line.sizes.push(f.size);
    } else lines.set(key, { screen: f.screen, rule: f.rule, when: f.when, what: f.what, fault: f.fault, sizes: [f.size] });
  }
  const order = new Map(RULES.map((rule, i) => [rule.id as string, i]));
  return [...lines.values()].sort((a, b) => a.screen.localeCompare(b.screen) || (order.get(a.rule) ?? 0) - (order.get(b.rule) ?? 0));
}

/** The findings of a run, sorted by what they do to it. */
export interface Verdict {
  /** Faults that fail the run: on no list. */
  blocking: Line[];
  /** Faults on the product's list of known ones, each with the entry that names it. */
  known: { line: Line; known: Known }[];
  /** What an advisory rule found. */
  advisory: Line[];
  /** Entries of the known list whose screen was judged and that named nothing: mended, or no longer worded so. */
  mended: Known[];
}

/** The words an entry of the known list names a finding by. */
export function words(known: Known): string[] {
  return typeof known.match === "string" ? [known.match] : known.match;
}

/** The first figure a fault names: how far, how small, how large a shift. As in `unmeasured`: a number standing alone, outside quoted
 *  words. A number that is part of a name (`button.step2`, `"Step 2"`) is the name, and is no figure. */
function figure(fault: string): number | undefined {
  for (const [i, part] of fault.split('"').entries()) {
    if (i % 2 === 1) continue;
    const found = /(?<![\w#.-])\d+(?:\.\d+)?(?![\w-])/.exec(part);
    if (found) return Number(found[0]);
  }
  return undefined;
}

/** The entry of the known list that names this finding: under its rule, on its screen, at its sizes and in its state where the entry says
 *  them, with every one of its words, and no larger than the entry allows. A fault that names no figure is under no entry that sets one. A
 *  screen that did not load was not judged, so nothing about it is known. */
function named(report: Report, f: Finding): Known | undefined {
  if (f.rule === "loads") return undefined;
  const said = `${f.what} ${f.fault}`;
  const size = figure(f.fault);
  return report.known?.find(
    (k) =>
      k.rule === f.rule &&
      (k.screen === undefined || k.screen === f.screen) &&
      (k.sizes === undefined || k.sizes.includes(f.size)) &&
      (k.when === undefined || f.when.includes(k.when)) &&
      (k.most === undefined || (size !== undefined && size <= k.most)) &&
      words(k).every((word) => said.includes(word)),
  );
}

/** Whether the product lists this finding's rule as advisory. A screen that did not load is never advice. */
function advised(report: Report, f: { rule: string }): boolean {
  return f.rule !== "loads" && (report.advisory?.some((a) => a.rule === f.rule) ?? false);
}

/** Which findings fail the run. A rule the product lists as advisory fails nothing; a fault on its known list fails nothing; the rest fail it.
 *  Each finding is sorted on its own, at its own size, before the same fault at many sizes is gathered into a line: a known fault at one
 *  size never takes a new one at another with it, in whatever order they were found. */
export function verdict(report: Report): Verdict {
  const blocking: Finding[] = [];
  const advisory: Finding[] = [];
  const waiting = new Map<Known, Finding[]>();
  for (const finding of report.findings) {
    if (advised(report, finding)) {
      advisory.push(finding);
      continue;
    }
    const known = named(report, finding);
    if (!known) blocking.push(finding);
    else waiting.set(known, [...(waiting.get(known) ?? []), finding]);
  }
  const out: Verdict = { blocking: gather(blocking), known: [], advisory: gather(advisory), mended: [] };
  for (const known of report.known ?? []) for (const line of gather(waiting.get(known) ?? [])) out.known.push({ line, known });
  const judged = new Set(report.judged.map((j) => j.screen));
  for (const known of report.known ?? []) {
    if (waiting.has(known) || report.advisory?.some((a) => a.rule === known.rule)) continue;
    if (known.screen === undefined ? judged.size > 0 : judged.has(known.screen)) out.mended.push(known);
  }
  return out;
}

function sizes(found: string[], judged: number): string {
  if (found.length === judged && judged > 1) return "every size";
  const order = EVERY_SIZE.map((s) => s.name);
  return [...found].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(", ");
}

function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function render(report: Report): string {
  const out: string[] = [];
  const screens = [...new Set(report.judged.map((j) => j.screen))];
  const sorted = verdict(report);
  const say = (line: Line, judged: number, mark: string): void => {
    out.push(`      ${mark}${line.rule}: ${line.what} ${line.fault}`);
    out.push(`        ${line.when}; at ${sizes(line.sizes, judged)}`);
  };
  for (const screen of screens) {
    const judged = report.judged.filter((j) => j.screen === screen).length;
    const blocking = sorted.blocking.filter((line) => line.screen === screen);
    const known = sorted.known.filter(({ line }) => line.screen === screen);
    const advisory = sorted.advisory.filter((line) => line.screen === screen);
    out.push(`${blocking.length > 0 ? "FAIL" : known.length + advisory.length > 0 ? "known" : "pass"}  ${report.product} · ${screen}  (${judged} size${judged === 1 ? "" : "s"})`);
    for (const line of blocking) say(line, judged, "");
    for (const { line, known: entry } of known) {
      say(line, judged, "known  ");
      out.push(`        waits: ${entry.why}`);
    }
    for (const line of advisory) say(line, judged, "advisory  ");
  }
  for (const excuse of report.excuses) out.push(`excused  ${excuse.rule}: ${excuse.selector} (${excuse.why})`);
  for (const advisory of report.advisory ?? []) out.push(`advisory  ${advisory.rule}: fails no run (${advisory.why})`);
  for (const known of sorted.mended) out.push(`mended?  ${known.rule}${known.screen ? ` on ${known.screen}` : ""}: nothing found with ${words(known).map((word) => `"${word}"`).join(" and ")}${known.sizes ? ` at ${known.sizes.join(", ")}` : ""}. Take it off the known list if the run was whole.`);
  const failed = new Set(sorted.blocking.map((line) => line.rule));
  const seconds = Math.round(report.judged.reduce((sum, j) => sum + j.ms, 0) / 1000);
  const waits = [
    ...(sorted.known.length > 0 ? [`${count(sorted.known.length, "known fault")} ${sorted.known.length === 1 ? "waits" : "wait"}`] : []),
    ...(sorted.advisory.length > 0 ? [`${count(sorted.advisory.length, "advisory finding")}`] : []),
  ].join(", ");
  out.push("");
  out.push(
    sorted.blocking.length === 0
      ? `ui-check: pass. ${count(screens.length, "screen")}, ${report.judged.length} screen-sizes, ${RULES.length} rules, ${seconds} s of judging.${waits ? ` ${waits[0]?.toUpperCase()}${waits.slice(1)}.` : ""}`
      : `ui-check: FAIL. ${count(sorted.blocking.length, "fault")} under ${count(failed.size, "rule")} (${[...failed].join(", ")}) in ${count(screens.length, "screen")}, ${report.judged.length} screen-sizes.${waits ? ` Also ${waits}.` : ""}`,
  );
  return out.join("\n");
}

/** How steady each finding that fails a run was over runs of one list: found in every run, or coming and going. */
export interface Steadiness {
  runs: number;
  /** Findings left out: on the known list or under an advisory rule, they fail no run whenever they come. */
  waived: number;
  rules: { rule: string; steady: number; unsteady: number }[];
  /** Every finding that was in some runs and not in others, with the number of runs it was in. */
  unsteady: { screen: string; size: string; rule: string; when: string; what: string; fault: string; runs: number }[];
}

/** Compares runs of the same list. A finding counts once a run, at each size. What cannot fail a run (a known fault, an advisory
 *  rule's finding) is left out: only a finding that fails a run now and then cries wolf. */
export function steadiness(reports: Report[]): Steadiness {
  const seen = new Map<string, { finding: Finding; runs: Set<number> }>();
  let waived = 0;
  // A screen that did not load in a run, as loaded or in a later state, was not judged whole in it: what was found there in that run
  // before the load failed is left out, as the run is left out of what that screen could have shown. The load is what came and went.
  const unloaded = reports.map((report) => new Set(report.findings.filter((f) => f.rule === "loads").map((f) => `${f.screen}\u0000${f.size}`)));
  reports.forEach((report, run) => {
    for (const finding of report.findings) {
      if (finding.rule !== "loads" && unloaded[run]?.has(`${finding.screen}\u0000${finding.size}`)) continue;
      if (advised(report, finding) || named(report, finding)) {
        waived++;
        continue;
      }
      const key = `${same(finding)}\u0000${finding.size}`;
      const entry = seen.get(key) ?? { finding, runs: new Set<number>() };
      entry.runs.add(run);
      seen.set(key, entry);
    }
  });
  const rules = new Map<string, { rule: string; steady: number; unsteady: number }>();
  const unsteady: Steadiness["unsteady"] = [];
  for (const { finding, runs } of seen.values()) {
    const row = rules.get(finding.rule) ?? { rule: finding.rule, steady: 0, unsteady: 0 };
    rules.set(finding.rule, row);
    const could = finding.rule === "loads" ? reports.length : unloaded.filter((set) => !set.has(`${finding.screen}\u0000${finding.size}`)).length;
    if (runs.size === could) row.steady++;
    else {
      row.unsteady++;
      unsteady.push({ screen: finding.screen, size: finding.size, rule: finding.rule, when: finding.when, what: finding.what, fault: finding.fault, runs: runs.size });
    }
  }
  const order = new Map(RULES.map((rule, i) => [rule.id as string, i]));
  return {
    runs: reports.length,
    waived,
    rules: RULES.map((rule) => rules.get(rule.id) ?? { rule: rule.id, steady: 0, unsteady: 0 }),
    unsteady: unsteady.sort((a, b) => (order.get(a.rule) ?? 0) - (order.get(b.rule) ?? 0) || a.screen.localeCompare(b.screen) || a.size.localeCompare(b.size)),
  };
}

export function renderSteadiness(s: Steadiness): string {
  const out = [`ui-check: ${s.runs} runs of the same list. A rule is steady when every finding of it that fails a run is in every run.`, ""];
  if (s.waived > 0) out.splice(1, 0, `${s.waived} findings on the known list or under an advisory rule are left out: they fail no run.`);
  const wide = Math.max(...s.rules.map((row) => row.rule.length));
  out.push(`${"rule".padEnd(wide)}  in every run  came and went`);
  for (const row of s.rules) out.push(`${row.rule.padEnd(wide)}  ${String(row.steady).padStart(12)}  ${String(row.unsteady).padStart(13)}${row.unsteady > 0 ? "   NOT STEADY" : ""}`);
  if (s.unsteady.length > 0) out.push("");
  for (const f of s.unsteady) {
    out.push(`${f.runs} of ${s.runs} runs  ${f.rule}: ${f.screen} at ${f.size}: ${f.what} ${f.fault}`);
    out.push(`        ${f.when}`);
  }
  const bad = s.rules.filter((row) => row.unsteady > 0).map((row) => row.rule);
  out.push("");
  out.push(bad.length === 0 ? `ui-check: steady. No finding came and went in ${s.runs} runs.` : `ui-check: NOT STEADY under ${count(bad.length, "rule")} (${bad.join(", ")}). Mend what makes it come and go, or list the rule as advisory.`);
  return out.join("\n");
}
