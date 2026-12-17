import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { queryClient } from "../../../lib/query";
import { LearnerList } from "../../account/LearnerList";
import { OwnStartSetting } from "../OwnStartSetting";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("../../../auth", () => ({
  accessSession: vi.fn(),
  authConfig: vi.fn(),
}));

afterEach(() => {
  cleanup();
  queryClient.clear();
  queryClient.setQueryData(["session"], session);
  vi.unstubAllGlobals();
});

const session = { accountId: "amp|adult", token: "token" };
const own = {
  id: "own",
  name: "Avery",
  deletedAt: null,
  access: [],
  stripeLinked: false,
  adult: true as const,
  start: "middle-school" as const,
};
queryClient.setQueryData(["session"], session);
const setting = (start = own.start) => (
  <QueryClientProvider client={queryClient}>
    <OwnStartSetting start={start} />
  </QueryClientProvider>
);

it("opens an adult's own practice settings in Account → Learners, with where it starts", () => {
  render(
    <QueryClientProvider client={queryClient}>
      <LearnerList
        own={own}
        ownDetail={<p>Own settings</p>}
        children={[]}
        onSelect={() => {}}
        detail={() => null}
      />
    </QueryClientProvider>,
  );
  const row = screen.getByRole("button", { name: /Your practice/ });
  expect(row.textContent).toContain("Began with middle-school math");
  // Alone in the list, its settings are open from the start.
  expect(row.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Own settings")).toBeTruthy();
});

it("keeps the link to /me when the own practice has no settings here", () => {
  render(
    <LearnerList
      own={own}
      children={[]}
      onSelect={() => {}}
      detail={() => null}
    />,
  );
  expect(
    screen.getByRole("link", { name: /Your practice/ }).getAttribute("href"),
  ).toBe("/me");
});

it("offers only the years own practice allows, as a list anchored to the button", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(setting());
  expect(screen.getByText(/Set from the year you were born/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Change birth year" }));
  const list = screen.getByRole("listbox", { name: "Your birth year" });
  // Not a dialog: nothing modal opens over Account.
  expect(screen.queryByRole("dialog")).toBeNull();
  const now = new Date().getFullYear();
  const offered = screen
    .getAllByRole("option")
    .map((option) => option.textContent);
  expect(offered[0]).toBe("Adult");
  // The youngest year own practice allows (13 a full year past), never one
  // under it.
  expect(offered.at(-1)).toBe(String(now - 14));
  expect(offered).not.toContain(String(now - 8));
  expect(list).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});

it("a year sets the start again, and the list closes on it", async () => {
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify({ start: "algebra-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetch);
  render(setting());
  fireEvent.click(screen.getByRole("button", { name: "Change birth year" }));
  const year = new Date().getFullYear() - 15;
  fireEvent.click(screen.getByRole("option", { name: String(year) }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toContain("/me/practice/birth-year");
  expect(JSON.parse(String(init.body))).toEqual({ birthYear: year });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(
    await screen.findByText("Practice now begins with algebra."),
  ).toBeTruthy();
});
