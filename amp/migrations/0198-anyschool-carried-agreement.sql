-- A Clever AnySchool request made under the school's agreement in force names
-- that agreement here. Null: the request's signer accepted one with it.
-- CASCADE, not SET NULL: without its agreement, a carried request must never
-- read as one its signer accepted.
-- Carried requests must be connected by code at or after this migration.
ALTER TABLE amp_school_connection_requests ADD COLUMN agreement_id uuid
 REFERENCES amp_data_agreements(id) ON DELETE CASCADE;
CREATE INDEX amp_school_connection_requests_agreement_idx ON amp_school_connection_requests(agreement_id)
 WHERE agreement_id IS NOT NULL;

-- The district such a request connects gets a copy of the school's agreement,
-- which names its source here. Null: a person accepted this one itself.
ALTER TABLE amp_data_agreements ADD COLUMN source_agreement_id uuid
 REFERENCES amp_data_agreements(id) ON DELETE CASCADE;
CREATE INDEX amp_data_agreements_source_idx ON amp_data_agreements(source_agreement_id)
 WHERE source_agreement_id IS NOT NULL;

-- A copy never outlives its source. A trigger, because an agreement is ended
-- by an operator's statement, not by one place in the code.
CREATE FUNCTION amp_end_agreement_copies() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE amp_data_agreements SET ended_at=NEW.ended_at
  WHERE source_agreement_id=NEW.id AND ended_at IS NULL;
 RETURN NULL;
END $$;
CREATE TRIGGER amp_data_agreements_end_copies AFTER UPDATE OF ended_at ON amp_data_agreements
 FOR EACH ROW WHEN (OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL)
 EXECUTE FUNCTION amp_end_agreement_copies();
