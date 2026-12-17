/*
 * The open library's search index (library/search/format.ts), built in
 * Node with the library (scripts/build-library.tsx), with no network.
 *
 * - The pages: every lesson page and watch page, as a result shows it.
 * - Words: an inverted index over each page's title, the names of its
 *   lessons and problem types, its lead and its text (a film's is its
 *   narration), scored by BM25 with field boosts at build time, so the
 *   browser only adds.
 * - Meaning: every word and phrase a search can be made of is embedded with
 *   the API's sentence-embedding model (search/embedder.ts) and compared
 *   with every page, here, once. A page's nearness is its nearest part's:
 *   the skill itself, one of its problem types or lessons, or a film's
 *   title and opening narration. Each entry keeps the few pages nearest to
 *   it, so a search for a word no page uses ("cookies", "pythagorus" read
 *   as "pythagoras") still finds the pages it means. The model never
 *   leaves the build.
 *
 * The films' page has an index of its own (`scope: "films"`): the watch
 * pages alone, each with every word of its narration, so a phrase said in a
 * film finds it.
 *
 * Without the model (a build on a machine that hasn't fetched it) the
 * index has words only and says so (`semantic: false`); the image build
 * always has it.
 */
import { filmPosterAddress, filmPosterUrl } from "../../content/film-posters";
import { glossary } from "../../glossary";
import { embeddingText, type SearchDoc } from "../../search/corpus";
import { sourceCorpus } from "../../search/source-corpus";
import { synonymKeys, synonyms } from "../../search/synonyms";
import { saidWords, term, words } from "../../search/text";
import { bands, bandLabel } from "../../web/features/pathways/model";
import { firstSentence, libraryPages, type LibraryPage } from "../catalog";
import {
  INDEX_VERSION,
  PAGE_FILM,
  PAGE_LESSON,
  type FindScope,
  type IndexPage,
  type LibrarySearchIndex,
  type Narration,
} from "./format";

/** Unit-length embeddings, one per text. */
export type Embed = (texts: readonly string[]) => Promise<Float32Array[]>;

/** A film picture's address around its film and its name
 * (content/film-posters.ts), which are all the index repeats. */
const POSTERS = filmPosterAddress("|", "|").split("|") as [string, string, string];
/** `<film>/<name>`, without the film when its slug is the same. */
function posterKey(id: string, slug: string) {
  const url = filmPosterUrl(id);
  if (!url) return "";
  const name = url.slice(filmPosterAddress(id, "").length - POSTERS[2].length, -POSTERS[2].length);
  return `${id === slug ? "" : id}/${name}`;
}

/** Field boosts: a title outweighs a lesson's name, which outweighs text. */
const BOOST = { title: 5, names: 2, lead: 1.5, body: 1 } as const;
type Field = keyof typeof BOOST;
const K1 = 1.2;
const B = 0.75;
/** A page keeps at most this many of its body's words (its best by
 * weight); its title's and names' words are always kept. */
const BODY_TERMS = 25;
/** A film in the films' own index keeps its whole narration's words. */
const FILM_TERMS = Infinity;
/** Nearness below this is no evidence for this model (search/blend.ts). */
export const NEAR_FLOOR = 0.35;
/** Pages further than this below an entry's nearest are another topic. */
const NEAR_MARGIN = 0.12;
/** The most pages an entry keeps. */
const NEAR_PAGES = 8;
/** A snippet's length at most, cut at a word. */
const SNIPPET_MAX = 110;

