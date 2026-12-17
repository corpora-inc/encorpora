import type { ReactNode } from "react";
import { PrintMathText } from "../content/PrintMathText";
import { PrintExerciseBody } from "../content/print-exercise";
import type { GeneratedProblem } from "../math/contracts";
import { answerText } from "../math/selection-response";
import { DATA } from "./contract";

/*
 * A problem to work on paper, as a library page shows one: the printed
 * problem, then "Check", the worked steps and the answer one tap away.
 * A skill page's "Try these" and the search pages' samples share it.
 */

/** A problem's worked steps and answer. */
export function WorkedAnswer({ problem }: { problem: GeneratedProblem }) {
  return (
    <>
      <ol className="library-steps">
        {problem.explanation.map((step, j) => (
          <li key={j}>
            <PrintMathText text={step} />
          </li>
        ))}
      </ol>
      <p className="library-answer">
        <strong>Answer:</strong>{" "}
        <PrintMathText
          text={answerText(problem.public.response, problem.answer)}
        />
      </p>
    </>
  );
}

export function CheckedProblem({
  problem,
  number,
  check,
  heading = "h3",
  label,
}: {
  problem: GeneratedProblem;
  number: number;
  /** A skill page's panel number, 1 to 3, for its `library_check` event. */
  check?: number;
  heading?: "h3" | "h4";
  /** A line over the problem: where it comes from. */
  label?: ReactNode;
}) {
  return (
    <li className="library-problem">
      {label && <p className="library-problem-label">{label}</p>}
      <PrintExerciseBody
        number={number}
        problem={problem}
        solutions={false}
        workspace={<></>}
        questionHeading={heading}
      />
      <details
        className="library-check"
        {...(check ? { [DATA.check]: check } : {})}
      >
        <summary>Check</summary>
        <div className="library-check-body">
          <WorkedAnswer problem={problem} />
        </div>
      </details>
    </li>
  );
}
