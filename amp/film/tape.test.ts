import { describe, expect, it } from "vitest";
import { actionSchema, geoSchema } from "./schema";
import { amountTex, covered, labelIn, labelOut, layoutColumns, layoutTape, spreadTape, TAPE, TapeModel, type TapeMeasure, type TapeRowSpec } from "./tape";
import { thingsProblems } from "./things";

const pay = (): TapeRowSpec[] => [{ id: "pay", name: "Pay", pieces: [{ id: "all", n: 2500 }] }];
const votes = (): TapeRowSpec[] => [
  { id: "A", pieces: [{ id: "first", n: 13 }] },
  { id: "B", pieces: [{ id: "first", n: 15 }] },
  { id: "C", pieces: [{ id: "first", n: 11 }] },
];
/** Text a fixed size: enough to place by. */
const text = (w = 120, h = 100): TapeMeasure => ({ piece: () => ({ w, h }), run: () => ({ w: 150, h }), header: () => ({ w: 200, h: 50 }), limit: () => ({ w: 160, h: 50 }) });
const lay = (m: TapeModel, w = 850, size = text()) => layoutTape(m, size, { w, max: m.reach(), height: 740 });

describe("amounts as text", () => {
  it.each([[1754, "$", "\\$1{,}754"], [20.3, "$", "\\$20.30"], [296, "$", "\\$296"], [1234567.891, "$", "\\$1{,}234{,}567.89"], [98.999, "$", "\\$99"], [0, "$", "\\$0"],
    [30, "%", "30\\%"], [13, "votes", "13\\text{ votes}"], [87.48, undefined, "87.48"], [47600, undefined, "47{,}600"], [1754, undefined, "1754"]] as const)("%s %s", (n, unit, want) => {
    expect(amountTex(n, unit)).toBe(want);
  });
});

