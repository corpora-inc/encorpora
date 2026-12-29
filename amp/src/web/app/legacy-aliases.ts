import { redirect } from "@tanstack/react-router";
import type { AuthSession } from "../auth";
import {
  claimInitialConsentChallenge,
  hasInitialConsentChallenge,
} from "../consent-entry";
import { isFamilyId } from "../features/family/api";
import { fundedPrograms, gateContinuation } from "../lib/funded-entry";
import { keepSignUpIntent, signUpIntent } from "../lib/program-choice";
import { queryClient, sessionOptions } from "../lib/query";
import { requestFetch } from "../lib/request-transport";
import { nativeRuntime } from "../native-runtime";
import { MAX_LAYERS, OPEN_KEY, work } from "../nav/entities";
import { layerScope, pushed, seedLayers, type Layer } from "../nav/layer-store";
import { withoutLayerKeys } from "../nav/legacy-layers";
import { legacyLayers } from "../nav/links";
import { mapArrivalPending } from "../nav/map-sheet";
import {
  LEARNING_PATHS,
  olderLearningHref,
} from "../features/profiles/practice-mode";
import { admit, requireSignedIn, toOwnPlace, withQuery } from "./sign-in-gate";

/*
 * Old addresses (amp/AGENTS.md, "Frontend architecture"): every address the
 * app no longer names a screen by, or that carried state in its query
 * (`?lesson=`, `?skill=`), is ONE row of `LEGACY_ALIASES`. The router asks
 * `followAlias` first on every navigation (app/router.tsx, the root's
 * `beforeLoad`), so a row hops once, replacing the old entry, before any
 * screen's guard runs. One hop, never chained: no row's address is another
 * row's (app/__tests__/legacy-aliases.test.tsx, generated from the table).
 *
 * A row's `to` builds the new address once, from the old one and canonical
 * state (the Query cache, the stores). Its code loads only when its row is
 * hit (dynamic imports), so the table stays small in the entry. A row that
 * needs the account calls the sign-in gate (app/sign-in-gate.ts). A row
 * whose address is old only for some people (a parent's family at its old
 * class address) answers `undefined` for everyone else, and the next row
 * that matches, or the screen at the address, takes it.
 *
 * Nothing else in the app redirects an old address. Links inside the app go
 * straight to the new address; the rows are for bookmarks, mail, history
 * and other sites. This is a sanctioned mechanism
 * (tests/architecture-ratchet.test.ts, SANCTIONED).
 */

/** An old address, as a row reads it. */
export type OldAddress = {
  pathname: string;
  /** The row's `$name` segments; a final `$` is `_splat`. */
  params: Record<string, string>;
  search: Record<string, unknown>;
  searchStr: string;
  hash: string;
};

/** A new address: an href, or the router's parts of one (its search
 * serialized the router's way), with history state for a sheet, and the
 * layers (nav/layer-store.ts) the old address named, which go into the
 * store for the screen it lands on: the new address names the screen only. */
export type Target =
  | string
  | {
      to: string;
      search?: Record<string, unknown>;
      hash?: string;
      state?: Record<string, unknown>;
      layers?: Layer[];
    }
  | { href: string; state?: Record<string, unknown>; layers?: Layer[] };

export type LegacyAlias = {
  /** The old address, in route-path syntax: `/family/learners`,
   * `/pathways/$skill`, `/account/billing/$` (a final `$` matches the rest,
   * one segment or more). A trailing slash is ignored. */
  from: string;
  /** What the address was, in a few words (the test names). */
  about: string;
  /** Only an old address carrying this is the row's: the screen still at
   * `from` (if any) opens otherwise. */
  when?: (old: OldAddress) => boolean;
  /** The new address, built once; `undefined` when the address isn't old
   * for this person (the next row, or the screen, takes it). */
  to: (old: OldAddress) => Target | undefined | Promise<Target | undefined>;
};

/** The keys a map's address carried its layers and view in (layers: the
 * layer store; view: features/pathways/map-view.ts). */
export const MAP_VIEW_KEYS = ["topic", "filter", "area", "view"];
export const MAP_KEYS = ["open", "skill", "lesson", ...MAP_VIEW_KEYS];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The session, if any, without asking anyone to sign in: a row that is
 * old only for some accounts. */
