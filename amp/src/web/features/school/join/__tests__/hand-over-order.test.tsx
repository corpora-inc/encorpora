import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { changeSession } from "../../../../lib/session-generation";
import { restoreFamilyPractice } from "../../../../lib/family-practice-history";
import { queryClient, sessionOptions } from "../../../../lib/query";
import { studentSession } from "../../../../lib/student-device";
import {
  openProblem,
  rememberAreaProblem,
  rememberOpenProblem,
} from "../../../practice/open-problem";
import { useHandOver } from "../../classes/today/use-hand-over";
import { deferredIdentity } from "../deferred-identity";

/** One tab is one person: of the hand-overs begun in this tab only the
 * newest, by the adult who began it, on the screen it began on, installs. */
const WREN = "11111111-1111-4111-8111-111111111111";
const PIP = "22222222-2222-4222-8222-222222222222";
const PARENT = { accountId: "amp|parent", token: "parent" };
const server = vi.hoisted(() => ({
  log: [] as string[],
  /** What each path waits for, by a piece of it. */
  held: new Map<string, Promise<void>>(),
  arriving: null as null | Promise<void>,
}));
const nameOf = (path: string) => (path.includes("11111111") ? "wren" : "pip");
vi.mock("../../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/api")>()),
  request: vi.fn(
    async (path: string, _schema: unknown, options: { body?: object } = {}) => {
      const name = nameOf(path);
      const step = path.endsWith("/practice-here")
        ? "grant"
        : path.endsWith("/practice-state")
          ? options.body
            ? "clear"
            : "read"
          : "other";
      await server.held.get(`${step} ${name}`);
      if (step === "other") return { signedIn: false };
      server.log.push(`${step} ${name}`);
      if (step === "grant")
        return {
          accountId: `school:${name}`,
          token: `st_${name}`,
          mode: "shared",
        };
      return {
        revision: 1,
        focusSkillId: options.body ? null : "scatterplots",
      };
    },
  ),
}));
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  useLocation: () => ({ href: "/family/f" }),
  useNavigate: () => async (to: { params: { _splat: string } }) => {
    server.log.push(`open ${nameOf(to.params._splat)}`);
    await server.arriving;
  },
}));
vi.mock("../../../live/RaiseHandSlot", () => ({
  preloadStudentHand: async () => undefined,
}));
vi.mock("../../../practice/look-ahead", async (actual) => ({
  ...(await actual<typeof import("../../../practice/look-ahead")>()),
  lookFirst: async () => undefined,
}));
const shown = vi.hoisted(() => vi.fn());
vi.mock("../../../../auth", async (actual) => ({
  ...(await actual<typeof import("../../../../auth")>()),
  accessSession: async () => ({ accountId: "amp|parent", token: "parent" }),
  notifyDeviceSessionChanged: shown,
}));

function hold(step: string) {
  let release!: () => void;
  server.held.set(step, new Promise<void>((resolve) => (release = resolve)));
  return release;
}
/** Everything already able to happen has happened. */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++)
      await new Promise((resolve) => setTimeout(resolve, 5));
  });
/** The parent moves to `pathname`, as the router tells it. */
let moves = 0;
const goTo = (pathname: string) => {
  window.history.replaceState({}, "", pathname);
  return restoreFamilyPractice({
    href: pathname,
    pathname,
    state: { key: ++moves },
  });
};
const logged = (step: string) =>
  vi.waitFor(() => expect(server.log).toContain(step));

beforeEach(() => {
  queryClient.clear();
  queryClient.setQueryData(sessionOptions.queryKey, PARENT);
  changeSession(undefined, PARENT.token);
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState({}, "", "/family/f");
  server.log = [];
  server.held.clear();
  server.arriving = null;
  shown.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 503 })),
  );
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const family = () => renderHook(() => useHandOver(PARENT)).result;

for (const late of ["grant wren", "read wren", "clear wren"])
  test(`two children pressed in quick succession: the second wins (late: ${late})`, async () => {
    const release = hold(late);
    const hook = family();
    let first!: Promise<void>;
    act(() => void (first = hook.current.handOver(WREN)));
    await settle();
    await act(() => hook.current.handOver(PIP));
    expect(studentSession()?.token).toBe("st_pip");
    release();
    await act(() => first);
    await settle();
    expect(studentSession()?.token).toBe("st_pip");
    expect(server.log.filter((line) => line.startsWith("open"))).toEqual([
      "open pip",
    ]);
    expect(hook.current.error).toBe("");
  });

test("the second child wins when their reply is the last one too", async () => {
  const wren = hold("read wren");
  const pip = hold("grant pip");
  const hook = family();
  let both!: Promise<unknown>;
  act(() => {
    both = Promise.all([
      hook.current.handOver(WREN),
      hook.current.handOver(PIP),
    ]);
  });
  await settle();
  wren();
  await settle();
  // Wren's is over: nothing of it happens while Pip's is still on its way.
  expect(studentSession()).toBeNull();
  expect(server.log).not.toContain("clear wren");
  expect(hook.current.starting).toBe(PIP);
  pip();
  await act(() => both);
  expect(studentSession()?.token).toBe("st_pip");
  expect(server.log.at(-1)).toBe("open pip");
});

test("a sign-out while a hand-over is on its way: nobody is signed in by it", async () => {
  rememberOpenProblem(WREN, "p-1");
  rememberAreaProblem(WREN, "p-1");
  const release = hold("read wren");
  const hook = family();
  let first!: Promise<void>;
  act(() => void (first = hook.current.handOver(WREN)));
  await logged("grant wren");
  changeSession(PARENT.token, null);
  release();
  await act(() => first);
  expect(studentSession()).toBeNull();
  expect(server.log).toEqual(["grant wren", "read wren"]);
  expect(openProblem(WREN)).toBe("p-1");
  expect(hook.current.error).toBe("");
});

test("the parent went to another screen meanwhile: they stay the parent there, also once back", async () => {
  for (const back of [false, true]) {
    server.log = [];
    const release = hold("read wren");
    const hook = family();
    let first!: Promise<void>;
    act(() => void (first = hook.current.handOver(WREN)));
    await logged("grant wren");
    for (const path of ["/family/f/settings", ...(back ? ["/family/f"] : [])])
      await goTo(path);
    release();
    await act(() => first);
    expect(studentSession()).toBeNull();
    expect(server.log).toEqual(["grant wren", "read wren"]);
    expect(hook.current.error).toBe("");
    expect(hook.current.starting).toBeNull();
    window.history.replaceState({}, "", "/family/f");
  }
  expect(shown).not.toHaveBeenCalled();
});

test("the parent goes elsewhere while practice is opening: the child's identity never arrives on their screen", async () => {
  let arrive!: () => void;
  server.arriving = new Promise<void>((resolve) => (arrive = resolve));
  const hook = family();
  let first!: Promise<void>;
  act(() => void (first = hook.current.handOver(WREN)));
  await logged("open wren");
  expect(deferredIdentity()?.token).toBe("st_wren");
  await goTo("/family/f/settings");
  expect(deferredIdentity()).toBeNull();
  expect(studentSession()).toBeNull();
  arrive();
  await act(() => first);
  expect(shown).toHaveBeenCalledExactlyOnceWith(PARENT, { handoff: true });
});
