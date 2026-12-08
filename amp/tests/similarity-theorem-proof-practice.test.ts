import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import test from "node:test";
import katex from "katex";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { clientCanDraw, generatedProblemSchema } from "../src/math/contracts";
import { generateProblem, gradeAnswer, templates } from "../src/math/engine";
import { similarityProofGenerate } from "../src/math/similarity-proof-practice";
import { similarityTheoremProofCases as generate } from "../src/math/similarity-theorem-proof-practice";
import type { StructuredWorkResponse } from "../src/math/structured-work";
import { similarityTheoremProofContent } from "../src/content/similarity-theorem-proof-lessons";
import { PrintExerciseBody } from "../src/content/print-exercise";
import { publicationProblems } from "../src/content/publications";
import { fixedHint, unnamedGivens, thin } from "./fixtures/hint-rules";

const id = "similarity-theorem-proof";
const configs = ["side-splitter", "converse", "pythagorean"] as const;
const modes = ["build", "fill", "order"] as const;
const problems = configs.flatMap((config) =>
  modes.flatMap((mode) =>
    Array.from(
      { length: 200 },
      (_, i) => generate(`theorem-${i}`, { config, mode }).problem,
    ),
  ),
);

test("similarity theorem proof hints name their givens and methods teach the full task", () => {
  assert.equal(fixedHint(id), false);
  assert.equal(unnamedGivens(id), false);
  assert.equal(thin(id), false);
});

test("similarity theorem proofs: 200 seeds per task and mode have valid unique banks and exact grading", () => {
  const goalSlots = new Map<string, Set<string>>();
  const reasonSlots = new Map<string, Set<string>>();
  const names = new Map<string, Set<string>>();
  for (const p of problems) {
    generatedProblemSchema.parse(p);
    const r = p.public.response as StructuredWorkResponse;
    assert.equal(r.rows.length, 6);
    assert.equal(gradeAnswer(p, p.answer), true);
    assert.equal(p.public.templateVersion, 1);
    assert.equal(p.public.skillId, "similarity-theorems");
    // Every formula the learner reads must typeset (e.g. "\cdot AD", never
    // "\cdotAD", which KaTeX reads as one unknown command).
    for (const text of [
      p.public.prompt,
      ...p.explanation,
      ...r.banks.flatMap((b) => b.options.map((o) => o.label)),
    ])
      for (const m of text.matchAll(/\$([^$]+)\$/g))
        katex.renderToString(m[1]!, { throwOnError: true });
    for (const bank of r.banks) {
      assert.equal(bank.options.length, 9);
      assert.equal(new Set(bank.options.map((o) => o.id)).size, 9);
      assert.equal(new Set(bank.options.map((o) => o.label)).size, 9);
    }
    assert.ok(p.workGrading?.mode === "proof");
    assert.equal(Object.keys(p.workGrading.claims).length, 6);
    const config = p.variant!.axes!.config!;
    if (!goalSlots.has(config)) {
      goalSlots.set(config, new Set());
      reasonSlots.set(config, new Set());
      names.set(config, new Set());
    }
    goalSlots.get(config)!.add(p.workGrading.goal);
    if (r.mode === "build") {
      const key = JSON.parse(p.answer) as string[][];
      reasonSlots.get(config)!.add(key[5]![1]!);
      // With the other five lines fixed, exactly one option fits each field.
      // In particular, every false statement and every unsupported reason fails.
      for (let row = 0; row < 6; row++)
        for (const field of [0, 1]) {
          let accepted = 0;
          for (const option of r.banks[field]!.options) {
            const changed = key.map((line) => [...line]);
            changed[row]![field] = option.id;
            if (gradeAnswer(p, JSON.stringify(changed))) accepted++;
          }
          assert.equal(
            accepted,
            1,
            `${config} ${p.public.seed} row ${row} field ${field}`,
          );
        }
      assert.equal(
        gradeAnswer(p, JSON.stringify(key.slice(0, 4))),
        false,
        "intermediate result is not the goal",
      );
    } else if (r.mode === "fill") {
      assert.equal(
        r.rows.filter((row) => row.fields[1]!.given === undefined).length,
        3,
      );
    } else {
      assert.equal(
        gradeAnswer(p, JSON.stringify(r.rows.map((row) => row.id))),
        false,
        "shown order is not already a proof",
      );
    }
    assert.ok(p.public.figure?.kind === "scene");
    for (const e of p.public.figure.scene.elements)
      if (e.type === "text") names.get(config)!.add(e.text);
    const publicJson = JSON.stringify(p.public);
    for (const secret of [
      "workGrading",
      "claims",
      "answer",
      "hint",
      "explanation",
    ])
      assert.ok(!publicJson.includes(`"${secret}":`));
  }
  for (const config of configs) {
    assert.equal(
      goalSlots.get(config)!.size,
      9,
      `${config}: goal varies over every statement slot`,
    );
    assert.equal(
      reasonSlots.get(config)!.size,
      9,
      `${config}: reason varies over every bank slot`,
    );
    assert.ok(names.get(config)!.size > 10, `${config}: diagram labels vary`);
  }
});

