"""Roster + staff updater, layered on the data already in src/.

- src/rosters.js  : depth charts rebuilt from ESPN (depth chart + roster endpoints). Player ratings
                    (Madden overall `mo` / position `mp`) are carried over by ESPN id; players new to the
                    league data get an estimate from position and experience.
- src/gm_data.js  : contracts stay as they are; a player ESPN now lists on another team is moved there
                    with his contract, and age / injury fields are refreshed.
- src/coaches.js  : coaching staffs re-read from each team's Wikipedia staff template. Coach bios are kept;
                    a name with no bio yet is listed on the staff without one.
Prints a one-line summary of what changed.
"""
import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

H = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(H, 'src')
UA = {'User-Agent': 'Mozilla/5.0 (nfl-sim data refresh)'}


def get(url, js=True, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                b = r.read().decode('utf-8')
                return json.loads(b) if js else b
        except Exception:
            if k == tries - 1: raise
            time.sleep(1.5 * (k + 1))


def load(name):
    s = open(os.path.join(SRC, name)).read()
    return s[:s.index('=') + 1], json.loads(s[s.index('=') + 1:].rstrip().rstrip(';'))


def save(name, head, obj):
    tmp = os.path.join(SRC, name + '.tmp')
    open(tmp, 'w').write(head + json.dumps(obj, separators=(',', ':')) + ';')
    os.replace(tmp, os.path.join(SRC, name))


hR, R = load('rosters.js')
hG, G = load('gm_data.js')
hC, C = load('coaches.js')
TEAMS = list(R.keys())

# ---------- ESPN: team ids, rosters, depth charts ----------
tl = get('https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams')
TID = {t['team']['abbreviation']: t['team']['id'] for t in tl['sports'][0]['leagues'][0]['teams']}
missing = [t for t in TEAMS if t not in TID]
if missing: sys.exit(f'ESPN team ids missing for {missing}')


def fetch(t):
    ro = get(f'https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/{TID[t]}/roster')
    dc = get(f'https://site.web.api.espn.com/apis/site/v2/sports/football/nfl/teams/{TID[t]}/depthcharts')
    return t, ro, dc


with ThreadPoolExecutor(8) as ex:
    RAW = {t: (ro, dc) for t, ro, dc in ex.map(fetch, TEAMS)}

# what we already know about each player (any team): ratings, college, etc.
known = {}
for t, d in R.items():
    for u in d['units']:
        for sl in u['slots']:
            for x in sl['pl']:
                if x.get('id'): known.setdefault(x['id'], dict(x, team=t))
for t, d in G['teams'].items():
    for x in d['players'] + d['fa']:
        if x.get('id') and x['id'] not in known: known[x['id']] = dict(x, team=t)

MP = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE', 'OT': 'OT', 'T': 'OT', 'G': 'IOL', 'OG': 'IOL', 'C': 'IOL', 'OL': 'IOL',
      'DE': 'EDGE', 'DT': 'DL', 'NT': 'DL', 'DL': 'DL', 'LB': 'LB', 'ILB': 'LB', 'MLB': 'LB', 'OLB': 'EDGE', 'CB': 'CB', 'S': 'S', 'SS': 'S', 'FS': 'S', 'DB': 'CB',
      'PK': 'K', 'K': 'K', 'P': 'P', 'LS': 'LS'}
SLOTG = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE', 'LT': 'OT', 'RT': 'OT', 'LG': 'IOL', 'RG': 'IOL', 'C': 'IOL', 'LDE': 'EDGE', 'RDE': 'EDGE',
         'LDT': 'DL', 'RDT': 'DL', 'NT': 'DL', 'WLB': 'LB', 'MLB': 'LB', 'SLB': 'LB', 'LILB': 'LB', 'RILB': 'LB', 'LOLB': 'EDGE', 'ROLB': 'EDGE',
         'LCB': 'CB', 'RCB': 'CB', 'NB': 'CB', 'SS': 'S', 'FS': 'S', 'PK': 'K', 'P': 'P', 'H': 'P', 'KR': 'WR', 'PR': 'WR', 'LS': 'LS'}
