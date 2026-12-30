import { requestFetch } from "./lib/request-transport";
import { AppError } from "./lib/AppError";
import { reportError } from "./lib/report-error";
import { TextField } from "./ui/TextField";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { notifyAccountSessionChanged } from "./auth";
import {
  accountClient,
  passkeyAccountClient,
  preloadPasskeys,
} from "./account-client";
import { buttonClass } from "./ui/Button";
import "./account-security.css";
import { DeleteAccountEntry } from "./features/account/DeleteAccountEntry";
import { LinkCleverButton } from "./features/school/clever/LinkCleverButton";
import { Form } from "./ui/Form";

type Summary = {
  email: string;
  passwords: boolean;
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  freshForMs: number;
  providers: string[];
  accounts: { id: string; provider: string; available: boolean }[];
  passkeys: { id: string; name: string | null; createdAt: string }[];
};
const names: Record<string, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
  github: "GitHub",
};
async function security<T>(path: string, body?: object): Promise<T> {
  const result = await requestFetch(`/api/auth/security/${path}`, {
    ...(body && {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    cache: "no-store",
  });
  const value = await result.json();
  if (!result.ok)
    throw new AppError(
      result.status === 401 ? "authentication" : "validation",
      value.message ?? "Your settings could not be saved. Try again.",
      true,
      result.headers.get("x-request-id"),
      null,
      result.status,
    );
  return value as T;
}
function checked<T>(result: {
  data: T;
  error: { message?: string; code?: string } | null;
}): NonNullable<T> {
  if (result.error)
    throw new AppError(
      "validation",
      // A passkey the device did not save: the browser's own words are for
      // developers.
      result.error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED"
        ? "This device already has a passkey for AMP."
        : result.error.code?.startsWith("ERROR_")
          ? "No passkey was saved. Try again."
          : (result.error.message ??
            "Your settings could not be saved. Try again."),
      true,
    );
  return result.data!;
}
export function AccountSecurity({
  deleteEntry = true,
}: {
  /** Its own "Delete account" row: off where the hub offers it already. */
  deleteEntry?: boolean;
} = {}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [now, setNow] = useState(performance.now());
  const [freshUntil, setFreshUntil] = useState(0);
  const [panel, setPanel] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [password, setPassword] = useState(""),
    [newPassword, setNewPassword] = useState("");
  const [keyName, setKeyName] = useState(""),
    [rename, setRename] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<{
    uri: string;
    qr: string;
  } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<{
    kind: "account" | "passkey";
    id: string;
    label: string;
  } | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) confirmRef.current?.scrollIntoView({ block: "nearest" });
  }, [confirm]);
  const feedback = (error || notice) && (
    <div ref={feedbackRef}>
      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="account-notice">
          {notice}
        </p>
      )}
    </div>
  );
  function acceptSummary(data: Summary) {
    // One clock reading for both, so the first frame already states whether
    // the sign-in is fresh; the line never swaps (and reflows) a frame later.
    const at = performance.now();
    setSummary(data);
    setNow(at);
    setFreshUntil(at + data.freshForMs);
  }
  async function refresh() {
    acceptSummary(await security<Summary>("summary"));
  }
  useEffect(() => {
    let live = true;
    void security<Summary>("summary")
      .then((data) => {
        if (live) acceptSummary(data);
      })
      .catch((failure: unknown) => {
        const message = reportError(failure, {
          doing: "load the sign-in settings",
          fallback: "Your sign-in settings didn’t load. Try again.",
        });
        if (live) setError(message);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!summary) return;
    const timer = setTimeout(
      () => setNow(performance.now()),
      Math.max(0, freshUntil - performance.now()) + 25,
    );
    return () => clearTimeout(timer);
  }, [freshUntil]);
  async function run(work: () => Promise<void>) {
    if (summary && performance.now() >= freshUntil) {
      setError("Sign in again before changing security settings.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      await refresh();
    } catch (failure) {
      setNotice("");
      setError(
        reportError(failure, {
          doing: "change the sign-in settings",
          fallback: "Your settings could not be saved. Try again.",
        }),
      );
    } finally {
      setBusy(false);
      setPassword("");
      setNewPassword("");
    }
  }
  function switchPanel(next: string) {
    if (next === "passkeys") preloadPasskeys();
    setPanel(next);
    setPassword("");
    setNewPassword("");
    setCode("");
    setEnrollment(null);
    setBackupCodes([]);
    setConfirm(null);
    setError("");
    setNotice("");
    setRename("");
  }
  function submit(event: FormEvent, work: () => Promise<void>) {
    event.preventDefault();
    void run(work);
  }
  const passwordField = (
    <TextField
      label="Current password"
      type="password"
      autoComplete="current-password"
      required
      value={password}
      onChange={(e) => setPassword(e.target.value)}
    />
  );
  // Changes need a sign-in in the last few minutes; past that, the one action
  // that works is signing in again.
  const stale = !!summary && now >= freshUntil;
  return (
    <section className="account-security" aria-label="How you sign in">
      {!summary && feedback}
      {!summary && !error ? (
        // The settings' own shape, held while they load, so nothing below
        // the heading moves when they arrive.
        <div className="security-loading" aria-busy="true">
          <p className="security-email">&nbsp;</p>
          <p className="security-fresh">&nbsp;</p>
          <div className="security-panels">
            {[0, 1, 2, 3].map((i) => (
              <div className="security-panel" key={i} />
            ))}
          </div>
        </div>
      ) : !summary ? (
        <button
          className={buttonClass("primary")}
          disabled={busy}
          onClick={() => void run(async () => {})}
        >
          Try again
        </button>
      ) : (
        <>
          <p className="security-email">{summary.email}</p>
          {stale && (
            <div className="security-stale">
              <p className="security-fresh">
                To change how you sign in, confirm it’s you first.
              </p>
              <a
                className={buttonClass("secondary")}
                href="/sign-in?return=security"
              >
                Sign in again
              </a>
            </div>
          )}
          <div className="security-panels">
            {(
              [
                ["passkeys", "Passkeys", `${summary.passkeys.length} saved`],
                [
                  "password",
                  "Password",
                  summary.hasPassword ? "Set" : "Not set",
                ],
                [
                  "totp",
                  "Authenticator",
                  summary.twoFactorEnabled ? "On for password sign-in" : "Off",
                ],
                [
                  "logins",
                  "Linked logins",
                  `${summary.accounts.length} linked`,
                ],
              ] as const
            ).map(([id, title, status]) => (
              <section className="security-panel" key={id}>
                <h3>
                  {stale ? (
                    // Nothing here can change until they sign in again, so
                    // each method is its status, not a control.
                    <span className="security-panel-toggle security-panel-static">
                      <span>
                        {title}
                        <small>{status}</small>
                      </span>
                    </span>
                  ) : (
                    <button
                      className="security-panel-toggle"
                      disabled={busy}
                      aria-expanded={panel === id}
                      aria-controls={`security-${id}`}
                      onClick={() => switchPanel(panel === id ? "" : id)}
                    >
                      <span>
                        {title}
                        <small>{status}</small>
                      </span>
                      <span aria-hidden="true">{panel === id ? "−" : "+"}</span>
                    </button>
                  )}
                </h3>
                {!stale && panel === id && (
                  <div className="security-panel-body" id={`security-${id}`}>
                    {id === "passkeys" && (
                      <>
                        {summary.passkeys.map((key) => (
                          <div className="security-method" key={key.id}>
                            {rename === key.id ? (
                              <Form
                                onSubmit={(e) =>
                                  submit(e, async () => {
                                    checked(
                                      await (
                                        await passkeyAccountClient()
                                      ).passkey.updatePasskey({
                                        id: key.id,
                                        name: keyName.trim(),
                                      }),
                                    );
                                    setRename("");
                                    setNotice("Passkey name saved.");
                                  })
                                }
                              >
                                <TextField
                                  label="Passkey name"
                                  autoComplete="off"
                                  maxLength={80}
                                  required
                                  value={keyName}
                                  onChange={(e) => setKeyName(e.target.value)}
                                />
                                <div className="security-actions">
                                  <button
                                    className={buttonClass("primary")}
                                    disabled={busy || !keyName.trim()}
                                  >
                                    Save name
                                  </button>
                                  <button
                                    type="button"
                                    className={buttonClass("secondary")}
                                    onClick={() => setRename("")}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </Form>
                            ) : (
                              <>
                                <strong>{key.name || "Passkey"}</strong>
                                <div className="security-actions">
                                  <button
                                    className={buttonClass("secondary")}
                                    disabled={busy}
                                    onClick={() => {
                                      setRename(key.id);
                                      setKeyName(key.name || "");
                                    }}
                                  >
                                    Rename
                                  </button>
                                  <button
                                    className="text-button"
                                    disabled={busy}
                                    onClick={() =>
                                      setConfirm({
                                        kind: "passkey",
                                        id: key.id,
                                        label: key.name || "this passkey",
                                      })
                                    }
                                  >
                                    Remove
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                        {!rename && (
                          <Form
                            onSubmit={(e) =>
                              submit(e, async () => {
                                checked(
                                  await (
                                    await passkeyAccountClient()
                                  ).passkey.addPasskey({
                                    name: keyName.trim() || "Passkey",
                                  }),
                                );
                                setKeyName("");
                                setNotice("Passkey added.");
                              })
                            }
                          >
                            <TextField
                              label="Name for this passkey"
                              autoComplete="off"
                              maxLength={80}
                              value={keyName}
                              onChange={(e) => setKeyName(e.target.value)}
                              placeholder="For example, personal laptop"
                            />
                            <button
                              className={buttonClass("primary")}
                              disabled={busy}
                            >
                              Add passkey
                            </button>
                          </Form>
                        )}
                      </>
                    )}
                    {id === "password" &&
                      (summary.passwords ? (
                        summary.hasPassword ? (
                          <Form
                            onSubmit={(e) =>
                              submit(e, async () => {
                                checked(
                                  await accountClient.changePassword({
                                    currentPassword: password,
                                    newPassword,
                                    revokeOtherSessions: true,
                                  }),
                                );
                                notifyAccountSessionChanged();
                                setNotice(
                                  "Password changed. Other sessions have been signed out.",
                                );
                              })
                            }
                          >
                            {passwordField}
                            <TextField
                              label="New password"
                              type="password"
                              autoComplete="new-password"
                              required
                              minLength={10}
                              maxLength={128}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                            />
                            <p>
                              At least 10 characters. Changing it signs out your
                              other sessions.
                            </p>
                            <button
                              className={buttonClass("primary")}
                              disabled={busy}
                            >
                              Change password
                            </button>
                          </Form>
                        ) : (
                          <>
                            <p>
                              We will email a link to {summary.email} to confirm
                              the address and choose your password.
                            </p>
                            <button
                              className={buttonClass("primary")}
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  checked(
                                    await accountClient.requestPasswordReset({
                                      email: summary.email,
                                      redirectTo: "/?reset-password",
                                    }),
                                  );
                                  setNotice(
                                    "Check your email for the password link. It expires in one hour.",
                                  );
                                })
                              }
                            >
                              Email a password setup link
                            </button>
                          </>
                        )
                      ) : (
                        <p>Password sign-in is not available.</p>
                      ))}
                    {id === "totp" && (
                      <>
                        <p>
                          Asks for a six-digit code when you sign in with a
                          password.
                        </p>
                        {!summary.hasPassword || !summary.passwords ? (
                          <p>
                            Set up an available password before adding an
                            authenticator.
                          </p>
                        ) : enrollment ? (
                          <>
                            <p>
                              Scan this code in your authenticator, then enter
                              its six-digit code.
                            </p>
                            <img
                              className="security-qr"
                              src={enrollment.qr}
                              alt="Authenticator setup QR code"
                              width={208}
                              height={208}
                            />
                            <details className="security-secret">
                              <summary>Enter the setup key manually</summary>
                              <code>
                                {new URL(enrollment.uri).searchParams.get(
                                  "secret",
                                )}
                              </code>
                            </details>
                            <Form
                              onSubmit={(e) =>
                                submit(e, async () => {
                                  checked(
                                    await accountClient.twoFactor.verifyTotp({
                                      code,
                                    }),
                                  );
                                  notifyAccountSessionChanged();
                                  setEnrollment(null);
                                  setCode("");
                                  setNotice(
                                    "Authenticator enabled. Save your backup codes before closing this panel.",
                                  );
                                })
                              }
                            >
                              <TextField
                                label="Authenticator code"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                pattern="[0-9]{6}"
                                messages={{
                                  pattern: "Enter the 6 digits from the app.",
                                }}
                                required
                                maxLength={6}
                                value={code}
                                onChange={(e) =>
                                  setCode(e.target.value.replace(/\D/g, ""))
                                }
                              />
                              <button
                                className={buttonClass("primary")}
                                disabled={busy}
                              >
                                Verify and enable
                              </button>
                            </Form>
                          </>
                        ) : (
                          <Form
                            onSubmit={(e) =>
                              submit(e, async () => {
                                if (summary.twoFactorEnabled) {
                                  const data = checked(
                                    await accountClient.twoFactor.generateBackupCodes(
                                      { password },
                                    ),
                                  );
                                  setBackupCodes(data.backupCodes);
                                  setNotice(
                                    "New backup codes created. Previous codes no longer work.",
                                  );
                                } else {
                                  const data = checked(
                                    await accountClient.twoFactor.enable({
                                      password,
                                    }),
                                  );
                                  if (!("totpURI" in data) || !data.totpURI)
                                    throw new AppError(
                                      "unavailable",
                                      "Authenticator setup could not be prepared.",
                                      true,
                                    );
                                  const qr = await (
                                    await import("qrcode")
                                  ).toDataURL(data.totpURI, {
                                    width: 208,
                                    margin: 2,
                                    errorCorrectionLevel: "M",
                                  });
                                  setEnrollment({ uri: data.totpURI, qr });
                                  setBackupCodes(data.backupCodes ?? []);
                                }
                              })
                            }
                          >
                            {passwordField}
                            <div className="security-actions">
                              <button
                                className={buttonClass("primary")}
                                disabled={busy}
                              >
                                {summary.twoFactorEnabled
                                  ? "Replace backup codes"
                                  : "Set up authenticator"}
                              </button>
                              {summary.twoFactorEnabled && (
                                <button
                                  type="button"
                                  className={buttonClass("secondary")}
                                  disabled={busy || !password}
                                  onClick={() =>
                                    void run(async () => {
                                      checked(
                                        await accountClient.twoFactor.disable({
                                          password,
                                        }),
                                      );
                                      notifyAccountSessionChanged();
                                      setBackupCodes([]);
                                      setNotice(
                                        "Authenticator disabled for password sign-in.",
                                      );
                                    })
                                  }
                                >
                                  Disable authenticator
                                </button>
                              )}
                            </div>
                          </Form>
                        )}
                        {feedback}
                        {!!backupCodes.length && (
                          <div className="security-backup security-secret">
                            <h4>Save your backup codes</h4>
                            <p>
                              Each code works once if your authenticator is
                              unavailable. These codes are shown only here; save
                              them somewhere private.
                            </p>
                            <ul>
                              {backupCodes.map((value) => (
                                <li key={value}>
                                  <code>{value}</code>
                                </li>
                              ))}
                            </ul>
                            <button
                              className={buttonClass("secondary")}
                              disabled={!!enrollment || busy}
                              onClick={() => {
                                setBackupCodes([]);
                                setNotice("Backup codes hidden.");
                              }}
                            >
                              I saved these codes
                            </button>
                          </div>
                        )}
                      </>
                    )}
                    {id === "logins" && (
                      <>
                        {summary.accounts.map((account) => (
                          <div className="security-method" key={account.id}>
                            <strong>
                              {names[account.provider] ?? account.provider}
                            </strong>
                            {!account.available && (
                              <p>This provider is unavailable for sign-in.</p>
                            )}
                            <button
                              className="text-button"
                              disabled={busy}
                              onClick={() =>
                                setConfirm({
                                  kind: "account",
                                  id: account.id,
                                  label:
                                    names[account.provider] ?? account.provider,
                                })
                              }
                            >
                              Unlink
                            </button>
                          </div>
                        ))}
                        {summary.providers
                          .filter(
                            (provider) =>
                              !summary.accounts.some(
                                (a) => a.provider === provider,
                              ),
                          )
                          .map((provider) => (
                            <button
                              className={buttonClass("secondary")}
                              key={provider}
                              disabled={busy}
                              onClick={() =>
                                void run(async () => {
                                  checked(
                                    await accountClient.linkSocial({
                                      provider,
                                      callbackURL: "/?security",
                                      errorCallbackURL:
                                        "/sign-in?return=security&error=link_failed",
                                    }),
                                  );
                                })
                              }
                            >
                              Link {names[provider] ?? provider}
                            </button>
                          ))}
                        <LinkCleverButton
                          className={buttonClass("secondary")}
                        />
                        {!summary.providers.length && (
                          <p>No external sign-in providers are available.</p>
                        )}
                        <p>Keep at least one available way to sign in.</p>
                      </>
                    )}
                    {id !== "totp" && feedback}
                  </div>
                )}
              </section>
            ))}
          </div>
          {confirm && (
            <div
              ref={confirmRef}
              className="security-confirm"
              role="group"
              aria-label="Confirm removal"
            >
              <p>
                Remove {confirm.label} from this account? Other sessions will be
                signed out.
              </p>
              <div className="security-actions">
                <button
                  className={buttonClass("primary")}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await security(
                        confirm.kind === "account"
                          ? "unlink-account"
                          : "delete-passkey",
                        { id: confirm.id },
                      );
                      notifyAccountSessionChanged();
                      setConfirm(null);
                      setNotice(
                        "Sign-in method removed. Other sessions have been signed out.",
                      );
                    })
                  }
                >
                  Confirm removal
                </button>
                <button
                  className={buttonClass("secondary")}
                  disabled={busy}
                  onClick={() => setConfirm(null)}
                >
                  Keep it
                </button>
              </div>
            </div>
          )}
          {deleteEntry && <DeleteAccountEntry continues />}
        </>
      )}
    </section>
  );
}
