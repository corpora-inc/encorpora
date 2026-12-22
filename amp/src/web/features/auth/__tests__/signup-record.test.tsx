// @vitest-environment jsdom
/**
 * Every account made on the sign-up screen records its sign-up, whatever page
 * sent the person there (docs/signup-conversions.md, "Which sign-ups are
 * recorded"): the study, /schools, a plain /sign-up, a place's link. The
 * newsletter opt-in goes only with the email line the screen showed. A
 * sign-in, a family's approval and an invitation record nothing new.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { signupIntentSchema } from "../../../../parent-followup/contracts";

const { posts, stop } = vi.hoisted(() => ({
  posts: [] as { url: string; body: Record<string, unknown> }[],
  stop: async () => ({ data: null, error: { message: "Stopped here" } }),
}));
vi.mock("../../../lib/request-transport", () => ({
  requestFetch: async (url: string, init?: RequestInit) => {
    posts.push({ url, body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response("{}", { status: 200 });
  },
}));
// The sign-up itself stops at the account service: what is recorded before
// it is the subject.
vi.mock("../../../account-client", () => ({
  accountClient: { signUp: { email: stop }, signIn: { email: stop } },
  passkeyAccountClient: async () => ({ signIn: { passkey: stop } }),
  preloadPasskeys: () => {},
}));

import { authConfigOptions } from "../../../lib/query";
import {
  keepArrival,
  keepSignUpIntent,
  resetProgramChoiceForTests,
} from "../../../lib/program-choice";
import { resetSignupIntentForTests } from "../signup-intent";
import { useAuthDraft } from "../draft";
import { SignInScreen } from "../SignInScreen";

const privacy = (on: boolean) =>
  Object.defineProperty(navigator, "globalPrivacyControl", {
    configurable: true,
    value: on,
  });

/** Opens `address`, submits its email form, and returns the intent posted. */
async function submitAt(address: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(authConfigOptions.queryKey, {
    mode: "accounts",
    passwords: true,
    providers: [],
    parentFollowup: true,
  } as never);
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: SignInScreen,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [address] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.load());
  const noticed = !!document.querySelector("[data-signup-email-notice]");
  fireEvent.change(document.querySelector("input[type=email]")!, {
    target: { value: "person@example.test" },
  });
  fireEvent.change(document.querySelector("input[type=password]")!, {
    target: { value: "correct horse battery" },
  });
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
    await new Promise((done) => setTimeout(done, 20));
  });
  const intents = posts.filter(
    (post) => post.url === "/api/v1/parent-followup/intent",
  );
  expect(intents.length).toBeLessThanOrEqual(1);
  // What is sent is what the server takes.
  if (intents[0])
    expect(signupIntentSchema.safeParse(intents[0].body).success).toBe(true);
  return { intent: intents[0]?.body, noticed };
}

beforeEach(() => {
  posts.length = 0;
  sessionStorage.clear();
  localStorage.clear();
  resetProgramChoiceForTests();
  resetSignupIntentForTests();
  useAuthDraft.setState({ email: "", notice: "", arrival: null });
  privacy(false);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  privacy(false);
  vi.restoreAllMocks();
});

test.each([
  ["the study", "/sign-up?return=research"],
  ["/schools", "/sign-up?return=school&next=%2Fschool%2Fstart"],
  ["a plain sign-up link", "/sign-up"],
  ["an invoice's program", "/sign-up?return=arizona-esa"],
  ["Billing", "/sign-up?return=billing"],
])("a sign-up from %s is recorded, with no opt-in", async (_from, address) => {
  const { intent, noticed } = await submitAt(address);
  expect(noticed).toBe(false);
  expect(intent).toMatchObject({
    notice: "account-signup-v1",
    newsletter: false,
  });
});

test("the pitch's sign-up keeps its email line, its notice and its opt-in", async () => {
  keepSignUpIntent({ entry: "pitch-try" });
  const { intent, noticed } = await submitAt("/sign-up");
  expect(noticed).toBe(true);
  expect(intent).toMatchObject({
    notice: "free-parent-account-v2",
    newsletter: true,
    entry: "pitch-try",
  });
});

test.each([
  ["a sign-in on the way to the study", "/sign-in?return=research"],
  ["a plain sign-in", "/sign-in"],
  ["a family's approval", "/sign-up?return=family-approval"],
  ["an invitation", "/sign-up?return=school-invite"],
])("%s records nothing", async (_what, address) => {
  expect((await submitAt(address)).intent).toBeUndefined();
});

test("the arrival's campaign goes with the sign-up, tied to a program or not", async () => {
  keepArrival({
    utm_campaign: "research-search",
    utm_source: "google",
    utm_medium: "cpc",
  });
  expect((await submitAt("/sign-up?return=research")).intent?.campaign).toEqual(
    { campaign: "research-search", source: "google", medium: "cpc" },
  );
});

test("a link that names only its campaign keeps it; an unknown one is dropped", async () => {
  keepArrival({ utm_campaign: "aln-pilot" });
  expect((await submitAt("/sign-up?return=research")).intent?.campaign).toEqual(
    { campaign: "aln-pilot" },
  );
  cleanup();
  posts.length = 0;
  keepArrival({ utm_campaign: "made-up", utm_source: "google" });
  const { intent } = await submitAt("/sign-up?return=research");
  expect(intent).toBeDefined();
  expect(intent).not.toHaveProperty("campaign");
});

test("Global Privacy Control: no campaign goes with the sign-up", async () => {
  keepArrival({ utm_campaign: "research-search", utm_source: "google" });
  privacy(true);
  const { intent } = await submitAt("/sign-up?return=research");
  expect(intent).toBeDefined();
  expect(intent).not.toHaveProperty("campaign");
});
