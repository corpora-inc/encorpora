# The public arcade

The arcade's games and the avatar maker on the web, for anyone, with no account. **Off by default.** Off, no page is built, nothing links to one, the sitemap has none and the server answers none of its requests.

Code: `src/public-arcade/` (pages, words, the free amount, the server's two routes), `src/web/arcade-entry.ts` (the pages' script), `src/web/arcade-player.tsx` and `src/web/features/public-arcade/` (the player). Migration `0194-public-arcade.sql`. Tests: `tests/public-arcade.test.ts`, `tests/public-arcade.integration.ts`, `src/web/features/public-arcade/__tests__/`, `npm run test:public-arcade-ui`.

## Addresses

| Page | Address |
|---|---|
| The shelf | `/games` |
| A game | `/games/<id>` |
| The avatar maker | `/games/avatar-maker` |

One prefix, so a school that allows AMP and no games can block it. Each is a document that reads without JavaScript, with its own title, description, picture and structured data ([seo](seo.md)).

A game is on the web when its `game.json` says `"public": true` ([the kit](../../arcade/kit/README.md#games-on-the-web)). The kit's sample never is. After changing a game's title, words, picture or that field, run `npm run public` in `arcade/kit`; its test fails until the record here is current.

## One build, two hosts

A signed-out visitor plays the file a child's arcade plays (`/api/arcade/<id>/<hash>/index.html`), in the same frame, under the same policy, with the kit's own session and AMP's own bar. Only the host differs (`GamePlayer.tsx` beside `features/games/GameScreen.tsx`): no bank, so no prices, awards or problems; saves in the browser; time from the day's free play. The avatar maker is the studio's stage and shelf (`features/avatar/StudioParts.tsx`) with every piece there to try. A landscape game is turned on an upright phone as [the arcade](rewards.md#games) turns it.

## The ladder

1. **Play, signed out.** 10 minutes a day.
2. **An account.** Once half is used, one ask after the round that is ending: "Keep playing" is its main button. When the free play runs out, the open round finishes; then "That's today's free play", with the way to an account and "Done". Free play is back the next day.
3. **Right answers earn play.** The account's family starts with rewards on, because its sign-up said so (`family/family-class.ts`, for a sign-up whose entry is `pitch-arcade`). From there it is [the time bank](rewards.md). A parent changes it or turns it off in Settings.
4. **Free practice runs out**: the paths to buy or to join the study, as for any account.

An ask is never inside a round. It speaks to the grown-up, and always leaves a way on without an account. A browser already signed in to AMP gets no halfway ask, and its last one leads to practice. A student's device is offered no way in: there an adult has said, in AMP, whether games open.

**The free amount** is `FREE_PLAY_SECONDS` (`src/public-arcade/free-play.ts`), 600. The longest game's round is 8 minutes, so every visitor finishes a round before being asked; a test holds it above every public game's round. Only play counts: loading, a pause, an ask and 2 minutes with no touch do not. It is kept in the browser, so clearing the browser starts it again. That is accepted: a lock would need an identifier, which these pages may not keep ([below](#what-the-law-requires)).

**What moves into an account.** Best scores, levels and the avatar stay in the browser. For the rest of the day an ask here was taken, a game the learner has no save for starts from the browser's (`features/games/brought.ts`), and a studio where nothing is worn yet opens with the avatar tried on. Pieces are not given: what is not a starter is still earned.

## What the law requires

The pages are directed to children, so COPPA's rule applies to them whether or not anyone says their age (16 CFR 312.2, "Web site or online service directed to children"). A persistent identifier that can recognize a visitor over time is personal information (312.2), and collecting it needs a parent's verifiable consent first (312.5(a)), as does letting a third party collect it through the page (312.2, "Operator").

So these pages load nothing from another site, set no identifier and no cookie, and have nothing to type into. They are not screens of the app and do not use the library's script, since the app loads Google Analytics and the library posts events with a visitor id.

One thing is collected: the visitor's network address, in the site's request log, as for any page. Running and protecting the site with it needs no consent, but does need the online notice (312.5(c)(7)), linked where children land (312.4(d)) and saying what the address is for and that it is used for nothing else (312.4(d)(3)). Every arcade page links [Privacy & children's data](https://corpora.inc/legal/privacy/) under "For grown-ups".

Four things hold it there:

- The build stops if a page, script or stylesheet names another site (`scripts/lib/child-directed.ts`).
- `tests/public-arcade.test.ts` checks the pages, and that the check refuses an analytics tag, a pixel, a font, a frame and a field.
- nginx sends `/games` a second policy that allows AMP's own origin only (`docker/nginx.conf`), so a browser would refuse a tag that got past both.
- `npm run test:public-arcade-ui` plays every game and the whole ladder and fails if any request leaves the site or a cookie is set.

An account, and anything about a child, comes after: the adult's sign-up and [consent](parent-consent.md), unchanged.

## What is counted

Totals by day and page in `amp_public_arcade_counts`: opened, started, an ask shown (`halfway`, `limit`, `avatar`, `member`), an ask taken. The row has no column for who. They are times, not people. The site's funnel events were not used: they know a browser by an id it keeps. An account made from an ask is counted by its sign-up entry.

    npm run report:public-arcade -- --days 30

## Turning it on

1. Done: the notice at [corpora.inc/legal/privacy](https://corpora.inc/legal/privacy/) covers these pages, under "Free games without an account" ([above](#what-the-law-requires)).
2. Offer rewards to every family: `AMP_REWARDS=all` on the API ([rewards](rewards.md)). Until then the asks promise no earned play, and an account made from one is a plain free start, counted with the pitch's.
3. Set `PUBLIC_ARCADE` to `true` in `src/public-arcade/switch.ts` and deploy. The web build and the server read the same line.

To try it without that: `AMP_PUBLIC_ARCADE=on` (or `off`) for one web build and one server.

### Trying every game

    npm run preview:arcade -- start      # then http://localhost:4500/games
    npm run preview:arcade -- refresh    # after a commit
    npm run preview:arcade -- restart | stop | status

This is for QA: the arcade alone, on this machine and its Tailscale address, with every game a shelf may carry, whether or not its `game.json` says `"public": true`. `scripts/arcade-preview.sh` copies the last commit, changes the copy (`scripts/lib/arcade-preview-copy.ts`) and builds that, with the pages, headers, player and game files production uses. A refresh rebuilds only the games that changed; uncommitted work is not in it, and a game that does not build keeps its last good build. Logs are in `~/.local/state/corpora/arcade-aplus/preview/`. Where its `preview.env` names a queue to build under, `AMP_ARCADE_PREVIEW_UNDER= npm run preview:arcade -- refresh` builds at once.

Two words change the copy. Nothing a release builds or runs reads them:

- `AMP_PUBLIC_ARCADE_SHELF`: `all` (the default here), or `public` for what production would list.
- `AMP_PUBLIC_ARCADE_FREE_SECONDS`: free play a day, 14400 by default so a session is not cut off. `40` shows the asks soon; `real` is production's. The pages go on saying the real amount.

The same server has the music's listening room (`arcade/parts/music`) at `/music/`, built with each refresh.

It has no database and no app: counts are dropped, and a link to the rest of AMP opens a page that says so.

Off again is the same line: the pages answer 404 and leave the sitemap at the next deploy. The counts stay.

## Load

A visit is the page, about 90 KB of player (gzip), one game's 3 to 5 files (110 to 195 KB before compression) and a few counts. A game's files are read from disk once per server and kept in memory (`rememberedFiles`, `src/rewards/shelf.ts`), carry no credential, and are cached for good by a browser; no request in play touches the database. Counts take at most 2 connections at once and are dropped past that. The files are served by the API: before sending the arcade a crowd, put a CDN in front of `/api/arcade/`.
