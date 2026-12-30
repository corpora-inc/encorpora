import { test } from "node:test";
import assert from "node:assert/strict";
import { skills } from "../src/curriculum/catalog";
import { lessons } from "../src/content/lessons";
import { estimateFrontier, initialLevel } from "../src/learning/frontier";
import { generatedProblemSchema } from "../src/math/contracts";
import { generateProblem, templates } from "../src/math/engine";
import type { SkillEvidence } from "../src/server/evidence";
import { templateRole } from "../src/learning/placement";
import { challengePool } from "../src/workbook/challenge-pool";
import { workbookResultsUrl } from "../src/workbook/links";
import { strandEstimate } from "../src/learning/frontier";
import { templateGrade } from "../src/server/mixed-practice";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  CHALLENGE_WINDOW,
  composeWorkbook,
  printable,
  SKILL_PRACTICE_MAX,
  specChoices,
  WORKBOOK_SKILLS_MAX,
  WORKBOOK_VERSION,
  workbookCode,
  workbookMinutes,
  workbookProblems,
  workbookSections,
  type WorkbookChoices,
  type WorkbookMinutes,
  type WorkbookSpec,
} from "../src/workbook/compose";
import {
  cardTrimRanks,
  cardWords,
  sectionCopy,
  sentences,
  workbookHtml,
} from "../src/workbook/render";
import { sampleLearners, simulateLearner } from "../src/workbook/synthetic";
import { workbookChoicesSchema } from "../src/workbook/contracts";
import { computeWorkbook } from "../src/workbook/compute";
import { typeLesson } from "../src/workbook/type-lesson";
import { problemLesson } from "../src/content/problem-lessons";
import { examplePartsTexts } from "../src/content/example-parts";
import { PrintMathProse, PrintMathText } from "../src/content/PrintMathText";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { printableSkills } from "../src/workbook/routes";

const now = Date.parse("2026-10-31T13:00:00Z");
const skillTitle = (id: string) => skills.find((s) => s.id === id)?.title ?? id;
const learners = new Map(
  sampleLearners
    .filter((l) =>
      ["new-kindergartner", "third-grade", "algebra-two"].includes(l.id),
    )
    .map((l) => [l.id, { learner: l, ...simulateLearner(l, now) }]),
);
const compose = (
  id: string,
  extra: {
    number?: number;
    minutes?: WorkbookMinutes;
    history?: WorkbookSpec[];
    choices?: Partial<WorkbookChoices>;
    focusSkill?: string;
    focusTemplate?: string;
  } = {},
) => {
  const { frontier, evidence, attempts } = learners.get(id)!;
  return composeWorkbook({
    templates,
    skills,
    lessons,
    frontier,
    evidence,
    recentTemplateIds: attempts.slice(-12).map((a) => a.templateId),
    date: "2026-10-31",
    learnerKey: id,
    now,
    ...extra,
  });
};
const items = (spec: WorkbookSpec) => spec.sections.flatMap((s) => s.items);

test("the same learner, date and number print the same workbook; another number is new", () => {
  const a = compose("third-grade");
  assert.deepEqual(compose("third-grade"), a);
  assert.equal(workbookCode(compose("third-grade")), workbookCode(a));
  const b = compose("third-grade", { number: 2 });
  assert.notDeepEqual(
    items(b).map((i) => i.seed),
    items(a).map((i) => i.seed),
  );
  assert.notEqual(workbookCode(b), workbookCode(a));
  // Storage (JSONB) reorders object keys; the printed code must not change.
  const reorder = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(reorder)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .reverse()
              .map(([k, v]) => [k, reorder(v)]),
          )
        : value;
  assert.equal(workbookCode(reorder(a) as WorkbookSpec), workbookCode(a));
});

test("every workbook has the full structure at every level and length", () => {
  for (const id of learners.keys())
    for (const minutes of [30, 45, 60] as const) {
      const spec = compose(id, { minutes });
      assert.deepEqual(
        spec.sections.map((s) => s.kind),
        ["warm-up", "lesson", "practice", "review", "challenge"],
        `${id} ${minutes}`,
      );
      const lesson = spec.sections.find((s) => s.kind === "lesson")!;
      const taught = lessons.find((l) => l.id === lesson.lessonId)!;
      assert.ok(taught, `${id}: lesson ${lesson.lessonId}`);
      assert.ok(
        lesson.items.every((i) => taught.templateIds.includes(i.templateId)),
        `${id}: guided problems come from the lesson`,
      );
      assert.equal(spec.sections.at(-1)!.items.length, 1);
      const total = workbookMinutes(spec);
      assert.ok(
        total >= minutes - 6 && total <= minutes,
        `${id} ${minutes}: ${total} minutes`,
      );
    }
});

test("a workbook's estimate never exceeds its length, and practice is never empty", () => {
  // Many numbers at every length: high school problems run long, and once
  // a 60-minute geometry workbook estimated 68 minutes.
  for (const id of learners.keys())
    for (const minutes of [30, 45, 60] as const)
      for (let number = 1; number <= 12; number++) {
        const spec = compose(id, { minutes, number });
        const total = workbookMinutes(spec);
        assert.ok(total <= minutes, `${id} ${minutes} #${number}: ${total}`);
        assert.ok(
          total >= minutes - 10,
          `${id} ${minutes} #${number}: ${total}`,
        );
        assert.ok(
          spec.sections.some((s) => s.kind === "practice" && s.items.length),
          `${id} ${minutes} #${number}: practice`,
        );
        const challenge = spec.sections.find((s) => s.kind === "challenge")!;
        assert.ok(
          challenge.items[0]!.minutes <= minutes / 5,
          `${id} ${minutes} #${number}: challenge ${challenge.items[0]!.minutes} min`,
        );
      }
});

