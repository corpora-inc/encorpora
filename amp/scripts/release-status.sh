#!/usr/bin/env bash
# What AMP runs, and what it would run next. Public API and health endpoints
# only: no cluster access, no secrets. Uses an authenticated `gh` when there is
# one (higher rate limit), otherwise anonymous GitHub API requests.
#
# Usage: amp/scripts/release-status.sh [--json]
#   --json prints the same facts as one JSON object (the AMP production check
#   reads it); see `json` at the end.
#   Env: AMP_PROD_URL (default https://amp.corpora.inc),
#        AMP_STAGE_URL (default https://amp-stage.corpora.inc),
#        AMP_STATUS_SCAN (release commits searched for the newest green;
#        default 30 with gh, 12 anonymously)
#
# A release commit is a main commit that touches a directory the images are
# built from. ../release-inputs.txt lists them; the deploy poll reads the same
# file.
#
# "Green" is the deploy rule (docs/deployment.md, Releases): some run of the CI
# workflow on that commit concluded `amp` and `ci-gate`
# SUCCESS at their latest attempt. Cancelled, superseded, skipped or missing
# runs are not green. One commit is judged by another: the merge queue lands a
# group of pull requests in one push, and CI runs on push only for its head,
# over the whole push. A commit with no CI result and no push run of its own
# takes the verdict of the head of its push: the nearest later main commit
# with a push run, if its pull request merged at the same moment and it comes
# before the next release commit (main's history is linear: same trees):
#   green (via b68d85f51ed4, same <the listed directories> trees)
# CI runs `amp` only for a push that changes what AMP's checks cover. A push
# run that passed `ci-gate` with no `amp` is `skipped`: CI passed it and said
# nothing about the app. A skipped commit that leaves this directory alone (a
# game) is green when `amp` passed the last time it ran. The release commits
# before it are asked, newest first, each for its push's run (its own, or the
# head of its push), and the first run that speaks decides:
#   green (amp passed in 5d1c0e77aa01)
#   held: amp failed in 5d1c0e77aa01
# `amp` passed there: green. It failed, is still running, or the run never
# finished: held, and the poll passes over the game. The run finished with a
# verdict and ran no `amp`: on another game, green or red, the commit before
# it is asked; on a commit that changes this directory (a film lesson), held,
# because CI checked nothing for a change to the app. As many are asked as
# are searched (AMP_STATUS_SCAN).
# A red or pending commit keeps its own verdict.
set -euo pipefail
repo=corpora-inc/encorpora
prod=${AMP_PROD_URL:-https://amp.corpora.inc}
stage=${AMP_STAGE_URL:-https://amp-stage.corpora.inc}
scan=${AMP_STATUS_SCAN:-}
required='["amp", "ci-gate"]'
# The check CI runs only for a push that changes what AMP's checks cover.
app_checks='["amp"]'
format=text
[ "${1:-}" != --json ] || format=json

# About two requests per commit searched: anonymous requests (60 an hour)
# search fewer.
if command -v gh > /dev/null && { [ -n "${GH_TOKEN:-}" ] || gh auth status > /dev/null 2>&1; }; then
  api() { gh api "$1"; }
  scan=${scan:-30}
else
  api() { curl --fail --silent --show-error --header "Accept: application/vnd.github+json" "https://api.github.com/$1"; }
  scan=${scan:-12}
fi

# The directories the images are built from, and how a stand-in is described.
inputs_file=$(cd "$(dirname "$0")/.." && pwd)/release-inputs.txt
[ -f "$inputs_file" ] || { echo "release-status: $inputs_file is missing: it lists the directories the images are built from" >&2; exit 1; }
inputs=()
while IFS= read -r line || [ -n "$line" ]; do
  line=$(tr -d '[:space:]' <<<"${line%%#*}")
  [ -z "$line" ] || inputs+=("$line")
done < "$inputs_file"
[ "${#inputs[@]}" -gt 0 ] || { echo "release-status: $inputs_file lists no directory" >&2; exit 1; }
# This directory first, listed or not: the app itself.
app=$(basename "$(dirname "$inputs_file")")
listed=("${inputs[@]}"); inputs=("$app")
for input in "${listed[@]}"; do [ "$input" = "$app" ] || inputs+=("$input"); done
touching=$(printf '%s/ ' "${inputs[@]}"); touching=${touching% }
if [ "${#inputs[@]}" -eq 1 ]; then same="same $touching tree"; else same="same $touching trees"; fi

# main's newest commits, then those touching each directory, as one list,
# newest first. The API lists one path at a time; main's own list gives the
# order (a commit older than its 100 is placed by date). `app` marks a commit
# that changes this directory.
slim='map({sha, date: .commit.committer.date, commit: {message: (.commit.message | split("\n")[0])}})'
main=$(api "repos/$repo/commits?sha=main&per_page=100" | jq -c "$slim")
commits=$({
  printf '%s\n' "$main"
  for input in "${inputs[@]}"; do api "repos/$repo/commits?sha=main&path=$input&per_page=100" | jq -c "$slim"; done
} | jq -cs '(.[0] | map(.sha)) as $order | (.[1] | map(.sha)) as $app
  | [.[1:][][]] | unique_by(.sha) | map(. + {at: (.sha as $s | $order | index($s)), app: (.sha as $s | $app | index($s) != null)})
  | (map(select(.at != null)) | sort_by(.at)) + (map(select(.at == null)) | sort_by(.date) | reverse)')
sha_at() { jq -r ".[$1].sha // empty" <<<"$commits"; }
subject() { jq -r --arg s "$1" '.[] | select(.sha == $s) | .commit.message | split("\n")[0] | if length > 60 then .[0:59] + "…" else . end' <<<"$commits"; }
index_of() { jq -r --arg s "$1" '[.[].sha] | index($s) // empty' <<<"$commits"; }
# amp_index_of <sha>: index_of, or for a main commit that is no release commit
# (a manual deploy of main's head) the newest release commit before it: same trees.
amp_index_of() {
  jq -r --arg s "$1" --argjson amp "$(jq -c '[.[].sha]' <<<"$commits")" '
    [.[].sha] | index($s) as $i | if $i == null then empty
    else first(.[$i:][] as $c | $amp | index($c) // empty) end' <<<"$main"
}
# later <sha> [push]: the main commits after it up to the next release commit
# (with `push`: whatever they change), nearest first, at most 10 (a merge
# queue push holds at most 5).
later() {
  local i next=""
  i=$(index_of "$1")
  [ -n "$i" ] || return 0
  if [ -z "${2:-}" ] && [ "$i" -gt 0 ]; then next=$(sha_at $((i - 1))); fi
  api "repos/$repo/compare/$1...main?per_page=10" |
    jq -r --arg next "$next" '[.commits[].sha] | (index($next) // length) as $n | .[0:$n][]'
}

# verdict <sha>: three fields, tabs between. "green", or "red: …", "pending: …",
# "skipped: …", "not run: …". When green, the time it went green (its later
# required check). What its push run said of `amp`: passed, failed, pending,
# none (the run finished with a verdict and ran no `amp`), not run.
verdict() {
  local runs suite results suites='[]'
  runs=$(api "repos/$repo/actions/runs?head_sha=$1&per_page=20" |
    jq -c '[.workflow_runs[] | select(.name == "CI") | {suite: .check_suite_id, status, event}]')
  [ "$(jq length <<<"$runs")" -gt 0 ] || { printf 'not run: no CI run\t\tnot run\n'; return; }
  for suite in $(jq -r '.[].suite' <<<"$runs"); do
    results=$(api "repos/$repo/check-suites/$suite/check-runs?filter=latest&per_page=100" |
      jq -c --argjson required "$required" '[.check_runs[] | select(.name as $n | $required | index($n))
        | {name, result: (.conclusion // .status), at: .completed_at}]')
    suites=$(jq -c --arg s "$suite" --argjson results "$results" --argjson runs "$runs" \
      '. + [($runs[] | select((.suite | tostring) == $s) | {event, status}) + {results: $results}]' <<<"$suites")
  done
  # A skipped `amp` job has no check of that name (GitHub leaves a name that is
  # an expression unevaluated), so `amp` is absent from a run that skipped it.
  # The queue's run never counts as a push: it reports `amp-quick`.
  jq -r --argjson required "$required" --argjson app "$app_checks" '
    ["failure", "timed_out", "startup_failure", "action_required"] as $bad
    | def has($names; $which): [.results[] | select(.result as $r | $which | index($r)) | .name] as $got
        | all($names[]; . as $n | $got | index($n));
      def without($names): all(.results[]; (.name as $n | $names | index($n) | not) or .result == "skipped");
    [.[] | select(.event == "push")] as $pushes
    | (if any($pushes[]; .status == "completed" and has($app; ["success"])) then "passed"
       elif any($pushes[].results[]; (.name as $n | $app | index($n)) and (.result as $r | $bad | index($r))) then "failed"
       elif any($pushes[]; .status != "completed") then "pending"
       elif any($pushes[]; without($app) and has($required - $app; ["success"] + $bad)) then "none"
       else "not run" end) as $ran
    | ([.[].results[] | select(.result as $r | $bad | index($r)) | "\(.name) \(.result | gsub("_"; " "))"] | unique) as $failed
    | ([.[] | select(has($required; ["success"]))][0]) as $green
    | ([$pushes[] | select(.status == "completed" and without($app) and has($required - $app; ["success"])
         and all(.results[]; .result == "success" or .result == "skipped"))][0]) as $skipped
    | (if $green then "green\t\([$green.results[].at] | max)"
       elif ($failed | length) > 0 then "red: \($failed | join(", "))\t"
       elif any(.[]; .status != "completed")
         or any(.[].results[]; .result | IN("queued", "in_progress", "pending", "waiting", "requested"))
         then "pending: CI running or queued\t"
       elif $skipped then "skipped: CI ran no \($app | join(", ")) check; the rest passed\t\([$skipped.results[].at // empty] | max // "")"
       else "not run: cancelled, skipped or superseded\t" end) + "\t" + $ran' <<<"$suites"
}
# merged <sha>: when its pull request merged. pushed <sha>: CI ran for a push of it.
merged() { api "repos/$repo/commits/$1/pulls" | jq -r 'map(select(.merged_at))[0].merged_at // empty'; }
pushed() { api "repos/$repo/actions/runs?head_sha=$1&event=push&per_page=20" | jq -e 'any(.workflow_runs[]; .name == "CI")' > /dev/null; }
# field <n> <line>: the nth tab-separated field (an empty one counts).
field() { cut -f "$1" <<<"$2"; }
# judge <sha>: its verdict and the time it went green. A skipped commit that
# leaves this directory alone is green when `amp` passed the last time it ran,
# and held otherwise (the header).
judge() {
  local own text at i under line via names
  own=$(judge_own "$1")
  text=$(field 1 "$own") at=$(field 2 "$own")
  i=$(index_of "$1")
  # CI ran no `amp` for a change to this directory: skipped, no release.
  if [[ $text != skipped* ]] || [ -z "$i" ] || [ "$(jq -r ".[$i].app" <<<"$commits")" = true ]; then
    printf '%s\t%s\n' "$text" "$at"; return
  fi
  names=$(jq -r 'join(", ")' <<<"$app_checks")
  # The release commits before it, newest first, as many as are searched.
  for under in $(jq -r --argjson i "$i" --argjson n "$scan" '.[$i + 1:$i + 1 + $n][].sha' <<<"$commits"); do
    line=$(judge_own "$under" push)
    via=$(field 4 "$line")
    case "$(field 3 "$line")" in
      passed) printf 'green (%s passed in %s%s)\t%s\n' "$names" "${under:0:12}" "${via:+ ($via)}" "$at" ;;
      none)
        # A game, like this one: the commit before it is asked.
        [ "$(jq -r --arg s "$under" '.[] | select(.sha == $s) | .app' <<<"$commits")" = true ] || continue
        printf 'held: %s/ changed in %s, and CI ran no %s check for it\t\n' "$app" "${under:0:12}" "$names" ;;
      failed) printf 'held: %s failed in %s%s\t\n' "$names" "${under:0:12}" "${via:+, $via}" ;;
      pending) printf 'held: CI is running for %s\t\n' "${under:0:12}" ;;
      *) printf 'held: no finished CI run for %s\t\n' "${under:0:12}" ;;
    esac
    return
  done
  # No run to ask is no evidence that `amp` passed.
  printf 'held: no %s run in the release commits before it\t\n' "$names"
}
# judge_own <sha> [push]: four fields: verdict's three, or for a commit inside
# a push those of the push's head, and then how the head is named. With `push`
# the question is what its push's run said, not whether this commit may
# deploy: the head answers whatever else the push changed.
judge_own() {
  local own other standin push how=$same
  [ -z "${2:-}" ] || how="the head of its push"
  own=$(verdict "$1")
  if [[ $own != "not run"* ]] || pushed "$1"; then printf '%s\t\n' "$own"; return; fi
  push=$(merged "$1")
  for standin in $(later "$1" "${2:-}"); do
    [ -n "$push" ] && [ "$(merged "$standin")" = "$push" ] || break
    pushed "$standin" || continue
    other=$(verdict "$standin")
    [[ $other == "not run"* ]] && break
    if [[ $other == green$'\t'* ]]; then printf 'green (via %s, %s)' "${standin:0:12}" "$how"
    else printf '%s, via %s, %s' "$(field 1 "$other")" "${standin:0:12}" "$how"; fi
    printf '\t%s\t%s\tvia %s, %s\n' "$(field 2 "$other")" "$(field 3 "$other")" "${standin:0:12}" "$how"
    return
  done
  printf '%s\t\n' "$own"
}

# health <base url>: "<commit> <builtAt>", or "- -" when the release reports none.
health() {
  curl --fail --silent --max-time 15 "$1/api/v1/health" |
    jq -r '"\(.commit // "-") \(.builtAt // "-")"' 2> /dev/null || echo "? ?"
}

head_sha=$(sha_at 0)
IFS=$'\t' read -r head_verdict head_green_at < <(judge "$head_sha")
green_sha="" green_verdict="" green_at=""
if [[ $head_verdict == green* ]]; then green_sha=$head_sha green_verdict=$head_verdict green_at=$head_green_at; else
  for ((i = 1; i < scan; i++)); do
    sha=$(sha_at "$i"); [ -n "$sha" ] || break
    IFS=$'\t' read -r v at < <(judge "$sha")
    if [[ $v == green* ]]; then green_sha=$sha green_verdict=$v green_at=$at; break; fi
  done
fi

# behind <env> <commit>: sets `line`, and `lag` (release commits behind green;
# negative when ahead of it, empty when unknown).
behind() {
  local live=$2 i g
  lag=""
  i=$(amp_index_of "$live")
  if [ -z "$i" ]; then
    line="$1 runs a commit outside the newest release commits on main (or not on main)."
    return
  fi
  if [ -z "$green_sha" ]; then line="$1 is $i release commits behind main; no green commit to compare."; return; fi
  g=$(index_of "$green_sha")
  lag=$((i - g))
  if [ "$i" -ge "$g" ]; then line="$1 is $i release commits behind main and $((i - g)) behind green."
  else line="$1 is $i release commits behind main and $((g - i)) ahead of green: it runs an unverified commit."; fi
}
row() { printf '%-13s %-13s %s\n' "$1" "$2" "$3"; }
summary=() rows=() envs='{}'
for env in prod stage; do
  if [ "$env" = prod ]; then url=$prod; else url=$stage; fi
  read -r commit built < <(health "$url")
  lag="" line=""
  case "$commit" in
    "?") rows+=("$(row "$env" "unreachable" "$url")"); line="$env is unreachable." ;;
    "-") rows+=("$(row "$env" "unknown" "$url reports no build commit (image predates commit stamping)")") ;;
    *) rows+=("$(row "$env" "${commit:0:12}" "built $built · $url")"); behind "$env" "$commit" ;;
  esac
  [ -z "$line" ] || summary+=("$line")
  envs=$(jq -c --arg env "$env" --arg url "$url" --arg commit "$commit" --arg built "$built" --arg lag "$lag" \
    '.[$env] = {url: $url, commit: (if $commit | IN("?", "-") then null else $commit end),
      built: (if $built | IN("?", "-") then null else $built end), reachable: ($commit != "?"),
      behind_green: (if $lag == "" then null else ($lag | tonumber) end)}' <<<"$envs")
done

if [ "$format" = json ]; then
  jq -n --arg head "$head_sha" --arg head_verdict "$head_verdict" --arg green "$green_sha" \
    --arg green_verdict "$green_verdict" --arg green_at "$green_at" --argjson envs "$envs" \
    --argjson scan "$scan" '{main_head: $head, head_verdict: $head_verdict, scan: $scan,
      green: (if $green == "" then null else {commit: $green, verdict: $green_verdict,
        at: (if $green_at == "" then null else $green_at end)} end)} + $envs'
  exit
fi

echo "AMP release status: $repo main, commits touching $touching"
echo
row "main head" "${head_sha:0:12}" "$head_verdict · $(subject "$head_sha")"
via=${green_verdict#green}
if [ -n "$green_sha" ]; then row "newest green" "${green_sha:0:12}" "${via:+${via# } · }$(subject "$green_sha")"
else row "newest green" "none" "in the newest $scan release commits; production holds"; fi
printf '%s\n' "${rows[@]}"
echo
[ "${#summary[@]}" -eq 0 ] || printf '%s\n' "${summary[@]}"
