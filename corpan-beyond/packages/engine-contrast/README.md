# @corpan-beyond/engine-contrast

E3: contrastive vocabulary. Turns a merged personalization plan into
drills, following the corpus's paired-contrast rule — the trap and its
correct translation live in the same item, because false-friend
interference is real, beginner-weighted, and best pre-empted explicitly
(multilingualism-transfer.md §3, T2).

- **`buildContrastDrills(plan)`** — false-friend items from the plan's
  scoped inventories, plus bridge/contrast drills for every E3-tagged
  action; ship mode and provenance carried through from the evidence law.
- **`contrastConfusableSets(drills)`** — set-mates must never land in the
  same introduction batch; this emits the confusable sets the E1 planner's
  never-batch constraint consumes directly.

Pure functions of the plan; no I/O, no clock, no randomness.
