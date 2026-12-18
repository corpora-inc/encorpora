#!/usr/bin/env bash
# SessionStart advisory for the encorpora monorepo. WARNS, NEVER BLOCKS.
# Nothing in .claude/ blocks anything — see .claude/README.md.
#
# Trunk-based development is the law here: worktree -> PR -> adversarial review
# -> squash-merge. Agents merge to main constantly, so a hook that can halt a
# session would halt every agent in the repo at once. Every path below ends at
# `exit 0`, and nothing here reads the network or walks a large tree.
#
# Cost budget: a few `git rev-parse` calls, one `git worktree list`, one `df`.
# Deliberately NO `du` — `corpan/corpan-app/src-tauri/target/` alone is ~148G
# and would take minutes to stat.

set -u

command -v git >/dev/null 2>&1 || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

common="$(git rev-parse --git-common-dir 2>/dev/null)" || exit 0
[ -n "${common}" ] || exit 0
common="$(cd "${common}" 2>/dev/null && pwd -P)" || exit 0

primary="$(dirname "${common}")"          # the primary (non-worktree) checkout
here="$(pwd -P)"
branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo HEAD)"
wt_root="$(dirname "${primary}")/wt"      # sibling of the repo, NOT inside it
new_at="${wt_root}/<branch>"
new_by="git -C ${primary} worktree add -b <branch> ${wt_root}/<branch> origin/main"
# In Corpora's universe (tools/universe) a worktree set sits beside the universe, one directory per repository.
if [ -f "$(dirname "${primary}")/repos.toml" ]; then
  universe="$(dirname "${primary}")"
  wt_root="$(dirname "${universe}")/wt"
  new_at="${wt_root}/<branch>/$(basename "${primary}")"
  new_by="(cd ${universe} && uni work <branch> $(basename "${primary}"))"
fi
# On a machine that has the universe, a checkout outside it is for finishing work already under way.
elsewhere=""
if [ -z "${universe:-}" ]; then
  u="${CORPORA_UNIVERSE:-${HOME}/Code/corpora-inc/universe}"
  if [ -f "${u}/repos.toml" ] && [ -e "${u}/$(basename "${primary}")/.git" ]; then elsewhere="${u}"; fi
fi

printf 'worktree-guard\n'

# 1. The primary checkout on main is read-only by convention: it is the
#    reference tree everyone reads from and the one that gets fast-forwarded
#    after a merge. Editing it strands work outside any PR.
#
#    Match the whole tree, not just its root — a session is routinely opened
#    with a package subdirectory as the project dir (corpan/packs/<pack>), and
#    that is still the primary checkout.
case "${here}" in
  "${primary}"|"${primary}"/*) in_primary=1 ;;
  *) in_primary=0 ;;
esac

printf '  cwd %s  (branch %s)\n' "${here}" "${branch}"

if [ -n "${elsewhere}" ]; then
  printf '  ! this checkout is outside the universe (%s). New work starts there:\n' "${elsewhere}"
  printf '      cd %s && uni sync && uni work <branch> %s\n' "${elsewhere}" "$(basename "${primary}")"
  printf '    Finish what is already under way here. Start nothing new here.\n'
elif [ "${in_primary}" = 1 ] && [ "${branch}" = "main" ]; then
  printf '  ! inside the primary checkout on main (%s) — treat as READ-ONLY.\n' "${primary}"
  printf '    Work belongs in a worktree:\n'
  printf '      git -C %s fetch origin\n' "${primary}"
  printf '      %s\n' "${new_by}"
  printf '    Then drive it as `git -C %s ...` — a bare `cd <repo> && git`\n' "${new_at}"
  printf '    in a later tool call lands back here, because cwd resets between calls.\n'
fi

# 2. Worktree sprawl. Measured 2026-07-25: 35 registered, 27 of them nested
#    INSIDE the primary working directory (26 under .claude/worktrees/, 1 under
#    corpan/.claude/worktrees/). Nested worktrees bloat the tree every tool
#    call has to search and are trivially left behind; put new ones in wt_root.
wt_count="$(git worktree list 2>/dev/null | wc -l | tr -d ' ')"
nested="$(git worktree list 2>/dev/null | awk '{print $1}' | grep -c "^${primary}/")"
if [ "${wt_count:-0}" -gt 12 ]; then
  printf '  ! %s registered worktrees (%s nested inside the repo).\n' "${wt_count}" "${nested}"
  printf '    Prune yours when its PR merges, after the trunk-pr skill section 11 preflight.\n'
  printf '    Never force-remove a worktree; ignored local state can look clean.\n'
fi
if [ -z "${elsewhere}" ]; then printf '  new worktrees go OUTSIDE the repo: %s\n' "${new_at}"; fi

# 3. Disk. Measured 2026-07-25 on the founder machine:
#      corpan/                                179G
#      corpan/corpan-app/src-tauri/target/    148G  (the big one)
#      target/            (shared repo root)   52G
#      .claude/worktrees/                      36G
#    A fresh worktree is another ~9.7k files, and each `cargo build` in it
#    grows its own target/. Volume was 98% full (23Gi free) at that measurement.
avail="$(df -h . 2>/dev/null | awk 'NR==2 {print $4}')"
if [ -n "${avail:-}" ]; then
  printf '  disk %s free here. Rust targets are the whole story: src-tauri/target ~148G,\n' "${avail}"
  printf '    repo-root target/ ~52G, .claude/worktrees ~36G. Do not `cargo clean` blindly\n'
  printf '    (rebuilds cost ~an hour); do remove merged worktrees.\n'
fi

exit 0
