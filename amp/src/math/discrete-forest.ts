import { joins } from "./discrete-visual";
import type { DiscreteTask } from "./discrete-kit";
import { shuffle } from "./distribution-practice";

export const forest: DiscreteTask[] = [
  {
    id: "fd-forest-step",
    reasonGoal:
      "Explain how one new link can connect two whole groups at once.",
    secondWatch:
      "When asked for the second new link, count accepted additions only. Leave out the links already given and any that you skip.",
    skill: "graph-cycles",
    benchmark: "LT.2.5",
    title: "Which link joins separate groups?",
    goal: "Track which links join separate groups as you build the cheapest connected network.",
    opening:
      "A component contains one stop and every stop reachable from it. A link between components makes one larger group. Inside a component, another link would close a loop, called a cycle. A minimum spanning tree connects every stop without a cycle at the least total cost.",
    headline: "A whole group can join at once",
    bridge:
      "Suppose $AB$ and $CD$ are in. Testing $BC$ joins both pairs into one group of four. Now $AD$ would close the loop through $B$ and $C$. If $E$ is alone, $DE$ can be the second new link accepted even though it was the third tested.",
    method: [
      "Group the stops joined by the starting links. Give each untouched stop a group of its own.",
      "Test the remaining links in order of cost. Skip a link if both ends are in one group. Otherwise merge both groups.",
      "Record decisions in order. Count new acceptances separately from the starting links and the skips.",
    ],
    watch:
      "Check the groups after every merge. A link that would have joined two groups a moment ago can now close a cycle.",
    principle:
      "A forest is a network without cycles. Joining two different components keeps it a forest and reduces the number of components by one. Starting with one group per stop, Kruskal’s algorithm always takes a cheapest such link. On a connected network it builds a minimum spanning tree, a least-cost tree reaching every stop.",
    coach:
      "Before rejecting a link, trace a route between its ends using just the accepted links.",
    targets: ["reject", "second"],
    make(r, second) {
      // Of the ten possible edges among the first five vertices, use seven.
      // Removing three cannot disconnect K5. Five edges already force a cycle
      // there, so the first skip occurs before the sixth vertex is joined.
      const stops = shuffle(r, [..."ABCDEF"]);
      const [a, b, c, d, , f] = stops;
      const fixed = [a + b, (r(0, 1) ? b : d) + c];
      const pool = stops
        .slice(0, 5)
        .flatMap((x, i) => stops.slice(i + 1, 5).map((y) => x + y))
        .filter(
          (edge) =>
            !fixed.some((e) => e.includes(edge[0]) && e.includes(edge[1])),
        );
      const candidates = shuffle(r, pool).slice(0, 5);
      for (const x of shuffle(r, stops.slice(0, 5)).slice(0, 2))
        candidates.push(x + f);
      let cost = 0;
      const links = [...fixed, ...candidates].map((edge) => ({
        edge,
        cost: (cost += r(1, 6)),
      }));
      const group = new Map(stops.map((x) => [x, x]));
      let chosen = 0;
      const explanation: string[] = [];
      const history: Parameters<typeof joins>[0] = [];
      function describe(index: number) {
        const { edge, cost } = links[index];
        return "$" + edge + "=" + cost + "$";
      }
      for (const [i, link] of links.entries()) {
        const { edge, cost } = link;
        const left = group.get(edge[0]),
          right = group.get(edge[1]);
        const joined = left === right;
        if (!joined) {
          for (const [vertex, id] of group)
            if (id === right) group.set(vertex, left!);
          if (i >= 2) chosen++;
        }
        history.push({
          edge,
          cost,
          joined,
          group: stops
            .filter((x) => group.get(x) === left)
            .sort()
            .join(""),
        });
        const together = stops
          .filter((x) => group.get(x) === left)
          .sort()
          .map((x) => "$" + x + "$")
          .join(", ");
        if (i < 2)
          explanation.push(
            "Link " + describe(i) + " puts " + together + " together.",
          );
        else {
          explanation.push(
            joined
              ? "Skip " +
                  describe(i) +
                  ". Both ends are already in the group " +
                  together +
                  ". This link would add cost without connecting any new stops."
              : "Accept " +
                  describe(i) +
                  ". Two groups merge into one containing " +
                  together +
                  ".",
          );
          if (second ? chosen === 2 : joined)
            return {
              prompt:
                "Build a minimum spanning tree. The first two accepted links and costs are " +
                describe(0) +
                " and " +
                describe(1) +
                ". The remaining two-way links are " +
                shuffle(
                  r,
                  candidates.map((_, j) => describe(j + 2)),
                ).join(", ") +
                ". Test links from cheapest to most expensive, skipping cycles. What is the cost of the " +
                (second
                  ? "second additional link accepted"
                  : "first link skipped") +
                "?",
              answer: cost,
              walkthrough: joins(history),
              hint:
                "After " +
                describe(0) +
                " and " +
                describe(1) +
                ", mark which stops already share a group. Test the cheapest unused link against those groups.",
              explanation,
            };
        }
      }
      throw new Error("Missing required forest decision");
    },
  },
];
