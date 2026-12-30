# Hover Runner

A 3D game for Corpán, built with Babylon.js. Steer a hoverboard into the right translation. Input is keyboard, tap or device tilt.

```bash
npm install
npm run dev          # in a browser, with a mock host
npm run typecheck
npm run test:run
npm run build
npm run build:models # needs Blender; writes src/assets/models/corpan_logo.glb
```

The logo model has a `corpan_ear_pivot` transform that the game animates.

Rendering traps already paid for: [GOTCHAS.md](GOTCHAS.md).
