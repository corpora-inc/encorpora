import listed from "../../web/io/data/apps.json";

/** The apps this site lists. Platforms and store links come from the list
 * encorpora.io publishes; the words are this site's. encorpora.io lists every
 * app, this site the ones a family, a school or an organization would use. */
const words = [
  {
    id: "amp",
    name: "AMP Mathematics",
    line: "A complete math curriculum, from counting to precalculus.",
    page: "/amp/",
  },
  {
    id: "corpan",
    name: "Corpán",
    line: "Everyday sentences in more than 50 languages, with audio.",
    page: "/corpan/",
  },
  {
    id: "dynawalla",
    name: "Dynawalla",
    line: "An arcade of math games, for Android.",
  },
  {
    id: "homeschool-offline",
    name: "Homeschool Offline",
    line: "A homeschool journal of days, notes and photos, kept on your device.",
  },
];
export type App = (typeof words)[number] & {
  logo: string;
  platforms: { name: string; link: string }[];
};
export const apps: App[] = words.map((app) => {
  const entry = listed.find((item) => item.id === app.id);
  if (!entry) throw new Error(`${app.id} is missing from web/io/data/apps.json`);
  return {
    ...app,
    logo: entry.icon,
    platforms: entry.platforms.map(({ name, link }) => ({ name, link })),
  };
});
export const corpan = apps.find((app) => app.id === "corpan")!;
