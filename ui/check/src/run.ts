// Opens each screen at each size in headless Chromium and tries every rule.
// The page is asked where things are (page.js); what is done to it is done as
// a person would: a real click, a real key, a finger's drag, a smaller window.

import { fileURLToPath } from "node:url";
import path from "node:path";
import type { Browser, BrowserContext, CDPSession, Page, Route } from "playwright";
import { BROWSER_BARS, EVERY_SIZE, FIELD_TEXT, FULL_FIELDS, GLIDE_FRAMES, HELD_BACK, LINE_ROOM, LOW, type RuleId, SHIFT_LIMIT, SIZES, type Size, sizeNamed, SLACK, TARGET } from "./rules.ts";
import type { Advisory, Excuse, Known, Overlay, Product, Screen, Step } from "./screens.ts";

const PROBE = fileURLToPath(new URL("./page.js", import.meta.url));

export interface Finding {
  rule: RuleId;
  screen: string;
  size: string;
  /** The state the screen was in: `as loaded`, `with a keyboard up (the viewport shrinks)`. */
  when: string;
  /** The element, in a few words. */
  what: string;
  fault: string;
}

/** How far a held bar went from where it stood while the screen was scrolled, down and up, and in how many frames it was not there. */
export interface Glided {
  what: string;
  low: number;
  high: number;
  gone: number;
}

export interface Report {
  product: string;
  findings: Finding[];
  /** Every screen and size that was judged. */
  judged: { screen: string; size: string; ms: number }[];
  excuses: Excuse[];
  /** The product's known faults and advisory rules, as its list gives them: `verdict` sorts the findings by them. */
  known?: Known[];
  advisory?: Advisory[];
}

/** The product's known faults and advisory rules, for its report. */
export function sorted(product: Product): { known?: Known[]; advisory?: Advisory[] } {
  return { ...(product.known?.length ? { known: product.known } : {}), ...(product.advisory?.length ? { advisory: product.advisory } : {}) };
}

export interface Options {
  url: string;
  /** The directory the list of screens is in, for its `init` script. */
  dir: string;
  only?: RuleId[];
  sizes?: string[];
  screens?: string[];
  jobs?: number;
  /** Where to put a screenshot of each screen and size that failed. */
  shots?: string;
  log?: (line: string) => void;
  /** A Chromium the product already runs its own checks in. Default: this package's own Playwright starts one. */
  browser?: Browser;
  /** Done to each fresh context before a screen is opened: a product whose checks answer its API themselves, or seed a signed-in person, does it here. */
  prepare?: (context: BrowserContext, screen: Screen) => Promise<void>;
}

interface Fault {
  what: string;
  fault: string;
}

// What the page-side probe answers. Its code is page.js.
interface Probe {
  keyboard(height: number, pan?: number): void;
  tall(by: number): void;
  box(): { top: number; left: number; width: number; height: number; bottom: number; right: number };
  bars(extra: string[]): { what: string; held: boolean; off: number; x: number; y: number; typing: boolean; under: string }[];
  scrollAll(where: "start" | "middle" | "end"): void;
  pageScrolls(): number;
  edges(extra: string[]): { what: string; fault: string }[];
  glide(extra: string[], frames: number): boolean;
  glided(): Glided[] | null;
  scrollWatch(root: string | null): void;
  scrollMoved(): { what: string; by: number }[];
  stops(): number;
  grips(): { what: string; x: number; y: number }[];
  fields(root: string | null, excuses: readonly string[]): { id: number; what: string; size: number; typed: boolean; keys: boolean; excused: boolean }[];
  reveal(id: number): number;
  fieldStands(
    id: number,
    slack: number,
  ): { gone?: boolean; what: string; focused: boolean; size: number; whole: boolean; cut: number; covered: string; submit: { what: string; whole: boolean; cut: number; covered: string } | null };
  targets(least: number, excuses: readonly string[], modal: boolean): Fault[];
  clipping(mobile: boolean, excuses: readonly string[], modal: boolean): Fault[];
  onLines(room: number, excuses: readonly string[], modal: boolean): Fault[];
  accents(excuses: readonly string[], modal: boolean): Fault[];
  rows(excuses: readonly string[], modal: boolean): Fault[];
  scale(steps: readonly number[], excuses: readonly string[], modal: boolean): Fault[];
  shifted(): { value: number; moved: string[] } | null;
  settled(most: number): Promise<boolean>;
  quiet(still: number, most: number): Promise<boolean>;
  talkWatch(): void;
  answering(): boolean;
  talkMoved(): Fault[];
  stacked(): string[];
  overlay(selector: string | null): string | null;
  overlayStands(
    scrim: string | null,
    slack: number,
  ): {
    gone?: boolean;
    what: string;
    whole: boolean;
    rect: number[];
    view: number[];
    through: string[];
    outside: { x: number; y: number } | null;
    turned: string;
    focusIn: boolean;
    focus: string;
    middle: { x: number; y: number };
  };
  focusAt(): { inside: boolean; onTrigger: boolean; what: string; open: boolean };
  describe(el: unknown): string;
}
declare const __ui: Probe;

