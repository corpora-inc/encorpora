import type { CatalogMath, CompiledEdition } from "./compiler.js";
import type { MappedEdition } from "./contracts.js";

/** Unreleased editions may be inspected only on a local development server or in tests. */
export function previewEnabled() {
  return (
    process.env.AMP_CURRICULUM_PREVIEW === "1" &&
    (process.env.NODE_ENV === "test" ||
      (process.env.AMP_AUTH_MODE === "development" &&
        process.env.NODE_ENV !== "production"))
  );
}
type Factory = (math: CatalogMath) => Promise<MappedEdition>;
const sources: Record<string, Factory> = {
  "eureka-original-2015": async (math) =>
    (await import("./eureka.js")).originalEdition(math),
  "eureka-squared-2027": async (math) =>
    (await import("./eureka.js")).squaredEdition(math),
  "im-k12-2021": async () => (await import("./im/index.js")).im,
  "amp-upper-math": async (math) =>
    (await import("./upper-math.js")).upperMath(math),
  // Unreleased: a local preview only, until it joins `suggested` below.
  "saxon-math": async (math) => (await import("./saxon/index.js")).saxon(math),
};
// These editions are available as teacher suggestions, independently of the
// compiler's inventory and review results. Adding a source does not release it.
const suggested = new Set([
  "eureka-original-2015",
  "eureka-squared-2027",
  "im-k12-2021",
  "amp-upper-math",
]);

function configuredIds() {
  const value = process.env.AMP_CURRICULUM_EDITIONS;
  if (value === undefined)
    return previewEnabled() ? new Set(Object.keys(sources)) : suggested;
  // A defined empty list or "off" disables the catalog, even in a local preview.
  return new Set(
    value
      .split(",")
      .map((id) => id.trim())
      .filter((id) => Object.hasOwn(sources, id)),
  );
}

/** When disabled, practice avoids all catalog and settings reads. */
export function alignmentEnabled() {
  return configuredIds().size > 0;
}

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
  const ids = configuredIds();
  if (!ids.size) return data;
  const preview = previewEnabled();
  for (const [id, make] of Object.entries(sources)) {
    if (!ids.has(id)) continue;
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
    if (built && (suggested.has(id) || preview || !built.summary.preview))
      data.set(id, built);
  }
  return data;
}
