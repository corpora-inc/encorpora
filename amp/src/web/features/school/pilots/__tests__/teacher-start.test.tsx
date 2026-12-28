import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { meOptions, queryClient, sessionOptions } from "../../../../lib/query";
import { AGREEMENT_VERSION } from "../../../../../schools/agreement";
import { orgsOptions } from "../../api";
import { classAuthorizationOptions, pilotApi } from "../api";
import {
  SchoolStartScreen,
  SchoolStartStudentsScreen,
} from "../SchoolStartScreen";
import { parseNames, useStartDraft } from "../start-steps";

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  useStartDraft.getState().clear();
  window.scrollTo = () => {};
});

const auth = {
  accountId: "amp|teacher",
  token: "synthetic",
  name: "Rosa Lindqvist",
};

async function open(path: string, schools: object[] = []) {
  queryClient.setQueryData(sessionOptions.queryKey, auth);
  queryClient.setQueryData(meOptions(auth).queryKey, {
    signedIn: true,
    account: {
      id: auth.accountId,
      email: "teacher@example.test",
      emailVerified: false,
      confirmationRequired: true,
    },
    family: { learners: [] },
    learners: [],
  } as never);
  queryClient.setQueryData(orgsOptions(auth).queryKey, schools as never);
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/school/start",
        component: SchoolStartScreen,
      }),
      createRoute({
        getParentRoute: () => root,
        path: "/school/start/students",
        component: SchoolStartStudentsScreen,
      }),
      // Where a class opens once it is made: its own screens, not this test's.
      createRoute({
        getParentRoute: () => root,
        path: "/school/$org/classes/$class/$tab",
        component: () => <p>The class</p>,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 25)));
  return router;
}

/* Founder ruling 2026-11-15: a teacher starts a class with nothing in the
 * way. No confirmation email first, no role to type: the class, its students
 * and one tick, as two steps of the shared stepper with no in-page Back. */
test("a teacher names the class, then adds students and ticks once, with the name prefilled and no role", async () => {
  const router = await open("/school/start");
  expect(screen.getByText("Step 1 of 2")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /back|cancel/i })).toBe(null);
  expect(screen.queryByRole("button", { name: "Send another email" })).toBe(
    null,
  );
  const next = screen.getByRole("button", { name: "Next" });
  expect(next.hasAttribute("disabled")).toBe(true);
  await act(async () => {
    fireEvent.change(screen.getByLabelText("School name"), {
      target: { value: "Birchwood Elementary" },
    });
    fireEvent.change(screen.getByLabelText("Class name"), {
      target: { value: "Grade 4 Math" },
    });
  });
  expect(next.hasAttribute("disabled")).toBe(false);
  await act(async () => {
    fireEvent.click(next);
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  expect(router.state.location.pathname).toBe("/school/start/students");
  expect(router.state.location.searchStr).toBe("");
  expect(screen.getByText("Step 2 of 2")).toBeTruthy();
  // The done step links to its own address: the only way back in a flow.
  expect(
    screen.getByRole("link", { name: /Your class/ }).getAttribute("href"),
  ).toBe("/school/start");
  expect(screen.queryByLabelText("Your role")).toBe(null);
  expect((screen.getByLabelText("Your name") as HTMLInputElement).value).toBe(
    "Rosa Lindqvist",
  );
  const create = screen.getByRole("button", { name: "Create class" });
  expect(create.hasAttribute("disabled")).toBe(true);
  await act(async () => {
    fireEvent.change(screen.getByLabelText(/^Student names/), {
      target: { value: "Ana Ruiz\n\nBo\tLind\n" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
  });
  expect(
    screen
      .getByRole("button", { name: "Create class with 2 students" })
      .hasAttribute("disabled"),
  ).toBe(false);
});

test("the students step opened on its own offers the step that names the class, never a button that fails", async () => {
  await open("/school/start/students");
  expect(screen.queryByRole("button", { name: /Create class/ })).toBe(null);
  expect(
    screen.getByRole("link", { name: "Name your class" }).getAttribute("href"),
  ).toBe("/school/start");
});

test("pasted names: one a line, a spreadsheet's columns joined, blanks dropped", () => {
  expect(parseNames("Ana Ruiz\r\n\n  Bo\tLind \n\t\n")).toEqual([
    "Ana Ruiz",
    "Bo Lind",
  ]);
});

test("pasted names: a class list as it comes, numbered, headed or last name first", () => {
  expect(parseNames("Student name\n1. Ana Ruiz\n2) Bo Lind")).toEqual([
    "Ana Ruiz",
    "Bo Lind",
  ]);
  expect(parseNames("Last, First\nRuiz, Ana\nLind, Bo\nKing, Jr.")).toEqual([
    "Ana Ruiz",
    "Bo Lind",
    "King, Jr.",
  ]);
  // One such line could be anything: left as typed.
  expect(parseNames("Ruiz, Ana")).toEqual(["Ruiz, Ana"]);
});

/* A school on an earlier agreement goes on under it: no tick, and that
 * version is what the new class records. A changed signer accepts today's. */
test("another class under the earlier agreement keeps its version until someone ticks the current one", async () => {
  const school = "11111111-1111-4111-8111-111111111111";
  const start = vi
    .spyOn(pilotApi, "start")
    .mockRejectedValue(new Error("not in this test"));
  queryClient.setQueryData(classAuthorizationOptions(auth, school).queryKey, {
    authorization: {
      signerName: "Rosa Lindqvist",
      signerTitle: null,
      acceptedAt: "2026-11-10T12:00:00.000Z",
      version: "2026-11-06",
    },
    institution: null,
  });
  useStartDraft
    .getState()
    .edit(auth.accountId, { school, className: "Grade 5 Math" });
  await open("/school/start/students", [
    { id: school, name: "Birchwood", kind: "school", demo: false },
  ]);
  expect(screen.getByText(/Covered by your agreement of/)).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBe(null);
  const create = () =>
    act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create class" }));
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
  await create();
  expect(start.mock.lastCall![1].agreementVersion).toBe("2026-11-06");
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("checkbox"));
  });
  await create();
  expect(start.mock.lastCall![1].agreementVersion).toBe(AGREEMENT_VERSION);
  start.mockRestore();
});

