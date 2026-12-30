# Corpán Beyond

Corpán Beyond is the evidence-based modular learning engine for language. It
adapts the modular synthesis that powers AMP — explicit curriculum value,
prerequisite pathways, separated learner evidence, and a versioned selection
policy — from mathematics to the acquisition of the 51 languages Corpán
teaches, personalized by each learner's native language and every language
they already know.

It is a standalone product directory. It changes nothing in `corpan/` or
`amp/`, imports no code from them, and nothing imports it. The live Corpán
app does not depend on it.

## What it is

Three layers, kept strictly apart:

1. **Universal engines** (`packages/`) — deployment-agnostic TypeScript
   libraries: the spaced-repetition scheduler (FSRS), perception training,
   contrastive drills, script instruction with scaffold fading, session
   planning. An engine knows *how* to teach; it holds no opinions about any
   particular language.
2. **Parameter packs** (`data/`) — small, human-readable text files, versioned
   in git, that tell the engines *what is true for a language, a language
   family, or an ordered pair of languages*: which sound contrasts a Japanese
   speaker needs for English, which false friends trap a Spanish speaker,
   which grammar modules switch off because the learner's first language
   already provides the concept. Every pedagogical value carries an evidence
   grade; corrections propagate by editing a text file.
3. **Personalization** — the learner profile (first language, every known
   language with proficiency and recency, heritage background, target)
   selects and merges parameter packs into a per-learner engine
   configuration. Direct evidence about the learner is never conflated with
   what transfer research merely predicts.

## One core, two kinds of host

Corpán runs almost fully offline on devices; AMP is fully web and earns its
improvement loop from data. Corpán Beyond is built so one core serves both:
engines are pure libraries with no I/O assumptions, learner state lives in an
embedded store, and telemetry is an append-only local event log that an
online host can sync and an offline host can keep private. Offline-first
hosts (Corpán-style) and web hosts (AMP-style) consume the same packages and
the same parameter packs.

## Status

In development, and used by no product. The engines and the first parameter packs, for
English, are here; the only host is the in-tree [reference host](packages/host-web/README.md),
built the house way (React and the shared UI parts) so its screens can move into a
product when an integration decision is made. Inventory and scaffolding do not establish
instruction, assessment, or learning outcomes; claims about efficacy are governed by the
evidence rules in [AGENTS.md](AGENTS.md).

## Develop

Prerequisites: Node 22 or newer. From `corpan-beyond/`:

```sh
npm ci
npm run tsc     # typecheck all packages
npm test        # run all package tests
```

## Layout

```
corpan-beyond/
  README.md           this file
  AGENTS.md           product norms: evidence law, independence, gates
  docs/
    architecture.md   engines, parameter packs, personalization, dual hosts
    plan.md           the phased build plan
  packages/
    schema/           core types: profiles, cells, packs, telemetry, evidence
    engine-*/         one teaching engine each
    personalization/  profile and packs merged into one plan
    telemetry/        the append-only event log
  data/               parameter packs and transfer-matrix cells (text form)
```
