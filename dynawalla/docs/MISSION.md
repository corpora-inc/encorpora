# Dynawalla: mission

A children's mathematics app of short arcade games (`inc.corpora.dynawalla`). The app is its games: the core app holds no exercise and no game, keeps each child's record, and gets out of the way ([ADR-0022](DECISIONS/ADR-0022-host-ships-no-content.md)).

## The core promise

**The arithmetic is the mechanic, not a gate in front of the fun**, and when a child gets a problem wrong, the app can often tell which step broke.

The second part rests on executable misconception rules ("mal-rules"). Each is a pure function that reproduces a documented buggy procedure. When a child's wrong answer equals a rule's output, we know which procedure they ran: `5,001 − 2,798 = 3,203` is `mis.add.borrow-across-zero`, regrouping all the way down without giving up the thousand. Each rule declares which picture, if any, shows its contradiction, and gate CG-22 keeps that count checkable. See [CURRICULUM.md](CURRICULUM.md).

## What we will not do

- Fail a child for slowness. Time may be measured and rewarded, never limited while a child is thinking.
- Celebrate louder for a longer streak. Rewards grow with difficulty and with repairing a mistake.
- Make being wrong more interesting than being right.
- Ship a streak counter, play-by-appointment, purchased absolution or social comparison.
- Name a child's defect in anything a child reads. Mal-rule names are internal; feedback states the correct idea.
- Send behavioural data anywhere. No account, no telemetry, and no third-party analytics, advertising, attribution or crash-reporting SDK ([ADR-0001](DECISIONS/ADR-0001-kids-category-posture.md)).

## What we will do

- Make progress a thing built, which never regresses. A game reports an answer; the app adds to the child's own figure.
- Put the end of a sitting at a place the child reached, not at a number of minutes ([ADR-0024](DECISIONS/ADR-0024-day-pass-not-subscription.md)).
- Keep the effects in proportion. In the largest study we know of (N = 3,018), both no juiciness and extreme juiciness lowered play time, motivation and performance against a medium dose.

Because nothing is transmitted, the feel cannot be tested remotely; watching a child play is the measurement ([ADR-0017](DECISIONS/ADR-0017-human-evaluation-resourcing.md)).

## Setting and voice

Ancient-futurist: Byzantine, Persian and Fertile Crescent; astrolabes, gears, automata, mechanical computers, after al-Jazari and the Banū Mūsā. Copy is understated, direct and exact.
