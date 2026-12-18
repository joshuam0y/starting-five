/* Motion layer: small interactions added on top of the existing UI, no page code changed.
   toggle squash (settings switches) | hold to confirm (tournament QUIT, rivalry RESET) | magnetic gold buttons
   tap pill glide (segmented controls and tab rows) | skeleton handoff ("Loading..." placeholders)
   button to progress (profile SAVE, any [data-progress]) | origin aware Menu | search expand (top bar)
   velocity tilt (main menu tiles, Menu tiles) | liquid heart (favorite a player on his card).
   Everything is progressive: if this file fails, the site works the same. Reduced motion turns the movement off. */
(function () {
  'use strict';
  const UI = window.UI || {};
  const doc = document, root = doc.documentElement;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia && matchMedia('(pointer: fine)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const raf = fn => requestAnimationFrame(fn);
  const M = UI.motion = {};

  /* ---------- 1. toggle squash: the knob squashes as it slides to the other side ---------- */
  doc.addEventListener('click', e => {
    const sw = e.target.closest && e.target.closest('.gs-sw');
    if (!sw || reduce) return;
    const knob = sw.querySelector('i');
    if (!knob || !knob.animate) return;
    const before = knob.getBoundingClientRect().left;
    raf(() => {
      const dx = before - knob.getBoundingClientRect().left;
      knob.animate([
        { transform: `translateX(${dx}px) scale(1, 1)` },
        { transform: `translateX(${dx * 0.45}px) scale(1.35, .72)`, offset: 0.35 },
        { transform: 'translateX(0) scale(.88, 1.12)', offset: 0.72 },
        { transform: 'translateX(0) scale(1, 1)' }
      ], { duration: 420, easing: 'cubic-bezier(.3, .7, .4, 1)' });
    });
  }, true);
  doc.addEventListener('pointerdown', e => { const sw = e.target.closest && e.target.closest('.gs-sw'); if (sw) sw.classList.add('mo-press'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => doc.addEventListener(t, () => doc.querySelectorAll('.gs-sw.mo-press').forEach(s => s.classList.remove('mo-press')), true));

  /* ---------- 2. hold to confirm: a plain tap explains, holding fills the button and confirms ---------- */
  const HOLD_SEL = '#tnQuit, #vsRivalReset, [data-hold]', HOLD_MS = 850;
  let hold = null;
  const holdReset = () => {
    if (!hold) return;
    clearTimeout(hold.t);
    hold.b.classList.remove('mo-holding');
    hold.b.style.removeProperty('--mo-hold');
    hold = null;
  };
  doc.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest(HOLD_SEL);
    if (!b || b.disabled || e.button > 0) return;
    holdReset();
    b.classList.add('mo-hold');
    b.style.setProperty('--mo-hold', HOLD_MS + 'ms');
    b.classList.add('mo-holding');
    hold = { b, t: setTimeout(() => {
      const btn = b;
      holdReset();
      btn.classList.add('mo-held'); btn._moJust = true;
      setTimeout(() => { btn._moJust = false; }, 700);
      setTimeout(() => btn.classList.remove('mo-held'), 500);
      if (navigator.vibrate) navigator.vibrate(18);
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
      ev.moHeld = true;
      const conf = window.confirm;
      window.confirm = () => true;          // the hold is the confirmation
      try { btn.dispatchEvent(ev); } finally { window.confirm = conf; }
    }, HOLD_MS) };
  });
  ['pointerup', 'pointercancel'].forEach(t => doc.addEventListener(t, holdReset, true));
  doc.addEventListener('pointerout', e => { if (hold && e.target === hold.b && !hold.b.contains(e.relatedTarget)) holdReset(); }, true);
  doc.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest(HOLD_SEL);
    if (!b || e.moHeld || e.detail === 0) return;   // keyboard clicks keep the normal confirm box
    e.preventDefault(); e.stopImmediatePropagation();
    if (b._moJust) return;                          // the release right after a finished hold
    b.classList.add('mo-hold');
    b.classList.remove('mo-hint'); void b.offsetWidth; b.classList.add('mo-hint');
    clearTimeout(b._moHint); b._moHint = setTimeout(() => b.classList.remove('mo-hint'), 1400);
  }, true);
  doc.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest(HOLD_SEL)) e.preventDefault(); });

  /* ---------- 3. magnetic gold buttons (mouse only) ---------- */
  if (fine && !reduce) {
    let mag = null;
    doc.addEventListener('pointermove', e => {
      const b = e.target.closest && e.target.closest('.btn-gold:not(:disabled)');
      if (mag && mag !== b) { mag.style.translate = ''; mag.classList.remove('mo-mag'); mag = null; }
      if (!b) return;
      const r = b.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      mag = b; b.classList.add('mo-mag');
      b.style.translate = `${(clamp(x, -1, 1) * 6).toFixed(1)}px ${(clamp(y, -1, 1) * 4).toFixed(1)}px`;
    }, { passive: true });
    doc.addEventListener('pointerleave', () => { if (mag) { mag.style.translate = ''; mag = null; } });
  }

  /* ---------- 4. tap pill glide: one pill slides between the options ---------- */
  const GLIDE = [['.gs-seg', 'fill'], ['.sc-seg', 'fill'], ['.nm-tabs', 'line'], ['.pk-tabs', 'line']];
  const ro = window.ResizeObserver ? new ResizeObserver(list => list.forEach(x => placePill(x.target))) : null;
  function placePill(c) {
    const pill = c._moPill, on = c.querySelector(':scope > .on');
    if (!pill) return;
    if (!on || !on.offsetWidth) { pill.style.opacity = '0'; return; }
    pill.style.opacity = '1';
    const line = c.classList.contains('mo-line');
    pill.style.transform = `translate(${on.offsetLeft}px, ${line ? 0 : on.offsetTop}px)`;
    pill.style.width = on.offsetWidth + 'px';
    pill.style.height = line ? '' : on.offsetHeight + 'px';
  }
  function glide(c, kind) {
    if (c._moPill) return;
    const pill = doc.createElement('span');
    pill.className = 'mo-pill'; pill.setAttribute('aria-hidden', 'true');
    c._moPill = pill;
    c.classList.add('mo-glide', kind === 'line' ? 'mo-line' : 'mo-fill');
    c.insertBefore(pill, c.firstChild);
    placePill(c);
    raf(() => raf(() => c.classList.add('mo-glide-ready')));
    new MutationObserver(() => placePill(c)).observe(c, { attributes: true, subtree: true, attributeFilter: ['class'] });
    if (ro) ro.observe(c);
  }
  addEventListener('resize', () => doc.querySelectorAll('.mo-glide').forEach(placePill));

  /* ---------- 5. skeleton handoff: "Loading..." becomes shimmer bars, then the content fades in ---------- */
  const LOAD_RE = /^\s*Loading[\w\s,]*(\.\.\.|\u2026)\s*$/;
  function skel(el) {
    if (el._moSkel || el.childElementCount || !LOAD_RE.test(el.textContent)) return;
    const txt = el.textContent.trim();
    el._moSkel = true;
    el.classList.add('mo-skel');
    el.setAttribute('aria-busy', 'true');
    el.innerHTML = `<span class="mo-sr">${txt.replace(/[<&]/g, '')}</span><i></i><i></i><i></i>`;
    // the same element gets its real content later
    const mo = new MutationObserver(() => {
      if (el.querySelector(':scope > .mo-sr')) return;
      mo.disconnect(); el._moSkel = false;
      el.classList.remove('mo-skel'); el.removeAttribute('aria-busy');
      handIn(el);
    });
    mo.observe(el, { childList: true });
  }
  function handIn(el) { if (reduce || !el.classList) return; el.classList.remove('mo-in'); void el.offsetWidth; el.classList.add('mo-in'); setTimeout(() => el.classList.remove('mo-in'), 600); }

  /* ---------- 6. button to progress: the button fills like a bar while it works, then checks ---------- */
  const PROG_SEL = '#meSave, [data-progress]';
  doc.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest(PROG_SEL);
    if (!b) return;
    setTimeout(() => {
      if (!b.disabled) return;                 // nothing async started
      b.classList.remove('mo-done'); b.classList.add('mo-prog');
      if (!b._moProgObs) {
        b._moProgObs = new MutationObserver(() => {
          if (b.disabled || !b.classList.contains('mo-prog')) return;
          b.classList.remove('mo-prog'); b.classList.add('mo-done');
          setTimeout(() => b.classList.remove('mo-done'), 1100);
        });
        b._moProgObs.observe(b, { attributes: true, attributeFilter: ['disabled'] });
      }
    }, 0);
  });

  /* ---------- 7. origin aware Menu: the panel grows out of the Menu button ---------- */
  function menu(d) {
    if (d._moMenu) return;
    d._moMenu = true;
    d.addEventListener('toggle', () => {
      const list = d.querySelector('.navmore-list'), sum = d.querySelector('summary');
      if (!list || !sum) return;
      if (!d.open) { list.classList.remove('mo-open'); return; }
      const s = sum.getBoundingClientRect(), l = list.getBoundingClientRect();
      list.style.setProperty('--mo-ox', Math.round(s.left + s.width / 2 - l.left) + 'px');
      list.classList.remove('mo-open'); void list.offsetWidth; list.classList.add('mo-open');
    });
  }

  /* ---------- 8. search expand: a search icon in the top bar opens into a player search ---------- */
  function search() {
    const bar = doc.querySelector('.topbar');
    if (!bar || bar.querySelector('.mo-sx') || typeof UI.playerSearch !== 'function') return;
    const btn = doc.createElement('button');
    btn.type = 'button'; btn.className = 'mo-sx'; btn.setAttribute('aria-label', 'Search players'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21"/></svg>';
    const box = doc.createElement('div');
    box.className = 'mo-sx-box'; box.hidden = true;
    const chip = bar.querySelector('#userchip');
    bar.insertBefore(btn, chip || null);
    bar.appendChild(box);
    let built = false;
    const close = () => {
      if (!bar.classList.contains('mo-sx-on')) return;
      bar.classList.remove('mo-sx-on'); btn.setAttribute('aria-expanded', 'false');
      setTimeout(() => { if (!bar.classList.contains('mo-sx-on')) box.hidden = true; }, reduce ? 0 : 260);
    };
    const open = () => {
      if (!built) { UI.playerSearch(box, { placeholder: 'Search any player' }); built = true; }
      const b = bar.getBoundingClientRect(), r = btn.getBoundingClientRect(), wm = bar.querySelector('.wordmark');
      const left = wm ? wm.getBoundingClientRect().right + 12 : b.left + 12;
      box.style.setProperty('--sx-r', Math.round(b.right - r.right) + 'px');
      box.style.setProperty('--sx-w', Math.round(Math.min(560, r.right - left)) + 'px');
      box.style.setProperty('--sx-w0', Math.round(r.width) + 'px');
      box.hidden = false; void box.offsetWidth;
      bar.classList.add('mo-sx-on'); btn.setAttribute('aria-expanded', 'true');
      const inp = box.querySelector('input');
      if (inp) setTimeout(() => inp.focus(), reduce ? 0 : 120);
    };
    btn.addEventListener('click', e => { e.stopPropagation(); bar.classList.contains('mo-sx-on') ? close() : open(); });
    doc.addEventListener('click', e => { if (!box.contains(e.target) && e.target !== btn) close(); });
    doc.addEventListener('keydown', e => {
      if (e.key === 'Escape') close();
      else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((doc.activeElement || {}).tagName || '') && !doc.activeElement.isContentEditable) { e.preventDefault(); open(); }
    });
    addEventListener('hashchange', close);
  }

  /* ---------- 9. velocity tilt: tiles lean with how fast the pointer moves across them ---------- */
  if (!reduce) {
    const TILT = '.tile-grid > a, .tile-grid > button, .tile-grid > div, .navmore-list a.nm-tile';
    let tEl = null, lx = 0, ly = 0, lt = 0, vx = 0, vy = 0, ax = 0, ay = 0, loop = 0;
    const step = () => {
      vx *= 0.86; vy *= 0.86;
      ax += (clamp(vy * -9, -9, 9) - ax) * 0.2;
      ay += (clamp(vx * 9, -11, 11) - ay) * 0.2;
      const mag = Math.hypot(ax, ay);
      if (tEl) tEl.style.rotate = mag < 0.05 ? '' : `${(ax / (mag || 1)).toFixed(3)} ${(ay / (mag || 1)).toFixed(3)} 0 ${mag.toFixed(2)}deg`;
      if (mag < 0.05 && Math.hypot(vx, vy) < 0.01) { loop = 0; if (tEl) { tEl.style.rotate = ''; tEl.classList.remove('mo-tilt'); } return; }
      loop = raf(step);
    };
    doc.addEventListener('pointermove', e => {
      const el = e.target.closest && e.target.closest(TILT);
      const now = performance.now();
      if (el !== tEl) { if (tEl) { tEl.style.rotate = ''; tEl.classList.remove('mo-tilt'); } tEl = el; ax = ay = vx = vy = 0; lx = e.clientX; ly = e.clientY; lt = now; if (!el) return; }
      if (!el) return;
      const dt = Math.max(8, now - lt);
      vx = vx * 0.5 + ((e.clientX - lx) / dt) * 0.5; vy = vy * 0.5 + ((e.clientY - ly) / dt) * 0.5;
      lx = e.clientX; ly = e.clientY; lt = now;
      el.classList.add('mo-tilt');
      if (!loop) loop = raf(step);
    }, { passive: true });
  }

  /* ---------- 10. liquid heart: favorite a player from his card, the heart fills like liquid ---------- */
  const FAV_KEY = 's5-fav-players';
  const favs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } };
  const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3.1c1.7-1.9 3.2-3.1 5.3-3.1c3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z';
  let hid = 0;
  function heart(card) {
    if (card.querySelector('.mo-heart')) return;
    const m = location.hash.match(/^#\/player\/([^/]+)/);
    if (!m) return;
    const id = decodeURIComponent(m[1]), nameEl = card.querySelector('.pk-name');
    const name = nameEl ? nameEl.textContent.trim() : 'This player';
    const on = favs().includes(id), k = 'moh' + (++hid);
    const b = doc.createElement('button');
    b.type = 'button'; b.className = 'mo-heart' + (on ? ' on' : '');
    b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', 'Favorite ' + name);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${k}"><path d="${HEART}"/></clipPath></defs>
      <g clip-path="url(#${k})"><g class="mo-liq"><path class="mo-wave" d="M-24 3 Q-18 0 -12 3 T0 3 T12 3 T24 3 T36 3 T48 3 V30 H-24 Z"/></g></g>
      <path class="mo-hl" d="${HEART}"/></svg>`;
    b.addEventListener('click', () => {
      const list = favs(), i = list.indexOf(id), now = i < 0;
      if (now) list.unshift(id); else list.splice(i, 1);
      try { localStorage.setItem(FAV_KEY, JSON.stringify(list.slice(0, 200))); } catch (e) { /* private mode */ }
      b.classList.toggle('on', now); b.setAttribute('aria-pressed', String(now));
      if (now && !reduce) { b.classList.remove('mo-pop'); void b.offsetWidth; b.classList.add('mo-pop'); }
      if (UI.toast) UI.toast(now ? name + ' added to favorites.' : name + ' removed from favorites.');
    });
    card.appendChild(b);
  }
  M.favorites = favs;

  /* ---------- one observer finds new UI as pages render ---------- */
  function scan(n) {
    if (n.nodeType !== 1) return;
    const all = sel => (n.matches(sel) ? [n] : []).concat(Array.from(n.querySelectorAll(sel)));
    GLIDE.forEach(([s, kind]) => all(s).forEach(c => glide(c, kind)));
    all('details.navmore').forEach(menu);
    all('.pk-card').forEach(heart);
    if (n.textContent.indexOf('Loading') >= 0) all('.muted, .pf-friends, .rk-body > p, .loading').forEach(skel);
  }
  function start() {
    scan(doc.body);
    search();
    new MutationObserver(recs => {
      for (const r of recs) {
        let handed = false;
        r.removedNodes.forEach(x => { if (x.classList && x.classList.contains('mo-skel')) handed = true; });
        r.addedNodes.forEach(x => { scan(x); if (handed && x.nodeType === 1) handIn(x); });
      }
      if (!doc.querySelector('.topbar .mo-sx')) search();
    }).observe(doc.body, { childList: true, subtree: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
