import { readFileSync } from "node:fs";
import { lessons, forSkill } from "./catalog.mjs";
const css = readFileSync(new URL("edition.css", import.meta.url), "utf8");
export const profiles = {
  precalculus: [
    "#244698",
    "#ebf0fe",
    [
      "function-domain-range function-composition",
      "polynomial-behavior rational-function-behavior",
      "logarithms sequence-sums",
      "radians-unit-circle trigonometric-graphs",
      "trigonometric-identities oblique-triangles",
      "vectors matrix-transformations",
      "conic-sections parametric-models",
      "average-rate-change sequence-sums",
    ],
  ],
  discrete: [
    "#00675f",
    "#e6f5f2",
    [
      "matrix-data event-sets",
      "matrices decision-strategies",
      "permutations-combinations probability-multiplication",
      "arithmetic-sequences geometric-sequences",
      "geometric-proof event-sets",
      "two-way-tables decision-strategies",
      "proportional-relationships percentages",
      "ratios fair-random-decisions",
    ],
  ],
  financial: [
    "#864110",
    "#fdf0e5",
    [
      "piecewise-functions linear-models",
      "decimal-money-operations unit-rates",
      "linear-models expected-value",
      "quadratic-minimum quadratic-graphs",
      "exponential-models logarithms",
      "function-composition sequence-sums",
      "expected-value percent-change",
      "geometric-sequences sequence-sums",
    ],
  ],
  quantitative: [
    "#633989",
    "#f4edfd",
    [
      "unit-rates mean-median",
      "percent-change percentages",
      "linear-models exponential-models",
      "variability residuals-correlation",
      "conditional-probability expected-value",
      "study-design sampling-margin-error",
      "randomization-tests causal-claims",
      "model-validation decision-strategies",
    ],
  ],
};
export const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const el = (tag, text) => "<" + tag + ">" + esc(text) + "</" + tag + ">";
export const table = (rows) =>
  rows
    ? "<table><thead><tr>" +
      rows[0].map((x) => el("th", x)).join("") +
      "</tr></thead><tbody>" +
      rows
        .slice(1)
        .map((row) => "<tr>" + row.map((x) => el("td", x)).join("") + "</tr>")
        .join("") +
      "</tbody></table>"
    : "";
export function figure(f) {
  if (!f) return "";
  if (
    !/^<svg\s/.test(f.svg) ||
    !f.svg.endsWith("</svg>") ||
    /<(?!\/?(?:svg|g|line|rect|circle|ellipse|polyline|polygon|path|text|tspan)\b)|\son\w+\s*=|href|url\s*\(|style\s*=/i.test(
      f.svg,
    ) ||
    !f.alt ||
    !f.caption
  )
    throw Error("Bad illustration " + f.alt);
  return (
    '<figure role="img" aria-label="' +
    esc(f.alt) +
    '">' +
    f.svg +
    el("figcaption", f.caption) +
    "</figure>"
  );
}
export function validate(book, figures) {
  const titles = new Set();
  if (!book.title || !book.intro || book.semesters.length !== 2)
    throw Error("Missing course overview");
  for (const s of book.semesters) {
    if (!s.title || !s.units.length) throw Error("Empty semester");
    for (const u of s.units) {
      if (
        !u.title ||
        !u.goal ||
        !u.lessons.length ||
        u.project?.length !== 2 ||
        !u.project.every(Boolean) ||
        !u.assessment.length
      )
        throw Error("Incomplete unit " + u.title);
      for (const l of u.lessons) {
        if (
          !l.title ||
          titles.has(l.title) ||
          !l.example ||
          !l.idea ||
          !l.teach ||
          !l.tasks.length
        )
          throw Error("Bad lesson " + l.title);
        titles.add(l.title);
        if (!Object.hasOwn(figures, l.title))
          throw Error("Missing figure " + l.title);
        if (
          l.table &&
          (!l.table.length ||
            l.table.some((row) => row.length !== l.table[0].length))
        )
          throw Error("Bad table " + l.title);
      }
      for (const item of [
        ...u.assessment,
        ...u.lessons.flatMap((l) => l.tasks),
      ])
        if (
          item.length !== 3 ||
          item.some((x) => typeof x !== "string" || !x.trim())
        )
          throw Error("Incomplete item " + item);
    }
  }
  for (const k of Object.keys(figures)) {
    if (!titles.has(k)) throw Error("Unmatched figure " + k);
    figure(figures[k]);
  }
}
export function hero(slug) {
  let paths = "";
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    let d;
    if (slug === "precalculus")
      d = Array.from(
        { length: 181 },
        (_, x) =>
          (x ? "L" : "M") +
          x * 4 +
          " " +
          (129 + Math.sin(x / 23 + 2.5 * t) * 100),
      ).join(" ");
    if (slug === "financial")
      d = "M 10 244 Q 310 " + (235 - 172 * t) + " 710 " + (150 - 137 * t);
    if (slug === "quantitative")
      d = Array.from(
        { length: 181 },
        (_, x) =>
          (x ? "L" : "M") +
          x * 4 +
          " " +
          (245 - 220 * Math.exp(-(((x - 45 - 90 * t) / 23) ** 2))),
      ).join(" ");
    if (slug === "discrete")
      d =
        "M " +
        (40 + 640 * t) +
        " 15 L " +
        (680 - t * 640) +
        " 242 L " +
        (40 + 640 * t) +
        " 242 Z";
    paths +=
      '<path d="' +
      d +
      '" stroke="currentColor" stroke-width="' +
      (i % 7 === 0 ? 4 : 1.6) +
      '" opacity="' +
      (0.35 + 0.65 * t) +
      '" fill="none"/>';
  }
  return (
    '<div class="hero"><svg viewBox="0 0 720 260" aria-hidden="true" style="color:var(--ink)">' +
    paths +
    "</svg></div>"
  );
}
const problems = (items) =>
  "<ol>" +
  items
    .map(([q]) => "<li>" + esc(q) + '<div class="answer"></div></li>')
    .join("") +
  "</ol>";
