# Rewards: the time bank

Practice adds time to a bank. The bank opens a market: avatar items and games. Time in the market runs the bank down, at a rate that depends on where the learner is. The server keeps the bank and runs the meter. A page never sets a balance, a price or an amount of time.

Code: `src/rewards/`. Migrations: `0188-rewards.sql`, then `0189-reward-time-bank.sql`. Tests: `tests/rewards-policy.test.ts` (the registry, the policies, the gate, and the scan for unregistered numbers), `tests/rewards-meter.test.ts` (the meter's arithmetic), `tests/rewards-store.test.ts`, `tests/rewards-entrance.test.ts` (practice's badge) and `tests/rewards.integration.ts` (the whole loop on a database).

## One unit: the second

Every amount is whole seconds of banked time. A right answer adds 60 by default. Prices are seconds. The ledger, the sessions and the report count seconds. A learner sees the bank in a display unit (`display.unit`): points (one a second by default), minutes or coins. Rounding always goes the child's way: what a session spends is kept to the fraction and charged rounded down.

## Every number

Every number in the reward economy is a variable in one registry, `src/rewards/variables.ts`. Each has a type, a unit, a default, a range, who sets it (an adult, an experiment, or fixed by the product), a description and, for an adult's, plain words. The registry is validated and frozen when the module loads; a bad default stops the server. `tests/rewards-policy.test.ts` scans the economy's code (`store.ts`, `meter.ts`, `policy.ts`, `settings.ts`, `routes.ts`, `games.ts`) and fails on any number but 0 and 1 that is not named there.

`npm run rewards:variables` prints the table (`-- --json` for JSON). As printed:

