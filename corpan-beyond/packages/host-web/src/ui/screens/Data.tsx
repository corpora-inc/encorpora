/** The decision record, the governance and generation audits, exports,
 * and the consent-gated sync preview. */
import { useState } from "react";
import { Button, Dialog, Notice, Switch } from "@house";
import {
  ConsentError,
  prepareSyncBatch,
  srsBenchmarkCsv,
} from "@corpan-beyond/telemetry";
import { download, resetAll, toggleConsent, useApp } from "../store.js";
import { Card } from "../bits.jsx";

function SyncPreview() {
  const app = useApp();
  try {
    const batch = prepareSyncBatch(app.log.records(), app.consent, Date.now());
    return (
      <>
        <pre className="sync">{JSON.stringify(batch, null, 2).slice(0, 2500)}</pre>
        <p className="hint">
          Only allowlisted fields survive. The profile, including heritage
          background, is not in the batch at all.
        </p>
      </>
    );
  } catch (error) {
    return error instanceof ConsentError ? (
      <p className="hint">No consent, no sync: {error.message}</p>
    ) : (
      <p className="error">{String(error)}</p>
    );
  }
}

export function DataScreen() {
  const app = useApp();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const records = app.log.records().slice(-25).reverse();
  return (
    <>
      <Card>
        <h2>Decision record</h2>
        <p className="hint">
          Append-only, local-first: {app.log.length} record(s) on this device.
          Every served item carries a trace; a session is reproducible from
          these.
        </p>
        <table className="traces">
          <thead>
            <tr>
              <th>#</th>
              <th>type</th>
              <th>what</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.seq}>
                <td>{r.seq}</td>
                <td>{r.type}</td>
                <td>
                  {r.type === "review"
                    ? `${r.cardId} rated ${r.rating}`
                    : r.type === "interference"
                      ? `${r.cardId} donor ${r.donor}`
                      : `${r.selectionMode}${r.experimentFlag ? ` [flag ${r.experimentFlag}]` : ""}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row">
          <Button
            onClick={() =>
              download("corpan-beyond-telemetry.jsonl", app.log.toJsonl(), "application/jsonl")
            }
          >
            Export JSONL
          </Button>
          <Button
            onClick={() =>
              download("srs-benchmark.csv", srsBenchmarkCsv(app.log.reviews()), "text/csv")
            }
          >
            Export srs-benchmark CSV
          </Button>
        </div>
      </Card>
      <Card>
        <h2>Experiment serving audit</h2>
        <p className="hint">
          A flag may be served only while a running registered experiment
          covers it; anything uncovered is withheld from sessions. The
          registry is derived from the shipped cells: one experiment per
          hypothesis-graded property.
        </p>
        {app.registryProblems.map((p) => (
          <Notice key={p} tone="wrong">
            {p}
          </Notice>
        ))}
        {app.audit && app.audit.rows.length > 0 ? (
          <table className="traces">
            <thead>
              <tr>
                <th>flag</th>
                <th>cell</th>
                <th>experiment</th>
                <th>serving</th>
              </tr>
            </thead>
            <tbody>
              {app.audit.rows.map((row) => (
                <tr key={`${row.cell ?? ""}:${row.flagId}`}>
                  <td>{row.flagId}</td>
                  <td>{row.cell ?? ""}</td>
                  <td>
                    {row.experimentId ?? "none registered"}
                    {row.status ? ` (${row.status})` : ""}
                  </td>
                  <td>{row.servable ? "yes" : "withheld"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="hint">
            This plan serves no experiment flags: every action on it ships on
            default-grade evidence.
          </p>
        )}
        {app.audit?.errors.map((e) => (
          <Notice key={e} tone="warning">
            {e}
          </Notice>
        ))}
      </Card>
      <Card>
        <h2>Generated-content audit</h2>
        {app.session ? (
          <>
            <p className="hint">
              Generate-and-select: every candidate faces the gates, and the
              generator ships nothing until it clears the per-language
              clearance rule.
            </p>
            <ul className="list">
              {[
                ...app.session.assembled.generation.gates.accepted,
                ...app.session.assembled.generation.gates.rejected,
              ].map((d) => (
                <li key={d.candidate.id}>
                  &ldquo;{d.candidate.text}&rdquo;{" "}
                  {d.accepted ? (
                    <span className="hint">passed every gate</span>
                  ) : (
                    <span className="hint">rejected: {d.reasons.join("; ")}</span>
                  )}
                </li>
              ))}
            </ul>
            <p className="hint">
              Clearance for {app.session.assembled.generation.report.generator}{" "}
              v{app.session.assembled.generation.report.generatorVersion} on
              English:{" "}
              {app.session.assembled.generation.clearance.cleared
                ? "cleared"
                : `refused (${app.session.assembled.generation.clearance.reasons.join("; ")})`}
              . Nothing it generated was served.
            </p>
          </>
        ) : (
          <p className="hint">Start a session to see the gate decisions.</p>
        )}
      </Card>
      <Card>
        <h2>Sync preview</h2>
        <Switch
          label="I consent to telemetry sync"
          detail="Off by default; nothing has ever left this device"
          on={app.consent.telemetry}
          onChange={toggleConsent}
        />
        <SyncPreview />
      </Card>
      <Card>
        <h2>Reset</h2>
        <div className="row">
          <Button className="danger" onClick={() => setConfirmingReset(true)}>
            Erase this device&rsquo;s data
          </Button>
        </div>
      </Card>
      <Dialog
        open={confirmingReset}
        onClose={() => setConfirmingReset(false)}
        title="Erase everything on this device?"
        foot={
          <>
            <Button onClick={() => setConfirmingReset(false)}>Keep my data</Button>
            <Button kind="main" className="danger" onClick={resetAll}>
              Erase
            </Button>
          </>
        }
      >
        <p>
          The profile, review history, and decision record on this device are
          deleted. Nothing was ever synced, so there is no copy anywhere else.
        </p>
      </Dialog>
    </>
  );
}