const NAMED = new Set(["button", "link", "textbox", "searchbox", "combobox", "listbox", "checkbox", "radio", "switch", "slider", "spinbutton", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "treeitem", "dialog", "alertdialog", "image", "img"]);

/** How a page is moved: a finger's touches, the browser's own scroll gesture, or the wheel. */
export type Finger = "touches" | "gesture" | "wheel";

/** Moves what is under the point. `by` is how far the content goes up: a finger drawn up, or a wheel turned down. */
export async function drag(page: Page, cdp: CDPSession, how: Finger, x: number, y: number, by: number): Promise<void> {
  if (how === "touches") {
    // A finger: put down, drawn along in steps, held still a moment so that nothing is flung, and lifted. As many strokes as the distance takes.
    const high = page.viewportSize()?.height ?? 600;
    const way = Math.sign(by);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x: Math.round(x), y: Math.round(at) }] });
    let left = Math.abs(by);
    for (let stroke = 0; left > 0 && stroke < 5; stroke++) {
      const from = Math.min(Math.max(y, 6), high - 6);
      const to = Math.min(Math.max(from - way * Math.min(left, Math.max(160, high * 0.6)), 6), high - 6);
      if (Math.abs(to - from) < 24) break; // no room for a finger to move that way from here
      await touch("touchStart", from);
      for (let i = 1; i <= 6; i++) {
        await touch("touchMove", from + ((to - from) * i) / 6);
        await page.waitForTimeout(6);
      }
      await page.waitForTimeout(60);
      await touch("touchEnd");
      left -= Math.abs(to - from);
    }
    await page.waitForTimeout(60);
    return;
  }
  if (how === "gesture") {
    await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(x), y: Math.round(y), yDistance: -by, speed: 3200, gestureSourceType: "touch" });
    return;
  }
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, by);
  await page.waitForTimeout(120);
}

/** Which finger moves a page in this browser. Tried once, on a page of its own: a headless browser on one system does not answer to what
 *  moves another's, and a finger that moves nothing would pass every page that must not move. */
export async function finger(browser: Browser): Promise<Finger> {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    for (const how of ["touches", "gesture", "wheel"] as const) {
      await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div style="height:4000px">a long page</div>');
      const moved = await Promise.race([drag(page, cdp, how, 180, 520, 300).then(() => true), page.waitForTimeout(5000).then(() => false)]).catch(() => false);
      if (!moved) continue;
      await page.waitForTimeout(150);
      if ((await page.evaluate(() => window.scrollY)) > 60) return how;
    }
  } finally {
    await context.close().catch(() => {});
  }
  throw new Error("nothing moves a page in this browser, by touch or by wheel: what a drag must not move could not be judged");
}

class Judge {
  findings: Finding[] = [];
  private readonly finger: Finger;
  private cdp!: CDPSession;
  private readonly product: Product;
  private readonly screen: Screen;
  private readonly size: Size;
  private readonly page: Page;
  private readonly base: string;
  private readonly only: Set<RuleId> | null;

  constructor(page: Page, base: string, product: Product, screen: Screen, size: Size, only: RuleId[] | undefined, how: Finger) {
    this.finger = how;
    this.page = page;
    this.base = base;
    this.product = product;
    this.screen = screen;
    this.size = size;
    this.only = only ? new Set(only) : null;
  }

  private wants(rule: RuleId): boolean {
    return this.only === null || this.only.has(rule);
  }

  private add(rule: RuleId, when: string, what: string, fault: string): void {
    if (!this.wants(rule) && rule !== "loads") return;
    this.findings.push({ rule, screen: this.screen.name, size: this.size.name, when, what, fault });
  }

  private excuses(rule: RuleId): string[] {
    return [...(this.product.excuse ?? []), ...(this.screen.excuse ?? [])].filter((e) => e.rule === rule).map((e) => e.selector);
  }

  private settle(most = 700): Promise<boolean> {
    return this.page.evaluate((ms) => __ui.settled(ms), most);
  }

  /** Waits until the page has stopped changing: what a server sends back a moment later is part of the state it made. */
  private calm(): Promise<boolean> {
    return this.page.evaluate(() => __ui.quiet(300, 3000));
  }

