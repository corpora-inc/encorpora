import { RootLink } from "../../nav/root";
import { FrameBrand } from "../../ui/PageFrame";
import { Loading } from "../../ui/Loading";
import { recordPurchaseAction } from "../../lib/purchase-analytics";
import { analyticsVisitorHeaders, track } from "../../lib/analytics";
import { AppError } from "../../lib/AppError";
import type { INVOICE_STEPS } from "../../../analytics/events";
import { SupportHelp } from "../support/SupportHelp";
import { authReturn } from "../../app/auth-links";
import { useAuthDraft } from "../auth/draft";
import { useSessionOrNull } from "../../lib/session";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { z } from "zod";
import { request } from "../../lib/api";
import { fundedPrograms, type FundedProgramSlug } from "../../lib/funded-entry";
import { Button, buttonClass } from "../../ui/Button";
import { Segmented } from "../../ui/Segmented";
import { TextField } from "../../ui/TextField";
import styles from "./InvoiceForm.module.css";
import { invoiceOffersOptions, offerRefunds } from "./invoice-offers";
import { invoiceDocumentSchema as responseSchema } from "./invoice-document";
import { Form } from "../../ui/Form";
const currency = (amount: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    amount / 100,
  );

/** The form step by step, for one program (docs/engagement-measurement.md):
 * shown, the term changed, each field's first edit, submit, its outcome.
 * Never what was typed. */
function invoiceStep(
  program: "ar-efa" | "az-esa" | "nh-efa",
  step: Exclude<(typeof INVOICE_STEPS)[number], "error">,
): void;
function invoiceStep(
  program: "ar-efa" | "az-esa" | "nh-efa",
  step: "error",
  failure: unknown,
): void;
function invoiceStep(
  program: "ar-efa" | "az-esa" | "nh-efa",
  step: (typeof INVOICE_STEPS)[number],
  failure?: unknown,
) {
  if (step !== "error") return track("invoice_step", { program, step });
  const kind = failure instanceof AppError ? failure.kind : null;
  track("invoice_step", {
    program,
    step,
    error:
      kind === "validation" || kind === "unavailable" || kind === "network"
        ? kind
        : "other",
  });
}