function permutations<T>(xs: T[]): T[][] {
  return xs.length === 0
    ? [[]]
    : xs.flatMap((x, i) =>
        permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [
          x,
          ...rest,
        ]),
      );
}

test("similarity theorem proofs accept every valid dependency order and reject circular reasons", () => {
  for (const config of configs) {
    const p = generate("alternate-orders", { config, mode: "build" }).problem;
    const key = JSON.parse(p.answer) as [string, string][];
    const accepted = permutations(key).filter((order) =>
      gradeAnswer(p, JSON.stringify(order)),
    );
    assert.equal(
      accepted.length,
      config === "side-splitter" ? 1 : config === "converse" ? 3 : 6,
    );
    const r = p.public.response as StructuredWorkResponse;
    if (config === "side-splitter") {
      const wrong = r.banks[0]!.options.find(
        (o) => o.label.includes("\\sim") && o.id !== key[2]![0],
      )!;
      const changed = key.map((line) => [...line]);
      changed[2]![0] = wrong.id;
      assert.equal(gradeAnswer(p, JSON.stringify(changed)), false);
    } else {
      const label =
        config === "converse"
          ? "Corresponding angles of parallel lines are congruent"
          : "Pythagorean theorem";
      const reason = r.banks[1]!.options.find((o) => o.label === label)!;
      const changed = key.map((line) => [...line]);
      changed[config === "converse" ? 4 : 5]![1] = reason.id;
      assert.equal(gradeAnswer(p, JSON.stringify(changed)), false);
    }
  }
});

test("similarity theorem proofs are reachable, deterministic and capability gated", () => {
  const template = templates.find((t) => t.id === id)!;
  assert.ok(template);
  assert.equal(
    clientCanDraw(template, {
      responseCapabilities: [],
      figureCapabilities: ["scenes-v1"],
    }),
    false,
  );
  assert.equal(
    clientCanDraw(template, {
      responseCapabilities: ["structured-work-v1"],
      figureCapabilities: [],
    }),
    false,
  );
  assert.equal(
    clientCanDraw(template, {
      responseCapabilities: ["structured-work-v1"],
      figureCapabilities: ["scenes-v1"],
    }),
    true,
  );
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const seed = `public-theorem-${i}`;
    const p = generateProblem(id, seed);
    assert.deepEqual(generateProblem(id, seed, 1), p);
    seen.add(`${p.variant!.axes!.config}:${p.variant!.axes!.mode}`);
  }
  assert.equal(seen.size, 9);
});

test("existing similarity proof output is byte-for-byte unchanged", () => {
  // Captured from the unmodified generator at 53fdc6e1e, including teaching text.
  const old = Array.from({ length: 256 }, (_, i) =>
    similarityProofGenerate("similarity-proof-aa", `theorem-replay-${i}`),
  );
  assert.equal(
    createHash("sha256").update(JSON.stringify(old)).digest("hex"),
    "17d15cef4e1dae6b77da81037c296de0fb208518f996333bdc682b0aa431dfb4",
  );
});

