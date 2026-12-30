import { describe, expect, it } from "vitest";
import {
  DEFAULT_INPUT_POLICY,
  selectInput,
  validateInputPolicy,
  type InputSelectionInput,
  type InputText,
} from "../src/index.js";

const text = (id: string, lexemeIds: string[]): InputText => ({ id, lexemeIds });

const input = (
  overrides: Partial<InputSelectionInput> = {},
): InputSelectionInput => ({
  policy: DEFAULT_INPUT_POLICY,
  candidates: [],
  known: new Set<string>(),
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  ...overrides,
});

describe("input policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateInputPolicy(DEFAULT_INPUT_POLICY)).toEqual([]);
    expect(
      validateInputPolicy({ version: "x", minCoverage: 0.5, maxNewLexemes: -1, maxTexts: 0 }),
    ).toHaveLength(4);
  });
});

describe("selectInput", () => {
  it("counts coverage over tokens, not types", () => {
    // 9 known tokens of 10 (one unknown type repeated would sink a
    // type-based count; tokens keep it honest).
    const t = text("t1", ["a", "a", "a", "a", "a", "a", "a", "a", "a", "x"]);
    const result = selectInput(
      input({
        policy: { ...DEFAULT_INPUT_POLICY, minCoverage: 0.9 },
        candidates: [t],
        known: new Set(["a"]),
      }),
    );
    expect(result.selections).toHaveLength(1);
    expect(result.selections[0]?.coverage).toBeCloseTo(0.9);
    expect(result.selections[0]?.newLexemes).toEqual(["x"]);
  });

  it("gates on coverage and on the new-lexeme budget, with reasons", () => {
    const low = text("low", ["a", "x", "y", "z"]);
    const crowded = text(
      "crowded",
      [...Array(96).fill("a"), "u1", "u2", "u3", "u4", "u5"] as string[],
    );
    const result = selectInput(
      input({
        policy: { ...DEFAULT_INPUT_POLICY, minCoverage: 0.95, maxNewLexemes: 4 },
        candidates: [low, crowded],
        known: new Set(["a"]),
      }),
    );
    expect(result.selections).toHaveLength(0);
    expect(result.rejected.find((r) => r.textId === "low")?.reason).toContain(
      "below gate",
    );
    expect(result.rejected.find((r) => r.textId === "crowded")?.reason).toContain(
      "over budget",
    );
  });

  it("ranks passing texts by what they teach and honors the budget", () => {
    const known = new Set(["a"]);
    const twoNew = text("two-new", [...Array(98).fill("a"), "n1", "n2"] as string[]);
    const oneNew = text("one-new", [...Array(99).fill("a"), "n3"] as string[]);
    const nothingNew = text("nothing-new", ["a", "a", "a"]);
    const result = selectInput(
      input({
        policy: { ...DEFAULT_INPUT_POLICY, maxTexts: 2 },
        candidates: [nothingNew, oneNew, twoNew],
        known,
      }),
    );
    expect(result.selections.map((s) => s.text.id)).toEqual(["two-new", "one-new"]);
    expect(
      result.rejected.find((r) => r.textId === "nothing-new")?.reason,
    ).toContain("over selection budget");
  });

  it("rejects empty texts and is deterministic", () => {
    const candidates = [text("empty", []), text("ok", ["a"])];
    const one = selectInput(input({ candidates, known: new Set(["a"]) }));
    const two = selectInput(input({ candidates, known: new Set(["a"]) }));
    expect(one).toEqual(two);
    expect(one.rejected[0]).toEqual({ textId: "empty", reason: "empty text" });
    expect(one.selections[0]?.trace.selectionMode).toBe("coverage-gated");
    expect(one.selections[0]?.trace.traceId.startsWith("E5:")).toBe(true);
  });
});
