import { currentLearner } from "../learner-store";
import { meOptions, queryClient } from "../lib/query";
import { MAX_LAYERS, OPEN_KEY, work } from "../nav/entities";
import { layerScope, pushed, type Layer } from "../nav/layer-store";
import { withoutLayerKeys } from "../nav/legacy-layers";
import { legacyLayers } from "../nav/links";
import { onOwnMap, skillOnMap } from "../nav/map-sheet";
import { olderLearningHref } from "../features/profiles/practice-mode";
import { requireSignedIn } from "./sign-in-gate";
import {
  INVENTORY_KEYS,
  MAP_KEYS,
  MAP_VIEW_KEYS,
  sessionIfAny,
  withLayers,
  type OldAddress,
  type Target,
} from "./legacy-aliases";

/*
 * Where some old addresses open now (app/legacy-aliases.ts has the table, one
 * row each). Nobody's first screen needs this, so it loads when such a row is
 * hit.
 */

/**
 * Pathways with layers in its query: a skill (`?skill=<skill>`), a lesson
 * (`?lesson=`) and an old shared stack (`?open=`), and a skill's address
 * for a parent whose map is their child's. Each lands on the map whose
 * learner the address names (a parent's goes to their child's address,
 * olderLearningHref): the skill under any layers the address held, then a
 * lesson it names over them. Your own map opens its newest skill as the
 * entry's sheet (nav/map-sheet.ts) and keeps that skill, with what is over
 * it, in its store; a child's map keeps the whole stack in its store.
 */
export async function pathwaysTarget(
  search: Record<string, unknown>,
  skill?: string,
  screen = "/pathways",
): Promise<Target> {
  const named =
    skill ?? (typeof search.skill === "string" ? search.skill : undefined);
  let stack: Layer[] = legacyLayers(search);
  if (named) stack = [{ kind: "skill", id: named }, ...stack];
  if (typeof search.lesson === "string")
    stack = pushed(stack, { kind: "lesson", id: search.lesson });
  // The map's view (its search, grade and area) leaves the address too,
  // for the map's own view store (features/pathways/map-view.ts).
  const map = withoutLayerKeys(screen, search, MAP_KEYS);
  const [path, query = ""] = map.split("?");
  let href =
    (await olderLearningHref({
      pathname: path!,
      searchStr: query ? `?${query}` : "",
    })) ?? map;
  if (MAP_VIEW_KEYS.some((key) => key in search))
    await (
      await import("../features/pathways/legacy-addresses")
    ).carryMapView(href, search);
  const [landed] = href.split("?");
  const top = stack.map((layer) => layer.kind).lastIndexOf("skill");
  if (onOwnMap(landed!) && top >= 0) {
    // The store keeps the skill at the foot of what is over it.
    const skill = stack[top]!.id;
    return {
      href,
      state: skillOnMap(skill).state,
      layers: stack.slice(top).slice(0, MAX_LAYERS),
    };
  }
  return { href, layers: stack.slice(0, MAX_LAYERS) };
}

/** An older gallery address: its width and theme kept as this viewer's
 * (features/design/view.ts), then its document's own path, its section kept. */
export async function toDesign(old: OldAddress) {
  const [{ useDesignView }, { designWidths }] = await Promise.all([
    import("../features/design/view"),
    import("../features/design/search"),
  ]);
  const { frame, specimen, width, theme } = old.search;
  const widthOf = Number(width);
  useDesignView.getState().set({
    ...(width === "fill"
      ? { width: "fill" as const }
      : designWidths.includes(widthOf as (typeof designWidths)[number])
        ? { width: widthOf as (typeof designWidths)[number] }
        : {}),
    ...(theme === "light" || theme === "dark" ? { theme } : {}),
  });
  const section = old.hash ? `#${old.hash}` : "";
  if (frame === "canvas") return `/design/canvas${section}`;
  if (
    frame === "specimen" &&
    typeof specimen === "string" &&
    /^[a-z0-9-]{1,60}$/.test(specimen)
  )
    return `/design/specimen/${specimen}`;
  return `/design${section}`;
}

/** Privacy's older addresses (IA v2 §2.3): the Privacy overlay over the
 * account's settings hub, the panel the last part named open
 * (features/account/panels.ts). `/account/privacy` itself is the overlay
 * over `/account` (app/account-overlays.tsx). */
