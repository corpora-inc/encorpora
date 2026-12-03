/** The application to the AMP study from a school or district, at
 * `/schools/study` (docs/schools.md, "Two ways in"). Applying is not
 * enrolment: we choose who takes part, and a lottery decides who starts
 * first. The answers are what we need to judge fit, about a school and one
 * staff contact, never about a student. The page and the server share these
 * choices and words, so a label and the value stored never drift apart. */
import { z } from "zod";
import { stateNames } from "../web/us-states.js";
import { choices, keys, line, pilotBands } from "./pilot.js";

export const applicantRoles = {
  teacher: "Teacher",
  coach: "Coach or interventionist",
  "school-leader": "School leader",
  "district-leader": "District leader",
  other: "Other",
} as const;
export const applyingFor = {
  school: "A school",
  district: "A district",
} as const;
export const sectors = {
  public: "Public",
  charter: "Charter",
  private: "Private",
  other: "Other",
} as const;
export const studyBands = pilotBands;
export const weeklyMinutes = {
  "under-30": "Under 30",
  "30-60": "30–60",
  "60-90": "60–90",
  "over-90": "Over 90",
  unsure: "Not sure yet",
} as const;
export const studyDevices = {
  "one-each": "One per student",
  shared: "Shared devices",
  paper: "Mostly paper",
} as const;
/** The normed tests the pilot accepts (RR-3), another, or the state's own. */
export const studyTests = {
  map: "MAP Growth",
  iready: "i-Ready",
  star: "Star Math",
  other: "Another normed test",
  state: "State test only",
} as const;
export const testFrequency = {
  yearly: "Once a year",
  "fall-spring": "Fall and spring",
  "three-plus": "Three or more times",
} as const;
export const willingness = { yes: "Yes", maybe: "Maybe", no: "No" } as const;
export const startWhen = {
  "2027-01": "January 2027",
  "2027-spring": "Spring 2027",
  "2027-fall": "Fall 2027",
  unsure: "Not sure yet",
} as const;

/** Several paragraphs a person typed: bounded, no control characters but
 * line breaks and tabs. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),
    );

export const STUDY_WHY_LIMIT = 2000;

export const studyApplicationSchema = z.strictObject({
  name: line(100),
  role: z.enum(keys(applicantRoles)),
  email: z.email().max(254),
  phone: line(40)
    .refine((value) => /^[0-9+().\-\s]{7,40}$/.test(value))
    .optional(),
  applyingFor: z.enum(keys(applyingFor)),
  institution: line(200),
  state: z.enum(keys(stateNames)),
  sector: z.enum(keys(sectors)),
  bands: choices(studyBands, 1),
  students: z.number().int().min(1).max(1_000_000),
  teachers: z.number().int().min(1).max(100_000),
  program: line(200),
  minutes: z.enum(keys(weeklyMinutes)),
  devices: z.enum(keys(studyDevices)),
  tests: choices(studyTests, 1),
  frequency: z.enum(keys(testFrequency)),
  shareScores: z.enum(keys(willingness)),
  startLater: z.enum(keys(willingness)),
  canSign: z.boolean(),
  signer: line(200).optional(),
  start: z.enum(keys(startWhen)),
  why: text(STUDY_WHY_LIMIT),
  /** "I understand taking part means…": the work, said and accepted. */
  understood: z.literal(true),
  /** The trap field (ui/Honeypot): filled only by form fillers. */
  website: z.string().max(200).optional(),
});
export type StudyApplication = z.input<typeof studyApplicationSchema>;
export type StudyApplicationRow = Omit<
  z.output<typeof studyApplicationSchema>,
  "website" | "understood"
>;
export type StudyField = Exclude<keyof StudyApplication, "website">;

/** The applicant's confirmation. It sends only once the founder has read it
 * and said go (`approve-template` in the acquisition pipeline, recorded in
 * `amp_mail_template_approvals`); a change to its words is a new version. */
export const STUDY_MAIL_TEMPLATE = "study-application-v1";

export { studyProof } from "./study-words.js";

/** `/schools/study`'s words. */
export const studyPage = {
  title: "Apply to the AMP study",
  lede: "A few schools and districts get AMP free for taking part in our study. Places are limited. We choose schools that can take part fully, and a lottery decides which start first. We reply to every application.",
  privacy: "It asks about your school and you, never about a student.",
  exchange: {
    receive: {
      label: "The school receives",
      items: [
        "AMP, free for the classes in the study",
        "The published results, whatever they show",
      ],
    },
    provide: {
      label: "The school provides",
      items: [
        "Its classes rostered in AMP",
        "A student data agreement",
        "De-identified scores from a math test it already gives",
        "Some classes starting later, if the lottery says so",
      ],
    },
  },
  form: {
    heading: "Your application",
    note: "About five minutes. Your answers stay on this device until you send them.",
    understood:
      "I understand taking part means rostering, a data agreement, sharing de-identified scores, and maybe starting later.",
    send: "Send the application",
  },
  sent: {
    heading: "We have your application.",
    reply: "We read every one and will reply to",
  },
} as const;

/** The question each field asks. */
export const studyLabels: Record<StudyField, string> = {
  name: "Your name",
  role: "Your role",
  email: "Work email",
  phone: "Phone (optional)",
  applyingFor: "Applying for",
  institution: "Name of the school or district",
  state: "State",
  sector: "Type",
  bands: "Grades",
  students: "About how many students",
  teachers: "About how many math teachers",
  program: "Your math program now",
  minutes: "Minutes a week each student could use AMP",
  devices: "Devices",
  tests: "Math tests you already give",
  frequency: "How often",
  shareScores: "Would you share de-identified scores under a data agreement?",
  startLater:
    "Some classes or schools may start later, chosen by lottery, so the study has a fair comparison. Would that work?",
  canSign: "Can you sign agreements for your school or district?",
  signer: "If someone else signs, who? (optional)",
  start: "When could you start?",
  why: "Why do you want to take part?",
  understood: "",
};

/** What a field says when its answer won't do. */
export const studyErrors: Record<StudyField, string> = {
  name: "Enter your name.",
  role: "Choose one.",
  email: "Enter an email address we can answer.",
  phone: "Enter a phone number, or leave it empty.",
  applyingFor: "Choose one.",
  institution: "Enter the name.",
  state: "Choose one.",
  sector: "Choose one.",
  bands: "Choose at least one.",
  students: "Enter a number, like 120.",
  teachers: "Enter a number, like 4.",
  program: "Enter the program, or “none”.",
  minutes: "Choose one.",
  devices: "Choose one.",
  tests: "Choose at least one.",
  frequency: "Choose one.",
  shareScores: "Choose one.",
  startLater: "Choose one.",
  canSign: "Choose one.",
  signer: "Shorten this to one line.",
  start: "Choose one.",
  why: "Tell us in a few sentences.",
  understood: "Tick this to apply.",
};
