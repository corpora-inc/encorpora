import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need, partsSurface } from "./curriculum-gap-kit";
import { fractionBar, scene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { storyNameSet } from "./story-kit/names";
import { defineAxis } from "./variation/axes";

/**
 * Match equal fractions and say why they are equal (3.NF.A.3b): two strips
 * or two number lines of the same length, one cut finer than the other.
 */
export const equalFractionWhyTemplate: TemplateMetadata = {
  id: "equal-fraction-why",
  version: 1,
  title: "Match equal fractions and say why",
  skillId: "equivalent-fractions",
  gradeBand: "3–5",
  requiredResponseCapability: "multi-part-choice-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "On two strips or two number lines cut into halves, thirds, fourths, sixths or eighths, name the fraction equal to a given one and choose the reason the two are equal.",
  glossarySenses: { part: "part", parts: "part", whole: "whole" },
};

const one: Record<number, string> = {
  2: "half",
  3: "third",
  4: "fourth",
  6: "sixth",
  8: "eighth",
};
const many: Record<number, string> = {
  2: "halves",
  3: "thirds",
  4: "fourths",
  6: "sixths",
  8: "eighths",
};
const say = (n: number, d: number) => `${n} ${n === 1 ? one[d] : many[d]}`;
const tex = (n: number, d: number) => `$\\frac{${n}}{${d}}$`;
/** Coarse and fine denominators: each coarse part holds whole fine parts. */
const pairs = [
  [2, 4],
  [2, 6],
  [2, 8],
  [3, 6],
  [4, 8],
] as const;

const axes = {
  model: defineAxis("model", ["strips", "lines"]),
  /** Cut each part into smaller ones, or join small parts into larger. */
  direction: defineAxis("direction", ["split", "join"]),
};

function strips(a: number, b: number, d: number): Scene {
  return fractionBar(
    { parts: b, shaded: a, label: `${a}/${b}` },
    { parts: d, shaded: 0, label: many[d]! },
  ).scene({ width: 340, maxHeight: 220 });
}
function lines(a: number, b: number, d: number, end: number): Scene {
  const length = 12;
  const elements: Element[] = [];
  const draw = (row: string, y: number, parts: number) => {
    elements.push({
      type: "segment",
      id: `${row}line`,
      from: [0, y],
      to: [length, y],
      stroke: "ink",
      width: 2,
    });
    for (let i = 0; i <= parts * end; i++) {
      const x = (i * length) / (parts * end);
      const whole = i % parts === 0;
      elements.push({
        type: "tick",
        id: `${row}tick${i}`,
        at: [x, y],
        dir: [0, 1],
        length: whole ? 20 : 12,
        width: 2,
      } as Element);
      if (whole)
        elements.push({
          type: "text",
          id: `${row}whole${i}`,
          at: [x, y],
          text: String(i / parts),
          align: [0, -1],
          offset: [0, 14],
        });
    }
  };
  draw("top", 3.4, b);
  draw("low", 0, d);
  const x = (a * length) / (b * end);
  elements.push(
    {
      type: "point",
      id: "given",
      at: [x, 3.4],
      color: "accent",
    } as Element,
    {
      type: "text",
      id: "givenName",
      at: [x, 3.4],
      text: `${a}/${b}`,
      align: [0, 1],
      offset: [0, -14],
    },
  );
  return scene(...elements).build({ width: 360, maxHeight: 220 });
}

export const equalFractionWhy = chainFamily({
  template: equalFractionWhyTemplate,
  axes,
  model: (r, ax) => {
    const [coarse, fine] = pick(r, pairs);
    const k = fine / coarse;
    // Lines run past 1 for some items; strips show part of one whole.
    const end = ax.model === "lines" ? r(1, 2) : 1;
    const c = r(1, coarse * end - 1);
    need(c % coarse !== 0);
    if (end === 2) need(c > coarse);
    const split = ax.direction === "split";
    const [ava, ben] = storyNameSet((n) => r(0, n - 1), 2);
    return {
      k,
      coarse,
      fine,
      end,
      given: split ? [c, coarse] : [c * k, fine],
      answer: split ? [c * k, fine] : [c, coarse],
      ava: ava!,
      ben: ben!,
      story: r(0, 1),
      off: r(0, 1) ? 1 : -1,
    };
  },
  variant: (m) => `${m.coarse}-${m.fine}`,
  render: (m, ax, r) => {
    const [a, b] = m.given as [number, number];
    const [n, d] = m.answer as [number, number];
    const split = ax.direction === "split";
    // On one whole, halves leave only 2/2, so a halves item may offer more:
    // the kept top number, as in 3/2 for 3/6, is a slip learners make.
    const top = d === 2 && m.end === 1 ? 4 : d * m.end;
    // The slips: keep the top number, change top and bottom by the same
    // amount, or miss the match by one part.
    const candidates = [a, a + d - b, n + m.off, n - m.off, n + 2, n - 2];
    const wrong = [...new Set(candidates)]
      .filter((v) => v >= 1 && v <= top && v !== n)
      .slice(0, 3);
    need(wrong.length >= 2);
    const gap = Math.abs(d - b);
    const wrongK = m.k === 2 ? 3 : 2;
    const reason = (k: number) =>
      `Each ${one[m.coarse]} is the same size as ${say(k, m.fine)}.`;
    const strip = ax.model === "strips";
    const prompt = strip
      ? [
          `The two strips are the same length. The first strip has ${tex(a, b)} shaded. Which fraction of the second strip is the same amount, and why?`,
          `${m.ava} and ${m.ben} have paper strips of the same length. ${m.ava} shades ${tex(a, b)} of the first strip. ${m.ben} wants to shade the same amount of the second strip. What fraction should ${m.ben} shade, and why?`,
        ][m.story]!
      : [
          `The two number lines are the same. The point on the first line is at ${tex(a, b)}. Which fraction names the same point on the second line, and why?`,
          `${m.ava} and ${m.ben} walk the same path. Both lines show the path in miles. ${m.ava} stops at ${tex(a, b)} on the first line. ${m.ben} stops at the same place and reads the second line. What fraction does ${m.ben} read, and why?`,
        ][m.story]!;
    return partsSurface(r, {
      prompt,
      figure: {
        kind: "scene",
        scene: strip ? strips(a, b, d) : lines(a, b, d, m.end),
      },
      blanks: [
        {
          id: "equal",
          label: "Equal fraction",
          options: [tex(n, d), ...wrong.map((v) => tex(v, d))],
        },
        {
          id: "why",
          label: "Why they are equal",
          options: [
            reason(m.k),
            reason(wrongK),
            split
              ? `${gap} was added to the top and to the bottom.`
              : `${gap} was taken from the top and from the bottom.`,
            `The top numbers of the two fractions are the same.`,
          ],
        },
      ],
      hint: strip
        ? `Look straight down from the end of the ${say(a, b)} on the first strip. Then see how the ${many[m.fine]} line up under or over one ${one[m.coarse]}.`
        : `Look straight down from the point at ${tex(a, b)} to the second line. Then see how many ${many[m.fine]} fit in one ${one[m.coarse]}.`,
      explanation: [
        `Both ${strip ? "strips are" : "lines are"} the same length, so fractions that ${strip ? "cover the same length" : "sit at the same place"} are equal.`,
        `Each ${one[m.coarse]} is the same size as ${say(m.k, m.fine)}.`,
        split
          ? `So ${say(a, b)} ${a === 1 ? "is" : "are"} ${a} × ${m.k} = ${n} ${many[d]}.`
          : `So ${say(a, b)} make ${a} ÷ ${m.k} = ${say(n, d)}.`,
        `${tex(a, b)} = ${tex(n, d)}. The parts have a different size and a different count, but the amount is the same.`,
      ],
    });
  },
});

export const equalFractionWhyTemplates = [equalFractionWhyTemplate] as const;
export const generateEqualFractionWhy = dispatch(equalFractionWhyTemplates, {
  "equal-fraction-why": (seed) => equalFractionWhy.generate(seed).problem,
});
