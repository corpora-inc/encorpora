# The public arcade

The arcade's games and the avatar maker on the web, for anyone, with no account. `PUBLIC_ARCADE` in `src/public-arcade/switch.ts` turns it on or off ([below](#turning-it-on)). Off, no page is built, nothing links to one, the sitemap has none and the server answers none of its requests.

Code: `src/public-arcade/` (pages, words, the free amount, the server's two routes), `src/web/arcade-entry.ts` (the pages' script), `src/web/arcade-player.tsx` and `src/web/features/public-arcade/` (the player). Migrations `0194-public-arcade.sql` and `0199-public-arcade-asks.sql`. Tests: `tests/public-arcade.test.ts`, `tests/public-arcade.integration.ts`, `src/web/features/public-arcade/__tests__/`, `npm run test:public-arcade-ui`.

## Addresses

| Page | Address |
|---|---|
| The shelf | `/games` |
| A game | `/games/<id>` |
| The avatar maker | `/games/avatar-maker` |

One prefix, so a school that allows AMP and no games can block it. Each is a document that reads without JavaScript, with its own title, description, picture and structured data ([seo](seo.md)).

A game is on the web when its `game.json` says `"public": true` ([the kit](../../arcade/kit/README.md#games-on-the-web)). The kit's sample never is. After changing a game's title, words, picture or that field, run `npm run public` in `arcade/kit`; its test fails until the record here is current.

## One build, two hosts

A signed-out visitor plays the file a child's arcade plays (`/api/arcade/<id>/<hash>/index.html`), in the same frame, under the same policy, with the kit's own session and AMP's own bar. Only the host differs (`GamePlayer.tsx` beside `features/games/GameScreen.tsx`): no bank, so no prices, awards or problems; saves in the browser; time from the day's free play. The avatar maker is the studio's stage and shelf (`features/avatar/StudioParts.tsx`) with every piece there to try. A landscape game is turned on an upright phone as [the arcade](rewards.md#games) turns it: the bar and the game, and nothing that speaks to the grown-up ([the asks](#the-ladder)).

## The ladder

1. **Play, signed out.** 10 minutes a day, then play stops until tomorrow.
2. **An account.** The asks below lead to it, and to the other ways to have AMP.
3. **Right answers earn play.** The account's family and its own practice start with rewards on, as every account's do ([where rewards start](rewards.md#whose-controls-and-where-rewards-start)); nothing is stored for coming from here. (Until [starts are turned on](rewards.md#turning-starts-on), it is these accounts alone, and their "on" is stored.) From there it is [the time bank](rewards.md). They change it or turn it off in Settings.
4. **Free practice runs out**: the paths to buy or to join the study, as for any account.

What asks, and when, by seconds of play in the day, is one table: `src/public-arcade/schedule.ts`. `SCHEDULE` is the row in use; changing it is the whole change.

| When | What | `eachMinute` (in use) | `quiet` |
|---|---|---|---|
| During play | The game's bar has a line to the grown-up, with one link. Play goes on. | a new line every 60 seconds: account, plans, funds, study | one line that stays: "right answers in math earn more play" |
| `pauseAtSeconds` | One ask pauses play, after the round that is being played. "Keep playing" is its main button. | 300 | 300 |
| `stopAtSeconds` | Play stops, whatever is open. The last screen: "Great playing! That's all for today.", an account, plans, ESA funds, the study, sign in, and "Done". | 600 | 600 |

**The bar's lines** (`src/public-arcade/asks.ts`) are by where they lead: a free account, plans and prices, ESA and school-choice funds, the research study. Each has two or three wordings that take turns, starting one further along each calendar day. The line about earning play is said only where an account earns it; the quiet schedule says what AMP does instead. A line is in AMP's bar, never in the game's frame: under the time left on a phone, beside it on a wider or turned screen. Its box is there from the first frame, so a new line moves nothing; it fades in once and stays until the next. Its link opens a new tab, so the round is paused and kept, not lost. The avatar maker spends no free play, so it has no such line; its ask is at "Keep it".

**The stop** is the one a child's arcade makes when time runs out. A round that is open gets `lastRoundSeconds` (20) to end, the bar says "Last round", and then the kit's `time-up` ends play; the game ends its round and saves. A long round is cut off. The last screen covers the game 2.5 seconds later. For the rest of the day no game loads: Play opens the last screen.

An ask speaks to the grown-up, and always leaves a way on without an account. It leads to upright pages, so it reads the way the device is held: it is over the whole player, the bar too, and beside the screen that a landscape game's page turns on an upright phone, never inside it (`Ask.tsx`, `.over` in `PublicArcade.module.css`). On an upright phone it is an upright dialog over the turned game; held sideways, a wide one. While it is up, the bar and the game under it are out of reach (`inert`). It is the house's dialog (`ui/house.ts`, [the shared parts](../../ui/README.md)), opened in the player: the focus starts on the way on, Tab stays in it, a touch outside it does nothing, and Escape is the way on. `npm run test:public-arcade-ui` measures this on every landscape game, and on an upright one presented as landscape (`--only upright` for that part alone). A browser already signed in to AMP gets no line and no pause, and its last ask leads to practice. A student's device is offered no way in, and no link to plans: there an adult has said, in AMP, whether games open.

Only play counts: loading (and [starting again](rewards.md#games) while a release rolls out), a pause, an ask and 2 minutes with no touch do not. It is kept in the browser, so clearing the browser starts it again. That is accepted: a lock would need an identifier, which these pages may not keep ([below](#what-the-law-requires)).

**Where the links go**: sign-up and sign-in (AMP's own), `corpora.inc/plans`, `corpora.inc/esa` (each state's program, and whether it pays for AMP) and `/research/pilot`. All but the first two are also links under "For grown-ups" on every arcade page (`WAYS`, `src/public-arcade/pages.tsx`), and the player reads their addresses from there, since no script here may name another site. Each carries `#from-games` ([clean arrival](#what-the-law-requires)). The pages do not say "no ads": the bar's lines sell AMP. They say no other company's ads.

**What moves into an account.** Best scores, levels and the avatar stay in the browser. For the rest of the day an ask here was taken, a game the learner has no save for starts from the browser's (`features/games/brought.ts`), and a studio where nothing is worn yet opens with the avatar tried on. Pieces are not given: what is not a starter is still earned.

## What the law requires

The pages are directed to children, so COPPA's rule applies to them whether or not anyone says their age (16 CFR 312.2, "Web site or online service directed to children"). A persistent identifier that can recognize a visitor over time is personal information (312.2), and collecting it needs a parent's verifiable consent first (312.5(a)), as does letting a third party collect it through the page (312.2, "Operator").

So these pages load nothing from another site, set no identifier and no cookie of ours, and have nothing to type into. One cookie comes with them in production: Google's load balancer in front of AMP adds `GCLB` to what the web tier answers. It holds a routing code, sends a browser's requests to the same server, lasts an hour and is used for nothing else. That use needs no consent, but the notice must name it and say what it is for (312.5(c)(7), 312.4(d)(3)). A link to another site is only a link: nothing is asked of that site until someone follows it. They are not screens of the app and do not use the library's script, since the app loads Google Analytics and the library posts events with a visitor id.

**Clean arrival.** An ask leads to a page for adults, and AMP's adult pages load Google Analytics and send events with a visitor id. "Collects" includes prompting a child to submit personal information and "passive tracking of a child online" (312.2), and collection needs a parent's consent first (312.5(a)). Whoever was playing may be the one who follows the link. So every link out of the arcade, the asks and the page's own, ends in `#from-games`: one word, the same for everyone, which a browser never sends to a server. The page it opens keeps the word for that tab (`src/web/lib/clean-arrival.ts`), and while it does nothing measures: no Google tag, no event, no visitor id or cookie, and a sign-up records no ad label or analytics field, only what it was for (`pitch-arcade`). It uses the switches for a student's device and for Global Privacy Control. The sign-up says so to the server (`fromGames`), which then reads no ad-click cookie and keeps no campaign, so the account is tied to no earlier click. It ends when someone signs in or makes an account in that tab; a parent already signed in when the tab arrived does not end it. A link from such a tab to corpora.inc takes the word along. The sign-up an ask opens speaks to the grown-up. Four links leave AMP's origin: plans, the funds page, the privacy notice and the footer's Help. corpora.inc honors the word too: a page of its opened with it loads no analytics. One known gap: the word does not cross back. Whoever goes on from a corpora.inc page to AMP arrives there without it, and is measured as anyone is.

One thing is collected: the visitor's network address, in the site's request log, as for any page. Running and protecting the site with it needs no consent, but does need the online notice (312.5(c)(7)), linked where children land (312.4(d)) and saying what the address is for and that it is used for nothing else (312.4(d)(3)). Every arcade page links [Privacy & children's data](https://corpora.inc/legal/privacy/) under "For grown-ups".

Five things hold it there:

- The build stops if a page, script or stylesheet names another site (`scripts/lib/child-directed.ts`).
- `tests/public-arcade.test.ts` checks the pages, and that the check refuses an analytics tag, a pixel, a font, a frame and a field.
- nginx sends `/games` a second policy that allows AMP's own origin only (`docker/nginx.conf`), so a browser would refuse a tag that got past both.
- `npm run test:public-arcade-ui` plays every game and the whole ladder and fails if any request leaves the site or a cookie is set.
- The same script opens AMP's pages behind the asks and the page's links, at AMP's production address, and fails on any request to another site, any event sent, any visitor id and any cookie. It opens one without the word too, and fails if that is not measured, so the check is known to see.

An account, and anything about a child, comes after: the adult's sign-up and [consent](parent-consent.md), unchanged.

## What is counted

Totals by day and page in `amp_public_arcade_counts`: opened, started, an ask shown, an ask taken. An ask is counted by name (`ASKS`, `src/public-arcade/contracts.ts`): `halfway` (the one that pauses play), `limit`, `avatar`, `member`, each of the bar's lines by its own (`account-free`, `funds-esa`), and the last screen's other links, which are only ever taken (`limit-plans`, `limit-funds`, `limit-study`, `limit-sign-in`). So a line's taken over shown says how it does. New words get a new name and need no migration; the server refuses a name it does not know. The row has no column for who. They are times, not people. The site's funnel events were not used: they know a browser by an id it keeps. An account made from an ask is counted by its sign-up entry.

    npm run report:public-arcade -- --days 30

## Turning it on

1. The notice at [corpora.inc/legal/privacy](https://corpora.inc/legal/privacy/) names the `GCLB` cookie and says what is counted, and corpora.inc honors `#from-games`.
2. Look at the production headers (below).
3. Merge the switch.

The switch is `PUBLIC_ARCADE` in `src/public-arcade/switch.ts`. The web build and the server read the same line, so a change to it ships as any change to `amp/` does ([releases](deployment.md#releases)): merged, green on `main`, then deployed to stage and production by the next poll. Nothing is set by hand. `AMP_PUBLIC_ARCADE=on` (or `off`) says otherwise for one web build and one server: a preview, a test.

**Off again**: set it to `false` and merge. At that deploy the pages answer 404 and leave the sitemap, and the server answers none of their requests. The counts stay. Faster, with no new build: deploy an earlier commit by hand ([force or roll back](deployment.md#releases)), then merge the `false`, or the next green commit turns it on again.

**After a deploy**, check the web tier and the server; they are two images:

    curl -s https://amp.corpora.inc/version.json                              # the web's commit
    curl -sI https://amp.corpora.inc/games                                    # 200, two Content-Security-Policy lines; its cookie, below
    curl -s https://amp.corpora.inc/api/arcade/shelf                          # the games, each with its entry; "earns"
    curl -s https://amp.corpora.inc/sitemap.xml | grep -c /games              # one for each page

Then play one game in a browser past its first minute.

**The headers in production.** The local checks cannot see the load balancer, so look at what it adds, before the switch and after any change to it:

    curl -sI https://amp.corpora.inc/games | grep -i '^set-cookie'            # GCLB alone, expiring in an hour

Any other cookie, or a longer one, is wrong. The notice must name exactly what is there.

**Earned play** needs rewards offered to every family (`AMP_REWARDS=all` on the API) and both starts on (`REWARDS_START`, [rewards](rewards.md)). Without either, `earns` is false, the asks promise no earned play, and an account made from one is a plain free start, counted with the pitch's.

**The notice** at [corpora.inc/legal/privacy](https://corpora.inc/legal/privacy/) covers these pages, under "Free games without an account" ([above](#what-the-law-requires)). It says what is counted, what the pages load and which cookie comes with them: change it when any of these changes, and before the switch goes on.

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

## Load

A visit is the page, about 100 KB of player (gzip; 14 KB of it the dialog an ask is, which keeps the focus), one game's page, script and styles (280 to 375 KB, 95 to 140 KB gzip) and a few counts. A game's files are read from disk once per server and kept in memory (`rememberedFiles`, `src/rewards/shelf.ts`), carry no credential, and are cached for good by a browser; no request in play touches the database. Counts take at most 2 connections at once and are dropped past that. The files are served by the API: before sending the arcade a crowd, put a CDN in front of `/api/arcade/`.
