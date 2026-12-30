import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import type { AuthSession } from "../../../auth";
import { queryClient, sessionOptions } from "../../../lib/query";
import { ResearchPanel } from "../../privacy/ResearchPanel";
import {
  SHOWN_MS,
  SHOWN_SHARE,
  StudyPlaceCard,
  placeDay,
} from "../StudyPlaceCard";

/* The place rule's two banners (docs/research-join.md, "Keeping a place"):
   held after the notice, lapsed with the one button that takes the place
   back, on an adult's home and in Account, Privacy. */
const server = vi.hoisted(() => ({
  calls: [] as string[],
  student: false,
  answer: {} as unknown,
}));
vi.mock("../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../lib/api")>()),
  request: vi.fn(async (path: string) => {
    server.calls.push(path);
    return server.answer;
  }),
}));
vi.mock("../../../lib/query", async (actual) => ({
  ...(await actual<typeof import("../../../lib/query")>()),
  refreshMe: vi.fn(async () => {
    server.calls.push("refresh /me");
  }),
}));
vi.mock("../../../lib/student-device", async (actual) => ({
  ...(await actual<typeof import("../../../lib/student-device")>()),
  isStudentDevice: () => server.student,
}));
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

type Research = NonNullable<SignedInMe["research"]>;
const research = (over: Partial<Research> = {}): Research => ({
  study: "rr3",
  sharing: true,
  since: "2026-12-13T15:00:00Z",
  stoppedAt: null,
  access: true,
  ...over,
});
const me = (value?: Research) =>
  ({ signedIn: true, research: value }) as SignedInMe;
const wrap = (node: React.ReactNode) => {
  const session: AuthSession = { accountId: "amp|parent", token: "t" };
  queryClient.setQueryData(sessionOptions.queryKey, session);
  render(
    <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>,
  );
};
const card = () => document.querySelector("[data-study-place]");
const held = research({ place: { held: "2027-01-28" } });
const lapsed = research({ access: false, place: { lapsed: "2027-01-29" } });
const joined = {
  study: "rr3",
  sharing: true,
  since: "2026-12-13T15:00:00Z",
  stoppedAt: null,
  access: true,
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  server.calls = [];
  server.student = false;
  server.answer = {};
});

test("a calendar day reads the same in any zone", () => {
  expect(placeDay("2027-01-28")).toBe("January 28");
  expect(placeDay("2027-03-01")).toBe("March 1");
});

test("no card without a word from the rule, after sharing stopped, or on a student's device", () => {
  for (const [value, student] of [
    [me(), false],
    [me(research()), false],
    [me(research({ sharing: false, place: { lapsed: "2027-01-29" } })), false],
    [me(held), true],
    [me(lapsed), true],
  ] as const) {
    server.student = student;
    wrap(<StudyPlaceCard me={value} />);
    expect(card()).toBeNull();
    cleanup();
  }
});

test("after the notice: held until the day, and what keeps it; nothing to press", () => {
  wrap(<StudyPlaceCard me={me(held)} />);
  expect(card()?.getAttribute("data-study-place")).toBe("held");
  expect(screen.getByRole("heading").textContent).toBe(
    "Your study place is held until January 28.",
  );
  expect(card()?.textContent).toBe(
    "Your study place is held until January 28.One answered problem keeps it.",
  );
  expect(screen.queryByRole("button")).toBeNull();
});

const unseen = research({ place: { held: "2027-01-28", unseen: true } });
const visibility = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
};
/** The browser's word on how much of an element is inside the window. */
const watched = new Map<Element, (share: number) => void>();
class Observer {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    watched.set(target, (share) =>
      this.callback(
        [
          {
            target,
            isIntersecting: share > 0,
            intersectionRatio: share,
          } as IntersectionObserverEntry,
        ],
        this as unknown as IntersectionObserver,
      ),
    );
  }
  disconnect() {
    watched.clear();
  }
}
const inView = (selector: string, share: number) => {
  const see = watched.get(document.querySelector(selector)!);
  if (!see) throw new Error(`${selector} is not watched`);
  see(share);
};
const SHOWN = ["/research/place/shown", "refresh /me"];
/** What the page says is on top at a point: what covers the words (an
 * overlay's scrim), or else the watched element's first child, as when
 * nothing is over it. `false`: a browser that cannot say. */
const page = {
  cover: null as Element | null,
  /** Which part of the window the cover is over: all of it, unless given. */
  over: (_x: number, _y: number): boolean => true,
  looks: true,
};
/** With the browser's own observer, clock, layout and hit test stood in
 * for: every element is a 300 by 100 box inside the window. */
