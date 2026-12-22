-- "Do you teach math, too?" on the study application (docs/research-join.md).
-- Whether a parent or an adult learner who applied to the study also teaches
-- math. NULL is unknown: not asked, or not answered. Never set for an
-- educator, whose role already says it.
ALTER TABLE amp_research_applications
  ADD COLUMN teaches boolean,
  ADD CONSTRAINT amp_research_applications_teaches_check
    CHECK (teaches IS NULL OR role <> 'educator');
