# Dynawalla — Acceptance Criteria

> **Record of the July 2026 plan.** Written before the app shipped and not updated since. It is kept because code and decision records cite its item ids. For the current state see [README.md](README.md).

The definition of done for V1. This is the document the program is graded against.

**Every item below is currently UNMET.** Nothing has been built.

## How to use this file

Each item has an id, a claim, and a **Verify** line naming the command or procedure
that decides it. Fill the **Evidence** slot with a permalink: a PR number, a CI run
url, a committed report path, or a dated line in the relevant playtest report. An
item is met when a third party can follow the Verify line and reach the same verdict
without asking anyone.

Rules that make this honest rather than aspirational:

- **`Evidence: UNMET` is the only default.** Do not mark an item met with a promise.
- **"A test asserts it" never satisfies a `[device]` item.** Those require a named
  person to reach the capability from a cold launch on a TestFlight or Play-internal
  build. The repo's own counterexample: Journey merged 2026-07-04 and was unreachable
  by production users until 2026-07-14, across five releases.
- **`[playtest]` items cannot be waived.** Waiving one voids every judgement
  downstream of it — see [RISKS.md](RISKS.md) R-02. They are **single-child
  observations** ([ADR-0017](DECISIONS/ADR-0017-human-evaluation-resourcing.md)): every
  number recorded against one carries `n = 1` next to it, and none of them may be
  restated as a rate, a proportion or a claim about children in general.
- **`[founder]` items are not the program's to close.** They are listed so the
  critical path is visible, not so an agent can decide them.

---

## A. Product

- [ ] **P-01** `[device]` A named person installs Dynawalla from the App Store and from
      Google Play, creates a profile, passes the parental gate, completes a practice
      session and opens the parent report — on each of the three reference devices
      (Samsung Galaxy Tab A9 SM-X110, Pixel 6a, iPad 10th gen).
      Verify: dated record with device, build number and store channel in `STATUS.md`.
      Evidence: UNMET
- [ ] **P-02** `[device]` A named person reaches the practice loop from a cold launch
      with **no dev flags** on a TestFlight build and on a Play-internal build.
      Verify: recorded session; build numbers noted.
      Evidence: UNMET
- [ ] **P-03** `[device]` On `5,001 − 2,798` answered as `3,203`, the app identifies
      `mis.add.borrow-across-zero` and serves the counting-board contrast pair **within
      3 cards**, reached from a cold launch on a store build. The same problem answered
      `3,797` must instead identify `mis.add.smaller-from-larger` — a wrong rule-to-answer
      mapping passes CG-12 and fails here.
      Verify: recorded session, both answers.
      Evidence: UNMET
- [ ] **P-04** Construction never regresses: no code path removes a placed element.
      Verify: named unit test over the construction reducer; `rg` shows no delete path.
      Evidence: UNMET
- [ ] **P-05** The child's chamber choice measurably biases the scheduler's skill pool.
      Verify: harness test — the same seed with two different chamber choices produces
      different skill distributions in the next 50 cards, in the declared direction.
      Evidence: UNMET
- [ ] **P-06** The character produces ≥200 distinct true utterances across the persona
      corpus, never repeats within a session, and holds a 3–5 utterance/session budget.
      Verify: harness report over 10 personas × 180 simulated days.
      Evidence: UNMET
- [ ] **P-07** Every character fragment resolves in all five launch locales with no
      fallback to English.
      Verify: `npm run check:i18n` plus a fragment-resolution test per locale.
      Evidence: UNMET
- [ ] **P-08** A returning child after 30 days sees a restoration beat, not a
      punishment beat.
      Verify: named test on the return path; confirmed in the M6 playtest report.
      Evidence: UNMET
- [ ] **P-09** No countdown timer, streak counter, loss state or purchased-absolution
      surface exists in the shipped bundle.
      Verify: lint + a documented `rg` sweep recorded in the release checklist.
      Evidence: UNMET
- [ ] **P-10** "Done" and "Keep going" are equal-weight at every designed stopping
      point.
      Verify: screenshot set (M6 harness) reviewed in-PR; no visual hierarchy between
      the two controls.
      Evidence: UNMET

## B. Mathematics (curriculum)

- [ ] **M-01** ≥160 active skills across 6 domains (`ns`, `add`, `mul`, `div`, `frac`,
      `alg`) bound to 18 generator families.
      Verify: `dw-curriculum check --report json` active-node count.
      Evidence: UNMET
