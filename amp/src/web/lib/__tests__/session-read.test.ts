// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppError } from "../AppError";
import { noteSignedIn } from "../session-hint";
import {
  askUntilRead,
  isSessionUnread,
  PATIENT,
  sessionUnread,
} from "../session-read";

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
});
afterEach(() => void vi.useRealTimers());

const down = new AppError("unavailable", "x", true, null, null, 503);

test("a passing failure is asked again through a server's restart", () => {
  noteSignedIn(true);
  expect(PATIENT.retry(1, down)).toBe(true);
  expect(PATIENT.retry(2, down)).toBe(false);
  expect(PATIENT.retry(0, new TypeError("Failed to fetch"))).toBe(true);
  expect(PATIENT.retry(0, sessionUnread(down))).toBe(true);
  expect([0, 1].map(PATIENT.retryDelay)).toEqual([1000, 2000]);
});

test("a refusal is an answer: it is never asked again", () => {
  const refused = new AppError("authentication", "x", false, null, null, 401);
  expect(PATIENT.retry(0, refused)).toBe(false);
});

test("a visitor with no account here waits one more ask for the landing page", () => {
  expect(PATIENT.retry(0, down)).toBe(true);
  expect(PATIENT.retry(1, down)).toBe(false);
  history.replaceState(null, "", "/family");
  expect(PATIENT.retry(1, down)).toBe(true);
});

test("the failure says AMP couldn't be reached, once", () => {
  const failure = sessionUnread(new Error("500"));
  expect(isSessionUnread(failure)).toBe(true);
  expect(sessionUnread(failure)).toBe(failure);
  expect(isSessionUnread(down)).toBe(false);
});

test("it keeps asking until it is answered, one asker at a time", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const ask = vi
    .fn<() => Promise<unknown>>()
    .mockRejectedValueOnce(down)
    .mockResolvedValue(null);
  const first = askUntilRead(ask);
  expect(askUntilRead(ask)).toBe(first);
  await vi.advanceTimersByTimeAsync(3000);
  expect(ask).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(6000);
  await first;
  expect(ask).toHaveBeenCalledTimes(2);
});
