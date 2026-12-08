import { term } from "./agreement";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { chooseAxes, defineAxis, wordingSince } from "./variation/axes";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { clearSquareItem, clearSquareTasks } from "./clear-square-gap";
import { exponentialInterceptItem } from "./exponential-intercept-gap";
import { negativePowerItem } from "./negative-power-gap";
import { monomialRuleItem, monomialTasks } from "./monomial-rule-gap";
import {
  choice,
  finish,
  rng,
  shuffled,
  type Item,
  type Rng,
} from "./number-geometry-clause-kit";
import {
  abs,
  add,
  coefficient,
  div,
  eq,
  m,
  mul,
  neg,
  nz,
  q,
  signedTerm,
  sub,
  tex,
  type Q,
} from "./advanced-algebra-gap-kit";

/** `since` is the task-axis version and the stored problem id. `wording`
 * counts later catalog revisions that only change learner text. Absent
 * means the catalog stays at `since`. */
export const advancedAlgebraGapEntries: Record<
  string,
  { since: number; tasks: readonly string[]; wording?: number }
> = {
  // Positive factors print bare.
  "absolute-value-transformed-equation": {
    since: 2,
    tasks: ["absolute-output-difference"],
    wording: 1,
  },
  "exponential-model-value": {
    since: 2,
    tasks: ["exponential-symbolic-intercept"],
    wording: 1,
  },
  "negative-integer-power": {
    since: 2,
    tasks: ["negative-power-reciprocal", "negative-power-products"],
    wording: 1,
  },
  "rg-exponent-monomial-power": {
    since: 2,
    tasks: monomialTasks,
    wording: 1,
  },
  "solve-square-cube-equation": {
    since: 3,
    tasks: clearSquareTasks,
    wording: 1,
  },
};

export function withAdvancedAlgebraGapMetadata(
  meta: TemplateMetadata,
): TemplateMetadata {
  const e = advancedAlgebraGapEntries[meta.id];
  if (!e) return meta;
  return {
    ...meta,
    version: e.since + (e.wording ?? 0),
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    ...(!meta.requiredResponseCapability
      ? { hasNumericVariants: true as const }
      : {}),
    requiredResponseCapabilities: [
      ...new Set([
        ...(meta.requiredResponseCapabilities ?? []),
        ...(meta.requiredResponseCapability
          ? [meta.requiredResponseCapability]
          : []),
        "single-choice-v1" as const,
      ]),
    ],
  };
}

export type AbsoluteFixture = {
  a: number;
  b: number;
  c: number;
  d: number;
  p?: number;
  q?: number;
  t: Q;
  u: Q;
};
export function absoluteOutputItem(
  r: Rng,
  representation: string,
  domain: string,
  fixed?: AbsoluteFixture,
): Item {
  for (let attempt = 0; attempt < 200; attempt++) {
    const p = fixed?.p ?? r(-8, 8),
      other = fixed?.q ?? r(-8, 8);
    // Like terms print as the tests do (|x-4x|): no zero or bracketed terms.
    if (representation === "like-terms" && (p === other || !p || !other))
      continue;
    const a = fixed?.a ?? (representation === "like-terms" ? 1 : r(1, 5)),
      b = fixed?.b ?? (representation === "like-terms" ? p - other : nz(r, 6)),
      c = fixed?.c ?? (representation === "like-terms" ? 0 : r(-20, 20)),
      d = fixed?.d ?? (representation === "like-terms" ? 0 : r(-20, 20)),
      t = fixed?.t ?? q(nz(r, 40), domain === "integer" ? 1 : r(2, 4)),
      u = fixed?.u ?? q(nz(r, 40), domain === "integer" ? 1 : r(2, 4));
    const inside = (x: Q) => add(mul(q(b), x), q(c));
    const f = (x: Q) => add(mul(q(a), abs(inside(x))), q(d));
    const known = f(t),
      target = f(u),
      difference = sub(known, target),
      distance = abs(inside(u));
    if (!difference.n || !distance.n) continue;
    const root = (v: Q) => div(sub(v, q(c)), q(b));
    const roots = [root(distance), root(neg(distance))];
    const reversed = div(sub(add(known, difference), q(d)), q(a));
    const signedKnown = add(mul(q(a), inside(t)), q(d));
    const wrongs: { value: Q; feedback: string }[] = [
      {
        value: target,
        feedback:
          "This is an output. Solve for the input inside the absolute-value bars.",
      },
      {
        value: t,
        feedback:
          "The given input supplies the known output. Check the required difference before reusing it.",
      },
      {
        value: root(reversed),
        feedback:
          "Subtract the stated difference from the known output to isolate the unknown output.",
      },
      {
        value: root(neg(reversed)),
        feedback:
          "Keep the subtraction order when isolating the unknown output.",
      },
      {
        value: div(difference, q(Math.abs(b))),
        feedback:
          "First evaluate the known output; the difference alone is not the unknown output.",
      },
      {
        value: root(div(sub(sub(signedKnown, difference), q(d)), q(a))),
        feedback:
          "Take the absolute value before applying the outside operations.",
      },
    ];
    const wrong = wrongs.filter(
      (w, i) =>
        !eq(f(w.value), target) &&
        !wrongs.slice(0, i).some((v) => eq(v.value, w.value)),
    );
    if (wrong.length < 3) continue;
    const selections: (typeof wrong)[] = [];
    for (let i = 0; i < wrong.length; i++)
      for (let j = i + 1; j < wrong.length; j++)
        for (let k = j + 1; k < wrong.length; k++) {
          const candidates = [wrong[i]!, wrong[j]!, wrong[k]!];
          const ds = [u.d, ...candidates.map((w) => w.value.d)];
          // Two listed inputs with one output would both have to be right,
          // so a learner could strike the pair without solving anything.
          const outputs = candidates.map((w) => f(w.value));
          const twins = outputs.some((v, x) =>
            outputs.slice(x + 1).some((other) => eq(v, other)),
          );
          if (
            !twins &&
            ds.every((d) => ds.filter((other) => other === d).length >= 2)
          )
            selections.push(candidates);
        }
    if (!selections.length) continue;
    const selected = shuffled(r, selections)[0]!;
    const inner =
      representation === "like-terms"
        ? `${coefficient(q(p))}x${other < 0 ? "+" : "-"}${coefficient(q(Math.abs(other)))}x`
        : `${coefficient(q(b))}x${signedTerm(q(c))}`;
    const rule = `${coefficient(q(a))}|${inner}|${signedTerm(q(d))}`;
    return {
      prompt: `Let $f(x)=${rule}$. Which listed value of $u$ satisfies $f(${tex(t)})-f(u)=${tex(difference)}$?`,
      ...choice(
        r,
        m(tex(u)),
        selected.map((w) => ({ label: m(tex(w.value)), feedback: w.feedback })),
      ),
      hint: `Substitute $x=${tex(t)}$ into the rule first. Evaluate inside the absolute-value bars before using the difference of outputs.`,
      explanation: [
        ...(representation === "like-terms"
          ? [`Combine the like terms: $${inner}=${coefficient(q(b))}x$.`]
          : []),
        `The known output is $f(${tex(t)})=${tex(known)}$.`,
        `Isolate the unknown output: $f(u)=${tex(known)}-${wordingSince(3) ? term(tex(difference)) : `(${tex(difference)})`}=${tex(target)}$.`,
        a === 1 && d === 0
          ? `So $|${coefficient(q(b))}u${signedTerm(q(c))}|=${tex(distance)}$.`
          : `Undo the outside operations: $|${coefficient(q(b))}u${signedTerm(q(c))}|=${tex(distance)}$.`,
        `The expression inside the bars can be $${tex(distance)}$ or $${tex(neg(distance))}$. The inputs are $u=${tex(roots[0]!)}$ or $u=${tex(roots[1]!)}$.`,
        `Only ${m(tex(u))} is listed. Substitution gives $f(${tex(t)})-f(${tex(u)})=${tex(known)}-${wordingSince(3) ? term(tex(target)) : `(${tex(target)})`}=${tex(difference)}$.`,
      ],
    };
  }
  throw new Error("Cannot construct absolute-output choices");
}