- [ ] **M-02** Every active skill produces ≥`minVariants` distinct exercises under
      actual execution (not by declaration).
      Verify: gate CG-9 green in the nightly full sweep.
      Evidence: UNMET
- [ ] **M-03** Every active skill has a registered, tested renderer for its generator's
      `AnswerSchema` kind **and** for every `representations.required` RepId.
      Verify: gate CG-8 green; a deliberate violation fails `ci-gate`.
      Evidence: UNMET
- [ ] **M-04** Zero skills classified `conceptual` or `reasoning` bind a choice-only
      generator.
      Verify: gate CG-13 green; deliberate violation fails `ci-gate`.
      Evidence: UNMET
- [ ] **M-05** No floating-point arithmetic exists in `dynawalla/curriculum/` or
      `dynawalla/engine/`.
      Verify: the exact-rational lint; a deliberate `0.1 + 0.2` fails CI.
      Evidence: UNMET
- [ ] **M-06** No `Exercise.prompt` is a bare string anywhere.
      Verify: `rg 'prompt:\s*["'"'"'`]' dynawalla/curriculum` returns zero hits, and the
      lint enforces it.
      Evidence: UNMET
- [ ] **M-07** Generation is deterministic and platform-stable: identical seed →
      byte-identical exercise transcripts on macOS and Linux CI.
      Verify: gate CG-16 with committed output-hash snapshots on both runners.
      Evidence: UNMET
- [ ] **M-08** Changing a generator's output without bumping `familyRev` fails CI.
      Verify: deliberate change; CG-16 red.
      Evidence: UNMET
- [ ] **M-09** Removing or re-pointing an active skill id that shipped in a previous
      release fails CI.
      Verify: deliberate removal; CG-1 red.
      Evidence: UNMET
- [ ] **M-10** Every `canonical` and `alsoAccept` value round-trips through
      format→parse in all five launch locales.
      Verify: gate CG-14 green; a de-locale-breaking canonical fails.
      Evidence: UNMET
- [ ] **M-11** Every active word-problem family has a populated, natively-reviewed
      `contextTheme` set in all five launch locales.
      Verify: gate CG-21 green; reviewer names recorded per locale.
      Evidence: UNMET
- [ ] **M-12** The CG-15 grade-band coverage matrix has no empty (grade 1–5 × claimed
      domain) cell.
      Verify: CG-15 report.
      Evidence: UNMET
- [ ] **M-13** Every gate CG-1..CG-22 in [GATES.md](GATES.md) has an implementing PR
      **and** a failing-case test. None is orphaned.
      Verify: the gate table's owner column resolved to merged PR numbers.
      Evidence: UNMET
- [ ] **M-14** Every mal-rule diverges from the correct answer on ≥95% of seeds.
      Verify: gate CG-12 over 1,000 seeds per rule.
      Evidence: UNMET
- [ ] **M-15** Every mal-rule tagged LOCATE-capable has a bound contrast
      representation, and the count is reported in Developer Mode.
      Verify: gate CG-22; the Developer Mode count matches any external claim.
      Evidence: UNMET
- [ ] **M-16** No learner-facing string names a misconception or a defect.
      Verify: lint over locale files and prompt templates.
      Evidence: UNMET
- [ ] **M-17** The compiled curriculum SQLite is <12 MB and its hash matches the
      compiled source at release time.
      Verify: release-checklist gate.
      Evidence: UNMET
- [ ] **M-18** Standards are stored as codes only; all titles and descriptions are
      originally authored.
      Verify: `rg` for CCSS prose in `dynawalla/curriculum/` returns zero hits; CG-20
      report-only output reviewed.
      Evidence: UNMET

## C. Adaptation (learner model)

- [ ] **A-01** Gate EG-5 calibration holds within ±0.06 per 0.05 bin over ≥200 items for
      **every** persona including the misspecification persona.
      Verify: nightly harness report.
      Evidence: UNMET
- [ ] **A-02** EG-5 also holds against the M2 real-child residual fixture. One child's
      residuals cannot calibrate `b()`; they can expose a gross mismatch, and that is the
      only claim made for them. The non-circularity argument now rests on the
      misspecified personas (`A-01`), not on this fixture — see
      [RISKS.md](RISKS.md) R-26.
      Verify: fixture committed from `PLAYTEST-M2.md`; harness run green.
      Evidence: UNMET
- [ ] **A-03** `accurate-counter-on` never accumulates a long-interval fact card and is
      routed to fluency bursts rather than new skills.
      Verify: named persona gate.
      Evidence: UNMET
