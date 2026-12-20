import type { CatalogMath, CompiledEdition } from "./compiler.js";
import type { MappedEdition } from "./contracts.js";

/** With no enabled edition, practice avoids all catalog and settings reads. */
export function previewEnabled() {
  return (
    process.env.AMP_CURRICULUM_PREVIEW === "1" &&
    (process.env.NODE_ENV === "test" ||
      (process.env.AMP_AUTH_MODE === "development" &&
        process.env.NODE_ENV !== "production"))
  );
}
export function alignmentEnabled() {
  return previewEnabled() || !!process.env.AMP_CURRICULUM_EDITIONS?.trim();
}
type Factory = (math: CatalogMath) => Promise<MappedEdition>;
const sources: Record<string, Factory> = {
  "eureka-original-2015": async (math) =>
    (await import("./eureka.js")).originalEdition(math),
  "eureka-squared-2027": async (math) =>
    (await import("./eureka.js")).squaredEdition(math),
  "im-k12-2021": async () => (await import("./im/index.js")).im,
};
async function load(id: string, make: Factory) {
  const [{ compileEdition }, { skills, standards }, { templates }] =
    await Promise.all([
      import("./compiler.js"),
      import("../catalog.js"),
      import("../../math/engine.js"),
    ]);
  const math = { skills, standards, families: templates };
  const edition = await make(math);
  if (edition.id !== id) throw new Error("Mismatched edition " + id);
  return { edition, compile: () => compileEdition(edition, math) };
}

/** The audit always checks every source and surfaces errors to the author. */
export const editionSources = () =>
  Promise.all(Object.entries(sources).map(([id, make]) => load(id, make)));

const cached = new Map<string, Promise<CompiledEdition | undefined>>();
export async function curriculumCatalog(): Promise<
  ReadonlyMap<string, CompiledEdition>
> {
  const data = new Map<string, CompiledEdition>();
  if (!alignmentEnabled()) return data;
  const preview = previewEnabled();
  const ids = new Set(
    process.env.AMP_CURRICULUM_EDITIONS?.split(",").map((s) => s.trim()),
  );
  for (const [id, make] of Object.entries(sources)) {
    if (!preview && !ids.has(id)) continue;
    let entry = cached.get(id);
    if (!entry) {
      entry = load(id, make)
        .then((source) => source.compile())
        .catch((error) => {
          // Quarantine a broken catalog without interrupting ordinary practice.
          console.error("Disabling invalid curriculum edition", id, error);
          return undefined;
        });
      cached.set(id, entry);
    }
    const built = await entry;
    if (built && (preview || !built.summary.preview)) data.set(id, built);
  }
  return data;
}
