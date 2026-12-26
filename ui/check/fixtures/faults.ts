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
    fails: ["bar-bottom", "bar-still", "keyboard", "overlay-scroll"],
  },
  {
    name: "page-scrolls-under",
    says: "The document scrolls under a sticky composer that every still measurement finds on the bottom edge: on a phone the browser's own bars come and go under the finger, and the composer jumps with them. Found on an iPad and an Android phone.",
    css: `html, body { height: auto; overflow: visible; overscroll-behavior: auto }
      .shell { position: static; height: auto; min-height: 100dvh }
      main { overflow: visible; flex: none }
      .composer { position: sticky; bottom: var(--keys, 0px) }`,
    js: `const stand = () => {
        const v = window.visualViewport;
        document.documentElement.style.setProperty("--keys", Math.max(0, document.documentElement.clientHeight - v.height - v.offsetTop) + "px");
      };
      window.visualViewport.addEventListener("resize", stand);
      window.visualViewport.addEventListener("scroll", stand);`,
    fails: ["bar-still", "overlay-scroll"],
    also: ["bar-bottom", "keyboard"],
  },
  {
    name: "inner-scroller",
    says: "The notes scroll in a column in the middle of the screen: the scrollbar stands beside the words with an empty margin past it, and a finger on the margin scrolls nothing. Found on an iPad on its side.",
    css: "main { align-self: center; width: calc(100% - 60px) }",
    fails: ["scroll-edge"],
  },
  {
    name: "bar-hops",
    says: "The composer lifts by 14 px as the notes begin to scroll and settles when they stop: at rest it is where it should be.",
    js: `let settle = 0;
      document.getElementById("notes").addEventListener("scroll", () => {
        const bar = document.querySelector(".composer");
        bar.style.transform = "translateY(-14px)";
        clearTimeout(settle);
        settle = setTimeout(() => (bar.style.transform = ""), 120);
      });`,
    fails: ["bar-still"],
    // Measured straight after a finger's drag it may still be up.
    also: ["bar-bottom"],
  },
  {
    name: "bar-hops-at-the-top",
    says: "The composer hops as the notes come back to their beginning, and has settled a moment later.",
    js: `document.getElementById("notes").addEventListener("scroll", (event) => {
        if (event.target.scrollTop > 0) return;
        const bar = document.querySelector(".composer");
        bar.style.transform = "translateY(-14px)";
        setTimeout(() => (bar.style.transform = ""), 120);
      });`,
    fails: ["bar-still"],
    also: ["bar-bottom"],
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
    // The composer is over a page that scrolls, too.
    fails: ["bar-still", "overlay-scroll"],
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
    name: "late-row",
    says: "The sheet asks the server for something as it opens and puts a row above its field when the answer comes. It waits a moment for the answer before it shows, so beside its server it opens whole and nothing is seen to move; on a person's connection it opens without the row, and the heading jumps when the row comes.",
    swap: [
      'document.getElementById("rename").addEventListener("click", () => sheet.showModal());',
      `document.getElementById("rename").addEventListener("click", () => {
    const answer = fetch("/fine?who").then(() => {
      if (document.getElementById("late")) return;
      const row = document.createElement("p");
      row.id = "late";
      row.textContent = "Last renamed by Avery.";
      row.style.cssText = "margin:0;padding:40px 0";
      document.getElementById("rename-form").before(row);
    });
    Promise.race([answer, new Promise((done) => setTimeout(done, 120))]).then(() => sheet.showModal());
  });`,
    ],
    fails: ["layout-shift"],
  },
  {
    name: "on-a-line",
    says: "Two chips at the foot of a setting rest on the line that begins the next one.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><div style="display:flex;gap:8px;margin-top:16px"><button type="button">Bob</button><button type="button">Jim</button></div><p style="border-top:1px solid #c5d6e0;padding-top:16px">The next setting.</p>',
    ],
    fails: ["on-a-line"],
  },
  {
    name: "talk-follows",
    says: "The talk follows its answer down: what was asked rides up as each line of the answer comes, and the first line with it.",
    js: `{
      const notes = document.getElementById("notes");
      notes.dataset.ui = "talk";
      notes.style.padding = "0 16px";
      document.getElementById("say").addEventListener("submit", () => {
        const mine = notes.lastElementChild;
        const turn = document.createElement("article");
        turn.dataset.ui = "turn";
        turn.setAttribute("aria-busy", "true");
        turn.innerHTML = '<p data-ui="turn-said" style="margin:0 0 12px">What shall I buy?</p>';
        notes.append(turn);
        mine.remove();
        notes.scrollTop = notes.scrollHeight;
        const words = ["Milk.", "Bread, if there is none.", "And something for the cat."];
        for (const [i, word] of [...words, ...words, ...words].entries()) setTimeout(() => {
          const p = document.createElement("p");
          p.textContent = word;
          turn.append(p);
          notes.scrollTop = notes.scrollHeight;
          if (i === 8) turn.removeAttribute("aria-busy");
        }, 900 + i * 60);
      });
    }`,
    fails: ["talk-still"],
  },
  {
    name: "sheet-on-sheet",
    says: "A sheet is opened over a sheet that is still open under it.",
    js: `document.getElementById("sheet").dataset.ui = "sheet";
      document.getElementById("rename").addEventListener("click", () => {
        const under = document.createElement("section");
        under.dataset.ui = "sheet";
        under.textContent = "Another sheet";
        under.style.cssText = "position:fixed;left:0;right:0;bottom:0;padding:16px;background:#fff";
        document.querySelector(".shell").append(under);
        document.getElementById("sheet").addEventListener("close", () => under.remove(), { once: true });
      });`,
    fails: ["one-overlay"],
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
    name: "cut-in-a-turned-box",
    says: "A panel drawn a quarter turn round cuts the line it holds: the line is longer than the panel.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><div style="width:120px;height:60px;overflow:hidden;transform-origin:0 0;transform:translateX(60px) rotate(90deg)"><p style="margin:0;width:200px;white-space:nowrap">A line longer than its panel.</p></div>',
    ],
    fails: ["clipping"],
  },
  {
    name: "held-button-under-keyboard",
    says: "A form's field is at the top and its button is held near the bottom of the screen: a keyboard that covers the page covers the button, and no scrolling brings it up.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><form onsubmit="return false"><label>Email <input type="email" style="font-size:16px;min-height:44px"></label><button type="submit" style="position:fixed;right:16px;bottom:96px;min-width:88px;min-height:44px">Sign in</button></form>',
    ],
    fails: ["keyboard"],
  },
  {
    name: "half-clipped",
    says: "A caption is clipped to its lower half and cut short besides: what is left to see is cut.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p style="margin:0;width:60px;overflow:hidden;white-space:nowrap;clip-path:inset(50% 0 0)">A caption longer than its box.</p>',
    ],
    fails: ["clipping"],
  },
  {
    name: "small-own-keys",
    says: 'A field typed in with the page\'s own keys (`inputmode="none"`) has text of 12 px.',
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><input inputmode="none" aria-label="Your answer" style="font-size:12px;min-height:44px">',
    ],
    fails: ["field-text"],
  },
  {
    name: "cut-text",
    says: "The title is cut off with an ellipsis.",
    css: "h1 { flex: none; width: 34px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }",
    fails: ["clipping"],
  },
  {
    name: "edge-border",
    says: "A box of advice has a thick coloured line down its left side.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p style="padding:8px 12px;border:1px solid #c5d6e0;border-left:4px solid #1d5c9e">Lock out the power first.</p>',
    ],
    fails: ["edge-accent"],
  },
  {
    name: "edge-shadow",
    says: "The chosen one is marked by a hard shadow down its left side.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p style="padding:8px 12px;box-shadow:inset 3px 0 0 #1d5c9e">The one that is chosen.</p>',
    ],
    fails: ["edge-accent"],
  },
  {
    name: "edge-strip",
    says: "A strip is drawn before a box, down its left side.",
    css: '.strip { position: relative; padding: 8px 12px } .strip::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: #1d5c9e }',
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p class="strip">The one that is chosen.</p>',
    ],
    fails: ["edge-accent"],
  },
  {
    name: "row-words-only",
    says: "Rows of a list open something, and only the name of each can be pressed.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><ul style="margin:0;padding:0;list-style:none"><li style="display:flex;justify-content:space-between;align-items:center;min-height:48px"><a href="#a" style="display:inline-flex;align-items:center;min-width:44px;min-height:44px">Bones</a><span>12 of 40</span></li><li style="display:flex;justify-content:space-between;align-items:center;min-height:48px"><a href="#b" style="display:inline-flex;align-items:center;min-width:44px;min-height:44px">Blood</a><span>3 of 18</span></li></ul>',
    ],
    fails: ["row-target"],
  },
];

