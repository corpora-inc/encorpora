import * as walk from "./discrete-decisions-scenes";
import type { DiscreteTask } from "./discrete-kit";
import { table } from "./scene/author";

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

// Keep groups distinct even when two voters have the same weight.
function votingGroups(left: string, right: string) {
  return [
    "no other voters",
    `${left} alone`,
    `${right} alone`,
    `${left} and ${right}`,
  ];
}

function compareVotes(
  group: string,
  before: number,
  added: number,
  quota: number,
) {
  const after = before + added;
  const result =
    before >= quota
      ? "already winning"
      : after < quota
        ? "still short"
        : "loss to win";
  return `With ${group}, the total rises from ${before} to ${after} (${result}).`;
}

export const decisions: DiscreteTask[] = [
  {
    id: "fd-approval",
    reasonGoal:
      "Explain how a candidate can gain many approvals without gaining any first choices.",
    secondWatch:
      "A voter can approve two different names but can support Oak only once. Check that Oak’s total never exceeds the number of voters.",
    skill: "election-tallies",
    benchmark: "LT.3.1",
    title: "Approval and first choices",
    goal: "Count how much support a candidate receives when voters can name one choice or approve two.",
    opening:
      "A ballot records a voter’s choices. In a ranking, the preferred candidate comes first. A first-choice vote goes to just that candidate. The rule awarding the win to the person with the most first choices is called plurality. Under the approval rule here, each voter marks both of the top two candidates, and each gets one approval.",
    headline: "A candidate who is often second",
    bridge:
      "Six people vote. Two rank Oak first, 3 put Oak second and 1 puts Oak last. The groups account for $2+3+1=6$ ballots. Oak gets 2 first choices but $2+3=5$ approvals. As a check, only the voter placing Oak last leaves Oak off the approval list.",
    method: [
      "Locate the requested candidate in each ranking. Read the group size as the number of people who voted that way.",
      "For first choices, keep only groups putting that candidate first. For approvals, include groups putting that candidate second as well.",
      "Add the sizes of the qualifying groups. Check that a single candidate’s total never exceeds the number of voters.",
    ],
    watch:
      "A row represents all the voters with that ranking. Add the number of voters on the row each time it qualifies, even when another row has the same count.",
    principle:
      "Plurality voting awards the win to the candidate with the most first choices. Approval voting compares approval totals. The rule for marking the top two is specific to this election. With $n$ ballots marking two different names each, all approval totals together must sum to $2n$.",
    terms: ["sum"],
    coach:
      "Have each voter approve only their first choice. Ask why the two counts then agree.",
    targets: ["approval", "plurality"],
    make(r, first) {
      const a = r(3, 27),
        b = r(4, 26),
        c = r(2, 21),
        d = r(1, 23);
      return {
        walkthrough: walk.approval([a, b, c, d], first),
        prompt: `Voters rank candidates from best to worst. ${a} voters rank Oak, Pine, Elm. Another ${b} rank Elm, Oak, Pine. Another ${c} rank Pine, Elm, Oak. The last ${d} ${d === 1 ? "voter ranks" : "voters rank"} Oak, Elm, Pine. Each voter approves their top two. How many ${first ? "first-choice votes" : "approvals"} does Oak get?`,
        answer: a + d + (first ? 0 : b),
        hint: `The ${a} voters ranking Oak first count under either rule. Check the position of Oak for the ${b} voters.`,
        explanation: [
          `The ${a} voters who rank Oak, Pine, Elm put Oak first.`,
          `The ${b} voters who rank Elm, Oak, Pine put Oak second.`,
          `The ${c} voters who rank Pine, Elm, Oak put Oak last. They give Oak no vote under either rule.`,
          `The final group ranks Oak, Elm, Pine. Its ${d === 1 ? "one ballot puts" : `${d} ballots put`} Oak first.`,
          `The first and last groups give Oak $${a}+${d}=${a + d}$ first choices.`,
          first
            ? `The ${b} voters placing Oak second give their first choices to Elm. Only ${a + d} ballots put Oak first.`
            : `The ${b} voters placing Oak second also approve Oak. That gives $${a + d}+${b}=${a + d + b}$ approvals.`,
        ],
      };
    },
  },
  {
    id: "fd-majority-cycle",
    reasonGoal:
      "Explain how three voters with consistent rankings can produce a loop of group preferences.",
    secondWatch:
      "Winning one contest does not settle the election. Compare the winner with the remaining rival before declaring an overall winner.",
    skill: "election-fairness",
    benchmark: "LT.3.2",
    title: "A cycle of majorities",
    scene: true,
    goal: "Compare two candidates at a time and see how the group’s choices can run in a circle.",
    opening:
      "A majority means more than half the votes. In a head-to-head contest each voter supports whichever of the two candidates they rank higher. The winning margin is the winner’s total minus the loser’s total. A third candidate can lead a ballot without changing how that ballot compares the pair.",
    headline: "Three rankings with no overall winner",
    bridge:
      "Three voters rank the candidates from best to worst. One prefers Oak, Elm, Pine. Another prefers Elm, Pine, Oak. The third prefers Pine, Oak, Elm. Oak beats Elm by $2-1=1$ vote. Elm beats Pine by the same margin, and Pine beats Oak by one as well. This loop is a majority cycle. Each voter has a consistent order, yet no candidate beats both rivals.",
    method: [
      "Read each ranking from left to right. The first of the two names you encounter wins that group’s votes.",
      "Add the group sizes for each side. Check that the two totals together account for every voter once.",
      "Subtract the smaller total from the larger. Repeat for the other pairs to check whether the winners form a loop.",
      "Check whether the results give a complete ranking, one that compares every pair, and a transitive ranking, one that follows through chains. If Oak beats Elm and Elm beats Pine, transitivity requires Oak to beat Pine.",
    ],
    watch:
      "Keep a ballot even when neither candidate being compared is first. Ignore the other names and give the ballot to the higher of the two.",
    principle:
      "A Condorcet winner beats every rival head to head. Arrow’s impossibility theorem concerns a finite group of at least two voters choosing among at least three alternatives. Allow every possible combination of individual rankings. No rule always yields a complete, transitive group ranking while satisfying all three conditions. Unanimous preferences must be respected. Each pair’s ranking must depend only on how voters compare that pair. No voter may have the power to impose every strict preference regardless of the other votes.",
    terms: ["difference-subtract"],
    coach:
      "Ask whether removing the third option changes a pairwise count. Pairwise comparisons alone leave the order of that pair unchanged.",
    targets: ["oak-over-elm", "pine-over-oak"],
    make(r, last) {
      const m = r(7, 23),
        a = m + r(1, 5),
        b = m + r(1, 5),
        c = m + r(1, 5);
      const rows = [
        ["Oak", "Elm", "Pine"],
        ["Elm", "Pine", "Oak"],
        ["Pine", "Oak", "Elm"],
      ];
      const figure = table({
        corner: "Voters",
        columns: ["First", "Next", "Last"],
        rows: [a, b, c].map((v, i) => ({ label: String(v), cells: rows[i]! })),
      }).scene({ title: "Voters and their rankings" });
      return {
        walkthrough: walk.cycle([a, b, c], rows, last),
        prompt: `In first-to-last order, ${a} voters rank Oak, Elm, Pine. Another ${b} rank Elm, Pine, Oak. The other ${c} rank Pine, Oak, Elm. By how many votes does ${last ? "Pine beat Oak" : "Oak beat Elm"} head to head?`,
        answer: last ? b + c - a : a + c - b,
        figure: { kind: "scene", scene: figure },
        hint: `Read the ${a} ballots first. Compare only ${last ? "Pine and Oak" : "Oak and Elm"}, even if neither is first.`,
        explanation: [
          last
            ? `Pine is ahead of Oak in the second and third groups. Those groups give Pine $${b}+${c}=${b + c}$ votes.`
            : `Oak is ahead of Elm in the first and third groups. Those groups give Oak $${a}+${c}=${a + c}$ votes.`,
          last
            ? `Only the first group favors Oak over Pine. Pine wins by $${b + c}-${a}=${b + c - a}$.`
            : `Only the second group favors Elm over Oak. Oak wins by $${a + c}-${b}=${a + c - b}$.`,
          `Check the other pairs. Elm beats Pine by $${a}+${b}-${c}=${a + b - c}$ votes. ` +
            (last
              ? `Oak beats Elm by $${a}+${c}-${b}=${a + c - b}$.`
              : `Pine beats Oak by $${b}+${c}-${a}=${b + c - a}$.`) +
            " Each candidate wins once and loses once.",
        ],
      };
    },
  },
  {
    id: "fd-runoff-change",
    reasonGoal:
      "Explain how the leader can change even when every voter keeps the same order of preferences.",
    secondWatch:
      "Transfer only the departing candidate’s ballots. Check that the number of votes across all remaining candidates equals the original total.",
    skill: "election-fairness",
    benchmark: "LT.3.2",
    title: "When a withdrawal changes the winner",
    goal: "Find who leads and by how many votes before or after a candidate leaves.",
    opening:
      "A ballot ranks the choices from best to worst. Each ballot counts once for its highest remaining choice. When a candidate withdraws, the ballots supporting that candidate move to the next available choice. A runoff is a later contest between the remaining candidates. The winning margin is the difference between the two leading totals.",
    headline: "One transfer changes the leader",
    bridge:
      "Oak starts with 8 votes, Pine with 6 and Elm with 5. Oak leads by $8-6=2$. All 5 Elm voters prefer Pine to Oak. Once Elm leaves, Pine has $6+5=11$ and wins by $11-8=3$. The total stays fixed because $8+6+5=8+11=19$.",
    method: [
      "For the initial count, compare the top two first-choice totals. Subtract the runner-up’s votes from the leader’s.",
      "For the later count, remove the withdrawing candidate’s votes and reassign each to the highest remaining choice on that ballot.",
      "Check that the total number of votes stays the same. Identify the new leader before subtracting, since the earlier leader can lose.",
    ],
    watch:
      "Mark which round the question asks about. A transferred ballot cannot count in both the departing candidate’s total and the new total in the same round.",
    principle:
      "In a two-candidate runoff with complete rankings and no ties on a ballot, every voter supports one finalist. The finalist with more votes has a majority, meaning over half the total. Independence of irrelevant alternatives requires the group’s ranking of two choices to depend only on how voters compare those two. First-choice totals can reverse their order when another name disappears, even though every voter keeps the same preference between them.",
    terms: ["difference-subtract", "sum"],
    coach:
      "Ask for a pairwise comparison using the original ballots and explain why it agrees with the runoff.",
    targets: ["initial", "final"],
    make(r, final) {
      const k = r(4, 19),
        gap = r(1, k - 1),
        p = k + r(1, 12),
        o = p + gap;
      return {
        walkthrough: walk.runoff(o, p, k, final),
        prompt: `Oak has ${o} first choices, Pine has ${p} and Elm has ${k}. Everyone placing Elm first puts Pine next. Elm withdraws. What is the winning margin in votes ${final ? "after the transfer" : "before the withdrawal"}?`,
        answer: final ? k - gap : gap,
        hint: `Compare Oak’s ${o} with Pine’s ${p}. Decide when the ${k} Elm ballots count for Pine.`,
        explanation: [
          `Elm has the fewest first choices. Before any votes move, Oak leads Pine by $${o}-${p}=${gap}$.`,
          final
            ? `Pine finishes with $${p}+${k}=${p + k}$, beating Oak by $${p + k}-${o}=${k - gap}$.`
            : `No Elm ballot counts for Pine before the withdrawal. The initial margin is ${gap}.`,
        ],
      };
    },
  },
  {
    id: "fd-pivotal",
    reasonGoal:
      "Explain why a member with votes can have no opportunity to change a result.",
    secondWatch:
      "Reaching the quota exactly is a win. If a group already reaches it without the member, skip that group.",
    skill: "voting-power",
    benchmark: "LT.3.3",
    title: "When does a vote change the outcome?",
    goal: "Count the groups that can win only with a particular member’s help.",
    opening:
      "A coalition is a group voting together. Each member brings a fixed number of votes, called a weight. The quota is the least total needed to win. A member is pivotal in a winning coalition if removing that member makes its total fall below the quota.",
    headline: "Which groups change from losing to winning?",
    bridge:
      "Suppose the quota is 6 and you control 3 votes. Joining the chair’s 4 votes brings the total to 7 and changes a loss to a win. Joining the treasurer’s 2 votes gives only 5. You cannot win alone, and the chair and treasurer together already have 6. You are pivotal only alongside the chair alone.",
    method: [
      "Set aside the chosen member. List the empty group, each other member alone and the two together. This covers every possibility for three voters.",
      "Write each group’s total twice, first without the chosen member and then with that member’s full weight added.",
      "Count a row only if the first total falls short and the second reaches or exceeds the quota. Reversing the comparison shows why removing the member defeats the proposal.",
    ],
    watch:
      "Keep separate rows for groups with different members even when their weights match. Each group can give a separate opportunity to change the result.",
    principle:
      "Let $s$ be the weight of a group excluding the chosen member, $w$ that member’s weight and $q$ the quota. The test $s<q\\le s+w$ means the group loses alone and wins with the member. The number of qualifying groups is the member’s raw Banzhaf count. A member with count zero is called a dummy voter.",
    terms: ["sum"],
    coach:
      "In a shareholder vote, shares determine weights. Ask why representing a larger investment can leave a smaller shareholder with no power.",
    targets: ["chair", "delegate"],
    make(r, delegate) {
      const a = r(5, 11),
        b = r(2, 5),
        c = r(1, 4),
        q = r(4, a + b + c);
      const w = delegate ? c : a,
        v = delegate ? a : c;
      const groups = [0, b, v, b + v],
        won = groups.filter((g) => g < q && g + w >= q);
      const labels = votingGroups(
        "the treasurer",
        delegate ? "the chair" : "the delegate",
      );
      return {
        walkthrough: walk.pivotal(groups, w, q, delegate),
        prompt: `A council needs at least ${q} votes. The chair controls ${a}, the treasurer ${b} and the delegate ${c}. Each votes as a block. In how many winning coalitions is the ${delegate ? "delegate" : "chair"} pivotal, meaning removal would defeat the proposal?`,
        answer: won.length,
        hint: `Set aside the ${delegate ? "delegate’s" : "chair’s"} ${w} ${w === 1 ? "vote" : "votes"}. Which groups of the other two fall short of ${q}?`,
        explanation: [
          `Add the ${delegate ? "delegate" : "chair"}’s ${w} ${w === 1 ? "vote" : "votes"} to each possible group. Check whether the total reaches ${q} from below.`,
          ...groups.map((g, i) => compareVotes(labels[i]!, g, w, q)),
          `Only a change from losing to winning makes the ${delegate ? "delegate" : "chair"} pivotal. The count is ${won.length}.`,
        ],
      };
    },
  },
  {
    id: "fd-coalitions",
    reasonGoal:
      "Explain why a group can block every winning vote yet lack enough votes to win alone.",
    secondWatch:
      "A group must contribute all its votes together. When division leaves a remainder, include one more group and check the new total.",
    skill: "voting-power",
    benchmark: "LT.3.1",
    title: "Coalitions and vetoes",
    goal: "Find how many voting groups must join forces and whether one group can block every win.",
    opening:
      "A coalition is a group that votes together. A quota is the fewest votes needed to pass a motion. When a group votes as a block, it contributes all its votes or none. A group has veto power if no coalition can win without it.",
    headline: "Why a fraction of a group cannot help",
    bridge:
      "A large group has 7 votes and four smaller groups have 3 each. The quota is 14. The large group needs $14-7=7$ more votes. Dividing 7 by 3 gives 2 with 1 vote left to cover. Round up to 3 groups. Two partners give $7+6=13$, while three give $7+9=16$. Three partners are necessary. Without the large group the others have only $4\\times3=12$ votes. They fall short by $14-12=2$, so the large group has a veto.",
    method: [
      "With the first group included, subtract its votes from the quota. Divide this gap by the weight of one partner.",
      "If there is a remainder, add one more whole partner. Check that one fewer partner would fall short.",
      "To test a veto, leave out the first group. Multiply the number of remaining groups by their common weight. Report the gap below the quota, or zero if they reach it.",
    ],
    watch:
      "A veto means the group can prevent a win. It need not be able to pass the motion alone. Compare the combined votes of everyone else with the quota.",
    principle:
      "Suppose the quota is $q$ and the first group has $a$ votes, fewer than $q$. Each partner contributes $v$ positive votes. Divide $q-a$ by $v$ and round up to the next integer if needed. This minimum is feasible only if enough partners exist. With nonnegative weights, veto power is equivalent to all other votes together falling below the quota.",
    terms: ["division", "remainder"],
    coach:
      "Ask for one threshold that gives the large voter a veto and one that removes it.",
    targets: ["partners", "shortfall"],
    make(r, short) {
      const n = r(4, 12),
        v = r(2, 6),
        a = r(7, 18),
        q = r(a + 1, a + n * v),
        need = Math.ceil((q - a) / v),
        gap = Math.max(0, q - n * v);
      return {
        walkthrough: walk.blocs(n, v, a, q, need, gap, short),
        prompt: `A motion needs ${q} votes. One group controls ${a} votes and ${n} other groups control ${v} votes each. Groups vote as blocks. ${short ? "Without the first group, how many votes short are all the others together? Enter zero if they can pass it." : "How many other groups at minimum must join the first to pass the motion?"}`,
        answer: short ? gap : need,
        hint: `Compare the threshold of ${q} with ${short ? "the combined votes of the " + n + " smaller groups" : "the first group’s " + a + " votes"}.`,
        explanation: [
          short
            ? `Without the first group, the other groups control $${n}\\times${v}=${n * v}$ votes.`
            : `With the first group the gap is $${q}-${a}=${q - a}$.`,
          short
            ? `Compare ${n * v} with ${q}. The shortfall is ${gap}, so the first group ${gap ? "has" : "does not have"} veto power.`
            : `Divide by ${v} and round up to cover the gap. It takes ${need} whole ${need === 1 ? "group" : "groups"} of ${v}.`,
        ],
      };
    },
  },
  {
    id: "fd-inheritance",
    reasonGoal:
      "Explain why each dollar transferred reduces the difference between the two shares by two dollars.",
    secondWatch:
      "Pay from the more valuable share to the less valuable one. The payer’s value should decrease as the recipient’s increases.",
    skill: "allocation-bounds",
    benchmark: "LT.3.4",
    title: "Balancing an inheritance",
    goal: "Find a payment that makes two shares equal when the objects themselves stay whole.",
    opening:
      "Suppose two people agree on the values of two objects and each is entitled to half the total. One person keeps each object. A cash payment can balance the shares. Net value means the value kept after adding money received or subtracting money paid.",
    headline: "Each dollar closes the gap twice",
    bridge:
      "One heir keeps an item worth 90 dollars and the other an item worth 50 dollars. The gap is $90-50=40$ dollars. A payment of 1 dollar reduces the first share by 1 and increases the second by 1. So each dollar closes 2 dollars of the gap. Transferring $40\\div2=20$ dollars gives $90-20=50+20=70$ dollars each.",
    method: [
      "Add the agreed values and divide by 2. This gives the target value for each person.",
      "Subtract the target from the higher value. The holder of that item pays the difference to the other person.",
      "Add the payment to the lower value. Check that it reaches the same target, then report either the payment or the net share as requested.",
    ],
    watch:
      "Transferring the entire gap just exchanges the two unequal values. Check the payer’s remaining value and the recipient’s new value separately.",
    principle:
      "Let $b$ be the larger value and $s$ the smaller. With shared valuations and equal rights, each net share is $\\frac{b+s}{2}$ and the payment is $\\frac{b-s}{2}$. The payment moves value between heirs, leaving the total unchanged. Different valuations require a separate fairness check.",
    terms: ["equal-parts", "difference-subtract"],
    coach:
      "Ask what changes if one heir values a bicycle more than the other does.",
    targets: ["cash", "net"],
    make(r, net) {
      const small = 10 * r(8, 40),
        x = 5 * r(3, 29),
        big = small + 2 * x;
      return {
        walkthrough: walk.inheritance(big, small, x, net),
        prompt: `Two heirs agree a bicycle is worth ${big} dollars and a camera ${small} dollars. One keeps the bicycle and pays the camera owner enough to equalize the shares. How many dollars ${net ? "is each net share worth" : "must change hands"}?`,
        answer: net ? small + x : x,
        hint: `Combine the ${big} and ${small} dollars before finding half the estate.`,
        explanation: [
          `Each net share should be $(${big}+${small})/2=${small + x}$ dollars.`,
          net
            ? `Both heirs end with the same value. Two shares of ${small + x} dollars account for the entire estate.`
            : `The bicycle owner transfers the amount above that share, $${big}-${small + x}=${x}$ dollars.`,
        ],
      };
    },
  },
  {
    id: "fd-payroll-cap",
    reasonGoal:
      "Show why increasing every offer by one unit would exceed the spending limit.",
    secondWatch:
      "Money already promised cannot fund new offers. Add the old commitments, new offers and unused money to check the original cap.",
    skill: "allocation-bounds",
    benchmark: "LT.3.4",
    title: "Sharing a fixed payroll",
    goal: "Find the largest equal whole payments that fit a fixed budget and the amount left over.",
    opening:
      "A cap is an upper limit on total spending. Subtract any money already promised before dividing the amount available for new offers. Each offer must use a whole number of the stated units. Any amount too small for one more unit per person stays unused.",
    headline: "Why the last few units stay unused",
    bridge:
      "A club can spend 31 million dollars and has promised 12 million. That leaves $31-12=19$ million for four players. The division $19=4\\times4+3$ gives each player 4 million and leaves 3 million. Increasing every offer by 1 million would cost 4 million more. That is one million beyond the cap.",
    method: [
      "Subtract the existing commitment from the cap. Keep this available amount separate from the full budget.",
      "Divide by the number of new players. Keep the whole part of the result because a larger whole offer would exceed the available amount.",
      "Multiply the offer by the number of players and subtract from the available amount. If the remainder could give everyone another unit, increase the offer.",
    ],
    watch:
      "Keep all figures in millions. Check which number is requested, the amount for one player or the amount left in the budget.",
    principle:
      "For an available amount $B$ in whole units and $n$ players, division gives $B=nq+r$. The quotient $q$ is the whole offer per player and the remainder $r$ is unused. The condition $0\\le r<n$ means the remainder is nonnegative and too small to raise every offer by one unit.",
    terms: ["quotient", "remainder", "division"],
    coach:
      "Try raising each offer by one unit. Ask why the new payroll breaks the cap.",
    targets: ["offer", "unused"],
    make(r, left) {
      const n = r(3, 12),
        fixed = r(30, 90),
        q = r(2, 16),
        gap = r(0, n - 1),
        cap = fixed + q * n + gap;
      return {
        walkthrough: walk.payroll(n, fixed, cap, q, gap, left),
        prompt: `A team can pay at most ${cap} million dollars. It has committed ${fixed} million and must offer ${n} new players the same whole number of millions each. ${left ? "How many millions remain unused after the largest equal offers?" : "What is the largest offer per player in millions?"}`,
        answer: left ? gap : q,
        hint: `Start with ${cap} million and remove the ${fixed} million already committed.`,
        explanation: [
          `The available amount is $${cap}-${fixed}=${cap - fixed}$ million.`,
          `Divide the available amount among ${n} players. Since $${cap - fixed}=${n}\\times${q}+${gap}$, ${left ? `the unused remainder is ${gap} million.` : `the largest whole offer is ${q} million per player.`}`,
        ],
      };
    },
  },

  {
    id: "fd-power-share",
    reasonGoal:
      "Explain why a person’s share of voting power can differ from their share of the votes.",
    secondWatch:
      "Use the total number of swings across all voters as the divisor. Dividing by the number of shares measures a different quantity.",
    skill: "voting-power",
    benchmark: "LT.3.3",
    title: "A shareholder’s share of voting power",
    goal: "Measure a person’s share of all the opportunities to change a vote.",
    opening:
      "Each share gives its holder one vote. A coalition is a group that votes together. It wins when its votes reach the minimum required, called the quota. Count a swing for a person each time removing that person turns a win into a loss.",
    headline: "Positive votes with no influence",
    bridge:
      "Lee holds 5 shares, Jo holds 4 and Sam holds 1. The quota is 8. Sam alone loses. Adding Sam to Lee gives 6, and joining Jo gives 5. Lee and Jo together have 9 and already win. Sam has zero swings. Both Lee and Jo are needed in each winning group, with Sam or without. Each has $2\\div4=0.5$, or 50 percent of all swings.",
    method: [
      "Set one person aside. List the possible groups of the others, including the empty group. Record each total before and after the person joins.",
      "Count a swing when the original total falls below the quota and the new total reaches it. Repeat the same test for every person.",
      "Add all swing counts. Divide the requested count by that total and multiply by 100. The percentages across all voters should sum to 100.",
    ],
    watch:
      "Count every person whose removal changes the result. One coalition can give a swing to several people. The total number of swings can exceed the number of winning groups.",
    principle:
      "The normalized Banzhaf index is a person’s share of all swings. If the person has $s$ swings out of a positive total $T$, the percent is $100\\times\\frac{s}{T}$. A person with zero swings is a dummy voter. This measures potential influence under a rule, without predicting how anyone votes.",
    terms: ["percent", "part-to-whole-ratio"],
    coach:
      "Ask why giving shareholders votes in proportion to their investment might still leave one of them unable to affect any decision.",
    targets: ["largest-share", "smallest-share"],
    make(r, smallest) {
      const low = r(2, 6),
        mid = low + r(2, 9),
        high = mid + r(1, low - 1);
      // Exclude a win by the two smaller shareholders together. Depending on the quota, Lee needs either partner or specifically Jo.
      const quota = r(0, 1)
        ? r(mid + low + 1, high + low)
        : r(high + low + 1, high + mid);
      const weights = [high, mid, low],
        names = ["Lee", "Jo", "Sam"];
      const startingWeights = weights.map((_, i) => {
        const other = weights.filter((_, j) => j !== i);
        return [0, ...other, sum(other)];
      });
      const tally = startingWeights.map((starts, i) =>
        starts.filter((v) => v < quota && v + weights[i]! >= quota),
      );
      const swings = tally.map((group) => group.length),
        total = sum(swings),
        who = smallest ? 2 : 0;
      const answer = (100 * swings[who]!) / total;
      return {
        walkthrough: walk.power(weights, names, quota, swings, who, answer),
        prompt: `A proposal needs at least ${quota} votes. Lee has ${high} shares, Jo has ${mid} and Sam has ${low}. Each shareholder votes as a block with one vote per share. Count one swing each time removing a shareholder turns a winning group into a losing one. What percent of all swings belong to ${names[who]}? Enter the number before the percent sign.`,
        answer,
        hint: `Set ${names[who]}’s ${weights[who]} votes aside. Which groups of ${smallest ? "Lee and Jo" : "Jo and Sam"} fall short of ${quota} but reach it with ${names[who]}? Repeat for each person.`,
        explanation: [
          `A group of the other two gives a swing when its votes fall below ${quota} but adding the person reaches ${quota}. Check the empty group, either person alone and both together.`,
          ...startingWeights.map((starts, i) => {
            const others = names.filter((_, j) => j !== i);
            const labels = votingGroups(others[0]!, others[1]!);
            const changes = starts.map((v, j) =>
              compareVotes(labels[j]!, v, weights[i]!, quota),
            );
            return `Add ${names[i]}’s ${weights[i]} votes. ${changes.join(" ")} That gives ${names[i]} ${swings[i]} ${swings[i] === 1 ? "swing" : "swings"}.`;
          }),
          `There are $${swings.join("+")}=${total}$ swings. The share for ${names[who]} is $100\\times ${swings[who]}/${total}=${answer}$ percent.`,
        ],
      };
    },
  },
];