test("a school's or district's agreement covers the class: nothing to tick or sign", async () => {
  const school = "11111111-1111-4111-8111-111111111111";
  const start = vi
    .spyOn(pilotApi, "start")
    .mockRejectedValue(new Error("not in this test"));
  queryClient.setQueryData(classAuthorizationOptions(auth, school).queryKey, {
    authorization: null,
    institution: { acceptedAt: "2026-11-10T12:00:00.000Z" },
  });
  useStartDraft
    .getState()
    .edit(auth.accountId, { school, className: "Grade 5 Math" });
  await open("/school/start/students", [
    { id: school, name: "Birchwood", kind: "school", demo: false },
  ]);
  expect(screen.getByText(/Covered by the school’s agreement of/)).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBe(null);
  expect(screen.queryByLabelText("Your name")).toBe(null);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Create class" }));
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  const sent = start.mock.lastCall![1];
  expect(sent.className).toBe("Grade 5 Math");
  for (const key of ["agreementVersion", "authorized", "signerName"])
    expect(sent).not.toHaveProperty(key);
  start.mockRestore();
});

test("a tick kept from before the agreement changed does not accept the new one", async () => {
  const kept = (agreement?: string) => {
    sessionStorage.setItem(
      "amp.school-start",
      JSON.stringify({
        version: 1,
        state: {
          owner: auth.accountId,
          className: "Grade 4 Math",
          authorized: true,
          ...(agreement ? { agreement } : {}),
        },
      }),
    );
    void useStartDraft.persist.rehydrate();
    return useStartDraft.getState();
  };
  for (const earlier of [undefined, "2026-11-06"]) {
    expect(kept(earlier).authorized).toBe(false);
    expect(kept(earlier).className).toBe("Grade 4 Math");
  }
  expect(kept(AGREEMENT_VERSION).authorized).toBe(true);
});

/* The setup's steps stay in the tab's history behind the class they made.
 * Back to one says the class is saved and opens it: never an empty setup
 * that reads as if nothing was kept. */
