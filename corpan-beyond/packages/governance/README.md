# @corpan-beyond/governance

How an experiment flag earns its way to a default. The merge marks every
action whose grade fails `mayShipAsDefault` as an experiment flag; this
package governs what may happen to such a flag afterward.

- **Registered experiments.** A flag is served only under a registered
  experiment: hypothesis, the graded value under test (with its sources, per
  the evidence law), at least two arms with exactly one control, and a
  versioned policy context. `auditFlags` is the serving gate: a flag with no
  RUNNING experiment is an error, not a soft warning.
- **Delayed retention is the endpoint.** The primary endpoint of every
  experiment is a delayed retention probe (at least 7 days). Engagement,
  session length, dropout and their relatives are guardrails: they can stop
  an experiment, never win one.
- **Promotion is the same gate as shipping.** A stopped experiment promotes
  only with new evidence whose grade passes `mayShipAsDefault`, the exact
  function the merge consults. Until then the flag stays an experiment,
  whatever the dashboards say.
- **Lifecycle.** draft → running → stopped → promoted | abandoned, nothing
  else. Pure functions and an in-memory registry; hosts own persistence.