/** Public billing form: no account or learning profile is created here. */
export function InvoiceForm() {
  const location = useLocation();
  const slug = location.pathname.split("/").at(-1) as FundedProgramSlug;
  return <InvoiceScreen key={slug} slug={slug} />;
}
function InvoiceScreen({ slug }: { slug: FundedProgramSlug }) {
  const program = fundedPrograms[slug];
  const session = useSessionOrNull();
  const [email, setEmail] = useState("");
  const [student, setStudent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const [result, setResult] = useState<z.infer<typeof responseSchema> | null>(
    null,
  );
  const [pdfUrl, setPdfUrl] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const edited = useRef(new Set<"email" | "student">());
  const programId = program?.id;
  useEffect(() => {
    if (programId) invoiceStep(programId, "view");
  }, [programId]);
  const firstEdit = (field: "email" | "student") => {
    if (!programId || edited.current.has(field)) return;
    edited.current.add(field);
    invoiceStep(programId, field);
  };
  const retry = useRef<{ payload: string; key: string } | null>(null);
  const offers = useQuery({
    ...invoiceOffersOptions(program?.id ?? ""),
    enabled: !!program,
  });
  // A program may sell the year, a month at a time, or both.
  const yearly = offers.data?.offers.find((o) => (o.termMonths ?? 12) === 12);
  const monthly = offers.data?.offers.find((o) => o.termMonths === 1);
  const [term, setTerm] = useState<"year" | "month">("year");
  const offer =
    (term === "month" ? monthly : yearly) ??
    yearly ??
    monthly ??
    offers.data?.offers[0];
  useLayoutEffect(() => {
    document.documentElement.dataset.frame = "card";
    return () => {
      delete document.documentElement.dataset.frame;
    };
  }, []);
  useEffect(() => {
    if (!result) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    const bytes = Uint8Array.from(atob(result.pdfBase64), (c) =>
      c.charCodeAt(0),
    );
    const url = URL.createObjectURL(
      new Blob([bytes], { type: "application/pdf" }),
    );
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!offer || busy) return;
    const fields = {
      parentEmail: email.trim(),
      studentBillingName: student.trim(),
      offerId: offer.id,
      offerRevision: offer.revision,
    };
    const payload = JSON.stringify(fields);
    if (retry.current?.payload !== payload)
      retry.current = { payload, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    invoiceStep(program.id, "submit");
    try {
      setResult(
        await request("/funding/invoices", responseSchema, {
          headers: analyticsVisitorHeaders(),
          body: { ...fields, idempotencyKey: retry.current.key },
        }),
      );
      invoiceStep(program.id, "success");
    } catch (reason) {
      console.error("Invoice preparation failed", reason);
      invoiceStep(program.id, "error", reason);
      setError(
        reason instanceof Error
          ? reason.message
          : "The invoice could not be prepared. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(`${label} copied`);
    } catch (failure) {
      console.warn("The clipboard refused the copy", failure);
      setCopied("Select and copy the text above.");
    }
  }
  if (!program)
    return (
      <main className={styles.panel}>
        <h1>Choose a funding program</h1>
        <SupportHelp context="invoice" feedback={false} />
      </main>
    );
  return (
    <main className={styles.panel}>
      <header className={styles.header}>
        <FrameBrand expanded />
        <RootLink program={program.id} className={styles.back}>
          AMP home
        </RootLink>
      </header>
      <p className={styles.eyebrow}>{program.name}</p>
      <h1 ref={heading} tabIndex={-1}>
        {result ? "Your invoice is ready" : "Get your AMP invoice"}
      </h1>
      {!result && (
        <>
          <p className={styles.summary}>
            Your child can start today. No card needed.
          </p>
          <ol className={styles.introSteps} aria-label="How it works">
            <li>
              <strong>Create your invoice.</strong> We email the PDF and these
              steps.
            </li>
            <li>
              <strong>Upload it in ClassWallet.</strong> Choose Pay Vendor, then
              Corpora Inc.
            </li>
            <li>
              <strong>Start practicing.</strong> Set up your learner while
              payment is reviewed. We email you when your purchase is confirmed.
            </li>
          </ol>
          {offers.isPending ? (
            <div className={styles.offerWait}>
              <Loading>Loading your offer</Loading>
            </div>
          ) : offers.error ? (
            <div role="alert">
              <p>The offer could not be loaded.</p>
              <Button variant="secondary" onClick={() => void offers.refetch()}>
                Try again
              </Button>
            </div>
          ) : !offer ? (
            <>
              <p>Invoice preparation is unavailable for {program.name}.</p>
              <a
                href={program.helpUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View purchase options
              </a>
            </>
          ) : (
            <Form onSubmit={(event) => void submit(event)}>
              {/* Every term's line is laid out in one cell and only the
                  chosen one shows, so switching never moves the form. */}
              <div className={styles.price}>
                {(yearly && monthly ? [yearly, monthly] : [offer]).map((o) => (
                  <div
                    key={o.id}
                    className={styles.priceLine}
                    aria-hidden={o.id !== offer.id || undefined}
                    data-shown={o.id === offer.id || undefined}
                  >
                    <span>
                      {o.productTitle}
                      <small>
                        One learner · one{" "}
                        {o.termMonths === 1 ? "month" : "year"}
                      </small>
                    </span>
                    <strong>{currency(o.totalMinor)}</strong>
                  </div>
                ))}
              </div>
              {yearly && monthly && (
                <div className={styles.term}>
                  <Segmented
                    label="Pay for"
                    value={offer.termMonths === 1 ? "month" : "year"}
                    onChange={(next) => {
                      setTerm(next);
                      setError("");
                      invoiceStep(program.id, "term");
                    }}
                    disabled={busy}
                    options={[
                      {
                        value: "year",
                        label: "Yearly",
                        detail: `${currency(yearly.totalMinor)} a year`,
                      },
                      {
                        value: "month",
                        label: "Monthly",
                        detail: `${currency(monthly.totalMinor)} a month`,
                      },
                    ]}
                  />
                </div>
              )}
              {offer.termPolicy?.endsWith("-from-invoice") && (
                <p className={styles.notice}>
                  Your {offer.termMonths === 1 ? "month" : "year"} begins when
                  you create the invoice. The PDF includes the start and end
                  dates.
                </p>
              )}
              <TextField
                label="Email for the AMP account (parent, or the student if 18+)"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  firstEdit("email");
                }}
                disabled={busy}
              />
              <TextField
                label="Student name for the invoice"
                autoComplete="off"
                required
                maxLength={180}
                value={student}
                onChange={(event) => {
                  setStudent(event.target.value);
                  firstEdit("student");
                }}
                disabled={busy}
              />
              {/* The point of sale discloses this program's refund terms
                  (https://corpora.inc/legal/refund/), including a program
                  that allows none; an offer that has not stated its terms
                  gets the line true for every program. */}
              <p className={styles.notice} data-refund-terms>
                {offer.refundPolicy === "none"
                  ? `${program.name} doesn’t allow refunds or cancellations, so the money‑back guarantee can’t apply to this purchase.`
                  : offerRefunds(offer) && offer.refundSummary
                    ? offer.refundSummary
                    : `Paid through ${program.name}, so its refund rules apply.`}
              </p>
              <Button
                type="submit"
                variant="primary"
                disabled={busy}
                aria-busy={busy}
              >
                {busy ? "Preparing invoice…" : "Create invoice PDF"}
              </Button>
              <p className={styles.feedback} role="alert">
                {error}
              </p>
              <p className={styles.notice}>
                Start learning today. Submit your invoice within 14 days.
              </p>
            </Form>
          )}
        </>
      )}
      {result && (
        <>
          <p className={styles.status}>
            Your invoice and steps are queued for email.
          </p>
          <p className={styles.summary}>
            Start practicing today while your program reviews payment.
          </p>
          {session ? (
            // Signed in: the program's purchase, where an invoice this
            // account already has is used (features/pay/legacy.ts).
            <a
              className={buttonClass("primary")}
              href={program.path}
              onClick={() => recordPurchaseAction("amp_setup_open")}
            >
              Set up learner and start
            </a>
          ) : (
            // Signed out: account creation, its email the invoice's (held in
            // memory, never an address), coming back to the program's first
            // run. An in-app move, so the email is still there.
            <Link
              {...authReturn("sign-up", slug)}
              className={buttonClass("primary")}
              onClick={() => {
                recordPurchaseAction("amp_setup_open");
                useAuthDraft.getState().setEmail(email.trim());
              }}
            >
              Set up learner and start
            </Link>
          )}
          <p className={styles.notice}>
            Funded-pending access lasts until{" "}
            {new Date(result.expiresAt).toLocaleDateString()}. No card charged.
          </p>
          <p className={styles.notice}>
            AMP account email: <strong>{email.trim()}</strong>
            <br />
            Student: <strong>{student.trim()}</strong>
          </p>
          <Button
            variant="quiet"
            onClick={() => {
              recordPurchaseAction("invoice_correct");
              setResult(null);
              setPdfUrl("");
              setError(
                "Use only the corrected invoice. Discard the previous PDF if you have not submitted it.",
              );
            }}
          >
            Correct invoice details
          </Button>
          <ol className={styles.steps}>
            <li>
              <strong>Save your invoice.</strong>
              <a
                className={buttonClass("secondary")}
                href={pdfUrl || undefined}
                download={result.filename}
                onClick={() => {
                  if (pdfUrl) recordPurchaseAction("document_download");
                }}
                aria-disabled={!pdfUrl}
              >
                Download invoice PDF
              </a>
            </li>
            <li>
              <strong>Request payment in ClassWallet.</strong>
              <p>{result.instructions}</p>
              <div className={styles.copyRow}>
                <span>{result.merchantName}</span>
                <Button
                  variant="quiet"
                  onClick={() => void copy(result.merchantName, "Vendor")}
                >
                  Copy vendor
                </Button>
              </div>
              <div className={styles.copyRow}>
                <span>{currency(result.totalMinor)}</span>
                <Button
                  variant="quiet"
                  onClick={() =>
                    void copy((result.totalMinor / 100).toFixed(2), "Total")
                  }
                >
                  Copy total
                </Button>
              </div>
              <a
                className={buttonClass("secondary")}
                href={result.destinationUrl}
                onClick={() => recordPurchaseAction("funding_provider_open")}
                target="_blank"
                rel="noopener noreferrer"
              >
                Continue to ClassWallet
              </a>
            </li>
          </ol>
          <p className={styles.feedback} role="status">
            {copied}
          </p>
          <p className={styles.notice}>
            Submit by {new Date(result.expiresAt).toLocaleDateString()}. Keep
            this invoice; submit it only once.
          </p>
        </>
      )}
      <SupportHelp
        feedback={false}
        context="invoice"
        program={
          program?.id === "ar-efa" ||
          program?.id === "az-esa" ||
          program?.id === "nh-efa"
            ? program.id
            : undefined
        }
      />
    </main>
  );
}
