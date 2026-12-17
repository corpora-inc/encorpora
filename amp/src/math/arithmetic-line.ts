/** Whether a line of arithmetic is true: "19·6=114" passes, "19·6=104" does
 * not. Shared by the films' boards (`film/mathcheck.ts`) and AI replies
 * (`src/ai/explain/check.ts`). A line with a letter is left alone. */
import { compile } from "./expr";

/** TeX to a plain expression, or null when it is not pure arithmetic. */
export function plain(tex: string): string | null {
  // words make a side a quantity with units ("10 ones", "50% of 80"): not plain arithmetic
  if (/\\(?:text|mathrm)\{[^{}]*[A-Za-z][^{}]*\}/.test(tex)) return null;
  let s = tex;
  s = s.replace(/\\(?:ca|cw|cg|cb|cv|cm)\{/g, "{");
  s = s.replace(/\\cancel\{[^{}]*\}/g, "");
  s = s.replace(/\\(?:text|mathrm)\{[^{}]*\}/g, " ");
  s = s.replace(/\\[,;: !]|\\quad|\\qquad|~/g, " ");
  s = s.replace(/\\left|\\right/g, "");
  s = s.replace(/\{,\}/g, "").replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  s = s.replace(/(\\[dt]?frac)\s*(\d)\s*(\d)/g, "$1{$2}{$3}");
  // A whole number beside a fraction is a mixed number, never a product.
  s = s
    .replace(
      /(^|[^\d.])(\d+)\s*\\[dt]?frac\{(\d+)\}\{(\d+)\}/g,
      "$1($2+($3)/($4))",
    )
    .replace(/(^|[^\d./])(\d+)\s+(\d+)\/(\d+)(?!\d)/g, "$1($2+$3/$4)");
  for (let k = 0; k < 6; k++)
    s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "(($1)/($2))");
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)");
  s = s.replace(/\^\{([^{}]*)\}/g, "^($1)");
  s = s
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/−/g, "-")
    .replace(/\\%|%/g, "/100");
  s = s.replace(/[{}]/g, "").replace(/\s+/g, "");
  // a decimal comma never appears; a thousands comma was removed above
  if (!s || /[a-zA-Z\\]/.test(s.replace(/sqrt/g, ""))) return null;
  return s;
}

/** A relation, whole: never the start of \left. */
const rel = /(\\neq?(?![a-zA-Z])|\\leq?(?![a-zA-Z])|\\geq?(?![a-zA-Z])|=|<|>)/;
/** The sides of a line and the relations between them, in order. */
export const relationParts = (tex: string) => tex.split(rel);
/** A numeric expression's value, or null when it is not one. */
export function valueOf(tex: string): number | null {
  const expression = plain(tex);
  if (!expression) return null;
  try {
    const value = compile(expression)(0);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
/** `b`, as written, is `a` rounded to as many places as it shows, and `a`
 * is a division or a root: what else would be rounded? */
function roundsTo(a: number, left: string, right: string) {
  const places = /^\s*-?\d*\.(\d+)\s*$/.exec(plain(right) ?? "")?.[1]?.length;
  return (
    !!places &&
    /\/|sqrt/.test(plain(left) ?? "") &&
    Math.abs(a - Number(plain(right))) <= 0.5 * 10 ** -places + 1e-12
  );
}
/** Problems in one board line: each relation between two numeric sides must
 * hold. A film's board may round as it goes ("near"); "exact" accepts only
 * a quotient or a root rounded correctly. */
export function checkLine(
  tex: string,
  rounding: "near" | "exact" = "near",
): string | null {
  const parts = tex.split(rel);
  if (parts.length < 3) return null;
  const vals = parts.filter((_, i) => i % 2 === 0).map(valueOf);
  for (let i = 1; i < parts.length; i += 2) {
    const a = vals[(i - 1) / 2],
      b = vals[(i + 1) / 2],
      r = parts[i]!;
    if (a === null || b === null) continue;
    const eq = Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
    const near =
      rounding === "exact"
        ? roundsTo(a, parts[i - 1]!, parts[i + 1]!)
        : // rounded answers ("about", nearest tenth)
          Math.abs(a - b) <= 0.051 * Math.max(1, Math.abs(b) / 100) &&
          /\.\d$|\.\d\d$/.test(String(b));
    const ok =
      r === "="
        ? eq
        : r === "<"
          ? a < b
          : r === ">"
            ? a > b
            : /\\ne/.test(r)
              ? !eq
              : /\\le/.test(r)
                ? a <= b + 1e-9
                : a >= b - 1e-9;
    if (!ok && !(r === "=" && near))
      return `"${tex}" is false: ${a} ${r.replace("\\", "")} ${b}`;
  }
  return null;
}
