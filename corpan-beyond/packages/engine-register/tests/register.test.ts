import { describe, expect, it } from "vitest";
import {
  DEFAULT_REGISTER_POLICY,
  selectSurface,
  validateRegisterPolicy,
  type LexemeCore,
  type SurfaceSelectionInput,
} from "../src/index.js";

const core: LexemeCore = {
  coreId: "bus",
  gloss: "bus",
  surfaces: [
    { form: "camión", variety: "es-MX", register: "informal" },
    { form: "autobús", variety: "es-ES", register: "neutral" },
    { form: "colectivo", variety: "es-AR", register: "neutral" },
  ],
};

const input = (
  overrides: Partial<SurfaceSelectionInput> = {},
): SurfaceSelectionInput => ({
  policy: DEFAULT_REGISTER_POLICY,
  core,
  targetVariety: "es-MX",
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  sequence: 0,
  ...overrides,
});

describe("register policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateRegisterPolicy(DEFAULT_REGISTER_POLICY)).toEqual([]);
    expect(
      validateRegisterPolicy({
        version: "x",
        preferredRegister: "shouty" as never,
        allowVarietyFallback: true,
      }),
    ).toHaveLength(2);
  });
});

describe("selectSurface", () => {
  it("returns an exact variety-and-register match clean", () => {
    const s = selectSurface(input({ targetVariety: "es-ES" }));
    expect(s.surface?.form).toBe("autobús");
    expect(s.match).toBe("exact");
    expect(s.note).toBeUndefined();
  });

  it("falls back across register inside the variety, with the note", () => {
    const s = selectSurface(input({ targetVariety: "es-MX" }));
    expect(s.surface?.form).toBe("camión");
    expect(s.match).toBe("register-fallback");
    expect(s.note).toContain("informal");
  });

  it("names whose form is shown on a variety fallback, never silent", () => {
    const s = selectSurface(input({ targetVariety: "es-CL" }));
    expect(s.match).toBe("variety-fallback");
    expect(s.surface?.form).toBe("autobús");
    expect(s.note).toContain("es-ES form");
    expect(s.note).toContain("es-CL");
  });

  it("says so when there is nothing honest to show", () => {
    const strict = { ...DEFAULT_REGISTER_POLICY, allowVarietyFallback: false };
    const s = selectSurface(input({ policy: strict, targetVariety: "es-CL" }));
    expect(s.match).toBe("none");
    expect(s.surface).toBeUndefined();
    expect(s.note).toContain("variety fallback is off");
  });

  it("is deterministic and traced in E11's id space", () => {
    const one = selectSurface(input());
    expect(one).toEqual(selectSurface(input()));
    expect(one.trace.traceId.startsWith("E11:")).toBe(true);
    expect(one.trace.selectionMode).toBe("surface:register-fallback");
  });
});
