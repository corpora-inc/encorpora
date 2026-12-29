import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSessionOrNull } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { TextArea, TextField } from "../../ui/TextField";
import { Toast } from "../../ui/Toast";
import { CopyButton } from "../../ui/CopyButton";
import { shareOptions, useShareChange } from "./share-api";
import styles from "./ShareWithFamily.module.css";

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

const canSend = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const sendOut = (what: ShareData) =>
  void navigator.share(what).catch((error: unknown) => {
    // Closing the share sheet is a choice, not a failure.
    if ((error as Error)?.name !== "AbortError")
      console.error("The family link could not be shared", error);
  });

/** A longer note than any record writes, with room for the teacher's own. */
const NOTE_MAX = 2000;

/** What a teacher sends one student's family: a note already written from the
 * record, theirs to change, and a read-only link to make, copy and revoke. It
 * shows only for someone who can, and only for a student a link would show
 * something about. */
export function ShareWithFamily({
  student,
  first,
  note,
}: {
  student: string;
  first: string;
  /** The note from the record, with the link's line once there is a link. */
  note?: (link?: string) => string;
}) {
  const session = useSessionOrNull();
  const state = useQuery(shareOptions(session, student));
  const change = useShareChange(session, student);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  // Theirs once they type; until then it follows the record and the link.
  const [draft, setDraft] = useState<string | null>(null);
  const data = state.data;
  const written = draft ?? note?.(data?.link?.url) ?? "";
  // A note keeps its place when a teacher empties it to write their own.
  const writes = !!note && (draft !== null || written !== "");
  if (!data?.canManage || (!data.available && !data.link)) return null;
  const send = (what: "make" | "revoke") =>
    change.mutate(what, {
      onError: (failure) => {
        console.error("The family link didn’t change", failure);
        setError(
          what === "make"
            ? "The link wasn’t made. Check your connection and try again."
            : "The link is still active. Check your connection and try again.",
        );
      },
    });
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Share with family
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={`Share ${first}’s progress`}
      >
        <div className={styles.body}>
          {writes && (
            <div className={styles.noteToFamily}>
              <TextArea
                label="Note to the family"
                rows={6}
                grows
                maxLength={NOTE_MAX}
                value={written}
                onChange={(event) => setDraft(event.target.value)}
              />
              <div className={styles.actions}>
                {canSend() && (
                  <Button
                    variant="primary"
                    disabled={!written.trim()}
                    onClick={() => sendOut({ text: written })}
                  >
                    Send note
                  </Button>
                )}
                <CopyButton
                  text={written}
                  label="Copy note"
                  copied="Note copied"
                  primary={!canSend()}
                />
              </div>
            </div>
          )}
          <p>
            {writes ? "A family link shows" : "Shows"} {first}’s levels, time,
            skills and any final grades you’ve entered. Anyone with the link can
            open it, without signing in.
          </p>
          {data.link ? (
            <>
              <TextField
                label="Family link"
                readOnly
                value={data.link.url}
                onFocus={(event) => event.target.select()}
              />
              <div className={styles.actions}>
                {/* On a phone, straight into a message to the parent. */}
                {canSend() && (
                  <Button
                    variant={writes ? "secondary" : "primary"}
                    onClick={() => sendOut({ url: data.link!.url })}
                  >
                    Send link
                  </Button>
                )}
                <CopyButton
                  text={data.link.url}
                  label="Copy link"
                  copied="Link copied"
                  primary={!writes && !canSend()}
                />
                <Button
                  variant="quiet"
                  aria-busy={change.isPending}
                  disabled={change.isPending}
                  onClick={() => send("revoke")}
                >
                  Revoke link
                </Button>
              </div>
              {data.link.expiresAt && (
                <p className={styles.note}>
                  It works until {longDate(data.link.expiresAt)}, and stops when
                  you revoke it or {first} leaves the class.
                </p>
              )}
            </>
          ) : (
            <div className={styles.actions}>
              <Button
                variant={writes ? "secondary" : "primary"}
                aria-busy={change.isPending}
                disabled={change.isPending}
                onClick={() => send("make")}
              >
                Make a link
              </Button>
            </div>
          )}
        </div>
      </Dialog>
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}