  /** Holds back what the page asks its server for from now on (`fetch` and XHR; never a document, a script or a picture). On a machine
   *  beside its server an answer is in before an overlay is drawn; on a person's connection it comes after, and a row it brings moves
   *  the rows under it. Held back, it comes after every time. The promise it returns lets the answers through and waits for them. */
  private async holdBack(): Promise<() => Promise<void>> {
    const page = this.page;
    const waiting = new Set<Promise<unknown>>();
    const hold = async (route: Route): Promise<void> => {
      const request = route.request();
      const kind = request.resourceType();
      if (kind !== "fetch" && kind !== "xhr") return route.fallback();
      let sent = (): void => {};
      const answered = new Promise<void>((done) => (sent = done))
        // To its last byte: a row may wait for the body. An answer that never ends (a stream held open) is not waited for.
        .then(() => Promise.race([request.response().then((response) => response?.finished()), new Promise((done) => setTimeout(done, 2000))]))
        .catch(() => {});
      waiting.add(answered);
      void answered.then(() => waiting.delete(answered));
      await new Promise((done) => setTimeout(done, HELD_BACK));
      // The answer is waited for apart from this handler: the request goes on only when the handler is back.
      sent();
      await route.fallback().catch(() => {});
    };
    await page.route("**/*", hold);
    return async () => {
      const until = Date.now() + 4000;
      while (waiting.size > 0 && Date.now() < until) await Promise.race([Promise.all([...waiting]), new Promise((done) => setTimeout(done, 100))]);
      await page.unroute("**/*", hold).catch(() => {});
    };
  }

  private async step(step: Step): Promise<void> {
    const page = this.page;
    if ("click" in step) await page.locator(step.click).first().click();
    else if ("fill" in step) await page.locator(step.fill).first().fill(step.text);
    else if ("press" in step) await page.keyboard.press(step.press);
    else if ("wait" in step) await page.locator(step.wait).first().waitFor({ state: "visible" });
    else if ("gone" in step) await page.locator(step.gone).first().waitFor({ state: "hidden" });
    else await page.waitForTimeout(step.pause);
  }

  private async steps(steps: Step[]): Promise<void> {
    for (const step of steps) await this.step(step);
    await this.settle();
  }

  /** Loads the screen afresh. False, with a finding, when it cannot be judged. */
  private async load(): Promise<boolean> {
    try {
      await this.page.setViewportSize({ width: this.size.width, height: this.size.height });
      // A page has as long to load as it then has to show it is ready: a server under a full run's load is slow, which is no fault of a screen
      // (measured on AMP: one load in 240 passed a step's 6 s while another suite ran beside it).
      const answer = await this.page.goto(this.base.replace(/\/$/, "") + this.screen.path, { waitUntil: "load", timeout: 15_000 });
      if (answer && answer.status() >= 400) {
        this.add("loads", "loading", this.screen.path, `the server answered ${answer.status()}`);
        return false;
      }
      // The steps before may be what brings the screen up: it is ready after them.
      for (const step of this.screen.before ?? []) await this.step(step);
      await this.page.locator(this.screen.ready).first().waitFor({ state: "visible", timeout: 15_000 });
      await this.settle(1500);
      await this.calm();
      return true;
    } catch (error) {
      this.add("loads", "loading", this.screen.path, firstLine(error));
      return false;
    }
  }

  // --- what is judged with nothing done to the page --------------------------

  /** `modal`: an open modal overlay is judged alone, since what is behind it cannot be used. */
  private async still(when: string, modal = false): Promise<void> {
    const page = this.page;
    if (this.wants("touch-target") && this.size.touch) {
      for (const f of await page.evaluate(([least, ex, m]) => __ui.targets(least, ex, m), [TARGET, this.excuses("touch-target"), modal] as const)) this.add("touch-target", when, f.what, f.fault);
    }
    if (this.wants("field-text")) {
      const fields = await page.evaluate(([root, ex]) => __ui.fields(root, ex), [modal ? "[data-ui-check-overlay]" : null, this.excuses("field-text")] as const);
      for (const f of fields) if (f.typed && !f.excused && f.size < FIELD_TEXT - 0.01) this.add("field-text", when, f.what, `its text is ${round(f.size)} px, under ${FIELD_TEXT}`);
    }
    if (this.wants("clipping")) {
      for (const f of await page.evaluate(([mobile, ex, m]) => __ui.clipping(mobile, ex, m), [this.size.touch, this.excuses("clipping"), modal] as const)) this.add("clipping", when, f.what, f.fault);
    }
    if (this.wants("on-a-line")) {
      for (const f of await page.evaluate(([room, ex, m]) => __ui.onLines(room, ex, m), [LINE_ROOM, this.excuses("on-a-line"), modal] as const)) this.add("on-a-line", when, f.what, f.fault);
    }
    if (this.wants("edge-accent")) {
      for (const f of await page.evaluate(([ex, m]) => __ui.accents(ex, m), [this.excuses("edge-accent"), modal] as const)) this.add("edge-accent", when, f.what, f.fault);
    }
    if (this.wants("row-target")) {
      for (const f of await page.evaluate(([ex, m]) => __ui.rows(ex, m), [this.excuses("row-target"), modal] as const)) this.add("row-target", when, f.what, f.fault);
    }
    const steps = this.product.types;
    if (steps && this.wants("type-scale")) {
      for (const f of await page.evaluate(([list, ex, m]) => __ui.scale(list, ex, m), [steps, this.excuses("type-scale"), modal] as const)) this.add("type-scale", when, f.what, f.fault);
    }
    if (this.wants("one-overlay")) {
      const open = await page.evaluate(() => __ui.stacked());
      if (open.length > 1) this.add("one-overlay", when, open[open.length - 1] ?? "a sheet", `is open over ${open.slice(0, -1).join(" and ")}`);
    }
    if (this.wants("names")) await this.names(when);
  }

