import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { AGREEMENT_VERSION } from "../../../../schools/agreement";
import { formatDay } from "../../../../schools/calendar";
import type { IntegrationsResponse } from "../../../../schools/org-contracts";
import { AppError } from "../../../lib/AppError";
import { reportError } from "../../../lib/report-error";
import { Button, buttonClass } from "../../../ui/Button";
import { Form } from "../../../ui/Form";
import { Sheet } from "../../../ui/Sheet";
import { TextField } from "../../../ui/TextField";
import { currentSession, refreshSchool } from "../api";
import { FormNote } from "../parts";
import { adoptPath } from "../paths";
import { Authorization } from "../pilots/Authorization";
import school from "../School.module.css";
import { requestAnySchool } from "./org-api";

type State = NonNullable<IntegrationsResponse["anyschool"]>;
const day = (iso: string | null) => (iso ? formatDay(iso.slice(0, 10)) : "");

const ASK_AGAIN =
  "The agreement this request was made under is no longer in force. Ask again to go on.";

/** Where a school not on Clever stands with Clever AnySchool, in one line. */
export function anySchoolDetail(state: State) {
  switch (state.status) {
    case "none":
      return "For a school not on Clever: Clever keeps your roster from a spreadsheet or your student system, and AMP syncs it.";
    case "requested":
      if (state.askAgain) return ASK_AGAIN;
      return `Requested ${day(state.requestedAt)}. Clever’s invitation goes to ${state.setupEmail}.`;
    case "invited":
      if (state.askAgain) return ASK_AGAIN;
      return `Clever’s invitation went to ${state.setupEmail} on ${day(state.invitedAt)}. Its link works for that address, for 48 hours once opened.`;
    case "connected":
      return state.imported
        ? "Connected. Your roster comes from Clever."
        : "Clever is connected. Move your classes in, and we start the import.";
  }
}

/** The one action for the row: ask, or move classes in once connected. */
export function AnySchoolAction({
  orgId,
  state,
  canManage,
  onDone,
}: {
  orgId: string;
  state: State;
  canManage: boolean;
  onDone: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (state.status === "connected" && !state.imported && state.districtOrgId)
    return (
      <Link
        to="/$"
        params={{ _splat: adoptPath(state.districtOrgId) }}
        className={buttonClass("secondary")}
      >
        Move classes in
      </Link>
    );
  if (!canManage || (state.status !== "none" && !state.askAgain)) return null;
  return (
    <>
      <Button
        variant="secondary"
        aria-label={
          state.askAgain
            ? "Ask again for Clever AnySchool"
            : "Set up Clever AnySchool with us"
        }
        onClick={() => setOpen(true)}
      >
        {state.askAgain ? "Ask again" : "Set this up with us"}
      </Button>
      {open && (
        <AnySchoolRequest
          orgId={orgId}
          agreement={state.agreement}
          sentTo={state.setupEmail}
          onClose={() => setOpen(false)}
          onDone={(message) => {
            setOpen(false);
            onDone(message);
          }}
        />
      )}
    </>
  );
}

function AnySchoolRequest({
  orgId,
  agreement,
  sentTo,
  onClose,
  onDone,
}: {
  orgId: string;
  /** The school's agreement in force: it covers this too. */
  agreement: State["agreement"];
  /** Where an earlier request's invitation goes. */
  sentTo: string | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const session = currentSession();
  const [email, setEmail] = useState(sentTo ?? ""),
    [name, setName] = useState(session.name ?? ""),
    [authorized, setAuthorized] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    // A different signer accepts the current version.
    [newSigner, setNewSigner] = useState(false);
  const covered = newSigner ? null : agreement;
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await requestAnySchool(session, orgId, {
        setupEmail: email.trim(),
        ...(covered
          ? { agreementId: covered.id }
          : {
              signerName: name.trim(),
              agreementVersion: AGREEMENT_VERSION,
              // The button waits for this tick.
              authorized: true as const,
            }),
      });
      await refreshSchool(session);
      onDone(`Requested. Clever’s invitation goes to ${email.trim()}.`);
    } catch (failure) {
      // The agreement it showed is no longer in force: show what is.
      if (failure instanceof AppError && failure.code === "agreement_required")
        await refreshSchool(session);
      setError(
        reportError(failure, {
          doing: "request Clever AnySchool",
          fallback: "The request didn’t send. Email support@corpora.inc.",
        }),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Clever AnySchool"
      lead="Clever emails its setup link to the person who will upload your roster or connect your student system."
    >
      <Form
        className={school.sheetForm}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="Setup email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          value={email}
          disabled={busy}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Authorization
          acceptedAt={agreement?.acceptedAt}
          name={name}
          authorized={!!covered || authorized}
          onName={(value) => {
            setNewSigner(true);
            setName(value);
          }}
          onAuthorized={setAuthorized}
          disabled={busy}
          scope="school"
        />
        <FormNote error={error} />
        <Button
          variant="primary"
          type="submit"
          className={school.sheetAction}
          aria-busy={busy}
          disabled={
            busy || !email.trim() || (!covered && (!authorized || !name.trim()))
          }
        >
          Request invitation
        </Button>
      </Form>
    </Sheet>
  );
}
