import { inSentence } from "../../schools/today";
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

/** An id as the model writes it, in braces or, by mistake, bare or in
 * capitals. */
const ID = /\{?\b(as|[fsa])(\d+)\b\}?/gi;
const BRACED = /\{([^{}]*(?:\b(?:as|[fsa])\d+\b|Student \d+)[^{}]*)\}/gi;

const NUMBERS = "one two three four five six seven eight nine ten".split(" ");
const SPELLED = new RegExp(`\\bStudent (${NUMBERS.join("|")})\\b`, "gi");

/** Labels back to names, and ids to AMP's own values. Each value is joined to
 * the words around it, and an id AMP does not know goes: none is ever shown. */
export function fillIn(
  sheet: Pick<Sheet, "people" | "facts" | "skills">,
  text: string,
): string {
  const names = new Map(sheet.people.map((p) => [p.label, p.name]));
  const values = new Map([
    ...sheet.facts.map((f) => [f.id, f.value] as const),
    ...sheet.skills.flatMap((s) => [
      [s.id, s.title] as const,
      // The action that opens it.
      [`a${s.id}`, s.title] as const,
    ]),
    ...sheet.people.map(
      ({ label }) => [label.replace("Student ", "a"), label] as const,
    ),
  ]);
  const written = text
    // A dash between clauses is a comma here, whatever the model writes: a
    // title's own hyphens and ranges come from AMP, below.
    .replace(/\s*—\s*|\s+[–-]\s+/g, ", ")
    .replace(BRACED, "$1")
    // "Student Three": the prompt asks for no digits, so a label is spelled.
    .replace(
      SPELLED,
      (_, word: string) => `Student ${NUMBERS.indexOf(word.toLowerCase()) + 1}`,
    )
    // "Students 3 and 5" are two labels.
    .replace(/\bStudents \d+(?:(?:,? and |, )\d+)*/g, (list) =>
      list.slice("Students ".length).replace(/\d+/g, "Student $&"),
    );
  let out = "";
  let at = 0;
  let unknown = false;
  for (const found of written.matchAll(ID)) {
    out += written.slice(at, found.index);
    at = found.index + found[0].length;
    const kind = found[1]!.toLowerCase();
    const value = values.get(kind + found[2]!);
    if (value === undefined) {
      unknown = true;
      continue;
    }
    // A value of several lines has them to itself, and its own full stops.
    if (value.includes("\n")) {
      out = `${out.trimEnd()}\n${value}\n`;
      at += /^[ .,;:]*/.exec(written.slice(at))![0].length;
      continue;
    }
    // The model has just said it: once is enough.
    const said = out.replace(/[\s.,:;]+$/, "");
    if (
      kind === "f" &&
      value.split(" ").length > 3 &&
      !value.includes("Student") &&
      shared(said, value) === value.length
    ) {
      out = said;
      continue;
    }
    // "Two students have tried it: 2 of 24 students have tried it: Ana and
    // Ben": the names are all that is left to say.
    const [head, tail] = value.split(/: (.*)/s, 2) as [string, string?];
    if (tail && lastWords(head) === lastWords(said)) {
      out = `${said}: ${tail}`;
      continue;
    }
    // A student's value has its own verb: "has did 10 problems".
    if (VERB.test(value)) out = out.replace(/\b(?:did|has|is|got) $/, "");
    const again = shared(out, value);
    const rest = again ? value.slice(again).trimStart() : value;
    const first = /(?:^|[.!?]["”)]?\s|\n)\s*$/.test(out);
    out += first
      ? rest.charAt(0).toUpperCase() + rest.slice(1)
      : kind.endsWith("s")
        ? inSentence(rest)
        : rest;
    at += shared(value, written.slice(at));
    // Two sentences with no full stop between them.
    if (/^\s+(?:Student \d|[fF]\d)/.test(written.slice(at))) out += ".";
  }
  out += written.slice(at);
  if (unknown)
    out = out
      .replace(/\(\s*\)/g, "")
      .replace(/[^\S\n]+(?=[.,;:!?)])/g, "")
      .replace(/[^\S\n]{2,}/g, " ");
  const said = new Set<string>();
  return onePeriod(oneLevelList(out.trim())).replace(
    /Student \d+/g,
    (label) => {
      const name = names.get(label);
      if (!name) return "a student";
      // Their whole name once; from then on the first, as a person writes.
      const short = said.has(label) ? firstName(name, sheet.people) : name;
      said.add(label);
      return short;
    },
  );
}

/** Someone's first name, where it can be no one else's here: any part of
 * another's name would make a question about it ask about both
 * (`hideNames`). Else the whole name. */
function firstName(name: string, people: Sheet["people"]): string {
  const [first = name, ...rest] = name.split(" ");
  const part = first.toLowerCase();
  return rest.length &&
    first.length > 1 &&
    !people.some(
      (other) =>
        other.name !== name &&
        `${other.name} ${other.also ?? ""}`
          .toLowerCase()
          .split(/[\s-]+/)
          .includes(part),
    )
    ? first
    : name;
}

/** A level in each part of math, each value with its own verb ("has a likely
 * level of Grade 4 in Data, has a likely level of Grade 3 in Ratios"): the
 * verb once, then the levels. Kindergarten is said by name. */
function oneLevelList(text: string): string {
  const level = "has a likely level of ";
  return text
    .replace(/\blikely level of K\b/g, "likely level of Kindergarten")
    .replace(
      /has a likely level of [^.,;:()\n]+? in [^.;:()\n]+/g,
      (run) => level + run.slice(level.length).replaceAll(level, ""),
    );
}

/** "In the last 28 days, the class did 40 problems in the last 28 days": the
 * time once in a sentence. The model's own opening goes, since the value says
 * it; then every one after the first. */
function onePeriod(text: string): string {
  return text.replace(/[^.!?\n]+/g, (sentence) => {
    if ((sentence.match(/\bthe last 28 days\b/gi)?.length ?? 0) < 2)
      return sentence;
    const said = sentence.replace(
      /^(\s*)(?:in|over|during) the last 28 days,?\s+(\S)/i,
      (_, space: string, first: string) => space + first.toUpperCase(),
    );
    const once = said.search(/\bthe last 28 days\b/i) + 1;
    return (
      said.slice(0, once) +
      said.slice(once).replace(/\s+(?:in|over|during) the last 28 days\b/gi, "")
    );
  });
}

const VERB = /^(?:did|has|is|got|spent|keeps|last practiced|could) /;
const wordsOf = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}’'-]+/gu) ?? [];

/** The last four words, apart from the time: "levels moved in the last 28
 * days" has not said "2 of 24 students went up in the last 28 days". */
const lastWords = (text: string) =>
  wordsOf(text.replace(/\s+(?:in|over|during) the last 28 days\W*$/i, ""))
    .slice(-4)
    .join(" ");

/** A value has no full stop of its own, and the model can leave it off. */
export const closed = (text: string) => text.replace(/[\p{L}\p{N})]$/u, "$&.");

/** Where the words around a value say again what it says ("27 skills" and
 * then "skills Strong"): how much of `after` is the end of `before`, in
 * whole words. */
function shared(before: string, after: string): number {
  const end = ` ${before.trimEnd().toLowerCase()}`;
  let read = 0;
  let run = "";
  let most = 0;
  for (const word of after.matchAll(/\s*[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)) {
    if (word.index !== read || run.length > end.length) break;
    read += word[0].length;
    run += ` ${word[0].trim().toLowerCase()}`;
    if (end.endsWith(run)) most = read;
  }
  return most;
}