async function watching(run: () => Promise<void>) {
  vi.stubGlobal("IntersectionObserver", Observer);
  const box = vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(10, 10, 300, 100));
  const had = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    get: () =>
      page.looks
        ? (x: number, y: number) => {
            const [target] = [...watched.keys()];
            return (
              (page.over(x, y) ? page.cover : null) ??
              target?.firstElementChild ??
              target ??
              null
            );
          }
        : undefined,
  });
  vi.useFakeTimers();
  try {
    await run();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    box.mockRestore();
    if (had) Object.defineProperty(document, "elementFromPoint", had);
    else
      delete (document as unknown as Record<string, unknown>).elementFromPoint;
    page.cover = null;
    page.over = () => true;
    page.looks = true;
    watched.clear();
    visibility("visible");
  }
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

test("a notice no screen has shown counts as shown only once the card itself is in view, most of it, for a moment; once", () =>
  watching(async () => {
    server.answer = joined;
    wrap(<StudyPlaceCard me={me(unseen)} />);
    expect(screen.getByRole("heading").textContent).toBe(
      "Your study place is held until January 28.",
    );
    // Drawn on the page, below what the window shows (a class's Today).
    await pass(60_000);
    expect(server.calls).toEqual([]);
    // A sliver of it at the bottom edge.
    inView("[data-study-place]", 0.3);
    await pass(60_000);
    expect(server.calls).toEqual([]);
    // Scrolled past: in view, and gone before the moment is up.
    inView("[data-study-place]", 0.9);
    await pass(SHOWN_MS - 100);
    inView("[data-study-place]", 0);
    await pass(60_000);
    expect(server.calls).toEqual([]);
    // Read: most of it, held.
    inView("[data-study-place]", SHOWN_SHARE);
    await pass(SHOWN_MS - 1);
    expect(server.calls).toEqual([]);
    await pass(1);
    expect(server.calls).toEqual(SHOWN);
    // Once: scrolling away and back says nothing more.
    inView("[data-study-place]", 0);
    inView("[data-study-place]", 1);
    await pass(60_000);
    expect(server.calls).toEqual(SHOWN);
  }));

test("a card under an overlay has not been shown: nothing may cover it at the start of its moment or at its end", () =>
  watching(async () => {
    server.answer = joined;
    wrap(<StudyPlaceCard me={me(unseen)} />);
    // The pay overlay is open over the home: its scrim is on top wherever
    // the card is, and the card is all inside the window.
    const scrim = document.body.appendChild(document.createElement("div"));
    page.cover = scrim;
    inView("[data-study-place]", 1);
    await pass(60_000);
    expect(server.calls).toEqual([]);
    // The overlay closes; one opens again before the moment is up.
    page.cover = null;
    await pass(SHOWN_MS);
    await pass(SHOWN_MS - 100);
    page.cover = scrim;
    await pass(60_000);
    expect(server.calls).toEqual([]);
    // Closed, and the card left alone for a whole moment: shown. Nothing
    // says when an overlay closes, so the card is looked at again within
    // a moment, and its own moment runs from there.
    page.cover = null;
    await pass(2 * SHOWN_MS);
    expect(server.calls).toEqual(SHOWN);
    scrim.remove();
  }));

test("a bar over a strip of the card does not hide it; a sheet over its middle does", () =>
  watching(async () => {
    server.answer = joined;
    wrap(<StudyPlaceCard me={me(unseen)} />);
    const bar = document.body.appendChild(document.createElement("div"));
    page.cover = bar;
    // The card's box is 10 to 110 down the window. A sheet over everything
    // below 50 covers its middle.
    page.over = (_x, y) => y >= 50;
    inView("[data-study-place]", 1);
    await pass(60_000);
    expect(server.calls).toEqual([]);
    // A bar fixed to the bottom, over the card's last third: most of the
    // card, and its middle, can be read.
    page.over = (_x, y) => y >= 80;
    await pass(2 * SHOWN_MS);
    expect(server.calls).toEqual(SHOWN);
    bar.remove();
  }));

test("a page taken out of reach behind a dialog, or a browser that cannot say what is on top, never counts the card as shown", () =>
  watching(async () => {
    server.answer = joined;
    wrap(
      <div aria-hidden="true">
        <StudyPlaceCard me={me(unseen)} />
      </div>,
    );
    inView("[data-study-place]", 1);
    await pass(60_000);
    expect(server.calls).toEqual([]);
    cleanup();
    watched.clear();
    page.looks = false;
    wrap(<StudyPlaceCard me={me(unseen)} />);
    inView("[data-study-place]", 1);
    await pass(60_000);
    expect(server.calls).toEqual([]);
  }));

test("a card shown before, lapsed, or on a student's device watches nothing and says nothing", () =>
  watching(async () => {
    server.answer = joined;
    for (const [value, student] of [
      [me(held), false],
      [me(lapsed), false],
      [me(unseen), true],
    ] as const) {
      server.student = student;
      wrap(<StudyPlaceCard me={value} />);
      await pass(60_000);
      expect(watched.size).toBe(0);
      expect(server.calls).toEqual([]);
      cleanup();
    }
  }));

