# encorpora

The public repository of [Corpora Inc](https://corpora.inc): learning apps, the content they teach, and the sites that present them.

## Live products

| Product | What it is | Where | Source |
|---|---|---|---|
| AMP Mathematics | Adaptive math practice, counting to precalculus | [Web](https://amp.corpora.inc) | [`amp/`](amp/README.md) |
| Corpán | Language learning with downloadable packs | [iOS](https://apps.apple.com/gb/app/corp%C3%A1n/id6746082061), [Android](https://play.google.com/store/apps/details?id=com.corpora.corpan) | [`corpan/`](corpan/) |
| Dynawalla | Arcade games in which the arithmetic is the mechanic | [Android](https://play.google.com/store/apps/details?id=inc.corpora.dynawalla) | [`dynawalla/`](dynawalla/docs/README.md) |
| Homeschool Offline | A private homeschool journal and calendar | [Android](https://play.google.com/store/apps/details?id=com.corpora.homeschool) | [`homeschool-offline/`](homeschool-offline/README.md) |
| Yijing | An I Ching oracle | [iOS](https://apps.apple.com/gb/app/y%C3%ACj%C4%ABng/id6744656859), [Android](https://play.google.com/store/apps/details?id=com.corpora_yijing.app) | [corpora-inc/yijing](https://github.com/corpora-inc/yijing) |
| PaKO A1 | Korean and English flashcards | [iOS](https://apps.apple.com/gb/app/pako-a1/id6745461113), [Android](https://play.google.com/store/apps/details?id=com.pako.app) | [`panko/pako/`](panko/pako/README.md) |

The store links come from [`web/io/data/apps.json`](web/io/data/apps.json).

## Layout

| Path | What is there |
|---|---|
| `amp/`, `corpan/`, `dynawalla/`, `homeschool-offline/`, `panko/` | The products above |
| [`aha/`](aha/README.md) | ¡AHA!, a local-first math tutor app |
| [`arcade/`](arcade/README.md) | Reward games played inside AMP |
| [`corpan-beyond/`](corpan-beyond/README.md) | A language-learning engine in development |
| `corpan/packs/`, `corpan/plugins/` | Corpán's packs, and native plugins the apps share |
| [`corpora-site/`](corpora-site/README.md) | corpora.inc |
| [`web/`](web/pages/README.md) | encorpora.io |
| `books/`, `third-grade-homeschool/`, `world-history-illustrated/`, `030-grade3/`, `math-*/`, `college-algebra-*/`, `lengua-*/`, `yijing/` | Books and course text |
| `voices/` | Voice references and sampling scripts for narration |
| [`tools/`](tools/README.md), `scripts/`, `.github/` | The `uni` workspace command, review scripts, CI |
| [`bonsai/`](bonsai/index.md) | How we work |
| `arb/`, `corpus-reader/`, `3read/`, `total-history/` | Earlier tools and experiments |

## Run the checks

SQLite databases, images, PDFs and EPUBs are in Git LFS: run `git lfs install` before cloning, or `git lfs pull` after.

Each project has its own manifest, and its README names its commands; most are `npm ci`, then `npm test`. [`ci.yml`](.github/workflows/ci.yml) runs the checks for the paths a pull request touches. The rules for the whole repository (dependencies, licenses, provenance) run with:

```sh
cargo run --locked --manifest-path tools/universe/Cargo.toml -- check
```

To contribute, read [AGENTS.md](AGENTS.md); it applies to people and agents alike.

## License

[Business Source License 1.1](LICENSE): you may read, modify and use the code, including for personal, non-commercial and non-profit educational use. Offering it, or anything built on it, commercially needs a license from Corpora Inc. Each version becomes Apache 2.0 four years after it is published; versions published before this license was adopted remain [Apache 2.0](LICENSES/Apache-2.0.txt). [NOTICE](NOTICE) lists what it does not cover, including trademarks and third-party material.

Contact: team@encorpora.io
