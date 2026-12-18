# Rewards: points, the market and game time

Practice earns points. Points buy avatar items and game minutes in a market. The market opens only after enough practice, and one clock times the whole visit. The server owns every number. A client never sets a balance or a price.

Code: `src/rewards/`. Migration: `0188-rewards.sql`. Tests: `tests/rewards-policy.test.ts`, `tests/rewards-store.test.ts` and `tests/rewards.integration.ts`.

## The flag and the controls

Rewards are **off** for every class until its teacher turns them on. A family is a class (its family class), so a parent uses the same control. With rewards off, nothing changes for the learner. The answer response is the same, nothing is written, and `GET …/rewards` answers `{ "enabled": false }`.

A class's controls (`amp_reward_class_settings`):

| Setting | Values |
| --- | --- |
| `enabled` | on or off. One tap. |
| `marketOpens` | `always`, `after-practice` (after `practiceAnswers` answers in the learner's day) or `days` (`marketDays`, 0 is Sunday, in the learner's zone) |
| `dailyPlayMinutes` | the day's game-minute cap, or null for the policy's cap |

A learner in several classes is on only when at least one class open to rewards (below) turned them on, and none of their classes turned them off or left them off (`learnerRewardSettings`, `src/rewards/settings.ts`). A class whose adults never set the switch (no settings row) neither turns rewards on nor blocks them. A class rewards aren't open to counts as off: it cannot turn them on, and its market rule and cap don't apply, but an "off" its adults chose still holds. So whoever turned rewards on for a learner can always see the switch and turn it off. Every counted class's market rule must hold, and the smallest play cap applies.

**Where rewards are offered at all.** While the market and avatars are being built, `AMP_REWARDS` decides which classes have rewards (`src/rewards/availability.ts`). It is the kill switch: the adults' controls, earning (in the app and offline), visits, purchases and games all read the one value. Unset or `off`: none, and every screen is as before. `all`: every class and family. Otherwise a comma-separated list of class or org ids (a school, a district or a family's org opens every class under it). An invalid value stops the server. Where rewards aren't open, the class's `GET …/rewards` answers `{ "available": false }` and the other class routes answer 404, and the class's switch counts as off for its students (above). Withdrawing a class takes nothing away: its students' points, items and records stay, and can be earned and spent again when it returns.

**One child left off.** An adult can leave one student off rewards in their class. The list is the `rewardsLeftOff` key of the class's row in `amp_scope_settings`, beside the classroom settings, like the standings' `leftOff`. Left off in any of their classes, a learner has rewards off: nothing is earned and the market stays shut. Their points and items stay theirs.

**The adult's screens.** A teacher's class Settings and a family's Settings have a Rewards section (`src/web/features/rewards/`): one switch, then when the market opens, the day's game time and who is left off. Each choice saves at once. The report is at `/school/<org>/classes/<class>/rewards` and `/family/<family>/rewards`: per student, minutes practicing, in the market and in games, points earned and spent, and the market's share of the time. `npm run test:rewards-adult-ui` checks both in a browser.

## The policy

`src/rewards/policy.ts` holds every number in one validated, frozen, versioned object. It follows the pattern of `learning/frontier-policy.ts`. A changed number is a new version. Each ledger row records the version that paid it.

