/**
 * Browser-safe entry: everything but the Node file-system loader.
 * A browser host imports capsules as JSON itself and validates them
 * with validateCapsule, which is what the loader enforced.
 */
export * from "./capsule.js";
export * from "./select.js";
