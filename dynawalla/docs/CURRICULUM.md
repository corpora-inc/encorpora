# Dynawalla — Curriculum

Authoring model and immutability rules: [ADR-0006](DECISIONS/ADR-0006-typed-ts-curriculum-exact-arithmetic.md).
Scope cut and why: [ADR-0002](DECISIONS/ADR-0002-v1-scope-cut.md).
The gates that enforce all of this: [GATES.md](GATES.md).

## What exists

The code is the list: skills are in `packs/shared/curriculum/src/graph/domains/`, generator families in `src/generators/registry.ts`, misconception rules in `src/malrules/`. Only skills with `status: "active"` reach a child. From `dynawalla/curriculum/`, `npm run check` reports on all of them.

**`alg` starts at grade 1.** On `8 + 4 = ☐ + 5`, roughly 5% of grade 1–2 children answer
7; in one sample *all 145 sixth graders* answered 12 or 17; equal-sign knowledge at
second grade predicts fourth-grade algebra competence.
`dw.alg.equality.balance-meaning` is a grade-1 node and the balance scale is one of the
representations.

**Fractions are prioritized ahead of any breadth elsewhere.** Elementary fraction and
division knowledge uniquely predicts high-school algebra achievement 5–6 years later,
controlling for IQ, working memory and family income, replicated in US and UK
longitudinal samples.

## Node identity

Ids are `dw.<domain>.<cluster>.<slug>`, matching
`^dw\.[a-z0-9-]+\.[a-z0-9-]+\.[a-z0-9-]+$`, and are **immutable forever** — they are
mastery keys on learner devices. A rename means minting a new id and setting
`status: "deprecated"` + `supersededBy` on the old one, which stays hidden from
scheduling.

**Grade is not in the id.** It is `gradeBand { earliest, nominal, latest }`, because
Singapore teaches fraction-of-a-whole at P2, CCSS starts fractions at grade 3, and
England mandates 12×12 tables by Y4. All three frameworks agree on the spine and
disagree on timing by 1–2 years, so **progression gates on prerequisites, never on
grade.**

**Difficulty is not in the id.** It is a per-level generator parameter.

`SkillNode` carries: `rev`, `status`, `title`/`learnerGoal` as locale keys (never
English literals), `domain`, `cluster`, `bigIdeas`, `gradeBand`, `strandRole`, an NRC
`proficiency` 4-tuple, `classification`, `fluencyTarget?`, `prereqs: Edge[]`,
`difficulty { b, levels }`, `misconceptions`, `contrastsWith?`,
`representations { required, optional }`,
`generator { family, familyRev, params, forms, minVariants, consumes }`, `probes`,
`provides: CapabilityTag[]`, and `standards? { ccss, sg, uk }` **as codes only**.

Edges are `requires` / `extends` / `supports` / `contrasts`.

## Exercise contract — three non-negotiables

```ts
Exercise {
  exerciseId: `${family}@${familyRev}:${skillId}:L${level}:${seed}`
  skillId, level, seed
  prompt: PromptSpec          // { key: LocKey, slots } — NEVER a rendered string
  representation?: RepSpec
  answer: { canonical, alsoAccept }
  distractors: { value, misconception? }[]
  check: { kind, tolerance? }
  solution: SolutionStep[]
}
```

1. **Exact rational arithmetic only.** No IEEE floats in any generator or checker.
   `0.1 + 0.2 !== 0.3` produces deterministically wrong decimal answers that no
   flaky-test detector will ever surface. A lint bans bare float ops in `curriculum/` and
   `engine/`.
2. **Seeded, pure and platform-stable.** Own PRNG, never `Math.random`, byte-identical
   on x86 and arm64, no `Intl` inside generation, no key-order assumptions.
3. **Structured prompts, never strings.** One template key translated once serves every
   seeded instance forever, so localization cost scales with template count rather than
   content volume.

## Difficulty

`b` is a **pure function of generator parameters**, e.g.

```
b = b_skill
  + 0.55·regroupings
  + 0.30·(maxDigits − 2)
  + 0.25·zeroBorrowThrough
  + 0.20·noAnchor
  − 0.35·specialCase
  + repOffset + formOffset
```

