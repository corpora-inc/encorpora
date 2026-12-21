import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import {
  alignmentEnabled,
  curriculumCatalog,
} from "../curriculum/alignment/catalog.js";
import type { CompiledEdition } from "../curriculum/alignment/compiler.js";
import type {
  CurriculumGoal,
  CurriculumView,
} from "../curriculum/alignment/contracts.js";
import { can, actorPerson, type SchoolTarget } from "./authz.js";
import { SchoolError } from "./contracts.js";
import { recordEvent } from "./events.js";

import { studentInClassSql } from "./principal.js";
import type { SchoolRouteContext } from "./routes.js";

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/);
const focus = z.strictObject({
  edition: id,
  course: id,
  node: id,
  paused: z.boolean(),
});
const write = z.strictObject({
  version: z.string().length(64),
  edition: id.nullable(),
  focus: focus.nullable(),
});
const binding = z.strictObject({
  edition: id.nullable(),
  generation: z.uuid(),
  changed: z.iso.datetime(),
});
const current = focus.extend({
  binding: z.string(),
  revision: z.string(),
  session: z.uuid(),
  changed: z.iso.datetime(),
});
type Bound = z.infer<typeof binding>;
type Values = { curriculum?: unknown; curriculumFocus?: unknown };
type Catalog = ReadonlyMap<string, CompiledEdition>;
type Target = Extract<SchoolTarget, { kind: "class" | "org" }>;
type Db = Pick<PoolClient, "query">;
const scopeId = (t: Target) => (t.kind === "org" ? t.orgId : t.classId);
function override(values: Values) {
  const parsed = binding.safeParse(values.curriculum);
  return parsed.success ? parsed.data : undefined;
}
/** A new selection generation invalidates inherited goals, including after
 * switching an edition away and back. Explicit class overrides are local. */
