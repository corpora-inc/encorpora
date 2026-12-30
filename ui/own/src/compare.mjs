// What a change adds. Kept quiet on purpose: moving, renaming and rewording what was there is not adding.
import { judge } from "./read.mjs";

/** @typedef {{ path: string, product: string, text: string }} Side */
/** @typedef {import("./rules.mjs").Hit & { path: string, product: string }} Found */

/** @param {{ was?: Side | undefined, now?: Side | undefined }[]} files the changed files, each as it was and as it is
 *  @param {(product: string) => Set<string>} sizes the custom properties a product uses as type sizes, in all of it, before or after
 *  @returns {Found[]} */
export function added(files, sizes = () => new Set()) {
  /** @type {(Found & { file: number })[]} */
  let now = [];
  /** @type {(Found & { file: number })[]} */
  let was = [];
  files.forEach((f, file) => {
    for (const [side, into] of /** @type {const} */ ([[f.now, now], [f.was, was]])) {
      if (side) for (const h of judge(side.path, side.text, sizes(side.product)).hits) into.push({ ...h, path: side.path, product: side.product, file });
    }
  });
  // From the surest to the loosest, so that what did not change is never taken for what did, whatever order the files come in.
  // 1. Still there: the same words in the same block of the same file. 2. The same words elsewhere in the file: its class was renamed.
  [now, was] = cancel(now, was, (h) => key(h.file, h.product, h.rule, h.text, h.of ?? ""));
  [now, was] = cancel(now, was, (h) => key(h.file, h.product, h.rule, h.text));
  // 3. Another value in the same block: it was edited. 4. The same words in another file of the product: it was moved.
  [now, was] = cancel(now, was, (h) => key(h.file, h.product, h.rule, h.of ?? ""));
  [now, was] = cancel(now, was, (h) => key(h.product, h.rule, h.text));
  // 5. One of its kind for another in the same file. The file has no more of them than it had, and that is let pass.
  [now, was] = cancel(now, was, (h) => key(h.file, h.product, h.rule));
  return now;
}

const key = (/** @type {(string | number)[]} */ ...parts) => parts.join("\0");

/** Takes out of both lists what they have in common, one for one, from the top.
 *  @template T @param {T[]} now @param {T[]} was @param {(h: T) => string} key @returns {[T[], T[]]} */
function cancel(now, was, key) {
  /** @type {Map<string, { all: T[], next: number }>} */
  const left = new Map();
  for (const h of was) {
    const k = key(h), those = left.get(k);
    if (those) those.all.push(h);
    else left.set(k, { all: [h], next: 0 });
  }
  const kept = now.filter((h) => {
    const those = left.get(key(h));
    if (!those || those.next === those.all.length) return true;
    those.next++;
    return false;
  });
  return [kept, [...left.values()].flatMap((t) => t.all.slice(t.next))];
}
