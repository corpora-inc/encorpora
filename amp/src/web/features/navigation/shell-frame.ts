/**
 * Where a signed-in screen sits in the one app frame (`app/AppShell.tsx`),
 * read from its address alone: which row of tabs it belongs to and which tab
 * is open, practice's bar, or the bar with the logo alone. `null` means the
 * screen keeps a frame of its own (the pitch, sign-in, first-run steps,
 * joining a class, school setup). Which tabs the row holds, and in whose
 * words, is the space's (features/spaces/resolve.ts): this only places the
 * screen.
 */
import { payAddress, practiceUnderPay } from "../pay/overlay-path";

export type ProgressTab = "overview" | "pathways" | "inventory";
export type AccountTab = "account";
export type ShellFrame =
  | { kind: "progress"; active: ProgressTab }
  | { kind: "account"; active: AccountTab }
  | {
      kind: "class";
      org: string;
      classId: string;
      active: string;
      /** The class screen itself (`report-cards` under Grades, say). */
      leaf: string;
      board: boolean;
    }
  | { kind: "school"; org: string; active: string }
  /** A family's own screens, `/family/<family>/…`: the family is its id. */
  | {
      kind: "family";
      family: string;
      active: string;
      /** The rest of the address (`map`, `kids/<learner>`, `reports/grades`). */
      leaf: string;
      /** A full-screen view (Insights): still this family's, with a bar of
       * its own in place of the app's. */
      immersive?: true;
    }
  | { kind: "practice" }
  /** `practice`: a learning screen (lessons, books) whose bar keeps the
   * one way to practice, as the Progress tabs do. `market`: a screen of
   * the market, whose bar's end is the market's own (the time left and the
   * way back to practice). */
  | { kind: "plain"; practice?: true; market?: true };

const under = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

/** The learner whose market a path is (its hub, the studio, the arcade and
 * a game's page), or nothing. */
export const marketLearner = (path: string) =>
  path.match(
    /^\/learners\/([^/]+)\/(?:arcade|studio|market)(?:\/[^/]+)?$/,
  )?.[1];

