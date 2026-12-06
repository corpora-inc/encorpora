// @vitest-environment node
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { libraryScript } from "../../../scripts/lib/library-script";
import { pageAt, type SkillPage } from "../catalog";
import { LIBRARY_STORAGE_KEY } from "../contract";
import type { LibraryAssets } from "../shell";
import { renderSkillPage } from "../skill-page";

/*
 * The library's scripts as the build ships them, with zod and React stood in
 * for (scripts/lib/library-stubs/): run on a skill page, along every path
 * they take (the gate, the page's start, the events sent, Try it free, "Not
 * now", a Check opened), no stand-in is ever used. A schema a shared module
 * starts to use as it loads, or on one of these paths, fails here, not
 * silently on the pages.
 */

type Window = {
  document: Document;
  eval(code: string): unknown;
  close(): void;
  fetch: unknown;
  navigator: Navigator;
  localStorage: Storage;
  sessionStorage: Storage;
  HTMLElement: typeof HTMLElement;
  MouseEvent: typeof MouseEvent;
  Event: typeof Event;
};
// jsdom ships no types; what it builds is the DOM's.
const jsdom = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string, options: object) => { window: Window };
  VirtualConsole: new () => {
    on(event: string, listener: (...args: unknown[]) => void): void;
  };
};

const assets: LibraryAssets = {
  css: "/assets/library-00000000.css",
  mathCss: "/assets/library-katex-00000000.css",
  mathFonts: [],
  gate: "/assets/library-gate-00000000.js",
  script: "/assets/library-00000000.js",
  appEntry: "/assets/index-00000000.js",
  appCss: [],
  filmPlayer: "/assets/library-film-00000000.js",
  filmCss: "/assets/library-film-00000000.css",
};

const STAND_IN = /AMP library: (?:a zod schema|React) was used/;

describe("the library's scripts with zod and React stood in for", () => {
  let gate = "";
  let script = "";
  beforeAll(async () => {
    gate = await libraryScript("src/web/library-gate.ts");
    script = await libraryScript("src/web/library-entry.ts");
  }, 60_000);

  it("carry the stand-ins, not zod or React", () => {
    expect(script).toContain("a zod schema was used");
    expect(script).not.toMatch(/ZodError|__SECRET_INTERNALS|react\.element/);
  });

  it("never use a stand-in, loading or along any path they take", async () => {
    const page = pageAt("/pathways/fraction-addition") as SkillPage;
    const html = renderSkillPage(page, assets);
    const said: string[] = [];
    const virtualConsole = new jsdom.VirtualConsole();
    for (const level of ["error", "warn", "log", "info"])
      virtualConsole.on(level, (...args: unknown[]) =>
        said.push(
          args
            .map((a) => (a instanceof Error ? `${a.message}` : String(a)))
            .join(" "),
        ),
      );
    const errors: string[] = [];
    virtualConsole.on("jsdomError", (error: unknown) => {
      const message = (error as Error).message;
      // jsdom doesn't navigate: Try it free's `location.assign` ends here.
      if (!/Not implemented: navigation/.test(message)) errors.push(message);
    });
    const { window } = new jsdom.JSDOM(html, {
      url: "https://amp.corpora.inc/pathways/fraction-addition",
      runScripts: "outside-only",
      pretendToBeVisual: true,
      virtualConsole,
    });
    const requests: string[] = [];
    window.fetch = async (url: string) => {
      requests.push(String(url));
      return new Response(JSON.stringify({ available: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    Object.defineProperty(window.navigator, "sendBeacon", {
      value: (url: string) => (requests.push(String(url)), true),
    });

    // The gate, in the head, then the page's script once it has parsed.
    window.eval(gate);
    expect(window.document.documentElement.getAttribute("data-ask")).toBe(
      "card",
    );
    window.eval(script);
    const document = window.document;
    expect(document.documentElement.getAttribute("data-visit")).toBe("fresh");

    // A Check opened.
    const check = document.querySelector<HTMLDetailsElement>(
      "details[data-check]",
    )!;
    check.open = true;
    check.dispatchEvent(new window.Event("toggle"));
    // "Not now".
    document
      .querySelector<HTMLElement>("[data-ask-dismiss]")!
      .dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    expect(window.localStorage.getItem(LIBRARY_STORAGE_KEY)).toContain(
      "quietUntil",
    );
    // Try it free: the visit asked for, sign-up told why, the events sent.
    document
      .querySelector<HTMLElement>("a[data-try='page']")!
      .dispatchEvent(
        new window.MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      );
    await new Promise((settled) => setTimeout(settled, 100));
    expect(requests.some((url) => url.endsWith("/api/v1/visit"))).toBe(true);
    expect(requests.some((url) => url.endsWith("/api/v1/events"))).toBe(true);
    expect(window.sessionStorage.getItem("amp.sign-up-entry")).toContain(
      "pitch-try",
    );

    expect(said.filter((line) => STAND_IN.test(line))).toEqual([]);
    expect(errors).toEqual([]);
    // Nothing went wrong quietly either: every catch in these scripts logs.
    expect(said.filter((line) => /AMP library/.test(line))).toEqual([]);
    window.close();
  });
});
