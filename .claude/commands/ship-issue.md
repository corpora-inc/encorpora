---
description: Claim an issue, work it in an out-of-repo worktree, and land the PR
---

Ship one change end to end following the `trunk-pr` skill. Load it before you
start; it is the procedure, this is the trigger.

Target: $ARGUMENTS (an issue number, or a description of the change)

1. Claim exactly one issue and move it to Doing. WIP = 1.
2. Make the worktree as `trunk-pr` §0 and §3 say: `uni work <branch> encorpora`
   in the universe, `git worktree add` outside the repo elsewhere. Every later
   git call uses `git -C "$WT"` — the shell cwd resets between tool calls and a
   bare `cd repo && git` writes to the read-only primary checkout.
3. Implement. Stay in scope; note anything out of scope instead of touching it.
4. Verify. Run the real gates for what you touched and keep the output — the PR
   body needs it verbatim.
5. Commit (conventional, no emoji), push, `gh pr create` filling
   What / Why / Blast radius / Proof.
6. Review, unless the change is too small to be wrong: run the
   `adversarial-reviewer` agent over the branch and fix every HIGH finding.
7. If the session that started you said it merges, report the PR URL and stop.
   Otherwise merge it: `gh pr merge --squash --auto`.
8. Watch `gh pr view --json state` until it reads `MERGED`, clean up the
   worktree (`trunk-pr` §11) and report.
