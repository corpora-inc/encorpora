import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type { PaymentHistoryItem } from "./contracts.js";
import { BillingError } from "../stripe/config.js";
export const paymentMoney = (minor: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    minor / 100,
  );
function date(value: string | number) {
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(new Date(typeof value === "number" ? value * 1000 : value)) +
    " UTC"
  );
}
/** Every input is a stored fact, so a record downloads the same each time. */
export async function paymentPdf(
  record: PaymentHistoryItem,
  adjustmentId?: string,
): Promise<Uint8Array> {
  const b = record.baseline;
  if (!b || record.status !== "verified")
    throw new BillingError("payment_record_requires_review");
  const selected = adjustmentId
    ? record.observations.findIndex((item) => item.id === adjustmentId)
    : -1;
  if (
    adjustmentId &&
    (selected < 0 ||
      (selected === 0 && !record.observations[0]?.refunds.length))
  )
    throw new BillingError("adjustment_not_found", 404);
  // When the recorded facts last changed: the first of the latest run of
  // observations with the same refunds (a review between two equal verified
  // observations adds one with nothing new). The record's own verification
  // time moves on every webhook replay; printing it would change the receipt.
  const latest = record.observations.length - 1;
  let since = latest;
  while (
    since > 0 &&
    JSON.stringify(record.observations[since - 1]!.refunds) ===
      JSON.stringify(record.observations[latest]!.refunds)
  )
    since--;
  const factsAsOf =
    record.observations[since]?.observedAt ??
    new Date(b.paidAt * 1000).toISOString();
  const document = await PDFDocument.create();
  document.setTitle(
    adjustmentId ? "Payment refund adjustment" : "Paid receipt",
  );
  document.setAuthor(b.profile.seller.legalName);
  document.setCreationDate(new Date(b.paidAt * 1000));
  document.setModificationDate(new Date(factsAsOf));
  const regular = await document.embedFont(StandardFonts.Helvetica),
    bold = await document.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.22, 0.2),
    muted = rgb(0.3, 0.35, 0.34);
  let page: PDFPage;
  let y = 0;
  const margin = 48,
    width = 508;
  function newPage() {
    if (document.getPageCount() >= 30)
      throw new BillingError("payment_document_too_large", 413);
    page = document.addPage([612, 792]);
    page.drawRectangle({
      x: margin,
      y: 748,
      width,
      height: 3,
      color: rgb(0.08, 0.43, 0.36),
    });
    y = 720;
    if (!b!.profile.livemode) {
      page.drawText("TEST PAYMENT — NO MONEY MOVED", {
        x: margin,
        y,
        size: 11,
        font: bold,
        color: ink,
      });
      y -= 28;
    }
  }
  function wrap(value: string, font: PDFFont, size: number, room = width) {
    const lines: string[] = [];
    for (const paragraph of value.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (font.widthOfTextAtSize(word, size) > room) {
          if (line) {
            lines.push(line);
            line = "";
          }
          let piece = "";
          for (const character of word) {
            if (font.widthOfTextAtSize(piece + character, size) > room) {
              lines.push(piece);
              piece = "";
            }
            piece += character;
          }
          line = piece;
        } else if (
          font.widthOfTextAtSize(line ? line + " " + word : word, size) > room
        ) {
          lines.push(line);
          line = word;
        } else line = line ? line + " " + word : word;
      }
      lines.push(line);
    }
    return lines;
  }
  function text(value: string, size = 11, strong = false, gap = 4) {
    const font = strong ? bold : regular;
    for (const line of wrap(value, font, size)) {
      if (y - size < 64) newPage();
      page.drawText(line, {
        x: margin,
        y,
        size,
        font,
        color: strong ? ink : muted,
      });
      y -= size * 1.2;
    }
    y -= gap;
  }
  /** One labelled fact: its lines, wrapped to a column. */
  type Fact = [label: string, value: string];
  const factLines = ([label, value]: Fact, room: number) => [
    ...wrap(label, bold, 9, room).map((line) => [line, true] as const),
    ...wrap(value, regular, 10.5, room).map((line) => [line, false] as const),
  ];
  const lineHeight = (strong: boolean) => (strong ? 11 : 13);
  /** Facts two to a row, each column drawn whole (it reads in order as text). */
  function grid(facts: Fact[]) {
    const gutter = 24,
      room = (width - gutter) / 2;
    for (let at = 0; at < facts.length; at += 2) {
      const row = facts.slice(at, at + 2).map((fact) => factLines(fact, room));
      const height = Math.max(
        ...row.map((lines) =>
          lines.reduce((sum, [, strong]) => sum + lineHeight(strong), 0),
        ),
      );
      if (y - height < 64) newPage();
      row.forEach((lines, column) => {
        let at = y;
        for (const [line, strong] of lines) {
          page.drawText(line, {
            x: margin + column * (room + gutter),
            y: at,
            size: strong ? 9 : 10.5,
            font: strong ? bold : regular,
            color: strong ? ink : muted,
          });
          at -= lineHeight(strong);
        }
      });
      y -= height + 8;
    }
  }
  function field(label: string, value: string) {
    const lines = factLines([label, value], width);
    if (y - Math.min(lines.length, 3) * 13 < 64) newPage();
    for (const [line, strong] of lines) {
      if (y - 11 < 64) newPage();
      page.drawText(line, {
        x: margin,
        y,
        size: strong ? 9 : 10.5,
        font: strong ? bold : regular,
        color: strong ? ink : muted,
      });
      y -= lineHeight(strong);
    }
    y -= 8;
  }
  /** A name as printed: the stored name, or why it isn't. */
  function identity(name: string | undefined) {
    if (!name)
      return "Not recorded; contact purchase support for name evidence.";
    // Preserve Unicode identity in the baseline; never transliterate a name.
    try {
      regular.encodeText(name);
      return name;
    } catch {
      return "Name recorded; this PDF font cannot display it. Contact purchase support for name evidence.";
    }
  }
  // A program's reviewer reads the top of page one: who sold what to whom,
  // the amount and the proof of payment. Long references and the fine print
  // follow, small. Every fact the receipt has always carried is still here.
  newPage();
  text(adjustmentId ? "Refund adjustment" : "Paid receipt", 22, true, 10);
  // Stripe's invoice number when it was captured; older records carry only
  // the invoice id, which then is the number.
  grid([
    ["Invoice number", b.invoiceNumber ?? b.invoiceId],
    ["Date paid", date(b.paidAt)],
    [
      "Seller",
      [
        b.profile.seller.legalName,
        ...b.profile.seller.address,
        b.profile.seller.supportEmail,
      ].join("\n"),
    ],
    ...(record.studentName
      ? [["Student name", identity(record.studentName)] as Fact]
      : []),
  ]);
  field(
    "Purchase",
    `${b.profile.product.title}\n${b.profile.product.description}\nSKU: ${b.profile.sku} · Quantity: 1 · Item amount before tax: ${paymentMoney(b.preTaxMinor)}\nPurchased term: ${date(b.periodStart)} to ${date(b.periodEnd)} (end exclusive)`,
  );
  // Verified invoices contain exactly one catalog item. The gateway and
  // normalizer reject discounts, shipping, credits and additional invoice
  // lines before a baseline is stored. These zeros are that invariant, not
  // estimates inferred from the current catalog price.
  if (y < 150) newPage();
  text(`Subtotal before tax: ${paymentMoney(b.preTaxMinor)}`, 10.5, false, 2);
  text(
    `Tax: ${paymentMoney(b.tax.reduce((sum, item) => sum + item.amountMinor, 0))}`,
    10.5,
    false,
    2,
  );
  text("Discounts: $0.00 · Additional fees: $0.00", 10.5, false, 4);
  text(`Total paid (USD): ${paymentMoney(b.paidMinor)}`, 15, true, 10);
  const refunds = record.observations.at(-1)?.refunds ?? [];
  if (!adjustmentId && refunds.length) {
    text(
      `Successful refunds: ${paymentMoney(record.successfulRefundMinor!)}`,
      10.5,
      true,
      2,
    );
    text(
      `Net recorded payment: ${paymentMoney(record.netPaidMinor!)}`,
      13,
      true,
      10,
    );
  }
  grid([
    ["Paying customer (finalized invoice)", identity(b.invoiceCustomerName)],
    ...(b.billingName
      ? [["Payment method billing name", identity(b.billingName)] as Fact]
      : []),
    [
      "Payment method",
      b.paymentMethod
        ? b.paymentMethod.replaceAll("_", " ") +
          (b.cardLast4 ? ` ending in ${b.cardLast4}` : "")
        : "Not recorded; contact purchase support for payment-method evidence.",
    ],
    [
      b.paymentMethod === "card" ? "Card transaction ID" : "Transaction ID",
      b.chargeId,
    ],
  ]);
  if (adjustmentId) {
    const observation = record.observations[selected]!,
      prior = record.observations[selected - 1] ?? { refunds: [] };
    field(
      "Linked adjustment",
      `${observation.id}\nOriginal payment record: ${record.id}\nObserved ${date(observation.observedAt)}`,
    );
    const changed = observation.refunds.filter(
      (item) =>
        JSON.stringify(prior.refunds.find((old) => old.id === item.id)) !==
        JSON.stringify(item),
    );
    for (const refund of changed) {
      const old = prior.refunds.find((item) => item.id === refund.id);
      field(
        `Refund ${refund.id}`,
        `${paymentMoney(refund.amountMinor)} · ${old ? old.status + " to " : ""}${refund.status}\nProvider created: ${date(refund.created)}`,
      );
    }
    text(
      "Only refunds marked succeeded reduce net payment. A later failure is a correction to the earlier observation, not a second charge. Provider creation time is not the time funds reached a bank. No proportional tax refund is inferred.",
      9,
    );
  } else {
    for (const refund of refunds)
      field(
        `Refund ${refund.id}`,
        `${paymentMoney(refund.amountMinor)} · ${refund.status}\nProvider created: ${date(refund.created)}`,
      );
    if (refunds.length)
      text(
        "Refund statuses reflect the last verified observation, not a promise of bank settlement. Linked adjustment documents are available in purchase history.",
        9,
      );
  }
  // The small print: references, when the facts were recorded, support,
  // and what this record is and is not.
  y -= 4;
  text(
    [
      `References: payment record ${record.id}${b.invoiceNumber ? ` · invoice ID ${b.invoiceId}` : ""} · learner reference ${record.learnerReference ?? "not assigned at purchase"}.`,
      adjustmentId
        ? `Recorded facts as of ${date(factsAsOf)}.`
        : `${refunds.length ? "Recorded facts" : "No refunds recorded"} as of ${date(factsAsOf)}.`,
      `Support: ${b.profile.seller.supportUrl} · Privacy: ${b.profile.seller.privacyUrl}`,
      "A record of verified payment facts. Not a tax form, funding approval, or guarantee of reimbursement. The purchased term records the invoice period. Permission to learn also requires active parent consent and an eligible learner profile. Program administrators and tax authorities set their own documentation and eligibility requirements. This record does not certify that this product qualifies.",
    ].join("\n"),
    8,
    false,
    0,
  );
  document
    .getPages()
    .forEach((p, index) =>
      p.drawText(
        `${adjustmentId ? "Adjustment" : "Payment"} | ${record.id} | ${index + 1}/${document.getPageCount()}`,
        { x: margin, y: 32, size: 8, font: regular, color: muted },
      ),
    );
  return document.save();
}
