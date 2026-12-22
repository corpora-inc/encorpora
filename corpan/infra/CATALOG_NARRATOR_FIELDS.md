# Narrators, voices and books in the catalog

`catalog-v2.json` has three lists beside `narrations`: `characters` (narrators), `voiceProfiles` (a narrator's voices) and `books`. The readers use them for narrator pages, covers and the Books and Narrators tabs. Each narration row also carries `characterId` and `coverImageUrl`.

The types are `Character`, `VoiceProfile` and `BookEntry` in `corpan/packs/shared/catalog/src/types.ts`.

### Invariants the frontend assumes

1. Every `narration.voiceId` matches some `voiceProfiles[*].id`.
2. Every `voiceProfile.characterId` matches some `characters[*].id`.
3. Every `narration.bookId` matches some `books[*].bookId`.
4. `narration.language` appears in `voiceProfile.supportedLanguages` for that voice.
5. `(bookId, language, voiceId)` is unique across `narrations`.
6. All asset URLs are HTTPS and fully qualified (no relative paths).

The frontend logs `console.warn` on orphans but does not crash. Aim for
these invariants to hold.

---

## Asset URL conventions

The CDN is `https://d38iwc9748jekz.cloudfront.net`, fronted by the S3
bucket `corpan-prod`. CloudFront strips the `artifacts/` prefix:

| Asset             | S3 key                                          | Public URL                                                            |
|-------------------|-------------------------------------------------|-----------------------------------------------------------------------|
| Book cover        | `artifacts/books/{bookId}/cover.jpg`            | `{cdn}/books/{bookId}/cover.jpg`                                      |
| Book banner       | `artifacts/books/{bookId}/banner.jpg`           | `{cdn}/books/{bookId}/banner.jpg`                                     |
| Character avatar  | `artifacts/characters/{characterId}/avatar.jpg` | `{cdn}/characters/{characterId}/avatar.jpg`                           |
| Character banner  | `artifacts/characters/{characterId}/banner.jpg` | `{cdn}/characters/{characterId}/banner.jpg`                           |
| Voice preview     | `artifacts/voices/{voiceProfileId}/preview.m4a` | `{cdn}/voices/{voiceProfileId}/preview.m4a`|

Sizes / formats:

- Book covers: square (1:1), 1024×1024 JPEG, ~200 KB (matches Spotify/Apple Music vocabulary)
- Avatars: square (1:1), 1024×1024 JPEG
- Banners: landscape ~3:2, 1536×1024 JPEG
- Voice previews: AAC 64 kbps M4A, 8–15 s

`Cache-Control: public, max-age=31536000, immutable` on uploads.

---

## Verifying after deploy

```bash
curl -s "https://d38iwc9748jekz.cloudfront.net/catalog-v2.json?_t=$(date +%s)" \
  | jq '{characters: (.characters|length),
         voiceProfiles: (.voiceProfiles|length),
         books: (.books|length),
         narrations: (.narrations|length),
         narration_has_characterId: (.narrations[0]|has("characterId"))}'
```

Never run `patch-catalog.py` to repair these lists. It rebuilds the books from old data and wipes covers: [CATALOG_DATES_RUNBOOK.md](CATALOG_DATES_RUNBOOK.md).
