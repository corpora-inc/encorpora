/*
 * The open library's search, run in the browser over the static index
 * (format.ts, built by build-index.ts). Pure: no DOM, no network, so the
 * build's checks and the tests run it as the page does.
 *
 * A query is read four ways and the readings added:
 * - standards codes, typed any common way (`6.NS.A.1`, `6.ns.1`, `6ns1`,
 *   `CCSS 6.NS.1`, `A-REI.4`), whole or by prefix while typed;
 * - grade words (`7th grade`, `grade 7`, `kindergarten`, `algebra 1`),
 *   which favour that grade's pages rather than match words;
 * - words: the inverted index, with the word being typed as a prefix,
 *   typos within one or two letters, plurals, and the synonyms people use
 *   for the catalog's words, at a lower weight;
 * - meaning: each word and phrase's nearest pages, measured at build time
 *   with the embedding model, averaged over the query, as the API's search
 *   compares a query's embedding with every document (search/blend.ts:
 *   only pages near the query's best count).
 * On the films' page a fifth reading: the words as a film says them, in
 * order, once its narration has loaded (`hear`).
 */
import { CODE, fold, saidWords, stopwords, term, words } from "../../search/text";
import {
  INDEX_VERSION,
  PAGE_FILM,
  type IndexPage,
  type LibrarySearchIndex,
  type Narration,
} from "./format";

export type FoundPage = {
  /** The page's index in the file. */
  index: number;
  kind: "lesson" | "film";
  path: string;
  title: string;
  band: string;
  bandLabel: string;
  codes: string[];
  /** The codes the query named. */
  matchedCodes: string[];
  snippet: string;
  seconds: number;
  /** A film's picture, 640 by 360; empty without one. */
  poster: string;
  score: number;
};

export type SearchResult = {
  pages: FoundPage[];
  /** Index terms the query matched, for marking words in titles. */
  terms: string[];
  /** The grade bands the query named. */
  bands: string[];
};

/** How much a reading counts (search/blend.ts: 0.6 words, 0.4 meaning). */
const WORDS = 0.6;
const MEANING = 0.4;
/** A synonym's words, against the query's own. */
const SYNONYM = 0.45;
/** A word completed from the prefix being typed, and a word within a typo. */
const PREFIX = 0.6;
const FUZZY = 0.35;
/** The most completions of a prefix searched. */
const COMPLETIONS = 24;
/** Meaning: below this (cosine) nothing counts; a page further than the
 * margin below the query's nearest is another topic. */
const NEAR_FLOOR = 0.35;
const NEAR_MARGIN = 0.14;
/** A result under this share of the best is a stray match: the list ends. */
const TAIL = 0.12;
/** A film against a lesson page that matches as well. */
const FILM = 0.9;
/** Single words read as a saying: in math they mean regrouping, and the
 * pages that say the word itself are about money. */
const SAYINGS = new Set(["borrowing", "carrying"]);
/** The fewest words that are a phrase someone said, not a topic. */
const SAID_WORDS = 3;
/** Pages in a named grade, and pages outside it. */
const IN_GRADE = 1.5;
const OUT_OF_GRADE = 0.25;

const ordinals: Record<string, string> = {
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
};

/** A code's keys, as people type it: every code folded to letters and
 * digits (`6nsa1`), without its cluster letter (`6ns1`), and a high-school
 * code without its `HS` (`arei4`). */
export function codeKeys(code: string): string[] {
  const parts = code.toLowerCase().split(/[.-]/);
  const keys = new Set([parts.join("")]);
  const cluster = parts.length === 4 && /^[a-z]$/.test(parts[2]!);
  if (cluster) keys.add([parts[0], parts[1], parts[3]].join(""));
  if (/^hs[a-z]$/.test(parts[0]!)) {
    const rest = [parts[0]!.slice(2), ...parts.slice(1)];
    keys.add(rest.join(""));
    if (cluster) keys.add([rest[0], rest[1], rest[3]].join(""));
  }
  return [...keys];
}

/** Text typed as a code: letters and digits only, without the framework's
 * name in front. */
const codeKey = (text: string) =>
  fold(text)
    .replace(/^(?:ccss|common core)[\s.:-]*(?:math[\s.:-]*)?(?:content[\s.:-]*)?/, "")
    .replace(/[^a-z0-9]/g, "");
/** Whether typed text could be a code: a digit and a letter, or a known
 * domain. */
const codeLike = (key: string) =>
  key.length >= 3 && /\d/.test(key) && /[a-z]/.test(key);

