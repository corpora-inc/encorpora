import { z } from "zod";
import { invoiceOfferSchema } from "./invoice-offers";

export const purchaseOfferSchema = invoiceOfferSchema.extend({
  programId: z.string(),
  jurisdiction: z.string(),
  productDescription: z.string(),
  taxMinor: z.number(),
  destinationUrl: z.string().url(),
  merchant: z.object({
    legalName: z.string().optional(),
    supportEmail: z.string().email(),
  }),
});
export type PurchaseOffer = z.infer<typeof purchaseOfferSchema>;
