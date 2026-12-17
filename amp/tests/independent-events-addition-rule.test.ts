import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { combinatoricsWorksheet } from "../src/content/combinatorics-worksheets";

const id = "independent-events-probability";
const tasks = [
  "or-overlap",
  "or-exclusive",
  "or-independent",
  "or-expected",
] as const;
const fraction = (s: string) => {
  const [n, d = "1"] = s.split("/");
  return Number(n) / Number(d);
};
function predicate(text: string) {
  if (text.includes("heads")) return (x: number | string) => x === "heads";
  if (text.includes("tails")) return (x: number | string) => x === "tails";
  if (text.includes("an even number"))
    return (x: number | string) => Number(x) % 2 === 0;
  if (text.includes("an odd number"))
    return (x: number | string) => Number(x) % 2 === 1;
  if (text.includes("a multiple of 3"))
    return (x: number | string) => Number(x) % 3 === 0;
  const n = Number(text.match(/\d+/)![0]);
  if (text.includes("greater than"))
    return (x: number | string) => Number(x) > n;
  if (text.includes("less than")) return (x: number | string) => Number(x) < n;
  return (x: number | string) => Number(x) === n;
}
test("version 1 remains byte-for-byte identical across 200 saved seeds", () => {
  const problems = Array.from({ length: 200 }, (_, i) =>
    generateProblem(id, `addition-replay-${i}`, 1),
  );
  assert.equal(
    createHash("sha256").update(JSON.stringify(problems)).digest("hex"),
    "c9b571fed935246bf5757d361b3892048f1c66252dafa30b3132ace4c62f2ae6",
  );
});

test("200 seeds per addition task: independently enumerate the union, grade equivalent forms and reject wrong methods", () => {
  const counts = Object.fromEntries(tasks.map((t) => [t, 0]));
  const cases = [];
  const sizes = new Set<number>(),
    trialsSeen = new Set<number>();
  for (let i = 0; Math.min(...Object.values(counts)) < 200; i++) {
    assert.ok(i < 6000, "every task reaches 200 seeds");
    const p = generateProblem(id, `addition-${i}`);
    const task = p.variant?.axes?.task;
    if (!task || !(task in counts) || counts[task]! >= 200) continue;
    counts[task]!++;
    cases.push(p);
    generatedProblemSchema.parse(p);
    const text = p.public.prompt.replaceAll("$", "");
    const events = [...text.matchAll(/Event [AB]: (.+?)\./g)].map((m) => m[1]!);
    const spinner = text.match(/spinner with (\d+) equal/);
    const devices: Record<string, (number | string)[]> = {
      cube: [1, 2, 3, 4, 5, 6],
      coin: ["heads", "tails"],
      spinner: Array.from(
        { length: Number(spinner?.[1] ?? 0) },
        (_, j) => j + 1,
      ),
    };
    const [aText, bText] = events as [string, string];
    const aDevice = aText.match(/^the (\w+)/)![1]!,
      bDevice = bText.match(/^the (\w+)/)![1]!;
    const a = predicate(aText),
      b = predicate(bText);
    const space =
      task === "or-independent"
        ? devices[aDevice]!.flatMap((x) =>
            devices[bDevice]!.map((y) => [x, y] as const),
          )
        : devices[aDevice]!.map((x) => [x, x] as const);
    const aa = space.filter(([x]) => a(x)),
      bb = space.filter(([, y]) => b(y));
    const overlap = space.filter(([x, y]) => a(x) && b(y));
    const union = space.filter(([x, y]) => a(x) || b(y));
    const trials = Number(text.match(/(?:rolled|spun) (\d+) times/)?.[1] ?? 1);
    if (task !== "or-independent") sizes.add(space.length);
    if (task === "or-expected") trialsSeen.add(trials);
    assert.equal(fraction(p.answer), (trials * union.length) / space.length);
    assert.ok(
      gradeAnswer(p, `${trials * union.length * 3}/${space.length * 3}`),
      "unreduced answer",
    );
    assert.ok(gradeAnswer(p, p.answer));
    if (Number.isInteger((100 * trials * union.length) / space.length))
      assert.ok(
        gradeAnswer(p, ((trials * union.length) / space.length).toFixed(2)),
        "exact decimal",
      );
    if (task === "or-exclusive") {
      assert.equal(overlap.length, 0);
      assert.ok(union.length < space.length);
      const wrong =
        aa.length / space.length +
        bb.length / space.length -
        (aa.length * bb.length) / space.length ** 2;
      assert.ok(!gradeAnswer(p, String(wrong)));
    } else {
      assert.ok(overlap.length > 0);
      assert.ok(
        !gradeAnswer(p, `${trials * (aa.length + bb.length)}/${space.length}`),
        "double count is wrong",
      );
    }
    if (task === "or-overlap" || task === "or-expected")
      assert.ok(overlap.length < aa.length && overlap.length < bb.length);
    const wrongs = p.explanation.flatMap(
      (s) => s.match(/^An answer of (\d+(?:\/\d+)?)/)?.[1] ?? [],
    );
    assert.equal(new Set(wrongs.map(fraction)).size, wrongs.length);
    for (const wrong of wrongs) assert.ok(!gradeAnswer(p, wrong));
    assert.equal(
      p.public.response.kind,
      task === "or-expected" ? "number" : "fraction",
    );
  }
  assert.deepEqual(
    [...sizes].sort((a, b) => a - b),
    [6, 7, 8, 9, 10, 11, 12],
  );
  assert.deepEqual(
    [...trialsSeen].sort((a, b) => a - b),
    [60, 120, 200, 300, 600],
  );
  const result = spawnSync(
    "python3",
    [
      "-c",
      "import json,sys; from fractions import Fraction; sys.path.insert(0,'scripts'); import combinatorics_math_oracle as o; ps=json.load(sys.stdin); [o.review_problem(p) for p in ps]; assert all(o.solve_combinatorics(p['public']) == Fraction(p['answer']) for p in ps); print(len(ps))",
    ],
    {
      input: JSON.stringify(cases),
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "800");
});

test("current probability worksheets include every addition task", () => {
  const p = combinatoricsWorksheet(id, id, "addition-check");
  assert.equal(p.length, 12);
  for (const task of tasks)
    assert.ok(p.some((x) => x.variant?.axes?.task === task));
});

test("independent enumeration verifies addition-rule acceptance cases", () => {
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import sys
from fractions import Fraction as F
sys.path.insert(0, 'scripts')
import combinatorics_math_oracle as o
question = 'What is the probability that A or B happens (or both)?'
cube = 'A fair number cube with faces numbered 1 through 6 is rolled'
spinner = lambda n: f'A spinner with {n} equal sections numbered 1 through {n} is spun'
fixtures = [
 (cube + '. Event A: the cube shows an even number. Event B: the cube shows a number greater than 3. ' + question, F(2,3)),
 (spinner(10) + '. Event A: the spinner lands on a number less than 4. Event B: the spinner lands on a number greater than 7. ' + question, F(3,5)),
 (cube + ', and a fair coin is tossed. The two results are independent. Event A: the cube shows a number less than 3. Event B: the coin lands heads up. ' + question, F(2,3)),
 (spinner(8) + '. Event A: the spinner lands on an odd number. Event B: the spinner lands on a number greater than 5. The spinner is spun 200 times. About how many spins would you expect to show A or B (or both)?', F(150)),
]
for prompt, answer in fixtures:
    assert o.solve_independent(prompt) == answer
print(len(fixtures))
`,
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "4");
});