test("only lesson problems share a template; every problem is valid", () => {
  for (const id of learners.keys()) {
    const spec = compose(id);
    const outside = spec.sections
      .filter((s) => s.kind !== "lesson")
      .flatMap((s) => s.items.map((i) => i.templateId));
    assert.equal(new Set(outside).size, outside.length, id);
    for (const item of items(spec))
      generatedProblemSchema.parse(generateProblem(item.templateId, item.seed));
  }
});

test("sections climb from warm-up through practice to the challenge", () => {
  for (const id of ["third-grade", "algebra-two"]) {
    const spec = compose(id);
    const mean = (kind: string) => {
      const list = spec.sections.find((s) => s.kind === kind)!.items;
      return list.reduce((sum, i) => sum + i.grade, 0) / list.length;
    };
    const warm = mean("warm-up");
    const practice = mean("practice");
    const challenge = mean("challenge");
    const levels = `${id}: warm-up ${warm}, practice ${practice}, challenge ${challenge}`;
    assert.ok(warm < practice + 0.25, levels);
    assert.ok(practice < challenge, levels);
  }
});

test("a new learner with no answers still gets a complete workbook", () => {
  const frontier = estimateFrontier({
    start: initialLevel({ birthYear: 2016, now }),
    observations: [],
    gradeOf: () => undefined,
    strandOf: (id) => id,
    guessOf: () => 0,
    now,
  });
  const spec = composeWorkbook({
    templates,
    skills,
    lessons,
    frontier,
    evidence: [],
    date: "2026-10-31",
    learnerKey: "new",
    now,
  });
  assert.equal(spec.sections.length, 5);
  assert.ok(items(spec).length >= 12);
});

test("review brings back skills whose spaced review is due", () => {
  const { frontier } = learners.get("third-grade")!;
  const due = templates.find((t) => t.id === "add-within-20")!;
  const evidence: SkillEvidence[] = [
    {
      version: 1,
      skillId: due.skillId,
      attempts: 6,
      independentCorrect: 6,
      recentIndependentCorrect: 5,
      status: "review-ready",
      lastPracticedAt: "2026-10-01T12:00:00Z",
      recentOutcomes: [],
      latestIndependent: null,
      creditedRetrievals: 3,
      creditedAtMs: Date.parse("2026-10-01T12:00:00Z"),
      reviewDueAt: Date.parse("2026-10-08T12:00:00Z"),
    },
  ];
  const spec = composeWorkbook({
    templates,
    skills,
    lessons,
    frontier,
    evidence,
    date: "2026-10-31",
    learnerKey: "review",
    now,
  });
  const review = spec.sections.find((s) => s.kind === "review")!;
  assert.ok(
    review.items.some((i) => i.skillId === due.skillId),
    JSON.stringify(review.items.map((i) => i.skillId)),
  );
});

