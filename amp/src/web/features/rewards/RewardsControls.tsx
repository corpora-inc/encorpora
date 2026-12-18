import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DEFAULT_REWARD_POLICY } from "../../../rewards/policy";
import type { RewardClassOpen } from "../../../rewards/class-contracts";
import type { RewardSettings } from "../../../rewards/settings";
import { useLoggedError } from "../../feedback";
import { useSessionOrNull } from "../../lib/session";
import { Chips } from "../../ui/Chips";
import { Reveal } from "../../ui/Reveal";
import { Segmented } from "../../ui/Segmented";
import { Stepper } from "../../ui/Stepper";
import { Switch } from "../../ui/Switch";
import { Toast } from "../../ui/Toast";
import experience from "../school/classroom/Experience.module.css";
import {
  rewardClassOptions,
  rewardsFailure,
  useRewardLeaveOff,
  useRewardSettingsWrite,
} from "./api";
import styles from "./Rewards.module.css";

/** Who the class's practice belongs to, in its adult's words. */
export type RewardWords = { one: string; many: string; place: string };
export const rewardWords = (family: boolean): RewardWords =>
  family
    ? { one: "child", many: "children", place: "family" }
    : { one: "student", many: "students", place: "class" };

/**
 * A class's rewards, or null where they aren't open to it (`AMP_REWARDS`) or
 * haven't been read: its screens then show nothing of them, as before. The
 * route's loader reads them with the page, so the section is there from the
 * first frame. A failed read is logged; the section stays away rather than
 * claim a setting it doesn't know.
 */
export function useRewardClass(classId: string): RewardClassOpen | null {
  const session = useSessionOrNull();
  const query = useQuery(rewardClassOptions(session, classId));
  useEffect(() => {
    if (query.isError)
      console.error("This class's rewards didn't load", query.error);
  }, [query.isError, query.error]);
  return query.data?.available ? query.data : null;
}

const OPENINGS: { value: RewardSettings["marketOpens"]; label: string }[] = [
  { value: "always", label: "Any time" },
  { value: "after-practice", label: "After practice" },
  { value: "days", label: "Set days" },
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
  (label, day) => ({ value: String(day), label }),
);
/** A week in school order: Monday first. */
const WEEK = [...DAYS.slice(1), DAYS[0]!];
const POLICY_CAP = DEFAULT_REWARD_POLICY.games.dailyCapMinutes;
const minutesLabel = (minutes: number) => (minutes ? `${minutes} min` : "None");

/**
 * The adult's controls: one switch turns rewards on; while on, when the
 * market may open, the day's game time, and who is left off. Every choice
 * shows at once and saves itself; a refused one goes back and says why in a
 * toast that covers nothing. The rows under the switch fold away while it's
 * off, their values kept.
 */
