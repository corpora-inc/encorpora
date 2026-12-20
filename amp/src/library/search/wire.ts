import { INDEX_VERSION, type LibrarySearchIndex } from "./format";

// The two tables are ragged lists of (page, weight) pairs. Grouping like
// numbers together helps gzip. Small integers each use one code unit, with
// an offset to skip control characters and double quotes in the JSON file.
// A column that outgrows this representation stays numeric, so no value
// can wrap or be combined with another as a surrogate pair.
const OFFSET = 35;
type Column = string | number[];
type Table = [counts: Column, pages: Column, weights: Column];
type StoredIndex = Omit<LibrarySearchIndex, "post" | "near"> & {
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
  const stored: StoredIndex = {
    ...index,
    post: pack(index.post),
    near: pack(index.near),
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
  return { ...stored, post: unpack(stored.post), near: unpack(stored.near) };
}
