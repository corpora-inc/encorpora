import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import type { RewardClassOpen } from "../../../rewards/class-contracts";
import type { RewardSettings } from "../../../rewards/settings";
import {
  rewardVariables,
  SECONDS_PER_MINUTE,
  type DialId,
} from "../../../rewards/variables";
import { useLoggedError } from "../../feedback";
import { useSessionOrNull } from "../../lib/session";
import { Chips } from "../../ui/Chips";
import { Reveal } from "../../ui/Reveal";
import { Segmented } from "../../ui/Segmented";
import { Stepper } from "../../ui/Stepper";
import { Switch } from "../../ui/Switch";
import { Toast } from "../../ui/Toast";
import experience from "../school/classroom/Experience.module.css";
import { LeaveOffRow } from "../school/classroom/LeaveOffRow";
import {
  OWN_REWARDS,
  rewardClassOptions,
  rewardsFailure,
  useRewardLeaveOff,
  useRewardSettingsWrite,
} from "./api";
import { RewardsGames } from "./RewardsGames";
import styles from "./Rewards.module.css";

/** Whose practice earns, in the words of whoever sets it: a teacher's
 * students, a parent's children, or your own. */
export type RewardsOf = "class" | "family" | "own";
export type RewardWords = {
  one: string;
  many: string;
  place: string;
  /** The rewards themselves, as a message names them. */
  rewards: string;
  /** When the market opens: any time, and after practice. */
  anyTime: string;
  afterPractice: string;
  /** A game's switch, over its picture. */
  gameOn: string;
  /** The one switch, and what it turns on. */
  title: string;
  /** The switch's own words, where a heading over it already says `title`. */
  turnOn?: string;
  about: string;
  /** When they may spend what they earned. */
  opens: string;
  /** What must be saved first. */
  entry: (seconds: number, registry: string) => string;
  /** Over the games to choose from. */
  which: string;
  /** The days chosen, as a group. */
  days: string;
  leaveOff: string;
  leftOff: string;
  /** What an adult changes most comes first: a parent sets a limit and
   * picks games; what earns time is set once. */
  limitsFirst: boolean;
};
const market = {
  title: "Rewards",
  about:
    "Practice adds time to a bank. The bank opens the market: avatar items and games. Help never costs anything.",
  opens: "When the market opens",
  entry: (_seconds: number, registry: string) => `${registry}.`,
  which: "Games",
  days: "Market days",
  leaveOff: "Leave off rewards",
  limitsFirst: false,
};
const others = (one: string, many: string, place: string): RewardWords => ({
  one,
  many,
  place,
  rewards: "this class’s rewards",
  anyTime: `Once a ${one}’s bank holds enough.`,
  afterPractice: `Once a ${one} has answered this many problems that day.`,
  gameOn: `On for the ${place}`,
  ...market,
  leftOff: "earn no time and see no market. Their practice doesn’t change.",
});
/** At home and in a class the thing itself is games: a parent or a teacher
 * never meets a "market". */
const games = (one: string, many: string, place: string): RewardWords => ({
  ...others(one, many, place),
  rewards: `this ${place}’s games`,
  title: "Games",
  about:
    "Practice earns time for games and avatar items. Help never costs any.",
  opens: "When they can play",
  anyTime: `Whenever a ${one} has enough time saved.`,
  afterPractice: `Once a ${one} has answered this many problems that day.`,
  entry: (seconds) =>
    seconds
      ? `Play starts with ${shortTime(seconds)} saved.`
      : "Play starts with any time saved.",
  which: "Which games",
  days: "Days to play",
  leaveOff: "Leave off games",
  leftOff: "earn no time and see no games. Their practice doesn’t change.",
  limitsFirst: true,
});
const words: Record<RewardsOf, RewardWords> = {
  class: {
    ...games("student", "students", "class"),
    turnOn: "On for the class",
  },
  family: games("child", "children", "family"),
  own: {
    one: "you",
    many: "you",
    place: "you",
    rewards: "rewards",
    anyTime: "Once your bank holds enough.",
    afterPractice: "Once you’ve answered this many problems that day.",
    gameOn: "On for you",
    ...market,
    leftOff: "",
  },
};
export const rewardWords = (whose: RewardsOf): RewardWords => words[whose];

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
/** A dial's value for this class: its adults' choice, else what the
 * learner's policy gives (`dialDefaults`). */
