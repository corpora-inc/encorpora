# @corpan-beyond/engine-generation

E14: generate-and-select. Generators — the on-device model, jobs on the
Spark, humans — produce candidates; this package is the deterministic
gate nothing ships around.

- **Known-word constraint**: every content token must be known to the
  learner or within the item's new-word budget. Tokenization is pluggable;
  the default is deliberately simple and target-language work arrives with
  each language's content.
- **Level gate**: a pluggable classifier interface with a conservative
  frequency-band baseline. The corpus rates CEFR classifiers T4 (exact-level
  agreement 58–77%), so the gate works in coarse bands and rejects upward.
- **Traceable decisions**: every rejection names its reasons; every
  candidate carries generator provenance (id + version).
- **Clearance rule**: a per-generator, per-language eval report (accept
  rate, reason histogram) against versioned policy thresholds — a language
  ships generated content only after its generator clears them.

Pure functions; no model calls, no I/O, no clock.
