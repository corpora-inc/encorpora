// Reads a file for the rules: a stylesheet into its blocks, code by code.mjs, and the exceptions written beside them.
import { judgeCode } from "./code.mjs";
import { isSpin, judgeBlock } from "./rules.mjs";

/** @typedef {import("./rules.mjs").Block} Block */
/** @typedef {import("./rules.mjs").Hit} Hit */

/** A stylesheet's blocks, with nesting. Comments are passed over; a mistake in the sheet ends in fewer blocks, never in an error.
 *  `slashes`: `//` begins a comment, as in SCSS. */
export function blocks(/** @type {string} */ css, first = 1, slashes = false) {
  /** @type {Block[]} */
  const out = [];
  /** @type {Block[]} */
  const open = [];
  let line = first, from = first, word = "", begun = false;
  const add = (/** @type {string} */ s) => { word += s; };
  const string = (/** @type {number} */ i) => { // to the mark that closes it, or the end of its line
    const mark = css[i];
    let k = i + 1;
    while (k < css.length && css[k] !== mark && css[k] !== "\n") k += css[k] === "\\" ? 2 : 1;
    return css[k] === "\n" ? k - 1 : Math.min(k, css.length - 1);
  };
  const flush = () => {
    const top = open.at(-1), one = word.trim(), colon = one.indexOf(":");
    if (top && one.startsWith("@apply ")) top.decls.push({ prop: "@apply", value: one.slice(7).trim(), line: from });
    else if (top && colon > 0) {
      const prop = one.slice(0, colon).trim();
      if (/^[\w-]+$/.test(prop)) top.decls.push({ prop: prop.startsWith("--") ? prop : prop.toLowerCase(), value: one.slice(colon + 1).trim().replace(/\s+/g, " "), line: from });
    }
    word = ""; begun = false;
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i] ?? "";
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2), stop = end < 0 ? css.length : end + 2;
      for (let k = i; k < stop; k++) if (css[k] === "\n") line++;
      i = stop - 1;
      continue;
    }
    if (slashes && c === "/" && css[i + 1] === "/" && css[i - 1] !== ":") { const end = css.indexOf("\n", i); i = (end < 0 ? css.length : end) - 1; continue; }
    if (!begun && /\S/.test(c) && !/[{};]/.test(c)) { begun = true; from = line; word = ""; }
    if (c === '"' || c === "'") { const k = string(i); add(css.slice(i, k + 1)); i = k; continue; }
    if (c === "(") { // url(data:...;...) holds semicolons that end nothing
      let depth = 0, k = i;
      for (; k < css.length; k++) {
        const d = css[k];
        if (d === '"' || d === "'") { k = string(k); continue; }
        if (d === "\n") line++;
        if (d === "(") depth++;
        else if (d === ")" && --depth === 0) break;
      }
      add(css.slice(i, k + 1).replace(/\s+/g, " "));
      i = k;
      continue;
    }
    if (c === "{") {
      const selector = word.trim(), top = open.at(-1), at = selector.startsWith("@");
      const block = { selector, at: [...(top?.at ?? []), ...(at ? [selector] : [])], line: begun ? from : line, decls: [], inside: top && !top.selector.startsWith("@") ? top.selector : top?.inside };
      out.push(block);
      open.push(block);
      word = ""; begun = false;
      continue;
    }
    if (c === "}") { flush(); open.pop(); continue; }
    if (c === ";") { flush(); continue; }
    if (c === "\n") line++;
    add(c);
  }
  return out;
}

