/*
 * The open library's script (design §2.4): every library document runs it,
 * and no app. No React and no zod (the build stands stubs in for the two,
 * which the modules it shares with the app import but this never calls);
 * its budget is 8 KB gzip
 * (scripts/check-bundle-budget.ts). The page reads in full without it.
 *
 * 1. The pitch (library/pitch.tsx): seen, and each of its links pressed;
 *    and what the hand-off says (`data-visit`).
 * 2. The hand-off to `/try-it`, as the pitch's Try it free does it
 *    (features/pitch/TryFree.tsx): to `/try-it` where this server takes
 *    answers before an account, else to sign-up, which learns why.
 * 3. First-party events (library/collect.ts).
 * 4. A page's films: the placeholder, then the app's live player on a
 *    press (library/film-host.ts), and each film's play and end.
 * 5. "Check" panels opened.
 * 6. "See it on the map": a link to the map, which opens the skill's sheet.
 */
import { filmBoxes } from "../library/film-host";
import { cleanArrivalAddress } from "../library/collect";
import { flushNow, record, recordLanding } from "../library/collect";
import {
  ASK_ATTR,
  DATA,
  MAP_ARRIVAL_KEY,
  VISIT_ATTR,
  type LibraryKind,
  type VisitLabel,
} from "../library/contract";
import { visitAvailable } from "./features/pitch/visit-available";
import { visitPresence } from "./features/try/visit-store";
import { keepSignUpIntent } from "./lib/program-choice";

const html = document.documentElement;
const main = document.querySelector<HTMLElement>(`[${DATA.kind}]`);
const kind = (main?.getAttribute(DATA.kind) ?? "skill") as LibraryKind;
const skill = main?.getAttribute(DATA.skill) ?? undefined;
const band = main?.getAttribute(DATA.band) ?? undefined;

/** "See it on the map": the link goes to the map, `/pathways`, and this
 * tab hands it the skill whose sheet to open there (MAP_ARRIVAL_KEY, read
 * once by web/nav/map-arrival.ts). A new tab gets the map alone. */
function handMapSkill(link: HTMLAnchorElement) {
  const skill = link.getAttribute(DATA.mapLink);
  if (!skill) return;
  try {
    sessionStorage.setItem(
      MAP_ARRIVAL_KEY,
      JSON.stringify({ skill, at: Date.now() }),
    );
  } catch (error) {
    // The map still opens, without the skill's sheet.
    console.warn("AMP library: the skill wasn’t handed to the map", error);
  }
}

/** The pitch's page: a lesson or a film and its skill, or a search page
 * (a worksheet page, their hub, or a guide). */
const pitched = {
  kind:
    kind === "film" || kind === "worksheet" || kind === "hub" || kind === "guide"
      ? kind
      : ("skill" as const),
  ...(skill ? { skill } : {}),
};

/** Try it free: `/try-it` where answers are taken before an account, else
 * sign-up for the same reason the home page's sends a visitor there. */
function handOff() {
  record("library_pitch_click", { ...pitched, target: "try" });
  record("try_click", { place: "library", ...(skill ? { skill } : {}) });
  keepSignUpIntent({ entry: "pitch-try" });
  void visitAvailable().then((answer) => {
    if (!answer.available)
      record("visit_unavailable", { reason: answer.reason });
    flushNow();
    location.assign(answer.available ? "/try-it" : "/sign-up");
  });
}

function start() {
  // What Try it free says, from the visit this browser holds. Its links sit
  // below the first screen, so the words settle before they are seen.
  try {
    const visit = visitPresence();
    const label: VisitLabel = !visit
      ? "fresh"
      : visit.done
        ? "result"
        : "resume";
    html.setAttribute(VISIT_ATTR, label);
  } catch (error) {
    console.warn("AMP library: the visit couldn’t be read", error);
  }
  recordLanding();
  record("library_view", {
    kind,
    ...(band ? { band: band as never } : {}),
    ...(skill ? { skill } : {}),
  });

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const press = event as MouseEvent;
    const plain =
      !press.metaKey && !press.ctrlKey && !press.shiftKey && press.button === 0;
    const map = target?.closest<HTMLAnchorElement>(`a[${DATA.mapLink}]`);
    if (map) {
      if (plain) handMapSkill(map);
      return;
    }
    // The pitch's action is a reader's; a signed-in browser's "Practice in
    // AMP" is a plain link.
    const link = target?.closest<HTMLAnchorElement>(`a[${DATA.tryLink}="pitch"]`);
    if (link && html.getAttribute(ASK_ATTR) !== "member" && plain) {
      event.preventDefault();
      handOff();
      return;
    }
    // The terms' links leave the page as links do; the press is recorded
    // first (a new tab's too), and sent as the page is left.
    const term = target
      ?.closest<HTMLAnchorElement>(`a[${DATA.pitchLink}]`)
      ?.getAttribute(DATA.pitchLink);
    if (term === "funds" || term === "refund")
      record("library_pitch_click", { ...pitched, target: term });
  });

  // A "Check" opened, once a panel.
  for (const panel of document.querySelectorAll<HTMLDetailsElement>(
    `details[${DATA.check}]`,
  ))
    panel.addEventListener(
      "toggle",
      () => {
        if (!panel.open || !skill) return;
        record("library_check", {
          skill,
          index: Number(panel.getAttribute(DATA.check)),
        });
      },
      { once: true },
    );

  const place = kind === "film" ? "film" : "skill";
  filmBoxes((film, step) => record("library_video", { film, place, step }));

  // The pitch seen: once a page view, when its heading is on screen
  // (the section itself is taller than a phone's screen). A reader's only:
  // the gate hides it from anyone else.
  // A search page's first hand-off counts too: a click on it is a pitch's.
  const headings = document.querySelectorAll(
    `[${DATA.pitch}] h2, [${DATA.pitchAction}]`,
  );
  if (
    headings.length > 0 &&
    html.getAttribute(ASK_ATTR) === "reader" &&
    "IntersectionObserver" in window
  ) {
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        record("library_pitch_view", pitched);
      },
      { threshold: 0.9 },
    );
    headings.forEach((heading) => seen.observe(heading));
  }
  // No request to `/api/v1/visit` until Try it free is chosen: a class
  // reading these pages from one address must not spend the visit allowance
  // its students' visits need (server/visit/routes.ts).
}

try {
  start();
} catch (error) {
  console.error("AMP library: the page script stopped", error);
}

// An ad's arrival: its campaign labels read, the address left as the
// page's own (library/collect.ts).
try {
  cleanArrivalAddress();
} catch (error) {
  console.warn("AMP library: the address wasn’t tidied", error);
}
