import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { tipRow, TipZone } from "../teacher-shared";

afterEach(cleanup);

const DAYS = ["Mon: 5 min", "Tue: no practice", "Wed: 12 min"];
/** Each mark is 20 px wide: Mon at 0, Tue at 20, Wed at 40; a fourth, still
 * ahead, has no tip. No finger presses 20 px. */
function Chart() {
  return (
    <>
      <TipZone>
        <div role="group" aria-label="Practice time" {...tipRow}>
          {DAYS.map((day) => (
            <span key={day} role="img" aria-label={day} data-tip={day} />
          ))}
          <span aria-hidden="true" data-ahead="" />
        </div>
      </TipZone>
      <p>Outside</p>
    </>
  );
}
function mount() {
  render(<Chart />);
  const row = screen.getByRole("group", { name: "Practice time" });
  [...row.children].forEach((mark, index) => {
    mark.getBoundingClientRect = () =>
      ({
        left: index * 20,
        right: index * 20 + 20,
        width: 20,
        top: 0,
        bottom: 80,
        height: 80,
      }) as DOMRect;
  });
  return row;
}
const tip = () => document.querySelector("[data-tip-open]")?.textContent;
const finger = {
  pointerType: "touch",
  pointerId: 1,
  isPrimary: true,
  buttons: 1,
};
function tap(target: Element, clientX: number) {
  fireEvent.pointerDown(target, { ...finger, clientX });
  fireEvent.pointerUp(target, { ...finger, clientX });
  fireEvent.click(target, { clientX, detail: 1 });
}

test("the row is the one stop; a mark is not", () => {
  const row = mount();
  expect(row.getAttribute("tabindex")).toBe("0");
  for (const mark of row.children)
    expect(mark.getAttribute("tabindex")).toBeNull();
});

test("a finger's tap on the row shows the nearest mark's tip, wherever it lands", () => {
  const row = mount();
  // On the row itself, between marks and nearest Tuesday's middle (30).
  tap(row, 33);
  expect(tip()).toBe("Tue: no practice");
  tap(row, 52);
  expect(tip()).toBe("Wed: 12 min");
  // On Monday's mark, but nearer Tuesday's middle than Monday's (10): the
  // finger's place decides, not the element it happened to cover.
  tap(row.children[0]!, 21);
  expect(tip()).toBe("Tue: no practice");
});

test("a tap on the same day again closes its tip; on another, moves it", () => {
  const row = mount();
  tap(row, 8);
  expect(tip()).toBe("Mon: 5 min");
  tap(row, 12);
  expect(tip()).toBeUndefined();
  tap(row, 12);
  tap(row, 52);
  expect(tip()).toBe("Wed: 12 min");
});

test("a day still ahead has no tip: a tap past the last day shows the last", () => {
  const row = mount();
  tap(row.children[3]!, 75);
  expect(tip()).toBe("Wed: 12 min");
});

test("a finger slid along the row takes the tip with it, and lifting keeps it", () => {
  const row = mount();
  const mark = row.children[0]!;
  fireEvent.pointerDown(mark, { ...finger, clientX: 8 });
  // Not yet a slide: nothing shows before the finger lifts or moves across.
  fireEvent.pointerMove(mark, { ...finger, clientX: 10 });
  expect(tip()).toBeUndefined();
  // A finger's moves keep going to the mark it went down on.
  fireEvent.pointerMove(mark, { ...finger, clientX: 28 });
  expect(tip()).toBe("Tue: no practice");
  fireEvent.pointerMove(mark, { ...finger, clientX: 47 });
  expect(tip()).toBe("Wed: 12 min");
  fireEvent.pointerMove(mark, { ...finger, clientX: 12 });
  expect(tip()).toBe("Mon: 5 min");
  fireEvent.pointerUp(mark, { ...finger, clientX: 12 });
  // A browser may still send the click of a short slide.
  fireEvent.click(mark, { clientX: 12, detail: 1 });
  expect(tip()).toBe("Mon: 5 min");
  // The next tap is a tap again.
  tap(row, 52);
  expect(tip()).toBe("Wed: 12 min");
});

test("a finger that goes on to scroll the page opens nothing", () => {
  const row = mount();
  fireEvent.pointerDown(row, { ...finger, clientX: 30 });
  fireEvent.pointerCancel(row, finger);
  fireEvent.pointerMove(row, { ...finger, clientX: 50 });
  expect(tip()).toBeUndefined();
});

