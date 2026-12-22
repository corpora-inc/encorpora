# Melopán

A small music sequencer for Corpán: drums on a 16-step grid and a voice pad that plays recorded words. It is not in the catalog.

```bash
npm install
npm run dev          # in a browser, with a mock host
npm run dev:corpan   # serve to the app on a device, port 8992
npm run pack:all     # build, then write the ZIP
```

The recorded words are in `public/voice-kit/<voice>/`. `scripts/generate-voice-kit.py` makes them; it needs the repository's `voices/` environment and reference recordings (`corpan/infra/hydrate-voices.sh`). Words without a recording fall back to a synthetic voice.

[CHANGELOG.md](CHANGELOG.md), [THIRD_PARTY.md](THIRD_PARTY.md)
