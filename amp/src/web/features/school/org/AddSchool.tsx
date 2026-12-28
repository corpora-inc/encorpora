import { reportError } from "../../../lib/report-error";
import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useLoggedError } from "../../../feedback";
import { Button, buttonClass } from "../../../ui/Button";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { TextField } from "../../../ui/TextField";
import { call, currentSession, refreshSchool, school } from "../api";
import { FormNote } from "../parts";
import { adoptPath, orgPath } from "../paths";
import { COMMON_ZONES } from "../SetupScreen";
import schoolStyles from "../School.module.css";
import { z } from "zod";
import { Form } from "../../../ui/Form";

/** A district adds a school: its name, its clock and who runs it, who is
 * invited as its admin. The sheet opens over the district's Overview. */
export function AddSchool({
  orgId,
  timezone,
  adopts,
  open,
  onOpenChange,
}: {
  orgId: string;
  timezone: string;
  /** A district can bring in a school that already uses AMP. */
  adopts: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const session = currentSession();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [zone, setZone] = useState(timezone);
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState("");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  // Made already, when inviting its admin failed: a second try goes on from
  // there and never makes the school twice.
  const made = useRef<string | null>(null);
  const [error, setError] = useState("");
  useLoggedError(error);
  const zones = COMMON_ZONES.some(([value]) => value === timezone)
    ? COMMON_ZONES
    : ([[timezone, timezone.replaceAll("_", " ")], ...COMMON_ZONES] as const);
  const submit = async () => {
    if (!name.trim()) {
      setNameError("Enter the school’s name.");
      return;
    }
    const address = email.trim();
    if (address && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setEmailError("Enter their full email address.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      made.current ??= (
        await call(
          `/orgs/${orgId}/schools`,
          z.object({ school: z.object({ id: z.uuid() }) }),
          session,
          { body: { name: name.trim(), timezone: zone } },
        )
      ).school.id;
      if (address)
        await school.invite(session, made.current, {
          email: address,
          role: "admin",
        });
      await refreshSchool(session);
      await navigate({ to: "/$", params: { _splat: orgPath(made.current) } });
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "save that school",
          fallback: made.current
            ? "The school is saved, its admin wasn’t invited. Try again."
            : "That school didn’t save. Try again.",
        }),
      );
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Add a school">
      <Form
        className={schoolStyles.sheetForm}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="School name"
          value={name}
          maxLength={200}
          autoComplete="off"
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            setNameError("");
          }}
        />
        <TextField
          label="Its admin’s email"
          hint="Optional. They get an invitation to run it."
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="principal@school.example"
          value={email}
          error={emailError}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError("");
          }}
        />
        <div className={schoolStyles.field}>
          <span className={schoolStyles.fieldLabel}>Time zone</span>
          <Select aria-label="Time zone" value={zone} onValueChange={setZone}>
            {zones.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <p className={schoolStyles.fieldHelp}>
          It uses the district’s data agreement, calendar and seats until you
          give it its own.
        </p>
        <FormNote error={error} />
        <Button
          variant="primary"
          type="submit"
          className={schoolStyles.sheetAction}
          aria-busy={busy}
          disabled={busy}
        >
          Add school
        </Button>
      </Form>
      {adopts && (
        <div className={schoolStyles.dangerZone}>
          <h3>Already uses AMP?</h3>
          <p>
            It joins with its classes, students and grades, once it approves.
          </p>
          <div className={schoolStyles.dangerActions}>
            <Link
              to="/$"
              params={{ _splat: adoptPath(orgId, true) }}
              className={buttonClass("secondary")}
            >
              Invite the school
            </Link>
          </div>
        </div>
      )}
    </Sheet>
  );
}