describe("a tape's plan", () => {
  it("splits a piece into amounts that tile it, and works out the rest", () => {
    const m = new TapeModel("m", pay());
    m.split("m.pay.all", { save: 450, bills: { n: 1754, name: "bills" }, left: "rest" }, 1, 1);
    expect(m.last.pay).toEqual(["pay.save", "pay.bills", "pay.left"]);
    expect(m.pieces.get("pay.left")!.n).toBe(296);
    const at = lay(m);
    for (const t of [0.5, 1, 1.4, 3]) {
      const seen = [...m.pieces.keys()].flatMap((id) => m.boxAt(id, t, at.boxes)?.box ?? []);
      expect(seen.reduce((n, b) => n + b.w, 0)).toBeCloseTo(850, 6); // the bar is as long as its number at every moment
      expect(seen).toHaveLength(t < 1 ? 1 : 3);
    }
    expect(m.boxAt("pay.bills", 3, at.boxes)!.box.w / 850).toBeCloseTo(1754 / 2500, 9);
  });
  it("says what is wrong with a split", () => {
    const m = new TapeModel("m", pay());
    expect(() => m.split("m.pay.all", { save: 450, bills: 1754 }, 1, 1)).toThrow(/add up to 2204, and the piece is 2500/);
    expect(() => m.split("m.pay.all", { save: 2600, left: "rest" }, 1, 1)).toThrow(/Nothing is left/);
    expect(() => m.split("m.pay.fee", { a: 1, b: 2 }, 1, 1)).toThrow(/no such piece then.*m\.pay\.all/s);
    m.split("m.pay.all", { a: 1000, b: "rest" }, 1, 1);
    expect(() => m.split("m.pay.all", { c: 1000, d: "rest" }, 3, 1)).toThrow(/name one uncut piece: m\.pay\.a, m\.pay\.b/);
    expect(() => m.split("m.pay.a", { b: 400, d: "rest" }, 3, 1)).toThrow(/already the name/);
  });
  it("cuts equal parts by size, with what is left over, or by count", () => {
    const m = new TapeModel("m", [{ id: "r", pieces: [{ id: "left", n: 296 }, { id: "x", n: 100 }] }]);
    m.partition("m.r.left", { size: 41, name: "lessons", rest: "unassigned" }, 1, 1);
    expect(m.live("r.left")).toHaveLength(8);
    expect(m.pieces.get("r.left.rest")).toMatchObject({ name: "unassigned", ink: "muted" });
    expect(m.pieces.get("r.left.rest")!.n).toBeCloseTo(9, 9);
    m.partition("m.r.x", { into: 3 }, 2, 1);
    expect(m.pieces.get("r.x.2")!.n).toBeCloseTo(100 / 3, 9);
    expect(m.last.r).toHaveLength(11);
    // decimals that divide exactly leave nothing over
    const d = new TapeModel("d", [{ id: "r", pieces: [{ id: "a", n: 0.3 }] }]);
    d.partition("d.r.a", { size: 0.1 }, 0, 1);
    expect(d.last.r).toEqual(["r.a.1", "r.a.2", "r.a.3"]);
    expect(() => d.partition("d.r.a.1", { size: 5 }, 2, 1)).toThrow(/does not fit/);
  });
  it("sends pieces to another bar: lengths hold in flight, both bars end at their totals", () => {
    const m = new TapeModel("v", votes());
    m.split("v.C.first", { toA: 5, toB: "rest" }, 1, 1);
    m.send(["v.C.toA"], "v.A", 3, 1);
    m.send(["v.C.toB"], "v.B", 3.5, 1); // before the first has landed
    expect(m.last).toEqual({ A: ["A.first", "C.toA"], B: ["B.first", "C.toB"], C: [] });
    const at = lay(m), k = 850 / 21;
    for (let t = 2; t < 6; t += 0.1) expect(m.boxAt("C.toA", t, at.boxes)!.box.w).toBeCloseTo(5 * k, 6);
    const end = m.boxAt("C.toB", 9, at.boxes)!.box;
    expect([end.x / k, end.y]).toEqual([expect.closeTo(15, 6), at.rows.B!.bar]);
    // no jump: a small step in time is a small step on the card, across every start and end
    for (const id of m.pieces.keys()) for (let t = 0; t < 6; t += 0.01) {
      const a = m.boxAt(id, t, at.boxes)?.box, b = m.boxAt(id, t + 0.01, at.boxes)?.box;
      if (a && b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(20);
    }
    expect(() => m.send(["v.C.toA"], "v.A", 9, 1)).toThrow(/already in v\.A/);
    expect(() => m.send(["v.C.toA"], "v.D", 9, 1)).toThrow(/name a row of the same tape: v\.A, v\.B, v\.C/);
    expect(() => m.find("v.C", "highlight")).toThrow(/the row is empty/);
  });
  it("closes a bar up behind a piece that leaves, once the piece is clear of it", () => {
    const m = new TapeModel("m", [{ id: "r", pieces: [{ id: "fee", n: 23 }, { id: "rest", n: 114 }] }]);
    m.leave(["m.r.fee"], undefined, 1, 1);
    const at = lay(m);
    expect(m.boxAt("r.rest", 1.2, at.boxes)!.box.x).toBeCloseTo(at.boxes[0]!.get("r.rest")!.x, 6);
    expect(m.boxAt("r.rest", 2, at.boxes)!.box.x).toBeCloseTo(0, 6);
    expect(m.boxAt("r.fee", 2, at.boxes)).toBeUndefined();
    expect(() => m.leave(["m.r.fee"], undefined, 3, 1)).toThrow(/already left/);
  });
  it("keeps a piece marked start: false back when its tape is shown", () => {
    const m = new TapeModel("m", [{ id: "r", pieces: [{ id: "a", n: 1 }, { id: "b", n: 2, start: false }] }, { id: "q", start: false, pieces: [{ id: "c", n: 1 }] }]);
    expect(m.shownBy("")).toEqual(["r", "r.a"]);
    expect(m.shownBy("q")).toEqual(["q", "q.c"]);
  });
  it("refuses names used twice and limits over rows that are not there", () => {
    expect(() => new TapeModel("m", votes(), [{ id: "A", n: 3 }])).toThrow(/named "A"/);
    expect(() => new TapeModel("m", votes(), [{ id: "cap", n: 3, rows: ["Z"] }])).toThrow(/crosses "Z"/);
  });
});

describe("a tape's labels", () => {
  it("puts a label in its piece when it fits and under the bar when it does not, never over another", () => {
    const m = new TapeModel("m", pay());
    m.split("m.pay.all", { fee: 41, tax: 60, bills: 1754, a: 40, left: "rest" }, 1, 1);
    const at = lay(m), last = at.labels[1]!;
    expect(Object.fromEntries(last.map((l) => [l.key, l.mode]))).toEqual({ "pay.fee": "out", "pay.tax": "out", "pay.bills": "in", "pay.a": "out", "pay.left": "in" });
    const out = last.filter((l) => l.mode === "out").map((l) => at.boxes[1]!.get(l.owners[0]!)!.x + l.dx).sort((a, b) => a - b);
    for (let i = 1; i < out.length; i++) expect(out[i]! - out[i - 1]!).toBeGreaterThanOrEqual(120 + TAPE.gap - 1e-6);
    expect(out[0]! - 60).toBeGreaterThanOrEqual(-TAPE.out - 1e-6);
    expect(at.issues).toEqual([]);
  });
  it("uses a second line when one cannot hold them, and says so when two cannot", () => {
    const many = (n: number) => new TapeModel("m", [{ id: "r", pieces: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, n: 10 })) }]);
    const two = lay(many(8), 850, text(130));
    expect(two.issues).toEqual([]);
    expect(new Set(two.labels[0]!.map((l) => l.dy)).size).toBe(2);
    // the leader of a lower label passes between the labels above it
    const low = Math.max(...two.labels[0]!.map((l) => l.dy)), x = (l: (typeof two.labels)[0][0], v: number) => two.boxes[0]!.get(l.key)!.x + v;
    for (const l of two.labels[0]!.filter((q) => q.dy === low)) for (const h of two.labels[0]!.filter((q) => q.dy !== low)) expect(Math.abs(x(l, l.bend) - x(h, h.dx))).toBeGreaterThan(65);
    expect(lay(many(20), 850, text(130)).issues[0]).toMatch(/labels under m\.r do not fit side by side/);
  });
  it("names a run of equal parts once, and each part only when all of them have room", () => {
    const m = new TapeModel("m", [{ id: "r", pieces: [{ id: "a", n: 114 }] }]);
    m.partition("m.r.a", { size: 19 }, 1, 1);
    const wide = lay(m, 850, text(100)).labels[1]!, thin = lay(m, 400, text(100)).labels[1]!;
    expect(wide.map((l) => l.mode)).toEqual(["in", "in", "in", "in", "in", "in", "out"]);
    expect(thin.map((l) => l.run?.count)).toEqual([6]);
  });
  it("keeps every bar where it is through every step", () => {
    const m = new TapeModel("v", votes());
    m.split("v.C.first", { toA: 1, toB: "rest" }, 1, 1);
    m.send(["v.C.toA"], "v.A", 3, 1);
    const at = lay(m);
    for (const boxes of at.boxes) for (const [id, b] of boxes) expect(Object.values(at.rows).map((r) => r.bar)).toContain(b.y), expect(id).toBeTruthy();
    expect(at.rows.A!.foot - at.rows.A!.bar).toBeGreaterThan(at.rows.A!.h); // room for the thin piece's label from the start
  });
  it("moves a number aside for a limit through its piece, and names the limit clear of the bar's name", () => {
    const m = new TapeModel("m", [{ id: "r", name: "Pay", pieces: [{ id: "a", n: 100 }] }], [{ id: "cap", n: 50 }, { id: "far", n: 90 }]);
    const at = lay(m), dx = at.labels[0]![0]!.dx;
    expect(Math.abs(dx - 425)).toBeGreaterThanOrEqual(60 + TAPE.padX);
    for (const l of at.limits) { expect(l.x).toBeCloseTo((l.id === "cap" ? 50 : 90) * 8.5, 6); expect(l.label.x - 80).toBeGreaterThan(200); }
    // near the start, under the bar's own name: it takes a line of its own
    const low = lay(new TapeModel("m", [{ id: "r", name: "Pay", pieces: [{ id: "a", n: 100 }] }], [{ id: "cap", n: 10 }]));
    expect(low.limits[0]!.label.y).toBeGreaterThan(50);
  });
  it("spreads labels about their own places", () => {
    expect(spreadTape([{ x: 50, w: 20 }, { x: 54, w: 20 }], 0, 200, 4)).toEqual([40, 64]);
    expect(spreadTape([{ x: 198, w: 20 }, { x: 5, w: 20 }], 0, 200, 4)).toEqual([190, 10]);
    expect(spreadTape([{ x: 1, w: 90 }, { x: 5, w: 90 }], 0, 180, 4)).toBeNull();
  });
  it("never shows the old text and the new at once", () => {
    for (let u = 0; u <= 1; u += 0.01) expect(Math.min(labelOut(u), labelIn(u))).toBe(0);
    expect(covered({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 0, w: 10, h: 10 })).toBeCloseTo(0.5);
  });
});

