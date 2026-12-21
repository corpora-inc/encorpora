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
    skill: "paired-records",
    benchmark: "LT.2.1",
    title: "Reading pairs of stops",
    goal: "Count direct links from one stop or count the stops with no direct link to it.",
    opening:
      "Each pair of names records one two-way link. Look for the chosen name on either side of a pair.",
    method: [
      "Circle every pair that includes the chosen stop. The other name in each circled pair is a neighbor.",
      "Count the neighbors. To count missing neighbors, start with all other stops and take away the neighbors.",
    ],
    watch:
      "A path through another stop does not give a direct link. Never count the starting stop as its own neighbor.",
    principle:
      "In a graph with no loops or repeated links, the degree of a vertex is its number of distinct neighbors.",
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
    skill: "graph-coloring",
    benchmark: "LT.2.4",
    title: "Proving a timetable is shortest",
    goal: "Build a timetable from a list of conflicts and find a matching lower bound.",
    opening:
      "A pair on a conflict list cannot meet at the same time. A group of committees that all conflict with each other needs a different time for every member.",
    method: [
      "Look for the largest group in which every pair conflicts. Count the slots that this group needs.",
      "Try to fit the other committees into those slots. Check every conflicting pair against your schedule.",
    ],
    watch:
      "Two committees can share a slot if they have no direct conflict, even when both conflict with a third.",
    principle:
      "A set of pairwise adjacent vertices is called a clique. Its size is a lower bound on the number of colors. A valid coloring using that many proves minimality.",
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
            `${vs.slice(0, k).join(", ")} all conflict. Each needs its own time.`,
            `Fit the other committees without sharing a slot with a rival.${spare ? ` There are ${5 - k} unused slots.` : ""}`,
          ],
        ),
        prompt: `Six committees ${edgeList(vs)} each meet once. The ${es.length} conflicting ${es.length === 1 ? "pair is" : "pairs are"} ${edgeList(es)}. Each pair must meet at different times. All others may meet together. ${spare ? "Of 5 slots, how many can be left unused at most?" : "How many slots are needed at minimum?"}`,
        answer: spare ? 5 - k : k,
        hint: `Use the ${es.length} ${es.length === 1 ? "pair" : "pairs"} to find committees that all conflict with one another. Each needs its own time.`,
        explanation: [
          `The committees ${edgeList(vs.slice(0, k))} all conflict with each other. That forces at least ${k} slots.`,
          `A working schedule is ${groups.map((g, i) => "slot " + (i + 1) + " with " + edgeList(g)).join(", ")}. No listed pair shares a time. ${spare ? `This leaves $5-${k}=${5 - k}$ slots free.` : `The minimum is ${k}.`}`,
        ],
      };
    },
  },

  {
    id: "fd-directed-links",
    skill: "graph-links",
    benchmark: "LT.2.1",
    title: "Which way does a link run?",
    goal: "Count incoming or outgoing links at one stop.",
    opening:
      "Each dot is a stop, called a vertex. Each link is an edge. An arrow allows travel only toward its tip.",
    method: [
      "Read each arrow as a trip from the first letter to the second.",
      "For arrivals, count the trips ending at the chosen stop. For departures, count the trips starting there.",
    ],
    watch:
      "A link in the opposite direction counts separately. A trip between two other stops does not count.",
    principle:
      "In a directed graph, in-degree counts edges ending at a vertex. Out-degree counts edges starting there.",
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
    skill: "graph-components",
    benchmark: "LT.2.1",
    title: "Which stops belong together?",
    goal: "Find every stop reachable by following links in either direction.",
    opening:
      "Start at one stop and follow links as far as possible. All the stops you can reach, including your starting stop, form its connected component.",
    method: [
      "Mark the starting stop. Read each link as a pair of endpoints.",
      "If one end is marked, mark the other. Repeat until a full pass adds no marks.",
    ],
    watch:
      "A link can be written in either order. Count each stop once, even if several routes reach it.",
    principle:
      "Two vertices belong to the same component exactly when a path connects them. An isolated vertex forms a component by itself.",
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
    skill: "graph-cycles",
    benchmark: "LT.2.5",
    title: "When a cheaper edge closes a loop",
    goal: "Identify the link that closes a loop and the one that joins the remaining stop.",
    opening:
      "A cycle is a trip that ends where it began without repeating a link or an intermediate stop. Building a link between stops already connected creates a cycle.",
    method: [
      "Mark the stops joined by the accepted links. Check both endpoints of each unused link in price order.",
      "Skip a link inside one group. Accept the first link joining separate groups.",
    ],
    watch:
      "The next cheapest edge may connect two stops already joined through a third.",
    principle:
      "A tree connects all vertices without a cycle. A minimum spanning tree has the smallest total weight among these trees. A cheapest edge joining different current components is safe when building in increasing weight order.",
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
          `The route $${a}$–$${b}$–$${c}$ already connects $${a}$ to $${c}$. Skip $${a + c}$ at cost ${z}.`,
          join
            ? `Only $${d}$ is separate. Of its two links, $${b + d}$ costs less because $${u}<${v}$. Accept it at cost ${u}.`
            : `The other two links are more expensive and both reach $${d}$. The first rejected cost is ${z}.`,
        ],
      };
    },
  },
  {
    id: "fd-tree-count",
    skill: "tree-counting",
    benchmark: "LT.2.5",
    title: "How many spanning trees?",
    goal: "Count the ways to keep all stops connected without a loop.",
    opening:
      "A spanning tree keeps all the stops connected with no loop. In a single ring of trails, removing any one trail leaves a path through every stop.",
    method: [
      "Find the two rings. The only link between them must stay or the groups separate.",
      "Remove exactly one edge per ring. For each choice on the first ring, count every choice on the second.",
    ],
    watch:
      "A bridge is a link whose removal disconnects the network. Never remove the bridge here.",
    principle:
      "When two simple cycles are joined by one bridge, spanning trees correspond one-to-one with pairs of deleted cycle edges.",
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
    skill: "rooted-trees",
    benchmark: "LT.2.5",
    title: "Leaves and decisions",
    goal: "Count outcomes and questions in a branching decision tree.",
    opening:
      "Start at one point, called the root. A question has two branches, one for each answer. A final outcome with no branches is a leaf.",
    method: [
      "Count the original outcomes by doubling once per level.",
      "Changing a leaf into a question removes one outcome and adds two. Count that net change for each new question.",
    ],
    watch:
      "Count all question nodes in the tree separately from the questions asked on a single trip through it.",
    principle:
      "A finite rooted tree where every internal node has two children has one more leaf than internal nodes. Expanding a leaf adds one to both counts.",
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
    skill: "graph-structure",
    benchmark: "LT.2.1",
    title: "Regions of a flat map",
    goal: "Recover a missing count of regions or links in a connected plane drawing.",
    opening:
      "Draw roads that meet only at towns. Roads split the page into regions called faces. The space outside the drawing is also a face.",
    method: [
      "Count the outside face. A connected drawing with no loop has one face and one fewer edge than vertices.",
      "Each extra edge splits a face in two. Match the number of extra edges to the number of enclosed faces.",
    ],
    watch:
      "Check that the drawing is connected and that no two roads cross away from a vertex.",
    principle:
      "Euler’s formula for a finite connected plane graph is $V-E+F=2$. Here $V$ counts vertices, $E$ edges and $F$ faces including the outside.",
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
          `Each added road creates one enclosed region. Here $${n - 1}+${f}=${e}$, giving ${edges ? e : f} ${edges ? "roads" : f === 1 ? "enclosed region" : "enclosed regions"}.`,
        ],
      };
    },
  },
  {
    id: "fd-bipartite",
    skill: "graph-structure",
    benchmark: "LT.2.1",
    title: "Two groups of vertices",
    goal: "Count links or missing links when each joins opposite groups.",
    opening:
      "A graph is bipartite when its vertices split into two groups and every link crosses between the groups. A complete bipartite graph includes every possible crossing pair.",
    method: [
      "Match one member of the first group with each member of the second.",
      "Repeat for every first-group member. Subtract the links already present when asked how many to add.",
    ],
    watch:
      "Do not halve the product. Each pair has exactly one endpoint in the first group.",
    principle:
      "Two groups of sizes $m$ and $n$ allow $mn$ distinct undirected edges between them, with at most one edge per pair.",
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
            `${k} pairs are already linked.`,
            `The unfilled part has ${m * n - k} pairs.`,
          ],
        ),
        prompt: `Each of ${m} students can join each of ${n} projects once. There ${k === 1 ? "is" : "are"} ${k} student-project ${k === 1 ? "link" : "links"}. ${left ? "How many more links complete the graph?" : "How many links does the complete graph contain?"}`,
        answer: m * n - (left ? k : 0),
        hint: `Give each of the ${m} students a row with ${n} possible projects.`,
        explanation: [
          `Each student has ${n} possible links. There are $${m}\\times${n}=${m * n}$ possible pairs.`,
          left
            ? `Subtract the existing links to get the number missing, $${m * n}-${k}=${m * n - k}$.`
            : "The complete graph contains those pairs whether the links already exist or have to be added.",
        ],
      };
    },
  },
  {
    id: "fd-circuit",
    skill: "graph-traversal",
    benchmark: "LT.2.2",
    title: "Visit every stop or use every edge?",
    goal: "Distinguish a Hamiltonian circuit from a closed Euler trail in a complete graph.",
    opening:
      "A Hamiltonian circuit visits every vertex once before returning to the start. An Euler circuit uses every edge once and returns to the start. It may revisit vertices.",
    method: [
      "Check the requirement. A trip visiting every stop exactly once before returning makes one departure per stop.",
      "For an edge tour, count all the pairs. Each arrival needs a departure, so every degree must be even.",
    ],
    watch:
      "Returning to the starting stop is the last move. Include that link in the count.",
    principle:
      "A connected graph with edges has an Euler circuit exactly when every degree is even. In a complete graph with at least three vertices, visiting the vertices in any order and returning always gives a Hamiltonian circuit.",
    coach:
      "Draw five stops with every pair joined. Trace a five-link tour and then find the unused links.",
    targets: ["vertex-tour", "edge-tour"],
    make(r, edges) {
      const n = 2 * r(2, 12) + 1,
        k = (n * (n - 1)) / 2;
      return {
        walkthrough: viz.circuit(n, edges),
        prompt: `Every pair of ${n} stops has exactly one two-way trail. Starting and ending at the same stop, how many trails do you traverse if you ${edges ? "use every trail exactly once" : "visit each stop exactly once before returning"}?`,
        answer: edges ? k : n,
        hint: `Each of the ${n} stops has one link to every other stop. Does ${edges ? "every link need to be used" : "each stop need just one departure"}?`,
        explanation: [
          `A circuit through the ${n} stops once has ${n} departures. A complete edge tour is possible because the network is connected and each degree is even at ${n - 1}.`,
          `Each link has two ends, so a tour using every trail once takes $${n}\\times${n - 1}/2=${k}$ moves. This task asks for ${edges ? k : n} moves.`,
        ],
      };
    },
  },
  {
    id: "fd-color-ring",
    skill: "graph-coloring",
    benchmark: "LT.2.4",
    title: "Color conflicts around a ring",
    goal: "Find the fewest colors or meeting times that avoid every conflict.",
    opening:
      "Draw one dot per region or committee. Join two dots when they must differ. A coloring assigns different colors to joined dots. A meeting time can play the role of a color.",
    method: [
      "Follow the outer ring, alternating two colors. Check whether the last color conflicts with the first.",
      "If the ring has odd length, give the last dot a third color. Then use a new color for anything joined to the whole ring.",
    ],
    watch:
      "A solution needs a reason fewer colors fail. Check the closing link and every link to the center.",
    principle:
      "An even cycle needs two colors. An odd cycle needs three because two cannot alternate through the last edge. A vertex adjacent to every cycle vertex needs another color.",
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
    skill: "project-timing",
    benchmark: "LT.2.3",
    title: "When tasks must wait",
    goal: "Compute a start or finish time after parallel work and a delay.",
    opening:
      "In a Gantt chart each bar runs from a task’s start time to its finish time. A task that needs two earlier jobs must wait for the later finish.",
    method: [
      "Read the start of each bar and add its length. Apply any delay to the affected bar.",
      "Take the later finish as the next start. Add the last duration only when finding the project finish.",
    ],
    watch: "Do not add durations for jobs happening at the same time.",
    principle:
      "With enough workers, the earliest start of a task is the largest finish time among its required predecessors. A longest chain of dependent tasks determines the project duration.",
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
    skill: "route-length",
    benchmark: "LT.2.2",
    title: "Comparing paths",
    goal: "Choose a shorter path and measure the saving.",
    opening:
      "A path is a sequence of linked vertices without repeats. Its length is the sum of the lengths of the links you actually take.",
    method: [
      "Start at the same point for both paths. Trace each path to its destination and total only its links.",
      "Compare the two totals. Subtract the shorter from the longer to find the saving.",
    ],
    watch:
      "The path containing the shortest single link can still cost more overall.",
    principle:
      "With positive link lengths, revisiting a vertex creates a detour that can be removed to shorten a trip.",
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