  private async names(when: string): Promise<void> {
    const excuses = this.excuses("names");
    const { nodes } = (await this.cdp.send("Accessibility.getFullAXTree")) as { nodes: { ignored?: boolean; role?: { value?: string }; name?: { value?: string }; backendDOMNodeId?: number }[] };
    for (const node of nodes) {
      const role = node.role?.value ?? "";
      if (node.ignored || !NAMED.has(role) || (node.name?.value ?? "").trim() !== "" || node.backendDOMNodeId === undefined) continue;
      try {
        const { object } = await this.cdp.send("DOM.resolveNode", { backendNodeId: node.backendDOMNodeId });
        if (!object.objectId) continue;
        const { result } = await this.cdp.send("Runtime.callFunctionOn", {
          objectId: object.objectId,
          returnByValue: true,
          arguments: [{ value: excuses }],
          functionDeclaration: `function (excuses) {
            if (!(this instanceof Element)) return null;
            for (const selector of excuses) { try { if (this.closest(selector)) return null; } catch {} }
            if (this.closest("[inert]")) return null;
            return window.__ui.describe(this);
          }`,
        });
        if (typeof result.value === "string") this.add("names", when, result.value, `has no accessible name (role ${role})`);
      } catch {
        // The node left the page between the two questions.
      }
    }
  }

  // --- bars ------------------------------------------------------------------

  /** The bars the screen showed when it loaded. Scrolling must not lose one. */
  private readonly shown = new Set<string>();

  /** `present`: every bar the screen loaded with must still be shown. */
  private async bars(when: string, keyboard: boolean, present = false): Promise<void> {
    if (!this.wants("bar-bottom")) return;
    const bars = await this.page.evaluate((extra) => __ui.bars(extra), this.screen.bars ?? []);
    if (present) for (const what of this.shown) if (!bars.some((bar) => bar.what === what)) this.add("bar-bottom", when, what, "is no longer shown");
    // A window lower than LOW with no keyboard up is most often one enlarged to 400%: there a page may let go of its bars and scroll whole.
    const low = !keyboard && this.size.height < LOW;
    for (const bar of bars) {
      if (!bar.held) {
        if (!low) this.add("bar-bottom", when, bar.what, "is not held to the bottom edge: it is neither fixed nor sticky, and scrolls away with the page");
        continue;
      }
      // Under a keyboard, the bar being typed in must stand on the keyboard. Another may stay beneath it, but may not float.
      const loose = keyboard && !bar.typing ? bar.off < -SLACK : Math.abs(bar.off) > SLACK;
      if (loose) {
        this.add("bar-bottom", when, bar.what, `its bottom edge is ${round(Math.abs(bar.off))} px ${bar.off < 0 ? "above" : "below"} the bottom edge of the visual viewport`);
      } else if (bar.under && Math.abs(bar.off) <= SLACK) {
        this.add("bar-bottom", when, bar.what, `is covered at the bottom edge by ${bar.under}`);
      }
    }
  }

  /** The bars stay where they are while the screen scrolls. What a finger does to a phone's own browser bars cannot be made here, so what lets it
   *  happen is judged: they move when the document scrolls, and only then. */
  private async stay(when: string): Promise<void> {
    if (!this.wants("bar-still")) return;
    const bars = (await this.page.evaluate((extra) => __ui.bars(extra), this.screen.bars ?? [])).filter((bar) => bar.held);
    // A low window may let go of its bars (`bar-bottom`): then they are not held. One that is held there stays still like any other.
    if (bars.length === 0) return;
    const room = await this.page.evaluate(() => __ui.pageScrolls());
    if (room > SLACK) for (const bar of bars) this.add("bar-still", when, bar.what, `the page itself scrolls under it, by ${round(room)} px: a phone's browser moves its own bars as a page scrolls, and the bar with them. Scroll a region above the bar instead`);
    await this.page.evaluate(([extra, frames]) => __ui.glide(extra, frames), [this.screen.bars ?? [], GLIDE_FRAMES] as const);
    const end = Date.now() + 10_000;
    let seen: Glided[] | null = null;
    while (seen === null) {
      if (Date.now() > end) throw new Error("the page drew too few frames in 10 s to say whether its bars stay still");
      await this.page.waitForTimeout(100);
      seen = await this.page.evaluate(() => __ui.glided());
    }
    for (const bar of seen) {
      if (bar.gone > 0) this.add("bar-still", when, bar.what, "goes away while the screen scrolls");
      else if (bar.low > SLACK || bar.high > SLACK) this.add("bar-still", when, bar.what, `moves ${round(Math.max(bar.low, bar.high))} px ${bar.high > bar.low ? "up" : "down"} while the screen scrolls`);
    }
    await this.settle(300); // what the scroll set off is over before anything else is measured
  }