test("the printed workbook numbers every problem and keeps the key after them", () => {
  const spec = compose("third-grade");
  const html = workbookHtml(spec, { lessons, skillTitle });
  const count = items(spec).length;
  const lastItem = html.lastIndexOf('class="exercise wb-item');
  const key = html.indexOf('data-flow="key"');
  assert.ok(key > lastItem, "answer key follows every student problem");
  assert.equal(
    (html.match(/class="wb-key-item /g) ?? []).length,
    count,
    "one key entry per problem",
  );
  assert.ok(html.includes(workbookCode(spec)));
  for (let n = 1; n <= count; n++)
    assert.ok(
      html.includes(
        `<h2><span class="wb-num" aria-label="Problem ${n}">${n}</span>`,
      ),
      `problem ${n}`,
    );
});

test("no workbook prints the same problem twice", () => {
  for (const id of learners.keys())
    for (const date of ["2026-11-01", "2026-11-19", "2026-12-02"]) {
      const { frontier, evidence } = learners.get(id)!;
      const spec = composeWorkbook({
        templates,
        skills,
        lessons,
        frontier,
        evidence,
        date,
        minutes: 60,
        learnerKey: id,
        now,
      });
      const keys = items(spec).map((i) => {
        const p = generateProblem(i.templateId, i.seed);
        return `${p.public.prompt}|${p.answer}`;
      });
      assert.equal(new Set(keys).size, keys.length, `${id} ${date}`);
    }
});

test("invalid requests are rejected", () => {
  assert.throws(() => compose("third-grade", { minutes: 20 as never }));
  assert.throws(() => compose("third-grade", { number: 0 }));
});

test("the results page links to the learner's results with a QR code", () => {
  assert.equal(
    workbookResultsUrl({
      baseUrl: "https://amp.corpora.inc/",
      learnerId: "learner 1",
      workbookId: "wb/2",
    }),
    "https://amp.corpora.inc/learners/learner%201/workbooks/wb%2F2/results",
  );
  assert.throws(() =>
    workbookResultsUrl({
      baseUrl: "http://example.com",
      learnerId: "a",
      workbookId: "b",
    }),
  );
  const spec = compose("third-grade");
  const plain = workbookHtml(spec, { lessons, skillTitle });
  assert.ok(!plain.includes('class="wb-qr"'), "no link, no code");
  const linked = workbookHtml(spec, {
    lessons,
    skillTitle,
    results: {
      baseUrl: "https://amp.corpora.inc",
      learnerId: "l1",
      workbookId: "w1",
    },
  });
  assert.ok(linked.includes('class="wb-qr"'));
  assert.ok(linked.includes(workbookCode(spec)));
});

test("a teacher's marking link takes the place of the parent's", () => {
  const spec = compose("third-grade");
  const parent = workbookHtml(spec, {
    lessons,
    skillTitle,
    results: {
      baseUrl: "https://amp.corpora.inc",
      learnerId: "l1",
      workbookId: "w1",
    },
  });
  const teacher = workbookHtml(spec, {
    lessons,
    skillTitle,
    results: {
      baseUrl: "https://amp.corpora.inc",
      learnerId: "l1",
      workbookId: "w1",
    },
    resultsUrl: "https://amp.corpora.inc/school/o/classes/c/workbooks/d",
  });
  assert.ok(teacher.includes('class="wb-qr"'));
  assert.notEqual(teacher, parent);
});

test("a focus skill leans a workbook on it, and an unusable one changes nothing", () => {
  const plain = compose("third-grade");
  assert.deepEqual(
    compose("third-grade", { focusSkill: "no-such-skill" }),
    plain,
  );
  const skill = plain.sections.find((s) => s.kind === "practice")!.items[0]!
    .skillId;
  const focused = compose("third-grade", { focusSkill: skill });
  assert.equal(focused.focusSkill, skill);
  const practice = focused.sections.find((s) => s.kind === "practice")!.items;
  assert.ok(practice.filter((item) => item.skillId === skill).length >= 2);
  assert.notEqual(workbookCode(focused), workbookCode(plain));
});

test("a group sheet teaches everyone the same idea: its skill's main lesson", () => {
  const ideas = [...learners.keys()].flatMap((id) =>
    [1, 2].map(
      (number) =>
        compose(id, { focusSkill: "decimal-algorithms", number }).sections.find(
          (section) => section.kind === "lesson",
        )!.lessonId,
    ),
  );
  assert.deepEqual([...new Set(ideas)], ["multidigit-decimal-operations"]);
});

test("a group sheet teaches the lesson Today names, on every copy", () => {
  // The second has no lesson in the publications: its own is the only one.
  for (const [focusSkill, focusTemplate, title] of [
    [
      "decimal-algorithms",
      "staar-decimal-operations",
      "Decimal operations in money and measurement stories",
    ],
    ["fraction-addition", "fraction-distance-gap", "Measure a fractional gap"],
  ] as const)
    for (const id of learners.keys()) {
      const spec = compose(id, { focusSkill, focusTemplate });
      const taught = workbookSections(spec).find((s) => s.kind === "lesson")!;
      assert.equal(taught.lessonTemplateId, focusTemplate);
      assert.ok(taught.items.every((i) => i.templateId === focusTemplate));
      assert.equal(spec.focusTemplate, focusTemplate);
      const { html } = computeWorkbook;
      assert.ok(html({ spec }).includes(`${title}</h3>`), title);
    }
  // A problem type of another skill is not this group's lesson.
  assert.deepEqual(
    compose("third-grade", {
      focusSkill: "decimal-algorithms",
      focusTemplate: "fraction-distance-gap",
    }),
    compose("third-grade", { focusSkill: "decimal-algorithms" }),
  );
});

test("a multi-part type's printed lesson keeps its sentence, blanks and options", () => {
  // Every printable type whose lesson has parts: a sentence with blanks, a
  // table to classify, labeled slots, cards to place.
  const multipart = templates
    .filter(printable)
    .map((t) => ({ t, parts: problemLesson(t.id, "library").example.parts }))
    .filter(({ parts }) => parts);
  assert.ok(multipart.length > 100);
  for (const { t, parts } of multipart)
    assert.deepEqual(typeLesson(t.id).workedExample.parts, parts, t.id);
  const printed = (text: string) =>
    renderToStaticMarkup(
      createElement(
        PrintMathProse.Provider,
        { value: true },
        createElement(PrintMathText, { text }),
      ),
    );
  for (const id of [
    "inline-linear-features", // a sentence, each blank its own options
    "proportional-match-table", // a table, one set of options
    "booth-equation-slots", // an equation filled from cards
    "label-expression-parts", // labeled slots
  ]) {
    const { t, parts } = multipart.find((m) => m.t.id === id)!;
    const spec = compose("third-grade", {
      focusSkill: t.skillId,
      focusTemplate: id,
    });
    const html = computeWorkbook.html({ spec });
    // The card, and the whole example the answer key prints when the card
    // had to leave some of it out.
    for (const [where, from, to] of [
      [
        "card",
        'class="wb-example wb-example--parts"',
        'class="wb-example-steps"',
      ],
      ["key", 'class="wb-key-example', 'class="wb-key-steps"'],
    ] as const) {
      const start = html.indexOf(from);
      // A blank's label prints with a capital.
      const shown = html.slice(start, html.indexOf(to, start)).toLowerCase();
      for (const text of examplePartsTexts(parts))
        for (const line of text.split("\n").filter((l) => l.trim()))
          assert.ok(
            shown.includes(printed(line).toLowerCase()),
            `${id} ${where}: ${line}`,
          );
      parts!.blanks.forEach((_, i) =>
        assert.ok(shown.includes(`(${i + 1})`), `${id} ${where}: blank ${i}`),
      );
    }
  }
});

test("a multi-part question printed about a picture keeps that picture on its card", () => {
  // Its lesson on screen plays the finished plot; the question is to read the
  // rulers.
  const { figure } = typeLesson("measure-fraction-plot").workedExample;
  assert.ok(
    figure?.kind === "scene" &&
      figure.scene.elements.some((element) => element.type === "ruler"),
  );
  const html = computeWorkbook.html({
    spec: compose("third-grade", {
      focusSkill: "fraction-line-plots",
      focusTemplate: "measure-fraction-plot",
    }),
  });
  // Nothing marks it as content the card may leave out.
  assert.ok(html.includes('<div class="wb-example-figure">'));
});

/** What a server from before `lessonTemplateId` prints for a stored workbook:
 * its sections, their problems by number and the lesson card, as `workbookHtml`
 * on main read them on December 28, 2026. Old and new servers run side by
 * side during a release, over the same stored workbooks. */
const olderReader = (spec: WorkbookSpec) => {
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  const lessonSection = spec.sections.find((s) => s.kind === "lesson");
  const lesson = lessonSection?.lessonId
    ? lessonById.get(lessonSection.lessonId)
    : undefined;
  let n = 0;
  return spec.sections.map((section) => ({
    kind: section.kind,
    heading: sectionCopy[section.kind],
    card: section.kind === "lesson" ? (lesson ?? null) : undefined,
    problems: section.items.map((item) => ({ n: ++n, seed: item.seed })),
  }));
};

test("a group sheet saved by this server prints whole on the one before it", () => {
  const authored = new Set(lessons.flatMap((l) => l.templateIds));
  for (const [focusSkill, focusTemplate] of [
    ["decimal-algorithms", "staar-decimal-operations"],
    ["fraction-addition", "fraction-distance-gap"],
    ["linear-models", "inline-linear-features"],
  ] as const)
    for (const id of learners.keys()) {
      // As it is stored, and read back.
      const spec: WorkbookSpec = JSON.parse(
        JSON.stringify(compose(id, { focusSkill, focusTemplate })),
      );
      const older = olderReader(spec);
      // "Read the card, then try these." never stands over no card.
      for (const { kind, card } of older)
        if (kind === "lesson")
          assert.ok(card?.templateIds.includes(focusTemplate), focusTemplate);
      assert.equal(
        older.some((s) => s.kind === "lesson"),
        authored.has(focusTemplate),
      );
      // No kind twice: it finds a section's minutes by its kind.
      assert.equal(new Set(older.map((s) => s.kind)).size, older.length);
      // This server teaches the type's own lesson from the same record, and
      // a problem has one number on both: results are entered by number.
      const now = workbookSections(spec);
      const taught = now.find((s) => s.kind === "lesson")!;
      assert.equal(taught.lessonTemplateId, focusTemplate);
      assert.ok(taught.items.every((i) => i.templateId === focusTemplate));
      assert.deepEqual(
        now.flatMap((s) => s.items.map((i) => i.seed)),
        older.flatMap((s) => s.problems.map((p) => p.seed)),
      );
      assert.ok(
        computeWorkbook
          .html({ spec })
          .includes(`${typeLesson(focusTemplate).title}</h3>`),
      );
    }
});

test("the challenge comes from the curated pool, which is printable", () => {
  for (const id of challengePool) {
    const t = templates.find((x) => x.id === id);
    assert.ok(t, `${id} exists`);
    assert.ok(printable(t), `${id} prints`);
    assert.equal(templateRole(id), "assessment", id);
  }
  for (const id of learners.keys())
    for (const date of ["2026-11-01", "2026-11-02", "2026-11-03"]) {
      const { frontier, evidence } = learners.get(id)!;
      const spec = composeWorkbook({
        templates,
        skills,
        lessons,
        frontier,
        evidence,
        date,
        learnerKey: id,
        now,
      });
      const challenge = spec.sections.at(-1)!;
      assert.equal(challenge.kind, "challenge");
      assert.ok(
        challengePool.has(challenge.items[0]!.templateId),
        `${id} ${date}: ${challenge.items[0]!.templateId}`,
      );
    }
});

test("workbook vocabulary distinguishes scores, votes and shares from unrelated meanings", () => {
  for (const [template, unwanted] of [
    ["dm-ballot-score", "point"],
    ["dm-equal-cut", "point"],
    ["dm-share-envy", "proportional-relationship"],
    ["fd-pivotal", "weight"],
    ["fd-runoff-change", "withdrawal"],
    ["fd-supply-cost", "supply"],
  ] as const) {
    const lesson = lessons.find((l) => l.templateIds.includes(template))!;
    const ids = cardWords(lesson).map((entry) => entry.id);
    assert.ok(!ids.includes(unwanted), template);
    if (template === "dm-share-envy")
      assert.ok(ids.includes("proportional-share"));
  }
});

test("the lesson card defines up to six glossary words its own text uses", () => {
  let carded = 0;
  for (const lesson of lessons) {
    const words = cardWords(lesson);
    assert.ok(words.length <= 6, lesson.id);
    assert.equal(new Set(words.map((w) => w.id)).size, words.length);
    for (const w of words)
      assert.ok(w.plain.length > 0, `${lesson.id} ${w.id}`);
    if (words.length) carded++;
  }
  assert.ok(carded > lessons.length / 2, `${carded} cards have words to know`);
  const interest = lessons.find((l) => l.id === "simple-interest-blanks")!;
  assert.ok(cardWords(interest).some((w) => w.term === "principal"));
  const spec = compose("algebra-two");
  const lessonId = spec.sections.find((s) => s.kind === "lesson")!.lessonId!;
  const html = workbookHtml(spec, { lessons, skillTitle });
  const words = cardWords(lessons.find((l) => l.id === lessonId)!);
  if (words.length) {
    assert.ok(html.includes("Words to know"));
    for (const w of words)
      assert.ok(html.includes(`<dt>${w.term}</dt>`), w.term);
  }
});

test("the challenge sits 0.5 to 1.3 grades above the learner wherever the catalog allows", () => {
  const nodes = new Map(skills.map((s) => [s.id, s]));
  const [lo, hi] = CHALLENGE_WINDOW;
  // The shared learners plus the top of the catalog, where the window can
  // run past the last template.
  const precalculus = sampleLearners.find((l) => l.id === "precalculus")!;
  const all = new Map(learners);
  all.set("precalculus", {
    learner: precalculus,
    ...simulateLearner(precalculus, now),
  });
  for (const id of all.keys()) {
    const { frontier, evidence } = all.get(id)!;
    const offset = (t: (typeof templates)[number]) =>
      templateGrade(t, nodes) -
      strandEstimate(frontier, nodes.get(t.skillId)?.strand ?? t.skillId).level;
    const reachable = templates.some(
      (t) =>
        nodes.has(t.skillId) &&
        printable(t) &&
        templateRole(t.id) === "assessment" &&
        offset(t) >= lo &&
        offset(t) <= hi,
    );
    for (const date of [
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
    ]) {
      const day = composeWorkbook({
        templates,
        skills,
        lessons,
        frontier,
        evidence,
        date,
        learnerKey: id,
        now,
      });
      {
        const item = day.sections.at(-1)!.items[0]!;
        const t = templates.find((x) => x.id === item.templateId)!;
        const off = offset(t);
        if (reachable) {
          assert.ok(
            off >= lo - 1e-9 && off <= hi + 1e-9,
            `${id} ${date}: offset ${off.toFixed(2)}`,
          );
          assert.ok(
            item.grade <= frontier.overall.level + hi + 1e-9 ||
              !templates.some(
                (x) =>
                  nodes.has(x.skillId) &&
                  printable(x) &&
                  templateRole(x.id) === "assessment" &&
                  offset(x) >= lo &&
                  offset(x) <= hi &&
                  templateGrade(x, nodes) <= frontier.overall.level + hi,
              ),
            `${id} ${date}: grade ${item.grade} above overall ${frontier.overall.level.toFixed(2)} + ${hi}`,
          );
        } else assert.ok(off < lo, `${id}: top of the catalog`);
      }
    }
  }
});

test("a long lesson card gives up content in one fixed order", () => {
  assert.deepEqual(
    sentences("Add the tens. Then add $3.5 + 1.2$ ones. Is it 4.7? Yes."),
    ["Add the tens.", "Then add $3.5 + 1.2$ ones.", "Is it 4.7?", "Yes."],
  );
  assert.deepEqual(sentences("No full stop inside $x. Y$ math"), [
    "No full stop inside $x. Y$ math",
  ]);
  assert.deepEqual(sentences("Mr. Lee has 3 pens. See Fig. 2 now."), [
    "Mr. Lee has 3 pens.",
    "See Fig. 2 now.",
  ]);
  assert.deepEqual(sentences("Use \\(x. Y\\) here. Then stop."), [
    "Use \\(x. Y\\) here.",
    "Then stop.",
  ]);
  // Prose between two prices is not math: it still splits.
  assert.deepEqual(sentences("A pen is $3. A book costs $5."), [
    "A pen is $3.",
    "A book costs $5.",
  ]);
  for (const lesson of lessons)
    for (const section of lesson.sections)
      for (const p of section.paragraphs)
        assert.equal(sentences(p).join(" "), p.trim(), lesson.id);
  const r = cardTrimRanks({
    paragraphs: 3,
    sentences: 3,
    pitfall: true,
    visual: true,
    words: 2,
    steps: 4,
    figure: true,
  });
  // Extra paragraphs (last first), pitfall, later sentences (last first),
  // diagram, words (last first), later steps (last first), figure.
  assert.deepEqual(r.paragraphs, [undefined, 2, 1]);
  assert.equal(r.pitfall, 3);
  assert.deepEqual(r.sentences, [undefined, 5, 4]);
  assert.equal(r.visual, 6);
  assert.deepEqual(r.words, [8, 7]);
  assert.deepEqual(r.steps, [undefined, 11, 10, 9]);
  assert.equal(r.figure, 12);
  // The first paragraph's first sentence and the first step always stay.
  const bare = cardTrimRanks({
    paragraphs: 1,
    sentences: 1,
    pitfall: false,
    visual: false,
    words: 0,
    steps: 1,
    figure: false,
  });
  assert.deepEqual(bare.paragraphs, [undefined]);
  assert.deepEqual(bare.steps, [undefined]);
});

test("the answer key carries the whole worked example, shown only when the card trims steps", () => {
  const learner = sampleLearners.find((l) => l.id === "third-grade")!;
  const { frontier, evidence, attempts } = simulateLearner(learner, now);
  const spec = composeWorkbook({
    templates,
    skills,
    lessons,
    frontier,
    evidence,
    recentTemplateIds: attempts.slice(-12).map((a) => a.templateId),
    date: "2026-10-31",
    learnerKey: learner.id,
    now,
  });
  const lessonId = spec.sections.find((s) => s.kind === "lesson")?.lessonId;
  assert.ok(lessonId, "the sample has a lesson");
  const html = workbookHtml(spec, { lessons, skillTitle: (s) => s });
  assert.match(html, /data-key-example="" hidden/);
  assert.match(html, /data-steps-more="" hidden/);
  assert.match(html, /The rest of the steps are in the answer key\./);
});

test("fractions in workbook prose print text-style; standalone mathematics and other publications stay display-style", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { PrintMathProse, PrintMathText } =
    await import("../src/content/PrintMathText");
  const render = (text: string, prose: boolean) =>
    renderToStaticMarkup(
      createElement(
        PrintMathProse.Provider,
        { value: prose },
        createElement(PrintMathText, { text }),
      ),
    );
  const sentence = "Shade \\(\\frac{3}{4}\\) of the strip.";
  assert.match(render(sentence, true), /print-math--prose/);
  assert.match(render(sentence, true), /\\textstyle/);
  // A card or choice holding only the fraction keeps the large form.
  assert.doesNotMatch(render("\\(\\frac{3}{4}\\)", true), /print-math--prose/);
  assert.doesNotMatch(
    render("\\(\\frac{3}{4}\\) cup.", true),
    /print-math--prose/,
  );
  // Books and lesson printables are unchanged.
  assert.doesNotMatch(render(sentence, false), /print-math--prose/);
  assert.match(render(sentence, false), /\\displaystyle/);
});

test("a stored version 1 workbook reprints the same problems under the same code", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("./fixtures/workbook-v1-spec.json", import.meta.url),
      "utf8",
    ),
  ) as { code: string; problems: string; spec: WorkbookSpec };
  assert.equal(fixture.spec.version, 1);
  assert.equal(fixture.spec.choices, undefined);
  assert.equal(workbookCode(fixture.spec), fixture.code);
  const problems = createHash("sha256")
    .update(
      JSON.stringify(
        workbookProblems(fixture.spec).map((p) => [p.public, p.answer]),
      ),
    )
    .digest("hex");
  assert.equal(problems, fixture.problems);
  assert.deepEqual(specChoices(fixture.spec), {
    areas: [],
    lean: "level",
    lesson: true,
  });
  assert.match(
    workbookHtml(fixture.spec, { lessons, skillTitle, learnerName: "Ada Q" }),
    /Workbook for Ada</,
  );
});