const key = (items) =>
  "<ol>" +
  items
    .map(([, a, r]) => "<li><b>" + esc(a) + "</b> &nbsp;" + esc(r) + "</li>")
    .join("") +
  "</ol>";
function links(ids) {
  return ids
    .split(" ")
    .map((id) => {
      const skill = lessons.get(id),
        film = forSkill(id);
      if (!skill) throw Error("Unknown skill " + id);
      return (
        '<div class="links"><a href="' +
        esc(skill.url) +
        '">' +
        esc(skill.title) +
        "</a>" +
        (film
          ? ' · <a href="' +
            esc(film.url) +
            '">Watch ' +
            esc(film.title) +
            "</a>"
          : "") +
        "</div>"
      );
    })
    .join("");
}
export function render(slug, book, figures, teacher = false, references = []) {
  validate(book, figures);
  const [ink, tint, prereqs] = profiles[slug],
    pages = [],
    contents = [],
    keys = [];
  const edition = teacher ? "Teacher edition" : "Student edition";
  const page = (chapter, title, body, kind = "") => {
    const n = pages.length + 1;
    pages.push(
      '<section class="' +
        kind +
        '" id="p' +
        n +
        '"><header><span>' +
        esc(book.title) +
        "</span><span>" +
        esc(chapter) +
        '</span></header><div class="body">' +
        (title ? el("h2", title) : "") +
        body +
        "</div><footer><span>Adaptive Math Pathways</span><span>" +
        edition +
        " &nbsp; / &nbsp; " +
        n +
        "</span></footer></section>",
    );
    return n;
  };
  page(
    "High school mathematics",
    "",
    '<div class="tag">' +
      edition +
      "</div>" +
      el("h1", book.title) +
      hero(slug) +
      el("p", book.intro),
    "cover",
  );
  const toc = page("Course map", "Contents", "__TOC__", "contents");
  let unit = 0;
  for (const [si, s] of book.semesters.entries()) {
    contents.push(el("h3", "Semester " + (si + 1) + " · " + s.title));
    for (const u of s.units) {
      const id = ++unit;
      const label = "Unit " + id;
      const entry = page(
        "Semester " + (si + 1) + "   /   " + label,
        u.title,
        el("p", u.goal) +
          el("h3", "Learning sequence") +
          "<ol>" +
          u.lessons
            .map(
              (l, i) =>
                '<li><a href="#lesson-' +
                id +
                "-" +
                (i + 1) +
                '">' +
                esc(l.title) +
                "</a></li>",
            )
            .join("") +
          "</ol><article>" +
          el("h3", "Investigation") +
          el("p", u.project[0]) +
          "</article>" +
          el("h3", "Related practice in AMP") +
          links(prereqs[id - 1]) +
          el(
            "p",
            "Start with a prediction. As you work, record the assumptions and evidence that could change it. Return to the investigation after the lessons.",
          ),
      );
      contents.push(
        '<a href="#p' +
          entry +
          '"><span>' +
          id +
          " &nbsp; " +
          esc(u.title) +
          "</span><small>p. " +
          entry +
          "</small></a>",
      );
      for (const [li, l] of u.lessons.entries()) {
        const code = id + "." + (li + 1),
          f = figures[l.title];
        const lesson = page(
          "Lesson " + code,
          l.title,
          el("p", l.idea) +
            "<article>" +
            el("h3", "Worked example") +
            el("p", l.example) +
            "</article>" +
            table(l.table) +
            el("h3", "Before you turn the page") +
            el(
              "p",
              "Explain why the method works. Describe one way to check the result.",
            ) +
            '<div class="response"></div>',
        );
        pages[entry - 1] = pages[entry - 1].replace(
          "#lesson-" + id + "-" + (li + 1) + '"',
          "#p" + lesson + '"',
        );
        page(
          "Lesson " + code + "   /   Practice",
          l.title,
          figure(f) +
            el("h3", "Try it · see the example on p. " + lesson) +
            problems(l.tasks),
          "lab",
        );
        keys.push({
          student: lesson,
          unit: id,
          title: l.title,
          code,
          practice: true,
          build: () =>
            page(
              "Lesson " + code + "   /   Student p. " + lesson,
              l.title,
              el("h3", "Watch for") +
                el("p", l.teach) +
                el("h3", "Worked answers") +
                key(l.tasks) +
                "<aside>" +
                el("h3", "Check transfer") +
                el(
                  "p",
                  "Change one given and ask which step changes first. Have the learner justify the change without the worked example. Revisit a missed step during the next lesson.",
                ) +
                "</aside>",
              "key",
            ),
        });
      }
      const assessment = page(
        label + "   /   Assessment",
        u.title,
        el(
          "p",
          "Show your reasoning. Include units and state any assumptions. Use separate paper for the investigation.",
        ) +
          problems(u.assessment) +
          "<article>" +
          el("h3", "Apply what you learned") +
          el("p", u.project[0]) +
          "</article>",
        "lab",
      );
      keys.push({
        student: assessment,
        unit: id,
        title: u.title,
        code: id,
        practice: false,
        build: () =>
          page(
            label + "   /   Student p. " + assessment,
            "Assess the work",
            key(u.assessment) +
              "<article>" +
              el("h3", "Investigation · sample reasoning") +
              el("p", u.project[1]) +
              "</article>" +
              el("h3", "Scoring") +
              el(
                "p",
                "For each item award one point for a valid method and one for the result. For the investigation award one point each for a defensible model, correct calculation, interpretation and an explicit check of assumptions.",
              ),
            "key",
          ),
      });
    }
  }
  if (teacher) {
    const n = page(
      "Teacher guide",
      "Teaching the course",
      el(
        "p",
        "The first part follows the student edition page for page. Use the lesson numbers to find the corresponding teaching notes and worked solutions.",
      ) +
        el("h3", "A suggested 50-minute period") +
        el(
          "p",
          "Start with 5 minutes of recall, including an earlier topic. Allow 10 minutes to compare strategies on the worked example and 20 minutes for independent attempts. Use 10 minutes to discuss one error and 5 for a new question without cues.",
        ) +
        el("h3", "Planning the unit") +
        el(
          "p",
          "Give the investigation before the lessons and save the first attempts. Split complex lessons across periods. Use a second day for alternate representations and mixed practice. Reserve time for a draft, critique, revision and an independent unit check.",
        ) +
        el("h3", "Differentiate") +
        el(
          "p",
          "Ask students to label quantities and units before calculating. Offer the table or draw a partially completed model. Remove one cue at a time. For an extension ask for a second method, a counterexample or the boundary where a conclusion changes.",
        ) +
        el("h3", "Evidence") +
        el(
          "p",
          "Compare the first attempt with the assessment. Separate computation from modeling errors. Use an unfamiliar task to check whether the learner can choose the method independently.",
        ),
    );
    contents.push(
      '<a href="#p' +
        n +
        '">Teaching notes and keys <small>p. ' +
        n +
        "</small></a>",
    );
    const connect = (a, b, label) => {
      const link = '<a href="#p' + b + '">' + label + " · p. " + b + "</a>";
      pages[a - 1] = pages[a - 1].replace(
        "<footer><span>Adaptive Math Pathways</span>",
        () => "<footer>" + link,
      );
    };
    for (const item of keys) {
      const n = item.build();
      connect(item.student, n, "Teaching notes");
      if (item.practice) connect(item.student + 1, n, "Worked answers");
      connect(n, item.student, "Student edition");
      references.push([
        book.title,
        item.unit,
        item.practice ? "Lesson" : "Assessment",
        item.code,
        item.title,
        item.student,
        item.practice ? item.student + 1 : "",
        n,
        item.practice ? "" : slug + "_" + item.unit + ".xml",
      ]);
    }
  }
  pages[toc - 1] = pages[toc - 1].replace(
    "__TOC__",
    () =>
      contents.join("") +
      el(
        "p",
        "Use the links on each unit opener to review related skills online. The lessons and tasks can be completed entirely on paper.",
      ),
  );
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(book.title) +
    " · " +
    edition +
    "</title><style>" +
    css +
    '</style><body style="--ink:' +
    ink +
    ";--tint:" +
    tint +
    '"><nav><a href="#p2">Contents</a><span>' +
    edition +
    '</span><button type="button" onclick="window.print()">Print book</button></nav><main>' +
    pages.join("") +
    "</main></body></html>"
  );
}
