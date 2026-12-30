import { z } from "zod";
import {
  workbookDateSchema,
  workbookMinutesSchema,
  workbookPapers,
  workbookSectionKinds,
} from "../workbook/contracts.js";
import {
  aiHelps,
  deviceModes,
  levelVisibilities,
  standingsMeasures,
  standingsScopes,
  type SchoolSettings,
} from "./settings.js";
import type { ExperiencePreset } from "./setup-contracts.js";
import { looks } from "../learning/look.js";
import { freeAllowanceSchema } from "../learning/free-allowance.js";

/** The API shapes of a class's student experience, standings and workbook
 * stack. Shared by the routes and their screens. */

/** The settings a screen offers. The weekly target is the gradebook's. */
export const experienceKeys = [
  "levels",
  "standings",
  "measure",
  "deviceMode",
  "look",
  "aiHelp",
] as const;
export type ExperienceKey = (typeof experienceKeys)[number];
/** A starting point decides what students see. Device mode is about the
 * devices, look is a taste and AI help is a policy, so all three stay as
 * they are. */
export type PresetKey = Exclude<
  ExperienceKey,
  "deviceMode" | "look" | "aiHelp"
>;
export type ExperienceValues = Pick<SchoolSettings, PresetKey>;

/** What each starting point sets. */
export const experienceValues: Record<ExperiencePreset, ExperienceValues> = {
  quiet: { levels: "hidden", standings: "off", measure: "growth" },
  levels: { levels: "shown", standings: "off", measure: "growth" },
  competition: { levels: "shown", standings: "class", measure: "growth" },
};

const namedScope = z.object({
  kind: z.enum(["org", "class", "person"]),
  id: z.uuid(),
  name: z.string(),
});
export type NamedScope = z.infer<typeof namedScope>;
const experienceSetting = <T extends z.ZodType>(value: T) =>
  z.object({
    value,
    /** Null: nobody has chosen, so this is where AMP starts. */
    setBy: namedScope.nullable(),
    lockedBy: namedScope.nullable(),
    /** This scope holds its own value. */
    own: z.boolean(),
    /** Who this scope would follow if it stopped setting it. */
    inherited: z.object({ value, from: namedScope.nullable() }),
  });
export const experienceResource = z.object({
  scope: z.object({
    kind: z.enum(["org", "class"]),
    id: z.uuid(),
    name: z.string(),
  }),
  canEdit: z.boolean(),
  /** Whether a lock here means anything: an admin, at an org. */
  canLock: z.boolean(),
  /** The settings this person may lock for the people below: an admin's
   * at an org, anything; a class's teacher, only the look. */
  lockable: z.array(z.enum(experienceKeys)),
  /** The boards that exist here: a school on its own has no district. */
  standingsOptions: z.array(z.enum(standingsScopes)),
  settings: z.object({
    levels: experienceSetting(z.enum(levelVisibilities)),
    standings: experienceSetting(z.enum(standingsScopes)),
    measure: experienceSetting(z.enum(standingsMeasures)),
    deviceMode: experienceSetting(z.enum(deviceModes)),
    look: experienceSetting(z.enum(looks)),
    aiHelp: experienceSetting(z.enum(aiHelps)),
  }),
  /** Games for every class of a school or district, where rewards are open
   * to it (`AMP_REWARDS`). `classes`: how its classes stand now. */
  games: experienceSetting(z.enum(["on", "off"]))
    .extend({
      classes: z.object({ on: z.number().int(), off: z.number().int() }),
    })
    .optional(),
  /** A class's roster, with who the teacher left off standings. */
  students: z
    .array(z.object({ id: z.uuid(), name: z.string(), leftOff: z.boolean() }))
    .optional(),
  /** For a teacher of this class who practices themselves: whether their own
   * line shows on its map and board (docs/families.md). */
  teacherLine: z.object({ shown: z.boolean() }).optional(),
  /** A class rewards are open to (`AMP_REWARDS`, docs/rewards.md): its
   * Settings brings Settings → Rewards from this read, which it makes
   * anyway. Absent everywhere else, so the answer is what it always was. */
  rewards: z.literal(true).optional(),
});
export type Experience = z.infer<typeof experienceResource>;

