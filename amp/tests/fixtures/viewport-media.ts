/** A media query evaluated for one viewport, without a browser: the width,
 * height and orientation features practice layout uses, a fine pointer that
 * hovers, light colors and motion allowed. Anything else does not match. */
export function mediaMatches(query: string, width: number, height: number) {
  const feature = (text: string) => {
    const m = /^\(\s*([a-z-]+)\s*(?::\s*([^)]+))?\)$/.exec(text.trim());
    if (!m) return false;
    const name = m[1]!;
    const value = (m[2] ?? "").trim();
    const px = parseFloat(value);
    switch (name) {
      case "max-width":
        return width <= px;
      case "min-width":
        return width >= px;
      case "max-height":
        return height <= px;
      case "min-height":
        return height >= px;
      case "orientation":
        return value === (width > height ? "landscape" : "portrait");
      case "pointer":
      case "any-pointer":
        return value === "fine";
      case "hover":
      case "any-hover":
        return value === "hover";
      case "prefers-reduced-motion":
        return value === "no-preference";
      case "prefers-color-scheme":
        return value === "light";
      default:
        return false;
    }
  };
  return query.split(",").some((part) => {
    const text = part.trim();
    if (text === "not all") return false;
    return text
      .replace(/^(?:only )?screen and /, "")
      .split(/\s+and\s+/)
      .every(feature);
  });
}

/** Phone, narrow desktop window, short phone both ways, tablet, desktop. */
export const practiceViewports: readonly (readonly [number, number])[] = [
  [320, 568],
  [568, 320],
  [390, 844],
  [606, 804],
  [768, 1024],
  [1280, 900],
];
