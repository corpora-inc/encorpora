import { afterEach, expect, test, vi } from "vitest";
import { visitResult } from "../api";

afterEach(() => vi.unstubAllGlobals());

const visit = {
  start: "3-5" as const,
  nonce: "n.1",
  entries: [],
  open: null,
  next: "sealed",
};
const result = {
  frontier: { status: "not-enough-evidence", areas: [], skills: [] },
  upNext: null,
  answered: 0,
};
/** Answers as a server whose schema is `known`, strict: as Zod refuses. */
function serve(known: string[], refuse?: { path: (string | number)[] }) {
  const sent: string[][] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, { body }: { body: string }) => {
      const keys = Object.keys(JSON.parse(body) as object);
      sent.push(keys);
      const unknown = keys.some((key) => !known.includes(key));
      return refuse || unknown
        ? Response.json(
            {
              error: "Invalid request",
              details: [refuse ?? { path: [], message: "Unrecognized keys" }],
            },
            { status: 400 },
          )
        : Response.json(result);
    }),
  );
  return sent;
}
const old = ["start", "nonce", "entries"];

test("a server from before the added fields is asked once more without them", async () => {
  const sent = serve(old);
  await visitResult(visit).catch(() => null);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(old);
});

test("any other refusal is final", async () => {
  const sent = serve(old, { path: ["entries", 0, "mac"] });
  await expect(visitResult(visit)).rejects.toMatchObject({ status: 400 });
  expect(sent).toHaveLength(1);
});
