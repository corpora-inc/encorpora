/** The open (unanswered) problem per learner, for this tab only: a reload, a
 * restored tab or a game's ask (features/practice-overlay) asks for it again
 * instead of a new one. Storage that is unavailable only means a new problem
 * is drawn. */
const openProblemKey = (learnerId: string) => `amp.open-problem.${learnerId}`;

export function openProblem(learnerId: string): string | null {
  try {
    return sessionStorage.getItem(openProblemKey(learnerId));
  } catch (error) {
    console.warn("The open problem could not be read", error);
    return null;
  }
}

export function rememberOpenProblem(
  learnerId: string,
  problemId: string | null,
) {
  try {
    if (problemId) sessionStorage.setItem(openProblemKey(learnerId), problemId);
    else sessionStorage.removeItem(openProblemKey(learnerId));
  } catch (error) {
    console.warn("The open problem could not be saved", error);
  }
}
