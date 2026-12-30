import type { OneRosterFiles } from "../../../schools/sources/oneroster";
import { readTable, type Table } from "../../../schools/sources/csv";

/** What a roster file holds, read on this device: nothing is sent. */
export type RosterFile =
  | { kind: "tables"; sheets: { name: string; table: Table }[] }
  | { kind: "oneroster"; files: OneRosterFiles }
  /** It can’t be used, and what to do instead. */
  | { kind: "problem"; message: string };

const problem = (message: string): RosterFile => ({ kind: "problem", message });

/** An Excel, CSV or OneRoster file as a school might have it. A file that is
 * none of them says so; one that breaks its reader throws. */
export async function readRosterFile(file: File): Promise<RosterFile> {
  if (file.size > 10 * 1024 * 1024)
    return problem("Choose a roster file smaller than 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.xlsx$/i.test(file.name)) {
    const { readExcelRoster } = await import("../../../schools/sources/excel");
    const sheets = await readExcelRoster(bytes);
    return sheets.length
      ? { kind: "tables", sheets }
      : problem("That workbook has no roster rows.");
  }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const { isOneRoster, readOneRosterZip } =
      await import("../../../schools/sources/oneroster");
    const files = readOneRosterZip(bytes);
    return isOneRoster(files)
      ? { kind: "oneroster", files }
      : problem(
          "That ZIP isn’t a OneRoster export: it needs users.csv, classes.csv and enrollments.csv. A spreadsheet saved as CSV also works.",
        );
  }
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  const text = new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(bytes);
  if (text.startsWith("{") || /\u0000/.test(text.slice(0, 500)))
    return problem(
      "That file can’t be read as a roster. In your spreadsheet, choose Save As, then CSV.",
    );
  return {
    kind: "tables",
    sheets: [{ name: file.name, table: readTable(text) }],
  };
}
