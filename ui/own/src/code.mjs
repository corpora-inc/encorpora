// Reads code and markup for the rules: the stylesheets inside it, the style objects, the class lists, the dialogs. It looks only where a style is
// written (a <style>, a string that is a stylesheet, style={{ }}, className, class), so prose and data that hold the same words are passed over.
import { judgeBlock, judgeClasses } from "./rules.mjs";

/** @typedef {import("./rules.mjs").Hit} Hit */
/** @typedef {import("./rules.mjs").Decl} Decl */

/** One pass: comments blanked, and every string with its place. A string of one line ends at the line, since the words of a page hold apostrophes. */
export function scan(/** @type {string} */ code) {
  /** @type {{ at: number, end: number, quote: string }[]} */
  const strings = [];
  /** @type {[number, number][]} */
  const notes = [];
  /** @type {number[]} */
  const holes = []; // the depth at which each open `${` of a template ends
  /** @type {number[]} */
  const templates = [];
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === "/" && code[i + 1] === "*") { const end = code.indexOf("*/", i + 2), to = end < 0 ? code.length : end + 2; notes.push([i, to]); i = to - 1; continue; }
    if (c === "/" && code[i + 1] === "/" && code[i - 1] !== ":") { const end = code.indexOf("\n", i), to = end < 0 ? code.length : end; notes.push([i, to]); i = to - 1; continue; }
    if (c === "<" && code.startsWith("<!--", i)) { const end = code.indexOf("-->", i), to = end < 0 ? code.length : end + 3; notes.push([i, to]); i = to - 1; continue; }
    if (c === '"' || c === "'") {
      let k = i + 1;
      while (k < code.length && code[k] !== c && code[k] !== "\n") k += code[k] === "\\" ? 2 : 1;
      if (code[k] === c) { strings.push({ at: i + 1, end: k, quote: c }); i = k; }
      continue; // a mark with no partner on its line is an apostrophe
    }
    if (c === "{") depth++;
    if (c === "}") { if (holes.at(-1) === depth) { holes.pop(); i = template(i + 1); depth--; continue; } depth--; }
    if (c === "`") { templates.push(i + 1); i = template(i + 1); }
  }
  /** Reads a template on from `k` to its end or its next hole. */
  function template(/** @type {number} */ k) {
    for (; k < code.length; k++) {
      if (code[k] === "\\") { k++; continue; }
      if (code[k] === "`") { strings.push({ at: templates.pop() ?? k, end: k, quote: "`" }); return k; }
      if (code[k] === "$" && code[k + 1] === "{") { depth++; holes.push(depth); return k + 1; }
    }
    return k;
  }
  return { clean: blank(code, notes), strings };
}

/** The text with each of these places blanked, its lines kept. */
export function blank(/** @type {string} */ text, /** @type {[number, number][]} */ places) {
  let out = "", from = 0;
  for (const [a, b] of places.toSorted((x, y) => x[0] - y[0])) { if (a < from) continue; out += text.slice(from, a) + text.slice(a, b).replace(/[^\n]/g, " "); from = b; }
  return out + text.slice(from);
}

/** From an opening bracket to just after the one that closes it. */
function balanced(/** @type {string} */ text, /** @type {number} */ at) {
  const open = text[at], close = open === "{" ? "}" : ")";
  let depth = 0;
  for (let i = at; i < text.length && i < at + 20000; i++) { if (text[i] === open) depth++; else if (text[i] === close && --depth === 0) return i + 1; }
  return at + 1;
}

