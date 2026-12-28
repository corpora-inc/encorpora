import { useSession } from "../../../lib/session";
import { Reveal } from "../../../ui/Reveal";
import { LockMark, SettingMeta } from "./SettingMeta";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  experienceValues,
  type Experience,
  type ExperienceKey,
  type NamedScope,
  type PresetKey,
} from "../../../../schools/classroom-contracts";
import {
  experiencePresets,
  type ExperiencePreset,
} from "../../../../schools/setup-contracts";
import { Button } from "../../../ui/Button";
import { Segmented } from "../../../ui/Segmented";
import { Switch } from "../../../ui/Switch";
import { Toast } from "../../../ui/Toast";
import type { AuthSession } from "../../../auth";
import {
  experienceOptions,
  say,
  useExperienceWrite,
  useLeaveOff,
  useTeacherShown,
  type ExperienceScope,
} from "./api";
import { orgOptions } from "../api";
import { LeaveOffRow } from "./LeaveOffRow";
import styles from "./Experience.module.css";

const presets: Record<ExperiencePreset, { title: string; detail: string }> = {
  quiet: {
    title: "Quiet focus",
    detail:
      "Each student sees only their own next problem. No levels, no boards.",
  },
  levels: {
    title: "Levels visible",
    detail: "Students see their own working level as it grows.",
  },
  competition: {
    title: "Friendly competition",
    detail: "Levels show, and the class has a top-10 board for growth.",
  },
};

/** A setting that only means something while another one is on: its row
 * shows only then (and folds away, its value kept, when that one is off). */
type DependsOn = { key: ExperienceKey; on: (value: string) => boolean };
/** Boards exist only while Standings is on, for a class or the school. */
const STANDINGS_ON: DependsOn = {
  key: "standings",
  on: (value) => value !== "off",
};
/** Whether a row that depends on another shows, from the value in effect
 * here (a Standings locked Off from above hides its dependents too). */
const shows = (dependsOn: DependsOn | undefined, experience: Experience) =>
  !dependsOn ||
  dependsOn.on(experience.settings[dependsOn.key].value as string);

type Row<K extends ExperienceKey> = {
  key: K;
  title: string;
  dependsOn?: DependsOn;
  options: { value: Experience["settings"][K]["value"]; label: string }[];
  describe: Record<Experience["settings"][K]["value"], string>;
};
const levelsRow: Row<"levels"> = {
  key: "levels",
  title: "Show levels to students",
  options: [
    { value: "hidden", label: "Hidden" },
    { value: "shown", label: "Shown" },
  ],
  // "Choice" was a student's own device toggle; it is gone, and a stored
  // choice reads as shown (schools/student-me.ts `studentLevels`).
  describe: {
    hidden: "Students never see a grade level.",
    choice: "Every student sees their own working level.",
    shown: "Every student sees their own working level.",
  },
};
const standingsRow: Row<"standings"> = {
  key: "standings",
  title: "Standings",
  options: [
    { value: "off", label: "Off" },
    { value: "class", label: "Class" },
    { value: "school", label: "School" },
    { value: "district", label: "District" },
  ],
  describe: {
    off: "No boards. Students see only their own work.",
    class: "Top 10 in the class.",
    school: "Top 10 per grade across the school.",
    district: "Top 10 per grade across the district.",
  },
};
const measureRow: Row<"measure"> = {
  key: "measure",
  dependsOn: STANDINGS_ON,
  title: "What a board counts",
  options: [
    { value: "growth", label: "Growth" },
    { value: "practice", label: "Practice" },
    { value: "level", label: "Level" },
  ],
  describe: {
    growth: "How far each student has come this term.",
    practice: "Problems done without help this term.",
    level: "Each student’s working level.",
  },
};

/** What each does, in one line: a teacher is choosing between the two. */
const DEVICE_LINE =
  "Shared: signed out after 30 idle minutes. Personal: signed in for 90 days.";
const deviceRow: Row<"deviceMode"> = {
  key: "deviceMode",
  title: "Devices",
  options: [
    { value: "shared", label: "Shared" },
    { value: "personal", label: "Personal" },
  ],
  describe: { shared: DEVICE_LINE, personal: DEVICE_LINE },
};
/** The same description for both values keeps the row steady. */
const AI_LINE =
  "Students can ask for an explanation after answering, and teachers for teaching ideas. No names or IDs are sent.";
