/*
 * Stands in for `zod/mini` in the open library's script only
 * (scripts/build-library.tsx). The library shares modules with the app
 * that build zod schemas as they load (analytics/browser-identity.ts,
 * analytics/entry-context.ts) but never validates with them: it reads the
 * visitor's id and the entry categories. So the schemas are built from
 * this, which costs nothing, and using one throws, loudly.
 */
const used = (): never => {
  throw new Error("AMP library: a zod schema was used; this script has no zod");
};
type Schema = ((...args: unknown[]) => Schema) & Record<string, unknown>;
const schema: Schema = new Proxy((() => schema) as Schema, {
  get: (_, key) => (key === "parse" || key === "safeParse" ? used : schema),
  apply: () => schema,
});
const build = () => schema;
export {
  build as enum,
  build as int,
  build as maximum,
  build as optional,
  build as positive,
  build as regex,
  build as strictObject,
  build as string,
  build as toLowerCase,
  build as trim,
  build as uuidv4,
};