test("Back to a setup step after the class is made shows the class, never an empty setup", async () => {
  const school = "22222222-2222-4222-8222-222222222222";
  const made = "33333333-3333-4333-8333-333333333333";
  let saved = false;
  const answer = (body: object) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  // The server, once the class exists: the teacher's school and its class.
  vi.stubGlobal("fetch", async (url: string) => {
    if (saved && url === "/api/v1/school/orgs")
      return answer({
        orgs: [
          {
            id: school,
            kind: "school",
            name: "Birchwood Elementary",
            parentId: null,
            timezone: "America/Chicago",
            roles: ["teacher"],
            solo: true,
          },
        ],
      });
    if (saved && url === `/api/v1/school/orgs/${school}/classes?limit=500`)
      return answer({
        classes: [
          {
            id: made,
            orgId: school,
            sessionId: "44444444-4444-4444-8444-444444444444",
            name: "Grade 4 Math",
            courseBands: ["4"],
            gradingKind: "year",
            joinCode: "",
            studentCount: 2,
          },
        ],
      });
    throw new TypeError("not in this test");
  });
  const start = vi.spyOn(pilotApi, "start").mockImplementation(async () => {
    saved = true;
    return { orgId: school, classId: made };
  });
  useStartDraft.getState().edit(auth.accountId, {
    schoolName: "Birchwood Elementary",
    className: "Grade 4 Math",
    names: "Ana Ruiz\nBo Lind",
    authorized: true,
  });
  const router = await open("/school/start/students");
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Create class with 2 students" }),
    );
    await settle();
  });
  const today = `/school/${school}/classes/${made}/today`;
  expect(router.state.location.pathname).toBe(today);

  // The browser's Back: the step the class was made on.
  await act(async () => {
    router.history.back();
    await settle();
  });
  expect(router.state.location.pathname).toBe("/school/start/students");
  const saidSaved = () => {
    expect(
      screen.getByRole("heading", { name: "Grade 4 Math is set up" }),
    ).toBeTruthy();
    expect(screen.getByText("2 students at Birchwood Elementary")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Open your class" })
        .getAttribute("href"),
    ).toBe(today);
    // Nothing that asks for the class again.
    expect(screen.queryByRole("link", { name: "Name your class" })).toBe(null);
    expect(screen.queryByLabelText(/^Student names/)).toBe(null);
    expect(screen.queryByLabelText("Class name")).toBe(null);
    expect(screen.queryByRole("button", { name: /Create class/ })).toBe(null);
  };
  saidSaved();

  // The step before it says the same.
  await act(async () => {
    await router.navigate({ to: "/school/start" });
    await settle();
  });
  saidSaved();
  // A refresh of the step keeps it (this tab's own storage), with no
  // student's name written to the device.
  const kept = sessionStorage.getItem("amp.school-start") ?? "";
  expect(JSON.parse(kept).state.made).toEqual({ orgId: school, classId: made });
  expect(kept).not.toMatch(/Ana|Ruiz|Lind/);

  // Another class is one press away, and starts empty at the same school.
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Set up another class" }),
    );
    await settle();
  });
  expect(router.state.location.pathname).toBe("/school/start");
  expect((screen.getByLabelText("Class name") as HTMLInputElement).value).toBe(
    "",
  );
  expect(screen.queryByRole("link", { name: "Open your class" })).toBe(null);
  expect(start).toHaveBeenCalledTimes(1);
  start.mockRestore();
});

test("what the setup made is the account's own: another account starts empty", async () => {
  useStartDraft.getState().finish("amp|someone-else", {
    orgId: "22222222-2222-4222-8222-222222222222",
    classId: "33333333-3333-4333-8333-333333333333",
  });
  await open("/school/start");
  expect(screen.getByLabelText("Class name")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Open your class" })).toBe(null);
});

/* A class list from a file. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 25));
async function students(names = "") {
  useStartDraft.getState().edit(auth.accountId, {
    schoolName: "Birchwood Elementary",
    className: "Grade 4 Math",
    authorized: true,
    names,
  });
  return open("/school/start/students");
}
/** A file whose bytes arrive when the test says so. */
function slowFile(text: string) {
  const file = new File([text], "list.csv", { type: "text/csv" });
  const bytes = new TextEncoder().encode(text);
  let arrive = () => {};
  file.arrayBuffer = () =>
    new Promise((resolve) => {
      arrive = () => resolve(bytes.buffer as ArrayBuffer);
    });
  return { file, arrive: () => arrive() };
}
const box = () =>
  screen.getByLabelText(/^Student names/) as HTMLTextAreaElement;
const createButton = () => screen.getByRole("button", { name: /Create class/ });
const pick = (file: File) =>
  fireEvent.change(screen.getByLabelText("Choose a class list"), {
    target: { files: [file] },
  });
async function chooseFile(text: string) {
  const { file, arrive } = slowFile(text);
  await act(async () => {
    pick(file);
    await settle();
    arrive();
    await settle();
  });
}

test("while a file is read the names can't be edited and the class can't be made", async () => {
  await students("Cy Park");
  const { file, arrive } = slowFile("ID,Name\n1,Ana Ruiz\n");
  await act(async () => {
    pick(file);
    await settle();
  });
  expect(box().readOnly).toBe(true);
  expect(createButton().hasAttribute("disabled")).toBe(true);
  await act(async () => {
    arrive();
    await settle();
  });
  expect(box().readOnly).toBe(false);
  expect(box().value).toBe("Cy Park\nAna Ruiz");
  expect(createButton().hasAttribute("disabled")).toBe(false);
});

test("a list waiting for the teacher to say which class is hers holds the class back", async () => {
  await students("Cy Park");
  await chooseFile("Name,Class\nAna Ruiz,Period 1\nBo Lind,Period 2\n");
  const create = screen.getByRole("button", {
    name: /Create class/,
    hidden: true,
  });
  expect(create.hasAttribute("disabled")).toBe(true);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Period 2/ }));
    await settle();
  });
  expect(box().value).toBe("Cy Park\nBo Lind");
  expect(createButton().hasAttribute("disabled")).toBe(false);
});

