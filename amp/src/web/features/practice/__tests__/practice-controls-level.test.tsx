import "../celebration/__tests__/css-stub";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { queryClient } from "../../../lib/query";
import { CurriculumDetailsFixture } from "../../curriculum/CurriculumDetails";
import { PracticeControls } from "../PracticeControls";

/*
 * The practice menu names the learner's grade level only where grade levels
 * are on: hidden for a child until a grown-up turns them on.
 */
const server = vi.hoisted(() => ({
  gradeLevelShown: false,
  studentDevice: false,
}));
vi.mock("../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../lib/api")>()),
  request: vi.fn(async () => ({
    revision: 1,
    epoch: 0,
    workingTogether: false,
    focusSkillId: null,
    gradeLevelShown: server.gradeLevelShown,
    strandStarts: {},
    look: null,
    effectiveLook: "calm",
    lookLocked: false,
    lookLockedBy: null,
  })),
}));
vi.mock("../../../lib/student-device", () => ({
  isStudentDevice: () => server.studentDevice,
}));

beforeEach(() => {
  queryClient.clear();
  server.gradeLevelShown = false;
  server.studentDevice = false;
});
afterEach(cleanup);

function view(shown = true) {
  render(
    <QueryClientProvider client={queryClient}>
      <CurriculumDetailsFixture shown={shown}>
        <PracticeControls
          scope={{ identity: "account-1", learnerId: "pip" }}
          practicing={{
            name: "Pip",
            filter: null,
            skillTitle: () => undefined,
            level: 4.6,
          }}
          apply={async () => {}}
          busy={false}
        />
      </CurriculumDetailsFixture>
    </QueryClientProvider>,
  );
}
/** Whether the level shows once the practice state has been read. */
const levelShown = async () => {
  await vi.waitFor(() =>
    expect(queryClient.getQueryCache().getAll()[0]?.state.data).toBeTruthy(),
  );
  await screen.findByText("Pip");
  return screen.queryByText("Level") !== null;
};

test("a child's level stays hidden until a grown-up turns it on", async () => {
  view();
  // Never named while the state is still on its way.
  expect(screen.queryByText("Level")).toBeNull();
  expect(await levelShown()).toBe(false);
  cleanup();
  queryClient.clear();
  server.gradeLevelShown = true;
  view();
  expect(await levelShown()).toBe(true);
});

test("on a student's own device, the level follows what /me resolved", async () => {
  server.studentDevice = true;
  // A school whose class shows levels: shown, though no grown-up chose.
  view(true);
  expect(await levelShown()).toBe(true);
  cleanup();
  queryClient.clear();
  view(false);
  expect(await levelShown()).toBe(false);
});