/** Words of a size that is none of the product's. Judged only where a product lists its sizes, as the test does for this one. */
export const ODD_SIZE: Fault = {
  name: "odd-size",
  says: "A line is set in 15 px, where the page's sizes are 12, 17 and 20.",
  swap: [
    '<main id="notes" tabindex="0" aria-label="Notes so far">',
    '<main id="notes" tabindex="0" aria-label="Notes so far"><p style="font-size:15px">A size of its own.</p><p>x<sup style="font-size:11px">2</sup></p><svg role="img" aria-label="A bone" width="60" height="20"><text y="14" font-size="9">bone</text></svg>',
  ],
  fails: ["type-scale"],
};

/** The bar is held above the part of the screen the device keeps for itself, where it should reach the edge and pad its own controls: no
 *  fault at a size with no home indicator, and as high as the indicator at one that has it. Found on an iPad, on AMP's practice screen. */
export const OVER_INSET: Fault = {
  name: "over-the-inset",
  says: "The shell pads its foot by the device's inset, so the composer stands off the bottom edge with a band of page under it.",
  css: ".shell { padding-bottom: env(safe-area-inset-bottom) } .composer { padding-bottom: 8px }",
  fails: ["bar-bottom"],
};

/** A fault a device is asked to find. `shows`: the one browser that shows it; another must not be failed for passing it. */
export type DeviceFault = Fault & {
  shows?: "safari";
  /** Only a device that keeps part of its screen for itself can show it. */
  inset?: true;
};

