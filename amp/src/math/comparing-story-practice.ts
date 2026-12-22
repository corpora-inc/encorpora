import { count, nounFor } from "./agreement";
import { chainFamily, dispatch, numberSurface, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need, notPrinted } from "./curriculum-gap-kit";
import { storyNameSet } from "./story-kit/names";
import { defineAxis } from "./variation/axes";

/**
 * Comparing stories answered with a number (1.OA.A.1 within 20, 2.OA.A.1
 * within 100). The difference, the larger or the smaller amount is unknown,
 * and the story says "more" or "fewer". Half the time that word points away
 * from the operation: "Ana has 5 fewer than Ben" asks for a sum when Ben's
 * amount is unknown.
 */
const base = { version: 1, gradeBand: "K–2" as const };
const glossary = {
  glossarySenses: { "more than": "more-than" },
};
export const comparingStoryTemplates: readonly TemplateMetadata[] = [
  {
    ...base,
    ...glossary,
    id: "comparing-story-20",
    title: "Solve a comparing story within 20",
    skillId: "addition-stories",
    difficultyOffset: 0.1,
    description:
      "Find how many more or fewer one group has, or find the larger or smaller group when the difference is given, with numbers to 20.",
  },
  {
    ...base,
    ...glossary,
    id: "comparing-story-100",
    title: "Solve a comparing story within 100",
    skillId: "two-step-stories",
    difficultyOffset: -0.1,
    description:
      "Find how many more or fewer one group has, or find the larger or smaller group when the difference is given, with numbers to 100.",
  },
];

const axes = {
  unknown: defineAxis("unknown", ["difference", "larger", "smaller"]),
  word: defineAxis("word", ["more", "fewer"]),
  setting: defineAxis("setting", ["people", "colors"], { weights: [2, 1] }),
};
/** Grade 1 meets the forms whose word points away from the operation, but
 * mastery of those two is left to grade 2, so here they come seldom. */
const axes20 = {
  form: defineAxis(
    "form",
    [
      "difference-more",
      "difference-fewer",
      "larger-more",
      "smaller-fewer",
      "larger-fewer",
      "smaller-more",
    ],
    { weights: [3, 3, 4, 4, 1, 1] },
  ),
  setting: axes.setting,
};
const things = [
  ["sticker", "stickers"],
  ["shell", "shells"],
  ["marble", "marbles"],
  ["card", "cards"],
  ["bead", "beads"],
  ["block", "blocks"],
  ["button", "buttons"],
] as const;
const colors = ["red", "blue", "green", "yellow", "purple", "orange"] as const;

