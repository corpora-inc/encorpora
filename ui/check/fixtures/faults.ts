// Each fault is the page that passes (fine.html) with one thing broken, and
// the rules that must then fail: those and no others. A rule that cannot be
// made to fail by its fault is not a rule.

import type { RuleId } from "../src/rules.ts";

export interface Fault {
  name: string;
  /** What a person would say is wrong. */
  says: string;
  /** Styles added after the page's own. */
  css?: string;
  /** Script run after the page's own. */
  js?: string;
  /** Text of the page replaced: [from, to]. */
  swap?: [string, string];
  /** The rules that fail, at every size tried. */
  fails: RuleId[];
  /** Rules that fail too at some sizes, as a consequence. */
  also?: RuleId[];
}

export const FAULTS: Fault[] = [
  {
    name: "loose-bar",
    says: "The document scrolls under a sticky composer, and at the end of the page the composer rides up off the bottom edge.",
    css: `html, body { height: auto; overflow: visible; overscroll-behavior: auto }
      .shell { position: static; height: auto; min-height: 100dvh }
      main { overflow: visible; flex: none }
      .composer { position: sticky; bottom: 0 }
      body::after { content: ""; display: block; height: 124px }`,
    // A document that scrolls also scrolls behind an open sheet.
    fails: ["bar-bottom", "keyboard", "overlay-scroll"],
  },
  {
    name: "under-keyboard",
    says: "The shell is sized to the layout viewport, so a keyboard that covers the page covers the composer.",
    css: ".shell { top: 0 !important; height: 100dvh !important }",
    fails: ["bar-bottom", "keyboard"],
  },
  {
    name: "window-height",
    says: "The page takes the window's height less the visual viewport's for a keyboard, and lifts the composer by it. On a phone the two differ whenever the browser's bars move.",
    js: `const lift = () => {
        const by = window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop;
        document.querySelector(".composer").style.marginBottom = by > 0 && by < 80 ? by + "px" : "";
      };
      window.addEventListener("resize", lift);
      window.visualViewport.addEventListener("resize", lift);`,
    fails: ["bar-bottom"],
  },
  {
    name: "sheet-under-keyboard",
    says: "The sheet is sized to the layout viewport, so a keyboard that covers the page covers the sheet's field.",
    css: "dialog { top: 0 !important; height: 100dvh !important }",
    fails: ["overlay-covers", "keyboard"],
  },
  {
    name: "short-scrim",
    says: "The sheet's dimmed layer stops short of the bottom of the screen.",
    css: "dialog { height: calc(var(--view) * 0.6) !important } dialog::backdrop { display: none }",
    fails: ["overlay-covers"],
  },
  {
    name: "scroll-behind",
    says: "The page behind the open sheet scrolls.",
    css: `html, body { height: auto; overflow: visible; overscroll-behavior: auto }
      body::after { content: ""; display: block; height: 2400px }`,
    fails: ["overlay-scroll"],
  },
  {
    name: "focus-leaves",
    says: "The sheet is opened without being made modal: Tab walks out of it and Escape does not close it.",
    swap: ["sheet.showModal()", "sheet.show()"],
    js: `document.getElementById("sheet").addEventListener("keydown", (event) => event.stopImmediatePropagation(), true);`,
    fails: ["overlay-focus"],
  },
  {
    name: "focus-lost",
    says: "Closing the sheet leaves focus nowhere.",
    js: `document.getElementById("sheet").addEventListener("close", () => setTimeout(() => document.activeElement.blur(), 0));`,
    fails: ["overlay-focus"],
  },
  {
    name: "turned",
    says: "The sheet is drawn turned a quarter.",
    css: "dialog { transform: rotate(90deg) }",
    // Turned, it no longer fits the screen, and on a wide screen its field is off it.
    fails: ["turned", "overlay-covers"],
    also: ["keyboard"],
  },
  {
    name: "upside-down",
    says: "The sheet is drawn upside down.",
    css: "dialog { transform: rotate(180deg) }",
    fails: ["turned"],
  },
  {
    name: "let-go",
    says: "The composer is not held: it is the last thing on a page that scrolls, and is out of sight until the end.",
    css: `html, body { height: auto; overflow: visible; overscroll-behavior: auto }
      .shell { position: static; height: auto }
      main { overflow: visible; flex: none }`,
    fails: ["bar-bottom"],
    also: ["keyboard", "overlay-scroll"],
  },
  {
    name: "shift",
    says: "Adding a note puts a notice above the notes and pushes them all down.",
    js: `document.getElementById("say").addEventListener("submit", () => {
      const notice = document.createElement("p");
      notice.textContent = "Saved.";
      notice.style.cssText = "margin:0;padding:24px 16px;background:#fae7f1";
      document.querySelector("header").after(notice);
    });`,
    fails: ["layout-shift"],
  },
  {
    name: "small-target",
    says: "The Rename button is 28 px high.",
    css: "#rename { min-height: 0; height: 28px }",
    fails: ["touch-target"],
  },
  {
    name: "covered-target",
    says: "Something lies over the menu button, and no scrolling frees it.",
    js: `{
        const r = document.getElementById("menu").getBoundingClientRect();
        const lid = document.createElement("div");
        lid.style.cssText = "position:fixed;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;background:rgb(255 255 255 / 0.5)";
        document.body.append(lid);
      }`,
    fails: ["touch-target"],
  },
  {
    name: "small-text",
    says: "The composer's text is 14 px.",
    css: ".composer textarea { font-size: 14px }",
    fails: ["field-text"],
  },
  {
    name: "no-name",
    says: "The menu button has an icon and no name.",
    js: `document.getElementById("menu").removeAttribute("aria-label");`,
    fails: ["names"],
  },
  {
    name: "sideways",
    says: "A line under the title is wider than any screen.",
    js: `const line = document.createElement("p");
      line.textContent = "A line that runs off the right edge of every screen.";
      line.style.cssText = "position:absolute;left:16px;top:64px;margin:0;width:1500px;pointer-events:none";
      document.querySelector(".shell").append(line);`,
    fails: ["clipping"],
  },
  {
    name: "cut-text",
    says: "The title is cut off with an ellipsis.",
    css: "h1 { flex: none; width: 34px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }",
    fails: ["clipping"],
  },
];

