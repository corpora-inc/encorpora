# How Corpán narrations are made

`ttsctl`, a tool outside this repository, turns a manuscript into narrated audio with word times. Each narration is a ZIP the readers (Earthgate and Stargate) download. Publishing: [infra/PUBLISHING.md](infra/PUBLISHING.md).

## Why the audio is made in advance

- Every listener hears the same reading, checked and mastered.
- The readers highlight each word as it is spoken. That needs word times, which come from aligning finished audio.
- A downloaded book plays with no network, and is smaller than a speech model.
- One narrator's voice can read in many languages.

## From manuscript to ZIP

```
Manuscript (.md files)
    ↓ generate_segments.py
Segments (segments.json) — sentence-level text with metadata
    ↓ translate (Claude subagents)
Translated Segments (segments_{lang}.json) — same structure, target language
    ↓ ttsctl generate (Chatterbox Multilingual TTS — 23 langs — or Gemini for the rest)
Raw Audio (WAV, 24kHz mono)
    ↓ stable-ts (Whisper forced alignment, medium model)
Word Timestamps (alignment_{lang}.json) — word-level start_ms/end_ms
    ↓ validation
Quality Gate — retries with jittered params until all checks pass
    ↓ mastering (ffmpeg: normalize + highpass + declicker + denoiser + compressor + limiter)
Mastered Audio (M4A, AAC 64kbps)
    ↓ manifest builder
Audio Manifest (audio_manifest_{lang}.json) — durations + word timestamps + display text
    ↓ ttsctl publish
ZIP → S3 → CloudFront, and an entry in the catalog
    ↓
Reader Apps (Earthgate/Stargate) download pack, play with word-level highlighting
```

## Segment Schema (v2.0.0)

Each segment is one sentence. Fields:
- `id`: `ch{chapter:02d}-{seq:03d}` (e.g., `ch01-042`)
- `block_type`: `text`, `heading`, `image`, `list_item`, `blockquote`, `code_block`, `hr`
- `text`: display text (what the user reads)
- `text_markdown`: markdown-formatted display text
- `tts.text`: what the TTS model speaks (may differ from `text` for pronunciation)
- `tts.pause_after_ms`: silence after this segment (500ms mid-paragraph, 800ms end, 2000ms first)
- `tts.repetition_penalty`: per-segment penalty computed from word uniqueness (1.2-2.0)

Headings have NO `tts` field — they are NOT narrated.

## Primary Language Support

Books can have any primary language. `segments.json` contains the source language text. Translations (including English if the source isn't English) go in `segments_{lang}.json`.

Example: Genesis has `primary_language: "he"` (Hebrew). Its `segments.json` is Hebrew. The English narration uses `segments_en.json`.

`ttsctl` reads `primary_language` from the pack's `manifest.json`.

## TTS Engine

- **Models**: Chatterbox Multilingual TTS (`ChatterboxMultilingualTTS`) — 23 languages, voice cloning, free on local GPU; **Gemini** TTS for the other languages, paid per call
- **Package**: `chatterbox-tts` 0.1.7 (MIT license, Resemble AI) + Vertex AI Gemini
- **Voice cloning**: 15-second WAV reference per voice (zero-shot)
- **Voice mapping**: per-language in `narration.yaml` (e.g., `en: ian-new-narration-try-more-chill-clear.wav`)
- **TTS params**: `cfg_weight`, `exaggeration`, `temperature`, `top_p`, `min_p`, `repetition_penalty`
- **Per-segment overrides**: via `narration.yaml` overrides section or `tts.repetition_penalty` in segments

Note: Chatterbox also has a "Turbo" model (English-only, ultra-fast). We use the Multilingual model for all 23 Chatterbox langs; non-Chatterbox langs are Gemini.

## Whisper Alignment

- **Model**: stable-ts with Whisper `medium` (upgraded from `base` for better first-word detection)
- **Purpose**: forced alignment — maps each word in the TTS text to start_ms/end_ms in the audio
- **Output**: `alignment_{lang}.json` — used for word-level highlighting in the reader
- **Display text mapping**: manifest words use the `text` (display) field, not `tts.text` (phonetic), so the reader shows correct spelling even when TTS uses pronunciation substitutions

## Validation

Alignment-based:
1. **Zero-duration words** — any word with start_ms == end_ms (model didn't speak it)
2. **Word count ratio (low)** — fewer aligned words than expected (model skipped words)
3. **Word count ratio (high)** — more aligned words than expected (model hallucinated)
4. **Trailing silence** — too much or too little after last word
5. **Duration sanity** — audio length vs text-length expectations (language-aware)
6. **Mid-phrase gaps** — large silence between words (noise/babble)
7. **Word overlap** — negative gaps (broken alignment)
8. **Short words** — too many words below 30ms
9. **Word cluster** — too many words in narrow time window
10. **Raw digits** — arabic numerals in TTS text (causes garbled output)

Waveform-based:
11. **Tail spike** — loud pop/click after speech
12. **Tail energy** — model babble/repetition in tail
13. **Hard ending** — audio ends while speech still active (TTS stopped mid-word)
14. **Front clip** — first phoneme truncated

Also: `no_words` (empty alignment), `wav_read_error` (corrupt audio), `alignment_overshoot` (words extend past audio end)

## Convergence Loop

The pipeline loops until ALL segments reach DONE:
1. Generate TTS → Align → Validate → Trim → Master
2. Failed segments get RETRY with jittered TTS params (25% jitter, 10 retry schedules)
3. After max_retries (40), segments that won't converge need `tts.text` rewriting
4. Text rewrites are done by Claude subagents — different phrasing, same meaning
5. NEVER hard-trim `hard_ending` failures — only `tail_energy`/`tail_spike` can be trimmed

## Audio Mastering Chain (ffmpeg)

```
gain normalization → highpass (80Hz) → declicker → FFT denoiser →
noise gate → compressor (2:1) → limiter → AAC encode (64kbps M4A)
```

Target: -22 LUFS, -3 dBTP

## Pack Structure (ZIP)

```
{pack-id}/
├── manifest.json          # Narration metadata
├── segments.json          # Source language segments
├── segments_{lang}.json   # This language's segments
├── audio_manifest_{lang}.json  # Durations + word timestamps
├── audio/{lang}/*.m4a     # Mastered audio files
└── dist/                  # Reader app (app.js + app.css)
```

## Reader Integration

The Stargate/Earthgate readers:
1. Load segments + audio manifest from the downloaded pack
2. Play audio segments sequentially
3. Highlight the current word using word-level timestamps from the manifest
4. Show chapter titles from segment `title` field
5. Support language switching (download additional narration packs for the same book)
6. Work fully offline after pack download

## Quality Standards

- Zero validation failures before publishing
- No arabic numerals in TTS text
- No heading audio in manifests
- Display text (not phonetic) in manifest word entries
- Proper primary_language handling for non-English source books
- Human QA listening with iterative resync for any flagged segments
