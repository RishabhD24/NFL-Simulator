#!/usr/bin/env bash
# Quick score refresh: pull all 18 weeks from ESPN; rebuild only if new finals appeared.
# Prints "CHANGED <before> -> <after>" or "NOCHANGE <n>".
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p raw dist
[ -f dist/nfl-simulator-artifact.html ] || python3 build.py > /dev/null  # fresh checkout: build the page once
count() { node -e "global.window={};eval(require('fs').readFileSync('src/data.js','utf8'));console.log(window.NFL_DATA.games.filter(g=>g.f).length)"; }
before=$(count)
mkdir -p raw
for w in $(seq 1 18); do
  curl -sS --retry 3 "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=$w&limit=100" -o "raw/week$w.tmp" && mv "raw/week$w.tmp" "raw/week$w.json"
done
cp src/data.js raw/data_prev.js
python3 build_data.py > /dev/null
node project.js 10000 > /dev/null
after=$(count)
if [ "$after" != "$before" ]; then python3 build.py > /dev/null && echo "CHANGED $before -> $after"; else cp raw/data_prev.js src/data.js; echo "NOCHANGE $after"; fi
