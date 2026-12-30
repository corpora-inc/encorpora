# Stargate Reader — Agent Knowledge Base

## Release notes

Update `CHANGELOG.md` (in this directory) on every user-visible change.
Format and rationale: `corpan/CHANGELOGS.md`.

## What Is It

Audiobook reader Corpan pack. Babylon.js 3D visualization synced to word-level timestamps from forced alignment. Words flow toward the camera in a Star Wars crawl, passing through an oscilloscope at the "now" plane.

## Architecture

| File | Role |
|------|------|
| `src/game.ts` | Main orchestrator. Creates Babylon scene, DataProvider, AudioEngine, rendering systems, transport bar. |
| `../shared/data/dataProvider.ts` | Loads book data (segments, manifests, audio URLs). Two factories: fetch (dev) and preloaded (production). |
| `../shared/data/bookCatalog.ts` | Multi-book catalog for book switching. |
| `../shared/audio/audioEngine.ts` | Web Audio API sequential segment playback. Preloads ahead. Provides `getCurrentTimeMs()`. |
| `../shared/audio/waveformExtractor.ts` | Extracts per-word amplitude envelopes from decoded AudioBuffers. |
| `src/rendering/wordStream.ts` | Renders words as billboard planes flowing toward camera. |
| `src/rendering/oscilloscope.ts` | Thin waveform ribbon at the now-plane. |
| `src/rendering/starfield.ts` | Background particle stars. |
| `../shared/ui/transportBar.ts` | DOM-based transport controls (play/pause, chapter skip, language, time). |
| `../shared/core/timeline.ts` | Builds flat word timeline from segments + manifest, binary search for current word. |
| `../shared/core/constants.ts` | All tuning parameters. |
| `../shared/core/types.ts` | TypeScript types: BookSegment, AudioManifest, TimelineWord, ChapterInfo. |

## Rendering Pipeline

### Word Stream (`wordStream.ts`)

- **Pool of plane meshes** — `MeshBuilder.CreatePlane()` with `BILLBOARDMODE_ALL` (always face camera)
- Each plane textured with `DynamicTexture` (512x256) rendering the word text
- **Single-file layout**: every word at x=0, positioned along z by timeline timestamp
- `y = crawlY(z)` — waterslide power curve: flat at top (dropper), accelerating middle (waterslide), linear at camera
- Curve: `y = CRAWL_HEIGHT * (1 - (1-t)^CRAWL_POWER)` where `t = z / LOOK_AHEAD_Z`
- For z<=0 (past words): continues with tangent slope `y = (H*n/L) * z` for smooth falloff
- Words flow single-file down the center of the screen toward the camera
- **Fade**: `computeFade(z)` — fade in at distance, fully visible in middle, fade out behind camera

### Oscilloscope (`oscilloscope.ts`)

- A thin ribbon mesh (`CreateRibbon`), smoothed with Catmull-Rom interpolation
- Position: `y = OSCILLOSCOPE_Y`, at the now-plane, so words collide directly with it
- The oscilloscope IS the stargate — the energy portal words pass through

## Data Flow

1. Book data lives in `books/history/fascinating-curiosities/{dirName}/pack/`
2. In dev mode, Vite middleware proxies `/data/books/{bookId}/*` to the books dir
3. In corpan dev mode, Node HTTP server on port 8989 serves the pack and book data
4. In production, Tauri host provides preloaded JSON via `initialState`

## Path Resolution

The dev servers look for books in `books/fascinating-curiosities/` (three levels up). The
series now lives in `books/history/fascinating-curiosities/`, so put a link at the old path to
serve local books.

## Constants

Shared tuning values are in `corpan/packs/shared/core/constants.ts`; the rest (swipe,
autosave, rasterizing) sit beside the code that uses them. Read them there.

## Deployment

**Reader code and narration audio are deployed independently.**

- **Reader code** (`dist/app.js`, `dist/app.css`) deploys to **GitHub Pages** via the
  `deploy-pages.yml` workflow. Push to `main` with changes under `corpan/packs/**`
  triggers build + deploy automatically. No narration re-publishing needed.

- **Narration audio** (ZIPs with segments, timestamps, M4A files) deploys to **S3/CloudFront**
  via `ttsctl publish`. See `corpan/infra/PUBLISHING.md`. Only re-publish narrations when audio
  or book data changes — NOT for reader code changes.

To ship a reader-only change (e.g. a UI tweak or gesture tuning):
1. Make the change in `src/`
2. `npm run build` — verify it builds
3. Bump `version` in `manifest.json`
4. Land it on `main` by pull request (root `AGENTS.md`)
5. GH Actions deploys automatically

## Dev Commands

```bash
# Standalone dev (Vite)
npm run dev

# Corpan dev (serves via Tauri)
npm run dev:corpan

# Typecheck
npx tsc --noEmit

# Build
npm run build
```
