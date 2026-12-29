// @vitest-environment jsdom
/**
 * `/research/pilot` starts with the application (docs/research-join.md, "The
 * page"): the title, one short line, then the first question. What taking
 * part means and the rest of the explanation follow the application, in the
 * order the page is read and tabbed. Checked on the prerendered markup, the
 * first paint a signed-out visitor sees (src/web/prerender.tsx), which the
 * app's own screen replaces with the same markup.
 */
import { expect, test } from "vitest";
import { pilotPage } from "../../../../research/report";
import { prerender, type PrerenderData } from "../../../prerender";

async function painted() {
  const html = await prerender("/research/pilot", {} as PrerenderData);
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}
const before = (a: Node, b: Node) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

test("the first question comes straight after the title and one short line", async () => {
  const root = await painted();
  const main = root.querySelector("main")!;
  const title = main.querySelector("h1")!;
  expect(title.textContent).toBe(pilotPage.title);
  const question = main.querySelector('[role="radiogroup"]')!;
  expect(question.getAttribute("aria-label")).toBe("I am");
  // Between the title and the application: one short line, nothing else.
  const card = main.querySelector("[data-join-step=apply]")!;
  const between = [...main.querySelectorAll("p, ul, h2, h3, a")].filter(
    (node) => before(title, node) && before(node, card),
  );
  expect(between.map((node) => node.textContent)).toEqual([pilotPage.lead]);
  expect(pilotPage.lead.length).toBeLessThanOrEqual(60);
});

test("the first paint asks only I am; the rest is folded away until it's answered", async () => {
  const root = await painted();
  const card = root.querySelector("[data-join-step=apply]")!;
  const asked = [
    ...card.querySelectorAll(
      "[role=radiogroup], [role=group], input, button[aria-haspopup], button[type=submit]",
    ),
  ].filter((node) => !node.closest("[inert]"));
  expect(asked.map((node) => node.getAttribute("aria-label"))).toEqual([
    "I am",
  ]);
});

test("what taking part means, and every word of it, follows the application", async () => {
  const root = await painted();
  const main = root.querySelector("main")!;
  const headings = [...main.querySelectorAll("h1, h2, h3")].map(
    (node) => node.textContent,
  );
  expect(headings).toEqual([
    pilotPage.title,
    pilotPage.form.heading,
    pilotPage.exchange.heading,
    pilotPage.exchange.receive.label,
    pilotPage.exchange.provide.label,
    pilotPage.places.heading,
  ]);
  const question = main.querySelector('[role="radiogroup"]')!;
  const text = main.textContent!;
  for (const words of [
    pilotPage.about,
    pilotPage.status,
    ...pilotPage.exchange.receive.items,
    ...pilotPage.exchange.provide.items,
    ...pilotPage.places.paragraphs,
  ]) {
    expect(text.split(words).length - 1, words).toBe(1);
  }
  const exchange = [...main.querySelectorAll("h2")].find(
    (node) => node.textContent === pilotPage.exchange.heading,
  )!;
  expect(before(question, exchange)).toBe(true);
  // Its links come after the application's controls when tabbing.
  for (const href of ["/research", "/schools/study"]) {
    const link = main.querySelector(`a[href="${href}"]`)!;
    expect(before(question, link), href).toBe(true);
  }
});
