import * as viz from "./discrete-visual";
import type { DiscreteTask, Random } from "./discrete-kit";
import { shuffle } from "./distribution-practice";

const edgeList = (edges: string[]) =>
  edges.map((e) => "$" + e + "$").join(", ");
const letters = (r: Random, n: number) =>
  shuffle(r, [..."ABCDEFGH"]).slice(0, n);
const pair = (r: Random, a: string, b: string) => (r(0, 1) ? a + b : b + a);
const total = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export const networks: DiscreteTask[] = [
  {
    id: "fd-link-count",
    reasonGoal:
      "Recognize the same two-way ride even when the names are written in reverse order.",
    secondWatch:
      "A stop can appear only at the right end of a pair. Check both ends before crossing it off the list.",
    skill: "paired-records",
    benchmark: "LT.2.1",
    title: "Reading pairs of stops",
    goal: "Count the stops you can reach in one ride and those that need another route or cannot be reached.",
    opening:
      "A pair lists two stops with a direct ride between them. The ride works in both directions. A neighbor is a stop you can reach in one ride.",
    headline: "One ride or two",
    bridge:
      "Four stops are labeled $A$, $B$, $C$ and $D$. The only pairs are $BA$, $AC$ and $CD$. From $A$ you can go straight to $B$ or $C$. Reaching $D$ takes a change at $C$. Of the three other stops, $3-2=1$ has no direct ride from $A$.",
    method: [
      "Pick the starting stop. Read both ends of each pair because either end can be the start.",
      "For every pair containing that stop, list the other letter. Count each different letter once.",
      "For missing neighbors, count all stops except the start. Subtract the number on your list.",
    ],
    watch:
      "A path through another stop does not give a direct link. Never count the starting stop as its own neighbor.",
    principle:
      "A graph records objects as points called vertices. A link between vertices is an edge. The degree of a vertex counts the edge ends there. With no repeated links or links back to the same stop, it equals the number of neighbors.",
    coach:
      "Draw one dot per name. Ask which dots need lines from the chosen stop.",
    targets: ["neighbors", "missing"],
    make(r, missing) {
      const vs = letters(r, 6),
        focus = vs[0]!,
        k = r(1, 5);
      const near = vs.slice(1, k + 1);
      const es = shuffle(r, [
        ...near.map((v) => pair(r, v, focus)),
        pair(r, vs[1]!, vs[2]!),
        pair(r, vs[3]!, vs[4]!),
      ]);
      return {
        walkthrough: viz.network(
          vs,
          es,
          focus,
          es.filter((e) => e.includes(focus)),
          `Start at ${focus}. Count only touching links.`,
          `${k} of the five other stops are neighbors.${missing ? ` That leaves ${5 - k} without a direct link.` : ""}`,
        ),
        prompt: `There are 6 stops ${edgeList(vs)}. The ${es.length} two-way links are ${edgeList(es)}. Each pair gives the two ends of a link. How many other stops have ${missing ? "no direct" : "a direct"} link to $${focus}$?`,
        answer: missing ? 5 - k : k,
        hint: `Look for $${focus}$ at either end of each of the ${es.length} pairs. Circle the other letter.`,
        explanation: [
          `${k === 1 ? "Only one stop connects" : "These stops connect"} directly to $${focus}$, namely ${edgeList(near)}. The neighbor count is ${k}.`,
          missing
            ? `After excluding the starting stop, there are $6-1=5$ possible neighbors. Subtract the direct neighbors to find the rest, $5-${k}=${5 - k}$.`
            : "Count each other stop just once, even when its name also appears in a different pair.",
        ],
      };
    },
  },
  {
    id: "fd-conflict-plan",
    reasonGoal:
      "Use a group in which every pair conflicts to set a lower limit on the meeting times.",
    secondWatch:
      "Showing that three slots work leaves open the possibility of two. Find a reason two cannot work before claiming three is best.",
    skill: "graph-coloring",
    benchmark: "LT.2.4",
    title: "Proving a timetable is shortest",
    goal: "Show why a schedule works and why fewer meeting times cannot work.",
    opening:
      "Two committees that share a member cannot meet together. A time slot is one period when several committees can meet. To prove a schedule is shortest, show why fewer slots fail and give a schedule that works.",
    headline: "Why fewer meeting times cannot work",
    bridge:
      "If $A$, $B$ and $C$ all conflict with each other, two times cannot work. Put them at three different times. If $D$ conflicts only with $B$, it can join $A$. Four committees can use exactly three slots.",
    method: [
      "Find committees that conflict in every pair. Each needs its own slot, setting a minimum to try.",
      "Assign the others to those slots. Check that the names in every conflicting pair are in different slots.",
      "If the schedule reaches that minimum, it is shortest. Subtract the slots used from the slots available to find the spare slots.",
    ],
    watch:
      "Two committees can share a slot if they have no direct conflict, even when both conflict with a third.",
    principle:
      "Draw a dot for each committee and link pairs that conflict. Each color represents a time slot. A graph coloring assigns a color to each dot so linked dots have different colors. A clique is a group with every pair linked. Its size gives a lower bound, a number of colors below which no coloring works. Some graphs require more colors than their largest clique suggests.",
    coach:
      "Ask for both a reason fewer slots fail and an actual assignment using the claimed minimum.",
    targets: ["slots", "spare"],
    make(r, spare) {
      const vs = letters(r, 6),
        k = r(2, 4),
        groups = Array.from({ length: k }, (_, i) =>
          vs.filter((_, j) => j % k === i),
        );
      const es = shuffle(
        r,
        vs.flatMap((a, i) =>
          vs
            .slice(0, i)
            .flatMap((b, j) =>
              i % k !== j % k && (i < k || r(0, 1)) ? [pair(r, a, b)] : [],
            ),
        ),
      );
      return {
        walkthrough: viz.ledger(
          "One valid schedule",
          "Slot",
          ["Rivals", "Others"],
          groups.map((g, i) => [
            String(i + 1),
            g[0]!,
            g.slice(1).join(", ") || "—",
          ]),
          [
            `${vs.slice(0, k).join(" and ")} conflict in every pair. Each needs its own time.`,
            `Fit the other committees without sharing a slot with a rival.${spare ? ` There are ${5 - k} unused slots.` : ""}`,
          ],
        ),
        prompt: `Six committees ${edgeList(vs)} each meet once. The ${es.length} conflicting ${es.length === 1 ? "pair is" : "pairs are"} ${edgeList(es)}. Each pair must meet at different times. All others may meet together. ${spare ? "Of 5 slots, how many can be left unused at most?" : "How many slots are needed at minimum?"}`,
        answer: spare ? 5 - k : k,
        hint: `Use the ${es.length} ${es.length === 1 ? "pair" : "pairs"} to find committees that all conflict with one another. Each needs its own time.`,
        explanation: [
          `Every pair among ${edgeList(vs.slice(0, k))} conflicts. That forces at least ${k} slots.`,
          `A working schedule is ${groups.map((g, i) => "slot " + (i + 1) + " with " + edgeList(g)).join(", ")}. No listed pair shares a time. ${spare ? `This leaves $5-${k}=${5 - k}$ slots free.` : `The minimum is ${k}.`}`,
        ],
      };
    },
  },

  {
    id: "fd-directed-links",
    reasonGoal:
      "Explain how reversing an arrow changes the counts at its two ends.",
    secondWatch:
      "A route that takes two trips can reach a new stop. Count only the arrows that actually touch the stop in question.",
    skill: "graph-links",
    benchmark: "LT.2.1",
    title: "Which way does a link run?",
    goal: "Count trips that start at a stop or finish there.",
    opening:
      "A one-way trip has a start and a finish. Read an arrow from its tail to its point. Reversing the arrow changes the trip.",
    headline: "The two ends of an arrow",
    bridge:
      "For $A\\to B$, $C\\to B$ and $B\\to D$, two arrows point into $B$. Only one leaves it. The same three arrows give two different counts because arrivals and departures answer different questions.",
    method: [
      "Identify the stop and decide whether you need arrivals or departures.",
      "For arrivals, check the letter at the arrowhead. For departures, check the letter at the tail.",
      "Count the matches. If none point the required way, the count is zero.",
    ],
    watch:
      "A link in the opposite direction counts separately. A trip between two other stops does not count.",
    principle:
      "A directed graph is a network whose links have a direction. At a vertex, or stop, the in-degree counts arriving arrows and the out-degree counts departing arrows. Each arrow adds one to each total across the whole graph.",
    coach: "Reverse one arrow at the chosen stop. Ask how each count changes.",
    targets: ["arrivals", "departures"],
    make(r, out) {
      const stops = letters(r, 5),
        v = stops[0]!;
      const es = shuffle(
        r,
        stops
          .slice(1)
          .map((x) => pair(r, v, x))
          .concat(
            stops[1]! + stops[2]!,
            stops[2]! + stops[3]!,
            stops[3]! + stops[4]!,
          ),
      ).slice(0, r(4, 7));
      const found = es.filter((e) => e[out ? 0 : 1] === v);
      const arrows = (xs: string[]) =>
        edgeList(xs.map((s) => s[0] + "\\to " + s[1]));
      return {
        walkthrough: viz.network(
          stops,
          es,
          v,
          found,
          `Look for arrows ${out ? "leaving" : "entering"} ${v}.`,
          `Count the matching arrows only. There are ${found.length}.`,
          true,
        ),
        prompt: `The ${es.length} one-way links are ${arrows(es)}. How many ${out ? "start" : "end"} at $${v}$?`,
        answer: found.length,
        hint: `Check the ${out ? "first" : "second"} letter in each of the ${es.length} arrows for $${v}$.`,
        explanation: [
          `A trip ${out ? "starts at its first" : "ends at its second"} letter. ${found.length ? "The matching links are " + arrows(found) + "." : "No link matches."}`,
          `The ${out ? "out" : "in"}-degree of $${v}$ is ${found.length}.`,
        ],
      };
    },
  },
  {
    id: "fd-reachable",
    reasonGoal:
      "Explain why following more links cannot reach any new stops once the search ends.",
    secondWatch:
      "A stop with no ride from the start may be one change away. Check the neighbors of newly reached stops too.",
    skill: "graph-components",
    benchmark: "LT.2.1",
    title: "Which stops belong together?",
    goal: "Find how many stops can be reached, including trips with a change of stop.",
    opening:
      "A direct ride takes one link between stops. A route can use several links. A stop is reachable if some route gets you there. You can stay put, so the starting stop counts.",
    headline: "How a trip grows one stop at a time",
    bridge:
      "With links $CD$, $BC$ and $AB$, begin at $A$. You find $B$ at the end of the list. Go back to the beginning. The pair $BC$ brings in $C$, then $CD$ brings in $D$. A fifth stop $E$ with no links stays out.",
    method: [
      "Mark the start. For each two-way link with one marked end, mark its other end.",
      "Repeat until a whole pass adds nothing. Any route to a new stop would have to cross from a marked stop to an unmarked one.",
      "Count the marked stops for the reachable group. Subtract that count from the total for the unreachable group.",
    ],
    watch:
      "A link can be written in either order. Count each stop once, even if several routes reach it.",
    principle:
      "A connected component is a whole group of vertices, or stops, reachable from one another. Following two-way links until no new stop appears finds exactly the component containing the start.",
    coach:
      "Ask which new link would join two separate groups. Then remove one link and check again.",
    targets: ["inside", "outside"],
    make(r, out) {
      const vs = letters(r, 7),
        k = r(1, 6),
        es = shuffle(
          r,
          vs
            .slice(1)
            .flatMap((v, i) => (i + 1 === k ? [] : [pair(r, vs[i]!, v)])),
        );
      return {
        walkthrough: viz.network(
          vs,
          es,
          vs[0]!,
          es.filter((e) => vs.indexOf(e[0]!) < k),
          `Start at ${vs[0]}. Count the starting stop too.`,
          `The reachable group is ${vs.slice(0, k).join(", ")}. The other ${7 - k} cannot be reached.`,
        ),
        prompt: `There are 7 stops ${edgeList(vs)}. The only two-way links are ${edgeList(es)}. Starting at $${vs[0]}$, how many stops ${out ? "cannot be reached" : "can be reached, including the start"}?`,
        answer: out ? 7 - k : k,
        hint: `Mark $${vs[0]}$ among the 7 stops. Scan the list in both directions for links to marked stops.`,
        explanation: [
          `Following all available links from $${vs[0]}$ marks ${edgeList(vs.slice(0, k))}.`,
          `The other stops are ${edgeList(vs.slice(k))}. The requested count is ${out ? 7 - k : k}.`,
        ],
      };
    },
  },
  {
    id: "fd-cycle-skip",
    reasonGoal:
      "Show why a cheap link can add cost without reaching another stop.",
    secondWatch:
      "A skipped link never becomes part of the network. Trace later routes with the accepted links only.",
    skill: "graph-cycles",
    benchmark: "LT.2.5",
    title: "When a cheaper edge closes a loop",
    goal: "Find the cost of the next link that connects separate groups or the first link that would close a loop.",
    opening:
      "A tree joins every stop without a loop. A loop, or cycle, is a route back to the start with no repeated links or other repeated stops. Adding a link between two stops already connected by a route creates a loop.",
    headline: "A cheap link that buys no new connection",
    bridge:
      "Suppose $AB$ costs 2 and $BC$ costs 3. Both are in. The next link $AC$ costs 4, but $A$ already reaches $C$ through $B$. Skip it. A link $CD$ costing 5 brings in a new stop, so accept it.",
    method: [
      "Start with the accepted links and mark every group of stops connected by them.",
      "Test the remaining links from cheapest to most expensive. Trace a route between the two ends using only accepted links.",
      "If a route exists, skip the link. Otherwise accept it and combine the groups. Read the cost of the requested decision.",
    ],
    watch:
      "The next cheapest edge may connect two stops already joined through a third.",
    principle:
      "A spanning tree reaches every vertex, or stop, without a cycle. In a connected network, repeatedly choosing a cheapest link between separate groups gives a spanning tree of minimum total cost. This is Kruskal’s algorithm.",
    coach:
      "Ask the learner to trace the existing route between the ends of the skipped link.",
    targets: ["skip", "join"],
    make(r, join) {
      const [a, b, c, d] = letters(r, 4) as [string, string, string, string],
        x = r(1, 9),
        y = x + r(1, 5),
        z = y + r(1, 5),
        u = z + r(1, 6),
        v = u + r(1, 6);
      const es = shuffle(r, [
        a + c + "=" + z,
        b + d + "=" + u,
        a + d + "=" + v,
      ]);
      return {
        walkthrough: viz.trails(
          { [a]: [-144, 0], [b]: [144, 0], [c]: [0, 92], [d]: [0, -92] },
          [
            { edge: a + b, cost: x },
            { edge: b + c, cost: y },
            { edge: a + c, cost: z },
            { edge: b + d, cost: u },
            { edge: a + d, cost: v },
          ],
          [
            { edge: a + b, cost: x, take: true, why: `Keep ${a + b}.` },
            {
              edge: b + c,
              cost: y,
              take: true,
              why: `Keep ${b + c}. Now ${a} and ${c} are connected through ${b}.`,
            },
            {
              edge: a + c,
              cost: z,
              take: false,
              why: `Skip ${a + c}. Adding it would close a loop.`,
            },
            {
              edge: b + d,
              cost: u,
              take: true,
              why: `Use ${b + d}, the cheaper way to reach ${d}.`,
            },
          ],
          "Solid links are in the tree.",
          join
            ? `The next accepted link costs ${u}.`
            : `The first skipped link costs ${z}.`,
        ),
        prompt: `Build a least-cost tree on 4 stops. Two-way links $${a + b}=${x}$ and $${b + c}=${y}$ are in. The remaining links and costs are ${edgeList(es)}. What is the cost of the next link to ${join ? "accept" : "skip because it closes a cycle"}?`,
        answer: join ? u : z,
        hint: `Trace the route along the links costing ${x} and ${y}. Which of the 4 stops is still separate?`,
        explanation: [
          `The route $${a}$–$${b}$–$${c}$ already connects $${a}$ to $${c}$. Skip $${a + c}$ at cost ${z}. It would add cost without reaching a new stop.`,
          join
            ? `Only $${d}$ is separate. Of its two links, $${b + d}$ costs less because $${u}<${v}$. Accept it at cost ${u}.`
            : `The other two links are more expensive and both reach $${d}$. The first rejected cost is ${z}.`,
        ],
      };
    },
  },
  {
    id: "fd-tree-count",
    reasonGoal:
      "Explain why the two choices of which links to remove can be made independently.",
    secondWatch:
      "Removing two links from one loop can disconnect some stops and leaves the other loop intact. Remove one from each.",
    skill: "tree-counting",
    benchmark: "LT.2.5",
    title: "How many spanning trees?",
    goal: "Count ways to keep every stop connected while breaking two loops.",
    opening:
      "A spanning tree connects all stops without a loop. A ring has one loop. Break it anywhere and the remaining links make a path through all its stops. A second break would separate some stops.",
    headline: "One break in each ring",
    bridge:
      "Join a triangle to a square with a single link. There are three choices of a break on the triangle. Each allows four breaks on the square, making $3\\times4=12$ trees. If one triangle link must stay, there are only $2\\times4=8$.",
    method: [
      "Keep the bridge, the only link between the rings. Removing it would separate them.",
      "Count the links you may remove from each ring. Exclude any link that must stay.",
      "Multiply the two counts. Each choice on one ring can go with every choice on the other.",
    ],
    watch:
      "A bridge is a link whose removal disconnects the network. Never remove the bridge here.",
    principle:
      "For two disjoint cycles, or rings, joined by one bridge, every spanning tree deletes exactly one edge from each cycle. If the numbers of allowed deletions are $a$ and $b$, there are $ab$ trees. Different pairs of deletions leave different trees.",
    coach:
      "Draw two triangles joined by a bridge. List the possible pairs of deletions in a table.",
    targets: ["all", "required"],
    make(r, required) {
      const a = r(3, 11),
        b = r(3, 10);
      return {
        walkthrough: viz.twin(a, b, required),
        prompt: `Two disjoint rings have ${a} and ${b} distinct edges. A single bridge joins them. There are no other edges. How many spanning trees are possible${required ? " if a particular edge of the first ring must stay" : ""}?`,
        answer: (a - Number(required)) * b,
        hint: `List deletions on the ${a}-edge ring${required ? ", keeping the required edge" : ""}. Then consider the ${b}-edge ring.`,
        explanation: [
          `Keep the bridge. Break each ring once to remove its cycle without losing connectivity.`,
          `There are ${a - Number(required)} choices on the first ring and ${b} on the second. The count is $${a - Number(required)}\\times ${b}=${(a - Number(required)) * b}$.`,
        ],
      };
    },
  },
  {
    id: "fd-decision-leaves",
    reasonGoal:
      "Predict how many new endings appear when one ending becomes a question.",
    secondWatch:
      "An extra split replaces an ending. Subtract the old ending before adding the two new ones.",
    skill: "rooted-trees",
    benchmark: "LT.2.5",
    title: "Leaves and decisions",
    goal: "Count all possible outcomes or all the question points in a branching diagram.",
    opening:
      "Draw a question at the start of a diagram. Give it two branches, yes and no. Each branch can end at an outcome or lead to another question. An outcome with no branches is called a leaf.",
    headline: "What one extra question changes",
    bridge:
      "Two questions on every path give $2\\times2=4$ outcomes. We write $2^2$ for two factors of 2. Doubling at each of $d$ levels gives $2^d$ outcomes. The diagram has one starting question and two more, one after each first answer. Replacing one outcome with a question removes one leaf and adds two. You gain one question and one leaf.",
    method: [
      "Begin with one possible path. Double the number once for each level where every path splits.",
      "Add one leaf for each extra split. The old leaf becomes a question, so the net gain is one.",
      "For the number of question points, subtract one from the final leaf count.",
    ],
    watch:
      "Count all question nodes in the tree separately from the questions asked on a single trip through it.",
    principle:
      "A binary decision tree here has exactly two branches at each question. Starting with one leaf and no questions, every split increases both counts by one. So the number of leaves always exceeds the number of questions by one.",
    coach:
      "Draw a tree with two levels of questions. Split just one of its leaves and recount.",
    targets: ["outcomes", "questions"],
    make(r, questions) {
      const d = r(2, 6),
        n = 2 ** d,
        k = r(1, n - 1),
        ans = n + k - Number(questions);
      return {
        walkthrough: viz.split(d, k, questions),
        prompt: `A binary decision tree asks ${d} yes-or-no questions on every path. All answer sequences are possible. At ${k} distinct leaves add one more yes-or-no question each. How many ${questions ? "question nodes" : "leaves"} are in the whole new tree?`,
        answer: ans,
        hint: `Double the number of paths at each of the first ${d} levels. Examine what one of the ${k} new splits adds.`,
        explanation: [
          `At first there are $2^{${d}}=${n}$ leaves. Each split replaces one leaf with two, giving $${n}+${k}=${n + k}$ leaves.`,
          questions
            ? `There is one fewer question node than leaves, giving ${ans} question nodes.`
            : `Each final path ends in one leaf, so there are ${ans} outcomes.`,
        ],
      };
    },
  },
  {
    id: "fd-planar-faces",
    reasonGoal:
      "Explain why one extra road between connected towns creates one new region.",
    secondWatch:
      "The space outside all the roads is also a face. Leave it out when the question asks only for enclosed regions.",
    skill: "graph-structure",
    benchmark: "LT.2.1",
    title: "Regions of a flat map",
    goal: "Find the number of roads or enclosed regions on a map.",
    opening:
      "Imagine connecting towns with roads that never cross between towns. A road reaching a new town creates no enclosed region. Once all towns connect, each extra road between them splits a region into two.",
    headline: "When a road encloses a region",
    bridge:
      "Three roads can join four towns in a chain. A fourth can close a square, enclosing one region. A fifth across a diagonal splits the square into two. The space outside the square is still one unbounded region.",
    method: [
      "Connect all towns without a loop. Start with one town and add one road for each other town.",
      "Each road beyond this count encloses one more region. Subtract the starting count from all roads to find the enclosed regions.",
      "If the region count is given, add it to the starting count to recover the number of roads.",
    ],
    watch:
      "Check that the drawing is connected and that no two roads cross away from a vertex.",
    principle:
      "For a connected drawing with no crossings, let $V$ count towns and $E$ count roads. There are $E-(V-1)$ enclosed regions. Counting the outside as well gives $F=E-V+2$ regions in all. This is Euler’s formula.",
    coach:
      "Draw a polygon and add one diagonal at a time. Ask which counts change.",
    targets: ["interior", "edges"],
    make(r, edges) {
      const n = r(5, 20),
        f = r(1, n - 2),
        e = n - 1 + f;
      return {
        walkthrough: viz.planar(n, f),
        prompt: `A connected map has ${n} towns. Roads meet only at towns. ${edges ? `It encloses ${f} ${f === 1 ? "region" : "regions"}. How many roads are there?` : `Its ${e} roads enclose how many regions? Exclude the outside.`}`,
        answer: edges ? e : f,
        hint: `How many roads connect ${n} towns without enclosing any region?`,
        explanation: [
          `A tree on ${n} towns has ${n - 1} roads and no enclosed regions.`,
          edges
            ? `Each enclosed region takes one extra road. Add them to get $${n - 1}+${f}=${e}$ roads.`
            : `Each extra road encloses one region. Subtract the starting count to get $${e}-${n - 1}=${f}$ ${f === 1 ? "enclosed region" : "enclosed regions"}.`,
        ],
      };
    },
  },
  {
    id: "fd-bipartite",
    reasonGoal:
      "Use one row per student to show why multiplication counts each possible pair once.",
    secondWatch:
      "The number of pairs already linked matters only when finding the missing links. Include those pairs in the full count.",
    skill: "graph-structure",
    benchmark: "LT.2.1",
    title: "Two groups of vertices",
    goal: "Find how many student and project pairs are possible and how many are missing.",
    opening:
      "Put students down the side of a table and projects across the top. A mark in one cell means that student joined that project. A blank cell means the link is missing. A network with links only between two groups is a bipartite graph. It is complete when every cross-group pair has a link.",
    headline: "One cell for each possible link",
    bridge:
      "With three students and four projects, the table has $3\\times4=12$ cells. If eight cells are marked, $12-8=4$ links are missing. Counting by rows already counts each pair once.",
    method: [
      "Count how many members of the second group one member of the first can join.",
      "Multiply by the size of the first group to count all possible links.",
      "If asked how many more are possible, subtract the number already present.",
    ],
    watch:
      "Do not halve the product. Each pair has exactly one endpoint in the first group.",
    principle:
      "A bipartite graph has two groups of vertices, or dots, and every edge joins opposite groups. A complete bipartite graph has every possible pair linked once. Groups of sizes $m$ and $n$ give $mn$ links.",
    coach:
      "Arrange people down a table and projects across it. Ask how a marked cell corresponds to a link.",
    targets: ["capacity", "missing"],
    make(r, left) {
      const m = r(2, 11),
        n = r(3, 12),
        k = r(1, m * n - 1);
      return {
        walkthrough: viz.bars(
          "Student and project links",
          [
            ["Possible", m * n],
            ["Present", k],
            ["Missing", m * n - k],
          ],
          [
            `Each of ${m} students can join ${n} projects, giving ${m * n} possible pairs.`,
            k === 1
              ? "One pair is already linked."
              : `${k} pairs are already linked.`,
            m * n - k === 1
              ? "One pair is missing."
              : `${m * n - k} pairs are missing.`,
          ],
        ),
        prompt: `Each of ${m} students can join each of ${n} projects once. There ${k === 1 ? "is" : "are"} ${k} student-project ${k === 1 ? "link" : "links"}. ${left ? "How many more links are needed to connect every student to every project?" : "How many links would the complete bipartite graph contain?"}`,
        answer: m * n - (left ? k : 0),
        hint: `Give each of the ${m} students a row with ${n} possible projects.`,
        explanation: [
          `Each student has ${n} possible links. There are $${m}\\times${n}=${m * n}$ possible pairs.`,
          left
            ? `Subtract the existing links to get the number missing, $${m * n}-${k}=${m * n - k}$.`
            : "Every student–project pair has exactly one link in the complete bipartite graph. The links already present are part of that total.",
        ],
      };
    },
  },
  {
    id: "fd-circuit",
    reasonGoal:
      "Explain why counting all the links at every stop counts each link twice.",
    secondWatch:
      "Visiting all stops can leave links unused. Check whether the trip must cover every stop or every link.",
    skill: "graph-traversal",
    benchmark: "LT.2.2",
    title: "Visit every stop or use every edge?",
    goal: "Count the steps in a round trip that visits every stop once or uses every link once.",
    opening:
      "Draw a dot, called a vertex, for each stop. A link between stops is an edge. A closed trip starts and ends at the same stop. Visiting every stop once is one challenge. Using every link once is another. The first counts departures from stops. The second counts distinct links.",
    headline: "Counting departures or counting links",
    bridge:
      "With five stops around a circle and every pair linked, a trip around the outside takes five links. Each stop has four links touching it. That gives $5\\times4=20$ link ends, so there are $20\\div2=10$ links to cover in the second challenge.",
    method: [
      "Check whether the rule applies to stops or to links.",
      "For stops, list each once and return to the start. Each stop contributes one departure.",
      "For links, multiply the number of stops by the number of neighbors per stop. Divide by two because each link touches two stops.",
    ],
    watch:
      "Returning to the starting stop is the last move. Include that link in the count.",
    principle:
      "A Hamiltonian cycle visits each vertex once before returning to the start. An Euler circuit uses every edge once and ends where it started. Here there are at least three stops. For an odd number of stops with every pair linked, every stop has an even number of links. They can be paired into arrivals and departures, and the connected network admits an Euler circuit.",
    coach:
      "Draw five stops with every pair joined. Trace a five-link tour and then find the unused links.",
    targets: ["vertex-tour", "edge-tour"],
    make(r, edges) {
      const n = 2 * r(2, 12) + 1,
        k = (n * (n - 1)) / 2;
      return {
        walkthrough: viz.circuit(n, edges),
        prompt: `Every pair of ${n} stops has exactly one two-way link. Starting and ending at the same stop, how many links do you traverse if you ${edges ? "use every link exactly once" : "visit each stop exactly once before returning"}?`,
        answer: edges ? k : n,
        hint: `Each of the ${n} stops has one link to every other stop. Does ${edges ? "every link need to be used" : "each stop need just one departure"}?`,
        explanation: edges
          ? [
              `Every stop has $${n}-1=${n - 1}$ links. Since this is even, each arrival can be paired with a departure. All stops connect, so a closed tour using every link once exists.`,
              `Each link contributes two ends. Count all ends and halve the result to get $${n}\\times${n - 1}\\div 2=${k}$ links.`,
            ]
          : [
              `Travel through the ${n} stops in any order. Every pair is linked, so each move is possible.`,
              `Leave each stop once, including the last one to return to the start. That gives ${n} moves.`,
            ],
      };
    },
  },
  {
    id: "fd-color-ring",
    reasonGoal:
      "Explain why the last meeting or region can force a third choice.",
    secondWatch:
      "A ring with an odd number of places cannot alternate two choices all the way around. Reserve a third for the last place.",
    skill: "graph-coloring",
    benchmark: "LT.2.4",
    title: "Color conflicts around a ring",
    goal: "Choose the fewest colors or meeting times that keep neighbors different.",
    opening:
      "Think of each meeting time as a color. Give neighboring committees different colors so they can share a member. The same rule works for neighboring regions on a map.",
    headline: "Why the last pair matters",
    bridge:
      "Around four positions, red, blue, red, blue works even when you join the ends. Try five positions. The fifth would be red beside the first red. A third color fixes the clash. A center touching all five must avoid all three colors.",
    method: [
      "Alternate two colors around the ring. At least two are needed because neighbors touch.",
      "Check the last against the first. With an odd number of positions, the last needs a third color.",
      "If a center touches every position, add one more color. Check whether the question includes a center.",
    ],
    watch:
      "Explain why fewer colors fail. Check the closing link and every link to the center.",
    principle:
      "A cycle is a closed chain of distinct vertices, or dots, linked in order. An even cycle needs exactly two colors. An odd cycle needs exactly three. Adding a center linked to every dot raises either minimum by one.",
    coach:
      "Have the student try two colors on a pentagon and a hexagon. Show where the difference appears.",
    targets: ["map", "committees"],
    make(r, clubs) {
      const n = r(3, 21),
        hub = !!r(0, 1),
        k = 2 + (n % 2) + Number(hub);
      return {
        walkthrough: viz.cycle(n, hub, clubs),
        prompt: clubs
          ? `In a ring of ${n} committees, each shares members only with its two neighbors${hub ? " and one extra committee that shares members with all ring committees" : ""}. Committees sharing members must meet at different times. What is the fewest time slots needed?`
          : `A map has ${n} regions in a ring. Each borders only its two neighbors${hub ? " and a central region bordering the whole ring" : ""}. What is the fewest colors needed so bordering regions differ?`,
        answer: k,
        hint: `Alternate two ${clubs ? "time slots" : "colors"} around the ${n} positions. Compare the last with the first.`,
        explanation: [
          `The ring length ${n} is ${n % 2 ? "odd. Alternating two fails at the last link, but a third color on the last position works" : "even. Two colors alternate around the entire ring, and neighbors cannot share one"}.`,
          `${hub ? "The extra vertex touches every ring color, so it needs one more. " : ""}The minimum is ${k} ${clubs ? "time slots" : "colors"}.`,
        ],
      };
    },
  },
  {
    id: "fd-critical-join",
    reasonGoal:
      "Tell when delaying one job leaves the start of testing unchanged.",
    secondWatch:
      "A duration tells how long a job takes. Add it to the actual start time before comparing finishes.",
    skill: "project-timing",
    benchmark: "LT.2.3",
    title: "When tasks must wait",
    goal: "Find when a test can start and finish after a delay to one job.",
    opening:
      "A timeline with one bar per job is called a Gantt chart. The left end shows when a job starts and the right end shows when it finishes. Jobs on different rows may run at the same time.",
    headline: "Two clocks running at once",
    bridge:
      "One job starts at hour 1 and takes 4 hours. A delay of 2 hours moves its finish to $1+2+4=7$. Another job finishes at hour 6. Testing must wait until hour 7. A 3-hour test ends at hour $7+3=10$.",
    method: [
      "Add the delay to the first start time. Add the job length to find its new finish.",
      "Find the second finish independently. Testing starts at the later finish, when both jobs are done.",
      "For the end of testing, add its duration to that later finish.",
    ],
    watch: "Do not add durations for jobs happening at the same time.",
    principle:
      "If jobs finish at times $a$ and $b$, the notation $\\max(a,b)$ means the later time. A test of length $t$ that starts as soon as both finish ends at $\\max(a,b)+t$. This assumes the test needs no other resources that cause a delay.",
    coach:
      "Draw both bars on the same time axis. Shift the first one hour at a time and find the first delay that changes the finish.",
    targets: ["start", "finish"],
    make(r, end) {
      const [a, b, c, d, e, f] = [
        r(0, 5),
        r(2, 8),
        r(1, 6),
        r(2, 8),
        r(1, 5),
        r(1, 5),
      ] as const;
      const t = Math.max(a + b + e, c + d);
      return {
        walkthrough: viz.agenda(a + e, b, c, d, f, false, "hours", e),
        prompt: `On a Gantt chart, one task starts at hour ${a} and lasts ${b} hours. Another starts at hour ${c} and lasts ${d} hours. The first task starts ${e} hour${e === 1 ? "" : "s"} late. A final ${f}-hour test begins as soon as both finish. At what hour does the test ${end ? "end" : "begin"}?`,
        answer: t + (end ? f : 0),
        hint: `Move the first bar from hour ${a} by ${e} hour${e === 1 ? "" : "s"}. Keep its length at ${b} hours.`,
        explanation: [
          `The tasks finish at hours $${a}+${e}+${b}=${a + b + e}$ and $${c}+${d}=${c + d}$.`,
          end
            ? `Testing runs from hour ${t} to hour $${t}+${f}=${t + f}$.`
            : `Both tasks must be complete, so testing begins at the later finish time, hour ${t}.`,
        ],
      };
    },
  },
  {
    id: "fd-route-via",
    reasonGoal: "Decide how much distance the shorter route saves.",
    secondWatch:
      "For a difference, subtract the two complete lengths. Subtracting one part of each route can miss a longer part later on.",
    skill: "route-length",
    benchmark: "LT.2.2",
    title: "Comparing paths",
    goal: "Compare the lengths of two routes made of several parts.",
    opening:
      "A route can have several parts, called segments. To find the length of one trip, add only the segments that belong to that route.",
    headline: "Keep each route together",
    bridge:
      "A path with parts of 7 and 6 km totals $7+6=13$ km. Another with parts of 4, 3 and 5 km totals $4+3+5=12$ km. The path with more parts is shorter by $13-12=1$ km.",
    method: [
      "Make a separate list of lengths for each route. Check that all lengths use the same unit.",
      "Add within each list and compare the totals. Use the smaller total for the shorter route.",
      "To find how far apart the lengths are, subtract the smaller total from the larger.",
    ],
    watch:
      "The path containing the shortest single link can still cost more overall.",
    principle:
      "If two route lengths are $a$ and $b$, the difference in length is $|a-b|$. The bars mean the distance between the totals on a number line. It is zero if both routes have the same length.",
    coach:
      "Ask the learner to point to the start and finish of each path before comparing their lengths.",
    targets: ["distance", "difference"],
    make(r, gap) {
      const x = [r(2, 17), r(2, 19)],
        y = [r(2, 11), r(1, 12), r(1, 10)],
        a = total(x),
        b = total(y);
      return {
        walkthrough: viz.segments(
          "Distance in kilometers",
          [x.join(" + ") + " = " + a, y.join(" + ") + " = " + b],
          [x, y],
          [
            `The first path totals ${a} km.`,
            `The second totals ${b} km. ${gap ? `The gap is ${Math.abs(a - b)} km.` : `The minimum is ${Math.min(a, b)} km.`}`,
          ],
        ),
        prompt: `Two paths join the same stops. Their segment lengths in km are ${x.join(" and ")} on the first and ${y.join(", ")} on the second. ${gap ? "How many km apart are their total lengths?" : "What is the minimum length in km among these two paths?"}`,
        answer: gap ? Math.abs(a - b) : Math.min(a, b),
        hint: `Add ${x[0]} and ${x[1]} for the first path. Keep the other segments separate.`,
        explanation: [
          `The distances are $${x.join("+")}=${a}$ and $${y.join("+")}=${b}$ km.`,
          gap
            ? `The difference is $${Math.max(a, b)}-${Math.min(a, b)}=${Math.abs(a - b)}$ km.`
            : `Compare the totals. The minimum is ${Math.min(a, b)} km.`,
        ],
      };
    },
  },
];
