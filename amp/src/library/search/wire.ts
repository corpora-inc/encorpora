import { INDEX_VERSION, type IndexPage, type LibrarySearchIndex } from "./format";

// The two tables are ragged lists of (page, weight) pairs. Grouping like
// numbers together helps gzip. Small integers each use one code unit, with
// an offset to skip control characters and double quotes in the JSON file.
// A column that outgrows this representation stays numeric, so no value
// can wrap or be combined with another as a surrogate pair.
const OFFSET = 35;
type Column = string | number[];
type Table = [counts: Column, pages: Column, weights: Column];

// Keep the prose together so gzip can reuse phrases across pages. A poster
// key often repeats the page slug before a suffix like "--micro/...". Tag
// nonempty keys as relative (=) or literal (:) so every string round-trips.
function packPages(pages: IndexPage[]) {
  return {
    poster: pages.map((page) => {
      const slug = page[1];
      const key = page[7];
      if (!key) return "";
      return key.startsWith(slug) ? "=" + key.slice(slug.length) : ":" + key;
    }),
    seconds: pages.map((p) => p[6]),
    kind: pages.map((p) => p[0]),
    band: pages.map((p) => p[3]),
    codes: pages.map((p) => p[4]),
    slug: pages.map((p) => p[1]),
    title: pages.map((p) => p[2]),
    snippet: pages.map((p) => p[5]),
  };
}

type PageColumns = ReturnType<typeof packPages>;

function unpackPages(columns: PageColumns): IndexPage[] {
  if (Object.values(columns).some((c) => c.length !== columns.slug.length))
    throw new Error("Mismatched page columns");
  return columns.slug.map((slug, i) => {
    const key = columns.poster[i]!;
    if (key && !key.startsWith("=") && !key.startsWith(":"))
      throw new Error("Invalid poster key");
    return [
      columns.kind[i]!,
      slug,
      columns.title[i]!,
      columns.band[i]!,
      columns.codes[i]!,
      columns.snippet[i]!,
      columns.seconds[i]!,
      (key.startsWith("=") ? slug : "") + key.slice(1),
    ];
  });
}

type StoredIndex = Omit<LibrarySearchIndex, "pages" | "post" | "near"> & {
  pages: PageColumns;
  post: Table;
  near: Table;
};

function column(values: number[]): Column {
  if (values.some((n) => !Number.isSafeInteger(n) || n < 0))
    throw new Error("Invalid search index integer");
  if (values.some((n) => n + OFFSET >= 0xd800)) return values;
  return values.map((n) => String.fromCharCode(n + OFFSET)).join("");
}

function pack(rows: number[][]): Table {
  const counts = [],
    pages = [],
    weights = [];
  for (const row of rows) {
    counts.push(row.length / 2);
    for (let i = 0; i < row.length; i += 2) {
      pages.push(row[i]!);
      weights.push(row[i + 1]!);
    }
  }
  return [column(counts), column(pages), column(weights)];
}

export function serializeIndex(index: LibrarySearchIndex): string {
  const { post, near, ...catalog } = index;
  const stored: StoredIndex = {
    ...catalog,
    pages: packPages(index.pages),
    post: pack(post),
    near: pack(near),
  };
  return JSON.stringify(stored);
}

const at = (column: Column, i: number) =>
  typeof column === "string" ? column.charCodeAt(i) - OFFSET : column[i]!;

function unpack([counts, pages, weights]: Table): number[][] {
  const rows = [];
  let pos = 0;
  for (let i = 0; i < counts.length; i++) {
    const count = at(counts, i);
    if (!Number.isSafeInteger(count) || count < 0 || pos + count > pages.length)
      throw new Error("Invalid search row length");
    const row = [];
    for (let end = pos + count; pos < end; pos++)
      row.push(at(pages, pos), at(weights, pos));
    rows.push(row);
  }
  if (pos !== pages.length || pos !== weights.length)
    throw new Error("Mismatched search columns");
  return rows;
}

export function restoreIndex(stored: StoredIndex): LibrarySearchIndex {
  if (stored.v !== INDEX_VERSION)
    throw new Error("Unsupported search index version");
  return {
    ...stored,
    pages: unpackPages(stored.pages),
    post: unpack(stored.post),
    near: unpack(stored.near),
  };
}