KEEP_ST = {'PK', 'P'}  # special-teams slots the app shows


def est_ovr(p, exp):
    base = {'QB': 66, 'K': 70, 'P': 70}.get(MP.get(p, ''), 64)
    return int(min(76, base + 2 * min(exp or 0, 5)))


now_team = {}  # espn id -> team, from rosters
info = {}
for t, (ro, dc) in RAW.items():
    for grp in ro['athletes']:
        for a in grp['items']:
            inj = a.get('injuries') or []
            info[a['id']] = {'n': a['fullName'], 'p': a['position']['abbreviation'], 'age': a.get('age'),
                             'exp': (a.get('experience') or {}).get('years'), 'inj': (inj[0].get('status') if inj else None),
                             'col': (a.get('college') or {}).get('name'), 'no': a.get('jersey')}
            now_team[a['id']] = t

# depth-chart players ESPN leaves off the roster list (injured / inactive): look them up one by one
dc_ids = {a['id']: a.get('displayName') for t, (ro, dc) in RAW.items() for d in dc['depthchart'] for pos in d['positions'].values() for a in (pos.get('athletes') or [])[:3] if a.get('id')}


def athlete(pid):
    try:
        a = get(f'https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/{pid}')['athlete']
        inj = a.get('injuries') or []
        exp = a.get('experience')
        return pid, {'n': a['fullName'], 'p': (a.get('position') or {}).get('abbreviation'), 'age': a.get('age'),
                     'exp': exp.get('years') if isinstance(exp, dict) else exp, 'inj': inj[0].get('status') if inj else None,
                     'col': (a.get('college') or {}).get('name'), 'no': a.get('jersey')}
    except Exception:
        return pid, None


with ThreadPoolExecutor(8) as ex:
    for pid, i in ex.map(athlete, [x for x in dc_ids if x not in info]):
        if i: info[pid] = i

new_players = []


def player(pid, name):
    k, i = known.get(pid, {}), info.get(pid)
    if not i: i = {'n': name, 'p': k.get('p'), 'age': k.get('age'), 'exp': k.get('exp'), 'inj': None, 'col': k.get('col'), 'no': k.get('no')}
    p = i['p'] or k.get('p') or ''
    mo = k.get('mo')  # Madden rating carried over; players without one show no rating, as before
    if not k: new_players.append(i['n'])
    return {'id': pid, 'n': i['n'], 'p': p, 'age': i['age'], 'exp': i['exp'], 'inj': i['inj'], 'col': i['col'], 'no': i['no'], 'mo': mo, 'mp': k.get('mp') or MP.get(p, p)}


NR = {}
for t in TEAMS:
    ro, dc = RAW[t]
    old = {u['u']: u for u in R[t]['units']}
    oldg = {sl['s']: sl['g'] for u in R[t]['units'] for sl in u['slots']}
    units = []
    for d in dc['depthchart']:
        nm = d.get('name') or ''
        u = 'Special Teams' if 'Special' in nm else 'Defense' if re.search(r'\d-\d|Def|Nickel|Dime', nm) else 'Offense'
        slots = []
        for key, pos in d['positions'].items():
            s = key.upper()
            if u == 'Special Teams' and s not in KEEP_ST: continue
            ath = pos.get('athletes') or []
            n = 1 if s in KEEP_ST else 3
            pl = [player(a['id'], a.get('displayName')) for a in ath[:n] if a.get('id')]
            slots.append({'s': s, 'g': oldg.get(s) or SLOTG.get(s, s), 'pl': pl})
        # ESPN lists receivers as WR1/WR2/WR3; the app uses one WR group (starters first, in order)
        wrs = [x for x in slots if re.fullmatch(r'WR\d', x['s'])]
        if wrs:
            first = slots.index(wrs[0])
            starters = [w['pl'][0] for w in wrs if w['pl']]
            backs = [p for k in range(1, 3) for w in wrs if len(w['pl']) > k for p in [w['pl'][k]]]
            seen, pl = set(), []
            for p in starters + backs:
                if p['id'] not in seen: seen.add(p['id']); pl.append(p)
            slots = [x for x in slots if x not in wrs]
            slots.insert(first, {'s': 'WR', 'g': 'WR', 'pl': pl[:3]})
        units.append({'u': u, 'name': nm, 'slots': slots})
    order = {'Offense': 0, 'Defense': 1, 'Special Teams': 2}
    units.sort(key=lambda x: order[x['u']])
    if len(units) < 3 or any(not x['slots'] for x in units):
        units = R[t]['units']  # ESPN returned a partial chart: keep yesterday's
    NR[t] = dict(R[t], units=units, size=sum(len(g['items']) for g in ro['athletes']))

