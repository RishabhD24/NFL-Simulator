/* Coaching staff for the Off-Season GM: grades, resumes, firing and hiring (yours and the league's). */
(function () {
  const N = window.NFL, { T, TEAMS, clamp } = N;
  const CD = window.NFL_COACHES || { staff: {}, coaches: {}, departed: [], college: [], units: {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const logo = (t, cls = '') => `<img class="logo ${cls}" src="${T[t].logo}" alt="">`;
  const KIND = { HC: 'Head coach', OC: 'Offensive coordinator', DC: 'Defensive coordinator' };

  /* ---------- who holds each job right now ---------- */
  const findRole = (t, re) => (CD.staff[t] || []).find(r => re.test(r.role));
  function holder0(t, k) {
    if (k === 'HC') return (findRole(t, /^head coach$/i) || {}).n;
    if (k === 'OC') return (findRole(t, /offensive coordinator/i) || findRole(t, /^head coach$/i) || {}).n;
    return (findRole(t, /defensive coordinator/i) || findRole(t, /^head coach$/i) || {}).n;
  }
  const jobOf = {}; // name -> {t, role}
  TEAMS.forEach(t => (CD.staff[t] || []).forEach(r => { if (!jobOf[r.n] || /head coach$|coordinator/i.test(r.role)) jobOf[r.n] = { t, role: r.role, side: r.side }; }));
  const info = n => CD.coaches[n] || { n };

  /* ---------- grades ---------- */
  const rs = r => 99 - (r - 1) * 1.55;
  function sideOf(c) {
    const txt = (c.res || []).map(r => r.role).join(' ').toLowerCase() + ' ' + ((jobOf[c.n] || {}).role || '').toLowerCase();
    const o = (txt.match(/offensive|quarterback|receiver|tight end|running back|offensive line|passing game|play-?call/g) || []).length;
    const d = (txt.match(/defensive|linebacker|secondary|defensive back|cornerback|safet/g) || []).length;
    return o > d ? 'O' : d > o ? 'D' : 'N';
  }
  const wp = r => (r && r[0] + r[1] ? (r[0] + 0.5 * (r[2] || 0)) / (r[0] + r[1] + (r[2] || 0)) : null);
  const memo = {};
  function grades(n) {
    if (memo[n]) return memo[n];
    const c = info(n), job = jobOf[n], since = c.since || 2015, yrs = Math.max(1, 2026 - since);
    const exp = Math.min(10, yrs * 0.45);
    let L = 54 + exp;
    const w = wp(c.reg), games = c.reg ? c.reg[0] + c.reg[1] : 0;
    if (w != null) L += (w - 0.5) * 70 * Math.min(1, games / 80) + Math.min(10, (c.po ? c.po[0] : 0) * 0.9);
    const cw = c.creg ? wp(c.creg) : c.college && c.college.w != null ? c.college.w / Math.max(1, c.college.w + c.college.l) : null;
    if (cw != null) L += (cw - 0.5) * (w != null ? 15 : 34) * Math.min(1, ((c.creg ? c.creg[0] + c.creg[1] : 60)) / 60) + Math.min(6, (c.cpo ? c.cpo[0] : 0) * 0.6);
    const hl = (c.hl || []).join(' ');
    if (/Super Bowl champion/i.test(hl)) L += 5;
    if (/Coach of the Year/i.test(hl)) L += 3;
    L = clamp(L, 45, 97);
    const side = sideOf(c), base = 60 + exp * 0.6;
    let g = { L, S: 62, passOff: base, runOff: base, passDef: base, runDef: base };
    const U = job && CD.units[job.t];
    if (job && U) {
      const r = job.role.toLowerCase();
      const blend = (rank, wgt) => wgt * rs(rank) + (1 - wgt) * base;
      if (/^head coach$/.test(r)) {
        g.passOff = blend(U.passOff, 0.5); g.runOff = blend(U.runOff, 0.5); g.passDef = blend(U.passDef, 0.5); g.runDef = blend(U.runDef, 0.5);
        g.S = 0.6 * (rs(U.ppg) + rs(U.papg)) / 2 + 0.4 * base;
      } else if (/offensive coordinator/.test(r)) {
        g.passOff = blend(U.passOff, 0.8); g.runOff = blend(U.runOff, 0.8); g.S = 0.5 * (g.passOff + g.runOff) / 2 + 0.5 * rs(U.ppg);
      } else if (/defensive coordinator/.test(r)) {
        g.passDef = blend(U.passDef, 0.8); g.runDef = blend(U.runDef, 0.8); g.S = 0.45 * (g.passDef + g.runDef) / 2 + 0.4 * rs(U.papg) + 0.15 * rs(U.sack);
      } else {
        const off = job.side === 'O', area = /quarterback|pass/.test(r) ? (off ? 'passOff' : 'passDef') : /run|running|offensive line|tight/.test(r) ? (off ? 'runOff' : 'runDef')
          : /secondary|back|corner|safet/.test(r) ? 'passDef' : /linebacker|defensive line/.test(r) ? 'runDef' : off ? 'passOff' : 'passDef';
        g[area] = 0.6 * rs(U[area]) + 0.4 * 62; g.S = g[area] - 4; L = Math.min(L, 76); g.L = L;
      }
    } else if (w != null) { // former NFL head coach, out of work
      const q = (w - 0.5) * 40;
      ['passOff', 'runOff', 'passDef', 'runDef'].forEach(k => (g[k] = 60 + q * 0.5 + exp * 0.5));
      if (side === 'O') { g.passOff += 6; g.runOff += 4; } else if (side === 'D') { g.passDef += 6; g.runDef += 4; }
      g.S = 60 + q + exp * 0.5;
    } else if (c.ccoord) { // college coordinator: his side graded on the program's success
      const q = (c.ccoord.w / Math.max(1, c.ccoord.w + c.ccoord.l) - 0.5) * 30;
      const off = c.ccoord.role === 'OC';
      g.passOff = off ? 62 + q : 58; g.runOff = off ? 60 + q : 58; g.passDef = off ? 58 : 62 + q; g.runDef = off ? 58 : 60 + q;
      g.S = 60 + q * 0.8; g.L = Math.min(g.L, 74);
    } else if (c.college) { // college head coach
      const q = (c.college.w / Math.max(1, c.college.w + c.college.l) - 0.5) * 30;
      ['passOff', 'runOff', 'passDef', 'runDef'].forEach(k => (g[k] = 60 + q * 0.6));
      g.S = 62 + q;
    }
    Object.keys(g).forEach(k => (g[k] = Math.round(clamp(g[k], 40, 97))));
    g.side = side;
    g.ovHC = Math.round(0.35 * g.L + 0.25 * g.S + 0.1 * (g.passOff + g.runOff + g.passDef + g.runDef));
    g.ovOC = Math.round(0.35 * g.passOff + 0.25 * g.runOff + 0.25 * g.S + 0.15 * g.L);
    g.ovDC = Math.round(0.35 * g.passDef + 0.25 * g.runDef + 0.25 * g.S + 0.15 * g.L);
    return (memo[n] = g);
  }
  const ov = (n, k) => (n ? grades(n)['ov' + k] : 60);
  const LET = [[93, 'A+'], [88, 'A'], [84, 'A-'], [80, 'B+'], [76, 'B'], [72, 'B-'], [68, 'C+'], [64, 'C'], [60, 'C-'], [55, 'D'], [0, 'F']];
  const letter = v => LET.find(([m]) => v >= m)[1];
  const gColor = l => (l[0] === 'A' ? 'var(--win)' : l[0] === 'B' ? 'var(--ink)' : l[0] === 'C' ? 'var(--tie)' : 'var(--accent)');

  /* ---------- state on the GM object ----------
     gm.coach = { hire: {HC,OC,DC: name}, cpu: {fired: {t: {HC,OC,DC}}, hired: {t: {HC,OC,DC}}, done}, open: role } */
  function st(gm) { return (gm.coach = gm.coach || { hire: {}, cpu: null, open: null, src: 'all', full: {} }); }
  function initCpu(gm, rng) {
    const s = st(gm); if (s.cpu) return;
    const r = rng(gm.seed + 41), c = window.NFLSeason.calc(), fired = {};
    TEAMS.forEach(t => {
      if (t === gm.team) return;
      const S = c.S[t], pct = (S.all.w + 0.5 * S.all.t) / Math.max(1, S.gp), U = CD.units[t] || {}, f = {};
      const hc = holder0(t, 'HC');
      if (pct <= 0.36 && r() < (ov(hc, 'HC') < 72 ? 0.8 : 0.55)) f.HC = hc;
      const oc = holder0(t, 'OC'), dc = holder0(t, 'DC');
      if (!f.HC && oc !== hc && U.ppg >= 26 && r() < 0.45) f.OC = oc;
      if (!f.HC && dc !== hc && U.papg >= 26 && r() < 0.45) f.DC = dc;
      if (f.HC) { if (oc !== hc && r() < 0.6) f.OC = oc; if (dc !== hc && r() < 0.6) f.DC = dc; } // new head coaches usually bring their own coordinators
      if (Object.keys(f).length) fired[t] = f;
    });
    s.cpu = { fired, hired: {}, done: false };
  }
  /* current holder after all moves (yours + league) */
  function holder(gm, t, k) {
    const s = st(gm);
    if (t === gm.team && s.hire[k] !== undefined) return s.hire[k];
    if (s.cpu && s.cpu.hired[t] && s.cpu.hired[t][k]) return s.cpu.hired[t][k];
    if (s.cpu && s.cpu.fired[t] && s.cpu.fired[t][k]) return null; // vacancy until filled
    // lost to another team?
    const n = holder0(t, k);
    return takenBy(gm, n, t) ? promoteFrom(t, k) : n;
  }
  function takenBy(gm, n, from) {
    if (!n) return null;
    const s = st(gm);
    if (from !== gm.team && Object.values(s.hire).includes(n)) return gm.team;
    if (s.cpu) for (const [t, h] of Object.entries(s.cpu.hired)) if (t !== from && Object.values(h).includes(n)) return t;
    return null;
  }
  function promoteFrom(t, k) {
    const re = k === 'HC' ? /assistant head coach|associate head coach/i : k === 'OC' ? /pass(ing)? game coordinator|run game coordinator|quarterbacks/i : /defensive pass(ing)? game|run game coordinator|linebackers|secondary/i;
    const side = k === 'OC' ? 'O' : k === 'DC' ? 'D' : null;
    const r = (CD.staff[t] || []).find(x => re.test(x.role) && (!side || x.side === side));
    return r ? r.n : null;
  }
  /* everyone who could fill a job, with where they come from */
  function candidates(gm, k, forTeam) {
    const s = st(gm), out = [], seen = new Set();
    const busy = n => { // already hired somewhere this offseason (or holds the job you're filling)
      if (Object.values(s.hire).includes(n)) return true;
      if (s.lost && s.lost[n]) return true;
      if (s.cpu) for (const h of Object.values(s.cpu.hired)) if (Object.values(h).includes(n)) return true;
      return false;
    };
    const add = (n, src, now) => { if (!n || seen.has(n) || busy(n)) return; seen.add(n); out.push({ n, src, now }); };
    const firedNow = [];
    if (s.cpu) Object.entries(s.cpu.fired).forEach(([t, f]) => Object.entries(f).forEach(([kk, n]) => firedNow.push({ n, t, kk })));
    // 1) fired this offseason by other teams
    firedNow.forEach(x => add(x.n, 'fired', `Fired by ${x.t} (${x.kk})`));
    // 2) fired in recent seasons and not on an NFL staff
    CD.departed.forEach(n => { if (!jobOf[n] && !CD.college.includes(n)) add(n, 'fired', 'Available (former NFL head coach)'); });
    // 3) other NFL staffs
    TEAMS.forEach(t => (CD.staff[t] || []).forEach(r => {
      const rr = r.role.toLowerCase();
      if (r.n === holder0(t, 'HC') && t !== forTeam) return; // sitting head coaches aren't available unless fired
      const coordinator = /offensive coordinator|defensive coordinator/.test(rr);
      const assistantHC = /assistant head coach|associate head coach/.test(rr);
      const promo = k === 'OC' ? (r.side === 'O' && /pass(ing)? game coordinator|run game coordinator|quarterbacks|offensive line|passing game specialist/.test(rr))
        : k === 'DC' ? (r.side === 'D' && /pass(ing)? game coordinator|run game coordinator|linebackers|secondary|defensive backs|defensive line|assistant defensive coordinator/.test(rr)) : false;
      const ok = k === 'HC' ? (coordinator || assistantHC) : promo || (coordinator && ((k === 'OC') === /offensive/.test(rr)) && t !== forTeam);
      if (ok) add(r.n, t === forTeam ? 'own' : 'nfl', `${t} ${r.role}`);
    }));
    // 4) college head coaches and coordinators
    CD.college.forEach(n => { const c = info(n); add(n, 'college', c.college ? `${c.college.school} head coach` : 'College head coach'); });
    (CD.ccoord || []).forEach(([n, school, role]) => { if (k === 'HC' || (k === 'OC') === (role === 'OC')) add(n, 'college', `${school} ${role === 'OC' ? 'offensive' : 'defensive'} coordinator`); });
    // 5) former NFL head coaches now working elsewhere in the NFL as position coaches are covered above; former HCs work as coordinators too
    if (k !== 'HC') CD.departed.forEach(n => { if (!jobOf[n] && grades(n).side === (k === 'OC' ? 'O' : 'D')) add(n, 'fired', 'Available (former NFL head coach)'); });
    out.forEach(x => (x.ov = ov(x.n, k)));
    return out.sort((a, b) => b.ov - a.ov);
  }
  /* league hiring: after your choices, teams with openings hire (best available, a little randomness) */
  function runCpu(gm, rng) {
    const s = st(gm); if (!s.cpu || s.cpu.done) return;
    const r = rng(gm.seed + 43);
    const openings = [];
    Object.entries(s.cpu.fired).forEach(([t, f]) => Object.keys(f).forEach(k => openings.push([t, k])));
    // teams that lost a coach to someone else also need a replacement (promote from within)
    const order = { HC: 0, OC: 1, DC: 2 };
    openings.sort((a, b) => order[a[1]] - order[b[1]] || r() - 0.5);
    Object.entries(s.lost || {}).forEach(([n, x]) => { if (s.cpu.fired[x.t] && s.cpu.fired[x.t][x.k]) (s.cpu.hired[x.t] = s.cpu.hired[x.t] || {})[x.k] = n; });
    openings.forEach(([t, k]) => {
      if (s.cpu.hired[t] && s.cpu.hired[t][k]) return;
      const pool = candidates(gm, k, t).filter(x => x.n !== s.cpu.fired[t][k]).filter(x => {
        const job = jobOf[x.n];
        if (job && job.t !== t && /offensive coordinator|defensive coordinator/i.test(job.role) && k !== 'HC') return r() < 0.15; // lateral: usually blocked
        if (CD.college.includes(x.n)) return r() < (k === 'HC' ? 0.35 : 0.05); // college coaches usually stay
        if ((CD.ccoord || []).some(y => y[0] === x.n)) return r() < (k === 'HC' ? 0.03 : 0.4);
        return true;
      }).slice(0, 10);
      if (!pool.length) return;
      const pick = pool.map(x => [x, x.ov + r() * 6 + (x.src === 'nfl' && k === 'HC' ? 2 : 0)]).sort((a, b) => b[1] - a[1])[0][0];
      (s.cpu.hired[t] = s.cpu.hired[t] || {})[k] = pick.n;
    });
    s.cpu.done = true;
  }
  /* effect on 2027 team strength: change in coaching quality vs. the 2026 staff */
  function delta(gm, t) {
    if (!st(gm).cpu && t !== gm.team) return 0;
    let d = 0;
    [['HC', 0.06], ['OC', 0.04], ['DC', 0.04]].forEach(([k, w]) => {
      const was = holder0(t, k), now = holder(gm, t, k);
      if (was === now) return;
      d += ((now ? ov(now, k) : 58) - ov(was, k)) * w;
    });
    return d;
  }
  /* change in each unit's coaching grade vs. the 2026 staff (offense = OC, defense = DC; the head coach adds a little to both) */
  function unitDelta(gm, t) {
    const d = { passOff: 0, runOff: 0, passDef: 0, runDef: 0 };
    const part = (k, keys, w) => { const was = holder0(t, k), now = holder(gm, t, k); if (was === now) return; const g0 = was ? grades(was) : null, g1 = now ? grades(now) : null; keys.forEach(x => (d[x] += ((g1 ? g1[x] : 58) - (g0 ? g0[x] : 60)) * w / 100)); };
    part('OC', ['passOff', 'runOff'], 1); part('DC', ['passDef', 'runDef'], 1); part('HC', ['passOff', 'runOff', 'passDef', 'runDef'], 0.35);
    return d;
  }
  function changes(gm, t) {
    const out = [];
    ['HC', 'OC', 'DC'].forEach(k => {
      const was = holder0(t, k), now = holder(gm, t, k);
      if (was !== now) { if (was) out.push([was, k, `Coach out (${KIND[k]})`]); if (now) out.push([now, k, `Hired as ${KIND[k]}`]); }
    });
    return out;
  }

  /* ---------- negotiations for coaches who are still employed ---------- */
  const API = () => window.NFLGM.coachApi;
  const mm = v => '$' + (v / 1e6).toFixed(1) + 'M';
  function moveOf(gm, n, k) {
    const job = jobOf[n], c = info(n);
    if (job && job.t === gm.team) return { type: 'internal', label: 'Internal promotion', note: 'Promoting from your own staff. No permission needed.' };
    if (!job) {
      const cc = (CD.ccoord || []).find(x => x[0] === n);
      if (cc) return { type: 'ccoord', label: `${cc[1]} ${cc[2] === 'OC' ? 'offensive' : 'defensive'} coordinator`, note: `Leaving a college coordinator job for the NFL is a step up he may want, but ${cc[1]} will push to keep him and you pay a buyout.`, buyout: 1 };
      if (CD.college.includes(n)) return { type: 'college', label: `${c.college ? c.college.school : 'College'} head coach`, note: `He's under contract at ${c.college ? c.college.school : 'his school'}, so you'd pay his buyout on top of his salary. College head coaches rarely leave for NFL coordinator jobs.`, buyout: 2 };
      return { type: 'free', label: 'Available', note: 'Not under contract. He just needs a fair offer.' };
    }
    const r = job.role.toLowerCase(), coord = /offensive coordinator|defensive coordinator/.test(r);
    if (k === 'HC') return { type: 'promotion', team: job.t, label: `Promotion from ${job.t} ${job.role.toLowerCase()}`, note: `The ${T[job.t].nick} can't block a head coaching job, but they can make a push to keep him.` };
    if (coord) return { type: 'lateral', team: job.t, label: `Lateral move from ${job.t}`, note: `Coordinators under contract can't make lateral moves without permission. The ${T[job.t].nick} want draft-pick compensation to let him go.` };
    return { type: 'promotion', team: job.t, label: `Promotion from ${job.t} ${job.role.toLowerCase()}`, note: `A coordinator job is a promotion, so the ${T[job.t].nick} can't block it, but they may try to keep him.` };
  }
  const market = (n, k) => { const v = ov(n, k); return k === 'HC' ? (4 + Math.max(0, v - 55) * 0.45) * 1e6 : (1.2 + Math.max(0, v - 55) * 0.13) * 1e6; };
  const compNeed = (n, k) => Math.max(30, (ov(n, k) - 60) * 9); // draft-chart points his team wants for a lateral move
  function noiseFor(gm, n) { let h = gm.seed | 0; for (let i = 0; i < n.length; i++) h = Math.imul(h ^ n.charCodeAt(i), 16777619); return ((h >>> 0) % 1000) / 1000 - 0.5; }

  /* ---------- competition: other teams with the same opening ---------- */
  const _top = {};
  function rivalTop(gm, t, k) { // the names a team with this opening would seriously pursue
    const s = st(gm), key = t + k + JSON.stringify(s.hire) + JSON.stringify(s.lost || {});
    if (_top[t + k] && _top[t + k].key === key) return _top[t + k].set;
    const set = new Set(candidates(gm, k, t).filter(x => x.n !== ((s.cpu.fired[t] || {})[k])).slice(0, 5).map(x => x.n));
    _top[t + k] = { key, set }; return set;
  }
  function rivals(gm, n, k) {
    const s = st(gm); if (!s.cpu || s.cpu.done) return [];
    const c = window.NFLSeason.calc(), mv = moveOf(gm, n, k), job = jobOf[n];
    const chance = { free: 1, internal: 0, promotion: 0.8, lateral: 0.3, college: k === 'HC' ? 0.5 : 0.15, ccoord: 0.5 }[mv.type] || 0;
    const out = [];
    Object.entries(s.cpu.fired).forEach(([t, f]) => {
      if (!f[k] || f[k] === n || t === gm.team || (job && job.t === t)) return;
      if (s.cpu.hired[t] && s.cpu.hired[t][k]) return;
      if (Object.values(s.lost || {}).some(x => x.t === t && x.k === k)) return; // they already filled it
      if (!rivalTop(gm, t, k).has(n) || noiseFor(gm, n + t) + 0.5 > chance) return;
      const S = c.S[t], pct = (S.all.w + 0.5 * S.all.t) / Math.max(1, S.gp);
      const bid = market(n, k) * (1.04 + (noiseFor(gm, t + n) + 0.5) * 0.16);
      out.push({ t, pct, bid, yrs: k === 'HC' ? 5 : 3 });
    });
    return out.sort((a, b) => b.bid - a.bid);
  }
  /* how much the competition hurts your chances, given your offer */
  function rivalPull(gm, n, k, offer, R) {
    if (!R.length) return { pen: 0, top: null };
    const c = window.NFLSeason.calc(), mine = c.S[gm.team], mp = (mine.all.w + 0.5 * mine.all.t) / Math.max(1, mine.gp);
    const pulls = R.map(r => {
      const payGap = clamp((r.bid - offer.salary) / market(n, k), -0.3, 0.4) * 30; // outbid him and it helps a lot
      const yrGap = ((r.yrs - offer.yrs) * (k === 'HC' ? 1 : 1.5));
      return { r, v: 5 + (r.pct - mp) * 14 + payGap + clamp(yrGap, -3, 4) };
    }).sort((a, b) => b.v - a.v);
    const pen = Math.max(0, pulls[0].v) + Math.max(0, pulls.length - 1) * 2;
    return { pen: clamp(pen, 0, 28), top: pulls[0].r };
  }
  function interest(gm, n, k, offer) {
    const mv = moveOf(gm, n, k), a = API(), c = window.NFLSeason.calc();
    const base = { free: 80, internal: 76, promotion: k === 'HC' ? 62 : 66, lateral: 40, college: k === 'HC' ? 36 : 12, ccoord: k === 'HC' ? 30 : 56 }[mv.type];
    const qb = a.qb(), space = a.space();
    let appeal = (qb - 75) * 0.5 + Math.min(6, Math.max(-4, space / 15e6));
    let retain = 0;
    if (mv.team) {
      const S = c.S[mv.team], pct = (S.all.w + 0.5 * S.all.t) / Math.max(1, S.gp), mine = c.S[gm.team], mp = (mine.all.w + 0.5 * mine.all.t) / Math.max(1, mine.gp);
      if (pct >= 0.6) retain += 7; // contenders fight to keep their staff
      const U = CD.units[mv.team] || {}; if ((k === 'OC' ? U.ppg : U.papg) <= 8) retain += 4;
      if (mv.type === 'lateral') appeal += (mp - pct) * 12;
    }
    const ratio = offer.salary / market(n, k);
    const pay = clamp((ratio - 1) * 55, -30, 25);
    const yrs = k === 'HC' ? Math.min(3, Math.max(0, offer.yrs - 4)) * 1.5 : Math.min(2, Math.max(0, offer.yrs - 2)) * 1.5;
    const R = rivals(gm, n, k), rp = rivalPull(gm, n, k, offer, R);
    return { score: base + appeal - retain + pay + yrs - rp.pen + noiseFor(gm, n) * 12, base, appeal, retain, pay, mv, R, rp };
  }
  function negotiate(gm, k, n, offer) {
    const s = st(gm), neg = (s.neg = s.neg || {});
    const g = neg[k] && neg[k].n === n ? neg[k] : (neg[k] = { n, round: 0, hist: [], status: 'open' });
    if (g.status !== 'open') return g;
    g.round++;
    const it = interest(gm, n, k, offer), mv = it.mv, a = API();
    let msg = '', status = 'open';
    // permission for a lateral move: compensation pick must be worth enough
    if (mv.type === 'lateral') {
      const pk = offer.pick ? a.myPicks().find(p => p.id === offer.pick) : null, need = compNeed(n, k);
      if (!pk || pk.v < need) {
        const ok = a.myPicks().filter(p => p.v >= need).sort((x, y) => x.v - y.v)[0];
        msg = `The ${T[mv.team].nick} deny permission${pk ? ': that pick isn\'t enough' : ' without compensation'}. They want a pick worth about ${Math.round(need)} points${ok ? ` (e.g. your ${ok.label})` : ''}.`;
        g.hist.push({ offer, msg }); if (g.round >= 3) { g.status = 'failed'; msg += ' Talks are over.'; }
        g.last = msg; return g;
      }
    }
    const rv = it.rp.top;
    if (it.score < 62 && rv && (g.round >= 2 || it.score < 30) && noiseFor(gm, n + 'r' + g.round) + 0.5 < (it.score < 47 ? 0.65 : 0.35)) {
      // a team with the same opening closes the deal first
      (s.lost = s.lost || {})[n] = { t: rv.t, k };
      g.status = 'failed'; g.lostTo = rv.t; g.last = `${n} signed with the ${T[rv.t].nick} (${mm(rv.bid)}/yr for ${rv.yrs} years) before you could close.`;
      g.hist.push({ offer, msg: g.last }); return g;
    }
    if (it.score >= 62) { status = 'hired'; msg = `${n} accepts: ${mm(offer.salary)}/yr for ${offer.yrs} years.${mv.type === 'lateral' ? ` The ${T[mv.team].nick} receive your ${a.myPicks().find(p => p.id === offer.pick).label}.` : ''}${mv.type === 'college' || mv.type === 'ccoord' ? ` You cover his ${mm(market(n, k) * (mv.buyout || 2))} buyout.` : ''}`; }
    else if (it.score >= 34 && g.round < 3 && !(mv.type === 'college' && k !== 'HC')) {
      const ask = Math.round(offer.salary * (1 + (62 - it.score) / 45) / 1e5) * 1e5;
      const far = it.score < 47;
      g.ask = ask; msg = `${far ? `You're far apart. ${n} would need a much bigger offer` : `${n} is interested but wants more`}${mv.team && it.retain ? ` (the ${T[mv.team].nick} made a push to keep him)` : ''}. He's asking about ${mm(ask)}/yr${k === 'HC' && offer.yrs < 5 ? ' and a 5-year deal' : ''}.${rv ? ` The ${T[rv.t].nick} are also in on him${rv.bid > offer.salary ? ` and offered more (about ${mm(rv.bid)}/yr)` : ''}${it.R.length > 1 ? `, along with ${it.R.length - 1} other team${it.R.length > 2 ? 's' : ''}` : ''}.` : ''}`;
    } else if (rv && it.score >= 34) { status = 'failed'; (s.lost = s.lost || {})[n] = { t: rv.t, k }; g.lostTo = rv.t; msg = `Talks broke down and ${n} took the ${T[rv.t].nick}' offer instead.`;
    } else { status = 'failed'; msg = it.score >= 47 ? `Talks broke down after ${g.round} rounds. ${n} stays put.` : mv.type === 'college' ? `${n} isn't leaving ${info(n).college ? info(n).college.school : 'his school'} for this job.` : `${n} isn't interested${mv.team ? ` and stays with the ${T[mv.team].nick}` : ''}.`; }
    g.status = status; g.last = msg; g.hist.push({ offer, msg });
    if (status === 'hired') {
      s.hire[k] = n; (s.deal = s.deal || {})[k] = { salary: offer.salary, yrs: offer.yrs, pick: mv.type === 'lateral' ? offer.pick : null, to: mv.team || null, label: mv.type === 'lateral' ? a.myPicks().find(p => p.id === offer.pick).label : null };
      if (mv.type === 'lateral') a.givePick(offer.pick, mv.team);
    }
    return g;
  }
  const recStr = r => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;
  function negHtml(gm, k, n) {
    const s = st(gm), mv = moveOf(gm, n, k), g = (s.neg || {})[k] && s.neg[k].n === n ? s.neg[k] : null, mk = market(n, k), a = API();
    const est = interest(gm, n, k, { salary: mk, yrs: k === 'HC' ? 5 : 3 }).score;
    const lvl = est >= 62 ? ['High', 'var(--win)'] : est >= 47 ? ['Medium', 'var(--gold)'] : ['Low', 'var(--accent)'];
    const picks = mv.type === 'lateral' ? a.myPicks().sort((x, y) => x.v - y.v) : [];
    const done = g && g.status !== 'open';
    return `<div class="ph" style="align-items:flex-start"><div><div style="font-family:var(--f-display);font-weight:800;font-size:24px;text-transform:uppercase;line-height:1.05">Hire ${esc(n)}</div>
      <div class="muted">${KIND[k]} · ${esc(mv.label)}</div></div><button class="btn sm ghost" data-act="ppclose" aria-label="Close">✕</button></div>
      <div class="mbody">
        <p style="margin:0">${esc(mv.note)}</p>
        <div class="facts">${[['Grade as ' + k, `${letter(ov(n, k))} (${ov(n, k)})`], ['Market salary', mm(mk) + '/yr'], ['Interest at market', `<b style="color:${lvl[1]}">${lvl[0]}</b>`], ...(mv.type === 'lateral' ? [['Compensation', `pick worth ~${Math.round(compNeed(n, k))} pts`]] : []), ...(mv.type === 'college' || mv.type === 'ccoord' ? [['Buyout', mm(mk * (mv.buyout || 2))]] : [])].map(([x, y]) => `<div><span class="eyebrow">${x}</span><b>${y}</b></div>`).join('')}</div>
        ${(() => { const R = rivals(gm, n, k); return R.length ? `<div class="cg-rivals"><span class="eyebrow">Competition · ${R.length} other team${R.length > 1 ? 's' : ''} with ${k === 'HC' ? 'a' : 'an'} ${KIND[k].toLowerCase()} opening want${R.length > 1 ? '' : 's'} him</span>
          ${R.map(r => `<div class="lp">${logo(r.t, 'sm')}<span class="pl"><b>${T[r.t].name}</b><span>${recStr(window.NFLSeason.calc().S[r.t].all)} in 2026 · offering about ${mm(r.bid)}/yr × ${r.yrs}</span></span></div>`).join('')}
          <p class="note" style="padding:2px 0 0">Beat their money or length to win him. Each round you wait, one of them may close the deal first.</p></div>`
          : '<p class="note" style="padding:0">No other team with ' + (k === 'HC' ? 'a ' : 'an ') + KIND[k].toLowerCase() + ' opening is pursuing him.</p>'; })()}
        ${g && g.hist.length ? `<h4>Talks</h4><ol class="blist">${g.hist.map(h => `<li><span class="muted">${mm(h.offer.salary)} × ${h.offer.yrs} yrs${h.offer.pick ? ' + pick' : ''}:</span> ${esc(h.msg)}</li>`).join('')}</ol>` : ''}
        ${done ? `<p style="margin:6px 0 0"><b style="color:${g.status === 'hired' ? 'var(--win)' : 'var(--accent)'}">${esc(g.last)}</b></p>` : `
        <div class="gm-offer" style="flex-wrap:wrap;gap:10px;margin-top:6px"><label>Salary $M/yr <input id="cn-sal" type="number" step="0.1" min="0.5" value="${((g && g.ask) || mk) / 1e6 > 0 ? (((g && g.ask) || mk) / 1e6).toFixed(1) : '1.0'}"></label>
          <label>Years <input id="cn-yrs" type="number" min="1" max="7" value="${k === 'HC' ? 5 : 3}"></label>
          ${mv.type === 'lateral' ? `<label>Compensation <select id="cn-pick" class="search" style="min-width:180px"><option value="">No pick</option>${picks.map(p => `<option value="${esc(p.id)}">${esc(p.label)} · ${Math.round(p.v)} pts</option>`).join('')}</select></label>` : ''}
          <button class="btn primary" data-act="cnoffer" data-k="${k}" data-n="${esc(n)}">Make offer${g ? ` (round ${g.round + 1} of 3)` : ''}</button></div>
        <p class="note" style="padding:4px 0 0">Coaches weigh the role, your offer against their market value, contract length, and your team's appeal (your quarterback, cap space and how you compare with their current team). Coach salaries don't count against the salary cap.</p>`}
      </div>`;
  }

  /* ---------- UI ---------- */
  const bar = (label, v) => v == null ? '' : `<div class="cg-row"><span>${label}</span><span class="cg-bar"><i style="width:${v}%;background:${v >= 80 ? 'var(--win)' : v >= 65 ? 'var(--gold)' : 'var(--accent)'}"></i></span><b class="num">${v}</b></div>`;
  function resumeHtml(c, full) {
    const res = c.res || [];
    if (!res.length) return '<p class="muted" style="margin:0">No public coaching history found.</p>';
    const list = full ? res : res.slice(-6);
    return `<ul class="cg-res">${list.slice().reverse().map(r => `<li><b>${esc(r.yrs || '')}</b> <span>${esc(r.role || '')}</span> <span class="muted">${esc(r.team)}</span></li>`).join('')}</ul>`;
  }
  const rec = c => [c.reg ? `NFL HC record ${c.reg[0]}–${c.reg[1]}${c.reg[2] ? '–' + c.reg[2] : ''}` : '', c.po ? `playoffs ${c.po[0]}–${c.po[1]}` : '', c.creg ? `college ${c.creg[0]}–${c.creg[1]}` : '', c.college && c.college.w != null ? `at ${c.college.school}: ${c.college.w}–${c.college.l}` : ''].filter(Boolean).join(' · ');
  function card(gm, k) {
    const s = st(gm), t = gm.team, n = holder(gm, t, k), orig = holder0(t, k), c = info(n), g = n ? grades(n) : null, v = n ? ov(n, k) : null;
    const changed = n !== orig;
    const dual = k !== 'HC' && n === holder(gm, t, 'HC');
    return `<div class="panel cg-card ${s.open === k ? 'open' : ''}"><div class="ph"><h3>${KIND[k]}</h3>${v != null ? `<span class="cg-ov" style="color:${gColor(letter(v))}">${letter(v)} <small class="num">${v}</small></span>` : ''}</div>
      <div class="mbody">${n ? `<div><button class="plink cg-name" data-act="cres" data-n="${esc(n)}">${esc(n)}</button>${changed ? ` <span class="tag user">New hire${s.deal && s.deal[k] ? ` · ${mm(s.deal[k].salary)} × ${s.deal[k].yrs}${s.deal[k].label ? ` · cost ${esc(s.deal[k].label)}` : ''}` : ''}</span>` : ''}${dual ? ' <span class="tag sim">Also head coach</span>' : ''}
          <div class="muted" style="font-size:13px">${c.age ? `Age ${c.age} · ` : ''}${g.side === 'O' ? 'Offensive' : g.side === 'D' ? 'Defensive' : ''} background${c.since ? ` · coaching since ${c.since}` : ''}</div>
          ${rec(c) ? `<div style="font-size:13px;margin-top:2px">${esc(rec(c))}</div>` : ''}</div>
        <div class="cg-grades">${bar('Leadership', g.L)}${bar('Scheme', g.S)}${bar('Pass offense', g.passOff)}${bar('Run offense', g.runOff)}${bar('Pass defense', g.passDef)}${bar('Run defense', g.runDef)}</div>
        ${(c.hl || []).length ? `<div style="display:flex;gap:4px;flex-wrap:wrap">${c.hl.slice(0, 4).map(h => `<span class="nchip done">${esc(h)}</span>`).join('')}</div>` : ''}
        <span class="eyebrow">Recent resume</span>${resumeHtml(c, false)}` : '<p class="muted">Vacant. Hire someone.</p>'}
      </div>
      <div class="ph" style="border-top:1px solid var(--line);border-bottom:0;justify-content:flex-end;gap:6px">
        ${changed ? `<button class="btn sm" data-act="cundo" data-k="${k}">Undo (keep ${esc(orig || 'vacancy')})</button>` : ''}
        <button class="btn sm ${s.open === k ? '' : 'primary'}" data-act="copen" data-k="${k}">${s.open === k ? 'Close search' : changed ? 'Change hire' : 'Fire & hire'}</button></div></div>`;
  }
  /* what a candidate is now: level (NFL / college), current role, availability */
  function profileOf(gm, x) {
    const job = jobOf[x.n], fired = x.src === 'fired';
    const level = CD.college.includes(x.n) || (CD.ccoord || []).some(y => y[0] === x.n) ? 'college' : 'nfl';
    let role = 'none';
    const cc = (CD.ccoord || []).find(y => y[0] === x.n);
    if (cc) role = cc[2];
    else if (CD.college.includes(x.n)) role = 'HC';
    else if (job && !(fired && !(st(gm).cpu && Object.values(st(gm).cpu.fired).some(f => Object.values(f).includes(x.n))))) {
      const r = job.role.toLowerCase();
      role = /^head coach$/.test(r) ? 'HC' : /offensive coordinator/.test(r) ? 'OC' : /defensive coordinator/.test(r) ? 'DC' : 'AST';
    }
    const status = fired ? 'available' : x.src === 'own' ? 'own' : x.src === 'college' ? 'college' : 'nfl';
    const where = job ? T[job.t].name : '';
    return { level, role, status, text: (x.n + ' ' + x.now + ' ' + where).toLowerCase() };
  }
  function search(gm) {
    const s = st(gm), k = s.open; if (!k) return '';
    const f = (s.f = s.f || { level: 'all', role: 'all', status: 'all', q: '' });
    const groups = [
      ['level', 'Level', [['all', 'All'], ['nfl', 'NFL'], ['college', 'College']]],
      ['role', 'Current job', [['all', 'Any'], ['HC', 'Head coach'], ['OC', 'Off. coordinator'], ['DC', 'Def. coordinator'], ['AST', 'Assistant / position coach'], ['none', 'Not coaching']]],
      ['status', 'Status', [['all', 'All'], ['available', 'Available / fired'], ['nfl', 'Other NFL staffs'], ['own', 'Promote from your staff'], ['college', 'College programs']]]
    ];
    const all = candidates(gm, k, gm.team).map(x => Object.assign(x, profileOf(gm, x)));
    const q = (f.q || '').toLowerCase();
    const SORTS = [['ov', 'Grade'], ['L', 'Leadership'], ['S', 'Scheme'], ['passOff', 'Pass O'], ['runOff', 'Run O'], ['passDef', 'Pass D'], ['runDef', 'Run D']];
    const sk = f.sort || 'ov', dir = f.dir === 'asc' ? 1 : -1, sv = x => sk === 'ov' ? x.ov : grades(x.n)[sk];
    const list = all.filter(x => (f.level === 'all' || x.level === f.level) && (f.role === 'all' || x.role === f.role) && (f.status === 'all' || x.status === f.status) && (!q || x.text.includes(q))).sort((a, b) => (sv(a) - sv(b)) * dir || b.ov - a.ov);
    const keyG = [['L', 'Lead'], ['S', 'Scheme'], ['passOff', 'Pass O'], ['runOff', 'Run O'], ['passDef', 'Pass D'], ['runDef', 'Run D']];
    const arrow = key => sk === key ? (dir < 0 ? ' ▼' : ' ▲') : '';
    const th = (key, l) => `<th><button class="cg-sort ${sk === key ? 'on' : ''}" data-act="cfilt" data-g="sort" data-v="${key}" title="Sort by ${l}">${l}${arrow(key)}</button></th>`;
    const count = (g, v) => all.filter(x => v === 'all' || x[g] === v).length;
    return `<div class="panel" style="margin-top:12px"><div class="ph" style="flex-wrap:wrap"><h3>Hire a new ${KIND[k].toLowerCase()}</h3><span class="muted" style="font-size:13px">${list.length} of ${all.length} candidates</span></div>
      <div class="cg-filters">${groups.map(([g, label, opts]) => `<div class="cg-fg"><span class="eyebrow">${label}</span><div class="cg-chips">${opts.map(([v, l]) => `<button class="chip" data-act="cfilt" data-g="${g}" data-v="${v}" aria-pressed="${f[g] === v}">${l} <span class="muted">${count(g, v)}</span></button>`).join('')}</div></div>`).join('')}
        <div class="cg-fg"><span class="eyebrow">Sort by</span><div class="cg-chips">${SORTS.map(([v, l]) => `<button class="chip" data-act="cfilt" data-g="sort" data-v="${v}" aria-pressed="${sk === v}">${l}</button>`).join('')}
          <button class="chip" data-act="cfilt" data-g="dir" data-v="${dir < 0 ? 'asc' : 'desc'}" title="Flip the order">${dir < 0 ? '▼ Highest first' : '▲ Lowest first'}</button></div></div>
        <div class="cg-fg" style="flex:1;min-width:200px"><span class="eyebrow">Search</span><input class="search" id="cg-q" type="search" placeholder="Name, team or school" value="${esc(f.q || '')}" style="width:100%"></div>
        ${f.level !== 'all' || f.role !== 'all' || f.status !== 'all' || f.q || (f.sort && f.sort !== 'ov') || f.dir === 'asc' ? '<button class="btn sm ghost" data-act="cfreset" style="align-self:flex-end">Clear filters</button>' : ''}</div>
      <div class="board-wrap"><table class="gm-t"><thead><tr><th>Coach</th><th>Now</th>${th('ov', 'Grade')}${keyG.map(([kk, l]) => th(kk, l)).join('')}<th>Record</th><th></th></tr></thead><tbody>
      ${list.slice(0, 60).map(x => { const g = grades(x.n), c = info(x.n); return `<tr><td>${'<button class="plink" data-act="cres" data-n="' + esc(x.n) + '">' + esc(x.n) + '</button>'}${c.age ? ` <span class="muted">${c.age}</span>` : ''}
          <div style="margin-top:2px"><span class="tag sim">${x.level === 'college' ? 'College' : 'NFL'}</span> <span class="tag ${x.status === 'available' ? 'user' : 'sim'}">${{ available: 'Available', nfl: 'Under contract', own: 'Your staff', college: 'Under contract' }[x.status]}</span></div></td>
        <td class="muted" style="white-space:normal;min-width:160px">${esc(x.now)}</td>
        <td><b style="color:${gColor(letter(x.ov))}">${letter(x.ov)}</b> <span class="muted num">${x.ov}</span></td>${keyG.map(([kk]) => `<td class="num ${sk === kk ? 'cg-sorted' : ''}">${Math.round(g[kk])}</td>`).join('')}
        <td class="muted" style="white-space:normal">${esc(rec(c) || '—')}</td>
        <td>${(() => { const mv = moveOf(gm, x.n, k), ng = (s.neg || {})[k]; const failed = ng && ng.n === x.n && ng.status === 'failed', comp = mv.type === 'free' && rivals(gm, x.n, k).length; if (comp) mv.type = 'free-comp'; return `<span class="cg-acts"><button class="btn sm ghost" data-act="ccmp" data-k="${k}" data-n="${esc(x.n)}">Compare</button>` + (failed ? `<span class="muted">${ng.lostTo ? `Signed with ${ng.lostTo}` : 'Talks failed'}</span>` : `<button class="btn sm ${mv.type === 'free' || mv.type === 'internal' ? 'primary' : ''}" data-act="chire" data-k="${k}" data-n="${esc(x.n)}">${mv.type === 'free' ? 'Hire' : mv.type === 'internal' ? 'Promote' : 'Negotiate'}</button>`) + '</span>'; })()}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">No candidates match these filters.</td></tr>'}
      </tbody></table></div>
      <p class="note">Available coaches sign with a fair offer. Anyone under contract means negotiating: other teams can't block a promotion to head coach (or a position coach becoming a coordinator), but lateral coordinator moves need their permission and draft-pick compensation, and college coaches need their buyout paid. Sitting NFL head coaches can only be hired if their team fires them.</p></div>`;
  }
  function league(gm) {
    const s = st(gm); if (!s.cpu) return '';
    const rows = Object.entries(s.cpu.fired).map(([t, f]) => `<div class="lp">${logo(t, 'sm')}<span class="pl"><b>${T[t].nick}</b><span>Fired ${Object.entries(f).map(([k, n]) => `${KIND[k].toLowerCase()} ${esc(n)}`).join(', ')}</span></span></div>`).join('');
    return rows ? `<div class="panel" style="margin-top:12px"><div class="ph"><h3>Around the league</h3><span class="muted" style="font-size:12px">struggling 2026 teams that made changes</span></div>${rows}
      <p class="note">They hire replacements after you finish your staff. Fired coaches are in the candidate pool.</p></div>` : '';
  }
  function html(gm) {
    const s = st(gm), t = gm.team;
    const d = delta(gm, t);
    return `<div class="gm-rec-h" style="margin-bottom:10px"><span class="muted">Keep your staff as is, or fire and hire. Grades come from 2026 unit results (coordinators), career records (head coaches), college records and experience.
        Coaching changes move your 2027 team strength by ${d >= 0 ? '+' : ''}${d.toFixed(1)} pts.</span></div>
      <div class="cg-cards">${['HC', 'OC', 'DC'].map(k => card(gm, k)).join('')}</div>${search(gm)}${league(gm)}`;
  }
  function resumeModal(n) {
    const c = info(n), g = grades(n), job = jobOf[n];
    return `<div class="ph" style="align-items:flex-start"><div><div style="font-family:var(--f-display);font-weight:800;font-size:26px;text-transform:uppercase;line-height:1.05">${esc(n)}</div>
      <div class="muted">${job ? `${esc(job.role)}, ${T[job.t].name}` : c.college ? `${esc(c.college.school)} head coach` : c.ccoord ? `${esc(c.ccoord.school)} ${c.ccoord.role === 'OC' ? 'offensive' : 'defensive'} coordinator` : 'Not on an NFL staff'}${c.age ? ` · age ${c.age}` : ''}</div></div><button class="btn sm ghost" data-act="ppclose" aria-label="Close">✕</button></div>
      <div class="mbody">${c.bio ? `<p style="margin:0">${esc(c.bio)}</p>` : ''}
      <div class="facts">${[['As head coach', `${letter(g.ovHC)} (${g.ovHC})`], ['As offensive coordinator', `${letter(g.ovOC)} (${g.ovOC})`], ['As defensive coordinator', `${letter(g.ovDC)} (${g.ovDC})`], ['Record', rec(c) || '—']].map(([k, v]) => `<div><span class="eyebrow">${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
      <div class="cg-grades">${bar('Leadership', g.L)}${bar('Scheme', g.S)}${bar('Pass offense', g.passOff)}${bar('Run offense', g.runOff)}${bar('Pass defense', g.passDef)}${bar('Run defense', g.runDef)}</div>
      ${(c.hl || []).length ? `<h4>Highlights</h4><ul class="blist">${c.hl.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      <h4>Coaching resume</h4>${resumeHtml(c, true)}
      ${c.wiki ? `<p class="note" style="padding:6px 0 0"><a href="https://en.wikipedia.org/wiki/${encodeURIComponent(c.wiki.replace(/ /g, '_'))}" target="_blank" rel="noopener">Full biography on Wikipedia ↗</a></p>` : ''}</div>`;
  }

  /* side-by-side: a candidate vs whoever holds the job now */
  function compareHtml(gm, k, n) {
    const t = gm.team, cur0 = holder(gm, t, k), inc = cur0 && cur0 !== n ? cur0 : holder0(t, k) !== n ? holder0(t, k) : null;
    const A = inc ? grades(inc) : null, B = grades(n), ca = inc ? info(inc) : {}, cb = info(n);
    const W = { HC: 0.06, OC: 0.04, DC: 0.04 }[k];
    const keys = [['ov', `Grade as ${KIND[k].toLowerCase()}`], ['L', 'Leadership'], ['S', 'Scheme'], ['passOff', 'Pass offense'], ['runOff', 'Run offense'], ['passDef', 'Pass defense'], ['runDef', 'Run defense']];
    const val = (g, nm, key) => key === 'ov' ? ov(nm, k) : g[key];
    const focus = k === 'OC' ? ['passOff', 'runOff', 'S'] : k === 'DC' ? ['passDef', 'runDef', 'S'] : ['L', 'S'];
    const diffCell = d => `<span class="pm ${d > 0 ? 'up' : d < 0 ? 'down' : 'even'}">${d > 0 ? '+' : ''}${d}</span>`;
    const rows = keys.map(([key, label]) => {
      const a = inc ? val(A, inc, key) : null, b = val(B, n, key), d = a == null ? null : Math.round(b - a);
      return `<tr${focus.includes(key) || key === 'ov' ? ' class="cmp-key"' : ''}><td>${label}${focus.includes(key) ? ' <span class="muted" style="font-size:11px">key</span>' : ''}</td>
        <td class="num">${a == null ? '—' : `<b style="color:${key === 'ov' ? gColor(letter(a)) : 'inherit'}">${key === 'ov' ? letter(a) + ' ' : ''}${a}</b>`}</td>
        <td class="num"><b style="color:${key === 'ov' ? gColor(letter(b)) : 'inherit'}">${key === 'ov' ? letter(b) + ' ' : ''}${b}</b></td><td class="num">${d == null ? '' : diffCell(d)}</td></tr>`;
    }).join('');
    const now = nm => { const j = jobOf[nm], c = info(nm); return j ? `${j.role}, ${T[j.t].nick}` : c.college ? `${c.college.school} head coach` : c.ccoord ? `${c.ccoord.school} ${c.ccoord.role}` : 'Not coaching'; };
    const facts = [['Current job', inc ? now(inc) : 'Vacant', now(n)], ['Age', ca.age || '—', cb.age || '—'], ['Coaching since', ca.since || '—', cb.since || '—'],
      ['Background', A ? ({ O: 'Offense', D: 'Defense' }[A.side] || 'Balanced') : '—', { O: 'Offense', D: 'Defense' }[B.side] || 'Balanced'], ['Record', inc ? rec(ca) || '—' : '—', rec(cb) || '—'],
      ['Highlights', inc ? (ca.hl || []).slice(0, 3).join(' · ') || '—' : '—', (cb.hl || []).slice(0, 3).join(' · ') || '—']];
    const effect = Math.round(((ov(n, k)) - (inc ? ov(inc, k) : 58)) * W * 10) / 10;
    const unit = (keys2, w) => keys2.map(x => Math.round(((B[x]) - (A ? A[x] : 58)) * w) / 10).reduce((a, b) => a + b, 0) / keys2.length;
    const offFx = k === 'DC' ? 0 : unit(['passOff', 'runOff'], k === 'HC' ? 0.35 : 1), defFx = k === 'OC' ? 0 : unit(['passDef', 'runDef'], k === 'HC' ? 0.35 : 1);
    const pct = v => `${v > 0 ? '+' : ''}${Math.round(v * 10) / 10}%`;
    const mv = moveOf(gm, n, k), ng = (st(gm).neg || {})[k], failed = ng && ng.n === n && ng.status === 'failed';
    const dOv = inc ? ov(n, k) - ov(inc, k) : 0, verdict = !inc ? `${esc(n)} would fill a vacancy.` : dOv >= 3 ? `${esc(n)} is an upgrade over ${esc(inc)}.` : dOv <= -3 ? `${esc(n)} would be a downgrade from ${esc(inc)}.` : `${esc(n)} and ${esc(inc)} are about even.`;
    return `<div class="ph" style="align-items:flex-start"><div><div style="font-family:var(--f-display);font-weight:800;font-size:24px;text-transform:uppercase;line-height:1.05">Compare ${KIND[k].toLowerCase().replace(/h$/, 'he')}s</div>
        <div class="muted">${verdict}</div></div><button class="btn sm ghost" data-act="ppclose" aria-label="Close">✕</button></div>
      <div class="mbody">
        <div class="board-wrap"><table class="st cmp-t"><thead><tr><th></th><th>${inc ? `<button class="plink" data-act="cres" data-n="${esc(inc)}">${esc(inc)}</button><div class="muted" style="font-weight:400;text-transform:none">Current</div>` : 'Current'}</th>
          <th><button class="plink" data-act="cres" data-n="${esc(n)}">${esc(n)}</button><div class="muted" style="font-weight:400;text-transform:none">Candidate</div></th><th>+/−</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="board-wrap"><table class="st cmp-t cmp-f"><tbody>${facts.map(([l, a, b]) => `<tr><td>${l}</td><td>${esc(String(a))}</td><td>${esc(String(b))}</td><td></td></tr>`).join('')}</tbody></table></div>
        <div class="facts"><div><span class="eyebrow">2027 team rating</span><b class="${effect > 0 ? 'up' : effect < 0 ? 'down' : ''}">${effect > 0 ? '+' : ''}${effect} pts/game</b></div>
          ${k !== 'DC' ? `<div><span class="eyebrow">Offensive output</span><b>${pct(offFx)}</b></div>` : ''}${k !== 'OC' ? `<div><span class="eyebrow">Defensive output</span><b>${pct(defFx)}</b></div>` : ''}
          <div><span class="eyebrow">How you'd get him</span><b>${esc(mv.label || ({ free: 'Available now', internal: 'Internal promotion' }[mv.type]) || '')}</b></div></div>
        <p class="note" style="padding:0">Team rating is the change to the 2027 simulation's point margin. Output is how much the players he coaches gain or lose in projected stats.</p>
        <div style="display:flex;justify-content:flex-end;gap:8px">${failed ? '<span class="muted">Talks failed</span>' : `<button class="btn primary" data-act="chire" data-k="${k}" data-n="${esc(n)}">${mv.type === 'free' ? 'Hire' : mv.type === 'internal' ? 'Promote' : 'Negotiate'} ${esc(n)}</button>`}</div></div>`;
  }
  function click(gm, a, b) {
    const s = st(gm);
    if (a === 'copen') { const k = b.dataset.k; if (s.open !== k) s.f = { level: 'all', role: 'all', status: 'all', q: '' }; s.open = s.open === k ? null : k; return { soft: true }; }
    if (a === 'csrc') { s.src = b.dataset.v; return true; }
    if (a === 'cfilt' && b.dataset.g === 'sort' && b.closest('th') && (s.f || {}).sort === b.dataset.v) { s.f.dir = s.f.dir === 'asc' ? 'desc' : 'asc'; return { soft: true }; }
    if (a === 'cfilt' && b.dataset.g === 'sort' && (s.f || {}).sort !== b.dataset.v) { s.f = s.f || {}; s.f.sort = b.dataset.v; s.f.dir = 'desc'; return { soft: true }; }
    if (a === 'cfilt') { s.f = s.f || {}; s.f[b.dataset.g] = b.dataset.v; return { soft: true }; }
    if (a === 'cfreset') { s.f = { level: 'all', role: 'all', status: 'all', q: '' }; return { soft: true }; }
    if (a === 'ccmp') return { modal: compareHtml(gm, b.dataset.k, b.dataset.n), wide: true };
    if (a === 'chire') {
      const k = b.dataset.k, n = b.dataset.n, mv = moveOf(gm, n, k);
      if (mv.type === 'internal' || (mv.type === 'free' && !rivals(gm, n, k).length)) { s.hire[k] = n; s.open = null; window.NFLApp.toast(`Hired ${n} as ${KIND[k].toLowerCase()}`); return true; }
      return { modal: negHtml(gm, k, n) };
    }
    if (a === 'cnoffer') {
      const k = b.dataset.k, n = b.dataset.n, sal = parseFloat(document.getElementById('cn-sal').value) * 1e6, yrs = Math.max(1, Math.min(7, parseInt(document.getElementById('cn-yrs').value, 10) || 3));
      const pk = document.getElementById('cn-pick'); const g = negotiate(gm, k, n, { salary: sal, yrs, pick: pk ? pk.value || null : null });
      if (g.status === 'hired') { s.open = null; window.NFLApp.toast(`Hired ${n} as ${KIND[k].toLowerCase()}`); }
      return { modal: negHtml(gm, k, n), refresh: g.status === 'hired' || !!g.lostTo };
    }
    if (a === 'cundo') {
      const k = b.dataset.k, d = s.deal && s.deal[k];
      if (d && d.pick) API().takeBackPick(d.pick);
      delete s.hire[k]; if (s.deal) delete s.deal[k]; if (s.neg) delete s.neg[k]; return true;
    }
    return false;
  }
  window.NFLCoach = { html, click, negHtml, unitDelta, initCpu, runCpu, delta, changes, resumeModal, holder, holder0, grades, ov, letter };
})();
