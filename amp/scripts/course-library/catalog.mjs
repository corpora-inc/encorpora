import { skills, standards } from "../../src/curriculum/catalog.ts";
import { templates } from "../../src/math/engine.ts";
import { libraryFilmList } from "../../src/library/films.ts";
import { filmPath, skillPath, absoluteUrl } from "../../src/library/catalog.ts";
const films = libraryFilmList();
export const lessons = new Map(
  skills.map((s) => [s.id, { ...s, url: absoluteUrl(skillPath(s.id)) }]),
);
const url = (f) => absoluteUrl(filmPath(f.slug));
const byType = new Map(films.flatMap((f) => f.templateIds.map((t) => [t, f])));
const bySkill = new Map();
for (const f of films)
  if (f.skillId) {
    if (!bySkill.has(f.skillId)) bySkill.set(f.skillId, []);
    bySkill.get(f.skillId).push(f);
  }
export function audit() {
  const records = [];
  function row(level, id, title, links, method) {
    const found = [...new Set(links.filter(Boolean))];
    records.push([
      level,
      id,
      title,
      found.length ? method : "missing",
      found.map(url).join(" "),
      found.filter((f) => f.transcript).length,
    ]);
  }
  for (const s of skills)
    row("skill", s.id, s.title, bySkill.get(s.id) ?? [], "skill film");
  for (const t of templates)
    row("problem type", t.id, t.title, [byType.get(t.id)], "manifest link");
  for (const s of standards) {
    const aligned = skills.filter((k) =>
      k.alignments.some((a) => a.standardId === s.id),
    );
    row(
      "standard",
      s.id,
      s.description,
      aligned.flatMap((k) => [
        ...(bySkill.get(k.id) ?? []),
        ...templates
          .filter((t) => t.skillId === k.id)
          .map((t) => byType.get(t.id)),
      ]),
      "candidate via skill, verify scope",
    );
  }
  return [
    ["Target", "ID", "Description", "Evidence", "Videos", "With transcript"],
    ...records,
  ];
}
export const forSkill = (id) =>
  bySkill.has(id)
    ? { title: bySkill.get(id)[0].title, url: url(bySkill.get(id)[0]) }
    : null;