  private async edges(when: string): Promise<void> {
    if (!this.wants("scroll-edge")) return;
    for (const f of await this.page.evaluate((extra) => __ui.edges(extra), this.screen.bars ?? [])) this.add("scroll-edge", when, f.what, f.fault);
  }

  private async drag(x: number, y: number, by: number): Promise<void> {
    await drag(this.page, this.cdp, this.size.touch ? this.finger : "wheel", x, y, by);
  }

  private async sweep(): Promise<void> {
    if (!this.wants("bar-bottom")) return;
    const page = this.page;
    const bars = await page.evaluate((extra) => __ui.bars(extra), this.screen.bars ?? []);
    if (bars.length === 0) return;
    for (const bar of bars) this.shown.add(bar.what);
    await this.bars("as loaded", false);
    for (const where of ["end", "start", "middle"] as const) {
      await page.evaluate((w) => __ui.scrollAll(w), where);
      await this.settle(300);
      await this.bars(`with every region scrolled to its ${where}`, false, true);
    }
    await page.evaluate(() => __ui.scrollAll("start"));
    if (this.size.touch) {
      // A phone browser's own bars come and go, and for a moment the window's height is not the visual viewport's.
      await page.evaluate((by) => __ui.tall(by), BROWSER_BARS);
      await this.settle(300);
      await this.bars(`when the window says it is ${BROWSER_BARS} px taller than what is seen (a browser's bars moving)`, false);
      await page.evaluate(() => __ui.tall(0));
      await this.settle(300);
    }
    const grips =[...(await page.evaluate(() => __ui.grips())).slice(0, 3), ...bars.slice(0, 2).map((bar) => ({ what: bar.what, x: bar.x, y: bar.y }))];
    const how = this.size.touch ? "a finger's drag" : "the wheel";
    for (const grip of grips) {
      for (const [by, word] of [[420, "up"], [-900, "down past its start"], [1600, "up past its end"]] as const) {
        await this.drag(grip.x, grip.y, by);
        await this.settle(300);
        await this.bars(`after ${how} ${word} on ${grip.what}`, false, true);
      }
      await page.evaluate(() => {
        __ui.scrollAll("start");
        window.scrollTo(0, 0);
      });
    }
  }

  // --- keyboard --------------------------------------------------------------

  private async keysUp(mode: "shrinks" | "covers", pan = 0): Promise<void> {
    if (mode === "shrinks") await this.page.setViewportSize({ width: this.size.width, height: this.size.height - this.size.keys });
    else await this.page.evaluate(([k, p]) => __ui.keyboard(k, p), [this.size.keys, pan] as const);
    await this.settle(GLIDE);
  }

