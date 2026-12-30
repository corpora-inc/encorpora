import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { buttonClass } from "../../ui/Button";
import styles from "./FirstClasses.module.css";
import { orgPath } from "./paths";

/** A school's first day: one centred column, one thing to do. Its Overview
 * and its Classes both open on it until there is a class. */
export function FirstClasses({
  orgId,
  canImport,
  other,
}: {
  orgId: string;
  canImport: boolean;
  /** The way in by hand, beside the roster. */
  other?: ReactNode;
}) {
  return (
    <section className={styles.day} aria-labelledby="first-classes">
      <h2 id="first-classes">Bring in your classes</h2>
      <p>
        {canImport
          ? "One file or pasted list adds your students, their classes and their teachers."
          : "Your classes, their teachers and how they are doing show here."}
      </p>
      <div className={styles.actions}>
        {canImport && (
          <Link
            to="/$"
            params={{ _splat: orgPath(orgId, "import") }}
            className={buttonClass("primary")}
          >
            Import a roster
          </Link>
        )}
        {other}
      </div>
    </section>
  );
}
