import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* A tap on a phone leaves `:hover` on what was tapped until the next tap
   elsewhere: a row shaded on hover stays shaded after the tap, as if still
   pressed (a family's Settings → Rewards switch, seen on a phone). The
   shared controls of every settings page shade on hover only where a
   pointer hovers (`@media (hover: hover)`), so each switch and each
   segmented choice in Settings has the fix, not one row. */

const shared = ["ui/Switch.module.css", "ui/Segmented.module.css", "theme.css"];

/** The stylesheet without its `@media (hover: hover) { … }` blocks. */
function outsideHoverMedia(css: string): string {
  let out = "";
  let at = 0;
  for (;;) {
    const start = css.indexOf("@media (hover: hover)", at);
    if (start < 0) return out + css.slice(at);
    out += css.slice(at, start);
    let depth = 0;
    let index = css.indexOf("{", start);
    for (; index < css.length; index++) {
      if (css[index] === "{") depth++;
      if (css[index] === "}" && --depth === 0) break;
    }
    at = index + 1;
  }
}

test("settings' switches and choices shade on hover only where a pointer hovers", () => {
  for (const file of shared) {
    const css = readFileSync(
      new URL(`../src/web/${file}`, import.meta.url),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    const bare = [
      ...outsideHoverMedia(css).matchAll(/([^{}]*:hover[^{}]*)\{([^}]*)\}/g),
    ]
      .filter(([, selector, body]) => {
        // A hover that undoes the app's darkening changes nothing.
        if (/^\s*filter:\s*none;\s*$/.test(body!)) return false;
        if (!/background|filter|border-color/.test(body!)) return false;
        // A hover grouped with the same look unhovered changes nothing.
        const listed = selector!.split(",").map((one) => one.trim());
        return listed.some(
          (one) =>
            one.includes(":hover") &&
            !listed.includes(one.replace(/:hover(:not\(:disabled\))?/, "")),
        );
      })
      .map(([, selector]) => selector!.trim())
      .filter(
        (selector) => file !== "theme.css" || /^button:hover/.test(selector),
      );
    assert.deepEqual(
      bare,
      [],
      `${file}: a hover shade outside @media (hover: hover)`,
    );
  }
});
