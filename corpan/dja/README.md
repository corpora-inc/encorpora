# dja

The Django project that builds Corpán's phrase and word data. Nothing here runs in production: its product is `release.sqlite3`, which the app embeds.

| Path | Holds |
|---|---|
| `db.sqlite3` | the working database: phrases, translations, romanizations, topics, levels |
| `release.sqlite3` | the smaller copy the app embeds |
| `make_release_sqlite.py` | writes the second from the first |
| `cor/` | the models and management commands |
| `translate/`, `translate_*.py`, `romanize_*.py` | translation and romanization scripts |
| [`audit/`](audit/README.md) | the scoring that cut the corpus to 10,000 phrases |
| [`hanzi_pack/`](hanzi_pack/README.md), [`word_pack/`](word_pack/README.md), [`journey_pack/`](journey_pack/README.md) | builders for the character, word and course packs |

```bash
python3 make_release_sqlite.py            # db.sqlite3 → release.sqlite3
python3 manage.py runserver               # the admin
```

`requirements.txt` lists the packages for romanization and the course packs. `manage.py` also needs Django. Commands that call a language model also need the `corpora_ai` package, which is not in this repository.

Adding a language: [add-language.md](add-language.md).
