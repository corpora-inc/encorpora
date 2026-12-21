import * as walk from "./discrete-model-scenes";
import type { Scene } from "./scene/spec";
import type { DiscreteTask } from "./discrete-kit";

// For each model, the two questions ask for different features of the same
// situation. The worked solution connects the features.
function worked(
  walkthrough: Scene,
  prompt: string,
  answer: number,
  hint: string,
  ...explanation: string[]
) {
  return { prompt, answer, hint, explanation, walkthrough };
}

export const models: DiscreteTask[] = [
  {
    id: "fd-exact-order",
    benchmark: "AR.9.6",
    skill: "discrete-feasibility",
    title: "An exact order with a budget",
    goal: "Find the limiting mix that meets both a count and a budget.",
    opening:
      "If you need exactly 20 kits, choosing 7 deluxe kits leaves room for 13 basic ones. Every upgrade changes the price but keeps the count fixed.",
    method: [
      "Price the order using only basic kits. Subtract this cost from the budget.",
      "Divide the money left by the extra cost per upgrade. Keep only whole upgrades and check the order size.",
    ],
    watch:
      "Charge only the price difference for an upgrade. The basic kit is already in the starting cost.",
    principle:
      "For basic and deluxe counts $x$ and $y$, an exact order of $n$ requires $x+y=n$. Prices $a$ and $b$ and budget $B$ require $ax+by\\le B$. Both counts must be nonnegative integers.",
    coach:
      "Have the learner test one more upgrade and explain which condition fails.",
    targets: ["deluxe-limit", "basic-minimum"],
    make(r, alt) {
      const n = r(18, 53),
        a = r(3, 9),
        bump = r(2, 8),
        b = a + bump,
        y = r(4, n - 4),
        left = r(0, bump - 1),
        budget = n * a + bump * y + left;
      return worked(
        walk.order(n, a, b, y, budget, alt),
        `Buy exactly ${n} kits. Basic kits cost ${a} dollars each and deluxe kits cost ${b} dollars each. Spend at most ${budget} dollars. What is the ${alt ? "smallest possible number of basic" : "largest possible number of deluxe"} kits?`,
        alt ? n - y : y,
        `Price all ${n} kits at ${a} dollars before making any upgrades.`,
        `With $x$ basic and $y$ deluxe kits, $x+y=${n}$ and $${a}x+${b}y\\le ${budget}$. Buying all basic kits costs ${n * a} dollars.`,
        `There are $${budget}-${n * a}=${budget - n * a}$ dollars left. An upgrade costs $${b}-${a}=${bump}$ dollars.`,
        `The remaining budget covers ${y} upgrades because $${budget - n * a}=${bump}\\times ${y}+${left}$. The remainder is too small for another upgrade.`,
        alt
          ? `That leaves at least $${n}-${y}=${n - y}$ basic kits.`
          : `Each upgrade replaces one basic kit. The largest possible number of deluxe kits is ${y}.`,
      );
    },
  },
  {
    id: "fd-feasible-plans",
    benchmark: "AR.9.6",
    skill: "discrete-feasibility",
    title: "Counting plans within two limits",
    goal: "Find the whole-number choices that satisfy two constraints at once.",
    opening:
      "Each limit narrows the possible choices. To load at least 30 crates without exceeding a weight limit, you need enough crates and enough room for their weight.",
    method: [
      "Subtract the crates already loaded from the required count to get the lower limit.",
      "Subtract the weight already loaded. Divide by the next crate’s weight and round down to get the upper limit.",
      "Count all whole numbers between the limits, including both ends.",
    ],
    watch:
      "A difference counts gaps. Add one when both ends of the interval are allowed.",
    principle:
      "A feasible plan satisfies every constraint. When $L$ and $U$ are integer bounds with $L\\le U$, there are $U-L+1$ possible whole counts between them if $L\\ge0$.",
    coach: "Ask for a plan that meets the count but breaks the weight limit.",
    targets: ["number-of-plans", "highest-count"],
    make(r, alt) {
      const x = r(6, 16),
        a = r(3, 8),
        b = r(9, 14),
        low = r(3, 12),
        high = low + r(2, 10),
        max = a * x + b * high + r(0, b - 1);
      return worked(
        walk.loads(x, a, b, low, high, max, alt),
        `A van must carry at least ${x + low} crates. Their total weight cannot exceed ${max} kg. It already holds ${x} light crates of ${a} kg each. Add only heavy crates of ${b} kg each. ${alt ? "What is the greatest number of heavy crates you can add?" : "How many different numbers of heavy crates can you add?"}`,
        alt ? high : high - low + 1,
        alt
          ? `Find how much of the ${max} kg capacity is already used by ${x} crates of ${a} kg each.`
          : `Start with the count. How far are ${x} crates from the minimum of ${x + low}?`,
        `For $x$ light and $y$ heavy crates, $x+y\\ge ${x + low}$ and $${a}x+${b}y\\le ${max}$. Here $x=${x}$, so $y\\ge ${low}$.`,
        `The remaining capacity is $${max}-${a}\\times ${x}=${max - a * x}$ kg. It fits at most ${high} whole heavy crates of ${b} kg each.`,
        alt
          ? `That many crates meet the minimum of ${low} heavy crates. The largest possible count is ${high}.`
          : `Every count from ${low} to ${high} works. That gives $${high}-${low}+1=${high - low + 1}$ possible counts.`,
      );
    },
  },
  {
    id: "fd-resource-mix",
    benchmark: "AR.9.8",
    skill: "discrete-optimization",
    title: "Maximizing profit with two resources",
    goal: "Find the best production plan by comparing feasible corners.",
    opening:
      "One product uses more wood. Another needs more time. A mix can use both resources fully and earn more than either product alone.",
    method: [
      "Write one inequality for each resource and one expression for profit.",
      "Find where the two boundary lines meet and where the allowed region ends on each axis.",
      "Compare profits at those corners. Check that the best corner uses whole items.",
    ],
    watch:
      "A point on one boundary may violate another limit. Test both resources before comparing profits.",
    principle:
      "For a nonempty bounded polygon of feasible points, a linear objective reaches a maximum at a corner. A maximizing corner with whole counts also solves the whole-item problem.",
    coach: "Ask what the intercepts mean when the shop makes only one product.",
    targets: ["profit", "production-count"],
    make(r, alt) {
      const x = 2 * r(2, 13),
        y = 2 * r(2, 13),
        wood = 2 * x + y,
        hours = x + 2 * y,
        a = r(6, 12),
        b = r(0, 2) ? a + r(1, 4) : 2 * a + r(1, 4);
      return worked(
        walk.corners(x, y, a, b, false, alt),
        `A stool uses 2 boards and 1 hour for ${a} dollars of profit. A shelf uses 1 board and 2 hours for ${b} dollars of profit. With ${wood} boards and ${hours} hours available, ${alt ? "how many stools should the shop make to maximize profit?" : "what is the maximum profit in dollars?"}`,
        alt ? (b > 2 * a ? 0 : x) : Math.max((b * hours) / 2, a * x + b * y),
        `Write the board limit using ${wood} boards. Count twice as many boards per stool as per shelf.`,
        `With $x$ stools and $y$ shelves, $2x+y\\le ${wood}$ and $x+2y\\le ${hours}$. Maximize $${a}x+${b}y$ for nonnegative counts.`,
        `To use both resources fully, double the first boundary equation and subtract the second. This gives $3x=${3 * x}$. So $x=${x}$ and $y=${y}$.`,
        `The other feasible corners are the origin, $(${wood / 2},0)$ and $(0,${hours / 2})$. Their profits are 0, ${(a * wood) / 2} and ${(b * hours) / 2} dollars.`,
        `The mix earns $${a}\\times ${x}+${b}\\times ${y}=${a * x + b * y}$ dollars. A linear profit reaches its maximum at a corner. All these corners use whole items.`,
        alt
          ? `${b > 2 * a ? "Shelves alone earn the most." : "The mixed plan earns the most."} Make ${b > 2 * a ? 0 : x} stools.`
          : `The greatest profit is ${Math.max((b * hours) / 2, a * x + b * y)} dollars.`,
      );
    },
  },
  {
    id: "fd-supply-cost",
    benchmark: "AR.9.8",
    skill: "discrete-optimization",
    title: "Minimizing cost with two minimums",
    goal: "Find the cheapest combination that meets both supply requirements.",
    opening:
      "A cheaper bundle may contain too few of one item. Compare total prices of plans that supply enough of each item.",
    method: [
      "Translate each minimum into a lower bound on the total supplied.",
      "Solve where both bounds are exact. Also price buying enough of each bundle alone.",
      "Compare these corner costs and check for whole bundles.",
    ],
    watch:
      "Extra supplies are allowed. A plan that misses either minimum is unusable.",
    principle:
      "With positive bundle prices and nonnegative counts, an affordable plan bounds both counts above. A minimum of the linear cost occurs at a feasible corner.",
    coach:
      "Ask why the cheapest single bundle might produce a more expensive order.",
    targets: ["minimum-cost", "bundle-count"],
    make(r, alt) {
      const x = 2 * r(2, 12),
        y = 2 * r(2, 12),
        red = 2 * x + y,
        blue = x + 2 * y,
        a = r(5, 12),
        b = r(0, 2) ? a + r(1, 4) : 2 * a + r(1, 4);
      return worked(
        walk.corners(x, y, a, b, true, alt),
        `A warm pack supplies 2 red tiles and 1 blue tile for ${a} dollars. A cool pack supplies 1 red tile and 2 blue tiles for ${b} dollars. Buy at least ${red} red tiles and at least ${blue} blue tiles. ${alt ? "How many cool packs are in the cheapest order?" : "What is the minimum cost in dollars?"}`,
        alt ? (b > 2 * a ? 0 : y) : Math.min(a * blue, a * x + b * y),
        `For the ${blue} blue tiles, count one per warm pack and two per cool pack. Which inequality allows extra tiles?`,
        `With $x$ warm and $y$ cool packs, $2x+y\\ge ${red}$ and $x+2y\\ge ${blue}$. The cost is $${a}x+${b}y$ dollars.`,
        `Using both boundaries, double the second equation and subtract the first. Then $3y=${3 * y}$, so $y=${y}$ and $x=${x}$.`,
        `Buying only warm packs takes ${blue} packs and costs ${a * blue} dollars. Buying only cool packs takes ${red} packs and costs ${b * red} dollars.`,
        `The mixed corner costs $${a}\\times ${x}+${b}\\times ${y}=${a * x + b * y}$ dollars. Each corner uses whole packs, so choose the least expensive one.`,
        alt
          ? `${b > 2 * a ? "Warm packs alone are cheapest." : "The mix is cheapest."} Buy ${b > 2 * a ? 0 : y} cool packs.`
          : `The least expensive corner costs ${Math.min(a * blue, a * x + b * y)} dollars.`,
      );
    },
  },

  {
    id: "fd-seat-rows",
    benchmark: "AR.10.1",
    skill: "discrete-sequences",
    title: "Reconstructing rows of seats",
    goal: "Infer a constant change from two rows and use it to find another row.",
    opening:
      "From row 2 to row 5 there are three jumps. When every jump adds the same number of seats, divide the total increase by the number of jumps.",
    method: [
      "Subtract the row numbers to count jumps. Divide the difference in seat counts by that number.",
      "Add the change for each jump forward. Subtract it for each jump backward.",
    ],
    watch:
      "Count the spaces between rows. Including both endpoints counts one extra jump.",
    principle:
      "An arithmetic sequence changes by the same difference $d$ at every step. Its value at index $n$ is $f(n)=f(k)+(n-k)d$ for any known index $k$.",
    coach:
      "Ask the learner to label both rows on a number line and mark the jumps between them.",
    targets: ["earlier-row", "later-row"],
    make(r, alt) {
      const a = r(8, 29),
        d = r(2, 7),
        i = r(3, 8),
        j = i + r(3, 7),
        k = alt ? j + r(2, 7) : 1,
        u = a + (i - 1) * d,
        v = a + (j - 1) * d,
        answer = a + (k - 1) * d;
      return worked(
        walk.seats(i, j, k, u, v, d, answer),
        `Every row of a theater has the same increase in seats over the previous row. Row ${i} has ${u} seats and row ${j} has ${v}. How many seats are in row ${k}?`,
        answer,
        `Count the jumps between rows ${i} and ${j} before dividing the increase in seats.`,
        `Across $${j}-${i}=${j - i}$ jumps, the count rises by $${v}-${u}=${v - u}$. Each row gains $${v - u}\\div ${j - i}=${d}$ seats.`,
        `Row ${k} lies ${Math.abs(k - i)} jumps ${alt ? "after" : "before"} row ${i}. Its count is $${u}${alt ? "+" : "-"}${Math.abs(k - i)}\\times ${d}=${answer}$.`,
      );
    },
  },
  {
    id: "fd-savings",
    benchmark: "AR.10.1",
    skill: "discrete-sequences",
    title: "First deposit to reach a goal",
    goal: "Find when a repeating deposit reaches a savings goal and measure the excess.",
    opening:
      "A balance changes only when a deposit arrives. If you need 25 dollars and deposit 10 dollars each week, two deposits fall short. The third takes you past the goal.",
    method: [
      "Subtract the starting balance from the goal to find the amount still needed.",
      "Divide by the deposit and round up only if there is a remainder. Check the balances immediately before and after.",
    ],
    watch:
      "The starting balance is at week zero. No weekly deposit has happened yet.",
    principle:
      "After $n$ deposits of $d$ dollars, the balance is $f(n)=f(0)+nd$. For positive $d$, the first nonnegative integer $n$ with $f(n)\\ge G$ gives the first week a goal $G$ is reached.",
    coach:
      "Ask the learner why rounding to the nearest week sometimes leaves the saver short.",
    targets: ["first-week", "excess"],
    make(r, alt) {
      const base = r(21, 225),
        d = r(12, 42),
        k = r(4, 25),
        extra = r(0, d - 1),
        final = base + k * d,
        target = final - extra;
      return worked(
        walk.savings(base, d, k, final, target, alt),
        `A saver starts with ${base} dollars and adds ${d} dollars at the end of each week. No other changes occur. The goal is at least ${target} dollars. ${alt ? "How many dollars above the goal is the balance when it first reaches the goal?" : "How many weeks pass before the balance first reaches the goal?"}`,
        alt ? extra : k,
        `Subtract the starting ${base} dollars from the goal of ${target} dollars before counting deposits.`,
        `Deposits must cover $${target}-${base}=${target - base}$ dollars. Divide by ${d} and round up to a whole number of deposits, giving ${k}.`,
        `After ${k - 1} weeks the balance is ${final - d} dollars, still short. Week ${k} brings the balance to ${final} dollars.`,
        alt
          ? `The excess is $${final}-${target}=${extra}$ dollars.`
          : `The first balance at or above the goal occurs after ${k} weeks.`,
      );
    },
  },
  {
    id: "fd-scale-growth",
    benchmark: "AR.10.2",
    skill: "discrete-sequences",
    title: "Growth by a fixed factor",
    goal: "Find the first stage that clears a threshold or recover the growth factor.",
    opening:
      "A design that doubles each round goes from 5 marks to 10, then to 20. A geometric sequence multiplies by the same factor at each step.",
    method: [
      "Divide the second count by the first to find the factor.",
      "Multiply repeatedly until the count reaches or exceeds the threshold. Check that the preceding count was smaller.",
    ],
    watch:
      "The initial design is stage zero. Count multiplications to find the stage number.",
    principle:
      "For a geometric sequence starting at $f(0)$ with ratio $q$, $f(n)=f(0)q^n$. The first stage meeting a threshold $T$ has $f(n-1)<T\\le f(n)$ when the sequence increases from below $T$.",
    coach: "Ask what a 100 percent increase does to the previous count.",
    targets: ["threshold", "factor"],
    make(r, alt) {
      const a = r(3, 31),
        q = r(2, 6),
        n = r(3, 6),
        prev = a * q ** (n - 1),
        final = prev * q,
        target = r(prev + 1, final);
      return worked(
        walk.growth(a, q, n, target, alt),
        `A design has ${a} marks at stage zero and ${a * q} at stage one. Each stage multiplies the previous count by the same factor. ${alt ? "What is the factor?" : `Which stage first has at least ${target} marks?`}`,
        alt ? q : n,
        `Divide the count of ${a * q} marks by the starting count of ${a} to find the factor for one step.`,
        `Multiplying the original count by the factor gives the new count. Division undoes this multiplication.`,
        alt
          ? `The factor is $${a * q}\\div ${a}=${q}$.`
          : `The factor is $${a * q}\\div ${a}=${q}$. Stage $n$ has $${a}\\cdot ${q}^{n}$ marks. Stage ${n - 1} has ${prev}, below ${target}. With ${final} marks, the first qualifying stage is ${n}.`,
      );
    },
  },
  {
    id: "fd-scale-decay",
    benchmark: "AR.10.2",
    skill: "discrete-sequences",
    title: "A fraction left after each round",
    goal: "Find the starting or ending amount when a fixed proportion remains.",
    opening:
      "Keeping half the pieces in each round gives 80, 40, 20, 10. The amount removed changes each time because it depends on the amount left.",
    method: [
      "Translate the fraction kept into a division at each round.",
      "To run the process backward, undo each division with multiplication. Check by running the steps forward.",
    ],
    watch:
      "Use the fraction kept. If three quarters are removed, one quarter remains.",
    principle:
      "If one part in $q$ remains each round, $f(n)=f(0)/q^n$. Multiplying by $q^n$ recovers the original amount.",
    coach: "Ask the learner to show why two halvings leave a quarter.",
    targets: ["end-count", "initial-count"],
    make(r, alt) {
      const end = r(4, 42),
        q = r(2, 5),
        n = r(2, 5),
        start = end * q ** n;
      return worked(
        walk.contest(start, q, n, alt),
        `In each round of a contest, exactly one out of every ${q} contestants advances. ${alt ? `After ${n} rounds, ${end} remain. How many started?` : `There are ${start} at the start. How many remain after ${n} rounds?`}`,
        alt ? start : end,
        `One round divides the count by ${q}. What factor accounts for all ${n} rounds?`,
        `Dividing by ${q} a total of ${n} times divides by $${q}^{${n}}=${q ** n}$.`,
        alt
          ? `Undo the divisions. The starting count was $${end}\\times ${q ** n}=${start}$.`
          : `The final count is $${start}\\div ${q ** n}=${end}$.`,
      );
    },
  },
  {
    id: "fd-sequence-rule",
    benchmark: "AR.10.5",
    skill: "discrete-sequences",
    title: "Writing a rule from a story",
    goal: "Complete a direct formula or a rule that uses the preceding value.",
    opening:
      "If the first tray holds 12 rolls and each new tray adds 3, tray 2 holds 15. A direct rule counts all increases at once. A recursive rule uses the tray before it.",
    method: [
      "Name the first input and its value. Compute the change between consecutive inputs.",
      "For a direct rule, count changes since the first input. For a recursive rule, add one change to the preceding value.",
    ],
    watch:
      "When the first input is 1, the constant term in a direct linear rule is one change below the first value.",
    principle:
      "For a constant step $d$ starting at input 1, $f(n)=f(1)+(n-1)d$. Equivalently, give $f(1)$ and use $f(n)=f(n-1)+d$ for each integer $n\\ge2$.",
    coach:
      "Ask the learner to test the completed rule at both supplied positions.",
    targets: ["direct-constant", "recursive-change"],
    make(r, alt) {
      const a = r(20, 58),
        d = r(2, 14),
        k = r(3, 11),
        v = a + d * (k - 1);
      return worked(
        walk.trays(a, d, k, v, alt),
        `Tray 1 holds ${a} rolls. Each successive tray holds the same number more than the tray before it. Tray ${k} holds ${v} rolls. Let $f(n)$ count rolls on tray $n$. ${alt ? `Given $f(1)=${a}$, complete $f(n)=f(n-1)+d$ for $n\\ge2$. What is $d$?` : `Write $f(n)=mn+b$. What is $b$?`}`,
        alt ? d : a - d,
        `From tray 1 to tray ${k}, how many equal increases produce the change from ${a} to ${v}?`,
        `The increase is $(${v}-${a})\\div ${k - 1}=${d}$ rolls per tray.`,
        alt
          ? `Start at $f(1)=${a}$. Since $f(n)=f(n-1)+${d}$ for later trays, the missing change is $d=${d}$.`
          : `There are $n-1$ increases on the way to tray $n$. Expanding $f(n)=${a}+${d}(n-1)$ gives $f(n)=${d}n+${a - d}$, so $b=${a - d}$.`,
      );
    },
  },
  {
    id: "fd-sequence-domain",
    benchmark: "AR.10.6",
    skill: "discrete-sequences",
    title: "Which inputs make sense?",
    goal: "Determine the final allowed input or the number of valid inputs.",
    opening:
      "A machine records its stock before starting and after each full batch. Its first reading has input zero. A partial batch gives no new reading.",
    method: [
      "Divide the stock by the amount per batch. Keep only complete batches to find the last input.",
      "List the whole numbers from zero through that last input. Include the starting reading even if no batch has run.",
    ],
    watch:
      "Reaching exactly zero stock is allowed. Record the reading after the last full batch.",
    principle:
      "The domain is the set of allowed inputs. For initial stock $S$ and positive batch size $b$, it contains all integers $n\\ge0$ satisfying $S-bn\\ge0$.",
    coach: "Ask why a possible amount of stock can be an impossible input.",
    targets: ["last-index", "domain-size"],
    make(r, alt) {
      const b = r(3, 15),
        k = r(5, 28),
        rem = r(0, b - 1),
        s = b * k + rem;
      return worked(
        walk.batches(s, b, k, rem, alt),
        `A machine counts blanks before starting and after each full batch. No restocking occurs. The count after $n$ batches is given by ${alt ? `$f(0)=${s}$ and $f(n)=f(n-1)-${b}$ for each later reading` : `$f(n)=${s}-${b}n$`}. ${alt ? "How many different inputs are in the domain?" : "What is the largest possible input?"}`,
        alt ? k + 1 : k,
        `Use the ${s} starting blanks to find how many complete batches of ${b} can run.`,
        `Stock cannot be negative, so $${b}n\\le ${s}$. Since $${s}=${b}\\times ${k}+${rem}$, the last full batch is number ${k}.`,
        alt
          ? `The domain contains the integers from 0 through ${k}. Including the starting reading gives $${k}+1=${k + 1}$ inputs.`
          : `The input counts complete batches. The domain runs from 0 through ${k} in whole steps, so the largest input is ${k}.`,
      );
    },
  },
  {
    id: "fd-polygon-symmetry",
    benchmark: "GR.2.4",
    skill: "discrete-symmetry",
    title: "Turns and mirrors of a regular polygon",
    goal: "Use a turn at one corner to count matching rotations or mirror lines.",
    opening:
      "A regular polygon has equal sides and equal angles. Turning it by one corner’s share of a full revolution moves every vertex to the next. A mirror line folds the polygon onto itself.",
    method: [
      "Divide a full turn in degrees by the turn made at one corner. This counts the corners.",
      "Count one matching rotation per corner, including the zero turn. Count reflection lines using corners and side midpoints.",
    ],
    watch:
      "The exterior turn is the change in walking direction. It adds to the inside angle to make 180 degrees.",
    principle:
      "For an unmarked regular polygon with $n$ sides, the rotation group has order $n$. Each of its $n$ reflections has order 2 because applying it twice restores every point.",
    coach:
      "Trace a triangle and a square. Which mirror lines pass through side midpoints?",
    targets: ["rotation-order", "mirror-lines"],
    make(r, alt) {
      const counts = [3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36, 40],
        n = counts[r(0, counts.length - 1)]!,
        angle = 360 / n;
      return worked(
        walk.symmetry(n, angle, alt),
        `Walking around an unmarked regular polygon, you turn ${angle} degrees at each corner. ${alt ? "How many distinct lines of reflection symmetry does the polygon have?" : "How many rotations about the center through angles from 0 degrees up to but excluding 360 degrees map the polygon onto itself?"}`,
        n,
        `Count how many turns of ${angle} degrees make one complete revolution.`,
        `The turn at each corner is the same. One trip around the polygon gives a full turn, so there are $360\\div ${angle}=${n}$ corners.`,
        !alt
          ? `Each whole multiple of ${angle} degrees below a full turn, starting at zero, gives a matching rotation. Each must take a corner to a corner. There are ${n} such rotations.`
          : n % 2
            ? `Each of the ${n} corners determines a mirror through the opposite side’s midpoint. This accounts for all ${n} lines.`
            : `There are ${n / 2} mirrors through opposite corners and ${n / 2} through opposite side midpoints, giving ${n} lines in all.`,
      );
    },
  },
  {
    id: "fd-tile-shift",
    benchmark: "GR.2.4",
    skill: "discrete-symmetry",
    title: "Sliding a colored tiling",
    goal: "Find the shortest slide that preserves both the tile edges and the colors.",
    opening:
      "A tiling covers the plane with no gaps or overlaps. A translation slides every point the same distance in the same direction. Even when the edges line up, the colors must also match.",
    method: [
      "For a horizontal slide, count tiles between consecutive repeats of a color.",
      "For a vertical slide, add the row offset until the total is a multiple of the color period.",
      "Multiply the tile count or row count by the side length to get a distance.",
    ],
    watch:
      "A shorter diagonal slide might work. Use only the requested direction.",
    principle:
      "With a row period of $p$ tiles and a color offset of $s$ tiles per row, a vertical slide of $k$ rows preserves the pattern exactly when $p$ divides $ks$. Any nonzero translation has infinite order as a motion of points.",
    coach:
      "Ask why a slide can preserve the pattern while moving every tile to a new location.",
    targets: ["horizontal", "vertical"],
    make(r, alt) {
      const p = r(4, 12),
        offset = r(1, p - 1),
        width = r(2, 15);
      let rows = 1;
      while ((rows * offset) % p !== 0) rows++;
      return worked(
        walk.tiles(p, offset, width, rows, alt),
        `Square tiles of side ${width} cm form an infinite grid. Each row repeats a cycle of ${p} different colors. The row above shifts the colors ${offset} tile ${offset === 1 ? "space" : "spaces"} right. What is the shortest positive slide in cm straight ${alt ? "up" : "right"} that preserves the pattern?`,
        width * (alt ? rows : p),
        alt
          ? `Accumulate the row shift of ${offset} until the total spans whole cycles of ${p} colors.`
          : `Follow one color along a row of tiles ${width} cm wide. It recurs once every ${p} tiles.`,
        alt
          ? `The accumulated shifts are ${Array.from({ length: rows }, (_, i) => (i + 1) * offset).join(", ")} tile spaces. The first multiple of ${p} occurs after ${rows} rows.`
          : `Since every color in the cycle is different, the first matching tile to the right is ${p} places away.`,
        alt
          ? `The shortest upward slide is $${rows}\\times ${width}=${rows * width}$ cm.`
          : `The shortest rightward slide is $${p}\\times ${width}=${p * width}$ cm.`,
      );
    },
  },
  {
    id: "fd-remainder-loop",
    benchmark: "LT.1.1",
    skill: "discrete-iteration",
    title: "Repeated division with remainders",
    goal: "Find the greatest common divisor or trace how many divisions the method takes.",
    opening:
      "A common divisor divides two numbers exactly. It also divides the remainder when one is divided by the other. Replacing the larger number by that remainder gives a simpler problem.",
    method: [
      "Divide the larger number by the smaller. Record the remainder.",
      "Repeat with the smaller number and the remainder. When the remainder reaches zero, stop and use the last nonzero divisor.",
    ],
    watch:
      "Include the final division with remainder zero when counting divisions.",
    principle:
      "For positive integers $a$ and $b$ with $a=bq+r$ and $0\\le r<b$, a common divisor of $b$ and $r$ also divides $a$. Hence $\\gcd(a,b)=\\gcd(b,r)$. The remainders strictly decrease until zero.",
    coach:
      "Ask why a divisor of the smaller number and the remainder must divide the original larger number.",
    targets: ["common-divisor", "divisions"],
    make(r, alt) {
      const f = r(2, 13),
        first = f * r(27, 57),
        second = f * r(10, 25);
      let a = first,
        b = second;
      const steps: string[] = [];
      while (b !== 0) {
        const rem = a % b;
        steps.push(`$${a}=${Math.floor(a / b)}\\times ${b}+${rem}$`);
        a = b;
        b = rem;
      }
      return worked(
        walk.remainders(first, second, alt),
        `Start with ${first} and ${second}. Divide the larger by the smaller. Repeat with the smaller number and the remainder until the remainder is zero. ${alt ? "How many divisions does this take, including the final division?" : "What is the greatest common divisor of the starting numbers?"}`,
        alt ? steps.length : a,
        `Find the remainder when ${first} is divided by ${second}. Use that remainder to decide whether another division is needed.`,
        `Each remainder keeps the same common divisors when paired with the smaller number. The first division gives ${steps[0]}.`,
        ...steps
          .slice(1)
          .map((t) => `Using the previous divisor and remainder gives ${t}.`),
        alt
          ? `Count each division, including the last one with remainder zero. The number of divisions is ${steps.length}.`
          : `The final remainder is zero. The last nonzero divisor is the greatest common divisor, ${a}.`,
      );
    },
  },
  {
    id: "fd-disk-moves",
    benchmark: "LT.1.1",
    skill: "discrete-iteration",
    title: "Reducing a tower to a smaller tower",
    goal: "Find the shortest transfer of a stack of disks or the step when the largest moves.",
    opening:
      "Before moving a large disk, you must clear every smaller one. With three pegs, those smaller disks must all fit on the one spare peg.",
    method: [
      "Move the smaller stack to the spare peg. Move the largest disk once to the destination.",
      "Move the smaller stack onto the largest disk. To count the full transfer, double the smaller stack’s count and add one.",
    ],
    watch:
      "The largest disk moves after the first smaller transfer. The full solution needs a second smaller transfer.",
    principle:
      "The minimum move count starts at $M(0)=0$. Clearing and rebuilding the smaller stack each require at least $M(n-1)$ moves. One move of the largest disk suffices between them, so $M(n)=2M(n-1)+1$.",
    coach:
      "Ask the learner to show why moving the largest disk via the spare peg would require extra work.",
    targets: ["minimum", "largest-step"],
    make(r, alt) {
      const n = r(3, 12),
        before = 2 ** (n - 1) - 1;
      return worked(
        walk.disks(n, before, alt),
        `Three pegs hold one tower of ${n} disks of different sizes, smallest on top. Move one top disk at a time. Never place a larger disk on a smaller one. Transfer the tower to another peg in the fewest moves. ${alt ? "On which move does the largest disk move?" : "How many moves are needed?"}`,
        alt ? before + 1 : before * 2 + 1,
        `To move the bottom disk of the ${n}-disk tower, where must all smaller disks go first?`,
        `Starting with zero moves for no disks, double the count and add one for each new disk. For 1 through ${n - 1} disks, the counts are ${Array.from({ length: n - 1 }, (_, i) => 2 ** (i + 1) - 1).join(", ")}.`,
        alt
          ? `Clearing the smaller stack takes ${before} moves. The largest disk moves next, on move $${before}+1=${before + 1}$.`
          : `Clearing and rebuilding the smaller stack takes ${before} moves each time. Add one move for the largest disk. The minimum is $2\\times ${before}+1=${2 * before + 1}$.`,
      );
    },
  },
  {
    id: "fd-fractal-count",
    benchmark: "LT.1.2",
    skill: "discrete-recursion",
    title: "Counting pieces of a fractal",
    goal: "Find the count or total length after repeating a cut on every remaining segment.",
    opening:
      "A fractal can be made by repeating the same rule on smaller copies. Cut a segment into three equal parts and remove the middle one. Cutting both survivors again leaves four pieces.",
    method: [
      "Multiply the number of pieces by the number kept from each cut. Divide the length of one piece by the number of equal parts.",
      "Repeat both operations once per round. Multiply the final count by the final length of one piece.",
    ],
    watch:
      "The number of pieces can grow while their total length shrinks. Keep the two measurements separate.",
    principle:
      "If each segment keeps $k$ of $p$ equal parts, the total length satisfies $L(n)=L(n-1)k/p$ starting from $L(0)$. Thus $L(n)=L(0)(k/p)^n$.",
    coach:
      "Ask why the same fraction of the total length survives each cut, even as the number of cuts changes.",
    targets: ["segments", "total-length"],
    make(r, alt) {
      const k = r(2, 4),
        p = 2 * k - 1,
        n = r(2, 5),
        piece = r(2, 11),
        length = piece * p ** n,
        count = k ** n;
      return worked(
        walk.fractal(length, p, k, n, piece, count, alt),
        `Start with a segment ${length} mm long. In each round, divide every surviving segment into ${p} equal parts. Keep alternate parts, starting with the first, and discard the others. After ${n} rounds, ${alt ? "what is the total surviving length in mm?" : "how many segments remain?"}`,
        alt ? count * piece : count,
        `Number the ${p} equal parts starting at one. How many odd positions survive one round?`,
        `Each cut keeps the odd positions among ${p} parts. Each segment leaves ${k} pieces.`,
        `The count multiplies by ${k} each round, giving $${k}^{${n}}=${count}$ segments.`,
        ...(alt
          ? [
              `Each division shortens a single piece by a factor of ${p}. Its final length is $${length}\\div ${p}^{${n}}=${piece}$ mm.`,
              `Together the segments measure $${count}\\times ${piece}=${count * piece}$ mm.`,
            ]
          : []),
      );
    },
  },
  {
    id: "fd-fib-growth",
    benchmark: "LT.1.2",
    skill: "discrete-recursion",
    title: "Adding the previous two terms",
    goal: "Extend a two-term recurrence forward or recover a missing earlier term.",
    opening:
      "The Fibonacci sequence begins with 1 and 1. Each new term adds the previous two, giving 2, 3, 5 and 8. The same rule also works with different starting values.",
    method: [
      "Keep the last two numbers visible. Add them to find the next one, then move the pair forward one place.",
      "To move backward, subtract the earlier member of the known pair from the later one. Check by adding forward again.",
    ],
    watch:
      "For a step backward, the new pair keeps the earlier known term. For a step forward, it keeps the later known term.",
    principle:
      "Given $f(1)$ and $f(2)$, the rule $f(n)=f(n-1)+f(n-2)$ for $n\\ge3$ determines each later term. Subtraction recovers $f(n-2)=f(n)-f(n-1)$.",
    coach:
      "Ask why one starting number cannot determine all later terms under this rule.",
    targets: ["forward", "backward"],
    make(r, alt) {
      const a = r(1, 11),
        b = r(1, 12),
        n = r(5, 9),
        values = [a, b];
      for (let i = 2; i < n; i++) values.push(values[i - 1]! + values[i - 2]!);
      const v = values[n - 1]!,
        u = values[n - 2]!;
      return worked(
        walk.fibonacci(values, alt),
        `Starting with term 3, every term is the sum of the two preceding terms. ${alt ? `Term ${n - 1} is ${u} and term ${n} is ${v}. What is term 1?` : `Term 1 is ${a} and term 2 is ${b}. What is term ${n}?`}`,
        alt ? a : v,
        alt
          ? `Subtract ${u} from ${v} to recover the term just before ${u}.`
          : `Begin by combining ${a} and ${b}. Which two numbers do you need for the next sum?`,
        alt
          ? `The preceding term is $${v}-${u}=${v - u}$ because adding ${u} must produce ${v}.`
          : `The third term is $${a}+${b}=${a + b}$. Keep the last two terms for each addition.`,
        alt
          ? `Work backward from term ${n}. The values are ${values.slice().reverse().join(", ")}. The first term is therefore ${a}.`
          : `Adding the two most recent values gives the list ${values.join(", ")}. The value at position ${n} is ${v}.`,
      );
    },
  },
  {
    id: "fd-finite-difference",
    benchmark: "LT.1.2",
    skill: "discrete-recursion",
    title: "When the increases increase",
    goal: "Find a constant second difference or use it to predict a later term.",
    opening:
      "Look at 3, 7 and 13. The jumps are 4 and 6. If the jumps always grow by 2, the next jump is 8 and the next value is 21.",
    method: [
      "Subtract each term from the following term to find each jump, called a first difference.",
      "Subtract adjacent jumps to find the second difference. Add that change to the last jump before adding the new jump to the last term.",
    ],
    watch:
      "A constant second difference describes the change in a jump. Add the whole new jump to get the next term.",
    principle:
      "Starting from $f(0)$ with first jump $d$ and constant second difference $c$, $f(n)=f(0)+nd+c n(n-1)/2$. The extra jumps sum to $c(0+1+\\dots+(n-1))$ for $n\\ge1$.",
    coach:
      "Ask what additional information justifies extending the observed pattern.",
    targets: ["second-difference", "later-term"],
    make(r, alt) {
      const a = r(2, 22),
        d = r(3, 15),
        c = r(2, 9),
        n = r(5, 10),
        v = a + n * d + (c * n * (n - 1)) / 2;
      return worked(
        walk.differences(a, d, c, n, v, alt),
        `A sequence begins with ${a}, ${a + d}, ${a + 2 * d + c}, ${a + 3 * d + 3 * c}. Its consecutive jumps increase by a constant amount. ${alt ? `What is the term at index ${n}, with the first term at index zero?` : "By how much does each jump increase?"}`,
        alt ? v : c,
        `Find the jump from ${a} to ${a + d}, then compare it with the jump from ${a + d} to ${a + 2 * d + c}.`,
        `The jumps are ${d}, ${d + c} and ${d + 2 * c}. Each jump grows by $${d + c}-${d}=${c}$.`,
        alt
          ? `From index zero to index ${n}, add ${n} jumps starting at ${d}. Their sum is $${n}\\times ${d}+${c}\\times ${(n * (n - 1)) / 2}=${v - a}$ because the extra increases occur 0 through ${n - 1} times.`
          : `The next jump would be $${d + 2 * c}+${c}=${d + 3 * c}$. Subtracting adjacent jumps again gives ${c}.`,
        ...(alt ? [`Add the original value to get $${a}+${v - a}=${v}$.`] : []),
      );
    },
  },
  {
    id: "fd-repeated-deposit",
    benchmark: "LT.1.2",
    skill: "discrete-recursion",
    title: "Growth followed by a deposit",
    goal: "Model repeated multiplication followed by a fixed addition.",
    opening:
      "If a sponsor doubles 10 points and then adds 3, the new balance is 23. In the next round, all 23 points double. Earlier bonuses grow for more rounds than later bonuses.",
    method: [
      "Multiply the old balance by the growth factor. Then add the new bonus.",
      "Repeat for the specified number of rounds. To reverse one round, subtract the bonus first and divide by the factor.",
    ],
    watch:
      "A bonus paid at the end of the round starts growing in the next round.",
    principle:
      "The rule $f(n)=qf(n-1)+b$ starts at $f(0)$. After $n$ rounds, the starting amount has grown to $q^nf(0)$. The bonuses add $b(q^n-1)/(q-1)$ for $q\\ne1$.",
    coach:
      "Ask how the final balance would change if each bonus came before multiplication.",
    targets: ["final-balance", "original-balance"],
    make(r, alt) {
      const seed = r(5, 28),
        q = r(2, 4),
        b = r(3, 17),
        n = r(3, 6),
        terms = [seed];
      for (let i = 1; i <= n; i++) terms.push(q * terms[i - 1]! + b);
      const last = terms[n]!;
      return worked(
        walk.deposits(terms, q, b, alt),
        `Each round multiplies the current point balance by ${q} and then adds ${b} points. ${alt ? `After ${n} rounds the balance is ${last} points. How many points were there originally?` : `With ${seed} starting points, how many points are there after ${n} rounds?`}`,
        alt ? seed : last,
        alt
          ? `Remove the last bonus of ${b} points from ${last} before undoing the multiplication by ${q}.`
          : `Apply the factor of ${q} to all ${seed} starting points before adding ${b}.`,
        `The rule is $f(n)=${q}f(n-1)+${b}$ for each round $n$.`,
        alt
          ? `The previous balance is $(${last}-${b})\\div ${q}=${terms[n - 1]}$. Read the balances backward through ${terms.slice().reverse().join(", ")}. The original balance was ${seed} points.`
          : `The first round gives $${q}\\times ${seed}+${b}=${terms[1]}$. The balances in order are ${terms.join(", ")}. The final balance is ${last} points.`,
      );
    },
  },

  {
    id: "fd-turn-order",
    benchmark: "GR.2.4",
    skill: "discrete-symmetry",
    title: "How many turns restore each point?",
    goal: "Find the order of a rotation or the number of full revolutions it takes.",
    opening:
      "A square looks unchanged after a quarter turn. A mark on one corner takes four quarter turns to come back. The order of a turn counts repetitions until every point returns.",
    method: [
      "Count the number of steps a corner moves in one turn and the number of steps around the whole polygon.",
      "List multiples of the step size until one is divisible by the number of corners. Divide that travel by the number of corners to count complete revolutions.",
    ],
    watch:
      "A rotation can match the outline long before a marked corner returns to its original place.",
    principle:
      "For a regular polygon with $n$ corners, the order of a rotation by $k$ corner steps is the least positive integer $m$ with $n$ dividing $mk$. Then the rotation has swept $mk/n$ complete revolutions.",
    coach:
      "Use six labeled corners. Compare moving by two places each time with moving by three.",
    targets: ["order", "revolutions"],
    make(r, alt) {
      const n = r(5, 16),
        k = r(2, n - 1);
      let m = 1;
      while ((m * k) % n !== 0) m++;
      const revolutions = (m * k) / n;
      return worked(
        walk.turns(n, k, m, revolutions, alt),
        `Mark a corner of a regular polygon with ${n} sides. Each turn moves every corner forward ${k} corner positions clockwise about the center. ${alt ? "How many complete revolutions has the mark traveled when it first returns to its start at the end of a turn?" : "What is the smallest positive number of turns that returns every corner to its original position?"}`,
        alt ? revolutions : m,
        `Track the marked corner in steps of ${k}. After how many steps has it traveled a multiple of ${n} positions?`,
        `A complete revolution takes ${n} corner positions. At the ends of successive turns the totals are ${Array.from({ length: m }, (_, i) => (i + 1) * k).join(", ")} positions.`,
        alt
          ? `The first total divisible by ${n} is ${m * k}. Each full revolution covers ${n} positions. The number of complete revolutions is $${m * k}\\div ${n}=${revolutions}$.`
          : `The first total divisible by ${n} is ${m * k}. Each turn covers ${k} positions, so the minimum number of turns is $${m * k}\\div ${k}=${m}$.`,
      );
    },
  },
  {
    id: "fd-percent-growth",
    benchmark: "AR.10.2",
    skill: "discrete-sequences",
    title: "Crossing a percentage threshold",
    goal: "Find the first period when repeated percentage changes cross a target.",
    opening:
      "A 10 percent rise changes 50 to 55. The next increase uses 55 as its starting value. Multiplying by the same factor each period accounts for this change automatically.",
    method: [
      "For growth add the decimal rate to one. For decay subtract it from one. Multiply the original amount by the resulting factor once per period.",
      "Check two consecutive periods. The earlier amount must miss the target and the next must meet it.",
    ],
    watch:
      "Keep all digits until you compare the amounts with the target. Rounding early can change the crossing time.",
    principle:
      "For initial amount $A$ and constant percentage change written as a signed decimal $r$, $f(n)=A(1+r)^n$ after $n$ periods. A positive factor below one produces decay.",
    coach:
      "Ask why the percentage stays constant even though the change in units varies.",
    targets: ["percent-rise", "percent-fall"],
    make(r, fall) {
      const a = r(80, 180),
        rate = r(1, 3),
        d = 10 + (fall ? -rate : rate),
        factor = d / 10,
        n = r(3, 6);
      // Finite decimal products keep the displayed boundary tests exact.
      const value = (index: number) => (a * d ** index) / 10 ** index;
      const before = value(n - 1),
        after = value(n);
      const goal = fall
        ? r(Math.ceil(after), Math.ceil(before) - 1)
        : r(Math.floor(before) + 1, Math.floor(after));
      return worked(
        walk.pond(value, n, goal, factor, fall),
        `At day zero a pond holds ${a} liters. Each day its volume ${fall ? "decreases" : "increases"} by ${10 * rate} percent of the previous day’s volume. On which day does it first hold at ${fall ? "most" : "least"} ${goal} liters?`,
        n,
        `Write ${10 * rate} percent as a decimal. ${fall ? "Subtract it from" : "Add it to"} one to get the daily multiplier.`,
        `Each day multiplies the previous volume by $1${fall ? "-" : "+"}${rate / 10}=${factor}$. After $n$ days the volume is $${a}\\cdot ${factor}^{n}$ liters.`,
        `Starting on the first day, the volumes are ${Array.from({ length: n }, (_, i) => value(i + 1)).join(", ")} liters.`,
        `The volume ${fall ? "falls" : "rises"} every day. Day ${n - 1} misses the target of ${goal} liters. Day ${n} is the first to meet it.`,
      );
    },
  },

  {
    id: "fd-sensor-domain",
    benchmark: "AR.10.6",
    skill: "discrete-sequences",
    title: "Reading times with gaps",
    goal: "Find the allowed input times for a sequence recorded at regular intervals.",
    opening:
      "A sensor taking a reading every 5 minutes might report at minutes 3, 8 and 13. Its domain is the set of input times at which a reading actually exists.",
    method: [
      "List the first input time. Subtract it from the stopping time to find the available interval.",
      "Count the complete gaps between readings. Add those gaps to the first time to find the last input.",
      "When counting readings, include the first one and check whether another would fall after the stop.",
    ],
    watch:
      "A time can fall between the first and last readings and still be absent from the domain.",
    principle:
      "If the first reading is at minute $a$ and the spacing is $d>0$ minutes, the input times are $a+kd$ for whole $k\\ge0$ with $a+kd\\le T$. Here $T$ is the last permitted minute.",
    coach:
      "Choose a minute just after a reading. Ask why the formula can have a value there even though no measurement exists.",
    targets: ["last-reading", "missing-minutes"],
    make(r, missing) {
      const first = r(3, 16),
        gap = r(3, 11),
        steps = r(4, 10),
        last = first + steps * gap,
        stop = last + r(0, gap - 1),
        base = r(12, 37);
      const times = Array.from(
        { length: steps + 1 },
        (_, i) => first + i * gap,
      );
      return worked(
        walk.readings(times, gap, stop, missing),
        `A sensor records at minute ${first} and every ${gap} minutes afterward through minute ${stop}, inclusive. At each recorded minute $t$, its reading is $f(t)=${base}+2t$. ${missing ? `How many whole minutes from ${first} through ${stop}, including both ends, are missing from the domain of $f$?` : "What is the largest input in the domain of $f$?"}`,
        missing ? stop - first - steps : last,
        `Start at minute ${first}. Add ${gap} for each new reading, stopping before the first time that exceeds ${stop}.`,
        `The recorded minutes are ${times.join(", ")}. Another reading would come at minute ${last + gap}, after the stop.`,
        missing
          ? `The interval contains $${stop}-${first}+1=${stop - first + 1}$ whole minutes. Only ${steps + 1} have readings, so $${stop - first + 1}-${steps + 1}=${stop - first - steps}$ minutes are absent from the domain.`
          : `Only recorded times are inputs. The last recorded minute is ${last}.`,
      );
    },
  },

  {
    id: "fd-copy-rule",
    benchmark: "AR.10.5",
    skill: "discrete-sequences",
    title: "Writing a repeated multiplication rule",
    goal: "Recover a growth factor and starting count from two later observations.",
    opening:
      "If every box becomes three boxes, then two rounds turn each box into nine. To recover the multiplier for one round, find the positive number whose square gives the two-round factor.",
    method: [
      "Divide the later count by the earlier count. Two rounds separate the measurements, so find the positive square root of that ratio.",
      "Undo two rounds to get the starting count. Check both later counts using the same multiplier.",
    ],
    watch:
      "The ratio between rounds two and four measures two rounds of change. Using it at every round makes the count grow too fast.",
    principle:
      "For initial count $b$ and a positive multiplier $q$, the direct rule is $f(n)=bq^n$. The recursive form uses $f(0)=b$ and $f(n)=qf(n-1)$ for positive whole numbers $n$.",
    coach:
      "Ask the learner to write both rules and predict the missing count between the two observations.",
    targets: ["initial-value", "multiplier"],
    make(r, multiplier) {
      const start = r(3, 24),
        ratio = r(2, 6),
        second = start * ratio ** 2,
        fourth = start * ratio ** 4;
      return worked(
        walk.copies(start, ratio, second, fourth, multiplier),
        `A printer replaces every design with the same whole number of copies each round. There are ${second} designs after round 2 and ${fourth} after round 4. Let $f(n)$ count designs after $n$ rounds. ${multiplier ? "Write $f(n)=qf(n-1)$ for later rounds. What is $q$?" : "Write $f(n)=bq^n$ starting at round zero. What is $b$?"}`,
        multiplier ? ratio : start,
        `How many times as large is ${fourth} as ${second}? That factor covers two rounds.`,
        `The factor across two rounds is $${fourth}\\div ${second}=${ratio ** 2}$. The positive factor for one round is ${ratio} because $${ratio}\\times ${ratio}=${ratio ** 2}$.`,
        multiplier
          ? `Every round uses the same multiplier. The rule is $f(n)=${ratio}f(n-1)$, so $q=${ratio}$.`
          : `Undo two rounds to get $f(0)=${second}\\div ${ratio ** 2}=${start}$. The direct rule is $f(n)=${start}\\cdot ${ratio}^n$, so $b=${start}$.`,
      );
    },
  },
];
