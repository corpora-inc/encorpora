import { algebra2Entries } from "./entries/algebra-2";
import { discreteEntries } from "./entries/discrete";
import { expressionsEquationsEntries } from "./entries/expressions-equations";
import { fractionsEntries } from "./entries/fractions";
import { functionsEntries } from "./entries/functions";
import { geometryEntries } from "./entries/geometry";
import { measurementEntries } from "./entries/measurement";
import { numberEntries } from "./entries/number";
import { ratioEntries } from "./entries/ratio";
import { statisticsProbabilityEntries } from "./entries/statistics-probability";
import { trigPrecalcEntries } from "./entries/trig-precalc";
import type { GlossaryEntry, TermId } from "./types";

/** Every glossary entry, grouped by strand. `tests/glossary.test.ts` checks
 * the whole set: ids, forms, bands, and the acyclic `uses` graph. */
export const glossaryStrands: Readonly<
  Record<string, readonly GlossaryEntry[]>
> = {
  number: numberEntries,
  fractions: fractionsEntries,
  ratio: ratioEntries,
  "expressions-equations": expressionsEquationsEntries,
  geometry: geometryEntries,
  measurement: measurementEntries,
  "statistics-probability": statisticsProbabilityEntries,
  functions: functionsEntries,
  "algebra-2": algebra2Entries,
  "trig-precalc": trigPrecalcEntries,
  discrete: discreteEntries,
};

// In other glossary strands, “graph” describes a plot, “cycle” a wave,
// “path” a geometric trace and “trail” a verb. Keep those uses outside
// graph theory without changing the senses in network lessons.
const otherMeanings = /\b(?:graphs?|cycles?|paths?|trails?)\b/g;
export const glossary: readonly GlossaryEntry[] = Object.values(
  glossaryStrands,
).flatMap((entries) => {
  if (entries === discreteEntries) return entries;
  return entries.map((entry) => {
    const matches = (entry.plain + " " + (entry.example ?? ""))
      .toLowerCase()
      .match(otherMeanings);
    return matches
      ? {
          ...entry,
          noLink: [...new Set([...(entry.noLink ?? []), ...matches])],
        }
      : entry;
  });
});

const byId = new Map<TermId, GlossaryEntry>(
  glossary.map((entry) => [entry.id, entry]),
);

export const hasGlossaryEntry = (id: TermId) => byId.has(id);

export function glossaryEntry(id: TermId): GlossaryEntry {
  const entry = byId.get(id);
  if (!entry) throw new Error(`Unknown glossary term ${id}`);
  return entry;
}
