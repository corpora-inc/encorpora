/** Numeric lesson references in 2027 state guides. Each row lists the
 * additional numbers witnessed in modules 1–6, including holes. Grade 1
 * appears as prerequisite work in a grade 2 guide. No topic letters,
 * publisher exercises, standard crosswalks or lesson titles are imported.
 */
const references: [grade: number, source: string, modules: string[]][] = [
  [
    1,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Oklahoma/EM2_2027_OK_G2_Alignment_Guide.pdf",
    ["", "", "", "", "", "6-9"],
  ],
  [
    2,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Oklahoma/EM2_2027_OK_G2_Alignment_Guide.pdf",
    [
      "5-8,12-14,20-28,30-38",
      "1-27",
      "1-13",
      "1-5,7-11,14-24",
      "1-3,8-10",
      "1-17",
    ],
  ],
  [
    2,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Alabama/EM2_2027_AL_G2_Alignment_Guide.pdf",
    ["1-4,11,15-19,29", "", "14-18", "6,12-13", "4-7,11-16", "18"],
  ],
  [
    3,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Indiana/EM2_2027_IN_G3_Alignment_Guide.pdf",
    ["1-23", "1-24", "1-18,21,23-25", "1-19", "1-27", "1-26"],
  ],
  [
    3,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Kentucky/EM2_2027_KY_G3_Alignment_Guide.pdf",
    ["", "25", "19,22", "", "", ""],
  ],
  [
    4,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/New_Jersey/EM2_2027_NJ_G4_Alignment_Guide.pdf",
    ["1-24", "1-26", "1-24", "1-34", "1-14", "1-20"],
  ],
  [
    5,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Kentucky/EM2_2027_KY_G5_Alignment_Guide.pdf",
    ["1-21", "1-14,17", "1-22", "1-30", "1-28", "1-9,11-18,20"],
  ],
  [
    6,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Alabama/EM2_2027_AL_G6_Alignment_Guide.pdf",
    ["1-26", "1-15,17-19,21-24", "1-17", "1-25", "1-19", "1-22"],
  ],
  [
    7,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/North_Carolina/EM2_2027_NC_G7_Alignment_Guide.pdf",
    ["1-20", "2-6,8-26", "1-13,16-23", "1-18,20-21,24-26", "1-23", "1-19"],
  ],
  [
    8,
    "https://greatminds.org/hubfs/Alignment_Studies/EM2/2027/Michigan/EM2_2027_MI_G8_Alignment_Guide.pdf",
    ["1-24", "1-22", "1-17", "1-27", "1-14", "1-25"],
  ],
];

/** AMP practice suggestions, grouped by part of a module. Each entry gives
 * an inclusive upper bound and one skill to review. These boundaries are
 * independent of publisher topics. They never establish that a
 * lesson exists. A lesson-specific observation takes precedence. */
