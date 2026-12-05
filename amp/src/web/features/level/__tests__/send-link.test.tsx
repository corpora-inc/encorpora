import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { track } from "../../../lib/analytics";
import { firstResultViewer } from "../first-result";
import {
  GROWN_UP_LINK,
  GROWN_UP_MAIL,
  GROWN_UP_SHARE,
  GROWN_UP_TEXT,
} from "../grown-up-message";
import { useSendLink } from "../SendLink";

/** The button and its panel, as the grown-up view places them. */
function SendLink({ label = "Send a link" }: { label?: string }) {
  const send = useSendLink({ label });
  return (
    <>
      {send.panel}
      {send.button}
    </>
  );
}

vi.mock("../../../lib/analytics");

const share = navigator.share;
const canShare = navigator.canShare;
const clipboard = navigator.clipboard;
const fetchBefore = globalThis.fetch;
const requests = vi.fn();

const setNavigator = (key: string, value: unknown) =>
  Object.defineProperty(navigator, key, { value, configurable: true });

beforeEach(() => {
  vi.mocked(track).mockReset();
  requests.mockReset();
  // Nothing goes to AMP: no request, and no event either.
  globalThis.fetch = requests as unknown as typeof fetch;
  setNavigator("canShare", undefined);
});
afterEach(() => {
  cleanup();
  globalThis.fetch = fetchBefore;
  setNavigator("share", share);
  setNavigator("canShare", canShare);
  setNavigator("clipboard", clipboard);
  vi.restoreAllMocks();
});

test("one fixed message about AMP, no result, no name, AMP's home page with nothing after it", () => {
  expect(GROWN_UP_LINK).toBe("https://amp.corpora.inc/");
  expect(GROWN_UP_TEXT).toBe(
    "AMP finds a learner’s level in each part of math and picks every next problem from it. https://amp.corpora.inc/",
  );
  expect(GROWN_UP_SHARE).toEqual({
    title: "AMP math practice",
    text: "AMP finds a learner’s level in each part of math and picks every next problem from it.",
    url: "https://amp.corpora.inc/",
  });
  // A draft with no address: AMP never learns where it went.
  expect(GROWN_UP_MAIL).toBe(
    "mailto:?subject=AMP%20math%20practice&body=AMP%20finds%20a%20learner%E2%80%99s%20level%20in%20each%20part%20of%20math%20and%20picks%20every%20next%20problem%20from%20it.%20https%3A%2F%2Famp.corpora.inc%2F",
  );
  // Nothing about this learner: no grade, no result, no price, no query.
  expect(GROWN_UP_TEXT).not.toMatch(/\bGr(ade)? ?\d|\d+ (of|right)|\$|\?.*=/i);
});

test("with a share sheet: it opens with the message, and closing it says nothing", async () => {
  const sheet = vi.fn().mockResolvedValue(undefined);
  setNavigator("share", sheet);
  render(<SendLink />);
  const button = screen.getByText("Send a link");
  expect(button.closest("button")?.hasAttribute("aria-expanded")).toBe(false);
  await act(async () => button.click());
  expect(sheet).toHaveBeenCalledWith(GROWN_UP_SHARE);
  // Nothing after the sheet closes: AMP can't know it was sent.
  expect(document.querySelector("[data-send-panel]")).toBeNull();
  expect(document.body.textContent).not.toMatch(/sent|copied/i);
  expect(requests).not.toHaveBeenCalled();
  expect(track).not.toHaveBeenCalled();
});

test("a share sheet the child closes: no panel, no error", async () => {
  const error = vi.spyOn(console, "error");
  setNavigator(
    "share",
    vi.fn().mockRejectedValue(new DOMException("closed", "AbortError")),
  );
  render(<SendLink />);
  await act(async () => screen.getByText("Send a link").click());
  expect(track).not.toHaveBeenCalled();
  expect(document.querySelector("[data-send-panel]")).toBeNull();
  expect(error).not.toHaveBeenCalled();
});

test("a share sheet that won't open: the panel instead, and the failure is logged", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  setNavigator(
    "share",
    vi.fn().mockRejectedValue(new DOMException("no", "NotAllowedError")),
  );
  render(<SendLink />);
  await act(async () => screen.getByText("Send a link").click());
  expect(error).toHaveBeenCalled();
  expect(document.querySelector("[data-send-panel]")).toBeTruthy();
  expect(track).not.toHaveBeenCalled();
});

test("without a share sheet: a panel in place with the message, Copy and Open email", async () => {
  setNavigator("share", undefined);
  const writeText = vi.fn().mockResolvedValue(undefined);
  setNavigator("clipboard", { writeText });
  render(<SendLink />);
  const button = screen.getByText("Send a link").closest("button")!;
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(document.querySelector("[data-send-panel]")).toBeNull();
  await act(async () => button.click());
  expect(button.getAttribute("aria-expanded")).toBe("true");
  const panel = document.querySelector("[data-send-panel]")!;
  expect(button.getAttribute("aria-controls")).toBe(panel.id);
  expect(panel.querySelector("[data-send-message]")?.textContent).toBe(
    GROWN_UP_TEXT,
  );
  // Nothing to type: the sender chooses where it goes in their own app.
  expect(panel.querySelector("input, textarea")).toBeNull();
  const mail = panel.querySelector<HTMLAnchorElement>("[data-send-mail]")!;
  expect(mail.textContent).toBe("Open email");
  expect(mail.getAttribute("href")).toBe(GROWN_UP_MAIL);
  mail.addEventListener("click", (event) => event.preventDefault());
  await act(async () => mail.click());

  const said = () =>
    panel.querySelector("[data-send-copy] [data-shown]")?.textContent;
  expect(said()).toBe("Copy");
  await act(async () =>
    panel.querySelector<HTMLButtonElement>("[data-send-copy]")!.click(),
  );
  expect(writeText).toHaveBeenCalledWith(GROWN_UP_TEXT);
  // Said in place, in the button's own size, and to a screen reader.
  expect(said()).toBe("Copied.");
  expect(panel.querySelector('[role="status"]')?.textContent).toBe(
    "Message copied",
  );
  expect(document.body.textContent).not.toMatch(/sent/i);
  expect(requests).not.toHaveBeenCalled();
  expect(track).not.toHaveBeenCalled();

  // Tapping it again folds the panel away.
  await act(async () => button.click());
  expect(document.querySelector("[data-send-panel]")).toBeNull();
});

test("a clipboard that refuses: the message is selected to copy by hand", async () => {
  setNavigator("share", undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  setNavigator("clipboard", {
    writeText: vi.fn().mockRejectedValue(new Error("denied")),
  });
  render(<SendLink label="Send me a link" />);
  await act(async () => screen.getByText("Send me a link").click());
  await act(async () =>
    document.querySelector<HTMLButtonElement>("[data-send-copy]")!.click(),
  );
  expect(
    document.querySelector("[data-send-copy] [data-shown]")?.textContent,
  ).toBe("Selected.");
  expect(getSelection()?.toString()).toBe(GROWN_UP_TEXT);
  expect(track).not.toHaveBeenCalled();
});

test("a class student's session never shows it: their result has no sheet at all", () => {
  // Only a family's child's sheet has a grown-up view (FirstResult.tsx); a
  // school class's student gets no viewer, so no result sheet.
  const base = { native: false, familyStudent: false, learner: {} };
  expect(firstResultViewer({ ...base, student: true })).toBeNull();
  expect(
    firstResultViewer({ ...base, student: true, familyStudent: true }),
  ).toBe("child");
});
