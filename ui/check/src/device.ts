// The device lane: the rules an emulated browser cannot prove, asked of a real browser on a real device.
//
// Headless Chromium stands in for a keyboard by shortening what it says is seen. A real one does more: Safari draws the
// whole layout up over its keys and counts an element's box from what is seen; Chrome on Android moves its address bar
// under a finger and tells the page of it in steps. A fault found there by a person is found here by a command.
//
// The same list of screens is used, and the same questions are asked in the page (page.js) with nothing stood in for:
// the keyboard is the device's own, brought up by a touch on the field, or by a focus made as a person's.
//
// A measurement that could not be made is a finding, never a pass.

import { readFile } from "node:fs/promises";
import { FIELD_TEXT, GLIDE_FRAMES, LINE_ROOM, LOW, type RuleId, SIZES, SLACK, TARGET } from "./rules.ts";
import { type Finding, type Glided, type Report, sorted } from "./run.ts";
import type { Overlay, Product, Screen, Step } from "./screens.ts";

/** A browser on a device, joined by a cable. */
export interface Device {
  /** A few words for the report: `iPad, Safari`. */
  name: string;
  /** The browser on it. */
  kind: "safari" | "chrome";
  /** Shows the address in the lane's own tab, and joins it. The page is always read afresh. */
  open(url: string): Promise<void>;
  /** Runs an expression in the page as a person's own gesture, and gives its value (what JSON can carry). */
  evaluate(expression: string): Promise<unknown>;
  /** A finger put on the glass `from` this part of the way down the screen, and drawn up by `by` of its height (down, when negative).
   *  Absent where the rig cannot touch the glass. */
  swipe?(by: number, from?: number): Promise<void>;
  /** A touch at a point of the page, in the coordinates the page gives a box in. Absent where the rig cannot touch the glass. */
  tap?(x: number, y: number): Promise<void>;
  /** Turns the device. Absent where the rig cannot. */
  turn?(way: Way): Promise<void>;
  /** A picture of the screen, into a file. */
  shot?(file: string): Promise<void>;
  close(): Promise<void>;
}

export type Way = "upright" | "sideways";

export interface DeviceRule {
  id: RuleId;
  fails: string;
}

/** What the device lane judges. The ids are the browser suite's where the question is the same. */
export const DEVICE_RULES: readonly DeviceRule[] = [
  { id: "loads", fails: "The screen does not show what its entry says is ready on the device, or a step of the entry cannot be done." },
  {
    id: "bar-bottom",
    fails:
      "A bottom bar is not on the bottom edge of what the device shows, or is lost: as loaded, with every region scrolled each way, after a finger has drawn the page up and down (where the rig can touch the glass), in each state, with the device's own keyboard up for each field, with the page then drawn down and up under the keys, and after the keyboard has gone.",
  },
  {
    id: "bar-still",
    fails:
      "A bottom bar stands over a page that itself scrolls, so the browser's own bars move under a finger and carry it with them; or the bar moves in any frame while the screen's regions scroll. As loaded and in each state.",
  },
  {
    id: "scroll-edge",
    fails: "The screen's main scrolling region, or the bar under it, stops short of the edges of its pane: the scrollbar stands inside it, and the margin does not scroll.",
  },
  {
    id: "keyboard",
    fails:
      "With the device's own keyboard up, the focused field or its submit button is not wholly in what is seen, or is covered: as the keyboard comes up, and with the page drawn down and up under it. Or no keyboard came up for a field, or it would not go: what could not be measured is a finding.",
  },
  {
    id: "overlay-covers",
    fails: "An open dialog or sheet is not wholly in what the device shows, or the page shows through: as opened, with the device's own keyboard up for each field inside it, and with the page drawn down and up under the keys.",
  },
  { id: "safe-area", fails: "A control of a bottom bar lies in the part of the screen the device keeps for itself (the home indicator, a notch, a rounded corner)." },
  { id: "touch-target", fails: "With the device's own fonts, a control answers a finger over less than 44 px each way, is covered at its middle, or overlaps another." },
  { id: "field-text", fails: "The text in a field is smaller than 16 px on the device, at rest or with the focus." },
  { id: "clipping", fails: "With the device's own fonts, the page scrolls sideways, or text or a control is partly cut off." },
  { id: "on-a-line", fails: "With the device's own fonts, a button or field with a box of its own rests on a dividing line above or below it, or stands under 4 px from it." },
];

export interface DeviceOptions {
  /** Where the product runs, as the device reaches it. */
  url: string;
  device: Device;
  /** Only these screens, by name. */
  screens?: string[];
  only?: RuleId[];
  log?: (line: string) => void;
  /** A directory for a picture of each screen with the keyboard up. */
  shots?: string;
  /** The ways up the device is turned, where the rig can turn it. Default: both, and sideways last. */
  ways?: Way[];
  /** How long, in ms, a keyboard is waited for. Default 12 000: an iPad took over three seconds. */
  wait?: number;
}

