import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { chooseAxes, defineAxis } from "./variation/axes";
import { choice, finish, pick, rng, shuffled, type Item, type Rng } from "./number-geometry-clause-kit";

/** Separate task streams leave all earlier generators and clause draws intact. */
export const congruenceArcEntries: Record<string, {
  since: number;
  task: string;
  capability: NonNullable<TemplateMetadata["requiredResponseCapability"]>;
}> = {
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
  const item = congruenceInformationItem(r);
  return { ...finish({ ...meta, version: entry.since }, seed, task, item),
    variant: { id: task, axes: { task, clause: task } } };
}
