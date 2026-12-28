import { fromGamesScript } from "./from-games.js";
import { redirects } from "./navigation.js";

/** AMP's own site. Its comparisons, films, lessons and worksheets by grade are
 * published there; this site keeps one page about AMP and sends the rest on. */
export const ampSite = "https://amp.corpora.inc";

/** Where a page went, and what the page there is called. */
export type Moved = { to: string; label: string };

/** Pages this site no longer publishes, and where each one's reader goes: a
 * page here, or one on AMP's site. Many old addresses may share one new one.
 * Nothing that measures reads this (`analyticsPath` reads `redirects` only). */
export const retired: Readonly<Record<string, Moved>> = {};

/** Every old address this build answers: the guides that moved within the
 * site (`redirects`) and the retired pages. Stops the build on an address that
 * is still a page, is listed twice, leads to another old address, or leads
 * anywhere but a page here or AMP's site. */
export function movedAddresses(routes: readonly string[], label: (route: string) => string, pages: Readonly<Record<string, Moved>> = retired): [string, Moved][] {
  const all: [string, Moved][] = [
    ...Object.entries(redirects).map(([from, to]): [string, Moved] => [from, { to, label: label(to) }]),
    ...Object.entries(pages),
  ];
  const old = all.map(([from]) => from);
  for (const [from, { to }] of all) {
    const page = to.split("#")[0]!;
    const arrives = to.startsWith("/") ? routes.includes(page) : to.startsWith(`${ampSite}/`);
    if (!arrives || !from.startsWith("/") || !from.endsWith("/") || routes.includes(from) || old.includes(page) || old.indexOf(from) !== old.lastIndexOf(from))
      throw new Error(`Invalid page redirect: ${from}`);
  }
  return all;
}

/** Runs on a moved address before anything else. It sends the browser on with
 * the query it arrived with. The new address's own section wins over the
 * section the old link named; without one, the old link's section is kept.
 *
 * Children's privacy (16 CFR 312.2 "Collects", 312.5(a); from-games.ts and
 * amp/docs/public-arcade.md, "Clean arrival"): a tab that came from AMP's free
 * games is not measured. This address may be the first one such a tab opens,
 * or a later one, and the page it leads to may be on AMP's site, which cannot
 * read this site's mark. So `#from-games` goes on as the whole fragment, in
 * place of any section: both sites look for exactly that word. */
export const redirectScript = (destination: string) => `${fromGamesScript}(()=>{
const to=${JSON.stringify(destination).replaceAll("<", "\\u003c")},at=to.indexOf("#"),page=at<0?to:to.slice(0,at),query=location.search.slice(1);
location.replace(page+(query?(page.includes("?")?"&":"?")+query:"")+(fromGames()?"#from-games":at<0?location.hash:to.slice(at)));
})();`;
