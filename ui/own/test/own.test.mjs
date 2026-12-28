// Each rule finds its fault and passes what only looks like it; a change is judged by what it adds; the command says it in a repository.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { added } from "../src/compare.mjs";
import { judge, sizeNames } from "../src/read.mjs";
import { RULES } from "../src/rules.mjs";
import { products } from "../src/scope.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const css = (/** @type {string} */ text) => judge("a/x.css", text).hits.map((h) => h.rule);
const tsx = (/** @type {string} */ text, path = "a/X.tsx") => judge(path, text).hits.map((h) => h.rule);

/** @type {[string, string[], string[]][]} rule, what fails, what passes */
const SHEETS = [
  ["scroller", [".a { overflow-y: auto }", ".a { overflow: scroll }", ".a { overflow: hidden auto }", "@media (min-width: 1px) { .a { .b { overflow: auto; } } }", ".a { OVERFLOW-Y: AUTO !important }"],
    [".a { overflow-x: auto }", ".a { overflow: auto hidden }", ".a { overflow: hidden }", "pre { overflow: auto }", ".note textarea { overflow-y: auto }", ":global(pre) { overflow: auto }", ".a { overflow: auto; overflow-y: hidden }", "/* .a { overflow: auto } */"]],
  ["bar", [".a { position: sticky; top: 0 }", ".a { position: fixed }", ".a { position: -webkit-sticky }"], [".a { position: relative }", ".t thead th { position: sticky }", ".sticky { color: red }", "th { &:first-child { position: sticky } }", ".t :global(th) { position: sticky }"]],
  ["type-size", [".a { font-size: 13px }", ".a { font-size: clamp(1rem, 2vw, 3rem) }", ".a { font: 600 13px/1.2 var(--f) }", ".a { font-size: calc(var(--text) * 1.1 + 1px) }", ".a { font-size: min(var(--t), 16px) }", ".a { font-size: calc(var(--text) + 1px) }", ".a { font-size: .8rem }"],
    [".a { font-size: var(--t) }", ".a { font-size: var(--t, 13px) }", ".a { font: 600 var(--t)/1.2 var(--f) }", ".a { font-size: max(16px, var(--t)) }", ".a { font-size: 0.8em }", ".a { font-size: inherit }", ".a { font-size: 0 }", ".a { font: var(--t)/24px var(--f) }", "@media only print { .a { font-size: 9pt } }", "@media print { .a { font-size: 9pt } }", ":root { --gap: 11px }"]],
  ["edge", [".a { border-left: 3px solid red }", ".a { border: 1px solid grey; border-left: 4px solid red }", ".a { border-inline-start-width: 2px }", ".a { border-width: 0 0 0 3px }", ".a { box-shadow: inset 3px 0 0 var(--c) }", ".a { box-shadow: 0 1px 2px rgb(0 0 0 / 0.1), inset 3px 0 var(--c) }", ".a { border: 2px solid grey; border-left: 6px solid red }", ".a { border-width: 1px 1px 1px 4px }"],
    [".a { border-left: 1px solid grey }", ".a { border-left: 8px solid transparent }", ".a { border-left: 6px solid red; border-top: 4px solid transparent }", ".a { box-shadow: inset 0 3px 0 var(--c) }", ".a { box-shadow: inset 0 0 0 2px var(--c) }", ".a { border-left: 0 }", ".a { box-shadow: 3px 0 0 red }", ".a { box-shadow: inset 3px 0 0 transparent }", ".a { border: 3px solid red }"]],
  ["spinner", ["@keyframes account-spin { to { opacity: 1 } }", "@keyframes r { to { transform: rotate(360deg); opacity: 1 } } .a { animation: r 1s linear infinite }"], ["@keyframes coin { to { transform: rotate(360deg) } } .a { animation: coin 1s }", "@keyframes rise { from { transform: translateY(4px) } }", "@keyframes orbit { to { transform: rotate(360deg) translateX(4px) } }"]],
  ["scroll-bar", [".a::-webkit-scrollbar { width: 4px }", ".a { scrollbar-width: thin }", ".a { scrollbar-color: red blue }", ".a::-webkit-scrollbar-thumb { background: red }"], [".a::-webkit-scrollbar { display: none }", ".a { scrollbar-color: auto }", ".a { scrollbar-width: none }", ".a { scrollbar-gutter: stable }"]],
  ["viewport", [".a { height: 100dvh }", ".a { max-height: 100vh }"], [".a { min-height: 100vh }", ".a { height: 100% }", ".a { height: 50vh }"]],
];
for (const [rule, bad, good] of SHEETS) {
  test(`${rule}: a stylesheet`, () => {
    for (const one of bad) assert.deepEqual(css(one), [rule], one);
    for (const one of good) assert.deepEqual(css(one), [], one);
  });
}

