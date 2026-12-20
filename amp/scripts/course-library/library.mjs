import { esc, profiles, hero } from "./edition.mjs";
const link = (path, title) =>
  '<a href="' + esc(path) + '">' + esc(title) + "</a>";
export function library(books, workshops = [], studentOnly = false) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Mathematics · Adaptive Math Pathways</title>
 <style>
 *{box-sizing:border-box}body{background:#f7f6f1;color:#142f3d;font:17px/1.5 system-ui;margin:0}
 main{max-width:1140px;margin:auto;padding:4% 5% 8%}
 small,header{font:700 .75em system-ui;letter-spacing:.1em;text-transform:uppercase;color:var(--ink,#365f71)}
 header{border-bottom:2px solid;padding-bottom:16px;display:flex;justify-content:space-between;gap:8px}
 h1,h2,h3{font:normal 2.2em/1.1 Georgia,serif;letter-spacing:-.03em;margin:.75em 0 .4em}h1{font-size:clamp(2.45em,7vw,5em);margin:.52em 0 .1em}
 h2{margin:1.6em 0 .75em}p{max-width:66ch;margin:.6em 0 1em}
 .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:22px}
 article{padding:clamp(15px,3vw,28px);border:1px solid #d6dddd;background:white;border-radius:10px;display:flex;flex-direction:column}
 .hero{padding:12px;background:var(--tint);border-radius:6px;margin-bottom:20px}svg{display:block;width:100%;height:110px}
 h3{font-size:1.7em;margin:.45em 0 .25em;color:var(--ink)}article p{font-size:.95em;flex:1}
 div.links{display:flex;gap:5px;flex-wrap:wrap;align-items:center}a{display:inline-flex;align-items:center;min-height:44px;font-size:.9em;font-weight:650;padding:8px 10px;color:var(--ink,#134b60);text-underline-offset:3px}
 .links a:first-child{background:var(--ink,#134b60);color:white;text-decoration:none;border-radius:5px}
 details{border-top:1px solid #d9dfde;margin-top:14px}summary{padding:14px 0 0;font-weight:600;cursor:pointer;color:var(--ink);min-height:48px}
 footer{border-top:1px solid #ccdada;margin-top:32px}
 </style><body><main>
 <header><span>Adaptive Math Pathways</span><span>${studentOnly ? "Student editions" : "Educator review"}</span></header>
 <h1>Mathematics</h1>
 <p>${studentOnly ? "Open a book or print the PDF. Use separate paper to explain your reasoning." : "Read the illustrated lessons, try mixed practice with worked answers or print a matching student book and teacher guide. Teacher materials contain solutions. Share only the student editions for independent assessment."}</p>
 <h2>Upper-level courses</h2>
 <div class="grid">${Object.entries(books)
   .map(([slug, b]) => {
     const [ink, tint] = profiles[slug];
     return `<article style="--ink:${ink};--tint:${tint}">${hero(slug)}
 <small>${b.semesters.flatMap((s) => s.units).length} units · Two semesters</small>
 <h3>${esc(b.title)}</h3><p>${b.semesters.map((s) => esc(s.title)).join("<br>")}</p>
 <div class="links">${link(slug + "-student.html", "Read book")}${link(slug + "-student.pdf", "Student PDF")}${studentOnly ? "" : link(slug + "-study.html", "Mixed practice") + (slug === "discrete" ? link("discrete-practice.html", "Practice sets and outlines") : "")}</div>
 ${studentOnly ? "" : "<details><summary>Teacher resources</summary>" + link(slug + "-teacher.html", "Read guide") + link(slug + "-teacher.pdf", "Teacher PDF") + link(slug + "-bank.html", "Build a quiz") + link(slug + "-qti.zip", "QTI assessments") + link(slug + "-training.html", "Teaching workshop") + "</details>"}</article>`;
   })
   .join("")}</div>
 ${workshops.length ? '<h2>Workshop books</h2><div class="grid">' + workshops.map((w) => "<article><small>" + esc(w.audience) + "</small><h3>" + esc(w.title) + "</h3><p>" + esc(w.summary) + '</p><div class="links">' + link(w.student.path, "Student PDF") + (studentOnly ? "" : link(w.teacher.path, "Teacher PDF")) + "</div></article>").join("") + "</div>" : ""}
 ${studentOnly ? "" : "<footer><h2>Video lessons</h2><p>The catalog lists film links by skill and problem type. Standards inherit candidate videos through related skills. Verify the exact explanation before assigning a film. The course plan lists examples and practice to cover in new recordings.</p>" + link("page-map.csv", "Page and assessment map") + link("video-coverage.csv", "AMP catalog audit") + link("course-video-plan.csv", "Course recording plan") + "</footer>"}
 </main></body></html>`;
}
