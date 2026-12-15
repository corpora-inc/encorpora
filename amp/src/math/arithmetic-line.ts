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
  s = s.replace(/\{,\}/g, "");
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

const rel = /(\\ne|\\neq|\\le|\\leq|\\ge|\\geq|=|<|>)/;
/** Problems in one board line: each relation between two numeric sides must hold. */
export function checkLine(tex: string): string | null {
  const parts = tex.split(rel);
  if (parts.length < 3) return null;
  const vals: (number | null)[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const e = plain(parts[i]!);
    let v: number | null = null;
    if (e) {
      try {
        v = compile(e)(0);
      } catch {
        v = null;
      }
    }
    vals.push(v !== null && Number.isFinite(v) ? v : null);
  }
  for (let i = 1; i < parts.length; i += 2) {
    const a = vals[(i - 1) / 2],
      b = vals[(i + 1) / 2],
      r = parts[i]!;
    if (a === null || b === null) continue;
    const eq = Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
    const near = Math.abs(a - b) <= 0.051 * Math.max(1, Math.abs(b) / 100); // rounded answers ("about", nearest tenth)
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
    if (!ok && !(r === "=" && near && /\.\d$|\.\d\d$/.test(String(b))))
      return `"${tex}" is false: ${a} ${r.replace("\\", "")} ${b}`;
  }
  return null;
}
