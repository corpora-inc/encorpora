# Monte Albán book pack

The narration pack for *The Mystery of Monte Albán*, volume 1 of Fascinating Curiosities of Human History.

| File | What it is |
|---|---|
| `manifest.json` | The pack manifest |
| `segments.json` | The book in English, one segment per sentence, heading, list item or image |
| `segments_<lang>.json` | A translation |
| `narration.yaml` | Narration settings |

Segment ids (`ch<chapter>-<number>`) are the same in every language, so a reader can change language and keep its place. A translation changes `text`, `text_markdown`, `tts.text`, `title` and `image_alt`, and nothing else. A segment without `tts` is not narrated.

Audio and its word timings are not in git; see [`.gitignore`](../../../../../.gitignore). The generation scripts are in [`../../scripts/`](../../scripts/).
