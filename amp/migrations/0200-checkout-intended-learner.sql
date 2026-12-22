-- A family's first card checkout is also the parent's consent, so it names no
-- learner (0020) and its plan is given to one after it is paid. The learner
-- the parent was choosing it for is kept here, so the plan goes to them on any
-- device. AMP's own id only; it is never sent to the payment provider.
-- Null: bought before any learner existed, or before this column. The parent
-- says who such a plan is for.
ALTER TABLE amp_stripe_checkouts ADD COLUMN intended_learner_id text;
-- One checkout, one learner: choosing another closes it and opens a new one.
CREATE FUNCTION amp_checkout_intent_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.intended_learner_id IS DISTINCT FROM OLD.intended_learner_id THEN RAISE EXCEPTION 'Checkout learner is immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER amp_checkout_intent_immutable BEFORE UPDATE ON amp_stripe_checkouts FOR EACH ROW EXECUTE FUNCTION amp_checkout_intent_immutable();
