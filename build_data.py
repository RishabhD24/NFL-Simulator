"""Rebuild the games list in src/data.js from the ESPN scoreboard files in raw/week*.json.
Everything else in NFL_DATA (teams, logos, divisions, prospects) is kept as is."""
import json, glob, os, datetime
H = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(H, 'src', 'data.js')
s = open(P).read()
D = json.loads(s[s.index('=') + 1:].rstrip().rstrip(';'))
old = {g['id']: g for g in D['games']}
games = []
for f in sorted(glob.glob(os.path.join(H, 'raw', 'week*.json')), key=lambda x: int(x.split('week')[-1].split('.')[0])):
    w = int(f.split('week')[-1].split('.')[0])
    for e in json.load(open(f)).get('events', []):
        c = e['competitions'][0]
        side = {x['homeAway']: x for x in c['competitors']}
        h, a = side['home']['team']['abbreviation'], side['away']['team']['abbreviation']
        if h not in D['teams'] or a not in D['teams']: continue
        g = {'id': e['id'], 'w': w, 'd': e['date'], 'h': h, 'a': a, 'n': 1 if c.get('neutralSite') else 0}
        if e['status']['type']['completed']:
            g.update(hs=int(side['home']['score']), as_=int(side['away']['score']), f=1)
            g['as'] = g.pop('as_')
        games.append(g)
if len(games) < len(old) * 0.9:  # a partial download: keep the old schedule rather than lose games
    raise SystemExit(f'only {len(games)} games parsed (had {len(old)}); not writing')
games.sort(key=lambda g: (g['w'], g['d'], g['id']))
D['games'] = games
D['asOf'] = datetime.date.today().isoformat()
open(P, 'w').write('window.NFL_DATA=' + json.dumps(D, separators=(',', ':')) + ';')
print(len(games), sum(1 for g in games if g.get('f')))