test("a read that ends after the teacher left the step, or signed in as someone else, is dropped", async () => {
  const router = await students("Cy Park");
  const left = slowFile("Name\nAna Ruiz\n");
  await act(async () => {
    pick(left.file);
    await settle();
    await router.navigate({ to: "/school/start" });
    await settle();
    left.arrive();
    await settle();
  });
  expect(useStartDraft.getState().names).toBe("Cy Park");
  await act(async () => {
    await router.navigate({ to: "/school/start/students" });
    await settle();
  });
  const other = slowFile("Name\nAna Ruiz\n");
  await act(async () => {
    pick(other.file);
    await settle();
    const someoneElse = { ...auth, accountId: "amp|someone-else" };
    queryClient.setQueryData(sessionOptions.queryKey, someoneElse);
    other.arrive();
    await settle();
  });
  expect(useStartDraft.getState().owner).toBe(auth.accountId);
  expect(useStartDraft.getState().names).toBe("Cy Park");
});

test("a second file replaces the first one's names and keeps those typed by hand", async () => {
  const router = await students("Cy Park");
  await chooseFile("ID,Name\n1,Ana Ruiz\n2,Bo Lind\n");
  expect(box().value).toBe("Cy Park\nAna Ruiz\nBo Lind");
  // The same after a look at the step before.
  await act(async () => {
    await router.navigate({ to: "/school/start" });
    await router.navigate({ to: "/school/start/students" });
    await settle();
  });
  await chooseFile("ID,Name\n3,Di Ode\n");
  expect(box().value).toBe("Cy Park\nDi Ode");
  expect(screen.getByText(/^1 name and IDs read/)).toBeTruthy();
  expect(useStartDraft.getState().listed).toEqual([
    { name: "Di Ode", identifier: "3" },
  ]);
});

test("one ID on two names: the teacher is told the rows and answers before anything is added", async () => {
  await students("Cy Park");
  const clash = "ID,Name\n7,Ana Ruiz\n8,Di Ode\n7,Bo Lind\n";
  await chooseFile(clash);
  expect(screen.getByText("Student ID 7 has two names.")).toBeTruthy();
  expect(screen.getByText("Row 2")).toBeTruthy();
  expect(screen.getByText("Row 4")).toBeTruthy();
  expect(useStartDraft.getState().names).toBe("Cy Park");
  expect(
    screen
      .getByRole("button", { name: /Create class/, hidden: true })
      .hasAttribute("disabled"),
  ).toBe(true);
  // Put away to correct the file: nothing was added, and the step says why.
  await act(async () => {
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await settle();
  });
  expect(box().value).toBe("Cy Park");
  expect(
    screen.getByText(/Student ID 7 has two names \(rows 2 and 4\)/),
  ).toBeTruthy();
  // Or both are students of hers.
  await chooseFile(clash);
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Add 3 students without that ID" }),
    );
    await settle();
  });
  expect(box().value).toBe("Cy Park\nAna Ruiz\nDi Ode\nBo Lind");
  expect(useStartDraft.getState().listed).toEqual([
    { name: "Ana Ruiz" },
    { name: "Di Ode", identifier: "8" },
    { name: "Bo Lind" },
  ]);
  expect(createButton().hasAttribute("disabled")).toBe(false);
});