- [ ] **A-04** `pure-guesser` reaches Practiced on **zero** skills over 180 simulated
      days at every seed.
      Verify: named persona gate.
      Evidence: UNMET
- [ ] **A-05** `slow-accurate`: no skill promotion is ever denied on latency alone.
      Verify: named assertion in the harness.
      Evidence: UNMET
- [ ] **A-06** `fast-careless`: false-positive bug rate <5%; `|θ̂ − α| ≤ 0.7` on ≥85% of
      touched skills.
      Verify: named persona gate.
      Evidence: UNMET
- [ ] **A-07** `fatiguer`: replaying with the post-fatigue window excluded yields an
      **identical** set of skill levels — zero demotions attributable to tiredness.
      Verify: named assertion.
      Evidence: UNMET
- [ ] **A-08** `struggling`: realized accuracy stays in [0.68, 0.85] from day 7, never a
      5-item window below 0.40, and still gains ≥1 Practiced skill per 10 active days.
      Verify: named persona gate.
      Evidence: UNMET
- [ ] **A-09** Controller stability: over any 50-item window, per-item `|ΔpTarget|`
      stays under bound and its sign does not alternate more than N times, on every
      persona.
      Verify: named assertion; N recorded in `constants.ts`.
      Evidence: UNMET
- [ ] **A-10** Bug recall ≥0.85 within 6 firings on bug-carrying personas;
      false-positive rate <0.05 on bug-free personas.
      Verify: harness gates from PR-8.10.
      Evidence: UNMET
- [ ] **A-11** A detected bug does not contaminate untouched skills (`|Δθ| < 0.2`).
      Verify: named assertion.
      Evidence: UNMET
- [ ] **A-12** Repair items never exceed 25% of any batch.
      Verify: named scheduler invariant test.
      Evidence: UNMET
- [ ] **A-13** Every anti-frustration and anti-stagnation invariant in
      [ADAPTIVE_LEARNING.md](ADAPTIVE_LEARNING.md) has its own named test.
      Verify: one-to-one mapping from the invariant list to test names, checked in CI.
      Evidence: UNMET
- [ ] **A-14** Every gate in the harness report is labelled **REGRESSION BOUND** or
      **PEDAGOGICAL ASSERTION**, and "a different marginal leg fails on each seed" is
      reported as a FAIL, not as noise.
      Verify: report format check.
      Evidence: UNMET
- [ ] **A-15** Persisted state <100 KB per learner after 500 simulated sessions, on
      every persona.
      Verify: harness measurement.
      Evidence: UNMET
- [ ] **A-16** `nextExercises(8)` p99 <5 ms; `applyResult` p99 <1 ms.
      Verify: harness bench.
      Evidence: UNMET
- [ ] **A-17** Disabling speed rewards removes **every** latency-derived reward path.
      Verify: harness assertion with the switch off.
      Evidence: UNMET
- [ ] **A-18** Every served card carries a `SelectionTrace` produced by the same code
      path that made the decision, and golden-transcript tests assert on traces.
      Verify: trace tests; traces compiled out in a production bundle (checked by
      absence in the shipped bundle).
      Evidence: UNMET
- [ ] **A-19** The nightly harness has a **named owner** and a paging path.
      Verify: owner recorded in `STATUS.md`; a deliberate failure pages them.
      Evidence: UNMET

## D. Packs

V1 ships **no downloadable content packs**. These criteria are verified by absence.
See [PACK_SYSTEM.md](PACK_SYSTEM.md) and
[ADR-0003](DECISIONS/ADR-0003-no-downloadable-packs-v1.md).

- [ ] **K-01** No pack catalog, no pack installer and no Dynawalla CDN surface exists.
      Verify: `rg -n 'catalog|packInstall|corpan-pack://' dynawalla/` returns zero
      product hits; no Dynawalla entry in any catalog file.
      Evidence: UNMET
- [ ] **K-02** Curriculum reaches the device only as the bundled compiled SQLite.
      Verify: the app makes zero network requests for curriculum content — asserted by
      a test and confirmed by a device network capture during the M7 device pass.
      Evidence: UNMET
- [ ] **K-03** The OTA deferral decision and its trigger condition are recorded in
      [ADR-0012](DECISIONS/ADR-0012-ota-curriculum-deferral.md).
      Verify: ADR status is Accepted with a stated trigger.
      Evidence: UNMET

## E. Platforms

