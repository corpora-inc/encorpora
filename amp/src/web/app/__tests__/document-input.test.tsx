/**
 * What the whole document listens for (app/document-input.ts) starts with the
 * app, so a screen that never loads practice (sign-in, a school's page) has it
 * too: focus rings follow the input in use, and typeset math copies as text.
 */
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import type { ReactNode } from "react";

const loaded = vi.hoisted(() => ({ practice: false }));
vi.mock("../LegacyApp", () => {
  loaded.practice = true;
  return { LegacyApp: () => null };
});
vi.mock("../RouterView", () => ({ RouterView: () => null }));
vi.mock("../providers", () => ({
  Providers: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../document-runtime", () => ({
  reportRender: () => () => {},
  startDocumentRuntime: () => ({ engagement: { navigate: () => {} } }),
}));
vi.mock("../../lib/student-activity", () => ({
  startStudentActivity: () => ({ navigate: () => {} }),
  startLearnerActivity: () => ({ navigate: () => {} }),
}));

const input = () => document.documentElement.dataset.input;
const press = (key: string) =>
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true }),
  );
const tap = () =>
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));

beforeAll(async () => {
  document.body.innerHTML = '<div id="root"></div>';
  history.replaceState(null, "", "/sign-in");
  const { bootApp } = await import("../boot");
  bootApp();
  await vi.dynamicImportSettled();
}, 120_000);
afterAll(() => {
  document.body.innerHTML = "";
  delete document.documentElement.dataset.input;
});

test("focus rings follow the input in use, without practice loaded", () => {
  tap();
  expect(input()).toBe("pointer");
  press("Shift");
  expect(input()).toBe("pointer");
  press("Tab");
  expect(input()).toBe("keyboard");
  tap();
  expect(input()).toBe("pointer");
  expect(loaded.practice).toBe(false);
});

function copy(html: string) {
  const text = document.createElement("p");
  text.innerHTML = html;
  document.body.append(text);
  getSelection()!.selectAllChildren(text);
  const setData = vi.fn();
  const event = Object.assign(
    new Event("copy", { bubbles: true, cancelable: true }),
    { clipboardData: { setData } },
  );
  text.dispatchEvent(event);
  text.remove();
  return { setData, prevented: event.defaultPrevented };
}

test("typeset math copies as its plain text; other text is the browser's", () => {
  const math = copy(
    'Add <span class="math" data-plain="1/2"><span class="katex"><span class="katex-html">12</span></span></span> and 3.',
  );
  expect(math.setData).toHaveBeenCalledWith("text/plain", "Add 1/2 and 3.");
  expect(math.prevented).toBe(true);
  const plain = copy("Only words.");
  expect(plain.setData).not.toHaveBeenCalled();
  expect(plain.prevented).toBe(false);
  expect(loaded.practice).toBe(false);
});
