import type { AiMessage } from "../client";
import { insightReplySchema, type InsightReply } from "./contracts";
import { hideNames, sheetText, type Sheet } from "./sheet";

export { insightReplySchema, type InsightReply };
export type InsightTurn = { question: string; reply: InsightReply };

/** The sheet comes first and stays the same through a conversation. */
export function insightMessages(
  sheet: Sheet,
  earlier: readonly InsightTurn[],
  question: string,
): AiMessage[] {
  const ask = (text: string) => `Question: ${hideNames(text, sheet.people)}`;
  const [first = question, ...rest] = [
    ...earlier.map((turn) => turn.question),
    question,
  ];
  const messages: AiMessage[] = [
    { role: "user", content: `${sheetText(sheet)}\n\n${ask(first)}` },
  ];
  rest.forEach((next, i) => {
    messages.push(
      {
        role: "assistant",
        // It comes back from the browser, so it is read like a question.
        content: JSON.stringify(scrub(earlier[i]!.reply, sheet)),
      },
      { role: "user", content: ask(next) },
    );
  });
  return messages;
}

const scrub = (reply: InsightReply, sheet: Sheet): InsightReply => {
  const hide = (text: string) => hideNames(text, sheet.people);
  return {
    records: hide(reply.records),
    suggestion: reply.suggestion && hide(reply.suggestion),
    actions: reply.actions.filter((id) =>
      sheet.actions.some((action) => action.id === id),
    ),
    next: reply.next.map(hide),
  };
};

const PLACEHOLDER = /\{([fs]\d+)\}/g;
/** Labels back to names, and ids to AMP's own values. */
export function fillIn(
  sheet: Pick<Sheet, "people" | "facts" | "skills">,
  text: string,
): string {
  const names = new Map(sheet.people.map((p) => [p.label, p.name]));
  const values = new Map([
    ...sheet.facts.map((f) => [f.id, f.value] as const),
    ...sheet.skills.map((s) => [s.id, s.title] as const),
  ]);
  return text
    .replace(PLACEHOLDER, (whole, id: string) => values.get(id) ?? whole)
    .replace(/Student \d+/g, (label) => names.get(label) ?? "a student");
}
