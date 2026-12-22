import type { Element } from "./spec";

/** Panels a scene draws by hand: a box `<name>box` and its letter
 * `<name>tag` (rowScene, flat-solid-compose-practice.ts). Box id → letter,
 * in drawing order. */
export function boxedPanels(elements: readonly Element[]): Map<string, string> {
  const letters = new Map<string, string>();
  for (const e of elements)
    if (e.type === "text" && e.id?.endsWith("tag") && /^[A-Z]$/.test(e.text))
      letters.set(e.id.slice(0, -"tag".length), e.text);
  const panels = new Map<string, string>();
  for (const e of elements) {
    if (e.type !== "rect" || !e.id?.endsWith("box")) continue;
    const letter = letters.get(e.id.slice(0, -"box".length));
    if (letter) panels.set(e.id, letter);
  }
  return panels;
}
