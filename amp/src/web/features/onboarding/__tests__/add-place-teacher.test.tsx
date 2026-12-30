import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { meOptions, sessionOptions } from "../../../lib/query";
import { Starter } from "../Starter";

const FROM = "/school/11111111-1111-4111-8111-111111111111/classes";
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({}),
  useLocation: () => ({ search: { from: FROM } }),
  useRouter: () => ({}),
  useNavigate: () => vi.fn(),
  Link: ({
    children,
    to,
    search,
  }: {
    children: ReactNode;
    to: string;
    search?: Record<string, string>;
  }) => (
    <a
      href={`${to}${search && Object.keys(search).length ? `?${new URLSearchParams(search)}` : ""}`}
    >
      {children}
    </a>
  ),
}));
afterEach(cleanup);

test("the teacher's choice in Add a place is a path alone: no query string rides along", () => {
  const client = new QueryClient();
  const session = { accountId: "amp|jo", token: "t" };
  client.setQueryData(sessionOptions.queryKey, session);
  client.setQueryData(meOptions(session).queryKey, {
    signedIn: true,
    account: { id: session.accountId, email: null, emailVerified: true },
    consent: { status: "active", method: null },
    learners: [],
    family: { learners: [] },
    adultPractice: {
      eligible: true,
      learner: { id: "jo", name: "Jo", active: true },
    },
  } as never);
  render(
    <QueryClientProvider client={client}>
      <Starter />
    </QueryClientProvider>,
  );
  const teacher = screen.getByText("I’m a teacher").closest("a")!;
  expect(teacher.getAttribute("href")).toBe("/school/start");
});

/* A study member who never set up has `/start` as their home: the study's
   word on their place (docs/research-join.md, "Keeping a place") is there. */
test("a study member told their place is held reads it on the first question", () => {
  const client = new QueryClient();
  const session = { accountId: "amp|jo", token: "t" };
  client.setQueryData(sessionOptions.queryKey, session);
  const me = (place?: { held: string }) =>
    ({
      signedIn: true,
      account: { id: session.accountId, email: null, emailVerified: false },
      consent: { status: "none", method: null },
      learners: [],
      family: { learners: [] },
      research: {
        study: "rr3",
        sharing: true,
        since: "2026-12-13T15:00:00Z",
        stoppedAt: null,
        access: true,
        ...(place ? { place } : {}),
      },
    }) as never;
  client.setQueryData(meOptions(session).queryKey, me({ held: "2027-01-28" }));
  const view = render(
    <QueryClientProvider client={client}>
      <Starter />
    </QueryClientProvider>,
  );
  expect(
    screen.getByRole("heading", {
      name: "Your study place is held until January 28.",
    }),
  ).toBeTruthy();
  expect(screen.getByText("I’m a parent")).toBeTruthy();
  // Not told: the question alone.
  view.unmount();
  client.setQueryData(meOptions(session).queryKey, me());
  render(
    <QueryClientProvider client={client}>
      <Starter />
    </QueryClientProvider>,
  );
  expect(document.querySelector("[data-study-place]")).toBeNull();
});
