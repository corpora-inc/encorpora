import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { AuthSession } from "../../../auth";

const state = vi.hoisted(() => ({
  posts: [] as { url: string; body: Record<string, unknown> }[],
  monthly: true,
  /** The invoice is made (else the server is unavailable). */
  made: false,
}));
vi.mock("../../../auth", () => ({
  accessSession: vi.fn(async () => null),
  authConfig: async () => ({
    mode: "accounts",
    passwords: true,
    providers: [],
  }),
  onSessionChanged: () => () => {},
  signIn: async () => {},
  signOut: async () => {},
  notifyAccountSessionChanged: () => {},
}));
vi.mock("../../../app/LegacyApp", () => ({
  LegacyApp: () => <h1>Signed-in app</h1>,
}));

const offer = (id: string, termMonths: 1 | 12, totalMinor: number) => ({
  id,
  revision: "r1",
  programName: "Arizona ESA",
  productTitle:
    termMonths === 1
      ? "AMP Mathematics - monthly learner license"
      : "AMP Mathematics - annual learner license",
  totalMinor,
  currency: "USD",
  instructions: "Attach the invoice.",
  termMonths,
  termPolicy:
    termMonths === 1 ? "one-month-from-invoice" : "twelve-months-from-invoice",
  refundPolicy: "purchase-to-account",
  refundSummary: "Refund terms.",
});
function respond(url: string, init?: RequestInit) {
  const path = new URL(url, location.origin).pathname;
  if (init?.method === "POST") {
    state.posts.push({ url: path, body: JSON.parse(String(init.body)) });
    return Promise.resolve(
      state.made && path === "/api/v1/funding/invoices"
        ? Response.json({
            invoiceId: "8b0c2a52-3f1e-4f7a-9d2b-0c6a1e5f4d3b",
            totalMinor: 59900,
            merchantName: "Corpora Inc",
            pdfBase64: btoa("%PDF-1.4"),
            filename: "education-invoice.pdf",
            destinationUrl: "https://app.classwallet.com/",
            instructions: "Attach the invoice.",
            expiresAt: "2099-01-01T00:00:00.000Z",
          })
        : Response.json({ message: "stop here" }, { status: 503 }),
    );
  }
  const json =
    path === "/api/v1/funding/invoice-offers"
      ? {
          offers: [
            offer("az-annual", 12, 59900),
            ...(state.monthly ? [offer("az-monthly", 1, 5900)] : []),
          ],
        }
      : path === "/api/v1/me"
        ? { signedIn: false }
        : {};
  return Promise.resolve(Response.json(json, { status: 200 }));
}
beforeEach(() => {
  vi.resetModules();
  state.posts = [];
  state.monthly = true;
  state.made = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      respond(String(input instanceof Request ? input.url : input), init),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function open(url: string, signedIn = false) {
  history.replaceState(null, "", url);
  const { router } = await import("../../../app/router");
  const { queryClient, sessionOptions } = await import("../../../lib/query");
  if (signedIn) {
    const session: AuthSession = {
      accountId: "parent-1",
      token: "fixture-session",
    };
    queryClient.setQueryData(sessionOptions.queryKey, session);
  }
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("the invoice offers the year or a month as a designed choice, and invoices the one chosen", async () => {
  await open("/invoice/arizona-esa");
  const term = await screen.findByRole("radiogroup", { name: "Pay for" });
  expect(term.tagName).not.toBe("SELECT");
  const year = screen.getByRole("radio", { name: /Yearly/ });
  const month = screen.getByRole("radio", { name: /Monthly/ });
  expect(year.getAttribute("aria-checked")).toBe("true");
  expect(screen.getByText("$599.00")).toBeTruthy();
  expect(screen.getByText("One learner · one year")).toBeTruthy();
  expect(
    screen.getByText(/Your year begins when you create the invoice/),
  ).toBeTruthy();
  fireEvent.click(month);
  expect(month.getAttribute("aria-checked")).toBe("true");
  expect(screen.getByText("$59.00")).toBeTruthy();
  expect(screen.getByText("One learner · one month")).toBeTruthy();
  expect(
    screen.getByText(/Your month begins when you create the invoice/),
  ).toBeTruthy();
  // One email field that reads right for a parent or an adult student.
  fireEvent.change(
    screen.getByLabelText(
      "Email for the AMP account (parent, or the student if 18+)",
    ),
    { target: { value: "student@example.com" } },
  );
  fireEvent.change(screen.getByLabelText("Student name for the invoice"), {
    target: { value: "Fixture Student" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create invoice PDF" }));
  await vi.waitFor(() => expect(state.posts).toHaveLength(1));
  expect(state.posts[0]!.body).toMatchObject({
    offerId: "az-monthly",
    parentEmail: "student@example.com",
  });
});

test("a program that sells only the year shows no choice", async () => {
  state.monthly = false;
  await open("/invoice/arizona-esa");
  expect(await screen.findByText("One learner · one year")).toBeTruthy();
  expect(screen.queryByRole("radiogroup", { name: "Pay for" })).toBeNull();
});

test("purchase footer gives the submission deadline and omits general parent feedback", async () => {
  await open("/invoice/arizona-esa");
  await screen.findByRole("button", { name: "Create invoice PDF" });
  expect(
    screen.getByText(
      "Start learning today. Submit your invoice within 14 days.",
    ).textContent,
  ).toBe("Start learning today. Submit your invoice within 14 days.");
  expect(
    screen.queryByRole("button", { name: "Share parent feedback" }),
  ).toBeNull();
});

test("signed out, the finished invoice opens account creation in one move, its email already filled in and never in an address or storage", async () => {
  state.made = true;
  // jsdom has no object URLs; the PDF's link only needs one.
  Object.assign(URL, { createObjectURL: () => "blob:", revokeObjectURL() {} });
  await open("/invoice/arizona-esa");
  fireEvent.change(
    await screen.findByLabelText(
      "Email for the AMP account (parent, or the student if 18+)",
    ),
    { target: { value: "family@example.com" } },
  );
  fireEvent.change(screen.getByLabelText("Student name for the invoice"), {
    target: { value: "Fixture Student" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create invoice PDF" }));
  const start = await screen.findByRole("link", {
    name: "Set up learner and start",
  });
  // Sign-up, coming back to this program's first run (app/auth-links.ts).
  expect(start.getAttribute("href")).toBe("/sign-up?return=arizona-esa");
  fireEvent.click(start);
  await screen.findByRole("heading", { name: "Create your account" });
  expect(location.pathname).toBe("/sign-up");
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
    "family@example.com",
  );
  expect(location.href).not.toContain("family");
  for (const store of [localStorage, sessionStorage])
    for (let i = 0; i < store.length; i++)
      expect(store.getItem(store.key(i)!)).not.toContain("family@example.com");
});

test("signed in, the finished invoice opens the program's purchase, where the account's invoice is used", async () => {
  state.made = true;
  Object.assign(URL, { createObjectURL: () => "blob:", revokeObjectURL() {} });
  await open("/invoice/arizona-esa", true);
  fireEvent.change(
    await screen.findByLabelText(
      "Email for the AMP account (parent, or the student if 18+)",
    ),
    { target: { value: "family@example.com" } },
  );
  fireEvent.change(screen.getByLabelText("Student name for the invoice"), {
    target: { value: "Fixture Student" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create invoice PDF" }));
  const start = await screen.findByRole("link", {
    name: "Set up learner and start",
  });
  expect(start.getAttribute("href")).toBe("/purchase/arizona-esa");
});
