/**
 * The family the house interface rules are judged on, for the browser suite
 * (verify-house-ui.ts) and the device lane (verify-house-device.ts) alike:
 * the fixture's paid family with rewards on, time in the bank, a week of
 * practice on record, and a child for each lane of the arcade's screens.
 */
import { randomUUID } from "node:crypto";
import type { ShellFixture } from "../app-shell-fixture";
import { PLAYERS } from "../house-screens";

/** Readies the family, and gives who the screens are opened for
 * (house-screens.ts `houseScreens`). */
export async function houseFamily(fixture: ShellFixture): Promise<{
  learner: string;
  child: string;
  players: string[];
}> {
  // Rewards on for the family's class: the arcade is there to open.
  const { class_id: classId } = (
    await fixture.pool.query<{ class_id: string }>(
      "SELECT class_id FROM amp_families WHERE account_id=$1",
      [fixture.paid.account],
    )
  ).rows[0]!;
  await fixture.pool.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled) VALUES($1,true)
     ON CONFLICT (class_id) DO UPDATE SET enabled=true`,
    [classId],
  );
  /** Time in a learner's bank, as answers would have paid it. */
  const bank = (learner: string) =>
    fixture.pool.query(
      `INSERT INTO amp_reward_ledger(id,learner_id,amount,reason,source_id,policy_version,terms_id)
       VALUES($1,$2,$3,'correct',$4,'time-bank-v1',repeat('0',64))`,
      [randomUUID(), learner, 3600, `fixture:${randomUUID()}`],
    );
  /** A child of the family for one lane of the arcade's screens, with access
   * as the fixture's own children have it and time to spend. */
  async function player(name: string) {
    const { id } = await fixture.repository.create(
      fixture.paid.account,
      name,
      2015,
    );
    await fixture.pool.query(
      "INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at) VALUES($1,$2,'pilot',$1,'active',now()-interval '20 days',now()+interval '345 days')",
      [`fixture-${id}`, id],
    );
    await bank(id);
    return id;
  }
  const players: string[] = [];
  for (let i = 0; i < PLAYERS; i++)
    players.push(await player(`Player ${i + 1}`));
  await bank(fixture.paid.jordan.id);
  // A week of practice time on record before any screen opens. The child's
  // page draws its chart from the minutes on record; left to the run, those
  // are whatever the practice screens have clocked by the time the page
  // loads, and the page was judged now with its chart and now without (three
  // sizes of sixteen without it, in one pass of three on the runner,
  // 2026-12-24).
  await fixture.pool.query(
    `INSERT INTO amp_active_days(learner_id,day,surface,active_ms)
     SELECT $1,current_date-n,'practice',(10+n*3)*60000 FROM generate_series(1,6) AS n
     ON CONFLICT (learner_id,day,surface,skill_id) DO UPDATE SET active_ms=EXCLUDED.active_ms`,
    [fixture.paid.jordan.id],
  );
  return {
    learner: fixture.paid.jordan.id,
    child: fixture.paid.avery.id,
    players,
  };
}