/** Six rolls on one day, each composed after the ones before it. */
const rolls = (
  id: string,
  choices?: Partial<WorkbookChoices>,
  count = 6,
): WorkbookSpec[] => {
  const made: WorkbookSpec[] = [];
  for (let number = 1; number <= count; number++)
    made.push(compose(id, { number, history: [...made].reverse(), choices }));
  return made;
};
const templateSet = (spec: WorkbookSpec) =>
  new Set(spec.sections.flatMap((s) => s.items.map((i) => i.templateId)));
const jaccard = (a: Set<string>, b: Set<string>) =>
  [...a].filter((x) => b.has(x)).length / new Set([...a, ...b]).size;

test("every roll is a different workbook: little template overlap, a new lesson and new review", () => {
  const overlaps: number[] = [];
  for (const id of ["third-grade", "algebra-two"]) {
    const made = rolls(id);
    for (let i = 1; i < made.length; i++)
      overlaps.push(jaccard(templateSet(made[i - 1]!), templateSet(made[i]!)));
    const lessonIds = made.map(
      (s) => s.sections.find((x) => x.kind === "lesson")?.lessonId,
    );
    // Both learners have more than six lessons near their frontier.
    assert.equal(new Set(lessonIds).size, made.length, `${id}: ${lessonIds}`);
    const reviews = made.map((s) =>
      s.sections
        .find((x) => x.kind === "review")!
        .items.map((i) => i.skillId)
        .join(","),
    );
    assert.ok(new Set(reviews).size >= made.length - 1, `${id}: ${reviews}`);
  }
  const mean = overlaps.reduce((a, b) => a + b, 0) / overlaps.length;
  // Before history-aware selection the mean was 0.17.
  assert.ok(mean < 0.1, `mean consecutive overlap ${mean.toFixed(3)}`);
});

