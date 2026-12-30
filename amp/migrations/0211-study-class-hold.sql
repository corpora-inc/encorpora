-- Study access covers a study educator's class (docs/research-join.md, "An
-- educator's class"). An educator's students are a school's: their access is
-- the class's pilot (0119, 0148), 30 days and 14 of grace, never the
-- educator's own study access. While the account that started a school as
-- "Just my class" has study access, its classes' pilots don't run out; when
-- that access ends (the place lapses, sharing stops), each class has what
-- its pilot would have given it anyway, and never less than 14 more days.
--
-- A pilot's end for a class is decided here and nowhere else
-- (`amp_class_pilot_until`): the access check below, the teacher's screens
-- and the teacher's own practice all read it (src/schools/pilot-access.ts
-- `classPilotUntilSql`).
--
-- Additive: a pod of the release before calls `amp_school_pilot_until` as it
-- did, and gets the new answer.

-- A school's start, by the school.
CREATE INDEX amp_school_starts_created_org_idx ON amp_school_starts(org_id) WHERE created_school;

-- When study access ends, or ended, for the account that started this
-- class's school as "Just my class" (`solo`); NULL when there is none: no
-- such account, or one that never joined the study. A running study access
-- ends far in the future (src/access-grants/study-end.ts). A school with
-- several teachers (not `solo`) is never read.
CREATE FUNCTION amp_class_study_end(klass uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT max(LEAST(g.ends_at,g.revoked_at))
 FROM amp_classes c
 JOIN amp_orgs o ON o.id=c.org_id AND o.kind='school' AND o.solo AND NOT o.demo
 JOIN amp_school_starts s ON s.org_id=o.id AND s.created_school
 JOIN amp_access_gifts g ON g.account_id=s.account_id AND g.source='research' AND g.activated_at IS NOT NULL
 WHERE c.id=klass
$$;

-- Until when a pilot covers a class: its grace, an operator's extension, or
-- 14 days after its educator's study access ends, whichever is latest.
CREATE FUNCTION amp_class_pilot_until(klass uuid,pilot uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT greatest(t.grace_ends_at,
   (SELECT max(x.until_at) FROM amp_pilot_extensions x WHERE x.pilot_id=t.id),
   amp_class_study_end(klass)+interval '14 days')
 FROM amp_teacher_pilots t WHERE t.id=pilot
$$;

-- 0148's definition, with the pilot's end for a class of a "Just my class"
-- school read from the function above. Every other class reads its pilot's
-- end exactly as 0148 did, at the same cost.
CREATE OR REPLACE FUNCTION amp_school_pilot_until(learner text) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT max(CASE WHEN o.solo AND o.kind='school' THEN amp_class_pilot_until(c.id,t.id)
   ELSE greatest(t.grace_ends_at,(SELECT max(x.until_at) FROM amp_pilot_extensions x WHERE x.pilot_id=t.id)) END)
 FROM amp_people p JOIN amp_enrollments e ON e.person_id=p.id AND e.role='student'
 JOIN amp_classes c ON c.id=e.class_id AND c.archived_at IS NULL
 JOIN amp_orgs o ON o.id=c.org_id AND NOT o.demo AND o.kind<>'family'
 JOIN LATERAL (SELECT cp.pilot_id FROM amp_class_pilots cp WHERE cp.class_id=c.id
   UNION ALL SELECT op.pilot_id FROM amp_org_pilots op WHERE op.org_id=ANY(o.path)) k ON true
 JOIN amp_teacher_pilots t ON t.id=k.pilot_id
 WHERE p.learner_id=learner AND p.deleted_at IS NULL
  AND t.started_at<=now()
  AND e.begin_on<=(now() AT TIME ZONE o.timezone)::date
  AND (e.end_on IS NULL OR e.end_on>(now() AT TIME ZONE o.timezone)::date)
  AND EXISTS(SELECT 1 FROM amp_org_roles r WHERE r.person_id=p.id AND r.role='student'
    AND r.org_id=ANY(o.path) AND r.begin_on<=(now() AT TIME ZONE o.timezone)::date
    AND (r.end_on IS NULL OR r.end_on>(now() AT TIME ZONE o.timezone)::date))
$$;
