// @vitest-environment node
import { describe, expect, it } from "vitest";
import { markPaper } from "../paper";

describe("lesson illustrations drawn for paper", () => {
  it("marks one with its ink written in", () => {
    const html = `<p>a</p><svg data-lesson-illustration="x"><text style="font:24px Arial;fill:#18332f">1</text></svg><p>b</p>`;
    expect(markPaper(html)).toBe(
      `<p>a</p><svg data-library-paper="" data-lesson-illustration="x"><text style="font:24px Arial;fill:#18332f">1</text></svg><p>b</p>`,
    );
    expect(markPaper(`<svg data-lesson-illustration="y"><line stroke="#ddd"></line></svg>`)).toContain("data-library-paper");
    expect(markPaper(`<svg data-lesson-illustration="y"><rect fill="black"></rect></svg>`)).toContain("data-library-paper");
  });

  it("leaves one drawn in the theme's colors, and other figures", () => {
    const themed = `<svg data-lesson-illustration="z" style="color:inherit"><path stroke="currentColor" fill="var(--color-figure-accent)"></path><svg><rect fill="none"></rect></svg></svg>`;
    expect(markPaper(themed)).toBe(themed);
    const figure = `<svg class="figure"><text fill="#000">1</text></svg>`;
    expect(markPaper(figure)).toBe(figure);
  });

  it("reads a nested drawing to its own end", () => {
    const html = `<svg data-lesson-illustration="a"><svg><rect fill="none"></rect></svg><text fill="#202020">t</text></svg><svg data-lesson-illustration="b"><path fill="currentColor"></path></svg>`;
    const marked = markPaper(html);
    expect(marked.match(/data-library-paper/g)).toHaveLength(1);
    expect(marked).toContain('<svg data-library-paper="" data-lesson-illustration="a">');
  });
});