function dialOf<T>(rewards: RewardClassOpen, id: DialId): T {
  const chosen = rewards.settings.dials[id];
  return (chosen !== undefined ? chosen : rewards.dialDefaults[id]) as T;
}
/** A dial's plain words, the registry's own (src/rewards/variables.ts). */
const wordsOf = (id: DialId, value: unknown) =>
  (rewardVariables[id].adult!.words as (value: unknown) => string)(value);
const labelOf = (id: DialId) => rewardVariables[id].adult!.label;
const shortTime = (seconds: number) =>
  seconds % SECONDS_PER_MINUTE === 0
    ? `${seconds / SECONDS_PER_MINUTE} min`
    : `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, "0")}`;
/** Seconds a learner must have saved before they can play. */
export const playStarts = (rewards: RewardClassOpen) =>
  dialOf<number>(rewards, "bank.entrySeconds");
/** The most a learner may play in a day, in words. */
export const dayLimit = (rewards: RewardClassOpen) => {
  const limit = dialOf<number | null>(rewards, "limit.dailySeconds");
  return limit === null ? "No daily limit" : `${shortTime(limit)} a day`;
};
const EARN_STEP = 15;
/** The daily limit moves by five minutes: 0 is no limit. */
const LIMIT_STEP = 5 * SECONDS_PER_MINUTE;
const BASES: { value: "right-answers" | "active-time"; label: string }[] = [
  { value: "right-answers", label: "Right answers" },
  { value: "active-time", label: "Practice time" },
];

