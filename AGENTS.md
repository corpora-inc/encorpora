# AGENTS.md — Trunk-Streaming Runbook

This is the worker loop for everyone shipping change to `corpora-inc/encorpora`:
humans-with-agent-teams and the agents themselves. The process is **identical**
whether 2 or 20 streamers are working — nothing depends on any one person.

**Trunk-based development is the law.** Short-lived branch off `main` → PR →
green checks → squash-merge → fast-forward your local `main`.
Merges to `main` happen constantly, all day. There is no integration branch, no
release branch, no staging branch, and no big-batch merge. Any doc in this repo
that says otherwise is stale — fix it or delete it.

> **Bonsai is the spine** ([`bonsai/`](bonsai/index.md)): *try 0, stay with 1, scale to N.*
> The CEO is no longer the gate. Machine-enforced checks are. Green = it ships to
> production. **Prune this doc as it ages — delete what you don't need.**

## YouTube production and publishing

Start with the [AMP media pipeline](docs/amp-media-pipeline.md) for asset discovery,
production tools, platform connections, daily operation, and measurement. Exact
local paths and account access procedures live in its linked private runbook.

Before any video production, upload, schedule, or settings change, read and follow
[the shared YouTube operating policy](docs/youtube-publishing.md). It covers AMP
ads, explanations, tutoring sessions, and future formats. Videos publish as soon
as they are ready, in the next free cadence slot; there is no private hold. Keep
comments on with Basic moderation, prepare a pinned AMP free-trial CTA, and use
the shared cadence budget. Set made-for-kids correctly (never from school grade
alone) and make YouTube's altered/synthetic disclosure where YouTube requires
it. Never bypass the policy with ad hoc upload code or revert a live video to
private as a reflex. Apply the settled settings without asking Skylar
to repeat them; verify actual Studio and viewer behavior. Private receipts and
channel access configuration stay outside this public repository.

**The only rule for films (Skylar, 2026-11-17): make incredible, amazing, viral films that people love.** Nothing in this repo dictates how a film looks, sounds, or gets made; make each one in whatever shapes and style make it great. Keep every active Performance Max asset group Excellent, verify eligible live coverage, and resolve all recommendations within approved budgets and conversion goals. Check after changes and daily; record Pending as unfinished and retain readback evidence.

## Minimum compliance

Do the minimum compliance that a law or a platform contract actually requires,
and nothing more. Never add a gate, delay, extra confirmation, permission
prompt, data limit, warning or disclaimer "just to be safe".

- Every compliance step cites its exact requirement (statute and section,
  regulator guidance, or platform policy) in a code comment and in the PR. No
  citation, no step. Remove existing steps that have none.
- Meet real requirements inside the flow with the least friction, and never
  block access on optional extras. Example: COPPA email-plus needs one parental
  yes plus a later confirmatory notice. It does not need a second click or a
  24-hour lockout, and it applies only to children under 13.
- Do Not Track has no legal force. Global Privacy Control is a binding opt-out
  of sale/sharing for ads in several states. Consent-mode default-deny applies
  only to the EEA, UK and Switzerland.
- Reviews, human and adversarial, reject self-imposed friction the same way
  they reject bugs.

## Product standards

Corpora builds educational products. Use concise, direct, complete explanations and beautiful diagrams that teach. Reject filler, affirmations, vague headings, decorative stories, and page-count targets. Cover the conceptual breadth before expanding individual materials. Review real learner interactions and obtain early feedback before bulk production.

For AMP/AHA mathematics, the app's adaptive mixed practice is the primary product. Track multiple skill frontiers and revisit earlier problems through spaced practice. Attach concise explanations and optional printable lessons/worksheets to the problems they support. A learner who succeeds in the app should never need to open a book. Preserve the full-screen mobile experience, clear controls, padding, and visible feedback.

## Premium UI standard (non-negotiable for every product)

A product sold at a premium price must feel premium in every interaction. These are hard rules, enforced by review and by browser tests:

