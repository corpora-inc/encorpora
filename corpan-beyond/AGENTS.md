# Corpán Beyond

Corpán Beyond is an independent TypeScript product directory. Follow the
repository trunk procedure. AMP's and AHA's app-specific constraints do not
apply here, but their disciplines do — this product adapts AMP's modular
synthesis to language learning.

## Independence (hard boundaries)

- Never import code from `corpan/` or `amp/`, and never modify files outside
  `corpan-beyond/` in a corpan-beyond PR. Patterns are adapted; code is not
  shared until an explicit integration decision says so.
- Nothing in the monorepo may depend on `corpan-beyond/` yet. The live Corpán
  app and its packs must build and ship exactly as before any corpan-beyond
  change.
- Generated artifacts (audio banks, fitted model weights, built bundles) live
  in object storage, never in git. Text-form sources of truth live in git.

## The evidence law

This product exists because of a research corpus that graded every
pedagogical claim. The grades survive into the code:

- Every pedagogical default (a dial value, a module toggle, an ordering, a
  pace estimate) carries an evidence grade — tiers `T1`–`T6` for findings,
  cell grades `A`/`B`/`C*`/`C` for language-pair values — and a reference to
  its source. The schema package makes the grade field mandatory; do not
  invent a way around it.
- A `C`-graded value is a hypothesis. It ships only as an auditable
  experiment flag with its inference stated, never as a silent default, and
  user-facing copy never says "research shows" about it.
- Direct learner evidence (what this learner demonstrably did) is stored and
  weighted separately from inferred support (what transfer research predicts
  from their language background). Never award mastery from a prediction.
- Corrections propagate: when a source is re-verified and a value changes,
  the parameter pack text file changes in a PR that names the verification.
  Four such corrections happened during the research phase; expect more.

## Determinism and traceability

- Scheduling and selection are deterministic given policy version, seed, and
  review history. Policy values live in validated, versioned configuration —
  never scattered constants. Keep the memory model and the review policy
  separate: the model predicts recall; the policy decides what to do about it.
- Every served item records a decision trace: policy and pack versions,
  selection mode, and why this item was chosen. A session must be
  reproducible from its trace.

## Telemetry and privacy

- Telemetry is an append-only event log, designed local-first: a fully
  offline host accumulates it on device and is a complete product without
  ever syncing. Review events use schema fields exportable to the
  srs-benchmark format so our data is comparable to public scheduler
  research from day one.
- Sync is minimized and consented. Heritage-language background and age are
  sensitive; they never leave the device without explicit consent, and no
  third-party analytics see them ever.

## Language data honesty

- Variety, register, and script are item-level attributes, not course
  boundaries. A language's parameter pack must state which variety its
  values describe (`member_scope`); a value measured for one variety is not
  silently applied to a sibling.
- Never batch semantically clustered vocabulary, same-radical characters, or
  same-root forms into one introduction set; interleave confusables instead.
  This is a T1 finding and a schema-level rule, not a style preference.

## Local gates (before every push)

From `corpan-beyond/`: `npm run tsc` and `npm test`. Both must be green.
Keep PRs small and squash-mergeable: one coherent change each.