export async function toPrivacy(old: OldAddress) {
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const [{ privacyPanel, setPanel }, { loadSettingsHub }] = await Promise.all([
    import("../features/account/panels"),
    import("../features/spaces/settings-hub"),
  ]);
  const panel = privacyPanel(old.params.panel);
  if (panel) setPanel(session.accountId, "privacy", panel);
  return loadSettingsHub(session, "privacy");
}

/** The account's older addresses (features/account/legacy.ts): an overlay
 * over the account's settings hub, a panel written on the way. */
export async function toAccount(old: OldAddress) {
  const session = await requireSignedIn(old);
  const [{ accountHop }, { setPanel }, { loadSettingsHub }] = await Promise.all(
    [
      import("../features/account/legacy"),
      import("../features/account/panels"),
      import("../features/spaces/settings-hub"),
    ],
  );
  const hop = accountHop(
    old.pathname,
    await loadSettingsHub(session),
    old.search,
  );
  if (hop?.panel) setPanel(session.accountId, hop.panel.overlay, hop.panel.id);
  return hop?.href ?? "/account";
}

/** The account's learners, from before families had a place: the family's
 * Settings (its children), with a sheet open (`sheet`). */
export const familyLearners = (sheet?: string) => async (old: OldAddress) => {
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const [
    { familyPlacesOptions },
    { familyPath, landingFamily },
    { sheetState },
  ] = await Promise.all([
    import("../features/family/api"),
    import("../features/family/redirects"),
    import("../nav/sheet"),
  ]);
  const places = await queryClient.fetchQuery(familyPlacesOptions(session));
  const family = landingFamily(places);
  return family
    ? {
        to: familyPath(family, "settings"),
        ...(sheet ? { state: sheetState(sheet) } : {}),
      }
    : // No family of their own yet: the starter makes one, in this one hop
      // (as `/family` itself would send them, app/family-routes.tsx).
      places.families.some((entry) => entry.role !== "co-teacher")
      ? "/family"
      : "/start/parent";
};

/**
 * The family's old record pages (Progress, practice time, report cards,
 * workbooks), now parts of each child's page and of Today: for a one-child
 * family, that child's page at the part (`anchor`); for several, or with no
 * part (Progress), Today, where each child's card opens their page.
 * Progress's linked curriculum layers go with it.
 */
export const familyRecord =
  (anchor: string | null) =>
  async (old: OldAddress): Promise<Target> => {
    const id = old.params.family!;
    let only: string | null = null;
    if (anchor) {
      const session = await requireSignedIn(old, {
        web: true,
        adults: true,
        back: "here",
      });
      const { familyOptions } = await import("../features/family/api");
      const data = await queryClient.ensureQueryData(
        familyOptions(session, id),
      );
      only = data.children.length === 1 ? data.children[0]!.id : null;
    }
    return only
      ? { to: `/family/${id}/kids/${only}`, hash: anchor! }
      : {
          to: `/family/${id}`,
          search: old.search,
          ...(old.hash ? { hash: old.hash } : {}),
        };
  };

/** A family address that opened one of its own children by their roster
 * person (`?open=student:<person>`, a link from before each child had a
 * page): that child's page, their answers over it. Another family's child
 * (a tutoring group's) stays a layer. */
export async function familyChildLayer(
  old: OldAddress,
): Promise<Target | undefined> {
  const id = old.params.family!;
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const [{ familyOptions }, { familyOrgTarget, peopleOf }, { ownClassOf }] =
    await Promise.all([
      import("../features/family/api"),
      import("../features/family/redirects"),
      import("../features/spaces/resolve"),
    ]);
  const data = await queryClient.ensureQueryData(familyOptions(session, id));
  // The class the family hosts, else the one this parent teaches in (/me).
  const own =
    ownClassOf(null, id, data) ??
    (await queryClient
      .ensureQueryData(meOptions(session))
      .then((me) => ownClassOf(me.signedIn ? me : null, id, data)));
  if (!own) return undefined;
  const target = familyOrgTarget({
    family: id,
    page: "today",
    search: {
      [OPEN_KEY]: old.search[OPEN_KEY],
      ...(typeof old.search.skill === "string"
        ? { skill: old.search.skill }
        : {}),
    },
    people: peopleOf(data.children, own.id),
  });
  return target.href.includes("/kids/") ? target.href : undefined;
}

/** An older inventory link: its view seeded for the screen it lands on
 * (the account's scope, as nav/layer-store.ts keys a screen), the address
 * without it. */
