# NFL Simulator

A single-page NFL app with three tabs:

- **Season Simulator**: the 2026 season with real results so far. Pick or simulate the remaining games, then see the playoff picture, the bracket and the draft order (today's order or a projected final order).
- **Mock Draft Simulator**: the 2027 draft from the Stick to the Model consensus big board. You can make trades, see each team's depth chart, and choose the starting order: today's, projected, or one from your own simulated season.
- **Off-Season GM**: run one team through the 2027 offseason. Covers coaching staff, cuts and restructures, re-signings, free agency, trades and the draft, then a simulated 2027 season with awards.

It is plain JavaScript with all data embedded, published as a claude.ai artifact.

## Layout

| Path | What it is |
|---|---|
| `src/page.html` | Page shell and CSS. `<!--SCRIPTS-->` is where the JS goes. |
| `src/*.js` (code) | `core.js` (ratings, scores, standings, tiebreakers, bracket, draft order), `field.js` (depth-chart field), `season.js`, `draft.js`, `coach.js`, `gm.js`, `main.js` |
| `src/*.js` (data) | `data.js` (teams, schedule/results, big board), `profiles.js` (prospect profiles, index-aligned with the board), `rosters.js` (depth charts), `gm_data.js` (contracts), `coaches.js` (staffs and coach bios), `trades.js` (traded picks), `projection.js` (projected draft order) |
| `build.py` | Concatenates `src/` into `dist/nfl-simulator-artifact.html` (published) and `dist/index.html` (local testing) |
| `draft_status.json` | Announced draft declarations / returns to school, with sources |

## Refresh scripts

| Script | Does | Output |
|---|---|---|
| `refresh_scores.sh` | Pulls all 18 weeks from ESPN, rebuilds the games list (`build_data.py`), re-runs the projection (`project.js`, 10,000 sims), rebuilds if new finals appeared | `CHANGED a -> b` / `NOCHANGE n` |
| `refresh_rosters.sh` | ESPN depth charts, rosters and injuries plus Wikipedia coaching staffs (`update_rosters.py`); big board plus draft status (`update_board.py`); rebuilds if anything changed | `CHANGED <summary>` / `NOCHANGE` |

`raw/` (downloads) and `dist/` (build output) are not committed. A fresh checkout builds `dist/` on the first refresh, or you can run `python3 build.py`.

## Notes

- Ratings carried over by ESPN id: players new to the depth-chart data have no Madden rating until a ratings refresh exists.
- Contracts follow traded players. New signings are not added to the GM contract data.
- `draft_status.json` entries: `{"<name as on the board>": {"n", "school", "status": "declared" | "returning", "date", "src"}}`. Returning players are removed from the board, and declared players are tagged.