const suggestions: Record<number, string[]> = {
  1: ["", "", "", "", "", "9 composite-shapes"],
  2: [
    "4 picture-bar-graphs,8 addition-facts,14 subtraction-within-100,20 two-step-stories,24 addition-within-100,32 hundreds-place-value,38 compare-three-digit",
    "7 addition-within-100,12 subtraction-within-100,16 two-step-stories,22 hundreds-place-value,27 mental-tens-hundreds",
    "7 polygon-properties,13 thirds-and-partitions,18 clock-five-minutes",
    "5 hundreds-place-value,18 regroup-hundreds,24 two-step-stories",
    "6 ruler-measurement,10 number-line-arithmetic,13 ruler-measurement,16 line-plots",
    "11 arrays,14 skip-counting,18 odd-and-even",
  ],
  3: [
    "5 multiplication-meaning,10 division-meaning,15 multiplication-facts,19 multiplication-division-equality,23 operation-properties",
    "5 mass-volume,10 round-whole-numbers,21 add-subtract-thousands,25 multi-operation-stories",
    "6 multiplication-facts,11 operation-properties,18 multiplication-division-equality,23 multiply-tens,25 arithmetic-patterns",
    "5 area-by-counting-squares,13 rectangle-area,19 partition-area",
    "5 unit-fractions,11 fraction-model,18 fractions-number-line,23 equivalent-fractions,27 compare-fractions",
    "6 elapsed-time,11 quadrilateral-categories,19 perimeter,26 multi-operation-stories",
  ],
  4: [
    "8 large-place-value,13 round-whole-numbers,20 whole-add-subtract,24 unit-conversion",
    "3 multiplicative-comparison,11 whole-multiplication,17 whole-division,22 area-perimeter-models,26 multistep-whole-stories",
    "4 whole-multiplication,7 factors-multiples,16 whole-multiplication,24 whole-division",
    "6 like-fraction-addition,12 fraction-equivalence,17 fraction-comparison,23 like-fraction-addition,28 mixed-numbers,34 fraction-times-whole",
    "7 decimal-fractions,11 compare-decimals,14 decimal-money-operations",
    "5 lines-symmetry,17 angle-measure,20 lines-symmetry",
  ],
  5: [
    "8 multidigit-products,16 multidigit-quotients,21 numerical-expressions",
    "4 fraction-as-division,14 fraction-addition,17 fraction-plot-computation",
    "12 fraction-multiplication,22 unit-fraction-division",
    "5 powers-of-ten,10 decimal-place-value,26 decimal-arithmetic,30 measurement-conversions",
    "3 angle-measure,7 shape-hierarchy,15 fraction-multiplication,20 volume-cubes,28 prism-volume",
    "12 coordinate-first-quadrant,20 related-patterns",
  ],
  6: [
    "4 ratios,11 ratio-tables,20 unit-rates,26 percentages",
    "8 fraction-division,13 integer-division,24 decimal-algorithms",
    "6 signed-numbers,10 absolute-value,17 coordinate-four-quadrants",
    "4 integer-powers,11 variable-expressions,16 expression-properties,20 one-step-equations,22 simple-inequalities,25 dependent-variables",
    "4 triangle-area,8 coordinate-polygons,14 surface-area,19 fractional-prism-volume",
    "4 statistical-questions,9 distribution-plots,15 mean-median,22 variability",
  ],
  7: [
    "5 rational-unit-rates,14 proportional-relationships,20 scale-drawings",
    "10 signed-addition,19 signed-multiplication,26 rational-stories",
    "5 linear-expressions,10 angle-relationships,16 two-step-equations,23 linear-inequalities",
    "7 circle-measurement,12 triangle-construction,18 composite-measurement,22 solid-cross-sections,26 composite-measurement",
    "5 percentages,16 percent-change,23 financial-literacy-middle",
    "6 probability,11 compound-probability,15 sampling,19 compare-distributions",
  ],
  8: [
    "7 exponent-laws,13 scientific-notation,16 approximate-roots,20 pythagorean-theorem,24 irrational-numbers",
    "7 rigid-motions,13 rigid-motion-properties,22 triangle-angle-theorems",
    "17 dilations-similarity",
    "9 linear-equations,13 linear-models,21 slope,27 linear-models",
    "14 linear-systems",
    "4 function-notation,8 compare-functions,11 qualitative-graphs,15 scatterplots,18 two-way-tables,25 curved-solid-volume",
  ],
};

/** A narrower component supported by a specific lesson reference in the
 * grade guide. The note gives the teacher a prompt for AMP practice. */
export const lessonComponents: Partial<
  Record<string, [skill: string, note: string, family?: string]>
> = {
  "2-1-12": [
    "subtraction-within-100",
    "Use the difference to compare two lengths.",
  ],
  "2-4-12": [
    "regroup-hundreds",
    "Show which larger unit you traded before subtracting.",
  ],
  "2-6-15": [
    "odd-and-even",
    "Make pairs and check whether one object is left over.",
  ],
  "4-3-2": [
    "whole-multiplication",
    "Use place value to explain the zeros in a product.",
  ],
  "4-3-24": [
    "multistep-whole-stories",
    "Estimate first and check whether the answer makes sense.",
  ],
  "4-4-7": [
    "fraction-equivalence",
    "Show why using smaller pieces preserves the total.",
  ],
  "5-2-3": [
    "fraction-as-division",
    "Connect the quotient to equal shares in a drawing.",
  ],
  "5-5-15": [
    "fraction-multiplication",
    "Practice the product separately from the steps in the story.",
  ],
  "6-2-15": [
    "decimal-algorithms",
    "Estimate the product before placing the decimal point.",
    "multidigit-decimal-product",
  ],
  "8-1-3": [
    "scientific-notation",
    "Explain which power of ten gives the right magnitude.",
  ],
  "8-2-1": [
    "rigid-motions",
    "Track a point and its image under the same motion.",
  ],
  "8-4-26": [
    "linear-equations",
    "Define the variable before solving the equation.",
  ],
};

export function* numberedLessons(grade: number) {
  for (const [g, source, modules] of references) {
    if (g !== grade) continue;
    for (const [index, ranges] of modules.entries()) {
      if (!ranges) continue;
      const bands = suggestions[g][index].split(",").map((band) => {
        const [end, skillId] = band.split(" ");
        return { end: Number(end), skillId };
      });
      for (const range of ranges.split(",")) {
        const [first, last = first] = range.split("-").map(Number);
        if (!(first > 0 && first <= last))
          throw new Error("Invalid lesson range " + range);
        for (let lesson = first; lesson <= last; lesson++) {
          const target = bands.find((b) => lesson <= b.end);
          if (!target)
            throw new Error(
              "Missing practice range " + [g, index + 1, lesson].join("-"),
            );
          yield { unit: index + 1, lesson, source, skillId: target.skillId };
        }
      }
    }
  }
}
