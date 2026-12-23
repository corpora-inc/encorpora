import { test } from "node:test";
import assert from "node:assert/strict";
import { generatedProblemSchema } from "../src/math/contracts";
import {
  trigInequalityGenerate as generate,
  trigInequalityTemplates as templates,
} from "../src/math/trig-inequality-practice";

const ID = "trig-inequality-intervals";
type P = ReturnType<typeof generate>;
const problems = Array.from({ length: 500 }, (_, i) => generate(ID, `m${i}`));

/* The task read back from the public prompt only: a truth test for one
 * angle or time, and the window it lives on. */
const VALUES: Record<string, number> = {
  "0": 0,
  "1": 1,
  "\\sqrt{2}": Math.SQRT2,
  "\\sqrt{3}": Math.sqrt(3),
  "\\frac{1}{2}": 0.5,
  "\\frac{\\sqrt{2}}{2}": Math.SQRT1_2,
  "\\frac{\\sqrt{3}}{2}": Math.sqrt(3) / 2,
};
const texValue = (t: string) => {
  const body = t.trim().replace(/^-/, "");
  assert.ok(body in VALUES, t);
  return (t.trim().startsWith("-") ? -1 : 1) * VALUES[body]!;
};
type Test = (x: number) => boolean;
const compare = (difference: number, op: string) =>
  Math.abs(difference) < 1e-9
    ? op === ">=" || op === "<="
    : op.startsWith(">")
      ? difference > 0
      : difference < 0;
const OPS: Record<string, string> = {
  ">": ">",
  "<": "<",
  "\\ge ": ">=",
  "\\le ": "<=",
};
const WORDS: Record<string, string> = {
  "greater than": ">",
  "less than": "<",
  "at least": ">=",
  "at most": "<=",
};
interface Task {
  lo: number;
  hi: number;
  loIn: boolean;
  hiIn: boolean;
  name: string;
  conditions: Test[];
  end: (text: string) => number;
}
function piMultiple(text: string): number {
  const t = text.trim();
  if (t === "0") return 0;
  const whole = /^(-?)(\d*)\\pi$/.exec(t);
  if (whole) return (whole[1] ? -1 : 1) * Number(whole[2] || 1) * Math.PI;
  const frac = /^(-?)\\frac\{(\d*)\\pi\}\{(\d+)\}$/.exec(t);
  assert.ok(frac, text);
  return (
    ((frac[1] ? -1 : 1) * Number(frac[2] || 1) * Math.PI) / Number(frac[3])
  );
}
function readTask(p: P): Task {
  const prompt = p.public.prompt;
  const angle =
    /^Find all values of \$\\theta\$, with \$(.+?)\$, for which (.+)\.$/.exec(
      prompt,
    );
  if (angle) {
    const zero = angle[1] === "0\\le\\theta<2\\pi";
    assert.ok(zero || angle[1] === "-\\pi<\\theta\\le\\pi", angle[1]);
    const conditions = angle[2]!.split(" and ").map((text): Test => {
      const m = /^\$(2?)\\(sin|cos)\\theta(>|<|\\ge |\\le )(.+?)\$$/.exec(text);
      assert.ok(m, text);
      const scale = m[1] ? 2 : 1;
      const v = texValue(m[4]!);
      return (x) => compare(scale * Math[m[2] as "sin" | "cos"](x) - v, OPS[m[3]!]!);
    });
    return {
      lo: zero ? 0 : -Math.PI,
      hi: zero ? 2 * Math.PI : Math.PI,
      loIn: zero,
      hiIn: !zero,
      name: "\\theta",
      conditions,
      end: piMultiple,
    };
  }
  const m =
    /is modeled by \$\w\(t\)=(?:(\d+)([+-]))?(\d+)\\(sin|cos)\\left\(\\frac\{\\pi\}\{(\d+)\}t\\right\)\$ for \$0\\le t\\le (\d+)\$/.exec(
      prompt,
    );
  assert.ok(m, prompt);
  const D = Number(m[1] ?? 0);
  const A = Number(m[3]) * (m[2] === "-" ? -1 : 1);
  const half = Number(m[5]);
  const period = Number(m[6]);
  assert.equal(period, 2 * half, "the domain is one period");
  const q =
    /For which times \$t\$ is .+? (greater than|less than|at least|at most) (−?\d+) (?:feet|meters|centimeters|°C)\?$/.exec(
      prompt,
    );
  assert.ok(q, prompt);
  const k = Number(q[2]!.replace("−", "-"));
  return {
    lo: 0,
    hi: period,
    loIn: true,
    hiIn: true,
    name: "t",
    conditions: [
      (t) =>
        compare(
          D + A * Math[m[4] as "sin" | "cos"]((Math.PI * t) / half) - k,
          WORDS[q[1]!]!,
        ),
    ],
    end: (text) => {
      assert.match(text.trim(), /^\d+$/, "a whole time");
      return Number(text);
    },
  };
}
type Piece = [lo: number, loClosed: boolean, hi: number, hiClosed: boolean];
function pieces(label: string, task: Task): Piece[] {
  return label.split(" or ").map((part) => {
    const body = part.replace(/^\$|\$$/g, "");
    const at = body.indexOf(task.name);
    assert.ok(at > 0, part);
    const left = /^(.+?)(<|\\le )$/.exec(body.slice(0, at));
    const right = /^(<|\\le )(.+)$/.exec(body.slice(at + task.name.length));
    assert.ok(left && right, part);
    return [
      task.end(left[1]!),
      left[2] !== "<",
      task.end(right[2]!),
      right[1] !== "<",
    ];
  });
}
const member = (parts: Piece[], x: number) =>
  parts.some(([lo, loClosed, hi, hiClosed]) =>
    Math.abs(x - lo) < 1e-9
      ? loClosed
      : Math.abs(x - hi) < 1e-9
        ? hiClosed
        : lo < x && x < hi,
  );
