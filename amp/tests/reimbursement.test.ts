import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import {
  reimbursementProgramsSchema,
  receiptRequestSchema,
  receiptFields,
  studentNameSchema,
} from "../src/billing/evidence/reimbursement.js";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { paymentPdf } from "../src/billing/evidence/pdf.js";
import { syntheticPaymentRecord } from "./payment-evidence-fixtures.js";

test("program configuration permits only supported receipt fields and safe instruction links", () => {
  const entry = {
    id: "fixture-program",
    state: "AZ",
    programName: "Synthetic program",
    officialUrl: "https://example.test/rules",
    requiredFields: Object.keys(receiptFields),
  };
  assert.equal(reimbursementProgramsSchema.parse([entry]).length, 1);
  for (const change of [
    { officialUrl: "javascript:alert(1)" },
    { officialUrl: "not a url" },
    { officialUrl: "https://user:pass@example.test" },
    { requiredFields: ["bankAccount"] },
    { state: "Arizona" },
  ])
    assert.equal(
      reimbursementProgramsSchema.safeParse([{ ...entry, ...change }]).success,
      false,
    );
  assert.equal(
    reimbursementProgramsSchema.safeParse([entry, entry]).success,
    false,
  );
});
test("a student name is explicit, bounded and supported by the PDF font", () => {
  for (const name of [
    "Jo Example",
    "Élodie Muñoz",
    "Šimon Žák",
    "Œuvre",
    "E\u0301lodie",
  ])
    assert.ok(studentNameSchema.safeParse(name).success, name);
  for (const name of ["测试", "name\nforged field", "a".repeat(121), "", "   "])
    assert.equal(studentNameSchema.safeParse(name).success, false, name);
  // Older clients still send a per-download name; it is accepted and ignored.
  assert.ok(
    receiptRequestSchema.safeParse({ learnerName: "Jo Example" }).success,
  );
});
test("accepted printable repertoire agrees with the PDF font and composes accents", async () => {
  const font = await (
    await PDFDocument.create()
  ).embedFont(StandardFonts.Helvetica);
  for (const point of [
    ...Array.from({ length: 256 }, (_, i) => i),
    ...Array.from({ length: 512 }, (_, i) => i + 256),
    ...Array.from({ length: 256 }, (_, i) => i + 0x2000),
  ]) {
    const character = String.fromCodePoint(point);
    const parsed = studentNameSchema.safeParse(`A${character}`);
    if (parsed.success) assert.doesNotThrow(() => font.encodeText(parsed.data));
  }
  assert.equal(studentNameSchema.parse("E\u0301lodie"), "Élodie");
  for (const studentName of ["Šimon Žák", "Œuvre", "Élodie"])
    await paymentPdf({ ...syntheticPaymentRecord, studentName });
});
/** The PDF's text, laid out, or in drawing order ("raw": each column whole). */
function pdfText(
  bytes: Uint8Array,
  mode: "layout" | "raw" = "layout",
): Promise<string> {
  return (async () => {
    const directory = await mkdtemp(join(tmpdir(), "amp-reimbursement-"));
    try {
      const path = join(directory, "receipt.pdf");
      await writeFile(path, bytes);
      return execFileSync("pdftotext", [`-${mode}`, path, "-"], {
        encoding: "utf8",
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  })();
}
test("a paid receipt prints the stored student name, invoice number and card transaction ID, the same on every download", async () => {
  const record = structuredClone(syntheticPaymentRecord);
  record.baseline!.invoiceCustomerName = "Invoice Parent";
  record.baseline!.billingName = "Paying Parent";
  record.baseline!.cardLast4 = "4242";
  record.baseline!.invoiceNumber = "SYNTH-0001";
  record.studentName = "Élodie Muñoz";
  const before = JSON.stringify(record);
  const first = await paymentPdf(record);
  assert.equal(JSON.stringify(record), before);
  // A later webhook replay moves the record's verification time and
  // nothing else, and an observation with the same facts after a passing
  // review adds nothing new: the receipt does not change.
  assert.deepEqual(
    first,
    await paymentPdf({
      ...record,
      observedAt: "2026-12-06T09:00:00.000Z",
      observations: [
        ...record.observations,
        {
          ...structuredClone(record.observations.at(-1)!),
          id: "9a3c1f4e-6b2d-4e8a-9f1c-2d3e4f5a6b7c",
          observedAt: "2026-12-06T09:00:00.000Z",
        },
      ],
    }),
  );
  const text = await pdfText(first);
  for (const expected of [
    "Paid receipt",
    "Student name",
    "Élodie Muñoz",
    "Invoice number",
    "SYNTH-0001",
    "Card transaction ID",
    "ch_synthetic",
    "in_synthetic",
    "Invoice Parent",
    "Payment method billing name",
    "Paying Parent",
    "card ending in 4242",
    "Synthetic Éducation Company",
    "100 Example Street",
    "Jan 1, 2026",
    "Jan 1, 2027",
    "Quantity: 1",
    "Subtotal before tax: $111.11",
    "Discounts: $0.00",
    "Additional fees: $0.00",
    "Tax: $8.89",
    "Total paid (USD): $120.00",
  ])
    assert.ok(text.includes(expected), expected);
  for (const absent of ["entered by parent", "Learner name"])
    assert.equal(text.includes(absent), false, absent);
  // The adjustment for a refund names the same student.
  assert.ok(
    (
      await pdfText(await paymentPdf(record, record.observations[1]!.id))
    ).includes("Élodie Muñoz"),
  );
});
test("a single-item paid receipt is one page, with the student, item, total and proof of payment on it", async () => {
  const long = (prefix: string) =>
    (prefix + " extensive reviewed wording".repeat(10)).slice(0, 180);
  for (const product of [
    syntheticPaymentRecord.baseline!.profile.product,
    { title: long("Title"), description: long("Description") },
  ]) {
    const record = structuredClone(syntheticPaymentRecord);
    record.observations = [record.observations[0]!];
    record.successfulRefundMinor = 0;
    record.netPaidMinor = record.baseline!.paidMinor;
    record.studentName = "Élodie Muñoz";
    record.baseline!.invoiceNumber = "SYNTH-0001";
    record.baseline!.invoiceCustomerName = "Invoice Parent";
    record.baseline!.billingName = "Paying Parent";
    record.baseline!.cardLast4 = "4242";
    record.baseline!.profile.product = product;
    const bytes = await paymentPdf(record);
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
    const text = await pdfText(bytes);
    for (const expected of [
      "Student name",
      "Élodie Muñoz",
      "Invoice number",
      "SYNTH-0001",
      product.title.slice(0, 40),
      "Total paid (USD): $120.00",
      "Card transaction ID",
      "ch_synthetic",
      "card ending in 4242",
      "Discounts: $0.00",
      "Additional fees: $0.00",
      "No refunds",
      record.id,
      "learner-synthetic-reference",
      "https://example.test/support",
    ])
      assert.ok(text.includes(expected), expected);
    // The money comes before the small print.
    assert.ok(
      text.indexOf("Total paid") < text.indexOf("learner-synthetic-reference"),
    );
  }
});
test("a receipt without a stored name or invoice number labels what it has", async () => {
  const record = structuredClone(syntheticPaymentRecord);
  const text = await pdfText(await paymentPdf(record), "raw");
  assert.equal(text.includes("Student name"), false);
  assert.match(text, /Invoice number\s+in_synthetic/);
  assert.match(text, /Card transaction ID\s+ch_synthetic/);
  delete record.baseline!.paymentMethod;
  const legacy = await pdfText(await paymentPdf(record), "raw");
  assert.ok(legacy.includes("Not recorded"));
  assert.match(legacy, /Transaction ID\s+ch_synthetic/);
});

test("unsupported billing-name glyphs remain intact in evidence and do not corrupt receipts", async () => {
  const record = structuredClone(syntheticPaymentRecord);
  record.baseline!.billingName = "测试";
  const before = JSON.stringify(record);
  const directory = await mkdtemp(join(tmpdir(), "amp-unicode-billing-"));
  try {
    const path = join(directory, "receipt.pdf");
    await writeFile(path, await paymentPdf(record));
    const text = execFileSync("pdftotext", [path, "-"], { encoding: "utf8" });
    assert.ok(text.includes("this PDF font cannot display it"));
    assert.equal(JSON.stringify(record), before);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
