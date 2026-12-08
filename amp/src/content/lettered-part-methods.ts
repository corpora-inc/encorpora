import type { ProblemMethod } from "./problem-lessons";

const volume: ProblemMethod = {
  goal: "Find a prism's volume from its base area and height, or the height from the volume and base area.",
  intuition:
    "The base area tells how many unit cubes fit in one layer. The height tells how many layers there are.",
  method: [
    "Read the base area as the number of unit cubes in one layer. It already includes both base edges.",
    "For a volume, multiply the base area by the height. Square units times a length are cubic units.",
    "For a height, divide the volume by the base area.",
  ],
  watch:
    "Do not add the base area and the height, and do not square the base area. Dividing undoes the multiplication.",
};
const recipes: ProblemMethod = {
  goal: "Plot two ratio tables, or decide which mixture has more concentrate for the same amount of water.",
  intuition:
    "Each row is a pair (water, concentrate). Recipes with the same concentrate are stronger when that pair has more concentrate for the same water.",
  method: [
    "Read each row as water across and concentrate up.",
    "Check that the rows of one recipe come from multiplying both numbers by the same whole number.",
    "To compare flavors, use the same amount of water in both recipes, then compare the concentrate.",
  ],
  watch:
    "A bigger batch is not a stronger flavor. Water plus concentrate counts the water too.",
};
const summary: ProblemMethod = {
  goal: "Choose a center and a spread that match the question asked about the data.",
  intuition:
    "The mean and the mean absolute deviation use every value. The median and the interquartile range describe the middle half.",
  method: [
    "Read whether the question wants every value or the middle half.",
    "Match the center to that question: mean for every value, median for the middle.",
    "Match the spread the same way: mean absolute deviation for every distance, interquartile range for the middle half.",
  ],
  watch:
    "The range is only the distance from the least value to the greatest. The most frequent value is not an average.",
};
const angle: ProblemMethod = {
  goal: "Measure an angle on a protractor before and after a slide, flip, or turn.",
  intuition:
    "A rigid motion moves both rays of an angle together. The opening between the rays stays the same.",
  method: [
    "Read both rays on one scale of the protractor.",
    "Subtract the smaller reading from the larger reading. That difference is the opening.",
    "Repeat for the image. Compare the two openings.",
  ],
  watch:
    "The other scale gives the supplement. A turn of the whole angle is not added to the opening.",
};

export const letteredPartMethods: Record<string, ProblemMethod> = {
  "base-area-height": volume,
  "base-area-volume": volume,
  "center-spread-reason": summary,
  "compare-two-tables": recipes,
  "nonright-angle-measure": angle,
  "plot-table-pairs": recipes,
};
