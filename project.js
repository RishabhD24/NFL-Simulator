/* Projected 2027 draft order: Monte Carlo of the rest of the 2026 season (and playoffs), run at build time.
   Team strength = margin-based rating with recent games weighted more (half-life HALF weeks).
   Writes src/projection.js -> window.NFL_PROJ.  Usage: node project.js [sims] */
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, 'src');
const SIMS = +process.argv[2] || 4000, HALF = 4, SEED = 20270424;

// seeded RNG, installed before core.js captures Math.random
let s = SEED >>> 0;
Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
global.window = {};
for (const f of ['data.js', 'trades.js', 'core.js']) eval(fs.readFileSync(path.join(SRC, f), 'utf8'));
const N = window.NFL, { D, TEAMS, HFA, computeStandings, tiebreaker, bracket, draftOrder, normal, clamp } = N;

/* ---------- recent-form rating ---------- */
const real = D.games.filter(g => g.f);
const lastW = Math.max(...real.map(g => g.w));
const RF = {};
(function () {
  TEAMS.forEach(t => (RF[t] = 0));
  const lam = 2.0;
  for (let it = 0; it < 400; it++) {
    const sum = {}, n = {};
    TEAMS.forEach(t => { sum[t] = 0; n[t] = 0; });
    for (const g of real) {
      const w = Math.pow(0.5, (lastW - g.w) / HALF), hfa = g.n ? 0 : HFA, m = clamp(g.hs - g.as, -24, 24);
      sum[g.h] += w * (m - hfa + RF[g.a]); n[g.h] += w;
      sum[g.a] += w * (-m + hfa + RF[g.h]); n[g.a] += w;
    }
    let mean = 0;
    TEAMS.forEach(t => { RF[t] = sum[t] / (n[t] + lam); mean += RF[t]; });
    mean /= TEAMS.length;
    TEAMS.forEach(t => (RF[t] -= mean));
  }
})();
const winP = (h, a, neutral) => 1 / (1 + Math.exp(-1.702 * ((RF[h] - RF[a] + (neutral ? 0 : HFA)) / 13.2)));
function score(h, a, neutral, noTie) {
  const m = normal(RF[h] - RF[a] + (neutral ? 0 : HFA), 13.2), tot = clamp(normal(44, 9.5), 16, 82);
  let hs = Math.max(0, Math.round((tot + m) / 2)), as = Math.max(0, Math.round((tot - m) / 2));
  if (hs === as) {
    if (!noTie && Math.random() < 0.07) return { hs, as };
    if (Math.random() < winP(h, a, neutral)) hs += 3; else as += 3;
  }
  return { hs, as };
}

/* ---------- simulate ---------- */
const left = D.games.filter(g => !g.f);
const slots = {}, wins = {}, po = {};
TEAMS.forEach(t => { slots[t] = []; wins[t] = 0; po[t] = 0; });
const t0 = Date.now();
for (let k = 0; k < SIMS; k++) {
  const res = {};
  for (const g of left) res[g.id] = score(g.h, g.a, g.n);
  const S = computeStandings(g => (g.f ? { hs: g.hs, as: g.as } : res[g.id]));
  const tb = tiebreaker(S);
  const pres = {};
  let br = bracket(tb.confOrder, pres);
  for (let r = 0; r < 6 && !br.champion; r++) {
    br.games.forEach(g => { if (!g.res) pres[g.key] = score(g.h, g.a, g.n, true); });
    br = bracket(tb.confOrder, pres);
  }
  const ord = draftOrder(S, tb.confOrder, br).order;
  ord.forEach((t, i) => slots[t].push(i + 1));
  TEAMS.forEach(t => { wins[t] += S[t].all.w + 0.5 * S[t].all.t; });
  ['AFC', 'NFC'].forEach(c => tb.confOrder[c].slice(0, 7).forEach(t => po[t]++));
}
const pct = (a, q) => a[Math.min(a.length - 1, Math.floor(q * a.length))];
const out = {};
TEAMS.forEach(t => {
  const a = slots[t].slice().sort((x, y) => x - y);
  const mean = a.reduce((x, y) => x + y, 0) / a.length;
  out[t] = { mean: +mean.toFixed(2), p1: +(a.filter(x => x === 1).length / SIMS).toFixed(3), top5: +(a.filter(x => x <= 5).length / SIMS).toFixed(3),
    top10: +(a.filter(x => x <= 10).length / SIMS).toFixed(3), lo: pct(a, 0.1), hi: pct(a, 0.9), w: +(wins[t] / SIMS).toFixed(1), po: +(po[t] / SIMS).toFixed(3), form: +RF[t].toFixed(1) };
});
const order = TEAMS.slice().sort((a, b) => out[a].mean - out[b].mean || a.localeCompare(b));
const P = { asOf: D.asOf, sims: SIMS, half: HALF, left: left.length, order, teams: out };
fs.writeFileSync(path.join(SRC, 'projection.js'), 'window.NFL_PROJ=' + JSON.stringify(P) + ';');
console.log(`ok ${SIMS} sims, ${left.length} games left, ${((Date.now() - t0) / 1000).toFixed(1)}s; top 5: ${order.slice(0, 5).map(t => `${t} ${out[t].mean}`).join(', ')}`);
