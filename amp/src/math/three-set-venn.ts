import { act, scene, step } from "./scene/author";
import type { Element, Point, Scene } from "./scene/spec";

/** Counts read from a Venn diagram of three overlapping sets. */
type Random = (low: number, high: number) => number;

type Trait = { letter: string; name: string; does: string; doesNot: string };
type Group = {
  one: string;
  many: string;
  intro: string;
  who: string;
  /** "take", "own": the verb in "take exactly two of the three". */
  verb: string;
  traits: readonly [Trait, Trait, Trait];
};
const trait = (
  letter: string,
  name: string,
  verb: string,
  thing: string,
  not = `do not ${verb} ${thing}`,
): Trait => ({ letter, name, does: `${verb} ${thing}`, doesNot: not });
const groups: readonly Group[] = [
  {
    one: "student",
    many: "students",
    intro: "students at a school",
    who: "who",
    verb: "take",
    traits: [
      trait("A", "Art", "take", "art"),
      trait("M", "Music", "take", "music"),
      trait("D", "Drama", "take", "drama"),
    ],
  },
  {
    one: "household",
    many: "households",
    intro: "households on a street",
    who: "that",
    verb: "own",
    traits: [
      trait("D", "Dog", "own", "a dog"),
      trait("C", "Cat", "own", "a cat"),
      trait("B", "Bird", "own", "a bird"),
    ],
  },
  {
    one: "customer",
    many: "customers",
    intro: "customers at a café",
    who: "who",
    verb: "bought",
    traits: [
      trait("C", "Coffee", "bought", "coffee", "did not buy coffee"),
      trait("P", "Pastry", "bought", "a pastry", "did not buy a pastry"),
      trait("J", "Juice", "bought", "juice", "did not buy juice"),
    ],
  },
];

/** A region is the set of circles that hold it: bit 1, 2 and 4. */
const regions = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const has = (region: number, set: number) => ((region >> set) & 1) === 1;
const size = (region: number) =>
  [0, 1, 2].filter((set) => has(region, set)).length;

const angles = [90, 210, 330] as const;
const at = (radius: number, degrees: number): Point => [
  Number((radius * Math.cos((degrees * Math.PI) / 180)).toFixed(4)),
  Number((radius * Math.sin((degrees * Math.PI) / 180)).toFixed(4)),
];
/** Where each region's count is written, well inside the region. */
function place(region: number): Point {
  if (region === 0) return [1.75, 1.5];
  if (region === 7) return [0, 0];
  const held = [0, 1, 2].filter((set) => has(region, set));
  if (held.length === 1) return at(1.1, angles[held[0]!]!);
  const out = [0, 1, 2].find((set) => !has(region, set))!;
  return at(0.74, angles[out]! + 180);
}
const names: readonly { at: Point; align: [-1 | 0 | 1, -1 | 0 | 1] }[] = [
  { at: [-0.75, 1.35], align: [1, 0] },
  { at: [-1.35, -1.3], align: [0, 0] },
  { at: [1.35, -1.3], align: [0, 0] },
];

function diagram(
  g: Group,
  counts: readonly number[],
  total: number,
  asked: readonly number[],
  first: string,
): Scene {
  const inks = ["accent", "warm", "gold"] as const;
  const elements: Element[] = [
    {
      type: "rect",
      id: "universe",
      at: [-2.15, -1.75],
      size: [4.3, 3.65],
      stroke: "muted",
      width: 1.5,
    },
    ...g.traits.map(
      (t, i): Element => ({
        type: "circle",
        id: `set-${t.letter}`,
        center: at(0.6, angles[i]!),
        r: 1,
        stroke: inks[i]!,
        width: 2,
      }),
    ),
    ...g.traits.map(
      (t, i): Element => ({
        type: "text",
        id: `name-${t.letter}`,
        text: t.name,
        font: "sans",
        size: "sm",
        bold: true,
        color: inks[i]!,
        ...names[i]!,
      }),
    ),
    ...regions.map(
      (region): Element => ({
        type: "text",
        id: `count-${region}`,
        at: place(region),
        text: String(counts[region]),
        font: "sans",
        align: [0, 0],
      }),
    ),
  ];
  return scene(...elements).build({
    title: `Venn diagram of ${total} ${g.many} in three circles: ${g.traits.map((t) => t.name).join(", ")}`,
    width: 360,
    maxHeight: 330,
    steps: [
      step(first, ...g.traits.map((t) => act.highlight(`set-${t.letter}`))),
      step(
        asked.length > 1 ? "Add the counts of these regions." : "Read this count.",
        ...asked.map((region) => act.highlight(`count-${region}`)),
      ),
    ],
  });
}

