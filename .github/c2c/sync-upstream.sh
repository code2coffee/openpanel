#!/usr/bin/env bash
#
# Merges an upstream release tag into the current branch, keeps upstream's
# workflows out and records the new tag in UPSTREAM.md.
#
#   .github/c2c/sync-upstream.sh v3.41.0
set -euo pipefail

OWN_WORKFLOWS=(
  .github/workflows/c2c-images.yml
  .github/workflows/c2c-upgrade-rehearsal.yml
)
FILE_LIST_HEADING='## Files that differ from upstream'

die() {
  echo "$*" >&2
  exit 1
}

tag="${1:?usage: sync-upstream.sh <tag>}"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "not a release tag: $tag"
upstream="${UPSTREAM_URL:-https://github.com/Openpanel-dev/openpanel.git}"
cd "$(git rev-parse --show-toplevel)"

[ -z "$(git status --porcelain --untracked-files=no)" ] || die "commit or stash your changes first"

# Read before the merge: the only files allowed to differ from the tag.
listed="$(sed -n "/^$FILE_LIST_HEADING\$/,\$p" UPSTREAM.md | sed -n 's/^- `\(.*\)`$/\1/p')"
[ -n "$listed" ] || die "UPSTREAM.md lists no files under '$FILE_LIST_HEADING'"

git fetch --no-tags "$upstream" "refs/tags/$tag"
commit="$(git rev-parse 'FETCH_HEAD^{commit}')"

# A conflict is expected where upstream edited a workflow deleted here, so the
# exit status alone says nothing: what matters is that the merge is under way.
git merge --no-ff --no-commit "$commit" || true
merging="$(git rev-parse -q --verify MERGE_HEAD || true)"
[ "$merging" = "$commit" ] || die "$tag ($commit) was not merged: it is already contained here, or git refused to start"

while IFS= read -r workflow; do
  [[ " ${OWN_WORKFLOWS[*]} " == *" $workflow "* ]] || git rm -q -f -- "$workflow"
done < <(git ls-files -- .github/workflows | sort -u)

conflicts="$(git diff --name-only --diff-filter=U)"
[ -z "$conflicts" ] || die "resolve these, compare with 'git diff --cached $commit', update UPSTREAM.md and commit:
$conflicts"

# Anything else that differs from the tag is a merge that went wrong.
unexpected=""
while IFS=$'\t' read -r status path; do
  [[ "$status" == D && "$path" == .github/workflows/* ]] && continue
  grep -qxF -- "$path" <<<"$listed" || unexpected+="$status $path"$'\n'
done < <(git diff --cached --no-renames --name-status "$commit")
[ -z "$unexpected" ] || die "differs from $tag and is not listed in UPSTREAM.md ('git merge --abort' to undo):
$unexpected"

sed -e "s/^- Tag: .*/- Tag: \`$tag\`/" -e "s/^- Commit: .*/- Commit: \`$commit\`/" UPSTREAM.md >UPSTREAM.md.new
mv UPSTREAM.md.new UPSTREAM.md
git add UPSTREAM.md
git commit -q -m "chore: sync openpanel $tag"
echo "synced $tag ($commit). Review, push, then run the 'c2c images' workflow."
