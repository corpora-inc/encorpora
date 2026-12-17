import {
  PDFDocument,
  StandardFonts,
  rgb,
  LineCapStyle,
  setCharacterSpacing,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type { PaymentHistoryItem } from "./contracts.js";
import { BillingError } from "../stripe/config.js";
export const paymentMoney = (minor: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    minor / 100,
  );
function date(value: string | number, zone = true) {
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(new Date(typeof value === "number" ? value * 1000 : value)) +
    (zone ? " UTC" : "")
  );
}
/** The app's palette (web/ui/tokens.css, light): ink, primary, muted text,
 * hairline and strong borders, and the sunken surface's warm tint. */
const hex = (value: string) =>
  rgb(
    parseInt(value.slice(1, 3), 16) / 255,
    parseInt(value.slice(3, 5), 16) / 255,
    parseInt(value.slice(5, 7), 16) / 255,
  );
const ink = hex("#183e3a"),
  primary = hex("#1f5f55"),
  muted = hex("#4c625b"),
  hairline = hex("#e2e5da"),
  strong = hex("#78887f"),
  tint = hex("#f3f2ea");
/** The AMP wave (web/ui/WaveMark.tsx), drawn as the app draws it. */
const WAVE = "M1 14C5 0 9 0 13 14S21 28 25 14S33 0 37 14S41 28 43 14";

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
  let page!: PDFPage;
  let y = 0;
  const left = 54,
    right = 558,
    width = right - left,
    bottom = 64,
    // The amount column's right edge, shared by the line item and totals.
    amountEdge = right - 12;

  // The drawn width: pdf-lib's own width applies kerning that drawText does
  // not, so a right-aligned line would overshoot its edge.
  const widthOf = (value: string, font: PDFFont, size: number) =>
    [...value].reduce(
      (sum, character) => sum + font.widthOfTextAtSize(character, size),
      0,
    );
  function wrap(value: string, font: PDFFont, size: number, room = width) {
    const lines: string[] = [];
    for (const paragraph of value.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (widthOf(word, font, size) > room) {
          if (line) {
            lines.push(line);
            line = "";
          }
          let piece = "";
          for (const character of word) {
            if (widthOf(piece + character, font, size) > room) {
              lines.push(piece);
              piece = "";
            }
            piece += character;
          }
          line = piece;
        } else if (
          widthOf(line ? line + " " + word : word, font, size) > room
        ) {
          lines.push(line);
          line = word;
        } else line = line ? line + " " + word : word;
      }
      lines.push(line);
    }
    return lines;
  }
  type Style = {
    size: number;
    font: PDFFont;
    color: ReturnType<typeof rgb>;
    spacing?: number;
  };
  const body: Style = { size: 10, font: regular, color: ink };
  const small: Style = { size: 8.5, font: regular, color: muted };
  const label: Style = { size: 7.5, font: bold, color: muted, spacing: 0.25 };
  const measure = (value: string, style: Style) =>
    widthOf(value, style.font, style.size) +
    (style.spacing ?? 0) * ([...value].length - 1);
  /** One line at `x`; "end" aligns its right edge there. */
  function draw(
    value: string,
    x: number,
    at: number,
    style: Style,
    align: "start" | "end" | "center" = "start",
  ) {
    const offset =
      align === "end"
        ? measure(value, style)
        : align === "center"
          ? measure(value, style) / 2
          : 0;
    if (style.spacing) page.pushOperators(setCharacterSpacing(style.spacing));
    page.drawText(value, {
      x: x - offset,
      y: at,
      size: style.size,
      font: style.font,
      color: style.color,
    });
    if (style.spacing) page.pushOperators(setCharacterSpacing(0));
  }
  const lead = (style: Style) => style.size * 1.35;
  const rule = (at: number, from = left, to = right, thickness = 0.6) =>
    page.drawLine({
      start: { x: from, y: at },
      end: { x: to, y: at },
      thickness,
      color: thickness > 0.8 ? ink : hairline,
    });
  function newPage() {
    if (document.getPageCount() >= 30)
      throw new BillingError("payment_document_too_large", 413);
    page = document.addPage([612, 792]);
    page.drawRectangle({
      x: left,
      y: 750,
      width,
      height: 3,
      color: primary,
    });
    // The AMP mark: the wave and its name.
    page.drawSvgPath(WAVE, {
      x: left,
      y: 735,
      scale: 0.5,
      borderColor: primary,
      borderWidth: 1.8,
      borderLineCap: LineCapStyle.Round,
    });
    draw("AMP", left + 27, 724.5, { size: 12, font: bold, color: ink });
    if (!b!.profile.livemode)
      draw(
        "TEST PAYMENT — NO MONEY MOVED",
        right,
        725,
        {
          size: 8.5,
          font: bold,
          color: ink,
          spacing: 0.4,
        },
        "end",
      );
    y = 700;
  }
  /** Room for `height` more, or a new page. */
  const room = (height: number) => {
    if (y - height < bottom) newPage();
  };
  /** A label over its value, from the top edge `at`; returns where it ends. */
  function fact(
    name: string,
    value: string,
    x: number,
    at: number,
    columnWidth: number,
    style: Style = body,
    align: "start" | "end" = "start",
  ) {
    const edge = align === "end" ? x + columnWidth : x;
    draw(name, edge, at - label.size * 0.75, label, align);
    at -= label.size + 4;
    for (const line of wrap(value, style.font, style.size, columnWidth)) {
      draw(line, edge, at - style.size * 0.8, style, align);
      at -= lead(style);
    }
    return at;
  }
  const factHeight = (value: string, columnWidth: number, style = body) =>
    label.size +
    4 +
    wrap(value, style.font, style.size, columnWidth).length * lead(style);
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

  // Header: the title, and the invoice's number and date at the right.
  newPage();
  const half = (width - 24) / 2,
    column2 = left + half + 24;
  // Stripe's invoice number when it was captured; older records carry only
  // the invoice id, which then is the number.
  const paidOn = date(b.paidAt),
    number = b.invoiceNumber ?? b.invoiceId,
    dateWidth = Math.max(measure(paidOn, body), measure("Date paid", label)),
    numberWidth = Math.min(
      Math.max(measure(number, body), measure("Invoice number", label)),
      180,
    ),
    numberX = right - dateWidth - 28 - numberWidth;
  const metaEnd = Math.min(
    fact("Date paid", paidOn, right - dateWidth, y, dateWidth, body, "end"),
    fact("Invoice number", number, numberX, y, numberWidth, body, "end"),
  );
  // The title, and the receipt's status beside it; smaller only where a long
  // invoice id leaves it less room.
  const titleText = adjustmentId ? "Refund adjustment" : "Paid receipt";
  const tag = { size: 7.5, font: bold, color: primary, spacing: 1.2 };
  const tagWidth = adjustmentId ? 0 : measure("PAID", tag) + 14 + 12;
  const titleStyle0: Style = { size: 23, font: bold, color: ink };
  const titleRoom = numberX - 16 - tagWidth - left;
  if (measure(titleText, titleStyle0) > titleRoom)
    titleStyle0.size = Math.max(
      14,
      Math.floor((23 * titleRoom * 4) / measure(titleText, titleStyle0)) / 4,
    );
  draw(titleText, left, y - 20, titleStyle0);
  if (!adjustmentId) {
    const tagX = left + measure(titleText, titleStyle0) + 12;
    page.drawRectangle({
      x: tagX,
      y: y - 21,
      width: tagWidth - 12,
      height: 15,
      borderColor: primary,
      borderWidth: 0.9,
    });
    draw("PAID", tagX + 7, y - 16.5, tag);
  }
  y = Math.min(y - 30, metaEnd) - 14;
  rule(y);
  y -= 18;

  // Parties: who sold, and who it was for and paid.
  const seller = [
    b.profile.seller.legalName,
    ...b.profile.seller.address,
    b.profile.seller.supportEmail,
  ].join("\n");
  // Large enough to find at a glance; smaller only where one long word of
  // the name would otherwise break.
  const studentStyle: Style = { size: 14, font: bold, color: ink };
  const longestWord = (record.studentName ?? "")
    .split(/\s+/)
    .reduce((wide, word) => Math.max(wide, measure(word, studentStyle)), 0);
  if (longestWord > half)
    studentStyle.size = Math.max(
      10,
      Math.floor((14 * half * 4) / longestWord) / 4,
    );
  const payer = identity(b.invoiceCustomerName);
  const partiesHeight = Math.max(
    factHeight(seller, half),
    (record.studentName
      ? factHeight(identity(record.studentName), half, studentStyle) + 10
      : 0) + factHeight(payer, half),
  );
  room(partiesHeight);
  fact("Seller", seller, left, y, half);
  let partyY = y;
  if (record.studentName)
    partyY =
      fact(
        "Student name",
        identity(record.studentName),
        column2,
        partyY,
        half,
        studentStyle,
      ) - 10;
  fact("Paying customer (finalized invoice)", payer, column2, partyY, half);
  y -= partiesHeight + 14;

  // The line item: one catalog item, its description, SKU and term.
  const qtyCentre = amountEdge - 118,
    descriptionRoom = qtyCentre - 30 - (left + 10);
  const titleStyle: Style = { size: 10.5, font: bold, color: ink };
  const titleLines = wrap(
    b.profile.product.title,
    titleStyle.font,
    titleStyle.size,
    descriptionRoom,
  );
  const detailLines = wrap(
    `${b.profile.product.description}\nSKU: ${b.profile.sku}\nPurchased term: ${date(b.periodStart, false)} to ${date(b.periodEnd)}`,
    small.font,
    small.size,
    descriptionRoom,
  );
  const rowHeight =
    titleLines.length * lead(titleStyle) +
    3 +
    detailLines.length * lead(small) +
    16;
  room(22 + rowHeight + 110);
  page.drawRectangle({
    x: left,
    y: y - 20,
    width,
    height: 20,
    color: tint,
  });
  rule(y);
  rule(y - 20);
  draw("Description", left + 10, y - 13, label);
  draw("Qty", qtyCentre, y - 13, label, "center");
  draw("Amount", amountEdge, y - 13, label, "end");
  y -= 20 + 12;
  const firstLine = y - titleStyle.size + 2;
  let lineY = firstLine;
  for (const line of titleLines) {
    draw(line, left + 10, lineY, titleStyle);
    lineY -= lead(titleStyle);
  }
  lineY -= 3;
  for (const line of detailLines) {
    draw(line, left + 10, lineY + 1, small);
    lineY -= lead(small);
  }
  draw("1", qtyCentre, firstLine, body, "center");
  draw(paymentMoney(b.preTaxMinor), amountEdge, firstLine, body, "end");
  y -= rowHeight - 12;
  rule(y);
  y -= 18;

  // Totals, on the line item's amount column. Verified invoices contain
  // exactly one catalog item: the gateway and normalizer reject discounts,
  // shipping, credits and additional invoice lines before a baseline is
  // stored. These zeros are that invariant, not estimates.
  const totalsLeft = right - 250;
  const total = (
    name: string,
    amount: string,
    style: Style = body,
    gap = 14,
  ) => {
    draw(name, totalsLeft, y, style);
    draw(amount, amountEdge, y, style, "end");
    y -= gap;
  };
  const refunds = record.observations.at(-1)?.refunds ?? [];
  room(130);
  total("Subtotal before tax", paymentMoney(b.preTaxMinor));
  total(
    "Tax",
    paymentMoney(b.tax.reduce((sum, item) => sum + item.amountMinor, 0)),
  );
  total("Discounts", "$0.00");
  total("Additional fees", "$0.00", body, 9);
  rule(y + 1, totalsLeft, right, 1.1);
  y -= 17;
  const grand: Style = { size: 13, font: bold, color: ink };
  total("Total paid (USD)", paymentMoney(b.paidMinor), grand, 20);
  if (!adjustmentId && refunds.length) {
    total("Successful refunds", paymentMoney(record.successfulRefundMinor!));
    total(
      "Net recorded payment",
      paymentMoney(record.netPaidMinor!),
      { ...body, font: bold },
      20,
    );
  }
  y -= 4;

  // Proof of payment, in its own panel.
  const method = b.paymentMethod
    ? b.paymentMethod.replaceAll("_", " ") +
      (b.cardLast4 ? ` ending in ${b.cardLast4}` : "")
    : "Not recorded; contact purchase support for payment-method evidence.";
  const cell = (width - 24 - 20) / 2;
  const panelFacts: [string, string][] = [
    ["Payment method", method],
    ...(b.billingName
      ? [
          ["Payment method billing name", identity(b.billingName)] as [
            string,
            string,
          ],
        ]
      : [["Date paid", date(b.paidAt)] as [string, string]]),
    [
      b.paymentMethod === "card" ? "Card transaction ID" : "Transaction ID",
      b.chargeId,
    ],
    ...(b.billingName
      ? [["Date paid", date(b.paidAt)] as [string, string]]
      : []),
  ];
  const rows: [string, string][][] = [];
  for (let at = 0; at < panelFacts.length; at += 2)
    rows.push(panelFacts.slice(at, at + 2));
  const rowHeights = rows.map((row) =>
    Math.max(...row.map(([, value]) => factHeight(value, cell))),
  );
  const panelHeight =
    rowHeights.reduce((sum, height) => sum + height, 0) +
    (rows.length - 1) * 8 +
    20;
  room(panelHeight + 8);
  page.drawRectangle({
    x: left,
    y: y - panelHeight,
    width,
    height: panelHeight,
    color: tint,
    borderColor: hairline,
    borderWidth: 0.6,
  });
  let panelY = y - 10;
  rows.forEach((row, index) => {
    row.forEach(([name, value], column) =>
      fact(name, value, left + 12 + column * (cell + 20), panelY, cell),
    );
    panelY -= rowHeights[index]! + 8;
  });
  y -= panelHeight + 14;

  /** A table row: what it is at the left, its amount on the amount column. */
  function refundRow(id: string, detail: string, amount: string) {
    const lines = wrap(detail, small.font, small.size, descriptionRoom);
    const height = lead(body) + lines.length * lead(small) + 8;
    room(height + 4);
    draw(id, left + 10, y - body.size, body);
    draw(amount, amountEdge, y - body.size, body, "end");
    let at = y - body.size - lead(small);
    for (const line of lines) {
      draw(line, left + 10, at, small);
      at -= lead(small);
    }
    y -= height;
    rule(y + 2);
  }
  function section(name: string) {
    room(40);
    draw(name, left, y, label);
    y -= 8;
    rule(y);
    y -= 6;
  }
  // What the refund lines mean; it joins the small print.
  let refundNote = "";
  if (adjustmentId) {
    const observation = record.observations[selected]!,
      prior = record.observations[selected - 1] ?? { refunds: [] };
    section("Linked adjustment");
    // One row: the adjustment, the payment it adjusts, and when it was seen.
    const observed = date(observation.observedAt),
      observedWidth = measure(observed, small),
      idWidth = (width - 10 - 36 - observedWidth) / 2;
    room(40);
    y =
      Math.min(
        fact("Adjustment", observation.id, left + 10, y, idWidth, small),
        fact(
          "Original payment record",
          record.id,
          left + 10 + idWidth + 18,
          y,
          idWidth,
          small,
        ),
        fact(
          "Observed",
          observed,
          right - observedWidth,
          y,
          observedWidth,
          small,
        ),
      ) - 13;
    const changed = observation.refunds.filter(
      (item) =>
        JSON.stringify(prior.refunds.find((old) => old.id === item.id)) !==
        JSON.stringify(item),
    );
    if (changed.length) section("Refunds changed");
    for (const refund of changed) {
      const old = prior.refunds.find((item) => item.id === refund.id);
      refundRow(
        `Refund ${refund.id}`,
        `${old ? old.status + " to " : ""}${refund.status} · Provider created: ${date(refund.created)}`,
        paymentMoney(refund.amountMinor),
      );
    }
    refundNote =
      "Only refunds marked succeeded reduce net payment. A later failure is a correction to the earlier observation, not a second charge. Provider creation time is not the time funds reached a bank. No proportional tax refund is inferred.";
  } else if (refunds.length) {
    section("Refunds");
    for (const refund of refunds)
      refundRow(
        `Refund ${refund.id}`,
        `${refund.status} · Provider created: ${date(refund.created)}`,
        paymentMoney(refund.amountMinor),
      );
    refundNote =
      "Refund statuses reflect the last verified observation, not a promise of bank settlement. Linked adjustment documents are available in purchase history.";
  }

  // The small print: references, when the facts were recorded, support,
  // and what this record is and is not. At the foot of the last page.
  const fine: Style = { ...small, size: 7.5 };
  const finePrint = [
    `References: payment record ${record.id}${b.invoiceNumber ? ` · invoice ID ${b.invoiceId}` : ""} · learner reference ${record.learnerReference ?? "not assigned at purchase"}.`,
    adjustmentId
      ? `Recorded facts as of ${date(factsAsOf)}.`
      : `${refunds.length ? "Recorded facts" : "No refunds recorded"} as of ${date(factsAsOf)}.`,
    ...(refundNote ? [refundNote] : []),
    `Support: ${b.profile.seller.supportUrl} · Privacy: ${b.profile.seller.privacyUrl}`,
    "A record of verified payment facts. Not a tax form, funding approval, or guarantee of reimbursement. The purchased term records the invoice period. Permission to learn also requires active parent consent and an eligible learner profile. Program administrators and tax authorities set their own documentation and eligibility requirements. This record does not certify that this product qualifies.",
  ].flatMap((paragraph) => wrap(paragraph, fine.font, fine.size));
  // It may sit lower than the body: only the page footer is beneath it.
  const fineHeight = finePrint.length * 9.5 + 11,
    fineBottom = 46;
  if (y - fineHeight < fineBottom) newPage();
  y = fineBottom + fineHeight;
  rule(y);
  y -= 11;
  for (const line of finePrint) {
    draw(line, left, y - 1, fine);
    y -= 9.5;
  }
  document
    .getPages()
    .forEach((p, index) =>
      p.drawText(
        `${adjustmentId ? "Adjustment" : "Payment"} | ${record.id} | ${index + 1}/${document.getPageCount()}`,
        { x: left, y: 32, size: 7.5, font: regular, color: muted },
      ),
    );
  return document.save();
}
