import assert from "node:assert/strict";
import { test } from "node:test";
import { gather } from "./report.ts";
import { SIZES } from "./rules.ts";
import { parseProduct } from "./screens.ts";

const LIST = {
  product: "sample",
  url: "http://localhost:4000",
  local: { seen: "1" },
  screens: [
    {
      name: "talk",
      path: "/talk",
      ready: "form",
      bars: ["footer.tabs"],
      states: [{ name: "asked", steps: [{ fill: "textarea", text: "hello" }, { press: "Enter" }], moves: "the answer is drawn above the field" }],
      overlays: [{ name: "sources", open: [{ click: "button.sources" }], modal: false, sizes: ["360x740"] }],
      excuse: [{ rule: "touch-target", selector: ".cite", why: "a citation mark inside a sentence" }],
      sizes: ["360x740"],
    },
  ],
};

test("a list of screens is read as written", () => {
  const product = parseProduct(JSON.stringify(LIST));
  assert.equal(product.screens[0]?.overlays?.[0]?.modal, false);
  assert.deepEqual(product.screens[0]?.overlays?.[0]?.sizes, ["360x740"]);
  assert.equal(product.screens[0]?.states?.[0]?.steps.length, 2);
  assert.deepEqual(product.local, { seen: "1" });
});

test("a mistake in the list names its place", () => {
  const broken = (change: (list: typeof LIST) => void): string => {
    const copy = structuredClone(LIST);
    change(copy);
    try {
      parseProduct(JSON.stringify(copy), "screens.json");
    } catch (error) {
      return (error as Error).message;
    }
    return "accepted";
  };
  assert.match(broken((l) => (l.screens[0]!.ready = "")), /talk\.ready/);
  assert.match(broken((l) => (l.screens[0]!.sizes = ["361x740"])), /no size 361x740/);
  assert.match(broken((l) => (l.screens[0]!.overlays[0]!.sizes = ["740x361"])), /overlays\[0\]\.sizes\[0\].*no size 740x361/);
  assert.match(broken((l) => (l.screens[0]!.overlays[0]!.sizes = [])), /must be a list of sizes/);
  assert.match(broken((l) => l.screens.push(structuredClone(l.screens[0]!))), /listed twice/);
  assert.match(broken((l) => ((l.screens[0]!.states[0]!.steps[0] as Record<string, unknown>)["click"] = "x")), /exactly one of/);
  assert.match(broken((l) => (l.screens[0]!.excuse[0]!.why = "ok")), /why/);
  // A bar off the bottom edge and a sheet under the keyboard are never excused.
  assert.match(broken((l) => (l.screens[0]!.excuse[0]!.rule = "bar-bottom")), /hold everywhere/);
  assert.match(broken((l) => (l.screens[0]!.excuse[0]!.rule = "overlay-covers")), /hold everywhere/);
});

test("sixteen sizes: eight widths, each upright and on its side", () => {
  assert.equal(SIZES.length, 16);
  for (const width of [320, 360, 390, 412, 768, 820, 1024, 1280]) assert.ok(SIZES.some((s) => s.width === width), `no size ${width} wide`);
  for (const size of SIZES) assert.ok(SIZES.some((s) => s.width === size.height && s.height === size.width), `${size.name} is not also turned`);
  assert.deepEqual(SIZES.filter((s) => !s.touch).map((s) => s.name), ["1280x800"]);
});

test("one fault found at many sizes is one line", () => {
  const at = (size: string, px: number) => ({ rule: "bar-bottom" as const, screen: "talk", size, when: "as loaded", what: "form", fault: `its bottom edge is ${px} px above` });
  const lines = gather([at("360x740", 124), at("390x844", 131), { ...at("390x844", 131), when: "after a drag" }]);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0]?.sizes, ["360x740", "390x844"]);
});
