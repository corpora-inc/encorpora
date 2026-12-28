import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from "pdf-lib";
import { ANSWER_KEY_ID } from "../../../../workbook/answer-key";

/** Joins many workbooks into one file off the main thread, so the progress grid
 * keeps moving. This file is its own chunk: pdf-lib loads only when a teacher
 * prints a stack. */
export type MergeRequest = { files: ArrayBuffer[] };
export type MergeResponse =
  | { ok: true; bytes: Uint8Array; pages: number }
  | { ok: false; message: string };

/** The page a workbook's answer key starts on; its page count when the file
 * doesn't say (it is then joined whole, as it is). */
function keyStart(source: PDFDocument): number {
  const all = source.getPageCount();
  const dests = source.catalog.lookupMaybe(PDFName.of("Dests"), PDFDict);
  const dest = dests?.lookupMaybe(PDFName.of(ANSWER_KEY_ID), PDFArray);
  const page = dest?.get(0);
  if (!(page instanceof PDFRef)) return all;
  const at = source.getPages().findIndex((entry) => entry.ref === page);
  return at > 0 ? at : all;
}

const post = (message: MergeResponse, transfer: Transferable[] = []) =>
  (
    self as unknown as {
      postMessage(message: MergeResponse, transfer: Transferable[]): void;
    }
  ).postMessage(message, transfer);

self.addEventListener("message", (event: MessageEvent<MergeRequest>) => {
  void (async () => {
    try {
      const merged = await PDFDocument.create();
      const sources = await Promise.all(
        event.data.files.map(async (file) => {
          const source = await PDFDocument.load(file);
          return { source, key: keyStart(source) };
        }),
      );
      // What students are handed first, then every answer key and results
      // page in the same order: no one takes a key out of a packet.
      for (const { source, key } of sources) {
        const pages = await merged.copyPages(
          source,
          source.getPageIndices().slice(0, key),
        );
        for (const page of pages) merged.addPage(page);
        // Printed on both sides, the next student still starts a new sheet.
        if (sources.length > 1 && pages.length % 2)
          merged.addPage([pages[0]!.getWidth(), pages[0]!.getHeight()]);
      }
      for (const { source, key } of sources) {
        const pages = await merged.copyPages(
          source,
          source.getPageIndices().slice(key),
        );
        for (const page of pages) merged.addPage(page);
      }
      const bytes = await merged.save();
      post({ ok: true, bytes, pages: merged.getPageCount() }, [
        bytes.buffer as ArrayBuffer,
      ]);
    } catch (error) {
      // The page shows the message; the worker's own log keeps the cause.
      console.error("Merging the workbook PDFs failed", error);
      post({
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  })();
});
