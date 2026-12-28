import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { reportError } from "../../../lib/report-error";
import { Segmented } from "../../../ui/Segmented";
import { Toast } from "../../../ui/Toast";
import { rewardClassOptions, writeRewardClass } from "../../rewards/api";
import { classesOptions } from "../api";
import { useStaffSession } from "../classes/api";
import { compareClassNames } from "../sort";
import rows from "./Experience.module.css";
import styles from "../School.module.css";

/** Names in the line before it only counts. */
const NAMED = 3;

/**
 * Games for the whole school: one choice that turns them on, or off, in every
 * class it has today. Each class keeps its own setting (its teacher can
 * change it after, with its days, limits and games), so this says how the
 * classes stand and changes them together. Nothing where games aren't open to
 * any class here.
 */
export function SchoolGames({ orgId }: { orgId: string }) {
  const session = useStaffSession();
  const client = useQueryClient();
  const classes = [
    ...(useQuery(classesOptions(session, orgId)).data ?? []),
  ].sort((a, b) => compareClassNames(a.name, b.name));
  const reads = useQueries({
    queries: classes.map(({ id }) => rewardClassOptions(session, id)),
  });
  const [busy, setBusy] = useState<"on" | "off" | null>(null);
  const [error, setError] = useState("");
  const open = classes.flatMap((klass, index) => {
    const data = reads[index]!.data;
    return data?.available
      ? [{ ...klass, on: data.settings.enabled, canEdit: data.canEdit }]
      : [];
  });
  if (!open.length) return null;
  const on = open.filter((klass) => klass.on);
  const stands =
    on.length === open.length ? "on" : on.length === 0 ? "off" : null;
  const choose = async (next: "on" | "off") => {
    if (busy) return;
    setBusy(next);
    setError("");
    try {
      for (const klass of open)
        if (klass.on !== (next === "on"))
          await writeRewardClass(client, session, klass.id, {
            enabled: next === "on",
          });
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "change games in every class",
          fallback: "Not every class changed. Try again.",
        }),
      );
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className={styles.settingsSection} aria-labelledby="school-games">
      <h2 id="school-games">Games</h2>
      <div className={rows.rows}>
        <section className={rows.row} aria-labelledby="setting-games">
          <div className={rows.rowText}>
            <h2 id="setting-games">Games in every class</h2>
            <p>
              {stands === null
                ? `On in ${
                    on.length <= NAMED
                      ? on.map((klass) => klass.name).join(", ")
                      : `${on.length} of ${open.length} classes`
                  }.`
                : "Practice earns the time to play."}{" "}
              Each teacher sets the days, the limit and which games.
            </p>
          </div>
          <div className={rows.rowControl}>
            <Segmented
              label="Games in every class"
              options={[
                { value: "on", label: "On" },
                { value: "off", label: "Off" },
              ]}
              value={busy ?? stands}
              compact
              dense
              disabled={!open.every((klass) => klass.canEdit) || !!busy}
              onChange={(next) => void choose(next)}
            />
          </div>
        </section>
      </div>
      <Toast message={error} onDismiss={() => setError("")} />
    </section>
  );
}
