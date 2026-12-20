import { esc, profiles } from "./edition.mjs";
export function bank(slug, book) {
  const units = book.semesters.flatMap((s) => s.units);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>${esc(book.title)} · Assessment builder</title>
 <style>
 *{box-sizing:border-box}
 body{margin:auto;padding:0 1em 4em;max-width:44em;color:#18354a;font:17px/1.5 system-ui}
 h1{font:2.1em/1.12 Georgia} h2{font-size:1.2em}
 nav{position:sticky;top:0;background:white;padding:8px 0;display:flex;flex-wrap:wrap;align-items:center;gap:.4em;border-block:1px solid #c6d7de}
 button{min-height:44px;border:none;padding:8px 12px;font:600 .9em system-ui;color:white;background:${profiles[slug][0]};border-radius:.45em;cursor:pointer}
 button:disabled{background:#526472}
 input{height:22px;width:22px;margin:3px 12px 0 0;flex-shrink:0;accent-color:${profiles[slug][0]}}
 label{display:flex;align-items:flex-start;cursor:pointer;min-height:44px;padding:.5em 0}
 label:has(:checked){background:${profiles[slug][1]}}
 article{border-bottom:1px solid #ccdadf}
 .key,.line{display:none}
 @media print{
 body{padding:0;font-size:12pt}
 nav,aside,article:not(:has(:checked)),section:not(:has(:checked)),input,h2{display:none}
 article{break-inside:avoid;border:none}
 .line{display:block;margin-bottom:2em}
 .key{background:#f1f5fa;padding:10px}
 body.answers .key{display:block}
 body.answers .line{display:none}
 body.answers h1::after{content:' · Key'}
 body:not(.answers) article{padding-bottom:1.15in;border-bottom:1px dotted #94adb9}
 }
 </style>
 <body>
 <h1>${esc(book.title)}</h1>
 <div class="line">Name _____________________ &nbsp; Date ____________<p>Show how you reached each answer. Include units and justify assumptions.</p></div>
 <aside><h2>Teacher assessment builder</h2><p>Choose questions from any unit. Print a student copy and matching key, or save each as a PDF. Keep this web page with the teacher materials.</p>
 <p>Score one point for a valid method and one for a correct conclusion per item. Accept equivalent reasoning.</p></aside>
 <nav><button id="quiz" disabled>Print questions</button><button id="key" disabled>Print key</button><button id="clear">Clear</button><output aria-live="polite">0 selected</output></nav>
 ${units.map((u, i) => "<section><h2>" + esc(i + 1 + " · " + u.title) + "</h2>" + u.assessment.map(([q, a, r], j) => '<article><label><input type="checkbox"><span><b>' + (i + 1) + "." + (j + 1) + "</b> &nbsp;" + esc(q) + '</span></label><div class="key"><b>' + esc(a) + "</b> " + esc(r) + "</div></article>").join("") + "</section>").join("")}
 <script>
 const buttons=document.querySelectorAll('#key,#quiz')
 function update(){
 const n=document.querySelectorAll('input:checked').length
 document.querySelector('output').textContent=n+' selected'
 buttons.forEach(b=>b.disabled=!n)
 }
 document.addEventListener('change',update)
 document.querySelector('#clear').onclick=()=>{document.querySelectorAll('input').forEach(c=>c.checked=false);update()}
 buttons.forEach(b=>b.onclick=()=>{document.body.classList.toggle('answers',b.id==='key');window.print()})
 window.addEventListener('afterprint',()=>document.body.classList.remove('answers'))
 window.addEventListener('pageshow',update)
 </script></body></html>`;
}
