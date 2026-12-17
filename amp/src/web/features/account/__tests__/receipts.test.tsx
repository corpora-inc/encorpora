import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { queryClient } from "../../../lib/query";
import { Receipts } from "../Receipts";

/* The student's name is billing data for one payment: saved once, then
   fixed, and every download prints what is stored. A receipt the server
   refuses for a reason the parent can fix says what to do, next to the
   download, and goes when they fix it; a name the PDF can't print is said
   before anything is sent. */

const SESSION = { accountId: "amp|parent", token: "t" };
const RECORD = {
  id: "pay-1",
  status: "verified",
  productTitle: "AMP annual",
  paidAt: 1767225600,
  paidMinor: 59900,
  netPaidMinor: 59900,
  observedAt: "2026-01-01T00:00:00.000Z",
  testMode: false,
  adjustments: [],
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

type Call = { url: string; method: string; body: unknown };
function serve(
  receipt: () => Response,
  record: Record<string, unknown> = RECORD,
  name: (body: unknown) => Response = (body) => Response.json(body),
) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      if (url.includes("/reimbursement-programs"))
        return Response.json({ programs: [] });
      if (url.endsWith("/receipt.pdf")) {
        calls.push({ url, method, body });
        return receipt();
      }
      if (url.endsWith("/student-name")) {
        calls.push({ url, method, body });
        return name(body);
      }
      if (url.includes("/api/v1/payments"))
        return Response.json({ records: [record], nextCursor: null });
      return Response.json({});
    }),
  );
  return calls;
}

async function open() {
  queryClient.setQueryData(["session"], SESSION);
  render(
    <QueryClientProvider client={queryClient}>
      <Receipts selected="pay-1" onSelect={() => undefined} />
    </QueryClientProvider>,
  );
  return screen.findByRole("button", { name: "Download receipt" });
}

test("the student name is saved once for the payment, then shown fixed with the way to correct it", async () => {
  const calls = serve(() => new Response("%PDF", { status: 200 }));
  await open();
  expect(screen.queryByText(/not saved to the account/)).toBeNull();
  expect(screen.queryByText(/entered by parent/)).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Student name" }), {
    target: { value: " Élodie Muñoz " },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save name and download" }),
  );
  expect(await screen.findByText("Élodie Muñoz")).toBeTruthy();
  // Saved first, then downloaded: the receipt carries the name on screen.
  await vi.waitFor(() => expect(calls).toHaveLength(2));
  expect(calls[1]!.url).toMatch(/\/receipt\.pdf$/);
  expect(calls[1]!.body).toEqual({});
  expect(calls[0]!.url).toMatch(/\/api\/v1\/payments\/pay-1\/student-name$/);
  expect(calls[0]!.method).toBe("PUT");
  expect(calls[0]!.body).toEqual({ studentName: "Élodie Muñoz" });
  expect(screen.queryByRole("textbox", { name: "Student name" })).toBeNull();
  expect(
    screen.getByText(/To correct it, email support@corpora.inc/),
  ).toBeTruthy();
});

test("a payment with a saved name shows it and asks nothing", async () => {
  serve(() => new Response("%PDF", { status: 200 }), {
    ...RECORD,
    studentName: "Ada Example",
  });
  await open();
  expect(screen.getByText("Ada Example")).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Student name" })).toBeNull();
});

test("with no name typed, the receipt downloads and no name is saved", async () => {
  const calls = serve(() => new Response("%PDF", { status: 200 }));
  fireEvent.click(await open());
  await vi.waitFor(() => expect(calls.length).toBe(1));
  expect(calls[0]!.url).toMatch(/\/receipt\.pdf$/);
  expect(calls[0]!.body).toEqual({});
});

test("a program's required student name is asked for, and the ask goes once typed", async () => {
  serve(() =>
    Response.json({ error: "receipt_student_name_required" }, { status: 400 }),
  );
  fireEvent.click(await open());
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Enter the student name your program requires.",
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Student name" }), {
    target: { value: "Élodie Muñoz" },
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a name the PDF can't print is said before anything is sent", async () => {
  const calls = serve(() => new Response("%PDF", { status: 200 }));
  await open();
  fireEvent.change(screen.getByRole("textbox", { name: "Student name" }), {
    target: { value: "测试" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save name and download" }),
  );
  expect(
    await screen.findByText(/basic Latin letters and some accents/),
  ).toBeTruthy();
  expect(calls).toEqual([]);
});

test("a name already saved elsewhere is shown, not overwritten", async () => {
  const calls = serve(
    () => new Response("%PDF", { status: 200 }),
    RECORD,
    () => Response.json({ error: "student_name_fixed" }, { status: 409 }),
  );
  await open();
  fireEvent.change(screen.getByRole("textbox", { name: "Student name" }), {
    target: { value: "Other Example" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save name and download" }),
  );
  expect(await screen.findByText(/already has a student name/)).toBeTruthy();
  // No receipt goes out under a name other than the one typed.
  expect(calls.map((call) => call.method)).toEqual(["PUT"]);
});

test("a renewal for the same learner starts from the name saved before", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("/reimbursement-programs"))
        return Response.json({ programs: [] });
      return Response.json({
        records: [
          { ...RECORD, learnerReference: "learner-a" },
          {
            ...RECORD,
            id: "pay-0",
            learnerReference: "learner-a",
            studentName: "Ada Example",
          },
        ],
        nextCursor: null,
      });
    }),
  );
  await open();
  expect(
    (
      screen.getByRole("textbox", {
        name: "Student name",
      }) as HTMLInputElement
    ).value,
  ).toBe("Ada Example");
});
