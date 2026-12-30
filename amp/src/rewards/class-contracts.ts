import { z } from "zod";
import { rewardSettingsSchema } from "./settings.js";

/** A class's settings as the server sends them back: the dials as stored. */
const classSettings = rewardSettingsSchema.extend({
  dials: z.record(z.string(), z.unknown()),
});

/** A student of the class, by their roster person, as the class's lists name
 * them, and whether their adult left them off rewards. */
const rewardStudent = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  leftOff: z.boolean(),
});
export type RewardStudent = z.infer<typeof rewardStudent>;

/** The query a page adds to that read to be told what the class's school
 * says (`school`). Without it the answer is as it was before there was one: a
 * page loaded then refuses a field it doesn't know. */
export const WITH_SCHOOL = "school";

/**
 * `GET /school/classes/:class/rewards`: a class's reward controls, or only
 * that rewards aren't open to it (`AMP_REWARDS`), in which case its adults
 * see nothing of them.
 */
export const rewardClassResource = z.discriminatedUnion("available", [
  z.strictObject({ available: z.literal(false) }),
  z.strictObject({
    available: z.literal(true),
    /** This reader may change them (a teacher, the family's holder). */
    canEdit: z.boolean(),
    settings: classSettings,
    /** Where a school or district above the class has a word about the
     * switch: what it says, who says it, whether it is locked there, and
     * whether the class chose for itself. Absent while none has, and for a
     * reader that did not ask (`WITH_SCHOOL`). */
    school: z
      .strictObject({
        on: z.boolean(),
        name: z.string(),
        locked: z.boolean(),
        own: z.boolean(),
      })
      .optional(),
    /** What each dial is when its adults haven't chosen: the class's
     * policy's value, else the default (variables.ts). */
    dialDefaults: z.record(z.string(), z.unknown()),
    students: z.array(rewardStudent),
  }),
]);
export type RewardClass = z.infer<typeof rewardClassResource>;
export type RewardClassOpen = Extract<RewardClass, { available: true }>;

/** `POST /school/classes/:class/rewards/students/:student`. */
export const rewardLeaveOffSchema = z.strictObject({ leftOff: z.boolean() });

/** A game on the arcade's shelf as the class's adults see it: what it is,
 * and what they chose. */
const rewardGame = z.object({
  id: z.string(),
  title: z.string(),
  /** The manifest's line for an adult. */
  line: z.string(),
  image: z.string(),
  /** On for the class, unless its adults turned it off. */
  on: z.boolean(),
  /** Students left off this one game, by roster person. */
  leftOff: z.array(z.uuid()),
});
export type RewardGame = z.infer<typeof rewardGame>;
/** `GET /school/classes/:class/rewards/games`, in the shelf's order. */
export const rewardGamesResource = z.object({ games: z.array(rewardGame) });
export type RewardGames = z.infer<typeof rewardGamesResource>;
/** `GET /school/classes/:class/rewards/games/:game`: a game's own files, for
 * an adult to try it. */
export const rewardGameResource = z.object({
  /** The manifest as the server validated it at start (`GameManifest`). */
  manifest: z
    .object({
      id: z.string(),
      title: z.string(),
      orientation: z.enum(["any", "landscape", "portrait"]),
    })
    .passthrough(),
  entry: z.string(),
});
/** `POST /school/classes/:class/rewards/games/:game`. */
export const rewardGameWriteSchema = z.strictObject({ on: z.boolean() });

/** `GET /school/classes/:class/rewards/students?from&to`: per student over
 * the range, in their own days. */
export const rewardReportResource = z.strictObject({
  range: z.strictObject({ from: z.string(), to: z.string() }),
  settings: classSettings,
  students: z.array(
    z.strictObject({
      personId: z.uuid(),
      name: z.string(),
      leftOff: z.boolean(),
      /** Seconds earned and spent in the range, and the bank now. */
      earnedSeconds: z.number(),
      spentSeconds: z.number(),
      balanceSeconds: z.number(),
      /** Minutes active in the market, games included. */
      marketMinutes: z.number(),
      gameMinutes: z.number(),
      practiceMinutes: z.number(),
      /** Market over market plus practice; null before either. */
      rewardShare: z.number().nullable(),
    }),
  ),
});
export type RewardReport = z.infer<typeof rewardReportResource>;