test("rolls stay at the learner's level for every lean", () => {
  const { frontier } = learners.get("third-grade")!;
  const nodes = new Map(skills.map((s) => [s.id, s]));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const offset = (templateId: string) => {
    const t = byId.get(templateId)!;
    return (
      templateGrade(t, nodes) -
      strandEstimate(frontier, nodes.get(t.skillId)!.strand).level
    );
  };
  const shift = { easier: -0.5, level: 0, stretch: 0.4 } as const;
  for (const lean of ["easier", "level", "stretch"] as const)
    for (const spec of rolls("third-grade", { lean }, 4)) {
      const section = (kind: string) =>
        spec.sections.find((s) => s.kind === kind)?.items ?? [];
      for (const i of section("practice")) {
        const o = offset(i.templateId);
        assert.ok(
          o >= -2 + shift[lean] - 1e-9 && o <= 0.8 + shift[lean] + 1e-9,
          `${lean} practice ${i.templateId} at ${o.toFixed(2)}`,
        );
      }
      for (const i of section("warm-up"))
        assert.ok(
          offset(i.templateId) <= 0.25 + 1e-9,
          `warm-up ${i.templateId}`,
        );
      const [challenge] = section("challenge");
      assert.ok(
        challenge!.grade <= frontier.overall.level + CHALLENGE_WINDOW[1] + 1e-9,
        `${lean} challenge ${challenge!.templateId}`,
      );
    }
});