export async function inventoryTarget(old: OldAddress): Promise<string> {
  const rest = new URLSearchParams(old.searchStr);
  const view: Record<string, string> = {};
  for (const key of INVENTORY_KEYS) {
    const value = rest.get(key);
    if (value) view[key] = value;
    rest.delete(key);
  }
  const clean = `${old.pathname}${rest.size ? `?${rest}` : ""}`;
  const href =
    (await olderLearningHref({
      pathname: old.pathname,
      searchStr: rest.size ? `?${rest}` : "",
    })) ?? clean;
  const session = await sessionIfAny();
  const { useInventoryViewStore } =
    await import("../features/inventory/inventory-view");
  useInventoryViewStore
    .getState()
    .set(layerScope(href.split(/[?#]/)[0]!, session?.accountId), view);
  return href;
}

/** The lessons library: a lesson it named, its search and area, on the map. */
export async function lessonsLibrary({
  searchStr,
}: OldAddress): Promise<Target> {
  const params = new URLSearchParams(searchStr);
  const query = params.get("q")?.trim();
  // `?topic=` named a problem type's short lesson: Pathways opens it.
  const lesson = params.get("topic")?.trim();
  // Its search and area go into the map's view
  // (features/pathways/map-view.ts; an area the map doesn't have is
  // dropped there).
  const strand = params.get("strand")?.trim();
  const search = {
    ...(query ? { topic: query } : {}),
    ...(strand ? { area: strand } : {}),
  };
  return pathwaysTarget(lesson ? { ...search, lesson } : search);
}

/** A student, or one of their answers, over the school's Students. */
export async function schoolStudent(old: OldAddress): Promise<Target> {
  const { org, student, work: attempt } = old.params as Record<string, string>;
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const { toFamilyChild } = await import("./family-redirect");
  const family = await toFamilyChild(
    session,
    org!,
    student!,
    attempt ?? null,
    old,
  );
  if (family) return family;
  return withLayers(`/school/${org}/students`, old, [
    { kind: "student", id: student! },
    ...(attempt ? [work(student!, attempt)] : []),
  ]);
}

/** Guided setup: the step's own address. */
export async function guidedSetup(old: OldAddress): Promise<Target> {
  const org = typeof old.search.org === "string" ? old.search.org : null;
  if (!org && !(await sessionIfAny())) return "/schools";
  const session = await requireSignedIn(old, {
    web: true,
    adults: true,
    back: "here",
  });
  const [{ orgsOptions }, { setupPath, setupSteps }] = await Promise.all([
    import("../features/school/core-api"),
    import("../features/school/paths"),
  ]);
  const orgId =
    org ??
    (await queryClient.fetchQuery(orgsOptions(session))).find(
      (entry) => entry.setupPending && entry.roles.includes("admin"),
    )?.id;
  // Signed in with nothing to set up: the school first run.
  if (!orgId) return "/start/school";
  const step = setupSteps.find((entry) => entry === old.search.step);
  return `/${setupPath(orgId, step)}`;
}

/** Progress's view: into its store, the area or skill in the path. */
export async function progressView({ search }: OldAddress): Promise<Target> {
  const text = (key: string) =>
    typeof search[key] === "string" || typeof search[key] === "number"
      ? String(search[key])
      : "";
  const view = await import("./progress-view");
  const session = await sessionIfAny();
  const me = session
    ? await queryClient.ensureQueryData(meOptions(session))
    : null;
  // Whose Progress `/progress` shows: the adult's own, else the
  // account's current child, else its first (LegacyApp).
  const learner =
    me?.signedIn && session
      ? (me.adultPractice?.learner?.id ??
        currentLearner(session.accountId) ??
        me.learners[0]?.id)
      : undefined;
  const filter = text("filter");
  if (session && learner)
    view.useProgressViews
      .getState()
      .set(view.progressKey(session.accountId, learner), {
        filter:
          filter === "review" || filter === "explore" ? filter : "practiced",
        page: Math.max(0, Number(text("page")) || 0),
        strand: text("strand"),
        skillId: null,
      });
  return view.progressPath({
    strand: text("strand"),
    skillId: text("skill") || null,
  });
}

/** The rows' names for the builders above with what each row chose. */
export const mapInQuery = ({ search }: OldAddress) => pathwaysTarget(search);
export const childMapInQuery = (old: OldAddress) =>
  pathwaysTarget(old.search, undefined, old.pathname);
export const skillInApp = ({ search, params }: OldAddress) =>
  pathwaysTarget(search, params.skill);
export const learners = familyLearners();
export const addLearner = familyLearners("add-children");
export const familyMap = familyRecord(null);
export const familyTime = familyRecord("child-time");
export const familyReports = familyRecord("child-reports");
