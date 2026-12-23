#!/usr/bin/env bash
#
# Merges an upstream release tag into the current branch, keeps upstream's
# workflows out and records the new tag in UPSTREAM.md.
#
#   .github/c2c/sync-upstream.sh v3.41.0
set -euo pipefail

tag="${1:?usage: sync-upstream.sh <tag>}"
upstream="${UPSTREAM_URL:-https://github.com/Openpanel-dev/openpanel.git}"
cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "commit or stash your changes first" >&2
  exit 1
fi

git fetch --no-tags "$upstream" "refs/tags/$tag"
commit="$(git rev-parse 'FETCH_HEAD^{commit}')"

# A conflict is expected where upstream edited a workflow deleted here; the
# removal below settles those, and anything left stops the sync.
git merge --no-ff --no-commit "$commit" || true

git ls-files -- .github/workflows | { grep -v '^\.github/workflows/c2c-' || true; } | sort -u |
  while read -r workflow; do git rm -q -f -- "$workflow"; done

if [ -n "$(git diff --name-only --diff-filter=U)" ]; then
  echo "resolve these conflicts, then update UPSTREAM.md and commit:" >&2
  git diff --name-only --diff-filter=U >&2
  exit 1
fi

sed -e "s/^- Tag: .*/- Tag: \`$tag\`/" -e "s/^- Commit: .*/- Commit: \`$commit\`/" UPSTREAM.md >UPSTREAM.md.new
mv UPSTREAM.md.new UPSTREAM.md
git add UPSTREAM.md
git commit -q -m "chore: sync openpanel $tag"
echo "synced $tag ($commit). Review, push, then run the 'c2c images' workflow."
