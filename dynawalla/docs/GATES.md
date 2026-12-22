# Dynawalla — Gates

Two families of automated gate. **CG-series** validate the curriculum, its generators and
its renderers. **EG-series** validate the engine against simulated and real learners.

A bare `C-NN` or `G-NN` elsewhere is an item of the [July 2026 plan](ACCEPTANCE_CRITERIA.md), not a gate. `dw-curriculum check` prints every CG gate, with `pending` for one that is not implemented.

---

## CG-series — curriculum

| Gate | What it checks |
|---|---|
| **CG-1** | Id hygiene and immutability — no shipped `active` id removed or re-pointed |
| **CG-2** | Acyclic `requires ∪ extends`, by Kahn topological sort, **printing the actual cycle** |
| **CG-3** | Edge integrity — targets exist, edge kinds valid |
| **CG-4** | Two-way reachability — unreachable node = error, dead-end = warn |
| **CG-5** | Grade sanity — `prereq.nominal ≤ node.nominal` |
| **CG-6** | **Capability flow** — `provides` on skills, `consumes` on bindings; the only mechanically sound *missing-edge* detector, and it suggests the edge |
| **CG-7** | **Bidirectional generator ownership** — merge blocker |
| **CG-8** | **Renderer ownership** — merge blocker |
| **CG-9** | Level coverage by **running** generators over N seeds, ≥`minVariants` distinct |
| **CG-10** | Variant-space adequacy — <2% duplicates over 1,000 draws |
| **CG-11** | Self-consistency — the family's own checker accepts `canonical` and every `alsoAccept`, and rejects every distractor, over 1,000 seeds; and every generated item's `AnswerSchema` passes `schemaDefect` |
| **CG-12** | Mal-rule fidelity — ≥95% divergence from the correct answer |
| **CG-13** | **Choice-laundering ban** — no `conceptual`/`reasoning` skill binds a choice-only generator |
| **CG-14** | **Locale round-trip** — every `canonical`/`alsoAccept` survives format→parse in all launch locales; every count slot declares its CLDR plural set |
| **CG-15** | Grade-band coverage matrix (grade × domain) — empty cell is an error at release, a warning in draft |
| **CG-16** | Determinism + committed output-hash snapshots on **macOS and Linux**; changed output without a `familyRev` bump is an error |
| **CG-17** | Performance — `generate()` p95 <5 ms, p99 <20 ms |
| **CG-18** | **Accessibility** — every representation has a text alternative; nothing solvable by colour alone |
| **CG-19** | i18n completeness, plus a lint that no `Exercise.prompt` is a bare string |
| **CG-20** | Standards traceback — **report-only, never blocking** |
| **CG-21** | Word-problem context sets populated per locale for every active word family |
| **CG-22** | **LOCATE capability** — a mal-rule may be tagged LOCATE-capable only if it has a bound contrast representation |

### The four that carry the most weight

**CG-7 — generator ownership.** A curriculum row without a working generator cannot reach
`status: active`. Draft nodes are allowed but are excluded from the shipped graph and
from all coverage math. Without this, the graph becomes a wish list.

**CG-8 — renderer ownership.** A skill cannot go `active` unless its generator's
`AnswerSchema` kind **and every `representations.required` RepId** has a registered,
tested renderer. This is the gate the first draft was missing entirely: a generator can
emit a perfectly valid `Exercise` that the app cannot draw.

**CG-13 — choice-laundering ban.** CG-7 and CG-8 are both trivially satisfiable by making
everything multiple choice. CG-13 is what stops "Which of these is a line of symmetry?
A B C D" from counting as geometry coverage. It is the mechanical form of
[ADR-0002](DECISIONS/ADR-0002-v1-scope-cut.md) and without it the scope cut is a
promise rather than a constraint.

**CG-16 — determinism.** Generators run in a WebView on iOS, Android and desktop. Any
`Math.random`, any `Intl` inside generation, or any key-order assumption produces
different exercises per device and makes a bug report irreproducible. Snapshots are
committed and checked on both runners. CG-16 does not run in a real
Android WebView.

