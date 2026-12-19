// Generated from arcade/kit/src/wire.ts by `npm run vendor` in arcade/kit. Do not edit.
// The pack SDK's envelope, as the host side of the kit needs it, with no import.
//
// AMP runs the host side of this kit and builds from its own directory alone,
// so `host.ts`, `contract.ts` and `manifest.ts` reach nothing outside
// `arcade/kit/`. These few lines are Dynawalla's pack SDK's: `wire.test.ts`
// pins them to it, constants, parse results and types, so the
// two cannot drift. A game's side (`guest.ts`) still imports the SDK itself.

/** Bumped when a message shape changes in a way an old client would misread. */
export const PROTOCOL_VERSION = 1

/** Requests a client may queue per rolling second. */
export const MAX_REQUESTS_PER_SECOND = 120

export type ErrorCode =
  /** The method is not in the table at this version. */
  | "unknown_method"
  /** The client did not declare what the method needs. */
  | "denied"
  /** The parameters did not typecheck. */
  | "invalid_params"
  /** Well-formed, but there is nothing to answer with. */
  | "no_item"
  /** The client went over `MAX_REQUESTS_PER_SECOND`. */
  | "rate_limited"
  /** The host cannot do this here right now. */
  | "unavailable"
  /** A budget the client was told about. */
  | "quota"
  /** The host threw. The client is told nothing about what. */
  | "internal"

export type Response =
  | { readonly id: number; readonly ok: true; readonly result: unknown }
  | {
      readonly id: number
      readonly ok: false
      readonly error: { readonly code: ErrorCode; readonly message: string }
    }

export type RequestOf<M extends string> = {
  readonly id: number
  readonly method: M
  readonly params: Readonly<Record<string, unknown>>
}

export type ParsedRequestOf<M extends string> =
  | { ok: true; request: RequestOf<M> }
  | { ok: false; code: ErrorCode; message: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** One request envelope, checked against a method table. */
export function parseRequestWith<M extends string>(
  value: unknown,
  isKnown: (method: unknown) => method is M,
): ParsedRequestOf<M> {
  if (!isRecord(value)) {
    return { ok: false, code: "invalid_params", message: "message is not an object" }
  }
  const id = value["id"]
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 0) {
    return { ok: false, code: "invalid_params", message: "id must be a non-negative integer" }
  }
  const method = value["method"]
  if (!isKnown(method)) {
    return { ok: false, code: "unknown_method", message: `no such method: ${String(method)}` }
  }
  const params = value["params"]
  if (params !== undefined && !isRecord(params)) {
    return { ok: false, code: "invalid_params", message: "params must be an object" }
  }
  return { ok: true, request: { id, method, params: isRecord(params) ? params : {} } }
}

/** `major.minor.patch` with an optional `-prerelease` and an ignored `+build`. */
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:[0-9a-zA-Z-]+)(?:\.[0-9a-zA-Z-]+)*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/

export function isSemver(input: string): boolean {
  return SEMVER.test(input)
}
