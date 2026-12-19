# Corpán Beyond: phased build plan

Trunk-based: each numbered item is one small squash PR. WIP = 1.

## Phase 1 — the spine

Everything downstream depends on these; they are also the highest-confidence
items in the research corpus.

1. **Foundation (this PR).** Product scaffold: README, AGENTS, architecture,
   plan, and the `schema` package — core types for learner profiles,
   transfer-matrix cells, parameter packs, telemetry events, and evidence
   grades, with validators and tests. The evidence law becomes type-level.
2. **English-target pair packs.** The transfer matrix's English column
   extracted into `data/matrix/` text files — one pack per first-language
   group, each value carrying its grade and source. This is the fuel for the
   first product slice (English for speakers of any of the 51 languages).
3. **E1 scheduler.** FSRS memory model and review policy as separate,
   versioned modules; relearn-to-criterion; interleave-confusables and
   never-batch constraints; deterministic decision traces; log-loss harness
   so scheduler changes are measurable offline.
4. **Personalization merge + demo.** Profile → merged engine configuration
   (the proximity × proficiency × recency rule, heritage weighting, direct
   vs inferred evidence kept apart) and a small CLI that proves the loop:
   profile in, personalized session plan out, trace attached.
5. **CI wiring.** A path-filtered corpan-beyond job under the existing
   `ci-gate` aggregate. Separate PR, touching only workflow config, reviewed
   extra carefully because it is the one place a corpan-beyond change meets
   shared infrastructure.

## Phase 2 — the first product slice, deep

English-from-any-L1, built on the spine:

- **E2 perception training** with adaptive variability dials; multi-talker
  minimal-pair audio banks produced on local compute (the Spark) and stored
  in object storage (S3); per-contrast confusion priors from the pair packs.
- **E10 grammar capsules** for the English modules the matrix switches on or
  off per first language (articles for article-less L1s first).
- **E3 contrast drills** fed by the false-friend and property sets of PR 2.
- **E8 placement** including savings-based credit for prior knowledge.
- **E14 generation pipeline**: generate-and-select with deterministic
  known-word constraints and a level classifier; nothing generated ships
  without passing selection. Per-language evaluation harness before any
  language ships generated content.
- **Telemetry store + export**: embedded local store, srs-benchmark export,
  consented sync contract.

### Phase 2 status (2026-12-19)

Engine cards merged: telemetry store + export (#2972), E3 contrast drills
with the first member-scoped false-friend inventories (#2974), E10 article
capsules (#2982), E2 perception core with the audio-bank manifest contract
(#2984), E8 placement with savings credit (#2986), E14 generate-and-select
gates (this PR). Parked, each awaiting its own go: multi-talker audio-bank
generation on the Spark → S3 (needs cleared compute time and job specifics);
probe item banks and full per-pair false-friend inventories land as content
PRs.

## Phase 3 — hosts and the loop

- **Web host** (AMP-style): accounts, consented sync, experiment
  infrastructure, insight dashboards; the improvement loop.
- **Offline host adapter**: how Corpán-style on-device products consume the
  engines (possibly as a Corpán pack — explicit integration decision, not
  assumed).
- **Experiment governance**: registered experiments with delayed retention
  probes as primary endpoint; engagement as guardrail, never the goal.

## Open decisions (parked, each gets its own discussion)

- Variety rulings that block content work: Arabic register strategy, Tamil
  spoken/literary split, Hindi-Urdu shared core, Cantonese independence,
  Portuguese fork metadata.
- Whether and how the research corpus itself is open-sourced.
- Migration path for the existing 51 Corpán courses and learner histories.
- Pilot market and experiment order; grant-aligned demo scope.
