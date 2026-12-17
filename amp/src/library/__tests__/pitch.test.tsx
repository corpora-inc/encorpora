// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { libraryPropsSchemas } from "../../analytics/library-events";
import { skills } from "../../curriculum/catalog";
import {
  programAnnualPriceMinor,
  programMonthlyPriceMinor,
} from "../../funding-purchase/program-prices";
import { FREE_ONLINE_PROBLEMS } from "../../learning/free-allowance";
import { TRIAL_WORKBOOKS_MAX } from "../../learning/trial-workbooks";
import { REFUND_POLICY_URL } from "../../web/features/billing/guarantee";
import {
  FUNDS_URL,
  PITCH_ACTION,
  PITCH_POINTS,
  Pitch,
  learnerPath,
  pitchTerms,
} from "../pitch";

// jsdom ships no types; the document it parses is the DOM's.
const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};
const parse = (html: string) =>
  new JSDOM(`<!doctype html><body><main>${html}</main></body>`).window.document;

const render = (kind: "skill" | "film", skillId: string) =>
  parse(renderToStaticMarkup(<Pitch kind={kind} skillId={skillId} />));

describe("the pitch's terms", () => {
  it("are read from their owners, never written in the pitch", () => {
    const terms = pitchTerms();
    expect(terms.freeAnswers).toBe(FREE_ONLINE_PROBLEMS);
    expect(terms.freeWorkbooks).toBe(TRIAL_WORKBOOKS_MAX);
    const year = Object.values(programAnnualPriceMinor)[0]! / 100;
    const month = Object.values(programMonthlyPriceMinor)[0]! / 100;
    // The year first, as every surface shows the plans.
    expect(terms.plans).toBe(`$${year} a year or $${month} a month`);
    expect(terms.programs).toEqual([
      "Arizona ESA",
      "Arkansas EFA",
      "New Hampshire EFA",
    ]);
  });

  it("read as one quiet line, its links to the guarantee and to education funds", () => {
    const doc = render("skill", "fraction-addition");
    const line = doc.querySelector(".library-pitch-terms")!;
    const { plans, freeAnswers, freeWorkbooks } = pitchTerms();
    expect(line.textContent).toBe(
      `Free to start: ${freeAnswers} questions and ${freeWorkbooks} workbooks, no card. ` +
        `Then ${plans} for one learner, with a 30‑day money‑back guarantee. ` +
        "Education funds accepted: Arizona ESA, Arkansas EFA and New Hampshire EFA.",
    );
    const links = [...line.querySelectorAll("a")].map((a) => [
      a.getAttribute("data-pitch-link"),
      a.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["refund", REFUND_POLICY_URL],
      ["funds", FUNDS_URL],
    ]);
    expect(FUNDS_URL).toBe("https://corpora.inc/esa/");
  });
});

