import type { FacetMapping } from "./coverage";
import { workContent } from "./structured-work-lesson-kit";

/** The longer side is opposite the larger angle. */
export const triangleSideAngleOrderContent = workContent([
  {
    id: "triangle-side-angle-order",
    title: "Longer sides face larger angles",
    goal: "Put a triangle's sides in order from its angles, or its angles in order from its sides.",
    summary:
      "Each angle of a triangle faces one side: the side that does not touch its vertex, the corner point. That side is called the opposite side. The wider an angle opens, the longer the side it faces. So if you know the order of the angles, you know the order of the sides, and the other way around.",
    senses: { side: "side", sides: "side" },
    noLink: ["opposite", "order"],
    objectives: [
      "Find a missing angle and use the three angles to order the sides.",
      "Use three side lengths to order the angles.",
    ],
    intuition:
      "Hold two pencils so they meet at one end. Open them a little, and the free ends are close together. Open them wider, and the free ends move apart. The gap between the free ends is like the third side of a triangle. It faces the angle you are opening. In triangle $ABC$, angle $A$ faces side $BC$, the side whose name leaves out $A$.",
    terms: ["triangle", "vertex", "angle", "opposite-side-angle"],
    method: [
      "If one angle is missing, find it. The three angles of a triangle add to $180^\\circ$.",
      "Put the known measures in order, angles or sides.",
      "Pair each angle with the side across from it. In triangle $ABC$ the pairs are $A$ with $BC$, $B$ with $AC$, and $C$ with $AB$.",
      "Write the partners in the same order. Check which end the question wants first.",
    ],
    watch:
      "Do not pair an angle with a side that touches it. Side $AB$ touches both $A$ and $B$, so it is across from $C$.",
    principle:
      "In any triangle, one side is longer than another if and only if the angle opposite the first is larger than the angle opposite the second. Equal sides are opposite equal angles.",
    example: {
      prompt:
        "In triangle $ABC$, $\\angle A = 50^\\circ$ and $\\angle B = 72^\\circ$. List the sides from shortest to longest.",
      steps: [
        "Find the third angle: $\\angle C = 180^\\circ - 50^\\circ - 72^\\circ = 58^\\circ$.",
        "Order the angles from smallest to largest: $50^\\circ < 58^\\circ < 72^\\circ$, so $\\angle A < \\angle C < \\angle B$.",
        "Find the side across from each angle. $BC$ is across from $A$, $AB$ is across from $C$, and $AC$ is across from $B$.",
        "Longer sides face larger angles, so the sides follow the same order: $BC$, $AB$, $AC$.",
      ],
      answer: "$BC$, $AB$, $AC$",
    },
    methodTitle: "Use the missing letter",
    methodText: [
      "The name of a side leaves out one vertex. That missing letter is the angle across from it. For triangle $PQR$, side $PR$ leaves out $Q$, so it is across from $\\angle Q$.",
      "Always find the third angle before you order the sides. It may be the smallest, the largest or in the middle.",
      "The rule gives order, not length. An angle twice as large does not face a side twice as long.",
    ],
    formal:
      "Suppose $AC > AB$ in triangle $ABC$. Mark $D$ on side $AC$ with $AD = AB$. Triangle $ABD$ has two equal sides, so $\\angle ABD = \\angle ADB$. Angle $ABC$ is larger than $\\angle ABD$, because $D$ is inside $\\angle ABC$. Angle $ADB$ is an exterior angle of triangle $DBC$, so it is larger than $\\angle C$. So $\\angle B > \\angle C$: the longer side $AC$ is opposite the larger angle. The converse follows, because the other two orders of the sides would contradict it.",
    pitfalls: [
      "Ordering only the two given angles and guessing where the third one goes.",
      "Pairing angle $A$ with side $AB$ because both names have an $A$.",
      "Listing from longest to shortest when the question asks for shortest first.",
    ],
    parentGuide:
      "Draw any triangle with three different sides. Ask your learner to point to the longest side, then to the largest angle, and to say why they face each other.",
  },
]);

export const triangleSideAngleOrderFacetMappings: FacetMapping[] = [
  "triangle-proofs.core",
  "triangle-proofs.HSG.CO.C.10",
].map((facetId) => ({
  templateId: "triangle-side-angle-order",
  facetId,
  extent: "partial" as const,
}));
