import * as walk from "./discrete-decisions-scenes";
import type { DiscreteTask } from "./discrete-kit";
import { table } from "./scene/author";

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
export const decisions: DiscreteTask[] = [
  {
    id: "fd-approval",
    skill: "election-tallies",
    benchmark: "LT.3.1",
    title: "Approval and first choices",
    goal: "Count support for a candidate under two voting rules.",
    opening:
      "A plurality vote counts just the first choice on each ballot. In approval voting each voter can support several candidates, giving each one vote.",
    method: [
      "Separate voters who rank the candidate first from those who rank the candidate second.",
      "For approval, add every group that marks the candidate. For plurality, count only the groups that put the candidate first.",
    ],
    watch:
      "Count people in each group. A group of ten contributes ten votes to each approved candidate.",
    principle:
      "Plurality selects a candidate with the greatest first-choice count. Approval selects a candidate with the greatest number of approvals. Neither requires more than half the voters.",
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
        prompt: `Voters rank candidates from best to worst. The groups are ${a} for Oak, Pine, Elm, ${b} for Elm, Oak, Pine, ${c} for Pine, Elm, Oak and ${d} for Oak, Elm, Pine. Each approves their top two. How many ${first ? "first-choice votes" : "approvals"} does Oak get?`,
        answer: a + d + (first ? 0 : b),
        hint: `The ${a} voters ranking Oak first count under either rule. Check the position of Oak for the ${b} voters.`,
        explanation: [
          `Oak leads two groups, giving $${a}+${d}=${a + d}$ first choices.`,
          first
            ? `The ${b} voters placing Oak second give their first choices to Elm. Only ${a + d} ballots put Oak first.`
            : `The ${b} voters placing Oak second also approve Oak. That gives $${a + d}+${b}=${a + d + b}$ approvals.`,
        ],
      };
    },
  },
  {
    id: "fd-majority-cycle",
    skill: "election-fairness",
    benchmark: "LT.3.2",
    title: "A cycle of majorities",
    scene: true,
    goal: "Use pairwise votes to find winning margins in a cycle.",
    opening:
      "Compare two candidates at a time. A candidate who beats every other candidate head to head is a Condorcet winner. Even when each voter has a clear ranking, the group can cycle.",
    method: [
      "For a pair of candidates, add the sizes of all groups that rank the first above the second.",
      "Subtract the opposing count to measure the margin. Repeat for all three pairs before declaring an overall winner.",
    ],
    watch:
      "A majority in one comparison tells you nothing certain about a different comparison.",
    principle:
      "A majority cycle can make a group ranking inconsistent. Arrow’s impossibility theorem concerns all profiles with at least three alternatives. No rule always produces a complete, transitive ranking while respecting unanimity, independence of irrelevant alternatives and nondictatorship.",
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
        ],
      };
    },
  },
  {
    id: "fd-runoff-change",
    skill: "election-fairness",
    benchmark: "LT.3.2",
    title: "When a withdrawal changes the winner",
    goal: "Compare the winner’s margin before and after the last-place candidate withdraws.",
    opening:
      "A candidate can lead in first choices but lose a two-person runoff. Removing the third candidate lets those voters’ next choices count.",
    method: [
      "Order candidates by first choices. Subtract the runner-up’s count from the leader’s count.",
      "Transfer every ballot for the withdrawn candidate to its highest remaining choice. Compare the new totals.",
    ],
    watch:
      "Track the same voters through both counts. Their relative preferences for the finalists do not change.",
    principle:
      "Independence of irrelevant alternatives asks that the group order of two options depend only on how voters rank that pair. A first-place tally can change their order even when every voter keeps that comparison fixed.",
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
    skill: "voting-power",
    benchmark: "LT.3.3",
    title: "When does a vote change the outcome?",
    goal: "Count voter groups where one member changes a loss into a win.",
    opening:
      "A coalition is a group voting together. Each member brings a weight, or number of votes. A member is pivotal when removing that member changes a win to a loss.",
    method: [
      "List every group of the other voters, including the empty group. Add the weights in each group.",
      "Count a group only if it falls short alone and reaches the required weight with the member.",
    ],
    watch:
      "Groups with the same weight can have different members. Count each group separately.",
    principle:
      "A voter’s raw Banzhaf count is the number of coalitions in which that voter is pivotal. A dummy voter has count zero, even if the voter has positive weight.",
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
      return {
        walkthrough: walk.pivotal(groups, w, q, delegate),
        prompt: `A council needs at least ${q} votes. The chair controls ${a}, the treasurer ${b} and the delegate ${c}. Each votes as a block. In how many winning coalitions is the ${delegate ? "delegate" : "chair"} pivotal, meaning removal would defeat the proposal?`,
        answer: won.length,
        hint: `Set aside the ${delegate ? "delegate’s" : "chair’s"} ${w} ${w === 1 ? "vote" : "votes"}. Which groups of the other two fall short of ${q}?`,
        explanation: [
          `Without that member the four groups have weights ${groups.join(", ")}. Each group must start below ${q}.`,
          `Adding ${w} must bring it to at least ${q}. ${won.length ? (won.length === 1 ? "The qualifying starting weight is " : "The qualifying starting weights are ") + won.join(", ") + "." : "No group qualifies."} The count is ${won.length}.`,
        ],
      };
    },
  },
  {
    id: "fd-coalitions",
    skill: "voting-power",
    benchmark: "LT.3.1",
    title: "Coalitions and vetoes",
    goal: "Find how many small groups must join a large voter and whether they can win alone.",
    opening:
      "A vote can have a threshold, the least weight needed to pass. A voter has veto power when every winning group must include that voter.",
    method: [
      "Subtract the large voter’s weight from the required total. Divide the shortage by one smaller group’s weight.",
      "Round up because a group votes together. To test a veto, compare all the smaller groups together with the threshold.",
    ],
    watch: "A veto does not necessarily let a voter pass a proposal alone.",
    principle:
      "With nonnegative weights, a voter has veto power exactly when the combined weight of all other voters falls short of the threshold.",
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
    skill: "allocation-bounds",
    benchmark: "LT.3.4",
    title: "Balancing an inheritance",
    goal: "Equalize two shares with a cash transfer when goods cannot be split.",
    opening:
      "Two people agree on the value of each item. If one receives more than half the total, that person can pay the excess to the other.",
    method: [
      "Add both values and divide by two to find a fair net share.",
      "Subtract the fair share from the larger value. Transfer that much cash and check both net shares.",
    ],
    watch:
      "Paying the full difference reverses the inequality. A transfer changes both shares at once.",
    principle:
      "Under a common valuation and equal entitlements, transferring half the difference equalizes two shares. Different personal valuations require separate fairness checks.",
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
    skill: "allocation-bounds",
    benchmark: "LT.3.4",
    title: "Sharing a fixed payroll",
    goal: "Divide a remaining budget into equal whole amounts without exceeding a cap.",
    opening:
      "A salary cap limits the total payroll. Existing salaries use part of the cap. Equal new offers must fit inside the rest.",
    method: [
      "Subtract the committed payroll first. Divide the available amount among the new players.",
      "Keep the whole units that fit. Multiply back and subtract to check how much space remains.",
    ],
    watch:
      "If the next whole amount would exceed the cap, keep the lower offer even when the fraction is large.",
    principle:
      "For equal whole offers, the largest offer is the quotient in division with remainder. The unused amount is smaller than the number of recipients.",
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
    skill: "voting-power",
    benchmark: "LT.3.3",
    title: "A shareholder’s share of voting power",
    goal: "Measure how often a shareholder can change the outcome compared with the others.",
    opening:
      "Each shareholder votes all their shares together. A shareholder can change the outcome when removing that person from a winning group makes it lose. Count each such swing for each person.",
    method: [
      "Set one shareholder aside. Find every group of the other two that loses alone but wins with that shareholder.",
      "Repeat for each shareholder. Divide the chosen person’s swing count by the sum of all swing counts and convert to a percent.",
    ],
    watch:
      "The denominator counts swings across all shareholders. A single winning group can give more than one person a swing.",
    principle:
      "The normalized Banzhaf index is a voter’s share of all swings. A voter with no swings is a dummy voter. This index measures potential influence under the rule, without predicting voting behavior.",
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
      const tally = weights.map((w, i) => {
        const other = weights.filter((_, j) => j !== i);
        return [0, ...other, sum(other)].filter(
          (v) => v < quota && v + w >= quota,
        );
      });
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
          ...tally.map((group, i) =>
            group.length
              ? `For ${names[i]}, the starting ${group.length === 1 ? "total is" : "totals are"} ${group.join(", ")} before adding ${weights[i]} votes. This gives ${group.length} ${group.length === 1 ? "swing" : "swings"}.`
              : `For ${names[i]}, no group changes outcome. This shareholder has zero swings despite owning ${weights[i]} shares.`,
          ),
          `There are $${swings.join("+")}=${total}$ swings. The share for ${names[who]} is $100\\times ${swings[who]}/${total}=${answer}$ percent.`,
        ],
      };
    },
  },
];
