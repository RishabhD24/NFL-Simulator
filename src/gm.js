/* Off-Season GM Simulator: pick a team, finish 2026, run the offseason (cuts, re-signs, tags, free agency, trades, draft),
   then simulate 2027 with every team's moves applied. */
(function () {
  const N = window.NFL;
  const { D, T, TEAMS, DIVS, computeStandings, tiebreaker, bracket, draftOrder, buildPicks, TRADES_2028, recStr, clamp } = N;
  const G = window.NFL_GM || { cap: 327000000, teams: {} };
  const ROS = window.NFL_ROSTERS || {};
  const KEY = 'nflsim-gm-v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const logo = (t, cls = '') => `<img class="logo ${cls}" src="${T[t].logo}" alt="">`;
  const money = v => (v < 0 ? '-' : '') + '$' + Math.abs(Math.round(v || 0)).toLocaleString('en-US');
  const mm = v => (v < 0 ? '-' : '') + '$' + (Math.abs(v || 0) / 1e6).toFixed(1) + 'M';
  const toast = m => window.NFLApp.toast(m);
  const STEPS = ['Select Team', '2026-27 Results', 'Manage Roster', 'Re-sign & Tag Players', 'Free Agents & Trades', 'NFL Draft', '2027-28 Predictions', 'Result Screen'];

  /* ---------- positions, markets, ratings ---------- */
  const GRP = { QB: 'QB', RB: 'RB', FB: 'RB', WR: 'WR', TE: 'TE', OT: 'OT', T: 'OT', G: 'IOL', C: 'IOL', OL: 'IOL', IOL: 'IOL', DE: 'EDGE', OLB: 'EDGE', EDGE: 'EDGE',
    DT: 'DL', NT: 'DL', DL: 'DL', LB: 'LB', ILB: 'LB', MLB: 'LB', CB: 'CB', S: 'S', SS: 'S', FS: 'S', DB: 'S', PK: 'K', K: 'K', P: 'P', LS: 'LS' };
  const grp = p => GRP[p] || p || 'ATH';
  const MKT = { QB: 55e6, EDGE: 36e6, WR: 36e6, OT: 29e6, DL: 31e6, CB: 26e6, IOL: 20e6, S: 19e6, LB: 17e6, TE: 16e6, RB: 13e6, K: 5.5e6, P: 3.5e6, LS: 1.6e6, ATH: 5e6 };
  const TAG = { QB: 44.1e6, RB: 13.9e6, WR: 26.4e6, TE: 15.6e6, OT: 25.9e6, IOL: 25.9e6, EDGE: 27.1e6, DL: 25.3e6, LB: 22.0e6, CB: 21.9e6, S: 18.4e6, K: 6.4e6, P: 6.4e6, LS: 6.4e6 };
  const REQ = { QB: 1, RB: 1, WR: 3, TE: 1, OT: 2, IOL: 3, EDGE: 2, DL: 2, LB: 2, CB: 3, S: 2, K: 1, P: 1 };
  const WGT = { QB: [3], RB: [0.5], WR: [0.8, 0.6, 0.4], TE: [0.5], OT: [0.7, 0.7], IOL: [0.45, 0.45, 0.4], EDGE: [0.85, 0.7], DL: [0.6, 0.5],
    LB: [0.4, 0.3], CB: [0.7, 0.6, 0.35], S: [0.45, 0.4], K: [0.15], P: [0.08] };
  const SPEC = { K: 1, P: 1, LS: 1 };
  const ORDER = ['QB', 'RB', 'WR', 'TE', 'OT', 'IOL', 'EDGE', 'DL', 'LB', 'CB', 'S', 'K', 'P', 'LS'];
  /* depth chart role (0 = starter) by ESPN id */
  const DEPTH = {};
  Object.entries(ROS).forEach(([t, r]) => r.units.forEach(u => u.slots.forEach(sl => sl.pl.forEach((x, k) => {
    if (!x.id) return;
    if (!DEPTH[x.id] || k < DEPTH[x.id].k) DEPTH[x.id] = { k, t, s: sl.s, g: x.mp || sl.g };
  }))));
  /* position: Madden's (edge rushers are EDGE even when listed as LB), else the depth-chart slot, else ESPN's listing */
  const posOf = x => x.mp || (DEPTH[x.id] && DEPTH[x.id].g) || grp(x.p);
  function rate(x, team) {
    const a = (x.age || 27) + 1, g = posOf(x);
    if (x.mo) { // Madden 27 overall, aged one year for 2027
      let o = x.mo;
      if (g === 'QB') { if (a >= 36) o -= (a - 35) * 1.5; } else if (a >= 31) o -= Math.min(6, (a - 30) * 1.5);
      if (a <= 24) o += 1;
      return clamp(Math.round(o), 40, 99);
    }
    return Math.min(84, rateEst(x, team));
  }
  function rateEst(x, team) {
    const g = posOf(x), d = DEPTH[x.id], k = d ? Math.min(d.k, 3) : 3;
    let o = [74, 65, 59, 55][k];
    const apy = x.cap || x.cap26 || 0, M = MKT[g] || 10e6;
    if ((x.exp ?? 4) >= 4) o += clamp(apy / M * 22 - 6, -6, 18); else o += k === 0 ? 5 : k === 1 ? 2 : 0;
    const a = (x.age || 27) + 1; // 2027 age
    if (g === 'QB') {
      if (a >= 35) o -= (a - 34) * 2;
      if (k === 0) { const rk = ((ROS[team] || {}).ranks || {}).pass; if (rk && rk[1]) o += (16 - rk[1]) * 0.4; }
    } else if (a >= 31) o -= (a - 30) * 2;
    if (x.inj && /injured/i.test(x.inj)) o -= 2;
    return clamp(Math.round(o), 45, 97);
  }
  const askFor = (g, ovr, age) => {
    let v = Math.max(1.2e6, (MKT[g] || 5e6) * Math.pow(clamp((ovr - 55) / 40, 0, 1.1), 1.6));
    if (age >= 31) v *= 0.8;
    return Math.round(v / 5e4) * 5e4;
  };
  const yrsFor = age => (age <= 27 ? 4 : age <= 30 ? 3 : age <= 32 ? 2 : 1);
  const hit1 = apy => Math.round(apy * 0.85); // first-year cap hit with a signing bonus spread out
  /* rookie rating: draft-board rank plus the prospect's scouting grade (top prospects land around 80-85, like recent first-rounders in Madden) */
  const rookieOvr = idx => {
    const P = window.NFLDraft.prospects, g = P[idx] && P[idx].g;
    let o = 80 - 3.0 * Math.log(1 + idx / 2.5);
    if (g) o += clamp((g - 80) * 0.15, -4, 4);
    if (g >= 98 && idx < 3) o += 2; // generational grade
    return Math.round(clamp(o, 58, 86));
  };
  const rookieCap = no => Math.round(0.95e6 + 8.6e6 * Math.exp(-(no - 1) / 14));

  /* base player objects */
  const BASE = {}; // oid -> contracted player
  const FA0 = {};  // team:oid -> expiring player
  TEAMS.forEach(t => {
    const tm = G.teams[t] || { players: [], fa: [] };
    tm.players.forEach(p => { const g = posOf(p); BASE[p.oid] = Object.assign({}, p, { team: t, g, ovr: rate(p, t), age27: (p.age || 26) + 1 }); });
    tm.fa.forEach(f => {
      const g = posOf(f), ovr = rate(f, t), age27 = (f.age || 26) + 1;
      FA0[t + ':' + f.oid] = Object.assign({}, f, { key: t + ':' + f.oid, team: t, g, ovr, age27, ask: f.type === 'ERFA' ? 1.15e6 : f.type === 'RFA' ? Math.max(3.4e6, askFor(g, ovr, age27) * 0.8) : askFor(g, ovr, age27), yrs: yrsFor(age27) });
    });
  });
  // undrafted rookie kickers and punters from the bottom of the draft board: minimum-salary options once the veterans are gone
  (window.NFLDraft.prospects || []).forEach((x, i) => {
    const ps = window.NFLDraft.posOf(i), g = ps === 'K' || ps === 'PK' ? 'K' : ps === 'P' ? 'P' : null;
    if (!g || i < 300) return;
    const key = 'UDFA:' + i;
    FA0[key] = { key, oid: 'U' + i, n: x.n, p: g, g, team: '', ovr: rookieOvr(i), age27: 22, age: 21, exp: 0, inj: null, cap26: 0, ask: 8.4e5, yrs: 3, type: 'Undrafted', udfa: i };
  });
  const draftedIdx = () => { const d = gm.draft; return d ? new Set(Object.values(d.made)) : new Set(); };

  /* ---------- state ---------- */
  const fresh = () => ({ team: null, step: 1, seed: Math.floor(Math.random() * 1e9), cuts: {}, rest: {}, resign: {}, tag: null, sign: {}, pown: {}, picks: {}, trades: [],
    cpu: null, cpuFA: null, draft: null, season: null, coach: null, s3: 'coach', view: {}, resTeam: null, resTab: 'overview', faTab: 'fa', faPos: 'ALL', faQ: '', rosPos: 'ALL', showRec: {} });
  let gm = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.dataVer === D.asOf) gm = Object.assign(fresh(), s); } catch (e) {}
  const save = () => { gm.dataVer = D.asOf; try { localStorage.setItem(KEY, JSON.stringify(gm)); } catch (e) {} };
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- 2026 season (from the Season Simulator) ---------- */
  let _season = null, _pb = null;
  const season = () => _season || (_season = window.NFLSeason.calc());
  function perf2026(c, t) {
    const S = c.S[t], div = T[t].div;
    const dr = c.tb.divOrder[div].indexOf(t) + 1, cr = c.tb.confOrder[T[t].conf].indexOf(t) + 1;
    let round = '—';
    if (c.br) {
      const gs = c.br.games.filter(g => g.h === t || g.a === t);
      if (gs.length) { const last = gs[gs.length - 1]; round = c.br.champion === t ? 'Won Super Bowl' : last.loser === t ? { WC: 'Lost Wild Card', DIV: 'Lost Divisional', CONF: 'Lost Conf. Champ.', SB: 'Lost Super Bowl' }[last.round] : 'In playoffs'; }
      else round = cr <= 7 ? 'In playoffs' : 'Missed playoffs';
    }
    return { rec: recStr(S.all), dr, cr, round };
  }

  /* ---------- picks ---------- */
  function draftOrder2026() { const c = season(); return c.dord.order; }
  function pickBase() { return _pb || (_pb = buildPicks(draftOrder2026(), 7)); }
  const pickKey = p => p.round + '-' + p.orig;
  function pickOwner(p) { return gm.picks[pickKey(p)] || p.owner; }
  const FUT = [];
  [1, 2, 3, 4, 5, 6, 7].forEach(r => TEAMS.forEach(t => FUT.push({ id: `Y${r}-${t}`, round: r, orig: t, base: (TRADES_2028[r] && TRADES_2028[r][t]) || t })));
  const futOwner = f => gm.picks[f.id] || f.base;
  const pv = no => window.NFLDraft.pv(no);
  const futVal = r => pv(16 + (r - 1) * 32) * 0.8;

  /* ---------- roster after moves ---------- */
  const cutBy = (t, oid) => (t === gm.team ? !!gm.cuts[oid] : !!(gm.cpu && gm.cpu.cuts[oid]));
  const ownerOf = oid => gm.pown[oid] || BASE[oid].team;
  function faStatus(key) {
    // who has this expiring player for 2027: {team, how}
    const f = FA0[key];
    if (f.team === gm.team) {
      if (gm.resign[f.oid]) return { team: gm.team, how: 'Re-signed', apy: gm.resign[f.oid].apy, yrs: gm.resign[f.oid].yrs };
      if (gm.tag === f.oid) return { team: gm.team, how: 'Franchise tag', apy: TAG[f.g] || 5e6, yrs: 1 };
    } else if (gm.cpu && gm.cpu.keep[key]) return { team: f.team, how: gm.cpu.keep[key].how, apy: gm.cpu.keep[key].apy, yrs: gm.cpu.keep[key].yrs };
    if (gm.sign[key]) return { team: gm.team, how: 'Signed', apy: gm.sign[key].apy, yrs: gm.sign[key].yrs };
    if (gm.cpuFA && gm.cpuFA[key]) return { team: gm.cpuFA[key].team, how: 'Signed', apy: gm.cpuFA[key].apy, yrs: gm.cpuFA[key].yrs };
    return null;
  }
  /* players released this offseason become free agents too */
  function cutPool() {
    const out = [];
    Object.values(BASE).forEach(p => {
      if (!cutBy(p.team, p.oid) || gm.pown[p.oid]) return;
      const key = 'cut:' + p.oid;
      if (!FA0[key]) FA0[key] = Object.assign({}, p, { key, cap26: p.cap, type: 'Released', ask: askFor(p.g, p.ovr, p.age27), yrs: yrsFor(p.age27), released: true });
      out.push(FA0[key]);
    });
    return out;
  }
  function roster(t, opts = {}) {
    const out = [], drafted = draftedIdx();
    Object.values(BASE).forEach(p => {
      if (ownerOf(p.oid) !== t) return;
      if (!gm.pown[p.oid] && cutBy(p.team, p.oid)) return;
      out.push(Object.assign({}, p, { status: gm.pown[p.oid] ? 'Traded for' : 'Under contract', key: 'C' + p.oid }));
    });
    [...Object.values(FA0)].forEach(f => {
      if (f.released && !(gm.sign[f.key] || (gm.cpuFA && gm.cpuFA[f.key]))) return;
      if (f.udfa != null && drafted.has(f.udfa)) return;
      const s = faStatus(f.key);
      if (s && s.team === t) out.push(Object.assign({}, f, { status: s.how, cap: hit1(s.apy), apy: s.apy, yrs: s.yrs, key: 'F' + f.key }));
    });
    if (opts.rookies !== false && gm.draft) {
      const P = window.NFLDraft.prospects;
      gm.draft.picks.forEach(p => {
        if (p.owner !== t || !(p.no in gm.draft.made)) return;
        const i = gm.draft.made[p.no], g = grp(window.NFLDraft.posOf(i));
        out.push({ key: 'R' + p.no, n: P[i].n, p: g, g, ovr: rookieOvr(i), age27: 22, cap: rookieCap(p.no), status: `Drafted R${p.round} #${p.no}`, rookie: true, idx: i, yrs: 4 });
      });
    }
    return out;
  }
  /* players grouped by position, best first; your team follows the depth chart you set after the draft */
  function starters(list, t) {
    const by = {};
    list.forEach(x => (by[x.g] = by[x.g] || []).push(x));
    Object.values(by).forEach(a => a.sort((x, y) => y.ovr - x.ovr));
    if (t && t === gm.team && gm.depth) Object.entries(by).forEach(([g, a]) => {
      const ord = gm.depth[g]; if (!ord) return;
      const ix = k => { const i = ord.indexOf(k); return i < 0 ? 1e3 : i; };
      a.sort((x, y) => ix(x.key) - ix(y.key) || y.ovr - x.ovr);
    });
    return by;
  }
  function quality(list, t) {
    const by = starters(list, t);
    let q = 0;
    Object.entries(WGT).forEach(([g, ws]) => ws.forEach((w, i) => { const x = (by[g] || [])[i]; q += w * ((x ? x.ovr : 52) - 70); }));
    return q;
  }
  function needsOf(t, list) {
    const by = starters(list || roster(t));
    const score = Object.keys(REQ).filter(g => g !== 'K' && g !== 'P').map(g => {
      let gap = 0;
      for (let i = 0; i < REQ[g]; i++) { const x = (by[g] || [])[i]; gap += (WGT[g][i] || 0.3) * Math.max(0, 75 - (x ? x.ovr : 50)); }
      return [g, gap];
    }).sort((a, b) => b[1] - a[1]);
    const real = score.filter(x => x[1] > 0.5).slice(0, 5).map(x => x[0]);
    if (real.length >= 3) return real;
    // always list at least three: fill with the weakest remaining groups (lowest average starter rating)
    const avg = g => { const l = (by[g] || []).slice(0, REQ[g]); let sum = 0; for (let i = 0; i < REQ[g]; i++) sum += l[i] ? l[i].ovr : 50; return sum / REQ[g]; };
    const rest = Object.keys(REQ).filter(g => g !== 'K' && g !== 'P' && !real.includes(g)).sort((a, b) => avg(a) - avg(b));
    return [...real, ...rest].slice(0, 3);
  }

  /* ---------- cap ---------- */
  const carry = t => Math.max(0, (G.teams[t] || {}).space26 || 0) * 0.5;
  function capInfo(t) {
    const tm = G.teams[t] || {};
    const cap = G.cap + carry(t);
    let active = tm.top51 || 0, dead = tm.dead || 0;
    Object.values(BASE).forEach(p => {
      if (p.team !== t) return;
      if (gm.pown[p.oid] && gm.pown[p.oid] !== t) { active -= p.cap; dead += p.deadT; return; }
      if (!gm.pown[p.oid] && cutBy(t, p.oid)) { active -= p.cap; dead += p.dead; return; }
      if (t === gm.team && gm.rest[p.oid]) active -= p.rs;
    });
    Object.values(BASE).forEach(p => { if (p.team !== t && gm.pown[p.oid] === t) active += p.cap; });
    Object.values(FA0).forEach(f => { const s = faStatus(f.key); if (s && s.team === t) active += hit1(s.apy); });
    const rookies = pickBase().filter(p => pickOwner(p) === t).reduce((a, p) => a + Math.max(0, rookieCap(p.no) - 0.9e6), 0);
    return { cap, carry: carry(t), active, dead, rookies, space: cap - active - dead - rookies };
  }

  /* ---------- computer teams' offseason ---------- */
  function runCpuEarly() {
    const r = rng(gm.seed);
    const cuts = {}, keep = {};
    TEAMS.forEach(t => {
      if (t === gm.team) return;
      const mine = Object.values(BASE).filter(p => p.team === t);
      mine.forEach(p => {
        if (p.save > 2e6 && ((p.ovr < 63 && p.age27 >= 28) || (p.age27 >= 32 && p.ovr < 72 && p.cap > 6e6)) && r() < 0.7) cuts[p.oid] = 1;
      });
      const fas = Object.values(FA0).filter(f => f.team === t && !f.released).sort((a, b) => b.ovr - a.ovr);
      let tagged = false;
      fas.forEach(f => {
        if (!tagged && f.ovr >= 85 && f.age27 <= 30 && r() < 0.5) { keep[f.key] = { how: 'Franchise tag', apy: TAG[f.g] || 5e6, yrs: 1 }; tagged = true; return; }
        const p = f.type === 'UFA' ? (f.ovr >= 70 && f.age27 <= 31 ? 0.65 : f.ovr >= 64 ? 0.3 : 0.08) : f.ovr >= 60 ? 0.85 : 0.3;
        if (r() < p) keep[f.key] = { how: 'Re-signed', apy: f.ask, yrs: f.yrs };
      });
    });
    gm.cpu = { cuts, keep };
    // over the cap? release more until under
    TEAMS.forEach(t => {
      if (t === gm.team) return;
      let ci = capInfo(t);
      const cands = Object.values(BASE).filter(p => p.team === t && !cuts[p.oid] && p.save > 0).sort((a, b) => a.ovr / Math.max(1, a.cap) - b.ovr / Math.max(1, b.cap));
      for (const p of cands) { if (ci.space >= 5e6) break; if (p.ovr >= 82 || SPEC[p.g]) continue; cuts[p.oid] = 1; ci = capInfo(t); }
    });
    save();
  }
  function faPool() {
    cutPool();
    const drafted = draftedIdx();
    return Object.values(FA0).filter(f => !faStatus(f.key) && !(f.udfa != null && drafted.has(f.udfa)) && (!f.released || (cutBy(f.team, f.oid) && !gm.pown[f.oid])));
  }
  function runCpuFA() {
    const r = rng(gm.seed + 7);
    gm.cpuFA = {};
    const space = {}; TEAMS.forEach(t => (space[t] = capInfo(t).space));
    const rosters = {}; TEAMS.forEach(t => (rosters[t] = roster(t, { rookies: false })));
    const pool = faPool().sort((a, b) => b.ovr - a.ovr);
    for (const f of pool) {
      if (f.ovr < 58) break;
      if (!WGT[f.g]) continue; // long snappers etc. aren't modeled as upgrades
      let best = null, bw = 0;
      TEAMS.forEach(t => {
        if (t === gm.team) return;
        const cost = hit1(f.ask);
        if (space[t] - cost < 4e6) return;
        const by = starters(rosters[t]), list = by[f.g] || [], need = REQ[f.g] || 1;
        if (SPEC[f.g] && list.length >= need) return; // teams don't stockpile kickers and punters
        const slot = list.length < need ? 0 : list[need - 1].ovr;
        const gain = f.ovr - slot;
        if (gain <= 0) return;
        const w = gain * (WGT[f.g] ? WGT[f.g][0] : 0.3) * (0.8 + r() * 0.4);
        if (w > bw) { bw = w; best = t; }
      });
      if (best) {
        gm.cpuFA[f.key] = { team: best, apy: f.ask, yrs: f.yrs };
        space[best] -= hit1(f.ask);
        rosters[best].push(Object.assign({}, f));
      }
    }
    // every team carries a kicker and a punter: fill any hole with the best one left (specialists sign near the minimum)
    const left = pool.filter(f => !gm.cpuFA[f.key]);
    TEAMS.forEach(t => {
      if (t === gm.team) return;
      ['K', 'P'].forEach(g => {
        if (rosters[t].some(x => x.g === g)) return;
        const f = left.filter(x => x.g === g && !gm.cpuFA[x.key]).sort((a, b) => b.ovr - a.ovr)[0];
        if (f) { gm.cpuFA[f.key] = { team: t, apy: f.ask, yrs: f.yrs }; rosters[t].push(Object.assign({}, f)); }
      });
    });
    save();
  }

  /* ---------- trades (players + picks), valued on the draft chart ---------- */
  const POSPTS = { QB: 3000, EDGE: 1500, WR: 1300, OT: 1300, CB: 1100, DL: 1100, IOL: 700, TE: 650, S: 600, LB: 550, RB: 500, K: 60, P: 40, LS: 20 };
  function playerTV(p) {
    let v = (POSPTS[p.g] || 300) * Math.pow(Math.max(0, (p.ovr - 58) / 35), 2.2);
    const a = p.age27;
    v *= p.g === 'QB' ? (a <= 31 ? 1 : a <= 35 ? 0.9 : 0.7) : (a <= 26 ? 1.08 : a <= 29 ? 1 : a <= 31 ? 0.88 : a <= 33 ? 0.75 : 0.6); // rating already includes aging
    const fair = askFor(p.g, p.ovr, a);
    v *= clamp(1 + (fair - p.cap) / Math.max(fair, 3e6) * 0.2, 0.75, 1.3); // cheap contracts are worth more
    if (p.ovr >= 88) v *= 1.3; // stars carry a premium
    return Math.max(2, Math.round(v));
  }
  function assetsOf(t) {
    const out = [];
    Object.values(BASE).forEach(p => {
      if (ownerOf(p.oid) !== t || (!gm.pown[p.oid] && cutBy(p.team, p.oid))) return;
      out.push({ id: 'C' + p.oid, kind: 'player', label: `${p.n} (${p.g}, OVR ${p.ovr}, ${mm(p.cap)})`, v: playerTV(p), p });
    });
    pickBase().forEach(p => { if (pickOwner(p) === t) out.push({ id: 'K' + pickKey(p), kind: 'pick', label: `2027 R${p.round} #${p.no}${p.orig !== t ? ' (' + p.orig + ')' : ''}`, v: pv(p.no), pick: p }); });
    FUT.forEach(f => { if (futOwner(f) === t) out.push({ id: f.id, kind: 'fut', label: `2028 R${f.round}${f.orig !== t ? ' (' + f.orig + ')' : ''}`, v: futVal(f.round), f }); });
    return out;
  }
  function assetById(id, t) { return assetsOf(t).find(a => a.id === id) || null; }
  function doTrade(partner, give, get) {
    const me = gm.team;
    const lab = (ids, t) => ids.map(id => (assetById(id, t) || {}).label);
    const rec = { partner, give: lab(give, me), get: lab(get, partner), gv: give.reduce((a, id) => a + assetById(id, me).v, 0), rv: get.reduce((a, id) => a + assetById(id, partner).v, 0) };
    const move = (id, to) => { if (id[0] === 'C') gm.pown[id.slice(1)] = to; else if (id[0] === 'K') gm.picks[id.slice(1)] = to; else gm.picks[id] = to; };
    give.forEach(id => move(id, partner)); get.forEach(id => move(id, me));
    gm.trades.push(rec); save();
  }
  function combos(list, lo, hi, target, maxN = 4) {
    const as = list.slice().sort((a, b) => b.v - a.v), n = as.length, found = [];
    let nodes = 0;
    (function dfs(i, ch, sum) {
      if (++nodes > 60000) return;
      if (sum >= lo && sum <= hi && ch.length) { found.push({ ids: ch.map(k => as[k].id), v: sum }); if (sum >= target) return; }
      if (ch.length >= maxN) return;
      for (let k = i; k < n; k++) { if (sum + as[k].v > hi) continue; ch.push(k); dfs(k + 1, ch, sum + as[k].v); ch.pop(); }
    })(0, [], 0);
    return found.sort((a, b) => Math.abs(a.v - target) + a.ids.length * 15 - (Math.abs(b.v - target) + b.ids.length * 15));
  }

  /* ---------- recommendations ---------- */
  function recCuts() {
    const t = gm.team, ci = capInfo(t), out = [];
    const mine = Object.values(BASE).filter(p => p.team === t && !gm.pown[p.oid]);
    const by = starters(roster(t, { rookies: false }));
    mine.forEach(p => {
      if (gm.cuts[p.oid] || gm.rest[p.oid]) return;
      const starter = (by[p.g] || []).slice(0, REQ[p.g] || 1).some(x => x.oid === p.oid);
      if (p.save >= 2e6 && (p.ovr < 63 || (p.age27 >= 31 && p.ovr < 73 && p.cap > 7e6) || (!starter && p.cap > 6e6 && p.ovr < 72)))
        out.push({ oid: p.oid, act: 'cut', v: p.save, why: `Saves ${mm(p.save)}; OVR ${p.ovr}${p.age27 >= 31 ? ', age ' + p.age27 : ''}${starter ? '' : ', not a starter'}` });
      else if (p.rs >= 3e6 && p.yrs >= 2 && p.ovr >= 76 && ci.space < 45e6)
        out.push({ oid: p.oid, act: 'rest', v: p.rs, why: `Frees ${mm(p.rs)} now by converting salary to bonus; OVR ${p.ovr} core player` });
    });
    return out.sort((a, b) => b.v - a.v).slice(0, 8);
  }
  function recResign() {
    const t = gm.team, out = [];
    let space = capInfo(t).space;
    const fas = Object.values(FA0).filter(f => f.team === t && !f.released && !gm.resign[f.oid] && gm.tag !== f.oid).sort((a, b) => b.ovr - a.ovr);
    let tagUsed = !!gm.tag;
    fas.forEach(f => {
      const value = f.ovr >= 70 && f.age27 <= 31;
      if (!tagUsed && f.ovr >= 86 && f.age27 <= 29 && (TAG[f.g] || 0) <= f.ask * 1.15 && space > TAG[f.g]) { out.push({ oid: f.oid, act: 'tag', why: `Elite player (OVR ${f.ovr}); the tag (${mm(TAG[f.g])}) is close to his asking price` }); tagUsed = true; space -= TAG[f.g]; return; }
      if (value && space - hit1(f.ask) > 8e6) { out.push({ oid: f.oid, act: 'resign', why: `OVR ${f.ovr} at age ${f.age27}: worth ${mm(f.ask)}/yr for ${f.yrs} yrs` }); space -= hit1(f.ask); return; }
      out.push({ oid: f.oid, act: 'walk', why: f.ovr < 64 ? `OVR ${f.ovr}: replaceable` : f.age27 > 31 ? `Age ${f.age27}: decline risk` : 'Cap space is better used elsewhere' });
    });
    return out;
  }
  function recFA() {
    const t = gm.team, space = capInfo(t).space, by = starters(roster(t)), out = [];
    const needs = needsOf(t);
    faPool().forEach(f => {
      if ((f.team === t && !f.released) || !WGT[f.g]) return;
      const list = by[f.g] || [], need = REQ[f.g] || 1, slot = list.length < need ? 50 : list[need - 1].ovr;
      const gain = f.ovr - slot;
      if (gain < 3 || hit1(f.ask) > space - 5e6) return;
      const ni = needs.indexOf(f.g);
      out.push({ f, score: gain * (WGT[f.g] ? WGT[f.g][0] : 0.3) * (ni >= 0 ? 1.3 - ni * 0.06 : 0.8) / Math.sqrt(f.ask / 1e6 + 1), gain });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, 6);
  }
  function recTrades() {
    const t = gm.team, needs = needsOf(t).slice(0, 3), by = starters(roster(t)), mine = assetsOf(t).filter(a => a.kind !== 'player'), out = [];
    const space = capInfo(t).space;
    needs.forEach(g => {
      const cur = (by[g] || [])[0], bar = (cur ? cur.ovr : 55) + 5;
      const targets = Object.values(BASE).filter(p => p.g === g && p.ovr >= Math.max(bar, 74) && ownerOf(p.oid) !== t && !(cutBy(p.team, p.oid) && !gm.pown[p.oid]) && p.cap < space - 3e6)
        .sort((a, b) => b.ovr - a.ovr).slice(0, 6);
      for (const p of targets) {
        const need = playerTV(p), pkg = combos(mine, need, need * 1.2 + 40, need)[0];
        if (pkg) { out.push({ partner: ownerOf(p.oid), get: ['C' + p.oid], give: pkg.ids, why: `Upgrade at ${g}: ${p.n} (OVR ${p.ovr}, ${mm(p.cap)} cap hit)`, gv: pkg.v, rv: need }); break; }
      }
    });
    return out;
  }

  /* ---------- 2027 schedule and season ---------- */
  const INTRA = { 'AFC East': 'AFC North', 'AFC North': 'AFC East', 'AFC South': 'AFC West', 'AFC West': 'AFC South', 'NFC North': 'NFC West', 'NFC West': 'NFC North', 'NFC East': 'NFC South', 'NFC South': 'NFC East' };
  const INTER = { 'AFC East': 'NFC East', 'NFC East': 'AFC East', 'AFC North': 'NFC West', 'NFC West': 'AFC North', 'AFC South': 'NFC South', 'NFC South': 'AFC South', 'AFC West': 'NFC North', 'NFC North': 'AFC West' };
  const SEV = { 'AFC East': 'NFC South', 'NFC South': 'AFC East', 'AFC North': 'NFC North', 'NFC North': 'AFC North', 'AFC South': 'NFC West', 'NFC West': 'AFC South', 'AFC West': 'NFC East', 'NFC East': 'AFC West' };
  function schedule2027(divOrder, r) {
    const games = [], seen = new Set();
    const add = (h, a) => { const k = [h, a].sort().join('-') + (games.filter(g => (g.h === h && g.a === a) || (g.h === a && g.a === h)).length); games.push({ h, a }); seen.add(k); };
    const pairOnce = (x, y, hx) => { const k = [x, y].sort().join('|'); if (seen.has(k)) return; seen.add(k); games.push(hx ? { h: x, a: y } : { h: y, a: x }); };
    Object.entries(DIVS).forEach(([d, ts]) => { for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { games.push({ h: ts[i], a: ts[j] }, { h: ts[j], a: ts[i] }); } });
    const cross = (A, B) => { DIVS[A].forEach((x, i) => DIVS[B].forEach((y, j) => pairOnce(x, y, (i + j) % 2 === 0 ? A < B : A > B))); };
    const done = new Set();
    Object.keys(DIVS).forEach(d => { [INTRA[d], INTER[d]].forEach(o => { const k = [d, o].sort().join('|'); if (!done.has(k)) { done.add(k); cross(d, o); } }); });
    Object.keys(DIVS).forEach(d => {
      const conf = d.slice(0, 3);
      const others = Object.keys(DIVS).filter(x => x.startsWith(conf) && x !== d && x !== INTRA[d]);
      divOrder[d].forEach((t, rank) => {
        others.forEach(o => pairOnce(t, divOrder[o][rank], d < o));
        pairOnce(t, divOrder[SEV[d]][rank], conf === 'AFC');
      });
    });
    // weeks: every team plays once per week over 18 weeks (one bye). Min-conflicts search.
    const W = 18, busy = {}; // team -> week -> count
    TEAMS.forEach(t => (busy[t] = new Array(W + 1).fill(0)));
    games.forEach(g => { g.w = 1 + Math.floor(r() * W); busy[g.h][g.w]++; busy[g.a][g.w]++; });
    const clash = g => busy[g.h][g.w] - 1 + busy[g.a][g.w] - 1;
    for (let it = 0; it < 400000; it++) {
      const bad = [];
      for (const g of games) if (busy[g.h][g.w] > 1 || busy[g.a][g.w] > 1) { bad.push(g); if (bad.length > 40) break; }
      if (!bad.length) break;
      const g = bad[Math.floor(r() * bad.length)];
      busy[g.h][g.w]--; busy[g.a][g.w]--;
      let best = [], bc = 1e9;
      for (let w = 1; w <= W; w++) { const c = busy[g.h][w] + busy[g.a][w]; if (c < bc) { bc = c; best = [w]; } else if (c === bc) best.push(w); }
      g.w = best[Math.floor(r() * best.length)];
      busy[g.h][g.w]++; busy[g.a][g.w]++;
    }
    games.forEach((g, i) => { g.id = 'n' + i; g.n = 0; });
    return games;
  }
  function simulate2027() {
    const c = season();
    const r = rng(gm.seed + 99 + (gm.season ? gm.season.n || 0 : 0));
    const games = schedule2027(c.tb.divOrder, rng(gm.seed + 3));
    // team strength: last year's rating, regressed, plus the change in starter quality
    const q26 = {}, q27 = {}, R27 = {};
    TEAMS.forEach(t => {
      const base26 = Object.values(BASE).filter(p => p.team === t).concat(Object.values(FA0).filter(f => f.team === t && !f.released));
      q26[t] = quality(base26.map(x => Object.assign({}, x, { ovr: x.ovr + ((x.age27 >= 31 && x.g !== 'QB') ? 2 : 0) })));
      q27[t] = quality(roster(t), t);
    });
    const dm = TEAMS.reduce((a, t) => a + (q27[t] - q26[t]), 0) / 32;
    window.NFLCoach.runCpu(gm, rng);
    TEAMS.forEach(t => (R27[t] = 0.6 * N.R[t] + 0.11 * ((q27[t] - q26[t]) - dm) + window.NFLCoach.delta(gm, t)));
    const saved = Object.assign({}, N.R);
    Object.assign(N.R, R27);
    const res = {};
    const realRnd = Math.random; Math.random = r;
    try {
      games.forEach(g => (res[g.id] = N.genScore(g.h, g.a, 0)));
      const S = computeStandings(g => res[g.id], games);
      const tb = tiebreaker(S);
      const po = {};
      for (let k = 0; k < 6; k++) {
        const br = bracket(tb.confOrder, po);
        const open = br.games.filter(g => !g.res);
        if (!open.length) break;
        const rd = ['WC', 'DIV', 'CONF', 'SB'].find(x => open.some(g => g.round === x));
        open.filter(g => g.round === rd).forEach(g => (po[g.key] = N.genScore(g.h, g.a, g.n, { noTie: true })));
      }
      const br = bracket(tb.confOrder, po);
      const dord = draftOrder(S, tb.confOrder, br);
      gm.season = { n: (gm.season ? gm.season.n || 0 : 0) + 1, games, res, R27, q26, q27, po,
        stand: Object.fromEntries(TEAMS.map(t => [t, { all: S[t].all, pf: S[t].pf, pa: S[t].pa }])), divOrder: tb.divOrder, confOrder: tb.confOrder,
        champ: br.champion, poGames: br.games.map(g => ({ round: g.round, h: g.h, a: g.a, winner: g.winner, loser: g.loser, hs: g.res && g.res.hs, as: g.res && g.res.as })), dord: dord.order };
    } finally { Math.random = realRnd; Object.assign(N.R, saved); }
    save();
  }
  function perf2027(t) {
    const s = gm.season; if (!s) return null;
    const dr = s.divOrder[T[t].div].indexOf(t) + 1, cr = s.confOrder[T[t].conf].indexOf(t) + 1;
    const gs = s.poGames.filter(g => g.h === t || g.a === t);
    let round = cr <= 7 ? 'In playoffs' : 'Missed playoffs';
    if (s.champ === t) round = 'Won Super Bowl';
    else if (gs.length) { const l = gs.find(g => g.loser === t); if (l) round = { WC: 'Lost Wild Card', DIV: 'Lost Divisional', CONF: 'Lost Conf. Champ.', SB: 'Lost Super Bowl' }[l.round]; }
    return { rec: recStr(s.stand[t].all), dr, cr, round, pf: s.stand[t].pf, pa: s.stand[t].pa };
  }

  /* ---------- projected player stats ---------- */
  /* 2027 projection: team production by category (2026 pace, adjusted for strength change), split among the 2027 roster by role and rating */
  const SHARES = {
    pass: [['QB', 0, 1]],
    rush: [['RB', 0, 0.56], ['RB', 1, 0.18], ['QB', 0, 0.1], ['WR', 0, 0.02]],
    recv: [['WR', 0, 0.28], ['WR', 1, 0.2], ['TE', 0, 0.15], ['WR', 2, 0.12], ['RB', 0, 0.09], ['TE', 1, 0.04], ['RB', 1, 0.03]],
    sack: [['EDGE', 0, 0.28], ['EDGE', 1, 0.18], ['DL', 0, 0.12], ['DL', 1, 0.07], ['LB', 0, 0.05], ['EDGE', 2, 0.05]],
    tkl: [['LB', 0, 0.26], ['LB', 1, 0.2], ['S', 0, 0.16], ['S', 1, 0.14], ['CB', 0, 0.12], ['CB', 1, 0.12]],
    int: [['CB', 0, 0.24], ['S', 0, 0.22], ['CB', 1, 0.18], ['S', 1, 0.15], ['LB', 0, 0.1], ['CB', 2, 0.11]]
  };
  const STAT_DEF = [['pYds', 'Passing yards', 'pass'], ['pTD', 'Passing TD', 'pass'], ['rYds', 'Rushing yards', 'rush'], ['rTD', 'Rushing TD', 'rush'],
    ['recYds', 'Receiving yards', 'recv'], ['rec', 'Receptions', 'recv'], ['recTD', 'Receiving TD', 'recv'], ['sacks', 'Sacks', 'sack'], ['tkl', 'Tackles', 'tkl'], ['INT', 'Interceptions', 'int']];
  /* real vs simulated 2026 games for a team, and how its scoring in the simulated games compares to its real pace */
  function fullPace(t) {
    const real = D.games.filter(g => g.f && (g.h === t || g.a === t));
    const sim = D.games.filter(g => !g.f && (g.h === t || g.a === t)).map(g => ({ g, r: window.NFLSeason.resOf(g) })).filter(x => x.r);
    const pts = (list, mine) => list.reduce((a, x) => { const g = x.g || x, r = x.r || x; const home = g.h === t; return a + (mine ? (home ? r.hs : r.as) : (home ? r.as : r.hs)); }, 0);
    const rp = real.length ? pts(real, true) / real.length : 22, ra = real.length ? pts(real, false) / real.length : 22;
    const sp = sim.length ? pts(sim, true) / sim.length : rp, sa = sim.length ? pts(sim, false) / sim.length : ra;
    return { real: Math.max(1, real.length), sim: sim.length, offAdj: clamp(sp / Math.max(10, rp), 0.7, 1.3), defAdj: clamp(ra / Math.max(10, sa), 0.8, 1.2) };
  }
  let _proj = {};
  function statsFor(t) { return projectTeam(t).rows; }
  function projectTeam(t) {
    const ck = t + ':' + (gm.season ? gm.season.n : 0) + ':' + JSON.stringify(gm.depth || {}).length;
    if (_proj[ck]) return _proj[ck];
    const per = {};
    const st = (G.teams[t] || {}).stats || {};
    const fp = fullPace(t), gp = fp.real;
    const ros = roster(t), by = starters(ros, t);
    const name = id => { const b = Object.values(BASE).find(p => p.id === id) || Object.values(FA0).find(f => f.id === id); return b ? b.n : 'Player'; };
    const s27 = gm.season;
    // offense follows how many points the team actually scored in this simulated 2027 season; defense follows points allowed
    const c26 = season(), pf26 = c26.S[t].pf / Math.max(1, c26.S[t].gp) * 17, pa26 = c26.S[t].pa / Math.max(1, c26.S[t].gp) * 17;
    const offF = s27 ? clamp(s27.stand[t].pf / Math.max(150, pf26), 0.7, 1.35) : 1;
    const defF = s27 ? clamp(Math.max(150, pa26) / Math.max(150, s27.stand[t].pa), 0.8, 1.2) : 1;
    // season-to-season variance, fixed for this simulation (re-simulate for a new draw): form, touchdown luck, missed games
    const seedOf = str => { let h = (gm.seed + (s27 ? s27.n : 0) * 7919) | 0; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
    const varOf = (x, kind) => {
      const r = rng(seedOf(x.key || x.n));
      const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      const form = clamp(1 + gauss() * (x.rookie ? 0.18 : 0.11), 0.6, 1.45); // rookies are less predictable
      const missed = r() < 0.16 ? 2 + Math.floor(r() * 7) : 0;
      const tdLuck = clamp(1 + gauss() * 0.22, 0.5, 1.6);
      void kind;
      return { form, missed, tdLuck };
    };
    const tag = x => x.rookie ? 'Rookie' : /Signed/.test(x.status) ? 'Free agent' : /Traded/.test(x.status) ? 'Trade' : '';
    const rowsOut = STAT_DEF.map(([k, label, kind]) => {
      const off = kind === 'pass' || kind === 'rush' || kind === 'recv';
      // 2026 full season: real stats so far + the same per-game pace over the simulated games, scaled by how the team scored in them
      const rows = Object.entries(st).filter(([, v]) => v[k] != null).map(([id, v]) => ({ id, now: v[k], v: v[k] + v[k] / gp * fp.sim * (off ? fp.offAdj : fp.defAdj) })).sort((a, b) => b.v - a.v);
      if (!rows.length) return null;
      const dec = k === 'sacks' ? 1 : 0, rnd = x => dec ? Math.round(x * 2) / 2 : Math.round(x);
      let total = rows.reduce((a, r) => a + r.v, 0) * (off ? offF : defF);
      // coaching: a better (or worse) coordinator for this unit nudges production a few percent
      const cu = window.NFLCoach.unitDelta(gm, t), cf = { pass: cu.passOff, recv: cu.passOff, rush: cu.runOff, sack: cu.passDef, int: cu.passDef, tkl: cu.runDef }[kind] || 0;
      total *= 1 + clamp(cf * 0.35, -0.08, 0.08);
      if (kind === 'pass') {
        const q1 = (by.QB || [])[0], prev = Object.values(BASE).find(p => p.id === rows[0].id) || Object.values(FA0).find(f => f.id === rows[0].id);
        const prevOvr = prev ? prev.ovr : 74;
        if (q1 && (!prev || q1.n !== prev.n)) total *= q1.rookie ? Math.min(0.95, Math.pow(q1.ovr / Math.max(60, prevOvr), 1.6)) * 0.88 : clamp(Math.pow(q1.ovr / Math.max(60, prevOvr), 1.6), 0.7, 1.15); // rookie QBs rarely match a full veteran season
      }
      // weight each role by its usual share and the player's rating (better players earn more of the work)
      const cand = [];
      SHARES[kind].forEach(([g, i, w]) => { const x = (by[g] || [])[i]; if (x) cand.push({ x, w: w * Math.pow(x.ovr / 80, kind === 'pass' ? 1 : (kind === 'tkl' || kind === 'int') ? 1.5 : 4) }); });
      const sumW = SHARES[kind].reduce((a, r) => a + r[2], 0), sumAdj = cand.reduce((a, c) => a + c.w, 0) || 1;
      cand.forEach(c => {
        const vr = varOf(c.x, kind), isTD = /TD$/.test(k);
        c.missed = vr.missed;
        c.v = total * (c.w / sumAdj) * Math.min(1, sumW) * vr.form * (isTD ? vr.tdLuck : 1) * (17 - vr.missed) / 17;
      });
      // the backup quarterback plays the games the starter misses
      if (kind === 'pass' && cand[0] && cand[0].missed) {
        const qb2 = (by.QB || [])[1];
        if (qb2) cand.push({ x: qb2, missed: 0, v: total * cand[0].missed / 17 * Math.pow(qb2.ovr / Math.max(60, cand[0].x.ovr), 2) * varOf(qb2, kind).form });
      }
      // keep seasons inside realistic single-season highs
      const CAP = { pYds: 5500, pTD: 52, rYds: 2050, rTD: 22, recYds: 1900, rec: 140, recTD: 18, sacks: 21, tkl: 170, INT: 10 }[k];
      if (CAP) cand.forEach(c => { if (c.v > CAP * 0.8) c.v = Math.min(CAP, CAP * 0.8 + (c.v - CAP * 0.8) * 0.35); });
      cand.forEach(c => { const e = per[c.x.key] || (per[c.x.key] = { s: {} }); e.s[k] = rnd(c.v); });
      cand.sort((a, b) => b.v - a.v);
      const lead = cand[0], second = cand[1];
      return { label, x27: lead ? lead.x : null, x2: second ? second.x : null, n26: name(rows[0].id), v26: rnd(rows[0].v), now26: rows[0].now, n27: lead ? lead.x.n : '—', v27: lead ? rnd(lead.v) : 0, note: lead ? [tag(lead.x), lead.missed ? `missed ${lead.missed} games` : ''].filter(Boolean).join(' · ') : '',
        n2: second ? second.x.n : '', v2: second ? rnd(second.v) : 0, note2: second ? [tag(second.x), second.missed ? `missed ${second.missed} games` : ''].filter(Boolean).join(' · ') : '' };
    }).filter(Boolean);
    // games and role for everyone on the roster (role decides snaps for players without box-score stats)
    ros.forEach(x => {
      const e = per[x.key] || (per[x.key] = { s: {} }), list = by[x.g] || [], i = list.indexOf(x), n = REQ[x.g] || 1, vr = varOf(x, 'gp');
      e.x = x; e.t = t;
      e.role = i < 0 ? 'Reserve' : i < n ? 'Starter' : i < n + 1 ? 'Primary backup' : 'Depth';
      e.gp = e.role === 'Starter' || e.role === 'Primary backup' ? 17 - vr.missed : Math.max(0, 17 - vr.missed - (e.role === 'Depth' ? 4 : 10));
      e.gs = e.role === 'Starter' ? e.gp : 0;
      e.missed = vr.missed;
    });
    // offensive line grades (0-100, PFF-style): rating + this season's form + how the unit ran the ball and protected the QB
    const rk26 = ((ROS[t] || {}).ranks) || {};
    const sacks26 = rk26.sackT ? parseFloat(rk26.sackT[0]) / Math.max(1, gp) * 17 : 40, rushRank = rk26.rush ? rk26.rush[1] : 16;
    const olAll = ['OT', 'IOL'].flatMap(g => (by[g] || []).slice(0, REQ[g]));
    const olAvg = olAll.length ? olAll.reduce((a, x) => a + x.ovr, 0) / olAll.length : 70;
    const teamSacks = sacks26 * clamp(1 - (olAvg - 78) * 0.025, 0.6, 1.5);
    ['OT', 'IOL'].forEach(g => (by[g] || []).forEach((x, i) => {
      const e = per[x.key]; if (!e || !e.gp) return;
      const r = rng(seedOf(x.key + 'ol')), noise = () => (r() + r() + r() - 1.5) * 9;
      const base = 34 + (x.ovr - 50) * 1.05 + (varOf(x, 'gp').form - 1) * 45;
      const pass = clamp(base + noise() + (40 - sacks26) * 0.25, 30, 96), run = clamp(base + noise() + (16 - rushRank) * 0.35, 30, 96);
      const start = i < REQ[g];
      const snaps = start ? e.gp * 64 : e.gp * 12;
      // about half of a team's sacks are on the line; how many a lineman gives up depends mostly on his pass blocking
      // (elite tackles ~1-4 a season, average ~5-6, poor 9+; interior linemen fewer)
      const share = start ? (g === 'OT' ? 0.11 : 0.06) : 0.012;
      const q = clamp(Math.pow((100 - pass) / 30, 1.6), 0.3, 2.2), qp = clamp(Math.pow((100 - pass) / 30, 1.1), 0.45, 1.8);
      e.ol = { grade: Math.round((pass * 0.6 + run * 0.4) * 10) / 10, pass: Math.round(pass * 10) / 10, run: Math.round(run * 10) / 10, snaps,
        sacks: Math.max(0, Math.round(teamSacks * share * q * 2) / 2), pressures: Math.max(0, Math.round(snaps / 1050 * (g === 'OT' ? 32 : 24) * qp)),
        pen: Math.max(0, Math.round(snaps / 1000 * 5 * (1 + (68 - base) / 50) + noise() / 6)) };
    }));
    // kicker and punter: built from this simulated season's scoring and their ratings
    if (s27) {
      const pf = s27.stand[t].pf, kr = rng(seedOf(t + 'k'));
      const K = (by.K || [])[0], Pn = (by.P || [])[0];
      if (K && per[K.key]) {
        const td = Math.round(pf * 0.72 / 6.95), xpa = Math.round(td * 0.94), xpPct = clamp(0.94 + (K.ovr - 70) * 0.003 + (kr() - 0.5) * 0.03, 0.88, 1);
        const xpm = Math.round(xpa * xpPct), fgm = Math.max(8, Math.round((pf - td * 6 - xpm - (td - xpa) * 2) / 3));
        const acc = clamp(0.79 + (K.ovr - 70) * 0.007 + (kr() - 0.5) * 0.08, 0.68, 0.97);
        const fga = Math.max(fgm, Math.round(fgm / acc));
        // by distance: short kicks are almost automatic, 50+ much less so
        const a39 = Math.round(fga * 0.5), a49 = Math.round(fga * 0.3), a50 = fga - a39 - a49;
        let m50 = Math.round(a50 * clamp(acc - 0.18, 0.4, 0.9)), m49 = Math.round(a49 * clamp(acc - 0.04, 0.6, 0.97)), m39 = Math.min(a39, fgm - m50 - m49);
        if (m39 < 0) { m49 += m39; m39 = 0; }
        const e = per[K.key];
        e.k = { fgm, fga, pct: Math.round(fgm / fga * 1000) / 10, a39, m39, a49, m49, a50, m50, lng: Math.round(50 + (K.ovr - 60) * 0.25 + kr() * 6), xpm, xpa, pts: fgm * 3 + xpm };
        e.k.fpts = m39 * 3 + m49 * 4 + m50 * 5 + xpm - (fga - fgm) - (xpa - xpm);
      }
      if (Pn && per[Pn.key]) {
        const punts = Math.max(40, Math.round(112 - pf / 7 + (kr() - 0.5) * 10)), avg = Math.round((45.5 + (Pn.ovr - 70) * 0.15 + (kr() - 0.5) * 2) * 10) / 10;
        per[Pn.key].p = { punts, avg, net: Math.round((avg - 4.5 - (kr() * 2)) * 10) / 10, in20: Math.round(punts * clamp(0.36 + (Pn.ovr - 70) * 0.006, 0.25, 0.5)), lng: Math.round(62 + kr() * 12) };
      }
    }
    // backup quarterbacks only play when the starter is out (plus a little mop-up duty)
    const qbs = by.QB || [];
    if (qbs[0] && per[qbs[0].key]) qbs.slice(1).forEach((q, i) => { const e = per[q.key]; if (!e) return; const out = per[qbs[0].key].missed || 0; e.gp = i === 0 ? Math.min(17, out + 2) : 0; e.gs = i === 0 ? out : 0; });
    return (_proj[ck] = { rows: rowsOut, per });
  }

  /* ---------- offseason (rebuild) grade ---------- */
  const LET = [[1.6, 'A+'], [1.05, 'A'], [0.6, 'A-'], [0.25, 'B+'], [-0.1, 'B'], [-0.45, 'B-'], [-0.8, 'C+'], [-1.2, 'C'], [-1.6, 'C-'], [-2.1, 'D'], [-99, 'F']];
  let _grades = null;
  function grades() {
    if (_grades && _grades.n === gm.season.n) return _grades;
    const s = gm.season, c = season();
    const raw = {};
    TEAMS.forEach(t => {
      const w26 = c.S[t].all.w + 0.5 * c.S[t].all.t, w27 = s.stand[t].all.w + 0.5 * s.stand[t].all.t;
      const ros = roster(t), by = starters(ros, t);
      const rk = ros.filter(x => x.rookie);
      const draft = rk.reduce((a, x) => { const no = +x.key.slice(1); return a + (x.ovr - rookieOvr(Math.max(0, no - 1))) * Math.max(0.2, pv(no) / 1000); }, 0);
      const startersAge = list => { let a = 0, n = 0; Object.entries(REQ).forEach(([g, k]) => (list[g] || []).slice(0, k).forEach(x => { a += x.age27 || 27; n++; })); return n ? a / n : 27; };
      const base26 = starters(Object.values(BASE).filter(p => p.team === t).concat(Object.values(FA0).filter(f => f.team === t && !f.released)));
      const cap = capInfo(t).space;
      raw[t] = { roster: s.q27[t] - s.q26[t], wins: w27 - w26, draft, cap: cap < 0 ? cap / 1e7 : Math.min(cap, 40e6) / 4e7, age: startersAge(base26) - startersAge(by), w26, w27, capSpace: cap };
    });
    const keys = ['roster', 'wins', 'draft', 'cap', 'age'], W = { roster: 0.4, wins: 0.2, draft: 0.2, cap: 0.1, age: 0.1 };
    const z = {};
    keys.forEach(k => { const v = TEAMS.map(t => raw[t][k]), m = v.reduce((a, b) => a + b, 0) / 32, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / 32) || 1; TEAMS.forEach(t => { (z[t] = z[t] || {})[k] = (raw[t][k] - m) / sd; }); });
    const out = {};
    TEAMS.forEach(t => { const sc = keys.reduce((a, k) => a + W[k] * z[t][k], 0) / 0.62; out[t] = { sc, l: LET.find(([m]) => sc >= m)[1], z: z[t], raw: raw[t] }; });
    const order = TEAMS.slice().sort((a, b) => out[b].sc - out[a].sc);
    order.forEach((t, i) => (out[t].rank = i + 1));
    _grades = { n: s.n, out, order };
    return _grades;
  }
  const gColor = l => l[0] === 'A' ? 'var(--win)' : l[0] === 'B' ? 'var(--ink)' : l[0] === 'C' ? 'var(--tie)' : 'var(--accent)';
  function gradeCard(t) {
    const G2 = grades(), g = G2.out[t], r = g.raw;
    const piece = (k, label, txt) => { const zz = g.z[k]; return `<div class="gm-gp"><span class="pm ${zz > 0.3 ? 'up' : zz < -0.3 ? 'down' : 'even'}">${zz > 0.3 ? '▲' : zz < -0.3 ? '▼' : '–'}</span><b>${label}</b><span class="muted">${txt}</span></div>`; };
    return `<div class="gm-grade"><div class="gm-grade-l"><span class="eyebrow">Rebuild grade</span><div class="gm-grade-big" style="color:${gColor(g.l)}">${g.l}</div><span class="muted">${g.rank}${['st', 'nd', 'rd'][g.rank - 1] || 'th'} of 32 offseasons</span></div>
      <div class="gm-grade-r">
        ${piece('roster', 'Starting lineup', `${r.roster >= 0 ? '+' : ''}${r.roster.toFixed(1)} quality vs. 2026 (starters weighted by position)`)}
        ${piece('wins', 'Wins', `${r.w26} in 2026 → ${r.w27} projected in 2027`)}
        ${piece('draft', 'Draft class', `${r.draft >= 0 ? 'Beat' : 'Below'} expectations for its draft slots`)}
        ${piece('cap', 'Cap health', `${money(r.capSpace)} cap space left for 2027`)}
        ${piece('age', 'Age', `Starters ${r.age >= 0 ? r.age.toFixed(1) + ' yrs younger' : (-r.age).toFixed(1) + ' yrs older'} on average`)}
      </div></div>`;
  }

  /* ---------- rendering helpers ---------- */
  const root = document.getElementById('view-gm');
  function stepper() {
    return `<div class="gm-steps"><div class="gm-steps-k">Steps<br>to play</div><ol>${STEPS.map((s, i) => {
      const n = i + 1, st = n < gm.step ? 'done' : n === gm.step ? 'now' : '';
      const can = n <= maxStep();
      return `<li class="${st}"><button data-act="go" data-s="${n}" ${can ? '' : 'disabled'}><span class="dot">${n < gm.step ? '✓' : String(n).padStart(2, '0')}</span><span>${s}</span></button></li>`;
    }).join('')}</ol><div class="gm-reset">${true ? `<button class="btn sm ${gm.confirmReset ? 'primary' : 'ghost'}" data-act="gmreset" ${gm.team ? '' : 'disabled'} title="Start the GM simulator over from team selection">${gm.confirmReset ? 'Confirm reset?' : '↺ Reset'}</button>${gm.confirmReset ? '<button class="btn sm ghost" data-act="gmreset-no">Cancel</button>' : ''}` : ''}</div></div>`;
  }
  function maxStep() {
    if (!gm.team) return 1;
    const c = season();
    if (!(c.br && c.br.champion)) return 2;
    if (!gm.cpu) return 4;
    if (!gm.cpuFA) return 5;
    if (!gm.draft) return 6;
    if (!gm.season) return 7;
    return 8;
  }
  const head = (title, sub) => `<div class="gm-head"><div><h2>${title}</h2>${sub ? `<p class="muted">${sub}</p>` : ''}</div>${gm.team ? `<span class="gm-team">${gm.team} ${logo(gm.team, 'sm')}</span>` : ''}</div>`;
  const nav = (next, label = 'Continue', disabled) => `<div class="gm-foot"><div class="muted" style="font-size:13px">${gm.step > 1 ? '<button class="btn ghost" data-act="back">← Back</button>' : ''}</div>
    <button class="btn primary gm-go" data-act="${next}" ${disabled ? 'disabled' : ''}>${label}</button></div>`;
  function capBar(t) {
    const ci = capInfo(t);
    const cell = (k, v, cls = '') => `<div class="gm-cap-c ${cls}"><span>${k}</span><b class="num">${money(v)}</b></div>`;
    return `<div class="gm-cap">${cell('Salary Cap', ci.cap)}${cell('Carryover (est.)', ci.carry)}${cell('Reserved for Draft Picks', ci.rookies)}${cell('Active Cap Hit', ci.active)}${cell('Dead Money', ci.dead)}${cell('Cap Space Rem.', ci.space, ci.space < 0 ? 'bad' : 'good')}</div>`;
  }
  const posTabs = (cur, act) => `<div class="gm-pos">${['ALL', ...ORDER.filter(g => g !== 'LS')].map(g => `<button data-act="${act}" data-g="${g}" aria-pressed="${cur === g}">${g}</button>`).join('')}</div>`;
  const IC_X = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
  const IC_PLUS = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M8 2.5v11M2.5 8h11" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
  const ovrTag = o => `<span class="ovr ${o >= 85 ? 'a' : o >= 75 ? 'b' : o >= 65 ? 'c' : 'd'}">${o}</span>`;

  /* ---------- steps ---------- */
  function step1() {
    const conf = c => `<div class="gm-conf"><div class="gm-conf-h ${c.toLowerCase()}">${c}</div><div class="gm-tgrid">${TEAMS.filter(t => T[t].conf === c).sort().map(t =>
      `<button class="gm-tsel" data-act="team" data-t="${t}" aria-pressed="${gm.team === t}">${logo(t, 'lg')}<b>${t}</b></button>`).join('')}</div></div>`;
    return head('Select Team', 'Act as the GM of your favorite team, run the entire offseason, and see how your moves change next season.') +
      `<div class="gm-confs">${conf('AFC')}${conf('NFC')}</div>` + nav('to2', 'Continue', !gm.team);
  }
  function earnedPick(c) {
    const t = gm.team, order = c.dord.order, slot = order.indexOf(t) + 1, why = c.dord.why[t];
    const mine = pickBase().filter(p => p.owner === t), r1 = mine.filter(p => p.round === 1);
    const own = pickBase().find(p => p.round === 1 && p.orig === t);
    const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
    return `<div class="gm-card"><span class="eyebrow">2027 draft pick earned</span><div class="gm-big">${ord(slot)} overall</div>
      <div class="muted">${esc(why)} · ${recStr(c.S[t].all)}${own && own.owner !== t ? ` · <b style="color:var(--accent)">this pick belongs to ${own.owner}</b> from an earlier trade` : ''}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${mine.map(p => `<span class="rpick ${p.round === 1 ? 'now' : ''}" title="Round ${p.round}, pick ${p.inRound}"><b>#${p.no}</b> R${p.round}${p.orig !== t ? ` <span class="muted">${p.orig}</span>` : ''}</span>`).join('')}</div>
      <div class="muted" style="font-size:12.5px;margin-top:4px">${r1.length ? `${r1.length} first-round pick${r1.length > 1 ? 's' : ''}` : 'No first-round pick'} · ${mine.length} picks in all 7 rounds</div></div>`;
  }
  function step2() {
    const c = season(), left = D.games.filter(g => !window.NFLSeason.resOf(g)).length;
    const done = !!(c.br && c.br.champion), p = perf2026(c, gm.team);
    return head('2026-27 Results', 'Finish the 2026 season first. The final standings set the draft order and the 2027 schedule.') +
      `<div class="gm-body"><div class="gm-cards">
        <div class="gm-card"><span class="eyebrow">${T[gm.team].name}</span><div class="gm-big">${p.rec}</div><div class="muted">${T[gm.team].div}: ${p.dr}${['st', 'nd', 'rd', 'th'][Math.min(3, p.dr - 1)]} · Conference: ${p.cr}${p.cr === 1 ? 'st' : p.cr === 2 ? 'nd' : p.cr === 3 ? 'rd' : 'th'} · ${p.round}</div></div>
        ${done ? earnedPick(c) : ''}
        <div class="gm-card"><span class="eyebrow">Season status</span><div class="gm-big">${done ? 'Complete' : left ? left + ' games left' : 'Playoffs left'}</div>
          <div class="muted">${done ? `Champion: ${T[c.br.champion].name}` : 'Uses the same results as the Season Simulator tab: real scores so far plus any picks you made there.'}</div></div></div>
        <div class="start-row" style="margin-top:14px">
          <button class="btn primary" data-act="simall" ${done ? 'disabled' : ''}>Simulate rest of season & playoffs</button>
          <button class="btn" data-act="openseason">Pick games in the Season Simulator ↗</button>
          <button class="btn ghost" data-act="resim" ${done ? '' : 'disabled'}>Re-simulate everything I didn't pick</button></div></div>` + nav('to3', 'Continue', !done);
  }
  function step3() {
    window.NFLCoach.initCpu(gm, rng);
    const tabs3 = `<div class="stabs" style="margin:0 16px">${[['coach', 'Coaching Staff'], ['roster', 'Cuts & Restructures']].map(([k, l]) => `<button data-act="s3tab" data-k="${k}" aria-selected="${gm.s3 === k}">${l}</button>`).join('')}</div>`;
    if (gm.s3 === 'coach') return head('Coaching Staff', 'Fire and hire your head coach and coordinators, or keep everyone. Then manage contracts in the next tab.') + tabs3 +
      `<div class="gm-body">${window.NFLCoach.html(gm)}</div>` + nav('s3roster', 'Continue to Contracts');
    const t = gm.team, recs = gm.showRec.cuts ? recCuts() : null;
    const list = Object.values(BASE).filter(p => p.team === t && !gm.pown[p.oid]).filter(p => gm.rosPos === 'ALL' || p.g === gm.rosPos).sort((a, b) => b.cap - a.cap);
    const rmap = {}; (recs || []).forEach(r => (rmap[r.oid] = r));
    return head('Cut Players / Restructure Contracts', '2027 contracts from Over The Cap. Cutting saves the cap hit minus dead money; restructuring turns salary into a bonus spread over the deal.') + tabs3 + capBar(t) +
      `<div class="gm-body">${recs ? `<div class="gm-rec"><div class="gm-rec-h"><b>Recommended moves</b><span class="muted">${recs.length ? 'Based on cap savings, rating, age and whether he starts.' : 'Nothing stands out. Your contracts look efficient.'}</span>
          ${recs.length ? '<button class="btn sm primary" data-act="applycuts">Apply all</button>' : ''}<button class="btn sm ghost" data-act="rec" data-k="cuts">Hide</button></div>
          ${recs.map(r => `<div class="gm-rec-r"><b>${r.act === 'cut' ? 'Cut' : 'Restructure'} ${esc(BASE[r.oid].n)}</b><span class="muted">${esc(r.why)}</span></div>`).join('')}</div>`
        : '<button class="btn" data-act="rec" data-k="cuts" style="margin-bottom:10px">★ Show recommended moves</button>'}
      ${posTabs(gm.rosPos, 'rospos')}
      <div class="board-wrap"><table class="gm-t"><thead><tr><th>Player</th><th>Pos</th><th>OVR</th><th>Age</th><th>Cap Hit</th><th>Dead Money</th><th>Cap Savings (Cut)</th><th>Restructure Savings</th><th class="ctr">Cut</th><th class="ctr">Restructure</th></tr></thead><tbody>
      ${list.map(p => `<tr class="${gm.cuts[p.oid] ? 'is-cut' : gm.rest[p.oid] ? 'is-rest' : ''} ${rmap[p.oid] ? 'is-rec' : ''}"><td>${pname(p, 'C')}${rmap[p.oid] ? ' <span class="tag user">Rec.</span>' : ''}</td><td>${p.g}</td><td>${ovrTag(p.ovr)}</td><td class="num">${p.age27}</td>
        <td class="num">${money(p.cap)}</td><td class="num">${money(p.dead)}</td><td class="num ${p.save < 0 ? 'neg' : ''}">${money(p.save)}</td><td class="num">${money(p.rs)}</td>
        <td class="ctr"><button class="gm-ic ${gm.cuts[p.oid] ? 'on' : ''}" data-act="cut" data-o="${p.oid}" aria-label="Cut ${esc(p.n)}" title="${gm.cuts[p.oid] ? 'Undo cut' : 'Cut'}">${IC_X}</button></td>
        <td class="ctr"><button class="gm-ic ${gm.rest[p.oid] ? 'on' : ''}" data-act="rest" data-o="${p.oid}" ${p.rs > 0 ? '' : 'disabled'} aria-label="Restructure ${esc(p.n)}" title="${gm.rest[p.oid] ? 'Undo restructure' : 'Restructure'}">${IC_PLUS}</button></td></tr>`).join('') || '<tr><td colspan="10" class="empty">No players at this position.</td></tr>'}
      </tbody></table></div></div>` + nav('to4');
  }
  function step4() {
    const t = gm.team, recs = gm.showRec.resign ? recResign() : null, rmap = {}; (recs || []).forEach(r => (rmap[r.oid] = r));
    const fas = Object.values(FA0).filter(f => f.team === t && !f.released).sort((a, b) => b.ovr - a.ovr);
    const ed = gm.view.edit;
    return head('Re-sign & Tag Players', 'Your players with expiring contracts. Re-sign them, use your one franchise tag, or let them reach free agency.') + capBar(t) +
      `<div class="gm-body">${recs ? `<div class="gm-rec"><div class="gm-rec-h"><b>Recommended moves</b><span class="muted">Keeps good-value players, tags only elite ones, and protects your cap space.</span>
        <button class="btn sm primary" data-act="applyresign">Apply all</button><button class="btn sm ghost" data-act="rec" data-k="resign">Hide</button></div>
        ${recs.map(r => `<div class="gm-rec-r"><b>${{ resign: 'Re-sign', tag: 'Franchise tag', walk: 'Let go' }[r.act]}: ${esc(FA0[t + ':' + r.oid].n)}</b><span class="muted">${esc(r.why)}</span></div>`).join('')}</div>`
        : '<button class="btn" data-act="rec" data-k="resign" style="margin-bottom:10px">★ Show recommended moves</button>'}
      <div class="board-wrap"><table class="gm-t"><thead><tr><th>Player</th><th>Pos</th><th>OVR</th><th>Age</th><th>Type</th><th>2026 Cap</th><th>Asking (per yr)</th><th>Status</th><th></th></tr></thead><tbody>
      ${fas.map(f => {
        const s = faStatus(f.key), tag = TAG[f.g] || 5e6;
        const editing = ed === f.oid;
        return `<tr class="${s ? 'is-rest' : ''}"><td>${pname(f, 'F')}${rmap[f.oid] ? ` <span class="tag user">${{ resign: 'Re-sign', tag: 'Tag', walk: 'Let go' }[rmap[f.oid].act]}</span>` : ''}</td><td>${f.g}</td><td>${ovrTag(f.ovr)}</td><td class="num">${f.age27}</td><td>${f.type}</td>
          <td class="num">${money(f.cap26)}</td><td class="num">${mm(f.ask)} × ${f.yrs}</td><td>${s ? `<b>${s.how}</b> ${mm(s.apy)}${s.yrs > 1 ? ' × ' + s.yrs : ''}` : '<span class="muted">Expiring</span>'}</td>
          <td style="white-space:nowrap">${s ? `<button class="btn sm" data-act="unkeep" data-o="${f.oid}">Undo</button>` : editing ? `<span class="gm-offer"><label>$M/yr <input id="rs-apy" type="number" step="0.1" min="0.8" value="${(f.ask / 1e6).toFixed(1)}"></label><label>Yrs <input id="rs-yrs" type="number" min="1" max="5" value="${f.yrs}"></label>
            <button class="btn sm primary" data-act="resign" data-o="${f.oid}">Offer</button><button class="btn sm ghost" data-act="edit" data-o="">✕</button></span>`
            : `<button class="btn sm primary" data-act="edit" data-o="${f.oid}">Re-sign</button> <button class="btn sm" data-act="tag" data-o="${f.oid}" ${gm.tag ? 'disabled' : ''} title="One-year franchise tag">Tag ${mm(tag)}</button>`}</td></tr>`;
      }).join('') || '<tr><td colspan="9" class="empty">No expiring contracts.</td></tr>'}
      </tbody></table></div>
      <p class="note" style="padding:8px 0 0">Asking prices come from each player's position, rating and age. A player accepts an offer at or above his asking price, or within 5% of it with an extra year. Tag amounts are projected 2027 franchise tags.</p></div>` + nav('to5');
  }
  function step5() {
    const t = gm.team, needs = needsOf(t), ci = capInfo(t);
    const tabs = `<div class="stabs" style="margin-bottom:12px">${[['fa', 'Sign Free Agents'], ['tr', 'Make Trades']].map(([k, l]) => `<button data-act="fatab" data-k="${k}" aria-selected="${gm.faTab === k}">${l}</button>`).join('')}</div>`;
    const top = `<div class="gm-cap gm-cap-3"><div class="gm-cap-c ${ci.space < 0 ? 'bad' : 'good'}"><span>Cap Space Rem.</span><b class="num">${money(ci.space)}</b></div><div class="gm-cap-c"><span>Your Team's Needs</span><b>${needs.join(', ') || 'None'}</b></div>
      <div class="gm-cap-c"><span>Moves</span><b>${Object.keys(gm.sign).length} signed · ${gm.trades.length} trades</b></div></div>`;
    return head(gm.faTab === 'fa' ? 'Simulate Free Agency' : 'Trades', 'Other teams have already re-signed or tagged some of their players. Everyone else is on the market.') + top + `<div class="gm-body">${tabs}${gm.faTab === 'fa' ? faView() : tradeView()}</div>` + nav('to6', 'Complete Free Agency');
  }
  /* ---------- player profiles (career stats, awards, news); loaded on first use ---------- */
  let PROF = window.NFL_PLAYER_PROFILES || null, profLoading = null;
  function loadProfiles() {
    if (PROF) return Promise.resolve(PROF);
    if (!profLoading) profLoading = fetch('nfl-profiles.json').then(r => { if (!r.ok) throw new Error('http'); return r.json(); })
      .catch(() => new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'nfl-profiles.js'; sc.onload = () => res(window.NFL_PLAYER_PROFILES); sc.onerror = rej; document.head.appendChild(sc); }))
      .then(p => (PROF = p || {})).catch(() => (PROF = {}));
    return profLoading;
  }
  let _honT = null; // set while drawing the results screen: player -> team lookup for honors
  const pname = (x, kind) => {
    const key = kind === 'C' ? 'C' + x.oid : kind === 'F' ? 'F' + x.key : x.rookie ? 'R' + x.idx : x.key;
    const t = _honT && (_honT[x.key] || null);
    return `<button class="plink" data-act="pp" data-key="${esc(key)}" title="View ${esc(x.n)}'s profile">${esc(x.n)}</button>${t ? honorTags(t, x) : ''}`;
  };
  const pm = document.createElement('div'); document.body.appendChild(pm);
  function closeProf() { pm.innerHTML = ''; }
  function openProf(key) {
    if (key[0] === 'R') {
      const rk = gm.season && TEAMS.map(t => roster(t).find(y => y.rookie && y.idx === +key.slice(1))).find(Boolean);
      if (!rk) { window.NFLDraft.showProspect(+key.slice(1)); return; }
      const team = TEAMS.find(t => roster(t).some(y => y.rookie && y.idx === rk.idx)) || gm.team;
      pm.innerHTML = `<div class="overlay" data-act="ppbg"><div class="modal panel wide" role="dialog" aria-modal="true" aria-label="${esc(rk.n)}">
        <div class="ph" style="align-items:flex-start"><div style="display:flex;gap:12px;align-items:center">${logo(team, 'lg')}<div><div style="font-family:var(--f-display);font-weight:800;font-size:26px;line-height:1.05;text-transform:uppercase">${esc(rk.n)}</div>
        <div class="muted">${rk.g} · ${T[team].name} · rookie ${ovrTag(rk.ovr)} · ${esc(rk.status)}</div></div></div><button class="btn sm ghost" data-act="ppclose" aria-label="Close">✕</button></div>
        <div class="mbody">${season27Html(rk, team)}<p style="margin:8px 0 0"><button class="btn sm" data-act="ppscout" data-i="${rk.idx}">College stats & scouting report</button></p></div></div></div>`;
      return;
    }
    if (key[0] === 'F' && FA0[key.slice(1)] && FA0[key.slice(1)].udfa != null) { window.NFLDraft.showProspect(FA0[key.slice(1)].udfa); return; }
    const x = key[0] === 'C' ? Object.assign({}, BASE[key.slice(1)], { kind: 'C' }) : Object.assign({}, FA0[key.slice(1)], { kind: 'F' });
    if (!x || !x.n) return;
    pm.innerHTML = `<div class="overlay" data-act="ppbg"><div class="modal panel wide" role="dialog" aria-modal="true" aria-label="${esc(x.n)}">${profHtml(x, null)}</div></div>`;
    loadProfiles().then(P => { if (pm.innerHTML) pm.querySelector('.modal').innerHTML = profHtml(x, (P || {})[x.id] || {}); });
  }
  /* projected 2027-28 line for a player on a team's 2027 roster */
  const S27_LAB = { pYds: 'Pass Yds', pTD: 'Pass TD', rYds: 'Rush Yds', rTD: 'Rush TD', rec: 'Rec', recYds: 'Rec Yds', recTD: 'Rec TD', sacks: 'Sacks', tkl: 'Tackles', INT: 'INT' };
  /* fantasy football, PPR: 0.04/pass yd, 4/pass TD, 0.1/rush or rec yd, 6/rush or rec TD, 1/reception */
  const FPOS = ['QB', 'RB', 'WR', 'TE'];
  const fpts = s => (s.pYds || 0) * 0.04 + (s.pTD || 0) * 4 + (s.rYds || 0) * 0.1 + (s.rTD || 0) * 6 + (s.rec || 0) + (s.recYds || 0) * 0.1 + (s.recTD || 0) * 6;
  let _fr = null;
  const projSig = () => TEAMS.map(t => projectTeam(t));
  const fresh2 = c => c && c.n === gm.season.n && c.sig && c.sig.length === TEAMS.length && projSig().every((x, i) => x === c.sig[i]);
  function fantasyRanks() {
    if (fresh2(_fr)) return _fr;
    const r = { n: gm.season.n, sig: projSig(), by: {} };
    FPOS.forEach(g => leaguePlayers().filter(e => e.x.g === g && fpts(e.s) > 0).sort((a, b) => fpts(b.s) - fpts(a.s)).forEach((e, i) => (r.by[e.t + '|' + e.x.key] = i + 1)));
    return (_fr = r);
  }
  let _kr = null;
  function fantasyOf(e) {
    if (gm.season && e && e.k) {
      if (!fresh2(_kr)) { _kr = { n: gm.season.n, sig: projSig(), by: {} }; leaguePlayers().filter(x => x.k).sort((a, b) => b.k.fpts - a.k.fpts).forEach((x, i) => (_kr.by[x.t + '|' + x.x.key] = i + 1)); }
      return { tot: e.k.fpts, avg: Math.round(e.k.fpts / Math.max(1, e.gp) * 10) / 10, rank: _kr.by[e.t + '|' + e.x.key], pos: 'K' };
    }
    if (!gm.season || !e || !e.x || !FPOS.includes(e.x.g)) return null;
    const tot = fpts(e.s); if (tot <= 0) return null;
    return { tot: Math.round(tot * 10) / 10, avg: e.gp ? Math.round(tot / e.gp * 10) / 10 : 0, rank: fantasyRanks().by[e.t + '|' + e.x.key], pos: e.x.g };
  }
  function leaguePlayers() { return TEAMS.flatMap(t => Object.values(projectTeam(t).per).filter(e => e.x)); }
  const statLine = e => { const s = e.s, out = [];
    if (s.pYds) out.push(`${s.pYds} pass yds, ${s.pTD || 0} TD`); if (s.rYds > 150) out.push(`${s.rYds} rush yds, ${s.rTD || 0} TD`);
    if (s.recYds) out.push(`${s.rec || 0} rec, ${s.recYds} yds, ${s.recTD || 0} TD`); if (s.sacks) out.push(`${s.sacks} sacks`); if (s.INT) out.push(`${s.INT} INT`); if (s.tkl) out.push(`${s.tkl} tackles`);
    if (e.ol) out.push(`${e.ol.grade} grade, ${e.ol.sacks} sacks allowed`);
    if (e.k) out.push(`${e.k.fgm}/${e.k.fga} FG (${e.k.pct}%), ${e.k.m50} from 50+`);
    if (e.p) out.push(`${e.p.avg} avg, ${e.p.in20} inside 20`);
    return out.join(' · '); };
  let _aw = null;
  function awardsData() {
    if (fresh2(_aw)) return _aw;
    const all = leaguePlayers(), s = gm.season, c = season();
    const wins = t => s.stand[t].all.w + 0.5 * s.stand[t].all.t;
    const off = e => (e.s.rYds || 0) / 10 + (e.s.recYds || 0) / 10 + ((e.s.rTD || 0) + (e.s.recTD || 0)) * 6;
    const def = e => (e.s.sacks || 0) * 5 + (e.s.INT || 0) * 8 + (e.s.tkl || 0) * 0.25 + Math.max(0, e.x.ovr - 80) * 0.6;
    const mvp = e => e.x.g === 'QB' ? (e.s.pYds || 0) / 40 + (e.s.pTD || 0) * 4 + (e.s.rYds || 0) / 20 + (e.s.rTD || 0) * 6 + wins(e.t) * 9 : off(e) * 0.85 + wins(e.t) * 6;
    const isDef = e => ['EDGE', 'DL', 'LB', 'CB', 'S'].includes(e.x.g), isOff = e => ['QB', 'RB', 'WR', 'TE'].includes(e.x.g);
    const rank = (list, f) => list.map(e => [e, f(e)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
    const MVP = rank(all.filter(isOff), mvp);
    const OPOY = rank(all.filter(e => isOff(e) && e !== MVP[0]), e => e.x.g === 'QB' ? mvp(e) * 0.8 : off(e));
    const DPOY = rank(all.filter(isDef), def);
    const OROY = rank(all.filter(e => e.x.rookie && isOff(e)), e => e.x.g === 'QB' ? mvp(e) * 0.7 : off(e));
    const DROY = rank(all.filter(e => e.x.rookie && isDef(e)), def);
    const coach = TEAMS.map(t => [t, wins(t) - (c.S[t].all.w + 0.5 * c.S[t].all.t)]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    // (card is built in awardsHtml)
    const AP = [['QB', 1], ['RB', 1], ['WR', 3], ['TE', 1], ['OT', 2], ['IOL', 3], ['EDGE', 2], ['DL', 2], ['LB', 2], ['CB', 2], ['S', 2], ['K', 1], ['P', 1]];
    const apScore = e => (e.x.g === 'QB' ? mvp(e) : isOff(e) ? off(e) : isDef(e) ? def(e) : e.ol ? e.ol.grade * 1.5 : e.k ? e.k.pct * 1.2 + e.k.m50 * 3 : e.p ? e.p.avg * 3 + e.p.in20 : 0) + e.x.ovr * 0.6 + (e.role === 'Starter' ? 10 : -50);
    const allPro = AP.map(([g, n]) => [g, all.filter(e => e.x.g === g && e.gp >= 12).sort((a, b) => apScore(b) - apScore(a)).slice(0, n)]);
    const allRookie = AP.map(([g, n]) => [g, all.filter(e => e.x.g === g && e.x.rookie && e.gp >= 6).sort((a, b) => apScore(b) - apScore(a)).slice(0, n)]).filter(([, l]) => l.length);
    // honors by player: awards, All-Pro / All-Rookie, NFL stat leaders and single-season records
    const by = {}, add = (e, h) => { const k = e.t + '|' + e.x.key; (by[k] = by[k] || []).push(h); };
    [['MVP', MVP], ['OPOY', OPOY], ['DPOY', DPOY], ['OROY', OROY], ['DROY', DROY]].forEach(([k, l]) => l[0] && add(l[0], { lab: k, cls: 'aw', title: { MVP: 'Most Valuable Player', OPOY: 'Offensive Player of the Year', DPOY: 'Defensive Player of the Year', OROY: 'Offensive Rookie of the Year', DROY: 'Defensive Rookie of the Year' }[k] }));
    allPro.forEach(([, l]) => l.forEach(e => add(e, { lab: 'All-Pro', cls: 'ap', title: 'First-team All-Pro' })));
    allRookie.forEach(([, l]) => l.forEach(e => add(e, { lab: 'All-Rookie', cls: 'ar', title: 'All-Rookie first team' })));
    const LEAD = { pYds: 'pass yds', pTD: 'pass TD', rYds: 'rush yds', rTD: 'rush TD', recYds: 'rec yds', rec: 'catches', recTD: 'rec TD', sacks: 'sacks', tkl: 'tackles', INT: 'INT' };
    const REC = { pYds: [5477, 'Peyton Manning, 2013'], pTD: [55, 'Peyton Manning, 2013'], rYds: [2105, 'Eric Dickerson, 1984'], rTD: [28, 'LaDainian Tomlinson, 2006'], recYds: [1964, 'Calvin Johnson, 2012'], rec: [149, 'Michael Thomas, 2019'], recTD: [23, 'Randy Moss, 2007'], sacks: [22.5, 'Strahan & Watt'], INT: [14, 'Night Train Lane, 1952'] };
    Object.entries(LEAD).forEach(([k, l]) => {
      const top = all.filter(e => e.s[k] > 0).sort((a, b) => b.s[k] - a.s[k])[0]; if (!top) return;
      add(top, { lab: `Led NFL: ${l}`, cls: 'ld', title: `League leader with ${top.s[k]} ${l}` });
      all.filter(e => REC[k] && e.s[k] > REC[k][0]).forEach(e => add(e, { lab: `NFL record: ${e.s[k]} ${l}`, cls: 'rec', title: `Breaks the single-season record of ${REC[k][0]} (${REC[k][1]})` }));
    });
    return (_aw = { n: s.n, sig: projSig(), all, MVP, OPOY, DPOY, OROY, DROY, coach, allPro, allRookie, by });
  }
  function honors(t, x, max = 3) {
    if (!gm.season || !x) return [];
    const l = (awardsData().by[t + '|' + x.key] || []);
    const order = { aw: 0, rec: 1, ap: 2, ar: 3, ld: 4 };
    return l.slice().sort((a, b) => order[a.cls] - order[b.cls]).slice(0, max);
  }
  const honorTags = (t, x, max) => honors(t, x, max).map(h => `<span class="hon ${h.cls}" title="${esc(h.title)}">${h.cls === 'aw' ? '🏆 ' : h.cls === 'rec' ? '★ ' : ''}${esc(h.lab)}</span>`).join('');
  function awardsHtml() {
    const s = gm.season, c = season();
    const { MVP, OPOY, DPOY, OROY, DROY, coach, allPro, allRookie } = awardsData();
    const card = (title, list) => `<div class="panel gm-award"><div class="ph"><h3>${title}</h3></div>${list.length ? list.map((e, i) => `<div class="lp ${i === 0 ? 'win' : ''} ${e.t === gm.team ? 'mine' : ''}"><span class="n">${i === 0 ? '🏆' : i + 1}</span>${logo(e.t, 'sm')}
      <span class="pl">${pname(e.x)}<span>${e.x.g} · ${T[e.t].nick} (${recStr(s.stand[e.t].all)}) · ${esc(statLine(e))}</span></span></div>`).join('') : '<div class="note">No qualifying players</div>'}</div>`;
    const myAR = allRookie.flatMap(([, l]) => l).filter(e => e.t === gm.team).length;
    const mine = [['MVP', MVP], ['OPOY', OPOY], ['DPOY', DPOY], ['OROY', OROY], ['DROY', DROY]].filter(([, l]) => l[0] && l[0].t === gm.team).map(([k, l]) => `${k}: ${l[0].x.n}`);
    const myAP = allPro.flatMap(([, l]) => l).filter(e => e.t === gm.team).length;
    return `<div class="gm-res-h" style="background:var(--head)"><b>2027-28 Season Awards</b></div>
      ${mine.length || myAP || myAR ? `<div class="gm-rec" style="margin-bottom:12px"><b>${T[gm.team].nick}:</b> ${[...mine, myAP ? `${myAP} All-Pro selection${myAP > 1 ? 's' : ''}` : '', myAR ? `${myAR} All-Rookie selection${myAR > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      <div class="gm-rosgrid">${card('Most Valuable Player', MVP)}${card('Offensive Player of the Year', OPOY)}${card('Defensive Player of the Year', DPOY)}
        ${card('Offensive Rookie of the Year', OROY)}${card('Defensive Rookie of the Year', DROY)}
        <div class="panel gm-award"><div class="ph"><h3>Coach of the Year</h3></div>${coach.map(([t, d], i) => `<div class="lp ${i === 0 ? 'win' : ''} ${t === gm.team ? 'mine' : ''}"><span class="n">${i === 0 ? '🏆' : i + 1}</span>${logo(t, 'sm')}<span class="pl"><b>${(window.NFLCoach && NFLCoach.holder(gm, t, 'HC')) ? esc(NFLCoach.holder(gm, t, 'HC')) + ', ' : ''}${T[t].name}</b><span>${recStr(c.S[t].all)} → ${recStr(s.stand[t].all)} (${d >= 0 ? '+' : ''}${d} wins)</span></span></div>`).join('')}</div></div>
      <div class="gm-band">All-Pro First Team</div>
      <div class="gm-rosgrid">${allPro.map(([g, l]) => `<div class="panel"><div class="ph"><h3>${g}</h3></div>${l.map(e => `<div class="lp ${e.t === gm.team ? 'mine' : ''}">${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t} · OVR ${e.x.ovr}${statLine(e) ? ' · ' + esc(statLine(e)) : ''}</span></span></div>`).join('')}</div>`).join('')}</div>
      <div class="gm-band">All-Rookie First Team</div>
      <div class="gm-rosgrid">${allRookie.map(([g, l]) => `<div class="panel"><div class="ph"><h3>${g}</h3></div>${l.map(e => `<div class="lp ${e.t === gm.team ? 'mine' : ''}">${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t} · ${esc(e.x.status || 'Rookie')} · OVR ${e.x.ovr}${statLine(e) ? ' · ' + esc(statLine(e)) : ''}</span></span></div>`).join('')}</div>`).join('')}</div>
      <p class="note">Fantasy points use PPR scoring (1 per catch, 0.1 per rushing or receiving yard, 6 per rushing or receiving TD, 0.04 per passing yard, 4 per passing TD). Awards are chosen from the simulated 2027-28 season: MVP weighs production and team wins, the player awards weigh production (and rating for defenders), Coach of the Year goes to the biggest improvement in wins. Super Bowl LXII champion: <b>${s.champ ? T[s.champ].name : '—'}</b>.</p>`;
  }
  const gradeBand = v => typeof v !== 'number' ? '' : v >= 80 ? 'hi' : v >= 65 ? 'mid' : 'lo';
  let _olr = null;
  function olRank(e) {
    if (!fresh2(_olr)) { _olr = { n: gm.season.n, sig: projSig(), by: {} }; ['OT', 'IOL'].forEach(g => leaguePlayers().filter(x => x.x.g === g && x.ol && x.role === 'Starter').sort((a, b) => b.ol.grade - a.ol.grade).forEach((x, i) => (_olr.by[x.t + '|' + x.x.key] = i + 1))); }
    return _olr.by[e.t + '|' + e.x.key];
  }
  function line27(t, x) {
    if (!gm.season) return '';
    const e = projectTeam(t).per[x.key]; if (!e) return '';
    const parts = Object.entries(e.s).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${v} ${S27_LAB[k]}`);
    const f = fantasyOf(e);
    return `<br><span style="color:var(--ink)">${e.gp} G${e.gs ? ' · ' + e.gs + ' GS' : ''}${parts.length ? ' · ' + parts.join(' · ') : ''}${f ? ` · <b>${f.tot} FPTS</b> (${f.pos}${f.rank || '—'})` : ''}${e.k ? ` · ${e.k.fgm}/${e.k.fga} FG · ${e.k.xpm}/${e.k.xpa} XP` : ''}${e.p ? ` · ${e.p.punts} punts · ${e.p.avg} avg` : ''}${e.ol ? ` · <b>Grade ${e.ol.grade}</b>${e.role === 'Starter' && olRank(e) ? ` (${x.g}${olRank(e)})` : ''} · ${e.ol.sacks} sacks allowed` : ''}</span>`;
  }
  function season27Html(x, team) {
    if (!gm.season || !team) return '';
    const key = x.rookie ? x.key : x.kind === 'C' ? 'C' + x.oid : 'F' + x.key;
    const pr = projectTeam(team), e = pr.per[key];
    if (!e) return '';
    const st = Object.entries(e.s).filter(([, v]) => v > 0);
    const derived = [];
    if (e.s.rYds) derived.push(['Rush att', Math.round(e.s.rYds / 4.4)], ['Yds/carry', (e.s.rYds / Math.max(1, Math.round(e.s.rYds / 4.4))).toFixed(1)]);
    if (e.s.rec && e.s.recYds) derived.push(['Targets', Math.round(e.s.rec / 0.66)], ['Yds/catch', (e.s.recYds / e.s.rec).toFixed(1)]);
    if (e.s.pYds) derived.push(['Yds/game', Math.round(e.s.pYds / Math.max(1, e.gp))]);
    const p27 = perf2027(team);
    const f = fantasyOf(e);
    const cells = [['Games', e.gp], ['Starts', e.gs], ...st.map(([k, v]) => [S27_LAB[k] || k, v]), ...derived,
      ...(f ? [[f.pos === 'K' ? 'Fantasy pts' : 'Fantasy pts (PPR)', f.tot], ['Fantasy pts / game', f.avg], ['Fantasy rank', f.rank ? f.pos + f.rank : '—']] : [])];
    const hon = honors(team, e.x, 9);
    return `<div class="gm-s27"><div class="gm-s27-h"><span class="eyebrow" style="color:var(--accent)">2027-28 season (simulated)</span>${hon.length ? `<div style="margin-top:4px">${honorTags(team, e.x, 9)}</div>` : ''}
        <span class="muted">${esc(e.role)} · ${T[team].nick} ${p27 ? p27.rec + ', ' + p27.round : ''}${e.missed ? ` · missed ${e.missed} games` : ''}</span></div>
      <div class="gm-s27-g">${cells.map(([k, v]) => `<div><b class="num">${v}</b><span>${esc(k)}</span></div>`).join('')}</div>
      ${e.k ? `<div class="gm-s27-g" style="margin-top:8px">${[['FG made', e.k.fgm], ['FG att', e.k.fga], ['FG %', e.k.pct], ['0-39 yds', e.k.m39 + '/' + e.k.a39], ['40-49 yds', e.k.m49 + '/' + e.k.a49], ['50+ yds', e.k.m50 + '/' + e.k.a50], ['Long', e.k.lng], ['XP', e.k.xpm + '/' + e.k.xpa], ['Points', e.k.pts]].map(([k, v]) => `<div><b class="num">${v}</b><span>${k}</span></div>`).join('')}</div>
        <p class="note" style="padding:4px 0 0">Kicker fantasy scoring: 3 pts for FGs under 40 yards, 4 for 40-49, 5 for 50+, 1 per extra point, -1 for each miss.</p>` : ''}
      ${e.p ? `<div class="gm-s27-g" style="margin-top:8px">${[['Punts', e.p.punts], ['Average', e.p.avg], ['Net avg', e.p.net], ['Inside 20', e.p.in20], ['Long', e.p.lng]].map(([k, v]) => `<div><b class="num">${v}</b><span>${k}</span></div>`).join('')}</div>` : ''}
      ${e.ol ? `<div class="gm-s27-g" style="margin-top:8px">${[['Overall grade', e.ol.grade], ['Pass block', e.ol.pass], ['Run block', e.ol.run], ['Snaps', e.ol.snaps], ['Sacks allowed', e.ol.sacks], ['Pressures allowed', e.ol.pressures], ['Penalties', e.ol.pen], ['Grade rank', olRank(e) ? x.g + olRank(e) : '—']].map(([k, v]) => `<div class="${/grade|block/i.test(k) ? 'gr-' + gradeBand(v) : ''}"><b class="num">${v}</b><span>${k}</span></div>`).join('')}</div>
        <p class="note" style="padding:4px 0 0">Grades are 0-100 (90+ elite, 80+ high quality, 70+ above average, 60+ average). They come from his rating, his form this season, and how his line protected the quarterback and ran the ball.</p>` :
      !st.length && !e.k && !e.p ? `<p class="note" style="padding:4px 0 0">${e.role === 'Starter' ? 'No box-score totals projected for this role.' : 'Limited snaps as a backup.'}</p>` : ''}</div>`;
  }
  function profHtml(x, pr) {
    const team = x.kind === 'C' ? ownerOf(x.oid) : (faStatus(x.key) || {}).team || x.team;
    const head = `<div class="ph" style="align-items:flex-start;gap:12px"><div style="display:flex;gap:12px;align-items:center;min-width:0">${logo(team, 'lg')}
        <div style="min-width:0"><div style="font-family:var(--f-display);font-weight:800;font-size:26px;line-height:1.05;text-transform:uppercase">${esc(x.n)}</div>
        <div class="muted">${x.g} · ${T[team].name} · age ${x.age27 - 1} ${ovrTag(x.ovr)} <span style="font-size:12px">${x.mo ? 'Madden 27 overall, adjusted for 2027' : 'estimated rating'}</span></div></div></div>
        <button class="btn sm ghost" data-act="ppclose" aria-label="Close">✕</button></div>`;
    if (!pr) return head + '<div class="mbody"><p class="muted">Loading career stats…</p></div>';
    const facts = [['Drafted', pr.d || (x.exp === 0 ? 'Rookie' : 'Undrafted')], ['College', pr.col], ['Height', pr.ht], ['Weight', pr.wt], ['Experience', pr.ex], ['Birthplace', pr.bp], ['Jersey', pr.no]].filter(f => f[1]);
    const contract = x.kind === 'C'
      ? [['2027 cap hit', money(x.cap)], ['Years left', x.yrs], ['Dead money if cut', money(x.dead)], ['Savings if cut', money(x.save)], ['Restructure savings', money(x.rs)]]
      : [['Status', x.released ? 'Released' : `${x.type} free agent`], ['2026 cap hit', money(x.cap26)], ['Asking', `${mm(x.ask)} × ${x.yrs} yrs`]];
    const s27 = x.kind === 'F' ? faStatus(x.key) : null;
    if (s27) contract.push(['2027', `${s27.how} with ${s27.team}: ${mm(s27.apy)} × ${s27.yrs}`]);
    const s27h = season27Html(x, team);
    const stats = (pr.st || []).map(c => `<h4>${esc(c.n)}</h4><div class="board-wrap"><table class="st"><thead><tr><th>Year</th><th>Team</th>${c.l.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
      ${c.r.map(r => `<tr>${r.map((v, j) => `<td class="${j > 1 ? 'num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}
      ${c.t ? `<tr><td><b>Career</b></td><td></td>${c.t.map(v => `<td class="num"><b>${esc(v)}</b></td>`).join('')}</tr>` : ''}</tbody></table></div>`).join('');
    const gp = pr.gp ? `<h4>Games played</h4><div class="gp-row">${pr.gp.map(([y, n]) => `<span><b>${n}</b><small>${y}</small></span>`).join('')}</div>` : '';
    return head + `<div class="mbody">${s27h}
      <div class="facts">${facts.map(([k, v]) => `<div><span class="eyebrow">${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
      <h4>Contract</h4><div class="facts">${contract.map(([k, v]) => `<div><span class="eyebrow">${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
      ${pr.aw ? `<h4>Awards & honors</h4><div style="display:flex;gap:6px;flex-wrap:wrap">${pr.aw.map(a => `<span class="nchip done" title="${esc((a.y || []).join(', '))}">${esc(a.c || '')} ${esc(a.n)}${a.y && a.y.length ? ` <span class="muted">(${esc(a.y.join(', '))})</span>` : ''}</span>`).join('')}</div>` : ''}
      ${pr.rw ? `<h4>Latest</h4><p style="margin:0"><b>${esc(pr.rw.h)}</b> ${esc(pr.rw.s)}</p>` : ''}
      ${stats ? `<h4 class="sec">Career stats</h4>${stats}` : ['OT', 'IOL'].includes(x.g) ? '<p class="note" style="padding:0">Offensive linemen don\'t record box-score stats; see games played below.</p>' : ''}
      ${gp}
      ${pr.news ? `<h4>In the news</h4><ul class="blist">${pr.news.map(n => `<li><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.h)}</a> <span class="muted">${esc(n.d)}</span></li>`).join('')}</ul>` : ''}
      ${pr.url ? `<p class="note" style="padding:8px 0 0"><a href="${esc(pr.url)}" target="_blank" rel="noopener">Full ESPN player page ↗</a> · Stats and news from ESPN; contract from Over The Cap.</p>` : ''}
      </div>`;
  }
  pm.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'cres' && b.closest('.cmp-t')) { pm.querySelector('.modal').innerHTML = window.NFLCoach.resumeModal(b.dataset.n); return; }
    if (b.dataset.act === 'chire') { const res = window.NFLCoach.click(gm, 'chire', b); closeProf(); if (res && res.modal) pm.innerHTML = `<div class="overlay" data-act="ppbg"><div class="modal panel" role="dialog" aria-modal="true">${res.modal}</div></div>`;
      if (res === true) { gm.season = null; if (gm.step <= 5) { gm.cpuFA = null; gm.draft = null; } if (gm.coach && gm.coach.cpu) gm.coach.cpu.done = false, gm.coach.cpu.hired = {}; render(); } else save(); return; }
    if (b.dataset.act === 'cnoffer') { const res = window.NFLCoach.click(gm, 'cnoffer', b); if (res && res.modal) pm.querySelector('.modal').innerHTML = res.modal; if (res && res.refresh) { gm.season = null; if (gm.step <= 5) { gm.cpuFA = null; gm.draft = null; } if (gm.coach.cpu) gm.coach.cpu.done = false, gm.coach.cpu.hired = {}; render(); } else save(); return; } if (b.dataset.act === 'ppscout') { closeProf(); window.NFLDraft.showProspect(+b.dataset.i); return; } if (b.dataset.act === 'ppclose' || (b.dataset.act === 'ppbg' && e.target === b)) closeProf(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pm.innerHTML) closeProf(); });

  function rosterPanel(t) {
    const ros = roster(t).filter(x => gm.rosPos === 'ALL' || x.g === gm.rosPos).sort((a, b) => ORDER.indexOf(a.g) - ORDER.indexOf(b.g) || b.ovr - a.ovr);
    return `<div class="panel gm-half"><div class="ph"><h3>Your Roster</h3><span class="muted" style="font-size:13px">${roster(t).length} players</span></div>${posTabs(gm.rosPos, 'rospos')}
      <div class="gm-scroll"><table class="gm-t"><thead><tr><th>Player</th><th>Pos</th><th>OVR</th><th>Status</th><th>Cap Hit</th></tr></thead><tbody>
      ${ros.map(x => `<tr><td>${pname(x)}</td><td>${x.g}</td><td>${ovrTag(x.ovr)}</td><td class="muted">${esc(x.status)}</td><td class="num">${money(x.cap)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  function faView() {
    const t = gm.team, recs = gm.showRec.fa ? recFA() : null;
    const q = gm.faQ.toLowerCase();
    const pool = faPool().filter(f => (gm.faPos === 'ALL' || f.g === gm.faPos) && (!q || f.n.toLowerCase().includes(q))).sort((a, b) => b.ovr - a.ovr).slice(0, 150);
    const off = gm.view.offer;
    return `${recs ? `<div class="gm-rec"><div class="gm-rec-h"><b>Recommended signings</b><span class="muted">Biggest upgrades over your current starters that fit your cap.</span><button class="btn sm ghost" data-act="rec" data-k="fa">Hide</button></div>
        ${recs.map(r => `<div class="gm-rec-r"><b>${pname(r.f, 'F')} (${r.f.g}, OVR ${r.f.ovr})</b><span class="muted">+${r.gain} over your current starter · asks ${mm(r.f.ask)} × ${r.f.yrs}</span><button class="btn sm primary" data-act="quicksign" data-k="${esc(r.f.key)}">Sign at asking</button></div>`).join('') || '<p class="muted">No clear upgrades fit your cap right now.</p>'}</div>`
      : '<button class="btn" data-act="rec" data-k="fa" style="margin-bottom:10px">★ Show recommended signings</button>'}
      <div class="gm-split">${rosterPanel(t)}
      <div class="panel gm-half"><div class="ph"><h3>Available Players</h3><span class="muted" style="font-size:13px">${faPool().length} free agents</span></div>${posTabs(gm.faPos, 'fapos')}
        <div style="padding:8px 12px"><input class="search" id="fa-q" type="search" placeholder="Search players…" value="${esc(gm.faQ)}" style="width:100%"></div>
        <div class="gm-scroll"><table class="gm-t"><thead><tr><th>Player</th><th>Pos</th><th>OVR</th><th>Age</th><th>From</th><th>Asking</th><th></th></tr></thead><tbody>
        ${pool.map(f => `<tr><td>${pname(f, 'F')}${f.released ? ' <span class="tag sim">Released</span>' : ''}</td><td>${f.g}</td><td>${ovrTag(f.ovr)}</td><td class="num">${f.age27}</td><td>${f.team || 'Undrafted rookie'}</td><td class="num">${mm(f.ask)} × ${f.yrs}</td>
          <td style="white-space:nowrap">${off === f.key ? `<span class="gm-offer"><label>$M/yr <input id="of-apy" type="number" step="0.1" min="0.8" value="${(f.ask / 1e6).toFixed(1)}"></label><label>Yrs <input id="of-yrs" type="number" min="1" max="5" value="${f.yrs}"></label>
            <button class="btn sm primary" data-act="offer" data-k="${esc(f.key)}">Send</button><button class="btn sm ghost" data-act="offeropen" data-k="">✕</button></span>` : `<button class="btn sm primary" data-act="offeropen" data-k="${esc(f.key)}">Offer</button>`}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No free agents match.</td></tr>'}
        </tbody></table></div></div></div>
      ${Object.keys(gm.sign).length ? `<p class="note">Signed: ${Object.entries(gm.sign).map(([k, v]) => `${esc(FA0[k].n)} (${mm(v.apy)} × ${v.yrs}) <button class="clr" data-act="unsign" data-k="${esc(k)}">undo</button>`).join(' · ')}</p>` : ''}`;
  }
  function tradeView() {
    const t = gm.team, v = gm.view;
    const partner = v.partner && v.partner !== t ? v.partner : TEAMS.find(x => x !== t);
    v.partner = partner; v.give = v.give || []; v.get = v.get || [];
    const mine = assetsOf(t), theirs = assetsOf(partner);
    const sum = (ids, list) => ids.reduce((a, id) => a + ((list.find(x => x.id === id) || {}).v || 0), 0);
    const g = sum(v.give, mine), r = sum(v.get, theirs);
    const prem = v.get.reduce((a, id) => { const x = theirs.find(y => y.id === id); return a + (x && x.kind === 'player' ? x.v * (keepPremium(partner, x.p) - 1) : 0); }, 0);
    Object.keys(_ros).forEach(k => delete _ros[k]);
    const unwanted = v.give.filter(id => id[0] === 'C').map(id => BASE[id.slice(1)]).filter(p => !wouldStart(partner, p));
    const ok = v.give.length && v.get.length && g >= r + prem && !unwanted.length;
    const capIn = v.get.filter(id => id[0] === 'C').reduce((a, id) => a + BASE[id.slice(1)].cap, 0), capOut = v.give.filter(id => id[0] === 'C').reduce((a, id) => a + BASE[id.slice(1)].saveT, 0);
    const list = (as, sel, side) => {
      const groups = [['player', 'Players'], ['pick', '2027 picks'], ['fut', '2028 picks']];
      return groups.map(([k, l]) => { const it = as.filter(a => a.kind === k).sort((a, b) => b.v - a.v); return it.length ? `<span class="eyebrow" style="display:block;margin:8px 0 2px">${l}</span>` + it.slice(0, k === 'player' ? 40 : 30).map(a => `<label class="trow"><input type="checkbox" data-act="gtsel" data-side="${side}" data-id="${a.id}" ${sel.includes(a.id) ? 'checked' : ''} style="accent-color:var(--accent)"><span style="flex:1;min-width:0">${esc(a.label)}</span><span class="muted num">${Math.round(a.v)}</span></label>`).join('') : ''; }).join('');
    };
    const recs = gm.showRec.tr ? recTrades() : null;
    return `${recs ? `<div class="gm-rec"><div class="gm-rec-h"><b>Recommended trades</b><span class="muted">Fair offers (by the trade chart) for an upgrade at your biggest needs, paid with picks.</span><button class="btn sm ghost" data-act="rec" data-k="tr">Hide</button></div>
        ${recs.map((x, k) => `<div class="gm-rec-r">${logo(x.partner, 'sm')}<b>${esc(x.why)}</b><span class="muted">You give ${esc(x.give.map(id => (mine.find(a => a.id === id) || {}).label).join(', '))} · ${Math.round(x.gv)} vs ${Math.round(x.rv)} pts</span><button class="btn sm primary" data-act="gtload" data-k="${k}">Load</button></div>`).join('') || '<p class="muted">No affordable upgrades found at your top needs.</p>'}</div>`
      : '<button class="btn" data-act="rec" data-k="tr" style="margin-bottom:10px">★ Show recommended trades</button>'}
      <div class="panel" style="padding:12px"><div class="tcols">
        <div><span class="eyebrow">You give</span>${list(mine, v.give, 'give')}</div>
        <div><label class="eyebrow" for="gt-part">Trade partner</label><select id="gt-part" class="search" data-act="gtpart" style="width:100%;margin:4px 0">${TEAMS.filter(x => x !== t).map(x => `<option value="${x}" ${x === partner ? 'selected' : ''}>${T[x].name}</option>`).join('')}</select>
          <span class="eyebrow">You get</span>${list(theirs, v.get, 'get')}</div></div>
        <div style="margin-top:10px;display:flex;gap:16px;flex-wrap:wrap;align-items:center"><span>You give <b class="num">${Math.round(g)}</b> pts · You get <b class="num">${Math.round(r)}</b> pts</span>
          <span class="muted">Cap: +${mm(capIn)} incoming, ${mm(capOut)} saved outgoing</span>
          <b style="color:${ok ? 'var(--win)' : 'var(--accent)'}">${!v.give.length || !v.get.length ? 'Select assets on both sides' : ok ? `${T[partner].nick} would accept` : unwanted.length ? `${T[partner].nick} don't need ${unwanted.map(p => p.n).join(', ')} (he wouldn't start for them)` : `${T[partner].nick} want about ${Math.round(r + prem - g)} more points${prem > 5 ? ' (they\'d be losing a key starter)' : ''}`}</b>
          <label class="gt-po" title="Find trades will only offer or ask for draft picks"><input type="checkbox" data-act="gtpo" ${v.picksOnly ? 'checked' : ''}> Picks only</label>
          <button class="btn" data-act="gtfind">Find trades</button>
          <button class="btn primary" data-act="gtpropose" ${ok ? '' : 'disabled'}>Propose trade</button></div>
        ${gmSuggHtml()}
        <p class="note" style="padding:6px 0 0">Player values use position, rating, age and how his contract compares to his market value. Picks use the same chart as the Mock Draft. <b>Find trades</b>: check what you want to trade away to see offers from every team, or check what you want from the selected team to see packages from your roster that they would accept. Suggestions keep your cap space above zero.</p></div>
      ${gm.trades.length ? `<p class="note">Trades: ${gm.trades.map(x => `with ${x.partner}: gave ${esc(x.give.join(', '))}; got ${esc(x.get.join(', '))}`).join(' · ')}</p>` : ''}`;
  }
  /* ---------- trade finder ---------- */
  // what this asset costs/adds against your cap if it comes to / leaves your team
  const capOfIn = id => (id[0] === 'C' ? BASE[id.slice(1)].cap : 0), capOfOut = id => (id[0] === 'C' ? BASE[id.slice(1)].saveT : 0);
  function usable(list, t) {
    // keep real assets: every pick, plus players good enough to matter, so searches stay fast and suggestions make sense
    return list.filter(a => a.kind !== 'player' || (a.p.ovr >= 64 && a.v >= 20)).sort((a, b) => b.v - a.v).slice(0, 34);
  }
  const nPl = ids => ids.filter(id => id[0] === 'C').length;
  const _ros = {};
  const rosterOf = t => _ros[t] || (_ros[t] = starters(roster(t, { rookies: false }), t));
  /* would this player start (or be the top backup at a deep position) for team t? */
  function wouldStart(t, p) {
    const list = (rosterOf(t)[p.g] || []).filter(x => x.oid !== p.oid), need = REQ[p.g] || 1;
    const worst = list[need - 1];
    return !worst || p.ovr >= worst.ovr - 1;
  }
  /* teams ask more to give up a starter their depth can't replace */
  function keepPremium(t, p) {
    const list = rosterOf(t)[p.g] || [], i = list.findIndex(x => x.oid === p.oid), need = REQ[p.g] || 1;
    if (i < 0 || i >= need) return 1;
    const next = list[need] ? list[need].ovr : 55;
    return p.ovr - next >= 10 ? 1.2 : p.ovr - next >= 5 ? 1.1 : 1;
  }
  /* player-for-player swaps should be close in rating unless picks make up the difference */
  function realistic(giveIds, getIds, partner) {
    const gp = giveIds.filter(id => id[0] === 'C').map(id => BASE[id.slice(1)]), rp = getIds.filter(id => id[0] === 'C').map(id => BASE[id.slice(1)]);
    if (!gp.length || !rp.length) return true;
    const pickV = ids => ids.filter(id => id[0] !== 'C').reduce((a, id) => a + ((id[0] === 'K' ? pv(pickBase().find(p => pickKey(p) === id.slice(1)).no) : futVal(+id.slice(1, 2)))), 0);
    const bestG = Math.max(...gp.map(p => p.ovr)), bestR = Math.max(...rp.map(p => p.ovr));
    const diff = bestR - bestG, picksIn = pickV(giveIds);
    if (diff > 6 && picksIn < playerTV(rp.sort((a, b) => b.ovr - a.ovr)[0]) * 0.35) return false; // you get a much better player without paying in picks
    if (-diff > 8 && pickV(getIds) < playerTV(gp.sort((a, b) => b.ovr - a.ovr)[0]) * 0.35) return false; // they get a much better player and pay nothing extra
    if (rp.some(p => p.age27 >= 32) && gp.every(p => p.age27 <= 27) && diff < 8) return false; // young starter for an aging veteran rarely works
    return true;
  }
  function findGMTrades() {
    Object.keys(_ros).forEach(k => delete _ros[k]);
    const t = gm.team, v = gm.view, me = assetsOf(t), sum = (ids, list) => ids.reduce((a, id) => a + ((list.find(x => x.id === id) || {}).v || 0), 0);
    const space = capInfo(t).space, needs = needsOf(t);
    const fits = (give, get) => space + give.reduce((a, id) => a + capOfOut(id), 0) - get.reduce((a, id) => a + capOfIn(id), 0) >= 0;
    const needBonus = ids => ids.reduce((a, id) => a + (id[0] === 'C' && needs.includes(BASE[id.slice(1)].g) ? 1 : 0), 0);
    const out = [];
    if (v.give.length && !v.get.length) {
      const G = sum(v.give, me);
      const myPlayers = v.give.filter(id => id[0] === 'C').map(id => BASE[id.slice(1)]);
      TEAMS.filter(x => x !== t).forEach(x => {
        // they only want your players if those players would start for them
        if (!myPlayers.every(p => wouldStart(x, p))) return;
        const theirs = usable(assetsOf(x), x);
        if (v.picksOnly) {
          // draft picks only: any mix of their 2027-2029 picks that covers your package
          const c = combos(theirs.filter(a => a.kind !== 'player'), G * 0.85, G * 1.05, G, 5).filter(o => fits(v.give, o.ids))
            .sort((a, b) => (b.v - b.ids.length * G * 0.02) - (a.v - a.ids.length * G * 0.02))[0];
          if (c) out.push({ partner: x, give: v.give.slice(), get: c.ids, gv: G, rv: c.v, why: 'Picks only', kind: 'straight' });
          return;
        }
        // (a) straight offers for your package: picks first, at most one player back (two if nothing else works)
        const all = combos(theirs, G * 0.8, G, G, 3).filter(o => fits(v.give, o.ids) && realistic(v.give, o.ids, x));
        const pref = all.filter(o => nPl(o.ids) <= 1).length ? all.filter(o => nPl(o.ids) <= 1) : all.filter(o => nPl(o.ids) <= 2);
        const c = pref.sort((a, b) => (b.v + needBonus(b.ids) * G * 0.08 - b.ids.length * G * 0.03) - (a.v + needBonus(a.ids) * G * 0.08 - a.ids.length * G * 0.03))[0];
        if (c) out.push({ partner: x, give: v.give.slice(), get: c.ids, gv: G, rv: c.v, why: needBonus(c.ids) ? 'Fills a need' : '', kind: 'straight' });
        // (b) your package plus picks for a better player at a position you need
        const bar = Math.max(...myPlayers.map(p => p.ovr), 0);
        const targets = theirs.filter(a => a.kind === 'player' && a.v > G * 1.1 && a.p.ovr >= bar + 3 && needs.includes(a.p.g)).sort((a, b) => b.p.ovr - a.p.ovr).slice(0, 3);
        for (const tg of targets) {
          const gap = tg.v * keepPremium(x, tg.p) - G;
          const picks = usable(me, t).filter(a => a.kind !== 'player' && !v.give.includes(a.id));
          const add = combos(picks, gap, gap * 1.2 + 40, gap, 3)[0];
          const prem = keepPremium(x, tg.p);
          if (add && fits([...v.give, ...add.ids], [tg.id])) { out.push({ partner: x, give: [...v.give, ...add.ids], get: [tg.id], gv: G + add.v, rv: Math.round(tg.v * prem), why: `Upgrade at ${tg.p.g}${prem > 1 ? ' · key starter for them' : ''}`, kind: 'upgrade' }); break; }
        }
      });
      const straight = out.filter(o => o.kind === 'straight').sort((a, b) => b.rv + (b.why ? b.gv * 0.08 : 0) - (a.rv + (a.why ? a.gv * 0.08 : 0))).slice(0, 5);
      const ups = out.filter(o => o.kind === 'upgrade').sort((a, b) => assetById(b.get[0], b.partner).p.ovr - assetById(a.get[0], a.partner).p.ovr).slice(0, 4);
      const nobody = !out.length && myPlayers.length ? ' No team would start him, so few teams want him.' : '';
      if (v.picksOnly) return { title: out.length ? 'Draft picks other teams would give for this' : `No team has the picks to match this package.${nobody}`, list: out.sort((a, b) => b.rv - a.rv).slice(0, 8) };
      return { title: `What other teams would give for this, and upgrades you could get by adding picks${nobody}`, list: [...straight, ...ups] };
    }
    const theirs = assetsOf(v.partner), W = v.get.reduce((a, id) => { const x = theirs.find(y => y.id === id); return a + (x ? x.v * (x.kind === 'player' ? keepPremium(v.partner, x.p) : 1) : 0); }, 0), have = sum(v.give, me);
    if (v.get.length) {
      if (have >= W) {
        const room = have - W;
        const back = room > 40 ? combos(usable(theirs, v.partner).filter(a => !v.get.includes(a.id)), 1, room, room, 2).filter(o => fits(v.give, [...v.get, ...o.ids])).slice(0, 4) : [];
        return { title: back.length ? `You're overpaying by about ${Math.round(room)} points. Ask for one of these back` : 'This trade is already about even', list: back.map(o => ({ partner: v.partner, give: v.give.slice(), get: [...v.get, ...o.ids], gv: have, rv: W + o.v })) };
      }
      // packages from your team (picks first, then picks + players) that cover what you want
      const need = W - have, pool = usable(me, t).filter(a => !v.give.includes(a.id) && (a.kind !== 'player' || wouldStart(v.partner, a.p)));
      let found = combos(pool.filter(a => a.kind !== 'player'), need, need * 1.2 + 40, need, 5).map(o => Object.assign(o, { why: 'Picks only' }));
      const nP = o => o.ids.filter(id => id[0] === 'C').length;
      const withPlayers = combos(pool, need, need * 1.2 + 40, need, 5).filter(o => nP(o) >= 1 && nP(o) <= 3).sort((a, b) => nP(a) - nP(b) || Math.abs(a.v - need) - Math.abs(b.v - need))
        .map(o => Object.assign(o, { why: nP(o) === 1 ? 'Picks + a player' : 'Picks + players' }));
      found = [...found.slice(0, v.picksOnly ? 8 : 4), ...(v.picksOnly ? [] : withPlayers).filter(o => realistic([...v.give, ...o.ids], v.get, v.partner)).slice(0, 3)].filter(o => fits([...v.give, ...o.ids], v.get));
      const short = found.length ? '' : ` Getting this takes about ${Math.round(W)} points; your best tradeable assets top out around ${Math.round(usable(me, t).slice(0, 5).reduce((a, x) => a + x.v, 0))}.`;
      return { title: `Packages from the ${T[t].nick} that the ${T[v.partner].nick} would accept${short}`, list: found.map(o => ({ partner: v.partner, give: [...v.give, ...o.ids], get: v.get.slice(), gv: have + o.v, rv: W, why: o.why })) };
    }
    return { title: 'Select something to trade away, or something you want from the other team, then press Find trades.', list: [] };
  }
  function gmSuggHtml() {
    const sg = gm.view.sugg; if (!sg) return '';
    const lbl = (ids, team) => ids.map(id => { const a = assetById(id, team); return a ? a.label : id; }).join(', ');
    return `<div class="sugg"><span class="eyebrow">${esc(sg.title)}</span>
      ${sg.list.map((x, k) => {
        const d = x.rv - x.gv, even = Math.abs(d) <= Math.max(25, x.gv * 0.05);
        return `<div class="sg-row">${logo(x.partner, 'sm')}<div class="sg-txt"><b>${T[x.partner].nick}</b>${x.why ? ` <span class="tag sim">${esc(x.why)}</span>` : ''}
          <div><span class="muted">You give</span> ${esc(lbl(x.give, gm.team))}</div><div><span class="muted">You get</span> ${esc(lbl(x.get, x.partner))}</div></div>
          <span class="sg-val num">${Math.round(x.gv)} → ${Math.round(x.rv)}<small style="color:${even || d > 0 ? 'var(--win)' : 'var(--tie)'}">${even ? 'Even' : (d > 0 ? '+' : '') + Math.round(d) + ' for you'}</small></span>
          <button class="btn sm" data-act="gtuse" data-k="${k}">Load</button></div>`;
      }).join('') || (sg.list.length === 0 && /Select/.test(sg.title) ? '' : '<p class="muted" style="margin:4px 0 0">No fair trade found that fits both teams\' cap. Try a different pick or player.</p>')}</div>`;
  }
  function step6() {
    const t = gm.team, needs = needsOf(t, roster(t, { rookies: false }));
    const mine = pickBase().filter(p => pickOwner(p) === t);
    if (gm.draft) {
      const rk = roster(t).filter(x => x.rookie);
      return head('NFL Draft & Depth Chart', 'Your 2027 draft class. Set your final depth chart below, then start the 2027 season.') + `<div class="gm-body"><div class="gm-cards">${rk.map(x => `<div class="gm-card"><span class="eyebrow">${esc(x.status)}</span><div class="gm-big" style="font-size:20px">${esc(x.n)}</div><div class="muted">${x.g} · projected OVR ${x.ovr}</div></div>`).join('') || '<p class="muted">You had no picks.</p>'}</div>
        <div class="start-row" style="margin-top:12px"><button class="btn" data-act="redraft">Redo the draft</button></div>
        ${depthEditor()}</div>` + nav('to7', 'Start 2027 Season');
    }
    return head('NFL Draft', 'The draft runs in the Mock Draft room with your pick order, trades and updated needs.') +
      `<div class="gm-body"><div class="gm-cards"><div class="gm-card"><span class="eyebrow">Updated team needs</span><div class="gm-big" style="font-size:22px">${needs.join(' · ') || 'None'}</div><div class="muted">Recalculated from your roster after cuts, re-signings, free agency and trades.</div></div>
        <div class="gm-card"><span class="eyebrow">Your picks (${mine.length})</span><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${mine.map(p => `<span class="rpick"><b>#${p.no}</b> R${p.round}${p.orig !== t ? ' <span class="muted">' + p.orig + '</span>' : ''}</span>`).join('') || '<span class="muted">None</span>'}</div></div></div>
        <div class="start-row" style="margin-top:14px"><button class="btn primary" data-act="startdraft" style="font-size:16px;padding:10px 22px">Start Draft</button><span class="muted">All 7 rounds. Every other team's needs also reflect its offseason.</span></div></div>` + nav('to7', 'Continue', true);
  }
  /* ---------- 2027 playoffs ---------- */
  const RNAME = { WC: 'Wild Card', DIV: 'Divisional', CONF: 'Conf. Championship', SB: 'Super Bowl LXII' };
  const seed27 = t => { const s = gm.season, c = s.confOrder[T[t].conf], i = c.indexOf(t); return i >= 0 && i < 7 ? i + 1 : null; };
  function playoffRun(t) {
    const s = gm.season, sd = seed27(t);
    if (!sd) return '';
    const gs = s.poGames.filter(g => g.h === t || g.a === t);
    const rows = gs.map(g => {
      const home = g.h === t, opp = home ? g.a : g.h, my = home ? g.hs : g.as, th = home ? g.as : g.hs, won = g.winner === t;
      const id = `P:${g.round}|${g.h}|${g.a}`, isOpen = gm.view.box2 === id;
      return `<tr class="bx-row ${isOpen ? 'open' : ''}" data-act="box2" data-id="${esc(id)}" tabindex="0"><td><b>${RNAME[g.round]}</b></td><td><span class="tcell">${g.round === 'SB' ? 'vs' : home ? 'vs' : '@'} <span class="sd">${seed27(opp) || ''}</span>${logo(opp, 'sm')}<b>${opp}</b></span></td>
        <td><span class="pm ${won ? 'up' : 'down'}">${won ? 'Win' : 'Loss'} ${my}-${th}</span> <span class="bx-caret">${isOpen ? '▾' : '▸'}</span></td></tr>${isOpen ? `<tr class="bx-drop"><td colspan="3">${boxHtml(id)}</td></tr>` : ''}`;
    });
    if (sd === 1) rows.unshift(`<tr><td><b>Wild Card</b></td><td colspan="2" class="muted">First-round bye (No. 1 seed)</td></tr>`);
    const champ = s.champ === t;
    return `<div class="gm-band">2027-28 Playoffs${champ ? ' · Super Bowl LXII Champions' : ''}</div>
      <div class="gm-split"><div class="gm-third" style="flex:1 1 360px"><p class="muted" style="margin:0 0 6px">No. ${sd} seed in the ${T[t].conf}${champ ? '. Won it all.' : ''}</p>
        <table class="gm-t"><thead><tr><th>Round</th><th>Opponent</th><th>Result</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
        <div style="flex:2 1 520px;min-width:0">${bracket27(t)}</div></div>`;
  }
  function bracket27(hi) {
    const s = gm.season;
    const card = g => {
      const row = (t, sc, w) => `<div class="b27-r ${w ? 'w' : ''} ${t === hi ? 'me' : ''}"><span class="sd">${seed27(t) || ''}</span>${logo(t, 'sm')}<b>${t}</b><span class="num">${sc}</span></div>`;
      const id = `P:${g.round}|${g.h}|${g.a}`;
      return `<div class="b27-g ${gm.view.box3 === id ? 'open' : ''}" data-act="box3" data-id="${esc(id)}" role="button" tabindex="0" title="Box score">${row(g.a, g.as, g.winner === g.a)}${row(g.h, g.hs, g.winner === g.h)}</div>`;
    };
    const col = (conf, rd) => s.poGames.filter(g => g.round === rd && (rd === 'SB' || T[g.h].conf === conf)).map(card).join('');
    const side = conf => `<div class="b27-conf"><span class="eyebrow">${conf}</span><div class="b27-cols">
      <div><span class="b27-h">Wild Card</span>${col(conf, 'WC')}<div class="b27-bye">${logo(s.confOrder[conf][0], 'sm')}<b>${s.confOrder[conf][0]}</b> bye</div></div>
      <div><span class="b27-h">Divisional</span>${col(conf, 'DIV')}</div><div><span class="b27-h">Conference</span>${col(conf, 'CONF')}</div></div></div>`;
    return `<div class="b27">${side('AFC')}${side('NFC')}<div class="b27-conf"><span class="eyebrow">Super Bowl LXII</span><div style="max-width:240px">${col('', 'SB')}</div>
      ${s.champ ? `<p style="margin:6px 0 0"><b>${T[s.champ].name}</b> win the title</p>` : ''}</div>
      ${gm.view.box3 ? `<div class="panel" style="padding:4px 0"><div class="ph"><h3>Box score</h3><button class="btn sm ghost" data-act="box3" data-id="${esc(gm.view.box3)}">Close</button></div>${boxHtml(gm.view.box3)}</div>` : '<p class="note" style="padding:0">Click any playoff game for its box score.</p>'}</div>`;
  }
  /* ---------- depth chart tab inside the draft room (GM mode) ---------- */
  let _lg = null;
  function leagueGroupRanks() {
    const key = JSON.stringify([gm.cuts, gm.rest, gm.resign, gm.tag, gm.sign, gm.pown, !!gm.cpu, !!gm.cpuFA]).length + ':' + Object.keys(gm.sign).length + ':' + gm.trades.length;
    if (_lg && _lg.key === key) return _lg;
    const avg = {};
    TEAMS.forEach(t => {
      const by = starters(roster(t, { rookies: false }), t);
      Object.keys(REQ).forEach(g => { const l = (by[g] || []).slice(0, REQ[g]); let sum = 0; for (let i = 0; i < REQ[g]; i++) sum += l[i] ? l[i].ovr : 50; (avg[g] = avg[g] || {})[t] = sum / REQ[g]; });
    });
    const rank = {};
    Object.entries(avg).forEach(([g, m]) => { Object.keys(m).sort((a, b) => m[b] - m[a]).forEach((t, i) => ((rank[g] = rank[g] || {})[t] = i + 1)); });
    return (_lg = { key, avg, rank });
  }
  function draftDepthHtml(t, rookies, opts = {}) {
    const L = leagueGroupRanks();
    const rk = (rookies || []).map(r => ({ key: 'D' + r.no, n: r.n, g: r.g === 'ATH' ? 'WR' : r.g, ovr: rookieOvr(r.idx), age27: 22, status: `Drafted R${r.round} #${r.no}`, rookie: true, idx: r.idx }));
    const list = roster(t, { rookies: false }).concat(rk), by = starters(list, t);
    const needs = needsOf(t, list);
    const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
    // this team's group averages including rookies, ranked against the rest of the league
    const grp = Object.keys(REQ).filter(g => g !== 'K' && g !== 'P').map(g => {
      const l = (by[g] || []).slice(0, REQ[g]); let sum = 0; for (let i = 0; i < REQ[g]; i++) sum += l[i] ? l[i].ovr : 50;
      const a = sum / REQ[g], better = TEAMS.filter(x => x !== t && L.avg[g][x] > a).length;
      return { g, a, r: better + 1 };
    });
    const strong = grp.filter(x => x.r <= 8).sort((a, b) => a.r - b.r), weak = grp.filter(x => x.r >= 25).sort((a, b) => b.r - a.r);
    const line = x => `<li><b>${x.g}</b> <span class="muted">${ord(x.r)} of 32 · starters avg ${Math.round(x.a)} OVR</span></li>`;
    const aging = [];
    Object.entries(REQ).forEach(([g, n]) => (by[g] || []).slice(0, n).forEach(x => { if (x.age27 >= 31) aging.push(`${x.n} (${g}, ${x.age27})`); }));
    const rows = ORDER.filter(g => by[g] && REQ[g]).map(g => {
      const l = by[g], n = REQ[g];
      const badge = needs.includes(g) ? '<span class="nchip" style="border-color:var(--accent);color:var(--accent)">Need</span>' : rk.some(x => x.g === g) ? '<span class="nchip done"><span class="ck">✓</span>Drafted</span>' : '';
      return `<div class="dc-row"><span class="dc-pos">${g}</span><span class="dc-pl">${l.slice(0, n + 2).map((x, i) => `<span class="${i < n ? '' : 'muted'}" ${i < n ? 'style="font-weight:700"' : ''}>${x.rookie ? `<span class="rk-new" data-act="prof" data-i="${x.idx}">${esc(x.n)}</span>` : esc(x.n)}<span class="age ${x.age27 >= 31 ? 'old' : x.age27 <= 23 ? 'young' : ''}">${x.ovr}</span>${x.rookie ? ' <span class="tag user">R' + x.status.match(/R(\d)/)[1] + '</span>' : /Signed|Traded|Franchise/.test(x.status) ? ' <span class="tag sim">New</span>' : ''}</span>`).join('<span class="muted"> · </span>')}</span>${badge}</div>`;
    }).join('');
    const roleOf = x => { const i = (by[x.g] || []).indexOf(x), n = REQ[x.g] || 1; return i < 0 ? 'Depth' : i < n ? 'Starter' : i < n + 1 ? 'No. 2' : 'Depth'; };
    const summary = opts.summary && rk.length ? `<div class="mbody" style="padding-bottom:4px"><div class="tcols">${['Starter', 'No. 2', 'Depth'].map(role => {
      const xs = rk.filter(x => roleOf(x) === role);
      return `<div><span class="eyebrow" ${role === 'Starter' ? 'style="color:var(--win)"' : ''}>${role === 'Starter' ? 'Day-one starters' : role === 'No. 2' ? 'Rotation / No. 2' : 'Depth / developmental'} (${xs.length})</span><ul class="blist">${xs.map(x => `<li><b>${esc(x.n)}</b> <span class="muted">${x.g} · ${esc(x.status.replace('Drafted ', ''))} · OVR ${x.ovr}</span></li>`).join('') || '<li class="muted">None</li>'}</ul></div>`;
    }).join('')}</div></div>` : '';
    return `${summary}<div class="myhead">${logo(t)}<div><b>${T[t].name}</b><div class="muted" style="font-size:13px">2027 roster after your offseason · ${list.length} players</div></div></div>
      <div class="sw">
        <div><span class="eyebrow" style="color:var(--win)">Strengths</span><ul class="blist">${strong.map(line).join('') || '<li class="muted">No top-8 position groups</li>'}</ul></div>
        <div><span class="eyebrow" style="color:var(--accent)">Weaknesses</span><ul class="blist">${weak.map(line).join('')}
          <li><b>Team needs</b> <span class="muted">${needs.join(', ')}</span></li>
          ${aging.length ? `<li><b>Aging starters</b> <span class="muted">${esc(aging.slice(0, 4).join(', '))}</span></li>` : ''}</ul></div>
      </div>
      <div class="log-r">Starters and depth (number is 2027 OVR)</div><div style="padding:8px">${gmField(t, by, { draft: true, badge: g => needs.includes(g) ? '<span class="nchip" style="border-color:#ff8a73;color:#ff8a73">Need</span>' : rk.some(x => x.g === g) ? '<span class="nchip done"><span class="ck">✓</span></span>' : '' })}</div>
      <p class="note">Ranks compare each position group's starters (by 2027 rating) with the other 31 teams after everyone's offseason. Rookies you draft are added as you pick. "New" marks players you signed or traded for.</p>`;
  }


  /* ---------- Madden-style field view of a team's depth chart (position groups) ---------- */
  const SPOTS = { QB: [['QB', 'QB']], RB: [['RB', 'HB']], WR: [['WR1', 'WR'], ['WR2', 'WR'], ['SLOT', 'Slot']], TE: [['TE', 'TE']], OT: [['LT', 'LT'], ['RT', 'RT']], IOL: [['LG', 'LG'], ['C', 'C'], ['RG', 'RG']],
    EDGE: [['LDE', 'Edge'], ['RDE', 'Edge']], DL: [['LDT', 'DT'], ['RDT', 'DT']], LB: [['WLB', 'LB'], ['SLB', 'LB']], CB: [['LCB', 'CB'], ['RCB', 'CB'], ['NB', 'Nickel']], S: [['FS', 'FS'], ['SS', 'SS']], K: [['K', 'K']], P: [['P', 'P']], LS: [['LS', 'LS']] };
  const SIDE = { QB: 'offense', RB: 'offense', WR: 'offense', TE: 'offense', OT: 'offense', IOL: 'offense', EDGE: 'defense', DL: 'defense', LB: 'defense', CB: 'defense', S: 'defense', K: 'st', P: 'st', LS: 'st' };
  function gmField(t, by, o = {}) {
    const F = window.NFLField, out = { offense: [], defense: [], st: [] };
    const ph = x => ({ html: o.draft && !x.rookie ? `<span title="${esc(x.n)} · ${x.g} · age ${x.age27}">${esc(F.short(x.n))}</span>` : o.draft && x.rookie && x.idx != null ? `<span class="rk-new" data-act="prof" data-i="${x.idx}" title="${esc(x.n)} · ${esc(x.status)}">${esc(F.short(x.n))} <span style="font-size:10px">R</span></span>`
      : `<button class="plink" data-act="pp" data-key="${esc(x.key)}" title="${esc(x.n)} · ${x.g} · age ${x.age27}">${esc(F.short(x.n))}</button>${x.rookie ? ' <span style="font-size:10px;color:#ff8a73">R</span>' : ''}`, ovr: x.ovr });
    Object.keys(SPOTS).forEach(g => {
      const list = (by[g] || []).map(ph); if (!list.length && !REQ[g]) return;
      const ids = SPOTS[g].map(x => x[0]);
      F.spread(list, ids, ids.length > 1 ? 1 : 2).forEach((c, i) => out[SIDE[g]].push(Object.assign(c, { label: SPOTS[g][i][1], badge: i === 0 && o.badge ? o.badge(g) : '',
        act: o.pick ? `data-act="dcpick" data-g="${g}" title="Edit the ${g} depth chart"` : '', sel: o.sel === g })));
    });
    return F.render(Object.assign(out, { scheme: '4-3', defName: 'Nickel 4-2-5', offName: '11 personnel', team: t }));
  }
  /* your team has no kicker / punter under contract: point at the best free agent left */
  function specHole(t, by) {
    const miss = ['K', 'P'].filter(g => !(by[g] || []).length);
    if (!miss.length) return '';
    const pool = faPool();
    return miss.map(g => {
      const name = g === 'K' ? 'kicker' : 'punter', f = pool.filter(x => x.g === g).sort((a, b) => b.ovr - a.ovr)[0];
      return `<div class="gm-hole"><b>No ${name} on the roster.</b> ${f ? `Best one still available: ${esc(f.n)} (${f.ovr} OVR, age ${f.age27}${f.team === t ? ', your own free agent' : ''}), asking ${mm(f.ask)} × ${f.yrs}.
        <button class="btn sm" data-act="quicksign" data-k="${esc(f.key)}">Sign ${esc(f.n)}</button>` : 'There are none left in free agency.'}</div>`;
    }).join('');
  }
  /* ---------- final depth chart editor (after the draft) ---------- */
  function depthEditor() {
    const t = gm.team, by = starters(roster(t), t);
    const sel = gm.view.dcg && by[gm.view.dcg] ? gm.view.dcg : 'QB';
    const cards = [sel].filter(g => by[g] && REQ[g]).map(g => {
      const list = by[g], n = REQ[g];
      const best = list.slice().sort((a, b) => b.ovr - a.ovr).slice(0, n).map(x => x.key);
      return `<div class="panel"><div class="ph"><h3>${g}</h3><span class="muted" style="font-size:12px">${n} starter${n > 1 ? 's' : ''}</span></div>
        ${list.slice(0, Math.max(n + 3, 4)).map((x, i) => `<div class="lp ${i < n ? 'dc-start' : ''}"><span class="n">${i + 1}</span>
          <span class="pl">${pname(x)}<span>${esc(x.status)}${i < n && !best.includes(x.key) ? ' · <span style="color:var(--accent)">a higher-rated player is on the bench</span>' : ''}</span></span>${ovrTag(x.ovr)}
          <span class="mv"><button class="btn sm ghost" data-act="dmove" data-g="${g}" data-k="${esc(x.key)}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Move ${esc(x.n)} up">▲</button><button class="btn sm ghost" data-act="dmove" data-g="${g}" data-k="${esc(x.key)}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(x.n)} down">▼</button></span></div>`).join('')}</div>`;
    }).join('');
    return `<div class="gm-band">Final 2027 depth chart</div>
      <div class="gm-rec-h" style="margin-bottom:8px"><span class="muted">Set your starters before the season. The 2027 simulation and the stat projections use this order: starting a lower-rated player makes the team weaker.</span>
        <button class="btn sm" data-act="dreset" ${gm.depth ? '' : 'disabled'}>Reset to best by rating</button></div>
      ${specHole(t, by)}${gmField(t, by, { pick: true, sel })}
      <p class="note" style="padding:6px 0 8px">Click a position on the field to reorder that group. Starters line up in formation, backups are listed under them.</p>
      <div class="dc-edit">${cards}</div>`;
  }

  /* ---------- box scores for simulated 2027 games ---------- */
  function gameById(id) {
    const s = gm.season;
    if (id[0] === 'R') { const g = s.games.find(x => x.id === id.slice(2)); return g && { h: g.h, a: g.a, hs: s.res[g.id].hs, as: s.res[g.id].as, label: `Week ${g.w}`, neutral: false }; }
    const [rd, h, a] = id.slice(2).split('|'); const g = s.poGames.find(x => x.round === rd && x.h === h && x.a === a);
    return g && { h, a, hs: g.hs, as: g.as, label: RNAME[rd], neutral: rd === 'SB' };
  }
  /* split a final score into touchdowns, extra points, two-point tries, field goals and safeties */
  function scoringPlays(pts, r) {
    let best = null;
    for (let td = 0; td <= 9; td++) for (let two = 0; two <= 1; two++) for (let miss = 0; miss <= 1; miss++) for (let saf = 0; saf <= 1; saf++) {
      if (two + miss > td) continue;
      const xp = td - two - miss, rest = pts - td * 6 - xp - two * 2 - saf * 2;
      if (rest < 0 || rest % 3) continue;
      const fg = rest / 3, cost = Math.abs(td - pts / 7.6) * 2 + two * 1.5 + miss * 2.5 + saf * 4 + Math.max(0, fg - 4) * 2 + r() * 0.8;
      if (!best || cost < best.cost) best = { td, xp, two, miss, saf, fg, cost };
    }
    return best || { td: 0, xp: 0, two: 0, miss: 0, saf: 0, fg: Math.floor(pts / 3) };
  }
  function boxScore(id) {
    const g = gameById(id); if (!g) return null;
    let h0 = 0; for (const ch of id) h0 = Math.imul(h0 ^ ch.charCodeAt(0), 16777619);
    const r = rng((gm.seed ^ h0 ^ (gm.season.n * 7919)) >>> 0);
    const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const side = (t, pts, oppPts, opp) => {
      const pr = projectTeam(t), per = pr.per, list = Object.values(per).filter(e => e.x && e.gp > 0);
      const gp = 17, avgPts = Math.max(12, gm.season.stand[t].pf / 17), f = Math.pow(Math.max(3, pts) / avgPts, 0.35);
      const sum = k => list.reduce((a, e) => a + (e.s[k] || 0), 0);
      const sc = scoringPlays(pts, r);
      // yards
      let passY = Math.max(70, Math.round((0.5 * sum('pYds') / gp + 0.5 * 218) * f * (1 + gauss() * 0.14)));
      let rushY = Math.max(30, Math.round((0.5 * sum('rYds') / gp + 0.5 * 118) * f * (1 + gauss() * 0.22)));
      const passTD = Math.min(sc.td, Math.round(sc.td * (sum('pTD') / Math.max(1, sum('pTD') + sum('rTD'))) + gauss() * 0.4));
      const rushTD = sc.td - Math.max(0, passTD);
      const pick = (arr, wkey, n) => { const tot = arr.reduce((a, e) => a + (e.s[wkey] || 0.01), 0); const out = []; for (let i = 0; i < n; i++) { let x = r() * tot; for (const e of arr) { x -= e.s[wkey] || 0.01; if (x <= 0) { out.push(e); break; } } } return out; };
      const qbs = list.filter(e => e.x.g === 'QB' && (e.s.pYds || 0) > 0).sort((a, b) => b.s.pYds - a.s.pYds);
      const qb = qbs[0];
      const ints = Math.max(0, Math.round(0.75 + gauss() * 0.8 + (oppPts > pts + 10 ? 0.5 : 0)));
      const att = Math.round(passY / 6.9 + gauss() * 3), cmp = Math.min(att, Math.round(att * clamp(0.64 + gauss() * 0.06, 0.45, 0.82)));
      const sacked = Math.max(0, Math.round(2.4 + gauss() * 1.4));
      // rushing: split among backs and the QB by season share
      const rushers = list.filter(e => (e.s.rYds || 0) > 0).sort((a, b) => b.s.rYds - a.s.rYds).slice(0, 4);
      const rTot = rushers.reduce((a, e) => a + e.s.rYds, 0) || 1;
      const rush = rushers.map(e => { const y = Math.round(rushY * e.s.rYds / rTot * (1 + gauss() * 0.25)); return { e, y, car: Math.max(1, Math.round(y / clamp(4.3 + gauss() * 0.9, 2.2, 7.5))), td: 0, lng: Math.max(1, Math.round(y * clamp(0.3 + r() * 0.35, 0.1, 1))) }; }).filter(x => x.y > 0 || x.car > 0);
      pick(rushers, 'rTD', Math.max(0, rushTD)).forEach(e => { const x = rush.find(y => y.e === e); if (x) x.td++; });
      // receiving
      const catchers = list.filter(e => (e.s.recYds || 0) > 0).sort((a, b) => b.s.recYds - a.s.recYds).slice(0, 6);
      const cTot = catchers.reduce((a, e) => a + e.s.recYds, 0) || 1;
      let rec = catchers.map(e => { const y = Math.max(0, Math.round(passY * e.s.recYds / cTot * (1 + gauss() * 0.4))); return { e, y, rec: Math.max(0, Math.round(y / clamp(11.5 + gauss() * 3, 6, 22))), td: 0 }; });
      const yr = rec.reduce((a, x) => a + x.y, 0) || 1; rec.forEach(x => (x.y = Math.round(x.y * passY / yr)));
      const cr = rec.reduce((a, x) => a + x.rec, 0) || 1; rec.forEach(x => (x.rec = Math.max(x.y > 0 ? 1 : 0, Math.round(x.rec * cmp / cr))));
      pick(catchers, 'recTD', Math.max(0, passTD)).forEach(e => { const x = rec.find(y => y.e === e); if (x) x.td++; });
      rec = rec.filter(x => x.rec > 0).sort((a, b) => b.y - a.y);
      // defense (this team's defenders vs the opponent)
      const defs = list.filter(e => ['EDGE', 'DL', 'LB', 'CB', 'S'].includes(e.x.g));
      const dSacks = Math.max(0, Math.round(2.4 + gauss() * 1.4)), dInts = Math.max(0, Math.round(0.75 + gauss() * 0.8));
      const sackers = {}; pick(defs.filter(e => e.s.sacks), 'sacks', dSacks).forEach(e => (sackers[e.x.key] = (sackers[e.x.key] || 0) + 1));
      const picks = {}; pick(defs.filter(e => e.s.INT || e.x.g === 'CB' || e.x.g === 'S'), 'INT', dInts).forEach(e => (picks[e.x.key] = (picks[e.x.key] || 0) + 1));
      const tk = defs.filter(e => e.s.tkl).sort((a, b) => b.s.tkl - a.s.tkl).slice(0, 4).map(e => ({ e, tkl: Math.max(1, Math.round(e.s.tkl / gp * (1 + gauss() * 0.35))) }));
      const k = list.find(e => e.k);
      const fgA = sc.fg + (r() < 0.18 ? 1 : 0);
      // quarters
      const q = [0, 0, 0, 0], W = [0.22, 0.29, 0.21, 0.28];
      const drop = v => { let x = r(), i = 0; while (i < 3 && (x -= W[i]) > 0) i++; q[i] += v; };
      // keep quarters consistent with the final score: assign each TD with its conversion together
      q.fill(0);
      const conv = [...Array(sc.xp).fill(1), ...Array(sc.two).fill(2), ...Array(sc.miss).fill(0)];
      for (let i = 0; i < sc.td; i++) drop(6 + (conv[i] || 0));
      for (let i = 0; i < sc.fg; i++) drop(3); for (let i = 0; i < sc.saf; i++) drop(2);
      const tA = Math.max(8, Math.round(13 + gauss() * 2)), third = [Math.min(tA, Math.max(1, Math.round(tA * clamp(0.4 * f + gauss() * 0.07, 0.15, 0.7)))), tA];
      return { t, pts, q, passY: passY - sacked * 7, rushY, att, cmp, ints, sacked, first: Math.round((passY + rushY) / 16 + gauss() * 2), third, qb, passTD: Math.max(0, passTD), rush, rec, sackers, picks, tk, defs, dInts, dSacks,
        k: k && { e: k, fg: sc.fg, fgA, xp: sc.xp, xpA: sc.xp + sc.miss }, top: 0 };
    };
    const A = side(g.a, g.as, g.hs, g.h), H = side(g.h, g.hs, g.as, g.a);
    // turnovers and sacks line up with the other side's defense
    A.ints = H.dInts; H.ints = A.dInts; A.sacked = H.dSacks; H.sacked = A.dSacks;
    const plays = x => x.att + x.rush.reduce((a, y) => a + y.car, 0);
    const tA = 60 * plays(A) / Math.max(1, plays(A) + plays(H)); A.top = tA; H.top = 60 - tA;
    return { g, A, H };
  }
  function boxHtml(id) {
    const B = boxScore(id); if (!B) return '';
    const { g, A, H } = B;
    const mmss = m => `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, '0')}`;
    const nm = e => pname(e.x);
    const teamStats = [['Total yards', A.passY + A.rushY, H.passY + H.rushY], ['Passing', A.passY, H.passY], ['Rushing', A.rushY, H.rushY], ['First downs', A.first, H.first],
      ['3rd down', A.third.join('-'), H.third.join('-')], ['Turnovers', A.ints, H.ints], ['Sacks allowed', A.sacked, H.sacked], ['Time of possession', mmss(A.top), mmss(H.top)]];
    const sideHtml = x => {
      const d = x.defs.filter(e => x.sackers[e.x.key] || x.picks[e.x.key]);
      return `<div class="bx-side"><div class="bx-team">${logo(x.t, 'sm')}<b>${T[x.t].name}</b></div>
        ${x.qb ? `<span class="eyebrow">Passing</span><div class="bx-l">${nm(x.qb)} <span class="num">${x.cmp}/${x.att}, ${x.passY + x.sacked * 7} yds, ${x.passTD} TD, ${x.ints} INT</span></div>` : ''}
        <span class="eyebrow">Rushing</span>${x.rush.slice(0, 3).map(y => `<div class="bx-l">${nm(y.e)} <span class="num">${y.car} car, ${y.y} yds${y.td ? `, ${y.td} TD` : ''}</span></div>`).join('')}
        <span class="eyebrow">Receiving</span>${x.rec.slice(0, 4).map(y => `<div class="bx-l">${nm(y.e)} <span class="num">${y.rec} rec, ${y.y} yds${y.td ? `, ${y.td} TD` : ''}</span></div>`).join('')}
        <span class="eyebrow">Defense</span>${x.tk.slice(0, 2).map(y => `<div class="bx-l">${nm(y.e)} <span class="num">${y.tkl} tkl${x.sackers[y.e.x.key] ? `, ${x.sackers[y.e.x.key]} sack` : ''}${x.picks[y.e.x.key] ? `, ${x.picks[y.e.x.key]} INT` : ''}</span></div>`).join('')}
        ${d.filter(e => !x.tk.slice(0, 2).some(y => y.e === e)).map(e => `<div class="bx-l">${nm(e)} <span class="num">${x.sackers[e.x.key] ? `${x.sackers[e.x.key]} sack${x.sackers[e.x.key] > 1 ? 's' : ''}` : ''}${x.sackers[e.x.key] && x.picks[e.x.key] ? ', ' : ''}${x.picks[e.x.key] ? `${x.picks[e.x.key]} INT` : ''}</span></div>`).join('')}
        ${x.k ? `<span class="eyebrow">Kicking</span><div class="bx-l">${nm(x.k.e)} <span class="num">${x.k.fg}/${x.k.fgA} FG, ${x.k.xp}/${x.k.xpA} XP</span></div>` : ''}</div>`;
    };
    return `<div class="bx"><div class="bx-head"><b>${esc(g.label)}</b> · ${g.neutral ? 'Neutral site' : `at ${T[g.h].name}`}</div>
      <div class="board-wrap"><table class="st bx-ls"><thead><tr><th>Team</th><th>1</th><th>2</th><th>3</th><th>4</th><th>Final</th></tr></thead><tbody>
        ${[A, H].map(x => `<tr ${x.pts > (x === A ? H : A).pts ? 'style="font-weight:700"' : ''}><td><span class="tcell">${logo(x.t, 'sm')}<b>${x.t}</b></span></td>${x.q.map(v => `<td class="num">${v}</td>`).join('')}<td class="num"><b>${x.pts}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="board-wrap"><table class="st bx-ts"><thead><tr><th>Team stats</th><th>${A.t}</th><th>${H.t}</th></tr></thead><tbody>${teamStats.map(([k, a, h]) => `<tr><td>${k}</td><td class="num">${a}</td><td class="num">${h}</td></tr>`).join('')}</tbody></table></div>
      <div class="bx-sides">${sideHtml(A)}${sideHtml(H)}</div></div>`;
  }
  /* schedule table with expandable box scores */
  function scheduleTable(t, withPO) {
    const s = gm.season, open = gm.view.box;
    const gs = s.games.filter(g => g.h === t || g.a === t).sort((a, b) => a.w - b.w);
    const row = (id, wk, opp, home, my, th, extra) => {
      const out = my > th ? 'Win' : my < th ? 'Loss' : 'Tie', isOpen = open === id;
      return `<tr class="bx-row ${isOpen ? 'open' : ''}" data-act="box" data-id="${esc(id)}" tabindex="0" aria-expanded="${isOpen}"><td class="num">${wk}</td><td><span class="tcell">${home ? 'vs' : '@'} ${extra || ''}${logo(opp, 'sm')}<b>${T[opp].name}</b></span></td>
        <td><span class="pm ${out === 'Win' ? 'up' : out === 'Loss' ? 'down' : 'even'}">${out} ${my}-${th}</span></td><td class="bx-caret">${isOpen ? '▾' : '▸'} Box score</td></tr>
        ${isOpen ? `<tr class="bx-drop"><td colspan="4">${boxHtml(id)}</td></tr>` : ''}`;
    };
    let html = '';
    for (let w = 1; w <= 18; w++) {
      const g = gs.find(x => x.w === w);
      if (!g) { html += `<tr><td class="num">${w}</td><td colspan="3" class="muted">Bye</td></tr>`; continue; }
      const r = s.res[g.id], home = g.h === t;
      html += row('R:' + g.id, w, home ? g.a : g.h, home, home ? r.hs : r.as, home ? r.as : r.hs);
    }
    if (withPO) s.poGames.filter(g => g.h === t || g.a === t).forEach(g => {
      const home = g.h === t; html += row(`P:${g.round}|${g.h}|${g.a}`, RNAME[g.round], home ? g.a : g.h, g.round === 'SB' ? true : home, home ? g.hs : g.as, home ? g.as : g.hs, `<span class="sd">${seed27(home ? g.a : g.h) || ''}</span>`);
    });
    return `<div class="panel"><table class="gm-t bx-sched"><thead><tr><th>Week</th><th>Opponent</th><th>Result</th><th></th></tr></thead><tbody>${html}</tbody></table></div>`;
  }
  function gameRows(t) {
    const s = gm.season;
    const gs = s.games.filter(g => g.h === t || g.a === t).sort((a, b) => a.w - b.w);
    const rows = [];
    for (let w = 1; w <= 18; w++) {
      const g = gs.find(x => x.w === w);
      if (!g) { rows.push(`<tr><td class="num">${w}</td><td colspan="2" class="muted">Bye</td></tr>`); continue; }
      const r = s.res[g.id], home = g.h === t, opp = home ? g.a : g.h, my = home ? r.hs : r.as, th = home ? r.as : r.hs;
      const out = my > th ? 'Win' : my < th ? 'Loss' : 'Tie';
      rows.push(`<tr><td class="num">${w}</td><td><span class="tcell">${home ? 'vs' : '@'} ${logo(opp, 'sm')}<b>${opp}</b></span></td><td><span class="pm ${out === 'Win' ? 'up' : out === 'Loss' ? 'down' : 'even'}">${out} ${my}-${th}</span></td></tr>`);
    }
    return rows;
  }
  function step7() {
    if (!gm.season) simulate2027();
    const t = gm.team, p = perf2027(t), s = gm.season;
    const rows = gameRows(t);
    const third = Math.ceil(rows.length / 3);
    const tbl = rs => `<table class="gm-t"><thead><tr><th>Week</th><th>Opponent</th><th>Result</th></tr></thead><tbody>${rs.join('')}</tbody></table>`;
    return head('2027-28 Predictions', 'Simulated with every team\'s offseason: cuts, re-signings, free agency, trades and the draft.') +
      `<div class="gm-body"><div class="gm-cards">
        <div class="gm-card"><span class="eyebrow">Predicted record</span><div class="gm-big">${p.rec}</div><div class="muted">${T[t].div}: ${p.dr}${p.dr === 1 ? 'st' : p.dr === 2 ? 'nd' : p.dr === 3 ? 'rd' : 'th'} · ${p.round}</div></div>
        <div class="gm-card"><span class="eyebrow">Points</span><div class="gm-big">${p.pf}–${p.pa}</div><div class="muted">Team strength ${s.R27[t] >= 0 ? '+' : ''}${s.R27[t].toFixed(1)} pts vs. average</div></div>
        <div class="gm-card"><span class="eyebrow">Super Bowl LXII</span><div class="gm-big" style="font-size:22px">${s.champ ? T[s.champ].name : '—'}</div><div class="muted">Predicted champion</div></div></div>
      <div style="margin-top:12px">${scheduleTable(t, true)}</div>
      <p class="note">Click any game, including the playoffs, for its box score.</p>
      ${seed27(t) ? playoffRun(t) : `<div class="gm-band">2027-28 Playoffs</div><p class="muted" style="margin:0 0 8px">The ${T[t].nick} miss the playoffs. Here is how the postseason plays out.</p>${bracket27(t)}`}
      <div class="start-row" style="margin-top:12px"><button class="btn" data-act="resim27">↻ Re-simulate 2027</button><span class="muted">The 2027 schedule follows the NFL's rotation formula; weeks and dates are projected.</span></div></div>` + nav('to8', 'See Results');
  }
  function changesFor(t) {
    const out = [];
    Object.values(BASE).forEach(p => {
      if (p.team === t && cutBy(t, p.oid) && !gm.pown[p.oid]) out.push([p.n, p.g, 'Released']);
      if (p.team === t && gm.pown[p.oid] && gm.pown[p.oid] !== t) out.push([p.n, p.g, `Traded to ${gm.pown[p.oid]}`]);
      if (p.team !== t && gm.pown[p.oid] === t) out.push([p.n, p.g, `Traded from ${p.team}`]);
      if (t === gm.team && p.team === t && gm.rest[p.oid]) out.push([p.n, p.g, 'Restructured']);
    });
    Object.values(FA0).forEach(f => {
      const s = faStatus(f.key);
      if (f.team === t && !f.released) { if (!s) out.push([f.n, f.g, 'Unsigned free agent']); else if (s.team === t) out.push([f.n, f.g, s.how]); else out.push([f.n, f.g, `Signed with ${s.team}`]); }
      else if (s && s.team === t) out.push([f.n, f.g, `Signed (from ${f.team})`]);
    });
    roster(t).filter(x => x.rookie).forEach(x => out.push([x.n, x.g, x.status.replace('Drafted', 'Drafted')]));
    window.NFLCoach.changes(gm, t).forEach(c => out.unshift(c));
    const rank = s => /Drafted/.test(s) ? 0 : /Signed \(|Traded from|Re-signed|Franchise/.test(s) ? 1 : 2;
    return out.sort((a, b) => rank(a[2]) - rank(b[2]));
  }
  function step8() {
    if (!gm.season) simulate2027();
    _honT = {}; awardsData().all.forEach(e => (_honT[e.x.key] = e.t));
    try { return step8Body(); } finally { _honT = null; }
  }
  function step8Body() {
    const t = gm.resTeam || gm.team, c = season(), p26 = perf2026(c, t), p27 = perf2027(t), s = gm.season;
    const tabs = [['overview', 'Overview'], ['rosters', 'Rosters'], ['standings', 'Predicted Standings'], ['playoffs', 'Playoffs'], ['leaders', 'League Leaders'], ['awards', 'Season Awards'], ['order', 'Predicted Draft Order']];
    const strip = `<div class="gm-strip">${TEAMS.map(x => `<button data-act="resteam" data-t="${x}" aria-pressed="${x === t}" title="${T[x].name}">${logo(x, 'sm')}</button>`).join('')}</div>`;
    let body = '';
    if (gm.resTab === 'overview') {
      const ch = changesFor(t), st = statsFor(t), rows = gameRows(t), third = Math.ceil(rows.length / 3);
      body = `<div class="gm-res-h" style="background:${T[t].c1}">${logo(t)}<b>${T[t].name}</b>${t === gm.team ? '<span class="tag" style="background:rgba(255,255,255,.2);color:#fff">Your team</span>' : ''}</div>
        <div class="gm-cards">
          <div class="gm-card"><span class="eyebrow">2026-27 Performance</span><div class="gm-kv"><span>Record</span><b>${p26.rec}</b><span>Conf. rank</span><b>${p26.cr}</b><span>Div. rank</span><b>${p26.dr}</b><span>Playoffs</span><b>${p26.round}</b></div></div>
          <div class="gm-card"><span class="eyebrow">Predicted 2027-28 Performance</span><div class="gm-kv"><span>Record</span><b>${p27.rec}</b><span>Conf. rank</span><b>${p27.cr}</b><span>Div. rank</span><b>${p27.dr}</b><span>Playoffs</span><b>${p27.round}</b></div></div></div>
        ${gradeCard(t)}
        <div class="gm-band">2027-28 Roster Changes</div>
        <div class="gm-changes">${ch.map(([n, g, st2]) => `<div><b>${esc(n)}</b><span class="muted">${g}</span><span class="gm-chip ${/Drafted/.test(st2) ? 'dr' : /Signed \(|Traded from|Re-signed|Franchise|Hired as/.test(st2) ? 'in' : /Restructured/.test(st2) ? '' : 'out'}">${esc(st2)}</span></div>`).join('') || '<p class="muted">No changes.</p>'}</div>
        <div class="gm-band">2027-28 Game Predictions</div>
        ${scheduleTable(t, true)}
        ${seed27(t) ? playoffRun(t) : ''}
        <div class="gm-band">Season & Player Stats</div>
        <div class="gm-cards"><div class="gm-card"><span class="eyebrow">Team</span><div class="gm-kv"><span>2026 points</span><b>${c.S[t].pf}–${c.S[t].pa}</b><span>2027 projected points</span><b>${p27.pf}–${p27.pa}</b><span>2026 strength</span><b>${N.R[t] >= 0 ? '+' : ''}${N.R[t].toFixed(1)}</b><span>2027 strength</span><b>${s.R27[t] >= 0 ? '+' : ''}${s.R27[t].toFixed(1)}</b></div></div></div>
        <div class="board-wrap"><table class="gm-t"><thead><tr><th>Category</th><th>2026 leader (full season)</th><th>2026</th><th>2027 projected leader</th><th>2027 proj.</th><th>Next</th><th>2027 proj.</th></tr></thead><tbody>
          ${st.map(x => `<tr><td><b>${x.label}</b></td><td>${esc(x.n26)} <span class="muted" style="font-size:12px">(${x.now26} so far)</span></td><td class="num">${x.v26}</td><td>${esc(x.n27)}${x.x27 ? honorTags(t, x.x27, 2) : ''}${x.note ? ` <span class="tag ${/^Rookie/.test(x.note) ? 'user' : 'sim'}">${esc(x.note)}</span>` : ''}</td><td class="num"><b>${x.v27}</b></td>
            <td class="muted">${esc(x.n2)}${x.x2 ? honorTags(t, x.x2, 2) : ''}${x.note2 ? ` <span class="tag ${/^Rookie/.test(x.note2) ? 'user' : 'sim'}">${esc(x.note2)}</span>` : ''}</td><td class="num muted">${x.n2 ? x.v2 : ''}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">2026 totals are full-season: each player's real stats through ${fullPace(t).real} games plus his per-game pace over the ${fullPace(t).sim} simulated games, scaled by how the team scored in them. 2027 projections take that team production, adjust it for the change in team strength, and split it among the 2027 roster by role and rating, so rookies and new signings compete for touches, targets and snaps. Each simulation also varies: team totals follow that season's simulated scoring, players have good and bad years (rookies swing more), touchdowns carry extra luck, and some players miss games. Re-simulate 2027 for a new outcome.</p>`;
    } else if (gm.resTab === 'rosters') {
      const by = starters(roster(t), t);
      body = `<div class="gm-res-h" style="background:${T[t].c1}">${logo(t)}<b>${T[t].name} 2027 roster</b></div><div class="gm-rosgrid">${ORDER.filter(g => by[g]).map(g => `<div class="panel"><div class="ph"><h3>${g}</h3></div>${by[g].slice(0, 6).map((x, i) => `<div class="lp"><span class="n">${i + 1}</span><span class="pl">${pname(x)}<span>${esc(x.status)} · ${mm(x.cap)}${line27(t, x)}</span></span>${ovrTag(x.ovr)}</div>`).join('')}</div>`).join('')}</div>`;
    } else if (gm.resTab === 'leaders') {
      const all = leaguePlayers();
      body = `<div class="gm-res-h" style="background:var(--head)"><b>2027-28 League Leaders</b><span class="muted" style="color:var(--head-muted)">simulated season · click a player for his full line</span></div>
        <div class="gm-band">Fantasy leaders (PPR)</div>
        <div class="gm-rosgrid">${FPOS.map(g => { const top = all.filter(e => e.x.g === g).map(e => [e, fantasyOf(e)]).filter(x => x[1]).sort((a, b) => b[1].tot - a[1].tot).slice(0, 12);
          return `<div class="panel"><div class="ph"><h3>${g}</h3><span class="muted" style="font-size:12px">pts · per game</span></div>${top.map(([e, f2]) => `<div class="lp ${e.t === gm.team ? 'mine' : ''}"><span class="n">${f2.rank || '–'}</span>${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t}${e.x.rookie ? ' · Rookie' : ''} · ${f2.avg}/g</span></span><b class="num">${f2.tot}</b></div>`).join('')}</div>`; }).join('')}</div>
        <div class="gm-band">Kickers & punters</div>
        <div class="gm-rosgrid">
          <div class="panel"><div class="ph"><h3>Kicker fantasy points</h3><span class="muted" style="font-size:12px">pts · FG</span></div>${all.filter(e => e.k).sort((a, b) => b.k.fpts - a.k.fpts).slice(0, 12).map((e, i) => `<div class="lp ${e.t === gm.team ? 'mine' : ''}"><span class="n">${i + 1}</span>${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t} · ${e.k.fgm}/${e.k.fga} FG · ${e.k.m50} from 50+</span></span><b class="num">${e.k.fpts}</b></div>`).join('')}</div>
          <div class="panel"><div class="ph"><h3>Field goal %</h3><span class="muted" style="font-size:12px">min. 20 att</span></div>${all.filter(e => e.k && e.k.fga >= 20).sort((a, b) => b.k.pct - a.k.pct).slice(0, 12).map((e, i) => `<div class="lp ${e.t === gm.team ? 'mine' : ''}"><span class="n">${i + 1}</span>${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t} · ${e.k.fgm}/${e.k.fga} · long ${e.k.lng}</span></span><b class="num">${e.k.pct}</b></div>`).join('')}</div>
          <div class="panel"><div class="ph"><h3>Punting average</h3></div>${all.filter(e => e.p).sort((a, b) => b.p.avg - a.p.avg).slice(0, 12).map((e, i) => `<div class="lp ${e.t === gm.team ? 'mine' : ''}"><span class="n">${i + 1}</span>${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t} · ${e.p.punts} punts · net ${e.p.net} · ${e.p.in20} inside 20</span></span><b class="num">${e.p.avg}</b></div>`).join('')}</div>
        </div>
        <div class="gm-band">Offensive line grades</div>
        <div class="gm-rosgrid">${['OT', 'IOL'].map(g => { const top = all.filter(e => e.x.g === g && e.ol && e.role === 'Starter').sort((a, b) => b.ol.grade - a.ol.grade).slice(0, 12);
          return `<div class="panel"><div class="ph"><h3>${g === 'OT' ? 'Tackles' : 'Guards & centers'}</h3><span class="muted" style="font-size:12px">grade · sacks allowed</span></div>${top.map((e, i) => `<div class="lp ${e.t === gm.team ? 'mine' : ''}"><span class="n">${i + 1}</span>${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.t} · pass ${e.ol.pass} · run ${e.ol.run} · ${e.ol.sacks} sacks</span></span><b class="num">${e.ol.grade}</b></div>`).join('')}</div>`; }).join('')}</div>
        <div class="gm-band">Stat leaders</div>
        <div class="gm-rosgrid">${STAT_DEF.map(([k, label]) => { const top = all.filter(e => e.s[k] > 0).sort((a, b) => b.s[k] - a.s[k]).slice(0, 10);
          return `<div class="panel"><div class="ph"><h3>${label}</h3></div>${top.map((e, i) => `<div class="lp ${e.t === gm.team ? 'mine' : ''}"><span class="n">${i + 1}</span>${logo(e.t, 'sm')}<span class="pl">${pname(e.x)}<span>${e.x.g} · ${e.t}${e.x.rookie ? ' · Rookie' : ''}</span></span><b class="num">${e.s[k]}</b></div>`).join('') || '<div class="note">No data</div>'}</div>`; }).join('')}</div>`;
    } else if (gm.resTab === 'awards') {
      body = awardsHtml();
    } else if (gm.resTab === 'playoffs') {
      body = `<div class="gm-res-h" style="background:${T[t].c1}">${logo(t)}<b>2027-28 Playoffs</b></div>${bracket27(t)}`;
    } else if (gm.resTab === 'standings') {
      body = `<div class="gm-rosgrid">${Object.keys(DIVS).map(d => `<div class="panel"><div class="ph"><h3>${d}</h3></div><table class="st"><thead><tr><th>Team</th><th>W-L</th><th>PF</th><th>PA</th></tr></thead><tbody>${s.divOrder[d].map(x => `<tr class="click" data-act="resteam" data-t="${x}" ${x === gm.team ? 'style="background:var(--accent-soft)"' : ''}><td><span class="tcell">${logo(x, 'sm')}<b>${x}</b></span></td><td class="num">${recStr(s.stand[x].all)}</td><td class="num">${s.stand[x].pf}</td><td class="num">${s.stand[x].pa}</td></tr>`).join('')}</tbody></table></div>`).join('')}</div>
        <p class="note">Predicted Super Bowl LXII champion: <b>${s.champ ? T[s.champ].name : '—'}</b></p>
        <div class="panel" style="margin-top:12px"><div class="ph"><h3>Offseason grades, all 32 teams</h3></div><div class="board-wrap"><table class="st"><thead><tr><th>#</th><th>Team</th><th>Grade</th><th>2026 W</th><th>2027 W</th></tr></thead><tbody>
        ${grades().order.map(x => { const g = grades().out[x]; return `<tr class="click" data-act="resteam" data-t="${x}" ${x === gm.team ? 'style="background:var(--accent-soft)"' : ''}><td class="num">${g.rank}</td><td><span class="tcell">${logo(x, 'sm')}<b>${T[x].name}</b></span></td><td><b style="color:${gColor(g.l)}">${g.l}</b></td><td class="num">${g.raw.w26}</td><td class="num">${g.raw.w27}</td></tr>`; }).join('')}
        </tbody></table></div></div>`;
    } else {
      body = `<div class="panel"><ol class="dorder">${s.dord.map((x, i) => `<li ${x === gm.team ? 'style="background:var(--accent-soft)"' : ''}><span class="pn">${i + 1}</span>${logo(x, 'sm')}<span><b>${T[x].name}</b></span><span class="why num">${recStr(s.stand[x].all)}</span></li>`).join('')}</ol></div><p class="note">Projected 2028 first-round order from the simulated 2027 season (before 2028 traded picks).</p>`;
    }
    return head('Result Screen') + `<div class="gm-body"><div class="stabs" style="margin-bottom:10px">${tabs.map(([k, l]) => `<button data-act="restab" data-k="${k}" aria-selected="${gm.resTab === k}">${l}</button>`).join('')}</div>${strip}${body}
      <div class="start-row" style="margin-top:14px"><button class="btn" data-act="resim27">↻ Re-simulate 2027</button><button class="btn ghost" data-act="restart">Start over</button></div></div>`;
  }

  function stickTop() { const h = document.querySelector('.top'); if (h) document.documentElement.style.setProperty('--gm-top', h.getBoundingClientRect().height + 'px'); }
  window.addEventListener('resize', stickTop);
  function render() {
    _season = null; _pb = null;
    if (gm.step > maxStep()) gm.step = maxStep();
    const views = [step1, step2, step3, step4, step5, step6, step7, step8];
    stickTop();
    root.innerHTML = `<div class="gm">${stepper()}<div class="panel gm-main">${views[gm.step - 1]()}</div></div>`;
    save();
  }
  function go(n) { gm.step = Math.min(n, maxStep()); gm.view = {}; render(); window.scrollTo({ top: 0 }); }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT' && b.type !== 'checkbox') return;
    const a = b.dataset.act;
    if (gm.confirmReset && a !== 'gmreset' && a !== 'gmreset-no') gm.confirmReset = false;
    if (a === 'box' || a === 'box2' || a === 'box3') { gm.view[a] = gm.view[a] === b.dataset.id ? null : b.dataset.id; render(); return; }
    if (a === 'pp') { openProf(b.dataset.key); return; }
    if (a === 's3tab') { gm.s3 = b.dataset.k; render(); return; }
    if (a === 's3roster') { gm.s3 = 'roster'; render(); window.scrollTo({ top: 0 }); return; }
    if (a === 'cres') { pm.innerHTML = `<div class="overlay" data-act="ppbg"><div class="modal panel wide" role="dialog" aria-modal="true">${window.NFLCoach.resumeModal(b.dataset.n)}</div></div>`; return; }
    { const res = window.NFLCoach.click(gm, a, b);
      if (res) {
        if (res.soft) { render(); return; }
        const changed = res === true || res.refresh;
        if (changed) { gm.season = null; if (gm.step <= 5) { gm.cpuFA = null; gm.draft = null; } if (gm.coach && gm.coach.cpu) gm.coach.cpu.done = false, gm.coach.cpu.hired = {}; }
        if (res.modal) { pm.innerHTML = `<div class="overlay" data-act="ppbg"><div class="modal panel${res.wide ? ' wide' : ''}" role="dialog" aria-modal="true">${res.modal}</div></div>`; }
        if (changed) render(); else save();
        return;
      } }
    if (a === 'go') return go(+b.dataset.s);
    if (a === 'back') return go(gm.step - 1);
    if (a === 'team') { if (gm.team !== b.dataset.t) { const seed = gm.seed; gm = fresh(); gm.seed = seed; gm.team = b.dataset.t; } render(); return; }
    if (a === 'to2') return go(2);
    if (a === 'simall') { window.NFLSeason.simAll(); _season = null; _pb = null; toast('2026 season and playoffs simulated'); render(); return; }
    if (a === 'resim') { toast('Use "Reset to real results" in the Season Simulator to clear picks; simulating fills the rest.'); return; }
    if (a === 'openseason') { window.NFLApp.show('season'); return; }
    if (a === 'to3') return go(3);
    if (a === 'rospos') { gm.rosPos = b.dataset.g; render(); return; }
    if (a === 'fapos') { gm.faPos = b.dataset.g; render(); return; }
    if (a === 'rec') { gm.showRec[b.dataset.k] = !gm.showRec[b.dataset.k]; render(); return; }
    if (a === 'cut') { const o = b.dataset.o; if (gm.cuts[o]) delete gm.cuts[o]; else { gm.cuts[o] = 1; delete gm.rest[o]; } invalidate(); render(); return; }
    if (a === 'rest') { const o = b.dataset.o; if (gm.rest[o]) delete gm.rest[o]; else { gm.rest[o] = 1; delete gm.cuts[o]; } invalidate(); render(); return; }
    if (a === 'applycuts') { recCuts().forEach(r => { if (r.act === 'cut') gm.cuts[r.oid] = 1; else gm.rest[r.oid] = 1; }); invalidate(); toast('Recommended moves applied'); render(); return; }
    if (a === 'to4') { window.NFLCoach.runCpu(gm, rng); return go(4); }
    if (a === 'edit') { gm.view.edit = b.dataset.o || null; render(); return; }
    if (a === 'resign') {
      const f = FA0[gm.team + ':' + b.dataset.o], apy = parseFloat(document.getElementById('rs-apy').value) * 1e6, yrs = Math.max(1, Math.min(5, parseInt(document.getElementById('rs-yrs').value, 10) || 1));
      if (apy >= f.ask || (apy >= f.ask * 0.95 && yrs > f.yrs)) { gm.resign[f.oid] = { apy, yrs }; gm.view.edit = null; invalidate(); toast(`${f.n} re-signed: ${mm(apy)} × ${yrs}`); }
      else toast(`${f.n} turned it down. He wants about ${mm(f.ask)} per year.`);
      render(); return;
    }
    if (a === 'tag') { gm.tag = b.dataset.o; invalidate(); render(); return; }
    if (a === 'unkeep') { const o = b.dataset.o; delete gm.resign[o]; if (gm.tag === o) gm.tag = null; invalidate(); render(); return; }
    if (a === 'applyresign') { recResign().forEach(r => { const f = FA0[gm.team + ':' + r.oid]; if (r.act === 'resign') gm.resign[r.oid] = { apy: f.ask, yrs: f.yrs }; if (r.act === 'tag') gm.tag = r.oid; }); invalidate(); toast('Recommended moves applied'); render(); return; }
    if (a === 'to5') { if (!gm.cpu) runCpuEarly(); return go(5); }
    if (a === 'fatab') { gm.faTab = b.dataset.k; render(); return; }
    if (a === 'offeropen') { gm.view.offer = b.dataset.k || null; render(); return; }
    if (a === 'offer' || a === 'quicksign') {
      const f = FA0[b.dataset.k];
      const apy = a === 'quicksign' ? f.ask : parseFloat(document.getElementById('of-apy').value) * 1e6;
      const yrs = a === 'quicksign' ? f.yrs : Math.max(1, Math.min(5, parseInt(document.getElementById('of-yrs').value, 10) || 1));
      if (hit1(apy) > capInfo(gm.team).space) { toast('Not enough cap space. Cut or restructure someone first.'); return; }
      if (apy >= f.ask || (apy >= f.ask * 0.95 && yrs > f.yrs)) { gm.sign[f.key] = { apy, yrs }; gm.view.offer = null; invalidate(); toast(`${f.n} signed: ${mm(apy)} × ${yrs}`); }
      else toast(`${f.n} declined. His asking price is ${mm(f.ask)} per year.`);
      render(); return;
    }
    if (a === 'unsign') { delete gm.sign[b.dataset.k]; invalidate(); render(); return; }
    if (a === 'gtpo') { gm.view.picksOnly = b.checked; if (gm.view.sugg) gm.view.sugg = findGMTrades(); render(); return; }
    if (a === 'gtfind') { gm.view.sugg = findGMTrades(); render(); return; }
    if (a === 'gtuse') { const x = gm.view.sugg.list[+b.dataset.k]; gm.view.partner = x.partner; gm.view.give = x.give.slice(); gm.view.get = x.get.slice(); gm.view.sugg = null; render(); return; }
    if (a === 'gtload') { const x = recTrades()[+b.dataset.k]; gm.view.partner = x.partner; gm.view.give = x.give.slice(); gm.view.get = x.get.slice(); render(); return; }
    if (a === 'gtpropose') { const v = gm.view; doTrade(v.partner, v.give, v.get); v.give = []; v.get = []; invalidate(); toast('Trade complete'); render(); return; }
    if (a === 'to6') { if (!gm.cpuFA) runCpuFA(); return go(6); }
    if (a === 'startdraft' || a === 'redraft') {
      gm.draft = null; gm.season = null; save();
      const needs = {}; TEAMS.forEach(t => { const n = needsOf(t, roster(t, { rookies: false })); needs[t] = n.length ? n : window.NFLDraft.needsBase[t]; });
      const owners = {}; Object.keys(gm.picks).forEach(k => { if (/^\d-/.test(k)) owners[k] = gm.picks[k]; });
      window.NFLDraft.startGM({ team: gm.team, order: draftOrder2026(), needs, owners });
      window.NFLApp.show('draft');
      return;
    }
    if (a === 'dmove') {
      const g = b.dataset.g, by = starters(roster(gm.team), gm.team), keys = by[g].map(x => x.key), i = keys.indexOf(b.dataset.k), j = i + +b.dataset.d;
      if (j < 0 || j >= keys.length) return;
      [keys[i], keys[j]] = [keys[j], keys[i]];
      gm.depth = gm.depth || {}; gm.depth[g] = keys; gm.season = null; render(); return;
    }
    if (a === 'dcpick') { gm.view.dcg = b.dataset.g; render(); const el = document.querySelector('.dc-edit'); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    if (a === 'dreset') { gm.depth = null; gm.season = null; render(); return; }
    if (a === 'to7') return go(7);
    if (a === 'resim27') { simulate2027(); render(); toast('2027 season re-simulated'); return; }
    if (a === 'to8') return go(8);
    if (a === 'restab') { gm.resTab = b.dataset.k; render(); return; }
    if (a === 'resteam') { gm.resTeam = b.dataset.t; if (b.closest('.gm-strip') === null && gm.resTab !== 'rosters') gm.resTab = 'overview'; render(); return; }
    if (a === 'restart') { gm = fresh(); render(); return; }
    if (a === 'gmreset') { if (!gm.confirmReset) { gm.confirmReset = true; render(); return; } const seed = gm.seed; gm = fresh(); gm.seed = (seed * 1664525 + 1013904223) >>> 0; render(); window.scrollTo({ top: 0 }); window.NFLApp.toast('GM simulator reset. Pick a team to start again.'); return; }
    if (a === 'gmreset-no') { gm.confirmReset = false; render(); return; }
  });
  root.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.act === 'gtsel') { const arr = el.dataset.side === 'give' ? gm.view.give : gm.view.get; if (el.checked) arr.push(el.dataset.id); else arr.splice(arr.indexOf(el.dataset.id), 1); gm.view.sugg = null; render(); }
    if (el.dataset.act === 'gtpart') { gm.view.partner = el.value; gm.view.get = []; gm.view.sugg = null; render(); }
  });
  root.addEventListener('input', e => { if (e.target.id === 'cg-q') { gm.coach.f = gm.coach.f || {}; gm.coach.f.q = e.target.value; const pos = e.target.selectionStart; render(); const q = document.getElementById('cg-q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; } if (e.target.id === 'fa-q') { gm.faQ = e.target.value; const pos = e.target.selectionStart; render(); const q = document.getElementById('fa-q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } } });
  /* any roster move after the draft or season invalidates what came later */
  function invalidate() { gm.season = null; if (gm.step <= 5) { gm.cpuFA = null; gm.draft = null; } }

  window.NFLGM = {
    render,
    draftDone(res) {
      gm.draft = res; gm.season = null; gm.depth = null; gm.step = 6; save(); window.NFLApp.show('gm');
      // land on the depth chart editor so it can be set before the 2027 season is simulated
      setTimeout(() => { const el = document.querySelector('#view-gm .gm-band'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); toast('Draft complete. Set your depth chart, then start the 2027 season.'); }, 50);
    },
    draftDepthHtml,
    coachApi: {
      myPicks: () => assetsOf(gm.team).filter(a => a.kind !== 'player').map(a => ({ id: a.id, label: a.label, v: a.v })),
      givePick: (id, to) => { if (id[0] === 'K') gm.picks[id.slice(1)] = to; else gm.picks[id] = to; save(); },
      takeBackPick: id => { if (id[0] === 'K') delete gm.picks[id.slice(1)]; else delete gm.picks[id]; save(); },
      qb: () => { const q = (starters(roster(gm.team, { rookies: false }), gm.team).QB || [])[0]; return q ? q.ovr : 70; },
      space: () => capInfo(gm.team).space
    },
    _gm: () => gm, _cap: capInfo, _roster: roster, _needs: needsOf
  };
})();
