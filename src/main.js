/* App shell: tabs, hash routing, toast */
(function () {
  let tt = null;
  const toastEl = document.getElementById('toast');
  function toast(m) { toastEl.textContent = m; toastEl.hidden = false; clearTimeout(tt); tt = setTimeout(() => (toastEl.hidden = true), 2600); }
  function show(tab, fromHash) {
    if (!['season', 'draft', 'gm'].includes(tab)) tab = 'season';
    document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    document.getElementById('view-season').hidden = tab !== 'season';
    document.getElementById('view-draft').hidden = tab !== 'draft';
    document.getElementById('view-gm').hidden = tab !== 'gm';
    if (tab === 'season') { window.NFLDraft.pause(); window.NFLSeason.render(); } else if (tab === 'gm') { window.NFLDraft.pause(); window.NFLGM.render(); } else window.NFLDraft.render();
    if (!fromHash && location.hash !== '#' + tab) { try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; } }
    window.scrollTo({ top: 0 });
  }
  function confetti(colors) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
    document.body.appendChild(cv);
    const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const parts = [];
    const burst = (x, y, n, dir) => { for (let i = 0; i < n; i++) { const a = dir + (Math.random() - .5) * 1.3, v = 9 + Math.random() * 11;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 7, h: 9 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
        c: colors[i % colors.length], life: 0, wob: Math.random() * 6 }); } };
    burst(0, H * .75, 110, -Math.PI / 3);
    burst(W, H * .75, 110, -Math.PI * 2 / 3);
    burst(W / 2, H * .55, 90, -Math.PI / 2);
    const t0 = performance.now();
    (function frame(t) {
      const el = t - t0;
      ctx.clearRect(0, 0, W, H);
      parts.forEach(p => {
        p.vy += .32; p.vx *= .985; p.vy *= .985; p.x += p.vx + Math.sin(p.wob + el / 180) * .6; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, el - 2200) / 900);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1); ctx.restore();
      });
      if (el < 3100) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  window.NFLApp = { toast, show, confetti };
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
  window.addEventListener('hashchange', () => show(location.hash.slice(1), true));
  show(location.hash.slice(1) || 'season', true);
})();
