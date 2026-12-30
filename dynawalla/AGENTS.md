# Dynawalla — agent delta

**This file is a delta.** The root [`AGENTS.md`](../AGENTS.md) is the runbook: worktree
→ small squash PR → gates → auto-merge. It applies here unchanged. Everything below is
what is *different* about `dynawalla/`.

[`docs/README.md`](docs/README.md) says what is here and which documents are current.

## Before you write code

**Check [`docs/DECISIONS.md`](docs/DECISIONS.md) before proposing an architectural
change.** Several ADRs exist specifically to stop a mistake being made twice. If you
disagree with one, write a new ADR — never edit an accepted one in place.

## Rules specific to this tree

- **Never another required status check.** Dynawalla jobs join `ci-gate.needs`. A
  path-gated required context never reports on PRs that miss its paths and blocks the
  merge queue forever.
- **A pack never reads `env(safe-area-inset-*)`.** It is the number ZERO inside a pack
  frame — the frame is sandboxed `allow-scripts` with no `allow-same-origin`, and `env()`
  belongs to the top-level browsing context. It looks perfect in a browser tab and ships a
  HUD under the status bar; five packs have shipped that way, each found by the founder on
  a device with a green suite behind it. Call `installSafeArea(root, onChange)` from
  `packs/shared/game-chrome` — one call publishes `--dw-safe-*` for the stylesheet,
  subscribes for rotation and Split View, and hands the same numbers to the canvas, so the
  two halves of one game cannot disagree about where the screen is. In CSS read
  `var(--dw-safe-<side>, …)`: the fallback may be `env(safe-area-inset-<side>, 0px)` (right
  in a bare browser tab) or plain `0px`, and an `env()` anywhere else fails the build. A game
  that also builds for the arcade (`dynawalla/games/horde`) writes `0px`: the arcade may not
  ship `env()` at all, and the variables are always published before first paint, so the
  fallback is never what a child sees. In CSS-in-TS you interpolate `SAFE_VARS.<side>`
  rather than typing it.
  `packs/sdk/src/safearea.test.ts` parses every pack's shipped stylesheet, runs the cascade
  at ten real viewports and resolves each edge offset to a number; it fails the build for a
  bare `env()`, for a `padding:` shorthand in a media query that throws a longhand away,
  and for anything pinned within 64px of one edge that does not pay the inset. If a rule is
  genuinely not anchored to the glass, say so in a `--dw-safe-exempt` declaration with a
  reason you were willing to write down.
- **No floats in `curriculum/` or `engine/`.** Exact integer/rational arithmetic only.
  `0.1 + 0.2 !== 0.3` marks correct decimal work wrong *deterministically*, so no flaky
  test ever fires. A lint suppression in those two directories is a review blocker.
- **`Exercise.prompt` is never a string.** It is a `PromptSpec` with a locale key and
  slots.
- **Skill ids are immutable forever.** They are mastery keys on learner devices. A rename
  is a new id plus `status: "deprecated"` + `supersededBy`.
- **A skill cannot go `active`** without a working generator (CG-7). A missing renderer
  declaration fails (CG-8); a declared but unimplemented one is a warning, and a failure
  under `--strict-renderers`. Do not
  satisfy CG-7 with multiple choice — CG-13 blocks it and
  [ADR-0002](docs/DECISIONS/ADR-0002-v1-scope-cut.md) explains why.
- **User-visible strings of the host live in `dynawalla-app/src/app/strings.ts`**, in
  English. A game names its languages in `pack.json` (`locales`). There is no i18n gate.
- **The host ships no content.** `dynawalla-app/src/app/boundary.test.ts` fails the build
  on a content import, and on a streak or loss surface.

## If your change touches native code

Read [ADR-0011](docs/DECISIONS/ADR-0011-native-workspace-and-patch-placement.md) in full
first. `[patch.crates-io]` lives in **each app's own `src-tauri/Cargo.toml`** and must
stay there; no app manifest has a `[workspace]` section, so each app manifest is
its own implicit workspace root and a `[patch]` anywhere else is silently ignored — which
swaps Corpán's vendored `llama-cpp-sys-2` for the registry crate, compiling and passing
every test on the way. (The ADR's `ndk-context` example is the earlier patch, since
retired.) Plugin identifiers and `links =` values never change.

## PR size

There is **no size limit**. Size is a review-quality question, not a gate question: one
generator family per PR, one domain per node-promotion PR, because a reviewer holds one
idea at a time. Split a PR when it does two things, never to hit a byte count.

## Never

Commit a keystore, `.p8`, service-account JSON, issuer id, key id, provisioning-profile
UUID, API token or any other credential. This repository is public. Name secrets by their
GitHub secret **name** only.
