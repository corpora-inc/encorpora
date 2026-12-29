import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useRouter } from "@tanstack/react-router";
import { AppError } from "../../../lib/AppError";
import { closeTo } from "../../../lib/return-to";
import { Button, buttonClass } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { EmptyState } from "../../../ui/EmptyState";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { spaceWords } from "../../spaces/words";
import { currentSession } from "../api";
import { ClassMap, MapKey } from "../classes/ClassMap";
import { mapOptions } from "../classes/teacher-api";
import { growthWords } from "../org/growth-words";
import { orgPath } from "../paths";
import { StandingSplit } from "./parts";
import { StandingScreen } from "./StandingScreen";
import { classStandingOptions } from "./standing-api";
import styles from "./Standing.module.css";

const words = spaceWords("classroom");

/**
 * One class, over the school's levels: how many of its students work behind,
 * at and ahead of their grade and how far they have come, said as the school's
 * own screens say it, then each student on the class's own Levels
 * (classes/ClassMap), so a principal and a teacher read the same rows.
 */
export function ClassStandingScreen() {
  const params = useParams({ strict: false }) as {
    org: string;
    class: string;
  };
  const session = currentSession();
  const standing = useQuery(classStandingOptions(session, params.class));
  const map = useQuery(mapOptions(session, params));
  const data = standing.data;
  const missing =
    standing.error instanceof AppError && standing.error.status === 404;
  const router = useRouter();
  // The class is a drill over the school's levels: an overlay on them, whose
  // cross closes to where it was opened (lib/return-to), else the levels.
  return (
    <>
      <StandingScreen />
      <Dialog
        open
        wide
        tall
        fullOnPhone
        title={data?.class.name ?? "Class"}
        onOpenChange={(open) => {
          if (!open) closeTo(router, `/${orgPath(params.org, "standing")}`);
        }}
      >
        {standing.isPending || (data && map.isPending) ? (
          <LoadingScreen overlay />
        ) : !data || !map.data ? (
          <EmptyState
            title={
              missing
                ? "This class isn’t available to your account"
                : "This class didn’t load"
            }
            action={
              missing ? (
                <Link
                  to="/$"
                  params={{ _splat: orgPath(params.org, "standing") }}
                  className={buttonClass("primary")}
                >
                  See every class
                </Link>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => {
                    void standing.refetch();
                    void map.refetch();
                  }}
                >
                  Try again
                </Button>
              )
            }
          >
            {missing
              ? "It may have been archived, or be in another school."
              : "Check your connection, then try again."}
          </EmptyState>
        ) : (
          <div className={`${styles.screen} ${styles.one}`}>
            {data.curve.n === 0 ? (
              <p className={styles.settling}>
                No students in this class have a grade on file yet.
              </p>
            ) : (
              <>
                <StandingSplit
                  curve={data.curve}
                  settleAt={data.settleAt}
                  heading="h3"
                />
                <p className={styles.facts}>
                  Growth this term:{" "}
                  {growthWords({
                    growth: data.growth?.median ?? null,
                    growthLow: data.growth?.low ?? null,
                    growthHigh: data.growth?.high ?? null,
                  }).toLowerCase()}
                </p>
              </>
            )}
            {map.data.students.length > 0 && (
              <section aria-labelledby="standing-students">
                <div className={styles.head}>
                  <h3 id="standing-students" className={styles.sectionTitle}>
                    Each student
                  </h3>
                  <MapKey data={map.data} words={words} />
                </div>
                <ClassMap
                  data={map.data}
                  words={words}
                  crossCutting
                  plain
                  grades={false}
                />
              </section>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