const aiHelpRow: Row<"aiHelp"> = {
  key: "aiHelp",
  title: "AI help",
  options: [
    { value: "on", label: "On" },
    { value: "off", label: "Off" },
  ],
  describe: { on: AI_LINE, off: AI_LINE },
};
/** The settings that are a choice between values, each a row. The look is
 * not one: it is one switch, "Allow Colorful" (`AllowColorful`, below). */
type ChoiceKey = Exclude<ExperienceKey, "look">;
const rowOf: { [K in ChoiceKey]: Row<K> } = {
  levels: levelsRow,
  standings: standingsRow,
  measure: measureRow,
  deviceMode: deviceRow,
  aiHelp: aiHelpRow,
};

/**
 * Whether the students here may practice in Colorful: one switch, on unless
 * an adult turns it off. On, each student has the Look choice in their own
 * menu and starts where they chose, else by their age. Off, they are in Calm
 * and their menu has no Look at all. Off at a place above shows here as off
 * and says who set it; it can't be turned on below. One line whatever it's
 * set to, so flipping it moves nothing.
 */
function AllowColorful({
  experience,
  onChange,
}: {
  experience: Experience;
  onChange: (allowed: boolean) => void;
}) {
  const { lockedBy } = experience.settings.look;
  const above = !!lockedBy && lockedBy.id !== experience.scope.id;
  return (
    <section
      className={`${styles.row} ${styles.switchRow}`}
      data-setting="look"
    >
      <Switch
        label="Allow Colorful"
        checked={!lockedBy}
        disabled={!experience.canEdit || above}
        detail={
          above
            ? `Set by ${lockedBy.name}`
            : "Each student picks Calm or Colorful in their own menu. Off is Calm."
        }
        onChange={onChange}
      />
    </section>
  );
}

/** One setting as a row: its choices, who set or locked it, the way back to
 * the value above, and an admin's lock. */
export function SettingRow({
  row,
  setting,
  lockable,
  experience,
  disabled,
  note,
  onValue,
  onFollow,
  onLock,
}: {
  row: {
    key: string;
    title: string;
    options: { value: string; label: string }[];
    describe: Record<string, string>;
  };
  setting: {
    value: string;
    own: boolean;
    setBy: NamedScope | null;
    lockedBy: NamedScope | null;
    inherited: { value: string; from: NamedScope | null };
  };
  /** This person may lock it here. */
  lockable: boolean;
  experience: Pick<Experience, "scope" | "canEdit" | "standingsOptions">;
  disabled: boolean;
  note?: string;
  onValue: (value: string) => void;
  onFollow: () => void;
  onLock: (locked: boolean) => void;
}) {
  const lockedAbove =
    !!setting.lockedBy && setting.lockedBy.id !== experience.scope.id;
  const lockedHere =
    !!setting.lockedBy && setting.lockedBy.id === experience.scope.id;
  const fixed = !experience.canEdit || lockedAbove;
  const { value } = setting;
  const options = row.options.filter(
    (option) =>
      row.key !== "standings" ||
      experience.standingsOptions.includes(option.value as never) ||
      option.value === value,
  );
  const said = note ?? row.describe[value];
  const inClass = experience.scope.kind === "class";
  const canLock = lockable && !lockedAbove;
  const lock = (
    <Button
      variant="quiet"
      className={styles.lock}
      aria-pressed={lockedHere}
      aria-label={
        inClass
          ? undefined
          : `Lock ${row.title} for ${experience.scope.name}’s classes`
      }
      disabled={disabled}
      onClick={() => onLock(!lockedHere)}
    >
      <LockMark open={!lockedHere} />
      {lockedHere ? "Locked" : "Lock"}
      {/* A class has only its students below it. */}
      {inClass && " for students"}
    </Button>
  );
  return (
    <section className={styles.row} aria-labelledby={`setting-${row.key}`}>
      <div className={styles.rowText}>
        <h2 id={`setting-${row.key}`}>{row.title}</h2>
        {said && <p>{said}</p>}
      </div>
      <div className={styles.rowControl}>
        <Segmented
          label={row.title}
          options={options}
          value={value}
          compact
          dense
          disabled={fixed || disabled}
          onChange={(next) => {
            if (next !== value) onValue(next);
          }}
        />
        <SettingMeta
          scope={experience.scope.kind === "class" ? "class" : "org"}
          own={setting.own}
          setBy={setting.setBy?.name ?? null}
          lockedAbove={lockedAbove ? (setting.lockedBy?.name ?? null) : null}
          disabled={disabled}
          reset={
            // Nothing to go back to on the same value, or where nobody above
            // set one: the choice beside it does the same.
            !fixed &&
            setting.own &&
            setting.inherited.from !== null &&
            value !== setting.inherited.value
              ? {
                  label: `${inClass ? "Use the school’s:" : "Reset to"} ${
                    options.find(
                      (option) => option.value === setting.inherited.value,
                    )?.label ?? "the default"
                  }`,
                  onClick: onFollow,
                }
              : undefined
          }
        >
          {!inClass && canLock && lock}
        </SettingMeta>
        {/* A class's lock is a line of its own: beside "Use the school’s" its
            words would not fit the action column. */}
        {inClass && canLock && <div className={styles.lockRow}>{lock}</div>}
      </div>
    </section>
  );
}

