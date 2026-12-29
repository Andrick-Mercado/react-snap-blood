#!/bin/sh
# Makes the site as it was before prerendering out of the published portfolio site, so that both
# versions can prerender it again without a .NET build. 200.html is the page the build made.
#   usage: unprerender.sh PUBLISHED PACKAGE_JSON OUT
set -eu
published=$1
settings=$2
out=$3
mkdir -p "$out/output"
cp -r "$published" "$out/output/wwwroot"
cp "$settings" "$out/package.json"
cd "$out/output/wwwroot"
rm -rf .git
mv 200.html index.html
rm -rf card 404.html