test("choices change the workbook deterministically and are stored in the spec", () => {
  const plain = compose("third-grade", { number: 3 });
  assert.equal(plain.version, WORKBOOK_VERSION);
  assert.deepEqual(plain.choices, { areas: [], lean: "level", lesson: true });
  const choices: WorkbookChoices = {
    areas: ["geometry", "fractions"],
    lean: "stretch",
    lesson: false,
  };
  const mixed = compose("third-grade", { number: 3, choices });
  assert.deepEqual(compose("third-grade", { number: 3, choices }), mixed);
  assert.deepEqual(mixed.choices, {
    areas: ["fractions", "geometry"],
    lean: "stretch",
    lesson: false,
  });
  assert.notEqual(workbookCode(mixed), workbookCode(plain));
  const strand = new Map(skills.map((s) => [s.id, s.strand]));
  for (const i of items(mixed))
    assert.ok(
      ["fractions", "geometry"].includes(strand.get(i.skillId)!),
      i.skillId,
    );
  assert.ok(!mixed.sections.some((s) => s.kind === "lesson"));
  // A few areas still fill the time: practice shares out among them.
  const total = workbookMinutes(mixed);
  assert.ok(total <= 45 && total >= 35, `${total} minutes`);
  // Easier review, against the same workbook number: never less review
  // (more when the time allows; long problems can hit the 45-minute cap) and
  // never harder practice. A stretch practices higher.
  const same = compose("third-grade", { number: 4 });
  const easier = compose("third-grade", {
    number: 4,
    choices: { lean: "easier" },
  });
  assert.deepEqual(
    compose("third-grade", { number: 4, choices: { lean: "easier" } }),
    easier,
  );
  const stretch = compose("third-grade", {
    number: 4,
    choices: { lean: "stretch" },
  });
  const count = (spec: WorkbookSpec, kind: string) =>
    spec.sections.find((s) => s.kind === kind)?.items.length ?? 0;
  assert.ok(count(easier, "review") >= count(same, "review"));
  const meanGrade = (spec: WorkbookSpec) => {
    const list = spec.sections.find((s) => s.kind === "practice")!.items;
    return list.reduce((sum, i) => sum + i.grade, 0) / list.length;
  };
  assert.ok(meanGrade(easier) <= meanGrade(same));
  assert.ok(meanGrade(easier) < meanGrade(stretch));
});

