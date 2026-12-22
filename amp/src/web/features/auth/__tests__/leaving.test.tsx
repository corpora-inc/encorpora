import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  type AnyRouter,
} from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keepSignUpIntent } from "../../../lib/program-choice";
import { authConfigOptions, queryClient } from "../../../lib/query";
import { VISIT_ANSWERS } from "../../../../learning/visit-start";
import { holdVisit } from "../../try/visit-store";
import { useAuthDraft } from "../draft";
import { SignInScreen } from "../SignInScreen";

/** No token: the email is confirmed with a code first. */
const signUp = vi.hoisted(() => ({ token: "t" as string | null }));
const session = { token: "t", accountId: "amp|new", name: "", email: "" };
vi.mock("../../../auth", async (original) => ({
  ...(await original<object>()),
  accessSession: async () => session,
  notifyAccountSessionChanged: () => tree.restart(),
}));
/** A session beginning starts the whole tree again (app/providers.tsx). */
const tree = vi.hoisted(() => ({ restart: () => {} }));
function Account({ router }: { router: AnyRouter }) {
  const [identity, setIdentity] = useState(0);
  tree.restart = () => setIdentity((version) => version + 1);
  return (
    <QueryClientProvider client={queryClient}>
      <Fragment key={identity}>
        <RouterProvider router={router} />
      </Fragment>
    </QueryClientProvider>
  );
}
vi.mock("../../home/destination", () => ({
  homeDestination: async () => "/start/keep",
}));
vi.mock("../../../account-client", () => ({
  accountClient: {
    $fetch: async () => ({ data: { token: "t" }, error: null }),
    signUp: {
      email: async () => ({
        data: { token: signUp.token, user: {} },
        error: null,
      }),
    },
  },
  passkeyAccountClient: async () => ({}),
  preloadPasskeys: () => {},
}));
vi.mock("../sign-in-methods", async (original) => ({
  ...(await original<object>()),
  lookUpSignInMethods: async () => [],
}));

beforeEach(() => {
  useAuthDraft.setState({ email: "", leaving: null });
  signUp.token = "t";
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({})),
  );
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false,
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  queryClient.setQueryData(authConfigOptions.queryKey, {
    mode: "accounts",
    passwords: true,
    providers: ["google"],
  } as never);
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  keepSignUpIntent(null);
  vi.unstubAllGlobals();
});

test("signed up, the screen keeps its face until the next screen is there", async () => {
  keepSignUpIntent({ entry: "pitch-try", free: true });
  let arrive = () => {};
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/sign-up",
        component: SignInScreen,
      }),
      createRoute({
        getParentRoute: () => root,
        path: "/start/keep",
        loader: () => new Promise<void>((resolve) => (arrive = resolve)),
        component: () => <h1>Who answered these?</h1>,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/sign-up"] }),
    defaultPendingMs: 100_000,
  });
  render(<Account router={router} />);
  await screen.findByRole("heading", { name: "Try AMP free" });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "new@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "correct horse battery" },
  });
  const face = () => ({
    title: screen.getByRole("heading").textContent,
    button: screen.getByRole("button", { name: "Create account" }).className,
    busy: screen
      .getByRole("button", { name: "Create account" })
      .getAttribute("aria-busy"),
    text: document.body.textContent,
  });
  const before = face();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await vi.waitFor(() =>
    expect(router.state.location.pathname).toBe("/start/keep"),
  );
  await act(async () => {});
  // The next screen still loads: this one is as it was, its button working.
  expect(face()).toEqual({ ...before, busy: "true" });
  await act(async () => arrive());
  await screen.findByRole("heading", { name: "Who answered these?" });
});

test("after a visit, sign-up asks at once and the code step asks alone", async () => {
  signUp.token = null;
  holdVisit({
    start: "3-5",
    nonce: `n.${Math.floor(Date.now() / 1000).toString(36)}`,
    entries: Array.from({ length: VISIT_ANSWERS }, () => ({
      problem: "p",
      digest: "d",
      record: '{"correct":true}',
      mac: "m",
    })),
    open: null,
  });
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/sign-up",
        component: SignInScreen,
      }),
      createRoute({
        getParentRoute: () => root,
        path: "/start/keep",
        loader: () => new Promise<void>(() => {}),
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/sign-up"] }),
    defaultPendingMs: 100_000,
  });
  render(<Account router={router} />);
  await screen.findByRole("heading", { name: "Keep your starting point" });
  const pitch = document.querySelector("[data-keep-signup]")!;
  // The result just said the list: what is left is the answers, that it is
  // free, and the other way.
  expect(pitch.querySelector("ul")).toBeNull();
  expect(pitch.textContent).toBe(
    "Free, no card neededOr join the AMP study: full AMP, free",
  );
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "new@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "correct horse battery" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByRole("form", { name: "Confirm your email" });
  screen.getByRole("heading", { name: "Keep your starting point" });
  expect(document.querySelector("[data-keep-signup]")).toBeNull();
  // Confirmed, the code step stays, busy, while the next screen loads.
  fireEvent.change(screen.getByLabelText("Code"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await vi.waitFor(() =>
    expect(router.state.location.pathname).toBe("/start/keep"),
  );
  await act(async () => {});
  screen.getByRole("form", { name: "Confirm your email" });
  expect(
    screen.getByRole("button", { name: "Continue" }).getAttribute("aria-busy"),
  ).toBe("true");
});

test("its own steps still follow the address", async () => {
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren(
      ["/sign-in", "/sign-in/$step", "/sign-up"].map((path) =>
        createRoute({
          getParentRoute: () => root,
          path,
          component: SignInScreen,
        }),
      ),
    ),
    history: createMemoryHistory({ initialEntries: ["/sign-in"] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Forgot password?" }),
  );
  await screen.findByRole("heading", { name: "Reset your password" });
  await act(() =>
    router.navigate({ to: "/sign-in/$step", params: { step: "two-factor" } }),
  );
  await screen.findByRole("heading", { name: "Enter your code" });
  await act(() => router.navigate({ to: "/sign-up" }));
  await screen.findByRole("heading", { name: "Create your account" });
});
