/**
 * Audio-bank manifest: the seam between this engine and generated audio.
 * Banks are built on local compute (the Spark) and live in object storage
 * (S3) next to their manifest — never in git. The engine only ever sees
 * this contract.
 */
import type { PerceptionContrast } from "./contrast.js";

export interface BankTalker {
  talkerId: string;
  /** Coarse, non-identifying descriptor (variety, register). */
  variety?: string;
}

export interface BankFile {
  talkerId: string;
  /** Which side of the minimal pair this recording says. */
  says: "a" | "b";
  /** Object-storage key of the audio file. */
  objectKey: string;
  durationMs?: number;
}

export interface BankItem {
  /** Index into the contrast's pairs. */
  pairIndex: number;
  files: BankFile[];
}

export interface BankManifest {
  bankId: string;
  contrastId: string;
  version: string;
  /** Provenance: the generation job/tool that produced the bank. */
  generatedBy: string;
  talkers: BankTalker[];
  items: BankItem[];
}

const SEMVER = /^\d+\.\d+\.\d+$/;

export function validateBankManifest(
  manifest: BankManifest,
  contrast?: PerceptionContrast,
): string[] {
  const errors: string[] = [];
  const where = manifest.bankId || "<no bankId>";
  if (manifest.bankId.trim() === "") errors.push("manifest with empty bankId");
  if (manifest.contrastId.trim() === "") errors.push(`${where}: empty contrastId`);
  if (!SEMVER.test(manifest.version)) errors.push(`${where}: version must be semver`);
  if (manifest.generatedBy.trim() === "") errors.push(`${where}: empty generatedBy`);
  if (manifest.talkers.length < 2) {
    errors.push(`${where}: fewer than two talkers — multi-talker input is the HVPT default [T2]`);
  }
  const talkerIds = new Set<string>();
  for (const talker of manifest.talkers) {
    if (talker.talkerId.trim() === "") errors.push(`${where}: talker with empty id`);
    if (talkerIds.has(talker.talkerId)) errors.push(`${where}: duplicate talker "${talker.talkerId}"`);
    talkerIds.add(talker.talkerId);
  }
  if (contrast && manifest.contrastId !== contrast.id) {
    errors.push(`${where}: manifest is for "${manifest.contrastId}", not "${contrast.id}"`);
  }
  if (manifest.items.length === 0) errors.push(`${where}: no items`);
  for (const [i, item] of manifest.items.entries()) {
    const iWhere = `${where} items[${i}]`;
    if (contrast && (item.pairIndex < 0 || item.pairIndex >= contrast.pairs.length)) {
      errors.push(`${iWhere}: pairIndex ${item.pairIndex} outside the contrast's pairs`);
    }
    const sides = new Set<string>();
    for (const file of item.files) {
      if (!talkerIds.has(file.talkerId)) {
        errors.push(`${iWhere}: unknown talker "${file.talkerId}"`);
      }
      if (file.objectKey.trim() === "") errors.push(`${iWhere}: empty objectKey`);
      sides.add(file.says);
    }
    if (!sides.has("a") || !sides.has("b")) {
      errors.push(`${iWhere}: both sides of the pair need at least one recording`);
    }
  }
  return errors;
}
