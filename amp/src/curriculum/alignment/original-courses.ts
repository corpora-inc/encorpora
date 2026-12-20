import type { MappedCourse, MappedNode } from "./contracts.js";
import { skillTitle } from "../catalog.js";

/** Authoring shorthand: each module lists inclusive last lesson and a
 * candidate AMP skill for that run. Independent reference counts below
 * prevent dropped or duplicated lessons. No lesson content is imported. */
const scopes: Record<string, readonly string[]> = {
  gk: [
    "5 sort-and-count,12 count-to-20,14 write-numerals,24 count-to-20,28 number-bonds,32 write-numerals,36 compare-numerals,37 sort-and-count",
    "8 name-shapes,10 sort-and-count",
    "15 compare-attributes,22 compare-small-groups,28 compare-numerals,32 compare-attributes",
    "12 number-bonds,16 represent-join-separate,20 addition-within-10,24 subtraction-within-10,28 number-bonds,32 addition-within-10,36 subtraction-within-10,40 facts-within-5,41 represent-join-separate",
    "5 count-to-20,13 teen-place-value,19 count-to-100,24 teen-place-value",
    "3 build-and-draw-shapes,8 compose-shapes",
  ],
  g1: [
    "4 number-bonds,13 addition-stories,16 turn-around-facts,21 addition-within-20,25 missing-addend,28 addition-stories,32 number-bonds,39 subtraction-within-20",
    "3 three-addends,11 make-ten,20 subtraction-within-20,24 addition-stories,29 tens-and-ones",
    "3 compare-attributes,9 measure-equal-units,13 categorical-data",
    "4 tens-and-ones,6 ten-more-less,10 compare-two-digit,20 add-two-digit,23 addition-stories,29 add-two-digit",
    "3 shape-attributes,6 composite-shapes,10 halves-and-quarters,13 clock-half-hours",
    "2 addition-stories,5 ten-more-less,9 tens-and-ones,19 add-two-digit,24 money-values,27 addition-stories,30 addition-within-20",
  ],
  g2: [
    "2 number-bonds,5 addition-within-100,8 subtraction-within-100",
    "6 ruler-measurement,10 number-line-arithmetic",
    "8 hundreds-place-value,10 money-values,15 hundreds-place-value,18 compare-three-digit,21 skip-counting",
    "5 mental-tens-hundreds,10 addition-within-100,16 subtraction-within-100,22 addition-within-100,28 subtraction-within-100,31 two-step-stories",
    "4 mental-tens-hundreds,14 regroup-hundreds,18 add-subtract-thousands,20 explain-strategies",
    "10 arrays,15 area-by-counting-squares,20 odd-and-even",
    "5 picture-bar-graphs,13 money-values,19 ruler-measurement,23 number-line-arithmetic,26 line-plots",
    "5 polygon-properties,8 halves-and-quarters,12 thirds-and-partitions,16 clock-five-minutes",
  ],
  g3: [
    "3 multiplication-meaning,6 division-meaning,9 multiplication-facts,13 division-facts,16 operation-properties,20 multiplication-division-equality,21 multi-operation-stories",
    "5 elapsed-time,11 mass-volume,14 round-whole-numbers,21 add-subtract-thousands",
    "3 operation-properties,7 multiplication-facts,11 operation-properties,15 division-facts,17 arithmetic-patterns,20 multiply-tens,21 multi-operation-stories",
    "4 area-by-counting-squares,14 rectangle-area,16 partition-area",
    "4 thirds-and-partitions,9 unit-fractions,13 fraction-model,19 fractions-number-line,27 equivalent-fractions,30 compare-fractions",
    "4 scaled-graphs,9 fraction-line-plots",
    "3 multi-operation-stories,9 quadrilateral-categories,17 perimeter,22 area-perimeter-models,28 perimeter,34 multi-operation-stories",
  ],
  g6: [
    "8 ratios,15 ratio-tables,23 unit-rates,29 percentages",
    "8 fraction-division,11 decimal-algorithms,14 integer-division,19 gcf-lcm",
    "9 signed-numbers,13 absolute-value,19 coordinate-four-quadrants",
    "4 operation-properties,6 integer-powers,15 variable-expressions,20 expression-properties,22 variable-expressions,29 one-step-equations,31 dependent-variables,34 simple-inequalities",
    "6 triangle-area,10 coordinate-polygons,14 fractional-prism-volume,19 surface-area",
    "2 statistical-questions,5 distribution-plots,8 statistics-mean,10 variability,12 mean-median,16 distribution-plots,22 describe-distributions",
  ],
  g7: [
    "10 proportional-relationships,15 rational-unit-rates,22 scale-drawings",
    "9 signed-addition,13 signed-multiplication,16 rational-stories,23 two-step-equations",
    "6 linear-expressions,9 two-step-equations,12 angle-relationships,15 linear-inequalities,17 circle-measurement,26 composite-measurement",
    "4 percentages,11 percent-change,14 scale-drawings,16 financial-literacy-middle,18 percent-change",
    "5 probability,12 compound-probability,19 sampling,23 compare-distributions",
    "4 angle-relationships,15 triangle-construction,19 solid-cross-sections,24 composite-measurement,27 prism-volume",
  ],
  g8: [
    "8 exponent-laws,13 scientific-notation",
    "9 rigid-motions,12 rigid-motion-properties,15 triangle-angle-theorems,16 pythagorean-theorem",
    "11 dilations-similarity,12 triangle-angle-theorems,14 pythagorean-theorem",
    "11 linear-equations,14 linear-models,21 slope,31 linear-systems",
    "3 function-notation,8 qualitative-graphs,11 curved-solid-volume",
    "5 linear-models,12 scatterplots,14 two-way-tables",
    "3 pythagorean-theorem,7 approximate-roots,14 irrational-numbers,18 coordinate-distance,22 curved-solid-volume,23 quadratic-graphs",
  ],
  "algebra-1": [
    "5 qualitative-graphs,7 expression-structure,9 polynomial-arithmetic,12 expression-structure,16 equation-reasoning,17 absolute-value-equations,20 linear-inequalities,23 graph-solution-sets,26 linear-systems,28 inequality-regions",
    "4 distribution-plots,8 statistical-summary-comparison,10 categorical-association,13 scatterplots,17 residuals-correlation,20 regression-interpretation",
    "2 arithmetic-sequences,4 geometric-sequences,8 exponential-models,11 function-evaluation,14 function-domain-range,17 piecewise-functions,20 function-transformations,24 exponential-models",
    "4 factor-quadratics,8 quadratic-equations,10 quadratic-graphs,13 complete-square,16 quadratic-formula,21 quadratic-graphs,24 quadratic-minimum",
    "3 qualitative-graphs,5 geometric-sequences,9 linear-equation-modeling",
  ],
  geometry: [
    "5 geometric-constructions,8 line-angle-proofs,10 angle-relationships,17 rigid-motions,19 polygon-symmetries,25 congruence-criteria,28 triangle-proofs,30 geometric-constructions,32 parallelogram-proofs,34 geometric-proof",
    "5 scale-drawings,11 dilation-properties,18 similarity-proofs,22 similarity-theorems,25 pythagorean-theorem,31 right-triangle-trigonometry,34 oblique-triangles",
    "4 measurement-formula-proofs,7 sections-and-revolutions,10 cavalieri-principle,13 solid-volume-models",
    "3 inequality-regions,6 slope-proofs,10 coordinate-measurement,12 segment-division,15 coordinate-proofs",
    "6 circle-theorems,10 arc-sector-measure,15 inscribed-polygons,19 circle-equations,21 circle-theorems",
  ],
  "algebra-2": [
    "2 polynomial-behavior,5 polynomial-identities,7 polynomial-division,11 polynomial-identities,16 polynomial-zeros,21 polynomial-behavior,26 rational-expressions,28 rational-equations,30 radical-equations,32 nonlinear-systems,35 parabola-locus,40 complex-numbers",
    "4 trigonometric-graphs,10 radians-unit-circle,13 periodic-modeling,17 trigonometric-identities",
    "6 rational-exponents,10 logarithms,14 logarithm-properties,20 exponential-equations,24 growth-comparison,32 exponential-models",
    "4 probability,8 conditional-probability,12 normal-distributions,17 sampling,22 statistical-inference,26 randomization-tests,30 statistical-report-critique",
  ],
  precalculus: [
    "8 complex-plane,17 complex-numbers,24 polar-coordinates,30 complex-plane",
    "3 matrix-data,13 matrix-transformations,16 matrix-systems,24 vectors,27 vector-modeling",
    "9 polynomial-behavior,14 rational-function-behavior,17 function-composition,21 inverse-functions",
    "6 trigonometric-identities,10 oblique-triangles,14 inverse-trigonometry",
    "4 permutations-combinations,8 random-variables,12 theoretical-distributions,19 decision-strategies",
  ],
};
const inventories: Record<string, readonly [string, string, number[]]> = {
  gk: ["Kindergarten", "kindergarten", [37, 10, 32, 41, 24, 8]],
  g1: ["Grade 1", "grade1", [39, 29, 13, 29, 13, 30]],
  g2: ["Grade 2", "grade2", [8, 10, 21, 31, 20, 20, 26, 16]],
  g3: ["Grade 3", "grade3", [21, 21, 21, 16, 30, 9, 34]],
  g6: ["Grade 6", "grade6", [29, 19, 19, 34, 19, 22]],
  g7: ["Grade 7", "grade7", [22, 23, 26, 18, 23, 27]],
  g8: ["Grade 8", "grade8", [13, 16, 14, 31, 11, 14, 23]],
  "algebra-1": ["Algebra 1", "algebraI", [28, 20, 24, 24, 9]],
  geometry: ["Geometry", "geometry", [34, 34, 13, 15, 21]],
  "algebra-2": ["Algebra 2", "algebra2", [40, 17, 32, 30]],
  precalculus: ["Precalculus", "precalculus", [30, 27, 21, 14, 19]],
};
export function originalCourses(): MappedCourse[] {
  return Object.entries(inventories).map(([id, [label, slug, counts]]) => {
    const source =
      id === "precalculus"
        ? "https://lessons.unbounded.org/math/precalculus"
        : "https://www.onlinemathlearning.com/common-core-math-worksheets-" +
          slug +
          ".html";
    const nodes: MappedNode[] = [];
    const expectedLessons: string[] = [];
    const band = /^g[k1-8]$/.test(id) ? id.slice(1).toUpperCase() : id;
    counts.forEach((count, i) => {
      const order = i + 1,
        parentId = id + "-m" + order;
      const url = id === "precalculus" ? source + "/module-" + order : source;
      nodes.push({
        id: parentId,
        kind: "module",
        order,
        label: "Module " + order,
        parentId: null,
        instructional: true,
        review: "candidate",
        source: url,
        links: [],
      });
      for (let n = 1; n <= count; n++)
        expectedLessons.push(parentId + "-l" + n);
      let n = 1;
      for (const group of scopes[id][i].split(",")) {
        const [through, skillId] = group.split(" ");
        if (Number(through) < n || !skillId)
          throw new Error("Invalid range " + group);
        for (; n <= Number(through); n++) {
          nodes.push({
            id: parentId + "-l" + n,
            kind: "lesson",
            order: n,
            label: "Lesson " + n,
            parentId,
            instructional: true,
            review: "candidate",
            source: url,
            links: [
              {
                skillId,
                role: "target",
                coverage: "partial",
                note:
                  "Suggested component for review: " +
                  skillTitle(skillId) +
                  ". Check the lesson’s representation and scope.",
              },
            ],
          });
        }
      }
    });
    return { id, label, gradeBands: [band], nodes, source, expectedLessons };
  });
}
