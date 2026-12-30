# Wordfall

A game for Corpán. Words in the target language fall; tap the one that matches the meaning at the top before it lands. The fall speeds up as the round goes on.

## Two ways it runs

- **In Journey**, launched with an `ActivitySpec` (`wordfall:catch`). It plays one round per item in the spec, with no menus, reports each item as it resolves and reports one result at the end. If the learner swipes away, the host builds the result from the items already reported; the pack does not invent one.
- **Alone.** It draws phrases from the host and reports nothing.

With a one-language stack the prompt is the target word itself.

The contract is `corpan/docs/journey/specs/activity-contract.md`. `src/journey/mount.ts` handles the launch and `src/journey/session.ts` the reporting.

## Develop

```bash
npm install
npm run dev          # in a browser, with a mock host
npm test
npm run typecheck
npm run build
```
