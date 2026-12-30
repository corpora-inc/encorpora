# Publishing narrations

A narration is one voice reading one book in one language. Each is a separate ZIP that the reader packs download from CloudFront. This page covers narrations, the update prompt and reader analytics. Other content: [../PUBLISHING.md](../PUBLISHING.md).

`ttsctl` makes and publishes narrations. It is a separate tool, not in this repository. How the audio is made: [NARRATION_SYSTEM.md](../NARRATION_SYSTEM.md).

## Publish

```bash
ttsctl publish <pack_dir> --lang en --voice-id <id> --voice-name <name> \
  --version 0.1.0 --with-preview --profile corpan-publisher
```

Set `metadata.publishedAt` in the pack's `manifest.json` first, or the book sorts wrong: [CATALOG_DATES_RUNBOOK.md](CATALOG_DATES_RUNBOOK.md).

**Use `--with-preview` for every new narration.** It uploads three ZIPs under `s3://corpan-prod/artifacts/narrations/`:

| ZIP | Who gets it |
|---|---|
| `preview/`: the first `min(floor(total/3), 100)` segments, or `--free-segments N` | anyone |
| `premium/`: the whole book | Corpán Plus subscribers and past buyers of the book, by signed URL |
| the old public ZIP | app versions that know neither of the others |

`--tier premium` is the retired per-book sale. Do not use it.

The catalog entry gains `preview`, `full`, `totalSegments` and `freeSegments` beside the old fields. Never remove the old ones: old apps read them. Why the split is made on the server: [CLAUDE.md](../CLAUDE.md#corpán-plus).

A ZIP holds the text, the word times and the audio. The reader's code ships separately, so a reader change never needs a narration published again.

## Check

```bash
curl -s https://d38iwc9748jekz.cloudfront.net/catalog-v2.json |
  jq '.narrations[] | select(.id == "<pack-voice-lang>")'
```

`preview.url` and `full.url` must be set and `full.requires` must be `corpan.plus`. `full.url` must answer 403 without a signature.

`ttsctl publish` does not clear the CDN cache. After publishing over existing files:

```bash
aws cloudfront create-invalidation --profile corpan-publisher \
  --distribution-id E1RDNUCVE70SCI --paths '/catalog.json' '/catalog-v2.json'
```

CloudFront serves `s3://corpan-prod/artifacts/<path>` at `https://d38iwc9748jekz.cloudfront.net/<path>`.

Narrators, voices and book covers in the catalog: [CATALOG_NARRATOR_FIELDS.md](CATALOG_NARRATOR_FIELDS.md).

`infra/scripts/backfill_two_zip.py` adds a preview to a narration published without one.

## Voice recordings and local audio

Neither is in git.

```bash
./corpan/infra/hydrate-voices.sh        # reference recordings, S3 → here
./corpan/infra/sync-voices-to-s3.sh     # here → S3
./corpan/infra/hydrate-audio.sh --book book_monte_alban --lang en
```

`hydrate-audio.sh` writes to `~/encorpora/books/fascinating-curiosities`. The books are now in `books/history/fascinating-curiosities`, so change `BOOKS_ROOT` in the script to match your checkout.

## The update prompt

The app tells users when a newer version exists. On iOS it asks Apple's lookup API. On Android it reads `app-version.json` from the CDN. Raise `android.version` in `corpan/infra/app-version.json` **after** the build is live in Play Console, then:

```bash
aws s3 cp corpan/infra/app-version.json s3://corpan-prod/artifacts/app-version.json \
  --profile corpan-publisher --content-type application/json \
  --cache-control "max-age=300, public"
aws cloudfront create-invalidation --profile corpan-publisher \
  --distribution-id E1RDNUCVE70SCI --paths /app-version.json
```

## Analytics

The app and its readers send anonymous events to CloudFront, then a Lambda, Firehose and S3, where Athena can query them. `terraform/analytics.tf` defines all of it, including the table of columns. What is collected and how a user turns it off: [ANALYTICS_FUNNEL.md](../corpan-app/docs/ANALYTICS_FUNNEL.md).

The Lambda takes the country from a CloudFront header. It does not store or log the IP address.
