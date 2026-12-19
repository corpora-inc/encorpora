# @corpan-beyond/engine-grammar

E10: grammar capsules. A capsule is a versioned, evidence-graded
instructional unit for one feature (articles first) with variants —
full, reduced, concept-bridge — switched on per learner by the transfer
properties in their merged plan.

- **`validateCapsule`** — the evidence law for capsule data: every variant
  carries a grade and sources; a property id may activate only one variant.
- **`selectCapsules(plan, capsules)`** — deterministic variant selection:
  the heaviest driving action wins; at equal weight a member-scoped finding
  outranks a group default (Bulgarian's native article concept beats the
  Slavic-group fluctuation row). Ship mode combines the variant grade and
  the driving action — nothing below the default bar ships silently.
- **Re-exposure hook** — where instructed gains decay (Umeda et al. 2019,
  articles for ja-L1), the capsule plan tells E1 to schedule aggressive
  spaced re-exposure instead of treating the capsule as done.

Pure functions of the plan; capsule content lives in `data/capsules/`.
