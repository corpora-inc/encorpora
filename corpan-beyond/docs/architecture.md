# Corpán Beyond: architecture

This document maps the December 2026 research corpus (an internal,
evidence-graded synthesis of second-language-acquisition research across all
51 Corpán languages, 12 family briefs, and a 144-cell first-language transfer
matrix) onto buildable modules. It states structure, not efficacy.

## The five-way separation, adapted from AMP

AMP's pathway model separates curriculum value, pathways, problem demands,
learner evidence, and selection policy. The same separation holds for
language, with language-specific content in each slot:

1. **Curriculum value** — what deserves attention for this language and this
   learner's goal: coverage-driven vocabulary selection, high-value sound
   contrasts, grammar features weighted by communicative payoff.
2. **Pathways** — prerequisite and developmental ordering: syntax staircases
   where research supports them, script-before-spelling, sound-before-script
   for new contrasts, proficiency gates that comprehension may run ahead of.
3. **Item demands** — what one exercise asks of the learner: modality,
   script, register and variety tags, contrast identity, known-word
   constraints. Variety and register are item attributes, never course forks.
4. **Learner evidence** — memory states per item (the scheduler's model),
   skill evidence per feature, and — kept strictly apart — *inferred* priors
   from the learner's language background. Direct evidence and transfer
   predictions never mix in one number.
5. **Selection policy** — the session planner: a versioned, validated
   configuration allocating time across input, output, deliberate study, and
   fluency work, then choosing items under the engines' constraints.

## Universal engines

Fourteen engines recur across every family brief. An engine is a pure
library: no I/O, no network, no language opinions. Each consumes parameter
packs and emits decision traces.

| Engine | Role (phase it lands) |
|---|---|
| E1 scheduler | FSRS memory model + review policy; two-regime grammar scheduling (Phase 1) |
| E2 perception | high-variability phonetic identification training with adaptive variability dials (Phase 2) |
| E3 contrast | cognate front-loading, false-friend paired contrasts, L1-keyed notes (Phase 1, data; Phase 2, drills) |
| E4 script | script instruction, scaffold fading (romanization, furigana, vowel marks) (Phase 2) |
| E5 input | comprehensible-input selection under coverage gates (Phase 3) |
| E6 fluency | timed retrieval on known material, delayed-feedback recaps (Phase 3) |
| E7 feedback | corrective-feedback policy; precision-gated automated judgments (Phase 3) |
| E8 assessment | placement, savings-based credit for prior knowledge (Phase 2) |
| E9 intercomprehension | receptive-first fast-tracks between sibling languages (Phase 3) |
| E10 grammar | explicit-first capsules, developmental-sequence gating, morphology routing (Phase 2) |
| E11 register | variety/register/script modules over one lexeme core (Phase 2, schema; Phase 3, surfaces) |
| E12 vocabulary | frequency- and cognate-aware selection, never-batch rules (Phase 1, rules in schema) |
| E13 motivation | streak integrity, anxiety-aware defaults, honest difficulty messaging (Phase 3) |
| E14 generation | AI content generation behind generate-and-select QA gates; never ships raw (Phase 2, pipeline) |

## Parameter packs

A pack is a small text file (git-versioned, human-reviewable) scoped to a
family, a language, a variety, or an ordered language pair. Packs carry
dials, toggles, orderings, and item sets — each value with an evidence grade
and source reference. The declarative-config-in-text pattern follows the
house one-off products: declare the thing in clean text; pipelines expand it.

The content layer follows the Atlas pattern (the AP World History atlas:
one text entry per concept with typed relations, every surface — explore,
timeline, map, practice — derived from the same sources): one entry per
lexeme, contrast, or grammar feature, with typed links such as
confusable-with, cognate-of, member-of-cluster, and prerequisite-of. Decks,
drills, placement probes, and progress views are derived from entries and
links; nothing user-facing is authored twice.

The transfer matrix contributes pair packs keyed `L1 → target`, following the
cell contract: `pace_modifier`, `positive_properties[]`,
`negative_properties[]`, `false_friend_sets[]`, `fast_track`,
`evidence_grade`, `evidence_refs[]`, `member_scope`.

**Merge rule.** For a learner knowing several languages, each property's
donor is chosen by weight `proximity × proficiency × recency`; the strongest
donor predicts both help and intrusion. Heritage languages count as
high-weight donors for sound and high-frequency vocabulary even at low
measured proficiency. Weights taper as target proficiency grows; the taper
schedule is policy, not model.

## One core, two hosts

```
            packages/ (pure engines)         data/ (parameter packs)
                     \                         /
                      learner profile → merged engine config
                     /                         \
   offline host (Corpán-style)          web host (AMP-style)
   embedded store, on-device            server store, consented sync,
   log stays local                      insights and experiments
```

The offline host is a complete product without ever syncing. The web host
adds the improvement loop: aggregated, consented telemetry feeding
experiments and pack corrections.

## Telemetry

An append-only event log. Review events carry the fields needed to export to
the srs-benchmark format (so scheduler quality is measurable against public
research), plus item features, session position, modality, and the decision
trace id. Interference events attribute intrusions to a donor language when
detectable. Privacy rules in [AGENTS.md](../AGENTS.md) govern everything
here.

## What this architecture refuses to do

- No pedagogical value without an evidence grade and source.
- No silent defaults from `C`-graded cells; they ship as flagged experiments.
- No mastery credit from transfer predictions.
- No semantic-cluster batching; no same-radical or same-root introduction
  sets.
- No "research shows" copy unless the grade supports it.
- No efficacy claims for the product itself until an arms-length evaluation
  exists.