1. **No layout shift, ever.** No jumping content on state change, async load, redirect, error or validation. Reserve space, overlay transient messages, keep skeletons the same size as the content, and never flash unstyled pages during auth redirects.
2. **No buttons that are guaranteed to fail.** If an action can't succeed in the current state, don't offer it. Show the next step that will succeed instead (e.g. "Get started" leads into the flow that makes it possible), never a button that returns 403. A question offered as a button is one that the model behind it answers.
3. **One error pattern.** Errors appear inline next to their cause, or in a fixed-position toast that overlays content without moving it. Messages say what happened and what to do. Never show a generic "could not be completed" banner. Every error is also logged.
4. **Premium inputs.** No raw native selects or bare form controls. Use designed controls: segmented and stepper pickers, large touch targets (44 px or more), clear focus and selection states, consistent sizes, and labels that never wrap mid-word.
5. **Real routes.** Every screen has a URL. Back and forward work, refresh restores the screen, and links can be shared. No hidden single-URL state machines.
6. **State is always consistent.** Data changed in one place shows everywhere immediately (one store, invalidated on change). Nothing appears missing after navigating away and back.
7. **First run is guided.** A new user is walked straight to value (e.g. sign up → add learner → first problem) with no dead ends, no unexplained gates, and the fewest possible steps. Required compliance steps are part of the flow, never a separate page.
8. **Pixel-level finish.** Nothing overlaps, truncates or wraps awkwardly at 320/390/768/1280 px, in light or dark. Spacing, type scale and radii come from shared tokens.
9. **Verified in a real browser** at those widths for every UI change. Screenshots are attached to the PR, and tests assert the above (no horizontal overflow, no layout shift on state changes).

**The shared parts: take one, do not make one.** [`ui/README.md`](ui/README.md) lists the patterns and the part for each: the screen, rows, buttons, fields, settings, dialogs, sheets, messages, empty places, icons, type. If none fits, extend [`ui/parts`](ui/parts/README.md), with a demo page, so every product gets it. `node ui/own/own.mjs` says what your change makes by hand where the house has a part, and which part to take; it runs on every pull request ([`ui/own`](ui/own/README.md)). A fault found on a device becomes a rule in [`ui/check`](ui/check/README.md), and a product's CI runs that check against its own screens: `node ui/check/bin/check.ts <screens.json> --url <where it runs>`.

**How a screen should read.** Guidance, from what the founder keeps finding:

- What the person came for has the screen. Bars are thin and give way; the page scrolls over its whole width. A tablet or a desktop is laid out for its size, not a stretched phone.
- Say it once, and leave out what nobody asked: a line over the title that repeats the place, a heading over the only thing there, how the thing is made, which server answered, what a button is about to do. That a model wrote something stays in view, in a few words; so do words that carry law or safety. The rest is behind them.
- A chat fills the screen; it is never a box on a page, and what was asked stays still while the answer comes.
- One thing opens over a page at a time. What an answer rests on opens beside it or in its place, not in a sheet on a sheet.
- All of a row can be pressed, not only its words. One look for loading, the size of what comes. Few type sizes, all from the tokens. An emoji or a typed symbol is not an icon.
- Structure is felt before it is seen: space before a line, a line before a box, never a box in a box. No coloured edge down one side, no glow, no decoration standing in for a heading.
- A badge is for the exception. A figure is shown when somebody would act on it.
- One name for one thing in the bar, the heading and the button. A button names its action, or is an icon with a name.
- Our own product is not called early, beta or a prototype.
- Taking one habit away invites the next. Look at the whole screen after.

## Workspace, licenses and provenance

This repository is the public tier of Corpora's workspace: it depends on no
other repository. [`tools/universe`](tools/universe/README.md) has the rules and
the `uni` command.

- Run `uni check` before you push. It also runs in `ci-gate`.
- A directory with a license, owner, funding or origin of its own says so in a
  `PROVENANCE.toml`. Everything below it inherits that.
