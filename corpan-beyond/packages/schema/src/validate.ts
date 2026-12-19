/**
 * Validators. Deterministic, dependency-free. Each returns a list of
 * human-readable errors; empty means valid. Validators enforce the evidence
 * law: graded values must carry at least one source reference.
 */
import {
  PACE_MODIFIER_MAX,
  PACE_MODIFIER_MIN,
  type TransferCell,
  type TransferProperty,
} from "./cell.js";
import { isEvidenceGrade, type EvidenceRef, type Graded } from "./evidence.js";
import { isEngineId, PACK_SCOPES, type ParameterPack } from "./pack.js";
import {
  CEFR_LEVELS,
  RECENCY,
  type LanguageCode,
  type LearnerProfile,
} from "./profile.js";
import type { ReviewEvent, SrsBenchmarkRow } from "./telemetry.js";

const LANGUAGE_CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;

/** True when the value is a lowercase language code this system accepts. */
export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === "string" && LANGUAGE_CODE.test(value);
}

function checkRefs(refs: EvidenceRef[], where: string, errors: string[]): void {
  if (refs.length === 0) {
    errors.push(`${where}: graded value has no evidence refs`);
  }
  for (const ref of refs) {
    if (ref.source.trim() === "") {
      errors.push(`${where}: evidence ref with empty source`);
    }
  }
}

export function validateProfile(profile: LearnerProfile): string[] {
  const errors: string[] = [];
  if (!LANGUAGE_CODE.test(profile.native)) {
    errors.push(`native: invalid language code "${profile.native}"`);
  }
  if (!LANGUAGE_CODE.test(profile.target)) {
    errors.push(`target: invalid language code "${profile.target}"`);
  }
  if (profile.native === profile.target) {
    errors.push("target equals native language");
  }
  const seen = new Set<string>([profile.native]);
  for (const [i, known] of profile.known.entries()) {
    const where = `known[${i}] (${known.code})`;
    if (!LANGUAGE_CODE.test(known.code)) {
      errors.push(`${where}: invalid language code`);
    }
    if (seen.has(known.code)) {
      errors.push(`${where}: duplicate language`);
    }
    seen.add(known.code);
    if (!(CEFR_LEVELS as readonly string[]).includes(known.proficiency)) {
      errors.push(`${where}: invalid proficiency "${known.proficiency}"`);
    }
    if (!(RECENCY as readonly string[]).includes(known.recency)) {
      errors.push(`${where}: invalid recency "${known.recency}"`);
    }
  }
  return errors;
}

function validateProperty(
  property: TransferProperty,
  where: string,
  errors: string[],
): void {
  if (property.id.trim() === "") errors.push(`${where}: empty property id`);
  if (property.statement.trim() === "") {
    errors.push(`${where}: empty statement`);
  }
  if (property.engines.length === 0) {
    errors.push(`${where}: property configures no engines`);
  }
  for (const engine of property.engines) {
    if (!isEngineId(engine)) {
      errors.push(`${where}: unknown engine "${engine}"`);
    }
  }
  if (property.members !== undefined) {
    if (property.members.length === 0) {
      errors.push(`${where}: members present but empty`);
    }
    for (const member of property.members) {
      if (!LANGUAGE_CODE.test(member)) {
        errors.push(`${where}: invalid member code "${member}"`);
      }
    }
  }
  if (!isEvidenceGrade(property.grade)) {
    errors.push(`${where}: invalid grade "${String(property.grade)}"`);
  }
  checkRefs(property.refs, where, errors);
}

