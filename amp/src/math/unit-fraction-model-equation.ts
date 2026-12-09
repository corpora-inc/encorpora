import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { random, type Random } from "./distribution-practice";
import { frac, inlineSentence, multiPartProblem } from "./multi-part-support";
import { scene } from "./scene/author";
import type { Element } from "./scene/spec";
import { chooseAxes, defineAxis } from "./variation/axes";

/**
 * The equation a shaded model shows: numerator, number of rectangles, and
 * product numerator, with the denominator printed. The legacy unit-fraction
 * blanks stay on their own stream.
 */

const need = (ok: boolean) => {
  if (!ok) throw new Error("Need three retries");
};
const pick = <T>(r: Random, items: readonly T[]): T =>
  items[r(0, items.length - 1)]!;

const taskAxis = defineAxis("task", ["legacy", "model-equation"], {
  legacy: "legacy",
  silentLegacy: true,
  since: 2,
  weights: [3, 2],
  needs: { "model-equation": "scenes-v1" },
});

function modelFigure(copies: number, cols: number, rows: number, shaded: number) {
  const cell = 0.72;
  const gap = 0.4;
  const elements: Element[] = [];
  const parts = cols * rows;
  for (let g = 0; g < copies; g++) {
    const ox = g * (cols * cell + gap);
    for (let i = 0; i < parts; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      elements.push({
        type: "rect",
        id: `g${g}c${i}`,
        at: [ox + col * cell, (rows - 1 - row) * cell + 1.5],
        size: [cell * 0.9, cell * 0.9],
        fill: i < shaded ? "accent-fill" : "paper",
        stroke: "ink",
        width: 1.5,
      });
    }
  }
  const kx = 0;
  for (let i = 0; i < parts; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    elements.push({
      type: "rect",
      id: `key${i}`,
      at: [kx + col * cell, (rows - 1 - row) * cell],
      size: [cell * 0.9, cell * 0.9],
      fill: "accent-fill",
      stroke: "ink",
      width: 1.5,
    });
  }
  elements.push({
    type: "text",
    id: "one",
    at: [cols * cell + 0.15, rows * cell * 0.35],
    text: "= 1",
    font: "sans",
    size: "sm",
    align: [-1, 0],
    halo: true,
  });
  return scene(...elements).build({ width: 320, maxHeight: 240 });
}

export function modelEquation(
  meta: TemplateMetadata,
  seed: string,
): GeneratedProblem | null {
  const task = chooseAxes(meta.id, seed, { task: taskAxis }).task;
  if (task !== "model-equation") return null;
  const r = random(`${meta.id}:model`, seed);
  let last = "";
  for (let i = 0; i < 40; i++)
    try {
      return oneModel(meta, seed, r);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("Need"))
        throw error;
      last = error.message;
    }
  throw new Error(`unit-fraction model equation: ${last}`);
}

function oneModel(
  meta: TemplateMetadata,
  seed: string,
  r: Random,
): GeneratedProblem {
  const copies = pick(r, [2, 3, 4, 5, 6]);
  const parts = pick(r, [4, 5, 6, 8]);
  const shaded = r(2, parts - 1);
  const product = copies * shaded;
  need(shaded !== copies && product !== parts && product !== shaded);
  const pool = [
    parts - shaded,
    copies * (parts - shaded),
    copies * parts,
    shaded + copies,
    product + shaded,
    product + copies,
    shaded - 1,
    parts - 1,
  ].filter(
    (n, i, all) =>
      n > 0 &&
      n !== shaded &&
      n !== copies &&
      n !== product &&
      n !== parts &&
      all.indexOf(n) === i,
  );
  // Shaded and the rectangle count are both below the product, so the
  // product cannot be the smallest. Pick the other two cards so it is
  // third, fourth, or largest about equally often.
  const wantBelow = r(2, 4);
  const pairs: [number, number][] = [];
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++) {
      const below = [shaded, copies, pool[i]!, pool[j]!].filter((n) => n < product).length;
      if (below === wantBelow) pairs.push([pool[i]!, pool[j]!]);
    }
  need(pairs.length > 0);
  const [extraA, extraB] = pick(r, pairs);
  // Number cards sit least to greatest, as in every card tray.
  const bank = [shaded, copies, product, extraA, extraB]
    .sort((a, b) => a - b)
    .map(String);
  need(new Set(bank).size === 5);
  const cols = parts % 2 === 0 ? parts / 2 : parts;
  const rows = parts % 2 === 0 ? 2 : 1;
  const built = inlineSentence([
    `$\\frac{n}{${parts}}$ with $n =$ `,
    {
      id: "shaded",
      label: "Shaded parts in one rectangle",
      correct: String(shaded),
      fixed: bank,
    },
    ", multiplied by ",
    {
      id: "groups",
      label: "Number of rectangles",
      correct: String(copies),
      fixed: bank,
    },
    `, equals $\\frac{p}{${parts}}$ with $p =$ `,
    {
      id: "total",
      label: "Shaded parts in all the rectangles",
      correct: String(product),
      fixed: bank,
    },
    ".",
  ]);
  return {
    ...multiPartProblem(meta, seed, r, {
      prompt:
        "The rectangles are shaded to show a product. Each whole rectangle equals 1, as the full rectangle shows. Complete the equation for the expression and its product.",
      layout: "cards",
      label: "Put a card in each box",
      slots: built.slots,
      sentence: built.sentence,
      figure: {
        kind: "scene",
        scene: modelFigure(copies, cols, rows, shaded),
      },
      hint: `Each rectangle is 1 whole cut into ${parts} equal parts. Count the shaded parts in one rectangle; that count is the numerator over ${parts}. Then count the rectangles.`,
      explanation: [
        `Each rectangle has ${parts} equal parts, and ${shaded} of them are shaded, so one rectangle is $${frac(shaded, parts)}$.`,
        `There are ${copies} rectangles.`,
        `${copies} groups of ${shaded} shaded parts are ${product} shaded parts.`,
        `The equation is $${frac(shaded, parts)}\\times ${copies}=${frac(product, parts)}$.`,
      ],
    }),
    variant: { id: "model-equation", axes: { task: "model-equation" } },
  };
}