/** The frame for a signed-in screen at `pathname`, or null for its own. */
export function shellFrame(
  pathname: string,
  /** The class a screen was opened from (`?class=`): a student's record
   * keeps that class's tabs, so opening a student never leaves the class. */
  fromClass?: string,
): ShellFrame | null {
  // A pay overlay over the adult's levels or practice keeps that screen's
  // frame (features/pay/address.ts): the sheet opens over it, nothing under
  // it changes.
  const over = payAddress(pathname)?.origin;
  if (over === "/me" || (over && practiceUnderPay(pathname)))
    return shellFrame(over, fromClass);
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const record = path.match(/^\/school\/([^/]+)\/students\/([^/]+)$/);
  if (record && fromClass)
    return {
      kind: "class",
      org: record[1]!,
      classId: fromClass,
      active: "map",
      leaf: "map",
      board: false,
    };
  if (path === "/school/new") return null;
  // A school's guided setup: the app's plain bar over its own stepper.
  if (/^\/school\/[^/]+\/setup(?:\/|$)/.test(path)) return { kind: "plain" };
  if (
    [
      "/school/invite",
      "/school/start",
      "/school/start/students",
      "/school/start/school",
      "/school/connect",
      "/school/adopt",
    ].includes(path)
  )
    return { kind: "plain" };
  const klass = path.match(
    /^\/school\/([^/]+)\/classes\/([^/]+)(?:\/([^/]+))?/,
  );
  if (klass) {
    const leaf = klass[3] ?? "today";
    const active =
      (
        {
          start: "today",
          // A session's report sits under Time, beside the sessions list.
          sessions: "time",
          "report-cards": "gradebook",
          cards: "roster",
          import: "roster",
          // A class's own overrides of what students see.
          experience: "settings",
          // Who played: under the games' own controls.
          rewards: "settings",
        } as Record<string, string>
      )[leaf] ?? leaf;
    return {
      kind: "class",
      org: klass[1]!,
      classId: klass[2]!,
      active,
      leaf,
      board: leaf === "start",
    };
  }
  const school = path.match(/^\/school\/([^/]+)(?:\/([^/]+))?/);
  if (school) {
    const leaf = school[2] ?? "overview";
    const active =
      (
        {
          "sign-in-help": "staff",
          // What students see is Settings'; the year's rollover, Calendar's.
          experience: "settings",
          year: "calendar",
          // A district's schools are a list on its Overview: the old
          // address of their own tab opens it.
          schools: "overview",
        } as Record<string, string>
      )[leaf] ?? leaf;
    return { kind: "school", org: school[1]!, active };
  }
  if (path === "/school") return { kind: "plain" };
  // A learner's workbooks belong to their Overview, where Workbooks is a
  // quiet button (docs/design/ia.md): the Progress tabs stay, Overview marked.
  if (/^\/learners\/[^/]+\/workbooks(?:\/|$)/.test(path))
    return { kind: "progress", active: "overview" };
  // The market's screens (its hub, the studio, the arcade): the bar's end
  // is the market's own, the time left and the one way back to practice
  // (features/market/session.tsx, `MarketBar`), and nothing else.
  if (marketLearner(path)) return { kind: "plain", market: true };
  // Practice at a level: its hub (saved profiles), the level step, a new
  // profile and a profile's levels; each way back is the bar's.
  if (path === "/me/level") return { kind: "plain" };
  if (under(path, "/me/profiles")) return { kind: "plain" };
  if (path === "/overview" || path === "/me" || path === "/me/time")
    return { kind: "progress", active: "overview" };
  // Changing the birth year belongs to the Overview it is opened from.
  if (path === "/profile/birth-year")
    return { kind: "progress", active: "overview" };
  if (under(path, "/pathways")) return { kind: "progress", active: "pathways" };
  if (path === "/inventory") return { kind: "progress", active: "inventory" };
  // A family's own screens: Today at its root, a child's page, and its tabs.
  const family = path.match(
    /^\/family\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/(.*))?$/i,
  );
  if (family) {
    const leaf = family[2] ?? "";
    const first = leaf.split("/")[0] ?? "";
    const active =
      (
        {
          // A child's page, and the family's records, are reached from
          // the children on Today.
          "": "today",
          kids: "today",
          // A practice session's report, reached from Today's past sessions
          // and the live view's Stop.
          sessions: "today",
          map: "today",
          time: "today",
          reports: "today",
          workbooks: "today",
          ask: "today",
          // The family's games: what is on, the limits, who played. It is
          // settings (Settings → Games), wherever it was opened from; with
          // no tab of its own the bar marked its first, Today (founder,
          // 2026-12-29: "games is under 'today' instead of settings?").
          rewards: "settings",
        } as Record<string, string>
      )[first] ?? first;
    return {
      kind: "family",
      family: family[1]!.toLowerCase(),
      active,
      leaf,
      ...(leaf === "ask" ? { immersive: true } : {}),
    };
  }
  // The landing alias, while it decides which family to open.
  if (path === "/family") return { kind: "plain" };
  // A family's approvals and a school's link are screens of their own.
  if (under(path, "/family/approve") || under(path, "/family/approvals"))
    return null;
  // The account (`/account`) and the overlays over it: one page, no tabs.
  // Its older addresses are one hop to it (features/account/legacy.ts).
  if (under(path, "/account")) return { kind: "account", active: "account" };
  // The parent notice is a step of Privacy.
  if (path === "/consent") return { kind: "account", active: "account" };
  // Paying for one learner (`/pay/<learner>/…`) is a step of whatever led
  // there (practice, Today, Billing), so it has the plain bar and its own
  // way back, on every step alike.
  if (under(path, "/pay")) return { kind: "plain" };
  // "What brings you to AMP?", each answer's question, and the steps of a
  // parent's or a tutor's setup.
  if (
    path === "/start" ||
    /^\/start\/(myself|parent|tutor|teacher|school)$/.test(path) ||
    /^\/start\/(parent|tutor)\/[a-z-]+$/.test(path)
  )
    return { kind: "plain" };
  // A learner's practice, mixed or held to a type, a skill or an area.
  if (
    /^\/practice(?:\/[^/]+(?:\/(?:types|skills|areas)\/[^/]+)?)?\/?$/.test(path)
  )
    return { kind: "practice" };
  // The immersive film route supplies its own return and playback controls.
  if (/^\/lessons\/[^/]+\/watch$/.test(path)) return null;
  if (under(path, "/lessons") || under(path, "/books"))
    return { kind: "plain", practice: true };
  if (
    path === "/" ||
    /^\/progress(?:\/(?:areas|skills)\/[^/]+)?\/?$/.test(path)
  )
    return { kind: "plain" };
  return null;
}

/** A family's class of this size or smaller has no Grades tab. */
export { SMALL_CLASS } from "../spaces/tabs";

/** What each frame tab is called, by id (a class's roster is People in a
 * family's class and Students in a school's). */
const TAB_NAMES: Record<string, readonly string[]> = {
  overview: ["Overview"],
  pathways: ["Pathways"],
  inventory: ["Inventory"],
  security: ["Profile"],
  learners: ["Learners"],
  access: ["Billing"],
  privacy: ["Privacy"],
  today: ["Today"],
  map: ["Map", "Class map"],
  time: ["Time"],
  workbooks: ["Workbooks"],
  roster: ["Students", "People"],
  settings: ["Settings"],
  classes: ["Classes"],
  staff: ["Staff"],
  activity: ["Activity"],
  schools: ["Schools"],
  license: ["License"],
  calendar: ["Calendar"],
  integrations: ["Integrations"],
  "report-cards": ["Report cards"],
  reports: ["Report cards"],
  people: ["People"],
  levels: ["Levels"],
};

/** Whether the bar's open tab already says what this screen is called, so
 * the screen's own title would only repeat it (docs/design/ia.md). Read
 * from the address, as the bar's own frame is, so it holds at first paint. */
export function namedByTab(pathname: string, title: string) {
  const frame = shellFrame(pathname);
  if (!frame || !("active" in frame)) return false;
  const names = TAB_NAMES[frame.active] ?? [];
  const said = title.trim().toLowerCase();
  return names.some((name) => name.toLowerCase() === said);
}
