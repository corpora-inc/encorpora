# Dynawalla

A children's app of short arcade games in which the arithmetic is the mechanic. Bundle id `inc.corpora.dynawalla`; Android is on [Google Play](https://play.google.com/store/apps/details?id=inc.corpora.dynawalla).

| Directory | What it is |
|---|---|
| [`../dynawalla-app/`](../dynawalla-app/README.md) | The Tauri app: profiles, settings, the game catalog, the runtime a game is played in |
| `../games/` | The games. Every directory with a `pack.json` ships |
| [`../packs/`](../packs/README.md) | The contract between app and game (`sdk/`), the libraries games share, and the build |
| [`../packs/shared/curriculum/`](../packs/shared/curriculum/README.md) | Skills, question generators, misconception rules and their gates |
| [`../engine/`](../engine/README.md) | A learner model with its simulation harness. The app does not use it |
| [`../foundations/`](../foundations/), [`../bazaar/`](../bazaar/README.md), [`../brand/`](../brand/README.md) | Studies in audio, feel and physics; a marketplace front end the app does not use; the mark and palette |

## Documents

| Document | What it answers |
|---|---|
| [MISSION.md](MISSION.md) | What the product promises, and what it will not do to a child |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the app and a game fit together |
| [NATIVE_CAPABILITIES.md](NATIVE_CAPABILITIES.md) | How a game reaches something only the device has |
| [CURRICULUM.md](CURRICULUM.md), [GATES.md](GATES.md) | How skills and questions are written, and the gates on them |
| [ADAPTIVE_LEARNING.md](ADAPTIVE_LEARNING.md) | The learner model in `engine/` |
| [EXPERIENCE_DESIGN.md](EXPERIENCE_DESIGN.md) | Timing and feedback targets the games cite |
| [RELEASE_ENGINEERING.md](RELEASE_ENGINEERING.md), [STORE.md](STORE.md) | CI, releases, build numbers; store accounts and compliance |
| [DECISIONS.md](DECISIONS.md) | The decision records |

[ACCEPTANCE_CRITERIA.md](ACCEPTANCE_CRITERIA.md), [RISKS.md](RISKS.md), [TEST_STRATEGY.md](TEST_STRATEGY.md) and [PLAYTEST-PROTOCOL.md](PLAYTEST-PROTOCOL.md) are the plan of July 2026, kept because code and decision records cite their item ids. Files with a date in their name are records too.

Rules for changing this tree: [`../AGENTS.md`](../AGENTS.md).
