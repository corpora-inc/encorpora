import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { onSessionChanged, signOut, type AuthSession } from "../../../../auth";
import { endHandOver } from "../../../../lib/hand-over";
import { changeSession } from "../../../../lib/session-generation";
import {
  carryFamilyPractice,
  familyPracticeState,
  leaveHandOver,
  restoreFamilyPractice,
  takeDeviceBack,
} from "../../../../lib/family-practice-history";
import {
  meOptions,
  queryClient,
  retireSession,
  sessionOptions,
} from "../../../../lib/query";
import {
  handedStudentDevice,
  studentSession,
} from "../../../../lib/student-device";
import { takeBackToPay } from "../../../pay/take-back";
import { useHandOver } from "../../classes/today/use-hand-over";
import { applyDeferredIdentity, deferredIdentity } from "../deferred-identity";

/**
 * A grown-up does something else once the device is the child's and practice
 * is still loading. The real hand-over, sign-out, history and request code;
 * only the server and the router's navigation are not.
 */
const FAMILY = "/family/99999999-9999-4999-8999-999999999999";
const WREN = "11111111-1111-4111-8111-111111111111";
const PIP = "22222222-2222-4222-8222-222222222222";
const OWN = "33333333-3333-4333-8333-333333333333";
const PARENT = { accountId: "amp|parent", token: "parent" };
const fake = vi.hoisted(() => ({
  /** Practice's own load: the navigation settles when it does. */
  practice: null as null | Promise<void>,
  /** The state the hand-over's own navigation carries. */
  arrival: {} as object,
  signOut: vi.fn(async () => ({}) as { error?: { message: string } }),
  signedIn: true,
  /** The adult's session, its body still on the way. */
  sessionBody: null as null | Promise<void>,
  grants: 0,
}));
vi.mock("../../../../account-client", () => ({
  accountClient: {
    signOut: fake.signOut,
    getSession: async () => {
      await fake.sessionBody;
      return {
        data: fake.signedIn
          ? { session: { token: "parent" }, user: { id: "parent" } }
          : null,
      };
    },
  },
}));
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  useLocation: () => ({ href: FAMILY }),
  useNavigate:
    () => async (to: { params: { _splat: string }; state?: object }) => {
      window.history.replaceState({}, "", `/${to.params._splat}`);
      fake.arrival = to.state ?? {};
      await fake.practice;
    },
}));
vi.mock("../../../live/RaiseHandSlot", () => ({
  preloadStudentHand: async () => undefined,
}));
vi.mock("../../../practice/look-ahead", async (actual) => ({
  ...(await actual<typeof import("../../../practice/look-ahead")>()),
  lookFirst: async () => undefined,
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++)
      await new Promise((resolve) => setTimeout(resolve, 5));
  });
/** Who the tab has been, in order, as app/providers.tsx hears it. */
let shown: (string | undefined)[] = [];
let stop: (() => void) | undefined;
let back: ReturnType<typeof vi.fn>;
let practiceLoaded!: () => void;

