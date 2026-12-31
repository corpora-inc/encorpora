/**
 * Audio banks live in object storage, never in git. The host resolves a
 * manifest per contrast from a configurable base URL and validates it
 * with the engine's validator before trusting it; absent or invalid
 * banks degrade to the engine's bank-pending trials, never to a crash.
 */
import {
  validateBankManifest,
  type BankManifest,
  type PerceptionContrast,
} from "@corpan-beyond/engine-perception/browser";

export const BANK_VERSION = "0.2.0";
const OBJECT_ROOT = "corpan-beyond/audio-banks/en";

export const manifestUrl = (
  base: string,
  contrastId: string,
  version: string = BANK_VERSION,
): string =>
  `${base.replace(/\/$/, "")}/${OBJECT_ROOT}/${contrastId}/${version}/manifest.json`;

export const audioUrl = (base: string, objectKey: string): string =>
  `${base.replace(/\/$/, "")}/${objectKey}`;

export interface ManifestFetch {
  manifest?: BankManifest;
  problems: string[];
}

export async function fetchManifest(
  base: string,
  contrast: PerceptionContrast,
  version: string = BANK_VERSION,
): Promise<ManifestFetch> {
  const url = manifestUrl(base, contrast.id, version);
  let payload: unknown;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return { problems: [`${contrast.id}: no bank at ${url} (${response.status})`] };
    }
    payload = await response.json();
  } catch (error) {
    return {
      problems: [`${contrast.id}: bank fetch failed: ${String(error)}`],
    };
  }
  const manifest = payload as BankManifest;
  let errors: string[];
  try {
    errors = validateBankManifest(manifest, contrast);
  } catch (error) {
    // The validator assumes the right rough shape; JSON that is null, an
    // array, or missing fields must degrade like any other bad bank.
    errors = [`not a manifest (${String(error)})`];
  }
  if (errors.length > 0) {
    return {
      problems: errors.map((e) => `${contrast.id}: invalid manifest: ${e}`),
    };
  }
  return { manifest, problems: [] };
}
