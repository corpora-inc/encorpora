import { payOver } from "./address";
import { usePayStore } from "./store";

/** A parent's device handed to their child, as a screen in the child's
 * hands knows it: the child's page in their family, and how the parent
 * takes the device back (their sign-in, or null if it ended). */
export type HandedDevice = {
  childPage: string;
  takeBack: () => Promise<{ accountId: string } | null>;
};

/**
 * Paying for a child from their parent's device in the child's hands
 * (practice's pause, the grown-up view of the child's result): the device
 * goes back to the parent (the hand-over ends, as its way home ends it),
 * then paying opens over the child's page on the parent's own sign-in, and
 * returns there. A parent whose sign-in ended by then is asked to sign in on
 * the way (the family's screens' sign-in gate, app/sign-in-gate.ts), and
 * comes back to paying. Returns the parent's sign-in, or null; undefined when
 * the person went elsewhere before the session answered: nothing opens over
 * where they are now.
 */
export async function takeBackToPay(
  handed: HandedDevice,
  learnerId: string,
  navigate: (to: string) => Promise<unknown>,
) {
  const parent = await handed.takeBack().catch((error: unknown) => {
    if ((error as Error | null)?.name === "AbortError") return undefined;
    throw error;
  });
  if (parent === undefined) return undefined;
  if (parent && !parent.accountId.startsWith("school:"))
    usePayStore.getState().open(parent.accountId, {
      learnerId,
      returnTo: handed.childPage,
    });
  await navigate(payOver(handed.childPage, learnerId));
  return parent;
}