/** The faults a device is asked to find (device.ts), and the rules that then fail on it. A device has its own keyboard.
 *  Safari draws the whole page up over its keys, so a shell as high as the layout is still seen, and is found when the
 *  page is drawn back down. Chrome on Android draws it up too, and where the page lets no scroll out of its regions a
 *  finger cannot draw it back: there the same shell shows no fault. */
export const DEVICE_FAULTS: DeviceFault[] = [
  ...FAULTS.filter((fault) => ["loose-bar", "page-scrolls-under", "bar-hops", "inner-scroller", "under-keyboard", "sheet-under-keyboard", "short-scrim", "let-go", "small-target", "small-text", "sideways", "cut-text", "on-a-line"].includes(fault.name)).map(
    (fault): DeviceFault => ({
      ...fault,
      fails: fault.fails.filter((rule) => ["bar-bottom", "bar-still", "scroll-edge", "overlay-covers", "touch-target", "field-text", "clipping", "on-a-line"].includes(rule)),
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
    inset: true,
  },
  { ...OVER_INSET, also: ["keyboard"], inset: true },
];

/** Pages that differ from the one that passes and are sound all the same: no rule may fail on them. Each was once a false finding
 *  on a product's real screen. */
export const SOUND: Fault[] = [
  {
    name: "lines-that-divide",
    says: "Lines that divide: 1 px down a side, a whole frame, a frame of one thickness in two colours, a table's cells, a triangle drawn with borders.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p style="padding:8px 12px;border-left:1px solid #46627a">Beside a line.</p><p style="padding:8px 12px;border:2px solid #46627a">In a frame.</p><p style="padding:8px 12px;border:2px solid #c5d6e0;border-left-color:#1d5c9e">In a frame of two colours.</p><table><tr><td style="border-left:3px solid #46627a">One</td><td>Two</td></tr></table><i aria-hidden="true" style="display:block;width:0;height:0;border-left:20px solid #46627a;border-top:12px solid transparent;border-bottom:12px solid transparent"></i>',
    ],
    fails: [],
  },
  {
    name: "rows-that-are-whole",
    says: "Rows whose whole width is the link; whose link is stretched over them; whose one button stands after their words; and points that hold a link in a sentence.",
    css: '.over::after { content: ""; position: absolute; inset: 0 }',
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><ul style="margin:0;padding:0;list-style:none"><li><a href="#a" style="display:flex;justify-content:space-between;align-items:center;min-height:48px;color:inherit">Bones <span>12 of 40</span></a></li><li><a href="#b" style="display:flex;justify-content:space-between;align-items:center;min-height:48px;color:inherit">Blood <span>3 of 18</span></a></li></ul><ul style="margin:0;padding:0;list-style:none"><li style="display:flex;justify-content:space-between;align-items:center;min-height:48px;position:relative"><a href="#a" class="over" style="display:inline-flex;align-items:center;min-width:44px;min-height:44px">Skin</a><span>1 of 9</span></li><li style="display:flex;justify-content:space-between;align-items:center;min-height:48px;position:relative"><a href="#b" class="over" style="display:inline-flex;align-items:center;min-width:44px;min-height:44px">Nerves</a><span>0 of 7</span></li></ul><ul style="margin:0;padding:0;list-style:none"><li style="display:flex;justify-content:space-between;align-items:center;min-height:48px"><span>A note of mine</span><button type="button">Remove</button></li><li style="display:flex;justify-content:space-between;align-items:center;min-height:48px"><span>Another of them</span><button type="button">Remove</button></li></ul><ul><li><a href="#c">The first page</a> says how a bone mends when it has been broken.</li><li><a href="#d">The second page</a> says what becomes of it with the years that pass.</li></ul>',
    ],
    fails: [],
  },
  {
    name: "bar-beside",
    says: "The composer stands in a column of its own beside the notes, down to the bottom edge: it is no narrower than it should be.",
    js: `const row = document.createElement("div"), notes = document.getElementById("notes"), say = document.getElementById("say");
      row.style.cssText = "flex:1;min-height:0;display:flex";
      notes.style.width = "50%";
      say.style.cssText = "width:50%";
      notes.before(row);
      row.append(notes, say);`,
    fails: [],
  },
  {
    name: "a-list-beside",
    says: "A list of pages stands beside the notes: the notes scroll up to it, and that is the edge of their pane.",
    js: `const row = document.createElement("div"), list = document.createElement("aside"), notes = document.getElementById("notes");
      row.style.cssText = "flex:1;min-height:0;display:flex";
      list.style.cssText = "width:84px;padding:12px";
      list.textContent = "Pages";
      notes.before(row);
      row.append(list, notes);`,
    fails: [],
  },
  {
    name: "list-button",
    says: "A button that opens a list (`role=combobox`) has text of 15 px and stands low on the page: no keyboard comes up for it, so nothing is asked of it as a field.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><button type="button" role="combobox" aria-label="Kind" aria-expanded="false" aria-controls="notes" style="font-size:15px;margin-top:16px">All kinds</button>',
    ],
    fails: [],
  },
  {
    name: "turned-box",
    says: "A panel drawn a quarter turn round (a game's screen on an upright phone) holds a line that fits it: nothing is cut, though the panel's width on the glass is its height as laid out.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><div style="width:200px;height:60px;overflow:hidden;transform-origin:0 0;transform:translateX(60px) rotate(90deg)"><p style="margin:0;width:180px;white-space:nowrap">A line that fits.</p></div>',
    ],
    fails: [],
  },
  {
    name: "brief-row",
    says: "A row's passage stops at two lines (`Row`, `brief`): the row opens the whole of it, so nothing is lost.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p data-ui="row-detail" data-brief="true" style="width:200px;height:48px;overflow:hidden">A passage of the manual that is a good deal longer than two lines of a narrow row can hold.</p>',
    ],
    fails: [],
  },
  {
    name: "unseen-label",
    says: "Words kept for a screen reader are clipped to nothing, with padding left on them: nothing a person sees is cut.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><p style="position:relative">Stage 1 <span style="position:absolute;width:1px;height:1px;padding:2px 8px;overflow:hidden;clip-path:inset(50%);white-space:nowrap">Where you are</span></p>',
    ],
    fails: [],
  },
  {
    name: "tall-form",
    says: "A form taller than what a keyboard leaves: its field is in view while it is typed in, and its button is further down the page.",
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><form onsubmit="return false" style="display:grid;gap:8px"><label>Email <input type="email" style="font-size:16px;min-height:44px"></label><p style="height:520px;margin:0">The rest of a long form.</p><button type="submit" style="min-height:44px">Sign in</button></form>',
    ],
    fails: [],
  },
  {
    name: "own-keys",
    says: 'A field with `inputmode="none"` is typed in with the page\'s own keys and brings up no keyboard: what the page does when a keyboard comes for another field is nothing to it.',
    swap: [
      '<main id="notes" tabindex="0" aria-label="Notes so far">',
      '<main id="notes" tabindex="0" aria-label="Notes so far"><input id="own" inputmode="none" aria-label="Your answer" style="font-size:16px;min-height:44px">',
    ],
    js: `const tall = window.visualViewport.height;
      window.visualViewport.addEventListener("resize", () => {
        document.getElementById("own").style.visibility = window.visualViewport.height < tall - 100 ? "hidden" : "";
      });`,
    fails: [],
  },
  {
    name: "talk-drawn-up",
    says: "What was asked is drawn up to the top of the talk, gliding, and stays there: the answer comes into the space kept under it.",
    js: `{
      const notes = document.getElementById("notes");
      notes.dataset.ui = "talk";
      notes.style.padding = "0 16px";
      document.getElementById("say").addEventListener("submit", () => {
        const mine = notes.lastElementChild;
        const turn = document.createElement("article");
        turn.dataset.ui = "turn";
        turn.setAttribute("aria-busy", "true");
        turn.innerHTML = '<p data-ui="turn-said" style="margin:0 0 12px">What shall I buy?</p>';
        turn.style.minHeight = notes.clientHeight + "px";
        notes.append(turn);
        mine.remove();
        turn.scrollIntoView({ block: "start", behavior: "smooth" });
        const words = ["Milk.", "Bread, if there is none.", "And something for the cat."];
        for (const [i, word] of [...words, ...words, ...words].entries()) setTimeout(() => {
          const p = document.createElement("p");
          p.textContent = word;
          turn.append(p);
          if (i === 8) turn.removeAttribute("aria-busy");
        }, 900 + i * 60);
      });
    }`,
    fails: [],
  },
  {
    name: "drawer-put-away",
    says: "A drawer is kept beside the screen, out of sight, while a sheet is open: one thing is open, not two.",
    js: `document.getElementById("sheet").dataset.ui = "sheet";
      const drawer = document.createElement("section");
      drawer.dataset.ui = "sheet";
      drawer.textContent = "A drawer";
      drawer.style.cssText = "position:fixed;top:0;bottom:0;right:0;width:200px;transform:translateX(110%);visibility:visible";
      drawer.inert = true;
      document.querySelector(".shell").append(drawer);`,
    fails: [],
  },
  {
    name: "late-sheet",
    says: "The sheet is put up a moment after the press that opens it (the product waits on a render) and slides in from below: it is measured where it comes to rest, not where it slides in from.",
    swap: [
      'document.getElementById("rename").addEventListener("click", () => sheet.showModal());',
      'document.getElementById("rename").addEventListener("click", () => setTimeout(() => { sheet.showModal(); sheet.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 240 }); }, 160));',
    ],
    fails: [],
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
