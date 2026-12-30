# Corpán packs

A pack is a self-contained bundle the Corpán app installs and mounts. To write or run one, read [PACK_DEV.md](PACK_DEV.md). Every pack must work with a one-language stack: [SINGLE_LANGUAGE_RULE.md](SINGLE_LANGUAGE_RULE.md).

## The packs

| Directory | Name in the app | What it is |
|---|---|---|
| `tutomaton` | Tutomaton | a language tutor that runs a language model on the device |
| `pronunciation-coach` | Parlometron | pronunciation practice scored with Whisper on the device |
| `earthgate-reader` | Earthgate Reader | an audiobook reader that highlights each word as it is spoken |
| `stargate-reader` | Stargate Reader | a 3D audiobook reader |
| `hover-runner` | Hover Runner | a 3D game: steer into the right translation |
| `juice-squeeze` | Juice Squeeze | rebuild a sentence from its words |
| `lingo-hero` | Lingo Hero | catch a translation word by word, in rhythm |
| `wordfall` | Wordfall | catch the falling word that matches the meaning |
| `drift` | Drift | short stories, then catch the word you heard |
| `hanzipan` | Hanzipan | Chinese characters: strokes, etymology, writing practice |
| `beatlounge` | beatlounge | a beat sequencer that samples phrases |
| `kronopan` | Kronopán | a metronome for odd meters |
| `melopan` | Melopán | a small music sequencer; not in the catalog |
| `quest-ear` | Quest for the All-Hearing Ear | a listening game; not in the catalog |
| `world-radio` | World Radio | internet radio by language |
| `teletron` | Teletron | text chat between learners, screened by a model on the device |
| `corpan-city` | Corpan City | a city to walk in, with AI characters and other players |
| `wordpan` | none | data only: word explanations that Phrase Flip shows |

[`web/data/packs.json`](../../web/data/packs.json) says which packs the catalog lists. `channel: "preview"` hides a pack unless developer mode is on, and `minAppVersion` and `platforms` limit who sees it.

`tutomaton-0.3.2`, `pronunciation-coach-0.3.5` and `world-radio-legacy` are fixed builds for older app versions. Do not edit them.

`sdk/` is the pack SDK. `shared/` is code that packs and the app import.

## Developer mode

In the app, open Settings, scroll to the bottom and tap **Developer Packs** seven times. A field for a manifest or ZIP URL appears, and packs on the preview channel are listed.

## Publishing

A merge to `main` that touches `corpan/packs/**` builds every catalog pack and deploys it. People who have a pack get the change only when its manifest `version` goes up. Details: [../PUBLISHING.md](../PUBLISHING.md).