export function threeSetCase(r: Random) {
  const g = groups[r(0, groups.length - 1)]!;
  // Eight different counts, so each one names its region.
  let counts: number[];
  do counts = regions.map((region) => r(2, size(region) > 1 ? 12 : 20));
  while (new Set(counts).size < counts.length);
  const total = counts.reduce((a, b) => a + b, 0);
  const x = r(0, 2);
  const others = [0, 1, 2].filter((set) => set !== x) as [number, number];
  const T = g.traits;
  const [y, z] = others;
  const forms: readonly {
    key: string;
    holds: (region: number) => boolean;
    ask: string;
    read: string;
    hint: string;
  }[] = [
    {
      key: "outside-one",
      holds: (n) => !has(n, x),
      ask: T[x]!.doesNot,
      read: `These are all the regions outside the ${T[x]!.name} circle, the one outside every circle included.`,
      hint: `Cover the ${T[x]!.name} circle. Which of the eight regions are still in view?`,
    },
    {
      key: "two-not-third",
      holds: (n) => !has(n, x) && has(n, y) && has(n, z),
      ask: `${T[y]!.does} and ${T[z]!.does} but ${T[x]!.doesNot}`,
      read: `The ${T[y]!.name} and ${T[z]!.name} circles overlap in two regions. The one in the middle is inside the ${T[x]!.name} circle too, so leave it out.`,
      hint: `Find where the ${T[y]!.name} and ${T[z]!.name} circles overlap. Which part of the overlap is outside the ${T[x]!.name} circle?`,
    },
    {
      key: "pair-overlap",
      holds: (n) => has(n, y) && has(n, z),
      ask: `${T[y]!.does} and ${T[z]!.does}`,
      read: `The ${T[y]!.name} and ${T[z]!.name} circles overlap in two regions. The one in the middle counts too: being in the ${T[x]!.name} circle as well changes nothing.`,
      hint: `Trace the whole overlap of the ${T[y]!.name} and ${T[z]!.name} circles. How many regions is it made of?`,
    },
    {
      key: "exactly-two",
      holds: (n) => size(n) === 2,
      ask: `${g.verb} exactly two of the three`,
      read: "Exactly two circles hold three regions, one between each pair of circles. The middle is in all three, so leave it out.",
      hint: "For each region, count the circles it is inside. Which regions are inside two?",
    },
    {
      key: "only-one",
      holds: (n) => n === 1 << x,
      ask: `${T[x]!.does} but neither of the other two`,
      read: `This is the part of the ${T[x]!.name} circle that no other circle covers.`,
      hint: `Look inside the ${T[x]!.name} circle. Which part of it is outside the other two circles?`,
    },
  ];
  const form = forms[r(0, forms.length - 1)]!;
  const asked = regions.filter((region) => form.holds(region));
  const parts = asked.map((region) => counts[region]!);
  const answer = parts.reduce((a, b) => a + b, 0);
  const people = answer === 1 ? g.one : g.many;
  return {
    prompt: `This Venn diagram sorts ${total} ${g.intro}: those ${g.who} ${T[0].does}, those ${g.who} ${T[1].does} and those ${g.who} ${T[2].does}. How many ${g.many} ${form.ask}?`,
    answer,
    explanation: [
      "Three overlapping circles make eight regions, counting the one outside them all. Each number counts one region only.",
      form.read,
      parts.length > 1
        ? `Add those counts: ${parts.join(" + ")} = ${answer}. So ${answer} ${people} ${form.ask}.`
        : `That region holds ${answer}. So ${answer} ${people} ${form.ask}.`,
    ],
    hint: `${form.hint} The eight counts add to ${total}.`,
    tags: ["three-sets", form.key],
    figure: diagram(g, counts, total, asked, form.hint.split(/(?<=\.) /)[0]!),
    count: `Number of ${g.many}`,
  };
}