const writableValues = z.strictObject({
  /** Null: stop setting this here, and follow the level above. */
  levels: z.enum(levelVisibilities).nullable().optional(),
  standings: z.enum(standingsScopes).nullable().optional(),
  measure: z.enum(standingsMeasures).nullable().optional(),
  deviceMode: z.enum(deviceModes).nullable().optional(),
  look: z.enum(looks).nullable().optional(),
  aiHelp: z.enum(aiHelps).nullable().optional(),
});
/** What a class may lock for its own students. Every other setting is a
 * school's to lock, so a class that sends one is refused. */
export const classLockable: readonly ExperienceKey[] = ["look"];
export const classExperienceWriteSchema = z.strictObject({
  values: writableValues.optional(),
  locks: z.strictObject({ look: z.boolean().optional() }).optional(),
});
export const orgExperienceWriteSchema = z.strictObject({
  values: writableValues
    .extend({ games: z.enum(["on", "off"]).nullable().optional() })
    .optional(),
  locks: z
    .strictObject({
      levels: z.boolean().optional(),
      standings: z.boolean().optional(),
      measure: z.boolean().optional(),
      deviceMode: z.boolean().optional(),
      look: z.boolean().optional(),
      aiHelp: z.boolean().optional(),
      games: z.boolean().optional(),
    })
    .optional(),
});
export const leaveOffSchema = z.strictObject({ leftOff: z.boolean() });
export const teacherShownSchema = z.strictObject({ shown: z.boolean() });

/* Standings, for a student. */
export const boardScopes = ["class", "school", "district"] as const;
export type BoardScope = (typeof boardScopes)[number];
export const standingsBoardsResource = z.object({
  boards: z.array(
    z.object({
      classId: z.uuid(),
      className: z.string(),
      scope: z.enum(boardScopes),
    }),
  ),
});
export const standingsBoardResource = z.object({
  board: z.object({
    classId: z.uuid(),
    className: z.string(),
    scope: z.enum(boardScopes),
    /** The school or district a wider board covers. */
    placeName: z.string(),
    /** Wider boards group by grade; null when this student has none set. */
    gradeLevel: z.number().int().nullable(),
    measure: z.enum(standingsMeasures),
  }),
  /** At most ten, and never down to the last place. */
  top: z.array(
    z.object({
      rank: z.number().int(),
      name: z.string(),
      value: z.number(),
      you: z.boolean(),
    }),
  ),
  you: z.object({
    name: z.string(),
    value: z.number(),
    thisWeek: z.number(),
    /** Only when this student is on the list. */
    rank: z.number().int().nullable(),
  }),
  /** The class's teachers who practice and show here, highest first. Never
   * ranked, and never counted in a student's rank. `inList`: the value reaches
   * the list, so the line sits in it by value, after any student it ties;
   * otherwise it shows after your own line. */
  teachers: z
    .array(
      z.object({
        name: z.string(),
        adultName: z.string().nullable().optional(),
        value: z.number(),
        inList: z.boolean(),
      }),
    )
    .default([]),
});
export type StandingsBoard = z.infer<typeof standingsBoardResource>;

