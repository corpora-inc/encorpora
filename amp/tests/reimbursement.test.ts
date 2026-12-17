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
    /Description\s+Qty\s+Amount/,
    /Subtotal before tax\s+\$111\.11/,
    /Discounts\s+\$0\.00/,
    /Additional fees\s+\$0\.00/,
    /Tax\s+\$8\.89/,
    /Total paid \(USD\)\s+\$120\.00/,
  ])
    if (typeof expected === "string")
      assert.ok(text.includes(expected), expected);
    else assert.match(text, expected);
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
      "Total paid (USD)",
      "$120.00",
      "Card transaction ID",
      "ch_synthetic",
      "card ending in 4242",
      "Discounts",
      "Additional fees",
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
/** Each word pdftotext finds on page one, with its box. */
async function pdfWords(bytes: Uint8Array) {
  const directory = await mkdtemp(join(tmpdir(), "amp-receipt-words-"));
  try {
    const path = join(directory, "receipt.pdf");
    await writeFile(path, bytes);
    const html = execFileSync(
      "pdftotext",
      ["-bbox", "-f", "1", "-l", "1", path, "-"],
      {
        encoding: "utf8",
      },
    );
    return [
      ...html.matchAll(
        /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g,
      ),
    ].map(([, x0, y0, x1, y1, word]) => ({
      x0: Number(x0),
      y0: Number(y0),
      x1: Number(x1),
      y1: Number(y1),
      word: word!.replaceAll("&amp;", "&"),
    }));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
test("a receipt reads as an invoice: header facts, a line-item table, money on one column edge and a payment panel", async () => {
  const record = structuredClone(syntheticPaymentRecord);
  record.studentName = "Élodie Muñoz";
  record.baseline!.invoiceNumber = "SYNTH-0001";
  record.baseline!.billingName = "Paying Parent";
  record.baseline!.cardLast4 = "4242";
  const bytes = await paymentPdf(record);
  const text = await pdfText(bytes);
  // The invoice number and date paid share the header, beside the title.
  assert.match(
    text,
    /Invoice number\s+Date paid\s*\nPaid receipt\s+PAID\s+SYNTH-0001\s+Jan 1, 2026/,
  );
  assert.match(text, /Seller\s+Student name/);
  assert.match(text, /Description\s+Qty\s+Amount/);
  assert.match(text, /Payment method\s+Payment method billing name/);
  assert.match(text, /Card transaction ID\s+Date paid/);
  // A plain range for the term.
  assert.equal(text.includes("end exclusive"), false);
  assert.match(text, /Purchased term: Jan 1, 2026, [^\n]+ to Jan 1, 2027/);
  // Every amount, the line item's and each total, ends on one edge.
  const words = await pdfWords(bytes);
  const money = words.filter((item) => /^\$\d/.test(item.word));
  assert.ok(money.length >= 6, String(money.length));
  for (const item of money)
    assert.ok(Math.abs(item.x1 - money[0]!.x1) < 0.01, JSON.stringify(item));
  // Nothing runs off the page's margins.
  for (const item of words) {
    assert.ok(item.x0 >= 53 && item.x1 <= 559, JSON.stringify(item));
    assert.ok(item.y0 >= 20 && item.y1 <= 772, JSON.stringify(item));
  }
});
test("long names and wording stay whole and inside the page", async () => {
  const record = structuredClone(syntheticPaymentRecord);
  record.observations = [record.observations[0]!];
  record.successfulRefundMinor = 0;
  record.netPaidMinor = record.baseline!.paidMinor;
  // 60 characters, one word of them longer than the column at full size.
  record.studentName =
    "Maximiliana Alexandra Wolfeschlegelsteinhausen-Bergdorffson";
  record.baseline!.billingName = record.studentName;
  record.baseline!.profile.product = {
    title: ("Title" + " extensive reviewed wording".repeat(10)).slice(0, 180),
    description: (
      "Description" + " extensive reviewed wording".repeat(10)
    ).slice(0, 180),
  };
  const bytes = await paymentPdf(record);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
  const words = await pdfWords(bytes);
  assert.ok(
    words.some((item) => item.word === "Wolfeschlegelsteinhausen-Bergdorffson"),
  );
  for (const item of words) {
    assert.ok(item.x0 >= 53 && item.x1 <= 559, JSON.stringify(item));
    assert.ok(item.y0 >= 20 && item.y1 <= 772, JSON.stringify(item));
  }
  // The title and a long invoice id beside it do not overlap, on the
  // receipt or the refund adjustment.
  const longId = structuredClone(syntheticPaymentRecord);
  longId.baseline!.invoiceId = "in_1PqRsTuVwXyZaBcDeFgHiJkLmN";
  for (const adjustment of [undefined, longId.observations[1]!.id]) {
    const header = (
      await pdfWords(await paymentPdf(longId, adjustment))
    ).filter((item) => item.y0 > 80 && item.y1 < 140);
    const id = header.find((item) => item.word === longId.baseline!.invoiceId);
    assert.ok(id, "invoice id in the header");
    for (const item of header)
      if (item.x0 < id.x0)
        assert.ok(item.x1 < id.x0 - 8, JSON.stringify([item, id]));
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
