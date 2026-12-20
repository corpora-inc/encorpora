/*
 * The open library's search script (library/find.tsx draws the markup):
 * loaded by the library's script (web/library-entry.ts) only when a
 * visitor reaches for search (the header's "Search", "/", or the search
 * screen itself), with the index it searches. Everything happens here, in
 * the browser: no query reaches a server (library/search/format.ts).
 *
 * As each letter is typed the results are drawn in place: the field never
 * moves, and the results area keeps its size. Arrow keys move through the
 * results, Enter opens one (or, over a page, every result at `/find/<words>`),
 * Escape closes the search over a page and clears the search screen's
 * field. The films' page (`/films`) searches films alone, in an index that
 * holds every word of their narration, and shows what it finds as the
 * page's own cards, in the cards' place. On the search screen and the films'
 * page the address follows the words
 * (`history.replaceState`), so a refresh, Back, Forward and a shared link
 * show the same search.
 *
 * Measured (library/collect.ts): a search made, by how many results and
 * words it had (never the words themselves), and a result chosen.
 */
import type { record as recordEvent } from "../library/collect";
import { restoreIndex } from "../library/search/wire";
import { DATA } from "../library/contract";
import {
  createLibrarySearch,
  marks,
  type FoundPage,
  type LibrarySearch,
} from "../library/search/engine";
import {
  findPath,
  queryFromPath,
  type Narration,
} from "../library/search/format";

export type Place = "dialog" | "page" | "films";
type State = "empty" | "wait" | "results" | "none" | "error";

/** Results shown over a page, and on the search screen. */
const SHOWN: Record<Place, number> = { dialog: 8, page: 40, films: 48 };
/** A search counts once its words have rested this long. */
const SETTLED_MS = 1500;
/** The address follows the words once they rest this long. */
const ADDRESS_MS = 250;

let engine: Promise<LibrarySearch> | undefined;

