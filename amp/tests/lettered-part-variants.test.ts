import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import katex from "katex";
import { fileURLToPath } from "node:url";
import {
  generateProblem,
  generateProblemFor,
  gradeAnswer,
} from "../src/math/engine";
import { generatedProblemSchema } from "../src/math/contracts";
import { distributionSummary, summaryStats } from "../src/math/distribution-summary-pair";
import { prismBaseArea, prismDistractors } from "../src/math/prism-base-area";
import { ratioFacts, ratioTablePlot } from "../src/math/ratio-table-plot";
import { rigidMotionAngle } from "../src/math/rigid-motion-angle";
import type { Random } from "../src/math/distribution-practice";

const root = fileURLToPath(new URL("../", import.meta.url));
const noop: Random = (lo) => lo;

const baseline: [string, string][] = [
  ["prism-volume-edges", "1a077fa78677c664750558e02790e7be42ff9f4094238e910110d2987cd308d5"],
  ["ratio-table-missing", "37959ae037c7469b773f15d6a21e5a7341a7bceba3e57b6809c76cd4449f2212"],
  ["typical-value-choice", "54a36c0ac31fe6e6a91fce833f724d6342f641246efb521b4bf77794e2379961"],
  ["rigid-motion-measure-verify", "7b0e2fd059dec64c3490ad4c4ab1f33b86c0f543fd227a7377fb37ab2f2e4bea"],
];

test("lettered-part tasks preserve version 1 over 200 seeds, including ids", () => {
  for (const [id, expected] of baseline) {
    const cases = Array.from({ length: 200 }, (_, i) =>
      generateProblem(id, `parts-replay-${i}`, 1),
    );
    assert.equal(
      createHash("sha256").update(JSON.stringify(cases)).digest("hex"),
      expected,
      id,
    );
    assert.equal(cases.every((problem) => problem.variant?.axes?.task === undefined), true, id);
  }
});

function tex(text: string) {
  for (const match of text.matchAll(/\$([^$]+)\$/g))
    katex.renderToString(match[1]!, { throwOnError: true });
}

test("prism fixtures match base area times height, and the wrong methods do not", () => {
  const volume = prismBaseArea(noop, "base-area-volume", {
    task: "base-area-volume",
    length: 4,
    width: 6,
    height: 5,
    unit: "cm",
    story: true,
  });
  assert.equal(volume.answer, "120");
  assert.deepEqual(prismDistractors(24, 5, 120).volume, [29, 2880, 24]);
  const height = prismBaseArea(noop, "base-area-height", {
    task: "base-area-height",
    length: 6,
    width: 4,
    height: 7,
    unit: "ft",
    story: true,
  });
  assert.equal(height.answer, "7");
  assert.deepEqual(prismDistractors(24, 7, 168).height, [144, 168 / 576, 4032]);
  const inches = prismBaseArea(noop, "base-area-volume", {
    task: "base-area-volume",
    length: 5,
    width: 7,
    height: 8,
    unit: "in",
    story: false,
  });
  assert.equal(inches.answer, "280");
  assert.match(inches.prompt, /right rectangular prism/);
  assert.equal(
    inches.figure.kind === "scene" &&
      inches.figure.scene.elements.some(
        (element) =>
          element.type === "text" && element.text.startsWith("35"),
      ),
    true,
  );
});

