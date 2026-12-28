import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { Button } from "../../../ui/Button";
import { Disclosure } from "../../../ui/Disclosure";
import { EmptyState } from "../../../ui/EmptyState";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { Segmented } from "../../../ui/Segmented";
import { summarize, type Fit } from "../../../../schools/practice-stats";
import { currentSession } from "../api";
import { OrgFrame } from "../OrgFrame";
import { measureOf, MEASURES } from "../practice/heat";
import { useScreenView } from "../view-store";
import { TrendChart, type TrendMeasure } from "./charts";
import {
  DoseResponse,
  GrowthByPractice,
  growthKnown,
  type DoseDots,
} from "./DoseResponse";
import { overviewOptions, practiceOptions } from "./org-api";
import { PracticeMap } from "./PracticeMap";
import styles from "./Org.module.css";

/** What the term says so far about practice and growth, as a title: only as
 * far as the interval allows, and never as a cause. */
const finding = (fit: Fit | null) =>
  !fit
    ? "Practice and growth"
    : fit.rLow > 0
      ? "Students who practiced more grew more"
      : fit.rHigh < 0
        ? "Students who practiced more grew less"
        : "Practice time and growth, no clear link yet";

/** `/school/$org/practice`, the Overview's second view: the term's practice
 * week by week, class by class, then whether more practice went with more
 * growth. The Overview says the short of it; this is the whole of it. */
export function PracticeScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  const session = currentSession();
  const overview = useQuery(overviewOptions(session, orgId));
  const practice = useQuery(practiceOptions(session, orgId));
  // The chart's measure, the rows' order and the dots: this screen's view
  // (view-store.ts).
  const [search, setSearch] = useScreenView<{
    chart: string;
    rows: string;
    dot: string;
  }>();
  const measure: TrendMeasure = measureOf(search.chart);
  const dots: DoseDots = search.dot === "classes" ? "classes" : "students";
  const view = overview.data;
  const data = practice.data;
  const target =
    summarize(data?.rows.map((row) => row.target) ?? [])?.median ?? 60;
  return (
    <OrgFrame orgId={orgId} nav="practice" title="Practice">
      {overview.isPending || practice.isPending ? (
        <LoadingScreen overlay />
      ) : !view || !data ? (
        <EmptyState
          title="Practice didn’t load"
          action={
            <Button
              variant="primary"
              onClick={() => {
                void overview.refetch();
                void practice.refetch();
              }}
            >
              Try again
            </Button>
          }
        >
          Check your connection, then try again.
        </EmptyState>
      ) : view.week.students === 0 ? (
        <EmptyState title="No practice yet">
          Each week shows here once students practice.
        </EmptyState>
      ) : (
        <div className={styles.overview}>
          <section aria-labelledby="practice-trend">
            <div className={styles.trendHead}>
              <h1 id="practice-trend" className={styles.practiceTitle}>
                {view.term.name === "Last 12 weeks"
                  ? "Practice, last 12 weeks"
                  : `Practice, ${view.term.name}`}
              </h1>
              <div className={styles.trendToggle}>
                {/* Governs the chart and the map under it. */}
                <Segmented
                  label="Show"
                  options={MEASURES}
                  value={measure}
                  compact
                  dense
                  onChange={(next) =>
                    setSearch({
                      chart: next === "problems" ? "problems" : undefined,
                    })
                  }
                />
              </div>
            </div>
            <TrendChart
              weeks={view.trend}
              today={view.today}
              measure={measure}
            />
          </section>
          {data.rows.length > 0 && (
            <>
              <section aria-labelledby="overview-practice">
                <h2 id="overview-practice" className={styles.sectionTitle}>
                  {data.rowKind === "class"
                    ? "Each class, week by week"
                    : "Each school, week by week"}
                </h2>
                <PracticeMap
                  data={data}
                  orgId={orgId}
                  measure={measure}
                  sort={search.rows}
                />
              </section>
              {/* Nothing until someone's growth is known. */}
              {data.dose.students.length > 0 && (
                <section aria-labelledby="overview-dose">
                  <h2 id="overview-dose" className={styles.sectionTitle}>
                    {finding(data.dose.studentFit)}
                  </h2>
                  {growthKnown(data) && (
                    <>
                      <p className={styles.growthLead}>
                        Grade levels grown this term, by how much a student
                        practices.
                      </p>
                      <GrowthByPractice data={data} />
                    </>
                  )}
                  <Disclosure
                    summary="Every student, and week by week"
                    defaultOpen={!growthKnown(data)}
                  >
                    <DoseResponse
                      data={data}
                      dots={dots}
                      onDots={(next) =>
                        setSearch({
                          dot: next === "classes" ? "classes" : undefined,
                        })
                      }
                      target={target}
                    />
                  </Disclosure>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </OrgFrame>
  );
}
