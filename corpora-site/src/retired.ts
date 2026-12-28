import { fromGamesScript } from "./from-games.js";
import { redirects } from "./navigation.js";

/** AMP's own site. Its comparisons, films, lessons and worksheets by grade are
 * published there; this site keeps one page about AMP and sends the rest on. */
export const ampSite = "https://amp.corpora.inc";

/** Where a page went, and what the page there is called. */
export type Moved = { to: string; label: string };

// Each comparison kept its name: /compare/amp-vs-<slug>/ is /versus/<slug>.
const versus: [slug: string, name: string][] = [
  ["ctcmath", "CTCMath"],
  ["ixl", "IXL"],
  ["math-academy", "Math Academy"],
  ["khan-academy", "Khan Academy"],
  ["aleks", "ALEKS"],
  ["dreambox-math", "DreamBox Math"],
  ["i-ready", "i-Ready Mathematics"],
  ["zearn", "Zearn"],
  ["st-math", "ST Math"],
  ["prodigy-math", "Prodigy Math"],
  ["splashlearn", "SplashLearn"],
  ["mathseeds", "Mathseeds"],
  ["doodlemath", "DoodleMath"],
  ["freckle-math", "Freckle Math"],
  ["mathia", "Carnegie MATHia"],
  ["teaching-textbooks", "Teaching Textbooks"],
  ["mr-d-math", "Mr. D Math"],
  ["math-u-see", "Math-U-See"],
  ["saxon", "Saxon Math"],
  ["singapore-math", "Singapore Math"],
  ["math-mammoth", "Math Mammoth"],
  ["rightstart", "RightStart Mathematics"],
  ["beast-academy", "Beast Academy"],
  ["aops", "Art of Problem Solving"],
  ["good-and-beautiful-math", "The Good and the Beautiful Math"],
  ["time4learning", "Time4Learning"],
  ["power-homeschool", "Acellus / Power Homeschool"],
  ["study-com", "Study.com"],
  ["kumon", "Kumon Math"],
  ["mathnasium", "Mathnasium"],
  ["russian-school-of-mathematics", "Russian School of Mathematics"],
];

// Each film kept its name: /videos/<slug>/ is /films/<slug>.
const films: [slug: string, title: string][] = [
  ["count-objects", "Count objects"],
  ["make-ten-remainder", "Split an addend to make ten"],
  ["array-add-rows-total", "Rows with the same number"],
  ["rectangle-area", "Rectangle area"],
  ["compare-unlike-fractions", "Compare unlike fractions"],
  ["fraction-addition", "Add fractions with different denominators"],
  ["triangle-area-base-height", "Triangle area"],
  ["two-step-word-problem", "Solve a two-step equation story"],
  ["line-slope", "Slope through two points"],
  ["quadratic-vertex", "Quadratic minimum"],
  ["fl-trapezoid-consequences", "Trapezoid midsegment, base angles and diagonals"],
  ["rational-two-denominators", "Solve a rational equation with two denominators and reject an excluded value"],
  ["complex-plane-forms", "Complex plane, modulus and polar form"],
];

