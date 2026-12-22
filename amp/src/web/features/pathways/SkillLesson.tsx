import { LessonPart } from "../../../content/LessonSheet";
import { MathText } from "../../MathText";
import { Disclosure } from "../../ui/Disclosure";
import { useEffect } from "react";
import { LessonFailure } from "./LessonRecovery";
import { useQuery } from "@tanstack/react-query";
import { ProblemLesson } from "../../ProblemLesson";
import "../../practice.css";
import "../../scene/scene-player.css";
import "katex/dist/katex.min.css";
import { LessonWait } from "./LessonWait";
import { pathwaysLessonOptions } from "./lesson-query";
/** A lesson opened from Pathways, recorded as such. */
const PATHWAYS_HELP = { source: "pathways" } as const;
export default function SkillLesson({
  templateId,
  onBack,
  backLabel,
}: {
  templateId: string;
  onBack: () => void;
  backLabel?: string;
}) {
  const lesson = useQuery(pathwaysLessonOptions(templateId));
  useEffect(() => {
    if (lesson.isError) console.error("Pathways lesson request failed.");
  }, [lesson.isError]);
  if (lesson.isError)
    return (
      <LessonFailure
        onBack={onBack}
        backLabel={backLabel}
        retry={() => void lesson.refetch()}
      />
    );
  if (!lesson.data) return <LessonWait />;
  const { investigations } = lesson.data;
  // Its title and its film are the layer's head (LessonDialog), over it.
  return (
    <ProblemLesson
      lesson={lesson.data.lesson}
      help={PATHWAYS_HELP}
      film={false}
    >
      {investigations?.length ? (
        <LessonPart label="Investigate on your own">
          <p>
            Work on paper or in a spreadsheet. Show how you reached your
            conclusion.
          </p>
          {investigations.map(({ course, title, prompt, checks }) => (
            <Disclosure key={templateId + course + title} summary={title}>
              <strong>{course}</strong>
              <p>
                <MathText text={prompt} />
              </p>
              <Disclosure summary="Check your reasoning">
                <ul>
                  {checks.map((check) => (
                    <li key={check}>
                      <MathText text={check} />
                    </li>
                  ))}
                </ul>
              </Disclosure>
            </Disclosure>
          ))}
        </LessonPart>
      ) : null}
    </ProblemLesson>
  );
}
