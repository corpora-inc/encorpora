import type { ComponentType } from "react";
import { handedStudentDevice } from "../../lib/student-device";
import styles from "./HandedHome.module.css";

type Home = ComponentType<{ inBar: boolean }>;
let loaded: Home | undefined;
let loading: Promise<unknown> | undefined;

/** The handed device's way home (`HandedHomeLink.tsx`) is its own small
 * chunk: only a device a parent handed to their child shows it, so the
 * app's entry carries none of it. The router loads it before any screen on
 * a handed device (app/sign-in-gate.ts `knowStudentFirst`), so it paints
 * with the bar. */
export const loadHandedHome = () =>
  (loading ??= import("./HandedHomeLink").then(
    (module) => {
      loaded = module.HandedHome;
    },
    (error: unknown) => {
      // Asked again on the next screen.
      loading = undefined;
      throw error;
    },
  ));

/** A device a parent handed to their child shows the family's way home, in
 * the corner of a page or `inBar` at the bar's end. A school student's way
 * out is the menu's Sign out alone (founder, 2026-12-18): a sign-out in the
 * bar reads as the way back to practice. Should its chunk not have come,
 * its box holds the place. */
export function FamilyWayHome({ inBar = false }: { inBar?: boolean }) {
  if (!handedStudentDevice()) return null;
  const Home = loaded;
  return Home ? (
    <Home inBar={inBar} />
  ) : (
    <span
      className={`${styles.home} ${inBar ? styles.inBar : ""}`}
      aria-hidden="true"
      data-handed-home-held=""
    />
  );
}