test("ratio fixtures plot the rows and compare concentrate at equal water", () => {
  const model = {
    task: "compare-two-tables" as const,
    recipeA: [[2, 1], [4, 2]] as const,
    recipeB: [[3, 2], [6, 4]] as const,
    water: 6,
  };
  const facts = ratioFacts(model);
  assert.equal(facts.concentrateA, 3);
  assert.equal(facts.concentrateB, 4);
  const compared = ratioTablePlot(noop, "compare-two-tables", model);
  const correct = compared.response.kind === "choice"
    ? compared.response.options.find((option) => option.id === compared.answer)!.label
    : "";
  assert.match(correct, /Recipe B, because 4 cups of concentrate per 6 cups of water is greater than Recipe A's 3/);
  // Two options name each recipe, and none contradicts its own numbers.
  const labels =
    compared.response.kind === "choice"
      ? compared.response.options.map((option) => option.label)
      : [];
  assert.equal(labels.filter((label) => label.startsWith("Recipe A")).length, 2);
  for (const label of labels) {
    const [, own, relation, their] = label.match(
      /, because (\d+) cups? .* is (greater|less) than Recipe [AB]'s (\d+)$/,
    )!;
    assert.equal(Number(own) > Number(their), relation === "greater", label);
  }
  const plotted = ratioTablePlot(noop, "plot-table-pairs", {
    ...model,
    task: "plot-table-pairs",
  });
  assert.equal(plotted.answer, "[[2,1],[4,2],[3,2],[6,4]]");
});

test("distribution fixtures use the median of each half", () => {
  const waits = distributionSummary(noop, "center-spread-reason", {
    values: [1, 2, 2, 3, 3, 4, 4, 13],
    shape: "right",
    goal: "resistant",
    context: "waits",
  });
  const stats = summaryStats([1, 2, 2, 3, 3, 4, 4, 13]);
  assert.equal(stats.median, 3);
  assert.equal(stats.iqr, 2);
  assert.equal(stats.mean, 4);
  assert.match(waits.explanation.join(" "), /2\.25|\\frac\{9\}\{4\}/);
  // The key needs the goal (the pair) and the plot (the claim): each pair
  // and each claim appears on two options, and the goal names no measure.
  const labels = waits.response.options.map((option) => option.label);
  assert.equal(
    labels.find((_, i) => waits.response.options[i]!.id === waits.answer),
    "Median and interquartile range, because the value 13 sits far from the other values.",
  );
  assert.equal(labels.filter((label) => label.startsWith("Median and interquartile range")).length, 2);
  assert.equal(labels.filter((label) => label.includes("the value 13 sits far")).length, 2);
  assert.doesNotMatch(waits.prompt.split("We want")[1]!, /median|mean|middle half|average/i);
  const pages = distributionSummary(noop, "center-spread-reason", {
    values: [2, 3, 3, 4, 4, 5, 5, 6],
    shape: "symmetric",
    goal: "all-values",
    context: "pages",
  });
  assert.match(
    pages.response.kind === "choice"
      ? pages.response.options.find((option) => option.id === pages.answer)!.label
      : "",
    /^Mean and mean absolute deviation/,
  );
});

test("angle fixtures keep the opening and reject the supplement and the added turn", () => {
  const slide = rigidMotionAngle(noop, "nonright-angle-measure", {
    degrees: 50,
    motion: "slide",
    original: [0, 50],
    image: [0, 50],
    letters: ["A", "B", "C", "D", "E", "F"],
    slide: "3 units right and 2 units down",
  });
  assert.match(slide.answer, /\["50"\],\["50"\]/);
  const flip = rigidMotionAngle(noop, "nonright-angle-measure", {
    degrees: 120,
    motion: "flip",
    original: [0, 120],
    image: [180, 60],
    letters: ["A", "B", "C", "D", "E", "F"],
    slide: "3 units right and 2 units down",
  });
  assert.match(flip.answer, /\["120"\],\["120"\]/);
  const turn = rigidMotionAngle(noop, "nonright-angle-measure", {
    degrees: 60,
    motion: "turn-ccw",
    original: [10, 70],
    image: [100, 160],
    letters: ["A", "B", "C", "D", "E", "F"],
    slide: "3 units right and 2 units down",
  });
  assert.match(turn.answer, /\["60"\],\["60"\]/);
  assert.match(turn.explanation.join(" "), /not added to the opening/);
});

test("200 seeds of each new task are graded, varied, and typeset", () => {
  const seen = {
    "prism-volume-edges": new Set<string>(),
    "ratio-table-missing": new Set<string>(),
    "typical-value-choice": new Set<string>(),
    "rigid-motion-measure-verify": new Set<string>(),
  };
  const positions = new Map<string, number>();
  const winners = new Map<string, number>();
  const motions = new Set<string>();
  const acute = new Set<string>();
  const problems = [];
  for (let i = 0; i < 200; i++) {
    for (const id of Object.keys(seen) as (keyof typeof seen)[]) {
      const problem = generateProblem(id, `parts-live-${i}`);
      assert.deepEqual(generatedProblemSchema.parse(problem), problem);
      assert.equal(gradeAnswer(problem, problem.answer), true, `${id} ${i}`);
      tex(problem.public.prompt);
      tex(problem.hint);
      for (const line of problem.explanation) tex(line);
      const task = problem.variant?.axes?.task;
      if (task) seen[id].add(task);
      if (problem.public.response.kind === "choice") {
        positions.set(problem.answer, (positions.get(problem.answer) ?? 0) + 1);
        for (const option of problem.public.response.options) tex(option.label);
        if (id === "ratio-table-missing") {
          const label = problem.public.response.options.find((option) => option.id === problem.answer)!.label;
          winners.set(label.slice(7, 8), (winners.get(label.slice(7, 8)) ?? 0) + 1);
        }
      }
      if (id === "rigid-motion-measure-verify" && task === "nonright-angle-measure") {
        motions.add(problem.public.prompt.includes("slid") ? "slide" : problem.public.prompt.includes("flipped") ? "flip" : "turn");
        const degrees = Number(JSON.parse(problem.answer)[0][0]);
        acute.add(degrees < 90 ? "acute" : "obtuse");
      }
      problems.push(problem);
    }
  }
  assert.deepEqual([...seen["prism-volume-edges"]].sort(), ["base-area-height", "base-area-volume"]);
  assert.deepEqual(
    [...seen["ratio-table-missing"]].sort(),
    ["compare-two-tables", "plot-table-pairs"],
  );
  assert.deepEqual([...seen["typical-value-choice"]], ["center-spread-reason"]);
  assert.ok(seen["rigid-motion-measure-verify"].has("nonright-angle-measure"));
  for (const id of ["option-a", "option-b", "option-c", "option-d"])
    assert.ok((positions.get(id) ?? 0) > 15, `${id} ${positions.get(id)}`);
  assert.ok((winners.get("A") ?? 0) > 10 && (winners.get("B") ?? 0) > 10);
  assert.ok(motions.has("slide") && motions.has("flip") && motions.has("turn"));
  assert.ok(acute.has("acute") && acute.has("obtuse"));
  const reviewed = spawnSync(
    "python3",
    [
      "-c",
      `import json,sys
sys.path.insert(0,"scripts")
import lettered_part_oracle as oracle
problems=json.load(sys.stdin)
checked=0
for problem in problems:
    if oracle.handles(problem["public"]):
        oracle.review_problem(problem)
        checked += 1
assert checked > 200, checked
print("ok", checked)`,
    ],
    { cwd: root, input: JSON.stringify(problems), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  assert.equal(reviewed.status, 0, reviewed.stderr || reviewed.stdout);
  assert.match(reviewed.stdout, /ok/);
});

test("clients missing a new response or scene still receive the old problem", () => {
  const numeric = generateProblemFor(
    "ratio-table-missing",
    "parts-fallback-plot",
    ["scenes-v1"],
    undefined,
    [],
  );
  assert.equal(numeric.public.response.kind, "number");
  const noScene = generateProblemFor(
    "typical-value-choice",
    "parts-fallback-scene",
    ["data-displays-v1"],
    undefined,
    ["single-choice-v1"],
  );
  assert.notEqual(noScene.public.response.kind, "point-plot");
  assert.equal(noScene.variant?.axes?.task, undefined);
});