test("a slide the browser takes over (the page scrolls) puts its tip away", () => {
  const row = mount();
  fireEvent.pointerDown(row, { ...finger, clientX: 8 });
  fireEvent.pointerMove(row, { ...finger, clientX: 30 });
  expect(tip()).toBe("Tue: no practice");
  fireEvent.pointerCancel(row, finger);
  expect(tip()).toBeUndefined();
});

test("a pen that slides and lifts with no click has let go of the row", () => {
  const row = mount();
  const pen = {
    pointerType: "pen",
    pointerId: 3,
    isPrimary: true,
    buttons: 1,
  };
  fireEvent.pointerDown(row, { ...pen, clientX: 8 });
  fireEvent.pointerMove(row, { ...pen, clientX: 30 });
  fireEvent.pointerUp(row, { ...pen, clientX: 30 });
  expect(tip()).toBe("Tue: no practice");
  // Hovering on, it moves nothing: it is not pressed.
  fireEvent.pointerMove(row, { ...pen, buttons: 0, clientX: 50 });
  expect(tip()).toBe("Tue: no practice");
});

test("a pen let go outside the row, back over it, moves nothing", () => {
  const row = mount();
  const pen = {
    pointerType: "pen",
    pointerId: 3,
    isPrimary: true,
    buttons: 1,
  };
  fireEvent.pointerDown(row, { ...pen, clientX: 8 });
  fireEvent.pointerMove(row, { ...pen, clientX: 30 });
  expect(tip()).toBe("Tue: no practice");
  // No lift reaches the row. It comes back hovering.
  fireEvent.pointerMove(row, { ...pen, buttons: 0, clientX: 50 });
  fireEvent.pointerMove(row, { ...pen, buttons: 0, clientX: 8 });
  expect(tip()).toBe("Tue: no practice");
});

test("a second finger does not move the first one's tip", () => {
  const row = mount();
  const second = {
    pointerType: "touch",
    pointerId: 9,
    isPrimary: false,
    buttons: 1,
  };
  fireEvent.pointerDown(row, { ...finger, clientX: 8 });
  fireEvent.pointerDown(row, { ...second, clientX: 50 });
  fireEvent.pointerMove(row, { ...second, clientX: 30 });
  expect(tip()).toBeUndefined();
  fireEvent.pointerMove(row, { ...finger, clientX: 30 });
  expect(tip()).toBe("Tue: no practice");
});

test("a mouse is not slid: it shows the mark it is over", () => {
  const row = mount();
  const mouse = { pointerType: "mouse", pointerId: 2, isPrimary: true };
  fireEvent.pointerDown(row.children[0]!, { ...mouse, clientX: 8 });
  fireEvent.pointerMove(row.children[0]!, { ...mouse, clientX: 50 });
  expect(tip()).toBeUndefined();
  fireEvent.pointerOver(row.children[2]!, mouse);
  expect(tip()).toBe("Wed: 12 min");
});

test("the arrow keys, Home and End walk the marks from the row", () => {
  const row = mount();
  row.focus();
  // The latest day, whether or not the focus itself showed it.
  fireEvent.keyDown(row, { key: "End" });
  expect(tip()).toBe("Wed: 12 min");
  fireEvent.keyDown(row, { key: "ArrowLeft" });
  expect(tip()).toBe("Tue: no practice");
  fireEvent.keyDown(row, { key: "Home" });
  expect(tip()).toBe("Mon: 5 min");
  fireEvent.keyDown(row, { key: "ArrowLeft" });
  expect(tip()).toBe("Mon: 5 min");
  fireEvent.keyDown(row, { key: "End" });
  expect(tip()).toBe("Wed: 12 min");
  fireEvent.keyDown(row, { key: "ArrowRight" });
  expect(tip()).toBe("Wed: 12 min");
  // Said as it changes, and tied to the row that has focus.
  const open = document.querySelector("[data-tip-open]")!;
  expect(open.getAttribute("aria-live")).toBe("polite");
  expect(row.getAttribute("aria-describedby")).toBe(open.id);
  // Other keys are the page's.
  expect(fireEvent.keyDown(row, { key: "Tab" })).toBe(true);
  expect(fireEvent.keyDown(row, { key: "ArrowLeft", metaKey: true })).toBe(
    true,
  );
});
