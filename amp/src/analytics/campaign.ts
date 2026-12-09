import { z } from "zod";
import {
  CAMPAIGN_CREATIVES,
  CAMPAIGN_MEDIA,
  CAMPAIGN_NAMES,
  CAMPAIGN_SOURCES,
  FUNDED_CAMPAIGN_NAMES,
} from "./campaign-names.js";

/** The fixed vocabulary (campaign-names.ts). */
export {
  CAMPAIGN_CREATIVES,
  CAMPAIGN_MEDIA,
  CAMPAIGN_NAMES,
  CAMPAIGN_SOURCES,
  FUNDED_CAMPAIGN_NAMES,
};
type FundedCampaignName = (typeof FUNDED_CAMPAIGN_NAMES)[number];
/** Each funded campaign's program. A campaign in `CAMPAIGN_NAMES` but not
 * here has no program, and never stands for one. */
export const CAMPAIGN_PROGRAMS = {
  "nh-efa-launch": {
    state: "NH",
    program: "new-hampshire-efa",
    programId: "nh-efa",
  },
  "ar-efa-launch": {
    state: "AR",
    program: "arkansas-efa",
    programId: "ar-efa",
  },
  "az-esa-launch": { state: "AZ", program: "arizona-esa", programId: "az-esa" },
} as const satisfies Record<
  FundedCampaignName,
  { state: string; program: string; programId: string }
>;
export const campaignEventSchema = z
  .strictObject({
    state: z.enum(["AR", "AZ", "NH"]),
    program: z.enum(["arkansas-efa", "arizona-esa", "new-hampshire-efa"]),
    // A state page's campaign: its program's, or none.
    campaign: z.enum(["none", ...FUNDED_CAMPAIGN_NAMES]),
    source: z.enum(CAMPAIGN_SOURCES),
    medium: z.enum(CAMPAIGN_MEDIA),
    creative: z.enum(CAMPAIGN_CREATIVES).optional(),
    action: z.enum(["landing_view", "try_click", "invoice_click"]),
  })
  .refine(
    (e) => !e.creative || e.campaign !== "none",
    "Creative requires the launch campaign",
  )
  .refine((e) => {
    const program =
      e.campaign === "none"
        ? Object.values(CAMPAIGN_PROGRAMS).find(
            (program) => program.state === e.state,
          )
        : CAMPAIGN_PROGRAMS[e.campaign];
    return e.state === program?.state && e.program === program.program;
  }, "Campaign, state and program must match");
export type CampaignEvent = z.infer<typeof campaignEventSchema>;
