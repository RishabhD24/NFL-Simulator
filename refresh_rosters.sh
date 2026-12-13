#!/usr/bin/env bash
# Roster + staff refresh: ESPN depth charts/rosters/injuries, contracts follow moved players, Wikipedia coaching staffs.
# Rebuilds dist/ only if the data changed. Prints "CHANGED <summary>" or "NOCHANGE".
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p raw dist
[ -f dist/nfl-simulator-artifact.html ] || python3 build.py > /dev/null  # fresh checkout: build the page once
mkdir -p raw
sig() { cat src/rosters.js src/gm_data.js src/coaches.js src/data.js src/profiles.js | md5sum | cut -c1-12; }
before=$(sig)
cp src/rosters.js raw/rosters_prev.js; cp src/coaches.js raw/coaches_prev.js; cp src/gm_data.js raw/gm_prev.js
python3 update_rosters.py > raw/roster_update.json
python3 update_board.py > raw/board_update.json || echo '{"error":"board refresh failed; kept old board"}' > raw/board_update.json
after=$(sig)
if [ "$after" != "$before" ]; then
  python3 build.py > /dev/null
  mv=$(python3 -c "import json;m=json.load(open('raw/roster_update.json'))['moved_contracts'];print(('contracts moved: '+', '.join(m[:8])) if m else '')")
  bd=$(python3 -c "import json;b=json.load(open('raw/board_update.json'));p=[];p+=['board refresh failed'] if 'error' in b else [];p+=['returning to school (removed): '+', '.join(b['returning_removed'])] if b.get('returning_removed') else [];p+=['new in top 150: '+', '.join(b['new_in_top150'][:6])] if b.get('new_in_top150') else [];print(' | '.join(p))")
  echo "CHANGED $(python3 roster_diff.py raw/rosters_prev.js src/rosters.js raw/coaches_prev.js src/coaches.js)${mv:+ | $mv}${bd:+ | $bd}"
else echo "NOCHANGE"; fi
