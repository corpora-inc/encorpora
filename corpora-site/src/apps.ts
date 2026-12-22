import listed from "../../web/io/data/apps.json";

/** Corpora's shipped apps. Platforms and store links come from the list
 * encorpora.io publishes; the words are this site's. */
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
    line: "Arcade games played with mathematics.",
  },
  {
    id: "homeschool-offline",
    name: "Homeschool Offline",
    line: "A homeschool journal of days, notes and photos, kept on your device.",
  },
  {
    id: "yijing",
    name: "Yìjīng",
    line: "The I Ching in Chinese, English and Spanish, with a private reading journal.",
  },
  {
    id: "pako",
    name: "PaKO A1",
    line: "First sentences in Korean and English, spoken aloud, offline.",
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
