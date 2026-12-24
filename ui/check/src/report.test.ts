// Which findings fail a run, and how steady a rule is over runs. No browser: the reports are written out here.

import assert from "node:assert/strict";
import { test } from "node:test";
import { render, renderSteadiness, steadiness, verdict } from "./report.ts";
import type { Finding, Report } from "./run.ts";
import { parseProduct } from "./screens.ts";

const cut: Finding = { rule: "clipping", screen: "map", size: "390x844", when: "as loaded", what: 'span.here "Where you are"', fault: "its text is cut: 101 px in a box 16 px wide" };
const small: Finding = { rule: "touch-target", screen: "map", size: "390x844", when: "as loaded", what: 'button.close "Close"', fault: "answers a finger over 30 by 30 px, under 44" };
const moved: Finding = { rule: "layout-shift", screen: "home", size: "360x740", when: "as loaded", what: "div.card", fault: "moved 12 px after the screen was ready" };
const judged = [
  { screen: "map", size: "390x844", ms: 1000 },
  { screen: "home", size: "360x740", ms: 1000 },
];
const report = (findings: Finding[], more: Partial<Report> = {}): Report => ({ product: "Shop", findings, judged, excuses: [], ...more });

test("a fault on no list fails the run; a known fault and an advisory rule's finding do not", () => {
  const plain = verdict(report([cut, small, moved]));
  assert.equal(plain.blocking.length, 3);
  assert.match(render(report([cut, small, moved])), /^ui-check: FAIL\. 3 faults under 3 rules/m);

  const listed = report([cut, small, moved], {
    known: [{ screen: "map", rule: "clipping", match: "Where you are", why: "the label is being redrawn: issue 12" }],
    advisory: [{ rule: "layout-shift", why: "2 of 10 runs on the card: the picture has no size" }],
  });
  const sorted = verdict(listed);
  assert.deepEqual(sorted.blocking.map((line) => line.rule), ["touch-target"]);
  assert.deepEqual(sorted.known.map(({ line }) => line.rule), ["clipping"]);
  assert.deepEqual(sorted.advisory.map((line) => line.rule), ["layout-shift"]);
  const said = render(listed);
  assert.match(said, /^ui-check: FAIL\. 1 fault under 1 rule \(touch-target\).* Also 1 known fault waits, 1 advisory finding\.$/m);
  assert.match(said, /known {2}clipping: span\.here "Where you are"/);
  assert.match(said, /waits: the label is being redrawn: issue 12/);
  assert.match(said, /advisory {2}layout-shift: div\.card/);

  // With the new fault gone, the run passes and still says what waits.
  const waiting = report([cut, moved], { known: listed.known ?? [], advisory: listed.advisory ?? [] });
  assert.equal(verdict(waiting).blocking.length, 0);
  assert.match(render(waiting), /^ui-check: pass\. .* 1 known fault waits, 1 advisory finding\.$/m);
  assert.match(render(waiting), /^known {2}Shop · map/m);
});

test("a known fault that has grown, or is found in another state, is a new one", () => {
  const shift = { ...moved, what: "the page", fault: "content moved: a shift of 0.009, over 0.005", when: 'opening "settings"' };
  const entry = { rule: "layout-shift" as const, match: "content moved", when: 'opening "', most: 0.02, why: "issue 12, the sheet" };
  assert.equal(verdict(report([shift], { known: [entry] })).blocking.length, 0);
  assert.equal(verdict(report([{ ...shift, fault: "content moved: a shift of 0.900, over 0.005" }], { known: [entry] })).blocking.length, 1);
  assert.equal(verdict(report([{ ...shift, when: "as loaded" }], { known: [entry] })).blocking.length, 1);
  // A number in a name or in quoted words is no figure: the fault's own is.
  const over = { ...small, fault: 'overlaps button.step2 "Step 2" by 80 by 50 px' };
  const overlap = { rule: "touch-target" as const, match: "overlaps button", most: 10, why: "issue 12, the steps" };
  assert.equal(verdict(report([over], { known: [overlap] })).blocking.length, 1);
  assert.equal(verdict(report([over], { known: [{ ...overlap, most: 80 }] })).blocking.length, 0);
  // A fault that names no figure is under no entry that sets one.
  assert.equal(verdict(report([{ ...shift, fault: "content moved" }], { known: [entry] })).blocking.length, 1);
});

