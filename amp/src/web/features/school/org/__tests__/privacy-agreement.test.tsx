import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import {
  AGREEMENT_VERSION,
  agreements,
  currentAgreement,
} from "../../../../../schools/agreement";
import type { PrivacyResponse } from "../../../../../schools/org-contracts";

const acceptAgreement = vi.fn(async () => ({}));
vi.mock("../../api", async (original) => ({
  ...(await original<object>()),
  currentSession: () => ({ accountId: "amp|head", token: "synthetic" }),
  refreshSchool: vi.fn(async () => undefined),
  school: { acceptAgreement },
}));
const { Agreement } = await import("../PrivacyScreen");

const EARLIER = "2026-11-06";
const O = "11111111-1111-4111-8111-111111111111";
const show = (
  version: string | null,
  { canAccept = true, signedBy = null as string | null } = {},
) =>
  render(
    <Agreement
      orgId={O}
      orgName="Cedar School"
      canAccept={canAccept}
      data={
        {
          agreement: version && {
            version,
            signerName: "Ruth Adeyemi",
            signerTitle: null,
            acceptedAt: "2026-11-10T12:00:00.000Z",
            signedBy,
          },
        } as PrivacyResponse
      }
    />,
  );
const research = /share data in that form with researchers/;

afterEach(() => {
  cleanup();
  acceptAgreement.mockClear();
});

test("a school on the earlier version reads its own text, and may accept the new one", async () => {
  show(EARLIER);
  expect(screen.getByText(/Accepted by Ruth Adeyemi/)).toBeTruthy();
  expect(screen.getByText(/A newer version is available/)).toBeTruthy();
  expect(screen.getByText(currentAgreement.adds!)).toBeTruthy();

  fireEvent.click(
    screen.getByRole("button", { name: "Read the full agreement" }),
  );
  let sheet = await screen.findByRole("dialog");
  expect(within(sheet).getByText(`Version ${EARLIER}`)).toBeTruthy();
  expect(within(sheet).queryByText(research)).toBeNull();
  expect(
    within(sheet).getByText(
      agreements.get(EARLIER)!.sections[1]!.paragraphs[2]!,
    ),
  ).toBeTruthy();
  cleanup();

  show(EARLIER);
  fireEvent.click(screen.getByRole("button", { name: "Read the new version" }));
  sheet = await screen.findByRole("dialog");
  expect(within(sheet).getByText(`Version ${AGREEMENT_VERSION}`)).toBeTruthy();
  expect(within(sheet).getByText(research)).toBeTruthy();
  cleanup();

  show(EARLIER);
  fireEvent.change(screen.getByLabelText("Your name"), {
    target: { value: "Ruth Adeyemi" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Accept the new version" }),
  );
  await vi.waitFor(() =>
    expect(acceptAgreement).toHaveBeenCalledWith(expect.anything(), O, {
      version: AGREEMENT_VERSION,
      signerName: "Ruth Adeyemi",
    }),
  );
});

test("no offer to someone who can't accept, under another org's agreement, or on the current version", () => {
  for (const [version, options] of [
    [EARLIER, { canAccept: false }],
    [EARLIER, { signedBy: "Cedar District" }],
    [AGREEMENT_VERSION, {}],
  ] as const) {
    show(version, options);
    expect(screen.queryByText(/A newer version/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Accept/ })).toBeNull();
    cleanup();
  }
  show(null);
  expect(
    screen.getByRole("button", { name: "Accept the agreement" }),
  ).toBeTruthy();
});
