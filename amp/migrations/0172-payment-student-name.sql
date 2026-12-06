-- The student's name as billing data for one card payment: a parent saves it
-- once (src/billing/evidence/repository.ts `recordStudentName`) and every
-- receipt for that payment prints it. Programs that reimburse a card purchase
-- (Utah's Carson Smith Opportunity Scholarship, Utah Fits All, Wyoming ESA,
-- Florida's Step Up) require the student's name on the receipt. Once saved it
-- is fixed; support corrects it in a transaction that first runs
-- SET LOCAL amp.payment_student_name_correction = 'support'
-- (docs/payment-records.md). It is retained and deleted with the payment
-- record, like a funded invoice's student_billing_name (0029).
ALTER TABLE amp_payment_records ADD COLUMN student_name text;
ALTER TABLE amp_payment_records ADD COLUMN student_name_recorded_at timestamptz;
ALTER TABLE amp_payment_records ADD CONSTRAINT amp_payment_student_name_check CHECK (
  (student_name IS NULL) = (student_name_recorded_at IS NULL)
  AND (student_name IS NULL OR length(btrim(student_name)) BETWEEN 1 AND 120)
);
CREATE OR REPLACE FUNCTION amp_preserve_payment_baseline() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.baseline IS NOT NULL AND (NEW.baseline IS DISTINCT FROM OLD.baseline OR NEW.baseline_sha256 IS DISTINCT FROM OLD.baseline_sha256) THEN
  RAISE EXCEPTION 'Payment baseline is immutable';
 END IF;
 IF NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.namespace IS DISTINCT FROM OLD.namespace OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id OR NEW.checkout_id IS DISTINCT FROM OLD.checkout_id OR NEW.account_id IS DISTINCT FROM OLD.account_id OR NEW.learner_id IS DISTINCT FROM OLD.learner_id THEN
  RAISE EXCEPTION 'Payment ownership is immutable';
 END IF;
 IF OLD.student_name IS NOT NULL
  AND (NEW.student_name IS DISTINCT FROM OLD.student_name OR NEW.student_name_recorded_at IS DISTINCT FROM OLD.student_name_recorded_at)
  AND current_setting('amp.payment_student_name_correction', true) IS DISTINCT FROM 'support' THEN
  RAISE EXCEPTION 'Payment student name is fixed once saved; support corrects it';
 END IF;
 RETURN NEW;
END $$;