test("a known fault is known on its screen, under its rule, by its words only", () => {
  const elsewhere = report([{ ...cut, screen: "home" }], { known: [{ screen: "map", rule: "clipping", match: "Where you are", why: "issue 12, the label" }] });
  assert.equal(verdict(elsewhere).blocking.length, 1, "the same words on another screen are a new fault");
  const other = report([{ ...cut, rule: "names" }], { known: [{ rule: "clipping", match: "Where you are", why: "issue 12, the label" }] });
  assert.equal(verdict(other).blocking.length, 1, "another rule's finding on the same element is a new fault");
  const worded = report([cut], { known: [{ rule: "clipping", match: "Where we were", why: "issue 12, the label" }] });
  assert.equal(verdict(worded).blocking.length, 1, "other words name another fault");
});

test("a known fault that is no longer found is said, when its screen was judged", () => {
  const known = [{ screen: "map", rule: "clipping" as const, match: "Where you are", why: "issue 12, the label" }];
  const mended = report([], { known });
  assert.deepEqual(verdict(mended).mended, known);
  assert.match(render(mended), /^mended\? {2}clipping on map: nothing found with "Where you are"/m);
  const narrowed = report([], { known, judged: [{ screen: "home", size: "360x740", ms: 1 }] });
  assert.deepEqual(verdict(narrowed).mended, [], "a run that left the screen out says nothing of it");
});

test("steadiness: a finding in every run is steady, one that comes and goes is not, and a screen that did not load takes nothing with it", () => {
  const load: Finding = { rule: "loads", screen: "map", size: "390x844", when: "loading", what: "/map", fault: "Timeout 15000ms exceeded." };
  const runs = [report([cut, moved]), report([cut]), report([cut, moved]), report([load])];
  const s = steadiness(runs);
  const row = (rule: string) => s.rules.find((r) => r.rule === rule);
  // The cut label was in each of the three runs that judged its screen: steady. The load came once in four: not steady.
  assert.deepEqual(row("clipping"), { rule: "clipping", steady: 1, unsteady: 0 });
  assert.deepEqual(row("layout-shift"), { rule: "layout-shift", steady: 0, unsteady: 1 });
  assert.deepEqual(row("loads"), { rule: "loads", steady: 0, unsteady: 1 });
  assert.deepEqual(s.unsteady.map((f) => [f.rule, f.runs]), [["loads", 1], ["layout-shift", 2]]);
  const said = renderSteadiness(s);
  assert.match(said, /^2 of 4 runs {2}layout-shift: home at 360x740: div\.card moved/m);
  assert.match(said, /^ui-check: NOT STEADY under 2 rules \(loads, layout-shift\)/m);
  assert.match(renderSteadiness(steadiness([report([cut]), report([cut])])), /^ui-check: steady\. No finding came and went in 2 runs\.$/m);
  // What fails no run cries no wolf: a known fault that comes and goes, and an advisory rule's finding, are left out and counted.
  const lists = { known: [{ rule: "clipping" as const, match: "Where you are", why: "issue 12, the label" }], advisory: [{ rule: "layout-shift" as const, why: "2 of 10 runs on the card" }] };
  const waived = steadiness([report([cut, moved, small], lists), report([small], lists)]);
  assert.equal(waived.unsteady.length, 0);
  assert.equal(waived.waived, 2);
  assert.deepEqual(waived.rules.find((r) => r.rule === "touch-target"), { rule: "touch-target", steady: 1, unsteady: 0 });
  assert.match(renderSteadiness(waived), /^2 findings on the known list or under an advisory rule are left out/m);
  // A measurement that differs from run to run is the same finding.
  const wider = { ...moved, fault: "moved 14 px after the screen was ready" };
  assert.equal(steadiness([report([moved]), report([wider])]).unsteady.length, 0);
});

