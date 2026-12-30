# wordpan-es-en

A data-only pack: explanations of the English words in the Corpán corpus, in English and Spanish. It has no screen of its own. Phrase Flip shows an explanation when the user presses and holds a word.

The table is `word_explanation(word, language_code, paragraph)`. The host looks up the lowercased word and takes the first language it finds, the user's own first, then English.

## Build

The full set of explanations is not in git; [dja/word_pack](../../dja/word_pack/README.md) says how to generate it.

```bash
python3 corpan/dja/word_pack/build_word_pack.py \
  --explanations <explanations.json> --include-seed-words \
  --out corpan/packs/wordpan/data/word.sqlite3

# this pack carries en and es only
sqlite3 corpan/packs/wordpan/data/word.sqlite3 \
  "DELETE FROM word_explanation WHERE language_code NOT IN ('en','es'); VACUUM;"

node corpan/packs/wordpan/scripts/pack.mjs   # writes wordpan-es-en.zip
```
