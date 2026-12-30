import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type {
  OverviewResponse,
  PracticeResponse,
} from "../../../../schools/org-contracts";
import { Button } from "../../../ui/Button";
import { CopyButton } from "../../../ui/CopyButton";
import { Dialog } from "../../../ui/Dialog";
import { Loading } from "../../../ui/Loading";
import { TextArea } from "../../../ui/TextField";
import { currentSession } from "../api";
import { orgStandingOptions } from "../standing/standing-api";
import { leaderNote } from "./leader-note";
import styles from "./Org.module.css";

const NOTE_MAX = 3000;
const canSend = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";

/** A leader's summary to read out or send: written from the term's figures,
 * theirs to change. Offered once there is a term to speak of
 * (leader-note.ts, `hasLeaderNote`). */
export function LeaderNote({
  view,
  practice,
  demo,
}: {
  view: OverviewResponse;
  practice: PracticeResponse | undefined;
  demo: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const levels = useQuery({
    ...orgStandingOptions(currentSession(), view.org.id),
    enabled: open,
  });
  const text = draft ?? leaderNote(view, practice, levels.data?.all, demo);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Write a summary
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={`${view.org.name}, in a few sentences`}
      >
        {/* The levels are one of its sentences: written whole, once. Without
            them (a read that failed) it says the rest. */}
        {levels.isPending ? (
          <Loading>Reading the levels</Loading>
        ) : (
          <div className={styles.note}>
            <TextArea
              label="Summary"
              rows={6}
              grows
              maxLength={NOTE_MAX}
              value={text}
              onChange={(event) => setDraft(event.target.value)}
            />
            <div className={styles.noteActions}>
              {canSend() && (
                <Button
                  variant="primary"
                  disabled={!text.trim()}
                  onClick={() =>
                    void navigator.share({ text }).catch((error: unknown) => {
                      // Closing the share sheet is a choice, not a failure.
                      if ((error as Error)?.name !== "AbortError")
                        console.error("The summary wasn’t sent", error);
                    })
                  }
                >
                  Send
                </Button>
              )}
              <CopyButton
                text={text}
                label="Copy summary"
                copied="Summary copied"
                primary={!canSend()}
              />
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
