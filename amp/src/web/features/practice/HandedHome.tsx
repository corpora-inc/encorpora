import { Link, useRouter } from "@tanstack/react-router";
import { closesBack, closeTo } from "../../lib/return-to";
import {
  handedHome,
  handedReturnName,
  handedStudentDevice,
} from "../../lib/student-device";
import styles from "./HandedHome.module.css";

/** A device a parent handed to their child shows the family's way home
 * (`HandedHome`), in the corner of a page or `inBar` at the bar's end. A
 * school student's way out is the menu's Sign out alone (founder,
 * 2026-12-18): a sign-out in the bar reads as the way back to practice. */
export function FamilyWayHome({ inBar = false }: { inBar?: boolean }) {
  return handedStudentDevice() ? <HandedHome inBar={inBar} /> : null;
}

/**
 * A handed device's way home: the family icon, to the family's Today (or
 * the class it was handed from, by name). A link, never a "Back": the child
 * may have started here without ever seeing the family's screen. Going
 * there hands the device back to the parent on the way
 * (lib/family-practice-history.ts), with no reload, and the icon holds the
 * bar's action slot from the first paint, so nothing moves.
 *
 * Handed over from that very screen a moment ago (the entry before this
 * one), the press goes Back to it, as the browser's Back does: the parent
 * is where they were on it, at the same scroll position, never at its top
 * (QA 2026-11-23). From anywhere else it is the link it says it is.
 */
function HandedHome({ inBar }: { inBar: boolean }) {
  const label = handedReturnName() ?? "Family";
  // The screen itself, by its path: what was open over it (a layer) is
  // the layer store's (nav/layer-store.ts), never carried in an address.
  const home = new URL(handedHome(), "https://amp.invalid").pathname;
  const router = useRouter();
  return (
    <Link
      to="/$"
      params={{ _splat: home.slice(1) }}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0 ||
          !closesBack(router.history.location, home, home)
        )
          return;
        event.preventDefault();
        closeTo(router, home, home);
      }}
      // Hovering must never load the parent's screen with the child's
      // sign-in; the press itself hands the device back.
      preload={false}
      className={`${styles.home} ${inBar ? styles.inBar : ""}`}
      aria-label={label}
      title={label}
      data-handed-home
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0 0-6m2 15a5 5 0 0 0-3.5-4.8" />
      </svg>
    </Link>
  );
}