/** @type {[string, string[], string[]][]} */
// biome-ignore-start lint/suspicious/noTemplateCurlyInString: source, as text
const CODE = [
  ["scroller", ['<p style={{ overflowY: "auto" }} />', '<p className="flex-1 overflow-y-auto" />', '<p style="overflow: auto">', 'const s = ".a{overflow:auto}"', '<p style={{ overflowY: open ? "auto" : "hidden" }} />', "<p style={{\n  overflowY:\n    'auto'\n}} />", 'node.style.overflowY = "auto"', "<p className={`a overflow-y-auto\n b`} />", 'const s: CSSProperties = { overflow: "hidden auto" }', "<style>.a { overflow: auto }</style>", "<style>{`.a { overflow: auto; width: ${w}px }`}</style>", '<p className={cn("a", on && "!overflow-y-auto")} />'],
    ['<p style={{ overflowX: "auto" }} />', '<p className="overflow-x-auto" />', "// overflow: auto", "{/* overflow: auto; */}", 'const copy = "Try overflow-y-auto here"', "<style>pre { overflow: auto }</style>"]],
  ["bar", ['<p style={{ position: "fixed" }} />', '<p className="fixed inset-0" />', '<p className="z-10 sticky top-0" />', '<p className="md:fixed md:bottom-0" />', '<p className="inset-0 z-40 fixed" />', '<p className={cn("fixed", "inset-0")} />', 'menu.style.position = "fixed"'], ['const chart = { position: "fixed" }', "<style>th { position: sticky }</style>", '<p className="fixed-width" />', "<p>The price is fixed at the top-level</p>", '<p title="fixed price" />']],
  ["type-size", ["<p style={{ fontSize: 13 }} />", '<p style={{ fontSize: "1.1rem" }} />', '<p className="text-[13px]" />', '<p style="font-size:13px">', "<p style={{ fontSize: 14\n}} />", '<p style={{ fontSize: "clamp(14px, 2vw, 24px)" }} />', '<p className="text-[clamp(14px,2vw,26px)]" />', 'el.style.cssText = "top:0;font-size:13px"'], ['<text style={{ fontSize: 22 }} />', "const chart = { fontSize: 14 }", "<style>@media print { p { font-size: 10pt } }</style>", '<p style={{ fontSize: "var(--t)" }} />', '<text fontSize="22" />', '<p className="text-sm" />']],
  ["edge", ['<p style={{ borderLeft: "3px solid red" }} />', '<p className="border-l-4 pl-2" />'], ['<p className="border-l pl-2" />', '<p style={{ borderLeft: "1px solid red" }} />', '<p className="border-l-4 border-transparent" />', '<p className="border-l-4 border-r-4" />']],
  ["modal", ['<p role="dialog" />', "<dialog open>", "ref.current.showModal()", 'import * as D from "@radix-ui/react-dialog"', '<div role = "alertdialog">', 'import { Dialog } from "@headlessui/react"', '<input accept="image/*"/>\n<div role="dialog"/>\n{/* more */}'], ['<div data-role="dialog">', "<dialog-box>", 'import { Menu } from "@headlessui/react"', '<p role="group" />', "import { Dialog } from '../house'", '<button aria-haspopup="dialog" />']],
  ["browser-dialog", ['if (window.confirm("Sure?")) go()', 'alert("Saved")', 'if (!confirm("Discard?")) return'], ["confirm(order)", "this.window.alert(1)", 'function prompt(a) {}\nprompt("x")', 'import { confirm } from "./ask"\nconfirm("x")', 'dialog.confirm("x")', 'const f = ({ confirm }) => confirm("x")']],
  ["spinner", ['<i className="animate-spin" />'], ['<i className="animate-pulse" />']],
  ["viewport", ["window.visualViewport.height", '<p className="h-screen" />', '<p className="h-[100dvh]" />', '<p style={{ height: "100dvh" }} />'], ["window.visualViewport?.scale", '<p className="min-h-screen" />']],
];
// biome-ignore-end lint/suspicious/noTemplateCurlyInString: source, as text
for (const [rule, bad, good] of CODE) {
  test(`${rule}: code`, () => {
    for (const one of bad) assert.deepEqual([...new Set(tsx(one))], [rule], one);
    for (const one of good) assert.deepEqual(tsx(one), [], one);
  });
}