  private async keysDown(): Promise<void> {
    await this.page.evaluate(() => {
      __ui.keyboard(0, 0);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await this.page.setViewportSize({ width: this.size.width, height: this.size.height });
    await this.settle(500);
  }

  /** One field with a keyboard up, both ways. `after` judges whatever else must hold then. An excused field is still typed in, so the bars and the
   *  overlay are judged under its keyboard; `quick` leaves out the drags of the page under the keyboard. */
  private async typeIn(id: number, where: string, after: (when: string) => Promise<void>, how: { judged: boolean; quick: boolean }): Promise<void> {
    const page = this.page;
    for (const mode of ["shrinks", "covers"] as const) {
      const when = `${where}with a keyboard up (${mode === "shrinks" ? "the viewport shrinks" : "the keyboard covers the page"})`;
      try {
        await page.locator(`[data-ui-check-field="${id}"]`).focus({ timeout: 2000 });
        await this.keysUp(mode);
        const pan = await page.evaluate((n) => __ui.reveal(n), id);
        if (mode === "covers" && pan > 0) await this.keysUp(mode, pan);
        else await this.settle(GLIDE);
        const field = await page.evaluate(([n, slack]) => __ui.fieldStands(n, slack), [id, SLACK] as const);
        if (field.gone) {
          if (how.judged) this.add("keyboard", when, `field ${id}`, "the field went away when the keyboard came up");
        } else if (how.judged && this.wants("field-text") && field.size < FIELD_TEXT - 0.01) {
          this.add("field-text", when, field.what, `its text is ${round(field.size)} px while it has the focus, under ${FIELD_TEXT}`);
        }
        if (!field.gone && how.judged && this.wants("keyboard")) {
          if (!field.focused) this.add("keyboard", when, field.what, "the field lost the focus when the keyboard came up");
          if (!field.whole) this.add("keyboard", when, field.what, `the focused field is not wholly in view: ${field.cut} px of it is outside the visual viewport`);
          else if (field.covered) this.add("keyboard", when, field.what, `the focused field is covered by ${field.covered}`);
          if (field.submit && !field.submit.whole) this.add("keyboard", when, field.submit.what, `the field's submit button is not wholly in view: ${field.submit.cut} px of it is outside the visual viewport`);
          else if (field.submit?.covered) this.add("keyboard", when, field.submit.what, `the field's submit button is covered by ${field.submit.covered}`);
        }
        await after(when);
        if (mode === "covers" && !how.quick) {
          // A person can drag the page under a keyboard that covers it: bars and overlays must follow.
          for (const by of [Math.round(this.size.keys / 2), this.size.keys]) {
            await this.keysUp(mode, by);
            await after(`${when}, the page dragged ${by} px`);
          }
        }
      } catch (error) {
        this.add("loads", when, `field ${id}`, firstLine(error));
      }
      await this.keysDown();
    }
  }

  private async keyboard(): Promise<void> {
    if (this.size.keys === 0 || !(this.wants("keyboard") || this.wants("bar-bottom") || this.wants("field-text"))) return;
    // Every field: the fifth of a long form is as likely to go under the keys as the first.
    const fields = (await this.page.evaluate((ex) => __ui.fields(null, ex), this.excuses("keyboard"))).filter((f) => f.keys);
    for (const [i, field] of fields.entries()) await this.typeIn(field.id, "", (when) => this.bars(when, true), { judged: !field.excused, quick: i >= FULL_FIELDS });
  }

  // --- states ----------------------------------------------------------------

  private async shift(when: string, moves: string | undefined): Promise<void> {
    if (!this.wants("layout-shift")) return;
    const shift = await this.page.evaluate(() => __ui.shifted());
    if (shift === null || moves !== undefined || shift.value <= SHIFT_LIMIT) return;
    this.add("layout-shift", when, shift.moved[0] ?? "the page", `content moved: a shift of ${shift.value.toFixed(3)}, over ${SHIFT_LIMIT}${shift.moved.length > 1 ? ` (also ${shift.moved.slice(1).sort().join("; ")})` : ""}`);
  }

  private async states(): Promise<void> {
    for (const state of this.screen.states ?? []) {
      const when = `in the state "${state.name}"`;
      // Each state from the screen as it loads, not as the rules before left it.
      if (!(await this.load())) return;
      try {
        await this.page.evaluate(() => {
          __ui.shifted();
          __ui.talkWatch();
        });
        await this.steps(state.steps);
        await this.calm();
        // An answer that is written a while: to its end.
        for (let waited = 0; waited < 5000 && (await this.page.evaluate(() => __ui.answering())); waited += 100) await this.page.waitForTimeout(100);
        await this.calm();
        for (const f of await this.page.evaluate(() => __ui.talkMoved())) this.add("talk-still", when, f.what, f.fault);
        await this.shift(`entering the state "${state.name}"`, state.moves);
        await this.still(when);
        await this.bars(when, false);
        await this.edges(when);
        await this.stay(when);
      } catch (error) {
        this.add("loads", when, state.name, firstLine(error));
      }
    }
  }

  // --- overlays --------------------------------------------------------------

  private async overlayStands(overlay: Overlay, when: string): Promise<{ outside: { x: number; y: number } | null; middle: { x: number; y: number }; focusIn: boolean; focus: string } | null> {
    const s = await this.page.evaluate(([scrim, slack]) => __ui.overlayStands(scrim, slack), [overlay.scrim ?? null, SLACK] as const);
    if (s.gone) {
      this.add("loads", when, overlay.name, "the overlay is no longer open");
      return null;
    }
    if (s.turned) this.add("turned", when, s.what, s.turned);
    if (!s.whole) this.add("overlay-covers", when, s.what, `is not wholly in the visual viewport: it spans ${s.rect[0]},${s.rect[1]} to ${s.rect[2]},${s.rect[3]} and the viewport ${s.view[0]},${s.view[1]} to ${s.view[2]},${s.view[3]}`);
    if (overlay.modal !== false && s.through.length > 0) this.add("overlay-covers", when, s.what, `the page behind shows through at the ${s.through.join(", the ")}`);
    return s;
  }

  private async overlay(overlay: Overlay): Promise<void> {
    const page = this.page;
    const modal = overlay.modal !== false;
    const named = `with "${overlay.name}" open`;
    if (!(await this.load())) return;
    try {
      await page.evaluate(() => __ui.shifted());
      const last = overlay.open.map((step) => "click" in step).lastIndexOf(true);
      // What the overlay reads from the server comes once it is up, as on a slow connection: what moves then is a shift.
      const answers = await this.holdBack();
      try {
        for (const [i, step] of overlay.open.entries()) {
          if (i === last && "click" in step) await page.locator(step.click).first().evaluate((el) => el.setAttribute("data-ui-check-trigger", ""));
          await this.step(step);
        }
        // On a slow machine the overlay is put on the page a moment after the press: it is waited for (each answer is held its half
        // second meanwhile), then for its way in to end.
        await page
          .locator(overlay.root ?? "[role=dialog], dialog[open], [data-ui~=sheet], [data-ui~=dialog]")
          .first()
          .waitFor({ state: "visible", timeout: 3000 })
          .catch(() => {});
      } finally {
        await answers();
      }
      await this.calm();
      await this.settle(900);
      const found = await page.evaluate((selector) => __ui.overlay(selector), overlay.root ?? null);
      if (found === null) {
        this.add("loads", named, overlay.name, `nothing opened: no visible ${overlay.root ?? "[role=dialog], dialog[open], [data-ui~=sheet] or [data-ui~=dialog]"}`);
        return;
      }
      await this.shift(`opening "${overlay.name}"`, undefined);
      const stands = await this.overlayStands(overlay, named);
      if (!stands) return;

      if (modal && this.wants("overlay-focus")) {
        if (!stands.focusIn) this.add("overlay-focus", named, found, `opening it left focus on ${stands.focus}, outside it`);
        // Once round and past where it began, each way: a trap that lets go at the last control is no trap.
        const round = Math.min((await page.evaluate(() => __ui.stops())) + 2, 60);
        for (const key of [...Array<string>(round).fill("Tab"), ...Array<string>(round).fill("Shift+Tab")]) {
          await page.keyboard.press(key);
          const at = await page.evaluate(() => __ui.focusAt());
          if (!at.open) {
            this.add("overlay-focus", named, found, `${key} closed it`);
            return;
          }
          if (!at.inside) {
            this.add("overlay-focus", named, found, `${key} moves focus out of it, to ${at.what}`);
            break;
          }
        }
      }

      if (modal && this.wants("overlay-scroll")) {
        await page.evaluate(() => __ui.scrollWatch("[data-ui-check-overlay]"));
        for (const point of [stands.outside, stands.middle]) {
          if (!point) continue;
          await this.drag(point.x, point.y, 900);
          await this.drag(point.x, point.y, -400);
        }
        await this.settle(300);
        for (const moved of await page.evaluate(() => __ui.scrollMoved())) this.add("overlay-scroll", named, moved.what, `scrolled ${moved.by} px behind the open overlay`);
      }

      await this.still(named, modal);

      if (this.size.keys > 0) {
        const fields = (await page.evaluate((ex) => __ui.fields("[data-ui-check-overlay]", ex), this.excuses("keyboard"))).filter((f) => f.keys);
        for (const [i, field] of fields.entries()) {
          await this.typeIn(field.id, `${named}, `, async (when) => {
            await this.overlayStands(overlay, when);
            // A bar behind a modal overlay is out of use; beside a panel that is not modal it must still hold.
            if (!modal) await this.bars(when, true);
          }, { judged: !field.excused, quick: i >= FULL_FIELDS });
        }
      }

      if (!modal) return;
      await page.evaluate(() => __ui.shifted());
      if (overlay.close) await this.steps(overlay.close);
      else await page.keyboard.press("Escape");
      let at = await page.evaluate(() => __ui.focusAt());
      for (let waited = 0; at.open && waited < 1500; waited += 100) {
        await page.waitForTimeout(100);
        at = await page.evaluate(() => __ui.focusAt());
      }
      if (at.open) {
        this.add("overlay-focus", named, found, overlay.close ? "its closing steps do not close it" : "Escape does not close it");
        return;
      }
      await this.settle(900);
      at = await page.evaluate(() => __ui.focusAt());
      // The control may have been drawn again while the overlay was open: the one now in its place counts.
      const opener = overlay.open[last];
      const again = !at.onTrigger && opener && "click" in opener ? await page.locator(opener.click).first().evaluate((el) => el === document.activeElement).catch(() => false) : false;
      if (this.wants("overlay-focus") && !at.onTrigger && !again) this.add("overlay-focus", `after closing "${overlay.name}"`, found, `focus is on ${at.what}, not on the control that opened it`);
      await this.shift(`closing "${overlay.name}"`, undefined);
    } catch (error) {
      this.add("loads", named, overlay.name, firstLine(error));
    }
  }

  async run(): Promise<void> {
    this.cdp = await this.page.context().newCDPSession(this.page);
    if (this.size.inset > 0) await this.cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: this.size.inset } });
    await this.cdp.send("Accessibility.enable");
    if (!(await this.load())) return;
    await this.shift("while loading", undefined);
    await this.still("as loaded");
    await this.edges("as loaded");
    await this.stay("as loaded");
    await this.sweep();
    await this.keyboard();
    await this.states();
    for (const overlay of this.screen.overlays ?? []) {
      if (overlay.sizes && !overlay.sizes.includes(this.size.name)) continue;
      await this.keysDown().catch(() => {});
      await this.overlay(overlay);
    }
  }
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** The most, in ms, a page is given to glide what is typed in into view: a smooth scroll takes a quarter of a second, and longer on a slow
 *  machine. It is judged as soon as it rests. */