export function RewardsControls({
  classId,
  rewards,
  words,
}: {
  classId: string;
  rewards: RewardClassOpen;
  words: RewardWords;
}) {
  const session = useSessionOrNull();
  const write = useRewardSettingsWrite(session, classId);
  const leaveOff = useRewardLeaveOff(session, classId);
  const [error, setError] = useState("");
  useLoggedError(error);
  const { settings, canEdit, students } = rewards;
  const Many = words.many[0]!.toUpperCase() + words.many.slice(1);
  const send = (change: Partial<RewardSettings>, doing: string) =>
    write.mutate(change, {
      onError: (failure) => setError(rewardsFailure(failure, doing)),
    });
  const days = settings.marketDays.map(String);
  const describe: Record<RewardSettings["marketOpens"], string> = {
    always: `Once a ${words.one} has earned enough points.`,
    "after-practice": `Once a ${words.one} has answered this many problems that day.`,
    days: "Only on the days chosen.",
  };
  return (
    <div className={styles.controls} data-rewards-controls="">
      <section
        className={`${experience.row} ${experience.switchRow} ${styles.switchRow}`}
        data-setting="rewards"
      >
        <Switch
          label="Points and market"
          checked={settings.enabled}
          disabled={!canEdit}
          detail="Correct answers earn points to spend on avatar items and game time."
          onChange={(enabled) =>
            send(
              { enabled },
              enabled ? "Turning rewards on" : "Turning rewards off",
            )
          }
        />
      </section>
      <Reveal open={settings.enabled}>
        <div className={experience.rows}>
          <section
            className={experience.row}
            aria-labelledby="rewards-market"
            data-setting="market-opens"
          >
            <div className={experience.rowText}>
              <h2 id="rewards-market">When the market opens</h2>
              <p>{describe[settings.marketOpens]}</p>
            </div>
            <div className={styles.control}>
              <Segmented
                label="When the market opens"
                options={OPENINGS}
                value={settings.marketOpens}
                compact
                dense
                disabled={!canEdit}
                onChange={(marketOpens) => {
                  if (marketOpens === settings.marketOpens) return;
                  // Set days with none chosen can't open: school days first.
                  send(
                    marketOpens === "days" && !settings.marketDays.length
                      ? { marketOpens, marketDays: [1, 2, 3, 4, 5] }
                      : { marketOpens },
                    "That change",
                  );
                }}
              />
              <Reveal open={settings.marketOpens === "after-practice"}>
                <div className={styles.sub}>
                  {canEdit ? (
                    <Stepper
                      label="Answers first"
                      value={settings.practiceAnswers}
                      min={5}
                      max={200}
                      step={5}
                      onChange={(practiceAnswers) =>
                        send({ practiceAnswers }, "That change")
                      }
                    />
                  ) : (
                    <p className={styles.fixed}>
                      {settings.practiceAnswers} answers first
                    </p>
                  )}
                </div>
              </Reveal>
              <Reveal open={settings.marketOpens === "days"}>
                <div className={styles.sub}>
                  <Chips
                    label="Market days"
                    options={WEEK}
                    value={days}
                    disabled={!canEdit}
                    onChange={(next) => {
                      // The last day stays: set days need one.
                      if (!next.length) {
                        setError(
                          "Choose at least one day for the market, or let it open any time.",
                        );
                        return;
                      }
                      send(
                        { marketDays: next.map(Number).sort() },
                        "That change",
                      );
                    }}
                  />
                </div>
              </Reveal>
            </div>
          </section>
          <section
            className={experience.row}
            aria-labelledby="rewards-play"
            data-setting="play-cap"
          >
            <div className={experience.rowText}>
              <h2 id="rewards-play">Game time a day</h2>
              <p>The most minutes of games a {words.one} can buy in a day.</p>
            </div>
            <div className={styles.control}>
              {canEdit ? (
                <Stepper
                  label="Game time a day"
                  hideLabel
                  value={settings.dailyPlayMinutes ?? POLICY_CAP}
                  min={0}
                  max={120}
                  step={5}
                  format={minutesLabel}
                  onChange={(dailyPlayMinutes) =>
                    send({ dailyPlayMinutes }, "That change")
                  }
                />
              ) : (
                <p className={styles.fixed}>
                  {minutesLabel(settings.dailyPlayMinutes ?? POLICY_CAP)}
                </p>
              )}
            </div>
          </section>
          <section
            className={`${experience.row} ${styles.leaveOff}`}
            aria-labelledby="rewards-left-off"
            data-setting="left-off"
          >
            <div className={experience.rowText}>
              <h2 id="rewards-left-off">Leave off rewards</h2>
              <p>
                {Many} left off earn no points and see no market. Their practice
                doesn’t change.
              </p>
            </div>
            {students.length ? (
              <Chips
                label="Left off rewards"
                disabled={!canEdit}
                options={students.map((student) => ({
                  value: student.id,
                  label: student.name,
                }))}
                value={students
                  .filter((student) => student.leftOff)
                  .map((student) => student.id)}
                onChange={(next) => {
                  const chosen = new Set(next);
                  const changed = students.find(
                    (student) => student.leftOff !== chosen.has(student.id),
                  );
                  if (changed)
                    leaveOff.mutate(
                      { id: changed.id, leftOff: chosen.has(changed.id) },
                      {
                        onError: (failure) =>
                          setError(rewardsFailure(failure, "That change")),
                      },
                    );
                }}
              />
            ) : (
              <p className={styles.none}>
                {Many} added to this {words.place} show here.
              </p>
            )}
          </section>
        </div>
      </Reveal>
      <Toast message={error} onDismiss={() => setError("")} />
    </div>
  );
}
