# The public arcade

The arcade's games and the avatar maker on the web, for anyone, with no account. `PUBLIC_ARCADE` in `src/public-arcade/switch.ts` turns it on or off ([below](#on-and-off)). Off, no page is built, nothing links to one, the sitemap has none and the server answers none of its requests.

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

A signed-out visitor plays the file a child's arcade plays (`/api/arcade/<id>/<hash>/index.html`), in the same frame, under the same policy, with the kit's own session and AMP's own bar. Only the host differs (`GamePlayer.tsx` beside `features/games/GameScreen.tsx`): no bank, so no prices, awards or problems; saves in the browser; time from the day's free play. The avatar maker is the studio's stage and shelf (`features/avatar/StudioParts.tsx`) with every piece there to try. A landscape game is turned on an upright phone as [the arcade](rewards.md#games) turns it.

## The ladder

1. **Play, signed out.** 10 minutes a day, then play stops until tomorrow.
2. **An account.** The asks below lead to it, and to the other ways to have AMP.
3. **Right answers earn play.** The account's family starts with rewards on, because its sign-up said so (`family/family-class.ts`, for a sign-up whose entry is `pitch-arcade`). From there it is [the time bank](rewards.md). A parent changes it or turns it off in Settings.
4. **Free practice runs out**: the paths to buy or to join the study, as for any account.

What asks, and when, by seconds of play in the day, is one table: `src/public-arcade/schedule.ts`. `SCHEDULE` is the row in use; changing it is the whole change.

| When | What | `eachMinute` (in use) | `quiet` |
|---|---|---|---|
| During play | The game's bar has a line to the grown-up, with one link. Play goes on. | a new line every 60 seconds: account, plans, funds, study | one line that stays: "right answers in math earn more play" |
| `pauseAtSeconds` | One ask pauses play, after the round that is being played. "Keep playing" is its main button. | 300 | 300 |
| `stopAtSeconds` | Play stops, whatever is open. The last screen: "Great playing! That's all for today.", an account, plans, ESA funds, the study, sign in, and "Done". | 600 | 600 |

**The bar's lines** (`src/public-arcade/asks.ts`) are by where they lead: a free account, plans and prices, ESA and school-choice funds, the research study. Each has two or three wordings that take turns, starting one further along each calendar day. The line about earning play is said only where an account earns it; the quiet schedule says what AMP does instead. A line is in AMP's bar, never in the game's frame: under the time left on a phone, beside it on a wider or turned screen. Its box is there from the first frame, so a new line moves nothing; it fades in once and stays until the next. Its link opens a new tab, so the round is paused and kept, not lost. The avatar maker spends no free play, so it has no such line; its ask is at "Keep it".

**The stop** is the one a child's arcade makes when time runs out. A round that is open gets `lastRoundSeconds` (20) to end, the bar says "Last round", and then the kit's `time-up` ends play; the game ends its round and saves. A long round is cut off. The last screen covers the game 2.5 seconds later. For the rest of the day no game loads: Play opens the last screen.

An ask speaks to the grown-up, and always leaves a way on without an account. A browser already signed in to AMP gets no line and no pause, and its last ask leads to practice. A student's device is offered no way in, and no link to plans: there an adult has said, in AMP, whether games open.

