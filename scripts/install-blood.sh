#!/bin/sh
# Installs the Blood toolchain that package.blood names, from Blood's GitHub releases. Its
# installer checks the download against the release's SHA-256 sums.
set -eu
cd "$(dirname "$0")/.."
version=$(sed -n 's/^ *toolchain: "\(.*\)"$/\1/p' package.blood)
script=$(mktemp)
trap 'rm -f "$script"' EXIT
curl -fsSL --retry 3 -o "$script" "https://raw.githubusercontent.com/anomalyco/blood/v$version/tools/install/install.sh"
sh "$script" --version "$version"
