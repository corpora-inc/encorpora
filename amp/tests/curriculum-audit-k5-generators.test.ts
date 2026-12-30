import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer, templates } from "../src/math/engine";
import type { GeneratedProblem } from "../src/math/contracts";

const offset = (id: string) =>
  templates.find((t) => t.id === id)!.difficultyOffset ?? 0;
const draws = (id: string, count = 200) =>
  Array.from({ length: count }, (_, i) => generateProblem(id, `k5-${i}`));
const keyed = (p: GeneratedProblem): string => {
  const response = p.public.response;
  if (response.kind !== "choice") throw new Error("Expected a choice");
  return response.options.find((o) => o.id === p.answer)!.label;
};
const labels = (p: GeneratedProblem): string[] =>
  "options" in p.public.response
    ? (p.public.response.options as { label: string }[]).map((o) => o.label)
    : [];
const nums = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

/** The text a reader sees: TeX's own output, without the source annotation. */
const visible = (tex: string) =>
  katex
    .renderToString(tex, { output: "html" })
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|\u200b/g, "");

/** Brace groups that hold an operation but follow nothing that takes an
 * argument: TeX draws neither brace, so the grouping disappears. */
function swallowedBraces(text: string): string[] {
  const found: string[] = [];
  for (const [, tex] of text.matchAll(/\$([^$]+)\$/g))
    for (const m of tex!.matchAll(
      /(^|\\times|\\div|\\cdot|[-+=(,[ \d])\{([^{}]+)\}/g,
    ))
      if (/[-+[(]|\\times|\\div/.test(m[2]!) && !/^\\/.test(m[2]!))
        found.push(tex!);
  return found;
}

test("nested grouping: every brace is drawn, and the drawn expression is the key", () => {
  let braces = 0;
  for (const p of draws("staar-nested-grouping", 300)) {
    if (p.variant?.id !== "brace-nesting") continue;
    braces++;
    const tex = /^Evaluate \$(.+)\$\.?$/.exec(p.public.prompt)![1]!;
    const seen = visible(tex);
    assert.match(seen, /\{.*\[.*\(.*\).*\].*\}/, seen);
    const value = Function(
      `return ${seen.replaceAll("×", "*").replaceAll("−", "-").replaceAll(/[{[]/g, "(").replaceAll(/[}\]]/g, ")")}`,
    )() as number;
    assert.equal(gradeAnswer(p, String(value)), true, seen);
    // Dropping the braces is a real slip, and it is refused.
    const flat = Function(
      `return ${seen.replaceAll("×", "*").replaceAll("−", "-").replaceAll(/[{}]/g, "").replaceAll("[", "(").replaceAll("]", ")")}`,
    )() as number;
    assert.equal(gradeAnswer(p, String(flat)), false, seen);
  }
  assert.ok(braces > 30, `${braces} nested braces`);
});

test("no generator writes a grouping brace that TeX does not draw", () => {
  const failures: string[] = [];
  for (const t of templates)
    for (let i = 0; i < 4; i++) {
      const p = generateProblem(t.id, `brace-${i}`);
      const text = [
        p.public.prompt,
        p.hint,
        ...p.explanation,
        ...labels(p),
        ...Object.values(p.choiceFeedback ?? {}),
      ].join("\n");
      for (const tex of swallowedBraces(text)) failures.push(`${t.id}: ${tex}`);
    }
  assert.deepEqual(failures, []);
});

test("perimeter to square area keeps whole-number sides", () => {
  let squares = 0;
  for (const p of draws("staar-measure-chains")) {
    const perimeter = /^A square has a perimeter of (\d+)/.exec(
      p.public.prompt,
    );
    if (!perimeter) continue;
    squares++;
    const side = Number(perimeter[1]) / 4;
    assert.ok(Number.isInteger(side), p.public.prompt);
    assert.equal(gradeAnswer(p, String(side * side)), true);
    assert.equal(gradeAnswer(p, String(2 * side)), false);
  }
  assert.ok(squares > 30);
});

test("multi-step stories stay with whole numbers", () => {
  let juice = 0;
  for (const p of draws("staar-multistep-stories")) {
    assert.doesNotMatch(p.public.prompt, /\d\.\d/);
    const m =
      /^A jug holds (\d+) liters of juice\. A server fills (\d+) glasses with (\d+) milliliters each\. How many milliliters of juice are left in the jug\?/.exec(
        p.public.prompt,
      );
    if (!m) continue;
    juice++;
    const [jug, glasses, each] = m.slice(1).map(Number) as [
      number,
      number,
      number,
    ];
    const left = jug * 1000 - glasses * each;
    assert.ok(left > 0);
    assert.equal(gradeAnswer(p, String(left)), true);
    assert.equal(gradeAnswer(p, String(glasses * each)), false);
  }
  assert.ok(juice > 15, `${juice} juice stories`);
});

test("types above their skill's grade are placed there, and easier ones below", () => {
  /* A whole grade up, a type can open most new sessions. The line plot, the two
     renamings and the equation of two sums keep the level they had until each
     moves to the skill it belongs to; rounding to blanks stops just short of a
     grade (curriculum-audit-levels.test.ts). */
  for (const [id, expected] of [
    ["line-plot-center-range", 0],
    ["round-place-blanks", 0.95],
    ["unit-rename-larger", 0.3],
    ["rename-time-units", 0.3],
    ["conversion-chain-story", 0.5],
    ["mixed-length-total", -0.7],
    ["mixed-unit-border", -0.4],
    ["customary-mixed-units", 0.3],
    ["fl-equation-truth-100", 0.1],
    ["fraction-model-choice", 0.5],
  ] as const)
    assert.equal(offset(id), expected, id);
});

test("time units renamed larger never divide by 12 or 24", () => {
  let larger = 0;
  for (const p of draws("rename-time-units", 300)) {
    assert.doesNotMatch(
      p.public.prompt,
      /^How many (days are in \d+ hours|years are in \d+ months)/,
    );
    if (
      /^How many (weeks are in \d+ days|hours are in \d+ minutes|minutes are in \d+ seconds)/.test(
        p.public.prompt,
      )
    )
      larger++;
  }
  assert.ok(larger > 40, `${larger}`);
});

test("the gap between two points needs a common denominator", () => {
  for (const p of draws("fraction-distance-gap")) {
    const m =
      /\$A\$ is at \$\\frac\{(\d+)\}\{(\d+)\}\$ meter and \$B\$ is at \$\\frac\{(\d+)\}\{(\d+)\}\$ meter/.exec(
        p.public.prompt,
      );
    assert.ok(m, p.public.prompt);
    const [a, b, c, d] = m!.slice(1).map(Number) as [
      number,
      number,
      number,
      number,
    ];
    assert.notEqual(b, d);
    assert.ok(a * d < c * b, "A is before B");
    const n = c * b - a * d;
    assert.equal(gradeAnswer(p, `${n}/${b * d}`), true);
    assert.equal(
      gradeAnswer(p, `${2 * n}/${2 * b * d}`),
      true,
      "an equivalent fraction",
    );
    assert.equal(
      gradeAnswer(p, `${Math.abs(c - a)}/${Math.abs(d - b)}`),
      Math.abs(c - a) * b * d === n * Math.abs(d - b),
    );
    assert.doesNotMatch(p.hint, new RegExp(`\\b${p.answer}\\b`));
  }
});

test("choosing a story's model uses whole numbers and no fraction multiplier", () => {
  const kinds = new Set<string>();
  for (const p of draws("staar-story-model-choice", 300)) {
    const text = [p.public.prompt, ...labels(p)].join(" ");
    assert.doesNotMatch(text, /\\frac|\d\.\d/);
    kinds.add(
      /NOT/.test(text) ? "not" : /Sam buys/.test(text) ? "part" : "share",
    );
    const buys =
      /for (\d+) dollars and .* for (\d+) dollars\. .* spends (\d+) dollars/.exec(
        p.public.prompt,
      );
    if (buys) assert.equal(keyed(p), `$${buys[1]}+${buys[2]}+f=${buys[3]}$`);
    for (const id of ["option-a", "option-b", "option-c", "option-d"])
      assert.equal(gradeAnswer(p, id), id === p.answer);
  }
  assert.deepEqual([...kinds].sort(), ["not", "part", "share"]);
});

test("isosceles means at least two equal sides, and the item asks for the most exact name", () => {
  let named = 0;
  for (const p of draws("classify-triangle-by-sides")) {
    const text = JSON.stringify([
      p.public,
      p.hint,
      p.explanation,
      p.choiceFeedback,
    ]);
    assert.doesNotMatch(text, /exactly two/i);
    if (!p.public.prompt.startsWith("A triangle has sides")) {
      if (p.public.prompt.includes("isosceles"))
        assert.match(p.public.prompt, /at least two equal sides/);
      continue;
    }
    named++;
    assert.match(p.public.prompt, /most exact name/);
    assert.ok(labels(p).includes("Isosceles (at least two sides equal)"));
    const distinct = new Set(nums(p.public.prompt).slice(0, 3)).size;
    assert.ok(
      keyed(p).startsWith(
        ["", "Equilateral", "Isosceles", "Scalene"][distinct]!,
      ),
    );
    if (distinct === 1) {
      const iso = (
        p.public.response as { options: { id: string; label: string }[] }
      ).options.find((o) => o.label.startsWith("Isosceles"))!;
      assert.match(p.choiceFeedback![iso.id]!, /is isosceles too/);
    }
  }
  assert.ok(named > 50);
});

test("a falling pattern is explained without negative numbers", () => {
  let falling = 0;
  for (const p of draws("pattern-term-unknown-rule")) {
    const [a, b] = nums(p.public.prompt) as [number, number];
    if (b > a) continue;
    falling++;
    const text = [p.hint, ...p.explanation].join(" ");
    assert.doesNotMatch(text, /(^|[ (])[−-]\d/, text);
    assert.match(
      p.hint,
      new RegExp(`${a} − ${b} is ${a - b}, so it goes down by ${a - b}`),
    );
  }
  assert.ok(falling > 50);
});

test("a two-part trip asks for its two parts", () => {
  let two = 0;
  for (const p of draws("clock-elapsed-minutes", 400)) {
    if (!p.public.prompt.startsWith("Jo walks")) continue;
    const parts = nums(p.public.prompt);
    const sum = parts.reduce((s, n) => s + n, 0);
    assert.equal(gradeAnswer(p, String(sum)), true);
    if (parts.length === 2) {
      two++;
      assert.match(
        p.public.prompt,
        /^Jo walks to the pool in \d+ minutes, then swims for \d+ minutes\. How many minutes is that in all\?$/,
      );
      assert.equal(gradeAnswer(p, String(sum + parts[0]!)), false);
    } else assert.match(p.public.prompt, /and walks home in/);
  }
  assert.ok(two > 15);
});

test("number-line choices are read aloud as fractions", () => {
  let lines = 0;
  for (const p of draws("measurement-line-fraction-story")) {
    if (p.public.response.kind !== "figure-choice") continue;
    lines++;
    for (const o of p.public.response.options) {
      assert.doesNotMatch(o.label, /\d\.\d/, o.label);
      const m =
        /^A point at (?:(\d+) )?(?:(\d+)\/)?(\d+) \w+ on the measurement scale\.$/.exec(
          o.label,
        );
      assert.ok(m, o.label);
      const value = m![2]
        ? Number(m![1] ?? 0) + Number(m![2]) / Number(m![3])
        : Number(m![3]);
      const line = o.scene.elements.find((e) => e.type === "numberLine") as {
        marks: { at: number }[];
      };
      assert.ok(Math.abs(value - line.marks[0]!.at) < 1e-9, o.label);
    }
    assert.equal(gradeAnswer(p, p.answer), true);
  }
  assert.ok(lines > 50);
});

test("a teaspoon is never the answer to a question about teaspoons", () => {
  let milliliters = 0;
  for (const p of draws("object-for-measure", 400)) {
    assert.doesNotMatch(p.public.prompt, /teaspoon/);
    if (keyed(p) === "A teaspoon") milliliters++;
  }
  assert.ok(milliliters > 0, "a teaspoon still answers 5 milliliters");
});

test("a unit fraction division is also asked bare, both ways round", () => {
  let whole = 0;
  let unit = 0;
  for (const p of draws("whole-unit-groups")) {
    const m = /^What is \$(\d+)\\div\\frac\{1\}\{(\d+)\}\$\?$/.exec(
      p.public.prompt,
    );
    if (!m) continue;
    whole++;
    const [n, d] = [Number(m[1]), Number(m[2])];
    assert.equal(p.public.figure, undefined);
    assert.equal(gradeAnswer(p, String(n * d)), true);
    assert.equal(gradeAnswer(p, `${n}/${d}`), false);
  }
  for (const p of draws("unit-fraction-share")) {
    const m = /^What is \$\\frac\{1\}\{(\d+)\}\\div(\d+)\$\?$/.exec(
      p.public.prompt,
    );
    if (!m) continue;
    unit++;
    const [d, n] = [Number(m[1]), Number(m[2])];
    assert.equal(gradeAnswer(p, `1/${n * d}`), true);
    assert.equal(
      gradeAnswer(p, `2/${2 * n * d}`),
      true,
      "an equivalent fraction",
    );
    assert.equal(gradeAnswer(p, `${n}/${d}`), false);
  }
  assert.ok(whole > 25 && unit > 25, `${whole} ${unit}`);
});

test("a mixed number is named from shaded wholes, in two blanks", () => {
  let models = 0;
  for (const p of draws("improper-whole-part", 300)) {
    const response = p.public.response;
    if (response.kind !== "multi-part-choice") continue;
    models++;
    const figure = p.public.figure;
    assert.equal(figure?.kind, "fraction-strips");
    if (figure?.kind !== "fraction-strips") continue;
    const shaded = figure.rows[0]!.selected;
    const whole = String(Math.floor(shaded / figure.parts));
    const part = `${shaded % figure.parts}/${figure.parts}`;
    const pickOf = (blank: number, label: string) =>
      response.blanks[blank]!.options.find((o) => o.label === label)!.id;
    const answer = {
      [response.blanks[0]!.id]: pickOf(0, whole),
      [response.blanks[1]!.id]: pickOf(1, part),
    };
    assert.equal(gradeAnswer(p, JSON.stringify(answer)), true);
    const wrong = response.blanks[1]!.options.find((o) => o.label !== part)!.id;
    assert.equal(
      gradeAnswer(
        p,
        JSON.stringify({ ...answer, [response.blanks[1]!.id]: wrong }),
      ),
      false,
    );
  }
  assert.ok(models > 40, `${models}`);
});

test("frequency tables below grade 4 count single values, not intervals", () => {
  for (const id of ["frequency-table-build", "data-list-for-display"])
    for (const p of draws(id)) {
      assert.doesNotMatch(
        JSON.stringify([p.public, p.hint, p.explanation]),
        /interval|\brange\b|\d–\d/i,
        id,
      );
      assert.equal(gradeAnswer(p, p.answer), true);
    }
});

test("bar chart comparisons vary their subject and the bars compared", () => {
  const units = new Set<string>();
  const positions = new Set<string>();
  for (const p of draws("bar-chart-difference")) {
    const figure = p.public.figure;
    assert.equal(figure?.kind, "bar-chart");
    if (figure?.kind !== "bar-chart") continue;
    units.add(figure.valueLabel);
    const named = figure.categories
      .map((name, i) => ({ name, i, at: p.public.prompt.indexOf(name) }))
      .filter((c) => c.at >= 0)
      .sort((x, y) => x.at - y.at);
    assert.equal(named.length, 2, p.public.prompt);
    positions.add(
      named
        .map((c) => c.i)
        .sort()
        .join(),
    );
    const difference = Math.abs(
      figure.values[named[0]!.i]! - figure.values[named[1]!.i]!,
    );
    assert.ok(difference > 0);
    assert.equal(gradeAnswer(p, String(difference)), true);
    assert.equal(
      gradeAnswer(
        p,
        String(figure.values[named[0]!.i]! + figure.values[named[1]!.i]!),
      ),
      false,
    );
  }
  assert.ok(units.size >= 4, [...units].join());
  assert.ok(positions.size >= 5, [...positions].join(" "));
});

test("odd and even are named, and picked from a list", () => {
  let one = 0;
  let list = 0;
  const parities = new Set<string>();
  for (const p of draws("pairing-leftover", 400)) {
    if (p.public.response.kind === "choice") {
      one++;
      const n = nums(p.public.prompt)[0]!;
      assert.ok(n >= 1 && n <= 20);
      parities.add(keyed(p));
      assert.equal(keyed(p), n % 2 ? "Odd" : "Even");
      const other = p.public.response.options.find(
        (o) => o.id !== p.answer,
      )!.id;
      assert.equal(gradeAnswer(p, other), false);
    } else if (p.public.response.kind === "multi-select") {
      list++;
      const want = /odd/.test(p.public.prompt) ? 1 : 0;
      const right = p.public.response.options.filter(
        (o) => Number(o.label) % 2 === want,
      );
      for (const o of p.public.response.options)
        assert.ok(Number(o.label) <= 20);
      assert.equal(
        gradeAnswer(p, JSON.stringify(right.map((o) => o.id).sort())),
        true,
      );
      assert.equal(
        gradeAnswer(p, JSON.stringify(right.slice(1).map((o) => o.id))),
        false,
      );
    }
  }
  assert.ok(one > 40 && list > 25, `${one} ${list}`);
  assert.deepEqual([...parities].sort(), ["Even", "Odd"]);
});

test("skip counting includes counting by twos", () => {
  let twos = 0;
  for (const p of draws("skip-count-missing", 300)) {
    const m = /^Count by 2s: ([\d□, ]+)\. What number is missing\?$/.exec(
      p.public.prompt,
    );
    if (!m) continue;
    twos++;
    const filled = m[1]!
      .split(", ")
      .map((t) => (t === "□" ? Number(p.answer) : Number(t)));
    filled.forEach((v, i) => i && assert.equal(v, filled[i - 1]! + 2));
    assert.ok(filled.at(-1)! <= 100);
    assert.equal(gradeAnswer(p, p.answer), true);
    assert.equal(gradeAnswer(p, String(Number(p.answer) + 1)), false);
  }
  assert.ok(twos > 30, `${twos}`);
});

/** Digests of 60 saved problems a type, taken before these changes. */
const saved: Readonly<Record<string, string>> = {
  "staar-nested-grouping@1": "2bcd2ab33cec39fc",
  "staar-measure-chains@1": "59aa3471fb20efef",
  "staar-multistep-stories@1": "495eab25148f46c0",
  "rename-time-units@1": "d05dee00edde3a96",
  "fraction-distance-gap@1": "4668bede04c4706f",
  "staar-story-model-choice@1": "475e0e9aa245c179",
  "classify-triangle-by-sides@1": "0461c0acc889f2f2",
  "pattern-term-unknown-rule@1": "d641eafb0930f242",
  "clock-elapsed-minutes@1": "ed6d81b0e0a171d7",
  "clock-elapsed-minutes@2": "be4c96545ce12f9d",
  "measurement-line-fraction-story@1": "6886bcbc67fceb3d",
  "measurement-line-fraction-story@2": "88de4cef4f4d4625",
  "object-for-measure@1": "c5b2a30bfa938524",
  "whole-unit-groups@1": "078b9f1529a42d81",
  "whole-unit-groups@2": "5caa6c42ee18ff2f",
  "unit-fraction-share@1": "ee21506345e523db",
  "improper-whole-part@1": "75b8db045fd4fac9",
  "improper-whole-part@2": "836080df505eee35",
  "frequency-table-build@1": "818b8500f2db4378",
  "data-list-for-display@1": "7e6458bd55d82f43",
  "bar-chart-difference@1": "387a32a4b6ca1262",
  "pairing-leftover@1": "43c86633817cfad1",
  "pairing-leftover@2": "5b33d592937fbee7",
  "skip-count-missing@1": "455ef8f83550a589",
  "skip-count-missing@2": "ab987e6716284c24",
};
test("saved problems and printed workbooks replay as they were", () => {
  for (const [key, expected] of Object.entries(saved)) {
    const [id, version] = key.split("@") as [string, string];
    const hash = createHash("sha256");
    for (let i = 0; i < 60; i++)
      hash.update(
        JSON.stringify(generateProblem(id, `replay-${i}`, Number(version))),
      );
    assert.equal(hash.digest("hex").slice(0, 16), expected, key);
  }
});