function build<A extends typeof axes | typeof axes20>(
  template: TemplateMetadata,
  limit: 20 | 100,
  axes: A,
) {
  return chainFamily({
    template,
    axes,
    model: (r) => {
      const small = limit === 20 ? r(2, 16) : r(14, 78);
      const gap = limit === 20 ? r(2, 9) : r(6, 48);
      const large = small + gap;
      need(large <= limit && gap !== small);
      if (limit === 20) need(large >= 8);
      const [first, second] = storyNameSet((n) => r(0, n - 1), 2);
      const a = r(0, colors.length - 1);
      const b = (a + r(1, colors.length - 1)) % colors.length;
      return {
        small,
        gap,
        large,
        thing: pick(r, things),
        names: [first!, second!] as const,
        hues: [colors[a]!, colors[b]!] as const,
        largerFirst: r(0, 1) === 1,
      };
    },
    variant: (m) => m.thing[1],
    render: (m, chosen) => {
      const drawn = chosen as unknown as Record<string, string>;
      const [unknown, word] = (drawn.form?.split("-") ?? [
        drawn.unknown,
        drawn.word,
      ]) as [string, "more" | "fewer"];
      const ax = { unknown, word, setting: chosen.setting };
      const { small, gap, large } = m;
      const [one, many] = m.thing;
      const people = ax.setting === "people";
      // big has the larger amount and little the smaller.
      const [big, little] = people ? m.names : m.hues;
      const has = (who: string, n: number) =>
        people
          ? `${who} has ${count(n, one, many)}.`
          : `There are ${n} ${who} ${nounFor(n, one, many)}.`;
      const ask = (who: string) =>
        people
          ? `How many ${many} does ${who} have?`
          : `How many ${who} ${many} are there?`;
      const compare = (word: "more" | "fewer") => {
        const [who, whom] = word === "more" ? [big, little] : [little, big];
        return people
          ? `${who} has ${gap} ${word} ${many} than ${whom}.`
          : `There are ${gap} ${word} ${who} ${many} than ${whom} ${many}.`;
      };
      const group = (who: string) => (people ? who : `the ${who} ${many}`);
      const Group = (who: string) =>
        people ? who : `The number of ${who} ${many}`;

      if (ax.unknown === "difference") {
        const facts = m.largerFirst
          ? [has(big, large), has(little, small)]
          : [has(little, small), has(big, large)];
        const question =
          ax.word === "more"
            ? people
              ? `How many more ${many} does ${big} have than ${little}?`
              : `How many more ${big} ${many} than ${little} ${many} are there?`
            : people
              ? `How many fewer ${many} does ${little} have than ${big}?`
              : `How many fewer ${little} ${many} than ${big} ${many} are there?`;
        const prompt = `${facts.join(" ")} ${question}`;
        const hint = `Match the two groups one to one. All ${small} in the smaller group have a partner. How many of the ${large} have no partner?`;
        notPrinted(gap, prompt, hint);
        return numberSurface({
          prompt,
          answer: String(gap),
          label: `How many ${ax.word}`,
          hint,
          explanation: [
            `"How many ${ax.word}" asks how far apart ${large} and ${small} are. That is the difference.`,
            `Take the smaller number away from the larger number: ${large} − ${small} = ${gap}.`,
            `Check by adding: ${small} + ${gap} = ${large}.`,
            `The answer is ${gap} ${ax.word}.`,
          ],
        });
      }
      const findLarger = ax.unknown === "larger";
      const [known, answer] = findLarger ? [small, large] : [large, small];
      const [knownWho, askWho] = findLarger ? [little, big] : [big, little];
      const prompt = `${has(knownWho, known)} ${compare(ax.word)} ${ask(askWho)}`;
      const hint = `First decide which group is larger: ${[big, little].sort().map(group).join(" or ")}? Use "${gap} ${ax.word}" to tell. Then start at ${known} and move ${gap}.`;
      notPrinted(answer, prompt, hint);
      return numberSurface({
        prompt,
        answer: String(answer),
        label: `How many ${many}`,
        hint,
        explanation: [
          people
            ? `${compare(ax.word)} So ${big} has the larger number, and ${little} has the smaller number.`
            : `${compare(ax.word)} So the ${big} ${many} are the larger group, and the ${little} ${many} are the smaller group.`,
          findLarger
            ? `The question asks for the larger number. It is ${gap} more than ${known}, so add.`
            : `The question asks for the smaller number. It is ${gap} less than ${known}, so take away.`,
          `${known} ${findLarger ? "+" : "−"} ${gap} = ${answer}.`,
          `${Group(askWho)} ${people ? `has ${count(answer, one, many)}` : `is ${answer}`}. Check: ${answer} is ${gap} ${findLarger ? "more" : "less"} than ${known}.`,
        ],
      });
    },
  });
}

export const comparingStory20 = build(comparingStoryTemplates[0]!, 20, axes20);
export const comparingStory100 = build(comparingStoryTemplates[1]!, 100, axes);
export const generateComparingStory = dispatch(comparingStoryTemplates, {
  "comparing-story-20": (seed) => comparingStory20.generate(seed).problem,
  "comparing-story-100": (seed) => comparingStory100.generate(seed).problem,
});
