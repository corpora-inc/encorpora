# @corpan-beyond/host-demo

A browser host that runs a learner session end to end on the merged
engines: onboarding routes (E8), a placement staircase with savings
credit (E8), a plan merged from the typed transfer cells, scheduled
drills (E1 + E3), the article capsule (E10), HVPT listening trials (E2),
and an append-only, local-first decision record (telemetry) with a
consent-gated sync preview.

```sh
# from corpan-beyond/
npm run dev --workspace @corpan-beyond/host-demo
```

What it demonstrates, deliberately:

- Every claim on screen carries its evidence grade, and a C-graded value
  is served only as a named experiment flag with its inference stated.
- Pace copy is expectation only; savings credit is labeled seeded, not
  mastered; nothing says "research shows".
- Every served item appends a decision trace; the Data screen shows the
  record and exports it (JSONL, srs-benchmark CSV).
- The profile, including the sensitive heritage flag, never leaves the
  device; the sync preview shows telemetry's field allowlist doing its
  work.
- Audio banks live in object storage, never in git. Point the host at a
  bank root (or mirror one under this package's `public/`, which is
  gitignored); absent banks degrade to the engine's bank-pending trials.

Host-authored content the engines do not supply (banded placement items,
lesson copy for the capsule variants) lives in `src/app/content.ts`.
