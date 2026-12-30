import { heldCapability } from "../../capability-entry";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ApprovalLookup } from "../../../family/approval-contracts";
import { signOut } from "../../auth";
import { useLoggedError } from "../../feedback";
import { AppError } from "../../lib/AppError";
import { linkRefused } from "../../lib/link-carry";
import { invalidateAccount, meOptions } from "../../lib/query";
import { forSession, useSessionOrNull } from "../../lib/session";
import { authReturn } from "../../app/auth-links";
import { withQuery } from "../../app/sign-in-gate";
import { Button, buttonClass } from "../../ui/Button";
import { Loading } from "../../ui/Loading";
import { Page } from "../../ui/Page";
import { Toast } from "../../ui/Toast";
import { Brand } from "../school/SchoolFrame";
import school from "../school/School.module.css";
import { approvals, rememberApproval, rememberedApproval } from "./api";
import styles from "./Approval.module.css";
import { qk } from "../../lib/keys";

function parseFragment(hash: string) {
  const [token, proof] = hash.replace(/^#/, "").split(".");
  return /^[A-Za-z0-9_-]{43}$/.test(token ?? "")
    ? {
        token: token!,
        ...(proof && /^[A-Za-z0-9_-]{43}$/.test(proof) ? { proof } : {}),
      }
    : null;
}
export const teacherLine = (teachers: string[]) =>
  teachers.length
    ? new Intl.ListFormat("en-US", { type: "conjunction" }).format(teachers)
    : "Their teacher";
const failures: Record<string, string> = {
  approval_used:
    "This link has been used by another account. Ask the teacher to add your child again.",
  approval_expired: "This link has expired. Ask the teacher to send it again.",
  approval_ended: "The teacher withdrew this link.",
  teacher_cannot_approve:
    "You teach this class, so the child’s own parent approves. Send them the link.",
};

/** A teacher's link for this parent's child, from mail or a copy. The token
 * lives only in the URL's fragment, which no server or report sees, this
 * page's memory, and the carry the parent starts by leaving to sign in from
 * it (`lib/link-carry.ts`). Continuing makes the link
 * this account's, and opens the parent's own page about their child. */
export function ApproveLinkScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const fragment =
    location.hash ||
    heldCapability("/family/approve") ||
    rememberedApproval() ||
    "";
  const parsed = parseFragment(fragment);
  const session = useSessionOrNull();
  const me = useQuery(forSession(session, meOptions)).data;
  const lookup = useQuery<ApprovalLookup, Error>({
    queryKey: qk.familyApprovalLink(parsed?.token),
    enabled: !!parsed,
    retry: false,
    queryFn: () => approvals.lookup(parsed!.token),
  });
  // A link that is over (used, expired, ended) or that the server refuses is
  // let go here, held and carried alike; a failure that may pass is not.
  const refused = linkRefused(lookup.error);
  const over = (!!lookup.data && lookup.data.status !== "open") || refused;
  useEffect(() => {
    if (over) rememberApproval(null);
  }, [over]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useLoggedError(error);
  // Carried, with its proof for account creation, only when the parent leaves
  // to sign in from it.
  const value = fragment.replace(/^#/, "");
  const carry = () => rememberApproval(value);
  const useAnother = async () => {
    // This link, and only this one, survives the sign-out; the other
    // sign-in comes straight back to it (lib/link-carry.ts).
    rememberApproval(value, { switching: true });
    try {
      const back = authReturn("sign-in", "family-approval");
      await signOut(withQuery(back.to, back.search));
    } catch (failure) {
      console.error("Signing out didn’t finish", failure);
      setError("Signing out didn’t finish. Try again in a moment.");
    }
  };
  const proceed = async () => {
    if (!session || !parsed) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await approvals.open(session, parsed);
      rememberApproval(null);
      await invalidateAccount(session.accountId);
      await navigate({
        to: "/family/approvals/$approvalId",
        params: { approvalId: id },
        replace: true,
      });
    } catch (failure) {
      console.error("The approval link didn’t open", failure);
      setError(
        (failure instanceof AppError &&
          failure.code &&
          failures[failure.code]) ||
          "The link didn’t open. Try again in a moment.",
      );
      setBusy(false);
    }
  };
  const view = lookup.data;
  const email = me?.signedIn ? me.account.email : null;
  const child = view?.childName ?? "your child";
  return (
    <Page width="narrow" className={school.inviteCard} data-dense>
      <Brand for={null} />
      {!parsed ? (
        <>
          <h1>Open the link from your email</h1>
          <p>
            The approval opens from the link in the teacher’s email. Open it
            there to carry on.
          </p>
        </>
      ) : refused ? (
        <>
          <h1>This link isn’t valid</h1>
          <p>
            Open the link from your email again. If it still doesn’t work, ask
            the teacher to send it again.
          </p>
        </>
      ) : lookup.isError ? (
        <>
          <h1>The link couldn’t be checked</h1>
          <p>Check your connection, then try again.</p>
          <div className={school.inviteActions}>
            <Button
              variant="primary"
              aria-busy={lookup.isFetching}
              disabled={lookup.isFetching}
              onClick={() => void lookup.refetch()}
            >
              Try again
            </Button>
          </div>
        </>
      ) : !view ? (
        <div className={styles.wait}>
          <Loading />
        </div>
      ) : view.status !== "open" ? (
        <>
          <h1>
            {view.status === "used"
              ? "This link has been used"
              : view.status === "expired"
                ? "This link has expired"
                : "This link was withdrawn"}
          </h1>
          <p>
            {view.status === "used"
              ? session
                ? "If you opened it before, your child’s page is in Family."
                : "Sign in with the account that opened it to see your child’s page."
              : `Ask ${teacherLine(view.teachers)} to send a new link.`}
          </p>
          <Link
            to={(session ? "/family" : "/sign-in") as never}
            className={buttonClass("secondary")}
          >
            {session ? "Open Family" : "Sign in"}
          </Link>
        </>
      ) : (
        <>
          <h1>
            Approve {child} joining {view.className}
          </h1>
          <p>
            {teacherLine(view.teachers)} would like {child} to practice math in
            their class on AMP. As {child}’s parent, you decide.{" "}
            {session
              ? email
                ? `You’re signed in as ${email}.`
                : null
              : "Create an account or sign in to read about the class and approve."}
          </p>
          {session ? (
            <div className={school.inviteActions}>
              <Button
                variant="primary"
                aria-busy={busy}
                disabled={busy}
                onClick={() => void proceed()}
              >
                Continue
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void useAnother()}
              >
                Use another account
              </Button>
            </div>
          ) : (
            <div className={school.inviteActions}>
              <Link
                {...authReturn("sign-up", "family-approval")}
                className={buttonClass("primary")}
                onClick={carry}
              >
                Create an account
              </Link>
              <Link
                {...authReturn("sign-in", "family-approval")}
                className={buttonClass("secondary")}
                onClick={carry}
              >
                I already have one
              </Link>
            </div>
          )}
        </>
      )}
      <Toast message={error} onDismiss={() => setError("")} />
    </Page>
  );
}
