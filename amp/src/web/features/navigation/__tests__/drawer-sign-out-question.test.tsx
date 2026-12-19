import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";

/*
 * A learner's Sign out is the menu's alone, and it asks first (founder,
 * 2026-12-18): a student on a device is asked in the app's own overlay,
 * the safe choice first; nothing ends until they say Sign out. An adult's
 * Sign out is never asked. Only the router and the sign-out itself are
 * stood in.
 */
const signOut = vi.fn(() => Promise.resolve());
vi.mock("../../../auth", async (original) => ({
  ...(await original<object>()),
  signOut: () => signOut(),
}));

vi.mock("@tanstack/react-router", async (original) => {
  const actual = await original<typeof import("@tanstack/react-router")>();
  const location = () => ({
    pathname: "/overview",
    search: {},
    searchStr: "",
    href: "/overview",
    hash: "",
  });
  const state = () => ({
    location: location(),
    resolvedLocation: location(),
    matches: [],
  });
  return {
    ...actual,
    useLocation: (options?: { select?: (l: unknown) => unknown }) =>
      options?.select ? options.select(location()) : location(),
    useRouterState: (options?: { select?: (s: unknown) => unknown }) =>
      options?.select ? options.select(state()) : state(),
    useNavigate: () => () => Promise.resolve(),
    useRouter: () => ({
      preloadRoute: () => Promise.resolve(),
      subscribe: () => () => {},
      history: { location: location() },
    }),
    Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
  };
});

const { queryClient, meOptions, sessionOptions } =
  await import("../../../lib/query");
const { DrawerFooter } = await import("../DrawerContents");

const LEARNER = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }) as unknown as MediaQueryList,
  );
  // Nothing reaches a server: every read is answered from the cache.
  vi.stubGlobal("fetch", () => new Promise<never>(() => {}));
  signOut.mockClear();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

async function footer(
  session: { accountId: string; token: string },
  me: object,
) {
  queryClient.setQueryData(sessionOptions.queryKey, session);
  queryClient.setQueryData(meOptions(session).queryKey, me as never);
  render(
    <QueryClientProvider client={queryClient}>
      <DrawerFooter close={() => {}} />
    </QueryClientProvider>,
  );
  return within(await screen.findByRole("region", { name: "Current account" }));
}

const student = { accountId: "school:student", token: "st_fixture" };
const studentMe = {
  signedIn: true,
  consent: { status: "none", method: null },
  account: { id: student.accountId, kind: "student", email: null },
  learners: [{ id: LEARNER, name: "Angelo Sawayn", birthYear: 2015 }],
  family: { learners: [] },
  staffOf: [],
} as unknown as SignedInMe;

test("a student's Sign out asks first, the safe choice first", async () => {
  const account = await footer(student, studentMe);
  fireEvent.click(
    account.getByRole("button", { name: "Sign out Angelo Sawayn" }),
  );
  const question = await screen.findByRole("dialog", { name: "Sign out?" });
  expect(signOut).not.toHaveBeenCalled();
  const choices = within(question)
    .getAllByRole("button")
    .map((button) => button.textContent)
    .filter((text) => text === "Cancel" || text === "Sign out");
  expect(choices).toEqual(["Cancel", "Sign out"]);

  // The safe choice: nothing ends, the question goes.
  fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog", { name: "Sign out?" })).toBeNull();
  expect(signOut).not.toHaveBeenCalled();

  // Asked again, and this time yes.
  fireEvent.click(
    account.getByRole("button", { name: "Sign out Angelo Sawayn" }),
  );
  const again = await screen.findByRole("dialog", { name: "Sign out?" });
  await act(async () => {
    fireEvent.click(within(again).getByRole("button", { name: "Sign out" }));
    await Promise.resolve();
  });
  await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
});

test("an adult's Sign out is never asked", async () => {
  const parent = { accountId: "amp|parent", token: "t" };
  const account = await footer(parent, {
    signedIn: true,
    consent: { status: "none", method: null },
    account: {
      id: parent.accountId,
      email: "ana@example.test",
      emailVerified: true,
      displayName: "Ana Parent",
    },
    learners: [],
    family: { learners: [] },
    staffOf: [],
  });
  await act(async () => {
    fireEvent.click(account.getByRole("button", { name: "Sign out" }));
    await Promise.resolve();
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
});
