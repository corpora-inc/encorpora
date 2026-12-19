# @corpan-beyond/telemetry

Append-only, local-first telemetry. This package owns the invariants; the
host (offline SQLite on device, a database on the web) owns persistence.

- **`EventLog`** — review, interference, and decision-trace records,
  validated on append, frozen forever, never updated or deleted. JSONL
  round-trip (`toJsonl` / `fromJsonl`) for host storage.
- **`srsBenchmarkCsv`** — exports review history in the public
  srs-benchmark format (`card_id,review_th,delta_t,rating`) so scheduler
  quality stays comparable to published research.
- **`prepareSyncBatch`** — the consented sync contract: throws without
  explicit dated consent, and copies only per-type-allowlisted fields, so
  nothing a host attaches to an event can leave the device by accident.

See `corpan-beyond/AGENTS.md` ("Telemetry and privacy") for the law this
package enforces.
