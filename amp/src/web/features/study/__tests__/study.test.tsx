import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { studyErrors } from "../../../../research/school-application";
import { track } from "../../../lib/analytics";
import { meKey, queryClient } from "../../../lib/query";
import { readAnswers } from "../answers";
import { sendStudyApplication } from "../api";
import { useStudyDraft } from "../draft";
import { knownAnswers } from "../known";
import { StudyScreen } from "../StudyScreen";

vi.mock("../../../lib/analytics", () => ({ track: vi.fn() }));
vi.mock("../api", () => ({ sendStudyApplication: vi.fn() }));

/* The study application: the server's own rule says what won't do, answers
   survive leaving and coming back, a signed-in teacher finds what AMP knows,
   and sending clears this browser's copy. */

const SESSION = { accountId: "amp|owen", token: "t" };
const complete = {
  name: "Fixture Leader",
  role: "school-leader" as const,
  email: "leader@fixture.example",
  applyingFor: "school" as const,
  institution: "Fixture Middle School",
  state: "GA",
  sector: "public" as const,
  bands: ["6-8" as const],
  students: "1,200",
  teachers: "4",
  program: "A fixture textbook",
  minutes: "60-90" as const,
  devices: "shared" as const,
  tests: ["map" as const],
  frequency: "fall-spring" as const,
  shareScores: "yes" as const,
  startLater: "maybe" as const,
  canSign: "no" as const,
  signer: "Our principal",
  start: "2027-01" as const,
  why: "We want each student at their own level.",
  understood: true,
};

async function open() {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: StudyScreen,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/schools/study"] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await router.load();
}

beforeEach(() => {
  // jsdom lays nothing out: bringing a message into view is a no-op here.
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
  useStudyDraft.setState({ draft: {} });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.mocked(track).mockClear();
  vi.mocked(sendStudyApplication).mockReset();
});

test("complete answers read as the server takes them; numbers as typed", () => {
  const read = readAnswers(complete);
  expect(read.errors).toBeUndefined();
  expect(read.application).toMatchObject({
    students: 1200,
    teachers: 4,
    canSign: false,
    signer: "Our principal",
    understood: true,
  });
  // Who else signs is kept only when this person can't.
  expect(
    readAnswers({ ...complete, canSign: "yes" }).application,
  ).not.toHaveProperty("signer");
});

test("each answer that won't do says so in its own words", () => {
  const read = readAnswers({
    ...complete,
    email: "nope",
    bands: [],
    students: "lots",
    understood: false,
  });
  expect(read.errors).toEqual({
    email: studyErrors.email,
    bands: studyErrors.bands,
    students: studyErrors.students,
    understood: studyErrors.understood,
  });
  expect(Object.keys(readAnswers({}).errors ?? {})).toHaveLength(21);
});

test("what AMP knows: the person, and the real school they lead before one they teach at", () => {
  const me = {
    signedIn: true,
    account: {
      id: "amp|owen",
      email: "owen@fixture.example",
      emailVerified: true,
      givenName: "Owen",
      familyName: "Sato",
    },
  } as never;
  const org = (
    id: string,
    name: string,
    kind: string,
    roles: string[],
    demo?: true,
  ) => ({
    id,
    name,
    kind,
    roles,
    parentId: null,
    solo: false,
    lone: false,
    ...(demo ? { demo } : {}),
  });
  const places = {
    orgs: [
      org("1", "Brightwater Elementary", "school", ["admin"], true),
      org("2", "Birch Lane School", "school", ["teacher"]),
      org("3", "Owen family", "family", ["admin"]),
    ],
    schools: [],
    classes: [],
    more: false,
  } as never;
  expect(knownAnswers(me, places)).toEqual({
    name: "Owen Sato",
    email: "owen@fixture.example",
    institution: "Birch Lane School",
    applyingFor: "school",
    role: "teacher",
  });
  expect(knownAnswers(null, null)).toEqual({});
});

test("sending with nothing answered marks every question, and sends nothing", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Send the application" }));
  expect(await screen.findAllByText("Choose one.")).not.toHaveLength(0);
  expect(screen.getByText(studyErrors.name)).toBeTruthy();
  expect(screen.getByText(studyErrors.understood)).toBeTruthy();
  expect(sendStudyApplication).not.toHaveBeenCalled();
});

test("answers stay in this browser across leaving and coming back", async () => {
  await open();
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: "Fixture Leader" },
  });
  fireEvent.change(screen.getByLabelText("Name of the school or district"), {
    target: { value: "Fixture Middle School" },
  });
  // Started once, however many answers follow.
  expect(
    vi.mocked(track).mock.calls.filter(([event]) => event === "school_door"),
  ).toEqual([["school_door", { step: "start" }]]);
  const kept = JSON.parse(localStorage.getItem("amp.study-application")!);
  expect(kept.state.draft).toMatchObject({
    name: "Fixture Leader",
    institution: "Fixture Middle School",
  });
  cleanup();
  // A new page load: memory starts empty and the store reads the browser's
  // copy (emptying memory writes too, so the copy is put back first).
  const copy = localStorage.getItem("amp.study-application")!;
  useStudyDraft.setState({ draft: {} });
  localStorage.setItem("amp.study-application", copy);
  await useStudyDraft.persist.rehydrate();
  await open();
  expect((screen.getByLabelText("Your name") as HTMLInputElement).value).toBe(
    "Fixture Leader",
  );
});

test("a signed-in teacher finds what AMP knows, and their own words win", async () => {
  queryClient.setQueryData(["session"], SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), {
    signedIn: true,
    account: {
      id: SESSION.accountId,
      email: "owen@fixture.example",
      emailVerified: true,
      givenName: "Owen",
      familyName: "Sato",
    },
    family: { consent: { status: "active" }, learners: [] },
  });
  await open();
  expect((screen.getByLabelText("Work email") as HTMLInputElement).value).toBe(
    "owen@fixture.example",
  );
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: "O. Sato" },
  });
  expect((screen.getByLabelText("Your name") as HTMLInputElement).value).toBe(
    "O. Sato",
  );
});

test("sent: the application goes once, this browser's copy is cleared, and the thanks says what's next", async () => {
  useStudyDraft.setState({ draft: complete });
  vi.mocked(sendStudyApplication).mockResolvedValue(undefined);
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Send the application" }));
  expect(await screen.findByText("We have your application.")).toBeTruthy();
  expect(sendStudyApplication).toHaveBeenCalledTimes(1);
  expect(vi.mocked(sendStudyApplication).mock.calls[0]![0]).toMatchObject({
    email: "leader@fixture.example",
    students: 1200,
  });
  expect(screen.getByText("leader@fixture.example")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "start a class today" }),
  ).toBeTruthy();
  await waitFor(() => expect(useStudyDraft.getState().draft).toEqual({}));
  expect(track).toHaveBeenCalledWith("school_door", { step: "sent" });
});

test("a failed send keeps every answer and says what to do", async () => {
  useStudyDraft.setState({ draft: complete });
  vi.mocked(sendStudyApplication).mockRejectedValue(
    new Error("That didn’t send. Try again in a minute."),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Send the application" }));
  expect(
    await screen.findByText("That didn’t send. Try again in a minute."),
  ).toBeTruthy();
  expect(useStudyDraft.getState().draft).toEqual(complete);
});
