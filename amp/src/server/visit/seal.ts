import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { VISIT_DAYS, type VisitStart } from "../../learning/visit-start.js";

/*
 * A visit's answers live in the visitor's browser, never on the server
 * (docs/parent-signup.md, "Answering before an account"). The server keeps
 * them honest with two keys it never shares:
 *
 * - each problem it serves is sealed (AES-256-GCM), so the browser holds it
 *   but cannot read its answer, and it opens only at its own place in its
 *   own visit;
 * - each answer comes back as an entry signed (HMAC-SHA-256) over the visit,
 *   its place, the problem and the previous entry, so the answers can't be
 *   made up, reordered or moved to another visit.
 *
 * The keys are derived (HKDF, a fixed label) from a secret every hosted
 * server already has: the link secret (`AMP_LINK_SECRET`, else
 * `AMP_ACCOUNTS_SECRET`, server/link-secret.ts). `AMP_VISIT_KEYS` replaces
 * it when set: `id:secret` pairs, comma-separated, the first one current
 * and the rest still accepted, for rotation.
 */

/** A key pair: one id, sealing and signing. */
type VisitKey = { id: string; seal: Buffer; sign: Buffer };
export type VisitKeys = { current: VisitKey; all: Map<string, VisitKey> };

const SEAL_LABEL = "amp visit seal v1";
const SIGN_LABEL = "amp visit sign v1";
const derive = (secret: string, label: string) =>
  Buffer.from(hkdfSync("sha256", secret, "amp-visit", label, 32));
const keyFrom = (id: string, secret: string): VisitKey => ({
  id,
  seal: derive(secret, SEAL_LABEL),
  sign: derive(secret, SIGN_LABEL),
});
const KEY_ID = /^[a-z0-9]{1,16}$/;

/**
 * The visit's keys, or null when this server has no secret to derive them
 * from: visits then answer "unavailable" and the pitch keeps its sign-up.
 */
export function visitKeys(
  env: NodeJS.ProcessEnv,
  linkSecret: string | null | undefined,
): VisitKeys | null {
  const listed = env.AMP_VISIT_KEYS?.trim();
  const keys: VisitKey[] = [];
  if (listed) {
    for (const pair of listed.split(",")) {
      const at = pair.indexOf(":");
      const id = pair.slice(0, at).trim();
      const secret = pair.slice(at + 1).trim();
      if (at < 1 || !KEY_ID.test(id) || secret.length < 32 || id === "l")
        throw new Error(
          "AMP_VISIT_KEYS must be id:secret pairs, each id 1–16 lowercase letters or digits (not “l”) and each secret at least 32 characters",
        );
      keys.push(keyFrom(id, secret));
    }
  } else if (linkSecret && linkSecret.length >= 32)
    keys.push(keyFrom("l", linkSecret));
  if (!keys.length) return null;
  return { current: keys[0]!, all: new Map(keys.map((key) => [key.id, key])) };
}

/** A visit's random name, with when it began (seconds). Never stored. */
export function newVisitNonce(now = Date.now()) {
  return `${randomBytes(16).toString("base64url")}.${Math.floor(now / 1000).toString(36)}`;
}
const NONCE = /^[A-Za-z0-9_-]{22}\.[0-9a-z]{1,10}$/;
export const isVisitNonce = (value: unknown): value is string =>
  typeof value === "string" && NONCE.test(value);
/** Whether a visit is past its days in the browser (or from the future). */
export function visitExpired(nonce: string, now = Date.now()) {
  const began = parseInt(nonce.split(".")[1]!, 36) * 1000;
  return (
    !Number.isFinite(began) ||
    began > now + 60_000 ||
    now - began > VISIT_DAYS * 86_400_000
  );
}

/** Where a sealed problem belongs: its visit, its start and its place. */
export type VisitPlace = { nonce: string; start: VisitStart; index: number };
const placeOf = ({ nonce, start, index }: VisitPlace) =>
  Buffer.from(`amp-visit-problem-1\n${nonce}\n${start}\n${index}`);

/** Seals a value for one place in one visit. */
export function seal(keys: VisitKeys, place: VisitPlace, value: unknown) {
  const key = keys.current;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key.seal, iv);
  cipher.setAAD(placeOf(place));
  const body = Buffer.concat([
    cipher.update(deflateRawSync(Buffer.from(JSON.stringify(value)))),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return `v1.${key.id}.${iv.toString("base64url")}.${body.toString("base64url")}`;
}

/** Opens a sealed value at its place, or null if it is not one of this
 * server's, has been changed, or belongs elsewhere. */
export function unseal<T>(
  keys: VisitKeys,
  place: VisitPlace,
  sealed: string,
): T | null {
  const [version, id, iv, body] = sealed.split(".");
  const key = id ? keys.all.get(id) : undefined;
  if (version !== "v1" || !key || !iv || !body) return null;
  try {
    const bytes = Buffer.from(body, "base64url");
    if (bytes.length < 17) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key.seal,
      Buffer.from(iv, "base64url"),
    );
    decipher.setAAD(placeOf(place));
    decipher.setAuthTag(bytes.subarray(bytes.length - 16));
    const plain = Buffer.concat([
      decipher.update(bytes.subarray(0, bytes.length - 16)),
      decipher.final(),
    ]);
    return JSON.parse(
      inflateRawSync(plain, { maxOutputLength: 4 * 1024 * 1024 }).toString(),
    ) as T;
  } catch {
    // Not this server's, changed, or another place's: the same answer.
    return null;
  }
}

/** A sealed problem's digest, which its entry signs. */
export const digestOf = (sealed: string) =>
  createHash("sha256").update(sealed).digest("base64url");

/** One answer as the browser keeps it: the problem (sealed, as answered),
 * the outcome as the server recorded it (JSON text, signed as it is), and
 * the signature. Between answers only the digest of the problem is sent. */
export type VisitEntry = { problem: string; record: string; mac: string };
export type SentEntry = { digest: string; record: string; mac: string };

function entryMac(
  key: VisitKey,
  visit: { nonce: string; start: VisitStart },
  index: number,
  digest: string,
  record: string,
  previous: string,
) {
  return createHmac("sha256", key.sign)
    .update(
      [
        "amp-visit-entry-1",
        visit.nonce,
        visit.start,
        String(index),
        digest,
        record,
        previous,
      ].join("\n"),
    )
    .digest("base64url");
}

/** Signs the answer at `index`, after the entry whose signature is
 * `previous` ("" for the first). */
export function signEntry(
  keys: VisitKeys,
  visit: { nonce: string; start: VisitStart },
  index: number,
  digest: string,
  record: string,
  previous: string,
) {
  const key = keys.current;
  return `${key.id}.${entryMac(key, visit, index, digest, record, previous)}`;
}

/** Whether every entry is signed in its place in this visit, in order. */
export function verifyEntries(
  keys: VisitKeys,
  visit: { nonce: string; start: VisitStart },
  entries: readonly SentEntry[],
): boolean {
  let previous = "";
  for (const [index, entry] of entries.entries()) {
    const [id, mac] = entry.mac.split(".");
    const key = id ? keys.all.get(id) : undefined;
    if (!key || !mac) return false;
    const expected = Buffer.from(
      entryMac(key, visit, index, entry.digest, entry.record, previous),
    );
    const given = Buffer.from(mac);
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      return false;
    previous = entry.mac;
  }
  return true;
}
