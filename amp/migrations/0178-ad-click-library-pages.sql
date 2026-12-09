-- Ad clicks also land on the open library's pages: a skill's lesson
-- (/pathways/<skill>) and a film's page (/films/<slug>). The API names the
-- exact page from the curriculum and the film manifest
-- (src/advertising/ad-click-sources.ts); the table keeps the same canonical
-- shapes: no query strings, fragments, trailing slashes or other routes.
-- Only widens 0172's check, so the image before this one writes nothing it
-- refuses.
ALTER TABLE amp_ad_click_evidence DROP CONSTRAINT amp_ad_click_evidence_source_url_check,
 ADD CONSTRAINT amp_ad_click_evidence_source_url_check CHECK (
  source_url IN ('https://corpora.inc/amp/','https://amp.corpora.inc/','https://amp.corpora.inc/sign-up')
  OR (char_length(source_url) <= 200 AND (
   source_url ~ '^https://amp\.corpora\.inc/versus(/[a-z0-9]+(-[a-z0-9]+)*)?$'
   OR source_url ~ '^https://amp\.corpora\.inc/(pathways|films)/[a-z0-9]+(-[a-z0-9]+)*$'
   OR source_url ~ '^https://corpora\.inc/esa/([a-z][a-z0-9]*(-[a-z0-9]+)*/)?$'
  ))
 );
