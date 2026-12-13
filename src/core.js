/* Core: data, ratings, score generation, standings + NFL tiebreakers, playoff bracket, draft order. */
(function () {
  const D = window.NFL_DATA;
  const T = D.teams;
  const TEAMS = Object.keys(T).sort();
  const DIVS = D.divisions;
  const HFA = 1.5;

  const rnd = Math.random;
  function normal(mu, sd) {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- team strength from this season's real results ---------- */
  const real = D.games.filter(g => g.f);
  const R = {}, OFF = {}, DEF = {};
  (function rate() {
    TEAMS.forEach(t => (R[t] = 0));
    const lam = 2.5;
    for (let it = 0; it < 400; it++) {
      const sum = {}, n = {};
      TEAMS.forEach(t => { sum[t] = 0; n[t] = 0; });
      for (const g of real) {
        const hfa = g.n ? 0 : HFA;
        const m = clamp(g.hs - g.as, -24, 24);
        sum[g.h] += m - hfa + R[g.a]; n[g.h]++;
        sum[g.a] += -m + hfa + R[g.h]; n[g.a]++;
      }
      let mean = 0;
      TEAMS.forEach(t => { R[t] = sum[t] / (n[t] + lam); mean += R[t]; });
      mean /= TEAMS.length;
      TEAMS.forEach(t => (R[t] -= mean));
    }
    let tot = 0, cnt = 0;
    const pf = {}, pa = {}, gp = {};
    TEAMS.forEach(t => { pf[t] = 0; pa[t] = 0; gp[t] = 0; });
    for (const g of real) {
      pf[g.h] += g.hs; pa[g.h] += g.as; gp[g.h]++;
      pf[g.a] += g.as; pa[g.a] += g.hs; gp[g.a]++;
      tot += g.hs + g.as; cnt += 2;
    }
    const avg = cnt ? tot / cnt : 22;
    const k = 4;
    TEAMS.forEach(t => {
      OFF[t] = (pf[t] + avg * k) / (gp[t] + k);
      DEF[t] = (pa[t] + avg * k) / (gp[t] + k);
    });
  })();

  /* ---------- realistic scores ---------- */
  const FREQ = { 0: 1.6, 2: .2, 3: 2.6, 5: .2, 6: 2, 7: 3, 8: .4, 9: 1.2, 10: 5, 11: .4, 12: .9, 13: 5, 14: 4, 15: .9, 16: 4, 17: 7,
    18: 1, 19: 3, 20: 7, 21: 5, 22: 2, 23: 5, 24: 7, 25: 1, 26: 3, 27: 6, 28: 4, 29: 1.6, 30: 4, 31: 5, 32: .9, 33: 2,
    34: 4, 35: 3, 36: 1, 37: 3, 38: 3, 39: .6, 40: 1, 41: 2, 42: 1, 43: .4, 44: 1, 45: 1, 47: .4, 48: .8, 49: .4, 51: .3, 52: .3, 55: .2 };
  const SCORES = Object.keys(FREQ).map(Number);
  function snap(x) {
    x = clamp(x, 0, 56);
    let tot = 0;
    const w = SCORES.map(s => { const v = FREQ[s] * Math.exp(-((s - x) ** 2) / (2 * 2.4 * 2.4)); tot += v; return v; });
    let r = rnd() * tot;
    for (let i = 0; i < SCORES.length; i++) { r -= w[i]; if (r <= 0) return SCORES[i]; }
    return SCORES[SCORES.length - 1];
  }
  function spread(h, a, neutral) { return R[h] - R[a] + (neutral ? 0 : HFA); }
  function winProb(h, a, neutral) {
    const z = spread(h, a, neutral) / 13.2;
    return 1 / (1 + Math.exp(-1.702 * z));
  }
  /* opts.winner: force that team to win; opts.noTie: playoffs */
  function genScore(h, a, neutral, opts = {}) {
    const mu = spread(h, a, neutral);
    const total = (OFF[h] + DEF[a]) / 2 + (OFF[a] + DEF[h]) / 2;
    for (let k = 0; k < 80; k++) {
      const m = normal(mu, 13.2);
      const t = clamp(normal(total, 9.5), 16, 82);
      let hs = snap((t + m) / 2), as = snap((t - m) / 2);
      if (hs === as) {
        if (!opts.noTie && !opts.winner && rnd() < 0.07) return { hs, as };
        const ot = rnd() < 0.62 ? 3 : 6;
        const homeWins = opts.winner ? opts.winner === h : rnd() < winProb(h, a, neutral);
        if (homeWins) hs += ot; else as += ot;
      }
      if (opts.winner && (opts.winner === h) !== (hs > as)) continue;
      return { hs, as };
    }
    const w = opts.winner === a ? 'a' : 'h';
    return w === 'h' ? { hs: 24, as: 20 } : { hs: 20, as: 24 };
  }

  /* a realistic tied final (regulation tie, or OT that ended level) */
  const TIE_SCORES = { 3: 1, 6: 1, 7: 1, 10: 3, 13: 3, 14: 2, 16: 3, 17: 4, 19: 1, 20: 4, 21: 2, 23: 3, 24: 4, 26: 1, 27: 3, 28: 2, 30: 1, 31: 1, 34: 1 };
  function genTie(h, a) {
    const total = (OFF[h] + DEF[a]) / 2 + (OFF[a] + DEF[h]) / 2;
    const x = clamp(normal(total / 2, 4), 3, 34);
    let tot = 0;
    const ks = Object.keys(TIE_SCORES).map(Number);
    const w = ks.map(k => { const v = TIE_SCORES[k] * Math.exp(-((k - x) ** 2) / 18); tot += v; return v; });
    let r = rnd() * tot;
    for (let i = 0; i < ks.length; i++) { r -= w[i]; if (r <= 0) return { hs: ks[i], as: ks[i] }; }
    return { hs: 20, as: 20 };
  }

  /* ---------- standings ---------- */
  const pctOf = r => { const g = r.w + r.l + r.t; return g ? (r.w + 0.5 * r.t) / g : 0; };
  const recStr = r => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;

  function schedules(games) {
    const s = {};
    TEAMS.forEach(t => (s[t] = []));
    (games || D.games).forEach(g => { s[g.h].push(g.a); s[g.a].push(g.h); });
    return s;
  }
  const SCHED = schedules();

  /* results: function(game) -> {hs,as} | null */
  function computeStandings(getRes, games) {
    const GAMES = games || D.games, SCH = games ? schedules(games) : SCHED;
    const S = {};
    TEAMS.forEach(t => (S[t] = { t, all: { w: 0, l: 0, t: 0 }, div: { w: 0, l: 0, t: 0 }, conf: { w: 0, l: 0, t: 0 }, pf: 0, pa: 0, games: [] }));
    for (const g of GAMES) {
      const r = getRes(g);
      if (!r) continue;
      const sameDiv = T[g.h].div === T[g.a].div, sameConf = T[g.h].conf === T[g.a].conf;
      const add = (t, o, p, q) => {
        const s = S[t], k = p > q ? 'w' : p < q ? 'l' : 't';
        s.all[k]++; if (sameDiv) s.div[k]++; if (sameConf) s.conf[k]++;
        s.pf += p; s.pa += q;
        s.games.push({ o, p, q, r: p > q ? 1 : p < q ? 0 : 0.5, conf: sameConf });
      };
      add(g.h, g.a, r.hs, r.as);
      add(g.a, g.h, r.as, r.hs);
    }
    TEAMS.forEach(t => { const s = S[t]; s.pct = pctOf(s.all); s.gp = s.all.w + s.all.l + s.all.t; });
    // strength of schedule (full 17-game schedule) and victory
    TEAMS.forEach(t => {
      let w = 0, g = 0;
      SCH[t].forEach(o => { w += S[o].all.w + 0.5 * S[o].all.t; g += S[o].gp; });
      S[t].sos = g ? w / g : 0;
      let vw = 0, vg = 0;
      S[t].games.forEach(x => { if (x.r === 1) { const o = S[x.o]; vw += o.all.w + 0.5 * o.all.t; vg += o.gp; } });
      S[t].sov = vg ? vw / vg : 0;
    });
    return S;
  }

  /* ---------- tiebreakers ---------- */
  function tiebreaker(S) {
    const vsGroup = (t, group) => {
      let w = 0, n = 0;
      S[t].games.forEach(x => { if (group.includes(x.o)) { w += x.r; n++; } });
      return { w, n };
    };
    const h2h = g => {
      const v = {};
      for (const t of g) { const r = vsGroup(t, g.filter(x => x !== t)); if (!r.n) return null; v[t] = r.w / r.n; }
      return v;
    };
    const sweep = g => {
      if (g.length === 2) return h2h(g);
      for (const t of g) {
        const others = g.filter(x => x !== t);
        const all = others.every(o => S[t].games.some(x => x.o === o));
        if (!all) continue;
        if (others.every(o => S[t].games.filter(x => x.o === o).every(x => x.r === 1))) { const v = {}; g.forEach(x => (v[x] = x === t ? 1 : 0)); return v; }
        if (others.every(o => S[t].games.filter(x => x.o === o).every(x => x.r === 0))) { const v = {}; g.forEach(x => (v[x] = x === t ? 0 : 1)); return v; }
      }
      return null;
    };
    const rec = k => g => { const v = {}; g.forEach(t => (v[t] = pctOf(S[t][k]))); return v; };
    const common = min => g => {
      const sets = g.map(t => new Set(S[t].games.map(x => x.o)));
      const com = [...sets[0]].filter(o => !g.includes(o) && sets.every(s => s.has(o)));
      if (!com.length) return null;
      const v = {};
      for (const t of g) {
        let w = 0, n = 0;
        S[t].games.forEach(x => { if (com.includes(x.o)) { w += x.r; n++; } });
        if (n < min) return null;
        v[t] = n ? w / n : 0;
      }
      return v;
    };
    const field = k => g => { const v = {}; g.forEach(t => (v[t] = S[t][k])); return v; };
    const netConf = g => { const v = {}; g.forEach(t => (v[t] = S[t].games.filter(x => x.conf).reduce((a, x) => a + x.p - x.q, 0))); return v; };
    const net = g => { const v = {}; g.forEach(t => (v[t] = S[t].pf - S[t].pa)); return v; };
    const DIV_STEPS = [h2h, rec('div'), common(0), rec('conf'), field('sov'), field('sos'), netConf, net];
    const CONF_STEPS = [sweep, rec('conf'), common(4), field('sov'), field('sos'), netConf, net];

    let divRank = {};
    function reduceDiv(g) {
      const best = {};
      g.forEach(t => { const d = T[t].div; if (!(d in best) || divRank[t] < divRank[best[d]]) best[d] = t; });
      return Object.values(best);
    }
    function pickTop(g, mode) {
      if (g.length === 1) return g[0];
      if (mode === 'wc') { const r = reduceDiv(g); if (r.length < g.length) return pickTop(r, 'wc'); }
      const steps = mode === 'div' ? DIV_STEPS : CONF_STEPS;
      for (const st of steps) {
        const v = st(g);
        if (!v) continue;
        const mx = Math.max(...g.map(t => v[t]));
        const best = g.filter(t => Math.abs(v[t] - mx) < 1e-9);
        if (best.length === 1) return best[0];
        if (best.length < g.length) return pickTop(best, mode);
      }
      return g.slice().sort()[0]; // coin toss stand-in
    }
    function orderGroup(g, mode) {
      const out = [], rem = g.slice();
      while (rem.length) { const t = pickTop(rem, mode); out.push(t); rem.splice(rem.indexOf(t), 1); }
      return out;
    }
    function sortTeams(list, mode) {
      const sorted = list.slice().sort((a, b) => S[b].pct - S[a].pct);
      const out = [];
      for (let i = 0; i < sorted.length;) {
        let j = i;
        while (j < sorted.length && Math.abs(S[sorted[j]].pct - S[sorted[i]].pct) < 1e-9) j++;
        out.push(...orderGroup(sorted.slice(i, j), mode));
        i = j;
      }
      return out;
    }
    const divOrder = {};
    Object.entries(DIVS).forEach(([d, ts]) => { divOrder[d] = sortTeams(ts, 'div'); divOrder[d].forEach((t, i) => (divRank[t] = i)); });
    const confOrder = {};
    ['AFC', 'NFC'].forEach(c => {
      const ds = Object.keys(DIVS).filter(d => d.startsWith(c));
      const winners = sortTeams(ds.map(d => divOrder[d][0]), 'conf');
      const rest = sortTeams(TEAMS.filter(t => T[t].conf === c && !winners.includes(t)), 'wc');
      confOrder[c] = [...winners, ...rest];
    });
    return { divOrder, confOrder };
  }

  /* ---------- playoff bracket ---------- */
  function bracket(confOrder, res) {
    const games = [];
    const seedOf = {};
    const seeds = {};
    ['AFC', 'NFC'].forEach(c => { seeds[c] = confOrder[c].slice(0, 7); seeds[c].forEach((t, i) => (seedOf[t] = i + 1)); });
    const mk = (round, conf, h, a, neutral) => {
      const key = `${round}-${h}-${a}`;
      const r = res[key] || null;
      const g = { key, round, conf, h, a, n: neutral ? 1 : 0, res: r, winner: null, loser: null };
      if (r) { g.winner = r.hs > r.as ? h : a; g.loser = g.winner === h ? a : h; }
      games.push(g);
      return g;
    };
    const champs = {};
    ['AFC', 'NFC'].forEach(c => {
      const s = seeds[c];
      const wc = [mk('WC', c, s[1], s[6]), mk('WC', c, s[2], s[5]), mk('WC', c, s[3], s[4])];
      if (wc.every(g => g.winner)) {
        const rem = [s[0], ...wc.map(g => g.winner)].sort((a, b) => seedOf[a] - seedOf[b]);
        const dv = [mk('DIV', c, rem[0], rem[3]), mk('DIV', c, rem[1], rem[2])];
        if (dv.every(g => g.winner)) {
          const f = [dv[0].winner, dv[1].winner].sort((a, b) => seedOf[a] - seedOf[b]);
          const cc = mk('CONF', c, f[0], f[1]);
          if (cc.winner) champs[c] = cc.winner;
        }
      }
    });
    let sb = null;
    if (champs.AFC && champs.NFC) sb = mk('SB', 'SB', champs.AFC, champs.NFC, true);
    return { games, seeds, seedOf, sb, champion: sb && sb.winner };
  }

  /* ---------- draft order ---------- */
  const ELIM = { WC: 1, DIV: 2, CONF: 3, SB: 4 };
  function draftOrder(S, confOrder, br) {
    const playoff = new Set([...confOrder.AFC.slice(0, 7), ...confOrder.NFC.slice(0, 7)]);
    const stage = {};
    playoff.forEach(t => (stage[t] = 0));
    if (br) {
      br.games.forEach(g => { if (g.loser) stage[g.loser] = ELIM[g.round]; });
      if (br.champion) stage[br.champion] = 5;
    }
    const cmp = (a, b) => S[a].pct - S[b].pct || S[a].sos - S[b].sos || (a < b ? -1 : 1);
    const non = TEAMS.filter(t => !playoff.has(t)).sort(cmp);
    const po = [...playoff].sort((a, b) => stage[a] - stage[b] || cmp(a, b));
    const why = {};
    non.forEach(t => (why[t] = 'Missed playoffs'));
    const lbl = ['In playoffs', 'Lost Wild Card', 'Lost Divisional', 'Lost Conf. Champ.', 'Lost Super Bowl', 'Won Super Bowl'];
    po.forEach(t => (why[t] = br ? lbl[stage[t]] : 'Playoff team'));
    return { order: [...non, ...po], why };
  }

  /* ---------- 2027 traded picks (orig -> current owner), per round ---------- */
  /* Traded picks (original team -> current owner, by round), generated from Wikipedia's 2027/2028 draft pages by build_trades.py.
     2027 round 1: the Jets get the earlier of Dallas' and Green Bay's picks (Quinnen Williams trade), handled in buildPicks. */
  const TR = window.NFL_TRADES || {};
  const num = o => { const r = {}; Object.keys(o || {}).forEach(k => (r[+k] = o[k])); return r; };
  const TRADES = num(TR['2027']);
  const TRADES_2028 = num(TR['2028']);
  const TRADES_2029 = num(TR['2029']);
  function buildPicks(order, rounds) {
    const picks = [];
    let no = 0;
    for (let r = 1; r <= rounds; r++) {
      const ro = order.map(o => ({ orig: o, owner: (TRADES[r] && TRADES[r][o]) || o }));
      if (r === 1) {
        const iD = order.indexOf('DAL'), iG = order.indexOf('GB');
        ro[Math.min(iD, iG)].owner = 'NYJ';
        ro[Math.max(iD, iG)].owner = 'DAL';
      }
      ro.forEach((p, i) => picks.push({ no: ++no, round: r, inRound: i + 1, orig: p.orig, owner: p.owner }));
    }
    return picks;
  }

  window.NFL = { D, T, TEAMS, DIVS, R, OFF, DEF, HFA, spread, winProb, genScore, genTie, computeStandings, tiebreaker, bracket,
    draftOrder, buildPicks, TRADES_2028, TRADES_2029, pctOf, recStr, rnd, normal, clamp };
})();
