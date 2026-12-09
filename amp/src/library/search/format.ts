/*
 * The open library's search: what its index file holds, and the address of
 * a search. Shared by the build (library/search/build-index.ts), the
 * search script (web/library-search.ts) and its tests. No imports: the
 * library's always-loaded script reads the address rule from here too.
 *
 * The index is one static file built with the library (no network, no
 * server): the pages, an inverted index over their words, and for each word
 * and phrase the pages nearest to it by meaning, measured at build time
 * with the API's sentence-embedding model (src/search/embedder.ts). The
 * browser searches it; no query reaches a server.
 */

/** The index file's format. A file of another version is refused. */
export const INDEX_VERSION = 1;

/** A page's kind in the index: a lesson page (`/pathways/<skill>`) or a
 * film's watch page (`/films/<slug>`). */
export const PAGE_LESSON = 0;
export const PAGE_FILM = 1;

/** One page: kind, slug, title, band (index into `bands`), its standards
 * codes (space-separated), a short snippet, and a film's running time in
 * seconds (0 for a lesson page). */
export type IndexPage = [
  kind: number,
  slug: string,
  title: string,
  band: number,
  codes: string,
  snippet: string,
  seconds: number,
];

export type LibrarySearchIndex = {
  v: typeof INDEX_VERSION;
  /** Whether `near` was measured with the embedding model. */
  semantic: boolean;
  /** Grade bands, in order: their ids (`K`, `7`, `algebra-1`) and labels. */
  bandIds: string[];
  bandLabels: string[];
  pages: IndexPage[];
  /** Index terms (text.ts `term`), sorted, space-separated. */
  terms: string;
  /** Per term: its postings as pairs, the page's index as a delta from the
   * previous page's, and the term's weight there (BM25 with field boosts,
   * times 8, rounded). */
  post: number[][];
  /** Multi-word entries (synonym keys, glossary names), space-separated
   * words joined by `|`. */
  phrases: string;
  /** Per term, then per phrase: its nearest pages by meaning as pairs, the
   * page's index and the cosine similarity times 100; empty when nothing
   * is near. */
  near: number[][];
  /** Words people type for what the catalog calls something else
   * (src/search/synonyms.ts), as index terms. */
  syn: Record<string, string>;
};

/** The search screen. */
export const FIND_PATH = "/find";
/** The most a search's words may be, as the API's search takes them. */
export const QUERY_MAX = 100;

/**
 * A search's address: `/find/<words>`, the words joined by `-`, each
 * percent-encoded as a path segment needs (`/find/keep-change-flip`,
 * `/find/6.NS.A.1`). A path, never a query string: the address names the
 * search screen and its subject, as `/pathways/<skill>` names a lesson. A
 * hyphen typed in a word reads back as a space, which search treats the
 * same.
 */
export function findPath(query: string): string {
  const words = query
    .slice(0, QUERY_MAX)
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((word) =>
      encodeURIComponent(word).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    );
  return words.length ? `${FIND_PATH}/${words.join("-")}` : FIND_PATH;
}

/** The words a search address names; a malformed one reads as its raw
 * text, never as an error. */
export function queryFromPath(pathname: string): string {
  const match = /^\/find(?:\/(.*))?$/.exec(pathname);
  if (!match?.[1]) return "";
  return match[1]
    .split(/[-/]+/)
    .map((word) => {
      try {
        return decodeURIComponent(word);
      } catch {
        return word;
      }
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, QUERY_MAX);
}