/**
 * The adult's controls (docs/rewards.md, "For adults"): one switch turns
 * rewards on or off (a family's and your own start on); while on, what earns time and how much, what the bank must
 * hold before the market opens, the day's limit, when the market may open,
 * which games are on, and who is left off. Each says in plain words what it does. Every choice
 * shows at once and saves itself; a refused one goes back and says why in a
 * toast that covers nothing. The rows under the switch fold away while it's
 * off, their values kept. Your own (`OWN_REWARDS`) are the same controls with
 * no one to leave off.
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
  /** A family's Settings can hold two of these: the children's and your own. */
  const id = useId();
  const send = (change: Partial<RewardSettings>, doing: string) =>
    write.mutate(change, {
      onError: (failure) =>
        setError(rewardsFailure(failure, doing, words.rewards)),
    });
  const dial = (id: DialId, value: unknown) =>
    send({ dials: { [id]: value } }, "That change");
  const days = settings.marketDays.map(String);
  const describe: Record<RewardSettings["marketOpens"], string> = {
    always: words.anyTime,
    "after-practice": words.afterPractice,
    days: "Only on the days chosen.",
  };
  const basis = dialOf<"right-answers" | "active-time">(rewards, "earn.basis");
  const earnId: DialId =
    basis === "active-time"
      ? "earn.secondsPerActiveMinute"
      : "earn.secondsPerRightAnswer";
  const earn = dialOf<number>(rewards, earnId);
  const entry = dialOf<number>(rewards, "bank.entrySeconds");
  const limit = dialOf<number | null>(rewards, "limit.dailySeconds");
  const earnRange = rewardVariables[earnId] as { min: number; max: number };
  const entryRange = rewardVariables["bank.entrySeconds"] as { max: number };
  const limitRange = rewardVariables["limit.dailySeconds"] as { max: number };
  const earning = (
    <>
      <section
        className={experience.row}
        aria-labelledby={`${id}-earn`}
        data-setting="earn"
      >
        <div className={experience.rowText}>
          <h2 id={`${id}-earn`}>{labelOf("earn.basis")}</h2>
          <p>{wordsOf(earnId, earn)}.</p>
        </div>
        <div className={styles.control}>
          <Segmented
            label={labelOf("earn.basis")}
            options={BASES}
            value={basis}
            compact
            dense
            disabled={!canEdit}
            onChange={(next) => {
              if (next !== basis) dial("earn.basis", next);
            }}
          />
          <div className={styles.sub}>
            {canEdit ? (
              <Stepper
                label={labelOf(earnId)}
                value={earn}
                min={Math.ceil(earnRange.min / EARN_STEP) * EARN_STEP}
                max={Math.floor(earnRange.max / EARN_STEP) * EARN_STEP}
                step={EARN_STEP}
                format={shortTime}
                onChange={(value) => dial(earnId, value)}
              />
            ) : (
              <p className={styles.fixed}>{shortTime(earn)}</p>
            )}
          </div>
        </div>
      </section>
      <section
        className={experience.row}
        aria-labelledby={`${id}-entry`}
        data-setting="entry"
      >
        <div className={experience.rowText}>
          <h2 id={`${id}-entry`}>{labelOf("bank.entrySeconds")}</h2>
          <p>{words.entry(entry, wordsOf("bank.entrySeconds", entry))}</p>
        </div>
        <div className={styles.control}>
          {canEdit ? (
            <Stepper
              label={labelOf("bank.entrySeconds")}
              hideLabel
              value={entry}
              min={0}
              max={entryRange.max}
              step={SECONDS_PER_MINUTE}
              format={(seconds) => (seconds ? shortTime(seconds) : "None")}
              onChange={(value) => dial("bank.entrySeconds", value)}
            />
          ) : (
            <p className={styles.fixed}>{shortTime(entry)}</p>
          )}
        </div>
      </section>
    </>
  );
  const limits = (
    <>
      <section
        className={experience.row}
        aria-labelledby={`${id}-limit`}
        data-setting="daily-limit"
      >
        <div className={experience.rowText}>
          <h2 id={`${id}-limit`}>{labelOf("limit.dailySeconds")}</h2>
          <p>{wordsOf("limit.dailySeconds", limit)}.</p>
        </div>
        <div className={styles.control}>
          {canEdit ? (
            <Stepper
              label={labelOf("limit.dailySeconds")}
              hideLabel
              value={limit ?? 0}
              min={0}
              max={limitRange.max}
              step={LIMIT_STEP}
              format={(seconds) => (seconds ? shortTime(seconds) : "No limit")}
              onChange={(value) =>
                dial("limit.dailySeconds", value === 0 ? null : value)
              }
            />
          ) : (
            <p className={styles.fixed}>
              {limit === null ? "No limit" : shortTime(limit)}
            </p>
          )}
        </div>
      </section>
      <section
        className={experience.row}
        aria-labelledby={`${id}-market`}
        data-setting="market-opens"
      >
        <div className={experience.rowText}>
          <h2 id={`${id}-market`}>{words.opens}</h2>
          <p>{describe[settings.marketOpens]}</p>
        </div>
        <div className={styles.control}>
          <Segmented
            label={words.opens}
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
                label={words.days}
                options={WEEK}
                value={days}
                disabled={!canEdit}
                onChange={(next) => {
                  // The last day stays: set days need one.
                  if (!next.length) {
                    setError(`Choose at least one day, or “Any time”.`);
                    return;
                  }
                  send({ marketDays: next.map(Number).sort() }, "That change");
                }}
              />
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
  const games = (
    <RewardsGames
      classId={classId}
      rewards={rewards}
      words={words}
      onError={setError}
    />
  );
  return (
    <div className={styles.controls} data-rewards-controls="">
      <section
        className={`${experience.row} ${experience.switchRow} ${styles.switchRow}`}
        data-setting="rewards"
      >
        <Switch
          label={words.turnOn ?? words.title}
          checked={settings.enabled}
          disabled={!canEdit}
          detail={words.about}
          onChange={(enabled) =>
            send(
              { enabled },
              `Turning ${words.title.toLowerCase()} ${enabled ? "on" : "off"}`,
            )
          }
        />
      </section>
      <Reveal open={settings.enabled}>
        <div className={experience.rows}>
          {words.limitsFirst ? (
            <>
              {limits}
              {games}
              {earning}
            </>
          ) : (
            <>
              {earning}
              {limits}
              {games}
            </>
          )}
          {classId !== OWN_REWARDS && (
            <LeaveOffRow
              id="rewards-left-off"
              title={words.leaveOff}
              label={words.leaveOff.replace("Leave", "Left")}
              none={`${Many} added to this ${words.place} show here.`}
              students={students}
              disabled={!canEdit}
              onChange={(change) =>
                leaveOff.mutate(change, {
                  onError: (failure) =>
                    setError(
                      rewardsFailure(failure, "That change", words.rewards),
                    ),
                })
              }
            >
              {Many} left off {words.leftOff}
            </LeaveOffRow>
          )}
        </div>
      </Reveal>
      <Toast message={error} onDismiss={() => setError("")} />
    </div>
  );
}