Only play counts: loading, a pause, an ask and 2 minutes with no touch do not. It is kept in the browser, so clearing the browser starts it again. That is accepted: a lock would need an identifier, which these pages may not keep ([below](#what-the-law-requires)).

**Where the links go**: sign-up and sign-in (AMP's own), `corpora.inc/plans`, `corpora.inc/esa` (each state's program, and whether it pays for AMP) and `/research/pilot`. All but the first two are also links under "For grown-ups" on every arcade page (`WAYS`, `src/public-arcade/pages.tsx`), and the player reads their addresses from there, since no script here may name another site. The pages do not say "no ads": the bar's lines sell AMP. They say no other company's ads.

**What moves into an account.** Best scores, levels and the avatar stay in the browser. For the rest of the day an ask here was taken, a game the learner has no save for starts from the browser's (`features/games/brought.ts`), and a studio where nothing is worn yet opens with the avatar tried on. Pieces are not given: what is not a starter is still earned.

## What the law requires

The pages are directed to children, so COPPA's rule applies to them whether or not anyone says their age (16 CFR 312.2, "Web site or online service directed to children"). A persistent identifier that can recognize a visitor over time is personal information (312.2), and collecting it needs a parent's verifiable consent first (312.5(a)), as does letting a third party collect it through the page (312.2, "Operator").

So these pages load nothing from another site, set no identifier and no cookie, and have nothing to type into. A link to another site is only a link: nothing is asked of that site until someone follows it. They are not screens of the app and do not use the library's script, since the app loads Google Analytics and the library posts events with a visitor id.

One thing is collected: the visitor's network address, in the site's request log, as for any page. Running and protecting the site with it needs no consent, but does need the online notice (312.5(c)(7)), linked where children land (312.4(d)) and saying what the address is for and that it is used for nothing else (312.4(d)(3)). Every arcade page links [Privacy & children's data](https://corpora.inc/legal/privacy/) under "For grown-ups".

Four things hold it there:

- The build stops if a page, script or stylesheet names another site (`scripts/lib/child-directed.ts`).
- `tests/public-arcade.test.ts` checks the pages, and that the check refuses an analytics tag, a pixel, a font, a frame and a field.
- nginx sends `/games` a second policy that allows AMP's own origin only (`docker/nginx.conf`), so a browser would refuse a tag that got past both.
- `npm run test:public-arcade-ui` plays every game and the whole ladder and fails if any request leaves the site or a cookie is set.

An account, and anything about a child, comes after: the adult's sign-up and [consent](parent-consent.md), unchanged.

## What is counted

Totals by day and page in `amp_public_arcade_counts`: opened, started, an ask shown, an ask taken. An ask is counted by name (`ASKS`, `src/public-arcade/contracts.ts`): `halfway` (the one that pauses play), `limit`, `avatar`, `member`, each of the bar's lines by its own (`account-free`, `funds-esa`), and the last screen's other links, which are only ever taken (`limit-plans`, `limit-funds`, `limit-study`, `limit-sign-in`). So a line's taken over shown says how it does. New words get a new name and need no migration; the server refuses a name it does not know. The row has no column for who. They are times, not people. The site's funnel events were not used: they know a browser by an id it keeps. An account made from an ask is counted by its sign-up entry.

    npm run report:public-arcade -- --days 30

## On and off

The switch is `PUBLIC_ARCADE` in `src/public-arcade/switch.ts`. The web build and the server read the same line, so a change to it ships as any change to `amp/` does ([releases](deployment.md#releases)): merged, green on `main`, then deployed to stage and production by the next poll. Nothing is set by hand. `AMP_PUBLIC_ARCADE=on` (or `off`) says otherwise for one web build and one server: a preview, a test.

**Off again**: set it to `false` and merge. At that deploy the pages answer 404 and leave the sitemap, and the server answers none of their requests. The counts stay. Faster, with no new build: deploy an earlier commit by hand ([force or roll back](deployment.md#releases)), then merge the `false`, or the next green commit turns it on again.

**After a deploy**, check the web tier and the server; they are two images:

    curl -s https://amp.corpora.inc/version.json                              # the web's commit
    curl -sI https://amp.corpora.inc/games                                    # 200, two Content-Security-Policy lines; see the cookie, below
    curl -s https://amp.corpora.inc/api/arcade/shelf                          # the games, each with its entry; "earns"
    curl -s https://amp.corpora.inc/sitemap.xml | grep -c /games              # one for each page

Then play one game in a browser past its first minute.

**The load balancer's cookie.** The pages, nginx and the server set no cookie, and `test:public-arcade-ui` holds them to it. In production the load balancer in front of the web tier adds one of its own to what the web tier answers, `/games` included: `GCLB`, which names the server that answered and lasts an hour. No check here can see it. The notice says these pages set no cookies, so before the switch goes on either `/games` is served without it or the notice names it.

**Earned play** needs rewards offered to every family: `AMP_REWARDS=all` on the API ([rewards](rewards.md)). Until then `earns` is false, the asks promise no earned play, and an account made from one is a plain free start, counted with the pitch's.

**The notice** at [corpora.inc/legal/privacy](https://corpora.inc/legal/privacy/) covers these pages, under "Free games without an account" ([above](#what-the-law-requires)). It says what is counted and what the pages load: change it when either changes.

## Load

A visit is the page, about 90 KB of player (gzip), one game's 3 to 5 files (110 to 195 KB before compression) and a few counts. A game's files are read from disk once per server and kept in memory (`rememberedFiles`, `src/rewards/shelf.ts`), carry no credential, and are cached for good by a browser; no request in play touches the database. Counts take at most 2 connections at once and are dropped past that. The files are served by the API: before sending the arcade a crowd, put a CDN in front of `/api/arcade/`.