const plain = (text: string) =>
  text
    .replace(/\$([^$]*)\$/g, "$1")
    .replace(/\\[a-z]+\{([^}]*)\}/gi, "$1")
    .replace(/[{}\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function snippet(text: string) {
  const first = plain(firstSentence(plain(text)));
  if (first.length <= SNIPPET_MAX) return first;
  const cut = first.slice(0, SNIPPET_MAX - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,:;-]+$/, "")}…`;
}

/** A page's searchable text by field, and the corpus documents whose
 * meaning it carries (with how much of it: a skill's own document fully,
 * a lesson it shares with other skills a little less). */
type PageText = Record<Field, string> & {
  parts: { id: string; weight: number }[];
  /** A film's own text to embed. */
  own?: string;
};

function pageText(page: LibraryPage, docs: ReadonlyMap<string, SearchDoc>): PageText {
  if (page.kind === "skill") {
    const skillDoc = docs.get(`skill:${page.skillId}`);
    const types = page.templates
      .map((template) => docs.get(`type:${template.id}`))
      .filter((doc): doc is SearchDoc => !!doc);
    const lessons = page.lessons
      .map((lesson) => docs.get(`lesson:${lesson.id}`))
      .filter((doc): doc is SearchDoc => !!doc);
    return {
      title: page.heading,
      names: [...lessons, ...types].map((doc) => doc.title).join(". "),
      lead: page.skill.description,
      body: [
        skillDoc?.body ?? "",
        ...types.map((doc) => doc.snippet),
        ...lessons.map((doc) => doc.body),
      ].join(" "),
      parts: [
        ...(skillDoc ? [{ id: skillDoc.id, weight: 1 }] : []),
        ...types.map((doc) => ({ id: doc.id, weight: 0.97 })),
        ...lessons.map((doc) => ({
          id: doc.id,
          weight: doc.skill === page.skillId ? 0.95 : 0.88,
        })),
      ],
    };
  }
  const own = docs.get(`skill:${page.skillId}`);
  const narration = page.film.transcript ?? "";
  const opening = narration ? firstSentence(narration.replace(/\s+/g, " ")) : "";
  return {
    title: page.heading,
    names: page.skills.map((skill) => skill.title).join(". "),
    lead: page.description,
    body: [narration, own?.snippet ?? ""].join(" "),
    parts: own ? [{ id: own.id, weight: 0.9 }] : [],
    own: plain(`${page.film.title}. ${opening || page.description}`),
  };
}

function indexPage(page: LibraryPage): IndexPage {
  const band = bands.indexOf(page.band ?? "");
  if (page.kind === "skill")
    return [
      PAGE_LESSON,
      page.skillId!,
      page.heading,
      band,
      page.skill.alignments.map((a) => a.standardId).join(" "),
      snippet(page.skill.description),
      0,
    "",
    ];
  const codes = new Set<string>();
  for (const link of page.skills)
    for (const other of libraryPages())
      if (other.kind === "skill" && other.skillId === link.id)
        for (const a of other.skill.alignments) codes.add(a.standardId);
  return [
    PAGE_FILM,
    page.film.slug,
    page.heading,
    band,
    [...codes].join(" "),
    snippet(page.film.transcript ?? page.description),
    Math.round(page.film.durationSeconds),
    posterKey(page.film.id, page.film.slug),
  ];
}

const termsOf = (text: string) =>
  words(text)
    .map(term)
    .filter((t): t is string => !!t && !t.includes("."));

export type BuildStats = {
  pages: number;
  terms: number;
  postings: number;
  phrases: number;
  nearEntries: number;
  nearPairs: number;
};

export async function buildSearchIndex({
  embed,
  vectors,
  scope = "library",
}: {
  /** Every library page, or the films alone. */
  scope?: FindScope;
  /** The embedding model; without it the index has words only. */
  embed?: Embed;
  /** Corpus documents already embedded (`npm run build:search`), by id. */
  vectors?: ReadonlyMap<string, Float32Array>;
} = {}): Promise<{ index: LibrarySearchIndex; stats: BuildStats }> {
  const films = scope === "films";
  const pages = libraryPages().filter((page) => !films || page.kind === "film");
  const corpus = sourceCorpus();
  const docs = new Map(corpus.map((doc) => [doc.id, doc]));
  const texts = pages.map((page) => pageText(page, docs));

  // ---- Words: BM25 over boosted fields ---------------------------------
  const counts = texts.map((text) => {
    const tf = new Map<string, number>();
    const own = new Set<string>();
    for (const field of Object.keys(BOOST) as Field[])
      for (const t of termsOf(text[field])) {
        tf.set(t, (tf.get(t) ?? 0) + BOOST[field]);
        if (field === "title" || field === "names") own.add(t);
      }
    let length = 0;
    for (const value of tf.values()) length += value;
    return { tf, own, length };
  });
  const average =
    counts.reduce((sum, page) => sum + page.length, 0) / counts.length;
  const df = new Map<string, number>();
  for (const { tf } of counts)
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const n = pages.length;
  const idf = (t: string) => {
    const d = df.get(t)!;
    return Math.log(1 + (n - d + 0.5) / (d + 0.5));
  };
  const postings = new Map<string, [number, number][]>();
  counts.forEach(({ tf, own, length }, page) => {
    const weighed = [...tf].map(([t, f]) => {
      const norm = f + K1 * (1 - B + (B * length) / average);
      return [t, (idf(t) * f * (K1 + 1)) / norm] as const;
    });
    const body = weighed
      .filter(([t]) => !own.has(t))
      .sort((a, b) => b[1] - a[1])
      .slice(0, films ? FILM_TERMS : BODY_TERMS)
      .map(([t]) => t);
    const kept = new Set([...own, ...body]);
    for (const [t, weight] of weighed) {
      if (!kept.has(t)) continue;
      const list = postings.get(t) ?? [];
      list.push([page, Math.max(1, Math.round(weight * 8))]);
      postings.set(t, list);
    }
  });

  // ---- Phrases and synonyms --------------------------------------------
  const pageTerms = new Set(postings.keys());
  const syn: Record<string, string> = {};
  for (const key of synonymKeys) {
    const expansion = [...new Set(termsOf(synonyms[key]!))].filter((t) =>
      pageTerms.has(t),
    );
    // A one-word key as the index stores words ("shapes" as "shape").
    const name = key.includes(" ") ? key : (term(key) ?? key);
    if (expansion.length) syn[name] = expansion.join(" ");
  }
  // A one-word key no page uses is still a word to search by, spelled
  // right or within a typo ("pythagorus"): a term with no pages.
  for (const name of Object.keys(syn))
    if (!name.includes(" ") && !postings.has(name)) postings.set(name, []);
  const termList = [...postings.keys()].sort();
  const termSet = new Set(termList);
  const post = termList.map((t) => {
    let previous = 0;
    return postings.get(t)!.flatMap(([page, weight]) => {
      const delta = page - previous;
      previous = page;
      return [delta, weight];
    });
  });
  const phraseList = [
    ...new Set([
      ...synonymKeys.filter((key) => key.includes(" ")),
      ...glossary
        .flatMap((entry) => [entry.term, ...entry.forms])
        .map((name) => words(name).join(" "))
        .filter((name) => name.includes(" ") && name.length <= 40),
    ]),
  ].sort();

  // ---- Meaning -----------------------------------------------------------
  let near: number[][] = [];
  let nearEntries = 0;
  let nearPairs = 0;
  if (embed) {
    // Each term embedded as the word it most often is in the text.
    const surface = new Map<string, Map<string, number>>();
    for (const text of texts)
      for (const word of words(
        [text.title, text.names, text.lead, text.body].join(" "),
      )) {
        const t = term(word);
        if (!t || !termSet.has(t)) continue;
        const forms = surface.get(t) ?? new Map<string, number>();
        forms.set(word, (forms.get(word) ?? 0) + 1);
        surface.set(t, forms);
      }
    const wordOf = (t: string) =>
      [...(surface.get(t) ?? new Map([[t, 1]]))].sort((a, b) => b[1] - a[1])[0]![0];
    const synKey = new Map(
      synonymKeys
        .filter((key) => !key.includes(" "))
        .map((key) => [term(key) ?? key, key] as const),
    );
    // A word worth a meaning: letters, three or more of them.
    const meant = (t: string) => /^[a-z]{3,}$/.test(t);
    const entryTexts = [
      ...termList.map((t) => {
        if (!meant(t)) return "";
        const key = synKey.get(t);
        return key ? `${key}: ${synonyms[key]}` : wordOf(t);
      }),
      ...phraseList.map((p) => (synonyms[p] ? `${p}: ${synonyms[p]}` : p)),
    ];

    // Every part a page is made of, embedded once (reusing the API's
    // vectors where their text is unchanged).
    const partIds = [...new Set(texts.flatMap((text) => text.parts.map((p) => p.id)))];
    const partVectors = new Map<string, Float32Array>();
    const missing = partIds.filter((id) => {
      const known = vectors?.get(id);
      if (known) partVectors.set(id, known);
      return !known;
    });
    for (let start = 0; start < missing.length; start += 32) {
      const batch = missing.slice(start, start + 32);
      const embedded = await embed(batch.map((id) => embeddingText(docs.get(id)!)));
      batch.forEach((id, i) => partVectors.set(id, embedded[i]!));
    }
    const own = texts.map((text) => text.own);
    const ownVectors = new Map<number, Float32Array>();
    const ownIndexes = own.flatMap((text, i) => (text ? [i] : []));
    for (let start = 0; start < ownIndexes.length; start += 32) {
      const batch = ownIndexes.slice(start, start + 32);
      const embedded = await embed(batch.map((i) => own[i]!));
      batch.forEach((i, k) => ownVectors.set(i, embedded[k]!));
    }

    const dims = partVectors.values().next().value!.length;
    const dot = (a: Float32Array, b: Float32Array) => {
      let sum = 0;
      for (let d = 0; d < dims; d++) sum += a[d]! * b[d]!;
      return sum;
    };
    const pageParts = texts.map((text, i) => [
      ...text.parts.map((part) => ({ vector: partVectors.get(part.id)!, weight: part.weight })),
      ...(ownVectors.has(i) ? [{ vector: ownVectors.get(i)!, weight: 1 }] : []),
    ]);

    near = new Array(entryTexts.length);
    const order = entryTexts
      .map((text, i) => [text, i] as const)
      .filter(([text]) => text)
      .sort((a, b) => a[0].length - b[0].length);
    for (let start = 0; start < order.length; start += 64) {
      const batch = order.slice(start, start + 64);
      const embedded = await embed(batch.map(([text]) => text));
      batch.forEach(([, entry], k) => {
        const query = embedded[k]!;
        const scored = pageParts
          .map((parts, page) => ({
            page,
            sim: Math.max(0, ...parts.map((p) => p.weight * dot(query, p.vector))),
          }))
          .sort((a, b) => b.sim - a.sim);
        const best = scored[0]?.sim ?? 0;
        const cut = Math.max(NEAR_FLOOR, best - NEAR_MARGIN);
        const kept = scored.filter((s) => s.sim >= cut).slice(0, NEAR_PAGES);
        near[entry] = kept.flatMap((s) => [s.page, Math.round(s.sim * 100)]);
      });
    }
    for (let i = 0; i < near.length; i++) {
      near[i] ??= [];
      if (near[i]!.length) {
        nearEntries++;
        nearPairs += near[i]!.length / 2;
      }
    }
    // Trailing empty entries need not be written.
    while (near.length && !near[near.length - 1]!.length) near.pop();
  }

  const index: LibrarySearchIndex = {
    v: INDEX_VERSION,
    semantic: !!embed,
    bandIds: [...bands],
    bandLabels: bands.map(bandLabel),
    pages: pages.map(indexPage),
    posters: POSTERS,
    terms: termList.join(" "),
    post,
    phrases: phraseList.join("|"),
    near,
    syn,
  };
  return {
    index,
    stats: {
      pages: pages.length,
      terms: termList.length,
      postings: post.reduce((sum, list) => sum + list.length / 2, 0),
      phrases: phraseList.length,
      nearEntries,
      nearPairs,
    },
  };
}

/** The films' narration, in the order of their index's pages (format.ts). */
export const filmNarration = (): Narration =>
  libraryPages()
    .filter((page) => page.kind === "film")
    .map((page) => saidWords(page.film.transcript ?? ""));
