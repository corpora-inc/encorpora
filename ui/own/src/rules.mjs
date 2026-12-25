// What a product must not make for itself, because the house has the part. Each rule says which part to take, in one line.
// A rule is here only when it can be told from the source without guessing: what has to be seen on a screen is judged by ../../check.

/** @typedef {{ prop: string, value: string, line: number }} Decl */
/** @typedef {{ selector: string, at: string[], line: number, decls: Decl[], inside?: string | undefined }} Block  `inside`: the selector it is nested in */
/** @typedef {{ rule: string, line: number, text: string, from?: number, of?: string }} Hit  `from`: the line its block begins on; `of`: its selector */

/** The rules. `take`: what to use instead. `parts`: the files under ui/parts/src it names (a test holds that they are there). */
export const RULES = {
  scroller: { is: "a scrolling region of its own", take: "AppShell's one region, or Sheet or Dialog, which scroll inside themselves", parts: ["AppShell.tsx", "Sheet.tsx", "Dialog.tsx"] },
  bar: { is: "a fixed or sticky bar of its own", take: "AppShell's top and foot; Toast for a message; Sheet for a panel", parts: ["AppShell.tsx", "Toast.tsx", "Sheet.tsx"] },
  "type-size": { is: "a type size of its own", take: "a step of the type scale, var(--ui-text-...) or the product's own token for it", parts: ["styles/tokens.css"] },
  edge: { is: "a coloured edge down one side", take: "a plain ground (a wash) for what is chosen, and the word for what it is", parts: [] },
  modal: { is: "a dialog of its own", take: "Dialog for a question, Sheet for a panel", parts: ["Dialog.tsx", "Sheet.tsx"] },
  "browser-dialog": { is: "a browser's own dialog", take: "Dialog for a question, Toast for a message", parts: ["Dialog.tsx", "Toast.tsx"] },
  spinner: { is: "a spinner", take: "Button's busy for a press; for a screen, the place of what is coming, at its size", parts: ["Button.tsx"] },
  "scroll-bar": { is: "a scroll bar styled by hand", take: "the house's: leave the bar as it is", parts: [] },
  viewport: { is: "a screen's height or keyboard measured by hand", take: "AppShell, or var(--ui-view) and var(--ui-keyboard) from watchViewport()", parts: ["AppShell.tsx", "viewport.ts"] },
};

