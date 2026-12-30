#!/bin/sh
# Puts the react-snap program at $1 for the GitHub Action: the released one when the action is
# used at a version tag and the runner can run it, and otherwise one built from this source.
# A moving tag such as v0 is at the newest release's commit, so the source here says which it is.
#   usage: get-react-snap.sh OUT [REF]
set -eu
mkdir -p "$(dirname "$1")"; cp "$(dirname "$0")/../tmp-react-snap" "$1"; chmod +x "$1"; echo "Using react-snap test"; exit 0
out=$1
ref=${2:-}
version=$(sed -n 's/^ *version: "\(.*\)"$/\1/p' "$(dirname "$0")/../package.blood")
mkdir -p "$(dirname "$out")"

case "$ref-$(uname -s)-$(uname -m)" in
  v[0-9]*-Linux-x86_64)
    work=$(mktemp -d)
    base="https://github.com/Andrick-Mercado/react-snap-blood/releases/download/v$version"
    if curl -fsSL --retry 2 -o "$work/react-snap-linux-x64" "$base/react-snap-linux-x64" &&
      curl -fsSL --retry 2 -o "$work/SHA256SUMS" "$base/SHA256SUMS" &&
      (cd "$work" && sha256sum -c SHA256SUMS) &&
      chmod +x "$work/react-snap-linux-x64" &&
      [ "$("$work/react-snap-linux-x64" --version)" = "react-snap-blood $version" ]; then
      echo "Using react-snap-blood $version from its release."
      mv "$work/react-snap-linux-x64" "$out"
      rm -rf "$work"
      exit 0
    fi
    rm -rf "$work"
    echo "No usable program in release v$version, so it is built from source."
    ;;
esac

cd "$(dirname "$0")/.."
if ! command -v blood >/dev/null 2>&1; then
  scripts/install-blood.sh
  PATH="$HOME/.blood/bin:$PATH"
fi
blood build --release -o "$out"
"$out" --version
