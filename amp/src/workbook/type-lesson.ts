import type { Lesson } from "../content/lessons.js";
import { problemLesson } from "../content/problem-lessons.js";

/** One problem type's own lesson as a printed card: the title, idea and worked
 * example a teacher sees when they open it on screen ("library" is the draw
 * that screen shows, `server/app.ts`). */
export function typeLesson(templateId: string): Lesson {
  const view = problemLesson(templateId, "library");
  const { prompt, choices, parts, askedFigure, steps, answer } = view.example;
  // On paper nothing plays: the question's own picture, not its walkthrough.
  const figure = askedFigure ?? view.example.figure;
  const method = view.method.join(" ");
  const idea = view.intuition ?? view.principle;
  return {
    id: templateId,
    title: view.title,
    summary: view.goal,
    templateIds: [templateId],
    objectives: [],
    sections: [
      {
        stage: "intuition",
        title: "The idea",
        paragraphs: [...(idea ? [idea] : []), ...(method ? [method] : [])],
      },
    ],
    workedExample: {
      prompt,
      steps,
      answer,
      ...(choices ? { choices } : {}),
      ...(parts ? { parts } : {}),
      ...(figure ? { figure } : {}),
    },
    pitfalls: view.watch ? [view.watch] : [],
    parentGuide: method || view.goal,
  };
}