/** A string that is a stylesheet, and one that is a list of declarations. */
const SHEET = /[\w.#)\]*"'-]\s*\{[^{}]*?[\w-]+\s*:[^{};]+[;}]/;
const LIST = /(?:^|;)\s*(?:font|font-size|position|overflow|overflow-y|height|max-height|border-left|border-inline-start|box-shadow|scrollbar-width|scrollbar-color)\s*:\s*[^;{}]+(?:;|$)/;
/** Elements of a drawing: their words are as large as the drawing makes them, in its own units. */
const DRAWN = /^(?:text|tspan|g|svg|textPath|foreignObject)$/;

/** The faults of a file of code or markup.
 *  @param {string} text
 *  @param {(css: string, from: number) => Hit[]} sheet judges a stylesheet that begins on a line
 *  @param {boolean} drawn a file that is one drawing
 *  @returns {Hit[]} */
export function judgeCode(text, sheet, drawn = false) {
  const { clean, strings } = scan(text);
  /** @type {number[]} */
  const starts = [0];
  for (let i = clean.indexOf("\n"); i >= 0; i = clean.indexOf("\n", i + 1)) starts.push(i + 1);
  const lineOf = (/** @type {number} */ at) => { let a = 0, b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if ((starts[m] ?? 0) <= at) a = m; else b = m - 1; } return a + 1; };
  /** @type {Hit[]} */
  const hits = [];
  const taken = new Uint8Array(clean.length + 1);
  const free = (/** @type {number} */ at) => taken[at] === 0;
  const holesOut = (/** @type {string} */ css) => css.replace(/\$\{[^{}]*\}/g, (m) => `var(--x)${m.replace(/[^\n]/g, "")}`);

  for (const m of clean.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    const at = m.index + m[0].indexOf(">") + 1;
    hits.push(...sheet(holesOut((m[1] ?? "").replace(/^(\s*)\{\s*`/, "$1  ").replace(/`\s*\}(\s*)$/, "$1")), lineOf(at)));
    taken.fill(1, m.index, m.index + m[0].length);
  }
  for (const s of strings) {
    if (s.end - s.at < 12 || !free(s.at)) continue;
    const css = clean.slice(s.at, s.end);
    // Markup in a string is read as markup, below.
    if (/<[a-z]/i.test(css) || !SHEET.test(css)) continue;
    hits.push(...sheet(holesOut(css), lineOf(s.at)));
    taken.fill(1, s.at, s.end);
  }

  const block = (/** @type {Decl[]} */ decls, /** @type {number} */ line, noSizes = false) => {
    for (const h of judgeBlock({ selector: "", at: [], line, decls })) if (!((noSizes || drawn) && h.rule === "type-size")) hits.push(h);
  };
  const tagAt = (/** @type {number} */ at) => { const open = clean.lastIndexOf("<", at); return /^<([\w.]+)/.exec(clean.slice(open, open + 40))?.[1] ?? ""; };

  // Style objects: style={{ }}, one typed as CSSProperties, and Object.assign(element.style, { }).
  for (const m of clean.matchAll(/(?<![\w-])style=\{(?=\{)|\bCSSProperties\b[^={};]*=\s*(?=\{)|\bObject\.assign\(\s*[\w.$[\]!?]+\.style\s*,\s*(?=\{)|\bsatisfies\s+(?:React\.)?CSSProperties/g)) {
    const at = m.index + m[0].length;
    if (clean[at] !== "{" || !free(m.index)) continue;
    const end = balanced(clean, at);
    for (const o of objects(clean, at, end)) block(o.decls.map((d) => ({ ...d, line: lineOf(d.at) })), lineOf(o.at), m[0].startsWith("style") && DRAWN.test(tagAt(m.index)));
    taken.fill(1, m.index, end);
  }
  // element.style.position = "fixed"
  for (const m of clean.matchAll(/\.style\.([a-z]\w*)\s*=(?!=)\s*([^;\n]+)/gi)) if (m[1] !== "cssText") block(values(m[2] ?? "").map((value) => ({ prop: kebab(m[1] ?? ""), value: sized(m[1] ?? "", value), line: lineOf(m.index) })), lineOf(m.index));
  // style="..." in markup, and a string that is a list of declarations.
  for (const m of clean.matchAll(/(?<![\w-])style=(["'])((?:(?!\1).)*)\1/g)) if (free(m.index)) { block(declarations(m[2] ?? "", lineOf(m.index)), lineOf(m.index), DRAWN.test(tagAt(m.index))); taken.fill(1, m.index, m.index + m[0].length); }
  for (const s of strings) if (s.end - s.at < 20000 && free(s.at)) { const css = clean.slice(s.at, s.end); if (!/<[a-z]/i.test(css) && LIST.test(css)) block(declarations(holesOut(css), lineOf(s.at)), lineOf(s.at)); }

  // Class lists: class and className, whatever they hold, and the helpers that join classes.
  let past = 0;
  for (const m of clean.matchAll(/(?<![\w-])class(?:Name)?=(?=["'{])|(?<![\w.$])(?:cn|clsx|cva|cx|tv|twMerge|classNames)(?=\()/g)) {
    if (m.index < past) continue;
    const at = m.index + m[0].length, c = clean[at] ?? "";
    past = c === "{" || c === "(" ? balanced(clean, at) : Math.max(at + 1, clean.indexOf(c, at + 1) + 1);
    /** @type {{ word: string, at: number }[]} */
    const words = [];
    const read = (/** @type {number} */ a, /** @type {number} */ b) => { for (const w of clean.slice(a, b).matchAll(/[^\s"'`]+/g)) words.push({ word: w[0], at: a + w.index }); };
    if (c === "{" || c === "(") { for (const s of within(strings, at, past)) read(s.at, s.end); } else read(at + 1, past - 1);
    hits.push(...judgeClasses(words.map((w) => w.word), (i) => lineOf(words[i]?.at ?? at)).map((h) => ({ ...h, from: lineOf(m.index) })));
  }

  const find = (/** @type {string} */ rule, /** @type {RegExp} */ what) => { for (const m of clean.matchAll(what)) hits.push({ rule, line: lineOf(m.index), text: m[0].replace(/\s+/g, " ").trim() }); };
  find("modal", /(?<![\w-])role\s*=\s*(?:\{\s*)?["'](?:alert)?dialog["']/g);
  find("modal", /<dialog(?=[\s>])|\.showModal\(/g);
  find("modal", /from\s+["'](?:@radix-ui\/react-(?:alert-)?dialog|vaul|react-modal)["']/g);
  find("modal", /import\s*\{[^{}]*\b(?:Dialog|AlertDialog|Modal|Drawer)\b[^{}]*\}\s*from\s*["'](?:@headlessui\/react|@mui\/material|@chakra-ui\/react|radix-ui|antd)["']/g);
  find("browser-dialog", /(?<![\w.$])window\.(?:alert|confirm|prompt)\(/g);
  // The bare call is the browser's own unless the file has one of that name.
  for (const name of ["alert", "confirm", "prompt"]) if (!new RegExp(`(?:function|const|let|var|import[^;]*[{,]|[({,])\\s*${name}\\b(?!\\()|function\\s+${name}\\b`).test(clean)) find("browser-dialog", new RegExp(`(?<![\\w.$]|function )${name}\\((?=\\s*["'\`])`, "g"));
  find("viewport", /\bvisualViewport\b(?!\s*(?:\?\.|\.)\s*scale\b)/g);
  return hits;
}

/** The strings that stand between two places. They are in the order they end in. */
function within(/** @type {{ at: number, end: number, quote: string }[]} */ strings, /** @type {number} */ from, /** @type {number} */ to) {
  let a = 0, b = strings.length;
  while (a < b) { const m = (a + b) >> 1; if ((strings[m]?.end ?? 0) < from) a = m + 1; else b = m; }
  /** @type {{ at: number, end: number, quote: string }[]} */
  const out = [];
  for (let i = a; i < strings.length && (strings[i]?.end ?? 0) <= to; i++) { const s = strings[i]; if (s && s.at >= from) out.push(s); }
  // A string inside a template's hole is read with the template.
  return out.filter((s) => !out.some((o) => o !== s && o.quote === "`" && o.at <= s.at && o.end >= s.end));
}

const kebab = (/** @type {string} */ name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^(webkit|moz|ms)-/, "-$1-");
/** A bare number is px where the property is a length. */
const sized = (/** @type {string} */ prop, /** @type {string} */ v) => (/^\d*\.?\d+$/.test(v) && !/^(?:zIndex|opacity|flex|flexGrow|flexShrink|fontWeight|lineHeight|order|scale|zoom)$/.test(prop) ? `${v}px` : v);
/** What an expression can come to, as far as it is written out: a string, a number, or each arm of a choice. */
function values(/** @type {string} */ v) {
  const one = v.trim().replace(/\s+as\s+\w+$/, "");
  if (/^\d*\.?\d+$/.test(one)) return [one];
  const all = [...one.matchAll(/(?<![=!]=\s*|\w)(["'`])((?:(?!\1).)*)\1/g)].map((m) => (m[2] ?? "").replace(/\$\{[^{}]*\}/g, "var(--x)"));
  // The last one counts, as in a sheet: of two arms, the one that scrolls.
  return all.sort((a, b) => Number(/\b(?:auto|scroll)$/.test(a)) - Number(/\b(?:auto|scroll)$/.test(b)));
}

/** The objects of a style, each with its own declarations. */
function objects(/** @type {string} */ text, /** @type {number} */ from, /** @type {number} */ to) {
  /** @type {{ at: number, decls: { prop: string, value: string, at: number }[] }[]} */
  const out = [{ at: from, decls: [] }];
  let key = "", at = from, word = "", depth = 0, quote = "";
  const put = () => { if (key) for (const v of values(word)) out[0]?.decls.push({ prop: kebab(key), value: sized(key, v), at }); key = ""; word = ""; };
  for (let i = from + 1; i < to - 1; i++) {
    const c = text[i] ?? "";
    if (quote) { word += c; if (c === quote) quote = ""; continue; }
    if (c === '"' || c === "'" || c === "`") { quote = c; word += c; continue; }
    if (c === "{" && depth === 0 && !word.trim()) { const end = balanced(text, i); out.push(...objects(text, i, end)); key = ""; word = ""; i = end - 1; continue; }
    if (/[([{]/.test(c)) depth++;
    if (/[)\]}]/.test(c)) depth--;
    if (c === ":" && depth === 0 && !key) { key = word.trim().replace(/["']/g, ""); word = ""; at = i; if (!/^[\w-]+$/.test(key)) key = ""; continue; }
    if (c === "," && depth === 0) { put(); continue; }
    word += c;
  }
  put();
  return out;
}

/** `position: fixed; top: 0` */
function declarations(/** @type {string} */ list, /** @type {number} */ line) {
  /** @type {Decl[]} */
  const out = [];
  let at = line;
  for (const one of list.split(";")) {
    const colon = one.indexOf(":"), lead = /^\s*/.exec(one)?.[0].split("\n").length ?? 1;
    if (colon > 0) out.push({ prop: one.slice(0, colon).trim().toLowerCase(), value: one.slice(colon + 1).trim(), line: at + lead - 1 });
    at += one.split("\n").length - 1;
  }
  return out;
}
