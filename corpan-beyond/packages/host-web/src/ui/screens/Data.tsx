/** The decision record, exports, and the consent-gated sync preview. */
import { useState } from "react";
import { Button, Dialog, Switch } from "@house";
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
