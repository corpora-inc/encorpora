import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { AuthSession } from "../../auth";
import { request } from "../../lib/api";
import { requestFetch } from "../../lib/request-transport";
import { queryClient, refreshMe, meOptions } from "../../lib/query";
import { Link, useNavigate } from "@tanstack/react-router";
import { SelectField } from "../../ui/SelectField";
import { selectLearner } from "../../learner-store";
import { Button, buttonClass } from "../../ui/Button";
import { Loading } from "../../ui/Loading";
import { fundingReturn } from "./setup";
import { useHandOver } from "../school/classes/today/use-hand-over";
import {
  fundingOfferSummarySchema as offer,
  fundingRecordsKey,
  fundingRecordsOptions,
} from "./records";
export { fundingRecordsKey } from "./records";
import { PageSection } from "../../ui/PageSection";
import styles from "../account/BillingPage.module.css";
import { practiceParams } from "../spaces/identity";
import { qk } from "../../lib/keys";
import { useSession } from "../../lib/session";
import { fundedFirstRun } from "../../lib/funded-entry";
import { VerifyEmailStep } from "../onboarding/VerifyEmailStep";
import { programShortName, waitForProgram } from "../pay/funds-words";

const intent = z.object({
  id: z.string(),
  state: z.string(),
  studentBillingName: z.string(),
  expiresAt: z.string(),
  paymentVerified: z.boolean().optional(),
  offer,
});
/** An invoice that can still start a learner: prepared, and not past its
 * date unless its program already paid it. */
export const claimableInvoice = (
  invoice: Pick<
    z.infer<typeof intent>,
    "state" | "expiresAt" | "paymentVerified"
  >,
) =>
  invoice.state === "prepared" &&
  (!!invoice.paymentVerified || Date.parse(invoice.expiresAt) > Date.now());
/** Whether a learner's name is the one an invoice is made out to. */
export const sameStudent = (name: string, billingName: string) => {
  const normalized = (value: string) =>
    value.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized(name) === normalized(billingName);
};
type Learner = { id: string; name: string };
/** The account's invoices a learner's education-funds tab offers: prepared,
 * for the program (any, before one is chosen), and never one made out to
 * another of the account's learners. */
export const usableInvoices = <
  T extends Pick<
    z.infer<typeof intent>,
    "state" | "expiresAt" | "paymentVerified" | "studentBillingName"
  > & { offer: { programId?: string } },
>(
  invoices: readonly T[],
  {
    programId,
    learnerId,
    learners,
  }: { programId?: string; learnerId: string; learners: readonly Learner[] },
) =>
  invoices.filter(
    (invoice) =>
      claimableInvoice(invoice) &&
      (!programId || invoice.offer.programId === programId) &&
      !learners.some(
        (entry) =>
          entry.id !== learnerId &&
          sameStudent(entry.name, invoice.studentBillingName),
      ),
  );
/** Billing asks to confirm the address only of a new account (one from the
 * invoice email's link), whose invoice lists once it is confirmed; an
 * account already set up is never asked here. */
export const confirmsOnBilling = (
  verified: boolean,
  me: { signedIn: boolean; next?: string } | undefined,
) => !verified && !!me?.signedIn && me.next === "start";
/** The account's invoices not yet tied to a learner, and where it is at the
 * limit of unpaid access while a program pays (`pendingAccessLimits`: a
 * program, or a program for one learner; an invoice there starts practice
 * once the program pays, not at once). Billing's route loads them ahead; the
 * pay sheet waits for them before it says what its invoice gives. */
export const invoiceHistoryOptions = (session: AuthSession) =>
  queryOptions({
    queryKey: qk.account(session.accountId, "funding-invoice-history"),
    queryFn: ({ signal }) =>
      request(
        "/funding/invoices",
        z.object({
          invoices: z.array(intent),
          pendingAccessLimits: z
            .array(
              z.object({
                programId: z.string(),
                learnerId: z.string().nullable(),
              }),
            )
            .default([]),
        }),
        { token: session.token, signal },
      ),
  });
/** Whether an invoice for `programId` starts practice at once: not where the
 * account is at the limit of unpaid access, for every learner or for this
 * one. With no learner chosen yet, only a limit for every learner counts. */
export const invoiceStartsPractice = (
  history:
    | {
        pendingAccessLimits?: readonly {
          programId: string;
          learnerId: string | null;
        }[];
      }
    | undefined,
  programId: string | undefined,
  learnerId?: string,
) =>
  !programId ||
  !history?.pendingAccessLimits?.some(
    (limit) =>
      limit.programId === programId &&
      (limit.learnerId === null || limit.learnerId === learnerId),
  );
