import { useState } from "react";
import { AppError } from "../../lib/AppError";
import { reportError } from "../../lib/report-error";
import { Button } from "../../ui/Button";
import styles from "./BillingPage.module.css";

export const PRIVACY_NOTICE = "https://corpora.inc/legal/privacy/";
export const legalDocuments = [
  { id: "terms", name: "Terms of use" },
  { id: "privacy", name: "Privacy policy" },
  { id: "refund", name: "Refund policy" },
] as const;
/** Save the published document itself, so there is no second policy to maintain.
 * An HTML copy keeps headings, links and Unicode and can be printed to PDF. */
export async function downloadLegal(id: (typeof legalDocuments)[number]["id"]) {
  const source = `https://corpora.inc/legal/${id}/`;
  const response = await fetch(source, {
    credentials: "omit",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new AppError(
      "unavailable",
      "The document couldn’t be downloaded. Try again.",
      true,
      null,
      null,
      response.status,
    );
  const doc = new DOMParser().parseFromString(
    await response.text(),
    "text/html",
  );
  const content = doc.querySelector(".legal");
  if (!content)
    throw new AppError(
      "contract",
      "The document couldn’t be downloaded. Open it using the link instead.",
      false,
    );
  // Preserve text and document structure without copying scripts or site chrome.
  const blocks = [...content.querySelectorAll("h2,h3,p,li")]
    .map((el) => {
      const node = document.createElement(el.tagName.toLowerCase());
      node.textContent = el.textContent;
      return node.outerHTML;
    })
    .join("\n");
  const title = legalDocuments.find((d) => d.id === id)!.name;
  const date = new Date().toISOString().slice(0, 10);
  const blob = new Blob(
    [
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AMP · ${title}</title><style>body{max-width:760px;padding:32px;margin:auto;font:16px/1.6 system-ui}h1,h2,h3{line-height:1.25}footer{margin-top:32px;border-top:1px solid #bbb;padding-top:16px}</style><h1>${title}</h1>${blocks}<footer>Published by Corpora Inc. Copy downloaded ${date}.<br><a href="${source}">Current document</a></footer></html>`,
    ],
    { type: "text/html;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = `AMP-${id}-${date}.html`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/**
 * Policies & documents: each one to read, or to save as a readable copy.
 *
 * Requirement: the privacy policy is available to every user, in the app
 * (COPPA, 16 CFR 312.4(d); Cal. Civ. Code 1798.130(a)(5); App Store Review
 * Guideline 5.1.1(i); Google Play User Data policy), and AMP's terms and
 * policies are readable and downloadable from Privacy (amp/AGENTS.md).
 * The Privacy overlay's panel; its name is the panel's.
 */
export function LegalDocuments() {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  return (
    <div data-legal-documents="">
      <ul className={styles.plans}>
        {legalDocuments.map((doc) => (
          <li key={doc.id} className={styles.planRow}>
            <a
              href={`https://corpora.inc/legal/${doc.id}/`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {doc.name}
            </a>
            <Button
              variant="quiet"
              disabled={!!busy}
              aria-busy={busy === doc.id || undefined}
              aria-label={`Download ${doc.name.toLowerCase()}`}
              onClick={async () => {
                setBusy(doc.id);
                setError("");
                try {
                  await downloadLegal(doc.id);
                } catch (cause) {
                  setError(
                    reportError(cause, {
                      doing: "download a policy",
                      fallback:
                        "The document didn’t download. Check your connection and try again, or open it using the link.",
                      details: { document: doc.id },
                    }),
                  );
                } finally {
                  setBusy(undefined);
                }
              }}
            >
              Download
            </Button>
          </li>
        ))}
      </ul>
      <p className={styles.muted}>Save a readable copy, or print it to PDF.</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