| Variable | Default | Range | Unit | Set by | In effect | What it is |
| --- | --- | --- | --- | --- | --- | --- |
| `rewards.switch` | no | yes, no | yes or no | adult | yes | Rewards for a class or a family: off until one of its adults turns them on. |
| `rewards.offered` | yes | yes, no | yes or no | experiment | yes | Whether the policy gives rewards at all. No: practice is exactly as it is without rewards. |
| `earn.basis` | right-answers | right-answers, active-time | choice | adult | yes | What earns time: each right answer, or each minute of active practice. |
| `earn.secondsPerRightAnswer` | 60 | 10 to 1000 | seconds | adult | yes | Seconds a right answer adds to the bank. |
| `earn.secondsPerActiveMinute` | 60 | 10 to 1000 | seconds per minute | adult | yes | Seconds a minute of active practice adds to the bank, when that is what earns. |
| `earn.retryBonusSeconds` | 0 | 0 to 600 | seconds | experiment | yes | Seconds added for a right answer whose previous answer on the same skill was a miss. |
| `earn.difficultyWeight` | 0 | 0 to 2 | times | experiment | not yet | How much more a harder problem earns, relative to the learner's level. Not yet in effect: the answer path has no sound measure. |
| `bank.entrySeconds` | 600 | 0 to 3600 | seconds | adult | yes | Seconds the bank must hold before the market opens. |
| `bank.maxSeconds` | none (no limit) | 600 to 360000, or none | seconds | experiment | yes | The most the bank can hold; earning past it adds nothing. None: no limit. |
| `limit.dailySeconds` | none (no daily limit) | 60 to 14400, or none | seconds | adult | yes | The most seconds a learner may spend in their day, across visits. None: no daily limit. |
| `burn.hub` | 0.25 | 0 to 4 | bank seconds per second | experiment | yes | How fast the bank runs down in the market's hub. |
| `burn.studio` | 0.25 | 0 to 4 | bank seconds per second | experiment | yes | How fast the bank runs down in the avatar studio. |
| `burn.funGame` | 1 | 0 to 4 | bank seconds per second | experiment | yes | How fast the bank runs down in a just-for-fun game. |
| `burn.mathGame` | 0.5 | 0 to 4 | bank seconds per second | experiment | yes | How fast the bank runs down in a math game. |
| `price.multiplier` | 1 | 0.1 to 10 | times | experiment | yes | Every item's price is its catalog price in seconds times this, rounded. |
| `display.unit` | points | points, minutes, coins | choice | experiment | yes | How a learner sees their bank: points, minutes or coins. |
| `display.pointsPerSecond` | 1 | 0.01 to 100 | per second | experiment | yes | Points or coins shown for each second in the bank. |
| `games.problemsAllowed` | yes | yes, no | yes or no | adult | not yet | Whether a game may offer math problems. Not yet in effect: no game offers any. |
| `games.maxProblemsPerSession` | 10 | 0 to 100 | count | experiment | not yet | The most problems a game may offer in one visit. Not yet in effect. |
| `games.secondsPerRightAnswer` | none (the same as earn.secondsPerRightAnswer) | 10 to 1000, or none | seconds | experiment | not yet | Seconds a right answer inside a game adds. None: as in practice. Not yet in effect. |
| `games.dailyAwardSeconds` | 600 | 0 to 3600 | seconds | experiment | not yet | The most seconds a game's awards may add to a learner's bank in their day. The store caps awards by it; no game claims one yet. |
| `schedule.opens` | always | always, after-practice, days | choice | adult | yes | When the market may open: any time, after the day's practice, or on set days. Every class's rule must hold. |
| `schedule.practiceAnswers` | 20 | 1 to 500 | count | adult | yes | Answers in the learner's day before the market opens, when it opens after practice. |
| `schedule.days` | none | 0 (Sunday) to 6 | weekdays | adult | yes | The weekdays the market opens (0 is Sunday, the learner's own zone), when it opens on set days. |
| `session.checkInSeconds` | 15 | 5 to 60 | seconds | fixed | yes | How often an open market page checks in with what it is doing. |
| `session.lapseSeconds` | 45 | 20 to 300 | seconds | fixed | yes | No check-in for this long: nothing more is spent; the charge stops at the last check-in. |
| `session.resumeSeconds` | 120 | 45 to 900 | seconds | fixed | yes | A return within this long of the last check-in continues the same visit, with no entry minimum. |
| `round.graceSeconds` | 20 | 0 to 120 | seconds | fixed | yes | When time runs out in a game, seconds left for the round to end. Not charged. |
| `integrity.paceSeconds` | 2 | 0 to 60 | seconds | experiment | yes | An answer within this long of the problem (or the last answer) is a guess's pace. |
| `integrity.paceMultiplier` | 0 | 0 to 1 | times | experiment | yes | What a guess-paced right answer earns, times its usual pay. |
| `integrity.accuracyWindow` | 10 | 1 to 100 | count | experiment | yes | How many recent answers the accuracy floor reads. |
| `integrity.accuracyMinShare` | 0.2 | 0 to 1 | share | experiment | yes | Below this share right among the recent answers, the accuracy floor trips. |
| `integrity.accuracyMultiplier` | 0 | 0 to 1 | times | experiment | yes | What a right answer earns while the accuracy floor trips, times its usual pay. |

## Policies, adults and the values in effect

A policy (`src/rewards/policy.ts`) is a named, versioned, frozen set of values for the variables an experiment may set. A changed number is a new version.

| Policy | What it is for | Differs from the defaults |
| --- | --- | --- |
| `time-bank-v1` | The time bank at its starting values. The default. | none |
| `coins-v1` | No entry minimum; the hub and the studio cost nothing; the bank shows as coins. | `bank.entrySeconds` 0, `burn.hub` 0, `burn.studio` 0, `display.unit` coins |
| `none-v1` | No rewards: practice as it is without them. | `rewards.offered` false |

The value in effect for a learner is resolved in this order (`resolveRewardValues`): an adult's setting, then the policy, then the default. A policy never overrides an adult. When several adults set the same variable (a learner in two classes), the strictest holds: the least earned, the most needed before the market opens, the tightest daily limit, right answers over practice time. "No limit" is the loosest limit.

**Assignment.** A policy is assigned to a learner or a class in `amp_reward_policy_assignments`, append-only and timestamped. The learner's latest assignment wins, then the latest among their classes, then the default. Assign with `npm run rewards:policy -- learner|class <id> <version>`. A version this code doesn't know (after a rollback) is logged and read as the default. Changing a learner's policy keeps their bank.

**What wrote each row.** Every ledger row and every session names its terms (`amp_reward_terms`): the policy's version and every value in effect, keyed by their hash. Rows from before the time bank point at one legacy terms row.

## The flag and the controls

Rewards are **off** for every class until its teacher turns them on. A family is a class (its family class), so a parent uses the same control. With rewards off, nothing changes for the learner: the answer response is the same, practice-state is byte for byte the same, nothing is written, and `GET …/rewards` answers `{ "enabled": false }`.

A class's controls (`amp_reward_class_settings`): `enabled`, the schedule (`marketOpens`: `always`, `after-practice` after `practiceAnswers` answers in the learner's day, or `days` with `marketDays`, 0 is Sunday, in the learner's zone), and `dials`, the class's adult settings by variable id. A write names only what it changes; a dial write keeps the other dials.

A learner in several classes is on only when at least one class open to rewards turned them on, and none of their classes turned them off or left them off (`learnerRewardSettings`). A class whose adults never set the switch neither turns rewards on nor blocks them. Every counted class's schedule must hold, and every counted class's dials join the strictest-wins rule.

**Where rewards are offered at all.** `AMP_REWARDS` decides which classes have rewards (`src/rewards/availability.ts`): unset or `off`, none; `all`, every class and family; otherwise a comma-separated list of class or org ids. Where rewards aren't open, the class's `GET …/rewards` answers `{ "available": false }` and the other class routes 404. Withdrawing a class takes nothing away.

**One child left off.** An adult can leave one student off rewards in their class (`rewardsLeftOff` in `amp_scope_settings`). Left off in any of their classes, a learner has rewards off. Their bank and items stay theirs.

## For adults

A class's Settings and a family's Settings have a Rewards section (`src/web/features/rewards/RewardsControls.tsx`). Each row saves at once and says in plain words what it does, in the registry's own words:

- **Rewards**: one switch.
- **What earns time**: right answers or practice time, and how much: "One right answer earns 1 minute of play."
- **Needed before playing**: the entry minimum. "The market opens with 10 minutes saved."
- **Daily limit**: "At most 30 minutes of play a day", or none.
- **When the market opens**: any time, after the day's practice, or set days.
- **Leave off rewards**: who is left off.

Until an adult chooses, a dial shows the value the learners' policy gives (`dialDefaults`). The report (`/school/<org>/classes/<class>/rewards`, `/family/<family>/rewards`) shows, per student, minutes practicing beside minutes in the market and in games, time earned and spent, and the market's share. `npm run test:rewards-adult-ui` checks both in a browser.

## Earning

The answer path (`recordAttempt`) credits in the attempt's transaction; offline answers when they sync. Each credit sits behind a savepoint: if the reward step fails, it is logged and undone, and the answer stands. A retried answer cannot pay twice (one ledger row per learner, reason and source).

**Right answers** (the default basis): a right answer adds `earn.secondsPerRightAnswer`, with or without help: help is never penalized. The floors apply: a right answer within `integrity.paceSeconds` of the problem, or while the share right among the last answers is under `integrity.accuracyMinShare`, earns its pay times the floor's multiplier (0 by default). A right answer after a miss on the same skill adds `earn.retryBonusSeconds`.

**Practice time.** With `earn.basis` set to `active-time`, the bank grows by `earn.secondsPerActiveMinute` for each whole minute of active practice. Active time is the heartbeat's measure (`src/web/lib/student-activity.ts`, stored in `amp_active_days`): it counts only while the page is visible and the learner touched it within the last minute, and the server caps each beat by the wall time since the last one. Practice, lessons and an answer's feedback count; the map and the market do not. Each answer reads today's and yesterday's minutes and pays the new ones once (source `<day>#<minutes>`), right or wrong. A slow, careful child and a fast one earn the same per minute. Offline answers carry no heartbeat and earn no time on this basis.

**Difficulty.** `earn.difficultyWeight` is registered and not in effect. The only item difficulty on hand (`src/learning/item-calibration.ts`) is editorial and grade-based, not fit to learner data, and the answer path does not read it.

**The bank's cap.** With `bank.maxSeconds` set, earning past it adds nothing.

What an answer costs: `AMP_REWARDS` unset, nothing. Set, rewards off for the learner: one query reads their classes inside a savepoint, and nothing is written. On: the savepoint, the controls and policy once, the floors, the ledger row and the balance.

## The meter

The server runs the meter (`src/rewards/meter.ts` for the arithmetic, `RewardStore` for the rest). A learner has at most one open session, `amp_reward_sessions`, with its activity (`hub`, `studio`, `game:<id>`; the pattern leaves room for `film:<id>`), whether the learner is there (`active`), what it has charged, and when the page last checked in.

- **Opening.** The market opens when every class's schedule allows it now, the day's limit isn't used up, and the bank holds the entry minimum. The gate reads the bank, never what was earned since a last visit. One second short stays shut; exactly at it opens.
- **Check-ins.** Each market page checks in every `session.checkInSeconds` with its activity and whether the learner is there (the page visible, and for a game, the game ready). The charge is the time since the last check-in times the rate of where the learner was then. Idle, a hidden tab and a game still loading spend nothing.
- **Never too much.** A charge never takes the bank below zero and never covers more than the lapse window. The fraction is kept on the session; what the bank shows is the ledger less the session's charge rounded down.
- **A lost connection.** After `session.lapseSeconds` with no check-in, nothing more is spent: the charge stops at the last check-in. A return within `session.resumeSeconds` continues the same session, with no entry minimum. After that the session closes where the page was last seen.
- **Two devices, two tabs.** Each check-in runs under the learner's row lock. The wall clock is charged once, at the rate the session holds.
- **Out of time.** When the bank reaches zero, or the day's limit, the session ends where it ran out. In a game the round gets `round.graceSeconds` more, uncharged, then the session ends.
- **The day's limit** caps what is charged per learner day across sessions. A session across the learner's midnight is split there: the time before is the old day's, the time after the new day's, and it goes on.
- **Closing.** One ledger row (reason `market`, the session's id as its source) when a session closes: saved, lapsed, out of time, or split at midnight.
- **Spending.** A purchase needs an open session. It checks the bank less the open session's charge, under the learner's row lock, and writes the ledger and inventory rows together. The request id makes a retry return the same purchase. Starter items (price 0) belong to everyone.

## Items

`src/rewards/catalog.ts` is the contract the server and the client share: `id`, `slot`, `rarity`, `basePrice` in seconds, a display `name` and a style-free art description. Price is `max(1, round(basePrice × price.multiplier))`, 0 for a starter. How items look and the studio are [the avatar doc](avatar.md).

## What a child sees

With rewards on, `GET …/practice-state` adds `rewards: true`; off, the answer is what it always was, and practice loads no rewards code. The router reads practice-state before practice's first paint, so for a learner with rewards on it also brings the badge's code and their rewards state (`features/market/practice-ahead.ts`): the badge is in the bar from the first frame.

**The badge** (`features/market/PracticePoints.tsx`, through `features/practice/RewardsSeam.tsx`) sits at the end of practice's bar: the learner's avatar, small and flat, in a ring that fills toward the entry minimum, and the bank in its display unit. A right answer lifts a "+60" over it (transform and opacity only; none under reduced motion). Colorful's own points chip and the answer sheet's points pill step aside while the badge shows (`data-rewards-points` on the root, set only while the badge renders), so a child sees one count. Practice saves a session still open when it shows (Back from the market, a closed tab), so nothing more is spent.

| Server state | Badge |
| --- | --- |
| `enabled: false` | nothing |
| bank under the entry minimum (`market-locked`) | the ring filling; a picture, not a button |
| enough, but the schedule or the day's limit shuts the market now | the ring full; a picture |
| `market.open` | "Open the market": opens a session and lands on the hub |

**The market.** The hub is `/learners/<learner>/market`: the avatar and two doors, Studio and Arcade. The hub, the studio and the arcade share one status line (`features/market/session.tsx`), in the same box on each: the time left here (the bank over this place's rate, counted on the device between check-ins), and "Save my time", always on screen, with what it does: "Save 420 points and go back to math". It ends the session at once and returns to the practice address the market was opened from, the same problem on screen. When time runs out, "Time's up" says so kindly and returns there too. A refresh soon after says it again, until practice adds time. Rewards turned off while a market screen is open show "The market is closed. Practice is ready." with the way back.

**The arcade** lists the games the server meters (`src/rewards/games.ts`), each with its rate in words. No minutes are bought up front. Until a game is listed it says "New games are on their way." with the way back to the market. A game's screen (`/learners/<learner>/arcade/<game>`, `features/games/GameScreen.tsx`) is one bar (the time left, "Save my time", the way back to the arcade) over the stage a game kit mounts into. After a round, "Play again" and "Save my time" are the same size. An address for a game the server doesn't list is not found.

`npm run test:practice-loop-ui` walks the loop in a browser at 320, 390, 768 and 1280 px, in Colorful and in Calm light and dark.

## Endpoints

Learner routes go to the learner's own session or the adult whose learner it is (`parent` in `server/app.ts`). A family's second parent reads them as the account holder does (the two `GET`s are in `SECOND_PARENT_READS`), and is refused (403) every `POST`: spending is the child's own. Each runs in the learner's locked transaction. No route takes an amount.

| Method and path (`/api/v1/learners/:learnerId/rewards…`) | Does |
| --- | --- |
| `GET` | `enabled`, the policy, the bank (`balance`, seconds), `display`, `earn`, `entrySeconds`, the market gate (`open`, `reason`), the open `session`, how the last one `ended` (within the resume window; a bank that ran out stops counting once practice adds time), `today` (seconds spent, the limit), inventory, equipped |
| `GET /catalog` | items with prices in seconds, and the metered games with their rates |
| `POST /session` `{activity?}` | open the market (default `hub`), or go on with the open session |
| `POST /session/check-in` `{activity, active}` | where the learner is and whether they are there |
| `POST /session/end` | "Save my time" |
| `POST /purchases` `{requestId, itemId}` | buy |
| `POST /equipped` `{slot, itemId \| null}` | wear or remove |

A session reply is `{session, ended, balance}`. Refusals are `409` with a code the client acts on: `rewards-off`, `market-closed`, `market-locked`, `daily-limit`, `session-needed`, `not-enough-time`, `already-owned`, `not-owned` and `request-reused`; `404` `game-not-found` and `item-not-found`; `400` `activity-unknown`. With rewards on, an answer's response carries `reward: {earned, balance, entrySeconds}`.

A game's fixed-amount award (`RewardStore.creditGameAward`, for the game kit) needs an open session in that game, and is capped by `games.dailyAwardSeconds` across the learner's day.

Class routes go through the school route table. A teacher reaches only their own classes, a parent only their family's class, a student never.

| Method and path (`/api/v1/school/classes/:class/rewards…`) | Action | Does |
| --- | --- | --- |
| `GET` | `settings.read` | `available`; where open, the class's controls, `dialDefaults`, `canEdit` and its students with `leftOff` |
| `POST` | `settings.write` | change what the body names; `dials` merge |
| `POST /students/:student` | `settings.write` | `{leftOff}` |
| `GET /students?from&to` | `grades.read` | per student: seconds earned and spent, bank, market and game minutes, practice minutes and the market's share |

## Tables

| Table | Holds |
| --- | --- |
| `amp_reward_ledger` | append-only: learner, seconds, reason, source, policy version, terms. A trigger refuses updates; another refuses any insert that leaves the bank below zero. Spending reasons are negative, earning reasons positive. |
| `amp_reward_sessions` | each market session: activity, active, charged (with its fraction), active and game seconds, when it ran out and why, how it ended, its ledger row |
| `amp_reward_terms` | each set of values in effect, by hash: the policy's version and every value |
| `amp_reward_inventory` | items bought, with the purchase's ledger row |
| `amp_reward_equipped` | the item worn in each slot |
| `amp_reward_class_settings` | a class's controls and dials |
| `amp_reward_policy_assignments` | policy by learner or class, over time |
| `amp_market_visits`, `amp_game_sessions` | the visit model's rows, kept for their history; nothing writes them now |

Migration 0189 converts the 0188 ledger to seconds (each point was a minute), moves each class's daily game minutes to its `limit.dailySeconds` dial, and renames the policy assignments (`rewards-default-v1` to `time-bank-v1`, `rewards-none-v1` to `none-v1`).

## Privacy

Reward rows are learning data. No new personal data is collected. The family export (NDJSON) has `reward-ledger`, `reward-item`, `reward-equipped`, `reward-session`, `reward-terms`, `market-visit`, `game-session` and `reward-policy`. The school export has `reward_ledger.csv`, `reward_sessions.csv`, `reward_terms.csv`, `market_visits.csv` and `game_sessions.csv`. Learning-data deletion removes a learner's rows from every table but `amp_reward_terms`, whose rows hold a policy and its values and nothing about a person. `ACCOUNT_TABLES` classifies each table.
