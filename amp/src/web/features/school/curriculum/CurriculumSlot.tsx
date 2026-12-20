import { lazy, Suspense } from "react";
import { Loading } from "../../../ui/Loading";
import styles from "./Slot.module.css";

const Curriculum =
  import.meta.env.VITE_AMP_CURRICULUM === "1"
    ? lazy(() => import("./Curriculum"))
    : null;

/** The class bar reserves the same space while the controls and data load. */
export function CurriculumSlot(props: { kind: "org" | "class"; id: string }) {
  if (!Curriculum) return null;
  return (
    <div className={styles.slot}>
      <div className={styles.content}>
        <Suspense fallback={<Loading>Loading curriculum</Loading>}>
          <Curriculum key={props.id} {...props} />
        </Suspense>
      </div>
    </div>
  );
}
