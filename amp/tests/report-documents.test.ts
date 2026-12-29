import test from "node:test";
import assert from "node:assert/strict";
import { progressReportHtml } from "../src/reports/progress-report.js";
import { reportCardsHtml } from "../src/reports/report-cards.js";
import { signInCardsHtml } from "../src/reports/sign-in-cards.js";

const name = `Ana <b>"Lu"</b> & Co`;
const record = {
  level: {
    overall: { level: 5.4, sd: 0.3 },
    strands: { fractions: { level: 5.1, sd: 0.4 } },
  },
  reference: { from: 4.5, to: 5.5 },
  strands: [{ id: "fractions", label: "Fractions" }],
  weeks: [{ week: "2026-11-02", minutes: 40 }],
  objectives: [],
  work: [],
};
type ProgressRecordWeeks = {
  week: string;
  minutes: number;
  problems?: number;
}[];
/** Printed documents carry everything they show: no request leaves the
 * renderer, and every name is text, never markup. */
function selfContained(html: string) {
  assert.doesNotMatch(html, /<(link|img|iframe)\b|src="http|url\(http/);
  assert.ok(!html.includes("<b>"), "names are escaped");
  assert.match(html, /data-compose/);
}

/** What a reader reads: the page's text, without its styles. */
const words = (html: string) =>
  html
    .replace(/<style>.*?<\/style>|<script>.*?<\/script>/gs, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

test("a progress report prints its levels, time and name as text", () => {
  const { html, footer } = progressReportHtml({
    paper: "A4",
    name,
    first: "Ana",
    subtitle: "Math 5",
    facts: [{ label: "School", value: "Oak" }],
    today: "2026-11-10",
    record,
  });
  selfContained(html);
  assert.match(html, /size: A4/);
  assert.match(html, /Fractions/);
  // The screens' grade words, never the scale's decimals.
  const text = words(html);
  assert.match(text, /Likely grade level, overall Grade 5 to Grade 6/);
  assert.match(text, /Best estimate Grade 5 Course Grade 5/);
  assert.match(text, /Fractions Gr 5–Gr 6/);
  assert.doesNotMatch(text, /\d\.\d/);
  assert.ok(footer.includes("&lt;b&gt;"));
});

test("report cards print one page per student", () => {
  const student = {
    id: "a",
    name,
    identifier: null,
    final: "A−",
    minutes: 90,
    objectivesGained: 3,
    levelFrom: 5,
    levelTo: 5.8,
  };
  const { html } = reportCardsHtml({
    paper: "Letter",
    data: {
      school: "Oak",
      class: { name: "Math 5", course: "Grade 5" },
      term: {
        id: "t",
        name: "Fall",
        startsOn: "2026-08-20",
        endsOn: "2026-12-18",
        state: "open",
      },
      teachers: [],
      students: [student, { ...student, id: "b" }],
    },
    students: [student, { ...student, id: "b" }],
    today: "2026-11-10",
  });
  selfContained(html);
  assert.equal(html.match(/<article class="card">/g)?.length, 2);
});

test("a report names every level in grade words, whatever the level", () => {
  const today = "2026-11-10";
  const report = (overall: { level: number; low: number; high: number }) =>
    words(
      progressReportHtml({
        paper: "Letter",
        name: "Pip",
        first: "Pip",
        subtitle: "",
        facts: [],
        today,
        record: {
          ...record,
          reference: null,
          level: { overall: { ...overall, sd: 0.4 }, strands: {} },
          strands: [],
        },
      }).html,
    );
  const card = (levelFrom: number, levelTo: number) => {
    const student = {
      id: "a",
      name: "Pip",
      identifier: null,
      final: null,
      minutes: 9,
      objectivesGained: 1,
      levelFrom,
      levelTo,
    };
    return words(
      reportCardsHtml({
        paper: "Letter",
        today,
        students: [student],
        data: {
          family: { displayName: null, parentName: null },
          school: "",
          class: { name: "", course: "" },
          term: {
            id: "t",
            name: "Year",
            startsOn: "2026-07-01",
            endsOn: "2027-06-30",
            state: "open",
          },
          teachers: [],
          students: [student],
        },
      }).html,
    );
  };
  for (const [level, low, high, range, best] of [
    [0.4, 0, 1, "Kindergarten to Grade 1", "Kindergarten"],
    [10.4, 9.8, 11, "Geometry to Algebra 2", "Geometry"],
    [8.2, 6.4, 12.3, "Grade 6 and above", "Grade 8"],
  ] as const) {
    const progress = report({ level, low, high });
    assert.ok(progress.includes(`overall ${range} Best estimate ${best} `));
    assert.doesNotMatch(progress, /\d\.\d/);
    const printed = card(low, high);
    assert.ok(printed.includes(`Working level ${range} `), printed);
    assert.doesNotMatch(printed, /\d\.\d|Your family/);
  }
});

test("a week's bar is its share of the longest week", () => {
  const { html } = progressReportHtml({
    paper: "Letter",
    name: "Ana",
    first: "Ana",
    subtitle: "",
    facts: [],
    today: "2026-11-10",
    record: {
      ...record,
      weeks: [
        { week: "2026-10-26", minutes: 30 },
        { week: "2026-11-02", minutes: 60 },
      ],
    },
  });
  assert.deepEqual(
    [...html.matchAll(/class="weekBar" style="height:([\d.]+)in"/g)].map((m) =>
      Number(m[1]),
    ),
    [0.41, 0.82],
  );
});

test("a week of a few quick answers is a week with practice, never none", () => {
  const print = (weeks: ProgressRecordWeeks) =>
    words(
      progressReportHtml({
        paper: "Letter",
        name: "Ana",
        first: "Ana",
        subtitle: "",
        facts: [],
        today: "2026-11-10",
        record: { ...record, weeks },
      }).html,
    );
  const quick = print([
    { week: "2026-11-02", minutes: 0, problems: 0 },
    { week: "2026-11-09", minutes: 0, problems: 3 },
  ]);
  assert.doesNotMatch(quick, /No practice time/);
  assert.match(quick, /&lt;1 Active minutes 1 of 2 Weeks with practice/);
  assert.match(
    print([{ week: "2026-11-09", minutes: 0, problems: 0 }]),
    /No practice time in the last 1 week\./,
  );
});

test("sign-in cards print eight to a page, each with its own link", () => {
  const cards = Array.from({ length: 9 }, (_, i) => ({
    name: i ? `Student ${i}` : name,
    token: `${"t".repeat(42)}${i}`,
  }));
  const { html } = signInCardsHtml({
    paper: "Letter",
    className: "Math 5",
    origin: "https://amp.example.com",
    cards,
  });
  selfContained(html);
  assert.equal(html.match(/<section class="sheet">/g)?.length, 2);
  assert.equal(html.match(/<svg class="qr"/g)?.length, 9);
});

test("family report composers use family and parent names, escape them, and preserve school wording", () => {
  const student = {
    id: "a",
    name: "Child",
    identifier: null,
    final: "A",
    minutes: 37,
    objectivesGained: 2,
    levelFrom: 3,
    levelTo: 4,
  };
  const term = {
    id: "t",
    name: "Year",
    startsOn: "2026-07-01",
    endsOn: "2027-06-30",
    state: "open" as const,
  };
  for (const parentName of [null, "Ada <b>River</b>"]) {
    const family = { displayName: "River family", parentName };
    const { html } = reportCardsHtml({
      paper: "Letter",
      today: "2026-11-10",
      students: [student],
      data: {
        family,
        school: "Generated storage family",
        class: { name: "Generated class", course: "Generated course" },
        term,
        teachers: ["Someone else"],
        students: [student],
      },
    });
    assert.match(html, /River family/);
    assert.match(
      html,
      parentName
        ? /decided by Ada &lt;b&gt;River&lt;\/b&gt;/
        : /decided by the parent/,
    );
    assert.doesNotMatch(html, /Generated|Teacher|<b>/);
    const progress = progressReportHtml({
      paper: "A4",
      name: "Child",
      first: "Child",
      subtitle: "River family",
      facts: [],
      today: "2026-11-10",
      record,
      grades: [
        {
          classId: "c",
          className: "Generated class",
          family,
          termId: "t",
          termName: "Year",
          state: "open",
          final: "A",
          suggestion: { letters: "A" } as any,
        },
      ],
    }).html;
    assert.match(
      progress,
      parentName
        ? /decided by Ada &lt;b&gt;River&lt;\/b&gt;/
        : /decided by the parent/,
    );
    assert.doesNotMatch(progress, /Generated|teacher|<b>/);
  }
  const school = reportCardsHtml({
    paper: "Letter",
    today: "2026-11-10",
    students: [student],
    data: {
      school: "Oak",
      class: { name: "Math", course: "Math" },
      term,
      teachers: ["Teacher Name"],
      students: [student],
    },
  }).html;
  assert.match(school, /decided by the teacher/);
});

test("a progress report counts every skill, not the ten it lists, and says what the count means", () => {
  const objectives = Array.from({ length: 10 }, (_, at) => ({
    skillId: `s${at}`,
    title: `Skill ${at}`,
    strand: "fractions",
    day: "2026-11-02",
  }));
  const report = (counted: { earned?: number; gained?: number }) =>
    progressReportHtml({
      paper: "A4",
      name: "Ana",
      first: "Ana",
      subtitle: "",
      facts: [],
      today: "2026-11-10",
      record: { ...record, objectives, ...counted },
    }).html;
  // A family's: every skill earned, the number on the child's page.
  const family = report({ earned: 76 });
  assert.match(family, /<h2>Skills earned<\/h2>/);
  assert.match(family, /76 skills in all, each right once without help/);
  assert.match(family, /And 66 earlier skills\./);
  assert.doesNotMatch(family, /10 skills|this year/);
  // A teacher's: this year's, as a grade counts them.
  const teacher = report({ gained: 35 });
  assert.match(teacher, /35 skills this year, each right twice without help/);
  assert.match(teacher, /And 25 earlier skills\./);
});
