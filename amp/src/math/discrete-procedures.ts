import { table } from "./scene/author";
import type { DiscreteTask, Random } from "./discrete-kit";
import { shuffle } from "./distribution-practice";
import { diamond, ledger, trails, type Decision } from "./discrete-visual";

const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const weights = (r: Random, n: number) => {
  let cost = 0;
  return shuffle(
    r,
    Array.from({ length: n }, () => (cost += r(1, 4))),
  );
};
const edge = (a: string, b: string) => [a, b].sort().join("");
const label = (s: string) => "$" + s + "$";
const valueList = (v: number[]) => v.join(", ");

export const procedures: DiscreteTask[] = [
  {
    id: "fd-prim-cut",
    skill: "spanning-trees",
    benchmark: "LT.2.5",
    title: "Growing a tree from one stop",
    goal: "Use Prim’s algorithm to add a new stop at the least possible cost at each step.",
    reasonGoal:
      "Explain why a cheap link can be unavailable at one step and useful at the next.",
    opening:
      "A spanning tree connects all stops without a loop. Prim’s algorithm starts with one stop. Each new link must join a stop already reached to one still outside.",
    headline: "Which links can you use?",
    bridge:
      "Start at $A$. Suppose $AB$ costs $4$, $AC$ costs $7$ and $BC$ costs $1$. Neither end of $BC$ has been reached. Take $AB$ first. Then $BC$ brings in $C$ for a total cost of $4+1=5$.",
    method: [
      "Mark the starting stop. List every link with exactly one marked end.",
      "Take the cheapest link on that list. Mark its other end and rebuild the list from all marked stops.",
      "Stop when every stop is marked. Record the order before adding the costs.",
    ],
    watch:
      "The last stop added need not be the starting point of the next link.",
    secondWatch:
      "A link with two marked ends creates a loop. A link with neither end marked cannot grow this tree.",
    principle:
      "The marked and unmarked stops form a cut. A cheapest edge across the cut is safe. If a minimum tree extending the chosen edges omits this edge, add it. The new cycle must cross the cut again. Removing that other crossing edge restores a tree without increasing cost.",
    coach:
      "Ask which links cross the boundary before comparing any costs. Compare with choosing the cheapest link anywhere that avoids a cycle.",
    targets: ["second", "total"],
    make(r, whole) {
      const costs = weights(r, 5);
      const links = ["AB", "AC", "AD", "BD", "CD"].map((edge, i) => ({
        edge,
        cost: costs[i]!,
      }));
      const start = [..."ABCD"][r(0, 3)]!;
      const visited = new Set([start]),
        moves: Decision[] = [];
      while (visited.size < 4) {
        const crossing = links
          .filter((l) => visited.has(l.edge[0]!) !== visited.has(l.edge[1]!))
          .sort((a, b) => a.cost - b.cost);
        const next = crossing[0]!;
        const why =
          "From " +
          [...visited].join(", ") +
          ", the cheapest link out is " +
          next.edge +
          " at " +
          next.cost +
          ".";
        moves.push({ ...next, take: true, why });
        for (const s of next.edge) visited.add(s);
      }
      const sum = total(moves.map((m) => m.cost));
      const finish = whole
        ? moves.map((m) => m.cost).join(" + ") + " = " + sum + "."
        : "The second link is " +
          moves[1]!.edge +
          " at " +
          moves[1]!.cost +
          ".";
      return {
        prompt:
          "Two-way link costs are " +
          links.map((l) => label(l.edge) + " " + l.cost).join(", ") +
          ". Start at " +
          label(start) +
          ". Each time, add the cheapest link with exactly one end already reached. " +
          (whole
            ? "What is the total cost to reach every stop?"
            : "What is the cost of the second link added?"),
        answer: whole ? sum : moves[1]!.cost,
        hint:
          "From " +
          label(start) +
          ", first compare costs " +
          valueList(
            links.filter((l) => l.edge.includes(start)).map((l) => l.cost),
          ) +
          ". Once you add a stop, check links leaving either reached stop.",
        explanation: [
          ...moves.map((m) => m.why.replace(/\b[ABCD]{1,2}\b/g, label)),
          whole ? "$" + finish.slice(0, -1) + "$." : finish,
        ],
        walkthrough: trails(
          diamond,
          links,
          moves,
          "Start at " + start + ".",
          finish,
        ),
      };
    },
  },
  {
    id: "fd-tour-gap",
    skill: "tour-algorithms",
    benchmark: "LT.2.2",
    title: "Does the nearest stop give the shortest tour?",
    goal: "Compare a nearest-neighbor tour with the cheapest round trip visiting each other stop once.",
    reasonGoal:
      "Justify why three tour costs suffice for four stops with two-way links.",
    opening:
      "A tour here starts at one stop, visits each other stop once and returns to the start. The nearest-neighbor rule takes the cheapest link to an unvisited stop each time. That choice can leave a costly return.",
    headline: "The final link matters",
    bridge:
      "If the stops are $A,B,C,D$, then $ABCDA$ and $ADCBA$ use the same four two-way links. Reversing a tour leaves its cost unchanged. The six possible orders of the other three stops give just three pairs to check.",
    method: [
      "Start at the named stop and choose the nearest unvisited stop until all have been visited.",
      "Add the link back to the start. Record all four costs.",
      "List the three tours up to reversal. Compare their totals with the route you chose.",
    ],
    watch:
      "A cheap move can force an expensive final link. Include the return even when no choice is left.",
    secondWatch:
      "A minimum spanning tree connects stops without returning. A tour must return to its start.",
    principle:
      "There are $3\\times2\\times1=6$ ways to arrange the other stops. Each route has one reverse with equal cost. Checking one of each pair guarantees a minimum for this four-stop problem.",
    coach:
      "Ask the learner to point to the return link in every sum and explain why reversing direction works here.",
    targets: ["nearest", "saving"],
    make(r, saving) {
      const costs = weights(r, 6),
        keys = ["AB", "AC", "AD", "BC", "BD", "CD"];
      const cost = (a: string, b: string) => costs[keys.indexOf(edge(a, b))]!;
      const remaining = ["B", "C", "D"];
      let tour = "A";
      while (remaining.length) {
        const at = tour.at(-1)!;
        remaining.sort((x, y) => cost(at, x) - cost(at, y));
        tour += remaining.shift()!;
      }
      tour += "A";
      const trips = [
        tour,
        ...["ABCDA", "ABDCA", "ACBDA"].filter(
          (path) => path !== tour && [...path].reverse().join("") !== tour,
        ),
      ];
      const legs = (path: string) =>
        [...path.slice(1)].map((b, i) => cost(path[i]!, b));
      const sums = trips.map((path) => total(legs(path)));
      const best = Math.min(...sums),
        greedy = total(legs(tour));
      const finish = saving
        ? "Least cost " + best + ". Save " + (greedy - best) + "."
        : "The nearest-neighbor tour costs " + greedy + ".";
      return {
        prompt:
          "Two-way costs are " +
          keys.map((k, i) => label(k) + " " + costs[i]).join(", ") +
          ". Start at $A$. Always take the cheapest link to an unvisited stop. After visiting the other three, return to $A$. " +
          (saving
            ? "How much more does this cost than the least expensive such tour in any order?"
            : "What does the nearest-neighbor tour cost?"),
        answer: saving ? greedy - best : greedy,
        hint:
          "Compare the three costs out of $A$, " +
          valueList(costs.slice(0, 3)) +
          ". Leave the return to $A$ until all other stops have been visited.",
        explanation: [
          "The nearest-neighbor route is " +
            tour +
            ". Its cost is $" +
            legs(tour).join(" + ") +
            " = " +
            greedy +
            "$.",
          "Ignoring reversals, the totals are " +
            trips.map((path, i) => path + " " + sums[i]).join(", ") +
            ".",
          saving
            ? "The least cost is " +
              best +
              ". The saving is $" +
              greedy +
              "-" +
              best +
              "=" +
              (greedy - best) +
              "$."
            : finish,
        ],
        walkthrough: ledger(
          "Tour costs",
          "Tour",
          ["Out", "Back", "Total"],
          trips.map((path, i) => [
            path,
            total(legs(path).slice(0, 3)),
            legs(path)[3]!,
            sums[i]!,
          ]),
          [
            "Follow three links to visit the stops.",
            "Add the return to A.",
            finish,
          ],
        ),
      };
    },
  },
  {
    id: "fd-sort-pass",
    skill: "discrete-sorting",
    benchmark: "LT.1.1",
    title: "Tracing a bubble sort",
    goal: "Count swaps in one pass or two passes through a list.",
    reasonGoal: "Explain why the second pass can leave the final entry alone.",
    opening:
      "A bubble sort compares neighboring entries from left to right. If the left number is larger, swap the two. Move one position to the right, keeping every change already made.",
    headline: "The next comparison uses the new order",
    bridge:
      "Start with $4,1,3$. Swap $4$ and $1$ to get $1,4,3$. Compare $4$ with $3$ and swap again. After two comparisons the list is $1,3,4$.",
    method: [
      "Copy the list and compare its first pair.",
      "Swap only if the larger entry is on the left. Record one tally for each swap.",
      "Slide one place to the right. On the next pass omit the final entry, which is already in place.",
    ],
    watch:
      "One comparison can leave the order unchanged. Count a swap only if the two entries move.",
    secondWatch:
      "The next pair overlaps the last pair. Skipping two places misses a comparison.",
    principle:
      "After each comparison the larger entry moves or stays on the right. It is the largest entry seen so far. At the end of a pass the largest entry in the active part is in its final position.",
    coach:
      "Use five cards. Keep separate tallies for comparisons and swaps and explain each difference.",
    targets: ["first", "both"],
    make(r, both) {
      const row = weights(r, 5),
        start = [...row],
        states: number[][] = [],
        counts: number[] = [];
      for (let pass = 0; pass < 2; pass++) {
        let swaps = 0;
        for (let i = 1; i < row.length - pass; i++)
          if (row[i - 1]! > row[i]!) {
            [row[i - 1], row[i]] = [row[i]!, row[i - 1]!];
            swaps++;
          }
        counts.push(swaps);
        states.push([...row]);
      }
      const answer = both ? total(counts) : counts[0]!;
      const tally = (n: number) => n + (n === 1 ? " swap" : " swaps");
      const finish = both
        ? "Together, " + tally(answer) + "."
        : "First pass, " + tally(answer) + ".";
      const cols = both ? [start, ...states] : [start, states[0]!];
      return {
        prompt:
          "The list is " +
          valueList(start) +
          ". Compare adjacent pairs from left to right. Swap when the left entry is larger. Move one position each time. " +
          (both
            ? "Make a second pass without the final entry. How many swaps occur in both passes combined?"
            : "How many swaps occur in the first pass?"),
        answer,
        hint:
          "Start by comparing " +
          start[0] +
          " with " +
          start[1] +
          ". Use the larger one in the next comparison with " +
          start[2] +
          ". Count a swap only when two entries change places.",
        explanation: [
          ...states
            .slice(0, cols.length - 1)
            .map(
              (v, i) =>
                "Pass " +
                (i + 1) +
                " gives " +
                valueList(v) +
                " with " +
                tally(counts[i]!) +
                ".",
            ),
          both
            ? "Add the counts to get $" + counts.join("+") + "=" + answer + "$."
            : finish,
        ],
        walkthrough: ledger(
          "Order after each pass",
          "Place",
          ["Start", "First", "Next"].slice(0, cols.length),
          start.map((_, i) => [String(i + 1), ...cols.map((c) => c[i]!)]),
          [
            "Read the list down the column.",
            both ? "The largest entry is last." : finish,
            ...(both ? [finish] : []),
          ],
        ),
      };
    },
  },
  {
    id: "fd-first-fit",
    skill: "discrete-packing",
    benchmark: "LT.1.1",
    title: "Packing by first fit",
    goal: "Trace first-fit packing and compare it with a lower bound.",
    reasonGoal:
      "Explain why enough total space may be split into unusable gaps.",
    opening:
      "First fit checks containers in the order they opened. Put the next whole item into the first container with room. Open another only when none can take it.",
    headline: "Four free spaces can be two gaps",
    bridge:
      "Two boxes each hold $10$ units. Packing $8$ and then $8$ leaves $2$ units free in each. A single item of size $4$ needs a third box even though $8+8+4=20$.",
    method: [
      "Write the capacity above a list of containers. Keep the items in their given order.",
      "For each item check free space from the first container onward. Update the first one that fits.",
      "Divide the total size by the capacity and round up for a lower bound. Compare with the number actually opened.",
    ],
    watch:
      "Do not sort the list first. Changing the order can change the result.",
    secondWatch:
      "Rounding up gives a lower bound. It does not show that a packing using that many containers exists.",
    principle:
      "If each box holds at most $C$ units, then $b$ boxes hold at most $bC$. So $bC$ must be at least the total size. Whole items can impose a stronger condition.",
    coach:
      "Ask which earlier box was checked first. Try another order and compare the two results with the same lower bound.",
    targets: ["boxes", "excess"],
    make(r, excess) {
      const cap = r(9, 15);
      // Large items force separate boxes even when a volume calculation suggests fewer.
      const items =
        excess && r(0, 1)
          ? Array.from({ length: 5 }, () =>
              r(Math.floor(cap / 2) + 1, Math.floor(cap * 0.8)),
            )
          : Array.from({ length: 5 }, () => r(2, cap - 1));
      const left: number[] = [],
        steps: [string, number, number, number][] = [];
      for (const [i, n] of items.entries()) {
        let b = left.findIndex((v) => v >= n);
        if (b < 0) {
          b = left.length;
          left.push(cap);
        }
        left[b] = left[b]! - n;
        steps.push([String(i + 1), n, b + 1, left[b]!]);
      }
      const bound = Math.ceil(total(items) / cap);
      const finish = excess
        ? "Above the bound by " + (left.length - bound) + "."
        : "Boxes opened: " + left.length + ".";
      return {
        prompt:
          "Each box holds " +
          cap +
          " units. Item sizes in order are " +
          valueList(items) +
          ". Place each whole item in the first box with room, checking from box 1. Open a new box only when necessary. " +
          (excess
            ? "How many more boxes are used than the total size divided by capacity and rounded up?"
            : "How many boxes are opened?"),
        answer: excess ? left.length - bound : left.length,
        hint:
          "After placing the first item, box 1 has $" +
          cap +
          "-" +
          items[0] +
          "$ units free. Does the next item of size " +
          items[1] +
          " fit? Check box 1 again for each new item.",
        explanation: [
          "The items go into boxes " +
            valueList(steps.map((s) => s[2])) +
            ", respectively.",
          "The total size is " +
            total(items) +
            ". Dividing by " +
            cap +
            " and rounding up gives " +
            bound +
            ".",
          excess
            ? "The difference is $" +
              left.length +
              "-" +
              bound +
              "=" +
              (left.length - bound) +
              "$."
            : finish,
        ],
        walkthrough: ledger(
          "Room after each item",
          "Item",
          ["Size", "Box", "Left"],
          steps,
          [
            "Keep the original order.",
            "Check from the first box each time.",
            finish,
          ],
        ),
      };
    },
  },
  {
    id: "fd-arc-table",
    scene: true,
    skill: "graph-matrix",
    benchmark: "LT.2.1",
    title: "Reading a table of directed links",
    goal: "Count incoming and outgoing links from a table with one row per starting point.",
    reasonGoal:
      "Explain how a link that returns to its starting point affects both totals.",
    opening:
      "An adjacency matrix is a table of link counts. Here the row gives the starting point and the column gives the destination. Several links may run in the same direction between two points.",
    headline: "One link, two roles",
    bridge:
      "If $A$ sends two links to $B$ and one to itself, three links leave $A$. The link from $A$ to itself also counts once among the arrivals at $A$.",
    method: [
      "Identify the point named in the question.",
      "For outgoing links add the entries in its row. For incoming links add the entries in its column.",
      "Count the diagonal entry once in either sum. Each link to the same point starts and ends there.",
    ],
    watch:
      "A cell containing 3 stands for three links. Counting nonempty cells loses that information.",
    secondWatch:
      "The table may be asymmetric. A link from $A$ to $B$ need not have a matching link from $B$ to $A$.",
    principle:
      "Every directed edge has one starting point and one destination. Across the whole network the sum of outgoing counts must equal the sum of incoming counts.",
    coach:
      "Ask which cell is shared by the two sums and why it belongs to both.",
    targets: ["out", "in"],
    make(r, incoming) {
      const labels = ["A", "B", "C"],
        rows = labels.map(() => labels.map(() => r(0, 4)));
      const i = r(0, 2),
        focus = labels[i]!,
        nums = incoming ? rows.map((row) => row[i]!) : rows[i]!;
      const axis = incoming ? "column" : "row",
        result = total(nums);
      const finish =
        "In " +
        axis +
        " " +
        focus +
        ", " +
        nums.join(" + ") +
        " = " +
        result +
        ".";
      return {
        figure: {
          kind: "scene",
          scene: table({
            corner: "From",
            columns: labels,
            rows: rows.map((cells, j) => ({ label: labels[j]!, cells })),
          }).scene({ title: "Directed links", width: 360 }),
        },
        prompt:
          "Read the destinations in order $A,B,C$. The rows give outgoing link counts. " +
          rows
            .map((v, j) => "From " + label(labels[j]!) + ": " + valueList(v))
            .join(". ") +
          ". How many links " +
          (incoming ? "end at " : "start at ") +
          label(focus) +
          "?",
        answer: result,
        hint:
          "The diagonal entry " +
          rows[i]![i] +
          " counts links from " +
          label(focus) +
          " back to itself. Include it once when adding the " +
          axis +
          " for " +
          label(focus) +
          ".",
        explanation: [
          "Use the " +
            axis +
            " for " +
            label(focus) +
            ". Count each link, including any link back to " +
            label(focus) +
            " itself.",
          "In " +
            axis +
            " " +
            label(focus) +
            ", $" +
            nums.join("+") +
            "=" +
            result +
            "$.",
        ],
        walkthrough: ledger(
          "Directed link counts",
          "From",
          labels,
          rows.map((row, j) => [labels[j]!, ...row]),
          ["Columns give destinations.", "Rows give starting points.", finish],
        ),
      };
    },
  },
];