/** A fault a device is asked to find. `shows`: the one browser that shows it; another must not be failed for passing it. */
export type DeviceFault = Fault & { shows?: "safari" };

/** The faults a device is asked to find (device.ts), and the rules that then fail on it. A device has its own keyboard.
 *  Safari draws the whole page up over its keys, so a shell as high as the layout is still seen, and is found when the
 *  page is drawn back down. Chrome on Android draws it up too, and where the page lets no scroll out of its regions a
 *  finger cannot draw it back: there the same shell shows no fault. */
export const DEVICE_FAULTS: DeviceFault[] = [
  ...FAULTS.filter((fault) => ["loose-bar", "under-keyboard", "sheet-under-keyboard", "short-scrim", "let-go", "small-target", "small-text", "sideways", "cut-text"].includes(fault.name)).map(
    (fault): DeviceFault => ({
      ...fault,
      fails: fault.fails.filter((rule) => ["bar-bottom", "overlay-covers", "touch-target", "field-text", "clipping"].includes(rule)),
      also: ["keyboard", "bar-bottom", "overlay-covers"],
      ...(fault.name === "under-keyboard" ? { shows: "safari" as const } : {}),
    }),
  ),
  {
    name: "in-the-home-bar",
    says: "The composer ignores the part of the screen the device keeps for itself, and its button lies under the home indicator.",
    css: ".composer { padding-bottom: 0 !important }",
    fails: ["safe-area"],
    // A touch there is the device's own: on Android it may not reach the field, and no keyboard comes.
    also: ["keyboard"],
  },
];

/** The page with a fault put in. */
export function broken(page: string, fault: Fault): string {
  let out = page;
  if (fault.swap) {
    if (!out.includes(fault.swap[0])) throw new Error(`${fault.name}: the page has no "${fault.swap[0]}" to replace`);
    out = out.replace(fault.swap[0], fault.swap[1]);
  }
  if (fault.css) out = out.replace("</head>", `<style>${fault.css}</style></head>`);
  if (fault.js) out = out.replace("</body>", `<script>${fault.js}</script></body>`);
  return out;
}
