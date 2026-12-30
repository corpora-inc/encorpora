import { useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { dataUse } from "../../../policy/data-use";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Switch } from "../../ui/Switch";
import { PRIVACY_NOTICE } from "../account/LegalDocuments";
import { saveDataUse } from "../research/api";
import styles from "./Privacy.module.css";
import { Under13Line } from "./Under13Line";

/**
 * Research use of the account's practice records (docs/data-use.md), on or
 * off at any time. Off is a parent's right to refuse further use (16 CFR
 * 312.6(a)(2)). The pilot study is the panel beside it: neither changes the
 * other.
 */
export function DataUsePanel({
  state,
  onConsent,
}: {
  state: NonNullable<SignedInMe["dataUse"]>;
  /** Opens the consent panel. */
  onConsent: () => void;
}) {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (on: boolean) => {
    setBusy(true);
    setError("");
    try {
      await saveDataUse(session, on);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "save the research choice",
          fallback: "That didn’t save. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.panel} data-data-use-panel="">
      <p className={styles.prose}>
        {dataUse.ask.body}{" "}
        <a href={PRIVACY_NOTICE} target="_blank" rel="noopener noreferrer">
          {dataUse.ask.notice}
        </a>
      </p>
      <Switch
        checked={state.on}
        busy={busy}
        onChange={(on) => void save(on)}
        label="Include our practice"
        detail="Records already shared stay with the researchers."
      />
      {state.childrenWait && (
        <Under13Line>
          <Button variant="quiet" onClick={onConsent}>
            Confirm
          </Button>
        </Under13Line>
      )}
      <p role="alert" className={`${styles.error} ${styles.result}`}>
        {error}
      </p>
    </div>
  );
}
