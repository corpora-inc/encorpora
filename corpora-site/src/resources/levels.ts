import type { GradeBand } from "../../../amp/src/curriculum/types.js";

export type Level = {
  grade: GradeBand;
  slug: string;
  label: string;
  headline: string;
  sample: string;
};
export const levels: Level[] = [
  {
    grade: "K",
    slug: "kindergarten",
    label: "Kindergarten",
    headline: "Make numbers mean something.",
    sample: "count-objects",
  },
  {
    grade: "1",
    slug: "grade-1",
    label: "Grade 1",
    headline: "Build arithmetic from relationships.",
    sample: "add-within-20",
  },
  {
    grade: "2",
    slug: "grade-2",
    label: "Grade 2",
    headline: "See the structure in bigger numbers.",
    sample: "array-add-rows-total",
  },
  {
    grade: "3",
    slug: "grade-3",
    label: "Grade 3",
    headline: "Connect multiplication, fractions and area.",
    sample: "rectangle-area",
  },
  {
    grade: "4",
    slug: "grade-4",
    label: "Grade 4",
    headline: "Reason with whole numbers and fractions.",
    sample: "compare-unlike-fractions",
  },
  {
    grade: "5",
    slug: "grade-5",
    label: "Grade 5",
    headline: "Make fractions and decimals work together.",
    sample: "add-fractions",
  },
  {
    grade: "6",
    slug: "grade-6",
    label: "Grade 6",
    headline: "From arithmetic to algebraic thinking.",
    sample: "triangle-area-base-height",
  },
  {
    grade: "7",
    slug: "grade-7",
    label: "Grade 7",
    headline: "Use proportional reasoning everywhere.",
    sample: "two-step-word-problem",
  },
  {
    grade: "8",
    slug: "grade-8",
    label: "Grade 8",
    headline: "Connect equations, graphs and geometry.",
    sample: "right-triangle",
  },
  {
    grade: "algebra-1",
    slug: "algebra-1",
    label: "Algebra 1",
    headline: "Read the relationships behind the symbols.",
    sample: "quadratic-vertex",
  },
  {
    grade: "geometry",
    slug: "geometry",
    label: "Geometry",
    headline: "See a relationship. Explain why it holds.",
    sample: "fl-trapezoid-consequences",
  },
  {
    grade: "algebra-2",
    slug: "algebra-2",
    label: "Algebra 2",
    headline: "Understand the families of functions.",
    sample: "rational-two-denominators",
  },
  {
    grade: "precalculus",
    slug: "precalculus",
    label: "Precalculus",
    headline: "Bring functions, angles and change into focus.",
    sample: "complex-plane-forms",
  },
];
