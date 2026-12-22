import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardRect, CardsModel, layoutCards, type CardsMeasure, type CardsSpec } from "./cards";
import { partSchema, scriptSchema } from "./schema";
import { thingsProblems } from "./things";

const four = { a: "A", b: "B", c: "C", d: "D" };
const make = (spec: Partial<CardsSpec> = {}) => new CardsModel({ id: "p", cards: four, ...spec });
/** Where every card is once all is done, read from the moves. */
const end = (m: CardsModel) => Object.fromEntries(m.ids.map((c) => [c, m.placesOf(c).length ? [m.first.get(c)!, ...m.moves.filter((x) => x.card === c).map((x) => x.to)].pop() : ""]));
/** Text of `n` characters set half an em a character, 1.3 em a row. */
const ask = (long: Record<string, number>): CardsMeasure => {
  const fit = (n: number, width: number, type: number) => ({ h: (Math.ceil((n * type * 0.5) / (width - type)) * 1.3 + 0.72) * type, broke: false, over: false });
  return { card: (id, w, t) => fit(long[id] ?? 10, w, t), prompt: (_, w, t) => fit(12, w, t), heads: () => 0 };
};

describe("the plan", () => {
  it("moves a card within a list, and the cards between close up", () => {
    const m = make();
    m.send(["p.c"], "p.slot.1", 1, 1);
    expect(end(m)).toEqual({ c: "slot.1", a: "slot.2", b: "slot.3", d: "slot.4" });
    m.send(["p.c"], "p.slot.4", 3, 1);
    expect(end(m)).toEqual({ a: "slot.1", b: "slot.2", d: "slot.3", c: "slot.4" });
  });
  it("sends a list of cards to a slot and the ones after it, one after another", () => {
    const m = make({ slots: 3 });
    expect(m.send(["p.d", "p.a"], "p.slot.2", 1, 1)).toBeCloseTo(1.4);
    expect(end(m)).toEqual({ a: "slot.3", b: "tray", c: "tray", d: "slot.2" });
    m.send(["p.b"], "p.slots", 4, 1);
    expect(end(m).b).toBe("slot.1");
    expect(() => m.send(["p.c"], "p.slots", 5, 1)).toThrow(/no slot is free/);
  });
  it("swaps two cards, and a tray card for one in a slot", () => {
    const m = make({ slots: 2, placed: { a: "slot.1" } });
    m.swap(["p.a", "p.b"], 0, 1);
    expect(end(m)).toMatchObject({ a: "tray", b: "slot.1" });
    expect(() => m.swap(["p.a", "p.c"], 2, 1)).toThrow(/both in the tray/);
  });
  it("names what an author can fix", () => {
    const m = make({ slots: 2, placed: { a: "slot.1" } });
    expect(() => m.send(["p.b"], "p.slot.1", 0, 1)).toThrow(/slot\.1 already holds "a".*swap/);
    expect(() => m.send(["p.b"], "p.slot.3", 0, 1)).toThrow(/slot\.1 to slot\.2 and tray/);
    expect(() => m.send(["p.b"], "p.reason.1", 0, 1)).toThrow(/no place "reason\.1"/);
    expect(() => m.send(["p.z"], "p.slot.2", 0, 1)).toThrow(/no such card/);
    expect(() => make().send(["p.a"], "p.tray", 0, 1)).toThrow(/no tray/);
    expect(() => make({ slots: ["x"], reasons: true })).toThrow(/leave out "reasons"/);
    expect(() => make({ cards: { slot: "S" } })).toThrow(/Rename/);
  });
  it("is a function of the time alone", () => {
    const m = make();
    m.swap(["p.a", "p.b"], 1, 1);
    m.strike("p.d", 2, 1);
    const l = layoutCards(m, ask({}), 800, 800), at = (t: number) => m.at("a", t, (c, p) => cardRect(l, c, p));
    expect(at(0.9)).toMatchObject({ y: l.places.get("slot.1")!.y, lift: 0 });
    expect(at(1.5).lift).toBeCloseTo(1);
    expect(at(9)).toMatchObject({ y: l.places.get("slot.2")!.y, lift: 0 });
    expect([m.struckAt("d", 1.9), m.struckAt("d", 2.5), m.struckAt("d", 9)]).toEqual([0, 0.5, 1]);
  });
});

describe("the layout", () => {
  it("gives cards that share a slot row one height, and every card one width", () => {
    const m = make({ slots: 2, reasons: true });
    m.send(["p.a"], "p.slot.1", 0, 1);
    m.send(["p.b"], "p.reason.1", 1, 1);
    const l = layoutCards(m, ask({ b: 60 }), 860, 860);
    expect(l.fits).toBe(true);
    expect(l.heights.get("a")).toBe(l.heights.get("b"));
    expect(l.places.get("slot.1")!.h).toBe(l.heights.get("a"));
    expect(l.heights.get("c")).toBeLessThan(l.heights.get("a")!);
  });
  it("never lets two places overlap or leave the room", () => {
    for (const spec of [{}, { slots: 4 }, { slots: 2, reasons: true }, { slots: ["x", "y", "z"] }]) {
      const m = make(spec), l = layoutCards(m, ask({ a: 40, c: 24 }), 860, 780);
      expect(l.fits).toBe(true);
      const all = [...l.places.values(), ...l.tray.values(), ...l.prompts];
      for (const [i, r] of all.entries()) {
        expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= 860.5 && r.y + r.h <= 780.5).toBe(true);
        for (const q of all.slice(i + 1)) expect(r.x + r.w <= q.x + 0.5 || q.x + q.w <= r.x + 0.5 || r.y + r.h <= q.y + 0.5 || q.y + q.h <= r.y + 0.5).toBe(true);
      }
    }
  });
  it("says when even the smallest type does not fit", () => {
    expect(layoutCards(make({ slots: 4 }), ask({ a: 400, b: 400 }), 860, 780).fits).toBe(false);
  });
});

describe("the screenplay", () => {
  it("reads the fixtures, and leaves cards out of the checks on things", () => {
    for (const id of ["fd-assemble-proof", "two-column-angle-proof"]) {
      const raw = JSON.parse(readFileSync(new URL(`./fixtures/cards/${id}--cards.json`, import.meta.url), "utf8"));
      expect(scriptSchema.safeParse(raw).success, id).toBe(true);
      expect(thingsProblems(raw), id).toEqual([]);
    }
  });
  it("takes at, w and h together or not at all", () => {
    expect(partSchema.safeParse({ id: "p", cards: four, at: "O", w: 8, h: 6 }).success).toBe(true);
    expect(partSchema.safeParse({ id: "p", cards: four, at: "O" }).success).toBe(false);
  });
});
