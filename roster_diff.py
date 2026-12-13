"""Summarize what changed between two builds: players who moved teams, and head coach / coordinator changes."""
import json, sys
def load(p):
    s = open(p).read(); return json.loads(s[s.index('=') + 1:].rstrip().rstrip(';'))
def players(r):
    out = {}
    for t, d in r.items():
        for u in d['units']:
            for sl in u['slots']:
                for x in sl['pl']:
                    if x.get('id'): out.setdefault(x['id'], (x['n'], t))
    return out
def staff(c):
    out = {}
    for t, l in c['staff'].items():
        for x in l:
            r = x['role'].lower()
            k = 'HC' if r in ('head coach', 'interim head coach') else 'OC' if 'offensive coordinator' in r else 'DC' if 'defensive coordinator' in r else None
            if k and (t, k) not in out: out[(t, k)] = x['n'] + (' (interim)' if r.startswith('interim') else '')
    return out
try:
    a, b = players(load(sys.argv[1])), players(load(sys.argv[2]))
    moves = [f"{b[i][0]} {a[i][1]}->{b[i][1]}" for i in b if i in a and a[i][1] != b[i][1]]
    sa, sb = staff(load(sys.argv[3])), staff(load(sys.argv[4]))
    keys = set(sa) | set(sb)
    coach = [f"{t} {k}: {sa.get((t, k), 'none')} -> {sb.get((t, k), 'vacant')}" for (t, k) in sorted(keys) if sa.get((t, k)) != sb.get((t, k))]
    parts = []
    if coach: parts.append('staff: ' + '; '.join(coach[:8]))
    if moves: parts.append(f"{len(moves)} players changed teams: " + ', '.join(moves[:8]))
    print(' | '.join(parts) or 'depth charts / injuries updated')
except Exception as e:
    print('data updated (diff unavailable: %s)' % e)