/** Edit distance with transpositions, giving up past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [
    new Array<number>(b.length + 1).fill(0),
    Array.from({ length: b.length + 1 }, (_, j) => j),
  ];
  let before = rows[0]!;
  let previous = rows[1]!;
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      )
        value = Math.min(value, before[j - 2]! + 1);
      current.push(value);
      least = Math.min(least, value);
    }
    if (least > max) return max + 1;
    before = previous;
    previous = current;
  }
  return previous[b.length]!;
}

export type LibrarySearch = ReturnType<typeof createLibrarySearch>;

export function createLibrarySearch(index: LibrarySearchIndex) {
  if (index.v !== INDEX_VERSION)
    throw new Error(`Search index version ${index.v}, expected ${INDEX_VERSION}`);
  const pages = index.pages;
  const terms = index.terms ? index.terms.split(" ") : [];
  const termAt = new Map(terms.map((t, i) => [t, i]));
  const phrases = index.phrases ? index.phrases.split("|") : [];
  const phraseAt = new Map(phrases.map((p, i) => [p, terms.length + i]));
  /** Longest phrases first, so "times tables" wins over "times". */
  const phraseKeys = [...new Set([...phrases, ...Object.keys(index.syn)])]
    .filter((p) => p.includes(" ") || SAYINGS.has(p))
    .sort((a, b) => b.split(" ").length - a.split(" ").length || b.length - a.length);
  // How many pages each term is on, for completing a prefix with the
  // most-used words first.
  const spread = index.post.map((list) => list.length / 2);
  const byLength = new Map<number, number[]>();
  terms.forEach((t, i) => {
    if (CODE.test(t) || /\d/.test(t)) return;
    const list = byLength.get(t.length) ?? [];
    list.push(i);
    byLength.set(t.length, list);
  });
  /** A title's words as the index stores them (plurals as one), stopwords
   * kept, without a leading article. */
  const stems = (text: string) =>
    words(text)
      .map((word) => term(word) ?? word)
      .join(" ");
  const titles = pages.map((page) => ` ${stems(page[2])} `.replace(/^ (?:the|a|an) /, " "));
  const titleTerms = pages.map(
    (page) => new Set(words(page[2]).map(term).filter((t): t is string => !!t)),
  );
  const codeIndex = new Map<string, Set<number>>();
  const codeOf = new Map<string, string>();
  pages.forEach((page, i) => {
    for (const code of page[4] ? page[4].split(" ") : [])
      for (const key of codeKeys(code)) {
        const set = codeIndex.get(key) ?? new Set<number>();
        set.add(i);
        codeIndex.set(key, set);
        codeOf.set(`${i} ${key}`, code);
      }
  });
  const codeKeysSorted = [...codeIndex.keys()].sort();

  const postings = (t: number) => {
    const list = index.post[t]!;
    const out: [number, number][] = [];
    let page = 0;
    for (let i = 0; i < list.length; i += 2) {
      page += list[i]!;
      out.push([page, list[i + 1]!]);
    }
    return out;
  };
  const nearOf = (entry: number) => {
    const list = index.near[entry] ?? [];
    const out: [number, number][] = [];
    for (let i = 0; i < list.length; i += 2)
      out.push([list[i]!, list[i + 1]! / 100]);
    return out;
  };

  /** Index terms within a typo of `t`. */
  function fuzzy(t: string): number[] {
    if (t.length < 4 || /\d/.test(t)) return [];
    const max = t.length >= 7 ? 2 : 1;
    const found: number[] = [];
    for (let length = t.length - max; length <= t.length + max; length++)
      for (const i of byLength.get(length) ?? [])
        if (distance(t, terms[i]!, max) <= max) found.push(i);
    return found;
  }
  /** Index terms that start with `t`, most used first. */
  function completions(t: string): number[] {
    const found: number[] = [];
    let low = 0;
    let high = terms.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (terms[mid]! < t) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < terms.length && terms[i]!.startsWith(t); i++)
      if (terms[i] !== t) found.push(i);
    return found.sort((a, b) => spread[b]! - spread[a]!).slice(0, COMPLETIONS);
  }

  function posterUrl(page: IndexPage) {
    if (!page[7]) return "";
    const [film, name] = page[7].split("/");
    const [before, between, after] = index.posters;
    return before + (film || page[1]) + between + name + after;
  }

  /** What each page says, once loaded. */
  let narration: Narration | undefined;
  /** How much of the query a film says word for word: the longest run of
   * its words, as a share of them. The last word counts while it is typed.
   * Null when no film says as many as `SAID_WORDS` in a row. A run many films
   * say ("one two three four") tells them apart less, and counts less. */
  function heard(typed: string, typing: boolean): Map<number, number> | null {
    const said = saidWords(typed).split(" ");
    if (!narration || said.length < SAID_WORDS) return null;
    for (let length = said.length; length >= SAID_WORDS; length--) {
      const pages = new Set<number>();
      for (let at = 0; at + length <= said.length; at++) {
        const end = typing && at + length === said.length ? "" : " ";
        const run = ` ${said.slice(at, at + length).join(" ")}${end}`;
        narration.forEach((text, page) => {
          if (` ${text} `.includes(run)) pages.add(page);
        });
      }
      if (pages.size) {
        const share = (length / said.length) ** 2 / (1 + Math.log2(pages.size));
        return new Map([...pages].map((page) => [page, share]));
      }
    }
    return null;
  }

  function found(i: number, score: number, matchedCodes: string[]): FoundPage {
    const page: IndexPage = pages[i]!;
    const film = page[0] === PAGE_FILM;
    return {
      index: i,
      kind: film ? "film" : "lesson",
      path: film ? `/films/${page[1]}` : `/pathways/${page[1]}`,
      title: page[2],
      band: index.bandIds[page[3]] ?? "",
      bandLabel: index.bandLabels[page[3]] ?? "",
      codes: page[4] ? page[4].split(" ") : [],
      matchedCodes,
      snippet: page[5],
      seconds: page[6],
      poster: posterUrl(page),
      score,
    };
  }

  function search(query: string, { limit = 40 } = {}): SearchResult {
    const typed = query.slice(0, 100);
    const typing = !/\s$/.test(typed);
    let rest = ` ${fold(typed).replace(/[^a-z0-9.\s-]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim()} `;

    // ---- Grade words --------------------------------------------------
    const wanted = new Set<number>();
    const band = (id: string) => {
      const at = index.bandIds.indexOf(id);
      if (at >= 0) wanted.add(at);
    };
    rest = rest
      .replace(/ (?:kindergarten|kinder|grade k|k grade) /g, () => (band("K"), " "))
      .replace(
        / (?:(?:grade|gr|year) (\d{1,2})|(\d{1,2})(?:st|nd|rd|th)? (?:grade|grader|graders|gr))(?= )/g,
        (_, a: string, b: string) => (band(a ?? b), " "),
      )
      .replace(
        / (first|second|third|fourth|fifth|sixth|seventh|eighth) (?:grade|grader|graders)(?= )/g,
        (_, word: string) => (band(ordinals[word]!), " "),
      )
      .replace(/ (algebra|alg) (1|i|one|2|ii|two)(?= )/g, (_, __, n: string) => (
        band(/^(1|i|one)$/.test(n) ? "algebra-1" : "algebra-2"), " "))
      .replace(/ (?:precalculus|precalc|pre calculus)(?= )/g, () => (band("precalculus"), " "))
      .replace(/ (\d{1,2})(?:st|nd|rd|th)(?= )/g, (_, n: string) => (band(n), " "));

    // "video", "film": films first.
    let films = false;
    rest = rest.replace(/ (?:videos?|films?|movies?|watch)(?= )/g, () => ((films = true), " "));

    // ---- Codes ----------------------------------------------------------
    const codeHits = new Map<number, { score: number; codes: Set<string> }>();
    const hitCode = (key: string, exact: boolean) => {
      const keys = exact
        ? codeIndex.has(key)
          ? [key]
          : []
        : codeKeysSorted.filter((k) => k.startsWith(key) && k !== key);
      for (const k of keys)
        for (const page of codeIndex.get(k)!) {
          const hit = codeHits.get(page) ?? { score: 0, codes: new Set<string>() };
          const code = codeOf.get(`${page} ${k}`)!;
          // A page's codes lead with the standard it teaches; the rest it
          // supports. A code names its grade: a page in it comes first.
          const at = pages[page]![4].split(" ").indexOf(code);
          const grade = /^hs/.test(k) ? 9 : /^k/.test(k) ? 0 : Number(/^\d+/.exec(k)?.[0] ?? -1);
          const bandAt = pages[page]![3];
          const inGrade = grade === 9 ? bandAt >= 9 : bandAt === grade;
          hit.score = Math.max(
            hit.score,
            (exact ? 1 : 0.8) * (1 - 0.04 * Math.min(at, 5)) * (inGrade ? 1 : 0.9),
          );
          hit.codes.add(code);
          codeHits.set(page, hit);
        }
      return keys.length > 0;
    };
    // The whole query as one code ("CCSS 6.NS.1", "6 ns 1"), else each
    // word that looks like one.
    const whole = codeKey(rest);
    if (codeLike(whole) && rest.trim().split(" ").length <= 4 &&
        (hitCode(whole, true) || (typing && hitCode(whole, false))))
      rest = " ";
    else {
      const tokens = rest.trim().split(" ");
      rest = ` ${tokens
        .filter((token) => {
          const key = codeKey(token);
          // "6." and "6.n" are codes on their way.
          const dotted = /^[0-9k][^.]*\./.test(token) && key.length > 0;
          if ((!codeLike(key) && !dotted) || /^\d+(?:st|nd|rd|th)$/.test(key)) return true;
          return !(hitCode(key, true) || hitCode(key, false));
        })
        .join(" ")} `;
    }

    // ---- Phrases: synonyms and named ideas ------------------------------
    // A named idea's words are still searched one by one ("number line");
    // a saying is read as what it means ("keep change flip": its synonyms
    // in full, its own words not at all).
    const units: { entry: number; weight: number }[] = [];
    const expansions = new Set<string>();
    const sayings = new Set<string>();
    let unread = rest;
    for (const key of phraseKeys)
      if (unread.includes(` ${key} `)) {
        const meaning = (index.syn[key] ?? "").split(" ").filter(Boolean);
        for (const t of meaning) sayings.add(t);
        const entry = phraseAt.get(key) ?? termAt.get(key);
        if (entry !== undefined) units.push({ entry, weight: 1.5 });
        unread = unread.replace(` ${key} `, " ");
        if (meaning.length) rest = rest.replace(` ${key} `, " ");
      }

    // ---- Words ----------------------------------------------------------
    const tokens = words(rest).filter((w) => !stopwords.has(w));
    const own = tokens.map(term).filter((t): t is string => !!t);
    for (const t of own)
      for (const s of (index.syn[t] ?? "").split(" ").filter(Boolean))
        if (!own.includes(s)) expansions.add(s);
    const lexical = new Map<number, number>();
    const matchedBy = new Map<number, Set<number>>();
    const matchedTerms = new Set<string>();
    /** Each query word's readings (itself, completions, near spellings). */
    const readings = own.map(() => new Set<string>());
    const add = (t: number, weight: number, word: number) => {
      matchedTerms.add(terms[t]!);
      if (word >= 0) readings[word]!.add(terms[t]!);
      for (const [page, w] of postings(t)) {
        lexical.set(page, (lexical.get(page) ?? 0) + weight * w);
        if (word >= 0) {
          const set = matchedBy.get(page) ?? new Set<number>();
          set.add(word);
          matchedBy.set(page, set);
        }
      }
    };
    own.forEach((t, word) => {
      const last = typing && word === own.length - 1;
      const exact = termAt.get(t);
      if (exact !== undefined) {
        add(exact, 1, word);
        units.push({ entry: exact, weight: 1 });
      }
      if (last && t.length >= 2)
        for (const c of completions(t)) add(c, PREFIX, word);
      if (exact === undefined) {
        const near = fuzzy(t).sort(
          (a, b) =>
            distance(t, terms[a]!, 2) - distance(t, terms[b]!, 2) ||
            spread[b]! - spread[a]!,
        );
        // One letter off counts more than two.
        for (const c of near)
          add(c, distance(t, terms[c]!, 2) > 1 ? FUZZY / 2 : FUZZY, word);
        // Meaning (and synonyms) from the closest spelling, or the most
        // used completion of the word being typed.
        const best = near[0] ?? (last ? completions(t)[0] : undefined);
        if (best !== undefined) {
          units.push({ entry: best, weight: near.length ? 0.8 : 0.5 });
          if (near.length)
            for (const s of (index.syn[terms[best]!] ?? "").split(" ").filter(Boolean))
              if (!own.includes(s)) expansions.add(s);
        }
      }
    });
    for (const t of expansions) {
      const at = termAt.get(t);
      if (at !== undefined && !sayings.has(t)) add(at, SYNONYM, -1);
    }
    // A saying's meaning counts as words typed.
    const said = [...sayings];
    said.forEach((t) => {
      const at = termAt.get(t);
      if (at === undefined) return;
      own.push(t);
      readings.push(new Set());
      add(at, 1, own.length - 1);
    });

    // ---- Meaning ----------------------------------------------------------
    const meaning = new Map<number, number>();
    const totalWeight = units.reduce((sum, u) => sum + u.weight, 0);
    for (const { entry, weight } of units)
      for (const [page, sim] of nearOf(entry))
        meaning.set(page, (meaning.get(page) ?? 0) + (weight * sim) / totalWeight);
    const best = Math.max(0, ...meaning.values());
    const cut = Math.max(NEAR_FLOOR, best - NEAR_MARGIN);

    // ---- Together ---------------------------------------------------------
    const lexicalTop = Math.max(0, ...lexical.values());
    const phrase = stems(rest);
    // The words in a title, the last one by its start only while it is
    // still being typed ("pyth"), not once it is a word ("ratio" is not
    // "rational").
    const lastWord = own[own.length - 1];
    const partial = typing && !!lastWord && !termAt.has(lastWord);
    const end = partial ? "" : " ";
    const scores = new Map<number, number>();
    for (const [page, value] of lexical) {
      const matched = matchedBy.get(page)?.size ?? 0;
      let score =
        WORDS * (value / lexicalTop) * ((1 + matched) / (1 + Math.max(1, own.length)));
      if (phrase.length >= 4) {
        const title = titles[page]!;
        if (title.includes(` ${phrase}${end}`)) score *= 1.6;
        if (title.startsWith(` ${phrase}${end}`)) score *= 1.25;
      }
      // The words of the title: the more of the query it says, the better.
      if (own.length) {
        const said = readings.filter((set) =>
          [...set].some((t) => titleTerms[page]!.has(t)),
        ).length;
        score *= 1 + (0.5 * said) / own.length;
      }
      scores.set(page, score);
    }
    for (const [page, sim] of meaning) {
      if (sim < cut) continue;
      const near = best - cut < 1e-6 ? 1 : 0.25 + (0.75 * (sim - cut)) / (best - cut);
      scores.set(page, (scores.get(page) ?? 0) + MEANING * near);
    }
    for (const [page, hit] of codeHits)
      scores.set(page, (scores.get(page) ?? 0) + hit.score);
    for (const [page, share] of heard(typed, typing) ?? [])
      scores.set(page, (scores.get(page) ?? 0) + share);
    // A grade or "films" alone lists those pages, lessons first, in the
    // catalog's order.
    if ((wanted.size || films) && !scores.size && !own.length) {
      pages.forEach((page, i) => {
        if ((!wanted.size || wanted.has(page[3])) && (!films || page[0] === PAGE_FILM))
          scores.set(i, (page[0] === PAGE_FILM ? 0.5 : 1) - i / (pages.length * 4));
      });
      films = false;
    } else if (wanted.size)
      for (const [page, score] of scores)
        scores.set(page, score * (wanted.has(pages[page]![3]) ? IN_GRADE : OUT_OF_GRADE));

    // A lesson page holds its film: it leads, unless films were asked for.
    for (const [page, score] of scores)
      if (films)
        scores.set(page, score * (pages[page]![0] === PAGE_FILM ? 1.6 : 0.8));
      else if (pages[page]![0] === PAGE_FILM) scores.set(page, score * FILM);
    const ranked = [...scores]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const top = ranked[0]?.[1] ?? 0;
    return {
      pages: ranked
        .filter(([, score]) => score >= TAIL * top)
        .slice(0, limit)
        .map(([page, score]) =>
          found(page, Math.round(score * 1000) / 1000, [...(codeHits.get(page)?.codes ?? [])]),
        ),
      terms: [...matchedTerms],
      bands: [...wanted].map((i) => index.bandIds[i]!),
    };
  }

  return {
    search,
    /** Searches what the pages say, from now on. */
    hear(said: Narration) {
      if (said.length !== pages.length)
        throw new Error(`Narration of ${said.length} pages, expected ${pages.length}`);
      narration = said;
    },
    pageCount: pages.length,
    semantic: index.semantic,
  };
}

/** Character ranges of `text` whose words are among the matched terms. */
export function marks(text: string, matched: readonly string[]): [number, number][] {
  if (!matched.length) return [];
  const wanted = new Set(matched);
  const ranges: [number, number][] = [];
  const word = /[\p{L}\p{N}]+/gu;
  for (let match = word.exec(text); match; match = word.exec(text)) {
    const t = term(fold(match[0]));
    if (t && wanted.has(t)) ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}