const GLIDE = 2500;

/** The colour codes a terminal error carries. */
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

function firstLine(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return (text.split("\n").find((line) => line.trim() !== "") ?? text).replace(COLOUR, "").trim();
}

async function judgeOne(browser: Browser, product: Product, screen: Screen, size: Size, options: Options, how: Finger): Promise<Finding[]> {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    isMobile: size.touch,
    hasTouch: size.touch,
    deviceScaleFactor: 1,
  });
  try {
    await context.addInitScript({ path: PROBE });
    if (product.local) {
      // Only on the product's own pages: a frame from elsewhere is given nothing.
      await context.addInitScript(([entries, origin]) => {
        if (location.origin !== origin) return;
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
      }, [product.local, new URL(options.url).origin] as const);
    }
    if (product.init) await context.addInitScript({ path: path.resolve(options.dir, product.init) });
    if (options.prepare) await options.prepare(context, screen);
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const judge = new Judge(page, options.url, product, screen, size, options.only, how);
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<"late">((done) => {
      timer = setTimeout(() => done("late"), 240_000);
    });
    const outcome = await Promise.race([judge.run().then(() => "done" as const), late]).catch((error: unknown) => {
      judge.findings.push({ rule: "loads", screen: screen.name, size: size.name, when: "judging", what: screen.path, fault: firstLine(error) });
      return "done" as const;
    });
    clearTimeout(timer);
    if (outcome === "late") judge.findings.push({ rule: "loads", screen: screen.name, size: size.name, when: "judging", what: screen.path, fault: "was not judged within four minutes" });
    if (judge.findings.length > 0 && options.shots) {
      await page.screenshot({ path: path.join(options.shots, `${screen.name}-${size.name}.png`) }).catch(() => {});
    }
    return judge.findings;
  } finally {
    await context.close().catch(() => {});
  }
}

