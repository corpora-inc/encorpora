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

## Boards: `uni pm`

Reads and moves cards on GitHub Projects boards in a few hundred bytes. **Never list a board with `gh project item-list`: it returns every card's whole body.** `uni pm` filters on GitHub's side, prints one line per card and never a body in a list.

`pm.toml` lists the boards. `UNI_PM_CONFIG` names the file; otherwise it is the universe's own, beside `repos.toml` (from a worktree set, the universe the set belongs to), then the workspace root, then the nearest one above the current directory.

```toml
org = "acme"                # the owner a bare name means: tools#9 is acme/tools#9 (default: repos.toml's org)
founder = ["Ana", "Both"]   # Owner values for `uni pm decisions` (default: Skylar, Both)

[[board]]
key = "ops"                 # its name on the command line
owner = "acme"              # an organization or a user
number = 3
repos = ["tools"]           # issues here belong on this board by default
[board.status]              # optional: this board's option names for the standard statuses
next = "Inbox"
```

The standard statuses are `doing, next, waiting, later, done`; a board's options match them case-insensitively. The standard fields are Status, Priority (P0 to P3), Owner and Due; a board may lack Priority, Owner or Due. A board's ids are cached in `~/.cache/universe/pm/<owner>-<number>.json` and fetched again once when a value is missing.

    uni pm ls [board...] [-s doing,next|all] [-o owner] [-p p0,p1] [--due 7d|DATE] [--stale DAYS] [--repo R] [-q FILTER] [-n 30] [--field NAME] [--closed]
    uni pm decisions [-n 5]                      Owner a founder, doing or next, by priority, due, oldest update
    uni pm show <repo#n> [--full] [--comments K] fields on each board, then the body's top block
    uni pm set <repo#n> [-s] [-p] [-o] [--due DATE|none] [--board K] [--parent repo#n|none] [--field NAME=VALUE]
    uni pm note <repo#n> [-m TEXT]               replaces the top block; the old one becomes a comment
    uni pm new <repo> -t TITLE [-m BODY] [--board K] [-s next] [-p] [-o] [--due] [--parent] [--label L]...
    uni pm sub <repo#n> [--all]                  open sub-issues
    uni pm check [board...] [-n 10] [--bodies]   what needs grooming; exits 1 when anything is found
    uni pm adopt [board...|repo#n...] [--dry-run] puts open issues that are on no board on their home board
    uni pm boards                                open cards by status on each board
    uni pm refresh                               forgets the cached ids

`ls` shows doing and next unless `-s`, `--due`, `--stale` or `-q` says otherwise, and leaves closed issues out unless `-s done` or `--closed`. `-q` takes [GitHub's filter syntax](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects). Reads take `--json`: one object per line, the same fields. `<repo#n>` is also `owner/repo#n` or the issue's URL.

A card's body is its current state, then a line `---`, then its brief. `show` prints only the state (at most 40 lines or 2,000 characters); `note` replaces it and keeps the old one as a comment that starts `State until <date>:`. `set --status done` closes the issue; any other status reopens a closed one.

GitHub lists an issue's cards only on its own owner's boards, so a user's board is asked from the board's side: that costs `show`, `check`, `adopt` and a `set` on such a board one more request. `sub` does not ask, and shows `-` for a card only such a board holds. GitHub's filter index lags a change by a few seconds.

## How it is built

- `src/graph.rs` finds projects and dependencies. `nx/plugin.mjs` hands them to Nx, which loads only JavaScript.
- `src/check.rs` holds the rules, `src/prov.rs` provenance, `src/work.rs` syncing and worktree sets.
- `src/slot.rs` runs heavy commands in one of the machine's two build slots. In CI it runs them directly.
- `src/pm/` is `uni pm`: `gh.rs` the one way to GitHub (`gh api`) and the id cache, `item.rs` the pure logic, `read.rs` and `write.rs` the commands. `tests/pm.rs` runs it against a stand-in `gh`.
- `tests/universe.rs` builds a three-repository universe and breaks each rule on purpose.
