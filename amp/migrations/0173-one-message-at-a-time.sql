-- One message at a time (docs/parent-signup.md; src/parent-followup/ledger.ts):
-- every sender asks for the last mail to a person, by account and by the
-- address the mail goes to, before it sends. These keep that lookup on an
-- index as the ledger grows. Recipients are stored lowercased by every path
-- that writes them.
CREATE INDEX amp_acquisition_message_recipient
  ON amp_acquisition_messages(recipient,sent_at);
-- Automatic mail accepted before the ledger recorded it lives only in the
-- outbox; its address is the payload's.
CREATE INDEX amp_parent_followup_accepted_to
  ON amp_parent_followup_outbox(lower(payload->>'to'),accepted_at)
  WHERE accepted_at IS NOT NULL;
-- The worker's "an earlier stage is due for this address" and the
-- pipeline's contact lookup.
CREATE INDEX amp_parent_followup_email ON amp_parent_followups(lower(email));
