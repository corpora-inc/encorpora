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
      { role: "assistant", content: JSON.stringify(earlier[i]!.reply) },
      { role: "user", content: ask(next) },
    );
  });
  return messages;
}

const PLACEHOLDER = /\{([fs]\d+)\}/g;
const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/);

/** Why an answer must not be shown, or null. A digit the model wrote itself
 * is refused: numbers come from the sheet. A fact about one student in a
 * sentence that names only another is refused too. */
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
    for (const sentence of sentences(text)) {
      const named = new Set(sentence.match(/Student \d+/g) ?? []);
      if (!named.size) continue;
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