/** The index, fetched once per page (an immutable file the browser caches). */
function load(url: string): Promise<LibrarySearch> {
  engine ??= fetch(url, { credentials: "same-origin" })
    .then((response) => {
      if (!response.ok) throw new Error(`index ${response.status}`);
      return response.json();
    })
    .then(restoreIndex)
    .then(createLibrarySearch)
    .catch((error: unknown) => {
      engine = undefined;
      throw error;
    });
  return engine;
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const SVG = "http://www.w3.org/2000/svg";
function icon(kind: FoundPage["kind"]) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute(
    "d",
    kind === "film"
      ? "M8 5.5v13l10.5-6.5z"
      : "M6 3.5h8.5L19 8v12.5H6zM14 3.5V8.5h5M9 12.5h7M9 16h7",
  );
  svg.append(path);
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Text with the query's words marked. */
function marked(text: string, terms: readonly string[]) {
  const out = document.createDocumentFragment();
  let at = 0;
  for (const [start, end] of marks(text, terms)) {
    out.append(text.slice(at, start), el("mark", "", text.slice(start, end)));
    at = end;
  }
  out.append(text.slice(at));
  return out;
}

/** The films' pictures shown so far: a film still found by the next letter
 * keeps its own, so it never blinks. */
const pictures = new Map<string, HTMLElement>();
function picture(url: string) {
  let box = pictures.get(url);
  if (!box) {
    box = el("span", "library-film-poster");
    const image = el("img", "");
    image.alt = "";
    image.width = 640;
    image.height = 360;
    image.decoding = "async";
    image.src = url;
    box.append(image);
    pictures.set(url, box);
  }
  return box;
}

export type Finder = { retry(): void; reset(): void };

export function mount({
  root,
  place,
  indexUrl,
  saidUrl,
  record,
}: {
  root: HTMLElement;
  place: Place;
  indexUrl: string;
  /** What the films say, on their page. */
  saidUrl?: string | null;
  record: typeof recordEvent;
}): Finder {
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const input = $<HTMLInputElement>("input");
  const list = $<HTMLUListElement>('[role="listbox"]');
  const status = $<HTMLElement>("[data-find-status]");
  const echo = $<HTMLElement>("[data-find-echo]");
  const all = root.querySelector<HTMLAnchorElement>("[data-find-all]");
  let shown: FoundPage[] = [];
  let active = -1;
  let ready: LibrarySearch | undefined;
  let failed = false;
  let lastCounted = "";
  let settle: ReturnType<typeof setTimeout> | undefined;
  let address: ReturnType<typeof setTimeout> | undefined;

  const scope = place === "films" ? "films" : "library";
  const resting = document.title;
  /** The films' cards, by slug, as results: each made once from the card on
   * the page, so a picture already loaded never loads or blinks again. */
  const cards = new Map<string, HTMLAnchorElement>();

  const setState = (state: State) => {
    root.setAttribute("data-find-state", state);
    input.setAttribute("aria-expanded", String(state === "results"));
  };

  /** A search made: once per words, when they rest or are acted on. */
  function count() {
    clearTimeout(settle);
    const query = input.value.trim();
    if (!ready || !query || query === lastCounted) return;
    lastCounted = query;
    record("library_search", {
      place,
      results: shown.length,
      words: Math.min(20, query.split(/\s+/).length),
    });
  }

  function select(index: number) {
    const options = list.querySelectorAll<HTMLElement>('[role="option"]');
    options[active]?.setAttribute("aria-selected", "false");
    active = index;
    const option = options[index];
    if (option) {
      option.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }

  /** A film found, as its card on the page, its words marked. */
  function card(page: FoundPage, terms: readonly string[]) {
    const slug = page.path.slice("/films/".length);
    let link = cards.get(slug);
    if (!link) {
      const own = root.querySelector<HTMLAnchorElement>(
        `.library-films-all [${DATA.filmCard}="${slug}"]`,
      );
      // An index from another build than the page's: the film, without its card.
      if (!own) return null;
      link = own.cloneNode(true) as HTMLAnchorElement;
      cards.set(slug, link);
    }
    for (const part of link.querySelectorAll(".library-film-name, .library-film-skill"))
      part.replaceChildren(marked(part.textContent!, terms));
    return link;
  }

  function row(page: FoundPage, i: number, terms: readonly string[]) {
    const item = el("li", "");
    item.setAttribute("role", "presentation");
    const found = place === "films" ? card(page, terms) : null;
    const link = found ?? el("a", "library-find-hit");
    link.href = page.path;
    link.id = `find-${place}-option-${i}`;
    link.tabIndex = -1;
    link.setAttribute("role", "option");
    link.setAttribute("aria-selected", "false");
    link.setAttribute("data-kind", page.kind);
    link.setAttribute("data-rank", String(i + 1));
    if (found) {
      item.append(link);
      return item;
    }
    const title = el("span", "library-find-title");
    title.append(marked(page.title, terms));
    const meta = el("span", "library-find-meta");
    const kind = el("span", "library-find-kind");
    kind.append(icon(page.kind), page.kind === "film" ? `Film ${clock(page.seconds)}` : "Lesson");
    meta.append(kind, el("span", "", page.bandLabel));
    // The codes the search named first, then the page's own.
    const codes = [
      ...page.matchedCodes,
      ...page.codes.filter((code) => !page.matchedCodes.includes(code)),
    ].slice(0, page.matchedCodes.length ? Math.max(2, page.matchedCodes.length) : 1);
    for (const code of codes)
      meta.append(
        page.matchedCodes.includes(code)
          ? el("mark", "library-find-code", code)
          : el("span", "library-find-code", code),
      );
    const snippet = el("span", "library-find-snippet");
    snippet.append(marked(page.snippet, terms));
    link.append(title, meta, snippet);
    if (page.poster) link.append(picture(page.poster));
    item.append(link);
    return item;
  }

  function draw() {
    const query = input.value.trim();
    clearTimeout(settle);
    if (all) all.href = findPath(query);
    if (place !== "dialog") {
      clearTimeout(address);
      document.title = query
        ? `${query} · ${place === "films" ? "Films" : "Search"} | AMP`
        : resting;
      address = setTimeout(() => {
        const path = findPath(query, scope);
        if (location.pathname !== path) history.replaceState(history.state, "", path);
      }, ADDRESS_MS);
      root.toggleAttribute("data-find-typed", !!input.value);
    }
    if (!query) {
      shown = [];
      list.replaceChildren();
      select(-1);
      status.textContent = "";
      setState("empty");
      return;
    }
    if (!ready) {
      setState(failed ? "error" : "wait");
      return;
    }
    const result = ready.search(input.value, { limit: SHOWN[place] });
    shown = result.pages;
    list.replaceChildren(...shown.map((page, i) => row(page, i, result.terms)));
    // Typing far down the films' page: the results start under the field.
    if (place === "films" && root.getBoundingClientRect().top < 0)
      root.scrollIntoView({ block: "start" });
    active = -1;
    input.removeAttribute("aria-activedescendant");
    echo.textContent = query;
    status.textContent = shown.length
      ? `${shown.length}${shown.length === SHOWN[place] ? " or more" : ""} results`
      : "No results";
    setState(shown.length ? "results" : "none");
    settle = setTimeout(count, SETTLED_MS);
  }

  function open(link: HTMLAnchorElement) {
    count();
    record("library_search_pick", {
      place,
      rank: Number(link.getAttribute("data-rank")),
      ...(link.getAttribute("data-kind") === "film"
        ? { film: link.pathname.slice("/films/".length) }
        : { skill: link.pathname.slice("/pathways/".length) }),
    });
  }

  input.addEventListener("input", draw);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const options = list.querySelectorAll<HTMLAnchorElement>('[role="option"]');
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!options.length) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      select(
        active < 0
          ? step > 0
            ? 0
            : options.length - 1
          : (active + step + options.length) % options.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const chosen = options[active];
      if (chosen) {
        open(chosen);
        location.assign(chosen.href);
      } else if (place === "dialog" && input.value.trim()) {
        count();
        location.assign(findPath(input.value));
      } else {
        // The search screen already shows every result: put the keyboard
        // away so they can be read.
        count();
        if (matchMedia("(pointer: coarse)").matches) input.blur();
      }
    } else if (event.key === "Escape" && place !== "dialog" && input.value) {
      event.preventDefault();
      input.value = "";
      draw();
    }
  });
  // A result opened by a press: counted, then the link does the rest.
  list.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('[role="option"]');
    if (link) open(link);
  });
  all?.addEventListener("click", count);
  root.addEventListener("click", (event) => {
    const target = event.target as Element;
    const starter = target.closest<HTMLAnchorElement>("[data-find-starter]");
    if (starter) {
      event.preventDefault();
      input.value = starter.getAttribute("data-find-starter")!;
      input.focus();
      draw();
    } else if (target.closest("[data-find-clear]")) {
      input.value = "";
      input.focus();
      draw();
    }
  });
  addEventListener("pagehide", count);

  if (place !== "dialog") {
    const fromAddress = () => {
      input.value = queryFromPath(location.pathname);
      draw();
    };
    addEventListener("popstate", fromAddress);
    // Words typed while this script loaded stay: the address has none yet.
    if (!input.value) fromAddress();
  }

  /** The films' narration, after their index: results show before it, and a
   * phrase being searched is read again with it unless one is chosen. */
  function listen(search: LibrarySearch, url: string) {
    fetch(url, { credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error(`narration ${response.status}`);
        return response.json() as Promise<Narration>;
      })
      .then((said) => {
        search.hear(said);
        if (active < 0 && input.value.trim().includes(" ")) draw();
      })
      .catch((error: unknown) =>
        console.error("AMP library: the films’ narration didn’t load", error),
      );
  }

  function start() {
    failed = false;
    if (input.value.trim()) setState("wait");
    load(indexUrl).then(
      (search) => {
        ready = search;
        draw();
        if (saidUrl) listen(search, saidUrl);
      },
      (error: unknown) => {
        failed = true;
        console.error("AMP library: the search index didn’t load", error);
        draw();
        if (!input.value.trim() && place !== "films") setState("error");
      },
    );
  }
  start();
  draw();

  return {
    retry: start,
    /** Empty again, as the search over a page opens. */
    reset() {
      count();
      input.value = "";
      draw();
    },
  };
}
