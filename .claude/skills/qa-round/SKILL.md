---
name: qa-round
description: Run a broad UAT/QA round the local-first way — one trunk that everyone commits to, one address that follows it by itself (phone via tailnet), a coordinator triaging the founder's raw feedback into a ledger, agents who use the product like people, checks that run beside the work, then one batch PR to production. Use for broad polish/UAT across many screens; independent features keep the normal trunk-pr lane.
---

# QA round

Two ways of working ship to `main`:

- **Feature lane** (default, `trunk-pr`): one independent change → worktree → PR → CI → merge. Orderly for separable work.
- **QA round** (this skill): broad UAT where feedback touches anything (copy, layout, IA, content, engine) and arrives faster than PRs can land. Integrate on one branch, iterate against a live local preview, ship one batch.

## What makes a round fast
These are how rounds have worked best so far, not rules. Found on a day that began with a pull request, a full check and a preview of its own for every piece, and only moved once all three were gone.

- **One trunk.** Everyone commits small changes straight to the round branch: fetch, merge, push. Separate branches in a merge order had agents waiting for each other's twenty-minute checks, and mending conflicts in work that was already done.
- **One address.** It always serves the trunk's newest state and nothing else is shown to the founder. Several previews at once meant feedback on a version nobody was working on.
- **The address follows the trunk by itself.** A loop builds each new head and switches to it. A build that fails leaves the last good one up, and whoever committed last mends it at once. An open page takes the new version when nobody is in the middle of something, and keeps the place and the typed words.
- **No checks in front of the work.** It builds, it goes live. Look at your own change once in a browser while you make it. What breaks is fixed forward.
- **Checks beside the work.** One agent runs the suites on the newest trunk all the time, one at a time, at the lowest priority. Nobody waits for it and nobody else runs suites. It mends a check that is out of date, mends or passes on a real fault, and throws out a check that guards nothing a person would miss. When the round lands, the trunk is already green.
- **Agents who use the product like people.** Suites do not say whether a screen makes sense. Take a role (a learner, a teacher, someone on a phone with one hand), do what that person came to do, and ask: is anything said twice, or for no reason? Does something jump, cover, cut off? Does the question ask for what was taught? Then mend it, one commit for each thing. A finding without its mend is half the work.

## Roles
- **Founder** — clicks through personas (phone or desktop), sends raw feedback and screenshots.
- **Coordinator** (main Claude session) — turns every note into a ledger row, sets scope and priority, dispatches, verifies by looking (390 and 1280, light/dark), reports in one line, owns the ship. Never edits the served worktree.
- **Integrator** (one agent) — owns the address and the loop that feeds it, resolves what will not merge, keeps the preview healthy.
- **Workers** — each owns some screens or parts and says so before touching another's; commits to the trunk in small pieces. A branch only for what cannot work in halves.
- **Checker** (one agent) — runs the suites beside the round and keeps a short shared list of what fails, since which commit, and whose it is.

## Branch and worktrees
- One round branch: `qa/<yyyy-mm-dd>` (the 2026-11 round used `design-pass-2`).
- **Served worktree** — what the preview runs; fast-forward only, never edited.
- **Each agent's own worktree** — edits happen here and are pushed to the round branch. The preview moves between states that build.
- Many agents share one machine: stop only your own processes, by id (a pattern given to `pkill` has matched another agent's run), keep scratch files in a folder of your own, and watch the free disk.

## Preview
- `amp/scripts/design-preview.sh start|restart|reseed|status|check` with seeded personas (`amp/scripts/design-personas.ts`) and the one-click switcher at `/dev/personas` (development only).
- Machine-local state lives outside the repo and outside /tmp (a reboot wipes /tmp): `AMP_PREVIEW_RUN` folder with `preview.env` (tailnet allowed host, trusted origin, `AMP_SEARCH_DIR`), the search model (`npm run build:search` with `AMP_SEARCH_DIR`), helper scripts, the ledger.
- Phone access: `tailscale serve --bg --https=<port> http://127.0.0.1:<web port>` (tailnet only).
- Look at the size the founder uses, in the look they use, under the product's real name; a phone's own bars take a fifth of the screen.
- A watcher alerts on a sustained compile error, 500 or failed persona sign-in. Dependency change → `npm install`; migration change → reseed.

## Ledger (private, durable)
One row per note: id · screen/persona · the founder's exact words · **scope** · priority · owner · status.
- **Scope is local** unless the founder says "in general", "always" or "everywhere". Never widen a note into a rule.
- **Priority:** P0 broken, wrong math, dead end, privacy or money bug · P1 below the bar on a main journey · P2 polish.
- **Status:** open → in progress → in preview → confirmed.
Reply to each burst with a short triage. Batch by screen/component so two owners never touch the same files.

## Loop per item
1. Note → ledger → dispatch with the quote and its scope.
2. Fix it, look at it once, commit it to the round branch with the ledger row in the message.
3. The loop builds and serves it (`design-preview.sh check`: conflict markers, tsc, vite build, pages, sign-in).
4. Mark "in preview", tell the founder in one line. Whoever uses the product next as a person looks at it again.

## Ship (when the founder says so, or at a coherent checkpoint)
1. Merge `origin/main` into the round branch.
2. Full checks once, a formality if they have run beside the round: tsc, `npm run build`, `test:core`, touched DB suites, CI-plan tests, gitleaks. Deploy-only steps (`build-pdf-release`, `verify-pdf-delivery` as uid 65532, search build) only if the round touched them.
3. One PR round-branch → main; land; watch the deploy; smoke production.
4. Close superseded worker PRs, clean merged worktrees (verify each head is contained in the shipped branch), start the next round from the shipped SHA.
