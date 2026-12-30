/**
 * What the public arcade's pages may load (docs/public-arcade.md, "What the
 * law requires"). They are directed to children, and a third party's tag on
 * one would collect a persistent identifier from a child for that third
 * party: the operator of the page answers for it (16 CFR 312.2, "Operator",
 * "Personal information" and "Web site or online service directed to
 * children"), and it needs a parent's verifiable consent first (312.5(a)),
 * which a signed-out page cannot have. So nothing on them loads from another
 * site, and nothing on them can be typed into.
 *
 * Each function returns what is wrong, in words; none is a pass.
 */

/** An address on AMP's own origin: `/assets/…`, never `//host` or a scheme. */
const own = (url: string) => /^\/(?!\/)/.test(url);

const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** Tags that load what they name as the page opens. A plain `<a>` loads
 * nothing until it is followed. */
const LOADS: readonly [RegExp, readonly string[]][] = [
  [/<script\b[^>]*>/gi, ["src"]],
  [/<(?:img|source|video|audio|track|embed)\b[^>]*>/gi, ["src", "srcset", "poster"]],
  [/<(?:iframe|frame|object)\b[^>]*>/gi, ["src", "srcdoc", "data"]],
];
/** `<link rel>`s that name an address and load nothing. */
const NAMES_ONLY = /^(?:canonical|alternate)$/;

export function foreignInDocument(html: string): string[] {
  const wrong: string[] = [];
  for (const [tags, names] of LOADS)
    for (const [tag] of html.matchAll(tags))
      for (const name of names) {
        const url = attribute(tag, name);
        if (url !== undefined && !own(url)) wrong.push(`loads ${name}="${url}"`);
      }
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const url = attribute(tag, "href") ?? "";
    if (!NAMES_ONLY.test(attribute(tag, "rel") ?? "") && !own(url))
      wrong.push(`loads href="${url}"`);
  }
  for (const [, tag, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))
    if (body!.trim() && !/type="application\/ld\+json"/.test(tag!))
      wrong.push("runs an inline script");
  for (const [tag] of html.matchAll(/<(?:form|input|textarea|select)\b[^>]*>/gi))
    wrong.push(`can be typed into: ${tag}`);
  return wrong;
}

/**
 * Addresses a script or stylesheet may hold that load nothing: XML
 * namespaces, the page React's errors point a developer to, and the paper a
 * three.js shader's comment cites.
 */
const HELD = new Set(["www.w3.org", "react.dev", "jcgt.org"]);

/** Every other site a script or a stylesheet names. */
export function foreignInCode(code: string): string[] {
  const hosts = new Set<string>();
  for (const [, host] of code.matchAll(/(?:https?:|wss?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi))
    if (!HELD.has(host!.toLowerCase())) hosts.add(host!.toLowerCase());
  return [...hosts].map((host) => `names ${host}`);
}

/** Fails with every problem, by file. */
export function assertChildDirected(
  documents: Iterable<readonly [string, string]>,
  code: Iterable<readonly [string, string]>,
) {
  const wrong: string[] = [];
  for (const [name, html] of documents)
    for (const problem of foreignInDocument(html)) wrong.push(`${name} ${problem}`);
  for (const [name, text] of code)
    for (const problem of foreignInCode(text)) wrong.push(`${name} ${problem}`);
  if (wrong.length)
    throw new Error(
      `A page directed to children loads only AMP's own files (16 CFR 312.2, 312.5; docs/public-arcade.md):\n${wrong.join("\n")}`,
    );
}
