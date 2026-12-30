# Add a language

The example is Polish, `pl`. Use a code that says the script or variant when the language has more than one (`zh-Hant`, `pa-Arab`, `pt-BR`).

## 1. Translate the phrases

From `corpan/dja`:

```sh
./manage.py ensure_language pl Polish
```

Add a system prompt for the language to `prompt_native` in `cor/utils/llm.py`. Write it in the language itself: it should ask for natural, polite, clear translations that keep the sense and are neither too literal nor too free, and for nothing but the JSON list.

Compare a few models on a small sample, then run the best one:

```sh
./manage.py translate_missing --provider local --lang pl --random --dry-run --limit 20
./manage.py translate_missing --provider xai --lang pl --random
```

If the script is not Latin, add a romanization: the `romanize_*` commands show how.

Then write the database the app embeds:

```sh
python3 make_release_sqlite.py
```

## 2. Add it to the app

In `corpan/corpan-app`:

- `public/locales/pl/common.json`: every key of `en`, translated. Add the new language's name to the other locales too.
- `public/locales/locale.schema.json`: the code.
- `src/store/settings.ts`: `ALL_LANGUAGES`.
- `src/store/constants.ts`: `LANGUAGE_NAMES`.
- `src/store/translations.ts`: the welcome word, the "make primary" label and the language's own name.
- `src/components/TTSVoicePicker.tsx`: `SAMPLES`, the sentence that previews a voice.

Search for an existing code such as `"ko-polite"` to find other lists, in the app and in `corpan/packs`.

A catalog entry with `requireCompleteLocalization` in `web/data/packs.json` needs its name and description in the new language, or the pack deploy fails.

## 3. Check

```sh
npm run check:i18n
npm run tsc
npm run tauri dev
```
