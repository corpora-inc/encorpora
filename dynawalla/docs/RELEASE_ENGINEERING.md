# Dynawalla: CI and release

## CI

`ci.yml` always runs a `changes` job, which selects jobs by path; `ci-gate` collects their results and treats a skipped job as passed. Dynawalla's jobs (`dynawalla-app`, `dynawalla-android-gen`, `dynawalla-curriculum`, `dynawalla-engine`, `dynawalla-packs`, and the shared `native` job) are inputs to `ci-gate`. Never make one a required check of its own: a required check that does not report on a pull request blocks the merge queue. The root [`AGENTS.md`](../../AGENTS.md) says where branch protection lives.

The `native` job compiles and lints for the Linux host. Code behind `#[cfg(target_os = "android")]` or `"ios"` in this app is first compiled by a release run or on your machine.

## Release

`release-dynawalla.yml` builds signed iOS and Android and uploads them to the internal testing tracks, never to the public. It runs on a `dynawalla-v<version>` tag, which must match `version` in `dynawalla-app/src-tauri/tauri.conf.json`, or by hand (`workflow_dispatch`, with an `artifact_only` option that skips the stores). Merging a version change to `main` does not release: the run prints the tag to push.

Releases run one at a time. GitHub keeps only one waiting run, so a third release queued behind two cancels the second; push its tag again or dispatch it.

`resubmit-dynawalla-review.yml` sends a processed build to App Review. It is started by hand.

Secrets and store setup: [`../dynawalla-app/RELEASE_SETUP.md`](../dynawalla-app/RELEASE_SETUP.md) and [STORE.md](STORE.md).

## Build numbers

Minutes since the Unix epoch, on both platforms. Do not switch to `github.run_number`: it belongs to a workflow file's path and restarts at 1 when the file is renamed, and both stores refuse a number that is not higher than the last. After each upload the workflow checks that this run put that build in the store.

## encorpora.io

`deploy-pages.yml` publishes the whole site at once, so it always builds everything it serves; building only what changed would remove the rest. There is no stage environment ([ADR-0019](DECISIONS/ADR-0019-no-stage-environment.md)).
