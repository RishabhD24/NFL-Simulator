/* Madden-style depth chart: position cards laid out in formation on a field.
   Defense on top, the line of scrimmage in the middle, offense below, special teams underneath.
   Shared by the Mock Draft room and the Off-Season GM. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // [column, row] on a 9-column field. Defense rows 1-3 (row 3 is on the line), offense rows 1-3 (row 1 is on the line).
  const OFF = { WR1: [1, 1], SLOT: [2, 2], LT: [3, 1], LG: [4, 1], C: [5, 1], RG: [6, 1], RT: [7, 1], TE: [8, 1], WR2: [9, 1], QB: [5, 2], FB: [4, 3], RB: [5, 3] };
  const DEF43 = { FS: [3, 1], SS: [7, 1], LCB: [1, 2], NB: [2, 2], WLB: [4, 2], MLB: [5, 2], SLB: [6, 2], RCB: [9, 2], LDE: [3, 3], LDT: [4, 3], NT: [5, 3], RDT: [6, 3], RDE: [7, 3], LOLB: [4, 2], ROLB: [6, 2], LILB: [4, 2], RILB: [6, 2] };
  const DEF34 = { FS: [3, 1], SS: [7, 1], LCB: [1, 2], NB: [2, 2], LILB: [4, 2], MLB: [5, 2], RILB: [6, 2], RCB: [9, 2], WLB: [2, 3], LDE: [4, 3], NT: [5, 3], RDE: [6, 3], SLB: [8, 3], LOLB: [2, 3], ROLB: [8, 3], LDT: [4, 3], RDT: [6, 3] };
  // official team colors: primary (offense), secondary (defense), third (special teams)
  const TC = { ARI: ['#97233F', '#000000', '#FFB612'], ATL: ['#A71930', '#000000', '#A5ACAF'], BAL: ['#241773', '#000000', '#9E7C0C'], BUF: ['#00338D', '#C60C30', '#FFFFFF'],
    CAR: ['#0085CA', '#101820', '#BFC0BF'], CHI: ['#0B162A', '#C83803', '#FFFFFF'], CIN: ['#FB4F14', '#000000', '#FFFFFF'], CLE: ['#311D00', '#FF3C00', '#FFFFFF'],
    DAL: ['#003594', '#041E42', '#869397'], DEN: ['#FB4F14', '#002244', '#FFFFFF'], DET: ['#0076B6', '#B0B7BC', '#000000'], GB: ['#203731', '#FFB612', '#FFFFFF'],
    HOU: ['#03202F', '#A71930', '#FFFFFF'], IND: ['#002C5F', '#A2AAAD', '#FFFFFF'], JAX: ['#006778', '#101820', '#D7A22A'], KC: ['#E31837', '#FFB81C', '#FFFFFF'],
    LV: ['#000000', '#A5ACAF', '#FFFFFF'], LAC: ['#0080C6', '#FFC20E', '#FFFFFF'], LAR: ['#003594', '#FFA300', '#FFFFFF'], MIA: ['#008E97', '#FC4C02', '#005778'],
    MIN: ['#4F2683', '#FFC62F', '#FFFFFF'], NE: ['#002244', '#C60C30', '#B0B7BC'], NO: ['#D3BC8D', '#101820', '#FFFFFF'], NYG: ['#0B2265', '#A71930', '#A5ACAF'],
    NYJ: ['#125740', '#000000', '#FFFFFF'], PHI: ['#004C54', '#A5ACAF', '#000000'], PIT: ['#101820', '#FFB612', '#A5ACAF'], SF: ['#AA0000', '#B3995D', '#000000'],
    SEA: ['#002244', '#69BE28', '#A5ACAF'], TB: ['#D50A0A', '#34302B', '#FF7900'], TEN: ['#0C2340', '#4B92DB', '#C8102E'], WSH: ['#5A1414', '#FFB612', '#FFFFFF'] };
  const ink = hex => { const n = parseInt(hex.slice(1), 16), L = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return L > 0.6 ? '#0b1220' : '#ffffff'; };
  const teamVars = t => { const c = TC[t]; if (!c) return ''; return `--fd-off:${c[0]};--fd-off-ink:${ink(c[0])};--fd-def:${c[1]};--fd-def-ink:${ink(c[1])};--fd-stc:${c[2]};--fd-stc-ink:${ink(c[2])}`; };
  const ovrCls = v => v >= 85 ? 'hi' : v >= 75 ? 'mid' : v >= 65 ? 'lo' : 'xlo';
  /* card: { id, label, start: {html, ovr}, backups: [{html, ovr}], badge, act: 'data-… attrs', sel } */
  function card(c, pos, side) {
    const at = pos ? `style="--c:${pos[0]};--r:${pos[1]}"` : '';
    const pl = (p, k) => `<div class="fd-p ${k ? 'bk' : 'st'}"><span class="fd-n">${p.html}</span>${p.ovr != null ? `<span class="fd-o ${ovrCls(p.ovr)}">${p.ovr}</span>` : ''}</div>`;
    return `<div class="fd-card ${side} ${c.sel ? 'sel' : ''}" ${at}>
      <${c.act ? 'button' : 'div'} class="fd-lab" ${c.act || ''}>${esc(c.label)}${c.badge || ''}</${c.act ? 'button' : 'div'}>
      ${c.start ? pl(c.start, 0) : '<div class="fd-p st"><span class="fd-n fd-empty">Open</span></div>'}
      ${(c.backups || []).map((p, k) => pl(p, k + 1)).join('')}</div>`;
  }
  function render(o) {
    const D = o.scheme === '3-4' ? DEF34 : DEF43;
    const side = (cards, map, cls) => cards.filter(Boolean).map(c => card(c, map[c.id], cls)).join('');
    return `<div class="fd-wrap"><div class="fd" style="${teamVars(o.team)}">
      <div class="fd-unit-h"><span>Defense</span>${o.defName ? `<span class="fd-sub">${esc(o.defName)}</span>` : ''}</div>
      <div class="fd-grid def">${side(o.defense, D, 'def')}</div>
      <div class="fd-los" aria-hidden="true"></div>
      <div class="fd-grid off">${side(o.offense, OFF, 'off')}</div>
      <div class="fd-unit-h"><span>Offense</span>${o.offName ? `<span class="fd-sub">${esc(o.offName)}</span>` : ''}</div>
      <div class="fd-st"><div class="fd-unit-h"><span>Special teams</span></div><div class="fd-strow">${(o.st || []).filter(Boolean).map(c => card(c, null, 'stc')).join('')}</div></div>
    </div></div>`;
  }
  /* split one position's depth list over several on-field spots: starters first, then backups round-robin */
  function spread(list, ids, nBack = 2) {
    const n = ids.length, out = ids.map((id, i) => ({ id, start: list[i] || null, backups: [] }));
    list.slice(n).forEach((p, j) => { const c = out[j % n]; if (c.backups.length < nBack) c.backups.push(p); });
    return out;
  }
  const short = n => { const p = String(n || '').split(' '); if (p.length < 2) return n; const suf = /^(Jr\.?|Sr\.?|II|III|IV|V)$/i.test(p[p.length - 1]) ? ' ' + p.pop() : ''; return p[0][0] + '. ' + p.slice(1).join(' ') + suf; };
  window.NFLField = { render, spread, esc, short, colors: TC };
})();