- [ ] **X-01** `[device]` A build of `inc.corpora.dynawalla` is downloadable from
      TestFlight internal on a real iPhone and launches.
      Verify: recorded install.
      Evidence: UNMET
- [ ] **X-02** `[device]` A build is installable from Play internal on the Galaxy Tab
      A9 SM-X110 and launches.
      Verify: recorded install.
      Evidence: UNMET
- [ ] **X-03** The generated Gradle `applicationId` is read and verified as exactly
      `inc.corpora.dynawalla` **before** the first AAB upload. **The Play package name is
      locked forever by the first upload** — not by the first release — and cannot be
      changed without Google support, which in practice means not at all. This is the
      single most expensive mistake available in the store runbook (R-36).
      Verify: build log line quoted in the PR; upload timestamp after it.
      Evidence: UNMET
- [ ] **X-04** `p_align == 0x4000` for every `.so` in the Dynawalla AAB.
      Verify: the existing 16 KB page-size check applied to the Dynawalla artifact.
      Evidence: UNMET
- [ ] **X-05** Android `targetSdk`/`compileSdk` are 36 (mandatory for new apps from
      2026-08-31) and `minSdk` is 26.
      Verify: generated Gradle config quoted in the release run.
      Evidence: UNMET
- [ ] **X-06** iOS deployment target 16.0 and `ITSAppUsesNonExemptEncryption: false`
      are set.
      Verify: `Info.plist` in the exported archive.
      Evidence: UNMET
- [ ] **X-07** The Tauri `csp` is **non-null** and `capabilities/default.json` grants
      per-command permissions, not `:default` for whole plugins.
      Verify: read the shipped capability file; a test parses it and asserts no
      `:default` grant.
      Evidence: UNMET
- [ ] **X-08** `[device]` Dynawalla fires a real haptic on a physical iPhone — proving
      the native path, since `navigator.vibrate` does not exist in WKWebView.
      Verify: recorded device check.
      Evidence: UNMET
- [ ] **X-09** `[device]` A forced native crash on a real Android device produces an
      attributable breadcrumb (signal + thread name + fault address) in the tombstone
      of a **Corpán** build, not only a Dynawalla one.
      Verify: tombstone excerpt attached to the M3 PR.
      Evidence: UNMET
- [ ] **X-10** `cargo metadata` proves both vendored forks (`ndk-context`,
      `llama-cpp-sys-2`) still resolve to `native/vendor` for **both** apps.
      Verify: the two `jq -e` assertions in the `rust-linux` job; deleting either
      `path` turns the required check red.
      Evidence: UNMET
- [ ] **X-11** `corpan/plugins/` no longer exists; `git ls-files 'native/**/Cargo.lock'
      | wc -l` == 1; both apps still have their own `Cargo.lock`.
      Verify: the three commands.
      Evidence: UNMET
- [ ] **X-12** `[device]` A Corpán iOS and Android release build produced from the moved
      layout passes a manual smoke pass covering every plugin surface (tts, haptics,
      iap, subscriptions, stt, asr-native, llm, radio-stream, game-packs asset load).
      Verify: checklist signed per surface, per platform.
      Evidence: UNMET
- [ ] **X-13** Android LLM prefill tokens/sec on a real device is within 5% of the
      pre-move measurement.
      Verify: both measurements attached to the PR.
      Evidence: UNMET
- [ ] **X-14** No plugin directory contains a README describing an implementation path
      its `build.rs` does not take.
      Verify: manual audit recorded in the M3 PR.
      Evidence: UNMET

## F. CI/CD

- [ ] **C-01** Required contexts remain exactly two: `ci-gate` and `hygiene`.
      Dynawalla added jobs to `ci-gate.needs` and no other context exists.
      Verify: `gh api` on the protection object; a docs-only PR shows exactly three
      required checks.
      Evidence: UNMET
- [x] **C-02** `adversarial-review` reviews a diff of **any** size in full: it chunks on
      `diff --git` boundaries, runs every lens over every chunk, and asserts
      `"".join(chunks) == diff` before the first model call. A file larger than one
      chunk is split, never truncated or rejected.
      Verify: a large PR's sticky comment states the chunk count and the chars dropped.
      Evidence: MET — PR #557 reported "32 file(s), 281638 chars, 2 chunk(s) of
      <= 200000; every lens read 100% of that diff, 0 chars dropped".
      Supersedes the original C-02, which required the gate to **fail** above
      `MAX_DIFF_BYTES` and make the author split. Chunking removed the need.
