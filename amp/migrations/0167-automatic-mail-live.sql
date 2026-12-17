-- Automatic mail goes live (docs/parent-signup.md, "Going live"). The 0072
-- trigger stopped every outbox row of an acquisition contact as it was queued
-- ('founder-managed'). From here the worker's gates decide each row
-- (src/parent-followup/worker.ts `stopReason`): an approved template, a
-- verified and current address, no unsubscribe, suppression, hold or reply,
-- and the row's send-by window. Rows the trigger already stopped stay stopped.
-- The trigger's function has no other caller and goes with it.
DROP TRIGGER IF EXISTS amp_suppress_acquisition_followup ON amp_parent_followup_outbox;
DROP FUNCTION IF EXISTS amp_suppress_acquisition_followup();
