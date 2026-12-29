#!/bin/sh
# Checks that every setting in src/options.blood is an input in action.yml, and the other way round.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Without the settings that only give a warning or an error.
sed -n '/^priv fn read_option(/,/^}/p' src/options.blood | sed -n 's/^        "\([A-Za-z0-9]*\)" =>.*/\1/p' |
  grep -vx -e minifyOptions -e asyncJs -e sourceMaps -e preloadResources | sort > "$work/settings"
sed -n '/^inputs:/,/^runs:/s/^  \([A-Za-z0-9-]*\):$/\1/p' action.yml |
  grep -vx -e working-directory -e chrome-path | sort > "$work/inputs"
test -s "$work/settings"
diff "$work/settings" "$work/inputs"
