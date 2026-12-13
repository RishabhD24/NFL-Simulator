/* Mock Draft Simulator tab */
(function () {
  const N = window.NFL;
  const { D, T, TEAMS, computeStandings, tiebreaker, draftOrder, buildPicks, TRADES_2028, TRADES_2029, recStr, rnd } = N;
  const P = D.prospects;
  const PRO = window.NFL_PROFILES || [];
  const KEY = 'nflsim-draft-v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const logo = (t, cls = '') => `<img class="logo ${cls}" src="${T[t].logo}" alt="">`;

  /* ---------- positions & needs ---------- */
  const NORM = { DE: 'EDGE', C: 'IOL', PK: 'K', NA: 'ATH' };
  const pos = i => NORM[P[i].p] || P[i].p;
  const POS_COLORS = { QB: '#c0392b', RB: '#2e8b57', WR: '#2f6fb5', TE: '#7b4fb0', OT: '#b5651d', IOL: '#a0622d', EDGE: '#d0462f',
    DL: '#8c5a2b', LB: '#16808a', CB: '#2a7bc4', S: '#3c5fa8', K: '#6b7280', P: '#6b7280', ATH: '#6b7280' };
  const FILTERS = ['ALL', 'QB', 'RB', 'WR', 'TE', 'OT', 'IOL', 'EDGE', 'DL', 'LB', 'CB', 'S', 'K/P'];
  /* Estimated roster needs going into the 2027 draft (most pressing first). */
  const NEEDS = {
    ARI: ['QB', 'OT', 'EDGE', 'CB', 'IOL'], ATL: ['EDGE', 'CB', 'WR', 'S', 'DL'], BAL: ['EDGE', 'WR', 'IOL', 'CB', 'DL'],
    BUF: ['WR', 'EDGE', 'CB', 'S', 'DL'], CAR: ['EDGE', 'WR', 'LB', 'S', 'IOL'], CHI: ['EDGE', 'DL', 'S', 'OT', 'RB'],
    CIN: ['CB', 'DL', 'S', 'LB', 'IOL'], CLE: ['QB', 'WR', 'OT', 'IOL', 'CB'], DAL: ['CB', 'S', 'LB', 'EDGE', 'RB'],
    DEN: ['TE', 'RB', 'LB', 'WR', 'S'], DET: ['EDGE', 'IOL', 'CB', 'S', 'DL'], GB: ['CB', 'EDGE', 'DL', 'OT', 'WR'],
    HOU: ['IOL', 'OT', 'RB', 'WR', 'DL'], IND: ['QB', 'LB', 'S', 'EDGE', 'TE'], JAX: ['EDGE', 'DL', 'S', 'IOL', 'CB'],
    KC: ['WR', 'EDGE', 'DL', 'OT', 'RB'], LV: ['QB', 'WR', 'CB', 'IOL', 'DL'], LAC: ['IOL', 'DL', 'EDGE', 'TE', 'WR'],
    LAR: ['QB', 'CB', 'OT', 'LB', 'WR'], MIA: ['QB', 'CB', 'IOL', 'S', 'OT'], MIN: ['S', 'CB', 'DL', 'IOL', 'RB'],
    NE: ['EDGE', 'WR', 'OT', 'LB', 'CB'], NO: ['QB', 'WR', 'DL', 'CB', 'OT'], NYG: ['CB', 'OT', 'LB', 'WR', 'S'],
    NYJ: ['QB', 'WR', 'CB', 'S', 'EDGE'], PHI: ['S', 'CB', 'EDGE', 'IOL', 'TE'], PIT: ['QB', 'WR', 'CB', 'OT', 'DL'],
    SF: ['EDGE', 'OT', 'CB', 'WR', 'IOL'], SEA: ['IOL', 'CB', 'LB', 'DL', 'TE'], TB: ['EDGE', 'LB', 'CB', 'S', 'OT'],
    TEN: ['WR', 'OT', 'EDGE', 'CB', 'IOL'], WSH: ['EDGE', 'CB', 'RB', 'WR', 'LB']
  };
  const PREMIUM = { QB: .2, EDGE: .15, OT: .15, CB: .1, WR: .1, DL: .08, IOL: 0, S: -.08, LB: -.1, TE: -.1, RB: -.15, K: -.6, P: -.6, ATH: -.2 };

  const topNeeds = t => `<span class="tneeds" title="Top 3 team needs (estimated)">Needs: ${(NEEDS[t] || []).slice(0, 3).join(' · ')}</span>`;
  /* ---------- trade value (Jimmy Johnson-style chart) ---------- */
  const JJ = [[1, 3000], [2, 2600], [3, 2200], [4, 1800], [5, 1700], [6, 1600], [7, 1500], [8, 1400], [9, 1350], [10, 1300], [12, 1200], [16, 1000],
    [20, 850], [24, 740], [28, 660], [32, 590], [33, 580], [40, 500], [48, 420], [56, 340], [64, 270], [65, 265], [80, 190], [96, 116], [100, 100],
    [112, 70], [128, 43], [144, 33], [160, 27], [176, 21], [192, 15], [208, 9], [224, 3], [260, 1]];
  function pv(no) {
    for (let i = 1; i < JJ.length; i++) if (no <= JJ[i][0]) { const [a, va] = JJ[i - 1], [b, vb] = JJ[i]; return va + (vb - va) * (no - a) / (b - a); }
    return 1;
  }
  const futVal = (r, yr) => pv(16 + (r - 1) * 32) * (yr === 2029 ? 0.65 : 0.8); // future picks valued as mid-round, discounted
  /* ---------- players: estimated trade value from position, depth role, age and experience ---------- */
  const POS_BASE = { QB: 1300, EDGE: 620, OT: 540, WR: 540, CB: 470, DL: 430, IOL: 310, TE: 290, LB: 260, S: 260, RB: 230, K: 30, P: 25 };
  function playerVal(x) {
    const base = POS_BASE[x.g] || 300;
    let v = x.mo ? base * 1.6 * Math.pow(Math.max(0, (x.mo - 60) / 35), 2.2) : base * ([1, 0.22, 0.07][x.k] ?? 0.05); // Madden 27 rating when available
    const a = x.age || 27;
    const curve = x.g === 'QB' ? (a <= 29 ? 1.05 : a <= 33 ? 0.9 : a <= 36 ? 0.7 : a <= 39 ? 0.5 : 0.3)
      : (a <= 24 ? 1.15 : a <= 27 ? 1 : a <= 29 ? 0.8 : a <= 31 ? 0.55 : a <= 33 ? 0.3 : 0.15);
    v *= curve;
    if (!x.mo && x.g === 'QB' && x.k === 0) { const rk = (((window.NFL_ROSTERS || {})[x.team] || {}).ranks || {}).pass; if (rk && rk[1]) v *= 1.3 - (rk[1] - 1) * 0.022; }
    if (x.k === 0 && x.exp != null && x.exp <= 1) v *= 0.85;
    if (x.inj && /injured|out/i.test(x.inj)) v *= 0.8;
    return Math.max(2, Math.round(v));
  }
  const PLAYERS = {}; // id -> {id,n,age,exp,inj,col,team,g,s,k}
  (function indexPlayers() {
    const R0 = window.NFL_ROSTERS || {};
    Object.entries(R0).forEach(([t, r]) => r.units.forEach(u => u.slots.forEach(sl => sl.pl.forEach((x, k) => {
      if (!x.id) return;
      const g = x.mp || sl.g; // Madden position first (slot groups are already relabeled by build_rosters)
      const cur = PLAYERS[x.id];
      if (!cur || k < cur.k) PLAYERS[x.id] = Object.assign({}, x, { team: t, g, s: sl.s, k });
    }))));
    Object.values(PLAYERS).forEach(x => (x.v = playerVal(x)));
  })();
  const ownerOfPlayer = id => (ds.pown && ds.pown[id]) || PLAYERS[id].team;
  const pickNoForValue = v => { for (let n = 1; n <= 224; n++) if (pv(n) <= v) return n; return 224; };

  /* ---------- present-day order from real results only ---------- */
  function presentOrder() {
    const S = computeStandings(g => (g.f ? { hs: g.hs, as: g.as } : null));
    const tb = tiebreaker(S);
    return { order: draftOrder(S, tb.confOrder, null).order, S };
  }
  const PRESENT = presentOrder();

  /* ---------- state ---------- */
  const fresh = () => ({ phase: 'setup', source: 'present', order: PRESENT.order.slice(), seasonOrder: null, seasonFinal: false,
    users: [], rounds: 1, speed: 'normal', trades: true, picks: [], made: {}, cur: 0, paused: false, fpos: 'ALL', q: '', side: 'log',
    fut: null, needs: null, tradeLog: [], offered: {}, resTeam: null, limit: 120 });
  let ds = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.order && s.order.length === 32 && s.dataVer === D.asOf) ds = Object.assign(fresh(), s); } catch (e) {}
  const save = () => { ds.dataVer = D.asOf; try { localStorage.setItem(KEY, JSON.stringify(ds)); } catch (e) {} };
  let timer = null, modal = null;

  const root = document.getElementById('view-draft');
  const isUser = t => ds.users.includes(t);
  const taken = () => new Set(Object.values(ds.made));
  const curPick = () => ds.picks[ds.cur];

  /* ---------- setup ---------- */
  function setupView() {
    const seasonOk = !!ds.seasonOrder;
    const preview = buildPicks(ds.order, 1);
    return `<div class="toolbar"><h1>Mock Draft Simulator<small>2027 NFL Draft · ${P.length} ranked prospects · pick your teams, rounds and rules, then start the draft.</small></h1></div>
    <div class="setup">
      <div class="panel">
        <div class="ph"><h2>Choose your team${ds.users.length === 1 ? '' : 's'} <span class="muted" style="font-size:14px">(${ds.users.length} selected)</span></h2>
          <span style="display:flex;gap:6px"><button class="btn sm" data-act="all">Select all 32</button><button class="btn sm" data-act="none">Clear</button></span></div>
        <div style="padding:12px"><div class="tgrid">${TEAMS.map(t => `<button class="tsel" data-act="user" data-t="${t}" aria-pressed="${isUser(t)}" title="${T[t].name}">${logo(t)}${t}</button>`).join('')}</div>
        <p class="note" style="padding:8px 0 0">Pick one team, several, or all 32 to make every selection yourself. Teams you don't pick are drafted by the computer.</p></div>
        <div class="ph" style="border-top:1px solid var(--line)"><h2>Draft order</h2><button class="btn sm" data-act="reset-order">Reset order</button></div>
        <div class="note">Drag rows or use the arrows to change the order. Each slot keeps its traded picks, so moving a team moves every pick it originally owned.</div>
        <ol class="olist" id="olist">${preview.map((p, i) => `<li draggable="true" data-i="${i}"><span class="grip" aria-hidden="true">⋮⋮</span><span class="pn">${i + 1}</span>${logo(p.owner, 'sm')}
          <span><b>${T[p.owner].name}</b>${p.owner !== p.orig ? ` <span class="via muted" style="font-size:12px">via ${p.orig}</span>` : ''}${topNeeds(p.owner)}</span>
          <span class="mv"><button data-act="up" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>▲</button><button data-act="down" data-i="${i}" aria-label="Move down" ${i < 31 ? '' : 'disabled'}>▼</button></span></li>`).join('')}</ol>
      </div>
      <div class="panel" style="position:sticky;top:calc(env(safe-area-inset-top,0px) + 76px)">
        <div class="setup-sec"><h3>Starting order</h3>
          <label class="radio"><input type="radio" name="src" id="src-present" value="present" ${ds.source === 'present' ? 'checked' : ''}><span><b>Current 2027 order</b><small>If the season ended today, from real results only.</small></span></label>
          ${window.NFL_PROJ ? `<label class="radio"><input type="radio" name="src" id="src-proj" value="proj" ${ds.source === 'proj' ? 'checked' : ''}><span><b>Projected final order</b><small>Where each pick is likely to land after the season: ${window.NFL_PROJ.sims.toLocaleString()} simulations of the remaining games, weighted to recent form.</small></span></label>` : ''}
          <label class="radio ${seasonOk ? '' : 'dis'}"><input type="radio" name="src" id="src-season" value="season" ${ds.source === 'season' ? 'checked' : ''} ${seasonOk ? '' : 'disabled'}><span><b>From my Season Simulator</b>
            <small>${seasonOk ? (ds.seasonFinal ? 'Final order from your simulated season.' : 'Projected order from your in-progress simulation.') : 'Use "Use this order in Mock Draft" in the Season Simulator to bring it here.'}</small></span></label>
          ${ds.source === 'custom' ? '<p class="note" style="padding:0">You have customised the order.</p>' : ''}</div>
        <div class="setup-sec"><h3>Rounds</h3><div class="seg" role="group" aria-label="Rounds">${[1, 2, 3, 4, 5, 6, 7].map(r => `<button data-act="rounds" data-r="${r}" aria-pressed="${ds.rounds === r}">${r}</button>`).join('')}</div>
          <p class="note" style="padding:6px 0 0">${ds.rounds * 32} picks${ds.rounds === 7 ? ' (full draft; compensatory picks not included)' : ''}.</p></div>
        <div class="setup-sec"><h3>Trades</h3><div class="seg" role="group" aria-label="Trades"><button data-act="trades" data-v="1" aria-pressed="${ds.trades}">On</button><button data-act="trades" data-v="0" aria-pressed="${!ds.trades}">Off</button></div>
          <p class="note" style="padding:6px 0 0">${ds.trades ? 'Teams can call you with offers, you can trade at any time, and CPU teams can trade with each other.' : 'No trades. Every team keeps its picks.'}</p></div>
        <div class="setup-sec"><h3>Pick speed</h3><div class="seg" role="group" aria-label="Speed">${[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']].map(([k, l]) => `<button data-act="speed" data-v="${k}" aria-pressed="${ds.speed === k}">${l}</button>`).join('')}</div></div>
        <div class="setup-sec start-row"><button class="btn primary" style="font-size:16px;padding:10px 22px" data-act="start" ${ds.users.length ? '' : 'disabled'}>Start Draft</button>
          <span class="muted" style="font-size:13px">${ds.users.length ? '' : 'Choose at least one team.'}</span></div>
      </div>
    </div>`;
  }

  /* ---------- draft engine ---------- */
  function startDraft() {
    ds.picks = buildPicks(ds.order, ds.rounds).map(p => Object.assign(p, { hist: [] }));
    ds.made = {}; ds.cur = 0; ds.phase = 'room'; ds.paused = false; ds.tradeLog = []; ds.offered = {}; ds.side = 'log'; ds.fpos = 'ALL'; ds.q = ''; ds.limit = 120;
    ds.needs = {}; TEAMS.forEach(t => (ds.needs[t] = ((ds.gm && ds.gm.needs && ds.gm.needs[t]) || NEEDS[t]).slice()));
    if (ds.gm && ds.gm.owners) ds.picks.forEach(p => { const o = ds.gm.owners[p.round + '-' + p.orig]; if (o && o !== p.owner) { p.hist.push(p.owner); p.owner = o; } });
    ds.later = buildPicks(ds.order, 7).slice(ds.rounds * 32).map(p => Object.assign(p, { hist: [] }));
    ds.fut = [];
    [[2028, TRADES_2028], [2029, TRADES_2029]].forEach(([yr, TR]) => [1, 2, 3, 4, 5, 6, 7].forEach(r => TEAMS.forEach(t =>
      ds.fut.push({ id: `F${yr}-${r}-${t}`, yr, round: r, orig: t, owner: (TR[r] && TR[r][t]) || t }))));
    ds.pown = {};
    ds.resTeam = null; curveCache = null; ds.undo = []; ds.myTeam = null;
    save(); render(); schedule();
  }
  function cpuChoose(team, pk) {
    const tk = taken(), needs = ds.needs[team] || [];
    const mine = Object.entries(ds.made).filter(([no]) => ds.picks[no - 1].owner === team).map(([, i]) => pos(i));
    let best = null, bs = Infinity, seen = 0;
    for (let i = 0; i < P.length && seen < 30; i++) {
      if (tk.has(i)) continue;
      seen++;
      const ps = pos(i), r = pk.round;
      let s = i;
      const ni = needs.indexOf(ps);
      if (ni >= 0) s -= (5 - ni) * (r === 1 ? 1.6 : r <= 3 ? 2.6 : 3.5);
      if (r <= 2) s -= (PREMIUM[ps] || 0) * 20;
      if (ps === 'QB' && ni < 0 && r <= 3) s += 30;
      if ((ps === 'K' || ps === 'P') && r < 6) s += 60;
      s += mine.filter(x => x === ps).length * 9;
      s += rnd() * (r === 1 ? 5 : 9);
      if (s < bs) { bs = s; best = i; }
    }
    return best;
  }
  function snapshot() {
    return JSON.stringify({ made: ds.made, cur: ds.cur, needs: ds.needs, owners: ds.picks.map(p => [p.owner, p.hist]), later: ds.later, fut: ds.fut, pown: ds.pown, tradeLog: ds.tradeLog, offered: ds.offered });
  }
  function undo() {
    if (!ds.undo || !ds.undo.length) return;
    clearTimeout(timer);
    const x = JSON.parse(ds.undo.pop());
    ds.made = x.made; ds.cur = x.cur; ds.needs = x.needs; ds.fut = x.fut; ds.later = x.later || []; ds.pown = x.pown || {}; ds.tradeLog = x.tradeLog; ds.offered = x.offered;
    x.owners.forEach(([o, h], k) => { ds.picks[k].owner = o; ds.picks[k].hist = h; });
    ds.offered['u' + curPick().no] = 1; // no surprise offer right after an undo
    ds.phase = 'room'; ds.paused = false; curveCache = null;
    if (modal) { modal = null; mroot.innerHTML = ''; }
    const pk = curPick();
    toast(`Undid pick #${pk.no}. ${T[pk.owner].nick} are back on the clock.`);
    save(); render(); schedule();
  }
  function makePick(idx) {
    const pk = curPick();
    if (!pk || idx == null) return;
    if (isUser(pk.owner)) { ds.undo = ds.undo || []; ds.undo.push(snapshot()); if (ds.undo.length > 25) ds.undo.shift(); }
    ds.made[pk.no] = idx;
    const ps = pos(idx), n = ds.needs[pk.owner];
    if (n && n.includes(ps)) n.splice(n.indexOf(ps), 1);
    ds.cur++;
    if (ds.cur >= ds.picks.length) { ds.phase = 'done'; ds.resTeam = ds.users[0] || null; clearTimeout(timer); }
    save(); render(); schedule();
  }
  const delay = () => ({ slow: 1800, normal: 750, fast: 180, instant: 0 }[ds.speed]);
  function schedule() {
    clearTimeout(timer);
    if (ds.phase !== 'room' || ds.paused || modal) return;
    const pk = curPick();
    if (!pk) return;
    if (isUser(pk.owner)) { maybeOffer(pk); return; }
    timer = setTimeout(() => {
      if (ds.phase !== 'room' || ds.paused || modal) return;
      const p = curPick();
      if (!p || isUser(p.owner)) return;
      if (ds.trades && maybeCpuTradeUp(p)) return;
      if (ds.trades && maybeOfferUserUp(p)) return;
      makePick(cpuChoose(p.owner, p));
    }, delay());
  }

  /* ---------- trades ---------- */
  const futLabel = (f, t) => `${f.yr} R${f.round}${f.orig !== t ? ' (' + f.orig + ')' : ''}`;
  const playerLabel = x => `${x.n} (${x.s}${x.age ? ', ' + x.age : ''})`;
  function assetsOf(t, picksOnly) {
    const out = [
      ...ds.picks.filter(p => p.owner === t && !(p.no in ds.made)).map(p => ({ id: 'P' + p.no, kind: 'now', label: `2027 R${p.round} #${p.no}`, v: pv(p.no), p })),
      ...(ds.later || []).filter(p => p.owner === t).map(p => ({ id: 'L' + p.no, kind: 'later', label: `2027 R${p.round} #${p.no}`, v: pv(p.no), p })),
      ...(ds.fut || []).filter(f => f.owner === t).map(f => ({ id: f.id, kind: 'fut', label: futLabel(f, t), v: futVal(f.round, f.yr), f }))];
    if (picksOnly || ds.gm) return out;
    Object.values(PLAYERS).forEach(x => { if (ownerOfPlayer(x.id) === t) out.push({ id: 'X' + x.id, kind: 'player', label: playerLabel(x), v: x.v, x }); });
    return out;
  }
  function assetById(id) {
    if (id[0] === 'P') { const p = ds.picks[+id.slice(1) - 1]; return { id, kind: 'now', p, v: pv(p.no), label: `2027 R${p.round} #${p.no}` }; }
    if (id[0] === 'L') { const p = ds.later.find(x => x.no === +id.slice(1)); return { id, kind: 'later', p, v: pv(p.no), label: `2027 R${p.round} #${p.no}` }; }
    if (id[0] === 'X') { const x = PLAYERS[id.slice(1)]; return { id, kind: 'player', x, v: x.v, label: playerLabel(x) }; }
    const f = ds.fut.find(x => x.id === id); return { id, kind: 'fut', f, v: futVal(f.round, f.yr), label: futLabel(f, f.owner) };
  }
  const sumV = ids => ids.reduce((a, id) => a + assetById(id).v, 0);
  function execTrade(a, b, giveA, giveB, note) {
    const move = (id, to, from) => {
      const x = assetById(id);
      if (x.p) { x.p.hist.push(x.p.owner); x.p.owner = to; }
      else if (x.f) x.f.owner = to;
      else if (x.x) {
        ds.pown[x.x.id] = to;
        if (x.x.k === 0 && ds.needs) { // losing a starter opens a need; adding one can fill it
          const g = x.x.g, nf = ds.needs[from], nt = ds.needs[to];
          if (nf && !nf.includes(g)) nf.unshift(g);
          if (nt && nt.includes(g)) nt.splice(nt.indexOf(g), 1);
        }
      }
    };
    const va = sumV(giveA), vb = sumV(giveB);
    const ga = giveA.map(id => assetById(id).label), gb = giveB.map(id => assetById(id).label);
    const prevP = {};
    [...giveA, ...giveB].forEach(id => { if (id[0] === 'X') prevP[id] = (ds.pown || {})[id.slice(1)] || null; });
    const needsBefore = ds.needs ? { [a]: (ds.needs[a] || []).slice(), [b]: (ds.needs[b] || []).slice() } : null;
    [...giveA, ...giveB].forEach(id => { if (id[0] === 'P') { ds.offered['u' + id.slice(1)] = 1; ds.offered['d' + id.slice(1)] = 1; ds.offered['c' + id.slice(1)] = 1; } });
    giveA.forEach(id => move(id, b, a));
    giveB.forEach(id => move(id, a, b));
    ds.tradeLog.push({ a, b, ga, gb, va, vb, at: ds.cur + 1, note: note || '', ia: giveA.slice(), ib: giveB.slice(), prevP, needsBefore, cur: ds.cur });
    save();
  }
  /* ---------- undo a trade ---------- */
  const ownerOfAsset = id => { const x = assetById(id); return x.p ? x.p.owner : x.f ? x.f.owner : ownerOfPlayer(x.x.id); };
  const isUserTrade = x => x.note !== 'cpu' && (isUser(x.a) || isUser(x.b));
  function tradeUndoBlock(x) {
    if (!x.ia) return 'This trade was made before undo was available.';
    if (ds.phase !== 'room') return 'The draft is over.';
    const used = [...x.ia, ...x.ib].find(id => (id[0] === 'P' && id.slice(1) in ds.made));
    if (used) return `${assetById(used).label} has already been used.`;
    const moved = x.ia.find(id => ownerOfAsset(id) !== x.b) || x.ib.find(id => ownerOfAsset(id) !== x.a);
    if (moved) return `${assetById(moved).label} has been traded again since.`;
    return '';
  }
  const lastUndoableTrade = () => { for (let k = ds.tradeLog.length - 1; k >= 0; k--) { const x = ds.tradeLog[k]; if (isUserTrade(x) && !tradeUndoBlock(x)) return k; } return -1; };
  function undoTrade(k) {
    const x = ds.tradeLog[k];
    if (!x || tradeUndoBlock(x)) return;
    clearTimeout(timer);
    const back = (id, to) => {
      const as = assetById(id);
      if (as.p) { as.p.owner = to; if (as.p.hist.length && as.p.hist[as.p.hist.length - 1] === to) as.p.hist.pop(); }
      else if (as.f) as.f.owner = to;
      else { const prev = x.prevP[id]; if (prev) ds.pown[as.x.id] = prev; else delete ds.pown[as.x.id]; }
    };
    x.ia.forEach(id => back(id, x.a));
    x.ib.forEach(id => back(id, x.b));
    if (x.needsBefore && ds.needs) [x.a, x.b].forEach(t => {
      const n = x.needsBefore[t].slice();
      ds.picks.slice(x.cur).forEach(p => { if (p.owner === t && p.no in ds.made) { const ps = pos(ds.made[p.no]); if (n.includes(ps)) n.splice(n.indexOf(ps), 1); } });
      ds.needs[t] = n;
    });
    ds.tradeLog.splice(k, 1);
    curveCache = null;
    toast(`Trade undone: ${x.a} ⇄ ${x.b}`);
    save(); render(); schedule();
  }
  /* AI evaluation: receiving side's value must cover what it gives up (+ small premium if it is on the clock). */
  function cpuAccepts(cpu, give, get) {
    const g = sumV(give), r = sumV(get);
    const onClock = curPick() && curPick().owner === cpu && give.includes('P' + curPick().no);
    const need = onClock ? 1.05 : 1.0;
    return { ok: r >= g * need, ratio: g ? r / g : 9, gap: Math.max(0, g * need - r) };
  }
  /* ---------- trade finder ---------- */
  /* packages of 1-3 assets from `team` with value in [lo, hi], closest to `target` first */
  /* Packages of up to `maxN` assets from `team` worth between lo and hi, best (closest to target, fewest pieces) first.
     Depth-first search over assets sorted by value, pruned when the rest can't reach `lo`. */
  function combos(team, exclude, lo, hi, target, opts = {}) {
    const maxN = opts.maxN || 6;
    let as = assetsOf(team, !opts.players).filter(a => !exclude.includes(a.id));
    if (opts.players) as = as.filter(a => a.kind !== 'player' || a.x.g !== 'QB' || a.x.k > 0); // never throws in the starting QB
    as.sort((x, y) => y.v - x.v);
    const n = as.length, suf = new Array(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) suf[i] = suf[i + 1] + as[i].v;
    const found = []; let nodes = 0;
    const score = (v, c) => Math.abs(v - target) + c * 12;
    (function dfs(i, chosen, sum) {
      if (++nodes > 120000) return;
      if (sum >= lo && sum <= hi && chosen.length) {
        found.push({ ids: chosen.map(k => as[k].id), v: sum, sc: score(sum, chosen.length) });
        if (sum >= target) return; // adding more only moves further from target
      }
      if (chosen.length >= maxN || i >= n || sum + suf[i] < lo) return;
      for (let k = i; k < n; k++) {
        if (sum + as[k].v > hi) continue;
        if (sum + suf[k] < lo) break;
        chosen.push(k); dfs(k + 1, chosen, sum + as[k].v); chosen.pop();
      }
    })(0, [], 0);
    found.sort((x, y) => x.sc - y.sc);
    // keep distinct packages (drop ones that share their biggest piece with a better option, so the list shows real alternatives)
    const out = [], lead = new Set();
    for (const f of found) { if (lead.has(f.ids[0]) && out.length >= 2) continue; lead.add(f.ids[0]); out.push(f); if (out.length >= 8) break; }
    return out;
  }
  const totalPicks = t => assetsOf(t, true).reduce((a, x) => a + x.v, 0);
  const premiumFor = (cpu, ids) => (curPick() && curPick().owner === cpu && ids.includes('P' + curPick().no) ? 1.05 : 1.0);
  /* What they give for a package of yours: best fair package from each computer team */
  function offersFor(mine, give, onlyTeam) {
    const G = sumV(give), res = [];
    const teams = onlyTeam ? [onlyTeam] : TEAMS.filter(t => t !== mine);
    for (const t of teams) {
      const c = combos(t, [], G * 0.8, G, G, { maxN: 5 }).filter(x => G >= x.v * (isUser(t) ? 1 : premiumFor(t, x.ids)) && (give.length > 1 || x.ids.length > 1));
      if (c[0]) res.push({ part: t, give: give.slice(), get: c[0].ids, gv: G, rv: c[0].v });
    }
    return res.sort((a, b) => b.rv - a.rv).slice(0, 6);
  }
  /* What you'd give for their package: cheapest fair packages of yours */
  function costFor(mine, part, get, extraGive = []) {
    const W = sumV(get) * (isUser(part) ? 1 : premiumFor(part, get)), have = sumV(extraGive);
    const need = Math.max(0, W - have);
    if (need === 0) return [{ part, give: extraGive.slice(), get: get.slice(), gv: have, rv: sumV(get) }];
    const mk = (x, why) => ({ part, give: [...extraGive, ...x.ids], get: get.slice(), gv: have + x.v, rv: sumV(get), why });
    let res = combos(mine, extraGive, need, need * 1.2 + 60, need).slice(0, 5).map(x => mk(x));
    if (!res.length) res = combos(mine, extraGive, need, need * 1.25 + 80, need, { players: true }).slice(0, 4).map(x => mk(x, 'Picks + players'));
    return res;
  }
  /* Why nothing was found, in numbers */
  function shortfall(m) {
    if (!m.get.length) return '';
    const W = sumV(m.get) * (isUser(m.part) ? 1 : premiumFor(m.part, m.get));
    const picks = totalPicks(m.mine), all = assetsOf(m.mine).reduce((a, x) => a + x.v, 0);
    return ` Getting this takes about ${Math.round(W)} points. All of the ${T[m.mine].nick}' picks together are worth ${Math.round(picks)}${all > picks ? `, or ${Math.round(all)} with players` : ''}.`;
  }
  function findTrades(m) {
    const pk = curPick();
    if (!m.give.length && !m.get.length) {
      const list = [];
      if (pk && pk.owner !== m.mine) costFor(m.mine, pk.owner, ['P' + pk.no]).slice(0, 3).forEach(x => list.push(Object.assign(x, { why: `Trade up to #${pk.no}` })));
      const mineNext = ds.picks.slice(ds.cur).find(p => p.owner === m.mine);
      if (mineNext) offersFor(m.mine, ['P' + mineNext.no]).slice(0, 4).forEach(x => list.push(Object.assign(x, { why: `Trade down from #${mineNext.no}` })));
      return { title: 'Ideas: trade up to the pick on the clock, or trade down from your next pick', list };
    }
    if (m.give.length && !m.get.length) return { title: 'Teams that would take this package, and what they would give back', list: offersFor(m.mine, m.give) };
    if (m.get.length && !m.give.length) {
      const list = costFor(m.mine, m.part, m.get).slice(0, 3);
      list.push(...similarAround(m, sumV(m.get)));
      return { title: `What it costs from the ${T[m.part].nick}, plus picks of similar value from other teams`, list };
    }
    // both sides chosen: balance it
    const W = sumV(m.get) * (isUser(m.part) ? 1 : premiumFor(m.part, m.get)), G = sumV(m.give);
    const league = offersFor(m.mine, m.give).filter(x => x.part !== m.part).slice(0, 4).map(x => Object.assign(x, { why: 'Same package elsewhere' }));
    if (G < W) return { title: `Add one of these to make it work with the ${T[m.part].nick}, or send the same package to another team`, list: [...costFor(m.mine, m.part, m.get, m.give).slice(0, 3), ...league] };
    const room = G - W;
    const back = combos(m.part, m.get, 1, room / (isUser(m.part) ? 1 : 1), room).slice(0, 4)
      .map(x => ({ part: m.part, give: m.give.slice(), get: [...m.get, ...x.ids], gv: G, rv: sumV(m.get) + x.v }));
    return { title: back.length ? `You're overpaying by about ${Math.round(room)} points. Ask for one of these back, or see what other teams would give` : 'This trade is already about even. Here is what other teams would give for the same package', list: [...back.slice(0, 3), ...league] };
  }
  /* For each other computer team: its pick closest in value to `W`, and the cheapest fair price for it */
  function similarAround(m, W) {
    const out = [];
    TEAMS.filter(t => t !== m.mine && t !== m.part).forEach(t => {
      const best = assetsOf(t, true).filter(a => a.v >= W * 0.85 && a.v <= W * 1.15).sort((a, b) => Math.abs(a.v - W) - Math.abs(b.v - W))[0];
      if (!best) return;
      const c = costFor(m.mine, t, [best.id])[0];
      if (c) out.push(Object.assign(c, { why: 'Similar pick', d: Math.abs(best.v - W) }));
    });
    return out.sort((a, b) => a.d - b.d).slice(0, 4);
  }
  function suggHtml(m) {
    if (!m.sugg) return '';
    const sg = m.sugg;
    const lbl = ids => ids.map(id => assetById(id).label).join(', ');
    return `<div class="sugg"><span class="eyebrow">${esc(sg.title)}</span>
      ${sg.list.length ? sg.list.map((x, k) => {
        const diff = x.rv - x.gv, even = Math.abs(diff) <= Math.max(25, x.gv * 0.05);
        return `<div class="sg-row">${logo(x.part, 'sm')}<div class="sg-txt">${x.why ? `<b>${esc(x.why)}</b> · ` : ''}<b>${T[x.part].nick}</b>
          <div><span class="muted">You give</span> ${esc(lbl(x.give))}</div><div><span class="muted">You get</span> ${esc(lbl(x.get))}</div></div>
          <span class="sg-val num">${Math.round(x.gv)} → ${Math.round(x.rv)}<small style="color:${even ? 'var(--win)' : diff > 0 ? 'var(--win)' : 'var(--tie)'}">${even ? 'Even' : diff > 0 ? `+${Math.round(diff)} for you` : `${Math.round(diff)} for you`}</small></span>
          <button class="btn sm" data-act="tuse" data-k="${k}">Load</button></div>`;
      }).join('') : `<p class="muted" style="margin:4px 0 0">No fair trade found.${esc(shortfall(m))} Try asking for less or adding a player.</p>`}</div>`;
  }
  /* Fill a package from `from` that adds about `gap` points, smallest assets first that fit. */
  function filler(from, exclude, gap) {
    if (gap <= 0) return [];
    const c = combos(from, exclude, gap, gap * 1.3 + 60, gap)[0] || combos(from, exclude, gap, Infinity, gap)[0];
    return c ? c.ids : null;
  }
  function maybeOffer(pk) {
    if (!ds.trades || ds.offered['u' + pk.no] || modal) return;
    ds.offered['u' + pk.no] = 1;
    const chance = pk.round === 1 ? 0.45 : pk.round <= 3 ? 0.3 : 0.15;
    if (rnd() > chance) return;
    const later = ds.picks.slice(ds.cur + 3, ds.cur + 24).filter(p => !isUser(p.owner));
    if (!later.length) return;
    const lp = later[Math.floor(rnd() * later.length)];
    const cpu = lp.owner, myV = pv(pk.no);
    const gap = myV * (1.02 + rnd() * 0.1) - pv(lp.no);
    const extra = filler(cpu, ['P' + lp.no], gap);
    if (!extra) return;
    openOffer({ from: cpu, to: pk.owner, theyGive: ['P' + lp.no, ...extra], theyGet: ['P' + pk.no],
      msg: `The ${T[cpu].name} want to move up to pick #${pk.no}.` });
  }
  function maybeOfferUserUp(p) {
    if (ds.offered['d' + p.no]) return false;
    ds.offered['d' + p.no] = 1;
    const userNext = ds.picks.slice(ds.cur + 1, ds.cur + 12).find(x => isUser(x.owner));
    if (!userNext || rnd() > (p.round <= 2 ? 0.12 : 0.07)) return false;
    const gap = pv(p.no) * (1.04 + rnd() * 0.08) - pv(userNext.no);
    const extra = filler(userNext.owner, ['P' + userNext.no], gap);
    if (!extra) return false;
    openOffer({ from: p.owner, to: userNext.owner, theyGive: ['P' + p.no], theyGet: ['P' + userNext.no, ...extra],
      msg: `The ${T[p.owner].name} are on the clock and willing to trade down with you.` });
    return true;
  }
  function maybeCpuTradeUp(p) {
    if (ds.offered['c' + p.no] || p.round > 3) return false;
    ds.offered['c' + p.no] = 1;
    if (rnd() > (p.round === 1 ? 0.08 : 0.05)) return false;
    const later = ds.picks.slice(ds.cur + 3, ds.cur + 16).filter(x => !isUser(x.owner) && x.owner !== p.owner);
    if (!later.length) return false;
    const lp = later[Math.floor(rnd() * later.length)];
    const extra = filler(lp.owner, ['P' + lp.no], pv(p.no) * 1.06 - pv(lp.no));
    if (!extra) return false;
    execTrade(lp.owner, p.owner, ['P' + lp.no, ...extra], ['P' + p.no], 'cpu');
    toast(`Trade: ${T[lp.owner].nick} move up to #${p.no} with the ${T[p.owner].nick}`);
    render(); schedule();
    return true;
  }

  /* ---------- modals ---------- */
  const mroot = document.createElement('div');
  document.body.appendChild(mroot);
  function closeModal() { modal = null; mroot.innerHTML = ''; render(); schedule(); }
  function openOffer(o) { modal = { kind: 'offer', o }; clearTimeout(timer); drawModal(); }
  function openTrade(partner, my) {
    const pk = curPick();
    const mine = my || (pk && isUser(pk.owner) ? pk.owner : ds.users.find(u => assetsOf(u).length) || ds.users[0]);
    let part = partner || (pk && !isUser(pk.owner) ? pk.owner : TEAMS.find(t => t !== mine && !isUser(t)) || TEAMS.find(t => t !== mine));
    modal = { kind: 'trade', mine, part, give: [], get: [], msg: '' };
    clearTimeout(timer); drawModal();
  }
  function openProfile(i) { const prev = modal; modal = { kind: 'profile', i, prev }; clearTimeout(timer); drawModal(); }

  function valueBar(give, get) {
    const g = sumV(give), r = sumV(get), mx = Math.max(g, r, 1);
    return `<div style="display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;align-items:center;font-size:13px">
      <span>You give</span><span style="height:10px;background:var(--panel2);border-radius:5px;overflow:hidden"><span style="display:block;height:100%;width:${(g / mx) * 100}%;background:var(--accent)"></span></span><b class="num">${Math.round(g)}</b>
      <span>You get</span><span style="height:10px;background:var(--panel2);border-radius:5px;overflow:hidden"><span style="display:block;height:100%;width:${(r / mx) * 100}%;background:var(--win)"></span></span><b class="num">${Math.round(r)}</b></div>`;
  }
  function verdict(m) {
    if (!m.give.length && !m.get.length) return '<p class="muted" style="margin:0">Select picks on both sides to build a trade.</p>';
    if (isUser(m.part)) return '<p style="margin:0"><b>You control both teams</b>, so this trade will go through.</p>';
    const ev = cpuAccepts(m.part, m.get, m.give);
    const g = sumV(m.give), r = sumV(m.get);
    if (ev.ok) {
      const over = g - r;
      return `<p style="margin:0;color:var(--win)"><b>${T[m.part].nick} would accept.</b> ${over > r * 0.15 && r ? `You're overpaying by about ${Math.round(over)} points (≈ pick #${pickNoForValue(over)}). Try removing a pick.` : 'The value is close to even.'}</p>`;
    }
    return `<p style="margin:0;color:var(--accent)"><b>${T[m.part].nick} would decline.</b> They want about ${Math.round(ev.gap)} more points, roughly the value of pick #${pickNoForValue(ev.gap)}.${!m.give.length ? '' : ' Use “Make it fair” to add the cheapest pick that covers it.'}</p>`;
  }
  function assetList(team, sel, side) {
    const as = assetsOf(team);
    if (!as.length) return '<p class="muted">Nothing left to trade.</p>';
    const row = a => `<label class="trow">
      <input type="checkbox" data-act="tsel" data-side="${side}" data-id="${a.id}" ${sel.includes(a.id) ? 'checked' : ''} style="accent-color:var(--accent)">
      <span style="flex:1;min-width:0">${esc(a.label)}${a.p && a.p.no === (curPick() || {}).no && a.kind === 'now' ? ' <span class="tag user">On the clock</span>' : ''}${a.kind === 'player' && a.x.team !== team ? ` <span class="tag sim">via ${a.x.team}</span>` : ''}${a.kind === 'player' && a.x.inj ? ` <span class="inj" title="${esc(a.x.inj)}">${esc(a.x.inj[0])}</span>` : ''}</span><span class="muted num">${Math.round(a.v)} pts</span></label>`;
    const groups = [['now', 'Picks in this draft'], ['later', '2027 picks, later rounds'], ['fut', 'Future picks'], ['player', 'Players']];
    const open = modal && modal.open || {};
    return groups.map(([k, l]) => {
      let items = as.filter(a => a.kind === k);
      if (!items.length) return '';
      if (k === 'player') items.sort((x, y) => y.v - x.v);
      const key = side + k, lim = k === 'player' ? 10 : k === 'fut' ? 6 : 99;
      const chosen = items.filter(a => sel.includes(a.id));
      const shown = open[key] ? items : [...new Set([...items.slice(0, lim), ...chosen])];
      return `<div class="tgroup"><span class="eyebrow">${l} (${items.length})</span>${shown.map(row).join('')}
        ${items.length > shown.length || open[key] ? `<button class="clr" data-act="tmore" data-k="${key}">${open[key] ? 'Show fewer' : `Show all ${items.length}`}</button>` : ''}</div>`;
    }).join('');
  }
  function profileHtml(i) {
    const p = P[i], pr = PRO[i] || {}, ps = pos(i);
    const pk = curPick();
    const canDraft = ds.phase === 'room' && pk && isUser(pk.owner) && !taken().has(i);
    const ht = pr.ht || (p.h ? `${Math.floor(p.h / 12)}' ${p.h % 12}"` : '—'), wt = pr.wt || (p.w ? p.w + ' lbs' : '—');
    const facts = [['Position', ps], ['School', p.s], ['Height', ht], ['Weight', wt], ['Class', pr.cls], ['Draft status', p.dc ? 'Declared for the 2027 draft' : 'Not yet announced'], ['Hometown', pr.home], ['Jersey', pr.no]].filter(x => x[1]);
    // notable bullets derived from stats
    const notes = [];
    (pr.st || []).forEach(c => {
      const L = c.l, t = c.t || [];
      const ix = k => L.indexOf(k);
      const num = s => parseFloat(String(s).replace(/,/g, '')) || 0;
      if (c.n === 'Passing' && t.length) notes.push(`${t[ix('YDS')]} career passing yards with ${t[ix('TD')]} TD and ${t[ix('INT')]} INT (${t[ix('CMP%')]}% completions).`);
      if (c.n === 'Rushing' && t.length && num(t[ix('YDS')]) > 300) notes.push(`${t[ix('YDS')]} career rushing yards, ${t[ix('AVG')]} per carry, ${t[ix('TD')]} TD.`);
      if (c.n === 'Receiving' && t.length && num(t[ix('YDS')]) > 200) notes.push(`${t[ix('REC')]} catches for ${t[ix('YDS')]} yards and ${t[ix('TD')]} TD in his career.`);
      if (c.n === 'Defensive' && t.length) {
        const bits = [];
        if (num(t[ix('TOT')])) bits.push(`${t[ix('TOT')]} tackles`);
        if (num(t[ix('SACK')])) bits.push(`${t[ix('SACK')]} sacks`);
        if (num(t[ix('INT')])) bits.push(`${t[ix('INT')]} INT`);
        if (num(t[ix('PD')])) bits.push(`${t[ix('PD')]} passes defended`);
        if (num(t[ix('FF')])) bits.push(`${t[ix('FF')]} forced fumbles`);
        if (bits.length) notes.push(`Career: ${bits.join(', ')}.`);
      }
      // best season
      if (c.r && c.r.length > 1) {
        const k = { Passing: 'YDS', Rushing: 'YDS', Receiving: 'YDS', Defensive: c.l.includes('SACK') && ['EDGE', 'DL'].includes(ps) ? 'SACK' : 'TOT' }[c.n];
        if (k) { const j = c.l.indexOf(k) + 2; const b = c.r.slice().sort((x, y) => num(y[j]) - num(x[j]))[0]; if (num(b[j])) notes.push(`Best ${c.n.toLowerCase()} season: ${b[j]} ${k === 'SACK' ? 'sacks' : k === 'TOT' ? 'tackles' : 'yards'} in ${b[0]}.`); }
      }
    });
    if (pr.path && pr.path.length > 1) notes.push(`College path: ${pr.path.map(x => `${x[1]} (${x[0]})`).join(' → ')}.`);
    if (p.g) notes.push(`Model score ${p.g.toFixed(1)} out of 100 (median prospect is about 70).`);
    // best recent game
    let gl = '';
    if (pr.gl && pr.gl.g && pr.gl.g.length) {
      const L = pr.gl.l, yi = L.indexOf('YDS'), ti = L.indexOf('TOT'), si = L.indexOf('SACK');
      const key = yi >= 0 ? yi : si >= 0 && ['EDGE', 'DL'].includes(ps) ? si : ti;
      const score = x => parseFloat(String(x.x[key] || 0).replace(/,/g, '')) || 0;
      const best = key >= 0 ? pr.gl.g.slice().sort((a, b) => score(b) - score(a))[0] : null;
      gl = `<h4>Recent games <span class="muted" style="font-weight:500">(${esc(pr.gl.n)})</span></h4><div class="board-wrap"><table class="st"><thead><tr><th>Date</th><th>Opp</th><th>Result</th>${L.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
        ${pr.gl.g.map(x => `<tr ${x === best && score(x) ? 'style="background:var(--gold-soft)"' : ''}><td>${esc(x.d.slice(5))}</td><td>${esc(x.v)} ${esc(x.o)}</td><td>${esc(x.r)} ${esc(x.s)}</td>${x.x.map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${best && score(best) ? `<p class="note" style="padding:4px 0 0">Highlighted: his biggest game of the recent stretch, ${esc(best.x[key])} ${esc(L[key])} ${esc(best.v)} ${esc(best.o)}.</p>` : ''}`;
    }
    const stats = (pr.st || []).map(c => `<h4>${esc(c.n)}</h4><div class="board-wrap"><table class="st"><thead><tr><th>Year</th><th>Team</th>${c.l.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
      ${c.r.map(r => `<tr>${r.map((v, j) => `<td class="${j > 1 ? 'num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}
      ${c.t ? `<tr><td><b>Career</b></td><td></td>${c.t.map(v => `<td class="num"><b>${esc(v)}</b></td>`).join('')}</tr>` : ''}</tbody></table></div>`).join('');
    const news = (pr.news || []).map(n => `<li><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.h)}</a> <span class="muted">${esc(n.d)}</span></li>`).join('');
    const col = POS_COLORS[ps] || '#666';
    return `<div class="ph" style="align-items:flex-start;gap:12px">
        <div style="display:flex;gap:12px;align-items:center;min-width:0">
          <div style="font-family:var(--f-display);font-weight:800;font-size:34px;color:var(--muted);line-height:1">#${i + 1}</div>
          <div style="min-width:0"><div style="font-family:var(--f-display);font-weight:800;font-size:26px;line-height:1.05;text-transform:uppercase">${esc(p.n)}</div>
          <div class="muted"><span class="pos" style="color:${col}">${ps}</span> ${esc(p.s)} · ${ht}, ${wt}</div></div></div>
        <button class="btn sm ghost" data-act="close" aria-label="Close">✕</button></div>
      <div class="mbody">
        <div class="facts">${facts.map(([k, v]) => `<div><span class="eyebrow">${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
        ${pr.an ? `<h4>Scouting report</h4><p style="margin:0">${esc(pr.an)}</p>` : ''}
        ${notes.length ? `<h4>Notable</h4><ul class="blist">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        ${stats ? `<h4 class="sec">College stats</h4>${stats}` : ['OT', 'IOL'].includes(ps) ? '<p class="note" style="padding:0">Offensive linemen don\'t record box-score stats; evaluate him on size, ranking and the film notes in the news below.</p>' : ''}
        ${gl}
        ${news ? `<h4>In the news</h4><ul class="blist">${news}</ul>` : ''}
        ${pr.url ? `<p class="note" style="padding:8px 0 0"><a href="${esc(pr.url)}" target="_blank" rel="noopener">Full ESPN player page ↗</a></p>` : ''}
      </div>
      <div class="ph" style="border-top:1px solid var(--line);border-bottom:0;justify-content:flex-end">
        ${taken().has(i) ? '<span class="muted">Already drafted</span>' : ''}
        <button class="btn" data-act="close">Close</button>
        ${canDraft ? `<button class="btn primary" data-act="draft" data-i="${i}">Draft for ${T[pk.owner].nick}</button>` : ''}</div>`;
  }
  function drawModal() {
    if (!modal) { mroot.innerHTML = ''; return; }
    let body = '';
    if (modal.kind === 'profile') body = profileHtml(modal.i);
    if (modal.kind === 'offer') {
      const o = modal.o;
      body = `<div class="ph"><h2>Trade offer</h2></div><div class="mbody">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">${logo(o.from, 'lg')}<p style="margin:0"><b>${esc(o.msg)}</b></p></div>
        <div class="tcols"><div><span class="eyebrow">You receive</span><ul class="blist">${o.theyGive.map(id => `<li>${assetById(id).label} <span class="muted">${Math.round(assetById(id).v)} pts</span></li>`).join('')}</ul></div>
        <div><span class="eyebrow">You send</span><ul class="blist">${o.theyGet.map(id => `<li>${assetById(id).label} <span class="muted">${Math.round(assetById(id).v)} pts</span></li>`).join('')}</ul></div></div>
        ${valueBar(o.theyGet, o.theyGive)}
        <p class="note" style="padding:8px 0 0">${sumV(o.theyGive) >= sumV(o.theyGet) ? 'By the trade value chart you come out ahead on this deal.' : 'By the trade value chart you give up slightly more than you get.'}</p></div>
        <div class="ph" style="border-top:1px solid var(--line);border-bottom:0;justify-content:flex-end">
        <button class="btn" data-act="decline">Decline</button><button class="btn" data-act="counter">Counter…</button><button class="btn primary" data-act="accept">Accept trade</button></div>`;
    }
    if (modal.kind === 'trade') {
      const m = modal;
      const partners = TEAMS.filter(t => t !== m.mine);
      body = `<div class="ph"><h2>Trade builder</h2><button class="btn sm ghost" data-act="close" aria-label="Close">✕</button></div><div class="mbody">
        <div class="tcols">
          <div><label class="eyebrow" for="t-mine">Your team</label><select id="t-mine" class="search" data-act="tmine" style="width:100%;margin:4px 0 8px">${ds.users.map(t => `<option value="${t}" ${t === m.mine ? 'selected' : ''}>${T[t].name}</option>`).join('')}</select>
            <span class="eyebrow">You give</span>${assetList(m.mine, m.give, 'give')}</div>
          <div><label class="eyebrow" for="t-part">Trade partner</label><select id="t-part" class="search" data-act="tpart" style="width:100%;margin:4px 0 8px">${partners.map(t => `<option value="${t}" ${t === m.part ? 'selected' : ''}>${T[t].name}${isUser(t) ? ' (yours)' : ''}</option>`).join('')}</select>
            <span class="eyebrow">You get</span>${assetList(m.part, m.get, 'get')}</div>
        </div>
        <div style="margin-top:12px">${valueBar(m.give, m.get)}</div>
        <div style="margin-top:10px">${verdict(m)}</div>
        ${m.msg ? `<p style="margin:8px 0 0"><b>${esc(m.msg)}</b></p>` : ''}
        ${suggHtml(m)}
        <p class="note" style="padding:8px 0 0">Pick what you want to trade away, what you want to get, or both, then use <b>Find trades</b>. With nothing selected it suggests trading up to the pick on the clock or down from your next pick. Values use a Jimmy Johnson-style pick value chart. Future picks count as mid-round picks, discounted 20% for 2028 and 35% for 2029. Player values are estimates from position, depth chart role, age, experience and injury status. Trading away a starter opens a need at that spot. Computer teams accept only when what they receive covers what they give up, and they ask a little extra when they're on the clock.</p></div>
        <div class="ph" style="border-top:1px solid var(--line);border-bottom:0;justify-content:flex-end;flex-wrap:wrap">
          <button class="btn primary" data-act="tfind" style="margin-right:auto">Find trades</button>
          <button class="btn" data-act="tfair" ${m.get.length ? '' : 'disabled'}>Make it fair</button>
          <button class="btn" data-act="close">Cancel</button>
          <button class="btn primary" data-act="tpropose" ${m.give.length && m.get.length ? '' : 'disabled'}>Propose trade</button></div>`;
    }
    mroot.innerHTML = `<div class="overlay" data-act="bg"><div class="modal panel ${modal.kind === 'profile' ? 'wide' : ''}" role="dialog" aria-modal="true">${body}</div></div>`;
  }
  mroot.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'bg' && e.target === b) { if (modal.kind !== 'offer') closeModal(); return; }
    if (a === 'close') { if (modal.kind === 'profile' && modal.prev) { modal = modal.prev; drawModal(); } else closeModal(); return; }
    if (a === 'draft') { const i = +b.dataset.i; modal = null; mroot.innerHTML = ''; makePick(i); return; }
    if (a === 'accept') { const o = modal.o; execTrade(o.from, o.to, o.theyGive, o.theyGet); toast(`Trade accepted with the ${T[o.from].nick}`); closeModal(); return; }
    if (a === 'decline') { closeModal(); return; }
    if (a === 'counter') { const o = modal.o; modal = null; openTrade(o.from, o.to); modal.give = o.theyGet.slice(); modal.get = o.theyGive.slice(); drawModal(); return; }
    if (a === 'tmore') { modal.open = modal.open || {}; modal.open[b.dataset.k] = !modal.open[b.dataset.k]; drawModal(); return; }
    if (a === 'tfind') { modal.sugg = findTrades(modal); modal.msg = ''; drawModal(); return; }
    if (a === 'tuse') { const x = modal.sugg.list[+b.dataset.k]; modal.part = x.part; modal.give = x.give.slice(); modal.get = x.get.slice(); modal.sugg = null; modal.msg = 'Loaded. Review it and press Propose trade.'; drawModal(); return; }
    if (a === 'tfair') {
      const m = modal;
      if (isUser(m.part)) return;
      const ev = cpuAccepts(m.part, m.get, m.give);
      if (!ev.ok) {
        const add = filler(m.mine, m.give, ev.gap);
        m.msg = add ? '' : `You don't have enough picks left to balance this. Ask for less.`;
        if (add) m.give.push(...add);
      } else {
        const over = sumV(m.give) - sumV(m.get) * 1;
        const extra = over > 0 ? filler(m.part, m.get, 0) : null;
        // ask for something back if you're overpaying a lot
        if (over > 60) {
          const back = assetsOf(m.part).filter(x => !m.get.includes(x.id) && x.v <= over * 0.9).sort((x, y) => y.v - x.v)[0];
          if (back) { m.get.push(back.id); m.msg = `Added ${back.label} coming back to you so you don't overpay.`; }
        } else m.msg = 'This trade is already fair.';
        void extra;
      }
      drawModal(); return;
    }
    if (a === 'tpropose') {
      const m = modal;
      const ok = isUser(m.part) || cpuAccepts(m.part, m.get, m.give).ok;
      if (!ok) { m.msg = `The ${T[m.part].nick} turned it down.`; drawModal(); return; }
      execTrade(m.mine, m.part, m.give, m.get);
      toast(`Trade complete with the ${T[m.part].nick}`);
      closeModal(); return;
    }
  });
  mroot.addEventListener('change', e => {
    const el = e.target, a = el.dataset.act;
    if (!modal || modal.kind !== 'trade') return;
    if (a === 'tsel') { const arr = el.dataset.side === 'give' ? modal.give : modal.get; if (el.checked) arr.push(el.dataset.id); else arr.splice(arr.indexOf(el.dataset.id), 1); modal.msg = ''; modal.sugg = null; drawModal(); }
    if (a === 'tmine') { modal.mine = el.value; modal.give = []; if (modal.part === el.value) modal.part = TEAMS.find(t => t !== el.value); modal.msg = ''; drawModal(); }
    if (a === 'tpart') { modal.part = el.value; modal.get = []; modal.msg = ''; modal.sugg = null; drawModal(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal && modal.kind !== 'offer') closeModal(); });

  /* ---------- draft room view ---------- */
  function boardRows(pk) {
    const tk = taken(), q = ds.q.trim().toLowerCase(), f = ds.fpos;
    const needs = pk ? ds.needs[pk.owner] || [] : [];
    const yourTurn = pk && isUser(pk.owner);
    const rows = [];
    for (let i = 0; i < P.length && rows.length < ds.limit; i++) {
      if (tk.has(i)) continue;
      const ps = pos(i);
      if (f !== 'ALL' && !(f === 'K/P' ? ps === 'K' || ps === 'P' : ps === f)) continue;
      if (q && !(P[i].n.toLowerCase().includes(q) || P[i].s.toLowerCase().includes(q))) continue;
      const p = P[i], col = POS_COLORS[ps] || '#666';
      rows.push(`<tr data-act="prof" data-i="${i}" style="cursor:pointer"><td class="rk num">${i + 1}</td>
        <td><span class="pname">${esc(p.n)}</span>${p.dc ? '<span class="tag dcl" title="Has announced he is entering the 2027 NFL Draft">Declared</span>' : ''}${needs.includes(ps) ? '<span class="need">Need</span>' : ''}<br><span class="muted" style="font-size:12.5px">${esc(p.s)}</span></td>
        <td><span class="pos" style="color:${col}">${ps}</span></td>
        <td class="num muted">${p.h ? `${Math.floor(p.h / 12)}-${p.h % 12}` : '—'} · ${p.w || '—'}</td>
        <td class="num">${p.g ? p.g.toFixed(1) : '—'}</td>
        <td style="text-align:right">${yourTurn ? `<button class="btn sm primary" data-act="pickp" data-i="${i}">Draft</button>` : `<button class="btn sm" data-act="prof" data-i="${i}">Info</button>`}</td></tr>`);
    }
    return rows.join('') || '<tr><td colspan="6" class="empty">No available prospects match.</td></tr>';
  }
  function logHtml() {
    let h = '', lr = 0;
    const show = ds.picks.slice(0, Math.min(ds.picks.length, ds.cur + 8));
    for (const p of show) {
      if (p.round !== lr) { h += `<div class="log-r">Round ${p.round}</div>`; lr = p.round; }
      const i = ds.made[p.no];
      const via = p.hist.length ? `from ${p.hist[p.hist.length - 1]}` : p.owner !== p.orig ? `via ${p.orig}` : '';
      h += `<div class="lp ${isUser(p.owner) ? 'mine' : ''} ${p.no === ds.cur + 1 ? 'now' : ''}" ${i != null ? `data-act="prof" data-i="${i}" style="cursor:pointer"` : ''}><span class="n">${p.no}</span>${logo(p.owner, 'sm')}
        <span class="pl">${i != null ? `<b>${esc(P[i].n)}</b><span>${pos(i)} · ${esc(P[i].s)} · ${p.owner}${via ? ' ' + via : ''}</span>` : `<b>${T[p.owner].nick}</b><span>${p.no === ds.cur + 1 ? 'On the clock' : 'Upcoming'}${via ? ' · ' + via : ''}</span>`}</span></div>`;
    }
    return h;
  }
  /* original needs with a check on the ones already drafted */
  function needChips(t, onDark) {
    const orig = (ds.gm && ds.gm.needs && ds.gm.needs[t]) || NEEDS[t] || [], left = (ds.needs && ds.needs[t]) || orig;
    const got = {};
    ds.picks.forEach(p => { if (p.owner === t && p.no in ds.made) { const ps = pos(ds.made[p.no]); if (!got[ps]) got[ps] = P[ds.made[p.no]].n; } });
    const leftCount = {};
    left.forEach(n => (leftCount[n] = (leftCount[n] || 0) + 1));
    return orig.map(n => {
      const done = !leftCount[n] ? true : (leftCount[n]--, false);
      const title = done ? `${n} filled${got[n] ? ': ' + got[n] : ''}` : `${n} still needed`;
      return `<span class="nchip ${done ? 'done' : ''} ${onDark ? 'dark' : ''}" title="${esc(title)}">${done ? '<span class="ck" aria-hidden="true">✓</span>' : ''}${n}${done ? '<span class="sr"> (filled)</span>' : ''}</span>`;
    }).join('');
  }
  function needsHtml() {
    const ts = ds.users.length && ds.users.length < 32 ? ds.users : TEAMS;
    return `<div class="note">Estimated needs entering the draft, most pressing first. A check means the team has drafted that position.</div>` +
      ts.map(t => `<div class="lp">${logo(t, 'sm')}<span class="pl"><b>${T[t].nick}</b><span class="nchips">${needChips(t)}</span></span></div>`).join('');
  }
  function tradesHtml() {
    if (!ds.tradeLog.length) return `<div class="empty">${ds.trades ? 'No trades yet.' : 'Trades are off for this draft.'}</div>`;
    return ds.tradeLog.map((x, k) => {
      const mine = isUserTrade(x), block = mine ? tradeUndoBlock(x) : '';
      return `<div class="lp ${mine ? 'mine' : ''}" style="align-items:flex-start"><span class="n">#${x.at}</span><span class="pl"><b>${x.a} ⇄ ${x.b}</b>
      <span>${x.a} get ${esc(x.gb.join(', '))}</span><br><span>${x.b} get ${esc(x.ga.join(', '))}</span>
      ${mine && block ? `<br><span class="muted" style="font-size:12px">Can't undo: ${esc(block)}</span>` : ''}</span>
      ${mine && !block ? `<button class="btn sm" data-act="undotrade" data-k="${k}">↶ Undo</button>` : ''}</div>`;
    }).join('');
  }
  function myHtml() {
    const opts = ds.users;
    const pk = curPick();
    let t = ds.myTeam && isUser(ds.myTeam) ? ds.myTeam : pk && isUser(pk.owner) ? pk.owner : opts[0];
    const ps = ds.picks.filter(p => p.owner === t);
    const drafted = ps.filter(p => p.no in ds.made), upcoming = ps.filter(p => !(p.no in ds.made));
    const sel = opts.length > 1 ? `<div style="padding:10px 12px 0"><label class="eyebrow" for="myteam">Team</label>
      <select id="myteam" class="search" data-act="myteam" style="width:100%;margin-top:4px">${opts.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${T[x].name} (${ds.picks.filter(p => p.owner === x && p.no in ds.made).length})</option>`).join('')}</select></div>` : '';
    return sel + `<div class="myhead">${logo(t)}<div><b>${T[t].name}</b><div class="muted" style="font-size:13px">${drafted.length} drafted · ${upcoming.length} pick${upcoming.length === 1 ? '' : 's'} left</div></div></div>
      <div style="padding:0 12px 10px"><span class="eyebrow">Needs</span><div class="nchips" style="margin-top:4px">${needChips(t)}</div></div>
      <div class="log-r">Drafted</div>
      ${drafted.length ? drafted.map(p => { const i = ds.made[p.no]; return `<div class="lp mine" data-act="prof" data-i="${i}" style="cursor:pointer"><span class="n">${p.no}</span>
        <span class="pl"><b>${esc(P[i].n)}</b><span>${pos(i)} · ${esc(P[i].s)} · Rd ${p.round}, pick ${p.inRound} · board #${i + 1}</span></span><span class="pos" style="color:${POS_COLORS[pos(i)] || '#666'}">${pos(i)}</span></div>`; }).join('')
        : '<div class="note">No one yet. Your picks will appear here.</div>'}
      ${upcoming.length ? `<div class="log-r">Upcoming picks</div>${upcoming.map(p => `<div class="lp"><span class="n">${p.no}</span><span class="pl"><span>Round ${p.round}, pick ${p.inRound}${p.no === ds.cur + 1 ? ' · <b>on the clock</b>' : ''}</span></span></div>`).join('')}` : ''}`;
  }
  /* ---------- roster / depth chart ---------- */
  const ROS = window.NFL_ROSTERS || {};
  const SLOT_ORDER = ['QB', 'RB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT', 'LDE', 'LOLB', 'WOLB', 'LDT', 'NT', 'RDT', 'RDE', 'ROLB', 'SOLB',
    'WLB', 'LILB', 'MLB', 'RILB', 'SLB', 'LCB', 'NB', 'RCB', 'SS', 'FS', 'PK', 'P'];
  /* ---------- realistic depth projection ---------- */
  const slotGroup = sl => sl.g;
  function vetScore(x, idx) {
    let s = [64, 42, 26, 18][idx] ?? 14;
    if (idx === 0) { if (x.exp != null && x.exp <= 1) s -= 8; else if (x.exp != null && x.exp >= 3 && x.age && x.age <= 30) s += 4; }
    if (x.age >= 34) s -= 14; else if (x.age >= 32) s -= 7;
    return s;
  }
  function rookieScore(t, i, p) {
    const ps = pos(i);
    let s = p.no <= 10 ? 72 : p.round === 1 ? 62 : p.round === 2 ? 50 : p.round === 3 ? 43 : p.round === 4 ? 33 : p.round === 5 ? 24 : p.round === 6 ? 19 : 15;
    const ni = (NEEDS[t] || []).indexOf(ps);
    if (ni >= 0) s += ni < 3 ? 6 : 3;
    if (ps === 'QB') s -= p.no <= 10 && ni >= 0 ? 4 : 14; // most rookie QBs sit unless picked high to start
    if (ps === 'K' || ps === 'P') s = p.round >= 5 ? 30 : 36;
    return s;
  }
  const ROLE = ['Projected starter', 'Rotation / No. 2', 'Depth', 'Depth'];
  function projectDepth(t) {
    const r = ROS[t];
    if (!r) return null;
    const units = r.units.map(u => ({ u: u.u, name: u.name, slots: u.slots.map(sl => ({ s: sl.s, g: slotGroup(sl, u), pl: sl.pl.map((x, k) => Object.assign({}, x, { sc: vetScore(x, k) })) })) }));
    const pown = ds.pown || {};
    units.forEach(u => u.slots.forEach(sl => { sl.pl = sl.pl.filter(x => !x.id || !pown[x.id] || pown[x.id] === t); }));
    const incoming = Object.keys(pown).filter(id => pown[id] === t && PLAYERS[id].team !== t).map(id => PLAYERS[id]);
    for (const x of incoming) {
      const slots = units.flatMap(u => u.slots.filter(sl => sl.g === x.g));
      const entry = Object.assign({}, x, { sc: vetScore(x, x.k), from: x.team });
      if (!slots.length) continue;
      let placed = false;
      for (let depth = 0; depth < 3 && !placed; depth++) {
        const cand = slots.map(sl => ({ sl, v: sl.pl[depth] ? sl.pl[depth].sc : -1 })).sort((a, b) => a.v - b.v)[0];
        if (entry.sc > cand.v) { cand.sl.pl.splice(depth, 0, entry); placed = true; }
      }
      if (!placed) slots[0].pl.push(entry);
    }
    const rookies = ds.picks.filter(p => p.owner === t && p.no in ds.made).map(p => ({ p, i: ds.made[p.no] }));
    const unplaced = [];
    for (const rk of rookies) {
      let g = pos(rk.i);
      if (g === 'ATH') g = 'WR';
      const slots = units.flatMap(u => u.slots.filter(sl => sl.g === g || (g === 'K' && sl.s === 'PK')));
      if (!slots.length) { unplaced.push(rk); continue; }
      const sc = rookieScore(t, rk.i, rk.p);
      const entry = { n: P[rk.i].n, rookie: true, i: rk.i, round: rk.p.round, no: rk.p.no, sc, age: null };
      let placed = false;
      for (let depth = 0; depth < 3 && !placed; depth++) {
        // the slot whose player at this depth is weakest
        const cand = slots.map(sl => ({ sl, v: sl.pl[depth] ? sl.pl[depth].sc : -1 })).sort((a, b) => a.v - b.v)[0];
        if (sc > cand.v) { cand.sl.pl.splice(depth, 0, entry); placed = true; }
      }
      if (!placed) slots.slice().sort((a, b) => a.pl.length - b.pl.length)[0].pl.push(entry);
    }
    units.forEach(u => u.slots.forEach(sl => { sl.pl = sl.pl.slice(0, 4); sl.pl.forEach((x, k) => { if (x.rookie) x.role = ROLE[k]; }); }));
    return { units, unplaced, rookies };
  }
  function depthHtml(t, opts = {}) {
    const r = ROS[t];
    if (!r) return '<div class="empty">No roster data for this team.</div>';
    const pr = projectDepth(t), F = window.NFLField;
    const left = (ds.needs && ds.needs[t]) || [];
    const flagged = new Set();
    const ageOf = x => (x.age && opts.nextYear ? x.age + 1 : x.age);
    const ph = x => {
      if (x.rookie) return { html: `<span class="rk-new" data-act="prof" data-i="${x.i}" title="${esc(x.n)} · ${esc(x.role)} · R${x.round} #${x.no}">${esc(F.short(x.n))} <span style="font-size:10px">R${x.round}</span></span>` };
      const a = ageOf(x);
      return { html: `<span title="${esc(x.n)}${a ? ` · age ${a}` : ''}${x.from ? ` · via ${x.from}` : ''}${x.inj ? ` · ${esc(x.inj)}` : ''}">${esc(F.short(x.n))}${x.inj && !opts.nextYear ? `<span class="inj">${esc(x.inj[0])}</span>` : ''}</span>`, ovr: x.mo || null };
    };
    const badgeOf = g => {
      if (flagged.has(g)) return '';
      if (left.includes(g)) { flagged.add(g); return '<span class="nchip" style="border-color:#ff8a73;color:#ff8a73">Need</span>'; }
      if ((NEEDS[t] || []).includes(g)) { flagged.add(g); return '<span class="nchip done"><span class="ck">✓</span></span>'; }
      return '';
    };
    const LBL = { PK: 'K', RB: 'HB', WR1: 'WR', WR2: 'WR', SLOT: 'Slot', LILB: 'ILB', RILB: 'ILB', LOLB: 'OLB', ROLB: 'OLB' };
    const out = { offense: [], defense: [], st: [] };
    let scheme = '4-3', defName = '', offName = '';
    pr.units.forEach(u => {
      const key = u.u === 'Offense' ? 'offense' : u.u === 'Defense' ? 'defense' : 'st';
      if (key === 'defense') { defName = u.name.replace('Base ', ''); if (/3-4/.test(u.name)) scheme = '3-4'; }
      if (key === 'offense') offName = u.name;
      u.slots.forEach(sl => {
        const pl = sl.pl.map(ph);
        const cards = sl.s === 'WR' ? F.spread(pl, ['WR1', 'WR2', 'SLOT'], 1) : [{ id: sl.s, start: pl[0] || null, backups: pl.slice(1, 3) }];
        cards.forEach((c, i) => out[key].push(Object.assign(c, { label: LBL[c.id] || (scheme === '3-4' && (c.id === 'WLB' || c.id === 'SLB') ? 'OLB' : c.id), badge: i === 0 ? badgeOf(sl.g) : '' })));
      });
    });
    const extra = pr.unplaced.length ? `<div class="dc-unit"><div class="log-r">Other rookies</div>${pr.unplaced.map(x => `<div class="dc-row"><span class="dc-pos">${pos(x.i)}</span><span class="dc-pl"><span class="rk-new" data-act="prof" data-i="${x.i}">${esc(P[x.i].n)} <span class="tag user">R${x.p.round} · #${x.p.no}</span></span></span></div>`).join('')}</div>` : '';
    return F.render(Object.assign(out, { scheme, defName, offName, team: t })) + extra;
  }
  function rookieSummary(t) {
    const pr = projectDepth(t);
    if (!pr || !pr.rookies.length) return '<p class="muted" style="margin:0">No rookies drafted.</p>';
    const all = pr.units.flatMap(u => u.slots.flatMap(sl => sl.pl.filter(x => x.rookie).map(x => Object.assign({ slot: sl.s }, x)))).sort((a, b) => a.no - b.no);
    const by = k => all.filter(x => x.role === k);
    const li = x => `<li><b>${esc(x.n)}</b> <span class="muted">${x.slot} · R${x.round} #${x.no}</span></li>`;
    return `<div class="tcols">
      <div><span class="eyebrow" style="color:var(--win)">Day-one starters (${by(ROLE[0]).length})</span><ul class="blist">${by(ROLE[0]).map(li).join('') || '<li class="muted">None. The veterans hold their spots.</li>'}</ul></div>
      <div><span class="eyebrow">Rotation / No. 2 (${by(ROLE[1]).length})</span><ul class="blist">${by(ROLE[1]).map(li).join('') || '<li class="muted">None</li>'}</ul>
        <span class="eyebrow" style="display:block;margin-top:8px">Depth / developmental (${all.filter(x => x.role === 'Depth').length + pr.unplaced.length})</span>
        <ul class="blist">${all.filter(x => x.role === 'Depth').map(li).join('')}${pr.unplaced.map(x => `<li><b>${esc(P[x.i].n)}</b> <span class="muted">${pos(x.i)} · R${x.p.round} #${x.p.no}</span></li>`).join('')}</ul></div></div>`;
  }
  function rosterHtml() {
    const pk = curPick();
    const t = ds.myTeam && isUser(ds.myTeam) ? ds.myTeam : pk && isUser(pk.owner) ? pk.owner : ds.users[0];
    const r = ROS[t];
    const sel = ds.users.length > 1 ? `<div style="padding:10px 12px 0"><label class="eyebrow" for="myteam2">Team</label>
      <select id="myteam2" class="search" data-act="myteam" style="width:100%;margin-top:4px">${ds.users.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${T[x].name}</option>`).join('')}</select></div>` : '';
    // Off-Season GM draft: show the 2027 roster after your offseason moves, plus this draft's picks so far
    if (ds.gm && window.NFLGM && window.NFLGM.draftDepthHtml) {
      return sel + window.NFLGM.draftDepthHtml(t, gmRookies(t));
    }
    if (!r) return sel + '<div class="empty">No roster data for this team.</div>';
    const rk = r.ranks || {};
    const cats = [['ppg', 'Scoring offense', 'pts/g'], ['pass', 'Passing offense', 'yds/g'], ['rush', 'Rushing offense', 'yds/g'], ['sackT', 'Pass protection', 'sacks taken'],
      ['papg', 'Scoring defense', 'pts allowed/g'], ['sack', 'Pass rush', 'sacks'], ['take', 'Takeaways', 'total']];
    const strong = cats.filter(([k]) => rk[k] && rk[k][1] && rk[k][1] <= 8), weak = cats.filter(([k]) => rk[k] && rk[k][1] >= 25);
    const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
    const line = ([k, l, u]) => `<li><b>${l}</b> <span class="muted">${ord(rk[k][1])} · ${rk[k][0]} ${u}</span></li>`;
    const left = (ds.needs && ds.needs[t]) || [];
    const aging = [], hurt = [];
    r.units.forEach(u => u.slots.forEach(sl => { const st = sl.pl[0]; if (!st) return;
      if (st.age >= 31) aging.push(`${st.n} (${sl.s}, ${st.age})`);
      if (st.inj && /out|injured|doubtful/i.test(st.inj)) hurt.push(`${st.n} (${sl.s}, ${st.inj})`); }));
    return sel + `<div class="myhead">${logo(t)}<div><b>${T[t].name}</b><div class="muted" style="font-size:13px">2026 depth chart · ${r.size} players · ${recStr(PRESENT.S[t].all)}</div></div></div>
      <div class="sw">
        <div><span class="eyebrow" style="color:var(--win)">Strengths</span><ul class="blist">${strong.map(line).join('') || '<li class="muted">No top-8 units yet this season</li>'}</ul></div>
        <div><span class="eyebrow" style="color:var(--accent)">Weaknesses</span><ul class="blist">${weak.map(line).join('')}
          ${left.length ? `<li><b>Roster needs</b> <span class="muted">${left.join(', ')}</span></li>` : ''}
          ${aging.length ? `<li><b>Aging starters</b> <span class="muted">${esc(aging.slice(0, 4).join(', '))}</span></li>` : ''}
          ${hurt.length ? `<li><b>Injured starters</b> <span class="muted">${esc(hurt.slice(0, 4).join(', '))}</span></li>` : ''}
          ${!weak.length && !left.length && !aging.length && !hurt.length ? '<li class="muted">No glaring holes</li>' : ''}</ul></div>
      </div>
      ${depthHtml(t)}
      <p class="note">Ranks are among 32 teams in the 2026 season so far. Depth chart and injuries from ESPN as of ${D.asOf}. Rookies (red) are slotted by draft round, team need and how established the veteran ahead of them is. Ages in orange are 31+, green 23 or younger. Red letters mark injuries: Q questionable, D doubtful, O out, I injured reserve.</p>`;
  }
  function remainingHtml() {
    const pk = curPick();
    let teams = ds.users;
    if (teams.length > 3) {
      const nxt = ds.picks.slice(ds.cur).find(p => isUser(p.owner));
      teams = nxt ? [nxt.owner] : [];
    }
    const rows = teams.map(t => {
      const rem = ds.picks.filter(p => p.owner === t && !(p.no in ds.made));
      const fut = (ds.fut || []).filter(f => f.owner === t);
      const later = (ds.later || []).filter(p => p.owner === t);
      const futTxt = yr => { const f = fut.filter(x => x.yr === yr); return f.length ? `${yr}: ${f.map(x => 'R' + x.round + (x.orig !== t ? ' ' + x.orig : '')).join(', ')}` : ''; };
      const chips = rem.map(p => {
        const away = p.no - (ds.cur + 1);
        return `<span class="rpick ${away === 0 ? 'now' : ''}" title="Round ${p.round}, pick ${p.inRound}${p.orig !== t ? ' (from ' + p.orig + ')' : ''}"><b>#${p.no}</b> R${p.round}${p.orig !== t ? ` <span class="muted">${p.orig}</span>` : ''}<small>${away === 0 ? 'on the clock' : `in ${away}`}</small></span>`;
      }).join('');
      return `<div class="rp-team">${logo(t, 'sm')}<b>${T[t].nick}</b><span class="muted" style="font-size:12.5px">${rem.length} left</span>
        <div class="rp-chips">${chips || '<span class="muted">No picks left in this draft</span>'}${ds.trades && later.length ? `<span class="rpick fut" title="2027 picks after this draft's last round, still tradeable">2027 later: ${later.map(p => '#' + p.no).join(', ')}</span>` : ''}${ds.trades ? [2028, 2029].map(futTxt).filter(Boolean).map(x => `<span class="rpick fut" title="Tradeable future picks">${x}</span>`).join('') : ''}</div></div>`;
    }).join('');
    return rows ? `<div class="panel rp" aria-label="Your remaining picks"><span class="eyebrow">Your remaining picks</span>${rows}${ds.users.length > 3 ? '<span class="muted" style="font-size:12.5px">Showing the next team you control. See My Team for all.</span>' : ''}</div>` : '';
  }
  const myCount = () => ds.picks.filter(p => isUser(p.owner) && p.no in ds.made).length;
  function roomView() {
    const pk = curPick();
    const t = pk.owner, yours = isUser(t);
    const via = pk.hist.length ? `acquired from ${pk.hist[pk.hist.length - 1]}` : pk.owner !== pk.orig ? `via ${T[pk.orig].name}` : '';
    const needs = ds.needs[t] || [];
    const side = ({ log: logHtml, mine: myHtml, roster: rosterHtml, needs: needsHtml, trades: tradesHtml }[ds.side] || logHtml)();
    return `<div class="clock" style="background:linear-gradient(110deg,${T[t].c1} 0%,${T[t].c1} 60%,${T[t].c2} 130%)">
        <div class="pk num">${pk.no}</div><img src="${T[t].logo}" alt="">
        <div style="min-width:0"><div class="lbl">Round ${pk.round} · Pick ${pk.inRound} · ${yours ? 'You are on the clock' : 'On the clock'}</div>
          <div class="who">${T[t].name}</div>
          <div style="font-size:13px;opacity:.92">${via ? esc(via) + ' · ' : ''}<b>Team needs:</b> <span class="nchips" style="display:inline-flex">${needChips(t, true)}</span>${needs.length ? '' : ' <span>all filled, best player available</span>'}</div></div>
        <div class="ctl">
          ${ds.trades ? '<button class="btn" data-act="trade">Trade</button>' : ''}
          ${ds.undo && ds.undo.length ? `<button class="btn" data-act="undo" title="Go back to before your last pick">↶ Undo pick</button>` : ''}
          ${(() => { const k = lastUndoableTrade(); if (k < 0) return ''; const x = ds.tradeLog[k]; return `<button class="btn" data-act="undotrade" data-k="${k}" title="Reverse your trade: ${esc(x.a + ' ⇄ ' + x.b)}">↶ Undo trade</button>`; })()}
          ${yours ? '<button class="btn" data-act="auto">Auto-pick</button>' : `<button class="btn" data-act="pause">${ds.paused ? 'Resume' : 'Pause'}</button>`}
          <button class="btn" data-act="simall">Sim to end</button>
          <button class="btn" data-act="exit">Exit</button></div>
      </div>
      ${remainingHtml()}
      <div class="room">
        <div class="panel" style="min-width:0">
          <div class="filters">${FILTERS.map(f => `<button class="chip" data-act="fpos" data-f="${f}" aria-pressed="${ds.fpos === f}">${f}</button>`).join('')}
            <input class="search" id="dsearch" type="search" placeholder="Search name or school" value="${esc(ds.q)}" aria-label="Search prospects"></div>
          <div class="board-wrap"><table class="board"><thead><tr><th>Rk</th><th>Player</th><th>Pos</th><th>Ht · Wt</th><th title="Model score, 0–100">Grade</th><th></th></tr></thead><tbody>${boardRows(pk)}</tbody></table></div>
          <div class="note" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span>Click any prospect for his profile. Rank is the Stick to the Model consensus big board; Grade is a 0–100 model score. Players who announce they are returning to school are taken off the board; announced early entrants are tagged Declared.</span>
            <button class="btn sm" data-act="more">Show more</button></div>
        </div>
        <aside class="panel" style="position:sticky;top:calc(env(safe-area-inset-top,0px) + 76px)">
          <div class="stabs" role="tablist">${[['log', 'Picks'], ['mine', `My Team${myCount() ? ' (' + myCount() + ')' : ''}`], ['roster', 'Depth Chart'], ['needs', 'Needs'], ['trades', 'Trades']].map(([k, l]) => `<button role="tab" data-act="side" data-k="${k}" aria-selected="${ds.side === k}">${l}</button>`).join('')}</div>
          <div class="log" id="dlog">${side}</div>
        </aside>
      </div>`;
  }

  /* ---------- grades ---------- */
  const LETTERS = [[1.0, 'A+'], [.7, 'A'], [.45, 'A-'], [.25, 'B+'], [.05, 'B'], [-.15, 'B-'], [-.35, 'C+'], [-.55, 'C'], [-.8, 'C-'], [-1.1, 'D'], [-9, 'F']];
  const letter = s => LETTERS.find(([m]) => s >= m)[1];
  const gradeColor = l => l[0] === 'A' ? 'var(--win)' : l[0] === 'B' ? 'var(--ink)' : l[0] === 'C' ? 'var(--tie)' : 'var(--accent)';
  function gradePick(p) {
    const i = ds.made[p.no], rank = i + 1, ps = pos(i);
    const diff = p.no - rank;
    const v = Math.max(-2, Math.min(2, diff / Math.max(8, p.no * 0.3)));
    const needList = NEEDS[p.owner] || [];
    const ni = needList.indexOf(ps);
    const need = ni >= 0 ? (ni < 3 ? 0.22 : 0.1) : p.round <= 2 ? -0.2 : -0.08;
    const prem = p.round === 1 ? PREMIUM[ps] || 0 : p.round <= 3 ? (PREMIUM[ps] || 0) / 2 : ((ps === 'K' || ps === 'P') && p.round < 6 ? -0.5 : 0);
    const mdl = P[i].g ? (P[i].g - 72) / 30 * 0.3 : 0;
    const s = 0.6 * v + need + prem + mdl - 0.22;
    const why = [];
    why.push(diff >= Math.max(5, p.no * 0.1) ? `Value: board #${rank} at pick ${p.no}` : diff <= -Math.max(10, p.no * 0.18) ? `Reach: board #${rank} at pick ${p.no}` : `Fair spot (board #${rank})`);
    why.push(ni >= 0 ? `fills a need at ${ps}` : `${ps} wasn't a top need`);
    if (p.round === 1 && (PREMIUM[ps] || 0) < -0.05) why.push('lower-value position for round 1');
    return { s, l: letter(s), why: why.join('; ') };
  }
  /* team grades are curved against the other classes in this draft */
  let curveCache = null;
  function curved(t, score) {
    if (!curveCache || curveCache.cur !== ds.cur) {
      const raw = TEAMS.map(x => rawTeam(x)).filter(v => v != null);
      const m = raw.reduce((a, b) => a + b, 0) / raw.length;
      const sd = Math.sqrt(raw.reduce((a, b) => a + (b - m) ** 2, 0) / raw.length) || 1;
      curveCache = { cur: ds.cur, m, sd };
    }
    const z = (score - curveCache.m) / curveCache.sd;
    const ci = [[1.6, 'A+'], [1.05, 'A'], [.6, 'A-'], [.25, 'B+'], [-.1, 'B'], [-.45, 'B-'], [-.8, 'C+'], [-1.2, 'C'], [-1.6, 'C-'], [-2.1, 'D'], [-99, 'F']].findIndex(([k]) => z >= k);
    const ai = LETTERS.findIndex(([m]) => score >= m);
    return LETTERS[Math.round((ci + ai) / 2)][1];
  }
  function rawTeam(t) { const g = teamGrade(t, true); return g ? g.s : null; }
  function teamGrade(t, raw) {
    const ps = ds.picks.filter(p => p.owner === t && p.no in ds.made);
    let net = 0, given = 0;
    ds.tradeLog.forEach(x => { if (x.a === t) { net += (x.vb || 0) - (x.va || 0); given += x.va || 0; } if (x.b === t) { net += (x.va || 0) - (x.vb || 0); given += x.vb || 0; } });
    if (!ps.length) return null;
    let w = 0, s = 0;
    const gs = ps.map(p => gradePick(p));
    ps.forEach((p, k) => { const wt = Math.max(1, pv(p.no) / 100); s += gs[k].s * wt; w += wt; });
    let score = s / w;
    // trades: value won or lost on the chart, relative to what was moved
    const tradeAdj = given ? Math.max(-0.3, Math.min(0.3, net / Math.max(given, 300) * 0.6)) : 0;
    // needs: share of top-3 needs addressed
    const top = (NEEDS[t] || []).slice(0, 3), got = new Set(ps.map(p => pos(ds.made[p.no])));
    const hit = top.filter(n => got.has(n)).length;
    const needAdj = ps.length >= 3 ? (hit - 2) * 0.1 : 0;
    score += tradeAdj + needAdj;
    const vals = ps.map(p => p.no - (ds.made[p.no] + 1));
    const best = ps[vals.indexOf(Math.max(...vals))];
    const notes = [];
    notes.push(`${hit}/${top.length} top needs filled (${top.join(', ')})`);
    if (given) notes.push(`trades ${net >= 0 ? 'gained' : 'lost'} ${Math.abs(Math.round(net))} chart points`);
    if (best && ps.length > 1) notes.push(`best value: ${P[ds.made[best.no]].n} at #${best.no}`);
    if (raw) return { s: score };
    return { s: score, l: curved(t, score), n: ps.length, notes: notes.join(' · '), hit, net, avg: gs.reduce((a, g) => a + g.s, 0) / gs.length };
  }
  const gmRookies = t => ds.picks.filter(p => p.owner === t && p.no in ds.made).map(p => ({ no: p.no, round: p.round, idx: ds.made[p.no], n: P[ds.made[p.no]].n, g: pos(ds.made[p.no]) }));
  function projectedPanel() {
    const t = ds.resTeam || (ds.users.length < 32 ? ds.users[0] : null) || ds.users[0];
    if (ds.gm && window.NFLGM && window.NFLGM.draftDepthHtml && t && ds.users.includes(t)) {
      return `<div class="panel" style="margin-bottom:12px" id="proj"><div class="ph"><h2 style="display:flex;align-items:center;gap:8px">${logo(t, 'sm')}Projected 2027 depth chart · ${T[t].nick}</h2>
        <button class="btn primary sm" data-act="gm-back">Set depth chart in Off-Season GM →</button></div>${window.NFLGM.draftDepthHtml(t, gmRookies(t), { summary: true })}</div>`;
    }
    if (!t || !ROS[t]) return '';
    const opts = ds.users.length > 1 ? ds.users : [t];
    return `<div class="panel" style="margin-bottom:12px" id="proj">
      <div class="ph" style="flex-wrap:wrap"><h2 style="display:flex;align-items:center;gap:8px">${logo(t, 'sm')}Projected 2027 depth chart · ${T[t].nick}</h2>
        ${opts.length > 1 ? `<select class="search" data-act="rteam" aria-label="Team for projected depth chart" style="flex:none;min-width:200px">${opts.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${T[x].name}</option>`).join('')}</select>` : ''}</div>
      <div class="mbody" style="padding-bottom:4px">${rookieSummary(t)}</div>
      ${depthHtml(t, { wide: true, nextYear: true })}
      <p class="note">Starts from ESPN's current depth chart with everyone a year older. A rookie only moves ahead of a veteran when his draft slot earns it: top-10 and first-round picks can start right away, especially at a need; Day 2 picks usually push for the No. 2 job; Day 3 picks sit behind proven veterans. Most rookie QBs sit unless taken in the top 10 at a need. Free agency and cuts aren't modeled.</p>
    </div>`;
  }
  function doneView() {
    const order = [...new Set([...ds.users, ...TEAMS])];
    const sel = ds.resTeam;
    const teams = sel ? [sel] : order;
    const cards = teams.map(t => {
      const g = teamGrade(t);
      const ps = ds.picks.filter(p => p.owner === t && p.no in ds.made);
      return `<div class="panel rc"><div class="ph">${logo(t)}<h3>${T[t].name}</h3>${g ? `<span class="grade" style="color:${gradeColor(g.l)}">${g.l}</span>` : ''}</div>
        ${g ? `<div class="note" style="border-bottom:1px solid var(--line2)">${esc(g.notes)}</div>` : ''}
        ${ps.length ? ps.map(p => { const i = ds.made[p.no], gp = gradePick(p); return `<div class="lp" data-act="prof" data-i="${i}" style="cursor:pointer;align-items:flex-start"><span class="n">${p.no}</span>
          <span class="pl"><b>${esc(P[i].n)}</b><span>${pos(i)} · ${esc(P[i].s)} · Rd ${p.round}</span><br><span>${esc(gp.why)}</span></span>
          <span class="grade" style="color:${gradeColor(gp.l)}">${gp.l}</span></div>`; }).join('') : '<div class="note">Traded away all picks in this draft.</div>'}</div>`;
    }).join('');
    const best = TEAMS.map(t => [t, teamGrade(t)]).filter(x => x[1]).sort((a, b) => b[1].s - a[1].s);
    return `<div class="toolbar"><h1>Draft complete<small>${ds.picks.length} picks · ${ds.tradeLog.length} trades · grades weigh value vs. board rank, team need, positional value and prospect grade.</small></h1>
        ${ds.gm ? '<button class="btn primary" data-act="gm-back">Continue in Off-Season GM →</button>' : ''}${ds.undo && ds.undo.length ? '<button class="btn" data-act="undo">↶ Undo my last pick</button>' : ''}<button class="btn" data-act="jump-recap">Full draft by round ↓</button><button class="btn" data-act="setup">Back to setup</button><button class="btn primary" data-act="again">Draft again</button></div>
      <div class="banner"><p><b>Best classes:</b> ${best.slice(0, 5).map(([t, g]) => `${t} ${g.l}`).join(' · ')}</p>
        <label class="eyebrow" for="rteam">Show</label><select id="rteam" class="search" data-act="rteam" style="flex:none;min-width:200px">
        <option value="">All teams</option>${order.map(t => `<option value="${t}" ${sel === t ? 'selected' : ''}>${T[t].name}${isUser(t) && ds.users.length < 32 ? ' (yours)' : ''}</option>`).join('')}</select></div>
      <div class="panel" style="margin-bottom:12px"><div class="ph"><h2>Team draft grades</h2><span class="muted" style="font-size:13px">Click a team to see its class</span></div>
        <div class="board-wrap"><table class="st"><thead><tr><th>#</th><th>Team</th><th>Grade</th><th>Picks</th><th>Top needs filled</th><th>Trade value</th></tr></thead><tbody>
        ${best.map(([t, g], k) => `<tr class="click" data-act="rpick" data-t="${t}" ${isUser(t) && ds.users.length < 32 ? 'style="background:var(--accent-soft)"' : ''}><td class="num">${k + 1}</td><td><span class="tcell">${logo(t, 'sm')}<b>${T[t].name}</b></span></td>
          <td><span class="grade" style="color:${gradeColor(g.l)}">${g.l}</span></td><td class="num">${g.n}</td><td class="num">${g.hit}/3</td><td class="num">${g.net ? (g.net > 0 ? '+' : '') + Math.round(g.net) : '—'}</td></tr>`).join('')}
        </tbody></table></div></div>
      ${projectedPanel()}
      <div class="results">${cards}</div>
      ${fullDraftHtml()}`;
  }
  /* ---------- full draft recap, by round ---------- */
  function fullDraftHtml() {
    const rounds = [...new Set(ds.picks.map(p => p.round))];
    const show = ds.recapRound && rounds.includes(ds.recapRound) ? [ds.recapRound] : rounds;
    const posCount = ps => { const c = {}; ps.forEach(p => { const k = pos(ds.made[p.no]); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
    const block = r => {
      const ps = ds.picks.filter(p => p.round === r && p.no in ds.made);
      if (!ps.length) return '';
      const diffs = ps.map(p => ({ p, d: p.no - (ds.made[p.no] + 1) }));
      const steal = diffs.slice().sort((a, b) => b.d - a.d)[0], reach = diffs.slice().sort((a, b) => a.d - b.d)[0];
      const lo = ps[0].no, hi = ps[ps.length - 1].no;
      const trades = ds.tradeLog.filter(x => x.at >= lo && x.at <= hi);
      const rows = ps.map(p => {
        const i = ds.made[p.no], g = gradePick(p), d = p.no - (i + 1), ps2 = pos(i);
        const via = p.hist.length ? `from ${p.hist[0]}` : p.owner !== p.orig ? `via ${p.orig}` : '';
        return `<tr class="click ${isUser(p.owner) && ds.users.length < 32 ? 'mine-row' : ''}" data-act="prof" data-i="${i}">
          <td class="rk num">${p.no}</td><td class="num muted">${p.round}.${String(p.inRound).padStart(2, '0')}</td>
          <td><span class="tcell">${logo(p.owner, 'sm')}<b>${p.owner}</b>${via ? `<span class="muted" style="font-size:12px">${esc(via)}</span>` : ''}</span></td>
          <td><span class="pname">${esc(P[i].n)}</span></td>
          <td><span class="pos" style="color:${POS_COLORS[ps2] || '#666'}">${ps2}</span></td>
          <td class="muted">${esc(P[i].s)}</td>
          <td class="num">#${i + 1}</td>
          <td class="num"><span class="pm ${d > 0 ? 'up' : d < 0 ? 'down' : 'even'}">${d > 0 ? '+' : ''}${d}</span></td>
          <td><span class="grade" style="color:${gradeColor(g.l)}">${g.l}</span></td></tr>`;
      }).join('');
      return `<div class="recap-round">
        <div class="ph" style="flex-wrap:wrap"><h3>Round ${r}</h3><span class="muted" style="font-size:13px">Picks ${lo}–${hi}</span></div>
        <div class="recap-sum">
          <span><span class="eyebrow">Positions</span> ${posCount(ps).map(([k, n]) => `${k} ${n}`).join(' · ')}</span>
          ${steal && steal.d > 0 ? `<span><span class="eyebrow" style="color:var(--win)">Best value</span> ${esc(P[ds.made[steal.p.no]].n)} to ${steal.p.owner} at #${steal.p.no} (board #${ds.made[steal.p.no] + 1})</span>` : ''}
          ${reach && reach.d < 0 ? `<span><span class="eyebrow" style="color:var(--accent)">Biggest reach</span> ${esc(P[ds.made[reach.p.no]].n)} to ${reach.p.owner} at #${reach.p.no} (board #${ds.made[reach.p.no] + 1})</span>` : ''}
          ${trades.length ? `<span><span class="eyebrow">Trades</span> ${trades.map(x => `${x.a} ⇄ ${x.b} (${esc(x.ga.join(', '))} for ${esc(x.gb.join(', '))})`).join('; ')}</span>` : ''}
        </div>
        <div class="board-wrap"><table class="board recap"><thead><tr><th>Pick</th><th>Rd</th><th>Team</th><th>Player</th><th>Pos</th><th>School</th><th>Board</th><th title="Pick number minus board rank. Positive is value, negative a reach.">+/-</th><th>Grade</th></tr></thead>
        <tbody>${rows}</tbody></table></div></div>`;
    };
    return `<div class="panel" id="recap" style="margin-top:16px">
      <div class="ph" style="flex-wrap:wrap"><h2>Full draft, round by round</h2>
        <div class="seg" role="group" aria-label="Round">${['All', ...rounds].map(r => `<button data-act="recap" data-r="${r === 'All' ? 0 : r}" aria-pressed="${(ds.recapRound || 0) === (r === 'All' ? 0 : r)}">${r === 'All' ? 'All rounds' : 'R' + r}</button>`).join('')}</div></div>
      <p class="note">Every pick in order. Board is the prospect's consensus rank; +/- is how many spots after (+) or before (−) his rank he went. Click a row for the player's profile. ${ds.users.length < 32 ? 'Your picks are highlighted.' : ''}</p>
      ${show.map(block).join('')}
    </div>`;
  }

  /* ---------- render & events ---------- */
  function render() {
    if (ds.phase === 'room' && !curPick()) ds.phase = 'done';
    root.innerHTML = ds.phase === 'setup' ? setupView() : ds.phase === 'room' ? roomView() : doneView();
    if (ds.phase === 'room') { const lg = document.getElementById('dlog'); const now = lg && lg.querySelector('.now'); if (now && ds.side === 'log') lg.scrollTop = Math.max(0, now.offsetTop - lg.offsetTop - 120); }
    save();
  }
  function toast(m) { window.NFLApp.toast(m); }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    // setup
    if (a === 'user') { const t = b.dataset.t; ds.users = isUser(t) ? ds.users.filter(x => x !== t) : [...ds.users, t]; render(); return; }
    if (a === 'all') { ds.users = TEAMS.slice(); render(); return; }
    if (a === 'none') { ds.users = []; render(); return; }
    if (a === 'rounds') { ds.rounds = +b.dataset.r; render(); return; }
    if (a === 'trades') { ds.trades = b.dataset.v === '1'; render(); return; }
    if (a === 'speed') { ds.speed = b.dataset.v; render(); if (ds.phase === 'room') schedule(); return; }
    if (a === 'up' || a === 'down') { const i = +b.dataset.i, j = a === 'up' ? i - 1 : i + 1; [ds.order[i], ds.order[j]] = [ds.order[j], ds.order[i]]; ds.source = 'custom'; render(); return; }
    if (a === 'reset-order') { ds.order = (ds.source === 'season' && ds.seasonOrder ? ds.seasonOrder : ds.source === 'proj' && window.NFL_PROJ ? window.NFL_PROJ.order : PRESENT.order).slice(); if (ds.source === 'custom') ds.source = 'present', ds.order = PRESENT.order.slice(); render(); return; }
    if (a === 'start') { ds.gm = null; startDraft(); return; }
    // room
    if (a === 'fpos') { ds.fpos = b.dataset.f; ds.limit = 120; render(); return; }
    if (a === 'more') { ds.limit += 150; render(); return; }
    if (a === 'side') { ds.side = b.dataset.k; render(); return; }
    if (a === 'pickp') { e.stopPropagation(); makePick(+b.dataset.i); return; }
    if (a === 'prof') { openProfile(+b.dataset.i); return; }
    if (a === 'undo') { undo(); return; }
    if (a === 'undotrade') { undoTrade(+b.dataset.k); return; }
    if (a === 'auto') { const pk = curPick(); makePick(cpuChoose(pk.owner, pk)); return; }
    if (a === 'pause') { ds.paused = !ds.paused; render(); schedule(); return; }
    if (a === 'trade') { openTrade(); return; }
    if (a === 'simall') { clearTimeout(timer); ds.undo = ds.undo || []; ds.undo.push(snapshot()); while (ds.phase === 'room' && curPick()) { const pk = curPick(); ds.made[pk.no] = cpuChoose(pk.owner, pk); const ps = pos(ds.made[pk.no]), n = ds.needs[pk.owner]; if (n.includes(ps)) n.splice(n.indexOf(ps), 1); ds.cur++; } ds.phase = 'done'; ds.resTeam = ds.users.length < 32 ? ds.users[0] : null; render(); return; }
    if (a === 'exit') { clearTimeout(timer); ds.phase = 'setup'; render(); return; }
    // done
    if (a === 'again') { startDraft(); return; }
    if (a === 'setup') { ds.phase = 'setup'; render(); return; }
    if (a === 'gm-back') { const res = { made: Object.assign({}, ds.made), picks: ds.picks.map(p => ({ no: p.no, round: p.round, inRound: p.inRound, orig: p.orig, owner: p.owner })) }; ds.gm.done = true; save(); window.NFLGM.draftDone(res); return; }
    if (a === 'jump-recap') { const el = document.getElementById('recap'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'recap') { ds.recapRound = +b.dataset.r; render(); const el = document.getElementById('recap'); if (el) el.scrollIntoView({ block: 'start' }); return; }
    if (a === 'rpick') { ds.resTeam = b.dataset.t; render(); root.querySelector('.results').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  });
  root.addEventListener('change', e => {
    const el = e.target;
    if (el.name === 'src') { ds.source = el.value; ds.order = (el.value === 'season' ? ds.seasonOrder : el.value === 'proj' ? window.NFL_PROJ.order : PRESENT.order).slice(); render(); }
    if (el.dataset.act === 'rteam') { ds.resTeam = el.value || null; render(); }
    if (el.dataset.act === 'myteam') { ds.myTeam = el.value; render(); }
  });
  root.addEventListener('input', e => {
    if (e.target.id !== 'dsearch') return;
    ds.q = e.target.value;
    const pk = curPick();
    root.querySelector('table.board tbody').innerHTML = boardRows(pk);
  });
  // drag to reorder
  let dragI = null;
  root.addEventListener('dragstart', e => { const li = e.target.closest('#olist li'); if (!li) return; dragI = +li.dataset.i; li.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
  root.addEventListener('dragover', e => { const li = e.target.closest('#olist li'); if (!li || dragI == null) return; e.preventDefault(); root.querySelectorAll('#olist li.over').forEach(x => x.classList.remove('over')); li.classList.add('over'); });
  root.addEventListener('drop', e => {
    const li = e.target.closest('#olist li'); if (!li || dragI == null) return; e.preventDefault();
    const to = +li.dataset.i; const [t] = ds.order.splice(dragI, 1); ds.order.splice(to, 0, t); dragI = null; ds.source = 'custom'; render();
  });
  root.addEventListener('dragend', () => { dragI = null; root.querySelectorAll('#olist li').forEach(x => x.classList.remove('drag', 'over')); });

  window.NFLDraft = {
    render: () => { render(); if (ds.phase === 'room') schedule(); },
    pause: () => clearTimeout(timer),
    useProjected() {
      if (!window.NFL_PROJ) return;
      clearTimeout(timer);
      ds.source = 'proj'; ds.order = window.NFL_PROJ.order.slice(); ds.phase = 'setup';
      save(); toast('Projected final draft order loaded into the Mock Draft');
    },
    useSeasonOrder(order, final) {
      clearTimeout(timer);
      ds.seasonOrder = order.slice(); ds.seasonFinal = final; ds.source = 'season'; ds.order = order.slice(); ds.phase = 'setup';
      save(); toast(final ? 'Final draft order loaded into the Mock Draft' : 'Projected draft order loaded into the Mock Draft');
    },
    /* Off-Season GM: start a full 7-round draft for one team with its updated needs and pick ownership */
    startGM(o) {
      clearTimeout(timer);
      ds.users = [o.team]; ds.order = o.order.slice(); ds.source = 'custom'; ds.rounds = 7; ds.trades = true; ds.speed = ds.speed || 'normal';
      ds.gm = { needs: o.needs, owners: o.owners };
      startDraft();
    },
    gmActive: () => !!(ds.gm && !ds.gm.done),
    showProspect: i => openProfile(i),
    pv, prospects: P, posOf: pos, needsBase: NEEDS,
    topNeeds, _proj: t => projectDepth(t), _players: () => PLAYERS, _ds: () => ds, _grade: gradePick
  };
})();
