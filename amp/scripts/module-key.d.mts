export type ModuleOptions = {
  /** The app directory (`amp/`); default the script's own. */
  app?: string;
  /** The repository root; default git's top level. */
  root?: string;
  /** Repository directories added to the module's inputs. */
  with?: readonly string[];
  /** How directories are listed: tracked by git (default), or on disk. */
  files?: "git" | "disk";
};
export type ModuleDefinition = {
  target: string;
  entries: readonly string[];
  trees: readonly string[];
  files: readonly string[];
  omit?: Readonly<Record<string, readonly string[]>>;
};
export const modules: Record<"publications" | "shelf", ModuleDefinition>;
export function moduleInputs(
  name: string,
  options?: ModuleOptions,
): {
  root: string;
  paths: string[];
  dockerfile: string;
  target: string;
  stages: string;
  omit: Record<string, string[]>;
};
export function moduleKey(name: string, options?: ModuleOptions): string;