/** The faults of a stylesheet that begins on a line. */
function judgeSheet(/** @type {string} */ css, /** @type {Set<string>} */ sizes, first = 1, slashes = false) {
  const all = blocks(css, first, slashes), found = all.flatMap((b) => (/^@(?:-webkit-)?keyframes\b/.test(b.at.at(-1) ?? "") ? [] : judgeBlock(b, sizes)));
  // What stands straight in `@media { :hover-less { } }` belongs to the block round it: `.a { @media (...) { overflow: auto } }`.
  const runs = all.flatMap((b) => b.decls.filter((d) => /^(?:-webkit-)?animation/.test(d.prop)).map((d) => (d.prop.endsWith("animation") ? d.value : b.decls.filter((x) => /animation/.test(x.prop)).map((x) => x.value).join(" "))));
  for (const b of all) {
    const name = /^@(?:-webkit-)?keyframes\s+(\S+)/.exec(b.selector)?.[1];
    if (name && isSpin(name, all.filter((s) => s !== b && s.at.at(-1) === b.selector), runs)) found.push({ rule: "spinner", line: b.line, text: `@keyframes ${name}` });
  }
  return found;
}

/** `ui-own <rule>: <why>` in a comment: it speaks for its own line, or for the line or the block that begins just under it. */
export function excuses(/** @type {string} */ text) {
  /** @type {Map<number, { rule: string, why: string, line: number }[]>} */
  const by = new Map();
  if (!text.includes("ui-own ")) return by;
  text.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(/\bui-own ([\w-]+):[ \t]*(.*?)(?:\*\/|-->|$)/g)) {
      const one = { rule: m[1] ?? "", why: (m[2] ?? "").trim(), line: i + 1 };
      const before = line.slice(0, m.index);
      // A comment with nothing before it speaks for what comes next.
      const at = /^\s*(?:\{?\/\*+|\/\/+|<!--|\*)?\s*$/.test(before) ? [i + 1, i + 2] : [i + 1];
      for (const n of at) by.set(n, [...(by.get(n) ?? []), one]);
    }
  });
  return by;
}

const SHEET = /\.s?css$/;
/** A file that is one drawing: words in it are in the drawing's own units. */
const DRAWN = /(?:Figure|Illustration|Diagram|Chart|Plot|Graph)s?\.[jt]sx?$/;
/** The files the rules read. */
export const READS = /\.(?:css|scss|tsx|jsx|ts|js|mjs|html|astro|svelte|vue)$/;

/** A file's faults: those that stand, and those a line beside them gives a reason for. A file a tool wrote, or that is no text, has none.
 *  `sizes`: the custom properties the product uses as type sizes.
 *  @returns {{ hits: Hit[], excused: (Hit & { why: string })[] }} */
export function judge(/** @type {string} */ path, /** @type {string} */ text, /** @type {Set<string>} */ sizes = new Set()) {
  if (text.includes("\0") || /@generated\b|\bDO NOT EDIT\b/.test(text.slice(0, 600))) return { hits: [], excused: [] };
  const found = SHEET.test(path) ? judgeSheet(text, sizes, 1, path.endsWith(".scss")) : judgeCode(text, (css, line) => judgeSheet(css, sizes, line), DRAWN.test(path));
  const why = excuses(text);
  /** @type {Hit[]} */
  const hits = [];
  /** @type {(Hit & { why: string })[]} */
  const excused = [];
  for (const h of found) {
    const e = [...(why.get(h.line) ?? []), ...(h.from === undefined ? [] : (why.get(h.from) ?? []))].find((x) => x.rule === h.rule && x.why.split(/\s+/).length >= 3);
    if (e) excused.push({ ...h, why: e.why });
    else hits.push(h);
  }
  return { hits, excused };
}

/** The custom properties a line of a stylesheet uses as a type size: a raw number in their definition is a type size too. One that a size is worked
 *  out from (`calc(var(--orb) * 0.4)`) is something else's size. */
export function sizeNames(/** @type {string} */ css) {
  /** @type {Set<string>} */
  const names = new Set();
  for (const m of css.matchAll(/(?<![\w-])font(?:-size)?\s*:([^;{}]*)/g)) {
    // In `font: 600 var(--size)/1.2 var(--family)` the size is before the slash.
    const size = m[0].startsWith("font-size") ? (m[1] ?? "") : (m[1] ?? "").includes("/") ? (m[1] ?? "").split("/")[0] ?? "" : "";
    const name = /(?:^|\s)var\(\s*(--[\w-]+)[^()]*\)\s*$/.exec(size.trim())?.[1];
    if (name) names.add(name);
  }
  return names;
}
