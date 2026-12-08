import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { chooseAxes, defineAxis } from "./variation/axes";
import { choice, finish, pick, rng, shuffled, type Item, type Rng } from "./number-geometry-clause-kit";
import { around, scene } from "./scene/author";
import type { Element, Point } from "./scene/spec";

/** Separate task streams leave all earlier generators and clause draws intact. */
export const congruenceArcEntries: Record<string, {
  since: number;
  task: string;
  capability: NonNullable<TemplateMetadata["requiredResponseCapability"]>;
}> = {
  "similar-triangles-side": { since: 2, task: "consistent-length-set", capability: "single-choice-v1" },
  "triangle-congruence-criteria": { since: 2, task: "decide-after-aa", capability: "single-choice-v1" },
};

export function withCongruenceArcMetadata(meta: TemplateMetadata): TemplateMetadata {
  const entry = congruenceArcEntries[meta.id];
  if (!entry) return meta;
  return {
    ...meta,
    version: entry.since,
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    ...(!meta.requiredResponseCapability ? { hasNumericVariants: true as const } : {}),
    requiredResponseCapabilities: [...new Set([
      ...(meta.requiredResponseCapabilities ?? []),
      ...(meta.requiredResponseCapability ? [meta.requiredResponseCapability] : []),
      entry.capability,
    ])],
  };
}

export function beforeCongruenceArcMetadata(meta: TemplateMetadata): TemplateMetadata {
  const entry = congruenceArcEntries[meta.id];
  return entry ? { ...meta, version: entry.since - 1 } : meta;
}

export function congruenceInformationItem(r: Rng, fixed?: { alpha: number; beta: number; side: number }): Item {
  const left = shuffled(r, ["J", "K", "L"]), right = shuffled(r, ["U", "V", "W"]);
  const alpha = fixed?.alpha ?? r(20, 75);
  const beta = fixed?.beta ?? pick(r, Array.from({ length: 56 }, (_, i) => i + 20).filter(n => n !== alpha));
  const side = fixed?.side ?? r(0, 2);
  const first = left[side]! + left[(side + 1) % 3]!, second = right[side]! + right[(side + 1) % 3]!;
  return {
    prompt: `Triangles $${left.join("")}$ and $${right.join("")}$ pair vertices $${left[0]} \\leftrightarrow ${right[0]}$, $${left[1]} \\leftrightarrow ${right[1]}$, and $${left[2]} \\leftrightarrow ${right[2]}$. Angles $${left[0]}$ and $${right[0]}$ each measure ${alpha}°. Angles $${left[1]}$ and $${right[1]}$ each measure ${beta}°. Which measurements would decide whether the triangles have the same shape and size?`,
    ...choice(r, `Measure both $${first}$ and $${second}$.`, [
      { label: `Measure angle $${left[2]}$.`, feedback: `The third angle is already fixed by ${alpha}° and ${beta}°. Angles do not compare the triangles' sizes.` },
      { label: `Measure only $${first}$.`, feedback: "One length in one triangle gives no length comparison with the other triangle." },
      { label: "No more measurements are needed.", feedback: "Equal angle pairs fix the shape, but a larger or smaller triangle can have the same angles." },
    ]),
    hint: `Use the ${alpha}° and ${beta}° angle pairs to decide what is fixed. Then consider what measurement compares the sizes of both triangles.`,
    explanation: [
      `The third angle in each triangle is $180^\\circ-${alpha}^\\circ-${beta}^\\circ=${180-alpha-beta}^\\circ$. All matching angles are equal, so the triangles are similar: they have the same shape.`,
      `Compare corresponding sides $${first}$ and $${second}$. Similar triangles have one common side-length multiplier.`,
      "If these measured lengths are equal, that multiplier is 1 and the triangles are congruent, meaning equal in shape and size. Unequal lengths show that they are not congruent.",
      "Both possible outcomes answer whether the triangles are congruent. The measurements do not have to turn out equal to be sufficient information.",
    ],
  };
}

const polar = (radius: number, degrees: number): Point => [radius * Math.cos(degrees * Math.PI / 180), radius * Math.sin(degrees * Math.PI / 180)];
const pointLabels = (names: string[], points: Point[]): Element[] => names.map((text, i) => ({
  type: "text", id: `name-${text}`, at: points[i]!, text, font: "math", place: around(10, 18), halo: true,
}));

