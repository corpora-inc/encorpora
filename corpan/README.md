# Corpán

Corpán is a language-learning app for iOS and Android. It carries 10,000 phrases in each of 54 language variants (51 languages) and works offline after what it needs is downloaded.

- [App Store](https://apps.apple.com/us/app/corp%C3%A1n/id6746082061)
- [Google Play](https://play.google.com/store/apps/details?id=com.corpora.corpan)

| Directory | Holds |
|---|---|
| [`corpan-app/`](corpan-app/README.md) | the app: React in a Tauri (Rust) shell |
| [`packs/`](packs/README.md) | the experiences the app installs, and the code they share |
| [`plugins/`](plugins) | the app's native plugins: speech, language model, purchases, audio, haptics |
| [`dja/`](dja/README.md) | the Django project that builds the phrase and word data |
| [`tools/`](tools) | builders for phrase packs, image packs, model packs and pack translations |
| [`infra/`](infra) | Terraform, store tools and publishing scripts |
| [`docs/`](docs) | design notes and the phrase-pack guide |

How packs reach users: [PUBLISHING.md](PUBLISHING.md). Debugging on a device: [DEV_LOOP.md](DEV_LOOP.md). Guide for agents: [CLAUDE.md](CLAUDE.md).

The phrase count per language comes from the database the app embeds:

```bash
sqlite3 -readonly dja/release.sqlite3 \
  "SELECT l.code, count(*) FROM cor_translation t JOIN cor_language l ON l.id = t.language_id GROUP BY l.code"
```
