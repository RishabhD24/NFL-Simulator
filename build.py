"""Concatenate src/ into dist/index.html (local testing) and dist/nfl-simulator-artifact.html (published)."""
import os
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
D = os.path.join(os.path.dirname(S), 'dist')
FILES = ['data.js', 'profiles.js', 'rosters.js', 'trades.js', 'gm_data.js', 'coaches.js', 'projection.js', 'core.js', 'field.js', 'season.js', 'draft.js', 'coach.js', 'gm.js', 'main.js']
js = ''.join(f'<script>\n{open(os.path.join(S, f)).read()}\n</script>\n' for f in FILES)
page = open(os.path.join(S, 'page.html')).read().replace('<!--SCRIPTS-->\n', js)
os.makedirs(D, exist_ok=True)
open(os.path.join(D, 'nfl-simulator-artifact.html'), 'w').write(page)
open(os.path.join(D, 'index.html'), 'w').write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>\n' + page + '</body></html>\n')
print('ok', len(page))