/** 960 equal steps over the window: every special angle and whole time is
 * a grid point, and so are points inside every piece. */
const grid = (task: Task) =>
  Array.from(
    { length: 961 },
    (_, i) => task.lo + ((task.hi - task.lo) * i) / 960,
  );
const truth = (task: Task, x: number, only?: number) => {
  if (Math.abs(x - task.lo) < 1e-9 && !task.loIn) return false;
  if (Math.abs(x - task.hi) < 1e-9 && !task.hiIn) return false;
  return (only === undefined ? task.conditions : [task.conditions[only]!]).every(
    (c) => c(x),
  );
};
const options = (p: P) => {
  const r = p.public.response;
  if (r.kind !== "choice") throw new Error("choice");
  return r.options;
};
const keyLabel = (p: P) => options(p).find((o) => o.id === p.answer)!.label;

test("same seed, same problem; every problem meets the contract; the level stays near its skill", () => {
  for (let i = 0; i < 60; i++) {
    const a = generate(ID, `d${i}`);
    assert.deepEqual(generate(ID, `d${i}`), a);
    assert.equal(a.public.skillId, "trigonometric-equations");
    generatedProblemSchema.parse(a);
  }
  for (const t of templates) {
    assert.equal(t.version, 1);
    assert.ok(t.difficultyOffset! >= 0 && t.difficultyOffset! <= 0.85);
    assert.doesNotMatch(t.title, /[$\\]/);
  }
});

