/**
 * What a failed run of the follow-up job may say about why it failed
 * (scripts/parent-followup.ts). The log is read by people who should not see
 * an address or a key there, so the error's words are cut down first:
 * addresses, links with their queries, and long runs of letters and digits
 * are replaced, and the rest is kept short. A database error's `detail` holds
 * row values and is never read.
 */
export type RunFailure = {
  event: "parent-followup-failed";
  severity: "ERROR";
  /** The error's class: `Error`, `DatabaseError`, `TypeError`. */
  error: string;
  /** A database or network code: `57014`, `ECONNRESET`. */
  code: string | null;
  /** The error's own words, with nothing private in them. */
  message: string | null;
  /** Where in our code it was thrown: `src/parent-followup/worker.ts:412`. */
  at: string | null;
};

const ADDRESS = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g;
const LINK = /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi;
const LONG_RUN = /[A-Za-z0-9_\-+/=]{24,}/g;
const MESSAGE_LENGTH = 240;

/** An error's words with addresses, links and key-like runs taken out. */
export function safeWords(words: string): string {
  const cleaned = words
    .replace(LINK, "<link>")
    .replace(ADDRESS, "<address>")
    .replace(LONG_RUN, "<…>")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > MESSAGE_LENGTH
    ? `${cleaned.slice(0, MESSAGE_LENGTH)}…`
    : cleaned;
}

/** The first frame of the stack that is in this product's own code. */
function thrownAt(stack: string | undefined): string | null {
  if (!stack) return null;
  for (const line of stack.split("\n").slice(1)) {
    if (line.includes("node_modules")) continue;
    const found = /((?:src|scripts)\/[\w./-]+\.(?:ts|js|mjs)):(\d+)/.exec(line);
    if (found) return `${found[1]}:${found[2]}`;
  }
  return null;
}

/** The one line a failed run logs. */
export function runFailure(error: unknown): RunFailure {
  const known = error instanceof Error ? error : null;
  const code = (error as { code?: unknown } | null)?.code;
  return {
    event: "parent-followup-failed",
    severity: "ERROR",
    error: known ? known.name : typeof error,
    code:
      typeof code === "string" || typeof code === "number"
        ? safeWords(String(code))
        : null,
    message: known ? safeWords(known.message) : null,
    at: thrownAt(known?.stack),
  };
}
