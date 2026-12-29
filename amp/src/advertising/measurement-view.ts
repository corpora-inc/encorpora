import { z } from "zod";

/** What `/me` says of an account's purchase measurement. Apart from the
 * notices (permission-contracts.ts), which are pages of words the app's first
 * load has no use for. */
export const purchaseMeasurementSchema = z.object({
  available: z.boolean(),
  eligible: z.boolean(),
  status: z.enum(["off", "active", "expired", "review-required"]),
  revision: z.uuid().nullable(),
  // Response compatibility is separate from the strict grant notice below.
  noticeVersion: z.string().min(1).max(120),
  currentNoticeVersion: z.string().min(1).max(120).optional(),
  grantedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
});
export type PurchaseMeasurement = z.infer<typeof purchaseMeasurementSchema>;
export const currentMeasurementNotice = (view: PurchaseMeasurement) =>
  view.currentNoticeVersion ?? view.noticeVersion;