test("similarity theorem proof worksheet and all proof modes use the existing print surface", () => {
  const worksheet = publicationProblems(
    similarityTheoremProofContent.lessons[0]!,
  );
  assert.equal(worksheet.length, 12);
  assert.equal(new Set(worksheet.map((p) => p.variant!.axes!.config)).size, 3);
  assert.equal(new Set(worksheet.map((p) => p.variant!.axes!.mode)).size, 3);
  for (const config of configs)
    for (const mode of modes) {
      const problem = generate("print-theorem", { config, mode }).problem;
      const html = renderToStaticMarkup(
        createElement(PrintExerciseBody, {
          number: 1,
          problem,
          solutions: false,
        }),
      );
      assert.ok(html.includes("print-work"));
      assert.ok(!html.includes("katex-error"));
    }
});

test("independent geometry and algebra oracle checks all 1,800 proofs and detects mutations", () => {
  const result = spawnSync(
    "python3",
    [
      "-c",
      String.raw`
import copy, json, runpy, sys
sys.path.insert(0, 'scripts')
import similarity_theorem_proof_math_oracle as oracle
central = runpy.run_path('scripts/independent-math-review.py')
oracle.self_test()
problems = json.load(sys.stdin)
assert central['FAMILY_ORACLE_FOR']['similarity-theorem-proof'].review_problem.__module__ == oracle.__name__
for p in problems:
    assert central['FAMILY_ORACLE_FOR'][p['public']['templateId']].review_problem(p) == p['answer']
    assert central['solve'](p['public']).startswith('provable:')

def rejects(p):
    try:
        oracle.review_problem(p)
    except (ValueError, AssertionError, KeyError):
        return
    raise AssertionError('Oracle accepted a corrupt proof')

for config in ('side-splitter', 'converse', 'pythagorean'):
    p = next(p for p in problems if p['variant']['axes'] == {'config': config, 'mode': 'build'})
    no_goal = copy.deepcopy(p)
    del no_goal['workGrading']['claims'][no_goal['workGrading']['goal']]
    rejects(no_goal)
    premature = copy.deepcopy(p)
    for reason in premature['workGrading']['claims'][premature['workGrading']['goal']]:
        premature['workGrading']['claims'][premature['workGrading']['goal']][reason] = [[]]
    rejects(premature)
    false_claim = copy.deepcopy(p)
    claims = false_claim['workGrading']['claims']
    wrong = next(o['id'] for o in false_claim['public']['response']['banks'][0]['options'] if o['id'] not in claims)
    claims[wrong] = copy.deepcopy(claims[false_claim['workGrading']['goal']])
    rejects(false_claim)
    reversed_key = copy.deepcopy(p)
    reversed_key['answer'] = json.dumps(list(reversed(json.loads(p['answer']))))
    rejects(reversed_key)
    wrong_point = copy.deepcopy(p)
    point = next(e for e in wrong_point['public']['figure']['scene']['elements'] if e['id'] == 'nD')
    point['at'][0] += 0.2
    rejects(wrong_point)
    wrong_explanation = copy.deepcopy(p)
    line = next(i for i, text in enumerate(wrong_explanation['explanation']) if text.startswith('1. '))
    wrong_explanation['explanation'][line] = wrong_explanation['explanation'][line].split(' — ')[0] + ' — Pythagorean theorem.'
    rejects(wrong_explanation)
print('Reviewed 1800 proofs and rejected 18 corrupt proofs')
`,
    ],
    {
      input: JSON.stringify(problems),
      encoding: "utf8",
      timeout: 120_000,
      maxBuffer: 1024 * 1024,
    },
  );
  assert.equal(result.status, 0, result.stderr || String(result.error));
  assert.match(
    result.stdout,
    /Reviewed 1800 proofs and rejected 18 corrupt proofs/,
  );
});
