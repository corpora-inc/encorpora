#!/bin/zsh
# local-review.sh <pr> [grok|codex|claude] [--post]
# Adversarial review of a pull request from this machine, on a CLI subscription (no API key).
# The reviewer reads the PR worktree read-only and writes findings; --post puts them on the PR as a comment.
# The worktree must already exist at ../wt/<head branch> or be given as REVIEW_WT.
set -e
pr=$1; who=${2:-grok}; post=${@[(r)--post]}
[ -z "$pr" ] && { echo "usage: local-review.sh <pr> [grok|codex|claude] [--post]"; exit 2; }
GH=corpora-inc/encorpora
REPO="$(dirname "$(cd "$(git rev-parse --git-common-dir)" && pwd -P)")"
meta=$(gh pr view $pr --repo $GH --json headRefName,headRefOid,baseRefName,title)
br=$(jq -r .headRefName <<<"$meta"); sha=$(jq -r .headRefOid <<<"$meta"); title=$(jq -r .title <<<"$meta")
WT=$(dirname "$REPO")/wt/$br
up=$(dirname "$REPO"); [ -f "$up/repos.toml" ] && WT=$(dirname "$up")/wt/$br/$(basename "$REPO")   # a worktree set (tools/universe)
WT=${REVIEW_WT:-$WT}
[ -d "$WT" ] || { echo "no worktree at $WT (set REVIEW_WT)"; exit 2; }
[ "$(git -C "$WT" rev-parse HEAD)" = "$sha" ] || { echo "worktree $WT is not at the PR head $sha"; exit 2; }
git -C "$WT" fetch -q origin main
base=$(git -C "$WT" merge-base origin/main HEAD)
out=${REVIEW_OUT:-${TMPDIR:-/tmp}/local-review-$pr-$who}; mkdir -p "$out"
cat > "$out/brief.md" <<BRIEF
You are an adversarial code reviewer for pull request #$pr ("$title") in the public repository $GH.
Your working directory is a checkout of the PR head ($sha). The change under review is exactly:

    git diff $base..HEAD

Read the diff file by file (git diff $base..HEAD --stat first, then per file). Read any other file you need.
DO NOT modify, create or delete any file, do not commit, do not push, do not run network commands. Report only.

Review through three lenses, and try hard to find what is wrong:
1. Correctness: logic errors, wrong data, broken references, anything that fails at run time, tests that prove nothing.
   For lesson-film screenplays (amp/film/lessons/*.json) check the mathematics line by line: every number spoken
   or written, every step, every answer; that what is said matches what is written on screen; and that each
   manifest entry (amp/src/content/films/manifest.json) points at the right film, skill and problem types.
2. Security: secrets, tokens, account details or private paths in a public repository; injection; unsafe defaults.
3. Compatibility: installed app versions and older clients must keep working (pack catalog floors, manifest shape,
   stored data, API contracts). Also reject self-imposed friction that cites no legal requirement.

Your final message must be Markdown in exactly this shape and nothing else:

## Verdict: PASS | BLOCK
(BLOCK only when there is at least one HIGH finding.)

## Findings
One bullet per finding: **HIGH|MEDIUM|LOW** \`path:line\` title. Then one or two sentences: what is wrong, the
evidence you read, and the fix. Write "None." when there are none. Do not pad with praise or summaries.

## What I read
One line: the files and how much of the diff you covered (it must be all of it; say so if it was not).
BRIEF
case $who in
  grok)   (cd "$WT" && grok -m grok-4.7 --reasoning-effort xhigh --prompt-file "$out/brief.md" --cwd "$WT" --always-approve --no-memory --disable-web-search \
            --rules "Read-only review. Never write, edit or delete a file. Never commit or push." > "$out/review.md" 2> "$out/err.log") ;;
  codex)  (cd "$WT" && codex exec -m gpt-6-astra -s read-only -c mcp_servers='{}' -o "$out/review.md" - < "$out/brief.md" > "$out/run.log" 2> "$out/err.log") ;;
  claude) (cd "$WT" && env -u ANTHROPIC_API_KEY claude -p --model claude-opus-5-5 --permission-mode plan --allowedTools "Read,Grep,Glob,Bash(git diff:*),Bash(git show:*),Bash(git log:*)" < "$out/brief.md" > "$out/review.md" 2> "$out/err.log") ;;
  *) echo "reviewer must be grok, codex or claude"; exit 2 ;;
esac
[ -s "$out/review.md" ] || { echo "the reviewer wrote nothing; see $out/err.log"; exit 1; }
# A CLI may print progress notes before its final message: keep the report from its last "## Verdict" heading on.
start=$(grep -n '^## Verdict' "$out/review.md" | tail -1 | cut -d: -f1)
[ -n "$start" ] || { echo "no verdict in $out/review.md"; exit 1; }
[ "$start" -gt 1 ] && { cp "$out/review.md" "$out/raw.md"; tail -n +$start "$out/raw.md" > "$out/review.md"; }
[ -n "$(git -C "$WT" status --porcelain)" ] && echo "WARNING: the reviewer left changes in $WT; inspect before trusting the review"
{ echo "### Local adversarial review: $who (subscription CLI, run from a maintainer's machine)"; echo "Head \`$sha\`, diff against \`${base:0:9}\`."; echo; cat "$out/review.md"; } > "$out/comment.md"
[ -n "$post" ] && gh pr comment $pr --repo $GH --body-file "$out/comment.md"
echo "review at $out/review.md"; grep -m1 '^## Verdict' "$out/review.md" || true
grep -q '^## Verdict: BLOCK' "$out/review.md" && exit 1 || exit 0
