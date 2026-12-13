"""Draft big board refresh: Stick to the Model's 2027 consensus big board, plus draft-status tracking.

draft_status.json (kept by hand / by the daily news check) records announcements:
  {"<ESPN id or name>": {"n": "Name", "status": "declared" | "returning", "date": "YYYY-MM-DD", "src": "url"}}
Players who announced they are returning to school are removed from the board; declared players are flagged.
Prospect profiles (src/profiles.js) are index-aligned with the board, so they are re-aligned by ESPN id / name.
Prints a JSON summary.
"""
import html, json, os, re, sys, urllib.request

H = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(H, 'src')
STATUS = os.path.join(H, 'draft_status.json')


def load(name):
    s = open(os.path.join(SRC, name)).read()
    return s[:s.index('=') + 1], json.loads(s[s.index('=') + 1:].rstrip().rstrip(';'))


def save(name, head, obj):
    tmp = os.path.join(SRC, name + '.tmp')
    open(tmp, 'w').write(head + json.dumps(obj, separators=(',', ':')) + ';')
    os.replace(tmp, os.path.join(SRC, name))


def board():
    req = urllib.request.Request('https://sticktothemodel.com/draft/prospect-overview/big-board', headers={'User-Agent': 'Mozilla/5.0 (nfl-sim data refresh)'})
    h = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')
    out = []
    for m in re.finditer(r'<tr data-rank="(\d+)"([^>]*)>(.*?)</tr>', h, re.S):
        attrs, row = m.group(2), m.group(3)
        a = dict(re.findall(r'data-([a-z0-9]+)="([^"]*)"', attrs))
        nm = re.search(r'class="ent" data-ent="p:[^"]*">([^<]+)</a>', row)
        sub = re.search(r'<small class="nm-sub">([^<]+)</small>', row)
        img = re.search(r'/players/full/(\d+)\.png', row)
        if not nm or not sub: continue
        school = html.unescape(sub.group(1)).split('·')[-1].strip()
        try: g = float(a['model']); g = int(g) if g == int(g) else round(g, 1)
        except (KeyError, ValueError): g = None
        out.append({'rank': int(m.group(1)), 'n': html.unescape(nm.group(1)).strip(), 'p': {'IOZ': 'IOL', 'OL': 'IOL', 'OG': 'IOL', 'G': 'IOL', 'C': 'IOL'}.get(a.get('pos') or '', a.get('pos') or ''), 's': school,
                    'h': int(a['ht']) if a.get('ht', '').isdigit() else None, 'w': int(a['wt']) if a.get('wt', '').isdigit() else None,
                    'i': img.group(1) if img else '', 'g': g})
    out.sort(key=lambda x: x['rank'])
    return out


hD, D = load('data.js')
hP, PRO = load('profiles.js')
old = D['prospects']
status = json.load(open(STATUS)) if os.path.exists(STATUS) else {}
key = lambda x: x.get('i') or x['n']
st_of = lambda x: status.get(x.get('i') or '') or status.get(x['n'])

rows = board()
if len(rows) < 400: sys.exit(f'board parse returned only {len(rows)} prospects; keeping the old board')

prof = {key(x): PRO[k] if k < len(PRO) else {} for k, x in enumerate(old)}
new, removed = [], []
for r in rows:
    x = {k: r[k] for k in ('n', 'p', 's', 'h', 'w', 'i', 'g')}
    st = st_of(x)
    if st and st.get('status') == 'returning':
        removed.append(x['n']); continue
    if st and st.get('status') == 'declared': x['dc'] = 1
    new.append(x)

newPRO = [prof.get(key(x), {}) for x in new]
oldkeys = {key(x): k for k, x in enumerate(old)}
newkeys = {key(x): k for k, x in enumerate(new)}
added_top = [x['n'] for k, x in enumerate(new[:150]) if key(x) not in oldkeys]
dropped_top = [x['n'] for k, x in enumerate(old[:150]) if key(x) not in newkeys]
D['prospects'] = new
save('data.js', hD, D)
save('profiles.js', hP, newPRO)
print(json.dumps({'count': len(new), 'returning_removed': removed, 'declared': [x['n'] for x in new if x.get('dc')],
                  'new_in_top150': added_top, 'gone_from_top150': dropped_top,
                  'top5': [x['n'] for x in new[:5]]}))
