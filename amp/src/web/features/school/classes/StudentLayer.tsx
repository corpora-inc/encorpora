import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { reportable } from "../../../../learning/level-check";
import { Button } from "../../../ui/Button";
import { PrintButton } from "../../../ui/PrintButton";
import { nativeRuntime } from "../../../native-runtime";
import { downloadPdf, paperFormat } from "../../../lib/pdf-download";
import { LayerWait } from "../../../nav/LayerWait";
import { Sheet } from "../../../ui/Sheet";
import { work } from "../../../nav/entities";
import { layerScope, seedLayers } from "../../../nav/layer-store";
import { currentSession, orgOptions } from "../api";
import { TransferSheet, useCanMove } from "../org/TransferSheet";
import { ShareWithFamily } from "../../schools/ShareWithFamily";
import { shareOptions } from "../../schools/share-api";
import { TryAsStudent } from "../../profiles/TryAsStudent";
import { useStaffSession } from "./api";
import { familyNote } from "./family-note";
import { RecordNow, StudentSections } from "./StudentSections";
import { studentRecordOptions, todayOptions } from "./teacher-api";
import { ClassInsights } from "./today/ClassInsights";
import { LoadFailed } from "./teacher-shared";
import styles from "./Teacher.module.css";

/** One student, as a layer over any class or school page (nav/LayerHost):
 * their whole record in one column, with trying their level and printing.
 * Their answers and skills open over it in turn. */
export function StudentLayer({
  org,
  student,
  open,
  onClose,
  back,
  school = false,
}: {
  org: string;
  student: string;
  /** Under a full-screen layer (an answer) the sheet waits closed. */
  open: boolean;
  onClose: () => void;
  /** The layer under this one, where X returns. */
  back?: string;
  /** Over a school's page (not a class's): the admin's move to another
   * school too. */
  school?: boolean;
}) {
  const session = useStaffSession();
  const record = useQuery(studentRecordOptions(session, student));
  const data = record.data;
  // Over a school's page, an admin can also move the student to another
  // school of the district.
  const can = useQuery({
    ...orgOptions(currentSession(), org),
    enabled: school,
  }).data?.can;
  const canMove = useCanMove(
    student,
    school && can?.includes("students.transfer") === true,
  );
  // The action row's "Share with family" depends on its own query. The record
  // waits for it, so the button is in the row when the row first paints and
  // nothing below it moves (the same query ShareWithFamily reads from cache).
  const share = useQuery(shareOptions(currentSession(), student));
  const sharePending = share.isPending && share.fetchStatus !== "idle";
  // On a class's own screens, its teacher can ask AMP about this student: the
  // class's Today says who may. The row waits for it as for the share above.
  const { class: classId } = useParams({ strict: false }) as {
    class?: string;
  };
  const today = useQuery({
    ...todayOptions(session, { org, class: classId ?? "" }),
    enabled: !school && !!classId && !nativeRuntime,
    refetchOnMount: false,
  });
  const askPending = today.isPending && today.fetchStatus !== "idle";
  const asks = today.data?.canAskRecords ? today.data : null;
  const [moving, setMoving] = useState(false);
  const navigate = useNavigate();
  return (
    <Sheet
      open={open}
      tall
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={data?.student.name ?? "Student"}
      back={back}
      description={
        data ? data.classes.map((entry) => entry.name).join(", ") : undefined
      }
      returnFocus={() =>
        document.querySelector<HTMLElement>(
          `[data-map-student="${student}"], [data-entity-student="${student}"]`,
        )
      }
    >
      {!data || sharePending || askPending ? (
        !data && record.isError ? (
          <LoadFailed
            what="This record"
            onRetry={() => void record.refetch()}
          />
        ) : (
          <LayerWait />
        )
      ) : (
        <div className={styles.sheetRecord} data-map-student-record={student}>
          <RecordNow data={data} />
          <div className={styles.recordAction}>
            {/* One parent's link, for whoever the server lets share it. */}
            <ShareWithFamily
              student={data.student.id}
              first={data.student.first}
              note={(link) => familyNote(data, link)}
            />
            {asks && <ClassInsights today={asks} student={data.student} />}
            {canMove && (
              <Button variant="quiet" onClick={() => setMoving(true)}>
                Move to another school
              </Button>
            )}
            {/* A progress report once there is progress to report. */}
            {reportable(data.level) && (
              <PrintButton
                variant="quiet"
                download={() =>
                  downloadPdf({
                    path: `/school/students/${encodeURIComponent(data.student.id)}/record.pdf?format=${paperFormat()}`,
                    token: currentSession().token,
                    name: "amp-progress-report.pdf",
                  })
                }
              >
                Print progress report
              </PrintButton>
            )}
          </div>
          <StudentSections
            data={data}
            org={org}
            single
            workPath={(attempt) => work(data.student.id, attempt)}
          />
          <div className={styles.recordAction}>
            <TryAsStudent personId={data.student.id} />
          </div>
        </div>
      )}
      {canMove && data && (
        <TransferSheet
          studentId={student}
          name={data.student.name}
          open={moving}
          onOpenChange={setMoving}
          onMoved={(to) => {
            setMoving(false);
            // The student goes with the move: their record, over their new
            // school's Students.
            seedLayers(layerScope(`/school/${to.id}/students`, undefined), [
              { kind: "student", id: student },
            ]);
            void navigate({
              to: "/school/$org/students",
              params: { org: to.id },
            } as never);
          }}
        />
      )}
    </Sheet>
  );
}