/** One screen at any scope: what students see, who decided, and what this person
 * can change. A choice shows at once and saves itself. */
export function ExperienceSettings({
  scope,
  experience,
}: {
  scope: ExperienceScope;
  experience: Experience;
}) {
  const session = useSession();
  const write = useExperienceWrite(session, scope);
  const solo =
    useQuery({
      ...orgOptions(session ?? { accountId: "", token: "" }, scope.id),
      enabled: !!session && scope.kind === "org",
      refetchOnMount: false,
    }).data?.solo === true;
  const leaveOff = useLeaveOff(session, scope.id);
  const teacherShown = useTeacherShown(session, scope.id);
  const [error, setError] = useState("");
  const send = (body: Parameters<typeof write.mutate>[0]) =>
    write.mutate(body, {
      onError: (failure) => setError(say(failure, "That change didn’t save.")),
    });
  const { settings } = experience;
  const current = (Object.keys(experienceValues) as ExperiencePreset[]).find(
    (preset) =>
      (Object.keys(experienceValues[preset]) as PresetKey[]).every(
        (key) => settings[key].value === experienceValues[preset][key],
      ),
  );
  const lockedKeys = (Object.keys(settings) as ExperienceKey[]).filter(
    (key) =>
      settings[key].lockedBy &&
      settings[key].lockedBy.id !== experience.scope.id,
  );
  /** A choice a lock above rules out isn't offered as one. */
  const blockedBy = (preset: ExperiencePreset) =>
    lockedKeys.find(
      (key) =>
        key !== "deviceMode" &&
        key !== "look" &&
        key !== "aiHelp" &&
        settings[key].value !== experienceValues[preset][key],
    );
  const choose = (preset: ExperiencePreset) => {
    const wanted = experienceValues[preset];
    send({
      values: Object.fromEntries(
        (Object.keys(wanted) as PresetKey[])
          .filter((key) => !lockedKeys.includes(key))
          .map((key) => [key, wanted[key]]),
      ),
    });
  };
  const levelsShown = settings.levels.value === "shown";
  const row = (key: ChoiceKey) => {
    const dependsOn = (rowOf[key] as Row<ChoiceKey>).dependsOn;
    const setting = (
      <SettingRow
        key={key}
        row={rowOf[key] as Row<ChoiceKey>}
        setting={settings[key]}
        lockable={experience.lockable.includes(key)}
        experience={experience}
        disabled={false}
        {...(key === "measure" &&
        settings.measure.value === "level" &&
        !levelsShown
          ? { note: "Levels aren’t shown here, so boards count growth." }
          : {})}
        onValue={(value) => send({ values: { [key]: value } })}
        onFollow={() => send({ values: { [key]: null } })}
        onLock={(locked) =>
          send({
            locks: { [key]: locked },
            // A lock holds this scope's own choice, whatever it's showing.
            ...(locked && !settings[key].own
              ? { values: { [key]: settings[key].value } }
              : {}),
          })
        }
      />
    );
    return dependsOn ? (
      <Reveal key={key} open={shows(dependsOn, experience)}>
        {setting}
      </Reveal>
    ) : (
      setting
    );
  };
  /** One line whatever it's set to, so switching never moves what's below. */
  const teacherRow = experience.teacherLine && (
    <section
      key="teacher-line"
      className={styles.row}
      aria-labelledby="setting-teacher-line"
    >
      <div className={styles.rowText}>
        <h2 id="setting-teacher-line">Show me in this class</h2>
        <p>
          Your practice shows on the map and board, marked Teacher and never
          ranked. Grades never count it.
        </p>
      </div>
      <div className={styles.rowControl}>
        <Segmented
          label="Show me in this class"
          options={[
            { value: "shown", label: "Shown" },
            { value: "hidden", label: "Hidden" },
          ]}
          value={experience.teacherLine.shown ? "shown" : "hidden"}
          compact
          dense
          onChange={(next) => {
            const shown = next === "shown";
            if (shown !== experience.teacherLine!.shown)
              teacherShown.mutate(shown, {
                onError: (failure) =>
                  setError(say(failure, "That change didn’t save.")),
              });
          }}
        />
      </div>
    </section>
  );
  return (
    <div className={styles.page}>
      {experience.canEdit ? null : (
        <p className={styles.readOnly}>
          {experience.scope.kind === "org"
            ? // A teacher's own school has no admin to point to: each class
              // chooses for itself.
              solo
              ? "Each class chooses its own from its Student experience tab."
              : "A school admin changes these. Each class can choose its own from its Student experience tab, unless it’s locked here."
            : "This class’s teacher changes these."}
        </p>
      )}
      <div className={styles.presets} role="group" aria-label="Starting points">
        {experiencePresets.map((preset) => {
          const blocked = blockedBy(preset);
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={current === preset}
              disabled={!experience.canEdit || !!blocked}
              className={styles.preset}
              onClick={() => {
                if (current !== preset) choose(preset);
              }}
            >
              <span className={styles.presetTitle}>
                {presets[preset].title}
              </span>
              <span className={styles.presetDetail}>
                {blocked
                  ? `${settings[blocked].lockedBy!.name} locked this choice out.`
                  : presets[preset].detail}
              </span>
            </button>
          );
        })}
      </div>
      {experience.scope.kind === "org" && experience.lockable.length > 0 && (
        <p className={styles.readOnly}>
          A class can choose its own, unless you lock the setting here.
        </p>
      )}
      <div className={styles.rows} data-rows-end="">
        {row("levels")}
        {row("standings")}
        {row("measure")}
        {experience.students && (
          <Reveal open={shows(STANDINGS_ON, experience)}>
            <LeaveOffRow
              id="left-off"
              title="Leave off standings"
              label="Students left off standings"
              none="Students added to this class show here."
              students={experience.students}
              disabled={!experience.canEdit}
              onChange={(change) =>
                leaveOff.mutate(change, {
                  onError: (failure) =>
                    setError(say(failure, "That change didn’t save.")),
                })
              }
            >
              Students left off see no board and appear on none. Practice and
              grades don’t change.
            </LeaveOffRow>
          </Reveal>
        )}
        {teacherRow}
        <AllowColorful
          experience={experience}
          onChange={(allowed) =>
            // Off is Calm, held, for everyone below; on keeps nothing here
            // (schools/settings.ts `storedLook`).
            send(
              allowed
                ? { values: { look: null }, locks: { look: false } }
                : { values: { look: "calm" }, locks: { look: true } },
            )
          }
        />
        {row("aiHelp")}
        {row("deviceMode")}
      </div>
      <Toast message={error} onDismiss={() => setError("")} />
    </div>
  );
}

/** Keeps the class's left-off list in the one store the roster also reads. */
export const useClassExperience = (
  session: AuthSession | null,
  classId: string,
) => useQuery(experienceOptions(session, { kind: "class", id: classId }));
