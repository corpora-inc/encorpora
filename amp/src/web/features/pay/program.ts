import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import {
  accountProgramSchema,
  type AccountProgramId,
  type SignedInMe,
} from "../../../account/contracts";
import type { AuthSession } from "../../auth";
import { request } from "../../lib/api";
import { meKey, queryClient, refreshMe } from "../../lib/query";

/*
 * The program the account pays with, one owner: the account
 * (account/program.ts, `/me` `fundedProgram`). Choosing one in the pay
 * sheet's Program step, or arriving through a program's older pay address
 * (features/pay/legacy.ts), saves it there; every screen reads it from
 * `/me` (features/plans/offers.ts `accountProgramId`). No screen keeps a
 * copy.
 */

type MeData = SignedInMe | { signedIn: false } | undefined;

/** Saves `program` as the account's, then shows it in `/me` (`shown` runs
 * the moment every screen reads it), then reads `/me` again. Nothing
 * changes on screen until the server has it, so a failure changes nothing. */
export async function saveAccountProgram(
  session: AuthSession,
  program: AccountProgramId,
  shown?: () => void,
) {
  const saved = await request(
    "/me/funded-program",
    z.object({ fundedProgram: accountProgramSchema }),
    { token: session.token, body: { program }, method: "PUT" },
  );
  const key = meKey(session.accountId);
  await queryClient.cancelQueries({ queryKey: key });
  const now = queryClient.getQueryData<MeData>(key);
  if (now?.signedIn) {
    const next: SignedInMe = { ...now, fundedProgram: saved.fundedProgram };
    queryClient.setQueryData<MeData>(key, next);
  }
  shown?.();
  await refreshMe(session).catch((error: unknown) =>
    console.error("The account wasn’t read again after its program", error),
  );
  return saved.fundedProgram;
}

/** The Program step's choice, saved to the account. */
export function useChooseProgram(session: AuthSession) {
  return useMutation({
    mutationFn: ({
      program,
      shown,
    }: {
      program: AccountProgramId;
      shown?: () => void;
    }) => saveAccountProgram(session, program, shown),
    onError: (error) =>
      console.error("The program the account pays with wasn’t saved", error),
  });
}
