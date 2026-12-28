import { REWARDS_START_ON_SQL } from "./start-switch.js";

/**
 * A class's rewards switch where a school stands over it (docs/rewards.md,
 * "Where rewards start"). A school or a district keeps its own choice in
 * `amp_scope_settings` beside the rest of the student experience (`games`,
 * with its lock: schools/settings.ts), and `resolveSettings` decides between
 * them: the highest lock holds everyone below it, else the nearest choice
 * wins, the class's own first.
 */

/** A choice as the settings store it. */
export const gamesValue = (on: boolean) => (on ? "on" : "off");

/** Above any org's place in a class's path. */
const CLASS_ORD = 2147483647;
/**
 * SQL for the same rule, in the read a request makes anyway: true, false, or
 * null when no one has chosen. `path` is the class's org chain, top first;
 * `own` the class's own stored choice (`amp_reward_class_settings.enabled`),
 * which is all there is while rewards start nowhere (start-switch.ts).
 */
export const classSwitchSql = (path: string, own: string) =>
  `(CASE WHEN ${REWARDS_START_ON_SQL} THEN (SELECT gc.choice FROM (
      SELECT gs.ord,gs.choice,min(gs.ord) FILTER (WHERE gs.held) OVER () AS held FROM (
        SELECT gp.ord,CASE gv."values"->>'games' WHEN 'on' THEN true WHEN 'off' THEN false END AS choice,
          'games'=ANY(gv.locked) AS held
        FROM unnest(${path}) WITH ORDINALITY gp(id,ord)
        JOIN amp_scope_settings gv ON gv.scope_kind='org' AND gv.scope_id=gp.id
        UNION ALL SELECT ${CLASS_ORD},${own},false) gs) gc
    WHERE gc.choice IS NOT NULL AND (gc.held IS NULL OR gc.ord<=gc.held)
    ORDER BY gc.ord DESC LIMIT 1) ELSE ${own} END)`;
