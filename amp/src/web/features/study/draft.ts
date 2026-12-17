import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { StudyApplication } from "../../../research/school-application";
import { STUDY_DRAFT_SLOT } from "../../lib/page-state-keys";

/*
 * The study application's draft, one owner (docs/architecture/web-app.md):
 * what the person has answered so far, kept in this browser so leaving and
 * coming back loses nothing (localStorage; nothing here is sent until they
 * send it). Sending clears it, so a shared school computer keeps no one's
 * answers. Numbers are kept as typed; the form reads them when it sends.
 */

type Answers = Omit<
  StudyApplication,
  "students" | "teachers" | "canSign" | "website"
> & {
  students: string;
  teachers: string;
  canSign: "yes" | "no";
};
export type StudyDraft = Partial<Answers>;
export type DraftField = keyof Answers;

type DraftState = {
  draft: StudyDraft;
  answer: <K extends DraftField>(field: K, value: Answers[K]) => void;
  clear: () => void;
};

const storage = createJSONStorage(() => ({
  getItem: (name: string) => {
    try {
      return localStorage.getItem(name);
    } catch (error) {
      console.warn("The study application's draft wasn't restored", error);
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    try {
      localStorage.setItem(name, value);
    } catch (error) {
      console.warn(
        "The study application's draft lasts for this page only",
        error,
      );
    }
  },
  removeItem: (name: string) => {
    try {
      localStorage.removeItem(name);
    } catch (error) {
      console.warn("The study application's draft wasn't cleared", error);
    }
  },
}));

export const useStudyDraft = create<DraftState>()(
  persist(
    (set) => ({
      draft: {},
      answer: (field, value) =>
        set((state) => ({ draft: { ...state.draft, [field]: value } })),
      clear: () => set({ draft: {} }),
    }),
    { name: STUDY_DRAFT_SLOT, storage, version: 1 },
  ),
);
