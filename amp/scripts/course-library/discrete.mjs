import { generateProblem } from "../../src/math/engine.ts";
import metadata from "../../src/content/discrete-mathematics.json" with { type: "json" };
import { esc, figure, table } from "./edition.mjs";

// Each form exercises both targets of every lesson. The generated prompt,
// answer, hint and solution always travel together, including in print.
function examples(id) {
  const plain = (s) => s.replaceAll("$", "");
  const groups = new Map(),
    seen = new Set();
  for (let i = 0; i < 192; i++) {
    const p = generateProblem(id, "discrete-" + i);
    const key = p.variant.axes.target;
    if (!groups.has(key)) groups.set(key, []);
    const group = groups.get(key);
    if (group.length < 4 && !seen.has(p.public.prompt)) {
      group.push({
        prompt: plain(p.public.prompt),
        answer: p.answer,
        hint: plain(p.hint),
        steps: p.explanation.map(plain),
      });
      seen.add(p.public.prompt);
    }
    if (seen.size === 8 && groups.size === 2) return [...groups.values()];
  }
  throw Error("Insufficient distinct questions for " + id);
}

export function discreteReview(book, figures) {
  const units = book.semesters.flatMap((s) => s.units);
  const chapters = units.map((u, i) => ({
    title: u.title,
    lessons: u.lessons.map((l, j) => {
      const e = metadata[l.title];
      return {
        code: "DM " + (i + 1) + "." + (j + 1),
        title: l.title,
        goal: e.goal,
        practice: examples(e.id),
        lesson:
          "<p>" +
          esc(l.idea) +
          "</p>" +
          figure(figures[l.title]) +
          table(l.table) +
          "<p>" +
          esc(l.example) +
          "</p><ol>" +
          e.method.map((m) => "<li>" + esc(m) + "</li>").join("") +
          "</ol>",
        brief:
          "<p>" +
          esc(e.brief) +
          "</p><p><b>Watch for errors</b> · " +
          esc(e.watch) +
          "</p><p><b>Transfer question</b> · " +
          esc(l.tasks[0][0]) +
          "</p><p>" +
          esc(l.tasks[0][2]) +
          "</p><small>" +
          esc(e.skill) +
          " / " +
          esc(e.id) +
          "</small>",
      };
    }),
  }));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Discrete Mathematics · Practice and teaching notes</title>
 <style>
 *{box-sizing:border-box}body{margin:0;background:#f6f6ef;color:#122f38;font:17px/1.55 system-ui}
 main{max-width:850px;margin:auto;padding:28px clamp(12px,4vw,38px) 70px}
 header,nav,.row,form{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
 header{border-bottom:2px solid #00675f;justify-content:space-between;padding-bottom:12px}
 small,header{color:#00675f;font-size:.82em;letter-spacing:.035em;font-weight:650}
 h1,h2{font:normal clamp(2rem,6vw,3.5rem)/1.1 Georgia,serif;margin:.65em 0 .35em;letter-spacing:-.025em}
 h2{font-size:1.65rem}a,summary{color:#00675f;font-weight:600;text-underline-offset:4px}
 button,select,input{font:inherit;min-height:44px;padding:7px 12px;border-radius:6px;color:inherit;border:1px solid #849a9d;background:white;max-width:100%}
 button,summary,select{cursor:pointer}button{color:#00544d;font-weight:600;border-color:#00675f}form button{background:#00675f;color:white}
 input{width:10em;flex:1 1 115px}select{min-width:0}label{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;font-size:.94em;max-width:100%}summary{padding:10px 0}
 article{margin-top:18px;padding:clamp(15px,4vw,28px);background:white;border:1px solid #d4dfdb;border-radius:9px;overflow-wrap:anywhere}
 article p{margin:.6em 0 1em}details p,li{font-size:.97em}summary+*{margin-top:0}
 [role=status]:not(:empty){display:block;padding:10px 0;font-weight:650;color:#00544d}
 figure{margin:14px 0;max-width:100%}svg{display:block;width:100%;height:auto}figcaption{font-size:.9em}
 table{table-layout:fixed;width:100%;border-collapse:collapse;font-size:.88em}td,th{border:1px solid #cadae0;padding:5px}
 .info{background:#e6f5f2;padding:0 16px;margin-top:12px;border-radius:6px}details[open]{padding-bottom:12px}
 .print{display:none}
 @media(max-width:560px){
 main{padding-top:14px}header{padding-bottom:8px;gap:2px}h1{margin:.45em 0 .2em}
 .screen{font-size:15px;margin:6px 0 10px}
 .controls .row:first-child{display:grid;grid-template-columns:minmax(0,1fr) auto}
 .controls p{margin:10px 0;gap:6px}.controls button{font-size:14px;padding:7px}
 article{margin-top:10px}
 }
 @page{size:letter;margin:.6in}
 @media print{
 body{background:white;font:11pt/1.35 system-ui}
 main{padding:0}header,nav,.controls,details,form,[role=status],.screen{display:none!important}
 .print{display:block}h1{font-size:20pt;margin:0}h2{font-size:15pt}
 article{padding:0;border:0;margin-top:12pt;break-inside:avoid}
 article p{margin:4pt 0}article small{font-size:9pt}
 .blank{height:.4in;border-bottom:1px solid #abb}
 .key,.answers .blank{display:none}.answers .key{display:block}
 }
 </style><main>
 <header>ADAPTIVE MATH PATHWAYS<nav><a href="discrete-student.html">Book</a><a href="discrete-study.html">Mixed practice</a><a href="discrete-teacher.html">Teacher guide</a></nav></header>
 <h1>Discrete Mathematics</h1>
 <p class="screen">Enter a whole number or decimal. Each lesson includes a video outline.</p>
 <div class="controls"><div class="row"><label>Unit<select id="unit">${units.map((u, i) => '<option value="' + i + '">' + (i + 1) + " · " + esc(u.title) + "</option>").join("")}</select></label>
 <label>Form<select id="form"><option>A</option><option>B</option><option>C</option><option>D</option></select></label></div>
 <p class="row"><button id="sheet">Print questions</button><button id="key">Print worked key</button></p>
 </div>
 <h2 class="print" id="heading"></h2>
 <div id="work"></div><p class="screen"><small>DM numbers identify course lessons. Switching sets clears your answers.</small></p>
 </main>
 <template id="card"><article>
 <small></small><p class="prompt"></p>
 <form><input required type="text" inputmode="decimal" autocomplete="off" placeholder="Your answer"><button>Check</button></form>
 <div role="status"></div>
 <details><summary>Hint</summary><div class="hint"></div></details>
 <details><summary>Worked answer</summary><div class="solution"></div></details>
 <details class="info"><summary></summary><div class="lesson"></div>
 <details><summary>Video outline</summary><div class="brief"></div></details></details>
 <div class="print blank"></div><div class="key print"></div>
 </article></template>
 <script>(${run.toString()})(${JSON.stringify(chapters).replaceAll("<", "\\u003c")})</script></html>`;
}

function run(chapters) {
  // Compare exact decimal strings without rounding long inputs to a nearby integer.
  function canonical(text) {
    const [whole, fraction = ""] = text.split(".");
    return (
      (whole.replace(/^0+/, "") || "0") + "." + fraction.replace(/0+$/, "")
    );
  }

  const el = (id) => document.getElementById(id);
  function show() {
    const index = el("unit").selectedIndex,
      form = el("form").selectedIndex;
    const unit = chapters[index];
    el("heading").textContent =
      index + 1 + " · " + unit.title + " · Form " + el("form").value;
    el("work").replaceChildren();
    for (let i = 0; i < 6; i++) {
      const lesson = unit.lessons[i % 3],
        p = lesson.practice[Math.floor(i / 3)][form];
      const card = el("card").content.firstElementChild.cloneNode(true);
      const get = (s) => card.querySelector(s);
      get("small").textContent = i + 1 + "   /   " + lesson.code;
      get(".prompt").textContent = p.prompt;
      const input = get("input");
      get(".prompt").id = "question-" + i;
      input.setAttribute("aria-labelledby", get(".prompt").id);
      get(".hint").textContent = p.hint;
      get(".key").textContent = get(".solution").textContent =
        p.answer + "  ·  " + p.steps.join(" ");
      get(".info summary").textContent = lesson.title;
      get(".lesson").innerHTML = "<b>" + lesson.goal + "</b>" + lesson.lesson;
      get(".brief").innerHTML = lesson.brief;
      const status = get("[role=status]");
      input.oninput = () => {
        status.textContent = "";
      };
      get("form").onsubmit = (event) => {
        event.preventDefault();
        const text = input.value.trim();
        status.textContent = !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)
          ? "Enter a whole number or decimal."
          : canonical(text) === canonical(p.answer)
            ? "Correct."
            : "Try again. " + p.hint;
      };
      el("work").append(card);
    }
  }
  el("unit").onchange = el("form").onchange = show;
  for (const id of ["sheet", "key"])
    el(id).onclick = () => {
      document.body.classList.toggle("answers", id === "key");
      window.print();
    };
  window.addEventListener("afterprint", () =>
    document.body.classList.remove("answers"),
  );
  show();
}
