import * as walk from "./discrete-sets-scenes";
import { table, venn } from "./scene/author";
import type { DiscreteTask } from "./discrete-kit";
import type { Random } from "./variation/axes";

const run = (n: number, start = 1) =>
  Array.from({ length: n }, (_, i) => start + i);
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const roster = (xs: number[]) =>
  xs.length ? `$\\{${xs.join(", ")}\\}$` : "$\\varnothing$";
const pair = (a: number, b: number) => `$(${a}, ${b})$`;
function permutation(r: Random, n: number, start: number) {
  const deck = run(n, start);
  return run(n).map(() => deck.splice(r(0, deck.length - 1), 1)[0]!);
}

export const sets: DiscreteTask[] = [
  {
    id: "fd-subset-witness",
    skill: "finite-sets",
    benchmark: "LT.5.1",
    title: "Comparing two finite sets",
    goal: "Find an exception to containment or trim a larger set to match a smaller one.",
    opening:
      "A set is a collection of distinct objects. Two finite sets are equivalent when they have the same size. They are equal when their members match.",
    method: [
      "Match each member of the first set to the same number in the second. One missing number rules out containment.",
      "If every member matches, count the extras in the larger set. Removing those preserves all the matches.",
    ],
    watch:
      "Check membership even when both lists have the same length. A different order alone changes nothing.",
    principle:
      "A set is a subset of another when every member of the first belongs to the second. Equivalent finite sets with one contained in the other must be equal.",
    coach:
      "Reorder the second list. Ask which statements about the two sets changed and why.",
    targets: ["witness", "trim"],
    make(r, trim) {
      const deck = permutation(r, 9, r(2, 18)),
        n = r(3, 5),
        extra = r(1, 4);
      const a = deck.slice(0, n),
        k = r(0, n - 1),
        missing = a[k]!;
      const b = trim
        ? deck.slice(0, n + extra)
        : a.map((v, i) => (i === k ? deck[n]! : v));
      const ordered = b.sort((x, y) => x - y);
      const common = a.find((v) => v !== missing)!;
      return {
        walkthrough: walk.subset(a, b, trim),
        prompt:
          `Set $A$ is ${roster(a)}. Set $B$ is ${roster(ordered)}. ` +
          (trim
            ? "How many members must you delete from $B$ to make the sets equal in size while keeping all of $A$ in $B$?"
            : "The sets have equal size. Which member of $A$ shows that $A$ is not a subset of $B$?"),
        answer: trim ? extra : missing,
        hint: `Match ${common} in the two sets, then look for a partner for each other member of $A$.`,
        explanation: trim
          ? [
              `Each of the ${n} members of $A$ occurs in $B$. Keep those matches.`,
              `The set of extra members is ${roster(b.filter((x) => !a.includes(x)))}. The number to delete is $${b.length}-${n}=${extra}$.`,
            ]
          : [
              `Each set has ${n} members, so they are equivalent in size.`,
              `The number ${missing} belongs to $A$ but is missing from $B$. That single exception rules out containment.`,
            ],
      };
    },
  },
  {
    id: "fd-power-set",
    skill: "finite-sets",
    benchmark: "LT.5.1",
    title: "Building a power set",
    goal: "Recover a missing subset or count subsets under a membership condition.",
    opening:
      "For each object you can keep it or leave it out. Every collection you can make this way is a subset. The set of all these subsets is called the power set.",
    method: [
      "Start with the empty set. For each new member, keep the old list and copy it with that member added.",
      "If a member must appear, put it into every collection. Only the other members double the number of choices.",
    ],
    watch:
      "Include the empty set and the full set when listing every subset. Rearranging a subset does not create a new one.",
    principle:
      "A set of $n$ members has $2^n$ subsets because each of the $n$ membership decisions has two possibilities.",
    coach:
      "Ask for the smaller list before adding the final object. Match each old subset with its new partner.",
    targets: ["missing", "required"],
    make(r, required) {
      if (required) {
        const n = r(4, 15),
          label = r(1, n);
        return {
          walkthrough: walk.requiredSubset(n, label),
          prompt: `A set contains the integers from 1 through ${n}. How many of its subsets contain ${label}?`,
          answer: 2 ** (n - 1),
          hint: `Put ${label} into every subset. Which of the ${n} membership decisions are still open?`,
          explanation: [
            `Fixing ${label} leaves $${n}-1=${n - 1}$ free choices.`,
            `Each free choice doubles the count, giving $2^{${n - 1}}=${2 ** (n - 1)}$ subsets.`,
          ],
        };
      }
      const a = permutation(r, 9, 1)
          .slice(0, 3)
          .sort((x, y) => x - y),
        k = r(0, 2);
      const pairs = a.map((x) => a.filter((y) => y !== x)),
        missing = pairs[k]!;
      const shown = [
        [],
        ...a.map((x) => [x]),
        ...pairs.filter((_, i) => i !== k),
        a,
      ].map(roster);
      return {
        walkthrough: walk.missingSubset(a, pairs, k),
        prompt: `The power set of ${roster(a)} lists all its subsets. A learner listed ${shown.join(", ")} but omitted one subset. Enter the digits of the missing subset together in increasing order.`,
        answer: Number(missing.join("")),
        hint: `Group the subsets of ${roster(a)} by size. Check which pairs appear in the list.`,
        explanation: [
          `The empty set, all three singletons and the full set appear. The pairs should be ${pairs.map(roster).join(", ")}.`,
          `Only ${roster(missing)} is missing. Enter ${missing.join("")} to give its members in increasing order.`,
        ],
      };
    },
  },
  {
    id: "fd-relation-repair",
    skill: "set-relations",
    benchmark: "LT.5.2",
    title: "Making a one-to-one pairing",
    goal: "Repair a list of input and output pairs so every label on each side occurs exactly once.",
    opening:
      "An ordered pair lists an input first and an output second. A collection of pairs is a relation. It is a function when each allowed input has exactly one output.",
    method: [
      "Read down the first entries. Mark a missing input or an input used twice.",
      "Check the second entries separately. To use every output once, repair the pair that resolves both problems.",
    ],
    watch:
      "A repeated output alone can occur in a function. It prevents the pairing from being one-to-one.",
    principle:
      "A bijection is a function in which every allowed output is hit exactly once. Reversing all its pairs gives a function in the opposite direction.",
    coach:
      "Ask why removing the other pair with the repeated input would leave an unused output.",
    targets: ["supply", "delete"],
    make(r, del) {
      const lo = r(11, 32),
        y = permutation(r, 4, lo),
        i = r(0, 3),
        j = (i + r(1, 3)) % 4;
      const pairs = y.map((v, k) => pair(k + 1, v));
      if (del) pairs.splice(r(0, 4), 0, pair(i + 1, y[j]!));
      else pairs.splice(i, 1);
      const ans = del ? y[j]! : y[i]!;
      return {
        walkthrough: walk.repair(y, i, ans, del),
        prompt:
          `Match inputs 1 through 4 to outputs ${lo} through ${lo + 3}, using each exactly once. The pairs are ${pairs.join(", ")}. ` +
          (del
            ? "What is the output of the pair to remove?"
            : "What is the output of the missing pair?"),
        answer: ans,
        hint: `Tally the outputs from ${lo} to ${lo + 3} separately from the inputs. Which output appears ${del ? "twice" : "zero times"}?`,
        explanation: [
          `Input ${i + 1} ${del ? "appears twice" : "is missing"}. Output ${ans} ${del ? "also appears twice" : "is the only unused output"}.`,
          `${del ? "Remove" : "Add"} ${pair(i + 1, ans)}. This uses each input and output once. The requested output is ${ans}.`,
        ],
      };
    },
  },
  {
    id: "fd-inverse-image",
    skill: "set-relations",
    benchmark: "LT.5.2",
    title: "Reversing ordered pairs",
    goal: "Trace a given output back to every input that produces it.",
    opening:
      "An ordered pair puts the input first. Swapping the two entries in every pair gives the inverse relation. One original output can lead back to several inputs.",
    method: [
      "Read each pair from right to left and keep those starting at the requested value after reversal.",
      "Collect all matching inputs. Check whether the reversed pairs give each new input exactly one output.",
    ],
    watch:
      "Reverse each pair separately. Reversing the order of the list leaves the pairs unchanged.",
    principle:
      "Every relation can be reversed. The inverse of a function is a function on the entire original output set exactly when the original function is a bijection.",
    coach:
      "Ask the learner to draw each pair as an arrow. Which arrows start together when reversed?",
    targets: ["unique", "shared"],
    make(r, shared) {
      const x = permutation(r, 4, r(2, 10)),
        y = permutation(r, 4, r(18, 39));
      if (shared) y[1] = y[0]!;
      const to = y[0]!,
        matches = shared ? x.slice(0, 2) : x.slice(0, 1);
      const pairs = permutation(r, 4, 0).map((i) => pair(x[i]!, y[i]!));
      return {
        walkthrough: walk.inverse(x, y, to),
        prompt: `A function has the pairs ${pairs.join(", ")}. Reverse each pair to form the inverse relation. ${shared ? "What is the sum of all outputs" : "What is the single output"} for input ${to} in this relation?`,
        answer: total(matches),
        hint: `Locate ${to} in the second position of each original pair. Which first entries accompany it?`,
        explanation: [
          `Reversing the pairs that end at ${to} gives ${matches.map((a) => pair(to, a)).join(" and ")}.`,
          shared
            ? `The inverse fails the function test because one input has two outputs. Their sum is $${matches.join("+")}=${total(matches)}$.`
            : `Every original output is distinct, so the inverse on those values is a function. It sends ${to} to ${matches[0]}.`,
        ],
      };
    },
  },
  {
    id: "fd-residue-class",
    skill: "set-equivalence",
    benchmark: "LT.5.3",
    title: "Grouping numbers by remainder",
    goal: "Find a whole group of integers sharing a remainder, then report its size or last member.",
    opening:
      "Dividing 5 and 9 by 4 leaves 1 both times. A rule that groups numbers by the same remainder puts 5 and 9 in one group, called an equivalence class.",
    method: [
      "Divide the given number by the group spacing. Start at its remainder when the list starts at zero.",
      "Keep adding the spacing. Stop before leaving the allowed range, then read the last value or count every value.",
    ],
    watch:
      "Count zero if it belongs. The number that names a group need not be its first member.",
    principle:
      "Two integers leave the same remainder upon division by a positive integer precisely when their difference is a multiple of that integer.",
    coach:
      "Ask why adding the divisor preserves the remainder and why no intermediate number can join the group.",
    targets: ["size", "last"],
    make(r, last) {
      const step = r(3, 9),
        n = step * r(4, 8) + r(0, step - 1),
        anchor = r(step, n - step),
        rem = anchor % step;
      const members = run(n + 1, 0).filter((x) => x % step === rem);
      return {
        walkthrough: walk.remainders(members, step, anchor, n, last),
        prompt: `Group the integers from 0 through ${n} by their remainders after division by ${step}. ${last ? "What is the largest integer in" : "How many integers belong to"} the same group as ${anchor}?`,
        answer: last ? members.at(-1)! : members.length,
        hint: `Divide ${anchor} by ${step}. Use the remainder as the first member of the group.`,
        explanation: [
          `Since $${anchor}=${step}\\times ${Math.floor(anchor / step)}+${rem}$, the first member is ${rem}.`,
          `Steps of ${step} give ${members.join(", ")}. The next step reaches ${members.at(-1)! + step}, past ${n}.`,
          last
            ? `The largest member is ${members.at(-1)}.`
            : `There are ${members.length} members, including the starting value.`,
        ],
      };
    },
  },
  {
    id: "fd-partition-blocks",
    skill: "set-equivalence",
    benchmark: "LT.5.3",
    title: "Dividing a set into disjoint groups",
    goal: "Repair a proposed grouping by locating a repeated or missing member.",
    opening:
      "A partition splits a set into nonempty groups. Every member must be in exactly one group. A missing member breaks coverage, and a repeated member creates overlap.",
    method: [
      "Make a tally for every allowed number, even if it does not appear in the groups.",
      "Read each group once. Record one mark for each of its members, then look for a blank or a double mark.",
    ],
    watch:
      "Counting all entries can hide a mistake. An overlap can cancel the count of an omission.",
    principle:
      "A partition covers the original set and has disjoint blocks. Two members are equivalent under the corresponding relation exactly when they share a block.",
    coach:
      "After repairing the groups, ask which other members are equivalent to the repaired member.",
    targets: ["gap", "overlap"],
    make(r, overlap) {
      const start = r(2, 28),
        deck = permutation(r, 8, start);
      const groups = [deck.slice(0, 2), deck.slice(2, 5), deck.slice(5)];
      const member = groups[0]![0]!;
      if (overlap) groups[r(1, 2)]!.splice(r(0, 3), 0, member);
      else groups[0]!.shift();
      return {
        walkthrough: walk.partition(groups, start, member, overlap),
        prompt: `Partition the integers from ${start} through ${start + 7} into groups so each integer appears once. The proposed groups are ${groups.map(roster).join(", ")}. Which integer ${overlap ? "occurs in two groups" : "has no group"}?`,
        answer: member,
        hint: `Write one tally box for each integer from ${start} through ${start + 7}. Mark it every time the number occurs.`,
        explanation: [
          `The numbers appearing exactly once are ${deck
            .slice(1)
            .sort((a, b) => a - b)
            .join(", ")}.`,
          overlap
            ? `The two groups containing ${member} overlap. Remove ${member} from one of them to make a partition.`
            : `Only ${member} has a blank tally. Add it to any one group to make a partition.`,
        ],
      };
    },
  },
  {
    id: "fd-set-members",
    skill: "set-operations",
    benchmark: "LT.5.4",
    title: "Combining and excluding members",
    goal: "Find the members that survive a rule using both, either or neither set.",
    opening:
      "An intersection keeps members in both sets. A union keeps members in either set, including those in both. A difference keeps members of the first set outside the second.",
    method: [
      "Write the full set of allowed values. Mark each one for membership in the first and the second set separately.",
      "Keep the marks required by the rule. A complement reverses which allowed values are kept. Count each retained value once.",
    ],
    watch:
      "Read “or” inclusively unless exactly one is specified. For a difference, check which set comes first.",
    principle:
      "Membership in $A\\cap B$ means in both. Membership in $A\\cup B$ means in at least one. The difference $A\\setminus B$ means in $A$ and outside $B$. A complement is taken within a specified universe.",
    coach:
      "Ask whether a member of both sets belongs in the union, intersection, difference and complement of the union.",
    targets: ["combine", "exclude"],
    make(r, exclude) {
      const values = permutation(r, 9, r(1, 15)),
        cut = r(1, 3);
      const a = values.slice(0, 4).sort((x, y) => x - y),
        b = values.slice(cut, cut + 4).sort((x, y) => x - y);
      const all = values.sort((x, y) => x - y),
        variant = +exclude * 2 + r(0, 1);
      const commands = [
        "in both sets",
        "in at least one set",
        "in $A$ but not in $B$",
        "in neither set",
      ];
      const keep = all.filter(
        (x) =>
          [
            a.includes(x) && b.includes(x),
            a.includes(x) || b.includes(x),
            a.includes(x) && !b.includes(x),
            !a.includes(x) && !b.includes(x),
          ][variant],
      );
      const expression = [
        "A\\cap B",
        "A\\cup B",
        "A\\setminus B",
        "(A\\cup B)^c",
      ][variant];
      return {
        walkthrough: walk.membership(all, a, b, keep, variant),
        prompt: `Use the integers from ${all[0]} through ${all.at(-1)}. Set $A$ is ${roster(a)} and set $B$ is ${roster(b)}. What is the sum of the integers ${commands[variant]}?`,
        answer: total(keep),
        hint: `For each integer from ${all[0]} through ${all.at(-1)}, make a mark in column $A$ if it belongs to $A$ and in column $B$ if it belongs to $B$.`,
        explanation: [
          [
            "Keep a number only if it appears in both lists.",
            "Combine the two lists, counting any number that appears in both just once.",
            "Start with the numbers in $A$. Cross out any also in $B$.",
            "Start with the full range. Cross out any number in either set.",
          ][variant]!,
          `The result $${expression}$ is ${roster(keep)}. Its members sum to ${total(keep)}.`,
        ],
      };
    },
  },
  {
    id: "fd-ordered-product",
    skill: "set-operations",
    benchmark: "LT.5.4",
    title: "Counting ordered pairs in a product",
    goal: "Build a product of two sets and count the pairs meeting a comparison or a total.",
    opening:
      "An ordered pair uses one member of each set in a fixed order. All such pairs form the Cartesian product. For example, $(2,3)$ has first entry 2 and second entry 3.",
    method: [
      "Make a row for each possible first entry. Match it with every possible second entry.",
      "Check the condition in each row. Each pair starts in just one row, so the row counts can be added.",
    ],
    watch:
      "A pair with equal entries belongs to the product when the value occurs in both sets. Check the extra condition separately.",
    principle:
      "The product $A\\times B$ contains every ordered pair $(a,b)$ with $a$ in $A$ and $b$ in $B$. Its size is the product of the set sizes.",
    coach:
      "Have the learner sketch a grid. Ask what changes if the two sets exchange roles.",
    targets: ["order", "sum"],
    make(r, sum) {
      const lo = r(1, 15),
        a = run(r(3, 5), lo),
        b = run(r(4, 7), lo + r(0, 1)),
        cap = 2 * lo + r(3, 6);
      const rows = a.map(
        (x) => b.filter((y) => (sum ? x + y <= cap : x < y)).length,
      );
      return {
        walkthrough: walk.orderedPairs(a, b, cap, sum, rows),
        prompt: `Choose the first entry from ${roster(a)} and the second from ${roster(b)}. How many ordered pairs ${sum ? "have a sum of at most " + cap : "have a first entry smaller than the second"}?`,
        answer: total(rows),
        hint: `Hold the first entry at ${lo}. Which second entries ${sum ? "keep the sum at or below " + cap : "are larger than " + lo}?`,
        explanation: [
          sum
            ? `With ${lo} first, the second entry can be at most $${cap}-${lo}=${cap - lo}$. That leaves ${rows[0]} choices.`
            : `With ${lo} first, keep second entries larger than ${lo}. That leaves ${rows[0]} choices.`,
          `For first entries ${a.join(", ")} in that order, the numbers of allowed second entries are ${rows.join(", ")}.`,
          `Each row uses a different first entry, so add $${rows.join("+")}=${total(rows)}$.`,
        ],
      };
    },
  },
  {
    id: "fd-venn-regions",
    scene: true,
    skill: "set-operations",
    benchmark: "LT.5.5",
    title: "Recovering missing Venn regions",
    goal: "Find the overlap or the count outside both circles from group totals.",
    opening:
      "A Venn diagram shows groups with circles. Someone in both groups belongs in the overlap. Adding the two circle totals counts that person twice.",
    method: [
      "Find the number in at least one circle, either by subtracting those outside or by subtracting the overlap from the sum of the circle totals.",
      "Compare that number with the full group or the sum of the circle totals to find the missing region.",
    ],
    watch:
      "The total for each circle includes its overlap. The number in exactly one circle excludes the overlap entirely.",
    principle:
      "The union contains everyone in at least one group. For finite sets, $|A\\cup B|=|A|+|B|-|A\\cap B|$, where the bars count members.",
    coach:
      "Ask for the counts in all four regions. Do they sum to the full group?",
    targets: ["overlap", "outside"],
    make(r, outside) {
      const a = r(4, 18),
        b = r(4, 18),
        both = r(2, 13),
        neither = r(3, 16);
      const union = a + b + both,
        n = union + neither,
        art = a + both,
        band = b + both;
      return {
        walkthrough: walk.regions(a, both, b, neither, outside),
        figure: {
          kind: "scene",
          scene: venn("Art", "Band", { universe: `${n} students` })
            .totals(art, band)
            .regions({
              ab: outside ? both : null,
              none: outside ? null : neither,
            })
            .scene({ title: "Students in art and band" }),
        },
        prompt:
          `Of ${n} students, ${art} take art and ${band} play in the band. ` +
          (outside
            ? `In a Venn diagram, ${both} are in both circles. How many are outside both circles?`
            : `In a Venn diagram, ${neither} are outside both circles. How many are in the overlap?`),
        answer: outside ? neither : both,
        hint: outside
          ? `The ${both} in both circles count twice when you add ${art} and ${band}. Find the size of the union first.`
          : `Subtract the ${neither} outside both circles from ${n}. Compare the result with the sum of the circle totals.`,
        explanation: outside
          ? [
              `Subtract the duplicate count to get $${art}+${band}-${both}=${union}$ students in at least one group.`,
              `The rest are outside both circles, so the count is $${n}-${union}=${neither}$.`,
            ]
          : [
              `The union contains $${n}-${neither}=${union}$ students.`,
              `Adding the circle totals counts the overlap twice. The excess is $${art}+${band}-${union}=${both}$.`,
            ],
      };
    },
  },
  {
    id: "fd-venn-bound",
    scene: true,
    skill: "set-operations",
    benchmark: "LT.5.5",
    title: "Proving a limit on overlap",
    goal: "Find an extreme overlap and explain why it can actually occur.",
    opening:
      "Two circles can share at most the size of the smaller group. If their totals add to more than the whole population, some people must be in both.",
    method: [
      "For the largest overlap, fit the smaller group completely inside the larger one.",
      "For the smallest overlap, first place as many people as possible in separate groups. Every extra membership then has to be shared.",
    ],
    watch:
      "A bound needs an example that attains it. Check that all four region sizes are nonnegative and sum to the population.",
    principle:
      "For two sets of sizes $a$ and $b$ among $n$ people, the overlap is at least $\\max(0,a+b-n)$ and at most $\\min(a,b)$. Both extremes are possible.",
    coach:
      "Ask for one arrangement with the smallest overlap and another with the largest. What changes outside the circles?",
    targets: ["minimum", "maximum"],
    make(r, max) {
      const n = r(31, 72),
        art = r(12, n - 7),
        band = r(6, n - 4);
      const k = max ? Math.min(art, band) : Math.max(0, art + band - n);
      return {
        walkthrough: walk.bound(n, art, band, k, max),
        figure: {
          kind: "scene",
          scene: venn("Art", "Band", { universe: `${n} students` })
            .totals(art, band)
            .regions({ ab: null })
            .scene({
              title: "Possible overlap of art and band",
              note: "Region areas do not indicate counts.",
            }),
        },
        prompt: `A Venn diagram for ${n} students has ${art} in the art circle and ${band} in the band circle. What is the ${max ? "largest" : "smallest"} possible number in both circles?`,
        answer: k,
        hint: max
          ? `Among the ${n} students, could every member of one group belong to the other? Compare the group sizes.`
          : `Place all ${art} art students first. How many of the ${n} places remain outside the art circle?`,
        explanation: [
          max
            ? `An overlap belongs to both circles, so it cannot exceed the smaller total, ${k}.`
            : k === 0
              ? `All $${art}+${band}=${art + band}$ memberships fit on separate students. No overlap is required.`
              : `There are only ${n} people. The $${art}+${band}=${art + band}$ memberships force at least $${art + band}-${n}=${k}$ shared places.`,
          `Put ${art - k} in art only, ${band - k} in band only and ${n - art - band + k} in neither. That leaves ${k} in both, so the ${max ? "maximum" : "minimum"} is attainable.`,
        ],
      };
    },
  },
  {
    id: "fd-demorgan-proof",
    scene: true,
    skill: "set-identities",
    benchmark: "LT.5.6",
    title: "Proving the complement laws",
    goal: "Test a proposed identity by identifying the members that contradict it.",
    opening:
      "To prove two sets equal, consider an arbitrary person. Show that the conditions on both sides include exactly the same people. A single person included on only one side disproves equality.",
    method: [
      "Compare the two conditions for people in neither group, in each group alone and in both.",
      "Count all people whose memberships disagree. To repair the rule, switch “and” with “or” when moving a negation across the groups.",
    ],
    watch:
      "“Not in both” allows membership in one group. “In neither” rules out membership in either group.",
    principle:
      "A person outside a union belongs to neither set, and a person in neither is outside the union. A person outside an intersection misses at least one set, and conversely. These are De Morgan’s laws.",
    coach:
      "Ask for one person who contradicts the proposed rule. Which repaired rule works for every person?",
    targets: ["union", "intersection"],
    make(r, intersection) {
      const a = r(2, 17),
        b = r(3, 18),
        ab = r(1, 10),
        none = r(1, 9);
      return {
        walkthrough: walk.counterexamples(a, ab, b, none, intersection),
        figure: {
          kind: "scene",
          scene: venn("Art", "Band", { universe: "Students" })
            .regions({ a, ab, b, none })
            .scene({ title: "Group membership by region" }),
        },
        prompt:
          `There are ${a} in art only, ${b} in band only, ${ab} in both and ${none} in neither. ` +
          (intersection
            ? "A student claims that being outside the intersection means exactly the same as being in neither group. "
            : "A student claims that being outside the union means exactly the same as missing at least one group. ") +
          "How many people disprove the claim?",
        answer: a + b,
        hint: `Test a person among the ${a} in art only against both conditions. Do the same for each other region.`,
        explanation: [
          `Both conditions hold for the ${none} in neither group. Both fail for the ${ab} in both groups.`,
          `For each person in just one group, only the condition “${intersection ? "outside the intersection" : "missing at least one group"}” holds.`,
          intersection
            ? "The correct rule works both ways. Anyone outside the intersection must miss at least one group. Anyone missing a group cannot belong to both."
            : "The correct rule works both ways. Anyone outside the union is in neither group. Anyone in neither group cannot belong to the union.",
          `Only the two single-group regions disprove the original claim. They give $${a}+${b}=${a + b}$ counterexamples.`,
        ],
      };
    },
  },
  {
    id: "fd-equivalence-proof",
    skill: "set-identities",
    benchmark: "LT.5.6",
    title: "Proving a grouping rule works",
    goal: "Complete the arithmetic that justifies reversing or chaining a relation.",
    opening:
      "Two whole numbers can be grouped by a common remainder. Subtracting one from the other cancels the remainder. The difference must be a multiple of the divisor.",
    method: [
      "To reverse a comparison, reverse the subtraction. This changes the sign of the multiplier.",
      "To chain two comparisons, add their differences. The two copies of the middle number cancel, leaving another multiple of the divisor.",
    ],
    watch:
      "Check the order of the subtraction. A negative difference is allowed and can still be a multiple.",
    principle:
      "An equivalence relation relates each object to itself, reverses and chains. For a positive divisor, zero is a multiple, the negative of a multiple is a multiple, and sums of multiples are multiples. This proves all three properties for the difference rule.",
    coach:
      "Ask why the proof works when the multipliers are negative or zero. Where does the middle number disappear?",
    targets: ["reverse", "chain"],
    make(r, chain) {
      const d = r(3, 14),
        a = r(2, 19),
        b = r(2, 21);
      return {
        walkthrough: walk.differences(d, a, b, chain),
        prompt:
          `Relate two integers when their difference is a multiple of ${d}. Suppose $x-y=${d}\\times ${a}$` +
          (chain
            ? ` and $y-z=${d}\\times ${b}$. To show the relation chains, find $k$ in $x-z=${d}k$.`
            : `. To show the relation reverses, find $k$ in $y-x=${d}k$.`),
        answer: chain ? a + b : -a,
        hint: chain
          ? `Add the two given multiples of ${d}. What happens to the two occurrences of $y$?`
          : `Reversing the difference changes the sign of the product of ${d} and ${a}. Keep the divisor positive.`,
        explanation: chain
          ? [
              "Adding $(x-y)+(y-z)$ cancels the middle terms and gives $x-z$.",
              `Factoring gives $x-z=${d}(${a}+${b})$, so $k=${a + b}$. Any two integer multipliers also add to an integer. This proves transitivity.`,
            ]
          : [
              `Since $y-x=-(x-y)$, the reversed difference is $${d}(-${a})$.`,
              `The multiplier is $k=-${a}$. The negative of any integer is an integer, so reversing always works. This proves symmetry.`,
            ],
      };
    },
  },
  {
    id: "fd-event-members",
    skill: "set-operations",
    benchmark: "DP.4.1",
    title: "Which outcomes belong to an event?",
    goal: "Identify the numbers that satisfy a combined rule for a draw.",
    opening:
      "The sample space lists every possible result. An event is the subset of results that meet a condition. For example, drawing an even number includes 2 and 4 but excludes 3.",
    method: [
      "List every possible result once. For each result check both conditions, including whether either condition is negated.",
      "For “and” keep results that pass both checks. For “or” keep results that pass at least one check, counting each result once.",
    ],
    watch:
      "The complement of an event includes only outcomes that are possible in the given experiment.",
    principle:
      "Combining events with “and” gives their intersection. “Or” gives their union. “Not” gives the complement inside the sample space.",
    coach:
      "Ask for an outcome that passes just one check. What happens to it when “and” changes to “or”?",
    targets: ["intersection", "union"],
    make(r, union) {
      const first = r(1, 2),
        n = r(7, 9),
        m = r(2, 5),
        k = r(Math.max(3 + first, m), n - 1);
      const cards = run(n - first + 1, first);
      const matches = cards.filter((x) =>
        union ? x % m === 0 || x > k : x % m !== 0 && x <= k,
      );
      return {
        walkthrough: walk.cardsEvent(cards, m, k, union, matches),
        prompt:
          `Cards are numbered from ${first} through ${n}, one card per number. Draw one card. The event is drawing a number ` +
          (union
            ? `divisible by ${m} or greater than ${k}, including numbers that meet both conditions. `
            : `not divisible by ${m} and no greater than ${k}. `) +
          "Enter all card numbers belonging to the event together in increasing order, without spaces.",
        answer: Number(matches.join("")),
        hint: `Mark the multiples of ${m} on a list from ${first} through ${n}. Separate numbers up to and including ${k} from those above it.`,
        explanation: [
          `On the list, mark every multiple of ${m}. Mark ${cards
            .filter((x) => x % m === 0)
            .join(", ")}.`,
          union
            ? `Keep the marked numbers and add all numbers above ${k}, skipping duplicates.`
            : `Delete all marked numbers and all numbers above ${k}.`,
          `The event contains ${matches.join(", ")}. Enter ${matches.join("")} in increasing digit order.`,
        ],
      };
    },
  },
  {
    id: "fd-branch-count",
    skill: "discrete-counting",
    benchmark: "DP.4.9",
    title: "Adding separate sets of choices",
    goal: "Count ways to complete a trip or an outfit when the second choice depends on the first.",
    opening:
      "If each of three shirts goes with four skirts, there are twelve pairs. If a different group of shirts has different options, count its pairs separately.",
    method: [
      "Split the possibilities into groups so each finished choice belongs to exactly one group.",
      "Multiply the number of first choices by the number of compatible second choices in each group. Add the group counts.",
    ],
    watch:
      "Check which second choices are allowed after each first choice. Multiplying two overall totals may include impossible pairs.",
    principle:
      "The product rule counts successive choices when each first choice has the same number of continuations. The sum rule combines disjoint groups of results.",
    coach:
      "Draw the first branch of the choice tree and ask whether the other first choices have the same number of branches.",
    targets: ["trips", "outfits"],
    make(r, outfit) {
      const a = r(2, 10),
        b = r(2, 7),
        c = r(2, 9),
        d = b + r(1, 5);
      return {
        walkthrough: walk.branches(a, b, c, d, outfit),
        prompt: outfit
          ? `A costume uses one shirt and one hat of matching style. There are ${a} striped shirts and ${b} striped hats, plus ${c} plain shirts and ${d} plain hats. Every item is distinct. How many costumes can you make?`
          : `Choose a bus and a connecting train. Each of ${a} morning buses connects to ${b} trains. Each of ${c} evening buses connects to ${d} trains. How many different bus and train pairs are possible?`,
        answer: a * b + c * d,
        hint: outfit
          ? `Draw one row for each of the ${a} striped shirts and one column for each of the ${b} striped hats. Count plain pairs separately.`
          : `For each of the ${a} morning buses, count its ${b} train choices. Keep evening trips separate.`,
        explanation: [
          `There are $${a}\\times ${b}=${a * b}$ ${outfit ? "striped pairs" : "morning trips"} and $${c}\\times ${d}=${c * d}$ ${outfit ? "plain pairs" : "evening trips"}.`,
          `The groups cannot overlap. Adding gives $${a * b}+${c * d}=${a * b + c * d}$ possibilities.`,
        ],
      };
    },
  },
  {
    id: "fd-code-probability",
    skill: "discrete-counting",
    benchmark: "DP.4.9",
    title: "Counting favorable outcomes",
    goal: "Use counts to find the percent chance of meeting a rule on two random digits.",
    opening:
      "With equally likely results, the chance of meeting a rule is the fraction of all results that meet it. Two independent choices let you count results in rows and columns.",
    method: [
      "Count how many digits satisfy each condition. Multiply to count pairs passing both checks.",
      "For “or”, add the counts for the individual checks and subtract the pairs counted twice. Divide the favorable count by the total to get a probability.",
    ],
    watch:
      "A first digit of zero is allowed here. Keep pairs such as 04 and 40 separate.",
    principle:
      "For equally likely outcomes, probability is the number of favorable outcomes divided by the size of the sample space. Multiply that fraction by 100 to express it as a percent.",
    coach:
      "Ask the learner to shade the successful cells in a grid of ten rows and ten columns.",
    targets: ["both", "either"],
    make(r, either) {
      const a = r(2, 9),
        b = r(1, 8),
        joint = a * (10 - b),
        answer = either ? 10 * a + 10 * (10 - b) - joint : joint;
      return {
        walkthrough: walk.digits(a, b, either, answer),
        prompt: `Draw two digits independently and uniformly from 0 through 9. Repeats are allowed. What is the percent chance that the first is below ${a} ${either ? "or" : "and"} the second is at least ${b}${either ? ", including when both occur" : ""}? Enter the number before the percent sign.`,
        answer,
        hint: `List the first digits below ${a}, starting at 0. List the second digits from ${b} through 9. Count pairs meeting both conditions first.`,
        explanation: [
          `There are $10\\times 10=100$ equally likely pairs. There are ${a} eligible first digits and $10-${b}=${10 - b}$ eligible second digits.`,
          `Both tests pass for $${a}\\times ${10 - b}=${joint}$ pairs.`,
          ...(either
            ? [
                `Ignoring the second test, ${10 * a} pairs pass the first. Ignoring the first, ${10 * (10 - b)} pass the second. Subtract the overlap once to get $${10 * a}+${10 * (10 - b)}-${joint}=${answer}$.`,
              ]
            : []),
          `That is ${answer} out of 100, or ${answer} percent.`,
        ],
      };
    },
  },
  {
    id: "fd-order-choice",
    skill: "discrete-counting",
    benchmark: "DP.4.10",
    title: "When order changes a selection",
    goal: "Decide whether changing the order changes the result, then count selections without repetition.",
    opening:
      "Two students can switch jobs and create a different assignment. If the students are simply on a team, swapping their names leaves the same team.",
    method: [
      "Imagine exchanging two selected people. If the result changes, count by filling distinct places in order.",
      "Use one fewer choice each time. If only membership matters, divide by the number of ways to order the chosen people.",
    ],
    watch:
      "Count the orders inside one chosen group when dividing. The people who were not selected have no places to exchange.",
    principle:
      "A permutation counts ordered selections. A combination counts unordered groups. For a group of $k$ distinct people, each combination produces $k!$ permutations. The factorial multiplies the positive integers through $k$.",
    coach:
      "Give both versions with the same numbers. Ask how many assignments use one particular team.",
    targets: ["places", "membership"],
    make(r, team) {
      const n = r(6, 17),
        k = r(2, 5),
        factors = run(k, n - k + 1).reverse(),
        ordered = factors.reduce((a, b) => a * b);
      const orders = run(k).reduce((a, b) => a * b);
      return {
        walkthrough: walk.ranking(factors, ordered, orders, team),
        prompt: team
          ? `From ${n} finalists, choose ${k} for a team whose members have equal roles. How many different teams are possible?`
          : `From ${n} finalists, award the top ${k} places with no ties. How many different results are possible for those places?`,
        answer: team ? ordered / orders : ordered,
        hint: `List how many choices remain after each pick from the ${n} finalists. Would exchanging two of the ${k} chosen people change the result?`,
        explanation: [
          `Without repeats, filling the places in order gives $${factors.join("\\times ")}=${ordered}$ results.`,
          ...(team
            ? [
                `Each team is counted $${k}!=${orders}$ times because all internal orders give the same members.`,
                `Dividing gives $${ordered}\\div ${orders}=${ordered / orders}$ teams.`,
              ]
            : [
                `Exchanging any two winners changes the rankings. All ${ordered} ordered results are distinct.`,
              ]),
        ],
      };
    },
  },
  {
    id: "fd-classify-relation",
    skill: "set-relations",
    benchmark: "LT.5.2",
    title: "Classifying relations and functions",
    goal: "Distinguish a rule with faulty inputs, a function with a shared output and a perfect pairing.",
    opening:
      "A relation lists allowed input and output pairs. It is a function if every allowed input has exactly one output. A bijection is a function that uses every allowed output exactly once.",
    method: [
      "Count how often each allowed input appears first in a pair. Reject a missing input or one with different outputs.",
      "For each function, tally the second entries. Look for a repeated or unused output before declaring a bijection.",
    ],
    watch:
      "An output can be shared by several inputs without breaking the function rule. The reverse pairing then fails that rule.",
    principle:
      "A function from one finite set to another is bijective if each member of the output set has exactly one preimage, meaning an input that reaches it.",
    coach:
      "Ask which relation can be reversed to make a function on all the allowed outputs. Have the learner show the reversed pairs.",
    targets: ["missing-input", "repeated-input"],
    make(r, repeated) {
      const labels = permutation(r, 9, 1).slice(0, 3),
        lo = r(10, 21),
        hi = lo + r(4, 9);
      const lists: { label: number; inputs: number[]; outputs: number[] }[] =
        [];
      const lines = labels
        .map((digit, i) => {
          const x = permutation(r, 3, lo),
            y = permutation(r, 3, hi);
          if (i === 0) {
            if (repeated) x[0] = x[2]!;
            else x.pop();
          }
          if (i === 1) y[0] = y[1]!;
          lists.push({
            label: digit,
            inputs: x,
            outputs: y.slice(0, x.length),
          });
          return `[${digit}] ${x.map((v, j) => pair(v, y[j]!)).join(", ")}`;
        })
        .sort();
      const answer = Number(labels.join(""));
      return {
        walkthrough: walk.classify(lists, lo, hi),
        prompt: `Inputs run from ${lo} through ${lo + 2}. Outputs run from ${hi} through ${hi + 2}. ${lines.join(" · ")}. Enter three digits together in this order. First identify the relation that fails the function rule, then the function that fails to be a bijection, then the bijection.`,
        answer,
        hint: `Tally inputs ${lo}, ${lo + 1} and ${lo + 2} separately in each list. Which list fails to use each input once?`,
        explanation: [
          `List [${labels[0]}] ${repeated ? "assigns two outputs to one input and skips another input" : "leaves one input without an output"}. It fails the function rule.`,
          `List [${labels[1]}] assigns one output to each input, but two inputs share an output. List [${labels[2]}] uses every input and output once. Enter ${answer}.`,
        ],
      };
    },
  },
  {
    id: "fd-set-proof",
    skill: "set-identities",
    benchmark: "LT.5.6",
    title: "Constructing a set identity proof",
    goal: "Build a reversible chain from membership in a complement to membership in the set on the other side.",
    opening:
      "A complement keeps the objects outside a set. To prove two sets equal, show that any object belongs to one exactly when it belongs to the other.",
    method: [
      "Start with an arbitrary object. Translate membership into logic. Union means OR, intersection means AND and a complement means NOT.",
      "Read $\\neg$ as NOT, $\\lor$ as OR and $\\land$ as AND. Move NOT to the two separate conditions. Negating OR requires both conditions false. Negating AND requires at least one false.",
      "Translate the resulting conditions back into sets. Check each step in reverse to prove both directions.",
    ],
    watch:
      "When negating a combined condition, change the connector as well as negating the two parts.",
    principle:
      "With complements taken in the same universe, $(A\\cup B)^c=A^c\\cap B^c$ and $(A\\cap B)^c=A^c\\cup B^c$. These identities are De Morgan’s laws.",
    coach:
      "Take an object in just one set. Use it to rule out a wrong connector. Why does the proof need an arbitrary object?",
    targets: ["union", "intersection"],
    make(r, intersection) {
      const labels = permutation(r, 9, 1).slice(0, 6);
      const ops = ["\\lor", "\\land"],
        symbols = ["\\cup", "\\cap"];
      const left = Number(intersection),
        right = 1 - left;
      const formulas = [
        ...ops.map((op) => `$\\neg(P ${op} Q)$`),
        ...ops.map((op) => `$\\neg P ${op} \\neg Q$`),
        ...symbols.map((op) => `$x\\in A^c ${op} B^c$`),
      ];
      const cards = labels.map((d, i) => `[${d}] ${formulas[i]}`).sort();
      const answer = Number(
        [labels[left], labels[2 + right], labels[4 + right]].join(""),
      );
      return {
        walkthrough: walk.proof(intersection, labels, formulas, answer),
        prompt: `Prove $(A ${symbols[left]} B)^c=A^c ${symbols[right]} B^c$. For arbitrary $x$, let $P$ mean $x\\in A$ and $Q$ mean $x\\in B$. ${cards.join(" · ")}. Enter three digits together. First translate membership on the left with one outer negation. Then push it inward. Finally translate back to set membership.`,
        answer,
        hint: `Start with card [${Math.min(...labels)}]. Does it negate the whole ${intersection ? "intersection" : "union"} test? Check each other card the same way.`,
        explanation: [
          `Card [${labels[left]}] gives ${formulas[left]} because the complement negates membership in the ${intersection ? "intersection" : "union"}.`,
          `Card [${labels[2 + right]}] gives ${formulas[2 + right]}. ${intersection ? "Being outside the intersection means at least one membership fails." : "Being outside the union means both memberships fail."}`,
          `Card [${labels[4 + right]}] gives ${formulas[4 + right]}. Each step works in reverse for every $x$, so the sets are equal. Enter ${answer}.`,
        ],
      };
    },
  },
  {
    id: "fd-paired-events",
    scene: true,
    skill: "set-operations",
    benchmark: "DP.4.1",
    title: "An event across two draws",
    goal: "Identify every ordered draw that meets at least one condition or neither condition.",
    opening:
      "Drawing two cards in order gives a pair. The first card goes on the left. Without replacement, the first card cannot appear again on the second draw.",
    method: [
      "Look down the first column of draws for the first condition. Then check the second column for the second condition.",
      "For inclusive OR, keep every row marked at least once. For neither, keep just the unmarked rows.",
    ],
    watch:
      "A row meeting both conditions is one outcome. If both conditions call for the same card, no row can meet both.",
    principle:
      "The sample space is the set of all possible ordered draws. If $A$ and $B$ are the events defined by the two conditions, their union $A\\cup B$ includes every outcome in either or both. Its complement contains the outcomes in neither.",
    coach:
      "Ask what changes if the first card is put back before drawing again. Which ordered pairs become possible?",
    targets: ["either", "neither"],
    make(r, neither) {
      const cards = run(3, r(11, 48));
      const first = cards[r(0, 2)]!;
      const second = cards[r(0, 2)]!;
      const digits = permutation(r, 9, 1);
      const rows = cards
        .flatMap((a) => cards.filter((b) => a !== b).map((b) => [a, b]))
        .map(([a, b], i) => ({ a, b, label: digits[i]! }))
        .sort((x, y) => x.label - y.label);
      const hits = rows.filter(
        ({ a, b }) => (a === first || b === second) !== neither,
      );
      const answer = Number(hits.map((row) => row.label).join(""));
      return {
        walkthrough: walk.twoDraws(rows, first, second, neither, answer),
        figure: {
          kind: "scene",
          scene: table({
            corner: "Row",
            columns: ["First", "Second"],
            rows: rows.map(({ label, a, b }) => ({
              label: String(label),
              cells: [a, b],
            })),
          }).scene({ title: "Two draws without replacement" }),
        },
        prompt:
          `Draw twice without replacement from cards ${cards.join(", ")}. Each row lists the draws in order. ` +
          rows
            .map(({ a, b, label }) => `[${label}] ${pair(a, b)}`)
            .join(" · ") +
          `. One condition requires ${first} on the first draw. The other requires ${second} on the second draw. Which rows meet ${neither ? "neither condition" : "at least one condition"}? Enter their digits together in increasing order.`,
        answer,
        hint: `Mark rows with ${first} in the first position. Mark rows with ${second} in the second position too. ${neither ? "Look for rows with no marks." : "Keep each marked row once."}`,
        explanation: [
          `The first condition marks rows ${rows
            .filter((row) => row.a === first)
            .map((row) => row.label)
            .join(" and ")}. The second marks rows ${rows
            .filter((row) => row.b === second)
            .map((row) => row.label)
            .join(" and ")}.`,
          first === second
            ? `The same card ${first} cannot be drawn twice, so these groups have no row in common.`
            : `The pair ${pair(first, second)} appears in both groups. It is one outcome.`,
          `Keep ${neither ? "unmarked rows" : "all marked rows"}. The event consists of ${hits.map(({ a, b }) => pair(a, b)).join(", ")}. Enter ${answer}.`,
        ],
      };
    },
  },
];