- [ ] **C-03** A run where exactly one of three lenses errors fails the required check.
      Verify: deliberate single-lens failure injection.
      Evidence: UNMET
- [ ] **C-04** The resolved review provider and model are printed to
      `$GITHUB_STEP_SUMMARY`, and a 1-token ping precedes the three full-diff calls.
      Verify: a run's step summary.
      Evidence: UNMET
- [ ] **C-05** A PR touching a path matching no area filter and no explicit no-CI
      allowlist entry fails `ci-gate` **on `pull_request`**, and does **not** fail
      inside a merge group.
      Verify: one deliberate PR, plus one batched merge group containing it.
      Evidence: UNMET
- [ ] **C-06** A deliberate clippy warning in any plugin **and** a deliberate clippy
      warning in `corpan_lib` each turn the required check red.
      Verify: two throwaway PRs.
      Evidence: UNMET
- [ ] **C-07** `ios-native.yml` no longer exists; `rust-apple` is skipped (green, zero
      cost) on a docs-only PR.
      Verify: file absence plus a docs-only PR's check list.
      Evidence: UNMET
- [ ] **C-08** `gh api .../branches/main/protection` returns 404 **and** a throwaway
      failing PR is still blocked. Both recorded, in that order.
      Verify: the migration transcript in the root runbook, with the revert payload
      written before step 1.
      Evidence: UNMET
- [ ] **C-09** `git ls-files .claude` returns the committed agents/skills/hooks/
      commands/settings.json; `pr-agent.yml` is gone.
      Verify: the two commands.
      Evidence: UNMET
- [ ] **C-10** Every third-party action is SHA-pinned with a trailing version comment
      and `sha_pinning_required: true` is set.
      Verify: `rg 'uses:.*@(?!\w{40})' .github/` returns zero third-party hits.
      Evidence: UNMET
- [ ] **C-11** Tag `dynawalla-v0.1.0` triggers exactly one release workflow, and the
      same tag does **not** trigger `release-corpan`.
      Verify: the two workflow run lists.
      Evidence: UNMET
- [ ] **C-12** Tag `corpan-v0.20.7` triggers exactly one mobile release; a plain merge
      to `main` touching `tauri.conf.json` does not.
      Verify: run lists for both events.
      Evidence: UNMET
- [ ] **C-13** A release run with one store secret unset fails **red** rather than
      reporting success.
      Verify: deliberate `workflow_dispatch` with a secret removed from the environment.
      Evidence: UNMET
- [ ] **C-14** The store-build preflight rejects a deliberately low build number in
      under 30 s.
      Verify: one deliberate run.
      Evidence: UNMET
- [ ] **C-15** Corpán's next real release ships to TestFlight + Play internal through
      the reusable workflow with a build number **greater than 29,750,000**.
      Verify: the release run log and both store consoles.
      Evidence: UNMET
- [ ] **C-16** A merge touching one Corpán pack leaves every other pack's ZIP and
      `dist/` resolving 200 after the deploy, asserted by `smoke.yml` over **all**
      catalog entries, not a sample.
      Verify: post-deploy smoke run.
      Evidence: UNMET
- [ ] **C-17** `catalog-v3` carries a sha256 and a versioned S3/CloudFront URL for
      every pack, and the previous version's URL still resolves 200 after a new version
      publishes.
      Verify: two `curl -I` checks across a publish boundary.
      Evidence: UNMET
- [ ] **C-18** A deliberately missing locale on one pack fails a **PR check** and does
      **not** fail the deploy.
      Verify: one deliberate PR plus the following deploy run.
      Evidence: UNMET
- [ ] **C-19** On the `pull_request` event, a Dynawalla-only PR runs `dynawalla-app`
      and does not run `corpan-app` or `deploy-pages`. (Inside a merge group the
      `changes` job diffs the whole batch, so a batched Dynawalla+Corpán group running
      `corpan-app` is expected and correct.)
      Verify: one Dynawalla-only PR's job list.
      Evidence: UNMET
- [ ] **C-20** The incremental curriculum validator completes in <90 s on PR; the
      nightly full sweep completes and has a named owner who is paged on failure.
      Verify: two run durations plus the owner record.
      Evidence: UNMET
- [ ] **C-21** **Every** merge to `main` during the program landed with **no Corpán
      production regression attributable to a Dynawalla merge**.
      Verify: an incident review of Corpán releases in the period against the
      `STATUS.md` incident log.
      Evidence: UNMET
