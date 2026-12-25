// A problem is an offer, and an offer says so before the tap. The development
// host puts this in the game's frame ahead of the game's own code. It watches
// presses, and when the game asks for a problem it looks at the button that
// was pressed: its name must say a problem follows, and it must wear the mark
// (`arcade/parts/offer`) where it can be seen. If not, or if nothing was
// pressed, it logs an error, as the game's own: a layout walk, the acceptance
// check and a person with the console open all hear of it.
//
// AMP does not serve this. It changes nothing the game does.

/** Where the frame fetches it from, beside the game's own files. */
export const OFFERS_SHIM = "__devhost/offers.js"
/** What a button that asks for a problem is called. */
export const SAYS_PROBLEM = /\bsolve (a|one|the) (\w+ )?problem\b/i
/** How each complaint begins. */
export const OFFER_FAULT = "a problem was asked for"

export const offersShim = (): string => `// The development host's watch on offers.
(() => {
  const SAYS = ${SAYS_PROBLEM};
  const CONTROL = "button, a[href], input, summary, [role=button]";
  // The mark is 20 px high or more; a button that shrinks under the finger may take a little of it.
  const LEAST_PX = 18;
  const RECENT_MS = 6000;
  // The presses lately, one for each gesture: the pointer going down, or a key, and the click that comes of it are one.
  let presses = [];
  const controlOf = (el) => (el instanceof Element ? el.closest(CONTROL) : null);
  const faultOf = (el) => {
    const control = controlOf(el);
    if (!control) return "a press on " + (el instanceof Element ? "<" + el.tagName.toLowerCase() + ">" : "nothing") + ", which is no button and can say nothing";
    const name = (control.getAttribute("aria-label") || control.textContent || "").replace(/\\s+/g, " ").trim();
    const mark = control.querySelector("[data-problem-mark]");
    const box = mark ? mark.getBoundingClientRect() : null;
    const seen = mark && box.height >= LEAST_PX && box.width >= LEAST_PX && (!mark.checkVisibility || mark.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    const wrong = [];
    if (!SAYS.test(name)) wrong.push("its name does not say a problem follows");
    if (!mark) wrong.push("it does not wear the mark");
    else if (!seen) wrong.push("its mark is hidden or under " + LEAST_PX + " px (" + Math.round(box.width) + "x" + Math.round(box.height) + ")");
    return wrong.length ? '"' + name.slice(0, 60) + '": ' + wrong.join(", and ") : null;
  };
  const press = (el, begins) => {
    const now = performance.now();
    const control = controlOf(el);
    presses = presses.filter((one) => now - one.at < RECENT_MS).slice(-20);
    const same = begins ? undefined : presses.findLast((one) => one.open && one.control === control);
    if (same) {
      same.open = false;
      if (!same.spent) Object.assign(same, { at: now, fault: faultOf(el) });
    } else presses.push({ at: now, control, fault: faultOf(el), open: begins, spent: false });
  };
  const drop = () => { presses = presses.filter((one) => !one.open || one.spent); };
  addEventListener("pointerdown", (event) => press(event.target, true), true);
  // Lifted somewhere else, or taken away: nothing was pressed.
  addEventListener("pointerup", (event) => { const up = controlOf(event.target); presses = presses.filter((one) => !one.open || one.spent || one.control === up); }, true);
  addEventListener("pointercancel", drop, true);
  addEventListener("click", (event) => press(event.target, false), true);
  addEventListener("keydown", (event) => { if ((event.key === "Enter" || event.key === " ") && !event.repeat) press(document.activeElement, true); }, true);
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (message, ...rest) {
    if (message && message.method === "problem.ask") {
      const near = presses.filter((one) => !one.spent && performance.now() - one.at < RECENT_MS);
      // The last button pressed; a tap that fell on no button meanwhile is not what asked.
      const last = near.findLast((one) => one.control) || near[near.length - 1];
      // One press, one problem.
      for (const one of presses) one.spent = true;
      if (!last || last.fault) {
        console.error("${OFFER_FAULT} (" + (message.params && message.params.reason) + ") by " + (last ? last.fault : "no press at all") + ". An offer says so first: markOffer, in arcade/parts/offer");
      }
    }
    return post.call(this, message, ...rest);
  };
})();
`
