#!/usr/bin/env bash
# Rebuilds vendor/ear-engine from a pushed ear-engine commit.
#
#   scripts/sync-ear-engine.sh <sha>   build that commit and replace the vendored copy
#   scripts/sync-ear-engine.sh --check rebuild the recorded commit and fail if the copy differs
#
# EAR_ENGINE_DIR points at a local ear-engine checkout (default ../ear-engine). It is only read:
# the commit is exported with `git archive`, so its working tree and its dist/ stay untouched.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
engine="${EAR_ENGINE_DIR:-$root/../ear-engine}"
vendor="$root/vendor/ear-engine"

if [[ "${1:-}" == "--check" ]]; then
  sha="$(cat "$vendor/SOURCE_SHA")"
  mode=check
elif [[ -n "${1:-}" ]]; then
  sha="$(git -C "$engine" rev-parse --verify "$1^{commit}")"
  mode=sync
else
  echo "usage: $0 <sha> | --check" >&2
  exit 2
fi

# Only vendor commits that exist on GitHub, so anyone can rebuild the copy from the recorded sha.
if ! git -C "$engine" ls-remote origin | awk '{print $1}' | grep -qx "$sha"; then
  git -C "$engine" fetch --quiet origin
  if ! git -C "$engine" branch -r --contains "$sha" | grep -q .; then
    echo "ear-engine $sha is not pushed to origin; push it first" >&2
    exit 1
  fi
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
git -C "$engine" archive "$sha" packages/ear-engine LICENSE NOTICE | tar -x -C "$work"
pkg="$work/packages/ear-engine"

# The browser entry has no Node imports; cli.ts and node.ts are left out of the copy.
tsc="$engine/node_modules/.bin/tsc"
[[ -x "$tsc" ]] || { echo "missing $tsc (run npm install in $engine)" >&2; exit 1; }
ln -s "$engine/node_modules" "$pkg/node_modules"
"$tsc" -p "$pkg/tsconfig.json" --outDir "$work/out" --sourceMap false
rm -f "$work/out"/{cli,node}.{js,d.ts}

build="$work/vendor"
mkdir -p "$build"
cp -R "$work/out" "$build/dist"
cp "$work/LICENSE" "$work/NOTICE" "$build/"
echo "$sha" > "$build/SOURCE_SHA"
# The release tag on that commit as published on GitHub, if any, so a diagnostics file names the engine the way
# its changelog does. Read from origin, not local refs, so an unpushed tag never lands and every machine agrees.
tag="$(git -C "$engine" ls-remote --tags origin | awk -v s="$sha" '$1 == s { sub(/^refs\/tags\//, "", $2); sub(/\^\{\}$/, "", $2); print $2 }' | sort -uV | tail -1)"
[[ -z "$tag" ]] || echo "$tag" > "$build/SOURCE_TAG"
node -e '
  const src = require(process.argv[1]);
  const out = {
    name: src.name, version: src.version, license: src.license, type: "module",
    description: "Vendored build of ear-engine; regenerate with scripts/sync-ear-engine.sh",
    exports: { ".": src.exports["."] }, types: src.types, main: src.main,
  };
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
' "$pkg/package.json" > "$build/package.json"

if [[ "$mode" == check ]]; then
  if diff -r "$build" "$vendor" > /dev/null; then
    echo "vendor/ear-engine matches ear-engine $sha"
  else
    diff -r "$build" "$vendor" | head -20 >&2
    echo "vendor/ear-engine differs from a fresh build of $sha" >&2
    exit 1
  fi
else
  rm -rf "$vendor"
  mkdir -p "$(dirname "$vendor")"
  cp -R "$build" "$vendor"
  echo "vendored ear-engine $sha"
fi