export function FundingInvoices({
  verified = true,
  exclude,
}: {
  verified?: boolean;
  exclude?: string;
}) {
  const session = useSession();
  const me = useQuery(meOptions(session));
  const navigate = useNavigate();
  const handoff = useHandOver(session);
  const [learners, setLearners] = useState<Record<string, string>>({});
  const choices = me.data?.signedIn
    ? [
        ...me.data.learners,
        ...(me.data.adultPractice?.learner
          ? [
              {
                id: me.data.adultPractice.learner.id,
                name: me.data.adultPractice.learner.name,
              },
            ]
          : []),
      ]
    : [];
  const selectedFor = (invoice: z.infer<typeof intent>) => {
    const chosen = learners[invoice.id];
    if (choices.some((learner) => learner.id === chosen)) return chosen!;
    const matched = choices.filter((learner) =>
      sameStudent(learner.name, invoice.studentBillingName),
    );
    return matched.length === 1
      ? matched[0]!.id
      : choices.length === 1
        ? choices[0]!.id
        : "";
  };
  const records = useQuery(fundingRecordsOptions(session));
  const invoices = useQuery({
    ...invoiceHistoryOptions(session),
    enabled: verified,
  });
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const pending =
    invoices.data?.invoices.filter(
      (i) =>
        i.id !== exclude &&
        i.state === "prepared" &&
        !records.data?.requests.some((r) => r.id === i.id),
    ) ?? [];
  const claimedRecords =
    records.data?.requests.filter((r) => r.id !== exclude) ?? [];
  /** Connects the invoice to the learner, then opens their practice when
   * the invoice starts it (`startsNow`); else Billing shows it waiting for
   * its program. */
  async function start(id: string, selected: string, startsNow: boolean) {
    if (!selected) return;
    controller.current = new AbortController();
    const signal = controller.current.signal;
    setBusy(id);
    setError("");
    try {
      await request(`/funding/invoices/${id}/claim`, z.unknown(), {
        token: session.token,
        signal,
        body: { learnerId: selected },
      });
      await Promise.all([
        refreshMe(session),
        queryClient.invalidateQueries({
          queryKey: fundingRecordsKey(session.accountId),
        }),
        invoices.refetch(),
      ]);
      if (signal.aborted || !startsNow) return;
      if (
        me.data?.signedIn &&
        me.data.adultPractice?.learner?.id === selected
      ) {
        selectLearner(selected);
        void navigate({ to: "/$", params: practiceParams(selected) });
      } else {
        await handoff.handOver(selected);
      }
    } catch (failure) {
      console.error("Learning didn’t open after the invoice", failure);
      if (!signal.aborted)
        setError(
          "Your invoice is saved. Learning couldn’t be opened. Try again.",
        );
    } finally {
      if (!signal.aborted) setBusy(undefined);
    }
  }
  async function download(id: string, claimed: boolean, kind: string) {
    controller.current = new AbortController();
    const signal = controller.current.signal;
    setBusy(id);
    setError("");
    try {
      const response = await requestFetch(
        `/api/v1/funding/${claimed ? `requests/${id}/${kind === "named-student-invoice" ? "invoice" : "quote"}` : `invoices/${id}/pdf`}`,
        { headers: { authorization: `Bearer ${session.token}` }, signal },
      );
      if (!response.ok)
        throw new Error(
          "The invoice couldn’t be downloaded. Try again or email support@corpora.inc.",
        );
      const blob = await response.blob();
      if (signal.aborted) return;
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = `AMP-invoice-${id}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      console.error("An education-fund invoice didn’t download", e);
      if (!signal.aborted)
        setError(e instanceof Error ? e.message : "Download failed.");
    } finally {
      if (!signal.aborted) setBusy(undefined);
    }
  }
  async function submitted(id: string) {
    controller.current = new AbortController();
    const signal = controller.current.signal;
    setBusy(id);
    setError("");
    try {
      await request(`/funding/requests/${id}/status`, z.unknown(), {
        token: session.token,
        signal,
        body: { status: "parent-reported-submitted" },
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: fundingRecordsKey(session.accountId),
        }),
        refreshMe(session),
      ]);
    } catch (e) {
      console.error("An invoice's submission didn’t save", e);
      if (!signal.aborted)
        setError(
          e instanceof Error
            ? e.message
            : "Couldn’t save submission. Try again.",
        );
    } finally {
      if (!signal.aborted) setBusy(undefined);
    }
  }
  if (confirmsOnBilling(verified, me.data) && me.data?.signedIn)
    return (
      <VerifyEmailStep me={me.data} embedded continueTo="/account/billing" />
    );
  if (records.isPending)
    return <Loading>Loading education-fund invoices…</Loading>;
  if (records.error || invoices.error)
    return (
      <PageSection title="Education-fund invoices">
        <p>Invoices couldn’t be loaded.</p>
        <Button
          variant="secondary"
          onClick={() => {
            void records.refetch();
            void invoices.refetch();
          }}
        >
          Try again
        </Button>
      </PageSection>
    );
  if (!claimedRecords.length && !pending.length) return null;
  return (
    <PageSection
      title="Education-fund invoices"
      titleId="funded-invoices-title"
    >
      {(error || handoff.error) && <p role="alert">{error || handoff.error}</p>}
      {claimedRecords.map((r) => (
        <article key={r.id} className={styles.invoice}>
          <div className={styles.planRow}>
            <div>
              <h3>{r.studentBillingName ?? r.offer.productTitle}</h3>
              <p>{r.offer.programName}</p>
            </div>
            <strong>{money(r.offer.totalMinor)}</strong>
          </div>
          <p>
            {r.paymentStatus === "settled"
              ? "Payment received"
              : r.status === "cancelled"
                ? "Cancelled"
                : r.status === "parent-reported-submitted"
                  ? "Submitted · waiting for your program’s payment"
                  : r.orderId
                    ? "Awaiting payment"
                    : r.expired
                      ? "Invoice expired"
                      : "Ready to submit"}
            {r.fundedPending?.status === "funded-pending"
              ? ` · Learning access through ${date(r.fundedPending.endsAt)}`
              : ""}
          </p>
          {r.status === "prepared" && !r.orderId && !r.expired && (
            <p>{r.offer.instructions}</p>
          )}
          <div className={styles.invoiceActions}>
            <Button
              variant="secondary"
              disabled={!!busy}
              aria-busy={busy === r.id || undefined}
              onClick={() => void download(r.id, true, r.offer.documentPolicy)}
            >
              Download invoice
            </Button>
            {r.status === "prepared" && !r.orderId && !r.expired && (
              <>
                <a
                  className={buttonClass("quiet")}
                  href={r.offer.destinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open your program
                </a>
                <Button
                  variant="primary"
                  disabled={!!busy}
                  onClick={() => void submitted(r.id)}
                >
                  I’ve submitted it
                </Button>
              </>
            )}
          </div>
        </article>
      ))}
      {pending.map((i) => {
        const selected = selectedFor(i);
        const expired = !claimableInvoice(i);
        const startsNow = invoiceStartsPractice(
          invoices.data,
          i.offer.programId,
          selected || undefined,
        );
        return (
          <article key={i.id} className={styles.invoice}>
            <h3>{i.studentBillingName}</h3>
            <p>
              {i.offer.programName} · {money(i.offer.totalMinor)}
            </p>
            <p>{i.offer.instructions}</p>
            {expired && (
              <p>
                This invoice has expired. Create a new invoice to start
                learning.
              </p>
            )}
            {!expired && !startsNow && (
              <p>
                {waitForProgram(
                  programShortName({
                    id: i.offer.programId,
                    name: i.offer.programName,
                  }),
                )}
              </p>
            )}
            {!expired && choices.length > 1 && (
              <SelectField
                label="Learner"
                value={selected}
                onValueChange={(value) =>
                  setLearners((current) => ({
                    ...current,
                    [i.id]: value,
                  }))
                }
              >
                <option value="">Choose learner</option>
                {choices.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </SelectField>
            )}
            <div className={styles.invoiceActions}>
              {!expired &&
                (choices.length ? (
                  <Button
                    variant="primary"
                    disabled={!!busy || !selected}
                    aria-busy={busy === i.id || undefined}
                    onClick={() => void start(i.id, selected, startsNow)}
                  >
                    {startsNow ? "Start learning" : "Use this invoice"}
                  </Button>
                ) : (
                  <Link
                    to={
                      fundingReturn(i.offer.programId ?? "")
                        ? "/start/name"
                        : "/start"
                    }
                    className={buttonClass("primary")}
                    // The program the learner is set up for, kept with the
                    // account (the first run reads it, fundedReturnOf).
                    onClick={() => {
                      const program = fundingReturn(i.offer.programId ?? "");
                      if (program) fundedFirstRun(session.accountId, program);
                    }}
                  >
                    Set up learner
                  </Link>
                ))}
              <Button
                variant="secondary"
                disabled={!!busy}
                onClick={() =>
                  void download(i.id, false, i.offer.documentPolicy)
                }
              >
                Download invoice
              </Button>
            </div>
          </article>
        );
      })}
    </PageSection>
  );
}
const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const money = (minor: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    minor / 100,
  );
