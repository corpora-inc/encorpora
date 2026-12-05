import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

// Problems are generated on the server, so the web build stubs node:crypto
// to fail loudly (vite.config.ts). This test draws them in place, as the
// server would, from Node's own module.
vi.mock("node:crypto", () => ({
  createHash: (
    process as unknown as {
      getBuiltinModule: (id: string) => typeof import("node:crypto");
    }
  ).getBuiltinModule("node:crypto").createHash,
}));

import { PracticeWorkspace } from "../PracticeWorkspace";
import { generateProblem, templates } from "../../math/engine";
import type { PublicProblem, TemplateMetadata } from "../../math/contracts";
import { letteredOptions } from "../../math/figure-panels";
import { compactAnswerQuery } from "../answer-sheet";
import { mediaMatches } from "../../../tests/fixtures/viewport-media";

/**
 * Every choice problem, drawn from every template's variants, shows the
 * learner what it asks them to choose. On a phone, a short phone turned
 * sideways and a narrow desktop window (the try flow's 606 pixels), the
 * page either lists every option as a labelled checkbox or radio, or has
 * one enabled answer action, named for what is chosen, that opens them
 * all. Options that only name the figure's letters ("Prism $A$") are on the
 * page under the figure, and where a short phone moves them to the sheet,
 * the sheet shows the figure.
 *
 * It failed first on "Volume of a rectangular prism" (prism-volume-select):
 * six drawn prisms, no option on the page, and an action reading "Select 2
 * statements" under them.
 */

afterEach(cleanup);

// jsdom lays nothing out: observers that measure never fire, and fonts are
// ready at once.
class Unobserved {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.ResizeObserver ??= Unobserved as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver ??=
  Unobserved as unknown as typeof IntersectionObserver;
if (!("fonts" in document))
  Object.defineProperty(document, "fonts", {
    value: { ready: Promise.resolve() },
  });
// jsdom has <dialog> without its modal methods; the answer sheet opens one.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

const SEEDS = 8;
const viewports = [
  [390, 844],
  [606, 804],
  [568, 320],
] as const;

function viewport(width: number, height: number) {
  window.matchMedia = ((query: string) => ({
    matches: mediaMatches(query, width, height),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

type Case = { problem: PublicProblem; meta: TemplateMetadata };
const cases: Case[] = templates.flatMap((meta) => {
  const seen = new Map<string, PublicProblem>();
  for (let i = 0; i < SEEDS; i++) {
    const problem = generateProblem(meta.id, `choice-reach:${i}`);
    const kind = problem.public.response.kind;
    if (kind !== "choice" && kind !== "multi-select") continue;
    const key = `${problem.variant?.id ?? ""}|${kind}`;
    if (!seen.has(key)) seen.set(key, problem.public);
  }
  return [...seen.values()].map((problem) => ({ problem, meta }));
});

/** The page's selectable options, each with a name a reader hears. */
function namedOptions(root: ParentNode) {
  return [
    ...root.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"], input[type="radio"]',
    ),
  ].filter(
    (input) =>
      !input.disabled &&
      !!(
        input.getAttribute("aria-label")?.trim() ||
        input.closest("label")?.textContent?.trim()
      ),
  );
}

function show({ problem, meta }: Case) {
  return render(
    <PracticeWorkspace
      problem={problem}
      meta={meta}
      lesson={null}
      response=""
      setResponse={() => {}}
      outcome={null}
      hint=""
      pending={false}
      busy={false}
      submit={() => {}}
      next={() => {}}
      requestHint={() => {}}
      exit={() => {}}
      exitHref="#"
      requestLesson={async () => {
        throw new Error("No lesson in this test");
      }}
    />,
  );
}

test("the catalog's choice problems are drawn", () => {
  expect(cases.length).toBeGreaterThan(500);
  expect(cases.some((c) => c.meta.id === "prism-volume-select")).toBe(true);
});

test("every choice problem shows its options, or an answer action named for them", async () => {
  const faults = new Set<string>();
  for (const [width, height] of viewports) {
    viewport(width, height);
    for (const c of cases) {
      const r = c.problem.response;
      if (r.kind !== "choice" && r.kind !== "multi-select") continue;
      const where = `${c.meta.id} at ${width}x${height}`;
      const { container, unmount } = show(c);
      try {
        let onPage = namedOptions(container).length;
        if (onPage < r.options.length) {
          // Figure panels list their choices once layout has settled and
          // they are still not drawn (here, never): two frames after fonts.
          await act(async () => {
            await document.fonts.ready;
            await new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            );
          });
          onPage = namedOptions(container).length;
        }
        if (onPage >= r.options.length) continue;
        const letters =
          r.kind === "multi-select" &&
          !!c.problem.figure &&
          !!letteredOptions(r.options);
        if (letters && !mediaMatches(compactAnswerQuery, width, height)) {
          faults.add(`${where}: figure letters behind the answer action`);
          continue;
        }
        const action = container.querySelector<HTMLButtonElement>(
          ".compact-answer-action",
        );
        if (!action || action.disabled) {
          faults.add(
            `${where}: ${onPage} of ${r.options.length} options and no answer action`,
          );
          continue;
        }
        const name = action.textContent?.trim() ?? "";
        if (r.kind === "multi-select" && !/^Review /.test(name)) {
          // The action reads as the family's own label; its text up to any
          // math, since KaTeX draws math twice (visible and spoken).
          if (!name.startsWith(r.label.split("$")[0]!.trim()))
            faults.add(
              `${where}: answer action reads "${name}", not "${r.label}"`,
            );
          if (/\bstatements?\b/.test(name) && !/\bstatements?\b/.test(r.label))
            faults.add(`${where}: answer action calls the options statements`);
        }
        act(() => action.click());
        const sheet = container.ownerDocument.querySelector(
          ".choice-entry-dialog",
        );
        const inSheet = sheet ? namedOptions(sheet).length : 0;
        if (inSheet < r.options.length)
          faults.add(
            `${where}: the answer action opens ${inSheet} of ${r.options.length} options`,
          );
        if (letters && !sheet?.querySelector(".letter-sheet-figure svg"))
          faults.add(`${where}: the sheet hides the figure its letters name`);
      } finally {
        unmount();
      }
    }
  }
  expect([...faults]).toEqual([]);
}, 600_000);
