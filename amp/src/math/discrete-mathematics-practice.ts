import { discreteNoLink, discreteSenses } from "../content/discrete-glossary";
import * as viz from "./discrete-visual";
import type { Scene } from "./scene/spec";
type Illustrated = Surface & { walkthrough: Scene };
import entries from "../content/discrete-mathematics.json";
import { chainFamily, dispatch, numberSurface, pick } from "./chain-kit";
import { defineAxis, type Random } from "./variation/axes";
import type { Surface } from "./variation/compose";
import type { TemplateMetadata } from "./contracts";

// The manuscript uses plain labels. In AMP each vertex, option and
// variable is a math span. Preserve the article at the start of a sentence.
export function discreteNotation(text: string) {
  return text.replace(
    /\$[^$]+\$|\b(?:[A-F]{1,3}|[MPQXYnrkx])\b/g,
    (name, offset) => {
      if (name.startsWith("$")) return name;
      if (
        name === "A" &&
        (offset === 0 || /[.?!] $/.test(text.slice(0, offset))) &&
        !/^A(?: earns| has|>)/.test(text.slice(offset))
      )
        return name;
      return "$" + name + "$";
    },
  );
}
function item(
  walkthrough: Scene,
  prompt: string,
  answer: number,
  hint: string,
  ...explanation: string[]
) {
  return {
    walkthrough,
    ...numberSurface({
      prompt: discreteNotation(prompt),
      answer: String(answer),
      hint: discreteNotation(hint),
      explanation: explanation.map(discreteNotation),
    }),
  };
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const range = (length: number) => Array.from({ length }, (_, i) => i);
function task(
  first: string,
  second: string,
  make: (r: Random, alternate: boolean) => Illustrated,
) {
  return { first, second, make };
}
function graph(r: Random) {
  const points = [..."ABCDEF"];
  const edges = points.flatMap((a, i) =>
    points
      .slice(i + 1)
      .filter((_, j) => !j || r(0, 3) === 0)
      .map((b) => a + b),
  );
  const degrees = points.map((p) => edges.filter((e) => e.includes(p)).length);
  return { points, edges, degrees };
}

function network(r: Random) {
  const weights = [r(1, 8), r(2, 10), r(1, 9), r(3, 12), r(4, 16)];
  const edges = ["AB", "BD", "AC", "CD", "AD"].map((edge, i) => ({
    edge,
    cost: weights[i]!,
  }));
  const prompt = `The only trails run both ways. Lengths in km are ${edges.map((e) => e.edge + " " + e.cost).join(", ")}. `;
  return { edges, weights, prompt };
}
function roles(ordered: boolean) {
  return task("open", "reserved", (r, fixed) => {
    const n = r(6, 18),
      k = r(3, 5),
      places = k - Number(fixed);
    const choices = range(places).map((i) => n - Number(fixed) - i);
    const ways = choices.reduce((a, b) => a * b);
    const arrangements = range(places)
      .map((i) => i + 1)
      .reduce((a, b) => a * b);
    const prompt = ordered
      ? `${n} runners finish without ties. How many lists of the top ${k} in order are possible${fixed ? " if Lee is known to finish first" : ""}?`
      : `How many different teams of ${k} can be chosen from ${n} people${fixed ? " if Lee must be included" : ""}? All members have the same role.`;
    return item(
      viz.ledger(
        ordered ? "Ordered places" : "Choosing a team",
        fixed ? "Open" : "Place",
        ["Choices", "Lists"],
        choices.map((v, i) => [
          String(i + 1),
          v,
          String(choices.slice(0, i + 1).reduce((x, y) => x * y)),
        ]),
        [
          "Each new place has one fewer candidate.",
          ordered
            ? "Multiply the choices. Swapping two runners changes the list."
            : `Each team appears ${arrangements} times. Divide the last count by ${arrangements}.`,
        ],
      ),
      prompt,
      ordered ? ways : ways / arrangements,
      ordered
        ? `Begin with ${n} runners. Count the available runners for each unfilled place.`
        : `Set up ${k} places from ${n} candidates. Start with the open places. How often would an ordered list repeat one group?`,
      `${fixed ? "Set Lee aside. " : ""}Fill ${places} places from ${choices[0]} people. There are $${choices.join("\\times ")}=${ways}$ ordered lists.`,
      ordered
        ? `Swapping any two runners in open places changes their ranks. Keep all ${ways} lists.`
        : `Each team occurs ${places === 2 ? "twice" : arrangements + " times"}, once per ordering of the ${places} new members. Divide to get $${ways}\\div ${arrangements}=${ways / arrangements}$ teams.`,
    );
  });
}
const tasks = {
  "dm-vertex-degree": task("degree", "distance", (r, distance) => {
    const { edges, points } = graph(r),
      start = pick(r, points),
      end = pick(
        r,
        points.filter((p) => p !== start),
      );
    const intro = `A network has exactly these two-way links: ${edges.join(", ")}. `;
    const incident = edges.filter((e) => e.includes(start));
    if (!distance)
      return item(
        viz.network(
          points,
          edges,
          start,
          incident,
          `Find ${start} on the diagram.`,
          `Only links meeting ${start} count. There are ${incident.length}.`,
        ),
        intro + `What is the degree of ${start}?`,
        incident.length,
        `Look for ${start} at either end of each link.`,
        `The links touching ${start} are ${incident.join(", ")}.`,
        `Each contributes one to the degree, giving ${incident.length}.`,
      );
    const seen = new Set(start),
      layers = [start];
    while (!seen.has(end)) {
      const next = points.filter(
        (p) =>
          !seen.has(p) &&
          edges.some((e) => e.includes(p) && seen.has(e.replace(p, ""))),
      );
      next.forEach((p) => seen.add(p));
      layers.push(next.join(", "));
    }
    return item(
      viz.distances(points, edges, layers, end),
      intro + `What is the minimum number of links from ${start} to ${end}?`,
      layers.length - 1,
      `From ${start}, mark the stops reachable in one link, then two, skipping stops already marked.`,
      `Start at ${start}. Label each stop by the fewest links needed to reach it.`,
      ...layers
        .slice(1)
        .map(
          (l, i) =>
            `At distance ${i + 1}, mark ${l}. These are the new stops reachable from distance ${i}.`,
        ),
      `The first label on ${end} is ${layers.length - 1}. Every shorter distance has already been checked.`,
    );
  }),
  "dm-degree-total": task("edges", "missing", (r, missing) => {
    const { edges, degrees } = graph(r),
      unknown = degrees.pop()!,
      known = sum(degrees);
    const question = missing
      ? `An undirected graph has ${edges.length} edges and six vertices. Five degrees are ${degrees.join(", ")}. What is the sixth degree?`
      : `An undirected graph has degrees ${[...degrees, unknown].join(", ")}. How many edges does it have?`;
    return item(
      missing
        ? viz.bars(
            "Count edge ends",
            [
              ["All", edges.length * 2],
              ["Known", known],
              ["Missing", unknown],
            ],
            [
              `Each edge has two ends, giving ${edges.length * 2} ends.`,
              `The five given degrees account for ${known} ends.`,
              `Subtract to find the missing degree of ${unknown}.`,
            ],
          )
        : viz.ledger(
            "Two ends per edge",
            "Stop",
            ["Ends", "Total"],
            [...degrees, unknown].map((v, i, xs) => [
              "ABCDEF"[i]!,
              v,
              sum(xs.slice(0, i + 1)),
            ]),
            [
              "Count one end for every link touching a stop.",
              `The total is ${2 * edges.length} ends. Pair them to get ${edges.length} edges.`,
            ],
          ),
      question,
      missing ? unknown : edges.length,
      `${missing ? "Start with both ends of all " + edges.length + " edges." : "Add " + degrees.join(" + ") + " + " + unknown + "."} Every edge has two ends. Which quantity counts all the ends?`,
      `Counting both ends gives a degree sum of $${missing ? "2\\times " + edges.length : [...degrees, unknown].join(" + ")} = ${2 * edges.length}$.`,
      missing
        ? `The known degrees total ${known}, leaving $${2 * edges.length}-${known}=${unknown}$.`
        : `Divide by two to get ${edges.length} edges.`,
    );
  }),
  "dm-edge-trails": task("odd", "trails", (r, trails) => {
    const n = r(3, 38),
      odd = n + (n % 2);
    return item(
      viz.hub(n),
      `A hub has a single link to each of ${n} leaves. There are no other links. ` +
        (trails
          ? "What is the minimum number of trails covering every link exactly once? A trail may revisit a vertex."
          : "How many vertices have odd degree?"),
      trails ? odd / 2 : odd,
      `Count the ${n} leaves. Check the degree of the hub as well as each leaf.`,
      `Each leaf has degree one. The hub has degree ${n}, which is ${n % 2 ? "odd" : "even"}.`,
      `There are ${odd} odd vertices.`,
      ...(trails
        ? [
            `Each needs an endpoint and each trail has two. Pair leaves through the hub${n % 2 ? ", ending the leftover link at the hub" : ""}. This attains the minimum of ${odd / 2}.`,
          ]
        : []),
    );
  }),
  "dm-route-cost": task("length", "saving", (r, saving) => {
    const { edges, weights, prompt } = network(r);
    const [a, b, c, d, e] = weights as [number, number, number, number, number];
    const best = Math.min(a + b, c + d, e);
    return item(
      viz.trip(edges, saving),
      prompt +
        (saving
          ? "How many km can a shortest trip from A to D save compared with AD?"
          : "How many km is a shortest trip from A to D?"),
      saving ? e - best : best,
      `Compare the ${e} km direct route with each two-trail route.`,
      `Repeating a stop adds distance. ABD costs $${a}+${b}=${a + b}$ km. ACD costs $${c}+${d}=${c + d}$ km. The direct link AD costs ${e} km.`,
      `The shortest length is ${best} km.` +
        (saving ? ` The saving is $${e}-${best}=${e - best}$ km.` : ""),
    );
  }),
  "dm-spanning-cost": task("minimum", "required", (r, required) => {
    const { edges, prompt, weights } = network(r);
    const group = new Map([..."ABCD"].map((v) => [v, v]));
    const accepted: number[] = [];
    const choices: viz.Decision[] = [];
    const trace: string[] = [];
    const priority = (e: (typeof edges)[number]) =>
      required && e.edge === "AD" ? 0 : e.cost;
    for (const link of edges.sort((a, b) => priority(a) - priority(b))) {
      const u = group.get(link.edge[0]!)!,
        v = group.get(link.edge[1]!)!;
      if (u === v) {
        choices.push({
          ...link,
          take: false,
          why: `Skip ${link.edge}. Its ends are already connected, so it closes a loop.`,
        });
        trace.push(
          "Skip " +
            link.edge +
            ". Its ends are already connected, so it would add length without reaching a new stop.",
        );
        continue;
      }
      for (const [key, value] of group) if (value === v) group.set(key, u);
      accepted.push(link.cost);
      choices.push({
        ...link,
        take: true,
        why: `${required && accepted.length === 1 ? "Keep the required link" : "Join two groups with"} ${link.edge}. The total is ${sum(accepted)} km.`,
      });
      trace.push(
        `${required && accepted.length === 1 ? "Keep the required link" : "Join two groups with"} ${link.edge} at ${link.cost} km.`,
      );
      if (accepted.length === 3) break;
    }
    return item(
      viz.trails(
        viz.diamond,
        edges,
        choices,
        required
          ? "Start with the required link. Dashed trails are still available."
          : "Start with four groups, one per stop. Each solid trail merges two groups.",
        `All four stops connect. ${accepted.join(" + ")} = ${sum(accepted)} km.`,
        " in km",
      ),
      prompt +
        `What is the least total length in km connecting all four stops${required ? " if AD must be included" : ""}?`,
      sum(accepted),
      `${required ? "Keep AD at " + weights[4] + " km first." : "Compare all five lengths, including AD at " + weights[4] + " km."} Add the shortest trail joining separate groups.`,
      ...trace,
      `Three joins connect the four stops. Only accepted links count toward the total, $${accepted.join(" + ")} = ${sum(accepted)}$ km.`,
    );
  }),
  "dm-project-slack": task("finish", "slack", (r, slack) => {
    const a = r(2, 6),
      b = r(2, 13),
      c = r(2, 13),
      d = r(2, 5);
    return item(
      viz.agenda(a, b, a, c, d, slack, "days"),
      `Setup takes ${a} days. Then B and C start together and take ${b} and ${c} days respectively. Testing takes ${d} days after both finish. ` +
        (slack
          ? "How many days can B start late without delaying completion?"
          : "What is the earliest completion time in days?"),
      slack ? Math.max(0, c - b) : a + Math.max(b, c) + d,
      `Start the ${b}-day and ${c}-day tasks together after day ${a}. When are both complete?`,
      `B ends on day ${a + b} and C on day ${a + c}. Testing starts on day ${a + Math.max(b, c)}.`,
      slack
        ? `B can slip by $${a + Math.max(b, c)}-${a + b}=${Math.max(0, c - b)}$ day${c - b === 1 ? "" : "s"}.`
        : `Add ${d} days for testing to finish on day ${a + Math.max(b, c) + d}.`,
    );
  }),
  "dm-stripe-count": task("adjacent", "distinct", (r, distinct) => {
    const n = r(3, 20),
      last = distinct ? n - 2 : n - 1;
    return item(
      viz.colors(n, last),
      `A flag has three stripes in order from top to bottom. Choose from ${n} colors. ${distinct ? "All colors used must be different." : "Touching stripes must differ. The ends may match."} How many flags are possible?`,
      n * (n - 1) * last,
      `Start with ${n} colors. After the first two choices, which colors are forbidden at the bottom?`,
      `There are ${n} options at the top and ${n - 1} in the middle.`,
      `Exclude ${distinct ? "both used colors" : "only the middle color"} at the bottom. Multiply $${n}\\times ${n - 1}\\times ${last}=${n * (n - 1) * last}$.`,
    );
  }),
  "dm-ranked-roles": roles(true),
  "dm-committee-count": roles(false),
  "dm-jump-recurrence": task("all", "last-double", (r, last) => {
    const n = r(4, 21),
      counts = [1, 1];
    for (let i = 2; i <= n; i++) counts.push(counts[i - 1]! + counts[i - 2]!);
    const k = last ? n - 2 : n;
    return item(
      viz.ledger(
        "Ways to reach the last few positions",
        "Position",
        ["−1", "−2", "Ways"],
        counts
          .slice(0, k + 1)
          .map((v, i): [string, number | string, number | string, number] => [
            String(i),
            counts[i - 1] ?? "—",
            counts[i - 2] ?? "—",
            v,
          ])
          .slice(Math.max(2, k - 4)),
        [
          "A jump of one starts at the previous position.",
          "A jump of two starts two positions back.",
          last
            ? `Reach ${k} first, then take the required final jump of two.`
            : "Add the two counts. The last jumps are different.",
        ],
      ),
      `Starting at 0, jump forward by 1 or 2 each time. How many different jump sequences land exactly on ${n}${last ? " with a final jump of 2" : ""}?`,
      counts[k]!,
      `Work backward from ${n}. Remove the last jump. Which smaller positions could precede the finish?`,
      `${last ? "Before the required jump, reach " + k + ". " : ""}There is one empty path to 0 and one path to 1. At each later position, add the counts from one and two steps back because the final jumps differ.`,
      `The path counts for positions 0 through ${k - 1}, in order, are ${counts.slice(0, k).join(", ")}.`,
      `To land on ${k}, jump one step from ${k - 1} or two steps from ${k - 2}. Adding the two path counts gives $${counts[k - 1]}+${counts[k - 2]}=${counts[k]}$ ways.${last ? " Append the required jump of two to each." : ""}`,
    );
  }),
  "dm-binary-checks": task("specific", "worst", (r, worst) => {
    const n = r(10, 90),
      x = worst ? n : r(1, n),
      trace = [],
      checks: string[] = [];
    let lo = 1,
      hi = n;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      trace.push(mid);
      const range =
        lo === hi
          ? `Only ${lo} remains`
          : `From ${lo} through ${hi}, the lower middle is ${mid}`;
      checks.push(
        `${range}. ${mid === x ? "This matches the target." : mid < x ? `Since $${mid}<${x}$, discard ${mid} and everything below it.` : `Since $${mid}>${x}$, discard ${mid} and everything above it.`}`,
      );
      if (mid === x) break;
      if (mid < x) lo = mid + 1;
      else hi = mid - 1;
    }
    return item(
      viz.searchRanges(n, x, trace),
      `Search the integers 1 through ${n} in order by binary search. Check the lower middle entry when there are two middles. ` +
        (worst
          ? "What is the largest number of entries checked in a successful search?"
          : `How many entries are checked to find ${x}, including the match?`),
      trace.length,
      `Find the lower midpoint from 1 to ${n}. Discard each checked entry along with the side that cannot contain the target.`,
      worst
        ? "The right side always has at least as many entries as the left. Always keeping that side gives a longest search, ending at the largest number."
        : "At each step keep the lower side for a smaller target and the upper side for a larger one.",
      ...checks,
      `Including the match, the number of checks is ${trace.length}.`,
    );
  }),
  "dm-coin-greedy": task("greedy", "excess", (r, excess) => {
    const n = r(4, 22),
      b = r(n + 1, 2 * n - 2),
      left = 2 * n - b;
    return item(
      viz.segments(
        "Two ways to make " + 2 * n,
        [`${b} + ${left} ones`, `${n} + ${n}`],
        [
          [b, ...Array<number>(left).fill(1)],
          [n, n],
        ],
        [
          `Taking ${b} leaves only room for ones. That uses ${left + 1} coins.`,
          `Two ${n}s make the same amount with just two coins.`,
        ],
      ),
      `Coins have values 1, ${n} and ${b}. Make ${2 * n} using unlimited coins. Always take the largest coin that fits. ` +
        (excess
          ? "How many more coins does this use than the minimum?"
          : "How many coins does this use?"),
      excess ? left - 1 : left + 1,
      `Subtract ${b} from ${2 * n}. Can a coin worth ${n} fit next?`,
      `After ${b}, only ones fit the remaining ${left}. That uses ${1 + left} coins.`,
      `Two coins worth ${n} each suffice and no single coin works.${excess ? ` The excess is $${1 + left}-2=${left - 1}$.` : ""}`,
    );
  }),
  "dm-truth-rows": task("implication", "conjunction", (r, and) => {
    const k = r(2, 13),
      allowed = and ? 1 : 3;
    return item(
      viz.ledger(
        "Test the four starting pairs",
        "P",
        ["Q", "Allowed", "Ways"],
        [
          ["T", "T", "Yes", 2 ** k],
          ["T", "F", "No", 0],
          ["F", "T", and ? "No" : "Yes", and ? 0 : 2 ** k],
          ["F", "F", and ? "No" : "Yes", and ? 0 : 2 ** k],
        ],
        [
          "Start with two truth values for each statement.",
          and
            ? "Keep the row with both true."
            : "Exclude only a true premise followed by a false conclusion.",
          `Each allowed row gives ${2 ** k} ways to choose the other statements.`,
        ],
      ),
      `Each of P, Q and ${k} other statements independently takes true or false. How many assignments make ${and ? "both P and Q true" : "the statement “if P then Q” true"}?`,
      allowed * 2 ** k,
      `List the four possibilities for P and Q before considering the ${k} free statements.`,
      and
        ? "Only the pair (true, true) works."
        : "Only (true, false) violates the rule. Three pairs work.",
      `Each of the ${k} other statements doubles the count. There are $2^{${k}}=${2 ** k}$ choices per allowed pair. That gives $${allowed}\\times ${2 ** k}=${allowed * 2 ** k}$ assignments.`,
    );
  }),
  "dm-conditional-witness": task("least", "count", (r, count) => {
    const n = r(2, 16),
      m = r(2, 7),
      limit = r(6, 16) * n + r(0, n - 1);
    const a = Math.floor(limit / n),
      b = Math.floor(limit / (n * m));
    return item(
      viz.multiples(n, m, a),
      `For integers from 1 through ${limit}, divisibility by ${n * m} implies divisibility by ${n}. ` +
        (count
          ? "How many integers disprove the converse?"
          : "What is the smallest counterexample to the converse?"),
      count ? a - b : n,
      `Reverse the rule about multiples of ${n * m} and ${n}. Keep cases where its new premise holds but its conclusion fails.`,
      `Look for multiples of ${n} that are not multiples of ${n * m}.`,
      count
        ? `The floor brackets mean round down to count complete groups. There are $\\lfloor ${limit}/${n}\\rfloor=${a}$ multiples of ${n} and $\\lfloor ${limit}/${n * m}\\rfloor=${b}$ multiples of ${n * m}. Subtract to get $${a}-${b}=${a - b}$ exceptions.`
        : `The first positive multiple is ${n} itself, too small to be a positive multiple of ${n * m}.`,
    );
  }),
  "dm-universal-test": task("first", "count", (r, count) => {
    const n = r(2, 28),
      limit = n + r(2, 25);
    return item(
      viz.ledger(
        "Where the inequality changes",
        "Input",
        ["Square", `${n}×`, "Holds"],
        [n - 1, n, n + 1, n + 2].map((v) => [
          String(v),
          v * v,
          n * v,
          v <= n ? "Yes" : "No",
        ]),
        [
          "Check the squares near the boundary.",
          "Compare each square to the same input times the fixed number.",
          `Equality at ${n} is allowed. The first failure is ${n + 1}.`,
        ],
      ),
      `For each integer from 1 through ${limit}, the claim is that its square is at most ${n} times that integer. ` +
        (count
          ? "How many values violate it?"
          : "What is the first value that violates it?"),
      count ? limit - n : n + 1,
      `All inputs through ${limit} are positive. Divide both the square and ${n} times the input by the input.`,
      `Let $x$ be the input. Divide $x^2\\le ${n}x$ by the positive number $x$ to get $x\\le ${n}$. Equality at ${n} is allowed.`,
      `Failures run from ${n + 1} through ${limit}, a total of $${limit}-${n}=${limit - n}$.`,
    );
  }),
  "dm-ballot-score": task("majority", "points", (r, score) => {
    const a = r(4, 24),
      b = r(3, 20),
      c = r(3, 18),
      n = a + b + c;
    return item(
      viz.ledger(
        "Candidate A",
        "Rank",
        ["Ballots", score ? "Weight" : "First", score ? "Points" : "Votes"],
        [
          ["First", a, score ? 2 : 1, score ? 2 * a : a],
          ["Second", b, score ? 1 : 0, score ? b : 0],
          ["Third", c, 0, 0],
        ],
        [
          `All ${n} ballots count toward the total.`,
          score
            ? "Use the weight of each rank."
            : "Only first-place ballots count toward a majority.",
          score
            ? `Add the contributions for ${2 * a + b} points.`
            : `More than half of ${n} requires at least ${Math.floor(n / 2) + 1} votes.`,
        ],
      ),
      `On complete ballots, ${a} voters rank A first, ${b} second and ${c} third. ` +
        (score
          ? "With 2 points for first, 1 for second and 0 for third, how many points does A earn?"
          : "How many first choices would constitute the smallest majority?"),
      score ? 2 * a + b : Math.floor(n / 2) + 1,
      score
        ? `Multiply ${a} by the first-place weight. What do the ${b} second places contribute?`
        : `Add ${a}, ${b} and ${c}. A majority must exceed half that total.`,
      `There are ${n} ballots in three separate groups.`,
      score
        ? `A earns $2\\times ${a}+${b}+0\\times ${c}=${2 * a + b}$ points.`
        : `Half is ${n / 2}. The next integer is ${Math.floor(n / 2) + 1}.`,
    );
  }),
  "dm-runoff-transfer": task("a", "b", (r, second) => {
    const c = r(4, 18),
      a = c + r(2, 13),
      b = a + r(-1, 2),
      x = r(1, c - 1);
    const votes = second ? b : a,
      gain = second ? c - x : x;
    return item(
      viz.ledger(
        "Transfer every vote once",
        "Name",
        ["Before", "Move", "After"],
        [
          ["A", a, "+" + x, a + x],
          ["B", b, "+" + (c - x), b + c - x],
          ["C", c, "−" + c, 0],
        ],
        [
          "The smallest first tally belongs to C.",
          `Move ${x} to A. The other ${c - x} go to B.`,
          `Check the total. The two finalists have all ${a + b + c} votes.`,
        ],
      ),
      `First choices are A ${a}, B ${b} and C ${c}. Among C voters, ${x} rank A second and the rest rank B second. How many votes does ${second ? "B" : "A"} have after eliminating the lowest candidate?`,
      votes + gain,
      `Split C’s ${c} votes. Set aside the ${x} going to A. Where do the rest go?`,
      `C is last. Move ${x} vote${x === 1 ? "" : "s"} to A and ${c - x} to B.`,
      `A has ${a + x} and B has ${b + c - x}. Together they account for all ${a + b + c} ballots.`,
    );
  }),
  "dm-pairwise-vote": task("votes", "margin", (r, margin) => {
    const a = r(3, 21),
      b = r(4, 23),
      c = r(2, 20);
    return item(
      viz.ledger(
        "Compare C and A",
        "Order",
        ["Voters", "Wins", "C"],
        [
          ["ABC", a, "A", 0],
          ["BCA", b, "C", b],
          ["CAB", c, "C", c],
        ],
        [
          "Each row represents one group of voters.",
          "Ignore B and keep the other two names in order.",
          `C gets ${b + c} votes. A gets ${a}.`,
        ],
      ),
      `From favorite to last, ${a} voters rank A B C, ${b} rank B C A and ${c} rank C A B. ` +
        (margin
          ? "What is the absolute vote margin between C and A?"
          : "How many voters prefer C to A?"),
      margin ? Math.abs(b + c - a) : b + c,
      `In the ${b} ballots ranking B first, cross out B while keeping the other names in order.`,
      `The first group favors A. The other groups favor C by ranking C above A.`,
      `C has $${b}+${c}=${b + c}$ votes and A has ${a}.${margin ? ` The absolute margin is $|${b + c}-${a}|=${Math.abs(b + c - a)}$.` : ""}`,
    );
  }),
  "dm-seat-quota": task("exact", "upper", (r, upper) => {
    const people = r(15, 89),
      seats = r(6, 26),
      q = (people * seats) / 100;
    return item(
      viz.ledger(
        "Same fraction of people and seats",
        "Group",
        ["People", "Seats"],
        [
          ["District", people, q],
          ["Others", 100 - people, Number((seats - q).toFixed(2))],
          ["Region", 100, seats],
        ],
        [
          "Compare the population to the entire region.",
          upper
            ? `Round ${q} up to the least whole number at least that large.`
            : `Multiply ${seats} seats by the district’s share of the population.`,
        ],
      ),
      `One district has ${people} of the region’s 100 residents. Divide ${seats} seats proportionally. What is this district’s ${upper ? "upper quota" : "exact quota before rounding"}?`,
      upper ? Math.ceil(q) : q,
      `Multiply the fraction ${people}/100 by the ${seats} seats.`,
      `The quota is $\\frac{${people}}{100}\\times ${seats}=${q}$ seats.`,
      upper
        ? `The smallest integer at least this large is ${Math.ceil(q)}.`
        : `Keep the exact share of ${q} seats, even if the final allocation requires whole seats.`,
    );
  }),
  "dm-remainder-seat": task("a", "b", (r, second) => {
    const parts = pick(r, [
      [1, 3, 6],
      [1, 4, 5],
      [3, 8, 9],
      [5, 7, 8],
    ]);
    const rotate = r(0, 2);
    const rem = parts.map((_, i) => parts[(i + rotate) % 3]!);
    const seats = rem.map(() => r(1, 9)),
      open = sum(rem) / 10,
      total = sum(seats) + open;
    const order = [0, 1, 2].sort((i, j) => rem[j]! - rem[i]!).slice(0, open);
    const final = seats.map((s, i) => s + Number(order.includes(i)));
    return item(
      viz.ledger(
        "Assign the remaining seats",
        "Group",
        ["Whole", "Fraction", "Final"],
        seats.map((v, i) => ["ABC"[i]!, v, rem[i]! / 10, final[i]!]),
        [
          `The whole parts use ${sum(seats)} seats.`,
          `Rank just these fractional parts. There are ${open} more to assign.`,
          `The final counts sum to ${total}.`,
        ],
      ),
      `Exact quotas for A, B and C are ${seats.map((s, i) => s + "." + rem[i]).join(", ")} seats respectively. Use largest remainders for ${total} seats. How many seats does ${second ? "B" : "A"} receive?`,
      final[Number(second)]!,
      `Start with ${total} seats. Reserve the whole parts, then rank just the fractional parts.`,
      `The lower quotas ${seats.join(", ")} use ${sum(seats)} seats. That leaves ${open}.`,
      `Award one extra to ${order.map((i) => "ABC"[i]).join(" and ")}. The totals are ${final.join(", ")}, adding to ${total}. Group ${second ? "B" : "A"} receives ${final[Number(second)]} ${final[Number(second)] === 1 ? "seat" : "seats"}.`,
    );
  }),
  "dm-divisor-seats": task("total", "lost", (r, lost) => {
    const pops = range(3).map(() => r(60, 200)),
      d = r(12, 26),
      e = d + r(4, 9);
    const at = (v: number) => pops.map((n) => Math.floor(n / v));
    return item(
      viz.ledger(
        "Round down before adding",
        "Group",
        ["People", "÷" + d, ...(lost ? ["÷" + e] : [])],
        pops.map((v, i) => [
          "ABC"[i]!,
          v,
          at(d)[i]!,
          ...(lost ? [at(e)[i]!] : []),
        ]),
        [
          "Use the same population for both steps.",
          `At ${d} people per seat, the whole parts total ${sum(at(d))}.`,
          ...(lost
            ? [`At ${e} people per seat, the total is ${sum(at(e))}.`]
            : []),
        ],
      ),
      `Populations are ${pops.join(", ")}. Divide each by ${d} and round each down. ` +
        (lost
          ? `How many fewer seats in total result if the divisor increases to ${e}?`
          : "How many seats in total are assigned?"),
      sum(at(d)) - (lost ? sum(at(e)) : 0),
      `Divide each population by ${d}. Discard the fraction in each quotient before adding.`,
      `At ${d}, the whole parts are ${at(d).join(", ")}.`,
      `Their sum is ${sum(at(d))}.` +
        (lost
          ? ` At ${e} the counts ${at(e).join(", ")} total ${sum(at(e))}, a decrease of ${sum(at(d)) - sum(at(e))}.`
          : ""),
    );
  }),
  "dm-share-envy": task("benchmark", "gap", (r, gap) => {
    const a = r(12, 50),
      b = r(10, 48),
      c = 3 * r(6, 18) + ((3 - ((a + b) % 3)) % 3);
    const total = a + b + c,
      best = Math.max(a, b, c);
    return item(
      viz.bars(
        "Points from Kim’s perspective",
        [
          ["Kim", a],
          ["Second", b],
          ["Third", c],
        ],
        [
          `Kim receives ${a} points.`,
          `The second share is worth ${b}.`,
          `The third is worth ${c}.`,
          `The dashed line marks an equal share of ${total / 3}. The largest value is ${best}.`,
        ],
        total / 3,
      ),
      `Three people each get one share. Kim values the shares at ${a}, ${b} and ${c} points and receives the first. ` +
        (gap
          ? "How many points could Kim gain by switching to a better share? Give the maximum, or zero if none is better."
          : "How many points is Kim’s proportional share?"),
      gap ? best - a : total / 3,
      `Use Kim’s values ${a}, ${b} and ${c} throughout. Compare with the average for proportionality and the largest value for envy.`,
      `Kim’s total is ${total}, so the proportional benchmark is $${total}\\div 3=${total / 3}$.`,
      `The best available value is ${best}. The possible gain is $${best}-${a}=${best - a}$.`,
    );
  }),
  "dm-equal-cut": task("cut", "choice", (r, choice) => {
    const k = r(2, 15),
      a = r(2, 7),
      b = r(2, 6),
      left = 5 * k * a,
      right = k * a + 20 * b;
    return item(
      viz.segments(
        "Value on each side of the cut",
        ["Cutter   50 | 50", `Chooser   ${left} | ${right}`],
        [
          [50, 50],
          [left, right],
        ],
        [
          `The cutter divides 100 points in half at minute ${5 * k}.`,
          `Compare the same pieces using the chooser’s values. Take a piece worth ${Math.max(left, right)} points.`,
        ],
      ),
      `A cutter values the first ${6 * k} minutes at 60 points in total and the next 20 at 40, uniformly within each block. The chooser values each minute at ${a} points in the first block and ${b} in the second. The cutter makes one equal-value cut. ` +
        (choice
          ? "How many points does the chooser get by taking a most valuable piece?"
          : "How many minutes from the start is the cut?"),
      choice ? Math.max(left, right) : 5 * k,
      `What fraction of the first ${6 * k} minutes is worth half the cutter’s total?`,
      `The cutter needs half of 100 points. The first block contains 60, so the cut falls $\\frac{50}{60}\\times ${6 * k}=${5 * k}$ minutes from the start.`,
      choice
        ? `The chooser values the left at $${5 * k}\\times ${a}=${left}$ points. The right includes ${k} early minutes, so it is worth $${k}\\times ${a}+20\\times ${b}=${right}$ points. The best value is ${Math.max(left, right)}.${left === right ? " Either piece works." : ""}`
        : `The ${k} early minutes after the cut are worth 10 points to the cutter. With the last 40 points this gives the other half.`,
    );
  }),
  "dm-sealed-bids": task("surplus", "payment", (r, payment) => {
    const low = 4 * r(4, 22),
      high = low + 4 * r(1, 19),
      extra = (high - low) / 2;
    return item(
      viz.ledger(
        "Divide the winning deposit",
        "Person",
        ["Bid", "Half", "Payout"],
        [
          ["High", high, high / 2, high / 2 + extra / 2],
          ["Other", low, low / 2, low / 2 + extra / 2],
        ],
        [
          "The winning bid funds the division.",
          `After both half bids are paid, ${extra} dollars remain.`,
          `Split that remainder evenly. The payouts together equal ${high} dollars.`,
        ],
      ),
      `Two people bid ${low} and ${high} dollars for one item. The winner deposits the high bid. Each receives half their own bid, then they split the surplus equally. ` +
        (payment
          ? "What is the winner’s net payment in dollars?"
          : "How many dollars are in the surplus before it is split?"),
      payment ? (high + low) / 4 : extra,
      `Start with ${high} dollars. Subtract half of ${low} and half of ${high} before splitting the rest.`,
      `Half the bids are ${high / 2} and ${low / 2} dollars. The surplus is $${high}-${high / 2}-${low / 2}=${extra}$ dollars.`,
      `Each also gets ${extra / 2} ${extra === 2 ? "dollar" : "dollars"}. The winner pays $${high}-${high / 2}-${extra / 2}=${(high + low) / 4}$ dollars net. This matches the other person’s payout of $${low / 2}+${extra / 2}=${(high + low) / 4}$ dollars.`,
    );
  }),
};
export const templates: TemplateMetadata[] = Object.values(entries).map(
  (e) => ({
    id: e.id,
    title: e.title,
    description: e.goal,
    glossarySenses: discreteSenses(e.id),
    glossaryNoLink: discreteNoLink(e.id),
    ...(e.id === "dm-spanning-cost" || e.id === "dm-project-slack"
      ? { version: 2, reprintsFrom: 1, previousSkillId: "network-optimization" }
      : { version: 1 }),
    gradeBand: "9–12",
    skillId: e.skill,
    difficultyOffset:
      e.skill === "graph-structure" || e.skill === "network-optimization"
        ? -1
        : 0.2,
  }),
);
// Lessons load in browsers, where server seed hashing is unavailable.
export function discreteExample(id: string) {
  return tasks[id as keyof typeof tasks].make(
    (lo, hi) => lo + Math.floor((hi - lo) / 2),
    false,
  );
}
function forTemplate(template: TemplateMetadata) {
  const spec = tasks[template.id as keyof typeof tasks];
  return chainFamily({
    template,
    axes: { target: defineAxis("target", [spec.first, spec.second]) },
    model(r, { target }) {
      return { target, surface: spec.make(r, target === spec.second) };
    },
    variant: (m) => m.target,
    render: (m) => m.surface,
  });
}
export const generate = dispatch(
  templates,
  Object.fromEntries(
    templates.map((t) => {
      const family = forTemplate(t);
      return [
        t.id,
        (seed: string) => {
          const { model, problem } = family.generate(seed);
          return { ...problem, walkthrough: model.surface.walkthrough };
        },
      ];
    }),
  ),
);
