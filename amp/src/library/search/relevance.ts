/*
 * The open library search's own cases: what a teacher, a parent or a
 * student types to reach a lesson page or a film, each with the pages a
 * good search shows first. Written from the catalog (library/catalog.ts),
 * not from any engine's output. `top` is how far down the first expected
 * page may be (1: it leads).
 *
 * The fixed relevance set the API's search is measured on
 * (search/relevance-set.ts) is scored too, by the pages its documents are
 * on (scripts/library-search-relevance.ts).
 */
export type LibraryCase = {
  query: string;
  expect: readonly string[];
  top: number;
  /** Found by meaning only: needs the index built with the model. */
  semantic?: true;
};

export const libraryCases: readonly LibraryCase[] = [
  // Standards codes, typed every common way.
  { query: "6.NS.A.1", expect: ["/pathways/fraction-division"], top: 1 },
  { query: "6.ns.a.1", expect: ["/pathways/fraction-division"], top: 1 },
  { query: "6ns1", expect: ["/pathways/fraction-division"], top: 1 },
  { query: "6.NS.1", expect: ["/pathways/fraction-division"], top: 1 },
  { query: "CCSS 6.NS.1", expect: ["/pathways/fraction-division"], top: 1 },
  { query: "ccss.math.content.6.ns.a.1", expect: ["/pathways/fraction-division"], top: 1 },
  { query: "3.NF.A.1", expect: ["/pathways/unit-fractions", "/pathways/fraction-model"], top: 1 },
  { query: "HSA.REI.B.4", expect: ["/pathways/quadratic-equations", "/pathways/complete-square", "/pathways/quadratic-formula"], top: 1 },
  { query: "A-REI.4", expect: ["/pathways/quadratic-equations", "/pathways/complete-square", "/pathways/quadratic-formula"], top: 1 },
  { query: "8.G.B.7", expect: ["/pathways/pythagorean-theorem"], top: 1 },
  // A code while it is typed: its domain's pages.
  { query: "7.rp", expect: ["/pathways/rational-unit-rates", "/pathways/proportional-relationships", "/pathways/percent-change"], top: 3 },
  // Topics.
  { query: "dividing fractions", expect: ["/pathways/fraction-division", "/films/divide-fractions"], top: 1 },
  { query: "divide fractions", expect: ["/pathways/fraction-division", "/films/divide-fractions"], top: 1 },
  { query: "keep change flip", expect: ["/pathways/fraction-division", "/films/divide-fractions"], top: 3 },
  { query: "slope", expect: ["/pathways/slope", "/films/line-slope", "/films/graphed-line-slope"], top: 1 },
  { query: "area of a circle", expect: ["/pathways/circle-measurement", "/films/circle-estimate-blanks"], top: 1 },
  { query: "quadratic formula", expect: ["/pathways/quadratic-formula", "/films/quadratic-formula-positive"], top: 1 },
  { query: "times tables", expect: ["/pathways/multiplication-facts"], top: 3 },
  { query: "telling time", expect: ["/pathways/clock-half-hours", "/pathways/clock-five-minutes", "/pathways/clock-minutes"], top: 1 },
  { query: "mean and median", expect: ["/pathways/mean-median", "/pathways/statistics-mean"], top: 1 },
  // Typos.
  { query: "pythagorus", expect: ["/pathways/pythagorean-theorem", "/films/right-triangle"], top: 1 },
  { query: "pythagorean therom", expect: ["/pathways/pythagorean-theorem", "/films/right-triangle"], top: 1 },
  { query: "fractons", expect: ["/pathways/fraction-model", "/pathways/unit-fractions", "/pathways/fractions-number-line", "/pathways/equivalent-fractions", "/pathways/compare-fractions", "/pathways/fraction-addition", "/pathways/fraction-multiplication", "/pathways/fraction-division"], top: 3 },
  { query: "dividng fractions", expect: ["/pathways/fraction-division", "/films/divide-fractions"], top: 1 },
  { query: "probablity", expect: ["/pathways/probability", "/pathways/compound-probability"], top: 3 },
  { query: "quadradic equations", expect: ["/pathways/quadratic-equations"], top: 3 },
  // Plurals, either way.
  { query: "ratio", expect: ["/pathways/ratios", "/pathways/ratio-tables"], top: 3 },
  { query: "ratios", expect: ["/pathways/ratios", "/pathways/ratio-tables"], top: 3 },
  { query: "triangles", expect: ["/pathways/similarity-theorems", "/pathways/special-right-triangles", "/pathways/triangle-area", "/pathways/triangle-angle-theorems", "/pathways/triangle-construction", "/pathways/congruence-criteria", "/pathways/triangle-proofs"], top: 3 },
  // Grade words.
  { query: "7th grade ratios", expect: ["/pathways/rational-unit-rates", "/pathways/proportional-relationships", "/pathways/percent-change"], top: 1 },
  { query: "grade 6 ratios", expect: ["/pathways/ratios", "/pathways/ratio-tables"], top: 1 },
  { query: "kindergarten counting", expect: ["/pathways/count-to-20", "/pathways/count-to-100", "/pathways/sort-and-count"], top: 1 },
  { query: "algebra 1 quadratics", expect: ["/pathways/quadratic-equations", "/pathways/factor-quadratics", "/pathways/quadratic-formula", "/pathways/quadratic-graphs", "/pathways/complete-square"], top: 1 },
  // A film asked for.
  { query: "pythagorean theorem video", expect: ["/films/right-triangle", "/films/pythagorean-converse"], top: 1 },
  // Everyday words the catalog doesn't use.
  { query: "sharing cookies equally", expect: ["/pathways/division-meaning", "/pathways/unit-fractions", "/pathways/partition-area"], top: 5, semantic: true },
  { query: "chance of rolling a six", expect: ["/pathways/probability", "/pathways/compound-probability"], top: 5, semantic: true },
];
