#!/bin/bash
# Temporary: how often each build misses late content on this runner.
google-chrome --version; nproc
mkdir -p /tmp/b
cp -r . /tmp/prev && (cd /tmp/prev && git checkout -q 1850933 -- src && blood build --release -o /tmp/b/before)
blood build --release -o /tmp/b/after
for v in 0.3.0 0.4.0; do curl -fsSL -o /tmp/b/v$v https://github.com/Andrick-Mercado/react-snap-blood/releases/download/v$v/react-snap-linux-x64; done
chmod +x /tmp/b/*
one() { # build way
  d=$(mktemp -d); cp -r tests/examples/rest $d/build
  sed -i 's|^      const ways = {|      window.snapSaveState = () => { console.log("SAVE t=" + Math.round(performance.now()) + " timeline=" + Math.round(document.timeline.currentTime) + " " + document.getAnimations().map(a => a.playState + "/" + Math.round(a.currentTime) + "/" + a.startTime).join()); };\n&|' $d/build/index.html
  echo '{"reactSnap":{"crawl":false,"include":["/'$2'"],"puppeteerArgs":["--no-sandbox"]}}' > $d/package.json
  (cd $d && /tmp/b/$1 > log 2>&1)
  grep -q "all here</p>" $d/build/$2/index.html || echo "MISS $1 $2 $(grep -o 'SAVE.*' $d/log)"
  rm -rf $d
}
for way in move fade laterAnimation; do for b in v0.3.0 v0.4.0 before after; do for load in 1 4; do
  for j in $(seq $load); do (for k in 1 2 3 4 5 6; do one $b $way; done) & done > /tmp/out.$$ 2>&1; wait
  echo "$way $b load=$load: $(grep -c MISS /tmp/out.$$) missed of $((load * 6)) $(grep MISS /tmp/out.$$ | head -2 | tr '\n' ' ')"
done; done; done
