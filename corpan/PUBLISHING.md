# How Corpán content is published

| What | Goes to | Published by |
|---|---|---|
| Packs (games, readers, tutor) and `catalog-v3.json` | GitHub Pages, `https://encorpora.io/corpan/packs/` | `.github/workflows/deploy-pages.yml`, on a push to `main` |
| Narrations | S3 and CloudFront | `ttsctl publish`: [infra/PUBLISHING.md](infra/PUBLISHING.md) |
| Phrase packs | S3 and CloudFront | `tools/phrase-packs/publish.py`: [docs/PHRASE_PACK_AUTHORING.md](docs/PHRASE_PACK_AUTHORING.md) |
| Journey course packs | S3 and CloudFront | `dja/journey_pack/publish_journey_pack.py`: [dja/journey_pack/README.md](dja/journey_pack/README.md) |
| Image pack | S3 and CloudFront | `tools/imagepan/publish_image_pack.py`: [tools/imagepan/README.md](tools/imagepan/README.md) |
| Language models and tutor sources | S3 and CloudFront | `tools/llm-packs/publish.py` |

The app itself goes to the stores: [corpan-app/RELEASE_SETUP.md](corpan-app/RELEASE_SETUP.md).

## Packs

The workflow builds and zips each pack, then `web/pages/build.js` writes the catalogs from `web/data/packs.json` and each pack's `manifest.json`. Nobody uploads a pack by hand.

To release a pack:

1. Make the change.
2. Raise `version` in its `manifest.json`. Apps compare this number with the installed one, so a pack whose version did not change reaches only new installs.
3. Update its `CHANGELOG.md` ([rules](CHANGELOGS.md)).
4. If its catalog entry sets `requireVersionedArtifact`, update the version in that entry's `zipUrl`.
5. Merge to `main`, then check `gh run list --workflow=deploy-pages.yml` and the version in `https://encorpora.io/corpan/packs/catalog-v3.json`.

To add a pack, also add it to `web/data/packs.json` and add its install, build and zip steps to the workflow.

**Shared code.** `packs/shared/*` is compiled into each pack that imports it. A change there reaches people only when each of those packs gets a new version.

**Names and descriptions** come from the catalog, so a translation ships without an app release. An entry with `requireCompleteLocalization: true` must have every locale in `corpan-app/public/locales/`. One missing locale fails the whole deploy.
