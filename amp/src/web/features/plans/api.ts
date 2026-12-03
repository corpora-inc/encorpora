import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { accountProgramSchema } from "../../../account/contracts";
import type { AuthSession } from "../../auth";
import { request } from "../../lib/api";
import { refreshMe } from "../../lib/query";
import type { ProgramId } from "./offers";

/** "I use: Arizona ESA / … / None" on Plans: the account's program
 * (account/program.ts), kept on the server so every visit and device pays
 * with it. `/me` is read again, so every screen shows the new choice. */
export function useChooseProgram(session: AuthSession) {
  return useMutation({
    mutationFn: async (program: ProgramId | null) => {
      const result = await request(
        "/me/funded-program",
        z.object({ fundedProgram: accountProgramSchema }),
        { token: session.token, body: { program }, method: "PUT" },
      );
      await refreshMe(session);
      return result.fundedProgram;
    },
    onError: (error) =>
      console.error("The program the account pays with wasn’t saved", error),
  });
}
