import { useQuery } from "@tanstack/react-query";
import { Suspense, use, useState } from "react";
import type { LiveSnapshot } from "../../../schools/live/contracts";
import { reportError } from "../../lib/report-error";
import { useSession } from "../../lib/session";
import { Toast } from "../../ui/Toast";
import { liveEndedKey, liveOptions, useStartSession } from "../live/api";
import { SessionControl } from "../live/SessionControl";
import { useLiveClass } from "../live/useLiveClass";
import { useLiveLength } from "../school/classes/today/live-sort";
import { AboutFamilySession, FAMILY_START } from "./AboutFamilySession";
import { loadFamilyCockpit, warmFamilyCockpit } from "./cockpit-chunk";
import type { FamilyCockpitProps } from "./FamilyCockpit";
import styles from "./FamilyLive.module.css";

/**
 * A family's live session on its Today, above the children. At rest there is
 * nothing here: the way to start one is `FamilyLiveStart`, with what else is
 * for all the kids. Running (started
 * here, by the other parent or on another device), or just ended, or a
 * child asking for something: the cockpit (FamilyCockpit), its bar in the
 * bar's own place, so starting moves nothing above or in it. The roster's
 * code is its own chunk, loaded when a session runs or a parent first
 * touches Start; a family that never starts one never downloads it.
 */
export function FamilyLive(props: FamilyCockpitProps) {
  const { place } = props;
  const session = useSession();
  const live = useLiveClass(place);
  const ended = useQuery({
    queryKey: liveEndedKey(session, place),
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
  }).data;
  const snapshot = live.data;
  const wanted =
    !!snapshot?.session || !!ended || (snapshot?.signals.length ?? 0) > 0;
  // Once the cockpit has been needed, it stays for the visit: it shows the
  // resting bar itself, the ended session and the way to its report.
  const [engaged, setEngaged] = useState(false);
  if (wanted && !engaged) setEngaged(true);
  if (!snapshot || !engaged) return null;
  return (
    <div className={styles.slot} data-family-live="cockpit">
      <Suspense fallback={<div className={styles.held} aria-hidden="true" />}>
        <Cockpit {...props} />
      </Suspense>
    </div>
  );
}

/** Start live session, for a parent who may, until the cockpit has been
 * needed: from then on it holds the control (`FamilyLive`). It reads the
 * snapshot that `FamilyLive` keeps current, so it opens no stream. */
export function FamilyLiveStart({
  place,
  quiet,
}: Pick<FamilyCockpitProps, "place"> & {
  /** The class of a quiet link, where it stands among others. */
  quiet?: string;
}) {
  const session = useSession();
  const snapshot = useQuery(liveOptions(session, place)).data;
  const wanted = !!snapshot?.session || (snapshot?.signals.length ?? 0) > 0;
  const [engaged, setEngaged] = useState(false);
  if (wanted && !engaged) setEngaged(true);
  if (!snapshot?.can.manage || engaged || wanted) return null;
  return <Rest place={place} snapshot={snapshot} quiet={quiet} />;
}

/** The cockpit, once its chunk is in (the route's loader asks for it when a
 * session runs, so this is usually immediate). `use` is asked on every
 * render, the chunk in or not: a component that waited with `use` and then
 * finished without it is an error to React ("called use() to suspend in a
 * previous render but did not call use() when it finished"), which a
 * session started from another browser brought out. With the chunk in, its
 * promise answers at once (cockpit-chunk.ts). */
function Cockpit(props: FamilyCockpitProps) {
  const Loaded = use(loadFamilyCockpit());
  return <Loaded {...props} />;
}

/** Start live session, quiet. Touching it asks for the cockpit's code, so it is there when the session is. */
function Rest({
  place,
  snapshot,
  quiet,
}: {
  place: FamilyCockpitProps["place"];
  snapshot: LiveSnapshot;
  quiet: string | undefined;
}) {
  const [length, setLength] = useLiveLength(place);
  const start = useStartSession(place);
  const [error, setError] = useState("");
  const ask = warmFamilyCockpit;
  return (
    <div onPointerDown={ask} onFocus={ask} data-family-start="">
      <SessionControl
        live={null}
        now={0}
        length={length}
        onLengthChange={setLength}
        onStart={(minutes) => {
          ask();
          start.mutate(minutes === null ? {} : { minutes }, {
            // The session opens at the top of Today.
            onSuccess: () => window.scrollTo({ top: 0 }),
            onError: (failure) =>
              setError(
                reportError(failure, {
                  doing: "start the session",
                  fallback: "The session didn’t start. Try again.",
                }),
              ),
          });
        }}
        onStop={() => undefined}
        starting={start.isPending}
        canManage={snapshot.can.manage}
        startLabel={FAMILY_START}
        about={<AboutFamilySession />}
        quietStart={quiet}
      />
      <Toast message={error} onDismiss={() => setError("")} />
    </div>
  );
}