/** What a device run found. `insets`: the most the device kept for itself at the bottom of a screen, in px. */
export type DeviceReport = Report & { device: string; kind: Device["kind"]; keyboards: number[]; insets: number };

interface Bar {
  what: string;
  held: boolean;
  off: number;
  typing: boolean;
  under: string;
}
interface Field {
  id: number;
  what: string;
  size: number;
  typed: boolean;
  keys: boolean;
  excused: boolean;
}
interface Stands {
  gone?: boolean;
  what: string;
  focused: boolean;
  size: number;
  whole: boolean;
  covered: string;
  cut: number;
  /** Fixed or sticky, itself or what it is in: the page holds it where it is. */
  held: boolean;
  /** How far the page and the regions round the field are scrolled, and what is seen is moved over the page. */
  drawn: number;
  submit: { what: string; whole: boolean; cut: number; covered: string; held: boolean } | null;
}
interface OverlayStands {
  gone?: boolean;
  what: string;
  whole: boolean;
  rect: number[];
  view: number[];
  through: string[];
}
interface Seen {
  high: number;
  wide: number;
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const round = (n: number) => Math.round(n * 10) / 10;
const text = (value: unknown) => JSON.stringify(value);
const firstLine = (error: unknown) => (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";

/** The most of the probe sent to the page in one message. */
const PIECE = 4000;
/** The least a keyboard takes of what is seen. A bar of suggestions alone (a hardware keyboard) takes less. */
const KEYBOARD_LEAST = 120;
const UNSIZED = "the device";
/** What a part is, without the words in it: `div.foot[data-ui="bar"]` of `div.foot[data-ui="bar"] "Send"`. */
const part = (what: string) => what.split(" \"")[0] ?? what;
const BLUR = `(document.activeElement && document.activeElement.blur && document.activeElement.blur(), true)`;
const SHOWN = "((el) => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'))";

/** Puts the probe in the page. It goes in pieces: Web Inspector over a cable does not answer one message as long as the probe.
 *  A page whose own rules forbid `eval` cannot take it this way. */
async function inject(device: Device, probe: string): Promise<void> {
  if ((await device.evaluate(`typeof window.__ui`)) === "object") return;
  await device.evaluate(`(window.__ui_probe = "", true)`);
  for (let at = 0; at < probe.length; at += PIECE) await device.evaluate(`(window.__ui_probe += ${text(probe.slice(at, at + PIECE))}, true)`);
  const made = await device.evaluate(`(() => { try { (0, eval)(window.__ui_probe); return typeof window.__ui; } catch (error) { return String(error); } finally { delete window.__ui_probe; } })()`);
  if (made !== "object") throw new Error(`the probe could not be put in the page: ${String(made)}`);
}

class Judge {
  private readonly device: Device;
  private readonly screen: Screen;
  private readonly product: Product;
  private readonly base: string;
  private readonly probe: string;
  private readonly only: Set<RuleId> | null;
  private readonly log: (line: string) => void;
  private readonly shots: string | undefined;
  private readonly wait: number;
  readonly findings: Finding[] = [];
  size = UNSIZED;
  /** What was seen with nothing focused. */
  private rest: Seen = { high: 0, wide: 0 };
  /** The heights the device's keyboard had, for the report. */
  readonly keyboards: number[] = [];
  /** The most the device kept for itself at the bottom. */
  inset = 0;
  /** The bars the screen showed when it loaded. Nothing done to the screen may lose one. */
  private readonly shown = new Set<string>();

  constructor(product: Product, screen: Screen, probe: string, options: DeviceOptions) {
    this.device = options.device;
    this.product = product;
    this.screen = screen;
    this.base = options.url.replace(/\/$/, "");
    this.probe = probe;
    this.only = options.only ? new Set(options.only) : null;
    this.log = options.log ?? (() => {});
    this.shots = options.shots;
    this.wait = options.wait ?? 12_000;
  }

  private wants(rule: RuleId): boolean {
    return this.only === null || this.only.has(rule);
  }

  /** `always`: the finding says a measurement could not be made. It is kept whatever rules were asked for. */
  private add(rule: RuleId, when: string, what: string, fault: string, always = false): void {
    if (!always && rule !== "loads" && !this.wants(rule)) return;
    this.findings.push({ rule, screen: this.screen.name, size: this.size, when, what, fault });
  }

  private excuses(rule: RuleId): string[] {
    return [...(this.product.excuse ?? []), ...(this.screen.excuse ?? [])].filter((e) => e.rule === rule).map((e) => e.selector);
  }

  /** A question of the probe in the page. Its answer comes back as JSON, whatever the inspector makes of objects. */
  private async ask<T>(call: string): Promise<T> {
    const answer = await this.device.evaluate(`JSON.stringify(${call} ?? null)`);
    return JSON.parse(String(answer)) as T;
  }

  private async until(what: string, test: string, most = 15_000): Promise<void> {
    const end = Date.now() + most;
    for (;;) {
      if ((await this.device.evaluate(`Boolean(${test})`)) === true) return;
      if (Date.now() > end) throw new Error(`waited ${most / 1000} s for ${what}`);
      await pause(200);
    }
  }

  private async step(step: Step): Promise<void> {
    const device = this.device;
    if ("click" in step) {
      await this.until(`${step.click} to be shown`, `${SHOWN}(document.querySelector(${text(step.click)}))`);
      await device.evaluate(`(() => { const el = document.querySelector(${text(step.click)}); el.scrollIntoView({ block: "nearest" }); el.click(); return true; })()`);
    } else if ("fill" in step) {
      await this.until(`${step.fill} to be shown`, `${SHOWN}(document.querySelector(${text(step.fill)}))`);
      // The value is set as a person's typing sets it, so a framework that watches the field hears of it.
      await device.evaluate(`(() => {
        const el = document.querySelector(${text(step.fill)});
        el.focus();
        const own = Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value");
        if (own && own.set) own.set.call(el, ${text(step.text)}); else el.value = ${text(step.text)};
        el.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()`);
    } else if ("press" in step) {
      await device.evaluate(`(() => {
        const at = document.activeElement, open = document.querySelector("[data-ui-check-overlay]");
        // With the focus nowhere (the keyboard was put away), a key goes to the open dialog or sheet: a person on a device closes it from inside it.
        const el = at && at !== document.body ? at : open || document.body;
        for (const type of ["keydown", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key: ${text(step.press)}, bubbles: true, cancelable: true }));
        return true;
      })()`);
    } else if ("wait" in step) await this.until(`${step.wait} to be shown`, `${SHOWN}(document.querySelector(${text(step.wait)}))`);
    else if ("gone" in step) await this.until(`${step.gone} to go`, `!${SHOWN}(document.querySelector(${text(step.gone)}))`);
    else await pause(step.pause);
  }

  private seen(): Promise<Seen> {
    return this.ask<Seen>(`({ high: window.visualViewport.height, wide: window.innerWidth })`);
  }

  /** Loads the screen afresh and puts the probe in it. False, with a finding, when it cannot be judged. */
  async load(): Promise<boolean> {
    try {
      const url = this.base + this.screen.path;
      await this.device.open(url);
      if (this.product.local) {
        // What the product keeps in the browser is put in place, in the product's own place and no other, and the page read again with it there.
        const put = await this.device.evaluate(`(() => { if (location.origin !== ${text(new URL(url).origin)}) return false; for (const [k, v] of Object.entries(${text(this.product.local)})) localStorage.setItem(k, v); return true; })()`);
        if (put !== true) throw new Error(`${url} led to another place: nothing was put in its storage`);
        await this.device.open(url);
      }
      // A field kept focused would leave the keyboard up: every load begins with it away.
      await this.device.evaluate(BLUR);
      for (const step of this.screen.before ?? []) await this.step(step);
      // A step that typed in a field leaves the keyboard up: what is seen at rest is taken without it.
      if (this.screen.before?.length) await this.device.evaluate(BLUR);
      await this.until(`${this.screen.ready} to be shown`, `${SHOWN}(document.querySelector(${text(this.screen.ready)}))`);
      await inject(this.device, this.probe);
      await this.settle();
      this.rest = await this.seen();
      // The size a screen is reported at is the one it first loaded at: loaded again (for a state, an overlay) it is the same screen.
      if (this.size === UNSIZED) this.size = `${this.device.name}, ${Math.round(this.rest.wide)}x${Math.round(this.rest.high)}`;
      return true;
    } catch (error) {
      this.add("loads", "loading", this.screen.path, firstLine(error));
      return false;
    }
  }

  /** Waits until what is seen has stopped changing: a keyboard on its way down, the browser's bars. */
  private async settle(): Promise<void> {
    let last = -1;
    let same = 0;
    const end = Date.now() + this.wait;
    while (Date.now() < end) {
      const now = (await this.seen()).high;
      same = now === last ? same + 1 : 0;
      if (same >= 2) return;
      last = now;
      await pause(250);
    }
    throw new Error(`what the device shows did not stop changing in ${this.wait / 1000} s`);
  }

  // --- what is judged with nothing done to the page --------------------------

  private async still(when: string, modal = false): Promise<void> {
    if (this.wants("touch-target")) {
      for (const f of await this.ask<{ what: string; fault: string }[]>(`__ui.targets(${TARGET}, ${text(this.excuses("touch-target"))}, ${modal})`)) this.add("touch-target", when, f.what, f.fault);
    }
    if (this.wants("field-text")) {
      for (const f of await this.ask<Field[]>(`__ui.fields(${modal ? text("[data-ui-check-overlay]") : "null"}, ${text(this.excuses("field-text"))})`))
        if (f.typed && !f.excused && f.size < FIELD_TEXT - 0.01) this.add("field-text", when, f.what, `its text is ${round(f.size)} px, under ${FIELD_TEXT}`);
    }
    if (this.wants("clipping")) {
      for (const f of await this.ask<{ what: string; fault: string }[]>(`__ui.clipping(true, ${text(this.excuses("clipping"))}, ${modal})`)) this.add("clipping", when, f.what, f.fault);
    }
    if (this.wants("on-a-line")) {
      for (const f of await this.ask<{ what: string; fault: string }[]>(`__ui.onLines(${LINE_ROOM}, ${text(this.excuses("on-a-line"))}, ${modal})`)) this.add("on-a-line", when, f.what, f.fault);
    }
  }

  // --- bars ------------------------------------------------------------------

  /** `present`: every bar the screen loaded with must still be shown. */
  private async bars(when: string, keyboard: boolean, present = false): Promise<void> {
    if (!this.wants("bar-bottom")) return;
    const bars = await this.ask<Bar[]>(`__ui.bars(${text(this.screen.bars ?? [])})`);
    // A bar is known by what it is, not by the words in it: a button that says Stop where it said Send is the same bar.
    if (present) for (const what of this.shown) if (!bars.some((bar) => part(bar.what) === part(what))) this.add("bar-bottom", when, what, "is no longer shown");
    // A screen lower than LOW with no keyboard up may let go of its bars and scroll whole, as the browser suite allows a window enlarged to 400%.
    const low = !keyboard && this.rest.high < LOW;
    for (const bar of bars) {
      if (!bar.held) {
        if (!low) this.add("bar-bottom", when, bar.what, "is not held to the bottom edge: it is neither fixed nor sticky, and scrolls away with the page");
        continue;
      }
      // Under a keyboard, the bar being typed in must stand on the keyboard. Another may stay beneath it, but may not float.
      const loose = keyboard && !bar.typing ? bar.off < -SLACK : Math.abs(bar.off) > SLACK;
      if (loose) this.add("bar-bottom", when, bar.what, `its bottom edge is ${round(Math.abs(bar.off))} px ${bar.off < 0 ? "above" : "below"} the bottom edge of what the device shows`);
      else if (bar.under && Math.abs(bar.off) <= SLACK) this.add("bar-bottom", when, bar.what, `is covered at the bottom edge by ${bar.under}`);
    }
  }

  /** The bars stay where they are while the screen scrolls. What a finger does to a phone's own browser bars cannot be made here, so what lets it
   *  happen is judged: they move when the document scrolls, and only then. */
  private async stay(when: string): Promise<void> {
    if (!this.wants("bar-still")) return;
    const bars = (await this.ask<Bar[]>(`__ui.bars(${text(this.screen.bars ?? [])})`)).filter((bar) => bar.held);
    // A low window may let go of its bars (`bar-bottom`): then they are not held. One that is held there stays still like any other.
    if (bars.length === 0) return;
    const room = await this.ask<number>("__ui.pageScrolls()");
    if (room > SLACK) for (const bar of bars) this.add("bar-still", when, bar.what, `the page itself scrolls under it, by ${round(room)} px: a phone's browser moves its own bars as a page scrolls, and the bar with them. Scroll a region above the bar instead`);
    await this.ask<boolean>(`__ui.glide(${text(this.screen.bars ?? [])}, ${GLIDE_FRAMES})`);
    await this.stayed(when);
  }

  /** What the page saw of its bars while it, or a finger, scrolled. */
  private async stayed(when: string): Promise<void> {
    const end = Date.now() + 10_000;
    let seen: Glided[] | null = null;
    while (seen === null) {
      if (Date.now() > end) throw new Error("the page drew too few frames in 10 s to say whether its bars stay still");
      await pause(150);
      seen = await this.ask<Glided[] | null>("__ui.glided()");
    }
    for (const bar of seen) {
      if (bar.gone > 0) this.add("bar-still", when, bar.what, "goes away while the screen scrolls");
      else if (bar.low > SLACK || bar.high > SLACK) this.add("bar-still", when, bar.what, `moves ${round(Math.max(bar.low, bar.high))} px ${bar.high > bar.low ? "up" : "down"} while the screen scrolls`);
    }
    await pause(300); // what the scroll set off is over before anything else is measured
  }

  private async edges(when: string): Promise<void> {
    if (!this.wants("scroll-edge")) return;
    for (const f of await this.ask<{ what: string; fault: string }[]>(`__ui.edges(${text(this.screen.bars ?? [])})`)) this.add("scroll-edge", when, f.what, f.fault);
  }

  /** The device's own insets, and each bar's controls against them. */
  private async safe(when: string): Promise<void> {
    if (!this.wants("safe-area")) return;
    const found = await this.ask<{ inset: number[]; faults: { what: string; fault: string }[] }>(`(() => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
      document.body.appendChild(probe);
      const s = getComputedStyle(probe), inset = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat);
      probe.remove();
      const v = __ui.box(), faults = [];
      const bars = new Set([...document.querySelectorAll('[data-ui~="bar"]'), ...${text(this.screen.bars ?? [])}.flatMap((q) => { try { return [...document.querySelectorAll(q)]; } catch { return []; } })]);
      const CONTROL = "button, a[href], input, textarea, select, [role=button], [role=tab], [role=link], [role=spinbutton], [tabindex]:not([tabindex='-1'])";
      for (const bar of bars) for (const el of [...(bar.matches(CONTROL) ? [bar] : []), ...bar.querySelectorAll(CONTROL)]) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
        // A control with no part in what is seen is out of sight, not under the home indicator: bar-bottom says so.
        if (r.top >= v.bottom || r.bottom <= v.top || r.left >= v.right || r.right <= v.left) continue;
        const into = Math.max(r.bottom - (v.bottom - inset[2]), (v.left + inset[3]) - r.left, r.right - (v.right - inset[1]));
        if (into > ${SLACK}) faults.push({ what: __ui.describe(el), fault: "reaches " + Math.round(into) + " px into the part of the screen the device keeps for itself (insets " + inset.join(", ") + ")" });
      }
      return { inset, faults };
    })()`);
    this.inset = Math.max(this.inset, found.inset[2] ?? 0);
    this.log(`    the device keeps for itself, in px: top ${found.inset[0]}, right ${found.inset[1]}, bottom ${found.inset[2]}, left ${found.inset[3]}`);
    for (const f of found.faults) this.add("safe-area", when, f.what, f.fault);
  }

  private async sweep(): Promise<void> {
    const bars = await this.ask<Bar[]>(`__ui.bars(${text(this.screen.bars ?? [])})`);
    for (const bar of bars) this.shown.add(bar.what);
    if (bars.length === 0) return;
    await this.bars("as loaded", false);
    await this.safe("as loaded");
    for (const where of ["end", "start", "middle"] as const) {
      await this.device.evaluate(`(__ui.scrollAll(${text(where)}), true)`);
      await pause(400);
      await this.bars(`with every region scrolled to its ${where}`, false, true);
      if (where === "end") await this.safe("with every region scrolled to its end");
    }
    await this.device.evaluate(`(__ui.scrollAll("start"), true)`);
    await pause(300); // what that scroll set off is over before the next thing is measured
    const swipe = this.device.swipe?.bind(this.device);
    if (swipe) {
      // A finger on the glass: the browser's own bars go and come back, and it tells the page of it in steps.
      for (const [by, what] of [[0.35, "up"], [0.35, "up"], [-0.35, "down"], [-0.35, "down"]] as const) {
        // Each frame of it, while the browser's bars are on their way: a bar that hops and is back when the finger lifts is found nowhere else.
        const look = this.wants("bar-still") && (await this.ask<boolean>(`__ui.glide(${text(this.screen.bars ?? [])}, ${FINGER_FRAMES}, true)`));
        await swipe(by);
        await pause(900);
        if (look) await this.stayed(`as a finger drew the page ${what}`);
        await this.bars(`after a finger drew the page ${what}`, false, true);
      }
    }
  }

  // --- the device's own keyboard ---------------------------------------------

  /** The px a keyboard takes of what is seen now. */
  private async took(): Promise<number> {
    return Math.round(this.rest.high - (await this.seen()).high);
  }

  /** Waits for the keyboard to be up and still. The px it took of what is seen, or 0 when none came. */
  private async up(): Promise<number> {
    const end = Date.now() + this.wait;
    let last = -1;
    let same = 0;
    for (;;) {
      const took = await this.took();
      if (took >= KEYBOARD_LEAST) {
        same = took === last ? same + 1 : 0;
        if (same >= 2) return took;
      }
      last = took;
      // One that is up and still moving when the wait ends is up.
      if (Date.now() > end) return took >= KEYBOARD_LEAST ? took : 0;
      await pause(250);
    }
  }

  /** Takes the focus from the field and waits for the keyboard to go. A keyboard that will not go is a finding: nothing after it can be trusted. */
  private async down(when: string): Promise<void> {
    await this.device.evaluate(BLUR);
    const end = Date.now() + this.wait;
    let last = Number.NaN;
    for (;;) {
      // Gone: less than any keyboard is taken, and it has stopped changing. The browser's own bars may stand otherwise than before it came,
      // so what is seen at rest is taken again.
      const took = await this.took();
      if (took < KEYBOARD_LEAST && took === last) {
        this.rest = await this.seen();
        return;
      }
      last = took;
      if (Date.now() > end) {
        this.add("keyboard", when, "the keyboard", `was still up ${this.wait / 1000} s after the focus left the field`, true);
        return;
      }
      await pause(250);
    }
  }

  /** `place` false: only what does not depend on where it stands (the size of its text with the focus).
   *  `from`: where the page was (`Stands.drawn`) before a real finger drew it. If the finger moved the page, how far a field or a button
   *  that moves with the page is past the edge is the finger's doing (any page that can be moved can be moved that far) and is not a
   *  fault. One the page holds in place (fixed, sticky) is still asked for whole, and so are the focus and what lies over either. */
  private async stands(field: Field, when: string, place = true, from?: number): Promise<void> {
    const stands = await this.ask<Stands>(`__ui.fieldStands(${field.id}, ${SLACK})`);
    const moved = from !== undefined && !stands.gone && Math.abs(stands.drawn - from) > SLACK;
    if (!place) {
      if (!stands.gone && stands.size < FIELD_TEXT - 0.01 && !this.fieldTextExcused.has(field.id)) this.add("field-text", when, field.what, `with the focus its text is ${round(stands.size)} px, under ${FIELD_TEXT}`);
      return;
    }
    if (stands.gone) {
      this.add("keyboard", when, field.what, "is no longer shown");
      return;
    }
    if (!stands.focused) this.add("keyboard", when, field.what, "lost the focus");
    if (!stands.whole) {
      if (!moved || stands.held) this.add("keyboard", when, field.what, `is cut off by ${stands.cut} px at the edge of what the device shows`);
    } else if (stands.covered) this.add("keyboard", when, field.what, `is covered by ${stands.covered}`);
    if (stands.submit && !stands.submit.whole) {
      if (!moved || stands.submit.held) this.add("keyboard", when, stands.submit.what, `the field's submit button is cut off by ${stands.submit.cut} px at the edge of what the device shows`);
    } else if (stands.submit?.covered) this.add("keyboard", when, stands.submit.what, `the field's submit button is covered by ${stands.submit.covered}`);
    if (stands.size < FIELD_TEXT - 0.01 && !this.fieldTextExcused.has(field.id)) this.add("field-text", when, field.what, `with the focus its text is ${round(stands.size)} px, under ${FIELD_TEXT}`);
  }
  private fieldTextExcused = new Set<number>();

  /** Every field a person types in, touched or focused as a person does it, the device's own keyboard up. */
  private async keyboard(root: string | null, where: string, overlay: Overlay | null): Promise<void> {
    // What is seen at rest is taken again: the browser's own bars may have moved since the screen loaded.
    this.rest = await this.seen();
    const sized = await this.ask<Field[]>(`__ui.fields(${root ? text(root) : "null"}, ${text(this.excuses("field-text"))})`);
    this.fieldTextExcused = new Set(sized.filter((f) => f.excused).map((f) => f.id));
    const fields = (await this.ask<Field[]>(`__ui.fields(${root ? text(root) : "null"}, ${text(this.excuses("keyboard"))})`)).filter((f) => f.keys);
    const after = async (when: string, present: boolean) => {
      if (overlay) await this.covers(overlay, when);
      // A panel that leaves the page in use leaves its bars in use too.
      if (!overlay || overlay.modal === false) await this.bars(when, true, present);
    };
    for (const field of fields) {
      const at = `document.querySelector('[data-ui-check-field="${field.id}"]')`;
      // A field that takes no keyboard by its own choice proves nothing, and owes nothing.
      const none = await this.device.evaluate(`(() => { const el = ${at}; return !el ? "gone" : el.readOnly === true || el.disabled === true || el.getAttribute("inputmode") === "none"; })()`);
      if (none === "gone") {
        // The page drew it again while another field was judged: it was never touched, and that is said.
        this.add("keyboard", `with the fields touched in turn${where}`, field.what, "was replaced on the page before it could be touched: nothing was proved of it", true);
        continue;
      }
      if (none === true) {
        this.log(`    ${field.what} takes no keyboard`);
        continue;
      }
      const tap = this.device.tap?.bind(this.device);
      // Where the rig can touch the glass the field is touched, as a person does it. Elsewhere the focus is made as a person's.
      const point = tap ? await this.ask<{ x: number; y: number } | null>(`(() => { const el = ${at}; if (!el) return null; el.scrollIntoView({ block: "nearest" }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`) : null;
      if (tap && point) await tap(point.x, point.y);
      else await this.device.evaluate(`(${at} && (${at}.scrollIntoView({ block: "nearest" }), ${at}.focus()), true)`);
      const took = await this.up();
      const when = `with the device's keyboard up for ${field.what}${where}`;
      if (took === 0) {
        this.log(`    no keyboard came up for ${field.what}`);
        // A field the list excuses from the keyboard rule (one that opens the device's own picker) owes no keyboard.
        if (!field.excused) this.add("keyboard", `with ${field.what} touched${where}`, field.what, "no keyboard came up for it (a hardware keyboard, one that floats, or a touch that did not reach it): nothing was proved of it", true);
        await this.device.evaluate(BLUR);
        continue;
      }
      this.keyboards.push(took);
      this.log(`    the keyboard took ${took} px for ${field.what}`);
      await this.stands(field, when, !field.excused);
      await after(when, false);
      // Where the field must stay as the page is drawn: in a part held to the screen, or on a page that does not scroll of itself. In a region
      // that scrolls (asked now, with the keyboard up), a person who draws it away has done what they meant to.
      const stays = (await this.device.evaluate(`(() => {
        for (let el = ${at}; el && el !== document.documentElement; el = el.parentElement) {
          const s = getComputedStyle(el);
          if (el !== ${at} && /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return false;
          if (s.position === "fixed" || s.position === "sticky") return true;
        }
        const d = document.scrollingElement || document.documentElement;
        return d.scrollHeight <= d.clientHeight + 1;
      })()`)) === true;
      if (this.shots && this.device.shot) {
        const name = `${this.screen.name}-${field.id}${overlay ? `-${overlay.name}` : ""}-${Math.round(this.rest.wide)}`.replace(/[^\w.-]+/g, "-");
        await this.device.shot(`${this.shots}/${name}.png`).catch((error: unknown) => this.log(`    no picture: ${firstLine(error)}`));
      }
      // With its keyboard up Safari lets the whole page be drawn up and down over the keys, though nothing in it scrolls.
      // The rig cannot touch an iPad's glass, so the page is put where a finger would leave it.
      // The bars and an open sheet are asked wherever the page is.
      const drawn: [string, () => Promise<void>, boolean?][] = [
        ["and the page drawn down as far as it goes", async () => void (await this.device.evaluate(`(window.scrollTo(0, 0), true)`))],
        ["and the page drawn up as far as it goes", async () => void (await this.device.evaluate(`(window.scrollTo(0, document.documentElement.scrollHeight), true)`))],
      ];
      const swipe = this.device.swipe?.bind(this.device);
      // A real finger, above the keys: Chrome on Android moves what is seen over the layout under it, and scrolls the region it is on.
      if (swipe) drawn.push(["after a finger drew the page down", () => swipe(-0.18, 0.2), true], ["after a finger drew the page up", () => swipe(0.18, 0.38), true]);
      for (const [what, draw, fingered] of drawn) {
        const from = fingered ? (await this.ask<Stands>(`__ui.fieldStands(${field.id}, ${SLACK})`)).drawn : undefined;
        await draw();
        await pause(800);
        // A page that puts its keyboard away when it is drawn is no longer under one: what would be measured is the screen at rest.
        if ((await this.took()) < KEYBOARD_LEAST) {
          this.log(`    the keyboard went when the page was drawn: not judged ${what}`);
          break;
        }
        if (!field.excused && stays) await this.stands(field, `${when}, ${what}`, true, from);
        await after(`${when}, ${what}`, false);
      }
      await this.down(when);
      if (!overlay || overlay.modal === false) await this.bars(`after the device's keyboard went${where}`, false, true);
    }
  }

  // --- overlays ----------------------------------------------------------------

  private async covers(overlay: Overlay, when: string): Promise<void> {
    if (!this.wants("overlay-covers")) return;
    const stands = await this.ask<OverlayStands>(`__ui.overlayStands(${overlay.scrim ? text(overlay.scrim) : "null"}, ${SLACK})`);
    if (stands.gone) {
      this.add("overlay-covers", when, overlay.name, "is no longer shown");
      return;
    }
    if (!stands.whole) this.add("overlay-covers", when, stands.what, `is not wholly in what the device shows: its box is ${stands.rect.join(", ")} and what is seen is ${stands.view.join(", ")}`);
    if (overlay.modal !== false && stands.through.length > 0) this.add("overlay-covers", when, stands.what, `the page shows through at ${stands.through.slice(0, 4).join("; ")}`);
  }

  private async overlays(): Promise<void> {
    for (const overlay of this.screen.overlays ?? []) {
      const when = `with ${overlay.name} open`;
      try {
        // Each is opened on the screen as it loads, as the browser suite does it.
        if (!(await this.load())) continue;
        const last = overlay.open.map((step) => "click" in step).lastIndexOf(true);
        for (const [i, step] of overlay.open.entries()) {
          // The last click is what opened it: the page behind is told apart from it by that control.
          if (i === last && "click" in step) {
            await this.until(`${step.click} to be shown`, `${SHOWN}(document.querySelector(${text(step.click)}))`);
            await this.device.evaluate(`(document.querySelector(${text(step.click)}).setAttribute("data-ui-check-trigger", ""), true)`);
          }
          await this.step(step);
        }
        await pause(500);
        const what = await this.ask<string | null>(`__ui.overlay(${overlay.root ? text(overlay.root) : "null"})`);
        if (what === null) {
          this.add("loads", when, overlay.name, "no dialog or sheet was shown after its steps");
          continue;
        }
        // Opening it may bring the keyboard up of itself (a sheet that begins in its field): it is judged at rest first.
        await this.down(when);
        await this.covers(overlay, when);
        if (overlay.modal === false) await this.bars(when, false, true);
        await this.still(when, overlay.modal !== false);
        await this.keyboard("[data-ui-check-overlay]", ` in ${overlay.name}`, overlay);
        // A panel that leaves the page in use need not close; the next thing judged begins from a fresh load.
        if (overlay.modal === false && !overlay.close) continue;
        if (overlay.close) for (const step of overlay.close) await this.step(step);
        else {
          await this.step({ press: "Escape" });
          // The browser's own dialog is closed by the browser when a person presses Escape, not by anything the page hears.
          await this.device.evaluate(`(() => { const el = document.querySelector("[data-ui-check-overlay]"); if (el instanceof HTMLDialogElement && el.open) el.close(); return true; })()`);
        }
        await this.until(`${overlay.name} to close`, `!${SHOWN}(document.querySelector("[data-ui-check-overlay]"))`, 5000).catch(() => this.add("loads", when, overlay.name, "did not close"));
      } catch (error) {
        this.add("loads", when, overlay.name, firstLine(error));
      }
    }
  }

  /** Each state, entered from the screen as it loads: the bars, and what is judged with nothing done, on the device. */
  private async states(): Promise<void> {
    for (const state of this.screen.states ?? []) {
      const when = `with ${state.name}`;
      try {
        if (!(await this.load())) continue;
        for (const step of state.steps) await this.step(step);
        await pause(500);
        await this.down(when);
        await this.bars(when, false, true);
        await this.edges(when);
        await this.stay(when);
        await this.safe(when);
        await this.still(when);
      } catch (error) {
        this.add("loads", when, state.name, firstLine(error));
      }
    }
  }

  async judge(): Promise<void> {
    if (!(await this.load())) return;
    await this.edges("as loaded");
    await this.stay("as loaded");
    await this.sweep();
    await this.still("as loaded");
    await this.keyboard(null, "", null);
    await this.states();
    await this.overlays();
  }
}

/** The frames looked at while a finger draws the page: about two seconds. */
const FINGER_FRAMES = 120;

/** The size of the browser suite's that the device is nearest to: as wide, and the same way up. */
export function nearest(wide: number, high: number): string {
  const sideways = wide > high;
  const same = SIZES.filter((size) => size.width > size.height === sideways);
  return same.reduce((best, size) => (Math.abs(size.width - wide) < Math.abs(best.width - wide) ? size : best)).name;
}

/** Every screen of the list, on the device. */
export async function onDevice(product: Product, options: DeviceOptions): Promise<DeviceReport> {
  const probe = await readFile(new URL("./page.js", import.meta.url), "utf8");
  const log = options.log ?? (() => {});
  // What cannot be done on a device is said before anything is judged, never passed over.
  if (product.init) throw new Error("the list names an `init` script: a device's browser cannot be given one before its page loads. Judge these screens in the browser suite, or give the device a list without it.");
  for (const name of options.screens ?? []) if (!product.screens.some((screen) => screen.name === name)) throw new Error(`no screen named ${name}: one of ${product.screens.map((s) => s.name).join("; ")}`);
  const screens = product.screens.filter((screen) => !options.screens || options.screens.includes(screen.name));
  const first = screens[0];
  if (!first) throw new Error("the list holds no screen");
  const turn = options.device.turn?.bind(options.device);
  if (!turn && options.ways) throw new Error(`this rig cannot turn ${options.device.name}: turn it by hand and run once for each way up, without --ways`);
  const ways: (Way | null)[] = turn ? (options.ways ?? ["upright", "sideways"]) : [null];
  const findings: Finding[] = [];
  const judged: Report["judged"] = [];
  const keyboards: number[] = [];
  let insets = 0;
  for (const way of ways) {
    if (way && turn) {
      await turn(way);
      await pause(1500);
    }
    // A screen listed for some sizes (a sheet below a width, a side panel above it) is judged only on a device of that kind.
    await options.device.open(options.url.replace(/\/$/, "") + first.path);
    const [wide, high] = JSON.parse(String(await options.device.evaluate(`JSON.stringify([window.innerWidth, window.innerHeight])`))) as [number, number];
    if (way && wide > high !== (way === "sideways")) throw new Error(`${options.device.name} did not turn ${way}: it shows ${wide} by ${high}. Is its rotation locked?`);
    const kind = nearest(wide, high);
    log(`${way ? `${way}, ` : ""}the device shows ${wide} by ${high}: screens listed for ${kind}`);
    for (const screen of screens) {
      if (screen.sizes && !screen.sizes.includes(kind)) {
        log(`${screen.name}: not listed for ${kind}`);
        continue;
      }
      const began = Date.now();
      // An overlay listed for some sizes (a sheet a phone opens) is opened only on a device of that kind.
      const overlays = screen.overlays?.filter((overlay) => !overlay.sizes || overlay.sizes.includes(kind));
      const judge = new Judge(product, overlays ? { ...screen, overlays } : screen, probe, options);
      log(`${screen.name}`);
      try {
        await judge.judge();
      } catch (error) {
        judge.findings.push({ rule: "loads", screen: screen.name, size: judge.size, when: "being judged", what: screen.path, fault: firstLine(error) });
      }
      findings.push(...judge.findings);
      keyboards.push(...judge.keyboards);
      insets = Math.max(insets, judge.inset);
      judged.push({ screen: screen.name, size: judge.size, ms: Date.now() - began });
      log(`  ${judge.findings.length === 0 ? "pass" : `${judge.findings.length} found`}  ${screen.name} on ${judge.size} (${Math.round((Date.now() - began) / 1000)} s)`);
    }
  }
  if (judged.length === 0) throw new Error("no screen of the list is for a device of this size: nothing was judged");
  return { product: product.product, findings, judged, excuses: [...(product.excuse ?? []), ...screens.flatMap((s) => s.excuse ?? [])], ...sorted(product), device: options.device.name, kind: options.device.kind, keyboards, insets };
}
