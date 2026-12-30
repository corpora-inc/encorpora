// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

/* When a game's screen is turned (docs/rewards.md, "A game's page"): a
   landscape game on an upright phone, and nothing else. The decision is the
   page's stylesheet alone, so the first paint is already turned; this reads
   the one block that turns and asks it about each orientation and screen. */

const css = readFileSync(
  new URL("../Game.module.css", import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** Each `@media` block: its query and its body, by matching braces. */
function mediaBlocks(text: string) {
  const blocks: { query: string; body: string }[] = [];
  for (const match of text.matchAll(/@media([^{]+)\{/g)) {
    let depth = 1;
    let at = match.index + match[0].length;
    const start = at;
    while (depth > 0 && at < text.length) {
      if (text[at] === "{") depth++;
      else if (text[at] === "}") depth--;
      at++;
    }
    blocks.push({ query: match[1]!.trim(), body: text.slice(start, at - 1) });
  }
  return blocks;
}

type Viewport = { width: number; height: number };
/** A media query of `and`-joined features, as a browser reads it. A
 * feature this does not know fails the test rather than guess. */
function matches(query: string, { width, height }: Viewport): boolean {
  return query.split(/\s+and\s+/).every((part) => {
    const feature = /^\(\s*([a-z-]+)\s*:\s*([^)]+?)\s*\)$/.exec(part.trim());
    if (!feature) throw new Error(`unread media feature: ${part}`);
    const [, name, value] = feature;
    const px = () => {
      const number = /^(\d+(?:\.\d+)?)px$/.exec(value!);
      if (!number) throw new Error(`unread length: ${value}`);
      return Number(number[1]);
    };
    switch (name) {
      case "orientation":
        return value === (height >= width ? "portrait" : "landscape");
      case "max-width":
        return width <= px();
      case "min-width":
        return width >= px();
      case "max-height":
        return height <= px();
      case "min-height":
        return height >= px();
      default:
        throw new Error(`unread media feature: ${name}`);
    }
  });
}

const turning = mediaBlocks(css).filter((block) => /rotate\(/.test(block.body));

/** Whether a game of this orientation is drawn turned on this screen. */
function turned(orientation: "any" | "landscape", viewport: Viewport) {
  const block = turning[0]!;
  const rule = /([^{}]+)\{[^}]*rotate\(/.exec(block.body)!;
  const selector = rule[1]!.trim();
  const applies =
    orientation === "landscape" || !selector.includes("data-orientation");
  return applies && matches(block.query, viewport);
}

const screens: [string, Viewport, boolean][] = [
  ["a small phone upright", { width: 320, height: 568 }, true],
  ["a phone upright", { width: 390, height: 844 }, true],
  ["a large phone upright", { width: 440, height: 956 }, true],
  ["a phone sideways", { width: 844, height: 390 }, false],
  ["a small phone sideways", { width: 568, height: 320 }, false],
  ["a small tablet upright", { width: 600, height: 960 }, false],
  ["a tablet upright", { width: 744, height: 1133 }, false],
  ["a tablet upright", { width: 820, height: 1180 }, false],
  ["a tablet sideways", { width: 1180, height: 820 }, false],
  ["a laptop", { width: 1280, height: 800 }, false],
  ["a desktop", { width: 1920, height: 1080 }, false],
];

describe("a game's screen turns for a landscape game on an upright phone only", () => {
  test("one block turns, and only a landscape game", () => {
    expect(turning).toHaveLength(1);
    for (const [, selector] of turning[0]!.body.matchAll(/([^{}]+)\{/g))
      expect(selector!.trim()).toMatch(/\[data-orientation="landscape"\]/);
    // A quarter turn of the screen with its sides swapped: it fills the
    // phone exactly.
    expect(turning[0]!.body).toMatch(/width:\s*100cqh/);
    expect(turning[0]!.body).toMatch(/height:\s*100cqw/);
    expect(turning[0]!.body).toMatch(
      /transform:\s*translateX\(100cqw\)\s*rotate\(90deg\)/,
    );
  });

  test.each(screens)(
    "%s (%o): a landscape game turned is %s",
    (_, viewport, expected) => {
      expect(turned("landscape", viewport)).toBe(expected);
    },
  );

  test.each(screens)(
    "%s (%o): a game for any way up is never turned",
    (_, viewport) => {
      expect(turned("any", viewport)).toBe(false);
    },
  );

  test("nothing animates the turn", () => {
    expect(css).not.toMatch(/transition[^;]*transform/);
    expect(css).not.toMatch(/@keyframes/);
  });
});
