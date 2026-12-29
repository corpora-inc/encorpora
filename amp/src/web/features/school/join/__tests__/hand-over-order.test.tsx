import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { changeSession } from "../../../../lib/session-generation";
import { restoreFamilyPractice } from "../../../../lib/family-practice-history";
import { queryClient, sessionOptions } from "../../../../lib/query";
import {
  clearStudentDevice,
  studentSession,
} from "../../../../lib/student-device";
import {
  openProblem,
  rememberAreaProblem,
  rememberOpenProblem,
} from "../../../practice/open-problem";
import { usePracticeStarting } from "../../../../lib/practice-starting";
import type { FamilyChild } from "../../../family/api";
import { ChildAction } from "../../../family/Today";
import { playing, useHandOver } from "../../classes/today/use-hand-over";
import { deferredIdentity } from "../deferred-identity";

/** One tab is one person: of the hand-overs begun in this tab only the
 * first, by the adult who began it, on the screen it began on, installs. */
const WREN = "11111111-1111-4111-8111-111111111111";
const PIP = "22222222-2222-4222-8222-222222222222";
const PARENT = { accountId: "amp|parent", token: "parent" };
const server = vi.hoisted(() => ({
  log: [] as string[],
  /** What each path waits for, by a piece of it. */
  held: new Map<string, Promise<void>>(),
  arriving: null as null | Promise<void>,
  /** The step that fails. */
  failing: "",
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
      if (server.failing === `${step} ${name}`) throw new Error("no");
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
    server.log.push(
      `open ${nameOf(to.params._splat)}${to.params._splat.endsWith("/arcade") ? " games" : ""}`,
    );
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
  server.failing = "";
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

for (const late of ["grant wren", "read wren", "clear wren", "open wren"])
  test(`a second child pressed while the first one's practice starts: nothing happens, and the first opens (late: ${late})`, async () => {
    let release = hold(late);
    if (late === "open wren")
      server.arriving = new Promise<void>((resolve) => (release = resolve));
    const hook = family();
    let first!: Promise<void>;
    act(() => void (first = hook.current.handOver(WREN)));
    await settle();
    await act(() => hook.current.handOver(PIP));
    // The same child again is no second start either.
    await act(() => hook.current.handOver(WREN));
    expect(hook.current.starting).toBe(WREN);
    release();
    await act(() => first);
    await settle();
    expect(studentSession()?.token).toBe("st_wren");
    expect(server.log).toEqual([
      "grant wren",
      "read wren",
      "clear wren",
      "open wren",
    ]);
    expect(hook.current.error).toBe("");
  });

test("Play is one hand-over with Practice: the first press wins, whichever it is", async () => {
  for (const [first, second, opened] of [
    ["games", undefined, "open wren games"],
    [undefined, "games", "open wren"],
  ] as const) {
    server.log = [];
    const release = hold("read wren");
    const hook = family();
    let pressed!: Promise<void>;
    act(
      () =>
        void (pressed = hook.current.handOver(
          WREN,
          undefined,
          undefined,
          first,
        )),
    );
    await settle();
    // Only the button pressed says it is on its way.
    expect(hook.current.starting).toBe(first ? playing(WREN) : WREN);
    await act(() => hook.current.handOver(WREN, undefined, undefined, second));
    await act(() => hook.current.handOver(PIP, undefined, undefined, second));
    release();
    await act(() => pressed);
    await settle();
    expect(studentSession()?.token).toBe("st_wren");
    expect(server.log).toEqual([
      "grant wren",
      "read wren",
      "clear wren",
      opened,
    ]);
    clearStudentDevice();
  }
});

test("a second child pressed on another part of the screen: nothing happens either", async () => {
  const release = hold("read wren");
  const today = family();
  const sheet = family();
  const starting = renderHook(() => usePracticeStarting()).result;
  let first!: Promise<void>;
  act(() => void (first = today.current.handOver(WREN)));
  await settle();
  // What the other part disables its Practice by.
  expect(starting.current).toBe(true);
  await act(() => sheet.current.handOver(PIP));
  release();
  await act(() => first);
  expect(studentSession()?.token).toBe("st_wren");
  expect(server.log).not.toContain("grant pip");
  expect(starting.current).toBe(false);
});

test("a start that failed gives every button back: the next child pressed opens", async () => {
  server.failing = "grant wren";
  const hook = family();
  await act(() => hook.current.handOver(WREN));
  expect(hook.current.starting).toBeNull();
  expect(hook.current.error).not.toBe("");
  await act(() => hook.current.handOver(PIP));
  expect(studentSession()?.token).toBe("st_pip");
});

test("while one child's practice starts, every other child's button is disabled", () => {
  const child = (id: string, name: string) =>
    ({
      id,
      name,
      capabilities: { practiceHere: true },
      access: { canPractice: true },
    }) as FamilyChild;
  render(
    <>
      {[child(WREN, "Wren"), child(PIP, "Pip")].map((each) => (
        <ChildAction
          key={each.id}
          child={each}
          family="f"
          accountId={PARENT.accountId}
          starting={WREN}
          onPracticeHere={() => undefined}
        />
      ))}
    </>,
  );
  const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>("button", { name });
  expect(button("Practice with Wren").getAttribute("aria-busy")).toBe("true");
  expect(button("Practice with Pip").disabled).toBe(true);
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
  // They never stopped being themselves: there is nothing to tell.
  expect(shown).not.toHaveBeenCalled();
});