test("every form, window, function, sign and context is reached; a bare circle is drawn in about half of the angle problems", () => {
  const count = new Map<string, number>();
  const add = (k: string) => count.set(k, (count.get(k) ?? 0) + 1);
  let angles = 0,
    drawn = 0;
  for (const p of problems) {
    add(p.variant!.id);
    const prompt = p.public.prompt;
    if (p.variant!.id === "in-context") {
      assert.equal(p.public.figure, undefined);
      add(/pier|Ferris|buoy|greenhouse/.exec(prompt)![0]);
      add(/greater than|less than|at least|at most/.exec(prompt)![0]);
      continue;
    }
    angles++;
    if (p.public.figure) drawn++;
    add(prompt.includes("0\\le\\theta<2\\pi") ? "zero" : "centered");
    const asked = prompt.slice(prompt.indexOf("for which"));
    for (const m of asked.matchAll(/(2?)\\(sin|cos)\\theta(>|<|\\ge |\\le )/g)) {
      add(m[1] ? "doubled" : "plain");
      add(`${p.variant!.id}:${m[2]}`);
      add(m[3]!.trim());
    }
    if (p.variant!.id === "two-conditions")
      assert.match(asked, /\\cos\\theta.+ and .+\\sin\\theta/);
  }
  for (const k of [
    "two-conditions",
    "one-condition",
    "in-context",
    "zero",
    "centered",
    "doubled",
    "plain",
    "one-condition:sin",
    "one-condition:cos",
    ">",
    "<",
    "\\ge",
    "\\le",
    "pier",
    "Ferris",
    "buoy",
    "greenhouse",
    "greater than",
    "less than",
    "at least",
    "at most",
  ])
    assert.ok((count.get(k) ?? 0) >= 15, `${k}: ${count.get(k)}`);
  assert.ok(Math.abs(drawn / angles - 0.5) < 0.1, `${drawn}/${angles}`);
});

test("the key is the set a dense scan of the stated conditions finds, and no other option is", () => {
  for (const p of problems) {
    const task = readTask(p);
    const xs = grid(task);
    const want = xs.map((x) => truth(task, x));
    assert.ok(want.includes(true) && want.includes(false));
    for (const o of options(p)) {
      const parts = pieces(o.label, task);
      assert.ok(parts.length <= 2, o.label);
      for (const [lo, , hi] of parts)
        assert.ok(task.lo - 1e-9 <= lo && lo < hi && hi <= task.hi + 1e-9);
      const agrees = xs.every((x, i) => member(parts, x) === want[i]);
      assert.equal(agrees, o.id === p.answer, `${p.public.seed}: ${o.label}`);
    }
  }
});

test("two conditions: the answer is one unbroken interval and neither condition alone gives it", () => {
  for (const p of problems) {
    if (p.variant!.id !== "two-conditions") continue;
    const task = readTask(p);
    assert.equal(task.conditions.length, 2);
    assert.doesNotMatch(keyLabel(p), / or /);
    // Compare inside the pieces only (odd grid points are never an end).
    const inner = grid(task).filter((_, i) => i % 2 === 1);
    const want = inner.map((x) => truth(task, x));
    for (const only of [0, 1])
      assert.notDeepEqual(
        inner.map((x) => truth(task, x, only)),
        want,
        p.public.prompt,
      );
  }
});

test("four distinct options, feedback on each wrong one, keys spread over the positions", () => {
  const positions = new Map<string, number>();
  for (const p of problems) {
    const opts = options(p);
    assert.equal(new Set(opts.map((o) => o.label)).size, 4);
    assert.deepEqual(
      Object.keys(p.choiceFeedback!).sort(),
      opts.map((o) => o.id).filter((x) => x !== p.answer),
    );
    positions.set(p.answer, (positions.get(p.answer) ?? 0) + 1);
  }
  for (const o of ["option-a", "option-b", "option-c", "option-d"])
    assert.ok((positions.get(o) ?? 0) >= 90, `${o}: ${positions.get(o)}`);
});

test("the hint names the equation to solve and never the answer; the worked steps end at the key", () => {
  for (const p of problems) {
    const key = keyLabel(p);
    assert.ok(!p.hint.includes(key), p.hint);
    assert.ok(!p.public.prompt.includes(key));
    assert.match(p.hint, /solve \$[^$]*=[^$]*\$/);
    assert.ok(
      p.explanation.some((step) => step.includes(key)),
      `${p.public.seed}: the steps never state ${key}`,
    );
    for (const text of [p.public.prompt, p.hint, ...p.explanation])
      assert.doesNotMatch(text, /undefined|NaN|\$\$/);
  }
});
