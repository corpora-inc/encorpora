import type { ReactNode } from "react";
import styles from "./FocusMix.module.css";

/** Why AMP chose a problem, as a dashboard groups them. */
export type FocusKey =
  "catching-up" | "reviewing" | "checking-earlier" | "new-ground" | "chosen";
export type FocusSkill = { id: string; title: string };
export type FocusEntry = {
  key: FocusKey;
  count: number;
  skills: readonly FocusSkill[];
};

/** Each reason in plain words. */
export const FOCUS_WORDS: Record<FocusKey, string> = {
  "catching-up": "Catching up",
  reviewing: "Reviewing",
  "checking-earlier": "Checking earlier skills",
  "new-ground": "New",
  chosen: "Chosen practice",
};

/** What a parent wants to hear first: what needs catching up, then what is
 * new. Reviewing and checking speak only when neither is there. */
const LEADS = [
  "catching-up",
  "new-ground",
  "reviewing",
  "checking-earlier",
  "chosen",
] as const satisfies readonly FocusKey[];
const LEAD_WORDS: Record<FocusKey, string> = {
  "catching-up": "Catching up",
  "new-ground": "New",
  reviewing: "Reviewing",
  "checking-earlier": "Checking",
  chosen: "Chosen",
};

/**
 * What a learner is working on, by name: the skill they are catching up on
 * and the newest one (at most two, each the most practiced of its reason).
 * Each is its own practice, one tap away; plain words where they can't
 * practice now. Every skill behind their last problems is a link of theirs
 * (`FocusSkills`, in a sheet).
 */
export function FocusLine({
  answered,
  mix,
  name,
  disabled = false,
  onPractice,
}: {
  answered: number;
  mix: readonly FocusEntry[];
  /** Whose practice it is, for assistive technology. */
  name: string;
  /** A practice is already starting. */
  disabled?: boolean;
  /** Starts practice on that skill, with them. */
  onPractice?: (skill: string) => void;
}) {
  if (!answered) return null;
  // A skill is said once: what is caught up on is not also "new".
  const leads: { key: FocusKey; skill: FocusSkill }[] = [];
  for (const key of LEADS) {
    const skill = mix
      .find((entry) => entry.key === key)
      ?.skills.find(({ id }) => !leads.some((lead) => lead.skill.id === id));
    if (skill && leads.length < 2) leads.push({ key, skill });
  }
  if (!leads.length) return null;
  return (
    <div className={styles.lines} data-focus-mix="">
      {leads.map(({ key, skill }) => {
        const words = (
          <>
            <span className={styles.label}>{LEAD_WORDS[key]}</span>{" "}
            <span>{skill.title}</span>
          </>
        );
        return onPractice ? (
          <button
            key={key}
            type="button"
            className={styles.line}
            data-focus={key}
            data-practice-skill={skill.id}
            disabled={disabled}
            aria-label={`${LEAD_WORDS[key]}: practice ${skill.title} with ${name}`}
            onClick={() => onPractice(skill.id)}
          >
            {words}
            <svg className={styles.play} viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" />
            </svg>
          </button>
        ) : (
          <p key={key} className={styles.line} data-focus={key}>
            {words}
          </p>
        );
      })}
    </div>
  );
}

/**
 * The skills behind a learner's last problems, by the reason each was
 * chosen: every reason that has any, its count, then all of its skills, most
 * often first. `skill` draws a skill's name (a link that opens it); plain
 * text without.
 */
export function FocusSkills({
  mix,
  skill = (entry) => entry.title,
}: {
  mix: readonly FocusEntry[];
  skill?: (entry: FocusSkill) => ReactNode;
}) {
  return (
    <div className={styles.detail} data-focus-skills="">
      {mix.map((entry) => (
        <section
          key={entry.key}
          className={styles.group}
          data-focus={entry.key}
          aria-labelledby={`focus-${entry.key}`}
        >
          <h3 id={`focus-${entry.key}`} className={styles.groupTitle}>
            {FOCUS_WORDS[entry.key]}
            <span className={styles.groupCount}>{entry.count}</span>
          </h3>
          {entry.skills.length > 0 && (
            <ul className={styles.skills}>
              {entry.skills.map((entrySkill) => (
                <li key={entrySkill.id}>{skill(entrySkill)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
