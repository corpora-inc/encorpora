# @corpan-beyond/engine-perception

E2: perception training (HVPT). Contrasts are evidence-graded data
(`data/perception/`), switched on per learner by the E2 transfer
properties in their merged plan; the engine builds identification-format
trials — hear one word, pick between the pair — with multi-talker slots.

- **Variability is a dial, not dogma.** Multi-talker input is the T2-backed
  default; the policy ramps talker count on rolling accuracy, within
  versioned bounds, and telemetry recalibrates it. Single-talker arms are a
  registered experiment, not a silent setting.
- **The Spark/S3 seam.** Audio banks are generated artifacts: they and
  their manifests live in object storage, never in git. This package ships
  the manifest *contract* and validator (at least two talkers, both sides
  of every pair). Sessions plan against talker slots and mark trials
  `bank-pending` until a manifest resolves them to object keys.
- **Same ship rule as everywhere.** A contrast or driving property below
  the default bar runs as an experiment flag (th-substitution ships
  flagged; r-l ships default).
- **Telemetry glue.** `trialToReviewEvent` turns a trial result into a
  `ReviewEvent` (modality "listen") for the local-first log.

Pure functions of plan, policy, seed, and manifest.
