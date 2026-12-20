import metadata from "../../src/content/discrete-mathematics.json" with { type: "json" };
import { esc, figure, profiles, table } from "./edition.mjs";

// Only student-facing lesson material and practice solutions go into the file.
export function study(slug, book, figures = {}) {
  const [ink, tint] = profiles[slug];
  const units = [];
  for (const [index, semester] of book.semesters.entries()) {
    for (const unit of semester.units) {
      units.push({
        semester: index + 1,
        title: unit.title,
        lessons: unit.lessons.map(
          ({ title, idea, example, table: rows, tasks }) => ({
            title,
            idea,
            example,
            tasks,
            hints: slug === "discrete" ? metadata[title].hints : undefined,
            reference: table(rows) + figure(figures[title]),
          }),
        ),
      });
    }
  }
  const data = JSON.stringify({ slug, units }).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(book.title)} · Practice</title>
<style>
:root{--ink:${ink};--wash:${tint};--text:#162b3e;--quiet:#475b70;--page:#f7f6f1;--paper:white;--rule:#cdd8e2;--focus:#0065aa}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;color:var(--text);background:var(--page);font:17px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:48rem;margin:auto;padding:clamp(12px,3vw,32px)}
header,nav,.row{display:flex;align-items:center;justify-content:space-between;gap:10px}
header{margin-bottom:14px}
h1,h2,h3,p,figure{margin:0}
h1{font:normal clamp(24px,4vw,34px)/1.16 Georgia,serif;letter-spacing:-.025em}
h2{font-size:clamp(21px,4vw,28px);line-height:1.3}
h3{font-size:1rem;color:var(--ink)}
p+p,#context h3,form,table,figure,ol,.row,#continue,#report,#reason{margin-top:14px}
ol{padding-left:1.6rem}
li+li{margin-top:10px}
.brand,#topic{font-size:.78rem;font-weight:750;letter-spacing:.04em;color:var(--ink)}
.brand{text-transform:uppercase;margin-bottom:3px}
button,input,textarea,summary{font:inherit;color:inherit;min-height:46px}
button,summary{font-weight:650;cursor:pointer;font-size:1rem}
button{padding:10px 15px;border-radius:13px;border:1px solid var(--rule);background:var(--paper);line-height:1.32}
button:not(.primary):hover,button[aria-pressed=true]{background:var(--wash);color:var(--ink)}
button.primary{color:var(--paper);background:var(--ink);border-color:transparent}
button.primary:hover{filter:brightness(1.1)}
:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
[tabindex="-1"]:focus{outline:0}
#choose{white-space:nowrap}
nav{margin-bottom:12px;flex-wrap:wrap;gap:4px}
nav button{font-size:.93rem;background:transparent;border-color:transparent;text-align:left;padding:6px;color:var(--ink)}
#review{background:var(--paper);border-color:var(--rule);padding:6px 10px}
#review[aria-pressed=true]{background:var(--wash);border-color:var(--ink)}
section,dialog{background:var(--paper);border:1px solid var(--rule);border-radius:20px;box-shadow:0 4px 16px #14365408;padding:clamp(15px,3.6vw,30px)}
#question{margin:12px 0 18px;font-weight:580}
details{border-block:1px solid var(--rule)}
summary{color:var(--ink);padding:11px 0}
details[open]{padding-bottom:16px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.91rem}
th,td{text-align:left;border-bottom:1px solid var(--rule);padding:7px 5px}
th,#worked{background:var(--wash)}
figure{background:white;color:#16364d;border-radius:10px;padding:8px}
svg{width:100%;display:block;height:auto}
figcaption,#progress,#saved,.hint{font-size:.88rem}
figcaption{padding:8px 2px 2px}
#progress,#saved,.hint{color:var(--quiet)}
label{font-weight:600}
textarea{display:block;margin:7px 0 12px;width:100%;resize:vertical;padding:12px;background:var(--paper);border:1px solid var(--quiet);border-radius:10px}
#show,.row button{flex:1;width:100%}
#worked{margin-top:16px;border-radius:14px;padding:16px}
#result{font-size:1.32rem;color:var(--ink)}
#saved{margin:18px 5px}
dialog{width:min(95vw,36rem);max-height:90dvh;color:var(--text);overscroll-behavior:contain}
dialog::backdrop{background:#0d1d3488}
#options button{display:block;width:100%;text-align:left;margin-top:7px}
#options h3{margin-top:16px}
@media(max-width:420px){.brand{font-size:.67rem}button{padding:9px 10px}figure{margin-inline:-10px;padding:4px}th,td{font-size:.84rem;padding:6px 3px}.row{gap:8px}}
@media(prefers-color-scheme:dark){:root{--text:#f2f6fa;--quiet:#bdccdc;--page:#101923;--paper:#1a2736;--rule:#445569;--ink:#a5deec;--wash:#233c4b;--focus:#ffcd66}}
</style>
</head>
<body>
<main>
<header><div><div class="brand">Adaptive Math Pathways</div><h1>${esc(book.title)}</h1></div><button id="choose" aria-haspopup="dialog">Units</button></header>
<nav aria-label="Practice modes">
<button id="scope" aria-haspopup="dialog">Mixed practice</button>
<button id="review" hidden>Revisit missed</button>
</nav>
<section id="card">
<div id="topic"></div>
<h2 tabindex="-1" id="question"></h2>
<details id="context">
<summary>Lesson, example and data</summary>
<p id="idea"></p>
<h3>Worked example</h3>
<p id="example"></p>
<div id="reference"></div>
<div id="earlier"><h3>Earlier questions in this lesson</h3><ol></ol></div>
</details>
<details hidden id="clue"><summary>Hint</summary><p id="tip"></p></details>
<form>
<label for="answer">Your answer</label>
<span class="hint"> · Optional</span>
<textarea id="answer" rows="2" placeholder="Type here or work on paper"></textarea>
<button type="submit" id="show" class="primary">Show worked answer</button>
</form>
<div id="worked" hidden>
<h3>Worked answer</h3>
<strong id="result" tabindex="-1"></strong>
<p id="reason"></p>
<p>Did your answer and reasoning agree?</p>
<div class="row"><button id="miss">Review later</button><button id="got" class="primary">Got it</button></div>
</div>
<div class="row"><span id="progress" role="status"></span></div>
</section>
<section id="done" hidden>
<h2 tabindex="-1" id="summary"></h2>
<p id="report"></p>
<button id="continue" class="primary">Start another round</button>
</section>
<p id="saved"></p>
</main>
<dialog id="units" aria-labelledby="picker">
<header><h2 id="picker">Choose practice</h2><button id="close">Close</button></header>
<div id="options"></div>
</dialog>
<script type="application/json" id="book">${data}</script>
<script>(${run.toString()})();</script>
</body></html>`;
}

// Runs in the standalone HTML file. Never send answers off the device.
function run() {
  const el = (id) => document.getElementById(id);
  const { slug, units } = JSON.parse(el("book").textContent);
  const items = units.flatMap(({ lessons }, u) =>
    lessons.flatMap((lesson, l) =>
      lesson.tasks.map((task, t) => ({
        unit: u + 1,
        number: l + 1,
        lesson,
        t,
        task,
        key: [u + 1, l + 1, t + 1].join(".") + " " + task[0],
      })),
    ),
  );
  const lookup = new Map(items.map((item) => [item.key, item]));
  const storageKey = "amp.study.v1." + slug;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {}
  const valid = (keys) =>
    Array.isArray(keys) ? [...new Set(keys.filter((k) => lookup.has(k)))] : [];
  const missed = new Set(valid(saved?.missed));
  let selected =
    Number.isInteger(saved?.selected) && units[saved.selected - 1]
      ? saved.selected
      : 0;
  let reviewing = false;
  let pending = [];
  let count = 0;
  let paused;
  function persist() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ selected, missed: [...missed] }),
      );
      el("saved").textContent =
        "This browser remembers your unit and review list when storage is available. Your typed work clears after each question.";
    } catch {
      el("saved").textContent =
        "Storage is unavailable. Keep this page open to keep your review list.";
    }
  }
  function shuffled(pool) {
    const order = [...pool];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }
  const popup = el("units");
  const menu = el("options");
  function option(id, label) {
    const button = document.createElement("button");
    button.dataset.unit = id;
    button.textContent = label;
    button.onclick = () => {
      popup.close();
      if (id === selected && !reviewing && pending.length) return;
      if (reviewing && id === selected) return resume();
      selected = id;
      start(false);
    };
    menu.append(button);
  }
  option(0, "Mix all units");
  units.forEach(({ semester, title }, i) => {
    if (!i || semester !== units[i - 1].semester) {
      const h = document.createElement("h3");
      h.textContent = "Semester " + semester;
      menu.append(h);
    }
    option(i + 1, i + 1 + ". " + title);
  });
  el("scope").onclick = el("choose").onclick = () => {
    for (const b of menu.querySelectorAll("button"))
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.unit) === selected),
      );
    popup.showModal();
  };
  el("close").onclick = () => popup.close();
  el("review").onclick = () => (reviewing ? resume() : start(true));
  function resume() {
    if (!paused) return start(false);
    reviewing = false;
    const { queue, size, work, expanded, revealed } = paused;
    paused = undefined;
    pending = queue;
    count = size;
    draw();
    el("answer").value = work;
    el("context").open = expanded;
    if (revealed) el("show").click();
  }
  function start(review, initial = false) {
    if (review && !reviewing && pending.length) {
      paused = {
        queue: pending,
        size: count,
        work: el("answer").value,
        expanded: el("context").open,
        revealed: !el("worked").hidden,
      };
    }
    if (!review) paused = undefined;
    reviewing = review;
    // Always make the full review list available, even after changing units.
    const pool = items.filter((item) =>
      review ? missed.has(item.key) : !selected || selected === item.unit,
    );
    pending = shuffled(pool);
    count = pool.length;
    el("scope").textContent = selected
      ? "Unit " + selected + " · " + units[selected - 1].title
      : "Mixed practice";
    persist();
    draw(initial);
  }
  function draw(initial = false) {
    const review = el("review");
    review.hidden = !missed.size && !reviewing;
    review.setAttribute("aria-pressed", String(reviewing));
    review.textContent = reviewing
      ? "Exit review"
      : "Revisit missed (" + missed.size + ")";
    const item = pending[0];
    el("card").hidden = !item;
    el("done").hidden = !!item;
    if (!item) {
      el("summary").textContent = reviewing
        ? "Review complete"
        : "Round complete";
      el("report").textContent = missed.size
        ? "On the review list across all units: " + missed.size + "."
        : "Your review list is empty.";
      el("continue").textContent = missed.size
        ? "Revisit missed (" + missed.size + ")"
        : paused
          ? "Resume practice"
          : "Start another round";
      el("continue").onclick = () => (missed.size ? start(true) : resume());
      el("summary").focus();
      return;
    }
    const { unit, number, lesson, t, task } = item;
    el("topic").textContent =
      (reviewing ? "Review · " : "") +
      "Lesson " +
      unit +
      "." +
      number +
      " · " +
      lesson.title;
    el("question").textContent = task[0];
    el("clue").open = false;
    el("clue").hidden = !lesson.hints;
    el("tip").textContent = lesson.hints?.[t] ?? "";
    el("idea").textContent = lesson.idea;
    el("example").textContent = lesson.example;
    el("reference").innerHTML = lesson.reference;
    el("context").querySelector("summary").textContent = t
      ? "Lesson, data and earlier questions"
      : "Lesson, example and data";
    const list = el("earlier").querySelector("ol");
    list.replaceChildren();
    for (const [prompt] of lesson.tasks.slice(0, t)) {
      const li = document.createElement("li");
      li.textContent = prompt;
      list.append(li);
    }
    el("earlier").hidden = t === 0;
    el("context").open =
      /\b(table|same|above|earlier|previous|diagram|example|shown|these|this method|that mix)\b/i.test(
        task[0],
      );
    el("answer").value = "";
    el("answer").setAttribute("aria-describedby", "question");
    el("answer").readOnly = false;
    el("show").hidden = false;
    el("worked").hidden = true;
    el("reason").textContent = "";
    el("result").textContent = "";
    el("progress").textContent =
      (reviewing ? "Review " : "Question ") +
      (count - pending.length + 1) +
      " of " +
      count;
    if (!initial) {
      el("question").focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  document.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    const [, answer, reason] = pending[0].task;
    el("answer").readOnly = true;
    el("result").textContent = answer;
    el("reason").textContent = reason;
    el("show").hidden = true;
    el("worked").hidden = false;
    el("result").focus({ preventScroll: true });
    el("worked").scrollIntoView({ block: "nearest" });
  };
  function assess(correct) {
    if (el("worked").hidden || !pending.length) return;
    const { key } = pending.shift();
    if (correct) missed.delete(key);
    else missed.add(key);
    persist();
    draw();
  }
  el("miss").onclick = () => assess(false);
  el("got").onclick = () => assess(true);
  start(false, true);
}
