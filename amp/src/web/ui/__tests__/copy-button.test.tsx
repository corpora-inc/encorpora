/** The one copy button (ui/CopyButton.tsx): it copies, says so in place, and
 * when the clipboard refuses shows the text to copy by hand. */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CopyButton } from "../CopyButton";

const clipboard = navigator.clipboard;
const setClipboard = (value: unknown) =>
  Object.defineProperty(navigator, "clipboard", { configurable: true, value });
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setClipboard(clipboard);
});
const press = () => act(async () => screen.getByRole("button").click());
const said = () =>
  document.querySelector('button [aria-live="polite"]')?.textContent;

test("it copies, says Copied, then offers the copy again", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  setClipboard({ writeText });
  render(<CopyButton text="https://a.test/x" label="Copy link" />);
  const button = screen.getByRole("button");
  await press();
  expect(writeText).toHaveBeenCalledWith("https://a.test/x");
  expect(said()).toBe("Copied");
  expect(button.dataset.done).toBe("copied");
  // A second copy holds its word for its own full time.
  await act(async () => vi.advanceTimersByTime(2000));
  await press();
  await act(async () => vi.advanceTimersByTime(2000));
  expect(said()).toBe("Copied");
  await act(async () => vi.advanceTimersByTime(400));
  expect(said()).toBe("Copy link");
  expect(button.dataset.done).toBeUndefined();
});

test("a clipboard that refuses, or isn't there: the text, to copy by hand", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const value of [
    { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    undefined,
  ]) {
    setClipboard(value);
    render(<CopyButton text="ABC 123" label="Copy code" />);
    await press();
    expect(
      screen.getByLabelText<HTMLInputElement>("Select it and copy").value,
    ).toBe("ABC 123");
    expect(said()).toBe("Copy code");
    expect(warn).toHaveBeenCalled();
    cleanup();
    warn.mockClear();
  }
});