### Failing-case tests

Every gate ships with a test that **deliberately violates it** and asserts the gate goes
red. A gate with no failing-case test is indistinguishable from a gate that silently
passes everything, and this program has an in-repo precedent for exactly that failure
mode (the pack-shared directory that sets a filter true and is then skipped by the job
that consumes it).

### Where they run

CI's `dynawalla-curriculum` job runs `npm run check` (200 seeds per level) on Linux and macOS. `npm run check:full` (1,000 seeds per level) is run by hand.

---

## EG-series — engine

Run by the simulation harness. See [ADAPTIVE_LEARNING.md](ADAPTIVE_LEARNING.md).

| Gate | What it checks |
|---|---|
| **EG-1** | Engine purity — no IO, no DOM, no `Date.now`, no `Math.random` reachable from `engine/` |
| **EG-2** | Determinism — identical seed yields byte-identical transcripts across two runs and across macOS and Linux |
| **EG-3** | State size — <100 KB per learner after 500 simulated sessions, every persona |
| **EG-4** | Performance — `nextExercises(8)` p99 <5 ms, `applyResult` p99 <1 ms |
| **EG-5** | **Calibration** — reliability diagram within ±0.06 per 0.05 bin over ≥200 items, against the **misspecified** personas and against the M2 real-child residual fixture |
| **EG-6** | Scheduler invariants — every anti-frustration and anti-stagnation rule as its own named test |
| **EG-7** | Controller stability — over any 50-item window, per-item `\|ΔpTarget\|` under bound, sign alternating ≤ N times |
| **EG-8** | Persona outcome gates — see the mapping below |
| **EG-9** | Diagnosis quality — bug recall ≥0.85 within 6 firings; false-positive rate <0.05 on bug-free personas; `\|Δθ\| < 0.2` on untouched skills |
| **EG-10** | Trace fidelity — golden transcripts assert on `SelectionTrace`, produced by the same code path that made the decision |

**EG-5 lands before the scheduler, deliberately.** Everything downstream measures the
wrong thing if `b()` is not real, and against a self-consistent simulator EG-5 would pass
by construction and tell you nothing.

### EG-8 — which persona maps to which acceptance item

There are **eleven** personas: ten behavioural plus one misspecification persona
([ADAPTIVE_LEARNING.md](ADAPTIVE_LEARNING.md)). Six have an acceptance-level pass
condition; the other five are covered by other gates, and EG-8 does not invent one for
them.

| Persona | Pass condition |
|---|---|
| `accurate-counter-on` | `A-03` |
| `pure-guesser` | `A-04` |
| `slow-accurate` | `A-05` |
| `fast-careless` | `A-06` |
| `fatiguer` | `A-07` |
| `struggling` | `A-08` |
| `steady-strong`, `returning-lapser`, `rapid-improver` | no EG-8 condition — covered by EG-5 calibration and EG-6 invariants |
| `single-misconception` | no EG-8 condition — covered by EG-9 |
| misspecification | no EG-8 condition — it is EG-5's instrument, not an outcome persona |

### Every EG-gate is labelled

**REGRESSION BOUND** — the threshold is derived from a pilot run and exists to catch
drift. **PEDAGOGICAL ASSERTION** — the threshold is derived from theory and a violation
means the behaviour is wrong, not that the bound is tight.

This labelling is not bureaucracy. Corpán set 11 ship gates of which three were
mathematically unsatisfiable under any scheduler, because the synthetic learner had
**fixed ability**; it cost two full calibration rounds and a spec amendment to discover.
When a gate fails, the label tells you whether to fix the code or to question the bound —
and "a different marginal leg fails on each seed" is treated as a **FAIL**, not as noise.

### Where they run

CI's `dynawalla-engine` job runs `npm test`, which includes a smoke of the harness. `npm run harness:nightly` is the long run; no workflow schedules it.