export const sessionIfAny = (): Promise<AuthSession | null> =>
  queryClient.ensureQueryData(sessionOptions);

/** The screen at `path` (an old address's layer keys dropped from its
 * query), with `layers` for its store. */
export const withLayers = (
  path: string,
  { search }: OldAddress,
  layers: Layer[],
): Target => ({
  href: withoutLayerKeys(path, search),
  layers: layers.slice(0, MAX_LAYERS),
});

type Hops = typeof import("./legacy-alias-hops");
type HopName = {
  [K in keyof Hops]: Hops[K] extends (
    old: OldAddress,
  ) => Promise<Target | undefined>
    ? K
    : never;
}[keyof Hops];
/** A row whose address nothing in the app or on its public pages names any
 * more: what builds its new one loads when it is hit (legacy-alias-hops.ts). A
 * row that also matches a live address keeps its code here, so no screen
 * waits for it. */
const hop =
  (name: HopName): LegacyAlias["to"] =>
  async (old) =>
    (await import("./legacy-alias-hops"))[name](old);

/** The older pay addresses (features/pay/legacy.ts): a pay overlay, what
 * the address carried written into the pay store on the way. */
const toPay =
  (hop: import("../features/pay/legacy").LegacyHop) =>
  async (old: OldAddress) =>
    (await import("../features/pay/legacy")).legacyHop(hop, old);

/** An older Plans address: "Choose your plan" over the same screen
 * (features/pay/legacy.ts `plansHop`). */
const toPlans = async (old: OldAddress) =>
  (await import("../features/pay/legacy")).plansHop(old);

/**
 * The separate free trial is retired: one product, one way in. Links to
 * `/try` from ads and email still work: signed out, they sign up (and the
 * starter follows), keeping a funded program's context (the funding pages
 * link here); signed in, straight to their place or the starter.
 */
