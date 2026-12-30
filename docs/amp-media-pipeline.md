# AMP media

Where the tools and rules for AMP's lessons, films, videos and ads are. Media sources, account configuration, upload receipts and access procedures are private: see the [private runbook](https://github.com/corpora-inc/infra-private/blob/main/operations/amp-media/README.md). Credentials stay in protected secret storage.

| Work | Entry point |
| --- | --- |
| Lesson videos | [Lesson videos](../amp/docs/lesson-videos.md); `amp/scripts/publish-lesson-video.py` |
| Lesson films drawn from a screenplay | [Film kit](../amp/film/README.md), its [authoring guide](../amp/film/AUTHORING.md) and [production line](../amp/film/line/README.md) |
| Product and cinematic ads | [Advertising workbench](../web/scripts/amp-ads/README.md), [cinema workflow](../web/scripts/amp-ads/cinema/README.md) |
| YouTube | [Operating policy](youtube-publishing.md); `amp/scripts/youtube_clerk.py`, `amp/scripts/publish-lesson-youtube.py` |
| Signups and customer mail | [Acquisition pipeline](../amp/docs/acquisition-pipeline.md) |
| Results | [Ad-click attribution](../amp/docs/ad-click-attribution.md), [signup conversions](../amp/docs/signup-conversions.md), [funded purchases](../amp/docs/funded-purchases.md); purchase measurement for [Google](../amp/docs/google-purchase-measurement.md), [Meta](../amp/docs/meta-purchase-measurement.md) and [OpenAI](../amp/docs/openai-purchase-measurement.md) |

## Files

`AMP_MEDIA_ROOT` holds dated productions and `AMP_MUSIC_POOL` the instrumental library. On the production machine both come from `source "$HOME/.config/corpora/amp/video.env"`; elsewhere, set them to paths that exist. An unset variable does not mean the music is missing.

Keep media and anything that reads it in the background on a directly attached drive, never under `~/Documents`, `~/Desktop` or `~/Library/Application Support`: iCloud can evict files there, and a reader then fails with `OSError: [Errno 11] Resource deadlock avoided`.

For each production keep the brief, the source manifest, the music's source, hash and rights, the final export's hash, and the platform receipts together. Before retrying an uncertain upload, check the platform; never delete a journal to start over.

## Voices

Lesson films take their voices, by id, from [`amp/film/voices.ts`](../amp/film/voices.ts). Other narration uses one approved ElevenLabs voice, chosen by id: Madeline Brousseaux `XescS24CsOySAkKrLAO3` or Paul `J3Ei0Lj6fAobhIqY5ySH`. The publisher accepts only the ids in `amp/scripts/youtube_policy.py`.

Genuine tutoring recordings keep their original audio.

## Review

Watch and listen to the final export in full, at phone size: the mathematics, labels, captions, safe areas, voice, music level and ending. A review belongs to one file's hash; a later render or another crop needs its own.

Every paid concept also meets the [format and campaign requirements](youtube-publishing.md#paid-video-format-and-campaign-requirements).

## Reading results

A platform accepting a conversion event proves neither attribution nor payment. Compare creative with verified AMP signups and payments, and keep signups, payments and platform-attributed conversions separate.