describe("the pitch", () => {
  it("says what AMP adds, in few words, by the founder's rules", () => {
    const doc = render("skill", "fraction-addition");
    expect(doc.querySelector("h2")?.textContent).toBe(
      "What AMP adds to this lesson",
    );
    expect(
      [...doc.querySelectorAll(".library-pitch-points strong")].map(
        (s) => s.textContent,
      ),
    ).toEqual([
      "Continuous assessment",
      "The perfect next lesson",
      "Infinite, personalized workbooks",
      "Skills that stay",
    ]);
    const text = doc.querySelector("[data-library-pitch]")!.textContent!;
    expect(text).not.toMatch(
      /your (?:child|kid)|!|\bnot\b|n[’']t\b|\bclever\b/i,
    );
    expect(text).not.toMatch(/printable|unlimited printables/i);
    for (const point of PITCH_POINTS)
      expect(
        point.text.split(/(?<=\.) /).every((s) => s.split(" ").length <= 16),
      ).toBe(true);
  });

  it("has one action, to the free assessment, keeping the hand-off's other words", () => {
    const doc = render("skill", "fraction-addition");
    const action = doc.querySelector("[data-library-pitch] a[data-try]")!;
    expect(action.getAttribute("data-try")).toBe("pitch");
    expect(action.getAttribute("href")).toBe("/try-it");
    expect(
      [...action.querySelectorAll("[data-try-label]")].map((label) => [
        label.getAttribute("data-try-label"),
        label.textContent,
      ]),
    ).toEqual([
      ["fresh", PITCH_ACTION],
      ["resume", "Pick up where you left off"],
      ["result", "See your result"],
      ["member", "Practice in AMP"],
    ]);
    expect(
      doc.querySelectorAll("[data-library-pitch] .library-button"),
    ).toHaveLength(1);
    expect(doc.querySelector(".library-pitch-action p")?.textContent).toBe(
      "Eight questions. No account needed.",
    );
  });

  it("stands beside a signed-in browser's plain Practice in AMP, outside it", () => {
    const doc = render("film", "fraction-addition");
    const member = doc.querySelector(".library-member-practice a[data-try]")!;
    expect(member.getAttribute("data-try")).toBe("page");
    expect(member.closest("[data-library-pitch]")).toBeNull();
    expect(doc.querySelector("h2")?.textContent).toBe(
      "What AMP adds to this film",
    );
  });

  it("names only events the collector takes", () => {
    const props = { kind: "film", skill: "fraction-addition" };
    expect(
      libraryPropsSchemas.library_pitch_view.safeParse(props).success,
    ).toBe(true);
    for (const target of ["try", "funds", "refund"])
      expect(
        libraryPropsSchemas.library_pitch_click.safeParse({ ...props, target })
          .success,
      ).toBe(true);
    // A search page's pitch: a worksheet page, their hub, or a guide.
    for (const kind of ["worksheet", "hub", "guide"]) {
      expect(
        libraryPropsSchemas.library_pitch_view.safeParse({ kind }).success,
        kind,
      ).toBe(true);
      expect(
        libraryPropsSchemas.library_pitch_click.safeParse({
          kind,
          target: "try",
        }).success,
        kind,
      ).toBe(true);
    }
    for (const bad of [
      { kind: "hub" },
      { kind: "grade", target: "try" },
      { kind: "page", target: "try" },
      { kind: "skill", skill: "not-a-skill" },
      { kind: "skill", target: "plans" },
    ])
      expect(
        libraryPropsSchemas.library_pitch_click.safeParse(bad).success,
        JSON.stringify(bad),
      ).toBe(false);
  });
});

describe("this lesson on the learner's path", () => {
  it("draws what it builds on and what it leads to, by prerequisite", () => {
    const path = learnerPath("fraction-addition")!;
    const skill = skills.find((s) => s.id === "fraction-addition")!;
    expect(path.here.id).toBe("fraction-addition");
    if (path.before) expect(skill.prerequisites).toContain(path.before.id);
    if (path.next)
      expect(path.next.prerequisites).toContain("fraction-addition");
    const doc = render("skill", "fraction-addition");
    const steps = [...doc.querySelectorAll(".library-pitch-path li")];
    expect(steps.map((li) => li.getAttribute("data-step"))).toEqual(
      [path.before && "before", "here", path.next && "next"].filter(Boolean),
    );
    const here = doc.querySelector(
      '.library-pitch-path li[aria-current="step"]',
    )!;
    expect(here.textContent).toBe(`This lesson${skill.title}`);
  });

  it("is left out where a skill has no prerequisite either way", () => {
    const alone = skills.find(
      (s) =>
        !s.prerequisites?.length &&
        !skills.some((other) => other.prerequisites?.includes(s.id)),
    );
    if (!alone) return;
    expect(learnerPath(alone.id)).toBeNull();
    expect(
      render("skill", alone.id).querySelector(".library-pitch-path"),
    ).toBeNull();
  });

  it("covers most lesson pages", () => {
    const withPath = skills.filter((s) => learnerPath(s.id)).length;
    expect(withPath / skills.length).toBeGreaterThan(0.5);
  });
});
