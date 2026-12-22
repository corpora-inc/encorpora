import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { SignedInMe } from "../../../account/contracts";
import { dataUse } from "../../../policy/data-use";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { isStudentDevice } from "../../lib/student-device";
import { Button } from "../../ui/Button";
import { Toast } from "../../ui/Toast";
import { PRIVACY_NOTICE } from "../account/LegalDocuments";
import { setPanel } from "../account/panels";
import card from "../ask/Ask.module.css";
import { Under13Line } from "../privacy/Under13Line";
import { saveDataUse } from "./api";

/**
 * The one-time ask of an account opened before research use was in the terms
 * (docs/data-use.md): its earlier records were collected under a narrower
 * promise, so using them this way takes an adult's yes (FTC Act section
 * 5(a), 15 U.S.C. 45(a)). A card on an adult's own screens, decided from
 * `/me`, never where a child is signed in. Either answer ends it; both can
 * be changed in Account, Privacy.
 */
export function DataUseAsk({
  me,
  privacy,
}: {
  me: SignedInMe;
  /** The family's privacy address, for the line about children under 13. */
  privacy?: string;
}) {
  const session = useSession();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [saidYes, setSaidYes] = useState(false);
  const [error, setError] = useState("");
  if (!me.dataUse || isStudentDevice()) return null;
  if (!me.dataUse.ask)
    return saidYes && privacy && me.dataUse.childrenWait ? (
      <Under13Line>
        <Link
          to="/$"
          params={{ _splat: privacy }}
          onClick={() => setPanel(session.accountId, "privacy", "consent")}
        >
          Confirm
        </Link>
      </Under13Line>
    ) : null;
  const answer = async (on: boolean) => {
    setBusy(on ? "yes" : "no");
    setError("");
    try {
      setSaidYes(on);
      await saveDataUse(session, on);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "save the research choice",
          fallback: "That didn’t save. Try again.",
        }),
      );
    } finally {
      setBusy(null);
    }
  };
  return (
    <section
      className={card.card}
      data-data-use-ask=""
      aria-labelledby="data-use-ask"
    >
      <h2 id="data-use-ask" className={card.fact}>
        {dataUse.ask.heading}
      </h2>
      <p className={card.offer}>
        {dataUse.ask.body}{" "}
        <a href={PRIVACY_NOTICE} target="_blank" rel="noopener noreferrer">
          {dataUse.ask.notice}
        </a>
      </p>
      <div className={card.actions}>
        {(["yes", "no"] as const).map((choice) => (
          <Button
            key={choice}
            variant={choice === "yes" ? "primary" : "quiet"}
            className={card.action}
            disabled={busy !== null && busy !== choice}
            aria-busy={busy === choice || undefined}
            data-data-use={choice}
            onClick={() => {
              if (!busy) void answer(choice === "yes");
            }}
          >
            {dataUse.ask[choice]}
          </Button>
        ))}
      </div>
      <Toast message={error} onDismiss={() => setError("")} />
    </section>
  );
}
