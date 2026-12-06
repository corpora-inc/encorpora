// @vitest-environment node
import katex from "katex";
import { describe, expect, it } from "vitest";
import { shareMathPaths } from "../math-paths";

const root = (tex: string) =>
  katex.renderToString(tex, { output: "htmlAndMathml", throwOnError: true });

describe("KaTeX's drawings on a page", () => {
  it("keeps a path drawn more than once once, and points at it", () => {
    const html = root("\\sqrt{2}") + root("\\sqrt{3}");
    const shared = shareMathPaths(html);
    expect(shared.html.match(/<use href="#katex-path-1"><\/use>/g)).toHaveLength(2);
    expect(shared.html).not.toMatch(/<path d=/);
    expect(shared.defs.match(/<path id="katex-path-1" stroke="none" d="/g)).toHaveLength(1);
    expect(shared.defs).toContain('aria-hidden="true"');
    // What a screen reader reads is untouched.
    const mathml = (s: string) => s.match(/<math[\s\S]*?<\/math>/g);
    expect(mathml(shared.html)).toEqual(mathml(html));
  });

  it("leaves a path drawn once where it is", () => {
    const html = root("\\sqrt{2}");
    expect(shareMathPaths(html)).toEqual({ html, defs: "" });
  });
});
