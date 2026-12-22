#!/usr/bin/env bash
# Builds what GitHub Pages serves into the folder $1: the last version of main that passed the tests, and
# in pr-<number>/ a preview of each open pull request. Run by .github/workflows/publish.yml.
set -euo pipefail

out=$1
repo=$GITHUB_REPOSITORY

# The list of runs can be late: the version whose tests have just passed wins, unless a newer one is listed.
release=$(gh api "repos/$repo/actions/workflows/test.yml/runs?branch=main&event=push&status=success&per_page=1" --jq '.workflow_runs[0].head_sha // empty')
if [[ -n ${TESTED:-} ]] && { [[ -z $release ]] || git merge-base --is-ancestor "$release" "$TESTED"; }; then
  release=$TESTED
fi
if [[ -z $release ]]; then
  echo "::notice::No version of main has passed the tests yet: nothing to publish."
  exit 0
fi
pulls=$(gh api "repos/$repo/pulls?state=open&per_page=100" --jq '.[] | select(.head.repo.full_name == .base.repo.full_name) | "\(.number) \(.head.sha)"')
# The code built below has no use for it.
unset GH_TOKEN

build() { rm -rf dist && npm ci --no-audit --no-fund && npm run build; }

git checkout -q --detach "$release"
build
mkdir -p "$out"
cp -r dist/. "$out"

preview() {
  local number=$1 sha=$2
  git checkout -qf --detach "$release" || return 1
  # What the site would become. When the two conflict, the pull request alone is still worth a look.
  if ! git -c user.name=preview -c user.email=preview@localhost merge -q --no-edit "$sha"; then
    git merge --abort || true
    git checkout -qf --detach "$sha" || return 1
  fi
  VITE_PREVIEW=$number build || return 1
  # A branch older than the previews builds the real site, which must not run from this folder.
  grep -q "/speedcubing/pr-$number/" dist/index.html || return 1
  cp -r dist "$out/pr-$number"
}
while read -r number sha; do
  [[ -n $number ]] || continue
  # A broken pull request must not hold back the site or the other previews.
  if preview "$number" "$sha" </dev/null; then
    echo "::notice::Preview of PR $number: https://paul-mesnilgrente.com/speedcubing/pr-$number/"
  else
    echo "::warning::PR $number has no preview: its build failed."
  fi
done <<<"$pulls"

echo "ready=true" >> "$GITHUB_OUTPUT"