const NUMBER = /(?<![\w.#-])(\d+(?:\.\d*)?|\.\d+)(px|rem|em|pt|vw|vh|vmin|vmax|cqw|cqi|cqh|cqb|cqmin|cqmax|%)(?![\w%])/g;

/** `var(...)` with its fallback, taken out: what is left is what the product wrote itself. */
function bare(/** @type {string} */ value) {
  let out = "", depth = 0;
  for (let i = 0; i < value.length; i++) {
    if (depth === 0 && value.startsWith("var(", i)) { depth = 1; i += 3; continue; }
    if (depth > 0) { if (value[i] === "(") depth++; else if (value[i] === ")") depth--; continue; }
    out += value[i];
  }
  return out;
}

/** A size written as a number. Not one: a token, `inherit`, a size relative to the text round it (`em`, `%`), and in `max()` the 16 px a field's text may not go under. */
export function rawSize(/** @type {string} */ value) {
  const left = bare(value.toLowerCase()).replace(/max\([^()]*\)/g, (m) => m.replace(/(?<![\w.])(?:16px|1rem)(?![\w.])/g, ""));
  for (const [, n, unit] of left.matchAll(NUMBER)) if (Number(n) > 0 && unit !== "em" && unit !== "%") return true;
  return false;
}

/** A width in px, 0 where none is written. */
const px = (/** @type {string} */ v) => {
  const m = /(?<![\w.#-])(\d+(?:\.\d*)?|\.\d+)(px|rem|em)(?!\w)/.exec(v);
  if (m) return Number(m[1]) * (m[2] === "px" ? 1 : 16);
  return /\b(thick|medium)\b/.test(v) ? 3 : 0;
};
const unseen = (/** @type {string} */ v) => /\b(none|hidden|transparent)\b/.test(v);
const plain = (/** @type {string} */ v) => v.toLowerCase().replace(/\s*!important$/, "");

/** The last thing a selector names: `.a .b > pre` is `pre`; `:global(pre)` is too, and `&:hover` is what it is nested in. */
function named(/** @type {Block} */ block, /** @type {RegExp} */ what) {
  const open = (/** @type {string} */ s) => s.replace(/:(?:global|local|where|is)\(([^()]*)\)/g, "$1").trim().split(/[\s>+~]+/).pop() ?? "";
  const inside = open(block.inside?.split(",")[0] ?? "");
  return block.selector.split(",").every((s) => { const last = open(s); return what.test(last.startsWith("&") ? inside : last); });
}

/** The faults of one block of a stylesheet, or of one style object. `sizes`: the custom properties the product uses as type sizes. */
export function judgeBlock(/** @type {Block} */ block, /** @type {Set<string>} */ sizes = new Set()) {
  /** @type {Hit[]} */
  const hits = [];
  // Paper: `@media print` alone, not `print, screen`.
  if (block.at.some((a) => /^@page\b/.test(a) || /^@media\s+(?:only\s+)?print\b[^,]*$/.test(a))) return hits;
  const of = block.selector.replace(/\s+/g, " ");
  const add = (/** @type {string} */ rule, /** @type {Decl} */ d) => hits.push({ rule, line: d.line, text: `${d.prop}: ${tidy(d.value)}`, from: block.line, of });
  const last = (/** @type {RegExp} */ p) => block.decls.filter((d) => p.test(d.prop)).at(-1);
  if (/::-webkit-scrollbar(?:-thumb|-track)?(?![\w-])/.test(of) && !block.decls.some((d) => /^(?:display|width|height)$/.test(d.prop) && /^(?:none|0(?:px)?)$/.test(plain(d.value)))) hits.push({ rule: "scroll-bar", line: block.line, text: of.slice(of.indexOf("::-webkit-scrollbar")).split(/[\s,]/)[0] ?? "", from: block.line, of });
  const y = last(/^overflow(?:-y)?$/);
  if (y && scrolls(y.prop, plain(y.value)) && !named(block, /^(?:pre|code|textarea)(?![\w-])/)) add("scroller", y);
  for (const d of block.decls) {
    const v = plain(d.value);
    if (d.prop === "@apply") { for (const h of judgeClasses(d.value.split(/\s+/), d.line)) hits.push({ ...h, from: block.line, of }); continue; }
    if (d.prop === "position" && /^(?:-webkit-)?(?:fixed|sticky)$/.test(v) && !named(block, /^(?:th|thead)(?![\w-])/)) add("bar", d);
    if (d.prop === "font-size" || sizes.has(d.prop) ? rawSize(v) : d.prop === "font" && rawSize(bare(v).split("/")[0] ?? "")) add("type-size", d);
    if (d.prop === "scrollbar-color" ? v !== "auto" : d.prop === "scrollbar-width" && !/^(?:none|auto)$/.test(v)) add("scroll-bar", d);
    if (/^(?:max-)?height$/.test(d.prop) && /^100[dsl]?vh$/.test(v)) add("viewport", d);
  }
  const edge = leftEdge(block);
  if (edge) add("edge", edge);
  return hits;
}

/** One way of writing a value, so that a space added in moving it is no new thing. */
const tidy = (/** @type {string} */ v) => v.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/\s*\/\s*/g, " / ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();

/** Scrolls up and down. Sideways alone (a wide table, a row of pictures) has no part and is not judged. */
function scrolls(/** @type {string} */ prop, /** @type {string} */ v) {
  const both = v.split(/\s+/);
  return /^(?:auto|scroll)$/.test((prop === "overflow" ? both[1] : undefined) ?? both[0] ?? "");
}

/** The declaration that draws a line down the left side alone, or thicker than on the others. */
function leftEdge(/** @type {Block} */ block) {
  let left = 0, others = 0;
  /** @type {Decl | undefined} */
  let by;
  for (const d of block.decls) {
    const v = plain(d.value), w = px(v);
    if (d.prop === "border") { left = unseen(v) ? 0 : w; others = w; by = undefined; }
    else if (/^border-(?:left|inline-start)(?:-width)?$/.test(d.prop)) { left = unseen(v) ? 0 : w; by = d; }
    else if (/^border-(?:left|inline-start)-(?:color|style)$/.test(d.prop)) { if (unseen(v)) left = 0; }
    else if (/^border-(?:top|right|bottom|inline-end|block|block-start|block-end)(?:-width)?$/.test(d.prop)) others = Math.max(others, w && unseen(v) ? 99 : w); // a clear side with a width: a triangle
    else if (/^border-inline(?:-width)?$/.test(d.prop)) { left = others = w; by = undefined; }
    else if (d.prop === "border-width") {
      const all = v.split(/\s+/).map(px), four = [all[0] ?? 0, all[1] ?? all[0] ?? 0, all[2] ?? all[0] ?? 0, all[3] ?? all[1] ?? all[0] ?? 0];
      left = four[3] ?? 0; others = Math.max(...four.slice(0, 3)); by = d;
    }
  }
  if (by && left >= 2 && left > others) return by;
  return block.decls.find((d) => d.prop === "box-shadow" && shadows(plain(d.value)).some((one) => {
    if (!/\binset\b/.test(one) || unseen(one)) return false;
    const [x = 0, down = 0, blur = 0] = [...one.replace(/\([^)]*\)/g, "").matchAll(/(?<![\w.#])-?(?:\d+(?:\.\d*)?|\.\d+)(?:px|rem|em)?(?![\w%])/g)].map((m) => (m[0].startsWith("-") ? -1 : 1) * px(m[0].replace("-", "")));
    return x >= 2 && down === 0 && blur <= 1;
  }));
}
function shadows(/** @type {string} */ v) {
  const out = [""];
  let depth = 0;
  for (const c of v) { if (c === "(") depth++; else if (c === ")") depth--; if (c === "," && depth === 0) out.push(""); else out[out.length - 1] += c; }
  return out;
}

/** The faults of one element's utility classes, in whatever order they stand. */
export function judgeClasses(/** @type {string[]} */ classes, /** @type {number | ((i: number) => number)} */ at) {
  const all = classes.map((c) => c.replace(/^(?:[\w-]+(?:\[[^\]]*\])?:)*/, "").replace(/^!|!$/g, ""));
  const has = (/** @type {RegExp} */ p) => all.some((c) => p.test(c));
  const still = has(/^overflow-y-hidden$/), framed = has(/^border(?:-[lxs])?-transparent$|^border-(?:r|e|x)-[248]$|^border-[248]$/);
  const placed = has(/^-?(?:inset|top|bottom|left|right|start|end|z)-(?:\d|\[|[xy]-|full$|px$|auto$)/);
  /** @type {Hit[]} */
  const hits = [];
  all.forEach((c, i) => {
    const rule = /^overflow(?:-y)?-(?:auto|scroll)$/.test(c) && !still ? "scroller"
      : /^(?:fixed|sticky)$/.test(c) && placed ? "bar"
      : /^text-\[(?:[\d.]+(?:px|rem|vw)|(?:clamp|min|max|calc)\()/.test(c) ? "type-size"
      : /^border-[ls]-(?:[248]|\[(?:[2-9]|\d\d)px\])$/.test(c) && !framed ? "edge"
      : c === "animate-spin" ? "spinner"
      : /^(?:max-)?h-(?:screen|dvh|svh|\[100[dsl]?vh\])$/.test(c) ? "viewport" : undefined;
    if (rule) hits.push({ rule, line: typeof at === "number" ? at : at(i), text: c });
  });
  return hits;
}

/** A turn that goes on for ever, by its name or by what it does. `runs`: every animation the sheet sets. */
export function isSpin(/** @type {string} */ name, /** @type {Block[]} */ steps, /** @type {string[]} */ runs) {
  const mine = runs.filter((r) => r.split(/[\s,]+/).includes(name)), forever = mine.some((r) => /\binfinite\b/.test(r));
  if (/spin|loader/i.test(name)) return forever || mine.length === 0;
  const all = steps.flatMap((s) => s.decls);
  return forever && all.length > 0 && all.every((d) => /^(?:transform|rotate|opacity)$/.test(d.prop)) && all.some((d) => /(?:360deg|1turn)/.test(d.value)) && !all.some((d) => /translate|scale/.test(d.value));
}
