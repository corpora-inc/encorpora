import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { AGREEMENT_VERSION } from "../../../../schools/agreement";
import type { Listed } from "./class-list";

/* A teacher's class setup (`/school/start`), step by step: each step is its
   own URL, and the shared stepper (ui/FlowSteps) links back to the done
   ones. The class is made at the last step, with its students. Once it is
   made the setup is done, and says so: its steps stay in the tab's history
   behind the class, so the browser's Back lands on them. */

export const START_STEPS = [
  { id: "", label: "Your class" },
  { id: "students", label: "Students" },
] as const;
export type StartStep = (typeof START_STEPS)[number]["id"];

/** A step's address: the path names the step, nothing rides along. */
export const startStepUrl = (id: string) =>
  id ? `/school/start/${id}` : "/school/start";

/** "A new school", among the schools a teacher already has. */
export const NEW_SCHOOL = "new";

/** The class a finished setup made, by its ids: its name and its students
 * are the server's to say. */
export type StartMade = { orgId: string; classId: string };

export type StartDraft = {
  /** The account the draft is for: another account starts blank. */
  owner: string | null;
  /** One request per class, so a retry or a reload never makes two. */
  requestId: string | null;
  /** The school chosen; null takes the first, NEW_SCHOOL makes one. */
  school: string | null;
  schoolName: string;
  className: string;
  /** The course the teacher chose; null follows the class's name. */
  course: string | null;
  /** The signer, once the teacher changes it from the account's name. */
  signerName: string | null;
  authorized: boolean;
  /** Student names as typed, one a line. Kept in memory only. */
  names: string;
  /** What a file or a paste said beside those names: student IDs and email
   * addresses. Kept in memory only. */
  listed: readonly Listed[];
  /** The class this setup made, until another is begun: its steps show
   * that class, saved, and never ask for it again. */
  made: StartMade | null;
};
const blank: Omit<StartDraft, "owner"> = {
  requestId: null,
  school: null,
  schoolName: "",
  className: "",
  course: null,
  signerName: null,
  authorized: false,
  names: "",
  listed: [],
  made: null,
};

// Session storage keeps the class's details across a refresh of a step, in
// this tab only. It can be unavailable (a private window, blocked site
// data); setup then works without remembering.
const storage = createJSONStorage(() => ({
  getItem: (name: string) => {
    try {
      return sessionStorage.getItem(name);
    } catch (error) {
      console.warn("Class setup couldn’t read its draft", error);
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    try {
      sessionStorage.setItem(name, value);
    } catch (error) {
      console.warn("Class setup couldn’t keep its draft", error);
    }
  },
  removeItem: (name: string) => {
    try {
      sessionStorage.removeItem(name);
    } catch (error) {
      console.warn("Class setup couldn’t clear its draft", error);
    }
  },
}));

/** What a teacher has typed so far, per account. */
export const useStartDraft = create<
  StartDraft & {
    edit: (owner: string, change: Partial<StartDraft>) => void;
    /** The class is made: what was typed is spent, what it made is kept. */
    finish: (owner: string, made: StartMade) => void;
    clear: () => void;
  }
>()(
  persist(
    (set) => ({
      owner: null,
      ...blank,
      edit: (owner, change) =>
        set((state) =>
          state.owner === owner
            ? change
            : { owner, ...blank, requestId: crypto.randomUUID(), ...change },
        ),
      finish: (owner, made) => set({ owner, ...blank, made }),
      clear: () => set({ owner: null, ...blank }),
    }),
    {
      name: "amp.school-start",
      storage,
      version: 1,
      // Children's names stay in memory: never written to the device.
      partialize: (state) => ({
        owner: state.owner,
        requestId: state.requestId,
        school: state.school,
        schoolName: state.schoolName,
        className: state.className,
        course: state.course,
        signerName: state.signerName,
        authorized: state.authorized,
        made: state.made,
        /** The version that tick was for. */
        agreement: AGREEMENT_VERSION,
      }),
      // A tick for an earlier version never accepts a later one.
      merge: (saved, state) => {
        const { agreement, ...draft } = (saved ?? {}) as Partial<
          StartDraft & { agreement: string }
        >;
        return {
          ...state,
          ...draft,
          ...(agreement === AGREEMENT_VERSION ? {} : { authorized: false }),
        };
      },
    },
  ),
);

/** The draft as one account sees it: blank when it is another's. */
export function draftFor(draft: StartDraft, owner: string): StartDraft {
  return draft.owner === owner ? draft : { owner, ...blank };
}

/** A list's own heading, pasted with it. */
const HEADING =
  /^(?:(?:student|full|first|last)?\s*names?|students?|last(?: name)?,? first(?: name)?|first(?: name)?,? last(?: name)?)$/i;
/** "King, Jr.": the comma is the name's own. */
const SUFFIX = /^(?:jr|sr|ii|iii|iv)\.?$/i;

/** Pasted or typed names, as a class list comes: one per line, numbered or
 * not, a spreadsheet's columns (tabs) joined, its heading and blank lines
 * dropped. A list written "Last, First" reads first name first, as the class
 * will see it; one such line alone is left as typed. */
export function parseNames(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/[\t\s]+/g, " ")
        .trim()
        .replace(/^(?:\d{1,3}[.)]|[-*\u2022])\s+/, ""),
    )
    .filter(Boolean);
  if (lines.length > 1 && HEADING.test(lines[0]!)) lines.shift();
  const lastFirst = (line: string) => {
    const parts = line.split(",").map((part) => part.trim());
    return parts.length === 2 && parts[0] && parts[1] && !SUFFIX.test(parts[1])
      ? `${parts[1]} ${parts[0]}`
      : null;
  };
  return lines.filter(lastFirst).length > 1
    ? lines.map((line) => lastFirst(line) ?? line)
    : lines;
}