function resolve(chain: readonly Values[]) {
  let edition: string | null = null;
  let key = "";
  for (const values of chain) {
    const local = override(values);
    if (!local) continue;
    if (local.edition !== "inherit") {
      edition = local.edition;
      key = "";
    }
    key += "/" + local.generation;
  }
  return { edition, key };
}
function activeGoal(
  catalog: Catalog,
  above: Values[],
  here: Values,
  session: string,
) {
  const data = current.safeParse(here.curriculumFocus);
  if (!data.success) return;
  const f = data.data;
  const picked = resolve([...above, here]);
  if (
    f.session !== session ||
    f.edition !== picked.edition ||
    f.binding !== picked.key
  )
    return;
  const entry = catalog.get(f.edition);
  if (!entry || entry.focusRevision(f.node) !== f.revision) return;
  const goal = entry.goal(f.course, f.node);
  if (goal) return { focus: f, goal };
}
function show(edition: string | null, catalog: Catalog) {
  return edition && catalog.has(edition) ? edition : null;
}
async function readState(db: Db, target: Target) {
  const path =
    target.kind === "org"
      ? target.path.slice(0, target.path.indexOf(target.orgId))
      : target.path;
  const result = await db.query(
    `SELECT scope_kind,scope_id,jsonb_build_object('curriculum',"values"->'curriculum','curriculumFocus',"values"->'curriculumFocus') AS "values" FROM amp_scope_settings
   WHERE (scope_kind='org' AND scope_id=ANY($1::uuid[])) OR (scope_kind=$2 AND scope_id=$3)`,
    [path, target.kind, scopeId(target)],
  );
  const get = (kind: string, key: string): Values =>
    result.rows.find((row) => row.scope_kind === kind && row.scope_id === key)
      ?.values ?? {};
  const above = path.map((x) => get("org", x));
  const here = get(target.kind, scopeId(target));
  const session =
    target.kind === "class"
      ? ((
          await db.query(
            `SELECT c.session_id FROM amp_classes c JOIN amp_orgs o ON o.id=c.org_id
 JOIN amp_academic_sessions s ON s.id=c.session_id
 WHERE c.id=$1 AND c.archived_at IS NULL AND s.ends_on>=(now() AT TIME ZONE o.timezone)::date`,
            [target.classId],
          )
        ).rows[0]?.session_id as string | undefined)
      : undefined;
  return { above, here, session };
}
function view(
  state: Awaited<ReturnType<typeof readState>>,
  target: Target,
  writer: boolean,
  catalog: Catalog,
): CurriculumView {
  const { here, above, session } = state;
  const local = override(here);
  const inheritedEdition = show(resolve(above).edition, catalog);
  const effectiveEdition = show(resolve([...above, here]).edition, catalog);
  const saved = session
    ? activeGoal(catalog, above, here, session)?.focus
    : undefined;
  const selected =
    !local || local.edition === "inherit"
      ? "inherit"
      : show(local.edition, catalog);
  // A stale tab must not rebind an old lesson after a new term, a change
  // of inherited curriculum, a simultaneous write or a mapping revision.
  const version = createHash("sha256")
    .update(
      JSON.stringify([
        scopeId(target),
        session,
        resolve(above).key,
        local?.generation,
        JSON.stringify(
          here.curriculumFocus ?? null,
          Object.keys(here.curriculumFocus ?? {}).sort(),
        ),
        [...catalog.values()].map((c) => c.summary.revision),
      ]),
    )
    .digest("hex");
  return {
    version,
    edition: selected,
    effectiveEdition,
    inheritedEdition,
    canWrite: writer && (target.kind === "org" || !!session),
    focus: saved
      ? {
          edition: saved.edition,
          course: saved.course,
          node: saved.node,
          paused: saved.paused,
        }
      : null,
    updatedAt: saved?.changed ?? local?.changed ?? null,
  };
}
export async function readCurriculum({
  target,
  db,
  actor,
}: SchoolRouteContext<Target>) {
  const catalog = await curriculumCatalog();
  if (!catalog.size)
    return {
      version: "",
      edition: "inherit",
      effectiveEdition: null,
      inheritedEdition: null,
      focus: null,
      updatedAt: null,
      canWrite: false,
    } satisfies CurriculumView;
  return view(
    await readState(db, target),
    target,
    can(actor, "settings.write", target),
    catalog,
  );
}
export async function writeCurriculum({
  target,
  request,
  actor,
  repository,
}: SchoolRouteContext<Target>) {
  const input = write.parse(request.body);
  const catalog = await curriculumCatalog();
  if (!catalog.size) throw new SchoolError(404, "not_found");
  if (
    input.edition !== null &&
    input.edition !== "inherit" &&
    !catalog.has(input.edition)
  )
    throw new SchoolError(400, "invalid_curriculum");
  if (input.focus && target.kind !== "class")
    throw new SchoolError(400, "invalid_curriculum_focus");
  return repository.transaction(async (db) => {
    const keys = [target.kind, scopeId(target)];
    await db.query(
      `INSERT INTO amp_scope_settings(scope_kind,scope_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,
      keys,
    );
    await db.query(
      `SELECT 1 FROM amp_scope_settings WHERE scope_kind=$1 AND scope_id=$2 FOR UPDATE`,
      keys,
    );
    const state = await readState(db, target);
    const before = view(state, target, true, catalog);
    if (before.version !== input.version)
      throw new SchoolError(409, "stale_curriculum");
    if (!before.canWrite) throw new SchoolError(409, "class_inactive");
    const changed = new Date().toISOString();
    const existing = override(state.here);
    const local: Bound =
      existing && existing.edition === input.edition
        ? existing
        : { edition: input.edition, generation: randomUUID(), changed };
    const selection = resolve([...state.above, { curriculum: local }]);
    const f = input.focus;
    let saved: z.infer<typeof current> | undefined;
    if (f) {
      const e = catalog.get(f.edition);
      if (
        !state.session ||
        f.edition !== selection.edition ||
        !e?.goal(f.course, f.node)
      )
        throw new SchoolError(409, "invalid_curriculum_focus");
      saved = {
        ...f,
        session: state.session,
        binding: selection.key,
        revision: e.focusRevision(f.node)!,
        changed,
      };
    }
    const here = { curriculum: local, curriculumFocus: saved };
    const after = view({ ...state, here }, target, true, catalog);
    const summary = (v: CurriculumView) => ({
      edition: v.edition,
      focus: v.focus,
    });
    if (
      JSON.stringify(summary(before)) === JSON.stringify(summary(after)) &&
      !!state.here.curriculumFocus === !!saved &&
      (!existing || existing.edition === input.edition)
    )
      return before;
    await db.query(
      `UPDATE amp_scope_settings SET "values"=("values"-'curriculumFocus') || $3::jsonb, updated_at=now()
    WHERE scope_kind=$1 AND scope_id=$2`,
      [...keys, JSON.stringify(here)],
    );
    await recordEvent(db, {
      orgId: target.orgId,
      actorPersonId: actorPerson(actor, target),
      action: "curriculum.changed",
      targetKind: target.kind,
      targetId: scopeId(target),
      detail: { before: summary(before), after: summary(after) },
    });

    return after;
  });
}

/** One set-based read for all currently enrolled classes, including practice
 * on another device. No classroom identifiers leave the resolver. */
export async function learnerCurriculumGoals(
  db: Db,
  learnerId: string,
): Promise<readonly CurriculumGoal[]> {
  if (!alignmentEnabled()) return [];
  const result = await db.query(
    `SELECT c.session_id, jsonb_build_object('curriculum',cs."values"->'curriculum',
     'curriculumFocus',cs."values"->'curriculumFocus') AS here, ARRAY(
     SELECT jsonb_build_object('curriculum',s."values"->'curriculum') FROM unnest(o.path) WITH ORDINALITY AS path(id,n)
     JOIN amp_scope_settings s ON s.scope_kind='org' AND s.scope_id=path.id ORDER BY path.n
   ) AS above
   FROM amp_people p JOIN amp_enrollments e ON e.person_id=p.id
   JOIN amp_classes c ON c.id=e.class_id JOIN amp_orgs o ON o.id=c.org_id
   JOIN amp_academic_sessions term ON term.id=c.session_id
   JOIN amp_scope_settings cs ON cs.scope_kind='class' AND cs.scope_id=c.id
   WHERE p.learner_id=$1 AND c.archived_at IS NULL AND cs."values" ? 'curriculumFocus'
   AND (now() AT TIME ZONE o.timezone)::date BETWEEN term.starts_on AND term.ends_on
   AND ${studentInClassSql("e", "p", "c", "o")} ORDER BY c.id`,
    [learnerId],
  );
  if (!result.rows.length) return [];
  const catalog = await curriculumCatalog();
  if (!catalog.size) return [];
  const seen = new Map<string, CurriculumGoal>();
  for (const row of result.rows) {
    const active = activeGoal(catalog, row.above, row.here, row.session_id);
    if (active && !active.focus.paused)
      seen.set(active.goal.revision, active.goal);
  }
  return [...seen.values()];
}
