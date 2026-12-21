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
    goal: "Find the greatest number of deluxe kits you can include and the fewest basic kits you must keep.",
    reasonGoal:
      "Explain why every upgrade removes one basic kit while keeping the order size fixed.",
    opening:
      "An order must contain exactly 10 kits. Putting in 4 deluxe kits leaves room for $10-4=6$ basic ones. To include another deluxe kit, swap out a basic one. The count stays fixed, so only the extra cost matters.",
    headline: "How much does a swap cost?",
    bridge:
      "Buy 8 kits with 37 dollars. Basic kits cost 4 dollars and deluxe kits cost 6 dollars. Eight basic kits cost $8\\times4=32$ dollars, leaving $37-32=5$ dollars. Each swap costs $6-4=2$ dollars. Two swaps leave 1 dollar, too little for another. Check both limits. The 6 basic and 2 deluxe kits cost $6\\times4+2\\times6=36$ dollars. “At most 37” includes 37. Write $C\\le37$ for a cost $C$ no greater than 37 dollars.",
    method: [
      "Multiply the exact count by the lower price. If even that order costs too much, no mix works.",
      "Subtract the starting cost from the budget. Divide the money left by the extra cost per swap. Count only complete swaps.",
      "Stop when every kit has been upgraded or the money left cannot cover another swap. Subtract the upgrades from the order size to find the fewest basic kits.",
      "Price the final order and test one more swap if any basic kits remain.",
    ],
    watch:
      "A swap replaces a kit already paid for. Charging the full deluxe price again counts the basic price twice.",
    secondWatch:
      "Leftover money may be too little for another swap. Compare it with the price difference before adding an upgrade.",
    principle:
      "Let $x$ and $y$ count basic and deluxe kits. Both are whole numbers, so zero is allowed and fractions are excluded. An exact order of $n$ kits requires $x+y=n$. Let $a$ and $b$ be the prices, with $b$ higher. A budget of $B$ means the cost is at most $B$, written $ax+by\\le B$. Replacing $x$ by $n-y$ gives the cost $an+(b-a)y$. Each extra deluxe kit raises that cost by $b-a$.",
    terms: ["equation", "inequality", "whole-number"],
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
    goal: "Find the largest load that fits and count all the allowed loads.",
    reasonGoal:
      "Explain why every whole count between the lightest and heaviest allowed loads works.",
    opening:
      "A van needs at least 10 crates. It already holds 7, so adding 2 leaves it short. Adding 3 meets the count. To see how many more might fit, also check the weight.",
    headline: "Count the choices between two limits",
    bridge:
      "Suppose 4 crates are aboard and the van needs at least 6. It has room for another 23 kg. Each new crate weighs 5 kg. Add at least $6-4=2$ crates. Four weigh $4\\times5=20$ kg, but five weigh 25 kg. The possible additions are 2, 3 and 4. The largest addition is 4, yet there are only 3 choices. If $h$ counts added crates, write $2\\le h\\le4$ to say that $h$ is at least 2 and at most 4.",
    method: [
      "Subtract the number aboard from the required count. If that count is already met, the smallest addition is zero.",
      "Multiply the number aboard by the weight of each loaded crate. Subtract that weight from the limit to find the capacity left.",
      "Divide by the weight of one new crate. Keep only full crates because a partial crate cannot be loaded.",
      "Compare the limits. If they overlap, subtract the smallest addition from the largest and add one to count both ends.",
    ],
    watch:
      "Subtracting the endpoints counts gaps. If the same number meets both limits exactly, zero gaps still give one choice.",
    secondWatch:
      "Before dividing by the weight of a new crate, subtract the weight already aboard. The van must carry both kinds.",
    principle:
      "A feasible load is one that obeys every limit. Let $L$ be the fewest additions needed and $U$ the most that fit. An allowed whole count $h$ is at least $L$ and at most $U$, written $L\\le h\\le U$. Every count between works because each new crate adds the same positive weight. There are $U-L+1$ choices when $L\\le U$ and none otherwise.",
    terms: ["inequality", "compound-inequality", "whole-number"],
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
    goal: "Choose how many of each item to make and find the greatest profit within two limits.",
    reasonGoal:
      "Explain why using every available board and hour need not earn the most money.",
    opening:
      "With 6 boards, a shop can build 3 stools that use 2 boards each. If each stool also takes an hour, a two-hour shift rules out that plan. A feasible plan is one that fits every limit. Profit is the money earned after costs.",
    headline: "Why a mix can earn more",
    bridge:
      "Suppose a stool uses 2 boards and 1 hour. A shelf uses 1 board and 2 hours. With 6 boards and 6 hours, the shop can make 3 stools alone or 3 shelves alone. At 4 dollars per stool and 5 per shelf, those plans earn 12 and 15 dollars. Making 2 of each uses $2\\times2+2=6$ boards and $2+2\\times2=6$ hours. It earns $2\\times4+2\\times5=18$ dollars. If $x$ counts stools and $y$ shelves, the board limit is $2x+y\\le6$. The symbol $\\le$ means “at most.”",
    method: [
      "Plot $x$ stools to the right and $y$ shelves upward. Boards used are $2x+y$ and hours used are $x+2y$. Draw each limit where the resource runs out. Keep the side containing zero production.",
      "Set one count to zero to find how many of the other item fit. Use the tighter limit. Repeat with the other count set to zero.",
      "At the crossing, double the board equation and subtract the hours equation. This cancels $y$, a method called elimination. Divide by 3 to find $x$, then find $y$ from the board equation. Discard the crossing if either count is negative.",
      "At every allowed corner, including zero production, multiply each count by its profit and add. Choose the greatest total and read the requested count or profit.",
    ],
    watch:
      "A plan that uses exactly the available boards may take too many hours. Check both totals before comparing profits.",
    secondWatch:
      "A fractional plan cannot be built. If every winning corner has a fractional count, compare feasible whole counts separately. Rounding can break a limit.",
    principle:
      "A linear profit has fixed earnings per item, say $ax+by$ dollars for rates $a$ and $b$. Along any straight edge it rises steadily, falls steadily or stays constant. One end therefore earns at least as much as any point on the edge. Draw a straight line through a plan inside the allowed region. At least one end of the cut earns as much as that plan. So if straight sides enclose the region and the boundary is allowed, some corner earns the greatest profit. A winning corner with whole counts also solves the whole-item problem.",
    terms: ["inequality", "coordinate-plane", "elimination"],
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
        `At the crossing, all boards and hours are used. Double both sides of $2x+y=${wood}$ to get $4x+2y=${2 * wood}$. This matches the $2y$ in the hours equation.`,
        `Subtract $x+2y=${hours}$ from the doubled equation. The shelf terms cancel, leaving $3x=${2 * wood}-${hours}=${3 * x}$. Divide by 3 to get $x=${3 * x}\\div3=${x}$ stools.`,
        `Each stool uses 2 boards. The remaining boards give $y=${wood}-2\\times${x}=${y}$ shelves. Both counts are whole and positive. Check the hours with $${x}+2\\times${y}=${hours}$.`,
        `Making nothing earns zero. With stools alone, the boards allow $${wood}\\div2=${wood / 2}$ stools. These use ${wood / 2} of the ${hours} hours and earn $${wood / 2}\\times${a}=${(a * wood) / 2}$ dollars.`,
        `With shelves alone, the hours allow $${hours}\\div2=${hours / 2}$ shelves. These use ${hours / 2} of the ${wood} boards and earn $${hours / 2}\\times${b}=${(b * hours) / 2}$ dollars.`,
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
    goal: "Find the least expensive combination of packs and how many of each kind to buy.",
    reasonGoal:
      "Explain how buying some higher-priced packs can lower the total cost.",
    opening:
      "A project needs at least 5 red tiles. Packs containing 2 red tiles each require 3 packs, even though that supplies 6. Extra tiles are allowed. When a second color is required, every order must supply enough of both colors.",
    headline: "What makes a cheap pack expensive?",
    bridge:
      "A warm pack gives 2 red tiles and 1 blue for 3 dollars. A cool pack gives 1 red and 2 blue for 4 dollars. For 6 of each color, warm packs alone require 6 packs because each has only 1 blue tile. That costs 18 dollars. Cool packs alone cost $6\\times4=24$ dollars. Two of each give exactly 6 of each color for $2\\times3+2\\times4=14$ dollars. For $x$ warm packs and $y$ cool packs, write $2x+y\\ge6$ for red tiles. The symbol $\\ge$ means “at least.”",
    method: [
      "Plot $x$ warm packs to the right and $y$ cool packs upward. Red tiles total $2x+y$ and blue tiles total $x+2y$. Draw each line where its minimum is met exactly. Keep the side with more tiles.",
      "For an order using one kind alone, check the number needed for each color. Take the larger count so both needs are met. Repeat for the other kind.",
      "At the crossing, double the blue equation and subtract the red equation. This cancels $x$, a method called elimination. Divide by 3 to find $y$, then find $x$ from the blue equation. Discard the crossing if either count is negative.",
      "Compare the allowed corners. Multiply each pack count by its price and add. For the cool pack count, read $y$ from the cheapest plan.",
    ],
    watch:
      "A cost in dollars and a count of packs answer different questions. Write both beside each plan. A winning order may contain zero cool packs.",
    secondWatch:
      "An order can meet one minimum and miss the other. Count red and blue tiles separately before comparing prices.",
    principle:
      "A feasible order meets both requirements. For red and blue minimums $R$ and $B$, “at least” gives $2x+y\\ge R$ and $x+2y\\ge B$. Both counts must be zero or greater. Positive pack prices make extra packs costly, so seek the lowest cost along the lower boundary. Along each straight section the cost changes at a fixed rate. One end costs no more than any point on that section. If a cheapest corner uses whole packs, no whole order costs less. If every cheapest corner has a fractional count, the corner comparison alone cannot identify the best whole order. Check feasible whole counts separately.",
    terms: ["inequality", "coordinate-plane", "elimination"],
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
        `At the crossing, both minimums are exact. Double both sides of the blue equation $x+2y=${blue}$ to get $2x+4y=${2 * blue}$. This matches the $2x$ in the red equation.`,
        `Subtract the red equation $2x+y=${red}$. The warm pack terms cancel, leaving $3y=${2 * blue}-${red}=${3 * y}$. Divide by 3 to get $y=${3 * y}\\div3=${y}$ cool packs.`,
        `Each cool pack supplies 2 blue tiles. The remaining blue tiles require $x=${blue}-2\\times${y}=${x}$ warm packs. Both counts are whole and positive. Check the red total with $2\\times${x}+${y}=${red}$.`,
        `Each warm pack supplies only 1 blue tile. Buying ${blue} warm packs alone also gives ${2 * blue} red tiles, enough for both colors. This costs $${blue}\\times${a}=${a * blue}$ dollars.`,
        `Each cool pack supplies only 1 red tile. Buying ${red} cool packs alone also gives ${2 * red} blue tiles, enough for both colors. This costs $${red}\\times${b}=${b * red}$ dollars.`,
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
    goal: "Use two known rows to find the first row or predict a later seat count.",
    reasonGoal:
      "Check whether a third seat count fits the same increase per row.",
    opening:
      "The rows of a theater have 8, 11 and 14 seats. Each step forward adds 3 seats. Moving back a row undoes that step by subtracting 3. You can use this shortcut whenever every step adds the same amount.",
    headline: "Count spaces between row numbers",
    bridge:
      "Row 3 has 16 seats and row 7 has 28. The increase of $28-16=12$ seats covers $7-3=4$ steps. That gives $12\\div4=3$ seats per step. Row 1 lies two steps before row 3, so it has $16-2\\times3=10$ seats. Check by taking six steps from row 1 to row 7. The result is $10+6\\times3=28$.",
    method: [
      "Subtract the earlier row number from the later one to count how many equal increases occurred.",
      "Subtract the earlier seat count from the later count. Divide this change by the number of steps to find the increase per row.",
      "Choose a known row. Multiply the number of steps to the requested row by the increase. Add for a later row and subtract for an earlier one.",
      "Use the same increase to reach the other known row. Both counts must agree.",
    ],
    watch:
      "From row 1 to row 5 there are four steps. Mark the gaps between rows before multiplying.",
    secondWatch:
      "To move to an earlier row, subtract the increases. Add them back to check that you reach the known row.",
    principle:
      "A sequence is an ordered list of numbers. Each entry is a term. In an arithmetic sequence, the same amount is added at every step. That amount is the common difference $d$. Write $f(i)$ for the count at row $i$. For any other row $k$, the count is $f(k)=f(i)+(k-i)d$. The step count $k-i$ is negative for earlier rows. Two observations alone cannot prove that the increase stays constant.",
    terms: ["arithmetic-sequence", "common-difference", "term-sequence"],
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
    goal: "Find the first week a balance reaches a goal and how much money is left above it.",
    reasonGoal:
      "Show why one fewer deposit would leave the saver short of the goal.",
    opening:
      "A balance is the money in an account. Start with 10 dollars and deposit another 4 dollars at the end of each week. The balance rises to 14 dollars and then 18. A goal of 15 dollars is first reached after two deposits, even though the balance never equals 15.",
    headline: "A partial week brings no deposit",
    bridge:
      "Start with 23 dollars. To reach 50 dollars, another $50-23=27$ dollars are needed. With 6 dollars per week, four deposits add only $4\\times6=24$ dollars. Five bring the balance to $23+5\\times6=53$ dollars. That is $53-50=3$ dollars above the goal. The previous balance of 47 proves that five weeks is the first time.",
    method: [
      "Subtract the starting balance from the goal. If the goal is already met, zero weeks are needed.",
      "Divide the shortfall by the weekly deposit. A remainder is money still missing after the complete deposits. If any money is missing, add one whole week.",
      "Multiply the week count by the deposit and add the starting balance. Subtract the goal to find the excess, the amount above it.",
      "Check the previous week if there was one. Its balance must be below the goal.",
    ],
    watch:
      "If deposits cover the shortfall exactly, stop there. A balance equal to the goal qualifies and leaves zero excess.",
    secondWatch:
      "Count the starting balance once, at week zero. The first deposit arrives at the end of week 1.",
    principle:
      "Let $B$ be the starting balance and $d$ a positive weekly deposit in the same money units. With no other changes, the balance after $n$ complete weeks is $B+nd$. For goal $G$, take the smallest whole $n$ for which the balance is at least $G$, written $B+nd\\ge G$. If a deposit was needed, the excess is smaller than one deposit.",
    terms: ["arithmetic-sequence", "inequality", "remainder"],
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
          ? `The excess is $${final}-${target}=${extra}$ ${extra === 1 ? "dollar" : "dollars"}.`
          : `The first balance at or above the goal occurs after ${k} weeks.`,
      );
    },
  },
  {
    id: "fd-scale-growth",
    benchmark: "AR.10.2",
    skill: "discrete-sequences",
    title: "Growth by a fixed factor",
    goal: "Find the multiplier between stages and the first stage with enough marks.",
    reasonGoal:
      "Explain why the number added can grow even when the multiplier stays fixed.",
    opening:
      "A drawing starts with 3 marks. If every mark becomes 2 marks, the counts go from 3 to 6 to 12. The amount added changes from 3 to 6. What stays fixed is the multiplier, the number you multiply by each time.",
    headline: "Why the first count belongs to stage zero",
    bridge:
      "A design has 4 marks before any changes and 12 after one change. A fixed multiplier must be $12\\div4=3$. Check that $4\\times3=12$. The next counts are $12\\times3=36$ and $36\\times3=108$. To reach at least 40 marks takes three changes. The fourth count in the list belongs to stage 3. Three copies of 3 multiplied together are written $3^3=3\\times3\\times3$. The raised number counts the multiplications applied to the starting amount.",
    method: [
      "Divide the stage 1 count by the positive stage 0 count. Multiplying by this result must reproduce stage 1.",
      "Label the starting count zero. Multiply the latest count by the same number and advance one stage at a time.",
      "Stop at the first count equal to or above the target. Check that the count just before it falls short.",
    ],
    watch:
      "Adding the first increase at every stage gives a different rule. Test the operation on the second change before extending the list.",
    secondWatch:
      "A list of four counts starting at stage zero ends at stage 3. Count the changes between entries.",
    principle:
      "A geometric sequence is an ordered list made by multiplying each entry by the same number, called the common ratio. With starting count $a$ and multiplier $q$, stage $n$ has $a\\cdot q^n$ marks. The power $q^n$ means multiplying by $q$ once per stage, with $q^0=1$ for positive $q$. With a positive start and $q$ greater than 1, the counts strictly increase.",
    terms: ["geometric-sequence", "common-ratio", "exponent"],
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
    goal: "Apply the same selection rule each round or work backward to the original group.",
    reasonGoal:
      "Explain why multiplying by the group size reverses one round of selection.",
    opening:
      "If 1 contestant out of every 3 advances, split 12 contestants into four groups of 3. One from each group gives $12\\div3=4$ survivors. Working backward, each survivor accounts for a group of 3, so $4\\times3=12$ contestants started.",
    headline: "One group for each survivor",
    bridge:
      "Suppose 1 out of every 2 contestants advances and 5 remain after three rounds. One round earlier there were $5\\times2=10$ people. Repeating gives 20 and then 40 at the start. Check in the forward direction. Halving 40 three times gives 20, then 10, then 5. The three divisions together divide by $2^3$, meaning $2\\times2\\times2=8$.",
    method: [
      "Identify the group size. One survivor comes from every complete group, so divide the current count by that size to go forward one round.",
      "To move back one round, multiply the survivors by the group size to rebuild all groups.",
      "Label the start round zero. Count one operation per round and reverse the operations to check the result.",
    ],
    watch:
      "Removing the same number each round changes the rule. Form fresh groups from the people left after each round.",
    secondWatch:
      "A partial group has no stated rule. If a division leaves a remainder, check the group size and starting count before continuing.",
    principle:
      "Let $q$ be the group size, a whole number greater than 1. The fraction $\\frac{1}{q}$ means 1 survivor from each group of $q$. Starting with $A$ people, after $n$ rounds there are $A\\div q^n$ survivors. The power $q^n$ uses $n$ copies of $q$ multiplied together. This model requires exact division at every round. No rule for an incomplete group has been supplied.",
    terms: ["geometric-sequence", "common-ratio", "inverse-operation"],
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
    goal: "Write a rule that uses the previous count or a rule that uses just the tray number.",
    reasonGoal: "Show why both rules give the same count on every tray.",
    opening:
      "Trays hold 9, 12 and 15 rolls. To find the next count, add 3 to 15. To find tray 20 without writing the whole list, start at 9 and add 3 for each of the 19 steps from tray 1.",
    headline: "What the constant tells you",
    bridge:
      "Tray 1 has 7 rolls and tray 4 has 19. Equal increases give $(19-7)\\div(4-1)=4$ more rolls per step. Write $f(n)$ for the count on tray $n$. Starting at tray 1 gives $f(n)=7+4(n-1)$. Expanding gives $7+4n-4=4n+3$. Check tray 4 with $4\\times4+3=19$. The number added each step is 4, while the number added to four times the tray number is 3. In the step rule, $f(n-1)$ names the count on the previous tray. The parentheses name the input, the tray number.",
    method: [
      "Divide the change in rolls by the change in tray numbers. This gives the fixed step size.",
      "For a rule that uses the previous tray, give the starting count. Then add the step size to the previous count.",
      "For a rule using the tray number alone, multiply the step size by the tray number. Add the starting count minus one step, since tray 1 has taken no steps yet.",
      "Substitute both known tray numbers. Each must give its original roll count.",
    ],
    watch:
      "Tray 1 is the first real tray. Extending the rule to tray zero helps find the constant but does not create another tray.",
    secondWatch:
      "The increase per tray and the constant in the direct rule can differ. Test the rule at tray 1 before using it.",
    principle:
      "An arithmetic sequence adds a fixed amount $d$ each step. A recursive rule uses an earlier value. With first count $a$, write $f(1)=a$ and $f(n)=f(n-1)+d$ for whole tray numbers starting at 2. Here $f(n-1)$ means the preceding count. An explicit rule gives the answer directly. For tray numbers starting at 1, $f(n)=a+(n-1)d$. In the form $f(n)=mn+b$, the multiplier is $m=d$ and the constant is $b=a-d$.",
    terms: ["recursive-rule", "explicit-rule", "arithmetic-sequence"],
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
    goal: "Find the last possible batch number and count the times the stock can be recorded.",
    reasonGoal:
      "Explain why a reading of zero is possible but a negative stock count is impossible.",
    opening:
      "A machine starts with 10 blanks, the unused pieces it will shape. It needs 4 for each batch, a group processed together. It can record 10 before starting, 6 after one batch and 2 after two. Those three readings come from only two completed batches.",
    headline: "Does an empty bin count?",
    bridge:
      "With 15 blanks and 5 per batch, the last complete batch is number $15\\div5=3$. The machine records 15, 10, 5 and 0 blanks. Exactly zero blanks left is possible. Another batch would require 5 more blanks. The four allowed batch counts are 0, 1, 2 and 3. Write $f(n)$ for stock after $n$ batches. Then $f(n-1)$ names the previous stock. The parentheses tell which batch count to use.",
    method: [
      "The input is the number of full batches already made. The output is the stock still available. Record the starting stock at input zero.",
      "Divide the stock by the number used per batch. Keep the whole groups. Any leftover blanks are too few for another group.",
      "Check that stock at the last input is zero or positive. One more batch would make it negative.",
      "Count every input from zero to that last batch number. Add one to include the starting reading.",
    ],
    watch:
      "The leftover stock tells you how many blanks remain. The last input tells you how many batches were completed. Label both quantities.",
    secondWatch:
      "Leftover blanks cannot start a batch unless there are enough to finish it. Count only full batches and include the reading before the first batch.",
    principle:
      "The domain is the set of allowed inputs. With $s$ blanks at the start, $b$ blanks per batch and no restocking, $f(n)=s-bn$ gives the stock after $n$ batches. Each batch uses a positive whole amount. The domain consists of whole numbers $n$ from zero up to the last one with stock at least zero, written $s-bn\\ge0$. If that last number is $k$, there are $k+1$ allowed inputs.",
    terms: ["domain", "input", "output"],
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
    goal: "Use the turn at each corner to count matching rotations and mirror lines.",
    reasonGoal:
      "Explain how an odd or even number of sides changes where the mirror lines pass.",
    opening:
      "Walk around a square. At each corner turn one quarter of the way around, or 90 degrees. A degree is one of 360 equal parts of a full turn. After four corners you face the starting direction again. The same four equal turns carry a square around its center.",
    headline: "Two ways to match a hexagon",
    bridge:
      "A regular polygon is a closed shape with straight sides all the same length and corners all the same size. Consider a regular hexagon, a six-sided example. Each corner turn is $360\\div6=60$ degrees. A rotation, a turn about the center, matches the outline at 0, 60, 120, 180, 240 and 300 degrees. A mirror line is a fold that makes the two halves match. Three folds join opposite corners and three join opposite side centers, giving $3+3=6$.",
    method: [
      "Use the outside turn, the change in walking direction at a corner. Divide 360 by that turn in degrees to find the number of corners.",
      "To count rotations, track one corner. It can land on any corner because the shape repeats evenly. Include the starting position only once.",
      "For an odd number of sides, draw a line from each corner to the middle of the opposite side.",
      "For an even number, pair opposite corners and then opposite side centers. Draw one line per pair. Reversing a line gives the same fold.",
    ],
    watch:
      "The angle inside the polygon and the turn along the walk add to 180 degrees. Use the turn directly when the question already gives it.",
    secondWatch:
      "Zero degrees and 360 degrees give the same position. Include the starting position just once.",
    principle:
      "For an unmarked regular polygon with $n$ sides and no inward corners, the equal outside turns add to 360 degrees. Each is $360\\div n$ degrees. A rotation matches exactly when it advances a whole number of corner spaces. There are $n$ matches from zero up to but excluding a full turn. A reflection is a flip across a line. Every matching flip passes through the center and a corner or side midpoint, giving $n$ distinct mirror lines.",
    terms: ["regular-polygon", "rotation", "line-of-symmetry", "reflection"],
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
    goal: "Find the shortest straight slide that puts every color back on a matching color.",
    reasonGoal:
      "Explain why matching one color restores the entire repeating row.",
    opening:
      "A row repeats red, blue, green. Slide the row one tile to the right and red covers blue. Slide it three tiles and red covers red again. All other colors match too because the same three colors repeat in the same order.",
    headline: "A vertical slide can take fewer tiles",
    bridge:
      "Suppose each row repeats 6 different colors. Each higher row shifts them 2 spaces right. Track the first color. Its shifts after one, two and three rows are 2, 4 and 6 spaces. Six spaces bring it back to its starting column. No earlier row does. With 5 cm tiles the shortest upward slide is $3\\times5=15$ cm. The shortest rightward slide is $6\\times5=30$ cm.",
    method: [
      "A translation is a slide without a turn or flip. For a horizontal slide, count the tiles in one color cycle, the shortest block that repeats.",
      "To slide straight up, track a single color through successive rows. Add the row shift each time. Remove complete cycles, since they restore every color.",
      "Stop at the first positive row count with no shift left over. Each row has the same order, so matching one color matches them all.",
      "Multiply the number of tiles moved in the requested direction by one tile’s side length.",
    ],
    watch:
      "The total sideways shift tells you when the colors match. For the vertical distance, multiply by the number of rows climbed.",
    secondWatch:
      "A slide can work without being the shortest. Check each smaller positive number of rows for an earlier match.",
    principle:
      "Suppose the infinite grid repeats $p$ distinct colors and each higher row shifts them $s$ spaces right. After $r$ rows the shift is $rs$ spaces. A multiple of $p$ is a whole number of complete cycles. The shortest upward translation uses the first positive whole $r$ for which $rs$ is a multiple of $p$. The shortest rightward translation uses $p$ tile widths.",
    terms: ["translation", "multiple", "remainder"],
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
    goal: "Repeat division until it comes out evenly. Find the largest shared group size and count the divisions.",
    reasonGoal:
      "Show why replacing the larger number by the remainder preserves every shared group size.",
    opening:
      "A group size of 3 divides both 12 and 9 evenly. It also divides the difference, $12-9=3$. Taking away complete groups leaves a smaller problem with the same possible shared group sizes.",
    headline: "Why the leftovers keep the answer",
    bridge:
      "To group 26 red and 10 blue counters by color, take two lots of 10 from 26. The remainder, the amount left, is $26-2\\times10=6$. Any size that divides 10 and 6 divides 26 too, because $26=2\\times10+6$. Continue with $10=1\\times6+4$, $6=1\\times4+2$ and $4=2\\times2+0$. Four divisions give a greatest shared size of 2. Check that 26 and 10 make 13 and 5 groups.",
    method: [
      "Divide the larger positive whole number by the smaller. Write how many complete copies fit and what remains.",
      "Replace the pair by the smaller number and the remainder. Every shared group size works for the new pair and for the original pair.",
      "Repeat while the remainder is positive. Count each division, including the one that leaves zero.",
      "The divisor is the number you divided by. The divisor in the division that leaves zero remainder is the greatest shared group size.",
    ],
    watch:
      "Zero tells you when to stop. Look back at the number you divided by in that same step, even when the very first division comes out evenly.",
    secondWatch:
      "Carry the divisor and the remainder into the next step. The number of complete groups is used only to calculate the remainder.",
    principle:
      "The greatest common divisor, also called the greatest common factor, is the largest positive whole number dividing both numbers evenly. In $a=qb+r$, the larger number $a$ contains $q$ complete copies of $b$ with remainder $r$. A divisor shared by $a$ and $b$ divides $a-qb=r$. A divisor shared by $b$ and $r$ divides $qb+r=a$. Each positive remainder is smaller than the previous divisor, so this process, the Euclidean algorithm, must stop.",
    terms: ["greatest-common-factor", "divisor", "remainder"],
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
          : `The division with remainder zero uses ${a} as its divisor. That makes ${a} the greatest common divisor.`,
      );
    },
  },
  {
    id: "fd-disk-moves",
    benchmark: "LT.1.1",
    skill: "discrete-iteration",
    title: "Reducing a tower to a smaller tower",
    goal: "Find the fewest legal moves to transfer a tower and locate the move of its largest disk.",
    reasonGoal:
      "Explain why the smaller disks must all occupy the spare peg before the largest moves directly to its destination.",
    opening:
      "Three pegs hold a stack of two disks. Move only a top disk, and always keep smaller disks above larger ones. To move the stack to the right peg, first park the small disk on the middle peg. Move the large disk right, then put the small disk on top. That takes three moves.",
    headline: "The same small tower moves twice",
    bridge:
      "With three disks, the two smaller disks must clear the largest and leave its destination empty. That forces both onto the spare peg. Moving them there takes 3 moves. The largest moves on move $3+1=4$. Transferring the smaller pair onto it takes another 3, giving $3+1+3=7$ moves. Each part is necessary, and the two-disk method achieves both transfers. The three-disk total is also $2^3-1$. Here $2^3$ means $2\\times2\\times2$.",
    method: [
      "Start with one disk, which takes one move. To solve a larger tower, first find the fewest moves for the stack above its bottom disk.",
      "Transfer that smaller stack to the spare peg. The next move sends the largest disk directly to its destination. Add one to the smaller count for that move number.",
      "Transfer the smaller tower again to finish. Add its move count a second time. Use this new total to build the next tower size.",
    ],
    watch:
      "The largest disk reaches its peg before the whole tower arrives. Stop at the middle move only when asked about that disk.",
    secondWatch:
      "A smaller tower cannot move as a single piece. Count each legal move needed to transfer it, both before and after moving the largest disk.",
    principle:
      "A recursive rule builds an answer from a smaller case. Write $T(n)$ for the fewest moves with $n$ disks and three pegs. An empty tower takes $T(0)=0$ moves. For each positive whole $n$, the two transfers and one middle move give $T(n)=2T(n-1)+1$. Adding 1 to each total gives 1, 2, 4, 8 and so on, doubling each time. Thus $T(n)=2^n-1$, where $2^n$ means doubling 1 a total of $n$ times. The middle move is $T(n-1)+1$.",
    terms: ["recursive-rule", "exponent"],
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
    goal: "Count surviving pieces and find their combined length after repeated cuts.",
    reasonGoal:
      "Explain how the number of pieces can grow while their combined length shrinks.",
    opening:
      "Split a 9 cm strip into three equal parts. Remove the middle part. The two pieces left are each $9\\div3=3$ cm long. Their combined length is $2\\times3=6$ cm. Cutting again makes more pieces while leaving less material.",
    headline: "Repeat the cut on every piece",
    bridge:
      "Start with 25 cm. Split into 5 equal parts and keep parts 1, 3 and 5. Three pieces remain, each 5 cm long. Split each of those pieces the same way. There are now $3\\times3=9$ pieces, each $5\\div5=1$ cm long. Check the remaining length. Keeping 3 of 5 parts of the previous 15 cm leaves $15\\div5\\times3=9$ cm. A raised number counts equal factors. For instance, $3^2$ means $3\\times3$.",
    method: [
      "Start with one piece and its original length. Mark this as round zero.",
      "Number the equal parts of one cut. Count the odd positions to see how many children each piece produces.",
      "For every round, multiply the piece count by the number kept. Divide each piece’s length by the number of equal parts before discarding.",
      "To find the total length, multiply the surviving count by the length of one piece. The total must decrease whenever material is removed.",
    ],
    watch:
      "The number of parts cut and the number kept play different roles. Divide length by all the parts cut, including discarded ones.",
    secondWatch:
      "Repeat the cut on every surviving piece. Cutting just one piece gives too few pieces in the next round.",
    principle:
      "A fractal is a pattern with structure repeated at smaller scales. Each finite round here is a stage in building such a pattern. Let $L$ be the initial length. Divide each segment into $p$ equal parts and keep $k$ each time. After $n$ rounds the count is $k^n$ and each length is $L\\div p^n$. A power uses its base as a multiplier once per round. Their product, $k^n\\cdot(L\\div p^n)$, is the surviving length.",
    terms: ["geometric-sequence", "exponent"],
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
    goal: "Use two neighboring numbers to find a later number or recover an earlier one.",
    reasonGoal:
      "Explain why two adjacent terms determine the list in both directions.",
    opening:
      "A sequence is an ordered list. Each number in it is a term. Start with 2 and 5. If each new term adds the two just before it, the next is $2+5=7$. Move the pair one place forward. Now $5+7=12$.",
    headline: "Rebuild the list in reverse",
    bridge:
      "Suppose terms 4 and 5 are 11 and 18. Term 3 plus 11 must equal 18, so term 3 is $18-11=7$. Term 2 is $11-7=4$ and term 1 is $7-4=3$. Check forward. The list 3, 4, 7, 11, 18 follows the addition rule at every step.",
    method: [
      "Write the position above each known term so the order is clear.",
      "To move forward, add the pair. Keep the second term and the new sum as the next pair.",
      "To move backward, subtract the earlier term from the later one. Place the result before the pair, since adding it to the earlier term must give the later one.",
      "Shift the pair one position at a time. Stop at the requested position and check the last three terms by addition.",
    ],
    watch:
      "Keep track of position even when a number repeats. Starting with 3 and 3 uses two positions, so the next term is 6.",
    secondWatch:
      "Working backward, subtract the earlier term from the later one. Add the result to the earlier term to check the original sum.",
    principle:
      "A recurrence is a rule using earlier terms to produce a new term. Write $f(n)$ for term number $n$. With the first two terms given, the rule $f(n)=f(n-2)+f(n-1)$ determines every term from position 3 onward. Subtracting the immediately preceding term gives $f(n-2)=f(n)-f(n-1)$. This makes each backward step unique as well.",
    terms: ["sequence", "term-sequence", "recursive-rule"],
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
          ? `Subtract ${u} from ${v} to undo the last addition. Which position does that recover?`
          : `Begin by combining ${a} and ${b}. Which two numbers do you need for the next sum?`,
        alt
          ? `Term ${n - 2} plus term ${n - 1} gives term ${n}. To recover term ${n - 2}, subtract term ${n - 1} from term ${n}. Move back one position after each subtraction.`
          : "Each new term adds the two just before it. After each addition, move the pair one position forward.",
        ...Array.from({ length: n - 2 }, (_, step) => {
          const i = alt ? n - 3 - step : step + 2;
          return alt
            ? `Term ${i + 1} is $${values[i + 2]}-${values[i + 1]}=${values[i]}$.`
            : `Term ${i + 1} is $${values[i - 2]}+${values[i - 1]}=${values[i]}$.`;
        }),
      );
    },
  },
  {
    id: "fd-finite-difference",
    benchmark: "LT.1.2",
    skill: "discrete-recursion",
    title: "When the increases increase",
    goal: "Find how much each jump grows and use that growth to predict a later entry.",
    reasonGoal:
      "Explain how the first jump and its fixed increase determine every later jump.",
    opening:
      "Read the list 3, 5, 9, 15. Each jump is the change from one entry to the next. The jumps are 2, 4 and 6. The jumps themselves grow by 2 each time. If that rule continues, the next jump is 8 and the next entry is $15+8=23$.",
    headline: "Track the jumps in a separate row",
    bridge:
      "Write 4, 7, 13 and 22 in a row. Below each gap write its jump, giving 3, 6 and 9. Below the gaps between jumps write $6-3=3$ and $9-6=3$. These changes in jumps are called second differences. If they stay constant, the next jump is $9+3=12$. Check that the next entry, $22+12=34$, is 12 above the last one.",
    method: [
      "Label each entry by its index, its position number. Starting at index zero means that index 4 is four jumps from the start.",
      "Subtract successive entries, later minus earlier. Write these first differences in a second row.",
      "Subtract neighboring first differences to find the second differences. Check that every available pair gives the same change.",
      "When the rule promises that change continues, add it to the last jump. Add the new jump to the last entry. Repeat to the requested index.",
    ],
    watch:
      "The second difference changes the jump. Add it to the jump first, then add that updated jump to the entry.",
    secondWatch:
      "If the first entry has index zero, index 5 is five jumps away. Label the starting entry before counting jumps.",
    principle:
      "Let $a$ be the entry at index zero, $d$ the first jump and $c$ the fixed second difference. To reach index $n$, take $n$ jumps. The first is $d$ and the last is $d+(n-1)c$. The extra copies of $c$ number 0 through $n-1$. Pairing the list with its reverse shows their sum is $n(n-1)\\div2$. The entry is therefore $a+nd+cn(n-1)\\div2$. This formula requires the same change in jumps throughout.",
    terms: ["second-difference", "sequence"],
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
    goal: "Apply a multiplication and bonus in order, or undo both to recover the starting balance.",
    reasonGoal:
      "Explain how adding the bonus before multiplying would change the balance.",
    opening:
      "Start with 5 points. Doubling first and adding a bonus of 3 gives $2\\times5+3=13$ points. Adding first would give $2\\times(5+3)=16$ because the bonus would double too. The order matters in every round.",
    headline: "Undo the last change first",
    bridge:
      "Suppose every round triples the balance and adds 2 points. Write $f(n)$ for the balance after round $n$. Then $f(0)$ is the starting balance and $f(n-1)$ is the balance one round before $n$. If $f(2)=44$, remove the last bonus and divide by 3. That gives $f(1)=(44-2)\\div3=14$. Repeat to get $f(0)=(14-2)\\div3=4$. Check forward. Tripling 4 and adding 2 gives 14. The next round gives $3\\times14+2=44$ points.",
    method: [
      "Label the initial balance round zero. For each forward round, multiply the entire previous balance and add one bonus.",
      "To reverse a round, subtract the bonus first. Divide the remaining points by the multiplier to undo the multiplication.",
      "Count one complete pair of operations for each round. Use the forward rule to check any recovered value.",
    ],
    watch:
      "Subtract the bonus before dividing. Parentheses in $(44-2)\\div3$ tell you to do the subtraction first.",
    secondWatch:
      "A bonus becomes part of the next round’s starting balance. Multiply the entire balance each time, including earlier bonuses.",
    principle:
      "A recursive rule uses an earlier value. If $q$ is the positive multiplier and $b$ the fixed bonus, then $f(n)=qf(n-1)+b$ for rounds starting at 1. Here $f(n-1)$ names the previous balance. Undoing both changes gives $f(n-1)=(f(n)-b)\\div q$. A whole-point model requires every recovered balance to be a whole number.",
    terms: ["recursive-rule", "inverse-operation", "function-notation"],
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
    goal: "Find when a marked corner first returns and how many complete trips it makes.",
    reasonGoal:
      "Explain why a marked corner can move even when the outline looks unchanged.",
    opening:
      "Mark the top left corner of a square. Turn it a quarter turn clockwise, the way the hands of a clock move. The outline matches, but the mark is at the top right. Four such turns return the mark. One complete trip around the center is a revolution.",
    headline: "Three turns can make two revolutions",
    bridge:
      "A regular polygon has equal sides and equal corner angles. Number six corners clockwise from 0 through 5. Start at 0 and advance four places each turn. The mark lands at 4, then 2, then 0. It travels 4, 8 and finally 12 places in total. The first return takes three turns but covers $12\\div6=2$ complete revolutions. Each place spans $360\\div6=60$ degrees. Three turns of $4\\times60=240$ degrees cover $3\\times240=720$ degrees.",
    method: [
      "Choose corner zero as the starting point. Count the spaces crossed in the given direction, even when a shorter turn the other way would end at the same corner.",
      "Add the same step size each turn. Keep the running distance, including complete trips. The remainder after dividing by the number of corners gives the landing position.",
      "Stop at the first positive total with remainder zero. That is the first return at the end of a turn. Count the additions to find the number of turns.",
      "Divide that total distance by the number of corners. Each complete group is one revolution.",
    ],
    watch:
      "Passing the start during a turn does not finish the count. Check where the mark lands. Keep both the turn count and the number of complete trips.",
    secondWatch:
      "Moving four places clockwise on a six-sided figure lands where two places backward would. Count the four places actually traveled when finding revolutions.",
    principle:
      "The order of a rotation is the smallest positive number of repeats that returns every point to its start. Let $n$ be the number of corners. Each clockwise turn advances $k$ positions, a whole number from 1 through $n-1$. After $m$ turns the distance is $mk$ positions. The first positive $m$ making $mk$ a multiple of $n$ gives the order. There are $mk\\div n$ revolutions. All points rotate together, so whole revolutions restore every point.",
    terms: ["regular-polygon", "rotation", "multiple", "remainder"],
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
          ? `The first total divisible by ${n} is ${m * k}, reached after ${m} turns. Each full revolution covers ${n} positions. The number of complete revolutions is $${m * k}\\div ${n}=${revolutions}$.`
          : `The first total divisible by ${n} is ${m * k}. Each turn covers ${k} positions, so the minimum number of turns is $${m * k}\\div ${k}=${m}$.`,
      );
    },
  },
  {
    id: "fd-percent-growth",
    benchmark: "AR.10.2",
    skill: "discrete-sequences",
    title: "Crossing a percentage threshold",
    goal: "Find the first whole day a growing or shrinking amount reaches a target.",
    reasonGoal:
      "Explain why applying the same percentage each day can change the volume by different amounts.",
    opening:
      "Percent means parts per hundred. A pond holding 100 liters gains 10 percent, or 10 liters. The next day it gains 10 percent of 110 liters, or 11 liters. The percentage stays the same while the amount added changes.",
    headline: "What remains after a daily loss?",
    bridge:
      "Losing 20 percent leaves 80 of every 100 parts. Multiply by $80\\div100=0.8$ each day. Starting at 50 liters, the amounts are $50\\times0.8=40$ and $40\\times0.8=32$ liters. Two multiplications can be written $50\\times0.8^2$, where $0.8^2$ means $0.8\\times0.8$. Day 2 is the first day at or below 35 liters because day 1 still has 40.",
    method: [
      "Divide the percentage by 100 to get the share that changes. Add that share to 1 for growth or subtract it from 1 for loss. The 1 represents the entire previous amount.",
      "Start at day zero. Multiply the previous volume by the daily multiplier for every complete day. Keep the exact value for the next step.",
      "For growth, stop at the first amount equal to or above the target. For loss, stop at the first amount equal to or below it. Verify the preceding day missed.",
    ],
    watch:
      "Early rounding can move a crossing to the wrong day. Compare the unrounded amounts on both sides of the target.",
    secondWatch:
      "A loss of 20 percent leaves 80 percent. Multiply by $80\\div100=0.8$ to find what remains. Multiplying by $20\\div100=0.2$ gives the amount lost.",
    principle:
      "Let $A$ be a positive initial amount and $q$ the fixed daily multiplier. After $n$ complete days the amount is $A\\cdot q^n$. The power means using $q$ as a multiplier $n$ times. A multiplier above 1 gives growth. A positive multiplier below 1 gives decay, a decrease each day. These steady directions make the first crossing identifiable from two neighboring days.",
    terms: ["percent", "percent-change", "growth-factor"],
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
    goal: "Find the last recorded minute and count whole minutes without a reading.",
    reasonGoal:
      "Explain why a formula can give a number for a minute when the sensor recorded nothing.",
    opening:
      "A sensor takes a reading at minute 2 and every 3 minutes after that. It records at minutes 2, 5 and 8. Minute 4 lies between readings, so the sensor has no recorded value there. The domain is the set of times with readings.",
    headline: "A formula cannot fill a gap in the schedule",
    bridge:
      "Suppose a sensor starts at minute 3, records every 4 minutes and stops at minute 12. Write $f(t)$ for the reading at minute $t$. The rule $f(t)=10+2t$ gives $f(7)=10+2\\times7=24$. The recorded minutes are 3, 7 and 11. The next would be 15, after the stop. There are $12-3+1=10$ whole minutes in the interval, so $10-3=7$ have no reading.",
    method: [
      "Start with the first recorded minute. Add the time gap repeatedly and keep every time through the stop, including a reading exactly at the stop.",
      "The largest input is the last recorded time. Check that one more gap takes you beyond the stop.",
      "To count missing minutes, subtract the first minute from the stop and add one to include both endpoints. Subtract the number of readings.",
    ],
    watch:
      "The input is the time supplied to the formula. The output is the recorded value. Use the schedule alone when asked for times.",
    secondWatch:
      "The stop time need not be a reading time. Include it only if a whole number of gaps leads there from the first reading.",
    principle:
      "If the first minute is $s$ and the positive whole gap is $g$ minutes, recorded times have the form $t=s+kg$. Here $k$ counts complete gaps starting at zero. Keep only times through the stop. The notation $f(t)$ names a value at input $t$. Even if the arithmetic works at another time, that time lies outside this recording rule’s domain.",
    terms: ["domain", "input", "output", "function-notation"],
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
    goal: "Find the multiplier for one copying round or the number of original designs.",
    reasonGoal:
      "Show how the rule for one copying round leads to a rule for any number of rounds.",
    opening:
      "Start with 5 designs. Each round replaces every design with 3 copies. After one round there are $5\\times3=15$ designs and after two there are $15\\times3=45$. The two-round multiplier is $3\\times3=9$. A multiplier tells how many times as large the new count is.",
    headline: "Which multiplier acts twice?",
    bridge:
      "Write $f(n)$ for the design count after $n$ rounds. Suppose $f(2)=12$ and $f(4)=48$. Two rounds multiply the count by $48\\div12=4$. A fixed positive multiplier $q$ must satisfy $q^2=4$, where $q^2$ means $q\\times q$. Since $2\\times2=4$, one round doubles the count. Work back to $f(0)=12\\div4=3$. Check forward through 3, 6, 12, 24 and 48. In a step rule, $f(n-1)$ names the count one round earlier.",
    method: [
      "Divide the later count by the earlier positive count. Count the rounds between the observations to see how many times the multiplier acted.",
      "For two rounds, find the positive number that multiplies by itself to give this ratio, the result of the division.",
      "To recover the starting amount, divide the count at round 2 by the two-round multiplier. Round zero comes before any copying.",
      "Check both known counts by multiplying once per round. A whole-copy rule requires a whole multiplier.",
    ],
    watch:
      "Dividing the two-round multiplier by 2 works by coincidence when the multiplier is 4. For a two-round factor of 9, use $3\\times3=9$.",
    secondWatch:
      "Round 2 follows two copying steps. Undo both steps to recover the original count. Dividing once gives the count at round 1.",
    principle:
      "A geometric sequence multiplies each count by a fixed number $q$. The recursive rule $f(n)=qf(n-1)$ uses $f(n-1)$, the count one round earlier. With $b$ original designs, the direct rule is $f(n)=bq^n$. The power $q^n$ uses $q$ as a multiplier once per round. At round zero $q^0=1$ for positive $q$, so $f(0)=b$.",
    terms: ["geometric-sequence", "recursive-rule", "explicit-rule"],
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
