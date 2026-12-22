-- A Clever AnySchool request made under the school's agreement in force names
-- that agreement here. Null: the request's signer accepted one with it.
-- CASCADE, not SET NULL: without its agreement, a carried request must never
-- read as one its signer accepted.
ALTER TABLE amp_school_connection_requests ADD COLUMN agreement_id uuid
 REFERENCES amp_data_agreements(id) ON DELETE CASCADE;
CREATE INDEX amp_school_connection_requests_agreement_idx ON amp_school_connection_requests(agreement_id)
 WHERE agreement_id IS NOT NULL;