test("a drawing's own sizes are the drawing's", () => assert.deepEqual(tsx("<g style={{ fontSize: 22 }} />", "a/BarFigure.tsx"), []));

test("a reason beside the code lets it stand; a rule's name alone does not", () => {
  for (const one of [
    ".a { overflow: auto } /* ui-own scroller: the map pans in its own frame */",
    "/* ui-own scroller: the map pans in its own frame */\n.a { overflow: auto }",
    "/* ui-own scroller: the map pans in its own frame */\n.a {\n  color: red;\n  overflow: auto;\n}",
    ".a {\n  /* ui-own scroller: the map pans in its own frame */\n  overflow: auto;\n}",
  ]) {
    const { hits, excused } = judge("a/x.css", one);
    assert.deepEqual([hits.length, excused.length], [0, 1], one);
    assert.equal(excused[0]?.why, "the map pans in its own frame");
  }
  assert.deepEqual(css(".a { overflow: auto } /* ui-own scroller: */"), ["scroller"]);
  assert.deepEqual(css(".a { overflow: auto } /* ui-own scroller: needed */"), ["scroller"]);
  assert.deepEqual(css(".a { overflow: auto } /* ui-own bar: the map pans in its own frame */"), ["scroller"]);
  assert.deepEqual(css(".a { overflow: auto } /* ui-own scroller: the map pans in its own frame */\n.b { overflow: auto }"), ["scroller"]);
  assert.deepEqual(tsx('// ui-own scroller: the map pans in its own frame\n<p style={{ overflowY: "auto" }} />'), []);
});

