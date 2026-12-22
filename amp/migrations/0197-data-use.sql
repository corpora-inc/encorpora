-- The standing research use of practice records (docs/data-use.md), study
-- `amp`, beside the pilot `rr3`. It reuses the pilot's consent and
-- participant tables; the export decides who is in a file.

-- How a consent arose: `terms` (the account opened under terms that say so),
-- `choice` (an adult said yes in the app; every pilot join), or `declined`
-- (an adult said no: kept so the ask isn't shown again, never in force).
-- `covers_from`: the earliest record it covers. Null, as for the pilot, is
-- "from enrolment". `role` is the pilot application's, which this has none of.
ALTER TABLE amp_research_consents
  ALTER COLUMN role DROP NOT NULL,
  ADD COLUMN basis text NOT NULL DEFAULT 'choice' CHECK (basis IN ('terms','choice','declined')),
  ADD COLUMN covers_from timestamptz,
  ADD CONSTRAINT amp_research_consents_declined CHECK (basis <> 'declined' OR withdrawn_at IS NOT NULL);

-- The earliest record an extract may hold; null is `enrolled_at`.
ALTER TABLE amp_research_participants ADD COLUMN records_from timestamptz;

-- Where a learner's covered records begin on the account that holds them now:
-- never before the consent covers, before the learner, or before a school or
-- another family's class handed the learner to this account (those records
-- were made under the school's agreement; 34 CFR 99.31).
CREATE FUNCTION amp_research_records_from(learner text, covers timestamptz) RETURNS timestamptz
LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN covers IS NOT NULL THEN GREATEST(covers, l.created_at,
    (SELECT max(a.approved_at) FROM amp_family_approvals a JOIN amp_people p ON p.id = a.person_id
      WHERE p.learner_id = l.id AND a.account_id = l.account_id)) END
  FROM amp_learners l WHERE l.id = learner
$$;

-- 0177's trigger, with `records_from`. A learner arriving from a school
-- account starts now: its approval isn't recorded yet at this point.
CREATE OR REPLACE FUNCTION amp_research_enroll_learner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.account_id IS DISTINCT FROM OLD.account_id THEN
    UPDATE amp_research_participants
       SET withdrawn_at = GREATEST(enrolled_at, now())
     WHERE learner_id = NEW.id AND account_id <> NEW.account_id AND withdrawn_at IS NULL;
  END IF;
  IF NEW.deleted_at IS NULL AND NOT NEW.simulation THEN
    INSERT INTO amp_research_participants(study,learner_id,account_id,enrolled_at,consent_ref,records_from)
    SELECT c.study, NEW.id, NEW.account_id, now(), 'research-consent:' || c.id,
           CASE WHEN c.covers_from IS NULL THEN NULL
                WHEN TG_OP = 'UPDATE' AND OLD.account_id LIKE 'school:%' THEN now()
                ELSE amp_research_records_from(NEW.id, c.covers_from) END
      FROM amp_research_consents c
     WHERE c.account_id = NEW.account_id AND c.withdrawn_at IS NULL
    ON CONFLICT (study,learner_id) DO UPDATE SET
      enrolled_at = now(), account_id = EXCLUDED.account_id,
      consent_ref = EXCLUDED.consent_ref, records_from = EXCLUDED.records_from, withdrawn_at = NULL
    WHERE amp_research_participants.withdrawn_at IS NOT NULL;
  END IF;
  RETURN NULL;
END
$$;

-- An account opened on or after the effective date accepted terms that allow
-- research use, so it has that basis from the moment it opens, whichever way
-- it signs up: every AMP account is a row here. An earlier account gets none
-- and is asked (FTC Act section 5(a), 15 U.S.C. 45(a); In re Gateway Learning
-- Corp., FTC File No. 042 3047 (2004)). School students and staff who sign in
-- through their school have no row here.
-- The version and date are src/policy/data-use.ts's.
CREATE FUNCTION amp_research_grant_terms_basis() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."createdAt" >= timestamptz '2026-12-22 00:00 America/New_York' THEN
    INSERT INTO amp_research_consents(account_id,study,version,basis,consented_at,covers_from)
    VALUES('amp|' || NEW.id, 'amp', 'data-use-2026-12-v1', 'terms', NEW."createdAt", NEW."createdAt")
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER amp_research_grant_terms_basis
  AFTER INSERT ON amp_auth_users
  FOR EACH ROW EXECUTE FUNCTION amp_research_grant_terms_basis();
