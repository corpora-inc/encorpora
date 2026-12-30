import { reportError } from "../../lib/report-error";
import { heldCapability } from "../../capability-entry";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { InviteView } from "../../../schools/setup-contracts";
import { signOut } from "../../auth";
import { linkRefused } from "../../lib/link-carry";
import { qk } from "../../lib/keys";
import { meOptions } from "../../lib/query";
import { forSession, useSessionOrNull } from "../../lib/session";
import { useLoggedError } from "../../feedback";
import { Button, buttonClass } from "../../ui/Button";
import { Page } from "../../ui/Page";
import { TextField } from "../../ui/TextField";
import { Toast } from "../../ui/Toast";
import { useAuthDraft } from "../auth/draft";
import { accountClient } from "../../account-client";
import { SUPPORT_EMAIL } from "../support/SupportHelp";
import { refreshSchool, school } from "./api";
import { roleNames } from "./parts";
import {
  forgetInvite,
  rememberInvite,
  rememberedInvite,
  setupPath,
} from "./paths";
import { Brand } from "./SchoolFrame";
import { signInLink } from "../schools/sign-in-link";
import styles from "./School.module.css";
import { Form } from "../../ui/Form";

function parseFragment(hash: string) {
  const [token, proof] = hash.replace(/^#/, "").split(".");
  return /^[A-Za-z0-9_-]{43}$/.test(token ?? "")
    ? { token: token!, ...(proof ? { proof } : {}) }
    : null;
}
const roleWord = (role: string) =>
  ({ admin: "an admin", aide: "an aide", viewer: "a viewer" })[role] ??
  "a teacher";

/** A family nobody has named is "Our family" to itself (family/family-class.ts):
 * to the parent it invites, it is theirs. */
const joinFamily = (name: string) =>
  name === "Our family" ? "Join your family" : `Join ${name}`;

/** An invitation, opened from mail or a copied link. The token lives only in the
 * URL's fragment, which no server or report ever sees, this page's memory,
 * and the carry its holder starts by leaving to sign in from it
 * (`lib/link-carry.ts`). */
export function InviteScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const fragment =
    location.hash ||
    heldCapability("/school/invite") ||
    rememberedInvite() ||
    "";
  const parsed = parseFragment(fragment);
  const session = useSessionOrNull();
  const me = useQuery(forSession(session, meOptions)).data;
  const invite = useQuery<InviteView, Error>({
    // An invitation reads the same before any sign-in: under no account.
    queryKey: qk.account(null, "school", "invite", parsed?.token),
    enabled: !!parsed,
    retry: false,
    queryFn: () => school.lookupInvite(parsed!.token),
  });
  // A link that is over (used, expired, ended) or that the server refuses is
  // let go here, held and carried alike; a failure that may pass is not.
  const refused = linkRefused(invite.error);
  const over = (!!invite.data && invite.data.status !== "open") || refused;
  useEffect(() => {
    if (over) forgetInvite();
  }, [over]);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmSent, setConfirmSent] = useState(false);
  useLoggedError(error);
  // A name this account already gave is the one it joins with.
  const known = me?.signedIn ? (me.account.displayName ?? "") : "";
  useEffect(() => {
    if (known) setName((typed) => typed || known);
  }, [known]);
  // The address it was sent to starts the form its holder is sent to. The
  // link itself is carried only when they leave to authenticate (`carry`).
  useEffect(() => {
    if (!session && invite.data?.email)
      useAuthDraft.getState().setEmail(invite.data.email);
  }, [session, invite.data?.email]);
  const value = fragment.replace(/^#/, "");
  const carry = () => rememberInvite(value);
  const accept = async () => {
    if (!session || !parsed) return;
    if (!name.trim()) {
      setNameError(
        view?.secondParent
          ? "Enter your name."
          : "Enter the name your school uses for you.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const joined = await school.acceptInvite(session, {
        token: parsed.token,
        ...(parsed.proof ? { proof: parsed.proof } : {}),
        name: name.trim(),
      });
      forgetInvite();
      await refreshSchool(session);
      await client.invalidateQueries({
        queryKey: qk.account(null, "school", "invite"),
      });
      // A new school's admin carries on into its setup, the school step done;
      // a family's second parent opens the family (`/family` chooses it).
      await navigate(
        joined.familyClassId && joined.orgId
          ? ({ to: "/family", replace: true } as never)
          : joined.setup && joined.orgId
            ? ({
                to: `/${setupPath(joined.orgId, "calendar")}`,
                replace: true,
              } as never)
            : joined.orgId
              ? ({ to: `/school/${joined.orgId}`, replace: true } as never)
              : ({ to: "/school", replace: true } as never),
      );
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "go through the invitation",
          fallback: "The invitation didn’t go through. Try again.",
        }),
      );
      setBusy(false);
    }
  };
  const view = invite.data;
  // Where its holder goes to authenticate. An open invitation says whether
  // the address it was sent to has an account (`InviteView.hasAccount`,
  // answered to this link's token only), so they land on the screen that
  // will work: signing in, or creating an account. Not known (an older
  // server): creating, which takes a new person and offers the way to sign
  // in.
  const entry = view?.hasAccount ? "/sign-in" : "/sign-up";
  const email = me?.signedIn ? me.account.email : null;
  // A family's second parent joins only as the address it was sent to. The
  // family is named as the family, and its parent by their own name.
  const family = view?.secondParent
    ? { ...view.secondParent, name: view.orgName }
    : undefined;
  const inviter = view?.inviterName?.trim() || null;
  const otherAccount =
    !!family &&
    !!email &&
    !!view?.email &&
    email.toLowerCase() !== view.email.toLowerCase();
  const unconfirmed =
    !!family &&
    !otherAccount &&
    me?.signedIn === true &&
    !me.account.emailVerified &&
    !parsed?.proof;
  const useAnother = async () => {
    // This link, and only this one, survives the sign-out; the other
    // account's screen (`entry`) comes straight back to it
    // (lib/link-carry.ts).
    rememberInvite(value, { switching: true });
    try {
      await signOut(`${entry}?return=school-invite`);
    } catch (failure) {
      console.error("Signing out didn’t finish", failure);
      setError("Signing out didn’t finish. Try again in a moment.");
    }
  };
  const sendConfirmation = async () => {
    if (!email) return;
    carry();
    const result = await accountClient.sendVerificationEmail({
      email,
      callbackURL: "/school/invite",
    });
    if (result.error) {
      console.error("The confirmation email didn’t send", result.error);
      setError("The confirmation email didn’t send. Try again in a moment.");
    } else setConfirmSent(true);
  };
  return (
    <Page width="narrow" className={styles.inviteCard} data-dense>
      {/* One wordmark before and after the invitation is known: it never
          says "for Schools", which a family's invitee isn't joining. */}
      {!session && <Brand for={null} />}
      {!parsed ? (
        <>
          <h1>Open your invitation from its email</h1>
          <p>
            The invitation opens from the link in its email. Open it there to
            carry on.
          </p>
        </>
      ) : refused ? (
        <>
          <h1>This invitation link isn’t valid</h1>
          <p>
            Open the link from your email again. If it still doesn’t work, ask
            your school’s admin to copy you a new one.
          </p>
        </>
      ) : invite.isError ? (
        <>
          <h1>The invitation couldn’t be checked</h1>
          <p>Check your connection, then try again.</p>
          <div className={styles.inviteActions}>
            <Button
              variant="primary"
              aria-busy={invite.isFetching}
              disabled={invite.isFetching}
              onClick={() => void invite.refetch()}
            >
              Try again
            </Button>
          </div>
        </>
      ) : !view ? (
        <div className={styles.inviteWait} aria-busy="true" />
      ) : view.status !== "open" ? (
        <>
          <h1>
            {view.status === "used"
              ? "This invitation has been used"
              : view.status === "expired"
                ? "This invitation has expired"
                : "This invitation was ended"}
          </h1>
          <p>
            {family
              ? `Ask ${inviter ?? "the parent who invited you"} for a new link${view.status === "used" ? ", or sign in if it was yours." : "."}`
              : !view.setup
                ? `Ask ${view.orgName}’s admin for a new link${view.status === "used" ? ", or sign in if it was yours." : "."}`
                : view.status !== "used"
                  ? `Email ${SUPPORT_EMAIL} and we’ll send a new link.`
                  : session
                    ? "If it was yours, setup carries on from your schools."
                    : "Sign in with the account that opened it to carry on with setup."}
          </p>
          <Link to={"/school" as never} className={buttonClass("secondary")}>
            Open your schools
          </Link>
        </>
      ) : session && family && otherAccount ? (
        <>
          <h1>This invitation is for another address</h1>
          <p>
            It was sent to <strong>{view.email}</strong>, and you’re signed in
            as {email}. To join {family.name} as a parent, sign in with that
            address, or create an account with it.
          </p>
          <div className={styles.inviteActions}>
            <Button variant="primary" onClick={() => void useAnother()}>
              Use another account
            </Button>
          </div>
        </>
      ) : session && unconfirmed ? (
        <>
          <h1>Confirm {email}</h1>
          <p>
            Open the confirmation email we sent to {email}, then open this
            invitation again to join {family!.name}.
          </p>
          <div className={styles.inviteActions}>
            <Button
              variant="secondary"
              disabled={confirmSent}
              onClick={() => void sendConfirmation()}
            >
              {confirmSent ? "Email sent" : "Send it again"}
            </Button>
          </div>
        </>
      ) : session ? (
        <Form
          className={styles.inviteForm}
          onSubmit={(event) => {
            event.preventDefault();
            void accept();
          }}
        >
          <h1>
            {family
              ? joinFamily(family.name)
              : view.setup
                ? `Set up ${view.orgName}`
                : `Join ${view.orgName}`}
          </h1>
          <p>
            {family
              ? `${inviter ? `${inviter} invited you` : "You’re invited"} as the second parent. You’ll see each child’s progress and can let them practice on your device, and your own practice is free.`
              : view.setup
                ? "AMP for Schools is ready for your school, and you’re its admin."
                : `You’ve been invited as ${roleWord(view.role)}.`}
            {!family &&
            email &&
            view.email &&
            email.toLowerCase() !== view.email ? (
              <>
                {" "}
                The invitation went to {view.email}, and you’re signed in as{" "}
                {email}, so it will join that account.{" "}
                <button
                  type="button"
                  className={styles.inlineAction}
                  onClick={() => void useAnother()}
                >
                  Use another account
                </button>
              </>
            ) : email ? (
              <> You’re signed in as {email}.</>
            ) : null}
          </p>
          <TextField
            label={
              family
                ? "Your name, as your children will see it"
                : "Your name, as students will see it"
            }
            placeholder={family ? undefined : "Ms. Okafor"}
            autoComplete="name"
            value={name}
            maxLength={100}
            error={nameError}
            onChange={(event) => {
              setName(event.target.value);
              setNameError("");
            }}
          />
          <Button
            variant="primary"
            type="submit"
            aria-busy={busy}
            disabled={busy}
          >
            {family
              ? "Join as a parent"
              : view.setup
                ? "Start setup"
                : `Join as ${roleNames[view.role]?.toLowerCase()}`}
          </Button>
        </Form>
      ) : (
        <>
          <h1>
            {family
              ? joinFamily(family.name)
              : view.setup
                ? `Set up ${view.orgName}`
                : `Join ${view.orgName}`}
          </h1>
          <p>
            {family
              ? `${inviter ? `${inviter} invited you` : "You’re invited"} as the second parent. Continue with ${view.email} to accept: Google, Microsoft, Apple, a password or a passkey.`
              : view.setup
                ? "AMP for Schools is ready for your school, and you’re its admin. Continue to set it up."
                : `You’ve been invited as ${roleWord(view.role)}. Continue to accept.`}
          </p>
          {/* One way forward, and it never asks "do I have an account?":
              the one button opens the screen this address needs (`entry`),
              creating an account or signing in, with the address already
              filled in. */}
          <div className={styles.inviteActions}>
            <Link
              {...signInLink({ return: "school-invite" }, entry)}
              className={buttonClass("primary")}
              onClick={carry}
            >
              Continue
            </Link>
          </div>
        </>
      )}
      <Toast message={error} onDismiss={() => setError("")} />
    </Page>
  );
}
