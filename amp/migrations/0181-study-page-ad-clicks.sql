-- An ad click may land on the study's page, /research/pilot
-- (src/advertising/landing-paths.ts; docs/ad-click-attribution.md). The
-- table keeps the same canonical shapes: no query strings, fragments or
-- other routes.
ALTER TABLE amp_ad_click_evidence DROP CONSTRAINT amp_ad_click_evidence_source_url_check,
 ADD CONSTRAINT amp_ad_click_evidence_source_url_check CHECK (
  source_url IN ('https://corpora.inc/amp/','https://amp.corpora.inc/','https://amp.corpora.inc/sign-up','https://amp.corpora.inc/research/pilot')
  OR (char_length(source_url) <= 200 AND (
   source_url ~ '^https://amp\.corpora\.inc/versus(/[a-z0-9]+(-[a-z0-9]+)*)?$'
   OR source_url ~ '^https://corpora\.inc/esa/([a-z][a-z0-9]*(-[a-z0-9]+)*/)?$'
  ))
 );
