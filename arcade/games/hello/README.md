# Star Catch

The sample arcade game, and the one every game is copied from. Stars fall; a
basket catches them. Thirty-second rounds; three misses end a round unless a
problem revives it.

It uses every part of the [kit](../../kit/README.md): settings and the safe
area, the avatar (the basket's colour), the clock and its warnings and grace,
rounds, problems (`revive`, `chest`), the wallet (a `magnet` to buy, a
`big-catch` award), a save (best score), an event (`round-over`), rooms
(other players' scores), `end` (Escape) and the pilot.

- `src/world.ts`: the rules, pure and tested.
- `src/pilot.ts`: the game playing itself, for the acceptance check
  (`settings.pilot`): a bot at the level of a middling child, tested to win
  some rounds and lose some.
- `src/game.ts`: the view, the input and every call to the kit.
- `src/main.ts`: connect, then start.

Commands: [`../README.md`](../README.md#commands).
