import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PersonaSwitcher } from "../PersonaSwitcher";

vi.mock("../../../auth", () => ({ accessSession: async () => null }));

/* `/dev/personas`: "Signed out: the pitch" is the pitch as a visitor meets
   it, so whoever the preview has signed in signs out before it opens. */

let calls: string[];
beforeEach(() => {
  calls = [];
  localStorage.setItem("amp:last-learner", "pip");
  localStorage.setItem("amp.dev.avatar-look", "bloom");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return Response.json({});
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

test("Signed out: the pitch signs the current persona out, then opens fresh", async () => {
  render(<PersonaSwitcher />);
  fireEvent.click(screen.getByRole("link", { name: "Signed out: the pitch" }));
  await waitFor(() => expect(calls).toContain("/api/auth/sign-out"));
  // This device's memory of the last person goes with them.
  await waitFor(() => expect(localStorage.getItem("amp:last-learner")).toBeNull());
  // A development setting is the developer's, not the person's: it stays.
  expect(localStorage.getItem("amp.dev.avatar-look")).toBe("bloom");
});