const problemKeys = (spec: WorkbookSpec) =>
  workbookProblems(spec).map((p) => `${p.public.prompt}\u0000${p.answer}`);

test("a workbook held to one skill prints that skill alone, and fills its time", () => {
  const skill = "angle-measure";
  const choices = { skills: [skill] };
  const held = compose("third-grade", { minutes: 30, choices });
  assert.deepEqual(compose("third-grade", { minutes: 30, choices }), held);
  // What was used is what is stored: no areas, no lean.
  assert.deepEqual(held.choices, {
    areas: [],
    lean: "level",
    lesson: true,
    skills: [skill],
  });
  assert.deepEqual(specChoices(held).skills, [skill]);
  assert.ok(items(held).length >= 6, `${items(held).length} problems`);
  for (const item of items(held)) assert.equal(item.skillId, skill);
  // Today's idea (its lesson), then practice: nothing from anywhere else.
  assert.deepEqual(
    held.sections.map((s) => s.kind),
    ["lesson", "practice"],
  );
  const lesson = lessons.find((l) => l.id === held.sections[0]!.lessonId)!;
  assert.ok(
    lesson.templateIds.some(
      (id) => templates.find((t) => t.id === id)?.skillId === skill,
    ),
  );
  const total = workbookMinutes(held);
  assert.ok(total <= 30 && total >= 22, `${total} minutes`);
  // Never the same problem twice to fill the time.
  assert.equal(new Set(problemKeys(held)).size, items(held).length);
  // Problems only: practice alone.
  const problems = compose("third-grade", {
    minutes: 30,
    choices: { skills: [skill], lesson: false },
  });
  assert.deepEqual(
    problems.sections.map((s) => s.kind),
    ["practice"],
  );
  // A longer workbook is more of the same skill; another roll is new.
  const longer = compose("third-grade", { minutes: 60, choices });
  assert.ok(items(longer).length > items(held).length);
  assert.ok(items(longer).length <= SKILL_PRACTICE_MAX + 3);
  assert.notEqual(
    workbookCode(compose("third-grade", { minutes: 30, number: 2, choices })),
    workbookCode(held),
  );
  // The scope is the workbook's whole pool: areas and lean change nothing.
  assert.deepEqual(
    compose("third-grade", {
      minutes: 30,
      choices: { skills: [skill], areas: ["fractions"], lean: "stretch" },
    }),
    held,
  );
  // And it is not the unscoped workbook.
  assert.notEqual(
    workbookCode(held),
    workbookCode(compose("third-grade", { minutes: 30 })),
  );
});

