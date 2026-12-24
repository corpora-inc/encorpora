/**
 * AMP's screens and the arcade's, as the house interface check judges them
 * (verify-house-ui.ts; the rules are ui/check's). Everything here says where
 * a screen is and how to reach its states; no rule is chosen here. What a
 * rule found and nobody has mended yet is on `known`, each with why it
 * waits; a fault that is not there fails the run.
 */
import type {
  Excuse,
  Known,
  Product,
  Screen,
} from "../../ui/check/src/screens.ts";
import type { ShellState } from "./app-shell-fixture";
import { SCHEDULE } from "../src/public-arcade/schedule";
import { practicePath } from "../src/web/features/spaces/identity";

/** The games opened here: one played sideways, one any way up. The check
 * judges AMP's screen round a game, never the game. */
export const SIDEWAYS = "flip-canyon",
  UPRIGHT = "glowvine";
export const GAMES = [SIDEWAYS, UPRIGHT];

/** How many learners the signed-in arcade's screens need: each screen has a
 * learner of its own, whose visit to the market nothing here opens, so every
 * load of it shows the same thing. */
export const PLAYERS = 2;

/* Not judged on any screen here yet: the bottom bar (`bar-bottom`). AMP's
   screens carry none of the house's marks and this list names no bar, so the
   rule finds none to judge. Practice's answer dock (`.answer-dock`) was tried
   as one, 2026-12-24, and is not one as the rule means it: on a phone on its
   side the whole practice surface scrolls and the dock with it, by design
   (a finger brings the keypad's last row up: measured), and on a tablet the
   dock stands 16 px off the edge. It is judged when AMP's bars take the
   house's shell (encorpora#3203). */

export function houseScreens({
  learner,
  child,
  players,
}: {
  /** Who practises. */
  learner: string;
  /** The child whose settings are opened: one nobody here practises as.
   * Practice at a named problem sets its learner a focus, and their
   * settings would gain its row while another screen was being judged. */
  child: string;
  /** The arcade's learners, `PLAYERS` of them. */
  players: string[];
}): {
  product: Product;
  /** Who each screen is opened as. */
  as: Record<string, ShellState>;
  /** Records a screen's browser already keeps when it opens, by their
   * names in its local storage. The page stamps each with its own day as it
   * loads (`day`, as free-play.ts `localDay` writes it), so a run that
   * passes midnight still finds today's. */
  local: Record<string, Record<string, object>>;
} {
  const as: Record<string, ShellState> = {};
  const local: Record<string, Record<string, object>> = {};
  const screen = (
    state: ShellState,
    entry: Screen,
    kept?: Record<string, object>,
  ): Screen => {
    as[entry.name] = state;
    if (kept) local[entry.name] = kept;
    return entry;
  };
  const arcade = (player: number) => `/learners/${players[player]}/arcade`;
  /** The day's free play already used, as an earlier visit left it. */
  const spent = { "amp.arcade.free": { used: SCHEDULE.stopAtSeconds } };
  /** None of it used. A browser new for each screen has none on record; a
   * device's own browser keeps what the screens before left it. */
  const unspent = { "amp.arcade.free": { used: 0 } };
  /** The last ask: the day's play is spent, so Play opens it at once. */
  const lastAsk = {
    name: "the last ask",
    open: [{ click: ".arcade-play" }, { wait: "[data-arcade-ask=limit]" }],
    root: "[data-arcade-ask=limit]",
    close: [{ click: "[data-arcade-on]" }],
  };
  const screens: Screen[] = [
    // A visitor.
    screen("guest", {
      name: "landing",
      path: "/",
      ready: "h1",
      excuse: [
        {
          rule: "clipping",
          selector: '[class*="schoolsShot"]',
          why: "the top of a taller capture, cut by its frame on purpose (Pitch.module.css)",
        },
      ],
    }),
    screen("guest", {
      name: "sign-in",
      path: "/sign-in",
      ready: "input[type=email]",
    }),
    screen("guest", {
      name: "sign-up",
      path: "/sign-up",
      ready: "input[type=email]",
    }),
    // A learner at work: one problem answered on AMP's own keys, one by a
    // choice.
    screen("paid", {
      name: "practice-typed",
      path: practicePath(learner, { template: "prism-volume-edges" }),
      ready: DOCKED,
      bars: [DOCK],
    }),
    screen("paid", {
      name: "practice-choice",
      path: practicePath(learner, { template: "name-flat-shape" }),
      ready: DOCKED,
      bars: [DOCK],
    }),
    // The family's places.
    screen("paid", {
      name: "family",
      path: "/",
      ready: "[data-practice-here]",
    }),
    screen("paid", {
      name: "child-page",
      path: "/overview",
      // The page, with its practice-time chart drawn (the run puts a week
      // of practice on record first, verify-house-ui.ts): the chart's box
      // holds a loading line until its days arrive (ChildActivity.tsx).
      ready: '[data-child-page] [role=group][aria-label$="practice time"]',
      overlays: [
        // The menu, open. It was left out while a finger that began a
        // scroll on its place switcher opened the switcher (ui/Menu.tsx
        // opened on pointer down, for a finger as for a mouse): where the
        // check's finger landed after the sheet had scrolled differed run
        // to run. The Menu now waits for the finger to lift.
        {
          name: "menu",
          open: [{ click: "[data-navigation-trigger]" }],
          root: "[data-navigation-sheet]",
        },
      ],
    }),
    screen("paid", {
      name: "pathways",
      path: "/pathways",
      ready: "[data-app-bar] [data-tabs]",
    }),
    screen("paid", {
      name: "family-learners",
      path: "/family/learners",
      ready: "[data-family-settings]",
      overlays: [
        // A child's settings, in a sheet over the family's.
        {
          name: "a child's settings",
          open: [{ click: `[data-child-settings-open="${child}"]` }],
        },
        // The question before a child's practice level is reset, over that
        // sheet.
        {
          name: "reset level",
          open: [
            { click: `[data-child-settings-open="${child}"]` },
            { click: "[data-reset-level] button" },
          ],
        },
      ],
    }),
    // The arcade, signed in, before the visit to the market opens: the
    // shelf under the market's way in, and AMP's screen round a game with
    // the market's line over the game. Not judged here: a game being played
    // and paused. A visit ends when its page goes, and the check loads a
    // screen afresh for each state, so what a load finds there is a race;
    // verify-arcade-ui.ts plays the games, and the public arcade's screen
    // round a game (the same Game.module.css) is judged below while played.
    screen("paid", {
      name: "arcade",
      path: arcade(0),
      ready: "[data-market-closed] button",
    }),
    screen("paid", {
      name: "arcade-game-closed",
      path: `${arcade(1)}/${SIDEWAYS}`,
      ready: "[data-closed-visit] button",
    }),
    // The public arcade: its pages, a game being played, and the last ask.
    screen("guest", { name: "games", path: "/games", ready: "h1" }, unspent),
    screen(
      "guest",
      {
        name: "games-game",
        path: `/games/${UPRIGHT}`,
        ready: ".arcade-play",
        states: [
          {
            name: "playing",
            steps: [
              { click: ".arcade-play" },
              { wait: "[data-game-page][data-phase=playing]" },
            ],
            moves: "the game takes the whole screen",
          },
        ],
      },
      unspent,
    ),
    screen(
      "guest",
      {
        name: "games-spent",
        path: `/games/${UPRIGHT}`,
        ready: ".arcade-play",
        overlays: [lastAsk],
      },
      spent,
    ),
    screen(
      "guest",
      {
        name: "games-spent-sideways",
        path: `/games/${SIDEWAYS}`,
        ready: ".arcade-play",
        overlays: [lastAsk],
      },
      spent,
    ),
  ];
  return {
    product: { product: "AMP", screens, known: KNOWN, excuse: EXCUSED },
    as,
    local,
  };
}