export function advancedAlgebraGapProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const e = advancedAlgebraGapEntries[meta.id];
  if (!e || forcingLegacySurfaces() || (force && !e.tasks.includes(force)))
    return null;
  const task =
    force ??
    chooseAxes(meta.id, seed, {
      "advanced-task": defineAxis("advanced-task", ["legacy", ...e.tasks], {
        legacy: "legacy",
        since: e.since,
        silentLegacy: true,
        weights: [e.tasks.length, ...e.tasks.map(() => 1)],
      }),
    })["advanced-task"];
  if (task === "legacy") return null;
  const axes: Record<string, string> =
    task === "exponential-symbolic-intercept"
      ? {}
      : task === "monomial-denominator-power"
        ? chooseAxes(meta.id, seed, {
            representation: defineAxis("representation", [
              "power-over-factor",
              "reciprocal-product",
            ]),
          })
        : task === "monomial-quotient"
          ? chooseAxes(meta.id, seed, {
              variables: defineAxis("variables", ["two", "three"]),
              "target-expression": defineAxis(
                "target-expression",
                ["mixed-powers", "denominator-only"],
                { weights: [4, 1] },
              ),
            })
          : task === "monomial-product"
            ? chooseAxes(meta.id, seed, {
                variables: defineAxis("variables", ["two", "three"]),
                // Tests also print product choices with negative exponents
                // left in place (m^4q^20z^-3), not only as fractions.
                "exponent-form": defineAxis("exponent-form", [
                  "positive",
                  "signed",
                ]),
              })
          : task.startsWith("monomial-")
            ? chooseAxes(meta.id, seed, {
                variables: defineAxis("variables", ["two", "three"]),
              })
            : task.startsWith("negative-power-")
              ? {}
              : task.startsWith("clear-square-")
                ? chooseAxes(meta.id, seed, {
                    "answer-format": defineAxis("answer-format", [
                      "one-input",
                      "all-roots",
                    ]),
                    "number-domain": defineAxis("number-domain", [
                      "integer",
                      "rational",
                    ]),
                  })
                : chooseAxes(meta.id, seed, {
                    representation: defineAxis("representation", [
                      "like-terms",
                      "affine",
                    ]),
                    "number-domain": defineAxis("number-domain", [
                      "integer",
                      "rational",
                    ]),
                  });
  const r = rng(`${meta.id}:${task}`, seed);
  const item =
    task === "exponential-symbolic-intercept"
      ? exponentialInterceptItem(r)
      : task.startsWith("monomial-")
        ? monomialRuleItem(
            r,
            task,
            axes.variables!,
            axes["target-expression"] ??
              axes.representation ??
              axes["exponent-form"]!,
          )
        : task.startsWith("negative-power-")
          ? negativePowerItem(r, task)
          : task.startsWith("clear-square-")
            ? clearSquareItem(
                r,
                task,
                axes["answer-format"]!,
                axes["number-domain"]!,
              )
            : absoluteOutputItem(
                r,
                axes.representation!,
                axes["number-domain"]!,
              );
  return {
    ...finish({ ...meta, version: e.since }, seed, task, item),
    variant: { id: task, axes: { task, clause: task, ...axes } },
  };
}