beforeEach(() => {
  queryClient.clear();
  queryClient.setQueryData(sessionOptions.queryKey, PARENT);
  for (const id of [WREN, PIP])
    queryClient.setQueryData(
      meOptions({ accountId: `school:${id}`, token: "" }).queryKey,
      { signedIn: true, learners: [{ id }] } as never,
    );
  changeSession(undefined, PARENT.token);
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState({}, "", FAMILY);
  Object.assign(fake, { signedIn: true, sessionBody: null, grants: 0 });
  fake.practice = new Promise((resolve) => (practiceLoaded = resolve));
  fake.signOut.mockReset().mockImplementation(async () => {
    fake.signedIn = false;
    return {};
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const path = String(url);
      if (path.includes("/practice-here")) {
        fake.grants++;
        const wren = path.includes(WREN);
        return json({
          accountId: `school:${wren ? WREN : PIP}`,
          token: `st_${wren ? "wren" : "pip"}${fake.grants}`,
          mode: "shared",
          expiresAt: "2030-01-01T00:00:00.000Z",
        });
      }
      if (path.includes("/api/v1/me")) return json({ signedIn: false });
      if (path.includes("config"))
        return json({ mode: "accounts", passwords: true, providers: [] });
      return json({}, 503);
    }),
  );
  for (const kind of ["warn", "error", "info"] as const)
    vi.spyOn(console, kind).mockImplementation(() => undefined);
  back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
  shown = [];
  // What the session's one owner does with a change.
  stop = onSessionChanged((session: AuthSession | null) => {
    shown.push(session?.token);
    retireSession(queryClient.getQueryData(sessionOptions.queryKey), session);
    queryClient.setQueryData(sessionOptions.queryKey, session);
  }) as () => void;
});
afterEach(() => {
  endHandOver();
  stop?.();
  practiceLoaded();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Wren's Practice pressed: stored, and practice is loading. */
async function wrenOpening() {
  const hook = renderHook(() => useHandOver(PARENT)).result;
  let pressed!: Promise<void>;
  // On a skill: nothing held to let go of first.
  act(() => void (pressed = hook.current.handOver(WREN, { skill: "x" })));
  await vi.waitFor(() => expect(studentSession()?.token).toBe("st_wren1"));
  await settle();
  expect(deferredIdentity()?.token).toBe("st_wren1");
  return { hook, pressed };
}
let visits = 0;
const visit = (pathname: string, state: object = {}) => ({
  href: pathname,
  pathname,
  state: { ...state, key: ++visits },
});
const load = (location: ReturnType<typeof visit>) => {
  window.history.replaceState({}, "", location.pathname);
  return restoreFamilyPractice(location, { onView: true });
};
const goTo = (pathname: string, state: object = {}) =>
  load(visit(pathname, state));
const nobodyButTheParent = () => {
  expect(studentSession()).toBeNull();
  expect(handedStudentDevice()).toBe(false);
  expect(deferredIdentity()).toBeNull();
};
const forward = () =>
  goTo(
    `/practice/${WREN}`,
    familyPracticeState({ learnerId: WREN, returnTo: FAMILY }),
  );

/** Wren's Play pressed: stored, and the games are loading, their own load
 * past the check that asks whose device this is. */
const GAMES = `/learners/${WREN}/arcade`;
async function wrenPlaying() {
  const hook = renderHook(() => useHandOver(PARENT)).result;
  let pressed!: Promise<void>;
  act(
    () =>
      void (pressed = hook.current.handOver(
        WREN,
        { skill: "x" },
        undefined,
        "games",
      )),
  );
  await vi.waitFor(() => expect(studentSession()?.token).toBe("st_wren1"));
  await settle();
  expect(window.location.pathname).toBe(GAMES);
  await load(visit(GAMES, carryFamilyPractice(GAMES, fake.arrival, undefined)));
  // Still on its way: the child's, and nobody has seen them yet.
  expect(deferredIdentity()?.token).toBe("st_wren1");
  expect(studentSession()?.token).toBe("st_wren1");
  expect(shown).toEqual([]);
  return { hook, pressed };
}

test("Play opens the child's games as the child; Back to family is the parent again", async () => {
  await wrenPlaying();
  applyDeferredIdentity();
  expect(shown).toEqual(["st_wren1"]);
  // A game, and practice from the games, are still the child's.
  await goTo(`${GAMES}/hopcrown`);
  await goTo(`/practice/${WREN}`);
  await goTo(GAMES);
  expect(studentSession()?.token).toBe("st_wren1");
  await goTo(FAMILY);
  nobodyButTheParent();
  expect(shown).toEqual(["st_wren1", "parent"]);
  expect(fake.grants).toBe(1);
});

test("Sign out from the games is the child's: the parent still signed in", async () => {
  await wrenPlaying();
  applyDeferredIdentity();
  await signOut();
  await settle();
  expect(fake.signOut).not.toHaveBeenCalled();
  expect(studentSession()).toBeNull();
  expect(shown).toEqual(["st_wren1", "parent"]);
});

test("Sign out while the child's games load signs the grown-up out", async () => {
  const { pressed } = await wrenPlaying();
  await signOut();
  expect(fake.signOut).toHaveBeenCalledOnce();
  expect(back).toHaveBeenCalledOnce();
  nobodyButTheParent();
  practiceLoaded();
  await act(() => pressed);
  await settle();
  nobodyButTheParent();
  expect(new Set(shown)).toEqual(new Set([undefined]));
});

for (const [name, to] of [
  ["Settings", `${FAMILY}/settings`],
  ["the family's Games page", `${FAMILY}/rewards`],
  ["the grown-up's own practice", `/practice/${OWN}`],
  ["another child's games", `/learners/${PIP}/arcade`],
] as const)
  test(`${name} opened while the child's games load: the grown-up's, throughout`, async () => {
    const { pressed } = await wrenPlaying();
    await goTo(to);
    nobodyButTheParent();
    practiceLoaded();
    await act(() => pressed);
    await settle();
    nobodyButTheParent();
    expect(shown).toEqual([]);
    expect(queryClient.getQueryData(sessionOptions.queryKey)).toEqual(PARENT);
  });

test("the games' address without the hand-over's own mark ends it: it is not this arrival", async () => {
  await wrenOpening();
  leaveHandOver(visit(GAMES));
  nobodyButTheParent();
});

test("Sign out while the child's practice loads signs the grown-up out", async () => {
  const { pressed } = await wrenOpening();
  await signOut();
  expect(fake.signOut).toHaveBeenCalledOnce();
  nobodyButTheParent();
  // Practice, still loading at its own address, never arrives as the adult.
  expect(back).toHaveBeenCalledOnce();
  practiceLoaded();
  await act(() => pressed);
  await settle();
  nobodyButTheParent();
  // Heard in this tab and on its own channel; never the child.
  expect(new Set(shown)).toEqual(new Set([undefined]));
});

test("that sign-out fails: the grown-up is still themselves, and can try again", async () => {
  fake.signOut.mockResolvedValueOnce({ error: { message: "offline" } });
  const { pressed } = await wrenOpening();
  await expect(signOut()).rejects.toThrow("offline");
  nobodyButTheParent();
  expect(back).toHaveBeenCalledOnce();
  practiceLoaded();
  await act(() => pressed);
  expect(shown).toEqual([]);
  await signOut();
  expect(fake.signOut).toHaveBeenCalledTimes(2);
  expect(back).toHaveBeenCalledOnce();
});

test("Sign out once practice is up is the child's: back to the family, the parent still signed in", async () => {
  await wrenOpening();
  // The router mounts practice; its navigation has yet to settle.
  applyDeferredIdentity();
  expect(shown).toEqual(["st_wren1"]);
  await signOut();
  await settle();
  expect(fake.signOut).not.toHaveBeenCalled();
  expect(back).not.toHaveBeenCalled();
  expect(studentSession()).toBeNull();
  expect(shown).toEqual(["st_wren1", "parent"]);
});

test("the grown-up's own practice while the child's loads is the grown-up's", async () => {
  const { pressed } = await wrenOpening();
  await goTo(`/practice/${OWN}`);
  nobodyButTheParent();
  practiceLoaded();
  await act(() => pressed);
  await settle();
  nobodyButTheParent();
  expect(shown).toEqual([]);
  expect(queryClient.getQueryData(sessionOptions.queryKey)).toEqual(PARENT);
});

test("that practice is a link in the app, pressed over the child's entry in history: the child isn't carried to it", async () => {
  await wrenOpening();
  const wren = familyPracticeState({ learnerId: WREN, returnTo: FAMILY });
  // Nor to a lesson the grown-up opens; the child's own practice keeps them.
  expect(carryFamilyPractice(`/practice/${OWN}`, {}, wren)).toEqual({});
  expect(carryFamilyPractice("/lessons/x", {}, wren)).toEqual({});
  expect(carryFamilyPractice(`/practice/${WREN}/skills/x`, {}, wren)).toEqual(
    wren,
  );
  applyDeferredIdentity();
  expect(carryFamilyPractice("/lessons/x", {}, wren)).toEqual(wren);
  expect(carryFamilyPractice(`/practice/${OWN}`, {}, wren)).toEqual({});
});

test("Back to the family's very entry, before practice's load asked anything of it", async () => {
  // The page's own first load of the family: Back returns to this entry.
  const family = visit(FAMILY);
  await load(family);
  const { pressed } = await wrenOpening();
  await load(family);
  nobodyButTheParent();
  practiceLoaded();
  await act(() => pressed);
  expect(shown).toEqual([]);
});

test("a navigation ends the hand-over before anything reads whose device it is", async () => {
  await wrenOpening();
  leaveHandOver(visit(`${FAMILY}/settings`));
  nobodyButTheParent();
});

test("the load that hands the device over, run again, goes on with it", async () => {
  const practice = visit(
    `/practice/${WREN}`,
    familyPracticeState({ learnerId: WREN, returnTo: FAMILY }),
  );
  await load(practice);
  leaveHandOver(practice);
  await load(practice);
  expect(fake.grants).toBe(1);
  expect(deferredIdentity()?.token).toBe("st_wren1");
  expect(studentSession()?.token).toBe("st_wren1");
});

test("Forward left before the next screen's load got far, then Forward again: handed over again", async () => {
  const practice = visit(
    `/practice/${WREN}`,
    familyPracticeState({ learnerId: WREN, returnTo: FAMILY }),
  );
  await load(practice);
  leaveHandOver(visit(FAMILY));
  nobodyButTheParent();
  await load(practice);
  expect(studentSession()?.token).toBe("st_wren2");
  expect(deferredIdentity()?.token).toBe("st_wren2");
});

test("Back while the child's practice loads: the parent never stopped being themselves", async () => {
  const { pressed } = await wrenOpening();
  await goTo(FAMILY);
  nobodyButTheParent();
  practiceLoaded();
  await act(() => pressed);
  expect(shown).toEqual([]);
});

test("practice's own load, still on its way to the hand-over check when it was left, never hands over again", async () => {
  await wrenOpening();
  // Its load waits on the child's account; the parent goes elsewhere, and
  // the router lets go of it. What it was waiting for then arrives.
  const left = new AbortController();
  left.abort();
  await goTo(`/practice/${OWN}`);
  const late = restoreFamilyPractice(
    {
      href: `/practice/${WREN}`,
      pathname: `/practice/${WREN}`,
      state: {
        ...familyPracticeState({ learnerId: WREN, returnTo: FAMILY }),
        key: "left",
      },
    },
    { onView: true, signal: left.signal },
  );
  await expect(late).rejects.toMatchObject({ name: "AbortError" });
  expect(fake.grants).toBe(1);
  nobodyButTheParent();
  expect(shown).toEqual([]);
});

test("another tab's change shows the child before practice does: their way back is still to the family", async () => {
  await wrenOpening();
  window.dispatchEvent(new CustomEvent("amp-account-session-changed"));
  await vi.waitFor(() => expect(shown).toEqual(["st_wren1"]));
  await signOut();
  await settle();
  expect(fake.signOut).not.toHaveBeenCalled();
  expect(studentSession()).toBeNull();
  expect(shown.at(-1)).toBe("parent");
});

test("Forward to a child's practice: the family's screen is never the child's; practice is", async () => {
  await forward();
  // Practice's own load reads the child; the screen on view is the parent's.
  expect(studentSession()?.token).toBe("st_wren1");
  expect(deferredIdentity()?.token).toBe("st_wren1");
  expect(shown.filter((token) => token !== "parent")).toEqual([]);
  applyDeferredIdentity();
  expect(shown.at(-1)).toBe("st_wren1");
  // Practice is up: nothing is on its way, and the next hand-over can begin.
  await goTo(FAMILY);
  expect(shown.at(-1)).toBe("parent");
  nobodyButTheParent();
  practiceLoaded();
  const hook = renderHook(() => useHandOver(PARENT)).result;
  await act(() => hook.current.handOver(PIP, { skill: "x" }));
  expect(studentSession()?.token).toBe("st_pip2");
});

for (const left of [FAMILY, `/practice/${OWN}`])
  test(`Forward left for ${left === FAMILY ? "the family" : "the adult's own practice"} while it loads: the parent throughout`, async () => {
    await forward();
    await goTo(left);
    nobodyButTheParent();
    applyDeferredIdentity();
    expect(shown.filter((token) => token !== "parent")).toEqual([]);
  });

test("from the child's practice, two Back to the grown-up's own: it is the grown-up's", async () => {
  await wrenOpening();
  applyDeferredIdentity();
  // Their own address, and a lesson that names nobody, stay the child's.
  await goTo(`/practice/${WREN}/skills/y`);
  await goTo("/lessons/x");
  expect(studentSession()?.token).toBe("st_wren1");
  await goTo(`/practice/${OWN}`);
  nobodyButTheParent();
  expect(shown).toEqual(["st_wren1", "parent"]);
  expect(fake.grants).toBe(1);
});

test("that way back left for the child's practice before the session answers: the late answer never shows the parent over it", async () => {
  await wrenOpening();
  applyDeferredIdentity();
  let answer!: () => void;
  fake.sessionBody = new Promise((resolve) => (answer = resolve));
  const own = goTo(`/practice/${OWN}`).then(
    () => "opened",
    (error: Error) => error.name,
  );
  await settle();
  // Forward asks for itself, is answered, and practice is the child's.
  fake.sessionBody = null;
  await forward();
  applyDeferredIdentity();
  const before = [...shown];
  expect(before.at(-1)).toBe("st_wren2");
  answer();
  expect(await own).toBe("AbortError");
  await settle();
  expect(shown).toEqual(before);
  expect(studentSession()?.token).toBe("st_wren2");
  expect(queryClient.getQueryData(sessionOptions.queryKey)?.token).toBe(
    "st_wren2",
  );
});

/** "Continue with AMP" where the free problems end, the parent's session
 * slow to answer. */
async function takingBack() {
  await wrenOpening();
  // The child's practice, then the pause: what Back leaves and returns to.
  applyDeferredIdentity();
  await goTo(`/practice/${WREN}/skills/y`);
  let answer!: () => void;
  fake.sessionBody = new Promise((resolve) => (answer = resolve));
  const went = vi.fn(async (to: string) => {
    await goTo(to);
  });
  const paid = takeBackToPay(
    { childPage: `${FAMILY}/kids/${WREN}`, takeBack: takeDeviceBack },
    WREN,
    went,
  );
  await settle();
  return { answer, went, paid };
}

test("Continue with AMP left for the child's practice before the session answers: the late answer never shows the parent over it", async () => {
  const { answer, went, paid } = await takingBack();
  fake.sessionBody = null;
  await forward();
  applyDeferredIdentity();
  const before = [...shown];
  expect(before.at(-1)).toBe("st_wren2");
  answer();
  expect(await paid).toBeUndefined();
  await settle();
  expect(went).not.toHaveBeenCalled();
  expect(shown).toEqual(before);
  expect(studentSession()?.token).toBe("st_wren2");
  expect(queryClient.getQueryData(sessionOptions.queryKey)?.token).toBe(
    "st_wren2",
  );
});

test("Continue with AMP, nobody going anywhere: the parent, on the way to paying", async () => {
  const { answer, went, paid } = await takingBack();
  // The screen on view loading again is no other navigation.
  answer();
  expect(await paid).toMatchObject({ token: "parent" });
  expect(went).toHaveBeenCalledOnce();
  nobodyButTheParent();
  expect(shown.at(-1)).toBe("parent");
});

test("Sign out while Forward's practice loads signs the grown-up out", async () => {
  await forward();
  await signOut();
  expect(fake.signOut).toHaveBeenCalledOnce();
  expect(back).toHaveBeenCalledOnce();
  nobodyButTheParent();
  applyDeferredIdentity();
  await settle();
  expect(shown.at(-1)).toBeUndefined();
  expect(shown).not.toContain("st_wren1");
});

test("a child's Practice pressed while Forward's loads begins nothing", async () => {
  await forward();
  const hook = renderHook(() => useHandOver(PARENT)).result;
  await act(() => hook.current.handOver(PIP));
  expect(fake.grants).toBe(1);
  expect(studentSession()?.token).toBe("st_wren1");
});

test("a child's practice as the page's first screen: theirs at once, no screen to protect", async () => {
  await restoreFamilyPractice({
    href: `/practice/${WREN}`,
    pathname: `/practice/${WREN}`,
    state: {
      ...familyPracticeState({ learnerId: WREN, returnTo: FAMILY }),
      key: ++visits,
    },
  });
  expect(deferredIdentity()).toBeNull();
  expect(shown.at(-1)).toBe("st_wren1");
});