- [ ] **C-22** Corpán's `ci-gate` is green on every commit of every milestone that
      touches shared code (M0a, M1, M3).
      Verify: the branch's check history.
      Evidence: UNMET

## G. Quality

- [ ] **Q-01** `[device]` Measured on the Galaxy Tab A9: p95 machine-side contribution
      per item <120 ms; `generate()` p95 <5 ms; no layout shift between problems of
      different digit counts across 50 consecutive items.
      Verify: on-device bench output attached to the PR.
      Evidence: UNMET
- [ ] **Q-02** `[device]` A 500-answer session keeps live SVG nodes under the ~1,200
      cap and holds 60 fps on the Galaxy Tab A9.
      Verify: on-device capture; the failing perf test above the cap exists.
      Evidence: UNMET
- [ ] **Q-03** `[device]` The app cold-launches to a first problem in under 2.5 s on the
      Galaxy Tab A9 with the bundled curriculum.
      Verify: timed cold launches, median of 5.
      Evidence: UNMET
- [ ] **Q-04** Interrupting a tier-2 reaction with a keypress settles it within 90 ms
      and never drops or delays the input.
      Verify: named test.
      Evidence: UNMET
- [ ] **Q-05** A boundary test fails the build if anything under `src/reactions/` or
      `src/world/` imports from `src/work/` or `engine/`.
      Verify: deliberate import; build red.
      Evidence: UNMET
- [ ] **Q-06** `prefers-reduced-motion` produces a zero-travel cross-fade with no
      particles, verified in a test **and** in the committed screenshot set.
      Verify: test plus screenshots.
      Evidence: UNMET
- [ ] **Q-07** A French-locale build accepts `3,5` and renders `1 000`; an English
      build accepts `3.5` and renders `1,000`. Both asserted.
      Verify: named tests plus a device check.
      Evidence: UNMET
- [ ] **Q-08** `npm run build` is green with all five locales at 100% key coverage and
      complete CLDR plural sets; a deliberate missing key or missing plural category
      fails the build.
      Verify: one deliberate removal.
      Evidence: UNMET
- [ ] **Q-09** `[device]` VoiceOver and TalkBack complete a full problem end to end on
      real devices.
      Verify: recorded passes.
      Evidence: UNMET
- [ ] **Q-10** Every representation has a text alternative and nothing is solvable by
      colour alone, from the first representation authored.
      Verify: gate CG-18 green; a representation without a text alternative fails.
      Evidence: UNMET
- [ ] **Q-11** `[device]` A full session is completed on read-aloud alone, with the
      screen's text unreadable to the person doing it. This is an **adult proxy** run by
      the founder on a reference device: it verifies that the capability is complete and
      that no step requires reading, and it is **not** evidence about a pre-reading
      child. No child observation exists for this path
      ([ADR-0017](DECISIONS/ADR-0017-human-evaluation-resourcing.md),
      [RISKS.md](RISKS.md) R-46) and the report must say so rather than imply coverage.
      Verify: a named person completes it from a **cold launch on a TestFlight or
      Play-internal build** on a reference device, with prompt text suppressed and every
      step reachable by audio and touch alone. (This is what keeps the `[device]` tag
      honest — the instrument changed, the store-build bar did not.)
      Evidence: UNMET
- [ ] **Q-12** Three children on one device have fully independent progress, verified
      by a test that cross-reads namespaces **and** by a named person on a real device.
      Verify: test plus device record.
      Evidence: UNMET
- [ ] **Q-13** A parent can answer "what is my child working on and what is hard for
      them" in under 30 seconds, without a server account.
      Verify: timed observation with three parents.
      Evidence: UNMET
- [ ] **Q-14** `[art]` Three strangers shown **only** the committed M6 screenshots,
      unprompted, do not use the word "dashboard" or the word "template"; the art
      director signs off on those images. The art director is the founder
      ([ADR-0017](DECISIONS/ADR-0017-human-evaluation-resourcing.md)) — the role is
      filled, so this item is no longer blocked on anyone. The strangers are adults shown
      images; they are not participants and need no consent regime, and their verbatims
      are the part of this item that is **not** the founder's own judgement, which is why
      they are not optional.
      Verify: verbatims plus a signed record in the M6 PR.
      Evidence: UNMET

## H. Compliance and governance