describe("columns: a balance over time", () => {
  const months = (n = 7600): TapeRowSpec[] => [{ id: "now", name: "loan", pieces: [{ id: "all", n }] }, { id: "one", name: "1", pieces: [] }, { id: "two", name: "2", pieces: [] }];
  const cols = (m: TapeModel, size = text(70, 50)) => layoutColumns(m, { ...size, header: () => ({ w: 90, h: 50 }), total: () => ({ w: 110, h: 50 }) }, { w: 850, max: m.reach(), height: 740, totals: true });
  const total = (m: TapeModel, row: string) => m.last[row]!.reduce((n, p) => n + m.pieces.get(p)!.n, 0);
  it("copies a balance, adds interest and takes a payment: interest goes first", () => {
    const m = new TapeModel("b", months(), [], true);
    m.copy("b.now", "b.one", {}, 1, 1);
    m.grow("b.one", { times: 1.01, as: "interest" }, 2, 1);
    expect(m.pieces.get("one.interest")!.n).toBeCloseTo(76, 9);
    m.grow("b.one", { by: -476, as: "paid" }, 3, 2);
    expect(m.pieces.get("one.paid")!.n).toBeCloseTo(400, 6);
    expect(total(m, "one")).toBeCloseTo(7200, 6);
    expect(total(m, "now")).toBe(7600);
    // the first piece's name still finds what is left of it
    expect(m.live("one.all")).toEqual(["one.kept"]);
    m.copy("b.one", "b.two", { as: "start" }, 6, 1);
    expect(m.pieces.get("two.start")!.n).toBeCloseTo(7200, 6);
    const at = cols(m), floor = at.rows.now!.bar + at.rows.now!.h;
    for (const boxes of at.boxes) for (const row of ["now", "one", "two"]) {
      const own = [...boxes].filter(([id]) => Math.abs(boxes.get(id)!.x - at.rows[row]!.x) < 1e-6).map(([, b]) => b);
      if (own.length) expect(Math.max(...own.map((b) => b.y + b.h))).toBeCloseTo(floor, 6); // every column stands on the floor
    }
    // a copy sets out from the column it copies, the same size
    expect(m.boxAt("one.all", 1, at.boxes)!.box).toEqual(at.boxes[0]!.get("now.all"));
    expect(m.boxAt("one.interest", 2, at.boxes)!.box.h).toBeCloseTo(0, 6);
    // no piece jumps
    for (const id of m.pieces.keys()) for (let t = 0; t < 8; t += 0.01) {
      const a = m.boxAt(id, t, at.boxes)?.box, b = m.boxAt(id, t + 0.01, at.boxes)?.box;
      if (a && b) expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.h - b.h)).toBeLessThan(25);
    }
  });
  it("copies a column several times over, as one named run", () => {
    const m = new TapeModel("b", months(4), [], true);
    m.copy("b.now", "b.one", { times: 3 }, 1, 1);
    expect(total(m, "one")).toBe(12);
    expect(m.live("one.all")).toHaveLength(3);
    expect(cols(m).labels[1]!.find((l) => l.run)!.run).toEqual({ of: "one.all", count: 3 });
    expect(() => m.copy("b.now", "b.one", {}, 3, 1)).toThrow(/already holds/);
    expect(() => m.copy("b.now.all", "b.two", {}, 3, 1)).toThrow(/name a row to copy/);
  });
  it("grows a flat bar or a piece too, to an amount, and says what it cannot do", () => {
    const m = new TapeModel("m", [{ id: "r", pieces: [{ id: "a", n: 10 }, { id: "b", n: 5 }] }]);
    m.grow("m.r.a", { to: 12 }, 1, 1);
    expect(m.last.r).toEqual(["r.a", "r.more", "r.b"]);
    m.grow("m.r", { by: -5 }, 3, 1); // exactly the last piece
    expect(m.last.r).toEqual(["r.a", "r.more"]);
    expect(() => m.grow("m.r", { by: -50 }, 5, 1)).toThrow(/it holds 12, so it cannot lose 50/);
    expect(() => m.grow("m.r", { times: 1 }, 5, 1)).toThrow(/changes nothing/);
    expect(() => m.grow("m.r", { by: 1, times: 2 }, 5, 1)).toThrow(/one of "by"/);
  });
  it("sets limits across the columns, their names clear at the right, and says when columns are too many", () => {
    const m = new TapeModel("b", months(500), [{ id: "floor", n: 150 }], true), at = cols(m), l = at.limits[0]!;
    expect(l.x).toBeCloseTo(at.rows.now!.bar + at.rows.now!.h * 0.7, 6);
    expect(l.label.x - 80).toBeGreaterThan(at.rows.two!.x + at.rows.two!.w);
    expect(at.issues).toEqual([]);
    const many = new TapeModel("b", Array.from({ length: 8 }, (_, i) => ({ id: `d${i}`, name: "d", pieces: [{ id: "x", n: 1 }] })), [], true);
    expect(cols(many).tight).toBeGreaterThan(1);
  });
});

