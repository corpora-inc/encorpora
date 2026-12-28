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

### Smaller worktrees on one machine

If a repository contains large optional assets, put Git non-cone sparse checkout patterns in the primary clone's `.git/info/uni-sparse`. For example, to leave out an archive of review videos, use these two lines.

```text
/*
!/reviews/videos/
```

`uni work` applies the file before writing the first checkout of that repository in a set, including when it is a read-only dependency. The primary checkout, existing sets and other clones keep their selections. Keep project manifests, license files and build inputs in the checkout. A build that reads an omitted asset will need that path restored.

- For a new set with every path, run `uni work --full <slug> <repository>...`. Read-only dependencies keep the usual Git LFS pointers.
- To restore every path in one existing checkout, run `git sparse-checkout disable` in that repository.
- To stop using the profile for future sets, remove the local `.git/info/uni-sparse` file.

## Known findings

`.uni-baseline` lists what `uni check` already found in a repository when the rule arrived. Only new findings fail. Fix one and delete its line.

## Boards: `uni pm`

Reads and moves cards on GitHub Projects boards in a few hundred bytes. **Never list a board with `gh project item-list`: it returns every card's whole body.** `uni pm` filters on GitHub's side and prints one line per card.

- Four statuses: Todo, Doing, Waiting, Done.
- A card's place on its board is its priority: the top of Todo goes next.
- A card assigned to the founder needs the founder.
- A project is a parent issue; its parts are sub-issues.
- Pull the top card into Doing and keep it there until it has delivered; then Done.

`pm.toml` lists the boards. `UNI_PM_CONFIG` names the file; otherwise it is the universe's own, beside `repos.toml` (from a worktree set, the universe the set belongs to), then the workspace root, then the nearest one above the current directory.

```toml
org = "acme"                # the owner a bare name means: tools#9 is acme/tools#9 (default: repos.toml's org)
founder = "ana"             # the founder's GitHub login

[[board]]
key = "ops"                 # its name on the command line
owner = "acme"              # an organization or a user
number = 3
repos = ["tools"]           # issues here belong on this board by default
[board.status]              # optional: this board's option names for the standard statuses
todo = "Inbox"
```

    uni pm ls [board...] [-s todo,doing,waiting|all] [-n 10] [--repo R] [-q FILTER] [--closed]   Doing, Todo, Waiting, in board order
    uni pm next [board...]                         the top Todo card of each board
    uni pm decisions [-n 5]                        open cards assigned to the founder
    uni pm show <repo#n> [--full] [--comments K]   status on each board, assignees, the body's top block
    uni pm set <repo#n> [-s S] [--top|--bottom|--after repo#n] [--board K] [--parent repo#n|none] [--founder|--no-founder]
    uni pm note <repo#n> [-m TEXT]                 replaces the top block; the old one becomes a comment
    uni pm new <repo> -t TITLE [-m BODY] [--board K] [-s todo] [--top] [--parent repo#n] [--founder] [--label L]
    uni pm sub <repo#n> [--all]                    open sub-issues
    uni pm check [board...]                        what needs grooming; exits 1 when anything is found
    uni pm adopt [board...|repo#n...] [--dry-run]  open issues on no board, to the bottom of Todo on their home board
    uni pm boards                                  open cards by status on each board
    uni pm refresh                                 forgets the cached board ids

A card new to a board, or moved into Todo, goes to the bottom; a card moved into Doing keeps its place. `set --status done` closes the issue; any other status reopens a closed one. A card's body is its current state, a line `---`, then its brief: `show` prints only the state, and `note` replaces it, keeping the old one as a comment. `-q` takes [GitHub's filter syntax](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects); `<repo#n>` is also `owner/repo#n` or a URL. Board ids are cached in `~/.cache/universe/pm/`. A user's board does not show from an organization's issue, so `show`, `check`, `adopt` and `set` ask it from the board's side; `sub` does not. GitHub's filter index lags a change by a few seconds.

## How it is built

- `src/graph.rs` finds projects and dependencies. `nx/plugin.mjs` hands them to Nx, which loads only JavaScript.
- `src/check.rs` holds the rules, `src/prov.rs` provenance, `src/work.rs` syncing and worktree sets.
- `src/slot.rs` runs heavy commands in one of the machine's two build slots. In CI it runs them directly.
- `src/pm/` is `uni pm`: `gh.rs` the one way to GitHub (`gh api`) and the id cache, `item.rs` the pure logic, `read.rs` and `write.rs` the commands. `tests/pm.rs` runs it against a stand-in `gh`.
- `tests/universe.rs` builds a three-repository universe and breaks each rule on purpose.