test("a stylesheet is judged the same in its own file, in a page and in a string", () => {
  const one = "\n.a {\n  overflow: hidden auto;\n  font-size: clamp(14px, 1vw, 18px);\n  height: 100dvh;\n  scrollbar-width: thin;\n  box-shadow: inset 3px 0 red;\n}\n@keyframes spin { to { transform: rotate(1turn) } }\n";
  const seen = (/** @type {string} */ path, /** @type {string} */ text) => judge(path, text).hits.map((h) => `${h.line} ${h.rule}`).sort();
  const sheet = seen("a/x.css", one);
  assert.equal(sheet.length, 6);
  assert.deepEqual(seen("a/x.html", `<style>${one}</style>`), sheet);
  assert.deepEqual(seen("a/x.ts", `const css = \`${one}\`;`), sheet);
  assert.deepEqual(seen("a/x.vue", `<style scoped>${one}</style>`), sheet);
});
test("a token is a type size where it is used as one", () => {
  assert.deepEqual([...sizeNames(".a { font-size: var(--a) } .b { font: 600 var(--b)/1.2 var(--family) } .c { font-size: calc(var(--orb) * 0.4) } .d { font: 600 1rem var(--family) }")], ["--a", "--b"]);
});
test("each fault has its own line, and what a tool wrote has none", () => {
  assert.deepEqual(judge("a/X.tsx", '<p\n  className={cn(\n    "a",\n    "overflow-y-auto",\n  )}\n  style={{\n    top: 0,\n    position: "fixed",\n  }}\n/>').hits.map((h) => `${h.line} ${h.rule}`).sort(), ["4 scroller", "8 bar"]);
  assert.deepEqual(css("/* @generated */ .a { font-size: 13px }"), []);
  assert.deepEqual(css("\0.a { font-size: 13px }"), []);
});
test("long files are read in a moment", () => {
  const n = 40000, start = Date.now();
  judge("a/x.css", `${Array.from({ length: n }, (_, i) => `.c${i}`).join(",")}{overflow:auto}`);
  judge("a/x.css", `.a{box-shadow:${"0 0 red,".repeat(n)} inset 3px 0 red}`);
  judge("a/x.css", `.a{font-size:${"1".repeat(n)}ch}`);
  judge("a/x.ts", `const a=[${"'src/*',".repeat(n)}];`);
  judge("a/x.html", `<p class="${"overflow-y-auto ".repeat(n)}">`);
  added([{ was: side(".x{overflow:auto}".repeat(n)), now: side(".x{overflow:auto}".repeat(n)) }]);
  assert.ok(Date.now() - start < 5000, `${Date.now() - start} ms`);
});

test("a stylesheet that is broken, or odd, ends without an error", () => {
  assert.deepEqual(css('.a { background: url("photo(2.png"); overflow: auto } .b { font-size: 14px }'), ["scroller", "type-size"]);
  for (const one of ["", "}", ".a {", ".a { color: red", "/* open", ".a { background: url(data:image/png;base64,ab;c=) ; overflow: auto }", ".a { content: \"}\"; overflow: auto }"]) judge("a/x.css", one);
  assert.deepEqual(css(".a { background: url(data:image/png;base64,ab;c=) ; overflow: auto }"), ["scroller"]);
  assert.deepEqual(css('.a { content: "}"; overflow: auto }'), ["scroller"]);
  assert.equal(judge("a/x.css", "\n\n.a {\n  color: red;\n  overflow: auto;\n}").hits[0]?.line, 5);
});

const side = (/** @type {string} */ text, path = "a/x.css", product = "A") => ({ path, product, text });
test("what is moved, renamed or edited in place is not added", () => {
  const one = ".a { overflow: auto; font-size: 13px }", other = ".b { overflow: auto; font-size: 13px }";
  assert.deepEqual(added([{ was: side(one), now: side(other) }]), []);
  assert.deepEqual(added([{ was: side(one) }, { now: side(other, "a/y.css") }]), []);
  assert.deepEqual(added([{ was: side(one), now: side(".a { overflow: auto; font-size: 14px }") }]), []);
  assert.deepEqual(added([{ was: side(one), now: side("") }]), []);
});
test("what did not change is never taken for what did, whatever order the files come in", () => {
  // Found by an outside read: two files with the same line, one of them edited.
  const a = { was: side(".a { font-size: 13px }", "a/a.css"), now: side(".a { font-size: 13px; color: red }", "a/a.css") }, b = { was: side(".b { font-size: 13px }", "a/b.css"), now: side(".b { font-size: 14px }", "a/b.css") };
  assert.deepEqual([added([a, b]), added([b, a])], [[], []]);
  const more = { was: side(".b { font-size: 13px }", "a/b.css"), now: side(".new { font-size: 13px }\n.b { font-size: 13px }", "a/b.css") };
  assert.deepEqual([added([a, more]), added([more, a])].map((all) => all.map((h) => `${h.path}:${h.line}`)), [["a/b.css:1"], ["a/b.css:1"]]);
  assert.deepEqual(added([{ was: side(".a { font-size: clamp(12px,2vw,20px) }") }, { now: side(".a { font-size: clamp(12px, 2vw, 20px) }", "a/y.css") }]), [], "reformatted as it moved");
});
test("a second one, a new size in another file, and one moved to another product are added", () => {
  const one = ".a { overflow: auto; font-size: 13px }";
  assert.deepEqual(added([{ was: side(one), now: side(`${one} .b { overflow: auto }`) }]).map((h) => h.rule), ["scroller"]);
  assert.deepEqual(added([{ was: side(one) }, { now: side(".a { font-size: 12px }", "a/y.css") }]).map((h) => h.rule), ["type-size"]);
  assert.equal(added([{ was: side(one) }, { now: side(one, "b/x.css", "B") }]).length, 2);
  assert.equal(added([{ was: side(one), now: side(one, "b/x.css", "B") }]).length, 2, "git calls it a rename; the product has one more all the same");
  assert.deepEqual(added([{ now: side(":root { --tiny: 11px; --gap: 12px }", "a/t.css") }], () => new Set(["--tiny"])).map((h) => h.text), ["--tiny: 11px"]);
});