export function validateCell(cell: TransferCell): string[] {
  const errors: string[] = [];
  const pair = `${cell.l1}→${cell.target}`;
  if (!LANGUAGE_CODE.test(cell.l1)) {
    errors.push(`${pair}: invalid l1 code`);
  }
  if (!LANGUAGE_CODE.test(cell.target)) {
    errors.push(`${pair}: invalid target code`);
  }
  if (cell.l1 === cell.target) {
    errors.push(`${pair}: l1 equals target`);
  }
  if (cell.memberScope.trim() === "") {
    errors.push(`${pair}: memberScope must state which varieties the values describe`);
  }
  if (cell.l1Members !== undefined) {
    if (cell.l1Members.length === 0) {
      errors.push(`${pair}: l1Members present but empty`);
    }
    for (const member of cell.l1Members) {
      if (!LANGUAGE_CODE.test(member)) {
        errors.push(`${pair}: invalid member code "${member}"`);
      }
      if (member === cell.target) {
        errors.push(`${pair}: target "${member}" listed as an l1 member`);
      }
    }
  }
  if (
    !Number.isFinite(cell.paceModifier) ||
    cell.paceModifier < PACE_MODIFIER_MIN ||
    cell.paceModifier > PACE_MODIFIER_MAX
  ) {
    errors.push(
      `${pair}: paceModifier ${cell.paceModifier} outside [${PACE_MODIFIER_MIN}, ${PACE_MODIFIER_MAX}]`,
    );
  }
  if (!isEvidenceGrade(cell.evidenceGrade)) {
    errors.push(`${pair}: invalid cell grade "${String(cell.evidenceGrade)}"`);
  }
  checkRefs(cell.evidenceRefs, pair, errors);
  for (const [i, p] of cell.positiveProperties.entries()) {
    validateProperty(p, `${pair} positive[${i}]`, errors);
  }
  for (const [i, p] of cell.negativeProperties.entries()) {
    validateProperty(p, `${pair} negative[${i}]`, errors);
  }
  const setIds = new Set<string>();
  for (const [i, set] of cell.falseFriendSets.entries()) {
    const where = `${pair} falseFriendSets[${i}]`;
    if (set.id.trim() === "") errors.push(`${where}: empty id`);
    if (setIds.has(set.id)) errors.push(`${where}: duplicate set id "${set.id}"`);
    setIds.add(set.id);
    if (set.items.length < 1) errors.push(`${where}: empty item list`);
    for (const item of set.items) {
      if (item.trim() === "") errors.push(`${where}: empty item`);
    }
    if (set.members !== undefined) {
      if (set.members.length === 0) {
        errors.push(`${where}: members present but empty`);
      }
      for (const member of set.members) {
        if (member === cell.target) {
          errors.push(`${where}: target "${member}" listed as a member`);
        } else if (
          member !== cell.l1 &&
          !(cell.l1Members ?? []).includes(member)
        ) {
          errors.push(`${where}: member "${member}" is not in this cell's group`);
        }
      }
    }
    if (set.refs !== undefined) {
      for (const ref of set.refs) {
        if (ref.source.trim() === "") {
          errors.push(`${where}: evidence ref with empty source`);
        }
      }
    }
  }
  return errors;
}

export function validatePack(pack: ParameterPack): string[] {
  const errors: string[] = [];
  if (pack.id.trim() === "") errors.push("pack: empty id");
  if (!(PACK_SCOPES as readonly string[]).includes(pack.scope)) {
    errors.push(`${pack.id}: invalid scope "${pack.scope}"`);
  }
  if (!SEMVER.test(pack.version)) {
    errors.push(`${pack.id}: version "${pack.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (pack.memberScope.trim() === "") {
    errors.push(`${pack.id}: memberScope must state which varieties the values describe`);
  }
  if (pack.engines.length === 0) {
    errors.push(`${pack.id}: pack configures no engines`);
  }
  for (const engine of pack.engines) {
    if (!isEngineId(engine)) {
      errors.push(`${pack.id}: unknown engine "${engine}"`);
    }
  }
  for (const [name, dial] of Object.entries(pack.dials)) {
    const where = `${pack.id} dial "${name}"`;
    const graded = dial as Graded<unknown>;
    if (!isEvidenceGrade(graded.grade)) {
      errors.push(`${where}: invalid grade "${String(graded.grade)}"`);
    }
    checkRefs(graded.refs, where, errors);
  }
  return errors;
}

/**
 * The never-batch rule (T1): an introduction batch may contain at most one
 * member of any confusable set (semantic cluster, same-radical characters,
 * same-root forms, false-friend pairs). Returns the violations.
 */
export function validateIntroductionBatch(
  batchItemIds: readonly string[],
  confusableSets: ReadonlyMap<string, readonly string[]>,
): string[] {
  const errors: string[] = [];
  const batch = new Set(batchItemIds);
  for (const [setId, members] of confusableSets) {
    const present = members.filter((m) => batch.has(m));
    if (present.length > 1) {
      errors.push(
        `batch contains ${present.length} members of confusable set "${setId}": ${present.join(", ")}`,
      );
    }
  }
  return errors;
}

/** Derive srs-benchmark rows from review events (per-card order and day
 * deltas computed from timestamps; first review has delta_t = -1). */
export function toSrsBenchmarkRows(events: readonly ReviewEvent[]): SrsBenchmarkRow[] {
  const byCard = new Map<string, ReviewEvent[]>();
  for (const event of events) {
    const list = byCard.get(event.cardId) ?? [];
    list.push(event);
    byCard.set(event.cardId, list);
  }
  const rows: SrsBenchmarkRow[] = [];
  const dayMs = 24 * 60 * 60 * 1000;
  for (const list of byCard.values()) {
    list.sort((a, b) => a.timestampMs - b.timestampMs);
    for (const [i, event] of list.entries()) {
      const prev = i > 0 ? list[i - 1] : undefined;
      rows.push({
        card_id: event.cardId,
        review_th: i + 1,
        delta_t: prev
          ? Math.floor((event.timestampMs - prev.timestampMs) / dayMs)
          : -1,
        rating: event.rating,
      });
    }
  }
  return rows;
}