- [ ] **G-01** `[founder]` The **category election** — Kids Category / Play under-13, or
      Education with a 4+ rating — is written into
      [ADR-0001](DECISIONS/ADR-0001-kids-category-posture.md) **before** the first store
      submission. Apple 1.3 makes it a one-way door, and submitting without a recorded
      election *is* electing. The engineering constraints (no third-party ads, analytics
      or SDKs; a parental gate on every link-out and purchase) are already Accepted as of
      2026-07-25 and are not what this item waits on.
      Evidence: UNMET
- [x] **G-02** `[founder]` The **packaging and pricing** are decided and recorded in
      [ADR-0024](DECISIONS/ADR-0024-day-pass-not-subscription.md), which **supersedes**
      ADR-0013's subscription. **Every game is free to play**; the boundary is a natural
      transition inside a game, one per game per day, never a clock; the pass is
      **$0.99 / day, $7.99 / month, $79.99 lifetime — the lifetime is the headline**.
      Never-block-an-offline-subscriber is carried over verbatim.
      Evidence: MET — founder's own words, 2026-07-26, quoted in ADR-0024. R-45 (the
      model has no evidence behind it yet) is **not** closed by this and still stands.
- [x] **G-03** `[founder]` The repository license is decided and a `LICENSE` file
      exists ([ADR-0014](DECISIONS/ADR-0014-repository-license.md)).
      Evidence: MET — founder decision 2026-10-16 (Apache-2.0), superseded 2026-10-17 by
      [ADR-0026](DECISIONS/ADR-0026-repository-license-busl.md) (BUSL-1.1); `LICENSE` and
      `NOTICE` at the repo root.
- [ ] **G-04** `[founder]` The public standards-alignment claim is decided
      ([ADR-0010](DECISIONS/ADR-0010-standards-alignment-claim.md)); CG-20 stays
      report-only unless it says otherwise.
      Evidence: UNMET
- [ ] **G-05** No SDK from any forbidden category exists in either bundle: ad networks,
      third-party analytics, attribution/MMP, **third-party crash reporters**, push with
      audience segmentation, targeted remote-config/A-B, social login, or anything
      declaring `com.google.android.gms.permission.AD_ID` ([RISKS.md](RISKS.md) R-47).
      Verify: the CI dependency audit, cross-checked against the submitted Play Data
      safety declaration; plus the network-egress test asserting **zero** outbound
      requests on cold launch and through a full lesson.
      Evidence: UNMET
- [ ] **G-06** None of AAID, SIM Serial, Build Serial, BSSID, MAC, SSID, IMEI or IMSI is
      transmitted; the phone number is never requested via `TelephonyManager`; **no
      location permission of any kind** is declared.
      Verify: assertions on the **merged** `AndroidManifest.xml` (no `AD_ID`, no
      `ACCESS_*_LOCATION`, no `READ_PHONE_STATE`), the iOS check for no
      `ASIdentifierManager`/`ATTrackingManager` and no `NSUserTrackingUsageDescription`,
      plus a device network capture during the release pass.
      Evidence: UNMET
- [ ] **G-07** Apple age rating and Play target-audience/content-rating declarations
      are complete and consistent with actual behaviour and with the CI audit, and the
      elected Apple band (5-and-under / 6-8 / 9-11 — exactly one) is consistent with the
      shipped curriculum range ([ADR-0001](DECISIONS/ADR-0001-kids-category-posture.md)).
      Verify: both console declarations against the audit output.
      Evidence: UNMET
- [ ] **G-08** A parental gate stands in front of every link-out, every purchase,
      paywall and price display, Restore Purchases, the parent dashboard, anything that
      emails or shares a child's work, and the microphone and push permission prompts.
      The challenge is **non-arithmetic**, randomized and non-persistent across sessions
      ([ADR-0005](DECISIONS/ADR-0005-shell-and-routing.md)); the privacy policy is an
      in-app screen rather than an external URL, so it needs no gate.
      Verify: route-guard test enumerating every entry point above; a test asserting the
      challenge draws from a non-curricular pool and varies between invocations; device
      pass.
      Evidence: UNMET
- [ ] **G-09** Play Console shows the service account granted explicit per-app
      permission on the new Dynawalla app record.
      Verify: console screenshot recorded in `STATUS.md` (no credential values).
      Evidence: UNMET
- [ ] **G-10** Play's first-release draft gate is cleared. On a never-published app the
      API can only create draft releases; one Console-side publish is budgeted.
      Verify: the published release in Play Console.
      Evidence: UNMET
- [ ] **G-11** No credential ever appears in the repo: no keystore, `.p8`,
      service-account JSON, issuer id, key id, provisioning-profile UUID or token.
      Verify: `hygiene` (gitleaks) green on every commit, plus a manual grep of the
      Dynawalla docs before each release.
      Evidence: UNMET

