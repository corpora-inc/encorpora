# uni

Works in Corpora's repositories as if they were one: one project graph, one set of checks, one command for a change that spans several of them.

    cargo install --locked --path tools/universe

It runs in a *universe*, a directory with a `repos.toml` and the repositories cloned inside it. The checks also run in one repository on its own. `uni help` lists the commands.

## A repository

`repo.toml` at its root says who may read it and which repositories it builds against:

```toml
name = "engine"
tier = "private"        # public, private or gov
outputs = ["ingest/build"]  # optional: ignored paths its builds make again, which `uni done` may remove

[upstream]              # pinned for this repository's own CI
encorpora = "<commit>"
```

**Code may depend only on code its readers can also read:** gov on private and public, private on public, public on nothing else. `uni check` fails on any other dependency, whether a manifest, a relative import or a tsconfig path states it.

## A project

A directory with a `Cargo.toml`, `package.json`, `pyproject.toml` or Nx `project.json`. Its name is its repository and path, such as `encorpora/amp`. Nothing needs registering.

It gets `lint`, `test`, `typecheck`, `build` and `dev` from its manifest, and `check`, which runs the first three. To change or add a target, put an Nx [`project.json`](https://nx.dev/reference/project-configuration) beside the manifest with `"name"` set to the project's name.

`uni new rust|ts|python <path>` starts one. `uni new contract <path>` starts a contract's directory.

## License and provenance

`PROVENANCE.toml` says what a directory is. A directory inherits every field it does not state from the nearest one above it.

```toml
owner = "Corpora Inc"
license = "BUSL-1.1"           # an SPDX expression
funding = ["private"]          # our own expense, or contract numbers
origin = "original"            # or "vendored: <url and commit>"; nothing else
agents = ["claude", "codex"]   # which AI wrote it; exact models where known
```

Put one at a repository's root and in each directory that differs. `uni check` fails when a `LICENSE` file or a manifest contradicts it, and when GPL or AGPL code would ship in something we license ourselves. For that it reads npm, pnpm, Cargo and uv lock files; a project without one is not covered. GPL material that is a work of its own, such as data served beside an app, says why next to its license: `separate = "map data loaded at run time"`. `uni provenance <path>` lists everything a directory is built from.

Every project has a `README.md` that says what it is for. Code that other projects import is in a project too: where there is no manifest, a `project.json` with a name is enough.

## Working across repositories

- `uni sync` always works on the universe itself, from wherever it is run: it fast-forwards the universe and each repository that is clean and on `main`, and clones the ones missing. It never fills or moves a worktree set. It reinstalls `uni` only from `main`.
- `uni work <slug> <repository>...` opens a worktree set: a branch named `<slug>` in each repository named, and a read-only checkout of what those build against. The slug is a branch name in every one of them, so keep private names out of it when a public repository is in the set.
- `uni pins bump` moves pins only in the repositories on a branch where you run it. A checkout of `main` and a read-only one are never edited.
- `uni snapshot <name>` records every repository's commit. Code must be committed; a repository of records with work in progress is noted beside its commit.
- `uni done <slug>` removes a set once nothing in it can be lost.

## Known findings

`.uni-baseline` lists what `uni check` already found in a repository when the rule arrived. Only new findings fail. Fix one and delete its line.

## How it is built

- `src/graph.rs` finds projects and dependencies. `nx/plugin.mjs` hands them to Nx, which loads only JavaScript.
- `src/check.rs` holds the rules, `src/prov.rs` provenance, `src/work.rs` syncing and worktree sets.
- `src/slot.rs` runs heavy commands in one of the machine's two build slots. In CI it runs them directly.
- `tests/universe.rs` builds a three-repository universe and breaks each rule on purpose.