async function retiredTrial({ search }: OldAddress) {
  admit({ adults: true });
  const session = await sessionIfAny();
  if (!session) {
    // Its program, campaign and entry are the tab's (the root's
    // `keepInbound` read them); the trial is why this tab signs up.
    const carry = gateContinuation(search);
    if (!carry.return) keepSignUpIntent({ ...signUpIntent(), free: true });
    return withQuery("/sign-up", carry);
  }
  // A follow-up email's way back, now signed in: the follow-up is done.
  if (search.return === "free-practice")
    void requestFetch("/api/v1/parent-followup/complete", {
      signal: AbortSignal.timeout(10000),
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch((error: unknown) =>
      console.warn("The follow-up wasn’t marked done", error),
    );
  return toOwnPlace();
}

/** A parent's family lived at its class before it had an address of its
 * own: each old leaf opens the family's matching screen (app/family-redirect.ts).
 * Anyone else's class stays. */
async function familyAtClass(old: OldAddress) {
  const session = await sessionIfAny();
  if (!session) return undefined;
  const { toFamilyAddress } = await import("./family-redirect");
  return (
    (await toFamilyAddress(session, { location: old, params: old.params })) ??
    undefined
  );
}

/** A school-level page of a parent's own family org: the family's page. */
const familyAtOrg =
  (page: "roster" | "map" | "settings" | "today") =>
  async (old: OldAddress) => {
    const session = await sessionIfAny();
    if (!session) return undefined;
    const { toFamilyPage } = await import("./family-redirect");
    return (
      (await toFamilyPage(
        session,
        old.params.org!,
        page,
        old,
        old.params.class,
      )) ?? undefined
    );
  };

/** A family org's school-level pages and the family page each is now. */
const FAMILY_ORG_PAGES: [string, "roster" | "map" | "settings" | "today"][] = [
  ["", "today"],
  ["/standing", "map"],
  ["/standing/$class", "map"],
  ["/schools", "today"],
  ["/year", "today"],
  ["/year/$step", "today"],
  ["/integrations", "today"],
  ["/privacy", "today"],
  ["/activity", "today"],
  ["/classes", "today"],
  ["/students", "roster"],
  ["/staff", "roster"],
  ["/sign-in-help", "today"],
  ["/calendar", "settings"],
  ["/settings", "settings"],
  ["/license", "today"],
  ["/import", "today"],
  ["/import/$step", "today"],
];

/** The query a workbook day's link carried before its draft store. */
const WORKBOOK_KEYS = [
  "draft",
  "minutes",
  "paper",
  "number",
  "areas",
  "lean",
  "lesson",
] as const;

/** What a class's workbook stack chose in its query before its view store. */
const STACK_KEYS = [
  "date",
  "minutes",
  "paper",
  "set",
  "students",
  "skill",
] as const;

/** A school screen's view from an old query (features/school/view-store.ts):
 * written for the screen at the old address's path, which it opens without
 * the query. Nothing chosen (all malformed): the screen as it is. */
async function screenView(
  old: OldAddress,
  read: () => Promise<Record<string, string | number | undefined>>,
) {
  const path = old.pathname.replace(/\/+$/, "");
  const [view, { openView }, session] = await Promise.all([
    read(),
    import("../features/school/view-store"),
    sessionIfAny(),
  ]);
  openView(session?.accountId, path, view);
  return path;
}

/** The query keys practice's focus had before its paths. */
const FOCUS_KEYS = ["template", "skill", "strand"] as const;

/** `/family/<segment>` screens and rows that aren't a family's id. */
const FAMILY_SCREENS = new Set([
  "approve",
  "approvals",
  "learners",
  "privacy",
  "security",
  "access",
]);

/** An older family leaf that is part of Settings now, its sheet (`sheet`)
 * opened from history state. */
const familySettings =
  (sheet?: string) =>
  async ({ params }: OldAddress): Promise<Target> => {
    const { sheetState } = await import("../nav/sheet");
    return {
      to: `/family/${params.family}/settings`,
      ...(sheet ? { state: sheetState(sheet) } : {}),
    };
  };

/**
 * A family's workbooks: for one child, that child's page at their
 * workbooks; for several, the print for them all, which is this address
 * (an older `?several=1` or `?kids=` leaves the query: the print's own
 * identity stays, `kids` as the people they are in the family's class).
 */
async function familyWorkbooks(old: OldAddress): Promise<Target | undefined> {
  const id = old.params.family!;
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const [{ familyOptions }, { peopleOf, workbookPrintSearch }, { ownClassOf }] =
    await Promise.all([
      import("../features/family/api"),
      import("../features/family/redirects"),
      import("../features/spaces/resolve"),
    ]);
  const data = await queryClient.ensureQueryData(familyOptions(session, id));
  const [first, second] = data.children;
  if (!first) return { to: `/family/${id}` };
  if (!second)
    return { to: `/family/${id}/kids/${first.id}`, hash: "child-workbooks" };
  if (old.search.several === undefined && old.search.kids === undefined)
    return undefined;
  const own = ownClassOf(null, id, data);
  return {
    to: `/family/${id}/workbooks`,
    search: workbookPrintSearch(
      old.search,
      own ? peopleOf(data.children, own.id) : new Map(),
    ),
  };
}

/** A class code as its address says it (schools/contracts.ts
 * `formatJoinCode`): `abc-def` or `ABCDEF` reads `ABC-DEF`. */
const JOIN_CODE = /^[A-Z0-9]{3}-[A-Z0-9]{3}$/;
const plainCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** A printed workbook page's QR code (src/schools/classroom-workbooks.ts):
 * its marking screen, on its workbook and student, set in the school view
 * store (features/school/view-store.ts). */
async function toMarking(old: OldAddress) {
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const { openView } = await import("../features/school/view-store");
  const set = Number(old.search.set);
  const student = old.search.student;
  openView(session.accountId, old.pathname, {
    set: Number.isInteger(set) && set > 0 ? set : undefined,
    student: typeof student === "string" ? student : undefined,
  });
  return old.pathname;
}

/** An inventory's view keys, from before its view store. */
export const INVENTORY_KEYS = ["topic", "collection", "area"] as const;

/** Every old address, each one hop to where it opens now. */
export const LEGACY_ALIASES: readonly LegacyAlias[] = [
  // A consent email's link (its proof taken from the fragment at boot,
  // consent-entry.ts), wherever it landed: once this account may claim it,
  // the consent screen takes it. Signed out, the address stays.
  ...["/", "/$"].map((from) => ({
    from,
    about: "a consent email's link",
    when: ({ pathname }: OldAddress) =>
      !nativeRuntime &&
      hasInitialConsentChallenge() &&
      pathname.replace(/\/+$/, "") !== "/consent",
    to: async () => {
      const session = await sessionIfAny();
      return session && claimInitialConsentChallenge(session.accountId)
        ? "/consent"
        : undefined;
    },
  })),
  // `/` from before the sign-in screens had addresses, in older mail.
  {
    from: "/",
    about: "sign-in or sign-up, by its query",
    when: (old) => "sign-in" in old.search,
    to: ({ search }) =>
      withQuery(search["sign-in"] === "create" ? "/sign-up" : "/sign-in", {
        return: search.return,
        error: search.error,
      }),
  },
  {
    from: "/",
    about: "a password reset, by its query",
    when: (old) => "reset-password" in old.search,
    to: ({ search }) =>
      withQuery("/reset-password", {
        token: search.token,
        error: search.error,
      }),
  },
  // The component gallery's documents and view, from when its address held
  // them: the frame is a path, the width and theme this viewer's own.
  {
    from: "/design",
    about: "the gallery's frame, width or theme, by its query",
    when: ({ search }) =>
      ["frame", "specimen", "width", "theme"].some((key) => key in search),
    to: hop("toDesign"),
  },
  // The plan's address from when it held the chosen interval.
  {
    from: "/start/plan",
    about: "the plan, with its interval in the query",
    when: ({ search }) => "interval" in search,
    to: async ({ search }) => {
      if (search.interval === "year" || search.interval === "month")
        (await import("../lib/pending-trial")).rememberPlanChoice(
          search.interval,
        );
      return "/start/plan";
    },
  },
  { from: "/try", about: "the retired free trial", to: retiredTrial },
  { from: "/try/$", about: "the retired free trial's steps", to: retiredTrial },

  // The account's and privacy's older addresses (IA v2 §2.3).
  {
    from: "/account/privacy/$panel",
    about: "a privacy panel",
    to: hop("toPrivacy"),
  },
  {
    from: "/family/privacy",
    about: "a family's privacy",
    to: hop("toPrivacy"),
  },
  {
    from: "/family/privacy/$panel",
    about: "a family's privacy panel",
    to: hop("toPrivacy"),
  },
  ...[
    "/account/security/delete",
    "/family/security/delete",
    "/account/billing/$",
    "/family/security",
    "/family/access",
    "/family/access/$",
  ].map((from) => ({ from, about: "an account page", to: hop("toAccount") })),

  // Paying, from before it was an overlay (features/pay/legacy.ts).
  {
    from: "/continue/$learnerId",
    about: "Continue with AMP",
    to: toPay("continue"),
  },
  {
    from: "/pay/$learnerId",
    about: "a learner's pay screen",
    to: toPay("continue"),
  },
  { from: "/purchase", about: "the purchase page", to: toPay("choose") },
  { from: "/purchase/annual", about: "the card plan", to: toPay("card") },
  { from: "/purchase/choose", about: "choosing a plan", to: toPay("choose") },
  { from: "/purchase/funded", about: "paying with funds", to: toPay("funds") },
  ...Object.values(fundedPrograms).map((program) => ({
    from: program.path,
    about: `${program.id}'s entry`,
    to: toPay("program"),
  })),
  // Plans, before "Choose your plan" took its place (features/pay).
  { from: "/family/$family/plans", about: "Plans over Today", to: toPlans },
  {
    from: "/family/$family/kids/$learner/plans",
    about: "Plans over a child's page",
    to: toPlans,
  },
  {
    from: "/family/$family/settings/plans",
    about: "Plans over Settings",
    to: toPlans,
  },
  { from: "/account/plans", about: "Plans over the account", to: toPlans },

  // Lessons and skills, from before layers.
  {
    from: "/lessons",
    about: "the lessons library",
    to: hop("lessonsLibrary"),
  },
  {
    from: "/lessons/$lesson",
    about: "a lesson AMP no longer has",
    // A lesson the catalog has opens in its reader. The catalog is the
    // reader's own (one download, in the Query cache); when it can't be
    // read, the reader says so with its Try again.
    to: async ({ params }) => {
      const { learningCatalogOptions } = await import("../learning-transport");
      const catalog = (await queryClient
        .ensureQueryData(learningCatalogOptions)
        .catch((error: unknown) => {
          console.warn("AMP couldn’t check a lesson’s address", error);
          return null;
        })) as { lessons?: { id: string }[] } | null;
      if (!catalog?.lessons?.length) return undefined;
      if (catalog.lessons.some((lesson) => lesson.id === params.lesson))
        return undefined;
      return (await import("./legacy-alias-hops")).pathwaysTarget({});
    },
  },
  {
    from: "/pathways",
    about: "a lesson page's See it on the map: the skill it handed this tab",
    // The lesson page hands the skill over in this tab's storage, never in
    // an address (nav/map-arrival.ts): one hop in place, the same address,
    // opens it as the map's sheet before the map's first frame.
    when: () => mapArrivalPending(),
    to: async ({ pathname, searchStr }) => {
      const state = (await import("../nav/map-arrival")).arrivalState(pathname);
      return state ? { href: `${pathname}${searchStr}`, state } : undefined;
    },
  },
  {
    from: "/pathways",
    about: "a skill, lesson, shared stack or the map's view in the query",
    when: ({ search }) => MAP_KEYS.some((key) => search[key] !== undefined),
    to: hop("mapInQuery"),
  },
  {
    from: "/family/$family/kids/$learner/pathways",
    about: "a child's map with its layers or view in the query",
    when: ({ search }) => MAP_KEYS.some((key) => search[key] !== undefined),
    to: hop("childMapInQuery"),
  },
  {
    from: "/pathways/$skill",
    about:
      "a skill's address where the app is the document: the map with the skill open",
    // The skill's own address is its lesson page, a library document the
    // server answers with (docker/nginx.conf); the app never draws it, and
    // nothing in the app moves to it but a plain link. The app meets it only
    // where no library is served (the development server, the native app)
    // and in a tab's history from before: there it is the map with that
    // skill's sheet, its query's layers and view kept.
    to: hop("skillInApp"),
  },

  // A film opened as help for a problem, from before that had its path
  // (`?problem=`); its `?from=` went with it (closing goes back).
  {
    from: "/lessons/$templateId/watch",
    about: "a film's problem and return in the query",
    when: ({ search }) => "problem" in search || "from" in search,
    to: ({ params, search }) => {
      const film = `/lessons/${encodeURIComponent(params.templateId!)}/watch`;
      const raw = search.problem;
      const problem =
        (typeof raw === "string" || typeof raw === "number") &&
        String(raw).length <= 160
          ? String(raw)
          : undefined;
      return problem ? `${film}/${encodeURIComponent(problem)}` : film;
    },
  },

  // Practice held to a problem type, skill or area by its query, from before
  // each focus had its path (features/spaces/identity.ts practicePath).
  {
    from: "/practice/$learnerId",
    about: "a practice focus in the query",
    when: ({ search }) =>
      FOCUS_KEYS.some((key) => typeof search[key] === "string"),
    to: olderLearningHref,
  },
  // An inventory's view from before its view store (`?topic=`,
  // `?collection=`, `?area=`): into the store for the screen it lands on
  // (features/inventory/inventory-view.ts), which an older `?learner=` may
  // move to a child's address in the same hop.
  ...["/inventory", "/family/$family/kids/$learner/inventory"].map((from) => ({
    from,
    about: "an inventory's view in the query",
    when: ({ search }: OldAddress) =>
      INVENTORY_KEYS.some((key) => key in search),
    to: hop("inventoryTarget"),
  })),
  // Learning screens from before the address named whose they are: bare
  // `/practice` (nobody), an older `?learner=`, and `?profile=&from=`
  // (practicing as a profile, now the current learner, its return kept in
  // features/profiles/mode-return.ts). A parent with no practice of their
  // own goes from a shared screen that names nobody to their child's.
  // (`/lessons` is the lessons library's row above, `/pathways/<skill>` a
  // skill's.)
  ...LEARNING_PATHS.filter((path) => path !== "/lessons").map((path) => ({
    from: path,
    about: `${path}, naming nobody or by an older query`,
    to: olderLearningHref,
  })),
  {
    from: "/practice/$",
    about: "practice's screens, by an older query",
    when: ({ search }: OldAddress) =>
      "learner" in search || "profile" in search,
    to: olderLearningHref,
  },

  // A workbook day's link from before its draft store carried the draft in
  // its query (`?draft=`, `?minutes=`, …): the day's own address.
  {
    from: "/learners/$learnerId/workbooks/$date",
    about: "a workbook day's old query",
    when: ({ search }) => WORKBOOK_KEYS.some((key) => key in search),
    to: ({ pathname }) => pathname.replace(/\/+$/, ""),
  },

  // A school's older addresses. A parent's own family, at its class or its
  // org, first: everyone else's stays, or takes the rows below.
  {
    from: "/school/$org/classes/$class",
    about: "a parent's family at its class",
    when: ({ params }) => UUID.test(params.org!),
    to: familyAtClass,
  },
  {
    from: "/school/$org/classes/$class/$",
    about: "a parent's family at a class page",
    when: ({ params }) => UUID.test(params.org!),
    to: familyAtClass,
  },
  ...FAMILY_ORG_PAGES.map(([page, family]) => ({
    from: `/school/$org${page}`,
    about: `a parent's family at its org${page || "'s home"}`,
    when: ({ params }: OldAddress) => UUID.test(params.org!),
    to: familyAtOrg(family),
  })),
  {
    from: "/school/$org/classes/$class",
    about: "a class's own address",
    to: ({ params }) => `/school/${params.org}/classes/${params.class}/today`,
  },
  {
    from: "/school/$org/classes/$class/today",
    about: "today's lesson in the query",
    when: ({ search }) => search.lesson !== undefined,
    to: (old) =>
      withLayers(
        old.pathname.replace(/\/+$/, ""),
        old,
        typeof old.search.lesson === "string"
          ? pushed(legacyLayers(old.search), {
              kind: "lesson",
              id: old.search.lesson,
            })
          : legacyLayers(old.search),
      ),
  },
  {
    from: "/school/$org/classes/$class/map/$student",
    about: "a student on the class map",
    to: (old) =>
      withLayers(
        `/school/${old.params.org}/classes/${old.params.class}/map`,
        old,
        [{ kind: "student", id: old.params.student! }],
      ),
  },
  {
    from: "/school/$org/classes/$class/map/$student/work/$work",
    about: "a student's answer on the class map",
    to: (old) =>
      withLayers(
        `/school/${old.params.org}/classes/${old.params.class}/map`,
        old,
        [
          { kind: "student", id: old.params.student! },
          work(old.params.student!, old.params.work!),
        ],
      ),
  },
  // A school-level student page, and one of their answers on it, from
  // before layers: a student layer over the school's Students (a family's
  // child: their own page).
  ...(
    [
      "/school/$org/students/$student",
      "/school/$org/students/$student/work/$work",
    ] as const
  ).map((from) => ({
    from,
    about: from.endsWith("$work")
      ? "a student's answer in a school"
      : "a student in a school",
    to: hop("schoolStudent"),
  })),
  // An older setup address (`/school/new?org=…&step=…`): the step's own
  // address. Signed out without a school named: the schools page.
  {
    from: "/school/new",
    about: "guided setup, from before each step had its address",
    to: hop("guidedSetup"),
  },
  // A district's adoption links from before the district had its path
  // (`?district=<id>`, `&manage=1`). A school's approval in the fragment is
  // kept for this tab first (adoption-session.ts), never carried on.
  {
    from: "/school/adopt",
    about: "a district's adoption link in the query",
    when: ({ search }) => UUID.test(String(search.district ?? "")),
    to: async ({ search }) => {
      const { prepareSchoolAdoption } =
        await import("../features/school/adoption-session");
      prepareSchoolAdoption();
      const manage = search.manage === 1 || search.manage === "1";
      return `/school/adopt/${String(search.district)}${manage ? "/manage" : ""}`;
    },
  },
  // One student's sign-in card, from before it had its path (`?student=`).
  {
    from: "/school/$org/classes/$class/cards",
    about: "a student's card in the query",
    when: ({ search }) => UUID.test(String(search.student ?? "")),
    to: ({ params, search }) =>
      `/school/${params.org}/classes/${params.class}/cards/${String(search.student)}`,
  },
  // A class's workbook screens and a student's standings, from before their
  // view had its store (features/school/view-store.ts): what the query
  // chose is that screen's view, and the address names the screen. (A
  // printed workbook page's QR code, `?set=&student=`, is the last row.)
  {
    from: "/school/$org/classes/$class/workbooks",
    about: "the workbook stack's view in the query",
    when: ({ search }) => STACK_KEYS.some((key) => key in search),
    to: (old) =>
      screenView(old, async () => {
        const { stackSearchSchema } =
          await import("../features/school/classroom/search");
        return stackSearchSchema.parse(old.search);
      }),
  },
  {
    from: "/standings",
    about: "a class's standings in the query",
    when: ({ search }) => "class" in search,
    to: (old) =>
      screenView(old, async () => {
        const { standingsSearchSchema } =
          await import("../features/school/classroom/search");
        return standingsSearchSchema.parse(old.search);
      }),
  },
  {
    from: "/school/$org/experience",
    about: "the student experience, from before Settings",
    to: async (old) => {
      const settings = `/school/${old.params.org}/settings`;
      // A family's or a tutor's org keeps its settings in its class: there
      // in this one hop (the guard's own answer), never via the org's.
      const { familyEquivalent } = await import("./school-guards");
      await familyEquivalent("settings")({
        location: { ...old, pathname: settings },
        params: { org: old.params.org },
      });
      return { to: settings, hash: "student-experience" };
    },
  },
  {
    from: "/school/$org/schools",
    about: "a district's schools, a list its Overview holds",
    to: async (old) => {
      const school = `/school/${old.params.org}`;
      // Where the school opens for this person (its overview, or a
      // teacher's class): there in this one hop, by the guard's own answer.
      const { orgIndex } = await import("./school-guards");
      await orgIndex({
        location: { ...old, pathname: school },
        params: { org: old.params.org },
      });
      return school;
    },
  },

  // A family's older addresses.
  {
    from: "/family/learners",
    about: "the account's learners",
    to: hop("learners"),
  },
  {
    from: "/family/learners/new",
    about: "adding a learner",
    to: hop("addLearner"),
  },
  { from: "/family/$family/people", about: "People", to: familySettings() },
  {
    from: "/family/$family/cards",
    about: "sign-in cards",
    to: familySettings("devices"),
  },
  { from: "/family/$family/map", about: "the map", to: hop("familyMap") },
  {
    from: "/family/$family/workbooks",
    about: "workbooks",
    to: familyWorkbooks,
  },
  {
    from: "/family/$family/time",
    about: "practice time",
    to: hop("familyTime"),
  },
  {
    from: "/family/$family/reports",
    about: "report cards",
    to: hop("familyReports"),
  },
  // A family's address with what isn't a family's id (the account's own
  // `/family/<section>` addresses are their rows above, and `/family/approve`
  // and `/family/approvals/<id>` are screens): the account's family.
  ...["/family/$family", "/family/$family/$"].map((from) => ({
    from,
    about: "not a family's id",
    when: ({ params }: OldAddress) =>
      !isFamilyId(params.family!) && !FAMILY_SCREENS.has(params.family!),
    to: () => "/family",
  })),
  // One of the family's own children opened as a roster layer.
  ...["/family/$family", "/family/$family/$"].map((from) => ({
    from,
    about: "a child's roster layer",
    when: ({ params, search }: OldAddress) => {
      const open = search[OPEN_KEY];
      return (
        isFamilyId(params.family!) &&
        typeof open === "string" &&
        open.includes("student:")
      );
    },
    to: hop("familyChildLayer"),
  })),
  // An older address that opened a sheet with a key (`?devices=1`,
  // `?add=1`): the same screen, the sheet from history state.
  ...["/family/$family", "/family/$family/$"].map((from) => ({
    from,
    about: "a sheet in the query",
    when: ({ params }: OldAddress) => isFamilyId(params.family!),
    to: async (old: OldAddress): Promise<Target | undefined> => {
      const { sheetHop } = await import("../features/family/redirects");
      const hop = sheetHop(old.pathname.replace(/\/+$/, ""), old.search);
      return hop ? { to: hop.href, state: hop.state } : undefined;
    },
  })),
  // A class code typed or shared in another form; a school sign-in that
  // stopped comes back with its reason (`?sso=`), which the class shows.
  {
    from: "/join/$code",
    about: "a class code in another form",
    when: ({ params }) =>
      !JOIN_CODE.test(params.code!) && plainCode(params.code!).length === 6,
    to: ({ params, search }) => {
      const plain = plainCode(params.code!);
      return withQuery(`/join/${plain.slice(0, 3)}-${plain.slice(3)}`, {
        sso: search.sso,
      });
    },
  },
  {
    from: "/school/$org/classes/$class/workbooks/$date",
    about: "a printed page's QR code",
    when: ({ search }) => "set" in search || "student" in search,
    to: toMarking,
  },
  {
    // Progress's view in its query (`?filter=&page=&strand=&skill=`): the
    // area or skill is its address now, and which skills and the page are
    // the learner's view, kept in its store (app/progress-view.ts).
    from: "/progress",
    about: "Progress's view in its query",
    when: ({ search }) =>
      ["filter", "page", "strand", "skill"].some((key) => key in search),
    to: hop("progressView"),
  },
];

type At = {
  pathname: string;
  search: unknown;
  searchStr: string;
  hash?: string;
};

/** A row's params when `pathname` is its address, else null. */
export function matchPattern(
  pattern: string,
  pathname: string,
): Record<string, string> | null {
  const want = pattern.split("/").filter(Boolean);
  const have = pathname.split("/").filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const part = want[i]!;
    if (part === "$" && i === want.length - 1) {
      if (have.length <= i) return null;
      params._splat = have.slice(i).map(decode).join("/");
      return params;
    }
    const segment = have[i];
    if (segment === undefined) return null;
    if (part.startsWith("$")) params[part.slice(1)] = decode(segment);
    else if (part !== segment) return null;
  }
  return have.length === want.length ? params : null;
}

function decode(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch (error) {
    console.warn("An old address held a malformed segment", segment, error);
    return segment;
  }
}

/** Every row an address matches, in table order, with the old address as
 * each reads it. */
export function findAliases(
  at: At,
  table: readonly LegacyAlias[] = LEGACY_ALIASES,
): { alias: LegacyAlias; old: OldAddress }[] {
  const found: { alias: LegacyAlias; old: OldAddress }[] = [];
  for (const alias of table) {
    const params = matchPattern(alias.from, at.pathname);
    if (!params) continue;
    const old: OldAddress = {
      pathname: at.pathname,
      params,
      search: (at.search ?? {}) as Record<string, unknown>,
      searchStr: at.searchStr,
      hash: at.hash ?? "",
    };
    if (alias.when && !alias.when(old)) continue;
    found.push({ alias, old });
  }
  return found;
}

/** Where an old address opens now and the row that says so, or null when
 * it is no old address (for this person). */
export async function aliasTarget(
  at: At,
  table: readonly LegacyAlias[] = LEGACY_ALIASES,
): Promise<{ target: Target; alias: LegacyAlias } | null> {
  for (const { alias, old } of findAliases(at, table)) {
    const target = await alias.to(old);
    if (target !== undefined) return { target, alias };
  }
  return null;
}

/**
 * The one generic hop (app/router.tsx, the root's `beforeLoad`): an old
 * address goes to its new one, replacing it in history. Nothing else.
 */
export async function followAlias(
  at: At,
  table: readonly LegacyAlias[] = LEGACY_ALIASES,
) {
  const found = await aliasTarget(at, table);
  if (!found) return;
  const { target } = found;
  if (typeof target === "string") {
    if (target !== `${at.pathname}${at.searchStr}`)
      throw redirect({ href: target, replace: true });
    return;
  }
  const { layers, ...address } = target;
  if (layers?.length) {
    const path = ("href" in address ? address.href : address.to).split(
      /[?#]/,
    )[0]!;
    const session = await sessionIfAny().catch((error: unknown) => {
      console.warn("Layers from an older link go to the guest's map", error);
      return null;
    });
    seedLayers(layerScope(path, session?.accountId), layers);
  }
  throw redirect({ ...address, replace: true } as never);
}
