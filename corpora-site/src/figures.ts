import { product } from "./product.js";
import { lessonFilms } from "../../amp/src/content/lesson-films.js";

/** Every count this site states is a floor: the round number just under what
 * a product holds. The products grow every day. A floor stays true the day
 * after it is written; the day's exact figure does not, and it reads as a
 * ceiling. So no page states an exact count of anything that grows. */

const written = (value: number) => value.toLocaleString("en-US");

/** The round number just under a count, never the count itself. */
export const under = (value: number) => {
  const step = value > 100_000 ? 100_000 : value > 10_000 ? 1_000 : value > 1_000 ? 100 : value > 100 ? 50 : value > 20 ? 10 : 1;
  return Math.floor((value - 1) / step) * step;
};

/** A floor as its number alone, for a figure set large with "more than" beside it. */
export const floor = (value: number) => written(under(value));
export const moreThan = (value: number) => `more than ${floor(value)}`;
export const MoreThan = (value: number) => `More than ${floor(value)}`;

/** What each product held when this was last read. AMP's come from AMP's own
 * sources at build. The others are read from the product: Corpán's from its
 * store listing, Atlas's from its site, Corpora Command's from its page here. */
const held = {
  skills: product.skillsWithProblems,
  problemTypes: product.summary.templatesPresent,
  films: new Set(Object.values(lessonFilms).map((film) => film.id)).size,
  languages: 51,
  phrases: 54 * 10_000,
  characters: 3_344,
  atlasArticles: 1_373,
  atlasQuestions: 707,
  commandModules: 11,
  commandChapters: 151,
  // Its page says "more than 30,000".
  commandItems: 30_001,
};

export type Figure = keyof typeof held;
export const exact: Readonly<Record<Figure, number>> = held;
export const figures = Object.fromEntries(
  Object.entries(held).map(([name, value]) => [name, floor(value)]),
) as Record<Figure, string>;
