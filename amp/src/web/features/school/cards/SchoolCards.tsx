import { useQueries } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  issuedCardsResource,
  type IssuedCards,
} from "../../../../schools/contracts";
import { request } from "../../../lib/api";
import { fetchPdf, paperFormat, savePdf } from "../../../lib/pdf-download";
import { PrintButton } from "../../../ui/PrintButton";
import { currentSession, refreshSchool } from "../api";
import { rosterOptions } from "../classes/api";
import styles from "./SchoolCards.module.css";

/** Every class's cards, one after another in one file. pdf-lib loads only
 * here, when someone prints. */
async function join(files: Blob[]) {
  if (files.length === 1) return files[0]!;
  const { PDFDocument } = await import("pdf-lib");
  const all = await PDFDocument.create();
  for (const file of files) {
    const source = await PDFDocument.load(await file.arrayBuffer());
    for (const page of await all.copyPages(source, source.getPageIndices()))
      all.addPage(page);
  }
  return new Blob([(await all.save()) as BlobPart], {
    type: "application/pdf",
  });
}

/**
 * Sign-in cards for everyone here who has none, in every class at once: one
 * PDF, each class on its own pages. A card someone holds is never replaced
 * from here (that is a class's Roster, one student or one class at a time),
 * so pressing it is always safe. The file stays on the button until the
 * screen closes, since a card's link is never shown twice.
 */
export function PrintSchoolCards({
  orgId,
  classIds,
  only,
  variant = "primary",
}: {
  orgId: string;
  classIds: readonly string[];
  /** Only these students, when the screen lists some of them. */
  only?: ReadonlySet<string>;
  variant?: "primary" | "secondary";
}) {
  const session = currentSession();
  const rosters = useQueries({
    queries: classIds.map((id) =>
      rosterOptions(session, { org: orgId, class: id }),
    ),
  });
  // Made but not yet in a file: a print that failed goes on from here.
  const made = useRef(new Map<string, IssuedCards>());
  const [file, setFile] = useState<{ blob: Blob; cards: number } | null>(null);
  const read = rosters.every((roster) => !roster.isPending);
  const waiting = rosters.flatMap(({ data }, index) => {
    const people =
      data?.canManage === true
        ? data.students.filter(
            (student) =>
              !student.cardIssuedAt && (!only || only.has(student.id)),
          )
        : [];
    return people.length
      ? [{ id: classIds[index]!, people: people.map(({ id }) => id) }]
      : [];
  });
  const missing = waiting.reduce((sum, { people }) => sum + people.length, 0);
  // Its room is kept while the rosters are read: nothing below it moves.
  if (!read) return <div className={styles.print} aria-busy="true" />;
  if (!file && !missing && !made.current.size)
    return rosters.some(({ data }) => data?.students.length) ? (
      <p className={`${styles.print} ${styles.note}`}>
        {only ? "They all have" : "Everyone has"} a sign-in card. A lost one is
        printed again from the class’s Roster.
      </p>
    ) : null;
  const print = async () => {
    const name = "amp-sign-in-cards.pdf";
    if (file) return savePdf({ blob: file.blob, name });
    for (const { id, people } of waiting) {
      if (made.current.has(id)) continue;
      made.current.set(
        id,
        await request(`/school/classes/${id}/cards`, issuedCardsResource, {
          token: session.token,
          body: { personIds: people, missingOnly: true },
        }),
      );
    }
    const sets = [...made.current].filter(([, set]) => set.cards.length);
    const files: Blob[] = [];
    for (const [id, set] of sets) {
      const { blob } = await fetchPdf({
        path: `/school/classes/${encodeURIComponent(id)}/cards.pdf`,
        token: session.token,
        body: {
          format: paperFormat(),
          cards: set.cards.map(({ personId, token }) => ({ personId, token })),
        },
        name,
      });
      files.push(blob);
    }
    const blob = await join(files);
    setFile({
      blob,
      cards: sets.reduce((sum, [, set]) => sum + set.cards.length, 0),
    });
    savePdf({ blob, name });
    await refreshSchool(session);
  };
  const count = file?.cards ?? missing;
  return (
    <div className={styles.print}>
      <PrintButton variant={variant} download={print}>
        {file
          ? "Download again"
          : `Print ${count === 1 ? "1 sign-in card" : `${count.toLocaleString("en-US")} sign-in cards`}`}
      </PrintButton>
      <p className={styles.note}>
        {file
          ? "Keep this file until the cards are handed out."
          : "A card signs a student in with no code. Each class starts a new page."}
      </p>
    </div>
  );
}
