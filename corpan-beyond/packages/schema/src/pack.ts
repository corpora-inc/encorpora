/**
 * Parameter packs: declarative text configuration that tells universal
 * engines what is true for a scope (family, language, variety, or ordered
 * pair). Dials are graded values — a dial without evidence cannot exist.
 */
import type { Graded } from "./evidence.js";

export const PACK_SCOPES = ["family", "language", "variety", "pair"] as const;
export type PackScope = (typeof PACK_SCOPES)[number];

export type DialValue = number | string | boolean | readonly string[];

export interface ParameterPack {
  /** Stable id, kebab-case, e.g. "romance", "pt-br", "ja→en". */
  id: string;
  scope: PackScope;
  /** Semantic version of the pack contents; bump on any value change. */
  version: string;
  /** Which members/varieties the values describe. */
  memberScope: string;
  /** Engine ids this pack configures, e.g. ["E1", "E2", "E10"]. */
  engines: string[];
  /** Named dials. Keys are engine-defined; values always carry grades. */
  dials: Record<string, Graded<DialValue>>;
}

/** Engine ids and their roles; the single source for valid engine keys. */
export const ENGINE_IDS = [
  "E1", // scheduler: memory model + review policy
  "E2", // perception training
  "E3", // contrastive vocabulary and notes
  "E4", // script instruction and scaffold fading
  "E5", // comprehensible input selection
  "E6", // fluency work on known material
  "E7", // corrective feedback policy
  "E8", // assessment and placement
  "E9", // intercomprehension fast-tracks
  "E10", // grammar capsules and sequencing
  "E11", // register, variety, and script modules
  "E12", // vocabulary selection and batching constraints
  "E13", // motivation and messaging
  "E14", // content generation behind QA gates
] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

export function isEngineId(value: unknown): value is EngineId {
  return (ENGINE_IDS as readonly string[]).includes(value as string);
}