test("a workbook held to a skill names it on its first page", () => {
  const html = (spec: WorkbookSpec) =>
    workbookHtml(spec, { lessons, skillTitle, learnerName: "Wren" });
  const held = html(
    compose("third-grade", {
      minutes: 30,
      choices: { skills: ["angle-measure"] },
    }),
  );
  const line = /<p class="wb-mast-skills"[^>]*>([^<]*)<\/p>/.exec(held);
  assert.equal(line?.[1], "Measuring angles");
  // In the masthead, between the title and the date.
  const at = (name: string) => held.indexOf(`class="${name}"`);
  assert.ok(at("wb-name-text") > 0);
  assert.ok(at("wb-name-text") < at("wb-mast-skills"));
  assert.ok(at("wb-mast-skills") < at("wb-mast-date"));
  const several = html(
    compose("third-grade", {
      choices: { skills: ["whole-division", "angle-measure"] },
    }),
  );
  assert.match(
    several,
    /wb-mast-skills"[^>]*>Measuring angles · Dividing by a one-digit number</,
  );
  // An ordinary workbook's first page is as it was.
  assert.ok(!html(compose("third-grade")).includes('class="wb-mast-skills"'));
});

test("a workbook held to a few skills shares its practice among them", () => {
  const scope = ["fraction-equivalence", "angle-measure", "whole-division"];
  const held = compose("third-grade", { choices: { skills: scope } });
  assert.deepEqual(held.choices?.skills, [...scope].sort());
  for (const item of items(held))
    assert.ok(scope.includes(item.skillId), item.skillId);
  const practice = held.sections.find((s) => s.kind === "practice")!.items;
  const count = (skill: string) =>
    practice.filter((item) => item.skillId === skill).length;
  for (const skill of scope) assert.ok(count(skill) >= 2, skill);
  const counts = scope.map(count);
  // Turns: no skill gets more than one problem over another, unless a
  // skill ran out of time for its (longer) problems.
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 3, `${counts}`);
  assert.ok(workbookMinutes(held) <= 45);
  assert.equal(new Set(problemKeys(held)).size, items(held).length);
  // One lesson, of one of the skills.
  const lesson = held.sections.filter((s) => s.kind === "lesson");
  assert.equal(lesson.length, 1);
  assert.ok(scope.includes(lesson[0]!.items[0]!.skillId));
  // The order the skills were asked in changes nothing.
  assert.deepEqual(
    compose("third-grade", { choices: { skills: [...scope].reverse() } }),
    held,
  );
});

test("a scope keeps only skills that print, and refuses when none does", () => {
  const unprintable = skills.find((skill) => !printableSkills.has(skill.id))!;
  const held = compose("third-grade", {
    choices: { skills: ["angle-measure", "no-such-skill", unprintable.id] },
  });
  assert.deepEqual(held.choices?.skills, ["angle-measure"]);
  assert.throws(
    () => compose("third-grade", { choices: { skills: ["no-such-skill"] } }),
    /No printable templates for these skills/,
  );
  assert.throws(
    () => compose("third-grade", { choices: { skills: [unprintable.id] } }),
    /No printable templates for these skills/,
  );
  const many = [...printableSkills].slice(0, WORKBOOK_SKILLS_MAX + 1);
  assert.throws(
    () => compose("third-grade", { choices: { skills: many } }),
    /Too many skills/,
  );
  // The request's own limit is the composer's.
  assert.ok(
    workbookChoicesSchema.safeParse({
      areas: [],
      lean: "level",
      lesson: true,
      skills: many.slice(0, WORKBOOK_SKILLS_MAX),
    }).success,
  );
  for (const skills of [many, [], ["Not A Skill"]])
    assert.ok(
      !workbookChoicesSchema.safeParse({
        areas: [],
        lean: "level",
        lesson: true,
        skills,
      }).success,
      JSON.stringify(skills),
    );
  // Without a scope the request reads as it always did.
  assert.deepEqual(
    workbookChoicesSchema.parse({ areas: [], lean: "level", lesson: true }),
    { areas: [], lean: "level", lesson: true },
  );
});

test("every skill that prints makes its own workbook, for a learner far from it", () => {
  // A kindergartner's record and an Algebra 2 student's: the scope decides
  // the problems, never the learner's level.
  const thin: string[] = [];
  for (const [index, skill] of [...printableSkills].entries()) {
    const held = compose(index % 2 ? "new-kindergartner" : "algebra-two", {
      minutes: 30,
      choices: { skills: [skill] },
    });
    for (const item of items(held)) assert.equal(item.skillId, skill);
    assert.ok(workbookMinutes(held) <= 30, skill);
    assert.equal(new Set(problemKeys(held)).size, items(held).length, skill);
    const practice = held.sections.find((s) => s.kind === "practice");
    assert.ok(practice && practice.items.length >= 1, `${skill}: no practice`);
    // (Long proofs: three problems fill half an hour.)
    if (items(held).length < 3) thin.push(`${skill} (${items(held).length})`);
    // Early skills print in the early scale, whoever they are for.
    const grade = templateGrade(
      templates.find((t) => t.id === items(held)[0]!.templateId)!,
      new Map(skills.map((s) => [s.id, s])),
    );
    assert.ok(Math.abs(held.level - grade) <= 1.5, `${skill}: ${held.level}`);
  }
  assert.deepEqual(thin, [], "skills whose workbook has under 3 problems");
  assert.equal(printableSkills.size, skills.length - 1);
});
