import { createRoute, type AnyRoute } from "@tanstack/react-router";
import { lazyRouteComponent } from "../lib/lazy-route-component";
import type { AuthSession } from "../auth";
import { orgOptions, preload } from "../features/school/core-api";

/* A screen's own reads come from the school's API chunks, loaded with the
   screen: the route table, in the app's entry, carries only the shell's
   (core-api.ts; scripts/check-bundle-budget.ts). */
const api = () => import("../features/school/api");
const orgApi = () => import("../features/school/org/org-api");
const standingApi = () => import("../features/school/standing/standing-api");

/** A guard or loader, from school-guards.ts: loaded when a school address
 * opens, so the route table in the app's entry carries none of it. */
const guards = () => import("./school-guards");
type Guards = Awaited<ReturnType<typeof guards>>;
const guard =
  <K extends Exclude<keyof Guards, "familyEquivalent" | "frameData">>(
    name: K,
  ) =>
  (context: unknown) =>
    guards().then((m) =>
      (m[name] as (context: never) => unknown)(context as never),
    );
const familyEquivalent =
  (leaf: "roster" | "map" | "settings" | "today") => (context: unknown) =>
    guards().then((m) => m.familyEquivalent(leaf)(context as never));

/** Staff screens: signed in, on the web, and not a student's device. */
export const staffScreen = (context: {
  location: { pathname: string; searchStr: string };
}) => guards().then((m) => m.staffScreen(context));
/** The frame's data, loaded with the screen so its navigation is whole. */
export const frameData = (session: AuthSession, orgId: string) =>
  guards().then((m) => m.frameData(session, orgId));