/** Judges every screen of the product at every size. */
export async function check(product: Product, options: Options): Promise<Report> {
  const log = options.log ?? (() => {});
  // A name that is not there is an error, also beside one that is: what was asked for and not judged must not read as passed.
  for (const name of options.screens ?? []) if (!product.screens.some((screen) => screen.name === name)) throw new Error(`no screen named ${name}: one of ${product.screens.map((s) => s.name).join("; ")}`);
  for (const name of options.sizes ?? []) sizeNamed(name);
  const work: { screen: Screen; size: Size }[] = [];
  for (const screen of product.screens) {
    if (options.screens && !options.screens.includes(screen.name)) continue;
    // The sixteen; the held ones only where the screen names them.
    for (const size of screen.sizes ? EVERY_SIZE : SIZES) {
      if (screen.sizes && !screen.sizes.includes(size.name)) continue;
      if (options.sizes && !options.sizes.includes(size.name)) continue;
      work.push({ screen, size });
    }
  }
  if (work.length === 0) throw new Error("nothing to judge: no screen and size is left by the options given");
  const jobs = options.jobs ?? 4;
  if (!Number.isSafeInteger(jobs) || jobs < 1) throw new Error(`jobs must be a whole number, 1 or more: ${options.jobs}`);
  // Playwright is loaded only when the check must start a browser itself, so a product that brings its own needs no install here.
  const browser = options.browser ?? (await (await import("playwright")).chromium.launch());
  const report: Report = { product: product.product, findings: [], judged: [], excuses: [...(product.excuse ?? []), ...product.screens.flatMap((s) => s.excuse ?? [])], ...sorted(product) };
  try {
    const how = work.some((job) => job.size.touch) ? await finger(browser) : "wheel";
    if (how !== "touches") log(`a finger is played by ${how === "gesture" ? "the browser's own scroll gesture" : "the wheel"}: this browser does not scroll to touches`);
    let next = 0;
    const worker = async (): Promise<void> => {
      for (;;) {
        const job = work[next++];
        if (!job) return;
        const started = Date.now();
        const found = await judgeOne(browser, product, job.screen, job.size, options, how);
        report.findings.push(...found);
        report.judged.push({ screen: job.screen.name, size: job.size.name, ms: Date.now() - started });
        // "found", not a verdict: whether a finding fails the run is the product's to say (its known and advisory lists, report.ts).
        log(`${found.length === 0 ? "ok   " : "found"} ${job.screen.name} at ${job.size.name}${found.length === 0 ? "" : `: ${found.length}`}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(jobs, work.length) }, worker));
  } finally {
    if (!options.browser) await browser.close();
  }
  if (report.judged.length !== work.length) throw new Error(`${work.length} screen-sizes were to be judged and ${report.judged.length} were`);
  return report;
}