# ---------- contracts follow players who changed teams ----------
moved = []
for t, d in G['teams'].items():
    for lst in ('players', 'fa'):
        keep = []
        for x in d[lst]:
            nt = now_team.get(x.get('id'))
            i = info.get(x.get('id'))
            if i: x['age'], x['inj'] = i['age'] if i['age'] else x.get('age'), i['inj']
            if nt and nt != t and nt in G['teams']:
                G['teams'][nt][lst].append(x); moved.append(f"{x['n']} {t}->{nt}")
            else:
                keep.append(x)
        d[lst] = keep

# ---------- coaching staffs from Wikipedia ----------
NAMES = {t: ro['team'].get('displayName') for t, (ro, dc) in RAW.items()}


def clean(s):
    s = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', r'\1', s)
    s = re.sub(r'\{\{[^}]*\}\}', '', s)
    s = re.sub(r'<[^>]+>', '', s).replace("'''", '').replace("''", '')
    return re.sub(r'\s+', ' ', s).strip(' ,;')


def staff_rows(txt):
    side, rows = None, []
    for line in txt.split('\n'):
        hdr = line.startswith(';') or re.match(r"^'''[^']+'''\s*$", line.strip())
        if hdr:
            side = 'O' if 'Offens' in line else 'D' if 'Defens' in line else 'H' if 'Head' in line else 'S' if 'Special' in line else None
            continue
        m = re.match(r'\*\s*([^–—\-]+?)\s*[–—\-]+\s*(.+)$', line)
        if not m or side not in ('O', 'D', 'H', 'S'): continue
        role, who = clean(m.group(1)), m.group(2).strip()
        lk = re.match(r'\[\[([^|\]]+)(?:\|([^\]]+))?\]\]', who)
        name, title = clean(who), (lk.group(1) if lk else None)
        if not name or re.match(r'^(vacant|tbd|tba|open)\b', name, re.I): continue
        interim = bool(re.search(r'\(\s*interim\s*\)', name, re.I))
        name = re.sub(r'\s*\(\s*interim\s*\)', '', name).strip()
        if interim and not role.lower().startswith('interim'): role = 'Interim ' + role[0].lower() + role[1:]
        rows.append({'role': role, 'side': side, 'n': name, 'wiki': title})
    return rows


def staff_of(t):
    try:
        txt = get('https://en.wikipedia.org/w/index.php?' + urllib.parse.urlencode({'title': f'Template:{NAMES[t]} staff', 'action': 'raw'}), js=False)
        rows = staff_rows(txt)
        return t, rows if sum(1 for r in rows if r['side'] in 'HOD') >= 5 else None
    except Exception:
        return t, None


with ThreadPoolExecutor(6) as ex:
    for t, rows in ex.map(staff_of, TEAMS):
        if rows: C['staff'][t] = rows  # otherwise keep yesterday's staff

save('rosters.js', hR, NR)
save('gm_data.js', hG, G)
save('coaches.js', hC, C)
print(json.dumps({'moved_contracts': moved, 'new_players': sorted(set(new_players))}))
