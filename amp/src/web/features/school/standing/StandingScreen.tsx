import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useMemo } from "react";
import { Button } from "../../../ui/Button";
import { Disclosure } from "../../../ui/Disclosure";
import { EmptyState } from "../../../ui/EmptyState";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { currentSession } from "../api";
import { OrgFrame } from "../OrgFrame";
import { orgPath } from "../paths";
import { compareClassNames } from "../sort";
import { CurveLegend, CurvePlot, GradeAxis, peakOf } from "./CurvePlot";
import { gradesWords, students } from "./format";
import { AxisEnds, SplitBar, splitWords, StandingSplit } from "./parts";
import { early } from "./split";
import { orgStandingOptions } from "./standing-api";
import styles from "./Standing.module.css";

/**
 * The Overview's third view: how many students work behind, at and ahead of
 * their grade, then the same for each class (a district's rows are its
 * schools). Each row opens the next level down. The curve the counts come
 * from is folded at the foot.
 */
export function StandingScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  const standing = useQuery(orgStandingOptions(currentSession(), orgId));
  const data = standing.data;
  const groups = useMemo(
    () =>
      [...(data?.groups ?? []), ...(data?.ungradedGroups ?? [])].sort((a, b) =>
        compareClassNames(a.name, b.name),
      ),
    [data],
  );
  const district = data ? data.org.kind !== "school" : false;
  // The curve of the known levels, as the counts are.
  const drawn = data && { ...data.all, ...data.all.known };
  return (
    <OrgFrame orgId={orgId} nav="standing" title="Where students stand">
      {standing.isPending ? (
        <LoadingScreen overlay />
      ) : !data ? (
        <EmptyState
          title="Levels didn’t load"
          action={
            <Button variant="primary" onClick={() => void standing.refetch()}>
              Try again
            </Button>
          }
        >
          Check your connection, then try again.
        </EmptyState>
      ) : (
        <div className={styles.screen}>
          <StandingSplit curve={data.all} settleAt={data.settleAt} />
          {groups.length > 0 && (
            <section aria-labelledby="standing-groups">
              <h2 id="standing-groups" className={styles.sectionTitle}>
                {district ? "By school" : "By class"}
              </h2>
              <ul className={styles.ridge}>
                {groups.map((group) => (
                  <li key={group.id}>
                    <Link
                      to="/$"
                      params={{
                        _splat:
                          group.kind === "school"
                            ? orgPath(group.id, "standing")
                            : orgPath(orgId, `standing/${group.id}`),
                      }}
                      className={styles.ridgeRow}
                    >
                      <span className={styles.ridgeName}>
                        <strong>{group.name}</strong>
                        <span>
                          {[
                            // "Grade 3 Math" says its grade itself.
                            group.name.includes(gradesWords(group.grades))
                              ? ""
                              : gradesWords(group.grades),
                            students(
                              group.curve.n + (group.curve.ungraded ?? 0),
                            ),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      {group.curve.n === 0 ? (
                        <span className={styles.settling}>
                          No grades on file yet
                        </span>
                      ) : early(group.curve) ? (
                        <span className={styles.settling}>
                          Too early to know
                        </span>
                      ) : (
                        <SplitBar curve={group.curve} />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.all.n > 1 && !early(data.all) && (
            <Disclosure summary="The whole spread, as a curve">
              <figure className={styles.figure}>
                <CurvePlot
                  grid={data.grid}
                  curve={drawn!}
                  top={peakOf([drawn!])}
                  bandLabel="Their grade"
                  label={splitWords(data.all)}
                  name={data.org.name}
                  hover
                />
                <GradeAxis grid={data.grid} />
                <AxisEnds />
                <CurveLegend />
              </figure>
            </Disclosure>
          )}
        </div>
      )}
    </OrgFrame>
  );
}
