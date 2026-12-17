import { Select } from "./PremiumControls";
import { TextField } from "./ui/TextField";
import { receiptFields } from "../billing/evidence/reimbursement.js";
import { useReimbursementPrograms } from "./ReimbursementGuide.js";

/** The student's name for one payment: asked once, then shown as fixed. It has
 * no button of its own: the download below saves a name typed here first, so
 * a receipt never leaves without the name on screen. */
export function ReceiptStudentName({
  saved,
  draft,
  error,
  busy,
  onDraft,
}: {
  saved: string | null;
  draft: string;
  error: string;
  busy: boolean;
  onDraft: (name: string) => void;
}) {
  if (saved)
    return (
      <div className="receipt-student">
        <span className="receipt-student-label">Student name</span>
        <strong className="receipt-student-name">{saved}</strong>
        <p>To correct it, email support@corpora.inc.</p>
      </div>
    );
  return (
    <div className="receipt-student">
      <TextField
        label="Student name"
        hint="Optional. Printed on the receipt, and fixed once saved."
        value={draft}
        maxLength={120}
        autoComplete="off"
        error={error || undefined}
        disabled={busy}
        onChange={(event) => onDraft(event.target.value)}
      />
    </div>
  );
}

/** A reimbursement program's receipt checklist, where programs are configured. */
export function ReceiptDetails({
  token,
  programId,
  onProgram,
  className,
}: {
  token: string;
  programId: string;
  onProgram: (id: string) => void;
  className?: string;
}) {
  const programs = useReimbursementPrograms(token);
  const program = programs?.find((p) => p.id === programId);
  if (!programs?.length) return null;
  return (
    <details className={className}>
      <summary>Reimbursement program</summary>
      <section className="receipt-details" aria-label="Reimbursement program">
        <label>
          Program
          <Select
            aria-label="Program"
            value={programId}
            onValueChange={(e) => onProgram(e)}
          >
            <option value="">Personal records</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.state} · {p.programName}
              </option>
            ))}
          </Select>
        </label>
        {program && (
          <details>
            <summary>Receipt requirements</summary>
            <p>{program.programName}</p>
            <ul>
              {program.requiredFields.map((field) => (
                <li key={field}>{receiptFields[field]}</li>
              ))}
            </ul>
            <p>Your program may require additional documents.</p>
          </details>
        )}
      </section>
    </details>
  );
}
