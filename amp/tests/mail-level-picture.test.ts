/**
 * The progress and free-start-finished notes draw the level by area as the
 * app does (web features/learners/AreaRows.tsx), in table cells a mail
 * client keeps: same areas, scale, ranges and estimate rule; each bar where
 * the axis says it is; the words in the plain text and for a screen reader;
 * and nothing of it in any other mail.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { renderEmail } from "../src/email/email.js";
import { areaEstimate, FEW_ANSWERS } from "../src/learning/area-levels.js";
import {
  labelledGrades,
  levelPicture,
  MAX_TICKS,
} from "../src/parent-followup/level-picture.js";
import type { ProgressArea } from "../src/parent-followup/summary.js";
import {
  fitScale,
  scaleAt,
  shownLikely,
} from "../src/web/ui/level-range/scale.js";
import { followupPreviews } from "../scripts/followup-previews.js";

const area = (
  id: ProgressArea["area"],
  [level, low, high]: [number, number, number],
  answered: number,
  then: number | null = null,
): ProgressArea => ({
  area: id,
  title: id,
  level: `Grade ${Math.round(level)}`,
  from: then === null ? null : `Grade ${Math.round(then)}`,
  estimate: { level, low, high, answered },
  then,
});

test("each bar sits where the axis names its grade", () => {
  const levels = [
    area("number", [4, 3.2, 4.4], 30, 3),
    area("geometry", [3, 2.6, 3.4], 14),
    area("data", [5, 4.6, 5.4], FEW_ANSWERS - 1),
  ];
  const overall = { level: 4, low: 3.6, high: 4.4, answered: 53 };
  const picture = levelPicture({ levels, overall }, (l) => l.title);
  const tick = (label: string) =>
    picture.ticks.find((t) => t.label === label)?.at;
  // The scale is the app's: fitted to every range and the overall level.
  const scale = fitScale(
    [overall, ...levels.map((l) => l.estimate)].map(areaEstimate),
    { minSpan: 4, include: [3] },
  );
  assert.deepEqual(scale, { lo: 2, hi: 6 });
  assert.deepEqual(
    picture.ticks.map((t) => t.label),
    ["Gr 2", "Gr 3", "Gr 4", "Gr 5", "Gr 6"],
  );
  const [number, geometry, data] = picture.rows;
  assert.equal(number!.at, tick("Gr 4"));
  assert.equal(number!.then, tick("Gr 3"));
  assert.equal(geometry!.at, tick("Gr 3"));
  assert.equal(geometry!.then, undefined);
  assert.equal(data!.at, tick("Gr 5"));
  // The band covers the whole grades its range names, half a grade each side.
  const [from, to] = shownLikely(areaEstimate(levels[0]!.estimate));
  assert.deepEqual([from, to], [2.5, 4.5]);
  assert.deepEqual(number!.range, [scaleAt(scale, from), scaleAt(scale, to)]);
  assert.deepEqual(number!.range, [0.125, 0.625]);
  // Fewer than FEW_ANSWERS answers: an estimate, drawn hollow.
  assert.deepEqual(
    picture.rows.map((r) => r.estimated),
    [false, false, true],
  );
  assert.equal(number!.note, "up from Grade 3");
});

test("a wide scale labels the ends and every other grade back from the end", () => {
  for (let count = 1; count <= MAX_TICKS; count++)
    assert.deepEqual(labelledGrades(count), [...Array(count).keys()]);
  assert.deepEqual(labelledGrades(7), [0, 2, 4, 6]);
  assert.deepEqual(labelledGrades(8), [0, 3, 5, 7]);
  assert.deepEqual(labelledGrades(14), [0, 4, 7, 10, 13]);
  for (let count = 1; count <= 14; count++)
    assert.ok(labelledGrades(count).length <= MAX_TICKS, String(count));
});

test("the picture is cells, its words are the text and the label", () => {
  const levels = levelPicture(
    {
      levels: [
        area("number", [4.2, 3.4, 4.9], 30, 3.1),
        area("measurement", [3.6, 2.4, 4.7], 8),
      ],
      overall: null,
    },
    (l) => `${l.title} words`,
  );
  const email = renderEmail({
    origin: "https://amp.example",
    subject: "S",
    body: [
      {
        stats: [
          {
            value: "52",
            label: "answers",
            note: "41 right",
            text: "52 answers, 41 right",
          },
          { value: "9", label: "skills", text: "9 skills" },
        ],
      },
      { levels },
    ],
  });
  assert.equal(
    email.text,
    "- 52 answers, 41 right\n\n- 9 skills\n\n- number words\n\n- measurement words",
  );
  assert.match(email.html, /role="img" aria-label="number words"/);
  assert.match(email.html, /role="img" aria-label="measurement words"/);
  // Each middle row's columns add up to the whole axis.
  for (const row of email.html.matchAll(
    /<tr>((?:<td width="[\d.]+%"[^>]*>&nbsp;<\/td>)+)<\/tr>/g,
  )) {
    const sum = [...row[1]!.matchAll(/width="([\d.]+)%"/g)].reduce(
      (total, m) => total + Number(m[1]),
      0,
    );
    assert.ok(Math.abs(sum - 100) < 0.011, `${sum}`);
  }
  // No CSS a client drops, no image, no SVG.
  assert.doesNotMatch(
    email.html,
    /<svg|display:\s*(?:flex|grid)|position:|var\(--|calc\(/,
  );
  // Dark fills for the areas drawn, and only those.
  assert.match(email.html, /\.amp-c-band-number\{background-color:#/);
  assert.match(email.html, /\.amp-c-dash-measurement,/);
  assert.doesNotMatch(email.html, /amp-c-band-algebra/);
});

test("only the progress, free-start-finished and come-back notes carry the picture", () => {
  for (const { id, email } of followupPreviews()) {
    const picture =
      /-(progress|trial-end|come-back)-/.test(id) && !id.includes("no-numbers");
    assert.equal(/amp-c-/.test(email.html), picture, id);
    // Well under Gmail's clipping at 102 KB.
    assert.ok(Buffer.byteLength(email.html) < 80_000, `${id} size`);
  }
});
