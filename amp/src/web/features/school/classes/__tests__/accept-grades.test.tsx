import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  gradebookResponse,
  type GradebookResponse,
} from "../../../../../schools/teacher-contracts";
import { queryClient, sessionOptions } from "../../../../lib/query";
import { AcceptGrades } from "../AcceptGrades";
import { gradebookOptions, useSaveFinal } from "../teacher-api";

/* During a release a page may be answered by a server from before final grades
   had revisions. Reading and typing grades work with it as they did; the step
   for a whole class waits for a server that can tell one save from another. */
const TERM = "33333333-3333-4333-8333-333333333333";
const [ANA, BEN] = [
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
];
const place = { org: "o", class: "c" };
const auth = { accountId: "amp|teacher", token: "synthetic" };
const student = (id: string, first: string, rest: object) => ({
  id,
  name: `${first} Fixture`,
  first,
  identifier: null,
  suggestion: {
    status: "ready",
    low: 80,
    high: 88,
    letters: "B− to B+",
    letter: "B",
    components: [],
  },
  final: null,
  ...rest,
});
const term = {
  id: TERM,
  name: "Fall",
  startsOn: "2026-08-15",
  endsOn: "2026-12-20",
  state: "open",
};
const answer = (...rest: [object, object]) => ({
  class: {
    id: "22222222-2222-4222-8222-222222222222",
    orgId: "66666666-6666-4666-8666-666666666666",
    name: "Grade 5 Math",
    orgName: "Alder School",
    course: null,
  },
  terms: [term],
  term,
  weeklyTargetMinutes: null,
  targetLocked: false,
  canEdit: true,
  students: [student(ANA, "Ana", rest[0]), student(BEN, "Ben", rest[1])],
});
const older = answer({}, {});
const newer = answer({ revision: null }, { revision: "17" });

beforeEach(() => {
  queryClient.setQueryData(sessionOptions.queryKey, auth);
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
});
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
/** Answers each request in turn; the last answer stays. */
const server = (...answers: object[]) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(
      async () =>
        new Response(
          JSON.stringify(answers.length > 1 ? answers.shift() : answers[0]),
          { headers: { "content-type": "application/json" } },
        ),
    );
const accept = (book: GradebookResponse) => (
  <AcceptGrades
    place={place}
    term={TERM}
    rows={book.students}
    words={{ learner: "student", learners: "students" } as never}
    onMessage={() => {}}
    onError={() => {}}
  />
);
const offer = () =>
  screen.queryByRole("button", { name: "Accept suggested grades" });

test("a gradebook without revisions is read, and offers no step for the whole class", () => {
  const book = gradebookResponse.parse(older);
  // Not known is not "never saved".
  expect(book.students.map((row) => row.revision)).toEqual([
    undefined,
    undefined,
  ]);
  render(accept(book), { wrapper });
  expect(offer()).toBeNull();
});

test("with revisions the step is offered, never saved or saved", () => {
  render(accept(gradebookResponse.parse(newer)), { wrapper });
  expect(offer()).not.toBeNull();
});

test("the step and its Undo go when an older server answers next", async () => {
  server({
    changed: [
      { student: ANA, revision: "20" },
      { student: BEN, revision: "21" },
    ],
  });
  const { rerender } = render(accept(gradebookResponse.parse(newer)), {
    wrapper,
  });
  fireEvent.click(offer()!);
  fireEvent.click(screen.getByRole("button", { name: "Set 2 final grades" }));
  const set = (...revisions: object[]) =>
    gradebookResponse.parse(
      answer({ final: "B", ...revisions[0] }, { final: "B", ...revisions[1] }),
    );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(accept(set({ revision: "20" }, { revision: "21" })));
  expect(screen.getByRole("button", { name: "Undo 2 accepted" })).toBeTruthy();
  rerender(accept(set({}, {})));
  expect(screen.queryByRole("button")).toBeNull();
});

test("a grade typed on an older server is saved, and its old revision is forgotten", async () => {
  const { queryKey } = gradebookOptions(auth, place, undefined);
  queryClient.setQueryData(queryKey, gradebookResponse.parse(newer));
  const fetched = server({ final: "A" });
  const { result } = renderHook(() => useSaveFinal(auth, place), { wrapper });
  await act(() =>
    result.current.mutateAsync({ student: BEN, term: TERM, value: "A" }),
  );
  // The request is the one the older server knows.
  expect(JSON.parse(String(fetched.mock.calls[0]![1]!.body))).toEqual({
    term: TERM,
    value: "A",
  });
  const row = queryClient
    .getQueryData<GradebookResponse>(queryKey)!
    .students.find(({ id }) => id === BEN)!;
  expect(row.final).toBe("A");
  expect(row.revision).toBeUndefined();
});