with every coefficient in one `constants.ts`. That is why no item-calibration corpus is
needed — and it is falsifiable, which is what gate **EG-5** exists to do. See
[ADAPTIVE_LEARNING.md](ADAPTIVE_LEARNING.md).

## Generator families

A family is one interaction form with one answer checker; difficulty is its parameters. `column-op`, with its operation, digits and regrouping positions, covers a whole ladder of addition and subtraction.

## Word problems are locale content, not translation

`contextTheme` is a **locale-scoped asset**: per-locale name pools, object pools,
currency and unit sets, **authored** by whoever owns that locale. Gate CG-21 requires
every active word-problem family to have a populated context set in all launch locales.
The CCSS compare phrasings ("how many more", "how many fewer") do not map one-to-one
across languages and are reviewed by a native speaker per locale before those families
go `active`.

## Mal-rules — executable, triple-duty

A mal-rule is a pure `(exercise) => AnswerValue | null` reproducing a documented buggy
procedure. One function gives three things:

- **principled distractors** (a wrong answer a real child would actually produce),
- **diagnosis** — if the child's answer *equals* the mal-rule output, you know *which*
  bug fired,
- **error-analysis content**: "here is someone's work, find the mistake".

The evidence base: Brown & Burton's BUGGY work found 39% of 1,300 students showed
consistent buggy behaviour on place-value subtraction; recent catalogues encode ~101
mal-rules across ~498 templates.

The rules concentrate where the evidence is genuinely deep:
`mis.add.smaller-from-larger` (5,001 − 2,798 = 3,797 — the smaller digit taken from the
larger in every column),
`mis.add.borrow-across-zero` (602 − 437 = 265, and 5,001 − 2,798 = 3,203 — regrouped all
the way down, never decremented the leading digit), `mis.add.misaligned-columns`,
`mis.add.carry-dropped`, `mis.mul.makes-bigger`, `mis.mul.partial-product-misaligned`
and `mis.mul.forgot-the-shift` (both children of one `mul.shift-not-applied` parent —
the same place-value slip, but `47 × 100` answered as `47` is not a row misplaced and
does not get the two-row repair),
`mis.div.divisor-must-be-smaller`, `mis.div.remainder-dropped`,
`mis.frac.add-numerators-and-denominators`,
`mis.frac.larger-denominator-larger-fraction` (both children of one
`whole-number-bias` parent so remediation routes together),
`mis.frac.mixed-number-concatenation`, `mis.alg.equals-as-operator`,
`mis.ns.place-value-digit-reversal`, among others. Not every one of these is implemented:
`src/malrules/` is the list of those that are.

**Safety rule: mal-rule labels are internal.** Learner-facing feedback names the *correct
idea*, never the child's defect. A lint enforces it (`M-16`).

**Honesty rule:** the catalogue is deep for multi-digit subtraction, decent for the
multiplication and division algorithms, and thin for fractions and word problems. Where
it is thin, default to "unclassified error" and a faded worked example. **Never invent a
bug**, and never promise "we always tell you where your thinking broke."

## Representations

| Representation | Carries |
|---|---|
| Counting board / abacus | Place value and regrouping. This is the LOCATE representation for borrow-across-zero. |
| Balance scale | The equals sign as a **relation**, not an operator. |
| Gear train | Multiples, factors, LCM. |
| Number line / bar model | Magnitude, fractions, comparison. |

## Legal

Titles and descriptions are **authored originally**; standards are stored as **codes
only**. CCSS text is copyrighted by the NGA Center and CCSSO under a license limited to
purposes supporting the Initiative and requiring a specific notice, and this repository
is public. Codes are short factual identifiers. A public *alignment claim* is a separate
exposure — [ADR-0010](DECISIONS/ADR-0010-standards-alignment-claim.md).

`030-grade3/` and `math-foundations-02-grade/` in this repo may be mined once as a naming
and coverage seed, then the dependency dropped. They are book prose, not a graph, and
must never become a second source of truth.