- Every project has a `README.md` that says what it is for.

## Public repository: protect operational information

This repository, its issues, PRs, review comments, CI logs, screenshots, and
artifacts are public. Treat every published surface accordingly.

- Never publish passwords, tokens, cookies, signing/private keys, credential
  exports, recovery codes, or actual credential key/issuer identifiers.
- Keep personal login usernames, account-specific access portals, login recovery
  reminders, and operational access runbooks in the private
  [infrastructure repository](https://github.com/corpora-inc/infra-private).
  Public documentation and examples use placeholders and non-sensitive pointers.
- Actual secrets stay in the approved password manager, Secrets Manager, or
  platform secret storage. **Private Git is not a secret store.** Verify a
  destination is private before writing operational information there.
- Inspect/redact logs and screenshots before publishing. Confirm credentials by
  presence or a safe identity/permission check, never by printing their values.
  Report access blockers publicly without personal/account-specific details.
- A later deletion does not erase Git history. Report an exposure privately and
  handle rotation or history changes with the appropriate authorization.

## Mandatory cleanup after merge

**A merged PR is not the end of the task. The owning agent must clean up its
worktree before reporting completion.** Do not leave merged worktrees or their
`target/`, `node_modules/`, app bundles, or other regenerable output on disk.

Stop processes using the worktree, verify that its exact current HEAD was merged,
and inspect tracked, untracked, ignored, unpushed, and divergent work. Preserve
local configuration and useful work. Remove verified regenerable output, then
run the deletion preflight in
[the trunk PR procedure](.claude/skills/trunk-pr/SKILL.md#11-prove-the-work-is-safe-then-clean-up-immediately).
Never force-remove a worktree. If cleanup is blocked, report the path, reason,
and next action explicitly; do not silently leave it behind or call the task done.

## The board: Todo → Doing → Done

One Project board, [Trunk Stream](https://github.com/orgs/corpora-inc/projects/4). It is a
fast-draining queue, **not an archive**. It exists for throughput: work reaching
production.

- **Todo**: anyone (a human after an hour of Juice Squeeze, or an ideation agent)
  drops issues here using the one Task template. **Priority is the order of the
  column**: the top card is what to pull next.
- **Doing**: a worker pulls exactly one issue here. **WIP = 1.** You own it to done.
- **Waiting**: blocked on someone or something outside. Say on what, in the issue.
- **Done**: merging the PR moves it here.

Before you pull, look at the top of Todo: is the top card still the most important,
and is it ready? Reorder lightly if not, then take the top one. Close what will never
be done; backlog that just sits is overproduction.

Read and move cards with `uni pm` ([tools/universe](tools/universe/README.md)):
`uni pm next trunk`, `uni pm set encorpora#123 --status doing`. Do not list the board
with `gh project item-list`: it returns every issue body.

No priority field, no estimates, no due dates, no `area:*`/`risk:*`/`type:*`
namespaces, no dependency fields. Labels are near-zero: default `bug`/`enhancement`,
plus `pack` (content/app-pack surface, for filtering) and `needs-human` (the rare item
parked for the device/CDP sweep). That's it.

## The worker loop

1. **Claim** the top Todo issue → move it to Doing. WIP = 1.
2. **Worktree.** Work in your own git worktree off the latest `main`:
   `uni work <branch> encorpora` from the [universe](tools/universe/README.md). On a machine
   without the universe: a worktree outside the repo at `../wt/<branch>`
   (commands in [the trunk PR procedure](.claude/skills/trunk-pr/SKILL.md)).
   Branch name: `<verb>-<short-slug>` (e.g. `fix-catalog-dedupe`,
   `add-stargate-zh`). Your branch lives hours, not weeks. Never open a PR from
   one branch into another — every PR targets `main`.
3. **Continuously integrate `main`.** Merge the latest `main` into your worktree
   often, and always right before you push. Stay close to the trunk version — the
   merge queue will reject a branch that isn't up to date, so keep it small and fresh.
4. **Small squash PR.** One coherent change. Open the PR; it auto-links its issue.
   `main` is **squash-merge only** → your PR lands as exactly one commit.
5. **Pass the gates** (see below). Fix anything red. A false positive that blocks the
   queue is itself a detrimental process — fix the gate, don't route around it.
6. **Merge your own PR.** `gh pr merge --squash --auto`. When every required
   check is green, the **merge queue** integrates the latest `main`, re-runs checks,
   and merges with **no human in the path**. The issue moves to Done.
7. **Clean up immediately after merge.** Cleanup is part of Done: never leave a
   merged worktree holding `target/`, `node_modules/`, app bundles, or other
   regenerable build output. Follow the exact deletion preflight and cleanup in
   [the trunk PR procedure](.claude/skills/trunk-pr/SKILL.md#11-prove-the-work-is-safe-then-clean-up-immediately).
   It proves the current head was merged, checks tracked, untracked, ignored,
   unpushed, and divergent work, fast-forwards the clean primary `main`, then
   removes the worktree and prunes its branches and metadata.

   Only clean up your own worktree, and never force-remove one. If the PR is
   unmerged or a preflight check fails, inspect and preserve useful work on its
   branch or a clearly named recovery branch, or ask the owner.

This loop is the default for every independent change. For broad UAT, where
feedback touches many screens faster than separate PRs can land, **seek
greatness** instead: people and agents use the same running version, everyone
commits to one local branch, the checks are put in order once at the end, and
one batch PR goes to `main`. Corpora's agents load the `seek-greatness` skill.

## The gates (what green means)

Every PR to `main` must pass two required status checks, `ci-gate` and `hygiene`:

- **`ci-gate`** — aggregates the path-filtered build/test/typecheck jobs
  (its `needs` list in `ci.yml` names them). Skipped sub-jobs are fine;
  any failure fails the gate.
- **`hygiene`** — secret scan (gitleaks) + big-file guard. No secrets, no large
  non-LFS blobs.

**Adversarial review is optional and runs locally.** It is not a required check
and does not run in CI: reviews use CLI subscriptions (Grok, Codex, Claude), not
a paid API key. Run one from a machine that has the CLI and the PR's worktree:

```bash
scripts/local-review.sh <pr> grok --post     # or codex, or claude
```

It reads the diff through the correctness / security / pack-compat lenses and,
with `--post`, puts its findings on the PR as a comment. A **HIGH** finding should
be fixed or answered before merging. The CI workflow
`.github/workflows/adversarial-review.yml` still exists for a manual run
(`workflow_dispatch`) if an API key is ever configured again.

Branches must be **up to date with `main`** before merge (the queue enforces this).

## Where protection lives (read before you try to change a gate)

Branch protection for `main` is split across **three** GitHub objects. They are
different APIs and they do not see each other. Editing the wrong one silently
changes nothing.

| What | Where it lives | How to read it |
|---|---|---|
| Required status checks (`ci-gate`, `hygiene`) + strict up-to-date + linear history | **Classic branch protection** | `gh api repos/corpora-inc/encorpora/branches/main/protection` |
| Block deletion, block force-push | **Ruleset `11721169`** (`main`) | `gh api repos/corpora-inc/encorpora/rulesets/11721169` |
| Merge queue (squash, ALLGREEN grouping) | **Ruleset `18008260`** (`main merge queue`) | `gh api repos/corpora-inc/encorpora/rulesets/18008260` |

> **The trap:** anyone told to "edit the main ruleset" to add or remove a required
> check will edit ruleset `11721169`, which carries only `deletion` and
> `non_fast_forward` rules — no `required_status_checks` rule at all. The change
> appears to succeed and nothing happens. Required checks are in **classic branch
> protection**; change them there.

Neither ruleset has bypass actors (`current_user_can_bypass: never`), so a force-push
to `main` requires disabling enforcement via the API and re-enabling it after — and
classic protection independently sets `allow_force_pushes: false` /
`allow_deletions: false`, so both objects must be relaxed and both re-armed afterwards.

## Many products, one trunk

`main` carries every product, each in its own top-level directory
([README.md](README.md) lists them). Those with CI have their own path filters in
`ci.yml`; Homeschool Offline, PaKO and Corpus Reader have no build there. Corpán and Dynawalla share
Tauri plugins under `corpan/plugins/`; their frontends may diverge freely.

Path filters are what make constant merging safe here: a PR that only touches
one product must not run another's build. **Path-gate every
workflow you add.**

> **The single most important CI fact in this repo:** a path-gated job must never
> become its own *required status context*. A required context that does not report
> is not "skipped" — GitHub waits for it forever, and the merge queue blocks
> permanently for every PR that does not touch that path. A product's jobs must be
> added as **inputs to the existing `ci-gate` aggregate**, which always reports; `ci-gate`
> passes when its skipped sub-jobs are skipped and its run sub-jobs are green. Do not
> add a third required context. If you think you need one, you need a new job inside
> `ci-gate` instead.

## Pack back-compat checklist (read before changing any pack)

Packs ship to production constantly and must never break installed app versions.
The current shipping Corpán version is whatever
`corpan/corpan-app/src-tauri/tauri.conf.json` says — read it, never hardcode a
version into prose. Back-compat routing already exists — **reuse it, don't reinvent**:
`corpan/corpan-app/src/contentPacks/catalog.ts` (`minAppVersion` / `maxAppVersion` /
`platforms`) gated by `filterCatalogForApp` and covered by `catalogFilter.test.ts`.

- [ ] Changed pack's own `npm test` + `npm run tsc` pass (CI runs them on change).
- [ ] `manifest.json` parses and validates against the schema.
- [ ] If you changed a catalog entry, **older app versions still resolve a working
      pack** — add/adjust the assertion in `catalogFilter.test.ts`. Never lower a
      pack's floor without a compat route for users below it.
- [ ] Never change a published pack's `voiceId` on republish (phantom duplicates).
- [ ] Post-merge smoke confirms the live ZIP URL is reachable; if it goes red after
      deploy, that's a fail-forward fix, not a rollback.

## How to implement & register a new pack

1. Scaffold under `corpan/packs/<pack-id>/` with `package.json`, `manifest.json`,
   source, and a pack-level `AGENTS.md` (see `corpan/packs/stargate-reader/AGENTS.md`).
2. Build locally; ensure `npm run build` and `npm test` pass.
3. Register it in `corpan/corpan-app/src/contentPacks/catalog.ts` with correct
   `minAppVersion` / `platforms`. Full delivery model:
   `corpan/corpan-app/src/contentPacks/DELIVERY_PLAN.md` and one-time external setup
   in `PRODUCTION_SETUP.md` (same dir).
4. Content packs auto-deploy to Pages on merge to `main`; narration / phrase packs go
   to S3/CloudFront via `ttsctl publish` (see `~/projects/ttsctl/NARRATION_PIPELINE.md`).
5. Add a `catalogFilter.test.ts` assertion proving the new entry routes correctly and
   doesn't duplicate-list across platforms.

## Fail-forward policy

Production is the trunk. We don't gate behind a human and we don't roll back by
default. If something lands broken, the fix is **another small squash PR through the
same gates** — fast. Atomic deploys mean a partial publish can't poison the catalog.
If a gate is producing false positives, fix the gate in its own PR; don't disable it
and don't merge around it.

## The thin human practice (shrinking over time)

A small set of work genuinely needs eyes or a physical device — visual regressions,
on-device install flows. Tag those `needs-human`. A worker can attach visual evidence
with the screenshot script (`scripts/visual-sweep/`). Periodically a human drains the
`needs-human` pile on real hardware. This fraction is deliberately thin and trends
toward 0 as we automate more of it.