## I. Playtest gates (cannot be waived)

The evaluator is the founder's 10-year-old son, observed by the founder
([ADR-0017](DECISIONS/ADR-0017-human-evaluation-resourcing.md),
[PLAYTEST-PROTOCOL.md](PLAYTEST-PROTOCOL.md)). `n = 1` is stated beside every number
recorded here. These are observations, not measurements of a population, and none of
them may be restated publicly as a claim about children.

- [ ] **T-01** `[playtest]` **M2**: the child completes two **unassisted** 20-minute
      sessions on a reference device from a store build, on separate days. Recorded in
      `PLAYTEST-M2.md`: time to voluntary quit for each session, unprompted verbatims
      including the discouraging ones, next-day voluntary return (yes/no), where he got
      stuck, what he skipped or worked around, and **whether being wrong was the more
      interesting event** — the `energy(SLIP) < energy(SEAT)` invariant, which
      EXPERIENCE_DESIGN says a determined designer can satisfy in the unit test while
      still making failure the moment worth reaching for, and which is therefore asked
      here rather than only asserted.
      Verify: `PLAYTEST-M2.md` committed, containing all seven fields for both sessions
      plus the device and build number, per [PLAYTEST-PROTOCOL.md](PLAYTEST-PROTOCOL.md)
      §4.
      Evidence: UNMET
- [ ] **T-02** `[playtest]` **M2**: for **every** wrong answer across both sessions, what
      the child did next is recorded as one of retried / asked for the answer / studied
      the contrast / ignored it / quit. The gate **fails** if he never once, unprompted,
      does anything other than ask for the answer or disengage — that is the LOCATE
      contrast pair reading as punishment rather than as an explanation. The raw counts
      are reported as counts, never as a percentage.
      Verify: the per-wrong-answer table in `PLAYTEST-M2.md`, one row per wrong answer
      across both sessions, classified into the five responses in
      [PLAYTEST-PROTOCOL.md](PLAYTEST-PROTOCOL.md) §4.
      Evidence: UNMET
- [ ] **T-03** `[playtest]` **M2**: the child's per-item correctness with the predicted
      `b()` for each item served is exported from Developer Mode, committed as a fixture,
      and reported in `PLAYTEST-M2.md` **before** M7 spends on content breadth. One
      child's residuals detect a gross mismatch between predicted and observed
      difficulty; they do not calibrate `b()` and the report says so (`A-02`, R-26).
      Verify: the fixture file committed from the Developer Mode export, referenced by
      path in `PLAYTEST-M2.md`, with the M7 breadth PRs landing after it.
      Evidence: UNMET
- [ ] **T-04** `[playtest]` **M6**: the same child returns for two more 20-minute
      sessions. Recorded in `PLAYTEST-M6.md`: can he say, unprompted, what he is building
      and why he chose it; did the chosen-chamber mechanic visibly change what he did.
      Verify: `PLAYTEST-M6.md` committed, with the verbatim answer to the M6 question and
      an explicit yes/no on the chamber mechanic.
      Evidence: UNMET
- [ ] **T-05** `[playtest]` **M8**: his next attempt at the same mal-rule class after a
      LOCATE contrast pair, versus after a Stage-1 verify, recorded per occurrence in
      `PLAYTEST-M8.md`. If LOCATE shows no advantage, it is revised or cut. With one
      child this is an observation and not a measurement, and the report states that in
      those words rather than reporting a difference as though it were one.
      Verify: `PLAYTEST-M8.md` committed, with one row per LOCATE-or-verify occurrence
      and the next-attempt outcome for each.
      Evidence: UNMET
- [ ] **T-06** Every playtest gate has a committed report and **none was waived**. There
      is no recruitment to wait for, so a missing report is a choice.
      Verify: three reports exist and `STATUS.md` records no waiver.
      Evidence: UNMET

---

## Summary

| Area | Items | Met |
|---|---|---|
| A. Product | 10 | 0 |
| B. Mathematics | 18 | 0 |
| C. Adaptation | 19 | 0 |
| D. Packs | 3 | 0 |
| E. Platforms | 14 | 0 |
| F. CI/CD | 22 | 0 |
| G. Quality | 14 | 0 |
| H. Compliance and governance | 11 | 0 |
| I. Playtest gates | 6 | 0 |
| **Total** | **117** | **0** |
