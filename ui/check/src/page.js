// @ts-nocheck
// The part of the check that runs inside the page. It is added to every page
// before the page's own code runs, and answers the questions the rules ask:
// where things are, what is under a point, what moved. It changes nothing the
// page can see except the visual viewport's reported height and place, which is
// how a keyboard that covers the page (rather than resizing it) is stood in for.
(() => {
  if (window.__ui) return;

  const view = window.visualViewport;
  const proto = Object.getPrototypeOf(view);
  const real = {};
  for (const key of ["height", "offsetTop", "pageTop"]) real[key] = Object.getOwnPropertyDescriptor(proto, key).get;
  let keys = 0;
  let pan = 0;
  Object.defineProperty(proto, "height", { configurable: true, get() { return real.height.call(this) - keys; } });
  Object.defineProperty(proto, "offsetTop", { configurable: true, get() { return real.offsetTop.call(this) + pan; } });
  Object.defineProperty(proto, "pageTop", { configurable: true, get() { return real.pageTop.call(this) + pan; } });

  // A page that asks for an element (`scrollIntoView`) is given it in what the keyboard leaves: a browser whose keyboard covers the page
  // moves what is seen over the layout to show it, as it does for the field that takes the focus (`reveal`). Measured on Safari on an
  // iPad, 2026-12-24: a button asked for under the keys came to rest with its lower edge on them. Headless Chromium has no keyboard and
  // moves nothing, so the model moves what is seen: as far as the keys allow, to the nearest edge, with the element's own scroll margins.
  const into = Element.prototype.scrollIntoView;
  let own = false;
  Element.prototype.scrollIntoView = function (...how) {
    if (own || keys <= 0 || !this.isConnected) {
      into.apply(this, how);
      return;
    }
    // Where it comes to rest is what is asked: the page's own part of the move is made at once, so what is left for the keys is known.
    into.call(this, typeof how[0] === "object" && how[0] ? { ...how[0], behavior: "instant" } : how[0]);
    const r = this.getBoundingClientRect();
    const s = getComputedStyle(this);
    const v = box();
    const over = Number.parseFloat(s.scrollMarginTop) || 0;
    const under = Number.parseFloat(s.scrollMarginBottom) || 0;
    let to = pan;
    if (r.bottom + under > v.bottom) to += r.bottom + under - v.bottom;
    else if (r.top - over < v.top) to -= v.top - (r.top - over);
    to = Math.max(0, Math.min(keys, Math.round(to)));
    if (to === pan) return;
    pan = to;
    view.dispatchEvent(new Event("scroll"));
  };

  /** A keyboard `height` px tall over the page, the visual viewport moved `by` px down the layout viewport. */
  function keyboard(height, by = 0) {
    keys = height;
    pan = by;
    view.dispatchEvent(new Event("resize"));
    view.dispatchEvent(new Event("scroll"));
  }

  // Some browsers count their own bars in the window's height, so it disagrees with the visual viewport.
  const inner = Object.getOwnPropertyDescriptor(window, "innerHeight");
  let taller = 0;
  if (inner && inner.get) Object.defineProperty(window, "innerHeight", { configurable: true, get() { return inner.get.call(window) + taller; }, set: inner.set });

  /** The window says it is `by` px taller than the visual viewport, though nothing on the screen changed. */
  function tall(by) {
    taller = by;
    window.dispatchEvent(new Event("resize"));
    view.dispatchEvent(new Event("resize"));
  }

  // Where the layout's top left corner is, in the coordinates the browser gives an element's box in. Chrome counts a box
  // from the layout: (0, 0). Safari on an iPad or an iPhone counts it from what is seen: with its keyboard up and the
  // page drawn up over the keys, the layout's top is above 0 by the visual viewport's offset. A part fixed to the
  // layout's corner says which, so what is seen can be compared with a box in either. The part is on the page only
  // while it is measured: nothing the page draws or counts sees it there.
  function origin() {
    const corner = document.createElement("div");
    corner.setAttribute("aria-hidden", "true");
    // No rule of the page's own moves it: each of these outranks a stylesheet.
    corner.style.cssText = "position:fixed!important;inset:0 auto auto 0!important;width:0!important;height:0!important;margin:0!important;border:0!important;padding:0!important;transform:none!important;translate:none!important;scale:none!important;rotate:none!important;visibility:hidden!important;pointer-events:none!important";
    document.documentElement.appendChild(corner);
    const r = corner.getBoundingClientRect();
    corner.remove();
    return { x: r.left, y: r.top };
  }

  /** What is seen, in the coordinates an element's box is given in. */
  function box() {
    const o = origin();
    const top = view.offsetTop + o.y;
    const left = view.offsetLeft + o.x;
    return { top, left, width: view.width, height: view.height, bottom: top + view.height, right: left + view.width };
  }

  /** A few words a person can find the element by. */
  function describe(el) {
    if (!(el instanceof Element)) return "nothing";
    let out = el.tagName.toLowerCase();
    if (el.id) out += `#${el.id}`;
    const classes = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    for (const c of classes) out += `.${c}`;
    const mark = el.getAttribute("data-ui");
    if (mark) out += `[data-ui="${mark}"]`;
    const label = (el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.textContent || "").replace(/\s+/g, " ").trim();
    if (label) out += ` "${label.length > 32 ? `${label.slice(0, 31)}…` : label}"`;
    return out;
  }

  const styles = new WeakMap();
  function style(el) {
    let s = styles.get(el);
    if (!s) {
      s = getComputedStyle(el);
      styles.set(el, s);
    }
    return s;
  }

  function shown(el) {
    if (!el.isConnected) return false;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  /** Clipped to nothing on purpose: a `clip-path: inset()` whose two sides meet, up and down or across (`inset(50%)`), or the older
   *  `clip: rect(0 0 0 0)`. An inset that leaves a part to see (`inset(50% 0 0)`: the lower half) is not that. */
  function unseen(el) {
    const s = style(el);
    if (/^rect\(0px,? 0px,? 0px,? 0px\)$/.test(s.clip || "")) return true;
    const inset = /^inset\(([^)]*?)(\s+round\s[^)]*)?\)$/.exec(s.clipPath || "");
    if (!inset) return false;
    const sides = inset[1].trim().split(/\s+/);
    if (sides.length === 0 || sides.length > 4 || !sides.every((side) => /^[\d.]+%$/.test(side))) return false;
    const [top, right = top, bottom = top, left = right] = sides.map(Number.parseFloat);
    return top + bottom >= 100 || left + right >= 100;
  }

  function excused(el, selectors) {
    for (const selector of selectors || []) {
      try {
        if (el.closest(selector)) return true;
      } catch {
        // A selector the page cannot read excuses nothing.
      }
    }
    return false;
  }

  function all(selector, root = document) {
    try {
      return [...root.querySelectorAll(selector)];
    } catch {
      return [];
    }
  }

  /** What a finger at (x, y) lands on, or null outside the visual viewport. */
  function under(x, y) {
    const v = box();
    if (x < v.left || x >= v.right || y < v.top || y >= v.bottom) return null;
    return document.elementFromPoint(x, y);
  }

  function owns(el, hit) {
    if (!hit) return false;
    if (el === hit || el.contains(hit)) return true;
    const label = hit.closest("label");
    return Boolean(label && el.labels && [...el.labels].includes(label));
  }

  // --- bars -----------------------------------------------------------------

  // What stands on the bottom edge. A composer is not one of itself: it may be in a sheet, or have padding under it.
  const BARS = '[data-ui~="bar"]';

  /** Held in place while the page scrolls: fixed or sticky itself, or inside something that is. */
  function held(el) {
    for (let at = el; at && at !== document.documentElement; at = at.parentElement) {
      const p = style(at).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  }

  /** Each bottom bar that is shown, how far its bottom edge is from the visual viewport's, and whether the page holds it
   *  (`held`: one that is neither fixed nor sticky scrolls away with the page). */
  function barParts(extra) {
    const found = new Set(all(BARS));
    for (const selector of extra || []) for (const el of all(selector)) found.add(el);
    // A bar of a page that an overlay has made inert is out of use: it is not asked for until the page is back.
    return [...found].filter((el) => shown(el) && !el.closest("[inert]"));
  }
  function bars(extra) {
    const v = box();
    return barParts(extra).map((el) => {
      const r = el.getBoundingClientRect();
      const x = Math.min(Math.max(r.left + r.width / 2, v.left + 1), v.right - 1);
      const hit = under(x, v.bottom - 3);
      return {
        what: describe(el),
        held: held(el),
        off: Math.round((r.bottom - v.bottom) * 10) / 10,
        x,
        y: Math.min(Math.max(r.top + r.height / 2, v.top + 1), v.bottom - 1),
        typing: el.contains(document.activeElement),
        under: hit && !owns(el, hit) ? describe(hit) : "",
      };
    });
  }

  // --- scrolling ------------------------------------------------------------

  function scrollers() {
    const out = [];
    const page = document.scrollingElement;
    if (page && page.scrollHeight - page.clientHeight > 1) out.push(page);
    for (const el of document.body.querySelectorAll("*")) {
      if (el.scrollHeight - el.clientHeight <= 1) continue;
      const o = style(el).overflowY;
      if ((o === "auto" || o === "scroll") && shown(el)) out.push(el);
    }
    return out;
  }

  /** Every scrolling region put at its start, middle or end. */
  function scrollAll(where) {
    for (const el of scrollers()) {
      const most = el.scrollHeight - el.clientHeight;
      el.scrollTop = where === "end" ? most : where === "middle" ? most / 2 : 0;
    }
  }

  /** How far a finger can scroll the document itself, in px: 0 where the page holds it (a shell whose regions scroll). */
  function pageScrolls() {
    const root = page();
    // The window takes its overflow from the root element, or from the body where the root says nothing.
    const own = style(document.documentElement).overflowY;
    const o = own === "visible" && document.body ? style(document.body).overflowY : own;
    return o === "hidden" || o === "clip" ? 0 : Math.max(0, root.scrollHeight - root.clientHeight);
  }

  /** Main scrolling regions that stop short of their pane, and bars that do. The main one is marked (`fit-scroll`), or takes half of what is seen.
   *  Its pane is what is seen, less what stands beside it: beside the region itself, or beside anything it is in. */
  function edges(extra) {
    const v = box(), out = [];
    // A marked one is judged with little in it too: it scrolls as soon as there is more.
    const marked = all('[data-ui~="fit-scroll"], [data-ui~="talk"], [data-ui~="talk-aside"]').filter((el) => shown(el) && /auto|scroll/.test(style(el).overflowY));
    const main = [...new Set([...marked, ...scrollers()])].filter((el) => el !== document.scrollingElement && !el.closest('dialog, [role="dialog"], [role="alertdialog"], [data-ui~="sheet"]')).filter((el) => {
      const r = el.getBoundingClientRect();
      const seen = Math.max(0, Math.min(r.right, v.right) - Math.max(r.left, v.left)) * Math.max(0, Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top));
      return marked.includes(el) ? seen > 0 : seen >= ((v.right - v.left) * (v.bottom - v.top)) / 2;
    });
    const tell = (el, left, right, what) => {
      const r = el.getBoundingClientRect(), short = Math.max(r.left - left, right - r.right);
      if (short > 2) out.push({ what: describe(el), fault: `stops ${Math.round(short)} px short of the ${r.left - left > right - r.right ? "left" : "right"} edge of ${what}` });
    };
    for (const el of main) {
      const r = el.getBoundingClientRect();
      let left = v.left, right = v.right;
      for (let at = el; at && at !== document.body; at = at.parentElement)
        for (const by of at.parentElement ? at.parentElement.children : []) {
          if (by === at || !shown(by)) continue;
          const b = by.getBoundingClientRect();
          if (Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) < r.height / 2) continue;
          if (b.right <= r.left + 1) left = Math.max(left, b.right);
          else if (b.left >= r.right - 1) right = Math.min(right, b.left);
        }
      tell(el, left, right, "its pane: the scrollbar stands inside, and the margin beside it does not scroll");
      // Under it, not beside it: a phone on its side may have its bar in a column of its own.
      for (const bar of barParts(extra)) if (bar.getBoundingClientRect().top >= r.bottom - 2 && !el.contains(bar) && (el.closest('[data-ui~="fit-col"]') || el.parentElement).contains(bar)) tell(bar, r.left, r.right, "what scrolls above it");
    }
    return out;
  }

  let gliding = null;
  /** Scrolls every region to its end and back over `frames` frames, and measures each held bar in every one of them, as soon as the regions have
   *  moved: a bar put back by a script a moment later has jumped for a person all the same. `hand`: a finger scrolls, and this only looks on. `glided` gives what was seen, or null until it is done. */
  function glide(extra, frames, hand) {
    const regions = hand ? [] : scrollers().map((el) => ({ el, from: el.scrollTop }));
    // Each bar is its own element, whatever its words say meanwhile: two alike are two, and one that says Stop where it said Send is one.
    const off = (el) => el.getBoundingClientRect().bottom - box().bottom;
    const seen = new Map(barParts(extra).filter(held).map((el) => [el, { what: describe(el), first: off(el), low: 0, high: 0, gone: 0 }]));
    // A script that answers the last of the scrolling does so after it: a few frames more are looked at.
    const last = hand ? frames : frames + 15;
    const run = { done: false, out: seen };
    gliding = run;
    let n = 0;
    const step = () => {
      if (gliding !== run) return;
      n++;
      const part = n >= frames ? 0 : 1 - Math.abs((2 * n) / frames - 1);
      if (n <= frames) for (const { el, from } of regions) el.scrollTo({ top: n === frames ? from : part * (el.scrollHeight - el.clientHeight), behavior: "instant" });
      for (const [el, was] of seen) {
        if (!el.isConnected || !shown(el)) {
          was.gone++;
          continue;
        }
        const by = off(el) - was.first;
        was.low = Math.max(was.low, by);
        was.high = Math.max(was.high, -by);
      }
      if (n < last) requestAnimationFrame(step);
      else run.done = true;
    };
    requestAnimationFrame(step);
    return true;
  }
  function glided() {
    if (!gliding || !gliding.done) return null;
    const out = [...gliding.out.values()].map((s) => ({ what: s.what, gone: s.gone, low: Math.round(s.low * 10) / 10, high: Math.round(s.high * 10) / 10 }));
    gliding = null;
    return out;
  }

  // Where each scrolling region outside the open overlay stood, and the farthest it has been from there since: a region
  // that is dragged away and springs back has still scrolled.
  let watched = null;
  const page = () => document.scrollingElement || document.documentElement;
  function noteScroll(event) {
    if (!watched) return;
    const el = event.target === document || event.target === window ? page() : event.target;
    const was = watched.get(el);
    if (was) was.most = Math.max(was.most, Math.abs(el.scrollTop - was.from), Math.abs(el.scrollLeft - was.left));
  }
  document.addEventListener("scroll", noteScroll, { capture: true, passive: true });

  /** Start watching every region outside `root` that can scroll, up or sideways. */
  function scrollWatch(rootSelector) {
    const root = rootSelector ? document.querySelector(rootSelector) : null;
    watched = new Map();
    for (const el of new Set([page(), ...regions()])) {
      if (root && (root === el || root.contains(el))) continue;
      // A wrapper the overlay is drawn in (a portal that scrolls a tall dialog) is the overlay's own.
      if (root && el !== page() && el.contains(root) && el !== document.body) continue;
      watched.set(el, { from: el.scrollTop, left: el.scrollLeft, most: 0 });
    }
  }

  /** What moved since `scrollWatch`, and by how much at the most. */
  function scrollMoved() {
    const out = [];
    for (const [el, was] of watched || []) {
      const most = Math.max(was.most, Math.abs(el.scrollTop - was.from), Math.abs(el.scrollLeft - was.left));
      if (most > 1) out.push({ what: el === page() ? "the page" : describe(el), by: Math.round(most) });
    }
    watched = null;
    return out;
  }

  /** The middle of each scrolling region that is in view, for a finger to drag. */
  function grips() {
    const v = box();
    const out = [];
    for (const el of scrollers()) {
      const r = el === document.scrollingElement ? { left: 0, right: v.width, top: v.top, bottom: v.bottom } : el.getBoundingClientRect();
      const x = (Math.max(r.left, v.left) + Math.min(r.right, v.right)) / 2;
      const y = (Math.max(r.top, v.top) + Math.min(r.bottom, v.bottom)) / 2;
      if (x > v.left && x < v.right && y > v.top && y < v.bottom) out.push({ what: el === document.scrollingElement ? "the page" : describe(el), x, y });
    }
    return out;
  }

  // --- fields ---------------------------------------------------------------

  // A button that opens a list (`button[role=combobox]`) is not one: nothing is typed in it, and no keyboard comes up for it.
  const FIELDS =
    'textarea, select, [contenteditable]:not([contenteditable="false"]), [role=textbox], [role=searchbox], [role=combobox]:not(button), input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=color]):not([type=image])';

  /** The fields in view of a person, each given a number the check can ask about. */
  function fields(rootSelector, excuses) {
    const root = rootSelector ? document.querySelector(rootSelector) : document;
    if (!root) return [];
    for (const el of all("[data-ui-check-field]")) el.removeAttribute("data-ui-check-field");
    let n = 0;
    return all(FIELDS, root)
      .filter((el) => shown(el) && !el.disabled && !el.readOnly && !el.closest("[inert]") && !(el.parentElement && el.parentElement.closest("[contenteditable]:not([contenteditable='false'])")))
      .map((el) => {
        el.setAttribute("data-ui-check-field", String(n));
        return {
          id: n++,
          what: describe(el),
          size: Number.parseFloat(style(el).fontSize),
          typed: el.tagName !== "SELECT",
          // A field that says `inputmode="none"` brings up no keyboard: the page has keys of its own for it. Its text is still read.
          keys: el.tagName !== "SELECT" && (el.getAttribute("inputmode") || "").trim().toLowerCase() !== "none",
          excused: excused(el, excuses),
        };
      });
  }

  function within(r, v, slack) {
    return r.top >= v.top - slack && r.bottom <= v.bottom + slack && r.left >= v.left - slack && r.right <= v.right + slack;
  }

  /** As a browser does when a keyboard comes up: bring the focused field into view. Returns where the visual viewport must then
   *  stand, or 0 where it may stay: the page may have moved it already, by asking for the field itself. */
  function reveal(id) {
    const el = document.querySelector(`[data-ui-check-field="${id}"]`);
    if (!el) return 0;
    own = true;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    own = false;
    if (held(el)) return 0;
    const r = el.getBoundingClientRect();
    const v = box();
    const more = Math.ceil(r.bottom + 8 - v.bottom);
    return more > 0 ? Math.min(keys, pan + more) : 0;
  }

  /** Whether a person scrolls from a field to its button: both move together, in the page itself or in one region that scrolls. A button
   *  held where it is (fixed or sticky, itself or its bar) is not scrolled to, and neither is one in a box that does not scroll. */
  function scrollsTo(el, button) {
    const region = frame(button);
    if (region !== frame(el)) return false;
    if (region === document.documentElement) return true;
    return /auto|scroll/.test(style(region).overflowY) && region.scrollHeight > region.clientHeight + 1;
  }

  /** Whether a field and its form's submit button are whole and uncovered in the visual viewport. */
  function fieldStands(id, slack) {
    const el = document.querySelector(`[data-ui-check-field="${id}"]`);
    if (!el || !shown(el)) return { gone: true };
    const v = box();
    const r = el.getBoundingClientRect();
    const out = { what: describe(el), focused: document.activeElement === el, size: Number.parseFloat(getComputedStyle(el).fontSize), whole: within(r, v, slack), covered: "", submit: null, held: held(el) };
    // Where the page and every region round the field are scrolled to, and what is seen of the page: a finger that draws the page changes it.
    out.drawn = (window.visualViewport ? window.visualViewport.pageTop : window.scrollY);
    for (let at = el.parentElement; at; at = at.parentElement) out.drawn += at.scrollTop;
    out.cut = Math.max(0, Math.round(r.bottom - v.bottom), Math.round(v.top - r.top));
    if (out.whole) out.covered = coveredAnywhere(el, r);
    // The form's submit button, wherever it is drawn: inside the form, or tied to it by its `form` attribute.
    const form = el.form || el.closest("form");
    const tied = form ? [...form.querySelectorAll("button, input[type=submit]"), ...(form.id ? document.querySelectorAll(`[form="${CSS.escape(form.id)}"]`) : [])] : [];
    const button = tied.find((b) => shown(b) && (b.tagName === "INPUT" ? b.type === "submit" : (b.getAttribute("type") || "submit") === "submit"));
    const b = button ? button.getBoundingClientRect() : null;
    // A form taller than what the keyboard leaves cannot show its field and its button together, and a person scrolls to the button:
    // it is asked for where both fit, as beside a composer's field or under a short form. A button that cannot be scrolled to from its
    // field (held at the bottom of the screen, under the keyboard) is always asked for, however far from the field.
    if (b && (!scrollsTo(el, button) || Math.max(r.bottom, b.bottom) - Math.min(r.top, b.top) <= v.bottom - v.top)) {
      out.submit = {
        what: describe(button),
        whole: within(b, v, slack),
        cut: Math.max(0, Math.round(b.bottom - v.bottom), Math.round(v.top - b.top)),
        covered: within(b, v, slack) ? coveredAnywhere(button, b) : "",
        held: held(button),
      };
    }
    return out;
  }

  /** What lies over an element at its middle or just inside any of its corners: "" when nothing does. */
  function coveredAnywhere(el, r) {
    const dx = Math.min(6, r.width / 4);
    const dy = Math.min(6, r.height / 4);
    const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + dx, r.top + dy], [r.right - dx, r.top + dy], [r.left + dx, r.bottom - dy], [r.right - dx, r.bottom - dy]];
    for (const [x, y] of points) {
      const hit = under(x, y);
      if (hit && !owns(el, hit) && !hit.contains(el)) return describe(hit);
    }
    return "";
  }

  // --- controls -------------------------------------------------------------

  const CONTROLS =
    'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=option], [role=checkbox], [role=radio], [role=switch], [role=slider], [tabindex]:not([tabindex="-1"])';

  /** A link or a mark set in a line of words: its size is the line's, and it is not judged for size. Only what is laid
   *  out as text (`display: inline`) counts: a button beside a word is a button. */
  function inSentence(el) {
    if (style(el).display !== "inline") return false;
    const parent = el.parentElement;
    if (!parent) return false;
    for (const node of parent.childNodes) if (node.nodeType === 3 && node.textContent.trim().length > 1) return true;
    return false;
  }

  /** Every region that scrolls either way, the page among them. */
  function regions() {
    const out = new Set(scrollers());
    for (const el of document.body.querySelectorAll("*")) {
      if (el.scrollWidth - el.clientWidth <= 1) continue;
      const o = style(el).overflowX;
      if ((o === "auto" || o === "scroll") && shown(el)) out.add(el);
    }
    return [...out];
  }

  /** Does `work` with the element scrolled to the middle of its region, where a person would bring it, then puts everything back. */
  function brought(el, work) {
    const kept = regions().map((s) => [s, s.scrollTop, s.scrollLeft]);
    const x = window.scrollX;
    const y = window.scrollY;
    own = true;
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    own = false;
    try {
      return work();
    } finally {
      for (const [s, top, left] of kept) {
        s.scrollTop = top;
        s.scrollLeft = left;
      }
      window.scrollTo({ left: x, top: y, behavior: "instant" });
    }
  }

  /** What an element moves with when something scrolls: the nearest thing that is held (fixed or sticky), or else the nearest region that scrolls. */
  function frame(el) {
    for (let at = el; at && at !== document.documentElement; at = at.parentElement) {
      const s = style(at);
      if (s.position === "fixed" || s.position === "sticky") return at;
      if (at !== el && /auto|scroll/.test(`${s.overflowY} ${s.overflowX}`)) return at;
    }
    return document.documentElement;
  }

  function controls(root = document) {
    return all(CONTROLS, root).filter((el) => {
      if (!shown(el) || el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      if (el.closest("[inert], [aria-hidden=true]")) return false;
      if (style(el).pointerEvents === "none") return false;
      const r = el.getBoundingClientRect();
      // A box drawn in place of its own input is judged by its label.
      return r.width > 2 && r.height > 2;
    });
  }

  /** A clip that hides part of the element where it is now: the nearest box that scrolls or cuts. */
  function clipOf(el) {
    for (let at = el.parentElement; at && at !== document.documentElement; at = at.parentElement) {
      const s = style(at);
      if (s.overflowX !== "visible" || s.overflowY !== "visible") return at;
    }
    return null;
  }

  function inSight(el) {
    const r = el.getBoundingClientRect();
    const v = box();
    if (!within(r, v, 0.5)) return false;
    for (let clip = clipOf(el); clip; clip = clipOf(clip)) {
      const c = clip.getBoundingClientRect();
      if (r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5 || r.left < c.left - 0.5 || r.right > c.right + 0.5) return false;
    }
    return true;
  }

  /** What the still rules judge: the whole page, or only an open modal overlay, since what is behind one cannot be used. */
  function scope(modal) {
    return (modal && document.querySelector("[data-ui-check-overlay]")) || document.body;
  }

  const justScrolls = (el) => !el.matches("a, button, input, select, textarea, summary, [role=button], [role=link]") && /auto|scroll/.test(style(el).overflowY);

  /** Controls a finger cannot press well: small, covered, or on top of each other. */
  function targets(least, excuses, modal) {
    const out = [];
    const judged = controls(scope(modal)).filter((el) => !excused(el, excuses));
    for (const el of judged) {
      const label = el.labels && el.labels.length > 0 && (el.type === "checkbox" || el.type === "radio") ? el.labels[0] : null;
      const covering = () => {
        const r = el.getBoundingClientRect();
        const hit = under(r.left + r.width / 2, r.top + r.height / 2);
        return hit && !owns(el, hit) && !hit.contains(el) ? hit : null;
      };
      const judge = () => {
        const found = [];
        const over = covering();
        if (over) found.push({ what: describe(el), fault: `stays covered at its middle by ${describe(over)}, wherever the page is scrolled` });
        if (inSentence(el)) return found;
        const r = el.getBoundingClientRect();
        const rect = label ? label.getBoundingClientRect() : r;
        let w = rect.width;
        let h = rect.height;
        if (w < least - 0.5 || h < least - 0.5) {
          // Padding drawn by a pseudo-element counts: ask what is under a finger's edge.
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          // The padded area need not sit on the element's exact middle (a border on one side moves it by its half): a px either way counts.
          const reach = least / 2 - 0.5;
          const spans = (at) => [-1, 0, 1].some((off) => owns(el, at(off - reach)) && owns(el, at(off + reach)));
          if (spans((dx) => under(cx + dx, cy))) w = Math.max(w, least);
          if (spans((dy) => under(cx, cy + dy))) h = Math.max(h, least);
        }
        if (w < least - 0.5 || h < least - 0.5) found.push({ what: describe(el), fault: `answers a finger over ${Math.round(w)} by ${Math.round(h)} px, under ${least}` });
        return found;
      };
      // Under a bar, at its edge, or out of sight, where it stands now is no fault if scrolling frees it: it is judged where a person would bring it.
      const here = inSight(el) && !covering() ? judge() : null;
      out.push(...(here && here.length === 0 ? here : brought(el, judge)));
    }
    for (let i = 0; i < judged.length; i++) {
      for (let j = i + 1; j < judged.length; j++) {
        const a = judged[i];
        const b = judged[j];
        if (a.contains(b) || b.contains(a)) continue;
        if ((a.labels && [...a.labels].some((l) => l.contains(b))) || (b.labels && [...b.labels].some((l) => l.contains(a)))) continue;
        if (!inSight(a) || !inSight(b)) continue;
        // A region that takes the focus only to be scrolled by the keys is nothing to press: a button may float over it.
        if (justScrolls(a) || justScrolls(b)) continue;
        // What scrolls passes under what is held: that is covering, judged above, not crowding.
        if (frame(a) !== frame(b)) continue;
        const p = a.getBoundingClientRect();
        const q = b.getBoundingClientRect();
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left);
        const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 2 && h > 2) out.push({ what: describe(a), fault: `overlaps ${describe(b)} by ${Math.round(w)} by ${Math.round(h)} px` });
      }
    }
    return out;
  }

  // --- clipping -------------------------------------------------------------

  function ownText(el) {
    for (const node of el.childNodes) if (node.nodeType === 3 && node.textContent.trim() !== "") return true;
    return false;
  }

  function scrollsAcross(el) {
    for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
      const o = style(at).overflowX;
      if ((o === "auto" || o === "scroll") && at.scrollWidth > at.clientWidth) return true;
    }
    return false;
  }

  /** Text and controls partly cut off, and a page that scrolls sideways. */
  function clipping(mobile, excuses, modal) {
    const out = [];
    const inside = scope(modal);
    const root = document.documentElement;
    const wide = root.clientWidth;
    if (mobile) {
      const meta = document.querySelector('meta[name="viewport"]');
      if (!meta || !/width\s*=\s*device-width/.test(meta.getAttribute("content") || "")) {
        out.push({ what: "the page", fault: "has no viewport of the device's width (meta name=viewport, width=device-width)" });
      }
    }
    const across = Math.max(root.scrollWidth, document.body ? document.body.scrollWidth : 0) - wide;
    if (across > 1) out.push({ what: "the page", fault: `scrolls sideways by ${Math.round(across)} px` });
    const set = new Set(controls(inside));
    for (const el of [inside, ...inside.querySelectorAll("*")]) {
      const media = el.tagName === "IMG" || el.tagName === "VIDEO" || el.tagName === "CANVAS" || el.tagName === "svg";
      if (!set.has(el) && !media && !ownText(el)) continue;
      if (!shown(el) || excused(el, excuses) || el.closest("[aria-hidden=true]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) continue;
      // Words clipped to nothing are kept for a screen reader and drawn for no one: nothing of them is cut.
      if (unseen(el) || (el.parentElement && unseen(el.parentElement))) continue;
      // Wholly off the screen is put away on purpose; partly off is cut.
      if (r.right > wide + 1 && r.left < wide - 1 && !scrollsAcross(el)) {
        out.push({ what: describe(el), fault: `runs ${Math.round(r.right - wide)} px past the right edge` });
        continue;
      }
      if (r.left < -1 && r.right > 1 && !scrollsAcross(el)) {
        out.push({ what: describe(el), fault: `runs ${Math.round(-r.left)} px past the left edge` });
        continue;
      }
      const s = style(el);
      // A row's passage stops at two lines on purpose (ui/parts, `Row`, `brief`): the row opens the whole of it.
      if (ownText(el) && s.display !== "inline" && !el.matches('[data-ui~="row-detail"][data-brief]')) {
        const cutX = (s.overflowX === "hidden" || s.overflowX === "clip") && el.scrollWidth - el.clientWidth > 1;
        const cutY = (s.overflowY === "hidden" || s.overflowY === "clip") && el.scrollHeight - el.clientHeight > 2;
        if (cutX || cutY) {
          out.push({ what: describe(el), fault: cutX ? `its text is cut: ${el.scrollWidth} px in a box ${el.clientWidth} px wide` : `its text is cut: ${el.scrollHeight} px in a box ${el.clientHeight} px high` });
          continue;
        }
      }
      for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
        const a = style(at);
        const x = a.overflowX;
        const y = a.overflowY;
        if (x === "visible" && y === "visible") continue;
        const c = at.getBoundingClientRect();
        // A box drawn as it is laid out is measured inside its border. One drawn turned or scaled (a game's screen, a quarter turn on an
        // upright phone) is measured where it is drawn: its width on the glass is not its `clientWidth`. Turned a quarter, the side it
        // cuts along is the other one.
        const drawn = Math.abs(c.width - at.offsetWidth) <= 1 && Math.abs(c.height - at.offsetHeight) <= 1;
        const quarter = !drawn && Math.abs(c.width - at.offsetHeight) <= 1 && Math.abs(c.height - at.offsetWidth) <= 1;
        const left = drawn ? c.left + at.clientLeft : c.left;
        const top = drawn ? c.top + at.clientTop : c.top;
        const right = drawn ? left + at.clientWidth : c.right;
        const bottom = drawn ? top + at.clientHeight : c.bottom;
        const cuts = (o) => o === "hidden" || o === "clip";
        const partX = cuts(quarter ? y : x) && ((r.right > right + 1 && r.left < right - 1) || (r.left < left - 1 && r.right > left + 1));
        const partY = cuts(quarter ? x : y) && ((r.bottom > bottom + 1 && r.top < bottom - 1) || (r.top < top - 1 && r.bottom > top + 1));
        if (partX || partY) out.push({ what: describe(el), fault: `is partly cut off by ${describe(at)}` });
        // A box that scrolls shows the rest when scrolled; a box that cuts has been judged.
        break;
      }
    }
    return out;
  }

  // --- lines ----------------------------------------------------------------

  /** Drawn as nothing: `transparent`, or an alpha of 0 (the fourth part of `rgba()`, or what follows a slash). */
  const clear = (colour) => colour === "transparent" || /^rgba\((?:[^,]+,){3}\s*0(?:\.0+)?\)$/.test(colour) || /\/\s*0(?:\.0+)?%?\s*\)$/.test(colour);

  /** Whether any of a line or a control is left to see: a box round it that cuts (a row folded away) may leave none. */
  function leftToSee(el, r) {
    if (unseen(el)) return false;
    for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
      if (unseen(at)) return false;
      if (!/hidden|clip/.test(style(at).overflowY)) continue;
      const c = at.getBoundingClientRect();
      if (r.top >= c.bottom - 0.5 || r.bottom <= c.top + 0.5) return false;
    }
    return true;
  }

  /** The dividing lines an element draws across itself, each from a `top` to a `bottom`: a border above or below with none at its sides
   *  (one with sides is a box), or a hard inset shadow used as one, which is drawn inside the border. */
  function linesOf(el) {
    const s = style(el);
    const size = (side) => Number.parseFloat(s[`border${side}Width`]) || 0;
    const drawn = (side) => (s[`border${side}Style`] === "none" || clear(s[`border${side}Color`]) ? 0 : size(side));
    const shadowed = s.boxShadow !== "none" && s.boxShadow.includes("inset");
    if (!drawn("Top") && !drawn("Bottom") && !shadowed) return [];
    const r = el.getBoundingClientRect();
    const out = [];
    if (!drawn("Left") && !drawn("Right")) {
      if (drawn("Top")) out.push({ top: r.top, bottom: r.top + drawn("Top") });
      if (drawn("Bottom")) out.push({ top: r.bottom - drawn("Bottom"), bottom: r.bottom });
    }
    for (const shadow of shadowed ? s.boxShadow.split(/,(?![^(]*\))/) : []) {
      const m = /^\s*(\S+?\([^)]*\)|#?\w+)\s+0px\s+(-?[\d.]+)px\s+0px\s+0px\s+inset\s*$/.exec(shadow);
      const by = m && !clear(m[1]) ? Number.parseFloat(m[2]) : 0;
      if (by > 0) out.push({ top: r.top + size("Top"), bottom: r.top + size("Top") + by });
      if (by < 0) out.push({ top: r.bottom - size("Bottom") + by, bottom: r.bottom - size("Bottom") });
    }
    return out.map((line) => ({ ...line, left: r.left, right: r.right, el })).filter((line) => leftToSee(el, line));
  }

  /** What an element moves with when something scrolls, a box that could scroll and has nothing to being no such thing. */
  function movesWith(el) {
    let at = frame(el);
    while (at !== document.documentElement && !/fixed|sticky/.test(style(at).position) && at.scrollHeight <= at.clientHeight + 1 && at.parentElement) at = frame(at.parentElement);
    return at;
  }

  /** Controls drawn as boxes that rest on a dividing line, or stand under `room` px from it. A line hardly wider than the control is its
   *  own underline, and one it lies across (on both sides of it) is not rested on. A control that is off is drawn all the same. */
  function onLines(room, excuses, modal) {
    const own = 8;
    const inside = scope(modal);
    const lines = [...inside.querySelectorAll("*")]
      .filter(shown)
      .flatMap(linesOf)
      .sort((a, b) => a.top - b.top);
    const out = [];
    for (const el of all(CONTROLS, inside)) {
      if (!shown(el) || el.closest("[inert], [aria-hidden=true]") || excused(el, excuses)) continue;
      const s = style(el);
      const edge = (side) => Number.parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== "none" && !clear(s[`border${side}Color`]);
      if (!(edge("Top") && edge("Bottom") && edge("Left") && edge("Right")) && clear(s.backgroundColor)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2 || !leftToSee(el, r)) continue;
      // The lines are in order down the page: the first that could be near is looked up, not walked to.
      let low = 0;
      let high = lines.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (lines[mid].top < r.top - room - 16) low = mid + 1;
        else high = mid;
      }
      for (let i = low; i < lines.length && lines[i].top < r.bottom + room; i++) {
        const line = lines[i];
        if (line.right - line.left < r.width + own || line.left > r.left + 1 || line.right < r.right - 1) continue;
        // Below: it begins at the control's foot, or reaches past it. Above: the same, the other way up.
        const below = line.bottom >= r.bottom - 0.5 && line.top > r.top + r.height / 2;
        const above = line.top <= r.top + 0.5 && line.bottom < r.top + r.height / 2;
        const gap = below ? line.top - r.bottom : above ? r.top - line.bottom : null;
        if (gap === null || gap >= room || el.contains(line.el)) continue;
        // What scrolls passes under what is held: that is no layout of the two.
        if (movesWith(el) !== movesWith(line.el)) continue;
        out.push({ what: describe(el), fault: `${gap < 0.5 ? "rests on" : `stands ${Math.round(gap)} px from`} the line ${below ? "below" : "above"} it, drawn by ${describe(line.el)}` });
        break;
      }
    }
    return out;
  }

  // --- one side, one row, one scale -------------------------------------------

  /** The shadows of an element, each apart: a colour holds commas of its own. */
  const shadowsOf = (s) => (s.boxShadow === "none" ? [] : s.boxShadow.split(/,(?![^(]*\))/));

  /** Boxes with words in them and a colour down one side: a border on that side alone, or thicker there; a hard inset shadow; a strip drawn before or after
   *  it. A dividing line is 1 px. Not judged: a cell of a table, and one of a row of buttons, whose lines divide them. */
  function accents(excuses, modal) {
    const out = [];
    const inside = scope(modal);
    for (const el of inside.querySelectorAll("*")) {
      if (/^(?:TD|TH|TR|BUTTON|INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest("svg, math, [aria-hidden=true]") || !shown(el) || excused(el, excuses)) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 16 || r.width < 24 || !el.textContent.trim()) continue;
      const s = style(el);
      const width = (side) => (s[`border${side}Style`] === "none" || clear(s[`border${side}Color`]) ? 0 : Number.parseFloat(s[`border${side}Width`]));
      const start = s.direction === "rtl" ? "Right" : "Left";
      const end = start === "Left" ? "Right" : "Left";
      const thick = width(start);
      if (thick >= 2 && thick > Math.max(width("Top"), width("Bottom"), width(end))) {
        out.push({ what: describe(el), fault: `has a line of ${Math.round(thick * 10) / 10} px down one side` });
        continue;
      }
      const cast = shadowsOf(s).some((one) => {
        const [x = 0, y = 0, blur = 0] = [...one.replace(/\([^)]*\)/g, "").matchAll(/-?[\d.]+(?=px)/g)].map((m) => Number(m[0]));
        return /\binset\b/.test(one) && Math.abs(x) >= 2 && y === 0 && blur <= 1 && !clear(one.replace(/\s*(?:inset|-?[\d.]+px)/g, "").trim());
      });
      if (cast) {
        out.push({ what: describe(el), fault: "has a hard shadow down one side" });
        continue;
      }
      for (const part of ["::before", "::after"]) {
        const p = getComputedStyle(el, part);
        if (p.content === "none" || p.position !== "absolute" || clear(p.backgroundColor)) continue;
        const [wide, high] = [Number.parseFloat(p.width), Number.parseFloat(p.height)];
        const at = Number.parseFloat(start === "Left" ? p.left : p.right);
        if (wide >= 2 && wide <= 8 && high >= r.height * 0.7 && high >= 16 && at <= 1) out.push({ what: describe(el), fault: `has a strip of ${Math.round(wide)} px down one side` });
      }
    }
    return out;
  }

  /** Rows of a list that are one thing to press, of which only the words of the link or button can be pressed. A row is one thing when it holds one
   *  control and that control is its name: the row's first words. A row whose control stands after its words (Remove) is no such row. */
  function rows(excuses, modal) {
    const out = [];
    const inside = scope(modal);
    for (const row of inside.querySelectorAll("li, [role=listitem], [role=row]")) {
      if (!shown(row) || excused(row, excuses) || row.closest("[inert], [aria-hidden=true]")) continue;
      const beside = [...(row.parentElement?.children ?? [])].filter((one) => one.tagName === row.tagName).length;
      const box = row.getBoundingClientRect();
      if (beside < 2 || box.width < 200 || box.height < 28 || box.height > 320) continue;
      const held = controls(row).filter(shown);
      const one = held[0];
      if (held.length !== 1 || !one || /^(?:INPUT|TEXTAREA|SELECT)$/.test(one.tagName)) continue;
      const words = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      const outside = [];
      let first = true;
      let named = false;
      for (let node = words.nextNode(); node; node = words.nextNode()) {
        if (!node.textContent.trim() || !shown(node.parentElement) || unseen(node.parentElement)) continue;
        if (first) named = one.contains(node);
        first = false;
        if (!one.contains(node)) outside.push(node);
      }
      if (!named || outside.length === 0) continue;
      // A link in a sentence is no row's name.
      if (outside.some((node) => node.parentElement === one.parentElement && style(one).display === "inline" && node.textContent.trim().length > 24)) continue;
      const range = document.createRange();
      for (const node of outside) {
        range.selectNodeContents(node);
        const r = range.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        if (r.width < 2 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || !row.contains(hit) || one.contains(hit) || (one.labels && [...one.labels].some((l) => l.contains(hit)))) continue;
        out.push({ what: describe(one), fault: `is all of its row that can be pressed: "${node.textContent.trim().slice(0, 24)}" beside it does nothing` });
        break;
      }
    }
    return out;
  }

  /** Words of a size that is none of the product's steps. The steps are px at a browser's usual size, and grow with the reader's letters.
   *  Not judged: what is drawn, a formula, and a raised or lowered figure. */
  function scale(steps, excuses, modal) {
    const out = [];
    const by = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    for (const el of scope(modal).querySelectorAll("*")) {
      if (!ownText(el) || el.closest("svg, math, .katex, sup, sub, canvas, script, style") || !shown(el) || unseen(el) || excused(el, excuses)) continue;
      const size = Number.parseFloat(style(el).fontSize);
      if (!steps.some((step) => Math.abs(step - size) < 0.3 || Math.abs(step * by - size) < 0.3)) out.push({ what: describe(el), fault: `its text is ${Math.round(size * 10) / 10} px, none of the steps ${steps.join(", ")}` });
    }
    return out;
  }

  // --- shifts ---------------------------------------------------------------

  let shifts = [];
  let watcher = null;
  try {
    watcher = new PerformanceObserver((list) => noteShifts(list.getEntries()));
    watcher.observe({ type: "layout-shift", buffered: true });
  } catch {
    shifts = null;
  }

  function noteShifts(entries) {
    for (const entry of entries) {
      const moved = (entry.sources || [])
        .filter((source) => source.node && source.node.nodeType === 1)
        .slice(0, 3)
        .map((source) => `${describe(source.node)} ${Math.round(source.currentRect.y - source.previousRect.y) || Math.round(source.currentRect.x - source.previousRect.x)} px`);
      shifts.push({ value: entry.value, moved });
    }
  }

  /** The shift since the last call, and what moved. `null` where the browser does not report shifts. */
  function shifted() {
    if (shifts === null) return null;
    // What the browser has measured and not yet told of.
    noteShifts(watcher.takeRecords());
    const taken = shifts;
    shifts = [];
    return { value: taken.reduce((sum, s) => sum + s.value, 0), moved: [...new Set(taken.flatMap((s) => s.moved))].slice(0, 4) };
  }

  // When something last scrolled: the page, a region of it, or what is seen of it.
  let scrolled = Number.NEGATIVE_INFINITY;
  const lastScroll = () => (scrolled = performance.now());
  window.addEventListener("scroll", lastScroll, { capture: true, passive: true });
  view.addEventListener("scroll", lastScroll);

  /** Resolves when nothing is animating or scrolling and two frames have been drawn, or after `most` ms. What begins to move while it waits (a sheet
   *  put on the page a moment after the press that opens it) is waited for too: measured at once, it is still where it slides in from. */
  function settled(most) {
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    const moving = () => document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity && a.playState !== "finished" && a.playState !== "idle");
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    const still = (async () => {
      await frame();
      await frame();
      for (let now = moving(); now.length > 0; now = moving()) {
        await Promise.all(now.map((a) => a.finished.catch(() => {})));
        await frame();
      }
      await fonts;
      await frame();
      // A page may glide something into view (a smooth scroll is no animation, and nothing says it is under way): on the way there it is
      // not where a person will find it. It tells of a scroll at every frame, so it has come to rest when it has told of none for a while,
      // longer than a page waits before it puts something back.
      while (performance.now() - scrolled < 200) await frame();
    })();
    return Promise.race([still, new Promise((done) => setTimeout(done, most))]).then(() => true);
  }

  /** Resolves when the page has not changed and nothing has moved for `still` ms, or after `most` ms: an answer that
   *  comes back from a server a moment after the press is part of the state it made. */
  function quiet(still, most) {
    return new Promise((done) => {
      let timer = 0;
      const end = () => {
        clearTimeout(timer);
        clearTimeout(limit);
        clearInterval(moving);
        changes.disconnect();
        done(true);
      };
      const again = () => {
        clearTimeout(timer);
        timer = setTimeout(end, still);
      };
      const changes = new MutationObserver(again);
      changes.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      let seen = shifts ? shifts.length : 0;
      const moving = setInterval(() => {
        if (!shifts) return;
        noteShifts(watcher.takeRecords());
        if (shifts.length !== seen) {
          seen = shifts.length;
          again();
        }
      }, 50);
      const limit = setTimeout(end, most);
      again();
    });
  }

  // --- a talk ---------------------------------------------------------------

  // The words last said in each talk (`[data-ui~=talk]` > `[data-ui~=turn]` > `[data-ui~=turn-said]`), looked at in every frame while the answer to them
  // comes. A page may draw a new turn up to its place, which takes it a moment (`DRAWN`): from when that has come to rest, the words stay where they are.
  const DRAWN = 700;
  let talks = null;
  function talkWatch() {
    const mine = { seen: new Map() };
    talks = mine;
    const look = () => {
      if (talks !== mine) return;
      for (const talk of all('[data-ui~="talk"]')) {
        const turns = [...talk.children].filter((el) => el.matches('[data-ui~="turn"]'));
        const turn = turns[turns.length - 1];
        const said = turn && turn.querySelector('[data-ui~="turn-said"]');
        if (!said || !shown(talk)) continue; // a talk that something else stands in the place of
        let was = mine.seen.get(turn);
        // One that was there, answered, before this began is not judged.
        if (!was) {
          was = { said, at: performance.now(), from: null, most: 0, lost: false, begun: false, over: false };
          mine.seen.set(turn, was);
        }
        const busy = turn.getAttribute("aria-busy") === "true";
        was.begun ||= busy;
        // The answer is all there: from now on what moves the talk is the reader.
        was.over ||= was.begun && !busy;
        if (!was.begun || was.over) continue;
        const since = performance.now() - was.at;
        if (was.from === null && (since < 150 || (performance.now() - scrolled < 200 && since < DRAWN))) continue; // a glide begins a frame or two after the turn is there
        const r = said.getBoundingClientRect();
        const c = talk.getBoundingClientRect();
        if (was.from === null) was.from = r.top;
        if (Math.abs(r.top - was.from) > Math.abs(was.most)) was.most = r.top - was.from;
        was.lost ||= !shown(said) || r.bottom <= c.top + 1 || r.top >= c.bottom - 1;
      }
      requestAnimationFrame(look);
    };
    look();
  }

  /** Whether an answer is still coming. */
  const answering = () => all('[data-ui~="turn"][aria-busy="true"]').some(shown);

  /** What was said and did not stay, since `talkWatch`. */
  function talkMoved() {
    const out = [];
    for (const was of talks ? talks.seen.values() : []) {
      if (was.lost) out.push({ what: describe(was.said), fault: "was out of sight while its answer came" });
      else if (Math.abs(was.most) > 1) out.push({ what: describe(was.said), fault: `moved ${Math.round(was.most)} px while its answer came` });
    }
    talks = null;
    return out;
  }

  // --- overlays -------------------------------------------------------------

  /** A sheet over a sheet, or over a talk that covers the page: what is open and is not inside another. */
  function stacked() {
    const open = all('[data-ui~="sheet"], [data-ui~="conversation"][data-over]').filter((el) => {
      const r = el.getBoundingClientRect(), v = box();
      return shown(el) && !el.closest("[inert]") && r.left < v.right && r.right > v.left && r.top < v.bottom && r.bottom > v.top; // a drawer kept beside the screen is not open
    });
    return open.length > 1 ? open.map(describe) : [];
  }

  const OVERLAYS = '[role=dialog], [role=alertdialog], dialog[open], [data-ui~="sheet"], [data-ui~="dialog"]';
  const SCRIMS = '[data-ui~="scrim"]';

  /** Marks the overlay the rules will judge: the one named, or the last one showing. */
  function overlay(selector) {
    for (const el of all("[data-ui-check-overlay]")) el.removeAttribute("data-ui-check-overlay");
    const found = all(selector || OVERLAYS).filter(shown);
    const el = found[found.length - 1];
    if (!el) return null;
    el.setAttribute("data-ui-check-overlay", "");
    return describe(el);
  }

  /** How a transform turns what it is on: "" when it does not. Upside down and tipped out of the plane are turns too. */
  function turnBy(transform) {
    let m;
    try {
      m = new DOMMatrix(transform);
    } catch {
      return "turned by a transform";
    }
    if (Math.abs(m.m13) > 0.01 || Math.abs(m.m23) > 0.01 || Math.abs(m.m31) > 0.01 || Math.abs(m.m32) > 0.01) return "tipped out of the plane of the screen by a transform";
    // The first column is where the x axis goes, the second where the y axis goes. Upright, x still runs right and y still runs down.
    if (Math.abs(m.b) > 0.01 || Math.abs(m.c) > 0.01 || m.a < 0 || m.d < 0) {
      const by = Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
      return by === 0 ? "skewed or mirrored by a transform" : `turned ${by}° by a transform`;
    }
    return "";
  }

  function turnOf(el) {
    // What the browser draws in its top layer (a modal dialog, an open popover) is not turned by what it sits inside.
    let top = false;
    try {
      top = el.matches(":modal, :popover-open");
    } catch {
      top = false;
    }
    for (let at = el; at && at.nodeType === 1; at = top ? null : at.parentElement) {
      const s = style(at);
      const who = at === el ? "is" : `is inside ${describe(at)}, which is`;
      if (s.rotate && s.rotate !== "none") {
        // `rotate: 90deg` is a turn in the plane; `rotate: x 30deg` or `1 0 0 30deg` names an axis.
        const how = /^-?[\d.]+(deg|rad|grad|turn)$/.test(s.rotate.trim()) ? turnBy(`rotate(${s.rotate})`) : "tipped out of the plane of the screen by `rotate`";
        if (how) return `${who} ${how}`;
      }
      if (s.transform && s.transform !== "none") {
        const how = turnBy(s.transform);
        if (how) return `${who} ${how}`;
      }
    }
    return "";
  }

  /** The open overlay: is it whole in the visual viewport, does the page show through, is it turned, where is focus. */
  function overlayStands(scrimSelector, slack) {
    const root = document.querySelector("[data-ui-check-overlay]");
    if (!root || !shown(root)) return { gone: true };
    const trigger = document.querySelector("[data-ui-check-trigger]");
    const v = box();
    const r = root.getBoundingClientRect();
    const out = { what: describe(root), whole: within(r, v, slack), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], view: [Math.round(v.left), Math.round(v.top), Math.round(v.right), Math.round(v.bottom)], through: [], outside: null, turned: turnOf(root) };
    // The app is whatever holds the control that opened the overlay.
    let app = trigger;
    while (app && app.parentElement && app.parentElement !== document.body) app = app.parentElement;
    const scrims = [SCRIMS, scrimSelector].filter(Boolean).join(", ");
    // What covers the page for the overlay: the overlay itself, a named scrim, what the overlay is drawn inside (a
    // portal), or a layer of its own, outside the app, that covers all that is seen. Anything else is the page showing.
    const layer = (el) => {
      let at = el;
      while (at && at.parentElement && at.parentElement !== document.body) at = at.parentElement;
      return at;
    };
    const ofOverlay = (hit) => {
      if (!hit || hit === document.body || hit === document.documentElement) return false;
      if (root.contains(hit) || hit.contains(root)) return !(trigger && hit.contains(trigger));
      if (hit.closest(scrims)) return true;
      const own = layer(hit);
      if (!own || own === app || (trigger && own.contains(trigger))) return false;
      if (own.contains(root)) return true;
      const c = hit.getBoundingClientRect();
      return c.left <= v.left + 1 && c.top <= v.top + 1 && c.right >= v.right - 1 && c.bottom >= v.bottom - 1;
    };
    const rows = ["top", "upper", "middle", "lower", "bottom"];
    const columns = ["left", "left of middle", "middle", "right of middle", "right"];
    let outsideRoom = 0;
    for (const [i, row] of rows.entries()) {
      for (const [j, column] of columns.entries()) {
        const x = v.left + 2 + (j / 4) * (v.width - 4);
        const y = v.top + 2 + (i / 4) * (v.height - 4);
        const hit = under(x, y);
        if (!ofOverlay(hit)) out.through.push(`${row} ${column} (${describe(hit)})`);
        else if (!root.contains(hit)) {
          // The point outside it that a finger will be dragged from: the one farthest from the top and bottom edges, so the finger has room both ways.
          const room = Math.min(y - v.top, v.bottom - y);
          if (!out.outside || room > outsideRoom) {
            out.outside = { x, y };
            outsideRoom = room;
          }
        }
      }
    }
    const active = document.activeElement;
    out.focusIn = Boolean(active && root.contains(active));
    out.focus = describe(active);
    out.middle = { x: Math.min(Math.max(r.left + r.width / 2, v.left + 2), v.right - 2), y: Math.min(Math.max(r.top + r.height / 2, v.top + 2), v.bottom - 2) };
    return out;
  }

  /** How many places in the open overlay the Tab key stops at. */
  function stops() {
    const root = document.querySelector("[data-ui-check-overlay]");
    return root ? controls(root).filter((el) => el.tabIndex >= 0).length : 0;
  }

  function focusAt() {
    const root = document.querySelector("[data-ui-check-overlay]");
    const active = document.activeElement;
    return { inside: Boolean(root && active && root.contains(active)), onTrigger: Boolean(active && active.hasAttribute("data-ui-check-trigger")), what: describe(active), open: Boolean(root && shown(root)) };
  }

  window.__ui = { keyboard, tall, box, bars, scrollAll, pageScrolls, edges, glide, glided, scrollWatch, scrollMoved, stops, grips, fields, reveal, fieldStands, targets, clipping, onLines, accents, rows, scale, shifted, settled, quiet, talkWatch, answering, talkMoved, stacked, overlay, overlayStands, focusAt, describe };
})();