export function similarLengthsItem(r: Rng, fixed?: { a: number; b: number; k: number; angle: number }): Item {
  const a = fixed?.a ?? r(2, 20);
  const b = fixed?.b ?? pick(r, Array.from({ length: 19 }, (_, i) => i + 2).filter(n => n !== a && n / a >= 1/3 && n / a <= 3));
  const k = fixed?.k ?? pick(r, [1.5, 2, 2.5, 3, 4]);
  const angle = fixed?.angle ?? r(35, 100);
  const [A, B, C, D] = shuffled(r, ["A", "B", "C", "D"]) as [string, string, string, string];
  const rotation = r(0, 23) * 15, direction = pick(r, [-1, 1]);
  const points: Point[] = [[0, 0], polar(a, rotation), polar(b, rotation + direction * angle), polar(k*a, rotation), polar(k*b, rotation + direction * angle)];
  const segments = [[0,3], [0,4], [1,2], [3,4]].map(([i,j], n): Element => ({type: "segment", id: `edge-${n}`, from: points[i!]!, to: points[j!]! }));
  const names = [`O${A}`, `O${B}`, `O${C}`, `O${D}`], order = shuffled(r, [0,1,2,3]);
  const tuple = (values: number[]) => order.map(i => `$${names[i]}=${values[i]}$`).join(", ");
  return {
    prompt: `Triangle $O${A}${B}$ is similar to triangle $O${C}${D}$, with $${A} \\leftrightarrow ${C}$ and $${B} \\leftrightarrow ${D}$. Point $${A}$ lies between $O$ and $${C}$; $${B}$ lies between $O$ and $${D}$. Which set of lengths, in units, fits both triangles?`,
    ...choice(r, tuple([a,b,k*a,k*b]), [
      { label: tuple([a,b,k*a,b+(k-1)*a]), feedback: "Adding the same amount to unequal side lengths does not give the same multiplier." },
      { label: tuple([a,b,k*a,b]), feedback: "Both corresponding sides must change by the same multiplier. Keeping one unchanged cannot match the larger triangle." },
      { label: tuple([a,b,k*b,k*a]), feedback: `Follow the vertex pairs: $O${A}$ matches $O${C}$ and $O${B}$ matches $O${D}$. Do not swap the matching sides.` },
    ]),
    figure: { kind: "scene", scene: scene(...segments, ...pointLabels(["O",A,B,C,D], points)).build({ width: 320, maxHeight: 300 }) },
    hint: `Find $O${A}$ and $O${C}$ in each proposed set. Compare their multiplier with the one from $O${B}$ to $O${D}$.`,
    explanation: [
      `Matching sides are $O${A}$ with $O${C}$ and $O${B}$ with $O${D}$. Similar triangles have the same multiplier between each matching pair.`,
      `For the consistent set, $${k*a}/${a}=${k}$ and $${k*b}/${b}=${k}$. Both outer lengths exceed their matching inner lengths.`,
      `Cross multiplication checks the equality exactly: $${k*a}\\times ${b}=${k*b}\\times ${a}=${k*a*b}$.`,
      "Adding a fixed amount, changing just one side, or swapping the corresponding sides fails this equality.",
    ],
  };
}

export function congruenceArcProblem(meta: TemplateMetadata, seed: string, force?: string): GeneratedProblem | null {
  const entry = congruenceArcEntries[meta.id];
  if (!entry || forcingLegacySurfaces() || (force && force !== entry.task)) return null;
  const task = force ?? chooseAxes(meta.id, seed, {
    task: defineAxis("task", ["legacy", entry.task], {
      legacy: "legacy", silentLegacy: true, since: entry.since,
      weights: [1, 1], needs: { [entry.task]: "scenes-v1" },
    }),
  }).task;
  if (task === "legacy") return null;
  const r = rng(`${meta.id}:${task}`, seed);
  const item = task === "consistent-length-set" ? similarLengthsItem(r) : congruenceInformationItem(r);
  return { ...finish({ ...meta, version: entry.since }, seed, task, item),
    variant: { id: task, axes: { task, clause: task } } };
}
