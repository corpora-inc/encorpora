import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { dataUse } from "../../../policy/data-use";
import { useSession } from "../../lib/session";
import { canRequestConsent, consentOptions } from "./consent-api";
import styles from "./Privacy.module.css";

/** After a yes to research use: a child who may be under 13 is included only
 * with the parent's verified consent (16 CFR 312.5(a)(1)). One quiet line to
 * the consent step as it is, only while that step can be taken. */
export function Under13Line({ children }: { children: ReactNode }) {
  const state = useQuery(consentOptions(useSession())).data;
  if (!state || !canRequestConsent(state)) return null;
  return (
    <p className={styles.quiet} data-under-13="">
      {dataUse.under13} {children}
    </p>
  );
}
