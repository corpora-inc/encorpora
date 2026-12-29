import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useMemo } from "react";
import type { StandingCurve } from "../../../../schools/standing-contracts";
import { Button } from "../../../ui/Button";
import { Disclosure } from "../../../ui/Disclosure";
import { EmptyState } from "../../../ui/EmptyState";
import { InfoPopover } from "../../../ui/InfoPopover";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { currentSession } from "../api";
import { OrgFrame } from "../OrgFrame";
import { orgPath } from "../paths";
import { compareClassNames } from "../sort";
import { CurveLegend, CurvePlot, GradeAxis, peakOf } from "./CurvePlot";
import { gradesWords, students } from "./format";
import {
  AxisEnds,
  CurveFacts,
  curveSentence,
  SettlingNote,
  SplitBar,
  SplitKey,
  splitOf,
} from "./parts";
import { orgStandingOptions } from "./standing-api";
import styles from "./Standing.module.css";

/** Most of a group's levels are still the starting guess: counts of them
 * would say something nobody has shown. */
const early = (curve: StandingCurve) =>
  curve.n > 0 && curve.settling > curve.n / 2;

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
      [...(data?.groups ?? [])].sort((a, b) =>
        compareClassNames(a.name, b.name),
      ),
    [data],
  );
  const split = data ? splitOf(data.all) : { behind: 0, within: 0, ahead: 0 };
  const district = data ? data.org.kind !== "school" : false;
  return (
    <OrgFrame orgId={orgId} nav="standing" title="Where students stand">
      {standing.isPending ? (
        <LoadingScreen overlay />
      ) : !data ? (
        <EmptyState
          title="These curves didn’t load"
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
          <header className={styles.title}>
            <h1>
              {data.all.n === 0
                ? "No students yet"
                : early(data.all)
                  ? "Too early to say where students work"
                  : `About ${(split.within + split.ahead).toLocaleString("en-US")} of ${students(data.all.n)} ${data.all.n === 1 ? "works" : "work"} at grade level or ahead`}
            </h1>
          </header>
          {data.all.n > 0 && !early(data.all) && (
            <div className={styles.split}>
              <SplitBar curve={data.all} large />
              <InfoPopover
                title="How the counts are made"
                details={
                  <div className={styles.splitDetails}>
                    <p>
                      At grade level is within half a grade of the student’s
                      own. Behind and Ahead are more than half a grade from it.
                    </p>
                    <p>
                      A level is an estimate, so each student counts toward a
                      part by how likely they are to be in it.
                    </p>
                  </div>
                }
              >
                <SplitKey />
              </InfoPopover>
            </div>
          )}
          <SettlingNote curve={data.all} settleAt={data.settleAt} />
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
                            students(group.curve.n),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      {group.curve.n > 0 &&
                        (early(group.curve) ? (
                          <span className={styles.settling}>
                            Too early to say
                          </span>
                        ) : (
                          <SplitBar curve={group.curve} />
                        ))}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.all.n > 1 && !early(data.all) && (
            <Disclosure summary="The whole spread, as a curve">
              <div className={styles.lead}>
                <figure className={styles.figure}>
                  <CurvePlot
                    grid={data.grid}
                    curve={data.all}
                    top={peakOf([data.all])}
                    bandLabel="Their grade"
                    label={curveSentence(data.all)}
                    name={data.org.name}
                    hover
                  />
                  <GradeAxis grid={data.grid} />
                  <AxisEnds />
                  <CurveLegend />
                </figure>
                <div className={styles.leadFacts}>
                  <CurveFacts curve={data.all} label={data.org.name} />
                </div>
              </div>
            </Disclosure>
          )}
        </div>
      )}
    </OrgFrame>
  );
}
