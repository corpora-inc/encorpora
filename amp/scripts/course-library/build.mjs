import { fileURLToPath } from "node:url";
import { bank } from "./bank.mjs";
import { training } from "./training.mjs";
import { study } from "./study.mjs";
import { library } from "./library.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import { secureChromium } from "../../browser-security.mjs";
import { profiles, render } from "./edition.mjs";
import { audit } from "./catalog.mjs";
const source = new URL("../../books/course-library/", import.meta.url);
const read = async (name) =>
  JSON.parse(await readFile(new URL(name + ".json", source), "utf8"));
if (!process.argv[2]) throw Error("Supply output folder");
const out = resolve(process.argv[2]);
await mkdir(out, { recursive: true });
const save = (name, data) => writeFile(join(out, name), data);
const csv = (rows) =>
  rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[\s]*[=+@-]/, (m) => "'" + m)
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n") + "\r\n";
await save("video-coverage.csv", csv(audit()));
const manifest = [],
  books = {};
const references = [
  [
    "Course",
    "Unit",
    "Section",
    "Number",
    "Title",
    "Student page",
    "Practice page",
    "Teacher key",
    "QTI test",
  ],
];
const plans = [
  [
    "Course",
    "Semester",
    "Unit",
    "Lesson",
    "Target",
    "Worked narration",
    "Diagram description",
    "Practice prompts",
    "Status",
  ],
];
async function companion(name, html) {
  const page = await browser.newPage();
  try {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (r) => r.abort());
    await page.setContent(html);
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        )
      )
        errors.push("Overflow " + width);
    }
    if (name.endsWith("-bank")) {
      await page.locator("input").first().check();
      await page.evaluate(() => {
        window.print = () => {};
      });
      await page.click("#key");
      await page.emulateMedia({ media: "print" });
      if ((await page.locator(".key:visible").count()) !== 1)
        errors.push("Key selection");
      await page.evaluate(() => document.getElementById("quiz").click());
      if (
        (await page.locator(".key:visible").count()) !== 0 ||
        (await page.locator("article:visible").count()) !== 1
      )
        errors.push("Quiz selection");
    }
    if (errors.length) throw Error(name + " " + errors);
    await save(name + ".html", html);
  } finally {
    await page.close();
  }
}
const browser = await secureChromium(chromium, { trustedBuild: true }).launch({
  headless: true,
});
try {
  for (const slug of Object.keys(profiles)) {
    const book = await read(slug),
      figures = await read(slug + "-figures");
    books[slug] = book;
    execFileSync("python3", [
      fileURLToPath(new URL("./qti.py", import.meta.url)),
      fileURLToPath(new URL(slug + ".json", source)),
      join(out, slug + "-qti.zip"),
    ]);
    for (const s of book.semesters)
      for (const u of s.units)
        for (const l of u.lessons) {
          plans.push([
            book.title,
            s.title,
            u.title,
            l.title,
            l.idea,
            l.example,
            figures[l.title].alt,
            l.tasks.map((t) => t[0]).join(" | "),
            "Verify coverage or record",
          ]);
        }
    await companion(slug + "-bank", bank(slug, book));
    await companion(slug + "-study", study(slug, book, figures));
    await companion(slug + "-training", training(slug, book));
    for (const teacher of [false, true]) {
      const page = await browser.newPage();
      await page.route("**/*", (r) => r.abort());
      const edition = teacher ? "teacher" : "student",
        id = slug + "-" + edition;
      const html = render(slug, book, figures, teacher, references);
      await page.setContent(html);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 820 });
        const overflow = await page.evaluate(() =>
          [...document.querySelectorAll("section")]
            .filter((p) => p.scrollWidth > p.clientWidth + 1)
            .map((p) => p.id),
        );
        if (overflow.length)
          throw Error(id + " screen " + width + " " + overflow);
      }
      await page.emulateMedia({ media: "print" });
      const result = await page.evaluate(() => {
        const sheets = [...document.querySelectorAll("section")];
        const overflow = (s) =>
          s.querySelector(".body").getBoundingClientRect().bottom >
          s.querySelector("footer").getBoundingClientRect().top - 5;
        sheets.filter(overflow).forEach((s) => s.classList.add("dense"));
        const defects = sheets.filter(overflow).map((s) => s.id);
        for (const svg of document.querySelectorAll("figure svg")) {
          const box = svg.getBoundingClientRect();
          const bad = [...svg.querySelectorAll("text")].some((t) => {
            const b = t.getBoundingClientRect();
            return (
              b.left < box.left - 1 ||
              b.right > box.right + 1 ||
              b.top < box.top - 1 ||
              b.bottom > box.bottom + 1
            );
          });
          if (bad) defects.push("label " + svg.closest("section").id);
        }
        return {
          count: sheets.length,
          defects,
          dense: sheets.flatMap((s, i) =>
            s.classList.contains("dense") ? [i + 1] : [],
          ),
        };
      });
      if (result.defects.length) throw Error(id + " " + result.defects);
      await save(id + ".html", await page.content());
      const pdf = await page.pdf({
        printBackground: true,
        preferCSSPageSize: true,
        tagged: true,
        outline: true,
      });
      await save(id + ".pdf", pdf);
      const file = join(out, id + ".pdf");
      const pages = Number(
        execFileSync("pdfinfo", [file], { encoding: "utf8" }).match(
          /Pages:\s+(\d+)/,
        )?.[1],
      );
      const text = execFileSync("pdftotext", [file, "-"], {
        encoding: "utf8",
      }).normalize();
      if (
        pages !== result.count ||
        text.includes("\ufffd") ||
        (!teacher && text.includes("Investigation · sample reasoning"))
      )
        throw Error(
          "Inspect " + file + " expected " + result.count + " got " + pages,
        );
      manifest.push({
        id,
        pages,
        illustrations: Object.keys(figures).length,
        sha256: createHash("sha256").update(pdf).digest("hex"),
      });
      console.log(id, pages, "compact", result.dense);
      await page.close();
    }
  }
  const workshops = await readFile(
    join(out, "workshops", "manifest.json"),
    "utf8",
  )
    .then(JSON.parse)
    .catch((e) => {
      if (e.code === "ENOENT") return [];
      throw e;
    });
  await companion("index", library(books, workshops));
  await companion("students", library(books, workshops, true));
  await save("page-map.csv", csv(references));
  await save("course-video-plan.csv", csv(plans));
  await save("manifest.json", JSON.stringify(manifest, null, 2));
} finally {
  await browser.close();
}
execFileSync("python3", [
  fileURLToPath(new URL("./bundle.py", import.meta.url)),
  out,
]);
