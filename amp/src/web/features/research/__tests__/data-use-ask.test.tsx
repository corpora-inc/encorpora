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
import { dataUse } from "../../../../policy/data-use";
import type { AuthSession } from "../../../auth";
import { queryClient, sessionOptions } from "../../../lib/query";
import { DataUseAsk } from "../DataUseAsk";

/* The one-time ask: an adult's own screens only, both answers sent. */
const server = vi.hoisted(() => ({ calls: [] as unknown[], student: false }));
vi.mock("../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../lib/api")>()),
  request: vi.fn(
    async (path: string, _schema: unknown, options?: { body?: unknown }) => {
      if (path === "/research/data-use") server.calls.push(options?.body);
      return { on: false, ask: false, childrenWait: false };
    },
  ),
}));
vi.mock("../../../lib/student-device", async (actual) => ({
  ...(await actual<typeof import("../../../lib/student-device")>()),
  isStudentDevice: () => server.student,
}));

const me = (dataUseState?: SignedInMe["dataUse"]) =>
  ({ signedIn: true, dataUse: dataUseState }) as SignedInMe;
const mount = (value: SignedInMe) => {
  const session: AuthSession = { accountId: "amp|parent", token: "t" };
  queryClient.setQueryData(sessionOptions.queryKey, session);
  render(
    <QueryClientProvider client={queryClient}>
      <DataUseAsk me={value} />
    </QueryClientProvider>,
  );
};
const due = { on: false, ask: true, childrenWait: false };
afterEach(() => {
  cleanup();
  queryClient.clear();
  server.calls = [];
  server.student = false;
});

test("asked only when due, never on a student's device", () => {
  for (const [value, student] of [
    [me(), false],
    [me({ ...due, ask: false }), false],
    [me(due), true],
  ] as const) {
    server.student = student;
    mount(value);
    expect(document.querySelector("[data-data-use-ask]")).toBeNull();
    cleanup();
  }
});

test.each([
  [dataUse.ask.yes, { on: true, version: dataUse.version }],
  [dataUse.ask.no, { on: false }],
])("%s", async (name, body) => {
  mount(me(due));
  expect(screen.getByRole("heading").textContent).toBe(dataUse.ask.heading);
  fireEvent.click(screen.getByRole("button", { name }));
  await waitFor(() => expect(server.calls).toEqual([body]));
});