// A written lesson went to the pathway of the skill it teaches.
const pathways: [lesson: string, skill: string, title: string][] = [
  ["counting", "count-to-20", "Counting objects to 20"],
  ["sort-and-count", "sort-and-count", "Sorting and counting"],
  ["addition", "addition-within-20", "Adding within 20"],
  ["open-number-line-to-120", "compare-two-digit", "Compare two-digit numbers"],
  ["addend-strategies-array-lesson", "arrays", "Rectangular arrays"],
  ["coin-name-and-cent-value", "money-values", "Coins and bills"],
  ["area", "rectangle-area", "Area of a rectangle"],
  ["area-tiling-distributive", "rectangle-area", "Area of a rectangle"],
  ["fractions-of-one-whole", "fraction-comparison", "Comparing fractions with benchmarks"],
  ["grade4-place-value", "large-place-value", "Place value of large whole numbers"],
  ["fraction-addition", "fraction-addition", "Adding and subtracting unlike fractions"],
  ["decimal-area-models", "decimal-arithmetic", "The four operations with decimals"],
  ["triangle-area-base-height", "triangle-area", "Area of triangles and other polygons"],
  ["prime-factorization-powers", "integer-powers", "Whole-number powers"],
  ["two-step-word-problem", "two-step-equations", "Solving two-step equations"],
  ["median-data", "signed-data-summaries", "Median and spread of signed data"],
  ["pythagorean-theorem", "pythagorean-theorem", "The Pythagorean theorem"],
  ["negative-integer-power", "exponent-laws", "Laws of exponents"],
  ["quadratics", "quadratic-minimum", "The minimum of an upward-opening quadratic"],
  ["exponential-time-scale", "exponential-models", "Building an exponential model"],
  ["trapezoid-consequences", "parallelogram-proofs", "Properties of parallelograms and trapezoids"],
  ["similar-solid-volume", "dilation-properties", "How a dilation changes a figure"],
  ["regents-rational-two-denominators", "rational-equations", "Solving rational equations"],
  ["degree-radian-conversion", "radians-unit-circle", "Radians and the unit circle"],
  ["complex-plane-forms", "complex-plane", "The complex plane"],
  ["parametric-to-rectangular", "parametric-models", "Motion described by a parameter"],
];

// A grade or course guide went to AMP's worksheets for the level it showed.
const worksheets: [guide: string, level: string, label: string][] = [
  ["/grades/kindergarten/", "kindergarten", "Kindergarten math worksheets"],
  ["/grades/1/", "1st-grade", "1st grade math worksheets"],
  ["/grades/2/", "2nd-grade", "2nd grade math worksheets"],
  ["/grades/3/", "3rd-grade", "3rd grade math worksheets"],
  ["/grades/4/", "4th-grade", "4th grade math worksheets"],
  ["/grades/5/", "5th-grade", "5th grade math worksheets"],
  ["/grades/6/", "6th-grade", "6th grade math worksheets"],
  ["/grades/7/", "7th-grade", "7th grade math worksheets"],
  ["/grades/8/", "8th-grade", "8th grade math worksheets"],
  ["/grades/9/", "algebra-1", "Algebra 1 worksheets"],
  ["/grades/10/", "geometry", "Geometry worksheets"],
  ["/grades/11/", "algebra-2", "Algebra 2 worksheets"],
  ["/grades/12/", "precalculus", "Precalculus worksheets"],
  ["/courses/pre-algebra/", "7th-grade", "7th grade math worksheets"],
  ["/courses/algebra-1/", "algebra-1", "Algebra 1 worksheets"],
  ["/courses/geometry/", "geometry", "Geometry worksheets"],
  ["/courses/algebra-2/", "algebra-2", "Algebra 2 worksheets"],
  ["/courses/precalculus/", "precalculus", "Precalculus worksheets"],
];

/** Pages this site no longer publishes, and where each one's reader goes: a
 * page here, or one on AMP's site. Many old addresses may share one new one.
 * Nothing that measures reads this (`analyticsPath` reads `redirects` only). */
export const retired: Readonly<Record<string, Moved>> = Object.fromEntries<Moved>([
  ["/compare/", { to: `${ampSite}/versus`, label: "AMP vs other math programs" }],
  ...versus.map(([slug, name]): [string, Moved] => [`/compare/amp-vs-${slug}/`, { to: `${ampSite}/versus/${slug}`, label: `AMP vs ${name}` }]),
  ...films.map(([slug, label]): [string, Moved] => [`/videos/${slug}/`, { to: `${ampSite}/films/${slug}`, label }]),
  ["/lessons/", { to: `${ampSite}/pathways`, label: "AMP Pathways" }],
  ...pathways.map(([lesson, skill, label]): [string, Moved] => [`/learn/${lesson}/`, { to: `${ampSite}/pathways/${skill}`, label }]),
  ["/grades/", { to: `${ampSite}/worksheets`, label: "Math worksheets by grade" }],
  ...worksheets.map(([guide, level, label]): [string, Moved] => [guide, { to: `${ampSite}/worksheets/${level}`, label }]),
  ["/resources/", { to: "/workbooks/", label: "Free printable math workbooks" }],
]);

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
