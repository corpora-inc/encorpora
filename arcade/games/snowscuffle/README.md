# Snowscuffle

One line: what the hand does, and why it is fun.

This is a whole small game on the [parts](../../parts/README.md): nine lamps,
one lit; press it before it goes out. Everything about it is here to be
replaced except the shape of the files.

| File | Holds |
|---|---|
| `src/core/` | The rules, pure and tested. No DOM, no sound, no clock of its own. |
| `src/save.ts`, `src/wardrobe.ts` | What is kept, and the looks. |
| `src/game/seam.ts` | What a round earns; the host's rules are the part's. |
| `src/game/sound.ts` | The instruments, the scale and the tune. |
| `src/game/app.ts` | The screens, and the parts wired together. |
| `src/style.css` | The look: every color, shape and motion. |
| `tools/` | Every screen at every size; the career. |

## Before it is a game of its own

1. The play: write `core/`, and the toy first. Is it a pleasure with no goal?
2. The sound: a root and scale no other game uses, its own partials, one sound
   a child would know with eyes shut.
3. The look: a world, not a theme. Draw it with one hand; replace every token.
4. The words: fewer. A child who cannot read is playing in ten seconds.
5. The career: `node tools/career.ts --table`. This small game runs dry in a
   week. When yours has something new to the fiftieth session, add
   `"career": "node tools/career.ts"` to `package.json`'s scripts: the
   acceptance check then holds it.

The bar is [`QUALITY.md`](../../QUALITY.md).