/** A known fault's words as the device lane says them (ui/check
 * device.ts): the same fault, measured on the glass. */
const onDevice = (words: string) =>
  words.replace(
    "the field's submit button is not wholly in view",
    "the field's submit button is cut off by",
  );

/** The practice screen's bottom bar: the answer, Check, AMP's own keys and
 * Hint, Skip, Lesson (practice.css). */
const DOCK = ".answer-dock";
/** A problem is up with its dock: a practice screen that lost its dock is not
 * ready, and fails (a bar that is not there is not judged). */
const DOCKED = ".practice-surface:has(.problem-stage) .answer-dock";

/** Where a device's browser is given the records a screen's browser
 * already keeps (verify-house-device.ts answers `${KEPT_PATH}/<screen>`). */
export const KEPT_PATH = "/house-device/kept";
/** The name, in a device's list, of the page that writes them for a screen. */
export const keptName = (screen: string) => `${screen}, what its browser keeps`;

/**
 * The list for a tablet or phone on a cable (verify-house-device.ts): the
 * screens a visitor reaches signed out, since a device's own browser cannot
 * be dressed as anyone. A screen whose browser must already keep a record
 * comes after a page that writes it (`KEPT_PATH/<screen>`, answered by the
 * run's server and judged like any screen: the lane waits for the address
 * it asked for, so that page cannot send the browser on itself). A known
 * fault waits at the device's own size too, so the sizes it was found at
 * are left off.
 */
export function deviceScreens(): {
  product: Product;
  /** The records each screen's browser keeps, by the screen's name. */
  kept: Record<string, Record<string, object>>;
} {
  const { product, as, local } = houseScreens({
    learner: "nobody",
    child: "nobody",
    players: Array.from({ length: PLAYERS }, () => "nobody"),
  });
  const screens = product.screens
    .filter((entry) => as[entry.name] === "guest")
    .flatMap((entry): Screen[] =>
      local[entry.name]
        ? [
            {
              name: keptName(entry.name),
              path: `${KEPT_PATH}/${entry.name}`,
              ready: "#kept",
            },
            entry,
          ]
        : [entry],
    );
  const named = new Set(screens.map((entry) => entry.name));
  const known = (product.known ?? [])
    .filter((entry) => !entry.screen || named.has(entry.screen))
    .map(({ sizes: _sizes, ...entry }) => ({
      ...entry,
      match: [entry.match].flat().map(onDevice),
    }));
  return { product: { ...product, screens, known }, kept: local };
}

