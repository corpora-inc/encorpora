import type { CourseGuide } from "./course-types";
import { discreteRows } from "./florida/discrete";
import { isDiscreteType } from "./discrete-extension";

const ids = (s: string) => s.split(" ");
export const guide: CourseGuide = {
  title: "Discrete mathematics",
  source: "Florida Discrete Mathematics Honors, 1212300",
  sourceUrl:
    "https://cdn.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf",
  benchmarks: discreteRows.map(
    ([id, , goal, , , types, , , , teacherEvidence]) => ({
      id,
      goal,
      templateIds: types.filter(isDiscreteType),
      teacherEvidence,
    }),
  ),
  units: [
    {
      semester: 1,
      title: "Links and conflicts",
      question: "When does a list of pairs force a third time slot?",
      review: ["sort-and-count", "addition-within-100"],
      templateIds: ids(
        "fd-link-count dm-vertex-degree dm-degree-total fd-directed-links fd-arc-table fd-reachable fd-conflict-plan fd-bipartite fd-color-ring fd-planar-faces dm-edge-trails fd-circuit",
      ),
      task: "Clubs A, B, C, D and E share members in exactly five pairs, AB, BC, CD, DE and EA. Clubs that share members must meet at different times. Draw the conflict graph. Find the fewest time slots. Would removing EA change your answer?",
      solution:
        "The five edges form a ring. With two slots, A, C and E must share one. EA rules that out. Schedule A and C together, B and D together and E alone. Without EA, E can join A and C. AB still requires two slots.",
      rubric: [
        "Draw exactly five conflicts.",
        "Force a contradiction with two slots and exhibit a schedule with three.",
        "Give and justify the changed minimum.",
      ],
    },
    {
      semester: 1,
      title: "Routes, networks and schedules",
      question:
        "Which links save distance for a traveler, and which save construction cost?",
      review: ["paired-records", "addition-within-100"],
      templateIds: ids(
        "dm-route-cost fd-route-via fd-cycle-skip fd-forest-step fd-tree-count dm-spanning-cost fd-prim-cut fd-tour-gap fd-decision-leaves fd-critical-join dm-project-slack",
      ),
      task: "Every kilometer of trail costs the same to build. There are five possible two-way trails. Oak–Mill is 2, Oak–Hill is 3, Hill–Lake is 4, Oak–Lake is 5 and Mill–Lake is 7. Draw two maps. Mark a shortest Oak-to-Lake trip on one. On the other mark a shortest network connecting all four stops. Prove each minimum. What changes if Oak–Lake drops to 3?",
      solution:
        "The direct trip takes 5 km. Going via Hill takes 7 and via Mill takes 9. Any connected network needs at least three links because a link joins at most two groups. The three shortest links connect Mill, Oak, Hill and Lake in that order. They attain the lower bound of 2 + 3 + 4 = 9 km. After the change the direct trip takes 3 km. Keep both 3 km links and the 2 km link for an 8 km network.",
      rubric: [
        "Compare all simple trips with the same endpoints.",
        "Mark exactly the links of lengths 2, 3 and 4 and prove minimality.",
        "Recompute both quantities after the length of the direct connection changes.",
      ],
    },
    {
      semester: 1,
      title: "Plans under constraints",
      question: "How can we certify the best whole-number plan?",
      review: ["multiplication-meaning", "simple-inequalities"],
      templateIds: ids(
        "fd-exact-order fd-feasible-plans fd-resource-mix fd-supply-cost dm-coin-greedy dm-binary-checks fd-sort-pass fd-first-fit fd-remainder-loop",
      ),
      task: "A workshop has 17 boards and 7 handles. A tray needs 2 boards and 1 handle. A box needs 3 boards and 1 handle. Earn 5 points per tray and 7 per box. Maximize points. Does making as many boxes as possible work?",
      solution:
        "With 0 through 5 boxes, at most 7, 6, 5, 4, 2 and 1 trays fit. These rows score 35, 37, 39, 41, 38 and 40 points. For a fixed box count, every extra tray helps. Six boxes need 18 boards. Three boxes and four trays win with 41. Five boxes leave room for one tray and score only 40.",
      rubric: [
        "Apply both resource limits to whole numbers.",
        "Explain why the listed rows suffice.",
        "Compare the best plan with the boxes-first plan.",
      ],
    },
    {
      semester: 1,
      title: "Repeated rules",
      question: "What does a rule do after many steps?",
      review: ["integer-powers", "percentages"],
      templateIds: ids(
        "fd-seat-rows fd-savings fd-scale-growth fd-scale-decay fd-sequence-rule fd-sequence-domain fd-percent-growth fd-sensor-domain fd-copy-rule fd-finite-difference fd-repeated-deposit dm-jump-recurrence fd-fib-growth fd-disk-moves fd-fractal-count fd-polygon-symmetry fd-tile-shift fd-turn-order",
      ),
      task: "Number the corners of a regular twelve-sided tile from 0 to 11 clockwise. Mark corner 0. Each turn advances it by 8 corners clockwise. List its visited positions, starting at 0. Find the first return and the number of full revolutions. Predict both answers for a step of 5 corners and justify the prediction.",
      solution:
        "The positions are 0, 8, 4, 0. Three turns cover 24 corners or two revolutions. For steps of 5, the first positive multiple of 5 divisible by 12 is 60. The factors 3 and 4 of 12 must both come from the number of turns, since neither shares a factor with 5. That takes 12 turns or five revolutions.",
      rubric: [
        "Reduce positions after each trip around the tile.",
        "Distinguish turns from complete revolutions.",
        "Justify the first return for both step sizes.",
      ],
    },
    {
      semester: 2,
      title: "Statements and proof",
      question: "What evidence rules out a claim?",
      review: ["whole-number-equality", "multiplication-meaning"],
      templateIds: ids(
        "fd-translate-logic fd-conditional-forms dm-conditional-witness fd-negate-all dm-universal-test fd-policy-logic fd-logic-gates dm-truth-rows fd-truth-table fd-tautology fd-equivalent-logic fd-separating-value fd-argument-test fd-inference-chain fd-alarm-inference fd-proof-vocabulary fd-counterexample fd-assemble-proof fd-proof-repair fd-induction-step",
      ),
      task: "A rule says every card with a vowel on one side has an even number on the other. Each card has a letter on one side and a whole number on the opposite side. You see A, K, 4 and 7 on four cards. Turn over as few cards as possible to test the rule. Explain why each other card can stay face up.",
      solution:
        "Turn A to look for an odd number and 7 to look for a vowel. Either could hide a violation even if the other passes. K places no restriction on its number. The 4 satisfies the number requirement regardless of its letter. The rule never requires every even number to hide a vowel.",
      rubric: [
        "Describe the single form of violation.",
        "Test both possible hidden violations.",
        "Explain why neither remaining card matters.",
      ],
    },
    {
      semester: 2,
      title: "Sets and relations",
      question: "When does a rule sort objects into separate groups?",
      review: ["sort-and-count", "whole-number-equality"],
      templateIds: ids(
        "fd-set-members fd-subset-witness fd-power-set fd-ordered-product fd-inverse-image fd-venn-regions fd-venn-bound fd-relation-repair fd-classify-relation fd-residue-class fd-partition-blocks fd-demorgan-proof fd-equivalence-proof fd-set-proof",
      ),
      task: "Sort the integers 0 through 8 by their remainders on division by 3. Explain why every number goes in exactly one group. Could the rule ‘differ by at most 3’ also put two numbers together exactly when they meet that rule?",
      solution:
        "The groups are {0, 3, 6}, {1, 4, 7} and {2, 5, 8}. Each number has one remainder, either 0, 1 or 2. The second rule would put 0 with 3 and 3 with 6. That forces 0 and 6 together although their difference is 6. The rule lacks transitivity.",
      rubric: [
        "Show each number once.",
        "Explain why remainders define disjoint groups.",
        "Give a three-number counterexample to the second rule.",
      ],
    },
    {
      semester: 2,
      title: "Counting and chance",
      question: "Which outcomes have equal chances?",
      review: ["multiplication-meaning", "ratios"],
      templateIds: ids(
        "fd-event-members fd-branch-count dm-stripe-count fd-order-choice dm-ranked-roles dm-committee-count fd-code-probability fd-paired-events",
      ),
      task: "Two different students are drawn at random from three singers and two drummers. Every remaining student is equally likely on each draw. Find the chance of one singer and one drummer. Solve once with order and once without it. Why do the two fractions agree?",
      solution:
        "There are 5 × 4 = 20 ordered results. The two orders give 3 × 2 + 2 × 3 = 12 successes. Without order the 10 pairs include 3 × 2 = 6 mixed pairs. Every pair occurs twice in the ordered list, so both probabilities equal 3/5.",
      rubric: [
        "Count equally likely outcomes.",
        "Include both orders in the ordered count.",
        "Justify canceling the same factor in both counts.",
      ],
    },
    {
      semester: 2,
      title: "Collective decisions",
      question: "How much does the choice of voting rule matter?",
      review: ["addition-within-100", "percentages"],
      templateIds: ids(
        "dm-ballot-score dm-pairwise-vote dm-runoff-transfer fd-approval fd-majority-cycle fd-runoff-change fd-pivotal fd-coalitions fd-power-share dm-seat-quota dm-remainder-seat dm-divisor-seats dm-share-envy dm-equal-cut dm-sealed-bids fd-inheritance fd-payroll-cap",
      ),
      task: "Four voters rank A above B above C. Three rank B above C above A. Two rank C above B above A. Count first choices. Eliminate the candidate with the fewest and transfer those votes. Compare both the first-choice leader and the runoff winner with the result of each head-to-head contest.",
      solution:
        "A leads 4 to 3 to 2. Both C ballots transfer to B, who wins 5 to 4. B beats A by 5 to 4 and C by 7 to 2. C beats A by 5 to 4. A has the largest first-choice group, yet a majority prefers each alternative to A.",
      rubric: [
        "Tally first choices without treating four of nine as a majority.",
        "Transfer only the eliminated ballots.",
        "Show all three pairwise counts and explain the disagreement.",
      ],
    },
  ],
};
