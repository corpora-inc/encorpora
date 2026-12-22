/**
 * Tapes at work, on real problems: a month's pay cut to $9 (with a second,
 * larger tape of what is left), a runoff whose votes change bars, a deduction
 * that leaves an income before a bracket line, a two-step story; then columns: a
 * loan, a draining pond, an account over its floor, a crowd that triples. The
 * amounts run from $9 to $64,000 on purpose: labels must hold at every size.
 * film/tape-stage.test.ts plays them in both layouts. To look at one, write it
 * to film/lessons/ under its id, run make.ts with --dry --board, and remove it.
 */
import { scriptSchema, type Script, type Timing } from "../schema";

const show = (target: string | string[], at: string) => ({ do: "show", target, at });
const lit = (target: string | string[], at: string) => ({ do: "highlight", target, at });
const write = (tex: string, at: string) => ({ do: "write", tex, fresh: true, at });

const budget = {
  id: "fa-budget-limit--tape", title: "How much fits the monthly budget?", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0], Q: { anchor: ["m", "foot"] } },
      parts: [
        { id: "m", tape: "O", w: 14, unit: "$", totals: true, start: true, rows: [{ id: "pay", name: "Take-home pay", pieces: [{ id: "all", n: 2500 }] }] },
        { id: "z", tape: "Q", w: 14, unit: "$", totals: true, rows: [{ id: "left", name: "Left over, up close", pieces: [{ id: "all", n: 296, ink: "blue" }] }] },
      ],
    },
    beats: [
      { say: "Take-home pay is twenty-five hundred dollars. The whole bar is that money.", do: [lit("m.pay", "whole")] },
      { say: "Save eighteen percent, four hundred fifty dollars. Bills take one thousand seven hundred fifty-four. That leaves two hundred ninety-six.", pause: 0.4, do: [
        { do: "split", target: "m.pay.all", into: { save: { n: 450, name: "savings" }, bills: { n: 1754, name: "bills" }, left: { n: "rest", name: "left over", ink: "blue" } }, at: "Save" },
        lit("m.pay.bills", "Bills"), write("2500-450-1754=296", "leaves"), lit("m.pay.left", "two")] },
      { say: "Look closer at what is left. Cut it into lessons of forty-one dollars. Seven fit, and nine dollars remain.", pause: 0.5, do: [
        show("z", "closer"),
        { do: "partition", target: "z.left.all", size: 41, name: "lessons", rest: "unassigned", at: "Cut" },
        write("7\\times 41=287", "Seven"), lit("z.left.all.rest", "nine"), { do: "answer", tex: "296-287=9", at: "remain" }] },
    ],
  }],
};
const runoff = {
  id: "dm-runoff-transfer--tape", title: "Following a runoff transfer", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "v", tape: "O", w: 14, totals: true, start: true,
        rows: [
          { id: "A", name: "$A$", pieces: [{ id: "first", n: 13 }] },
          { id: "B", name: "$B$", pieces: [{ id: "first", n: 15 }] },
          { id: "C", name: "$C$", pieces: [{ id: "first", n: 11 }] }],
        limits: [{ id: "half", n: 19.5, name: "half of 39", ink: "violet" }] }],
    },
    beats: [
      { say: "First choices: *A* has thirteen, *B* has fifteen and *C* has eleven. *C* is last, so *C* leaves the race.", do: [
        { do: "text", text: "Of the 11 $C$ voters, 5 rank $A$ second. The rest rank $B$ second.", at: "First" }, lit("v.C", "last")] },
      { say: "Five of those voters rank *A* next. The other six rank *B* next.", do: [
        { do: "split", target: "v.C.first", into: { toA: { n: 5, name: "to $A$", ink: "accent" }, toB: { n: "rest", name: "to $B$", ink: "warm" } }, at: "Five" }, write("11-5=6", "six")] },
      { say: "Move the five to *A*. Move the six to *B*.", pause: 1.2, do: [
        { do: "send", target: "v.C.toA", to: "v.A", at: "five" }, { do: "send", target: "v.C.toB", to: "v.B", at: "six" }] },
      { say: "Now *B* has twenty-one, more than half of all thirty-nine ballots.", pause: 0.4, do: [
        { do: "answer", tex: "15+6=21", at: "twenty-one" }, show("v.half", "half"), lit("v.B", "ballots")] },
    ],
  }],
};
const deduction = {
  id: "fa-deduction--tape", title: "Which income reaches the upper bracket?", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "t", tape: "O", w: 14, unit: "$", totals: true, start: true,
        rows: [
          { id: "inc", name: "Income", pieces: [{ id: "all", n: 64000 }] },
          { id: "exp", name: "Expenses", pieces: [{ id: "one", n: 7000, ink: "warm" }, { id: "two", n: 9400, ink: "gold", start: false }] }],
        limits: [{ id: "edge", n: 23000, name: "bracket", rows: ["inc"] }] }],
    },
    beats: [
      { say: "Income is sixty-four thousand dollars. The expenses are seven thousand and nine thousand four hundred.", do: [show("t.exp.two", "nine")] },
      { say: "Take the expenses off the income. That much is not taxed.", pause: 1, do: [
        { do: "split", target: "t.inc.all", into: { off: { n: 16400, name: "not taxed", ink: "muted" }, tax: { n: "rest", name: "taxed" } }, at: "Take" },
        { do: "leave", target: "t.inc.off", at: "not" }] },
      { say: "The first twenty-three thousand sits below the bracket line. The rest is over it.", pause: 1, do: [
        show("t.edge", "bracket"),
        { do: "split", target: "t.inc.tax", into: { low: { n: 23000, name: "at 10%" }, high: { n: "rest", name: "at 20%", ink: "violet" } }, at: "rest" }] },
    ],
  }],
};
const story = {
  id: "two-step-word-problem--tape", title: "Solve a two-step equation story", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "g", tape: "O", w: 14, unit: "$", totals: true, start: true, rows: [{ id: "paid", name: "Paid in all", pieces: [
        { id: "fee", n: 23, name: "fee", ink: "warm" }, { id: "months", n: 114, tex: "19m", name: "months", ink: "accent" }] }] }],
    },
    beats: [
      { say: "A fee of twenty-three dollars, then nineteen dollars for each of *m* months, makes one hundred thirty-seven.", do: [write("19m+23=137", "makes")] },
      { say: "Take the fee away. One hundred fourteen dollars are left.", pause: 0.6, do: [{ do: "leave", target: "g.paid.fee", at: "away" }, write("19m=114", "left")] },
      { say: "Cut that into nineteens. There are six.", pause: 0.6, do: [{ do: "partition", target: "g.paid.months", size: 19, at: "Cut" }, { do: "answer", tex: "m=6", at: "six" }] },
    ],
  }],
};
const loan = {
  id: "fa-amortization--tape", title: "How much of a payment reduces the loan?", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "b", tape: "O", w: 14, upright: true, unit: "$", totals: true, start: true, rows: [
        { id: "now", name: "loan", pieces: [{ id: "all", n: 7600 }] }, { id: "one", name: "month 1", pieces: [] }, { id: "two", name: "month 2", pieces: [] }] }],
    },
    beats: [
      { say: "The loan starts at seventy-six hundred dollars. Month one starts from that balance.", do: [{ do: "copy", target: "b.now", to: "b.one", at: "Month" }] },
      { say: "One percent interest adds seventy-six dollars. The payment of four hundred seventy-six covers the interest first, then takes four hundred off the loan.", pause: 1.4, do: [
        { do: "grow", target: "b.one", times: 1.01, as: "interest", name: "interest", at: "interest" },
        write("476-76=400", "covers"), { do: "grow", target: "b.one", by: -476, name: "loan", at: "takes" }] },
      { say: "Month two starts lower, so its interest is only seventy-two dollars.", pause: 0.8, do: [
        { do: "copy", target: "b.one", to: "b.two", at: "Month" }, { do: "grow", target: "b.two", times: 1.01, as: "interest", name: "interest", at: "interest" }] },
      { say: "The same payment now takes four hundred four off. The balance is six thousand seven hundred ninety-six.", pause: 0.8, do: [
        { do: "grow", target: "b.two", by: -476, name: "loan", at: "takes" }, { do: "answer", tex: "7200-404=6796", at: "balance" }] },
    ],
  }],
};
const pond = {
  id: "fd-percent-growth--tape", title: "Crossing a percentage threshold", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "p", tape: "O", w: 14, upright: true, totals: true, start: true, max: 108, rows: [
        { id: "d0", name: "day 0", pieces: [{ id: "all", n: 108, ink: "blue" }] }, ...[1, 2, 3, 4].map((d) => ({ id: `d${d}`, name: `${d}`, pieces: [] }))],
        limits: [{ id: "goal", n: 77, name: "goal", ink: "warm" }] }],
    },
    beats: [
      { say: "The pond holds one hundred eight liters. Each day a tenth of what is there goes.", pause: 1, do: [
        { do: "copy", target: "p.d0", to: "p.d1", at: "Each" }, { do: "grow", target: "p.d1", times: 0.9, at: "goes" }] },
      { say: "Day two loses a tenth of the smaller column.", pause: 1, do: [{ do: "copy", target: "p.d1", to: "p.d2", at: "Day" }, { do: "grow", target: "p.d2", times: 0.9, at: "smaller" }] },
      { say: "Day three is still over the goal of seventy-seven.", pause: 1, do: [{ do: "copy", target: "p.d2", to: "p.d3", at: "Day" }, { do: "grow", target: "p.d3", times: 0.9, at: "over" }, show("p.goal", "goal")] },
      { say: "Day four is the first one under it.", pause: 1, do: [{ do: "copy", target: "p.d3", to: "p.d4", at: "Day" }, { do: "grow", target: "p.d4", times: 0.9, at: "first" }, lit("p.d4", "under")] },
    ],
  }],
};
const cash = {
  id: "fa-cash-flow--tape", title: "Can the account cover every bill?", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "c", tape: "O", w: 14, upright: true, unit: "$", totals: true, start: true, rows: [
        { id: "open", name: "open", pieces: [{ id: "all", n: 500 }] }, { id: "a", name: "bill", pieces: [] }, { id: "b", name: "pay", pieces: [] }, { id: "d", name: "bill", pieces: [] }],
        limits: [{ id: "floor", n: 150, name: "floor", ink: "warm", start: true }] }],
    },
    beats: [
      { say: "Open with five hundred dollars. A bill of three hundred clears.", pause: 1.2, do: [{ do: "copy", target: "c.open", to: "c.a", at: "bill" }, { do: "grow", target: "c.a", by: -300, name: "bill", at: "clears" }] },
      { say: "Then six hundred sixty dollars arrive on top.", pause: 1, do: [{ do: "copy", target: "c.a", to: "c.b", at: "Then" }, { do: "grow", target: "c.b", by: 660, as: "pay", name: "pay", at: "arrive" }] },
      { say: "A bill of seven hundred ten clears. The balance lands exactly on the floor.", pause: 1.2, do: [{ do: "copy", target: "c.b", to: "c.d", at: "bill" }, { do: "grow", target: "c.d", by: -710, name: "bill", at: "clears" }, lit("c.floor", "floor")] },
    ],
  }],
};
const crowd = {
  id: "fd-scale-growth--tape", title: "Each round is three of the last", cast: { teacher: {} },
  shots: [{
    figure: {
      points: { O: [0, 0] },
      parts: [{ id: "g", tape: "O", w: 14, upright: true, totals: true, start: true, rows: [
        { id: "r0", name: "round 0", pieces: [{ id: "all", n: 4 }] }, { id: "r1", name: "round 1", pieces: [] }, { id: "r2", name: "round 2", pieces: [] }] }],
    },
    beats: [
      { say: "Four people know. Each round makes three copies of the last column.", pause: 1, do: [{ do: "copy", target: "g.r0", to: "g.r1", times: 3, at: "three" }] },
      { say: "Three twelves make thirty-six.", pause: 1, do: [{ do: "copy", target: "g.r1", to: "g.r2", times: 3, at: "twelves" }, write("4\\times 3^2=36", "make")] },
    ],
  }],
};
export const tapeFilms: Script[] = [budget, runoff, deduction, story, loan, pond, cash, crowd].map((s) => scriptSchema.parse(s));

/** Words at an even pace: no voice. */
export function evenTiming(script: Script): Timing {
  let t = 0.6;
  const shots = script.shots.map((shot) => {
    const beats = shot.beats.map((b) => {
      const words = b.say.replace(/\*/g, "").split(/\s+/).map((text) => { const w = { text, start: t, end: t + 0.28 }; t += 0.34; return w; });
      t += 0.3 + (b.pause ?? 0);
      return { start: words[0]!.start, end: words[words.length - 1]!.end, words };
    });
    t += 0.5;
    return beats;
  });
  return { duration: t + 1.8, shots };
}