/** Not judged by a rule, each for its reason. */
const EXCUSED: Excuse[] = [];

/** The check's phone sizes (ui/check/src/rules.ts), as a known fault names them. */
const UPRIGHT_PHONES = ["320x568", "360x740", "390x844", "412x915"];
const SIDEWAYS_PHONES = ["568x320", "740x360", "844x390", "915x412"];
const UPRIGHT_TABLETS = ["768x1024", "800x1280", "820x1180", "1024x1366"];
/** The practice screen's dock, on the two screens that show it. */
const DOCK_KNOWN: Known[] = ["practice-typed", "practice-choice"].flatMap(
  (screen): Known[] => [
    {
      screen,
      rule: "bar-bottom",
      match: ["div.answer-dock", "below the bottom edge"],
      sizes: SIDEWAYS_PHONES,
      // 242 px was the most found: a dock that has gone further is new.
      most: 260,
      why: "on a phone held sideways the answer, its keys and Hint, Skip, Lesson run 37 to 242 px below what is seen: a learner scrolls between the problem and the keys. Found 2026-12-24, encorpora#3203",
    },
    {
      screen,
      rule: "bar-bottom",
      match: [
        "div.answer-dock",
        "its bottom edge is 16 px above the bottom edge",
      ],
      sizes: UPRIGHT_TABLETS,
      why: "on a tablet held upright the dock stands 16 px off the bottom edge, inside the screen's frame. Found 2026-12-24, encorpora#3203",
    },
  ],
);
/** Faults the check found that wait to be mended. A run prints each with its
 * reason and passes; take an entry off when the fault is gone (the run says
 * "mended?" once it finds nothing for one). Each entry names one fault: its
 * element, what is wrong with it, and the sizes it was found at. The same
 * element with another fault, or the same fault at another size, is new
 * and fails the run. */
const KNOWN: Known[] = [
  ...DOCK_KNOWN,
  // Sign-in and sign-up, with a keyboard up.
  {
    screen: "sign-in",
    rule: "keyboard",
    match: '"Sign in" the field\'s submit button is not wholly in view',
    sizes: [...SIDEWAYS_PHONES, "320x568", "1024x768", "1180x820", "1366x1024"],
    why: "the form does not bring its button up with the field it is typed in, where both would fit (phones on their side, tablets); Enter submits. Found 2026-12-24, encorpora#3203",
  },
  {
    screen: "sign-up",
    rule: "keyboard",
    match: '"Create account" the field\'s submit button is not wholly in view',
    sizes: [
      "320x568",
      "740x360",
      "844x390",
      "915x412",
      "1024x768",
      "1180x820",
      "1366x1024",
    ],
    why: "as on sign-in: the button stays under the keyboard where it and the field would both fit. Found 2026-12-24, encorpora#3203",
  },
  // The family's Today and a child's page: the practice-time chart.
  {
    screen: "family",
    rule: "touch-target",
    match: ["div._day_", "answers a finger over"],
    sizes: ["320x568", "360x740"],
    why: "a day of the practice-time chart answers a finger over 34 px at 320 and 360 px wide. Found 2026-12-24, encorpora#3203",
  },
  {
    screen: "child-page",
    rule: "touch-target",
    match: ["div._column_", "answers a finger over"],
    sizes: [...UPRIGHT_PHONES, "568x320"],
    why: "a day's column of the practice-time chart answers a finger over 13 to 31 px on a phone. Found 2026-12-24, encorpora#3203",
  },
  {
    screen: "pathways",
    rule: "keyboard",
    match: '"Search" the focused field is not wholly in view',
    sizes: ["568x320"],
    why: "on the smallest phone held sideways the search field is 4 px under the keyboard. Found 2026-12-24, encorpora#3203",
  },
  // The family's settings, a child's settings opened over them.
  {
    screen: "family-learners",
    rule: "layout-shift",
    match: "the page content moved",
    sizes: ["320x568"],
    when: 'opening "',
    most: 0.02,
    why: "at 320 px the page behind moves a little (a shift of 0.009) when a child's settings open over it. Found 2026-12-24, encorpora#3203",
  },
  {
    screen: "family-learners",
    rule: "layout-shift",
    match: ["div._setting_", "content moved"],
    when: 'opening "',
    // 0.079 was the most found (the runner, 320 px).
    most: 0.1,
    why: "a child's practice level is read after their settings are up; on a narrow phone its words then take a second line and the rows under it move 22 px. It comes and goes with how fast the read is (1 run of 2 at 360 px on a Mac; at 320 px on the runner). Found 2026-12-24, encorpora#3203",
  },
];
