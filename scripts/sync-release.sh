#!/bin/sh
set -eu

fail() {
  echo "Deployment aborted. $1" >&2
  exit 1
}

check_checkout() {
  [ "$(git branch --show-current)" = release ] || fail "Switch to release first."
  changes=$(git status --porcelain --untracked-files=all) || fail "Cannot check Git status."
  [ -z "$changes" ] || fail "Clean tracked and untracked changes first."
}

check_checkout
echo "Fetching origin/release..."
git fetch origin release >/dev/null 2>&1 || fail "Check origin access and the remote release branch."
commit=$(git rev-parse --verify 'FETCH_HEAD^{commit}') || fail "Cannot resolve fetched release."
[ "$(git rev-parse --verify refs/remotes/origin/release 2>/dev/null)" = "$commit" ] ||
  fail "Check the origin fetch mapping. origin/release is stale or missing."
git merge --ff-only origin/release >/dev/null 2>&1 || fail "Resolve release divergence manually."
[ "$(git rev-parse HEAD)" = "$commit" ] || fail "Local release differs from the fetched commit. Check local commits."
check_checkout

# Load the deployment implementation only after the fast-forward.
exec node scripts/deploy-local.mjs "$commit"
