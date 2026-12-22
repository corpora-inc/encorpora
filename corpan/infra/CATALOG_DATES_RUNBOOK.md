# Dates in the narration catalog

Every book needs a `publishedAt` date (`YYYY-MM-DD`) in `catalog-v2.json`. The app sorts **Browse → Latest** by it, and orders the books of a series by `volume`, then by this date. A book without a date sinks to the bottom.

## New books

Set `metadata.publishedAt` in the book pack's `manifest.json`. `ttsctl publish` copies it to the narration and to the book's row. A date already in the catalog wins, so publishing again never moves a book.

Use the intended release date, not today's. For a periodical, use the episode's date. For a series without volume numbers, continue its sequence of dates.

## Correct a date

1. Add `"book_<id>": "YYYY-MM-DD"` to `DATES` in `patch-published-dates.py`.
2. Run `python3 corpan/infra/patch-published-dates.py` and read the summary. It changes nothing without `--apply`.
3. Run it again with `--apply`. It uploads the catalog and invalidates the CDN. It needs `boto3` and AWS credentials in the `.env` at the repository root.
4. Check the live catalog:

```bash
curl -s "https://d38iwc9748jekz.cloudfront.net/catalog-v2.json?cb=$RANDOM" \
  | python3 -c "import json,sys; c=json.load(sys.stdin); print([b['bookId'] for b in c['books'] if not b.get('publishedAt')], sum(1 for b in c['books'] if b.get('coverImageUrl')), 'covers')"
```

The list should be empty and the number of covers unchanged.

**Never run `patch-catalog.py` against production.** It rebuilds the book list from old data in this repository and wipes covers and descriptions.
