import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { AiClient, AiRequest, AiResult } from "../src/ai/client";
import type { InsightReply } from "../src/ai/insights/contracts";
import { noUsage } from "../src/ai/models";
import { watchReply } from "./ai-stand-in";

/** A stand-in for the model behind a class's Ask AMP (docs/ai-help.md). A
 * ready-made task gets the one idea; a question is answered from the sheet
 * it is sent, a few characters at a time. */
export function classStandIn(idea: object) {
  const model = { fails: false, stepMs: 12 };
  const sent: string[] = [];
  const client: AiClient = {
    async ask<T>(request: AiRequest<T>): Promise<AiResult<T>> {
      const wait = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms));
      const spent = { costMicros: 10, usage: noUsage, ms: 250 };
      await wait(250);
      if (!request.onText)
        return { ...spent, ok: true, value: request.schema.parse(idea) };
      sent.push(JSON.stringify(request.messages));
      if (model.fails) return { ...spent, ok: false, reason: "refused" };
      const reply = answerClass(
        request.messages[0]!.content,
        request.messages.at(-1)!.content.split("Question: ").at(-1)!,
      );
      const json = JSON.stringify(reply);
      for (let at = 0; at < json.length; at += 6) {
        request.onText(json.slice(0, at + 6));
        if (model.stepMs) await wait(model.stepMs);
      }
      return { ...spent, ok: true, value: request.schema.parse(reply) };
    },
  };
  return { client, model, sent };
}

/** Three kinds of question: about a student, about who is ready, and about
 * what the class needs. Every figure is a fact of the sheet. */
export function answerClass(sheet: string, question: string): InsightReply {
  const fact = (who: string, what: string) => {
    const id = new RegExp(`^(f\\d+) \\| ${who} \\| ${what} \\|`, "m").exec(
      sheet,
    )?.[1];
    return id && `{${id}}`;
  };
  const student = /Student \d+/.exec(question)?.[0];
  // The skill the most of them share.
  const skill = [
    ...sheet.matchAll(
      /^f0\d+ \| Class \| (s\d+) keep missing, who \| ([^|]+)/gm,
    ),
  ].sort((a, b) => b[2]!.length - a[2]!.length)[0]?.[1];
  const missing = skill && fact("Class", `${skill} keep missing, who`);
  if (student) {
    const level = fact(student, "likely level");
    return {
      records: `${student} did ${fact(student, "problems this week")} this week, ${fact(student, "right without help in the last 28 days")} right without help in the last 28 days.${level ? ` Their likely level is ${level}.` : ""}`,
      suggestion: `Sit with ${student} for one problem, then let them try the next alone. That follows from the last 28 days.`,
      actions: [`a${student.split(" ")[1]}`],
      next: ["Which skills do several students keep missing?"],
    };
  }
  const ready = fact("Class", "above .+ in every strand, who");
  const above = fact("Class", "likely level above .+, who");
  if (ready && /ready/i.test(question))
    return {
      records: `${ready} are above the course in every strand.`,
      suggestion:
        "Give them the next grade’s fractions while you reteach the others.",
      actions: [],
      next: ["Whose level went up this month?"],
    };
  if (above && /ready/i.test(question))
    return {
      records: `${fact("Class", "likely level above [^,]+")} have a likely level above the course: ${above}. No one is above it in every strand yet.`,
      suggestion:
        "Start with those students’ own skills Tried: one new skill each, on their own.",
      actions: [],
      next: ["Whose level went up this month?"],
    };
  return {
    records: missing
      ? `${missing} keep missing {${skill}}. In the class, ${fact("Class", "practiced this week")} practiced this week.`
      : `In the class, ${fact("Class", "practiced this week")} practiced this week.`,
    suggestion: skill
      ? `Take that group for ten minutes on {${skill}}. Work one problem together, then have each explain the next.`
      : null,
    actions: skill ? [`a${skill}`] : [],
    next: ["What else do they need?", "Who is ready for more?"],
  };
}

/** A teacher asks about a class whose records AMP may answer from: the
 * tasks are there as before, then a question, its answer as it is written, a
 * follow-up, and the student it opens. */
export async function walkClassQuestions(
  page: Page,
  at: {
    label: string;
    check: (label: string, ok: boolean, detail?: unknown) => void;
    geometry: (label: string) => Promise<void>;
    shot: (name: string) => Promise<void>;
    settle: (ms: number) => Promise<void>;
    names: readonly string[];
  },
) {
  const { label, check, geometry, shot, settle } = at;
  await page.getByRole("button", { name: "Ask AMP" }).click();
  const panel = page.getByRole("dialog", { name: "Ask AMP" });
  const box = panel.getByRole("textbox", { name: "Your question" });
  await box.waitFor();
  await panel.getByRole("button", { name: "Reteach" }).waitFor();
  await settle(350);
  await geometry(`${label} questions`);
  await shot("class-questions");
  const foot = '[role="dialog"] form';
  const answered = (count: number) =>
    page.waitForFunction(
      (want) =>
        document.querySelectorAll("[data-exchange]").length === want &&
        !document.querySelector("[aria-live][aria-busy=true]"),
      count,
    );

  await box.fill("What do several students keep missing?");
  await box.press("Enter");
  await panel.locator("[aria-live][aria-busy=true]").waitFor();
  const seen = await watchReply(page, "[data-exchange]", foot);
  await answered(1);
  check(`${label} shows as it is written`, seen.steps > 3, seen);
  check(`${label} words`, !seen.problems.length, seen.problems);
  const said = await panel.locator("[data-exchange]").last().innerText();
  assert.match(said, /From records[^]+AI suggestion/);
  assert.ok(
    at.names.some((name) => said.includes(name)),
    said,
  );
  await settle(700);
  await shot("class-answer");
  const top = () =>
    page.evaluate(() => {
      const all = [...document.querySelectorAll("[data-exchange]")];
      return Math.round(
        all.at(-1)!.getBoundingClientRect().top -
          document
            .querySelector("[data-insights-scroller]")!
            .getBoundingClientRect().top,
      );
    });
  check(`${label} takes the top`, Math.abs(await top()) <= 1, await top());

  // On a phone the end is further down, and one tap away.
  const rest = panel.getByRole("button", { name: "Show the rest" });
  if (await rest.isVisible()) {
    await rest.click();
    await rest.waitFor({ state: "hidden" });
    await settle(400);
  }
  await geometry(`${label} answer`);
  await panel.getByRole("button", { name: "Who is ready for more?" }).click();
  await answered(2);
  await box.fill(`How is ${at.names[0]} doing?`);
  await panel.getByRole("button", { name: "Ask", exact: true }).click();
  await answered(3);
  await settle(700);
  check(`${label} a follow-up takes the top`, Math.abs(await top()) <= 1);
  await shot("class-follow-up");
  // What an answer opens is over the panel; the thread is there after.
  await panel.getByRole("link", { name: /progress$/ }).click();
  const layer = page.getByRole("dialog", { name: at.names[0], exact: true });
  await layer.waitFor();
  await settle(500);
  await shot("class-question-student");
  await page.keyboard.press("Escape");
  await layer.waitFor({ state: "hidden" });
  await panel.waitFor();
  await answered(3);
}