test("the longer path wins, tests and tools are not judged, and what no product names is held all the same", () => {
  const { of } = products({ products: { A: ["a"], B: ["a/b"] }, not: { "a/copy": "the parts, copied" } });
  assert.equal(of("a/x.css"), "A");
  assert.equal(of("a/b/x.css"), "B");
  assert.equal(of("a/copy/x.css"), undefined);
  assert.equal(of("a/copyright.css"), "A");
  assert.equal(of("a/x.test.tsx"), undefined);
  assert.equal(of("a/scripts/x.ts"), undefined);
  assert.equal(of("new/x.css"), "other");
});

test("every part a rule names is there", () => {
  for (const [id, rule] of Object.entries(RULES)) for (const part of rule.parts) assert.ok(existsSync(join(here, "../../parts/src", part)), `${id} names ${part}`);
});

test("every exception written in this repository's house.json has its reason and is there", () => {
  const root = join(here, "../../.."), house = JSON.parse(readFileSync(join(root, "house.json"), "utf8"));
  for (const [path, why] of Object.entries(house.not)) assert.ok(String(why).length > 4 && existsSync(join(root, path)), path);
});

test("in a repository: a change that adds one fails and says what to take, before the commit and after it", () => {
  const root = mkdtempSync(join(tmpdir(), "ui-own-")), git = (/** @type {string[]} */ ...a) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" });
  const run = (/** @type {string[]} */ ...a) => spawnSync(process.execPath, [join(here, "../own.mjs"), "--root", root, "--base", "main", ...a], { encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "" } });
  const write = (/** @type {string} */ path, /** @type {string} */ text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  git("init", "-q", "-b", "main");
  write("house.json", JSON.stringify({ products: { A: ["app"] }, not: {} }));
  write("app/x.css", ".a { overflow: auto }\n");
  git("add", "."); git("commit", "-qm", "one"); git("switch", "-qc", "work");
  assert.equal(run().status, 0);
  write("app/new.css", ".b {\n  overflow: auto;\n}\n");
  const before = run();
  assert.equal(before.status, 1);
  assert.match(before.stdout, /app\/new\.css:2 {2}overflow: auto\n.*Take AppShell/);
  git("add", "."); git("commit", "-qm", "two");
  assert.equal(run().status, 1);
  assert.equal(run("--head", "HEAD").status, 1);
  git("mv", "app/x.css", "app/y.css"); write("app/new.css", ".b { /* ui-own scroller: the map pans in its own frame */\n  overflow: auto;\n}\n");
  assert.equal(run().status, 0, run().stdout);
  assert.match(run("--list").stdout, /^A\s+1\s+0/m);
  write("house.json", JSON.stringify({ products: { A: ["gone"] }, not: {} }));
  assert.match(run().stdout, /house\.json names gone/);
});
