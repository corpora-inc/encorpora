/**
 * Browser-safe entry: everything but the Node file-system loader.
 * A host that bundles for the browser imports the cells as JSON itself
 * and validates them with schema's validateCell, which is what the
 * loader enforced.
 */
export * from "./merge.js";