describe("the screenplay's words for it", () => {
  const part = { id: "m", tape: "O", w: 14, rows: [{ id: "a", pieces: [{ id: "x", n: 3 }] }] };
  it("parses a tape and its actions, and still parses a bar's, blocks' and things'", () => {
    expect(geoSchema.safeParse({ points: { O: [0, 0] }, parts: [part] }).success).toBe(true);
    for (const a of [{ do: "split", target: "m.a.x", into: { p: 1, q: { n: "rest", name: "q" } } }, { do: "partition", target: "m.a.x", size: 1, rest: "over" }, { do: "send", target: ["m.a.x"], to: "m.b" }, { do: "leave", target: "m.a.x" }, { do: "copy", target: "m.a", to: "m.b", times: 3 }, { do: "grow", target: "m.a", by: -4, name: "paid" }, { do: "grow", target: "m.a", times: 1.01 },
      { do: "partition", target: "b", into: 4 }, { do: "split", target: "b.n.tens", n: 2 }, { do: "send", target: "a1", to: ["p", "q"] }]) expect(actionSchema.safeParse(a).success, JSON.stringify(a)).toBe(true);
    for (const a of [{ do: "partition", target: "b" }, { do: "partition", target: "m.a.x", into: 2, size: 1 }, { do: "grow", target: "m.a" }, { do: "grow", target: "m.a", by: 1, to: 2 }, { do: "split", target: "m.a.x", into: { p: -1 } }]) expect(actionSchema.safeParse(a).success, JSON.stringify(a)).toBe(false);
  });
  it("is not taken for things to count", () => {
    const shot = (target: string) => ({ shots: [{ figure: { points: { O: [0, 0] }, parts: [part] }, beats: [{ say: "Go.", do: [{ do: "leave", target }] }] }] });
    expect(thingsProblems(shot("m.a.x"))).toEqual([]);
    expect(thingsProblems(shot("ducks"))).toHaveLength(1);
  });
});
