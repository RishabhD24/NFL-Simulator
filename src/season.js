/* Season Simulator tab */
(function () {
  const { D, T, TEAMS, DIVS, genScore, genTie, computeStandings, tiebreaker, bracket, draftOrder, buildPicks, recStr } = window.NFL;
  const KEY = 'nflsim-season-v1';
  const ROUND_NAME = { WC: 'Wild Card', DIV: 'Divisional', CONF: 'Conference Championship', SB: 'Super Bowl LXI' };

  let st = { res: {}, po: {}, week: null, team: null, side: 'picture' };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) st = Object.assign(st, s); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

  const firstOpenWeek = () => { for (let w = 1; w <= 18; w++) if (D.games.some(g => g.w === w && !resOf(g))) return w; return 'PO'; };
  function resOf(g) {
    if (g.f) return { hs: g.hs, as: g.as, src: 'real' };
    return st.res[g.id] || null;
  }
  /* The NFL's current week: the first week that still has games without a real final score. */
  const currentWeek = () => { for (let w = 1; w <= 18; w++) if (D.games.some(g => g.w === w && !g.f)) return w; return 'PO'; };
  // Always open on the current week (your picks and sims are kept; only the view changes).
  st.week = currentWeek(); st.team = null;
  let pickedWeek = false; // true once you choose a week yourself this visit

  const logo = (t, cls = '') => `<img class="logo ${cls}" src="${T[t].logo}" alt="">`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function calc() {
    const S = computeStandings(resOf);
    const tb = tiebreaker(S);
    const regDone = D.games.every(g => resOf(g));
    const br = regDone ? bracket(tb.confOrder, st.po) : null;
    const dord = draftOrder(S, tb.confOrder, br);
    return { S, tb, regDone, br, dord };
  }

  /* ---------- game cards ---------- */
  const fmtDate = d => new Date(d).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const fmtDay = d => new Date(d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  function gameCard(g, S, opts = {}) {
    const r = opts.res !== undefined ? opts.res : resOf(g);
    const locked = r && r.src === 'real';
    const hw = r && r.hs > r.as, aw = r && r.as > r.hs, tie = r && r.hs === r.as;
    const tag = !r ? '' : locked ? '<span class="tag final">Final</span>' : tie && r.src !== 'user' ? '<span class="tag tie">Tie</span>' : tie ? '' :
      r.src === 'sim' ? '<span class="tag sim">Sim</span>' : '<span class="tag user">Your pick</span>';
    const row = (t, score, won, side) => `
      <div class="gr ${r ? (won ? 'won' : tie ? 'tied' : 'lost') : ''}">
        ${opts.seedOf ? `<span class="seed">${opts.seedOf[t] || ''}</span>` : ''}
        <button class="pick" data-act="pick" data-g="${g.id || g.key}" data-t="${t}" ${locked ? 'disabled' : ''} aria-label="Pick ${T[t].name} to win">
          ${logo(t)}<span class="tn">${opts.short ? t : T[t].nick}</span><span class="tr num">${S ? recStr(S[t].all) : ''}</span>
        </button>
        <input class="sc num" type="number" min="0" max="99" inputmode="numeric" id="sc-${g.id || g.key}-${side}"
          data-act="score" data-g="${g.id || g.key}" data-side="${side}" value="${r ? score : ''}" ${locked ? 'disabled' : ''} aria-label="${T[t].name} score">
      </div>`;
    const head = opts.head || (g.d ? fmtDate(g.d) : '');
    return `<div class="gc">
      <div class="gc-h"><span>${esc(head)}${g.n && !opts.head ? ' · Neutral site' : ''}</span>
        <span style="display:flex;gap:6px;align-items:center">${tag}${!locked && !opts.seedOf ? `<button class="tiebtn" data-act="tie" data-g="${g.id}" aria-pressed="${!!(tie && r.src === 'user')}" title="Make this game a tie">Tie</button>` : ''}${r && !locked ? `<button class="clr" data-act="clear" data-g="${g.id || g.key}">clear</button>` : ''}</span></div>
      ${row(g.a, r && r.as, aw, 'a')}
      ${row(g.h, r && r.hs, hw, 'h')}
    </div>`;
  }

  /* ---------- side panel ---------- */
  function picture(c) {
    const { S, tb } = c;
    const conf = cf => {
      const o = tb.confOrder[cf];
      const rows = o.slice(0, 11).map((t, i) => `
        <tr class="click ${i === 6 ? 'cut' : ''}" data-act="team" data-t="${t}">
          <td><span class="tcell"><span class="sd">${i < 7 ? i + 1 : ''}</span>${logo(t, 'sm')}<b>${t}</b>
            ${i < 4 ? '<span class="clinch">DIV</span>' : i < 7 ? '<span class="clinch">WC</span>' : ''}</span></td>
          <td class="num">${recStr(S[t].all)}</td><td class="num">${recStr(S[t].conf)}</td><td class="num">${recStr(S[t].div)}</td>
          <td class="num">${(S[t].pf - S[t].pa > 0 ? '+' : '') + (S[t].pf - S[t].pa)}</td></tr>`).join('');
      return `<div class="conf-h">${cf}</div>
        <table class="st"><thead><tr><th>Seed</th><th>W-L</th><th>Conf</th><th>Div</th><th>Diff</th></tr></thead><tbody>${rows}</tbody></table>`;
    };
    return conf('AFC') + conf('NFC') + `<p class="note">Seeds 1–4 are division leaders, 5–7 wild cards. The line marks the playoff cut; 8–11 are in the hunt. NFL tiebreakers applied (head-to-head, division, common games, conference, strength of victory, strength of schedule).</p>`;
  }
  function divisions(c) {
    const { S, tb } = c;
    return Object.keys(DIVS).map(d => `<div class="div-block"><div class="div-name">${d}</div>
      <table class="st"><thead><tr><th>Team</th><th>W-L</th><th>Pct</th><th>Div</th><th>PF</th><th>PA</th></tr></thead><tbody>
      ${tb.divOrder[d].map(t => `<tr class="click" data-act="team" data-t="${t}"><td><span class="tcell">${logo(t, 'sm')}<b>${T[t].nick}</b></span></td>
        <td class="num">${recStr(S[t].all)}</td><td class="num">${S[t].pct.toFixed(3).replace(/^0/, '')}</td><td class="num">${recStr(S[t].div)}</td>
        <td class="num">${S[t].pf}</td><td class="num">${S[t].pa}</td></tr>`).join('')}
      </tbody></table></div>`).join('');
  }
  /* projected final order: Monte Carlo of the rest of the real season, built with the data (projection.js) */
  function projList() {
    const PJ = window.NFL_PROJ;
    if (!PJ) return '<div class="empty">No projection available.</div>';
    const picks = buildPicks(PJ.order, 1), pc = x => (x >= 0.995 ? '>99%' : x > 0 && x < 0.005 ? '<1%' : Math.round(x * 100) + '%');
    return `<div class="note">Where each pick is likely to land once the season is over: ${PJ.sims.toLocaleString()} simulations of the ${PJ.left} remaining games and the playoffs, from real results only (your picks in the simulator aren't used). Team strength weights recent games more (form halves every ${PJ.half} weeks). Range is the 10th–90th percentile slot.</div>
      <ol class="dorder">${picks.map(p => { const x = PJ.teams[p.orig]; return `<li><span class="pn">${p.no}</span>${logo(p.owner, 'sm')}<span><b>${p.owner}</b>${p.owner !== p.orig ? ` <span class="via">via ${p.orig}</span>` : ''}<span class="tneeds">proj. ${x.w} wins · playoffs ${pc(x.po)}</span></span>
        <span class="why num">avg ${x.mean.toFixed(1)} · ${x.lo === x.hi ? '#' + x.lo : `#${x.lo}–${x.hi}`}<br>${x.p1 >= 0.005 ? `No. 1: ${pc(x.p1)}` : x.top5 >= 0.005 ? `Top 5: ${pc(x.top5)}` : x.top10 >= 0.005 ? `Top 10: ${pc(x.top10)}` : ''}</span></li>`; }).join('')}</ol>
      <div class="note"><button class="btn primary" data-act="to-draft-proj">Use projected order in Mock Draft →</button></div>`;
  }
  function draftList(c, full) {
    const seg = `<div class="note" style="display:flex;align-items:center;gap:8px"><div class="seg" role="group" aria-label="Draft order view"><button data-act="dview" data-v="now" aria-pressed="${st.dview !== 'proj'}">${c.br && c.br.champion ? 'Final' : 'Today'}</button><button data-act="dview" data-v="proj" aria-pressed="${st.dview === 'proj'}">Projected</button></div></div>`;
    if (st.dview === 'proj') return seg + projList();
    return seg + draftList0(c, full);
  }
  function draftList0(c, full) {
    const picks = buildPicks(c.dord.order, 1);
    const final = c.br && c.br.champion;
    return `<div class="note">${final ? '<b>Final</b> 2027 first-round order from your simulated season.' : 'Projected 2027 order if the season ended today, based on the standings shown.'} Ties broken by strength of schedule. Traded picks shown with "via".</div>
      <ol class="dorder">${picks.map(p => `<li><span class="pn">${p.no}</span>${logo(p.owner, 'sm')}<span><b>${full ? T[p.owner].name : p.owner}</b>${p.owner !== p.orig ? ` <span class="via">via ${p.orig}</span>` : ''}${window.NFLDraft ? window.NFLDraft.topNeeds(p.owner) : ''}</span>
        <span class="why num">${recStr(c.S[p.orig].all)}<br>${c.dord.why[p.orig]}</span></li>`).join('')}</ol>
      <div class="note"><button class="btn primary" data-act="to-draft">Use this order in Mock Draft →</button></div>`;
  }
  function sidePanel(c) {
    const tabs = [['picture', 'Playoff Picture'], ['divs', 'Divisions'], ['draft', 'Draft Order']];
    return `<div class="stabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-act="side" data-k="${k}" aria-selected="${st.side === k}">${l}</button>`).join('')}</div>
      ${st.side === 'picture' ? picture(c) : st.side === 'divs' ? divisions(c) : draftList(c)}`;
  }

  /* ---------- main column ---------- */
  function weekNav(c) {
    let h = '';
    for (let w = 1; w <= 18; w++) {
      const gs = D.games.filter(g => g.w === w), n = gs.filter(g => resOf(g)).length;
      h += `<button class="wk ${n === gs.length ? 'full' : n ? 'part' : ''}" data-act="week" data-w="${w}" aria-pressed="${st.week === w && !st.team}">${w}<span class="dot"></span></button>`;
    }
    h += `<button class="wk po ${c.br && c.br.champion ? 'full' : ''}" data-act="week" data-w="PO" aria-pressed="${st.week === 'PO' && !st.team}" ${c.regDone ? '' : 'title="Finish the regular season to unlock the playoffs"'}>Playoffs<span class="dot"></span></button>`;
    return `<div class="weeks" role="group" aria-label="Weeks">${h}</div>`;
  }

  function weekView(c) {
    const { S } = c;
    const w = st.week;
    const gs = D.games.filter(g => g.w === w).sort((a, b) => a.d.localeCompare(b.d));
    const open = gs.filter(g => !resOf(g)).length;
    const byes = TEAMS.filter(t => !gs.some(g => g.h === t || g.a === t));
    let lastDay = '', cards = '';
    for (const g of gs) {
      const day = fmtDay(g.d);
      if (day !== lastDay) { cards += `<div class="day">${day}</div>`; lastDay = day; }
      cards += gameCard(g, S);
    }
    return `<div class="toolbar"><h1>Week ${w}<small>${gs.length} games · ${open ? open + ' left to decide' : 'all results in'}${byes.length ? ' · Bye: ' + byes.join(', ') : ''}</small></h1>
        <button class="btn" data-act="clear-week" ${gs.some(g => st.res[g.id]) ? '' : 'disabled'}>Clear week</button>
        <button class="btn primary" data-act="sim-week" ${open ? '' : 'disabled'}>Simulate Rest of Week ${w}</button>
        ${w < 18 ? `<button class="btn" data-act="week" data-w="${w + 1}">Week ${w + 1} →</button>` : `<button class="btn" data-act="week" data-w="PO" ${c.regDone ? '' : 'disabled'}>Playoffs →</button>`}
      </div>
      <div class="games">${cards}</div>`;
  }

  function teamView(c) {
    const t = st.team, { S } = c;
    const gs = D.games.filter(g => g.h === t || g.a === t).sort((a, b) => a.w - b.w);
    const byeW = [...Array(18)].map((_, i) => i + 1).find(w => !gs.some(g => g.w === w));
    let cards = '';
    for (let w = 1; w <= 18; w++) {
      const g = gs.find(x => x.w === w);
      if (!g) { cards += `<div class="gc"><div class="gc-h"><span>Week ${w}</span></div><div class="empty">Bye week</div></div>`; continue; }
      cards += gameCard(g, S, { head: `Week ${w} · ${fmtDate(g.d)}` });
    }
    const open = gs.filter(g => !resOf(g)).length;
    return `<div class="toolbar"><h1 style="display:flex;align-items:center;gap:10px">${logo(t, 'lg')}<span>${T[t].name}<small>${recStr(S[t].all)} · ${T[t].div} · Bye: Week ${byeW || '—'} · ${open} games left</small></span></h1>
        <button class="btn" data-act="team" data-t="">Show all teams</button>
        <button class="btn primary" data-act="sim-team" ${open ? '' : 'disabled'}>Simulate ${t}'s remaining games</button></div>
      <div class="games">${cards}</div>`;
  }

  function playoffView(c) {
    if (!c.regDone) {
      const left = D.games.filter(g => !resOf(g)).length;
      return `<div class="toolbar"><h1>Playoffs<small>${left} regular-season games still need a result.</small></h1>
        <button class="btn primary" data-act="sim-season">Simulate Rest of Regular Season</button></div>
        <div class="panel empty">The bracket appears once all 272 regular-season games have a result. Pick them yourself or simulate the rest.</div>`;
    }
    const br = c.br, { S } = c;
    const by = (conf, round) => br.games.filter(g => g.conf === conf && g.round === round);
    const card = g => gameCard({ id: g.key, h: g.h, a: g.a, n: g.n }, S, { res: g.res ? Object.assign({ src: g.res.src }, g.res) : null, seedOf: br.seedOf, head: `${ROUND_NAME[g.round]}` });
    const confBlock = cf => `<div class="conf-bracket"><h2>${cf} Bracket</h2><div class="bracket">
        <div class="bcol"><h3>Wild Card</h3><div class="bye">${logo(br.seeds[cf][0], 'sm')}<b>1. ${T[br.seeds[cf][0]].name}</b> — first-round bye</div>${by(cf, 'WC').map(card).join('')}</div>
        <div class="bcol"><h3>Divisional</h3>${by(cf, 'DIV').map(card).join('') || '<div class="bye">Decide the Wild Card games</div>'}</div>
        <div class="bcol"><h3>${cf} Championship</h3>${by(cf, 'CONF').map(card).join('') || '<div class="bye">Decide the Divisional games</div>'}</div>
      </div></div>`;
    const champ = br.champion;
    const left = br.games.filter(g => !g.res).length + (br.sb ? 0 : 1);
    return `<div class="toolbar"><h1>Playoffs<small>Click a team to advance it, type a score, or simulate.</small></h1>
        <button class="btn" data-act="clear-po" ${Object.keys(st.po).length ? '' : 'disabled'}>Clear playoffs</button>
        <button class="btn" data-act="sim-round" ${champ ? 'disabled' : ''}>Simulate next round</button>
        <button class="btn primary" data-act="sim-po" ${champ ? 'disabled' : ''}>Simulate Playoffs</button></div>
      ${confBlock('AFC')}${confBlock('NFC')}
      <div class="conf-bracket"><h2>Super Bowl LXI <span class="muted" style="font-size:14px;font-weight:600;letter-spacing:0">SoFi Stadium · Inglewood, Calif.</span></h2>
        <div class="sb"><div>${br.sb ? card(br.sb) : '<div class="bye">Decide both conference championships</div>'}</div>
        ${champ ? `<div class="champ" style="background:linear-gradient(120deg,${T[champ].c1},${T[champ].c1} 55%,${T[champ].c2})"><img src="${T[champ].logo}" alt="">
          <div><div class="k">Super Bowl LXI Champion</div><div class="n">${T[champ].name}</div>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="side" data-k="draft">See final draft order</button>
          <button class="btn sm primary" data-act="to-draft">Use draft order in Mock Draft →</button></div></div></div>` : ''}
        </div></div>`;
  }

  function railHtml(c) {
    return `<button class="rail-all" data-act="team" data-t="" aria-pressed="${!st.team}">All teams</button>` +
      Object.entries(DIVS).map(([d, ts]) => `<div class="rail-div">${d}</div>` + c.tb.divOrder[d].map(t =>
        `<button class="rail-team" data-act="team" data-t="${t}" aria-pressed="${st.team === t}" title="${T[t].name}">${logo(t, 'sm')}<span class="tname">${T[t].nick}</span><span class="rec num">${recStr(c.S[t].all)}</span></button>`).join('')).join('');
  }

  const root = document.getElementById('view-season');
  function render() {
    const c = calc();
    if (st.week === 'PO' && !c.regDone && !st.team) {/* show prompt */}
    const left = D.games.filter(g => !resOf(g)).length;
    const main = st.team ? teamView(c) : st.week === 'PO' ? playoffView(c) : weekView(c);
    const realLeft = D.games.filter(g => !g.f).length;
    root.innerHTML = `
      <div class="banner"><p><b>2026 NFL season</b> · ${live.at ? `live results from ESPN, checked ${live.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : `real results through ${D.asOf.replace(/(\d+)-(\d+)-(\d+)/, (m, y, mo, d) => new Date(y, mo - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }))}`} (${272 - realLeft} games final). Pick winners, enter scores, or let the model play it out. ${left ? `${left} games left to decide.` : 'Regular season complete.'}</p>
        <button class="btn" data-act="reset">Reset to real results</button>
        <button class="btn primary" data-act="sim-season" ${left ? '' : 'disabled'}>Simulate Rest of Regular Season</button></div>
      ${weekNav(c)}
      <div class="season" style="margin-top:12px">
        <aside class="panel rail" aria-label="Teams">${railHtml(c)}</aside>
        <div style="min-width:0">${main}</div>
        <aside class="panel side" aria-label="Standings">${sidePanel(c)}</aside>
      </div>`;
    save();
    const champ = c.br && c.br.champion;
    if (champ && c.br.sb) {
      const key = c.br.sb.key + ':' + champ;
      if (st.celebrated !== key) {
        st.celebrated = key; save();
        if (!root.hidden && !root.closest('[hidden]')) { const t = T[champ]; window.NFLApp.confetti([t.c1, t.c2, t.c1, t.c2, '#ffffff']); }
      }
    } else if (st.celebrated) { st.celebrated = null; save(); }
  }

  /* ---------- actions ---------- */
  const gameById = id => D.games.find(g => g.id === id);
  function poGame(key) { const c = calc(); return c.br && c.br.games.find(g => g.key === key); }
  function setResult(id, r) {
    const g = gameById(id);
    if (g) { if (r) st.res[id] = r; else delete st.res[id]; return; }
    if (r) st.po[id] = r; else delete st.po[id];
    prunePO();
  }
  /* drop playoff results that no longer match the bracket */
  function prunePO() {
    for (let i = 0; i < 5; i++) {
      const c = calc();
      if (!c.br) { st.po = {}; return; }
      const valid = new Set(c.br.games.map(g => g.key));
      const before = Object.keys(st.po).length;
      Object.keys(st.po).forEach(k => { if (!valid.has(k)) delete st.po[k]; });
      if (Object.keys(st.po).length === before) return;
    }
  }
  function simGames(list) { list.forEach(g => { if (!resOf(g)) st.res[g.id] = Object.assign(genScore(g.h, g.a, g.n), { src: 'sim' }); }); prunePO(); }
  function simPlayoffRound() {
    const c = calc();
    if (!c.br) return false;
    const open = c.br.games.filter(g => !g.res);
    if (!open.length) return false;
    const order = ['WC', 'DIV', 'CONF', 'SB'];
    const r = order.find(x => open.some(g => g.round === x));
    open.filter(g => g.round === r).forEach(g => (st.po[g.key] = Object.assign(genScore(g.h, g.a, g.n, { noTie: true }), { src: 'sim' })));
    return true;
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'INPUT') return;
    const a = b.dataset.act;
    if (a === 'week') { pickedWeek = true; st.week = b.dataset.w === 'PO' ? 'PO' : +b.dataset.w; st.team = null; render(); window.scrollTo({ top: 0 }); return; }
    if (a === 'team') { st.team = b.dataset.t || null; render(); return; }
    if (a === 'side') { st.side = b.dataset.k; render(); return; }
    if (a === 'dview') { st.dview = b.dataset.v; render(); return; }
    if (a === 'to-draft-proj') { window.NFLDraft.useProjected(); window.NFLApp.show('draft'); return; }
    if (a === 'pick') {
      const id = b.dataset.g, t = b.dataset.t;
      const g = gameById(id) || poGame(id);
      const cur = g.f ? null : (gameById(id) ? st.res[id] : st.po[id]);
      const curW = cur && (cur.hs > cur.as ? g.h : cur.as > cur.hs ? g.a : null);
      if (curW === t && cur.src === 'user') setResult(id, null);
      else setResult(id, Object.assign(genScore(g.h, g.a, g.n, { winner: t, noTie: true }), { src: 'user' }));
      render(); return;
    }
    if (a === 'clear') { setResult(b.dataset.g, null); render(); return; }
    if (a === 'tie') {
      const g = gameById(b.dataset.g), cur = st.res[g.id];
      if (cur && cur.src === 'user' && cur.hs === cur.as) setResult(g.id, null);
      else setResult(g.id, Object.assign(genTie(g.h, g.a), { src: 'user' }));
      render(); return;
    }
    if (a === 'sim-week') { simGames(D.games.filter(g => g.w === st.week)); render(); return; }
    if (a === 'sim-team') { simGames(D.games.filter(g => g.h === st.team || g.a === st.team)); render(); return; }
    if (a === 'sim-season') { simGames(D.games); if (!st.team) st.week = 'PO'; render(); window.NFLApp.toast('Regular season simulated'); return; }
    if (a === 'clear-week') { D.games.filter(g => g.w === st.week).forEach(g => delete st.res[g.id]); prunePO(); render(); return; }
    if (a === 'reset') { st.res = {}; st.po = {}; st.week = currentWeek(); st.team = null; render(); window.NFLApp.toast('Back to real results only'); return; }
    if (a === 'sim-round') { simPlayoffRound(); render(); return; }
    if (a === 'sim-po') { while (simPlayoffRound()); render(); const c = calc(); if (c.br.champion) window.NFLApp.toast(`${T[c.br.champion].name} win Super Bowl LXI`); return; }
    if (a === 'clear-po') { st.po = {}; render(); return; }
    if (a === 'to-draft') { const c = calc(); window.NFLDraft.useSeasonOrder(c.dord.order, !!(c.br && c.br.champion)); window.NFLApp.show('draft'); return; }
  });
  root.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.act !== 'score') return;
    const id = el.dataset.g;
    const other = root.querySelector(`#sc-${CSS.escape(id)}-${el.dataset.side === 'h' ? 'a' : 'h'}`);
    const v = el.value === '' ? null : Math.max(0, Math.min(99, parseInt(el.value, 10)));
    const o = other && other.value !== '' ? parseInt(other.value, 10) : null;
    const isPO = !gameById(id);
    if (v == null && o == null) { setResult(id, null); render(); return; }
    if (v == null || o == null) return; // wait for the other box
    const r = el.dataset.side === 'h' ? { hs: v, as: o } : { hs: o, as: v };
    if (isPO && r.hs === r.as) { window.NFLApp.toast('Playoff games cannot end in a tie'); return; }
    setResult(id, Object.assign(r, { src: 'user' }));
    render();
    const nxt = root.querySelector(`#sc-${CSS.escape(id)}-${el.dataset.side}`);
    if (nxt) nxt.blur();
  });

  /* ---------- live results: pull finals from ESPN when the page is allowed to reach it ---------- */
  const live = { at: null, ok: null };
  async function liveUpdate() {
    const now = Date.now();
    const weeks = [...new Set(D.games.filter(g => !g.f && new Date(g.d).getTime() < now).map(g => g.w))];
    if (!weeks.length) { live.at = new Date(); live.ok = true; return; }
    let changed = 0;
    try {
      for (const w of weeks) {
        const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=${w}&limit=100`);
        if (!r.ok) throw new Error('http ' + r.status);
        const j = await r.json();
        for (const e of j.events || []) {
          if (!e.status || !e.status.type || !e.status.type.completed) continue;
          const g = D.games.find(x => x.id === e.id);
          if (!g || g.f) continue;
          const c = e.competitions[0].competitors;
          const h = c.find(x => x.homeAway === 'home'), a = c.find(x => x.homeAway === 'away');
          g.hs = +h.score; g.as = +a.score; g.f = 1;
          delete st.res[g.id]; // a real final replaces any pick you made
          changed++;
        }
      }
      live.at = new Date(); live.ok = true;
      const cw = currentWeek();
      if (changed && !pickedWeek && !st.team && st.week !== cw) { st.week = cw; window.NFLApp.toast(`Week ${cw - 1} is complete. Showing Week ${cw}.`); }
      if (changed) { prunePO(); window.NFLApp.toast(`${changed} new final score${changed > 1 ? 's' : ''} from ESPN`); }
      if (!root.hidden) render();
    } catch (err) { live.ok = false; } // blocked (e.g. inside the claude.ai viewer) or offline: keep the built-in results
  }
  liveUpdate();
  setInterval(() => { if (!document.hidden) liveUpdate(); }, 5 * 60 * 1000);
  /* For the Off-Season GM: finish everything not yet decided (regular season, then playoffs). */
  function simAll() { simGames(D.games); while (simPlayoffRound()); save(); }
  window.NFLSeason = { render, calc, simAll, games: () => D.games, resOf };
})();
