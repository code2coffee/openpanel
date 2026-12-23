# Registry helpers shared by the workflow steps. Source it, do not run it.

# Succeeds if the tag exists, fails if the registry says it does not, and exits
# on any other answer so an outage is never read as "free to write".
tag_exists() {
  local output
  if output="$(docker buildx imagetools inspect "$1" 2>&1)"; then
    return 0
  fi
  if grep -qiE 'not found|manifest unknown|name unknown' <<<"$output"; then
    return 1
  fi
  echo "$output" >&2
  exit 1
}

digest_of() {
  docker buildx imagetools inspect "$1" --format '{{json .Manifest}}' | jq -r .digest
}

revision_of() {
  docker buildx imagetools inspect "$1" --format '{{json .Image}}' |
    jq -r '.config.Labels."org.opencontainers.image.revision" // "unknown"'
}