| Dial | `rewards-default-v1` | `rewards-none-v1` |
| --- | --- | --- |
| Correct answer, with or without a hint or lesson | 1 | 0 |
| Correct after a miss on the same skill (added) | 0 | 0 |
| Correct after the lesson or film (added) | 0 | 0 |
| Day's session (20 answers in the learner's day) | 0 | 0 |
| Active days (3 days in the learner's week) | 0 | 0 |
| Pace floor: answered within 2 s of serving or the last answer (to the server's record of the answer) | × 0 | × 0 |
| Accuracy floor: under 20% of the last 10 right | × 0 | × 0 |
| Market | on | off |
| Entry: points earned since the last visit began | 20 | n/a |
| Visit clock (shop, studio and games) | 10 min | n/a |
| Price multipliers (all, by rarity) | 1 | 1 |
| Game time | 1 point a minute | n/a |
| Daily game cap | 20 min | n/a |

Help is never penalized. Floors multiply an answer's points and round down. Under `none` the learner sees today's AMP even with the class flag on.

**Assignment.** A policy is assigned to a learner or a class in `amp_reward_policy_assignments`. The table is append-only and timestamped. The learner's latest assignment wins, then the latest among their classes, then the default. Assign with `npm run rewards:policy -- learner|class <id> <version>`. The interface is one function (`assignRewardPolicy`), so an experiment platform can replace it later.

## Tables

| Table | Holds |
| --- | --- |
| `amp_reward_ledger` | append-only: learner, amount, reason, source id, policy version, time. Earned rows are positive and spent rows negative. One row per (learner, reason, source). A trigger refuses updates. Another refuses any insert that leaves a balance below zero. |
| `amp_reward_inventory` | items bought, with the purchase's ledger row |
| `amp_reward_equipped` | the item worn in each slot |
| `amp_market_visits` | each visit: started, ends, ended |
| `amp_game_sessions` | game minutes bought in a visit, the learner's day, started, ends, ended |
| `amp_reward_class_settings` | a class's controls |
| `amp_reward_policy_assignments` | policy by learner or class, over time |

The balance is the sum of the ledger. Points leave only by spending.

## Earning

The answer path (`recordAttempt`) credits in the attempt's transaction. Offline answers are credited when they sync (`OfflineRepository.reconcile`). Each credit sits behind a savepoint. If the reward step fails, it is logged and undone, and the answer still stands. Sources are the problem id (`offline:<id>` for offline problems), the learner's day, or their week. A retried answer cannot pay twice.

What an answer costs (`RewardStore.creditAnswer`):

- `AMP_REWARDS` unset or `off`: nothing. No query, no savepoint.
- Set, rewards off for the learner: one query reads their classes' controls, inside one savepoint, and nothing is written. One store serves a request (the transaction's, and one per offline sync), so later answers in the same request skip the step whole.
- On: the savepoint, the controls and policy once, the floors, the ledger rows and the balance.

Not earning: skips, paper results entered from a workbook, and help with no answer. Offline answers carry no server timing, so the floors do not apply to them.

## Spending and gates

- **Visit.** The market opens when the policy has a market, every class's rule allows it now, and the learner has earned the threshold since the last visit began. The server sets `endsAt`. An expired visit closes on the next request. Purchases, equipping and games need an open visit.
- **Purchase.** The server checks the item, a visit, ownership, price and balance. Ledger and inventory rows are written in one transaction under the learner's row lock. The request id makes a retry return the same purchase. Starter items (base price 0) belong to everyone.
- **Game time.** Bought in whole minutes inside a visit, never more than the visit has left, within the day's cap. One game runs at a time. It is paid up front and timed by the server. Ending early refunds nothing.

## Items

`src/rewards/catalog.ts` is the contract the server and the client share: `id`, `slot` (twelve, skin to aura), `rarity`, `basePrice`, a display `name`, and a style-free art description (`shape`, colours, `trim`, `glow`). Items that differ only in colour share a `group`. Every skin tone, every hair style in every natural colour, a headscarf, glasses, the basic clothes and a place are free starters; about thirty items are priced. `validateCatalog` checks the list when the module loads, so an invalid catalog never starts. Which item is worn where, and the defaults for an empty slot, are `src/rewards/outfit.ts`. How items look and the studio are [the avatar doc](avatar.md). Games are the arcade's shelf (`src/games/shelf.ts`, below). Price is `round(basePrice × rarity multiplier × all)`, at least 1 unless the base price is 0.

## Practice

With rewards on for a learner, `GET …/practice-state` adds `rewards: true`; off, the answer is what it always was, and practice loads no rewards code. The router reads practice-state before practice's first paint (`features/practice/look-first.ts`), so for a learner with rewards on it also brings the badge's code and their rewards state (`features/market/practice-ahead.ts`): the badge is in the bar from the first frame and nothing makes room for it later.

**The badge** (`features/market/PracticePoints.tsx`, through the seam `features/practice/RewardsSeam.tsx`) sits at the end of practice's bar: the learner's avatar, small and flat (no WebGL on practice), in a ring that fills with the points earned since the last visit, and their balance. One box for every state and balance. Every number is the server's: a graded answer carries `reward` (what it paid, even 0) and the state is read again after it. A rise rolls the number and lifts a "+N" over the page, in transform and opacity only, and not at all under reduced motion. The answer sheet's points pill shows the same count (`+earned · balance`). Colorful's own points chip steps aside while the badge shows, so a child sees one count of points.

What the badge offers is the server's gate, read as it is (`features/market/entrance.ts`, tested in `tests/rewards-entrance.test.ts`):

| Server state | Badge |
| --- | --- |
| `enabled: false` (class off, never set, not offered, student left off, a policy without points) | nothing |
| policy without a market (`market-off`) | the balance, no ring |
| below the threshold, or the class's rule shuts the market now (`market-locked`, `market-closed`) | the ring and the balance; a picture, not a button |
| `market.open`, no visit | "Open the market": starts a visit and lands on the hub |
| a visit open (another tab, a refresh, Back) | "Back to the market": the hub, never a second start |

Whether the badge shows is settled as each problem arrives: rewards turned on or off under an open problem change the bar with the next one.

## A visit

The hub is `/learners/<learner>/market` (`features/market/MarketScreen.tsx`): the learner's avatar large, and two doors, Studio and Arcade, each one tap. Its body (`MarketFloor`) is the seam the 3D market replaces; it must keep the two doors as links to the same addresses. The hub, the studio and the arcade share one status line (`features/market/VisitStatus.tsx`), in the same box on each: the visit's clock, shown once, and "Back to practice", which ends the visit (`POST …/visit/end`) and returns to the practice address the visit was opened from. Studio and arcade lead back to the hub ("Market"). Each screen hands the next where practice was (history state `PRACTICE_FROM`, `features/market/paths.ts`), so a refresh keeps it. When the clock runs out on any of them, "Time's up" returns there too. Practice held to a skill serves the same open problem on the way back: opening a skill practice is already held to saves nothing (`practice-settings.ts` `hold`), so the problem's revision still matches.

`npm run test:practice-loop-ui` walks it in a browser.

## Games

The arcade (`/learners/<id>/arcade`) lists the games a visit buys time for. A game in play has its own address (`/learners/<id>/arcade/<game>`); a refresh restores it while its time runs. With rewards off, both addresses are not found and nothing links to them. The screens and the games are lazy chunks, so practice loads none of it. Both addresses are one route (`/learners/$learnerId/arcade/{-$gameId}`), and the router names only `features/games/loaders.ts`, which loads the screens: the app's entry carries the route and no screen's code. The same holds for the reports (`features/rewards/report-route.ts`). Settings → Rewards' code loads with Settings only where the class's read says rewards are open (`features/rewards/sections-slot.ts`), and the refusals' messages travel with the arcade's requests (`features/games/api.ts`), not in every screen's first code.

**The shelf.** Three Dynawalla games: Math Ninja (swipe the fruit that finishes the sum), Colossus (tap the floors that make the keystone's number) and The True Draw (keep true sums, throw false ones). Each is short, runs on touch or a mouse, plays without reading, pauses on request and has no runtime dependencies (24 to 40 KB gzipped). The three.js games are too heavy for low-end Chromebooks. Idle games keep saved state and run long. Games that ignore pause cannot stop cleanly at time's up.

**Staging.** `npm run games:build` (needs `dynawalla/games/<game>/node_modules`) builds each pack with the game's own Vite and copies it into `public/games/<hash>/<packId>/`, with its manifest. It bundles the player into `public/games/player/<hash>/` and writes `src/games/staged.json`. The output is committed because the Docker build sees only `amp/`. Paths carry content hashes, so `/games/` is served immutable. `staged.json` also records the SHA-256 of every source file each build read (`sources`: the player, the contract, the Dynawalla code they bundle, each game's files and build configuration). `tests/games-staged.test.ts` checks every staged byte against the manifest and every recorded source against the repository, and fails, naming the files, when a source changed after staging: run `npm run games:build` and commit. `games:build -- --check` rebuilds and compares.

**Frames.** The page frames the player with `sandbox="allow-scripts"`. The player runs on an opaque origin, with no cookies, no storage and no reach into AMP. It mounts the pack one frame deeper, using Dynawalla's own pack host (`mountPack`) and item service. Games keep a best score in memory only. `/games/` has its own CSP (`src/games/headers.ts`, mirrored in `docker/games-security-headers.conf`): scripts from the site only, no forms, no base. It ends with `sandbox allow-scripts`, so a game page opened directly, outside AMP's frame, still runs on an opaque origin, never on AMP's. It sends `Access-Control-Allow-Origin: *`, because opaque frames load modules with CORS.

**Contract** (`src/games/contract.ts`, `amp-games/1`). AMP → player: `start`, `pause`, `resume`, `time-up`, `exit`. Player → AMP: `ready`, `started`, `ended`, `failed`. AMP accepts only its own frame's window on origin `"null"`. The player accepts only its parent on AMP's origin. Nothing carries the learner, the balance or the time.

**Time.** The server sells and meters minutes. The page counts down from the server's `remainingSeconds`, from when the reply arrived. It can only run late, never early. It reads again every 15 s and on focus. At zero the game pauses under an in-app "Time's up" note. The learner returns to practice (the address the arcade was opened from), or to the arcade while the visit has a minute left. Closing a game returns to the arcade, and its minutes keep running.

## Endpoints

Learner routes go to the learner's own session or the adult whose learner it is, with consent (`parent` in `server/app.ts`). A family's second parent reads them as the account holder does (the three `GET`s are in `SECOND_PARENT_READS`, beside progress), and is refused (403) every `POST`: spending, like answering, is the child's own. Each runs in the learner's locked transaction. No route takes an amount.

| Method and path (`/api/v1/learners/:learnerId/rewards…`) | Does |
| --- | --- |
| `GET` | `enabled`, policy summary, balance, earned since the visit, threshold, market gate (`open`, `reason`), visit, game, play minutes and cap, inventory, equipped |
| `GET /catalog` | items with prices under this learner's policy, and games |
| `GET /visit` | the visit and game, with `remainingSeconds` by the server's clock |
| `POST /visit` | start a visit; returns the open one if there is one |
| `POST /visit/end` | end the visit and any game |
| `POST /purchases` `{requestId, itemId}` | buy |
| `POST /equipped` `{slot, itemId \| null}` | wear or remove |
| `POST /games` `{requestId, gameId, minutes}` | buy and start game time |
| `POST /games/end` | end the game |

Refusals are `409` with a code the client can act on: `rewards-off`, `market-off`, `market-closed`, `market-locked`, `visit-needed`, `not-enough-points`, `already-owned`, `not-owned`, `game-running`, `visit-too-short`, `daily-cap` and `request-reused`. With rewards on, an answer's response carries `reward: {earned, balance, earnedSinceVisit, entryThreshold}`.

Class routes go through the school route table (`defineSchoolRoute`, `can`). A teacher reaches only their own classes, a parent only their family's class (a second parent too, as its co-teacher: the same controls and report), and a student never.

| Method and path (`/api/v1/school/classes/:class/rewards…`) | Action | Does |
| --- | --- | --- |
| `GET` | `settings.read` | `available`; where open, the class's controls, `canEdit` and its students with `leftOff` |
| `POST` | `settings.write` | change what the body names |
| `POST /students/:student` | `settings.write` | `{leftOff}`: leave one student off rewards, or bring them back |
| `GET /students?from&to` | `grades.read` | per student, by name: points earned and spent, balance, market and game minutes, practice minutes and the market's share of the time |

## Privacy

Reward rows are learning data. No new personal data is collected. The family export (NDJSON) adds `reward-ledger`, `reward-item`, `reward-equipped`, `market-visit`, `game-session` and `reward-policy`. The school export adds `reward_ledger.csv`, `market_visits.csv` and `game_sessions.csv`. Learning-data deletion removes all of them, including for a learner kept as a billing tombstone. A learner's deletion removes them by cascade. `ACCOUNT_TABLES` classifies each table.
