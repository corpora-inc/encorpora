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
    reasonGoal:
      "Explain why equal counts alone cannot show that two sets have the same members.",
    secondWatch:
      "Repeated entries can inflate a count. Cross out duplicate copies before comparing sizes.",
    skill: "finite-sets",
    benchmark: "LT.5.1",
    title: "Comparing two finite sets",
    goal: "Decide whether one collection fits inside another and identify any unmatched members.",
    opening:
      "A set is a collection of distinct objects called members. Braces enclose the members, so $\\{2,5\\}$ contains 2 and 5. Order and repeated listings make no difference. Finite sets have a limited number of members. Two finite sets of the same size are called equivalent in size. One set is a subset of another when every member of the first belongs to the second.",
    headline: "What a count can miss",
    bridge:
      "The sets $\\{2,5\\}$ and $\\{5,8\\}$ each have two members. The first contains 2 and the second does not. That one exception, called a counterexample, settles the question. Try $\\{2,5,8\\}$ as the second set instead. Both numbers match, and deleting just 8 makes the sets equal.",
    method: [
      "List each distinct member of $A$ once. Find that same value in $B$ and mark the match.",
      "If a member of $A$ has no match, give that value as evidence that containment fails.",
      "If all match, keep the marked members in $B$. Count the unmarked ones to find how many to remove.",
    ],
    watch:
      "An extra member in the second set is allowed. To disprove containment, find a number in the first set that the second lacks.",
    principle:
      "Write $A\\subseteq B$ to say that every member of $A$ belongs to $B$. The bars in $|A|$ count its members. For finite sets, meaning sets with a limited number of members, containment leaves exactly $|B|-|A|$ extras in $B$. Equal size plus containment forces equality.",
    terms: ["counterexample"],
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
    reasonGoal:
      "Explain why adding one optional member doubles the number of possible selections.",
    secondWatch:
      "A required member has only one choice. Put it in every selection before counting the free choices.",
    skill: "finite-sets",
    benchmark: "LT.5.1",
    title: "Building a power set",
    goal: "Find a missing selection or count all selections that include a required member.",
    opening:
      "A set is a collection of distinct objects. Any selection of its members is a subset. You can keep none, a few or all. The power set is the collection of all these selections, each listed once.",
    headline: "Why one more choice doubles the list",
    bridge:
      "From $\\{2,5\\}$ you can form the empty set $\\varnothing$ containing nothing, the one-member sets $\\{2\\}$ and $\\{5\\}$, and the full set $\\{2,5\\}$. Add 7 to the original set. Keep the four old subsets and copy each with 7 added. Those four copies are exactly the subsets containing 7. Two free choices give $2^2=2\\times2=4$. The raised number tells how many factors of 2 to multiply.",
    method: [
      "To check a list, group the selections by size. This keeps a missing pair from getting lost among longer lists.",
      "For three members, omit each member in turn to produce all three pairs. Compare those pairs with the proposed list.",
      "If a member is required, put it in first. Double the count once for each remaining member because you can include it or leave it out.",
    ],
    watch:
      "Rearranging the same members gives the same subset. Sort each selection and check that the empty set and the full set both appear.",
    principle:
      "For $n$ distinct members, there are $2^n$ subsets. The exponent counts the decisions, each with two choices. If one specified member must appear, only $n-1$ decisions are free, giving $2^{n-1}$ subsets. With zero free choices, $2^0=1$.",
    terms: ["multiplication"],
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
            `Start with ${roster([label])}. The required member is already in place, leaving $${n}-1=${n - 1}$ free choices.`,
            `Consider ${label === 1 ? 2 : 1} next. Keep the original subset and make a copy with this number added. The two subsets differ in exactly that number.`,
            `Every remaining number also doubles the list. The copies contain the new number and the originals omit it, so none is counted twice. Altogether there are $2^{${n - 1}}=${2 ** (n - 1)}$ subsets.`,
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
          "The list contains the empty set, all three one-member sets and the full set. The missing subset must have two members.",
          `Each pair leaves out one number. ${a.map((v, i) => `Omitting ${v} gives ${roster(pairs[i]!)}.`).join(" ")}`,
          `The pair that leaves out ${a[k]} is absent. Its members are ${roster(missing)}, so enter ${missing.join("")} in increasing digit order.`,
        ],
      };
    },
  },
  {
    id: "fd-relation-repair",
    reasonGoal:
      "Explain why a complete pairing lets you start on either side and find a unique partner.",
    secondWatch:
      "The question asks for the output of the repaired pair. Read the second entry even if the missing input was easier to spot.",
    skill: "set-relations",
    benchmark: "LT.5.2",
    title: "Making a one-to-one pairing",
    goal: "Find the pair to add or remove so every item on each side has exactly one partner.",
    opening:
      "Imagine giving each student a different locker and using every locker. An ordered pair records the student first and locker second. For instance, $(2,8)$ assigns student 2 to locker 8. A list of pairings is called a relation. A perfect match using every item on each side exactly once is called a bijection.",
    headline: "Find the crossing of two errors",
    bridge:
      "Students 1 and 2 need lockers 7 and 8. With only $(1,8)$ listed, student 2 and locker 7 are both unused. An arrow from student to locker gives $1\\to8$ and $2\\to7$. Add $(2,7)$. Suppose someone also lists $(1,7)$. Student 1 and locker 7 now appear twice. Removing $(1,7)$ fixes both counts together.",
    method: [
      "Write the allowed inputs and outputs in separate columns. Tally the first and second entries of each pair in their own columns.",
      "For a missing pair, match the unused input to the unused output. For an extra pair, find the pair whose two tallies are both 2.",
      "Check that every tally becomes 1 after the repair. Report the second entry when asked for the output.",
    ],
    watch:
      "A repeated input alone leaves two possible deletions. Check which of those pairs also uses the repeated output.",
    principle:
      "A function assigns exactly one output to each allowed input. A bijection is a function that also uses each allowed output exactly once. Here both lists have the same finite size, so a complete pairing is possible.",
    terms: ["input", "output", "function"],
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
          del
            ? `Input ${i + 1} goes to both ${y[i]} and ${ans}. Output ${ans} also belongs to input ${j + 1}. The pair ${pair(i + 1, ans)} accounts for both repetitions.`
            : `The listed inputs are ${run(4)
                .filter((v) => v !== i + 1)
                .join(
                  ", ",
                )}, leaving ${i + 1} unused. The outputs ${y.filter((_, index) => index !== i).join(", ")} leave only ${ans} unused.`,
          `${del ? "Remove" : "Add"} ${pair(i + 1, ans)}. This uses each input and output once. The requested output is ${ans}.`,
        ],
      };
    },
  },
  {
    id: "fd-inverse-image",
    reasonGoal:
      "Decide whether reversing a function will give exactly one result for every starting value.",
    secondWatch:
      "A listed pair already has a direction. Find the new input in the second position of the original pair.",
    skill: "set-relations",
    benchmark: "LT.5.2",
    title: "Reversing ordered pairs",
    goal: "Reverse a list of pairings and find every result for a chosen input.",
    opening:
      "An input is a starting value and its output is the result. A function gives one output per input. A relation is any set of ordered pairs, each with the input first and the output second. Swapping the two entries of every pair gives the inverse relation, a record of where each result came from.",
    headline: "Two routes to the same result",
    bridge:
      "The pairs $(2,9)$ and $(5,9)$ send two inputs to 9. Read the arrows backward. The arrows $2\\to9$ and $5\\to9$ become $9\\to2$ and $9\\to5$. Starting at 9 now gives two answers, with sum $2+5=7$. If the second original pair were $(5,8)$, the only way back from 9 would be 2.",
    method: [
      "Find the requested number in the second position of each original pair. These are the pairs that start there after reversal.",
      "Copy their first entries into a list. They become the outputs of the reversed pairs.",
      "Give the single output or add all the listed outputs, as requested. Check each by sending it forward through the original rule.",
    ],
    watch:
      "A shared output is allowed in the original function. After reversal it becomes an input with several outputs, so keep every match.",
    principle:
      "If $(a,b)$ belongs to a relation, $(b,a)$ belongs to its inverse. On the outputs actually reached, the inverse of a function is a function exactly when different inputs always give different outputs. For an inverse function on the whole set of allowed outputs, every allowed output must also be reached exactly once.",
    terms: ["input", "output", "function", "inverse-function"],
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
          `Look for ${to} in the second position. ${matches.map((a) => `The pair ${pair(a, to)} reverses to ${pair(to, a)}.`).join(" ")}`,
          shared
            ? `The inverse fails the function test because one input has two outputs. Their sum is $${matches.join("+")}=${total(matches)}$.`
            : `Every original output is distinct, so the inverse on those values is a function. It sends ${to} to ${matches[0]}.`,
        ],
      };
    },
  },
  {
    id: "fd-residue-class",
    reasonGoal:
      "Explain why adding a full group preserves the remainder and reaches the next matching number.",
    secondWatch:
      "The upper limit is included when it belongs to the group. Stop only when the next step would go past it.",
    skill: "set-equivalence",
    benchmark: "LT.5.3",
    title: "Grouping numbers by remainder",
    goal: "List numbers that leave the same amount over after division and find the last one or the count.",
    opening:
      "An integer is a whole number or its negative. Dividing 11 into groups of 4 gives two whole groups and 3 left over. The amount left is called the remainder. Adding or removing a full group of 4 leaves that remainder unchanged.",
    headline: "Count the landing places",
    bridge:
      "Among the numbers from 0 through 18, start at the remainder 3. Repeatedly add 4 to get 3, 7, 11 and 15. The next value is $15+4=19$, past the limit. There are four numbers even though it took only three jumps to get from 3 to 15.",
    method: [
      "Divide the given number by the group size. Start the list at the remainder because it is the smallest nonnegative member.",
      "Add the group size repeatedly. Stop before the first value greater than the given limit.",
      "For the largest member, read the last value. For the size of the group, count all entries, including the starting value.",
    ],
    watch:
      "If division comes out evenly, the remainder is zero. Include 0 when the allowed numbers start there.",
    principle:
      "For a positive integer divisor $d$, every nonnegative integer has the form $dq+r$. Here $q$ counts full groups and $0\\le r<d$ means the remainder runs from 0 through $d-1$. Numbers with the same remainder form a residue class. Their differences are integer multiples of $d$.",
    terms: ["integer", "divisor", "remainder", "multiple"],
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
    reasonGoal:
      "Explain how the same total number of entries can hide both a missing member and a repeated one.",
    secondWatch:
      "Two appearances in one list still describe one membership. Count the distinct groups that contain the item.",
    skill: "set-equivalence",
    benchmark: "LT.5.3",
    title: "Dividing a set into disjoint groups",
    goal: "Check that every item goes into exactly one group.",
    opening:
      "A set collects distinct items. A partition divides the set into nonempty groups called blocks. Every item must have a place, and no two blocks may share an item. Groups with no common member are called disjoint.",
    headline: "Why counting seats is insufficient",
    bridge:
      "Place the numbers from 1 through 4 into $\\{1,2\\}$ and $\\{2,4\\}$. Four entries fill four spaces, yet 2 occurs twice and 3 is missing. Replacing the second 2 by 3 produces two disjoint blocks covering all four numbers.",
    method: [
      "List all required members in order, including both ends of the given interval. Give each member a tally starting at zero.",
      "Read each group once. Add a mark beside each member in that group so its tally counts how many groups contain it.",
      "Look for a zero if asked for a gap, or a 2 if asked for an overlap. After a repair, every tally should be 1 and every group should contain something.",
    ],
    watch:
      "Check the list of required members as well as the groups. A member with zero appearances will never show up on a list made only from the groups.",
    principle:
      "A partition of a set consists of nonempty subsets whose union is the whole set and whose pairwise intersections are empty. The union collects all members. An intersection collects shared members. Calling two items equivalent when they share a block groups them consistently.",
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
    reasonGoal:
      "Explain how changing the list of allowed numbers can change which numbers belong to neither set.",
    secondWatch:
      "The order of a difference matters. For $A\\setminus B$, start with $A$ and remove the members also in $B$.",
    skill: "set-operations",
    benchmark: "LT.5.4",
    title: "Combining and excluding members",
    goal: "Use two membership tests to choose numbers and add their values.",
    opening:
      "A set is a collection of distinct objects. Call the first set $A$ and the second $B$. For each number, check whether it belongs to each set. The answers sort every number into exactly one of four groups. The difference $A\\setminus B$ keeps members of $A$ alone. A raised $c$ means complement, all the allowed numbers outside a set.",
    headline: "Four ways to sort five numbers",
    bridge:
      "Use 1 through 5 as the universe, the complete list of allowed numbers. Let $A=\\{1,2,4\\}$ and $B=\\{2,3\\}$. The intersection $A\\cap B$ contains the numbers in both, here just 2. The numbers 1 and 4 belong to $A$ alone, 3 belongs to $B$ alone, and 5 belongs to neither. The union $A\\cup B$ contains the numbers in at least one set. They sum to $1+2+3+4=10$.",
    method: [
      "Write the entire allowed list. Make separate marks for membership in $A$ and in $B$.",
      "For “both” keep two marks. For “at least one” keep one or two. For “neither” keep zero. For “only $A$” require the first mark alone.",
      "Write each selected number once, then add. Check that every unselected number fails the requested test.",
    ],
    watch:
      "Check whether the question asks for a count or a sum. With $A=\\{1,2,4\\}$ and $B=\\{2,3\\}$, the members of $A$ alone are 1 and 4. Their count is 2 and their sum is $1+4=5$.",
    principle:
      "The intersection $A\\cap B$ keeps members of both sets. The union $A\\cup B$ keeps members of either or both. The difference $A\\setminus B$ keeps members of $A$ outside $B$. A complement keeps everything outside a set within the universe. Thus $(A\\cup B)^c$ means neither.",
    terms: ["union", "intersection", "sum"],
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
    reasonGoal:
      "Explain why adding the column counts includes every allowed pair exactly once.",
    secondWatch:
      "Multiplying the two list sizes counts every possible pair. Cross out the cells that fail the condition before counting.",
    skill: "set-operations",
    benchmark: "LT.5.4",
    title: "Counting ordered pairs in a product",
    goal: "Count pairs whose first and second entries satisfy a comparison or a limit on their sum.",
    opening:
      "An ordered pair $(2,5)$ records 2 first and 5 second. Changing the order gives a different pair. A grid puts each possible first entry in its own column and each possible second entry in its own row. Every cell represents exactly one pair.",
    headline: "How a limit cuts down the grid",
    bridge:
      "Choose the first entry from $\\{1,3\\}$ and the second from $\\{2,4,5\\}$. The Cartesian product is the list of all possible ordered pairs. There are $2\\times3=6$ pairs before any restriction. For a sum of at most 5, a first entry of 1 allows 2 or 4. A first entry of 3 allows only 2. That leaves $2+1=3$ pairs.",
    method: [
      "Write the first choices across the top and the second choices down the side. Fix one column at a time.",
      "If the first entry must be smaller, keep the larger second entries. If the sum has a limit, subtract the first entry from that limit to find the greatest allowed second entry.",
      "Add the column counts, including any zeros. No pair occurs twice because it has only one first entry.",
    ],
    watch:
      "“At most” allows equality. “Smaller than” excludes equality. Test a pair on the boundary before filling the grid.",
    principle:
      "The Cartesian product $A\\times B$ is the set of all pairs $(x,y)$ with $x$ from $A$ and $y$ from $B$. For finite sets its size is $|A|\\times|B|$, where bars count members. With a restriction, add the allowed counts for each first entry instead.",
    terms: ["multiplication", "sum"],
    coach:
      "Have the learner sketch a grid. Ask what changes if the two sets exchange roles.",
    targets: ["order", "sum"],
    make(r, sum) {
      const lo = r(1, 15),
        a = run(r(3, 5), lo),
        b = run(r(4, 7), lo + r(0, 1)),
        cap = 2 * lo + r(3, 6);
      const counts = a.map(
        (x) => b.filter((y) => (sum ? x + y <= cap : x < y)).length,
      );
      return {
        walkthrough: walk.orderedPairs(a, b, cap, sum, counts),
        prompt: `Choose the first entry from ${roster(a)} and the second from ${roster(b)}. How many ordered pairs ${sum ? "have a sum of at most " + cap : "have a first entry smaller than the second"}?`,
        answer: total(counts),
        hint: `Hold the first entry at ${lo}. Which second entries ${sum ? "keep the sum at or below " + cap : "are larger than " + lo}?`,
        explanation: [
          sum
            ? `With ${lo} first, the second entry can be at most $${cap}-${lo}=${cap - lo}$. That leaves ${counts[0]} choices.`
            : `With ${lo} first, keep second entries larger than ${lo}. That leaves ${counts[0]} choices.`,
          `Read the columns for ${a.join(", ")} in order. The counts of allowed second entries are ${counts.join(", ")}.`,
          `Each column uses a different first entry, so add $${counts.join("+")}=${total(counts)}$.`,
        ],
      };
    },
  },
  {
    id: "fd-venn-regions",
    reasonGoal:
      "Explain why adding two circle totals counts the shared region twice.",
    secondWatch:
      "People outside both circles still belong to the class. Check that all four region counts add to the class total.",
    scene: true,
    skill: "set-operations",
    benchmark: "LT.5.5",
    title: "Recovering missing Venn regions",
    goal: "Use group totals to find how many people belong to both groups or to neither.",
    opening:
      "A Venn diagram uses circles to represent groups. A person in both groups goes in the overlap, the region inside both circles. Each circle total includes that region, so adding the totals counts shared people twice. All students in at least one circle form the union.",
    headline: "Account for every student once",
    bridge:
      "Of 12 students, 7 play chess and 6 sing. Three do both. Subtract the duplicate count to get $7+6-3=10$ in at least one group. The other $12-10=2$ do neither. Working backward, if you knew only that 2 do neither, the excess $7+6-10=3$ would recover the overlap.",
    method: [
      "Identify which numbers count whole circles and which count individual regions. The rectangle represents the entire population.",
      "If the overlap is given, subtract it once from the sum of the totals. Subtract the resulting union from the population to find neither.",
      "If neither is given, subtract it from the population first. Subtract that union from the sum of the circle totals to find the overlap.",
      "Check that the two single-group counts, the overlap and the outside count add to the full population.",
    ],
    watch:
      "Write each total beside its circle. To fill the part belonging to just one group, subtract the overlap from that group’s total.",
    principle:
      "The union $A\\cup B$ includes everyone in at least one group. The intersection $A\\cap B$ includes those in both. Bars count members, so $|A\\cup B|=|A|+|B|-|A\\cap B|$. Everyone in the population belongs either to the union or to neither group.",
    terms: ["union", "intersection"],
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
    reasonGoal:
      "Show why one more or one fewer shared member would violate a group total or the population limit.",
    secondWatch:
      "A negative result for the least overlap means there is room for separate groups. Use zero and place the remaining people outside both groups.",
    scene: true,
    skill: "set-operations",
    benchmark: "LT.5.5",
    title: "Proving a limit on overlap",
    goal: "Find the least and greatest possible numbers of shared members and show that each limit can be reached.",
    opening:
      "Imagine fitting two groups into one class. To share as few students as possible, fill the spaces outside the first group first. To share as many as possible, put every member of the smaller group in both.",
    headline: "Two arrangements of the same class",
    bridge:
      "Among 10 students, 7 take art and 5 play music. Only $10-7=3$ places lie outside art. At least $5-3=2$ musicians must take art. A split of 5 in art only, 2 in both and 3 in music only works. For the greatest overlap, put all 5 musicians in art. That leaves 2 in art only and 3 in neither.",
    method: [
      "For the minimum, subtract the population from the combined group totals. Each extra membership forces one shared person. If the groups fit separately, use zero.",
      "For the maximum, use the smaller total. A shared person must belong to both groups, so neither total can be exceeded.",
      "Check the construction. Subtract the proposed overlap from each group total. Count the shared group once and put everyone left in neither. No region can have a negative count.",
    ],
    watch:
      "A proposed limit needs two checks. Show why going farther is impossible, then give an arrangement that reaches the limit.",
    principle:
      "Let $a$ and $b$ be group sizes among $n$ people. The overlap ranges from $\\max(0,a+b-n)$ to $\\min(a,b)$. Here $\\max$ chooses the larger value and $\\min$ the smaller. These bounds assume any assignment respecting the group totals is allowed.",
    terms: ["proof"],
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
    reasonGoal:
      "Explain how one person can disprove a claim that two descriptions always agree.",
    secondWatch:
      "Two false descriptions agree. Count a person only when one description is true and the other is false.",
    scene: true,
    skill: "set-identities",
    benchmark: "LT.5.6",
    title: "Proving the complement laws",
    goal: "Count the people whose memberships disprove a claim about two groups.",
    opening:
      "A statement that two descriptions mean the same thing must work for every person. A counterexample is a case where one description holds and the other fails. The intersection means both groups and the union means at least one. Two circles divide the population into four regions. Check the first group alone, the second alone, both and neither.",
    headline: "Missing one group or missing both",
    bridge:
      "Suppose 3 students play only chess, 2 play only tennis, 4 play both and 1 plays neither. A chess-only student is outside the intersection but still plays chess. The same disagreement occurs for tennis only. Thus $3+2=5$ students disprove the claim that everyone outside the intersection plays neither.",
    method: [
      "Translate “outside the union” as missing both groups. Translate “outside the intersection” as missing at least one group.",
      "Check both descriptions in each region, including the people outside both circles. When both descriptions fail, they agree for that region.",
      "Add only the counts from regions where exactly one description holds. The total counts people, even if several share the same counterexample.",
    ],
    watch:
      "Negate the whole condition. A person who misses just one activity fails the “both” test even if that person does the other activity.",
    principle:
      "A complement contains everyone in the population outside a set. A union contains everyone in at least one group, so its complement contains everyone in neither. An intersection contains everyone in both groups, so its complement contains everyone missing at least one group. These are De Morgan’s laws.",
    terms: ["counterexample", "proof", "union", "intersection"],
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
    reasonGoal:
      "Explain why the difference rule works for every integer, including zero and negative integers.",
    secondWatch:
      "The middle terms cancel only with opposite signs. Put the shared number last in one difference and first in the other.",
    skill: "set-identities",
    benchmark: "LT.5.6",
    title: "Proving a grouping rule works",
    goal: "Explain why a difference rule still works when you reverse a pair or join two pairs.",
    opening:
      "A relation is a rule saying which pairs belong together. Integers are whole numbers and their negatives. Pair two integers when their difference is divisible by 4. Divisible means the result of division is an integer. This rule puts numbers with the same remainder together.",
    headline: "Follow the multiples through a chain",
    bridge:
      "Each number relates to itself because subtracting it from itself gives zero, as in $22-22=4\\times0$. This is reflexivity. Since $22-10=4\\times3$, reversing gives $10-22=4\\times(-3)$. This is symmetry. Now $10-2=4\\times2$. Adding the two forward differences cancels the tens, leaving $22-2=4\\times(3+2)=4\\times5$. This chaining is transitivity. The multiplier is 5, the divisor is 4 and the difference is 20.",
    method: [
      "Write each given difference as the divisor times an integer. For instance, $x-y=da$ means the divisor is $d$ and the multiplier is $a$.",
      "To reverse, use $y-x=-(x-y)=d(-a)$. Negating the multiplier reverses the sign while keeping the same divisor.",
      "To chain with $y-z=db$, add the two differences. The middle terms cancel, so $x-z=da+db=d(a+b)$. Report the new multiplier.",
    ],
    watch:
      "Look at the requested quantity. In $x-z=dk$, the difference is $x-z$ and the multiplier is $k$. Keep the divisor $d$ fixed.",
    principle:
      "An equivalence relation must relate each number to itself, reverse and chain. These are called reflexivity, symmetry and transitivity. For any positive integer $d$, the difference rule satisfies all three. The difference $x-x=0=d\\times0$ handles self-pairs. Negatives and sums of integer multipliers are integers, proving the other two properties.",
    terms: ["integer", "proof"],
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
    reasonGoal:
      "Explain why an event and its opposite account for every possible draw exactly once.",
    secondWatch:
      "A card that passes both tests belongs to the combined list only once. Mark each card on a single list to avoid repeats.",
    skill: "set-operations",
    benchmark: "DP.4.1",
    title: "Which outcomes belong to an event?",
    goal: "List every card number that meets a combined rule.",
    opening:
      "An outcome is one possible result, such as drawing the card numbered 4. The sample space is the set of all possible outcomes. An event is the set of outcomes that pass a chosen test. Listing its members tells you exactly what counts as a success.",
    headline: "Where the two tests agree",
    bridge:
      "Use cards numbered 1 through 6. The numbers divisible by 2, meaning division by 2 leaves no remainder, are 2, 4 and 6. The numbers greater than 4 are 5 and 6. Passing either test gives $\\{2,4,5,6\\}$. Failing both gives $\\{1,3\\}$. These lists together account for all six cards.",
    method: [
      "List the card numbers once in order. Mark multiples of the given divisor and draw a divider just after the cutoff.",
      "For “or” keep every marked number and every number above the cutoff. A number meeting both conditions appears once.",
      "For “not divisible and no greater” keep only unmarked numbers up to and including the cutoff. If asked for digits together, copy the selected card numbers in order.",
    ],
    watch:
      "Test the cutoff separately. A number equal to the cutoff satisfies “no greater than” but fails “greater than.”",
    principle:
      "For events $A$ and $B$, the intersection $A\\cap B$ requires both tests. The union $A\\cup B$ requires at least one. The complement $A^c$ consists of possible outcomes that fail the test for $A$. All three operations stay within the stated sample space.",
    terms: [
      "outcome",
      "sample-space",
      "event",
      "divisible-by",
      "union",
      "intersection",
      "complement-probability",
    ],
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
    reasonGoal:
      "Explain when two groups of completed choices can be counted separately and added.",
    secondWatch:
      "Adding the shirts and hats counts individual items. Pair each shirt with every hat it can use before adding the group totals.",
    skill: "discrete-counting",
    benchmark: "DP.4.9",
    title: "Adding separate sets of choices",
    goal: "Count complete trips or outfits when the available second choices depend on the first.",
    opening:
      "A complete choice often has two stages, such as picking a bus and then a connecting train. Count how many ways each first choice can be finished. First choices with the same number of possible endings form equal groups you can count by multiplication.",
    headline: "Two routes with different connections",
    bridge:
      "Two early buses each connect to 3 trains. One late bus connects to 2 trains. Each bus and train pair counts as a trip. The early buses give $2\\times3=6$ trips and the late bus gives $1\\times2=2$. Adding gives $6+2=8$. Listing the trips by bus confirms $3+3+2=8$.",
    method: [
      "Decide what makes one result different from another. A different bus gives a different trip even when the train is the same.",
      "Group first choices by the connections or matching styles allowed. Multiply each group’s size by its number of endings per choice.",
      "Check that every complete result has exactly one group. Add the counts for the separate groups.",
    ],
    watch:
      "Multiplying all buses by all trains would count connections that do not exist. Check which second choices are actually allowed for each first choice.",
    principle:
      "The product rule counts outcomes in successive stages. With $a$ first choices and $b$ endings per choice there are $ab$ outcomes. The sum rule adds counts of disjoint cases, meaning no outcome belongs to two cases. Two such cases give $ab+cd$ when the second has $c$ starts and $d$ endings per start.",
    terms: ["multiplication", "addition", "product-multiply"],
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
    reasonGoal:
      "Explain why adding the two separate chances requires subtracting the chance of passing both tests.",
    secondWatch:
      "Repeats are allowed. Keep all ten second digits available after each first digit, including the digit just drawn.",
    skill: "discrete-counting",
    benchmark: "DP.4.9",
    title: "Counting favorable outcomes",
    goal: "Find the percent chance that two random digits pass both tests or at least one.",
    opening:
      "Probability measures how likely an event is. An event is the collection of results that pass a test. When all results are equally likely, the fraction that pass gives the probability. A percent expresses that fraction as a number out of 100. Drawing uniformly means every digit is equally likely. Drawing independently means the first draw leaves the chances on the second unchanged.",
    headline: "Why the shared pairs matter",
    bridge:
      "Draw two digits from 0 through 9 with repeats allowed and every pair equally likely. There are $10\\times10=100$ pairs. A first digit below 2 gives 20 pairs. A second digit of 9 gives 10 pairs. Only $(0,9)$ and $(1,9)$ pass both. Both tests pass 2 percent of the time. At least one passes $20+10-2=28$ percent of the time.",
    method: [
      "Count the eligible first digits and eligible second digits. Multiply these counts because every eligible first digit can go with every eligible second digit.",
      "For “and,” use that joint count. For “or,” count each test with all ten possibilities for the other digit, then subtract the joint count once.",
      "Divide the selected count by all 100 pairs. Express it as a percent and check that the result lies between 0 and 100.",
    ],
    watch:
      "Include 0 among the possible first digits. For “at least,” include the boundary digit too. List the qualifying digits to check both counts.",
    principle:
      "The draws are independent when the first result leaves the second draw’s chances unchanged. With independent uniform digits, each pair has probability $\\frac{1}{100}$. For any two events $A$ and $B$, the probability of at least one is $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$. The last term removes the extra count for both.",
    terms: ["probability", "equally-likely", "independent-events", "percent"],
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
    reasonGoal:
      "Show how many different rankings give the same team and explain why that number is constant.",
    secondWatch:
      "Stop multiplying when every requested place is filled. Arranging the people left over counts the same result several times.",
    skill: "discrete-counting",
    benchmark: "DP.4.10",
    title: "When order changes a selection",
    goal: "Count rankings and teams by deciding whether swapping two people changes the outcome.",
    opening:
      "Choose two people from a group. If one will lead and one will assist, exchanging them changes the result. If both have the same job on a team, exchanging them gives the same team. This distinction determines how often each result gets counted.",
    headline: "Six assignments from three people",
    bridge:
      "With Ana, Bo and Cy, there are 3 choices for leader and 2 for assistant. That gives $3\\times2=6$ assignments. For a team, Ana with Bo and Bo with Ana are identical. The number of orders of two people is called two factorial, written $2!=2\\times1=2$. Each team appears twice, so there are $6\\div2=3$ teams. They are Ana and Bo, Ana and Cy, and Bo and Cy.",
    method: [
      "Identify the positions to fill. Start with every available person and remove one choice after each pick because nobody repeats.",
      "Multiply the numbers of choices to count the ordered results. Stop there if roles or rankings matter.",
      "For equal roles, count the ways to reorder just the selected people. Divide by that number because every team has exactly that many orders.",
    ],
    watch:
      "Divide out only orders that represent the same result. Gold and silver are different places even when the same two people win.",
    principle:
      "A permutation is an ordered selection. A combination is a selection ignoring order. For $k$ choices from $n$ different people without repetition, multiply $k$ descending numbers starting at $n$. For combinations divide that count by $k!$, called factorial, the number of orders of one team. For example, $3!=3\\times2\\times1=6$.",
    terms: ["permutation", "combination", "factorial"],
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
    reasonGoal:
      "Explain why two inputs can share an output in a function but cannot share one in a perfect pairing.",
    secondWatch:
      "An unused output can be hard to spot. Write every allowed output first, then mark the ones reached.",
    skill: "set-relations",
    benchmark: "LT.5.2",
    title: "Classifying relations and functions",
    goal: "Use the input and output counts to sort pair lists into three kinds.",
    opening:
      "A relation records matches as ordered pairs. The first entry is the input, the second its output. The domain is the set of required inputs. A function assigns exactly one output to each input in its domain. Different inputs may share an output.",
    headline: "Three ways to match two inputs",
    bridge:
      "Use inputs 1 and 2 and allowed outputs 7 and 8. The list $(1,7),(1,8)$ sends 1 two ways and leaves 2 out. The arrows $1\\to7$ and $2\\to7$ show how two inputs share an output. The list $(1,7),(2,7)$ gives each input one output, so it is a function. The list $(1,7),(2,8)$ also reaches each allowed output once. Such a perfect pairing is called a bijection.",
    method: [
      "For each list, tally how often every required input appears first. A missing input or two different outputs for one input break the function rule.",
      "For lists that pass, tally the second entries. A shared output rules out a bijection. A count of one for every allowed output confirms a bijection.",
      "Read the list labels in the requested order. Use the label of each list, keeping it separate from the numbers inside its pairs.",
    ],
    watch:
      "Check the required inputs before checking the outputs. A list can use every output once and still send one input two ways.",
    principle:
      "A function is one-to-one if different inputs have different outputs. It is onto if every allowed output is reached. A bijection satisfies both conditions. In this task the two sets have equal finite sizes, so a shared output also leaves an allowed output unused.",
    terms: ["input", "output", "domain", "function"],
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
      const invalid = lists[0]!,
        shared = lists[1]!,
        bijection = lists[2]!;
      const missing = run(3, lo).find((v) => !invalid.inputs.includes(v))!;
      const unused = run(3, hi).find((v) => !shared.outputs.includes(v))!;
      const arrows = bijection.inputs.map(
        (v, i) => `$${v}\\to ${bijection.outputs[i]}$`,
      );
      return {
        walkthrough: walk.classify(lists, lo, hi),
        prompt: `Inputs run from ${lo} through ${lo + 2}. Outputs run from ${hi} through ${hi + 2}. ${lines.join(" · ")}. Enter three digits together in this order. First identify the relation that fails the function rule, then the function that fails to be a bijection, then the bijection.`,
        answer,
        hint: `Tally inputs ${lo}, ${lo + 1} and ${lo + 2} separately in each list. Which list fails to use each input once?`,
        explanation: [
          repeated
            ? `List [${invalid.label}] sends ${invalid.inputs[0]} to both ${invalid.outputs[0]} and ${invalid.outputs[2]}. It also skips input ${missing}. Both errors break the function rule.`
            : `List [${invalid.label}] uses inputs ${invalid.inputs.join(" and ")}. Input ${missing} has no output, so this relation fails the function rule.`,
          `List [${shared.label}] gives each input one output, so it is a function. Inputs ${shared.inputs[0]} and ${shared.inputs[1]} both go to ${shared.outputs[0]}. Output ${unused} is unused, ruling out a bijection.`,
          `List [${bijection.label}] gives the matches ${arrows.join(", ")}. Every input and output occurs once, so this is the bijection. Enter ${answer}.`,
        ],
      };
    },
  },
  {
    id: "fd-set-proof",
    reasonGoal:
      "Explain why an argument that works in both directions proves two sets are equal.",
    secondWatch:
      "Agreement for one chosen number is only a check. Make sure the reasoning also covers membership in both sets, one set and neither.",
    skill: "set-identities",
    benchmark: "LT.5.6",
    title: "Constructing a set identity proof",
    goal: "Prove that two descriptions always select the same members.",
    opening:
      "Two sets are equal when every object belongs to both or to neither. The universe is the collection of objects under consideration. The complement of a set consists of the objects in that universe outside the set. Write $x\\in A$ for “$x$ belongs to $A$” and $A^c$ for the complement of $A$. In a membership test, $\\neg$ means “not,” $\\land$ means “and,” and $\\lor$ means “or.”",
    headline: "A number that misses just one set",
    bridge:
      "In the universe $\\{1,2,3\\}$, let $A=\\{1,2\\}$ and $B=\\{2,3\\}$. The intersection $A\\cap B$, the members in both, contains only 2. Both 1 and 3 lie outside it because each misses at least one set. The union $A\\cup B$, the members in either set, contains all three numbers. No number misses both sets. A general proof must cover every possible membership pattern. For any object $x$, use $P$ for the statement $x\\in A$ and $Q$ for $x\\in B$.",
    method: [
      "Let $P$ and $Q$ stand for membership in $A$ and $B$. Translate the union as “or,” written $\\lor$, and the intersection as “and,” written $\\land$.",
      "Translate the outer complement as “not,” written $\\neg$, around the entire test. Rejecting “or” requires both tests to fail. Rejecting “and” requires at least one failure.",
      "Move the negation to each membership test and exchange “and” with “or.” Translate each failed membership back to membership in a complement.",
      "Check that each step works in both directions. Then record the card labels in the order of the argument.",
    ],
    watch:
      "Check the scope of the first negation. In $\\neg(P\\lor Q)$ the entire statement inside the parentheses is denied. Negating just the first part changes the claim.",
    principle:
      "For sets in the same universe, De Morgan’s laws are $(A\\cup B)^c=A^c\\cap B^c$ and $(A\\cap B)^c=A^c\\cup B^c$. Each proof works in both directions for any object $x$. This establishes equality even when a set is empty or one contains the other.",
    terms: ["proof", "counterexample", "union", "intersection"],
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
    reasonGoal:
      "Explain when one draw sequence can satisfy both conditions and how that affects the count.",
    secondWatch:
      "Reversing the cards gives a different row. Read the first condition against the first column and the second against the second column.",
    scene: true,
    skill: "set-operations",
    benchmark: "DP.4.1",
    title: "An event across two draws",
    goal: "Identify the ordered draws that meet at least one condition or neither.",
    opening:
      "Drawing without replacement means the first card stays out during the second draw. An outcome is a complete result, recorded in draw order. For example, $(2,5)$ puts 2 first and 5 second. The sample space is the list of all possible results. An event selects some of those results.",
    headline: "When one row gets two marks",
    bridge:
      "Draw twice from 1, 2 and 3. There are $3\\times2=6$ possible rows. Starting with 1 marks $(1,2)$ and $(1,3)$. Ending in 3 marks $(1,3)$ and $(2,3)$. The common row counts once, so $2+2-1=3$ rows pass at least one test. The other $6-3=3$ pass neither.",
    method: [
      "Read the first column and mark rows passing the first condition. Mark rows passing the second condition by reading the second column.",
      "For “at least one,” keep every row with a mark, including rows with two marks. For “neither,” keep the unmarked rows.",
      "Check that the two selections together cover every row exactly once. Copy the requested row labels in increasing order, separate from the card values.",
    ],
    watch:
      "If both tests name the same card, they cannot both pass on one row. Without replacement, no possible pair repeats that card.",
    principle:
      "For $n$ distinct cards and two draws without replacement, there are $n(n-1)$ ordered outcomes. For events $A$ and $B$, the union $A\\cup B$ includes every row passing either or both tests. Its complement $(A\\cup B)^c$ includes precisely the rows passing neither.",
    terms: [
      "outcome",
      "sample-space",
      "event",
      "union",
      "complement-probability",
    ],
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
