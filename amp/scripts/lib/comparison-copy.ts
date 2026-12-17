/**
 * What a comparison's or the report's prerendered screen must carry, since
 * that copy is the page a reader without JavaScript gets (docs/seo.md,
 * "First paint"): the words, the sources each citation links to, the
 * research and the other comparisons. The build refuses a page that lacks
 * any of it (scripts/build-public-documents.ts).
 */
import { researchComponentIds } from "../../src/research/report";
import { versusContact, versusHub, versusRows } from "../../src/versus/amp";
import { relatedComparisons, versusPath } from "../../src/versus/catalog";
import { checkedLabel } from "../../src/versus/head";
import type { VersusCatalogEntry, VersusPage } from "../../src/versus/types";

/** Text as React writes it into markup. */
const html = (value: string) =>
  value.replace(/[&<>"']/g, (character) =>
    character === "&"
      ? "&amp;"
      : character === "<"
        ? "&lt;"
        : character === ">"
          ? "&gt;"
          : character === '"'
            ? "&quot;"
            : "&#x27;",
  );
const words = (markup: string) =>
  markup
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ");
const headings = (markup: string, level: string) =>
  [...markup.matchAll(new RegExp(`<${level}\\b[^>]*>([\\s\\S]*?)</${level}>`, "gi"))].map((match) =>
    match[1]!.replace(/<[^>]+>/g, ""),
  );

/** The problems with one comparison's copy; none when it is whole. */
export function comparisonCopyProblems(
  markup: string,
  page: VersusPage,
  catalog: readonly VersusCatalogEntry[],
): string[] {
  const problems: string[] = [];
  const name = html(page.name);
  if (headings(markup, "h1").join("|") !== `AMP vs ${name}`) problems.push("its h1 isn't the comparison's");
  // Its sections in the page's order, then the trademark line and the way back.
  const marks = [
    ...[
      "Why AMP",
      "Side by side",
      `What ${name} is`,
      `What ${name} does well`,
      "The evidence",
      `Choose ${name} if`,
      "Choose AMP if",
      "Questions",
      "Sources",
    ].map((heading) => {
      const at = markup.search(new RegExp(`<h2\\b[^>]*>${heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</h2>`));
      if (at < 0) problems.push(`no "${heading}" section`);
      return at;
    }),
    markup.indexOf("is a trademark of its owner"),
    markup.lastIndexOf('href="/versus"'),
  ];
  if (marks.some((at, index) => index > 0 && at < marks[index - 1]!)) problems.push("sections out of order");
  // Every citation links to its source, every source is listed, in order.
  const cited = new Set([...markup.matchAll(/href="#source-(\d+)"/g)].map((match) => Number(match[1])));
  if (!cited.size) problems.push("cites no source");
  for (const number of cited)
    if (!markup.includes(`<li id="source-${number}">`)) problems.push(`#source-${number} has no source`);
  page.sources.forEach((source, index) => {
    if (!markup.includes(`<li id="source-${index + 1}"><a href="${html(source.url)}">`))
      problems.push(`source ${index + 1} (${source.url}) isn't listed`);
  });
  if (/\[\d+\]/.test(words(markup))) problems.push("a raw citation marker is left in the words");
  // Only the rows the page has, AMP's column first.
  for (const row of versusRows)
    if (markup.includes(`scope="row">${html(row.label)}</th>`) !== (page.rows[row.id] !== undefined))
      problems.push(`row ${row.id}`);
  if (!/<th\b[^>]*scope="col"[^>]*>AMP<\/th><th\b[^>]*scope="col"[^>]*>/.test(markup)) problems.push("AMP's column isn't first");
  // The research behind each reason, the address for corrections, the date
  // it was checked, and the related comparisons.
  for (const reason of page.reasons)
    for (const id of reason.research ?? [])
      if (!markup.includes(`href="/research#${id}"`)) problems.push(`no link to /research#${id}`);
  if (!markup.includes(`href="mailto:${versusContact}"`)) problems.push("no address for corrections");
  if (!words(markup).includes(`Checked ${checkedLabel(page.checked)}`)) problems.push("no date it was checked");
  for (const other of relatedComparisons(page.slug, catalog))
    if (!markup.includes(`href="${versusPath(other.slug)}"`)) problems.push(`no link to ${other.slug}`);
  return problems;
}

/** The problems with the comparisons' hub copy. */
export function comparisonHubProblems(markup: string, catalog: readonly VersusCatalogEntry[]): string[] {
  const problems: string[] = [];
  if (headings(markup, "h1").join("|") !== html(versusHub.title)) problems.push("its h1 isn't the hub's");
  if (!markup.includes('href="/research"')) problems.push("no link to the research");
  const firstSection = markup.search(/<h2\b/);
  for (const entry of catalog) {
    const at = markup.indexOf(`href="${versusPath(entry.slug)}"`);
    if (at < 0 || at < firstSection) problems.push(`${entry.slug} isn't listed under its category`);
  }
  return problems;
}

/** The problems with the report's copy: each component at its address. */
export function researchCopyProblems(markup: string): string[] {
  return researchComponentIds
    .filter((id) => !new RegExp(`<li\\b[^>]*\\sid="${id}"`).test(markup))
    .map((id) => `no component at /research#${id}`);
}
