# English-target transfer cells

One file per learner-L1 group, keyed `<group>.json`, each a `TransferCell`
(see `@corpan-beyond/schema`) for `L1 group → en`. Extracted from the
internal research corpus (`l1-transfer-matrix.md` §2.2, Germanic targets,
restricted to English), December 2026. The corpus itself is not in this
repository by design; these files carry the compiled values plus their
grades and named sources, which is what the engines need.

## Grade semantics (from the matrix)

- **A** — at least one direct T1–T3 study of a member of this L1 group
  learning English, findings reported. A attaches only to the member pairs
  named in `memberScope`; sibling L1s inherit at most B.
- **B** — direct pairing evidence at T4 (error analyses, small-n, learner
  corpora), or T2/T3 evidence from an adjacent configuration.
- **C** — contrastive-analysis inference only. Never a silent default; the
  engine layer must expose C-graded behavior as auditable flags
  (`mayShipAsDefault` is false).
- **C\*** — C, but a known literature exists that was not evaluated.

Per-property grades may differ from the cell grade; the cell grade is the
row's overall grade from the matrix.

## paceModifier

English has no FSI baseline (it is FSI's reference L1), so every pace number
here is a coarse editorial mapping of the matrix's row symbols
(`↑↑ ≈ 0.7, ↑ ≈ 0.9, = 1.0`) — expectation copy only, never gating, and
recalibrated from telemetry once it exists.

## Deferred

False-friend inventories land with content PRs rather than being invented
wholesale. Seed sets exist for ja→en (gairaigo semantic shifts, Daulton
2008), es→en, and de→en (classic pairs, marked as editorial seeds in their
`note`); each set is member-scoped (`members`) so a pair-specific inventory
never fires for a sibling language, and items pair the trap with its
correct translation in one entry (paired-contrast rule, corpus MT§3).
Remaining inventories (Konglish, intra-group pairs) stay empty here until
their content PRs.
