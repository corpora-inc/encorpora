// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keepFormsInView, place } from "../form-in-view";

/** A page 1376 wide and 886 high, as an iPad on its side lays it out. */
const WIDE = 1376;
const HIGH = 886;

type Box = { top: number; bottom: number };
const boxed = (el: HTMLElement, { top, bottom }: Box) => {
  el.getBoundingClientRect = () =>
    ({
      top,
      bottom,
      left: 0,
      right: 300,
      width: 300,
      height: bottom - top,
    }) as DOMRect;
  el.getClientRects = () => [{}] as unknown as DOMRectList;
};

let asked: { el: Element; margin: string }[];
let seen: { height: number; scale: number };
let layout: { clientHeight: number; scrollHeight: number };

function form(field: Box, button: Box, type = "email") {
  document.body.innerHTML = `<form><input type="${type}" /><button>Sign in</button></form>`;
  const input = document.querySelector("input")!;
  const submit = document.querySelector("button")!;
  boxed(input, field);
  boxed(submit, button);
  input.focus();
  return { input, submit };
}

beforeEach(() => {
  asked = [];
  seen = { height: HIGH, scale: 1 };
  layout = { clientHeight: HIGH, scrollHeight: HIGH };
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    asked.push({ el: this, margin: this.style.scrollMargin });
  };
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("visualViewport", {
    get height() {
      return seen.height;
    },
    get scale() {
      return seen.scale;
    },
    addEventListener: () => {},
  });
  for (const key of ["clientHeight", "scrollHeight"] as const)
    Object.defineProperty(document.documentElement, key, {
      configurable: true,
      get: () => layout[key],
    });
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    get: () => WIDE,
  });
  keepFormsInView(WIDE, HIGH);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

test("with no keyboard up nothing is moved", () => {
  form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 });
  place();
  expect(asked).toEqual([]);
});

test("a keyboard that covers the page: the field and its button come up together, in one move", () => {
  const { submit } = form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 });
  seen.height = 388;
  place();
  // The button is asked for, with room over it past the field and its label.
  expect(asked).toEqual([{ el: submit, margin: "232px 0 12px" }]);
  expect(submit.style.scrollMargin).toBe("");
});

test("where the two do not fit in what is left, the field alone, as the browser does", () => {
  const { input } = form({ top: 100, bottom: 148 }, { top: 700, bottom: 748 });
  seen.height = 388;
  place();
  expect(asked.map((one) => one.el)).toEqual([input]);
});

test("a keyboard that shortens the layout itself is known by the layout having been higher", () => {
  const { submit } = form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 });
  layout.clientHeight = 388;
  layout.scrollHeight = 700;
  seen.height = 388;
  place();
  expect(asked.map((one) => one.el)).toEqual([submit]);
});

test("a page drawn under the keys: put back where it has nothing of its own to scroll", () => {
  const { submit } = form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 });
  seen.height = 388;
  place(true);
  expect(asked.map((one) => one.el)).toEqual([submit]);
});

test("a page that scrolls is left where a person puts it", () => {
  form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 });
  seen.height = 388;
  layout.scrollHeight = 1400;
  place(true);
  expect(asked).toEqual([]);
});

test("a pinched page is the person's to steer", () => {
  form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 });
  seen.height = 388;
  seen.scale = 2;
  place();
  expect(asked).toEqual([]);
});

test("a control that brings no keyboard moves nothing", () => {
  form({ top: 327, bottom: 375 }, { top: 527, bottom: 575 }, "checkbox");
  seen.height = 388;
  place();
  expect(asked).toEqual([]);
});
