import { AskCard } from "../ask/AskCard";

/**
 * The first result's one place for an offer, after the workbook and before
 * "Keep going": the first-result ask (features/ask), which decides for
 * itself who is asked. FirstResult renders this slot only on an adult's
 * result and a child's grown-up view, never on the child's own; the card
 * stays out of a school student's session and a device handed to a child.
 * It loads with the result sheets (first-result.ts `loadResultSheets`),
 * never with the app's entry or practice.
 */
export function ResultOfferSlot({ learnerId }: { learnerId: string }) {
  // Quiet: "Keep going" is the sheet's one filled button.
  return <AskCard moment="first-result" learnerId={learnerId} quiet />;
}
