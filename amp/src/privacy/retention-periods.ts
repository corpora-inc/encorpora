/**
 * The retention periods AMP enforces. The retention schedule in
 * docs/parent-consent.md and the deployment consent notice cite these names;
 * change them only together with that text.
 * Consent-evidence periods (pendingContactDays, withdrawnEvidenceDays) are
 * part of the reviewed deployment policy and are enforced from that policy.
 */
export const RETENTION = {
  /** Learner profile and learning records: months after the latest of the
   * learner's last practice, the family's last purchase activity and the
   * scheduled end of the family's latest licence or entitlement. */
  learnerInactivityMonths: 24,
  /** Unsaved anonymous trials, from their start. */
  unsavedTrialDays: 14,
  /** Trial milestone events and trial records (saved or not), from creation. */
  trialRecordDays: 90,
  /** Orders, payments, refunds, licences and entitlements, from the later of
   * the last transaction and the end of the licence period it bought. */
  financialRecordYears: 7,
  /** Offline packs and their offline answers, after the pack expires. */
  offlinePackDaysAfterExpiry: 30,
  /** Funnel analytics events, from when they occurred, and visitor records,
   * from their last event. A converted visitor's events leave only monthly
   * aggregate counts with no visitor ID. */
  funnelEventDays: 90,
  /** Notes on "Report a problem" and "Report this film" reports, from when
   * they were sent. */
  problemFlagNoteDays: 90,
  /** "Report a problem" and "Report this film" reports, from when they were
   * sent. Deleting a learner's learning data (or an adult's account, for
   * their film reports) unlinks their reports and erases the notes. */
  problemFlagDays: 365,
  /** Approval links for another family's child that nobody approved, with
   * the parent's address, the child's nickname and any legacy name: days after
   * they expired or the teacher withdrew them. */
  familyApprovalDays: 30,
  /** Adult purchase measurement preferences after expiry or withdrawal. */
  advertisingPermissionDays: 90,
  /** Meta browser confirmation context: at most seven days after payment. */
  advertisingContextDays: 7,
  /** Purchase-measurement preparation records, from the payment evidence date. */
  advertisingPaymentDays: 90,
  /** Individual help events (a lesson, hint, video or worked explanation
   * opened, a lesson PDF printed), from when they happened. Their day and
   * week counts stay with the learner's learning records. */
  helpEventDays: 400,
  /** How often a learner used AI help each day (`amp_ai_usage`). An adult's
   * counts stay with their account: they hold the free questions used. */
  aiUsageDays: 90,
  /** Explain's replies (`amp_ai_replies`), which name no learner. */
  aiReplyDays: 90,
  /** The live class outbox (`amp_class_events`): "this student's row
   * changed", with no content, from when it was written. Kept a day only for
   * a session that nobody closed until the next retention run. */
  classEventHours: 24,
  /** A student's request to the adult in class (a raised hand, "I forgot my
   * picture"), from when it was raised. */
  classSignalDays: 30,
  /** Privacy activity log. */
  privacyAuditDays: 90,
  /** A visitor's place in the shared demo school (all synthetic) after they
   * were last there. */
  idleDemoDays: 30,
} as const;

/** Each run deletes at most batchSize × maxBatches rows or units per category. */
export const RETENTION_BATCH = { batchSize: 200, maxBatches: 50 } as const;