export function schoolRoutes(root: AnyRoute) {
  const screen = (
    module: () => Promise<Record<string, never> | object>,
    name: string,
  ) => lazyRouteComponent(module as never, name as never);
  const orgScreen = (
    path: string,
    component: ReturnType<typeof screen>,
    load?: (session: AuthSession, orgId: string) => unknown[],
    /** A family org's own page in place of this school-level one. */
    family: "roster" | "map" | "settings" | "today" = "today",
    beforeLoad: (context: unknown) => Promise<unknown> = familyEquivalent(
      family,
    ),
  ) =>
    createRoute({
      getParentRoute: () => root,
      path: `/school/$org${path}`,
      staticData: { space: "school" },
      beforeLoad,
      loader: async ({ context, params }) => {
        const { session } = context as unknown as { session: AuthSession };
        const orgId = (params as unknown as { org: string }).org;
        await Promise.all([
          frameData(session, orgId),
          ...(load?.(session, orgId) ?? []),
        ]);
      },
      component,
    });
  const licenseAhead = (session: AuthSession, orgId: string) =>
    preload(orgOptions(session, orgId)).then((org) =>
      (org as { can?: string[] } | undefined)?.can?.includes("license.read")
        ? api().then((m) => preload(m.licenseOptions(session, orgId)))
        : undefined,
    );
  // Who is only invited to a class shows in its row from the first paint.
  const staffAhead = (session: AuthSession, orgId: string) =>
    preload(orgOptions(session, orgId)).then((org) =>
      (org as { can?: string[] } | undefined)?.can?.includes("staff.read")
        ? api().then((m) => preload(m.staffOptions(session, orgId)))
        : undefined,
    );
  // A district's lists name each class's school from the first paint.
  const schoolsAhead = (session: AuthSession, orgId: string) =>
    preload(orgOptions(session, orgId)).then((org) =>
      ["district", "network"].includes(
        (org as { kind?: string } | undefined)?.kind ?? "",
      )
        ? orgApi().then((m) => preload(m.schoolsOptions(session, orgId)))
        : undefined,
    );
  const orgPlace = createRoute({
    getParentRoute: () => root,
    path: "/school/$org",
    staticData: { space: "school" },
  });
  // Any other address in a school: not found, in the school's frame.
  const missing = screen(
    () => import("../features/school/MissingScreen"),
    "SchoolMissingScreen",
  );
  const setup = screen(
    () => import("../features/school/SetupScreen"),
    "SetupScreen",
  );
  const org = () => import("../features/school/org");
  const standing = () => import("../features/school/standing");
  const screens = {
    standing: screen(standing, "StandingScreen"),
    classStanding: screen(standing, "ClassStandingScreen"),
    overview: screen(org, "OverviewScreen"),
    practice: screen(org, "PracticeScreen"),
    schools: screen(org, "SchoolsScreen"),
    rollover: screen(org, "RolloverScreen"),
    integrations: screen(org, "IntegrationsScreen"),
    privacy: screen(org, "PrivacyScreen"),
    activity: screen(org, "ActivityScreen"),
    classes: screen(
      () => import("../features/school/ClassesScreen"),
      "ClassesScreen",
    ),
    students: screen(
      () => import("../features/school/StudentsScreen"),
      "StudentsScreen",
    ),
    staff: screen(
      () => import("../features/school/StaffScreen"),
      "StaffScreen",
    ),
    help: screen(
      () => import("../features/school/StaffScreen"),
      "SignInHelpScreen",
    ),
    calendar: screen(
      () => import("../features/school/CalendarScreen"),
      "CalendarScreen",
    ),
    importer: screen(
      () => import("../features/school/ImportScreen"),
      "ImportScreen",
    ),
    settings: screen(
      () => import("../features/school/SettingsScreen"),
      "OrgSettingsScreen",
    ),
    license: screen(
      () => import("../features/school/LicenseScreen"),
      "LicenseScreen",
    ),
  };
  return [
    createRoute({
      getParentRoute: () => root,
      path: "/school",
      staticData: { space: "account" },
      beforeLoad: guard("chooser"),
      component: screen(
        () => import("../features/school/ChooserScreen"),
        "ChooserScreen",
      ),
    }),
    // An older setup address (`/school/new?org=…&step=…`) is an
    // app/legacy-aliases.ts row.
    // Guided setup, for the admin of a school we issued: one step an
    // address (`setup`, `setup/calendar`, … `setup/students/names`), on the
    // shared stepper.
    ...[
      "/school/$org/setup",
      "/school/$org/setup/$step",
      "/school/$org/setup/$step/$method",
    ].map((path) =>
      createRoute({
        getParentRoute: () => root,
        path,
        staticData: { space: "account" },
        beforeLoad: guard("setupStep"),
        component: setup,
      }),
    ),
    createRoute({
      getParentRoute: () => root,
      path: "/school/invite",
      staticData: { space: "public" },
      beforeLoad: guard("invite"),
      component: screen(
        () => import("../features/school/InviteScreen"),
        "InviteScreen",
      ),
    }),
    // A school's own address, /school/<org>: the overview at its index, and
    // the in-frame not found for any other single unknown segment. The
    // catch-all is a child, so it never matches the bare address itself.
    orgPlace.addChildren([
      createRoute({
        getParentRoute: () => orgPlace,
        path: "/",
        // A head or district reads the overview here. Anyone else goes
        // straight to their one class, or their classes: no admin weight.
        beforeLoad: guard("orgIndex"),
        loader: guard("orgIndexData"),
        component: screens.overview,
      }),
      createRoute({
        getParentRoute: () => orgPlace,
        path: "$",
        beforeLoad: staffScreen,
        loader: async ({ context, params }) => {
          const { session } = context as unknown as { session: AuthSession };
          await frameData(session, (params as unknown as { org: string }).org);
        },
        component: missing,
      }),
    ]),
    // The Overview's second view: the term's practice, week by week.
    orgScreen("/practice", screens.practice, (session, orgId) => [
      orgApi().then((m) =>
        Promise.all([
          preload(m.overviewOptions(session, orgId)),
          preload(m.practiceOptions(session, orgId)),
        ]),
      ),
    ]),
    // Where students stand: the school's curves, then one class's students.
    orgScreen(
      "/standing",
      screens.standing,
      (session, orgId) => [
        standingApi().then((m) =>
          preload(m.orgStandingOptions(session, orgId)),
        ),
      ],
      "map",
    ),
    createRoute({
      getParentRoute: () => root,
      path: "/school/$org/standing/$class",
      staticData: {
        space: "school",
        // A class's drill over the school's curves: it keeps their view.
        overList: true,
      },
      beforeLoad: familyEquivalent("map"),
      loader: async ({ context, params }) => {
        const { session } = context as unknown as { session: AuthSession };
        const { org: orgId, class: classId } = params as unknown as {
          org: string;
          class: string;
        };
        await Promise.all([
          frameData(session, orgId),
          standingApi().then((m) =>
            preload(m.classStandingOptions(session, classId)),
          ),
        ]);
      },
      component: screens.classStanding,
    }),
    orgScreen("/schools", screens.schools, (session, orgId) => [
      orgApi().then((m) => preload(m.schoolsOptions(session, orgId))),
    ]),
    // The new year's steps, each at its own address: `/year` (dates), then
    // `/year/classes`, `/year/grades` and `/year/review`.
    orgScreen("/year", screens.rollover, (session, orgId) => [
      orgApi().then((m) => preload(m.rolloverOptions(session, orgId))),
    ]),
    orgScreen("/year/$step", screens.rollover, (session, orgId) => [
      orgApi().then((m) => preload(m.rolloverOptions(session, orgId))),
    ]),
    orgScreen("/integrations", screens.integrations, (session, orgId) => [
      orgApi().then((m) => preload(m.integrationsOptions(session, orgId))),
    ]),
    orgScreen("/privacy", screens.privacy, (session, orgId) => [
      orgApi().then((m) => preload(m.privacyOptions(session, orgId))),
    ]),
    orgScreen("/activity", screens.activity),
    orgScreen("/classes", screens.classes, (session, orgId) => [
      orgApi().then((m) => preload(m.yearsOptions(session, orgId))),
      staffAhead(session, orgId),
      schoolsAhead(session, orgId),
    ]),
    orgScreen(
      "/students",
      screens.students,
      (session, orgId) => [
        licenseAhead(session, orgId),
        schoolsAhead(session, orgId),
      ],
      "roster",
    ),
    // The school-level student page from before layers, and one of their
    // answers on it, are app/legacy-aliases.ts rows.
    orgScreen(
      "/staff",
      screens.staff,
      (session, orgId) => [
        api().then((m) => preload(m.staffOptions(session, orgId))),
        schoolsAhead(session, orgId),
      ],
      "roster",
    ),
    orgScreen("/sign-in-help", screens.help, (session, orgId) => [
      api().then((m) => preload(m.signInHelpOptions(session, orgId))),
    ]),
    orgScreen(
      "/calendar",
      screens.calendar,
      (session, orgId) => [
        api().then((m) => preload(m.calendarOptions(session, orgId))),
      ],
      "settings",
      // A one-class school's year is its class's Settings.
      guard("calendar"),
    ),
    // Every section before the page paints, so a section never arrives
    // late and pushes the ones below it (the license, opened by its hash).
    orgScreen(
      "/settings",
      screens.settings,
      (session, orgId) => [
        import("../features/school/classroom/api").then(
          ({ experienceOptions, weeklyTargetOptions }) =>
            Promise.all([
              preload(experienceOptions(session, { kind: "org", id: orgId })),
              // The first section: arriving late, it pushed every one below.
              preload(weeklyTargetOptions(session, orgId)),
            ]),
        ),
        // Whether each class has games: its line stands above the others.
        Promise.all([
          import("../features/school/core-api"),
          import("../features/rewards/api"),
        ]).then(async ([core, rewards]) => {
          const classes = (await preload(
            core.classesOptions(session, orgId),
          )) as { id: string }[] | undefined;
          await Promise.all(
            (classes ?? []).map(({ id }) =>
              preload(rewards.rewardClassOptions(session, id)),
            ),
          );
        }),
      ],
      "settings",
    ),
    // Only a license this person can read: a teacher's own pilot school has
    // none to show, and asking would only be refused.
    orgScreen("/license", screens.license, (session, orgId) => [
      licenseAhead(session, orgId),
    ]),
    orgScreen("/import", screens.importer),
    orgScreen("/import/$step", screens.importer),
    // `/school/<org>/experience`, from before Settings, is an
    // app/legacy-aliases.ts row.
  ];
}
