import { MAP_PATH } from "./catalog";
import { DATA } from "./contract";
import { FIND_PATH, QUERY_MAX, findPath } from "./search/format";

/*
 * The library's search (library/search/): the field and its results, as
 * markup the search script (web/library-search.ts) fills. Two places hold
 * it: a dialog over every library page, opened by the header's "Search"
 * (a link to `/find` without JavaScript), and the search screen, `/find`
 * and `/find/<words>` (one document for every search; search/format.ts
 * `findPath`). Every state is drawn here and only shown by
 * `data-find-state`, so a state changing moves nothing: the field stays
 * where it is, and the results area keeps its size.
 */

/** Searches to start from: a topic, a saying, a standard, a grade. */
export const STARTERS = [
  "Dividing fractions",
  "Slope",
  "Pythagorean theorem",
  "6.NS.A.1",
  "Telling time",
  "7th grade ratios",
] as const;

export type FinderPlace = "dialog" | "page";

export function SearchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21" />
    </svg>
  );
}

/** The field, its results and every state between. */
export function Finder({ place }: { place: FinderPlace }) {
  const id = (name: string) => `find-${place}-${name}`;
  return (
    <div
      className={`library-finder library-finder--${place}`}
      {...{ [DATA.finder]: place, "data-find-state": "empty" }}
    >
      <div className="library-find-field" role="search">
        <SearchIcon className="library-find-glass" />
        <input
          id={id("input")}
          className="library-find-input"
          type="text"
          inputMode="search"
          role="combobox"
          aria-label="Search lessons and films"
          aria-expanded="false"
          aria-controls={id("results")}
          aria-autocomplete="list"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={QUERY_MAX}
          placeholder="Topic, skill or standard"
          {...(place === "page" ? { autoFocus: true } : {})}
        />
        {place === "dialog" ? (
          <button type="button" className="library-find-close" data-find-close="">
            <span className="library-visually-hidden">Close search</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        ) : (
          <button type="button" className="library-find-clear" data-find-clear="">
            <span className="library-visually-hidden">Clear</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 7l10 10M17 7 7 17" />
            </svg>
          </button>
        )}
      </div>
      <div className="library-find-body">
        <ul
          id={id("results")}
          className="library-find-results"
          role="listbox"
          aria-label="Results"
        />
        <div className="library-find-none">
          <p>
            Nothing matches <q data-find-echo="" />.
          </p>
          <p>
            <a href={MAP_PATH}>Browse every skill on the map</a>
          </p>
        </div>
        <div className="library-find-start">
          <p className="library-find-label">Try</p>
          <ul className="library-find-starters">
            {STARTERS.map((words) => (
              <li key={words}>
                <a href={findPath(words)} data-find-starter={words}>
                  {words}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="library-find-wait" aria-hidden="true">
          <svg viewBox="0 0 44 28" className="library-find-wave">
            <path d="M1 14C5 1 9 1 13 14S21 27 25 14S33 1 37 14S45 27 49 14S57 1 61 14S69 27 73 14" />
          </svg>
        </div>
        <div className="library-find-error" role="alert">
          <p>Search didn’t load. Check the connection, then try again.</p>
          <button type="button" className="library-button library-button--quiet" data-find-retry="">
            Try again
          </button>
        </div>
      </div>
      {place === "dialog" && (
        <a className="library-find-all" href={FIND_PATH} data-find-all="">
          See all results
        </a>
      )}
      <p className="library-visually-hidden" aria-live="polite" data-find-status="" />
    </div>
  );
}

/** The search over a page: a modal dialog the library script opens. */
export function FinderDialog() {
  return (
    <dialog className="library-find-dialog" aria-label="Search">
      <Finder place="dialog" />
    </dialog>
  );
}