test("a card in view in a tab nobody is looking at has not been shown: its moment starts when the tab is looked at", () =>
  watching(async () => {
    server.answer = joined;
    visibility("hidden");
    wrap(<StudyPlaceCard me={me(unseen)} />);
    inView("[data-study-place]", 1);
    await pass(60_000);
    expect(server.calls).toEqual([]);
    visibility("visible");
    await pass(SHOWN_MS - 1);
    // Looked away again before the moment is up.
    visibility("hidden");
    await pass(60_000);
    expect(server.calls).toEqual([]);
    visibility("visible");
    await pass(SHOWN_MS);
    expect(server.calls).toEqual(SHOWN);
  }));

test("a failure to say so is tried again the next time the card comes into view", () =>
  watching(async () => {
    const { request } = await import("../../../lib/api");
    vi.mocked(request).mockRejectedValueOnce(new Error("offline"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    server.answer = joined;
    wrap(<StudyPlaceCard me={me(unseen)} />);
    inView("[data-study-place]", 1);
    await pass(SHOWN_MS);
    expect(server.calls).toEqual([]);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
    inView("[data-study-place]", 0);
    inView("[data-study-place]", 1);
    await pass(SHOWN_MS);
    expect(server.calls).toEqual(SHOWN);
  }));

test("a browser that cannot say what is in view never counts the card as shown", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  try {
    server.answer = joined;
    wrap(<StudyPlaceCard me={me(unseen)} />);
    await new Promise((done) => setTimeout(done, 20));
    expect(server.calls).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("Account, Privacy shows the same notice, and its line in view says so too", () =>
  watching(async () => {
    server.answer = joined;
    wrap(<ResearchPanel research={unseen} />);
    expect(document.body.textContent).toContain(
      "Your study place is held until January 28.",
    );
    await pass(60_000);
    expect(server.calls).toEqual([]);
    inView("[data-research-place]", 1);
    await pass(SHOWN_MS);
    expect(server.calls).toEqual(SHOWN);
  }));

test("after a lapse: the day, that a lapse deletes nothing, and one button that takes the place back", async () => {
  server.answer = joined;
  wrap(<StudyPlaceCard me={me(lapsed)} />);
  expect(card()?.getAttribute("data-study-place")).toBe("lapsed");
  expect(screen.getByRole("heading").textContent).toBe(
    "Your study place lapsed on January 29.",
  );
  expect(card()?.querySelector("p")?.textContent).toBe(
    "A lapse deletes nothing.",
  );
  const button = screen.getByRole("button", { name: "Take your place back" });
  expect(screen.getAllByRole("button")).toHaveLength(1);
  fireEvent.click(button);
  // One request, then `/me` again: the card that asked goes with it.
  await waitFor(() =>
    expect(server.calls).toEqual(["/research/place/restore", "refresh /me"]),
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

test("with every place taken the card says what the study page says, and offers nothing more", async () => {
  server.answer = { study: "rr3", full: true, places: 1000 };
  wrap(<StudyPlaceCard me={me(lapsed)} />);
  fireEvent.click(screen.getByRole("button", { name: "Take your place back" }));
  await waitFor(() =>
    expect(card()?.getAttribute("data-study-place")).toBe("full"),
  );
  expect(screen.getByRole("heading").textContent).toBe(
    "All 1,000 places are taken.",
  );
  expect(card()?.querySelector("p")?.textContent).toBe(
    "We’ll write when a place opens.",
  );
  expect(screen.queryByRole("button")).toBeNull();
  // Nothing about the account changed: `/me` is not read again.
  expect(server.calls).toEqual(["/research/place/restore"]);
});

test("Account, Privacy says the same: held, or lapsed with the button; a lapse is not a stop", async () => {
  wrap(<ResearchPanel research={held} />);
  const line = () =>
    document.querySelector("[data-research-place]")?.textContent;
  expect(line()).toBe(
    "Your study place is held until January 28. One answered problem keeps it.",
  );
  expect(document.querySelector("[data-research-restore]")).toBeNull();
  cleanup();

  server.answer = joined;
  wrap(<ResearchPanel research={lapsed} />);
  expect(line()).toBe(
    "Your study place lapsed on January 29. A lapse deletes nothing.",
  );
  // Still sharing: the panel says so, and Stop sharing is still there.
  expect(document.querySelector("[data-research-state]")?.textContent).toMatch(
    /^You share practice records with the AMP study/,
  );
  expect(document.querySelector("[data-research-stop]")).not.toBeNull();
  expect(document.querySelector("[data-research-rejoin]")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Take your place back" }));
  await waitFor(() =>
    expect(server.calls).toEqual(["/research/place/restore", "refresh /me"]),
  );
  cleanup();

  // No word from the rule: the panel is as it was.
  wrap(<ResearchPanel research={research()} />);
  expect(line()).toBeUndefined();
});
