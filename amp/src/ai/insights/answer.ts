import { z } from "zod";
import type { AiMessage } from "../client";
import { voiceProblem } from "../voice";
import { hideNames, sheetText, type Sheet } from "./sheet";

export const insightReplySchema = z.strictObject({
  /** From records. */
  records: z.string().min(1).max(1200),
  /** AI suggestion, or null when the records do not support one. */
  suggestion: z.string().min(1).max(800).nullable(),
  actions: z.array(z.string()).max(3),
  next: z.array(z.string().min(1).max(100)).max(3),
});
export type InsightReply = z.infer<typeof insightReplySchema>;
export type InsightTurn = { question: string; reply: InsightReply };

export const MAX_INSIGHT_TURNS = 10;
export const MAX_QUESTION_LENGTH = 500;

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
const TEENS_UP =
  "eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|dozen";
/** "Two-digit" names a kind of number, not how many. "One" is a word. */
const counted = (words: string) =>
  new RegExp(`\\b(?:${words})\\b(?!-(?:digit|step|place))`, "i");
const RECORD_NUMBER = counted(
  `two|three|four|five|six|seven|eight|nine|ten|${TEENS_UP}`,
);
/** A suggestion may say "three short practices". */
const ANY_NUMBER = counted(TEENS_UP);
const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/);

/** Why an answer must not be shown, or null. A number the model wrote itself
 * is refused: numbers come from the sheet. So is a fact about one student in
 * a sentence about another; a sentence that names nobody ("They got {f9}")
 * is about whoever was named last. */
export function insightProblem(
  sheet: Sheet,
  reply: InsightReply,
): string | null {
  const facts = new Map(sheet.facts.map((fact) => [fact.id, fact]));
  const skills = new Map(sheet.skills.map((skill) => [skill.id, skill]));
  const labels = new Set(sheet.people.map((person) => person.label));
  const all = [reply.records, reply.suggestion ?? "", ...reply.next];
  const voice = voiceProblem(all.join("\n"), "adult");
  if (voice) return `voice: ${voice}`;
  for (const text of all) {
    for (const [, id] of text.matchAll(PLACEHOLDER))
      if (!facts.has(id!) && !skills.has(id!)) return `unknown ${id}`;
    for (const [label] of text.matchAll(/Student \d+/g))
      if (!labels.has(label)) return "unknown student";
    if (/\d/.test(text.replace(PLACEHOLDER, "").replace(/Student \d+/g, "")))
      return "a number of its own";
    if ((text === reply.records ? RECORD_NUMBER : ANY_NUMBER).test(text))
      return "a number of its own";
    let named = new Set<string>();
    for (const sentence of sentences(text)) {
      const here = sentence.match(/Student \d+/g);
      if (here) named = new Set(here);
      for (const [, id] of sentence.matchAll(PLACEHOLDER)) {
        const who = facts.get(id!)?.who;
        if (who && labels.has(who) && !named.has(who))
          return "another student's fact";
      }
    }
  }
  if (!/\{f\d+\}/.test(reply.records) && sheet.facts.length)
    return "no record cited";
  return null;
}

/** Labels back to names, and ids to AMP's own values. */
export function fillIn(sheet: Sheet, text: string): string {
  const names = new Map(sheet.people.map((p) => [p.label, p.name]));
  const values = new Map([
    ...sheet.facts.map((f) => [f.id, f.value] as const),
    ...sheet.skills.map((s) => [s.id, s.title] as const),
  ]);
  return text
    .replace(PLACEHOLDER, (whole, id: string) => values.get(id) ?? whole)
    .replace(/Student \d+/g, (label) => names.get(label) ?? "a student");
}
