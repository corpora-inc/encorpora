import { workContent, type WorkEntry } from "./structured-work-lesson-kit";

const entry: WorkEntry = {
  id: "similarity-theorem-proof",
  title: "Prove side relationships with similar triangles",
  goal: "Use triangles with the same shape to prove a relationship between lengths or a pair of parallel lines.",
  summary:
    "Triangles with the same shape are called similar. Their matching sides have equal ratios: each ratio divides one length by another. Those equal fractions let us prove rules about lengths, without measuring the picture.",
  objectives: [
    "Use similar triangles to prove that a parallel segment divides two sides in the same ratio, or prove the converse.",
    "Use the two smaller right triangles formed by an altitude to prove the relationship between the squares of the sides.",
  ],
  background: [
    {
      title: "From numbers to a general relationship",
      paragraphs: [
        "Two sides split into lengths 2 and 3, and 6 and 9, have the same part-to-part ratio: $\\frac{2}{3}=\\frac{6}{9}$.",
        "Their whole-to-first-part ratios also agree: $\\frac{2+3}{2}=\\frac{6+9}{6}$. Each equals 1 plus the reciprocal of the original ratio. A reciprocal reverses the top and bottom of a fraction.",
        "All the lengths here are positive. Taking reciprocals, adding 1, or reversing these steps preserves equality. We will use this algebra with side lengths named by letters.",
      ],
    },
    {
      title: "What makes triangles similar",
      paragraphs: [
        "Matching angles are equal in similar triangles. Each matching pair of sides has the same scale factor, the number that multiplies one length to give the other.",
        "Two pairs of equal angles prove triangles similar. This is the AA, or angle-angle, test. Congruent angles means angles with equal measures; the symbol $\\cong$ means congruent.",
        "Two proportional pairs of sides and equal angles between those sides also prove similarity. This is the SAS, or side-angle-side, test. Proportional means the fractions comparing matching lengths are equal.",
        "The symbol $\\triangle$ means triangle, and $\\sim$ means similar to. In $\\triangle ADE\\sim\\triangle ABC$, the letters match in order: $A$ with $A$, $D$ with $B$, and $E$ with $C$.",
        "Parallel lines never meet. A line crossing two parallel lines makes equal corresponding angles, meaning angles in matching positions at the crossings. Conversely, equal corresponding angles prove the lines parallel.",
      ],
    },
  ],
  intuition:
    "Similar triangles have the same shape. Their matching side lengths form equal fractions. Rewrite each whole side as the sum of its two pieces to connect whole-side fractions with part-to-part fractions. A right triangle, a triangle with a square corner, gives another useful relationship. Its hypotenuse is the side opposite that corner; its other two sides are the legs. Perpendicular segments meet at a square corner. The altitude is a perpendicular segment from the right-angle corner to the hypotenuse. It creates two smaller triangles, each similar to the original. Match their sides to prove the rule about squared side lengths. Squaring a length means multiplying it by itself.",
  terms: ["similar-figures", "aa-similarity", "corresponding"],
  senses: {
    similar: "similar-figures",
    side: "side",
    vertex: "vertex",
    "corresponding angles": "corresponding-angles",
  },
  method: [
    "Read the givens and the exact goal. Use a given fact or an earlier justified line for each statement.",
    "Match triangles using two equal angle pairs, or proportional sides around an equal angle. Write their letters in matching order.",
    "Write equal fractions of matching sides. Replace whole sides by sums of their pieces when needed.",
    "For the altitude proof, cross-multiply each proportion to express a leg squared. Add the two equations and use the sum of the hypotenuse pieces.",
    "End with the requested relationship. To prove lines parallel, first obtain equal corresponding angles from triangle similarity.",
  ],
  watch:
    "Use only established facts as reasons. Do not assume parallel lines to prove those lines parallel, or use the Pythagorean theorem to prove itself. Similar triangles can have different sizes.",
  principle:
    "With $D$ inside side $AB$ and $E$ inside side $AC$ of triangle $ABC$, $DE\\parallel BC$ exactly when $\\frac{AD}{DB}=\\frac{AE}{EC}$. This is the side-splitter theorem and its converse. For a right triangle with right angle at $C$ and altitude $CD$ to $AB$, AA similarity gives $AC^2=AB\\cdot AD$ and $BC^2=AB\\cdot BD$. Here $AC^2$ means $AC$ times $AC$, and $\\cdot$ means multiplication. Adding gives $AC^2+BC^2=AB^2$, the Pythagorean theorem.",
  example: {
    prompt:
      "In triangle $ABC$, $D$ lies inside side $AB$ and $E$ lies inside side $AC$. Given $DE\\parallel BC$, prove $\\frac{AD}{DB}=\\frac{AE}{EC}$.",
    steps: [
      "1. $DE\\parallel BC$ — Given.",
      "2. $\\angle ADE\\cong\\angle ABC$ and $\\angle AED\\cong\\angle ACB$ — Corresponding angles of parallel lines are congruent.",
      "3. $\\triangle ADE\\sim\\triangle ABC$ — Two angle pairs match, so AA similarity applies.",
      "4. $\\frac{AB}{AD}=\\frac{AC}{AE}$ — Matching sides of similar triangles are proportional.",
      "5. $\\frac{AD+DB}{AD}=\\frac{AE+EC}{AE}$ — Each whole side is the sum of its two pieces.",
      "6. $\\frac{AD}{DB}=\\frac{AE}{EC}$ — Split the fractions into $1+\\frac{DB}{AD}=1+\\frac{EC}{AE}$. Subtract 1, then take reciprocals. All lengths are positive, so these operations are valid.",
    ],
    answer: "$\\frac{AD}{DB}=\\frac{AE}{EC}$",
  },
  methodTitle: "Prove the converse or the right-triangle rule",
  methodText: [
    "For the converse, keep $D$ and $E$ inside sides $AB$ and $AC$. Start with $\\frac{AD}{DB}=\\frac{AE}{EC}$. The goal is $DE\\parallel BC$, so parallel lines cannot be a reason yet.",
    "Take reciprocals, add 1, and combine each sum: $\\frac{AB}{AD}=\\frac{AC}{AE}$. The triangles share the angle at $A$. Two proportional sides around this angle prove $\\triangle ADE\\sim\\triangle ABC$ by SAS.",
    "Similarity gives $\\angle ADE\\cong\\angle ABC$. These equal corresponding angles prove $DE\\parallel BC$.",
    "For the right-triangle rule, let $C$ be the right-angle corner of triangle $ABC$. Draw altitude $CD$ perpendicular to $AB$, with $D$ inside $AB$. The hypotenuse is the side opposite the right angle, here $AB$. The other sides, $AC$ and $BC$, are the legs.",
    "Both $\\triangle ACD\\sim\\triangle ABC$ and $\\triangle CBD\\sim\\triangle ABC$ follow by AA. Each smaller triangle shares an acute angle, an angle smaller than a right angle, with the original. Both also have a right angle.",
    "Corresponding sides give $\\frac{AC}{AB}=\\frac{AD}{AC}$ and $\\frac{BC}{AB}=\\frac{BD}{BC}$. Cross-multiplication gives $AC^2=AB\\cdot AD$ and $BC^2=AB\\cdot BD$. A square such as $AC^2$ means $AC$ multiplied by itself.",
    "Add the equations: $AC^2+BC^2=AB(AD+BD)$. Since $AD+BD=AB$, the result is $AC^2+BC^2=AB^2$. This proves the Pythagorean theorem using similarity.",
  ],
  formal:
    "All triangles in these proofs have positive area, and every divided side has two positive-length pieces. Similarity matches vertices in the stated order. Segment addition says the lengths of adjacent pieces sum to the whole segment. The converse reverses an implication: equal part-to-part ratios imply parallel lines, as well as parallel lines implying equal part-to-part ratios.",
  pitfalls: [
    "Compare matching sides. A swapped vertex can pair a leg with the wrong side.",
    "Keep part-to-part and part-to-whole fractions separate. The extra piece must be included when naming a whole side.",
    "A parallel interior segment need not join midpoints. Its length is half the base only when both side points are midpoints.",
    "Finish the requested proof. Showing similarity or an intermediate proportion alone does not establish its final goal.",
  ],
  parentGuide:
    "Ask which earlier fact supports each line. Then ask whether the last line is exactly what the problem requests.",
};

export const similarityTheoremProofContent = workContent([entry]);
