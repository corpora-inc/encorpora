/**
 * The Phase 1 loop, end to end: profile in → merged plan → scheduled
 * session with traces out.
 *
 *   npm run demo -- ja          (native language, target defaults to en)
 *   npm run demo -- es en
 *
 * Demo items are derived from the merged contrast actions so the session
 * content is visibly profile-driven; real item banks arrive in Phase 2.
 */
import { fileURLToPath } from "node:url";
import {
  DEFAULT_POLICY,
  createFsrsModel,
  makeTrace,
  planSession,
} from "@corpan-beyond/engine-fsrs";
import type { LearnerProfile } from "@corpan-beyond/schema";
import { loadCells } from "./loader.js";
import { mergeProfile } from "./merge.js";

const native = process.argv[2] ?? "ja";
const target = process.argv[3] ?? "en";
const dataDir = fileURLToPath(new URL(`../../../data/matrix/${target}/`, import.meta.url));

const profile: LearnerProfile = { native, known: [], target };
const plan = mergeProfile(profile, loadCells(dataDir));

console.log(`\n=== Merged plan: ${native} → ${target} (merge v${plan.mergeVersion}) ===`);
console.log(`pace ×${plan.paceModifier} (copy only) · cells: ${Object.keys(plan.cellsUsed).join(", ")}`);
for (const action of plan.actions) {
  const flag = action.shipMode === "experiment-flag" ? "  [EXPERIMENT FLAG]" : "";
  console.log(
    `  ${action.kind === "exploit" ? "+" : "−"} ${action.propertyId} (${action.engines.join("/")}, grade ${action.grade}, w=${action.weight.toFixed(2)}, via ${action.donor})${flag}`,
  );
  console.log(`      ${action.statement}`);
}

if (plan.falseFriends.length > 0) {
  console.log(`\n=== False friends to pre-empt (paired contrasts) ===`);
  for (const set of plan.falseFriends) {
    console.log(`  ${set.setId} (via ${set.donor}, w=${set.weight.toFixed(2)}, ${set.items.length} items)`);
    for (const item of set.items.slice(0, 3)) console.log(`      ${item}`);
    if (set.items.length > 3) console.log(`      … and ${set.items.length - 3} more`);
  }
}

const contrastItems = plan.actions
  .filter((a) => a.kind === "contrast")
  .map((a) => `drill:${a.propertyId}`);
const session = planSession({
  policy: DEFAULT_POLICY,
  seed: 7,
  dueReviews: [],
  newCandidates: contrastItems,
  confusableSets: new Map(),
  maxItems: DEFAULT_POLICY.newPerSession,
});

const model = createFsrsModel({
  desiredRetention: DEFAULT_POLICY.desiredRetention,
  maximumIntervalDays: DEFAULT_POLICY.maximumIntervalDays,
});
const now = Date.now();
const context = {
  policyVersion: DEFAULT_POLICY.version,
  packVersions: plan.cellsUsed,
  seed: 7,
  nowMs: now,
};

console.log(`\n=== First session (policy v${DEFAULT_POLICY.version}, dr=${DEFAULT_POLICY.desiredRetention}) ===`);
for (const [i, item] of session.queue.entries()) {
  const state = model.newState(now);
  const afterGood = model.review(state, 3, now);
  const trace = makeTrace(context, item.mode, i);
  console.log(
    `  ${i + 1}. ${item.id} — if Good: next in ${afterGood.intervalDays.toFixed(2)}d · trace ${trace.traceId}`,
  );
}
console.log("");
