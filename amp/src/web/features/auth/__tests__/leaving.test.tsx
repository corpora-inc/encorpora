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
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keepSignUpIntent } from "../../../lib/program-choice";
import { authConfigOptions, queryClient } from "../../../lib/query";
import { SignInScreen } from "../SignInScreen";

const session = { token: "t", accountId: "amp|new", name: "", email: "" };
vi.mock("../../../auth", async (original) => ({
  ...(await original<object>()),
  accessSession: async () => session,
  notifyAccountSessionChanged: () => {},
}));
vi.mock("../../home/destination", () => ({
  homeDestination: async () => "/start/keep",
}));
vi.mock("../../../account-client", () => ({
  accountClient: {
    signUp: {
      email: async () => ({ data: { token: "t", user: {} }, error: null }),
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
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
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