test("the list says its known faults and advisory rules, each with a why", () => {
  const list = (more: object) => JSON.stringify({ product: "Shop", screens: [{ name: "map", path: "/map", ready: "main" }], ...more });
  const parsed = parseProduct(list({ known: [{ screen: "map", rule: "clipping", match: "Where you are", why: "issue 12, the label" }], advisory: [{ rule: "layout-shift", why: "2 of 10 runs on the card" }] }));
  assert.equal(parsed.known?.[0]?.match, "Where you are");
  assert.equal(parsed.advisory?.[0]?.rule, "layout-shift");
  assert.throws(() => parseProduct(list({ known: [{ screen: "shop", rule: "clipping", match: "Where you are", why: "issue 12, the label" }] })), /no screen shop/);
  assert.throws(() => parseProduct(list({ known: [{ rule: "clipping", match: "Whe", why: "issue 12, the label" }] })), /four letters or more/);
  assert.throws(() => parseProduct(list({ known: [{ rule: "clipping", match: "Where you are", why: "soon" }] })), /a why that says something/);
  assert.throws(() => parseProduct(list({ known: [{ rule: "tidy", match: "Where you are", why: "issue 12, the label" }] })), /no rule tidy/);
  assert.throws(() => parseProduct(list({ advisory: [{ rule: "loads", why: "the server is slow to start" }] })), /loads cannot be advisory/);
  assert.throws(() => parseProduct(list({ advisory: [{ rule: "layout-shift", why: "" }] })), /a why that says something/);
  // An entry may name the element and the fault apart, and the sizes it is known at.
  const exact = parseProduct(list({ known: [{ rule: "clipping", match: ["span.here", "its text is cut"], sizes: ["390x844"], why: "issue 12, the label" }] }));
  assert.deepEqual(exact.known?.[0]?.match, ["span.here", "its text is cut"]);
  assert.deepEqual(exact.known?.[0]?.sizes, ["390x844"]);
  assert.throws(() => parseProduct(list({ known: [{ rule: "clipping", match: ["span.here", "cut"], why: "issue 12, the label" }] })), /four letters or more/);
  assert.throws(() => parseProduct(list({ known: [{ rule: "clipping", match: "Where you are", sizes: ["390x845"], why: "issue 12, the label" }] })), /no size 390x845/);
  assert.throws(() => parseProduct(list({ known: [{ rule: "loads", match: "/map", why: "the map is slow to come" }] })), /loads cannot be known/);
});

test("a known fault is known at its sizes and by all of its words: the same element with another fault, or at another size, is new", () => {
  const wide: Finding = { rule: "clipping", screen: "map", size: "320x568", when: "as loaded", what: 'button.tab "Practice time"', fault: "runs 16 px past the right edge" };
  const wider: Finding = { ...wide, size: "390x844", fault: "runs 90 px past the right edge" };
  const known = [{ screen: "map", rule: "clipping" as const, match: ['"Practice time"', "past the right edge"], sizes: ["320x568"], why: "issue 14, the tabs at 320" }];
  // The two differ only by a measurement, so they would be one line: each is sorted on its own first, in either order.
  for (const findings of [[wide, wider], [wider, wide]]) {
    const sorted = verdict(report(findings, { known }));
    assert.deepEqual(sorted.blocking.map((line) => [line.fault, line.sizes]), [["runs 90 px past the right edge", ["390x844"]]]);
    assert.deepEqual(sorted.known.map(({ line }) => line.sizes), [["320x568"]]);
  }
  // Another fault of the same element is not the known one.
  const covered: Finding = { ...wide, rule: "clipping", fault: "is partly cut off by div.panel" };
  assert.equal(verdict(report([covered], { known })).blocking.length, 1);
  assert.match(render(report([], { known })), /^mended\? {2}clipping on map: nothing found with ""Practice time"" and "past the right edge" at 320x568/m);
});

test("a screen that did not load fails the run, whatever a list says", () => {
  const load: Finding = { rule: "loads", screen: "map", size: "390x844", when: "loading", what: "/map", fault: "Timeout 15000ms exceeded." };
  // A product built in code is not read by the parser: its lists are not trusted either.
  const listed = report([load], { known: [{ rule: "loads", match: "/map", why: "the map is slow to come" }], advisory: [{ rule: "loads", why: "the map is slow to come" }] });
  assert.deepEqual(verdict(listed).blocking.map((line) => line.rule), ["loads"]);
  assert.match(render(listed), /^ui-check: FAIL\. 1 fault under 1 rule \(loads\)/m);
  assert.equal(steadiness([listed, report([])]).unsteady.length, 1);
});

test("steadiness: what a screen showed in a run before a later state of it failed to load is not counted against the runs that judged it whole", () => {
  const load: Finding = { rule: "loads", screen: "map", size: "390x844", when: 'with "Rename" open', what: "Rename", fault: "nothing opened" };
  // Three runs: the label is cut in each. In the second the screen's overlay did not open, after the cut label was found.
  const partial = steadiness([report([cut]), report([cut, load]), report([cut])]);
  assert.deepEqual(partial.rules.find((r) => r.rule === "clipping"), { rule: "clipping", steady: 1, unsteady: 0 });
  assert.deepEqual(partial.unsteady.map((f) => [f.rule, f.runs]), [["loads", 1]]);
  // A fault found only in the run that did not load whole was in none of the runs that count: it is not said to be steady.
  const only = steadiness([report([]), report([cut, load]), report([])]);
  assert.deepEqual(only.rules.find((r) => r.rule === "clipping"), { rule: "clipping", steady: 0, unsteady: 0 });
});
