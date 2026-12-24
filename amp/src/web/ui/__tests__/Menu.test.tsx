import { afterEach, beforeAll, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Menu, MenuItem } from "../Menu";

beforeAll(() => {
  // jsdom lacks the layout observers Radix's positioning uses.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

function Fixture({ onManage = () => {} }: { onManage?: () => void }) {
  return (
    <>
      <Menu label="Account" aria-label="Account menu">
        <MenuItem onSelect={onManage}>Manage account</MenuItem>
        <MenuItem onSelect={() => {}}>Change birth year</MenuItem>
        <MenuItem onSelect={() => {}}>Sign out</MenuItem>
      </Menu>
      <p>Outside</p>
    </>
  );
}

// While the menu is open it is modal: the rest of the page, the trigger
// included, is inert and hidden from assistive technology until it closes.
const trigger = () =>
  screen.getByRole("button", { name: "Account menu", hidden: true });
const menu = () => screen.queryByRole("menu", { name: "Account menu" });
const focused = () => document.activeElement?.textContent;

test("the closed trigger is a named button that opens a menu", () => {
  render(<Fixture />);
  expect(screen.getByRole("button", { name: "Account menu" })).toBeTruthy();
  expect(menu()).toBeNull();
});

test("the trigger announces a closed, then open, menu of menu items", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<Fixture />);
  expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(trigger().textContent).toContain("Account");
  await user.click(trigger());
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
  expect(trigger().getAttribute("aria-controls")).toBe(menu()?.id);
  expect(menu()).toBeTruthy();
  expect(
    screen.getAllByRole("menuitem").map((item) => item.textContent),
  ).toEqual(["Manage account", "Change birth year", "Sign out"]);
});

test("an outside click closes the menu and returns focus to the trigger", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<Fixture />);
  await user.click(trigger());
  expect(menu()).toBeTruthy();
  await user.click(screen.getByText("Outside"));
  await waitFor(() => expect(menu()).toBeNull());
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger());
});

test("Escape closes the menu and returns focus to the trigger", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<Fixture />);
  trigger().focus();
  await user.keyboard("{Enter}");
  await waitFor(() => expect(focused()).toBe("Manage account"));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(menu()).toBeNull());
  expect(document.activeElement).toBe(trigger());
});

test("the trigger toggles the menu closed", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<Fixture />);
  await user.click(trigger());
  expect(menu()).toBeTruthy();
  await user.click(trigger());
  await waitFor(() => expect(menu()).toBeNull());
});

test("arrows, Home, End and type-ahead move between items; choosing one closes", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const onManage = vi.fn();
  render(<Fixture onManage={onManage} />);
  trigger().focus();
  await user.keyboard("{ArrowDown}");
  await waitFor(() => expect(focused()).toBe("Manage account"));
  await user.keyboard("{ArrowDown}");
  expect(focused()).toBe("Change birth year");
  await user.keyboard("{End}");
  expect(focused()).toBe("Sign out");
  await user.keyboard("{ArrowDown}");
  expect(focused()).toBe("Manage account");
  await user.keyboard("{End}{Home}");
  expect(focused()).toBe("Manage account");
  await user.keyboard("s");
  expect(focused()).toBe("Sign out");
  await user.keyboard("{Home}{Enter}");
  expect(onManage).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(menu()).toBeNull());
  expect(document.activeElement).toBe(trigger());
});

// A finger that lands on the button may be starting a scroll. The menu
// waits for it to lift there (the click); a scroll that begins on the button
// takes the touch away (pointercancel, and no click) and opens nothing.
const finger = { pointerType: "touch", button: 0, isPrimary: true };

test("a finger that starts a scroll on the trigger opens nothing", () => {
  render(<Fixture />);
  fireEvent.pointerDown(trigger(), finger);
  expect(menu()).toBeNull();
  fireEvent.pointerCancel(trigger(), finger);
  expect(menu()).toBeNull();
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
});

test("a finger's tap on the trigger opens the menu when it lifts", async () => {
  render(<Fixture />);
  fireEvent.pointerDown(trigger(), finger);
  expect(menu()).toBeNull();
  fireEvent.pointerUp(trigger(), finger);
  fireEvent.click(trigger());
  await waitFor(() => expect(menu()).toBeTruthy());
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
});

test("a press with no pointer before it (a screen reader's) opens the menu", async () => {
  render(<Fixture />);
  fireEvent.click(trigger());
  await waitFor(() => expect(menu()).toBeTruthy());
});

test("a mouse still opens it as the button goes down, once", async () => {
  render(<Fixture />);
  fireEvent.pointerDown(trigger(), { pointerType: "mouse", button: 0 });
  await waitFor(() => expect(menu()).toBeTruthy());
  fireEvent.pointerUp(trigger(), { pointerType: "mouse", button: 0 });
  fireEvent.click(trigger(), { detail: 1 });
  // The click that ends the press does not close what the press opened.
  await new Promise((done) => setTimeout(done, 20));
  expect(menu()).toBeTruthy();
});

test("a mouse that came up off the trigger does not take the next press with it", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<Fixture />);
  // Down on the button, up elsewhere: the menu is open and no click came.
  fireEvent.pointerDown(trigger(), { pointerType: "mouse", button: 0 });
  await waitFor(() => expect(menu()).toBeTruthy());
  await user.keyboard("{Escape}");
  await waitFor(() => expect(menu()).toBeNull());
  // A screen reader's press: a click with no pointer.
  fireEvent.click(trigger());
  await waitFor(() => expect(menu()).toBeTruthy());
});

test("a Ctrl-click opens nothing", async () => {
  render(<Fixture />);
  const held = { pointerType: "mouse", button: 0, ctrlKey: true };
  fireEvent.pointerDown(trigger(), held);
  fireEvent.pointerUp(trigger(), held);
  fireEvent.click(trigger(), { detail: 1, ctrlKey: true });
  await new Promise((done) => setTimeout(done, 20));
  expect(menu()).toBeNull();
});

test("a Ctrl-click opens nothing though Ctrl is let go before the button", async () => {
  render(<Fixture />);
  fireEvent.pointerDown(trigger(), {
    pointerType: "mouse",
    button: 0,
    ctrlKey: true,
  });
  fireEvent.pointerUp(trigger(), { pointerType: "mouse", button: 0 });
  fireEvent.click(trigger(), { detail: 1 });
  await new Promise((done) => setTimeout(done, 20));
  expect(menu()).toBeNull();
  // The next press with no pointer still opens it.
  fireEvent.click(trigger());
  await waitFor(() => expect(menu()).toBeTruthy());
});

test("a busy trigger opens nothing", async () => {
  render(
    <Menu label="Download" aria-label="Download menu" busy>
      <MenuItem onSelect={() => {}}>As a file</MenuItem>
    </Menu>,
  );
  const button = screen.getByRole("button", { name: "Download menu" });
  fireEvent.pointerDown(button, { pointerType: "mouse", button: 0 });
  fireEvent.pointerDown(button, finger);
  fireEvent.click(button);
  await new Promise((done) => setTimeout(done, 20));
  expect(screen.queryByRole("menu")).toBeNull();
});