/* The workbook stack. */
export const stackWorkbookSchema = z.strictObject({
  date: workbookDateSchema,
  minutes: workbookMinutesSchema,
  paper: z.enum(workbookPapers),
  /** Fixed by the caller, so a retry finds the same workbook. */
  number: z.number().int().min(1).max(999),
  /** Lean on this skill: a teacher's group sheet. */
  skill: z.string().trim().min(1).max(120).optional(),
  /** Teach this problem type's lesson: the one Today named for the group. */
  lesson: z.string().trim().min(1).max(120).optional(),
});
export type StackWorkbookInput = z.infer<typeof stackWorkbookSchema>;
export const stackWorkbookResource = z.object({
  id: z.string(),
  date: z.string(),
  number: z.number().int(),
  minutes: workbookMinutesSchema,
  problems: z.number().int(),
});
const stackSet = z.object({
  date: z.string(),
  number: z.number().int(),
  minutes: workbookMinutesSchema,
  students: z.number().int(),
  /** Roster members who actually received this set. */
  studentIds: z.array(z.uuid()).optional(),
  /** Students with at least one mark saved. */
  marked: z.number().int(),
  /** The skill a group sheet leaned on. Printing again never reuses one. */
  focus: z.string().nullable(),
  /** The problem type whose lesson it taught, where one was named. */
  lesson: z.string().nullable().optional(),
});
export type StackSet = z.infer<typeof stackSet>;
export const stackResource = z.object({
  class: z.object({ id: z.uuid(), name: z.string() }),
  today: z.string(),
  /** The last day a new workbook can be made for. */
  lastDate: z.string(),
  canPrint: z.boolean(),
  /** Whether this server can render PDFs at all. */
  pdf: z.boolean(),
  students: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      seated: z.boolean(),
      canMakeWorkbook: z.boolean().optional(),
      canReadWorkbooks: z.boolean().optional(),
      freeAllowance: freeAllowanceSchema.optional(),
    }),
  ),
  /** Sets made lately, newest first. */
  recent: z.array(stackSet),
  /** The skill a group sheet leans on, when the link named a real one. */
  focus: z
    .object({
      id: z.string(),
      title: z.string(),
      /** The lesson the sheet teaches, when the link named one that prints. */
      lesson: z.object({ id: z.string(), title: z.string() }).optional(),
    })
    .nullable(),
});
export type StackView = z.infer<typeof stackResource>;

export const paperMarks = ["right", "not-yet"] as const;
export type PaperMark = (typeof paperMarks)[number];
const markedProblem = z.object({
  n: z.number().int(),
  section: z.enum(workbookSectionKinds),
  label: z.string(),
  /** Saved, and part of the student's record from then on. */
  mark: z.enum(paperMarks).nullable(),
});
export type MarkedProblem = z.infer<typeof markedProblem>;
export const marksResource = z.object({
  class: z.object({ id: z.uuid(), name: z.string() }),
  date: z.string(),
  /** The workbook number these rows are for; null when none was made. */
  set: z.number().int().nullable(),
  sets: z.array(stackSet),
  canMark: z.boolean(),
  students: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      workbook: z
        .object({
          id: z.string(),
          minutes: workbookMinutesSchema,
          code: z.string(),
          /** Its problems changed since it was printed: it can't be marked. */
          stale: z.boolean(),
          problems: z.array(markedProblem),
        })
        .nullable(),
    }),
  ),
});
export type MarksView = z.infer<typeof marksResource>;
export const marksQuerySchema = z.strictObject({
  date: workbookDateSchema,
  set: z.coerce.number().int().min(1).max(999).optional(),
});
export const stackQuerySchema = z.strictObject({
  skill: z.string().trim().max(120).optional(),
  lesson: z.string().trim().max(120).optional(),
});
export const saveMarksSchema = z.strictObject({
  entries: z
    .array(
      z.strictObject({
        n: z.number().int().min(1).max(200),
        mark: z.enum(paperMarks),
      }),
    )
    .min(1)
    .max(200),
});
export const savedMarksResource = z.object({
  /** How many were new; saving the same marks again adds none. */
  recorded: z.number().int(),
  problems: z.array(markedProblem),
});

/** A school's or district's weekly practice target per student, in minutes. */
export const orgWeeklyTargetResource = z.object({
  /** What counts here; null only for a family that hasn't set one. */
  minutes: z.number().nullable(),
  /** This org set its own. */
  own: z.boolean(),
  /** What it follows without its own. */
  inherited: z.number().nullable(),
  /** The org that set the value in use; null when it's AMP's default. */
  setBy: z.string().nullable(),
  /** An org above locked it, so it can't be changed here. */
  lockedBy: z.string().nullable(),
  canEdit: z.boolean(),
});
export type OrgWeeklyTarget = z.infer<typeof orgWeeklyTargetResource>;
export const WEEKLY_TARGET_RANGE = { min: 15, max: 300, step: 15 } as const;
export const orgWeeklyTargetWriteSchema = z.strictObject({
  minutes: z
    .number()
    .int()
    .min(WEEKLY_TARGET_RANGE.min)
    .max(WEEKLY_TARGET_RANGE.max)
    .nullable(),
});
