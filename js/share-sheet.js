// The Auction Daily's share kit: the picture card, the send button, the "keep playing" sheet after an Auction Daily and
// the past days (which ones you finished, the next one to play, the archive page).
// js/ui-ranked.js draws the result itself and calls in here. Styles: css/ui-share-sheet.css.
(function () {
  'use strict';
  const esc = UI.esc, SH = UI.shareSheet = {};
  const PAST = 'a13-dy-past', SHARED = 'a13-dy-shared', KEPT = 'a13-dy-keep';   // finished past days {date: percent}, the last Daily you shared, the last day the sheet was shown
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const kit = () => UI.ranked.dayKit;
  const phone = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const POP = 'Oswald, Impact, sans-serif', BODY = 'Barlow, Arial, sans-serif';

  const svg = (d, fill) => `<svg class="dsh-i" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = SH.icons = {
    send: svg('<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    pic: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-4 3 2 4-5 5 6"/>'),
    tick: svg('<path d="M4 12.5l5 5L20 6.5"/>'),
    play: svg('<path d="M7 4.5v15l12-7.5z"/>', true),
    x: svg('<path d="M5 5l14 14M19 5L5 19"/>')
  };
  // one colour for each ten points, the same steps as the share squares
  SH.color = o => o >= 90 ? '#f3cf5e' : o >= 80 ? '#d4af37' : o >= 70 ? '#c9c2b0' : o >= 60 ? '#948d7e' : '#d0605c';
  SH.shared = day => put(SHARED, day);

  // ---------- the send button: run() is called straight from the tap, because phones only open their share menu there ----------
  // it answers 'sent' (the phone's share menu), true (copied), null (you closed the menu) or false (nothing worked)
  SH.wireSend = function (btn, run, hint, link) {
    const was = btn.innerHTML; let timer = 0;
    btn.addEventListener('click', async () => {
      const going = run();
      btn.disabled = true;
      let r = false; try { r = await going; } catch (e) { /* not sent */ }
      btn.disabled = false;
      if (btn.isConnected) btn.focus({ preventScroll: true });
      if (hint) hint.textContent = r === true ? 'Now paste it in a message to a friend.' : r === 'sent' ? 'Thanks for sharing!' : r === false ? 'It did not copy. You can send this link: playstartingfive.com/' + (link || 'daily') : '';
      if (!r) return;
      btn.innerHTML = I.tick + '<span>' + (r === 'sent' ? 'SHARED' : 'COPIED') + '</span>';
      clearTimeout(timer); timer = setTimeout(() => { btn.innerHTML = was; }, 4000);
    });
  };

  // ---------- the picture: percent, tier and five ratings, never a name, so nothing is spoiled ----------
  let ICON = null;
  const icon = () => ICON || (ICON = new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'assets/icon-192.png'; }));
  const later = ms => new Promise(r => setTimeout(r, ms));
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fit(g, t, font, size, max) { do { g.font = font.replace('$', size); size -= 2; } while (g.measureText(t).width > max && size > 20); }
  // o: { n, title, pct, tier, ovrs }
  function cardCanvas(o, im) {
    const c = document.createElement('canvas'), W = 1080, H = 1350, F = 1030; c.width = W; c.height = H;
    const g = c.getContext('2d'); if (!g) return null;
    // the background
    let gr = g.createLinearGradient(0, 0, 0, F); gr.addColorStop(0, '#16140f'); gr.addColorStop(.6, '#1e1b14'); gr.addColorStop(1, '#2c2822'); g.fillStyle = gr; g.fillRect(0, 0, W, F);
    gr = g.createRadialGradient(540, 480, 30, 540, 480, 520); gr.addColorStop(0, 'rgba(212,175,55,.30)'); gr.addColorStop(1, 'rgba(212,175,55,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, F);
    // the floor: boards that run away from you, and the arc
    gr = g.createLinearGradient(0, F, 0, H); gr.addColorStop(0, '#24211b'); gr.addColorStop(1, '#16140f'); g.fillStyle = gr; g.fillRect(0, F, W, H - F);
    g.save(); g.beginPath(); g.rect(0, F, W, H - F); g.clip();
    g.strokeStyle = 'rgba(242,234,216,.06)'; g.lineWidth = 3;
    for (let x = -12; x <= 12; x++) { g.beginPath(); g.moveTo(540 + x * 62, F); g.lineTo(540 + x * 150, H); g.stroke(); }
    g.strokeStyle = 'rgba(212,175,55,.35)'; g.lineWidth = 9; g.beginPath(); g.ellipse(540, H + 40, 640, 270, 0, 0, 7); g.stroke();
    g.restore();
    g.fillStyle = '#d4af37'; g.fillRect(0, F - 2, W, 4);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const shade = (t, x, y, col, edge, d) => { g.fillStyle = col; g.fillText(t, x, y); };
    // the name, the day and its theme
    g.font = '600 70px ' + POP; const tw = g.measureText('STARTING FIVE').width, x0 = 540 + (im ? 52 : 0);
    if (im) { g.save(); rr(g, x0 - tw / 2 - 108, 52, 88, 88, 24); g.clip(); g.drawImage(im, x0 - tw / 2 - 108, 52, 88, 88); g.restore(); }
    shade('STARTING FIVE', x0, 120, '#d4af37', '#8a6f1c', 5);
    g.fillStyle = '#c9c2b0'; g.font = '700 42px ' + BODY; g.fillText(o.kick || 'AUCTION DAILY #' + o.n, 540, 196);
    if (o.title) { fit(g, o.title, '600 $px ' + POP, 60, 940); g.fillStyle = '#f2ead8'; g.fillText(o.title, 540, 266); }
    // the percent and the tier (Mantle: how many guesses)
    const big = o.big || o.pct.toFixed(1) + '%'; fit(g, big, '600 $px ' + POP, 300, 960);
    shade(big, 540, 562, '#d4af37', '#8a6f1c', 12);
    g.fillStyle = '#f2ead8'; g.font = '700 46px ' + BODY; g.fillText(o.under || 'OF A PERFECT FIVE', 540, 640);
    if (o.tier) {
      g.font = '600 58px ' + POP; const w = g.measureText(o.tier).width + 84;
      g.fillStyle = '#8a6f1c'; rr(g, 540 - w / 2, 676, w, 90, 10); g.fill();
      g.fillStyle = '#e7c75a'; rr(g, 540 - w / 2, 676, w, 90, 10); g.fill();
      g.fillStyle = '#16140f'; g.fillText(o.tier, 540, 742);
    }
    // five ratings
    const five = (o.ovrs || []).slice(-5), s = 164, gap = 26, L = (W - five.length * s - (five.length - 1) * gap) / 2;
    five.forEach((v, i) => {
      const x = L + i * (s + gap), y = 818;
      g.fillStyle = (o.color || SH.color)(v); rr(g, x, y, s, s, 12); g.fill();
      g.save(); g.clip(); g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(x, y + s - 14, s, 14); g.restore();
      g.fillStyle = '#16140f'; g.font = '600 92px ' + POP; g.fillText(String(v), x + s / 2, y + 108);
    });
    // the dare and where to play
    g.font = '600 84px ' + POP; g.lineJoin = 'round'; g.strokeStyle = '#16140f'; g.lineWidth = 18; g.strokeText(o.dare || 'CAN YOU BEAT THIS?', 540, 1146); g.fillStyle = '#f2ead8'; g.fillText(o.dare || 'CAN YOU BEAT THIS?', 540, 1146);
    g.fillStyle = '#16140f'; rr(g, 150, 1196, 780, 100, 10); g.fill();
    g.fillStyle = '#d4af37'; g.font = '700 52px ' + BODY; g.fillText('playstartingfive.com/' + (o.link || 'daily'), 540, 1264);
    return c;
  }
  // the picture is made as soon as the result opens, so the tap can hand it straight to the phone
  // draw() again when the tier is known; file is null until the first one is ready
  SH.picture = function (o) {
    const P = { file: null, url: '', busy: null };
    P.draw = more => (P.busy = (async () => {
      Object.assign(o, more || {});
      const f = document.fonts;
      const fonts = f && f.load ? Promise.all([f.load('600 90px Oswald'), f.load('700 46px Barlow')]).catch(() => {}) : null;
      const im = await Promise.race([Promise.all([icon(), fonts]).then(r => r[0]), later(3000)]);
      const c = (o.paint || cardCanvas)(o, im || null); if (!c) return null;
      const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) return null;
      try { P.file = new File([b], 'starting-five-' + (o.link || 'daily') + '-' + o.n + '.png', { type: 'image/png' }); } catch (e) { P.file = b; }
      return P.file;
    })().catch(() => null));
    P.save = function () {   // called straight from the tap
      if (P.file && phone() && navigator.share && navigator.canShare) {
        let can = false; try { can = navigator.canShare({ files: [P.file] }); } catch (e) { /* no files */ }
        if (can) return navigator.share({ files: [P.file] }).then(() => 'sent').catch(e => (e && e.name === 'AbortError' ? null : P.down()));
      }
      return P.down();
    };
    // onto the clipboard, ready to paste in a chat; where that is not allowed it is saved instead
    P.copy = function () {
      const C = window.ClipboardItem; if (!C || !navigator.clipboard || !navigator.clipboard.write) return Promise.resolve(P.save());
      let item; try { item = new C({ 'image/png': P.file || P.busy.then(b => { if (!b) throw new Error('no picture'); return b; }) }); } catch (e) { return Promise.resolve(P.save()); }
      return navigator.clipboard.write([item]).then(() => 'copied').catch(() => P.down());
    };
    P.down = async function () {
      const f = P.file || await P.busy; if (!f) return false;
      const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = 'starting-five-' + (o.link || 'daily') + '-' + o.n + '.png';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000);
      return true;
    };
    return P;
  };

  // ---------- past days ----------
  // finished here: replays from the archive (kept below) and days you played live
  function doneMap() {
    let m = get(PAST);
    if (!m || typeof m !== 'object') {   // the first time: replays finished before this list existed still count
      m = {};
      try {
        const byKey = {}; UI.ranked.themePast().forEach(t => { byKey[t.key] = t.day; });
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '', x = /^a13-rk-d-practice:(.+):\d+-T\d+/.exec(k); if (!x || !byKey[x[1]]) continue;
          const v = get(k); if (v && v.fin) m[byKey[x[1]]] = null;
        }
      } catch (e) { /* private mode */ }
      put(PAST, m);
    }
    return m;
  }
  SH.markPast = function (day, pct) {
    if (!/^\d{4}-\d\d-\d\d$/.test(String(day))) return;
    const m = doneMap(), p = pct == null ? null : Math.round(pct * 10) / 10;
    m[day] = m[day] != null && p != null ? Math.max(m[day], p) : p != null ? p : m[day] != null ? m[day] : null;
    put(PAST, m);
  };
  const list = SH.past = function () {   // newest first
    const m = doneMap(), live = kit().dailyDays();
    return UI.ranked.themePast().map(t => Object.assign({}, t, { n: kit().dayNo(t.day), done: t.day in m || live.has(t.day), pct: m[t.day] != null ? m[t.day] : null }));
  };
  SH.next = () => list().find(t => !t.done) || null;
  const random = l => l[Math.floor(Math.random() * l.length)];
  const href = SH.href = t => '#/daily/practice/' + encodeURIComponent(t.key) + '/' + Date.now();
  const dateOf = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const HUES = ['#d0605c', '#e7c75a', '#b9b2a2', '#9fb4c7', '#d4af37'];
  const dayCard = (t, up) => `<a class="dsh-day${t.done ? ' done' : ''}${up ? ' up' : ''}" href="${esc(href(t))}" style="--hc:${HUES[t.n % HUES.length]}">
      <span class="dsh-num">#${t.n}</span>
      <span class="dsh-dt"><b>${esc(t.title)}</b><small>${esc(dateOf(t.day))}${up ? ' | PLAY THIS NEXT' : ''}</small></span>
      <span class="dsh-st">${t.done ? I.tick + '<em>DONE' + (t.pct != null ? '<br>' + t.pct.toFixed(1) + '%' : '') + '</em>' : I.play + '<span class="sr-only">Play</span>'}</span></a>`;
  const allDone = l => `<div class="dsh-all"><b>YOU PLAYED EVERY PAST DAY</b><a class="dsh-btn dsh-quiet" href="${esc(href(random(l)))}">${I.play}<span>PLAY A RANDOM ONE AGAIN</span></a></div>`;
  // three you have not played, or a random one when there are none left
  function missed() {
    const l = list(); if (!l.length) return '';
    const m = l.filter(t => !t.done).slice(0, 3);
    return m.length ? `<div class="dsh-days">${m.map(t => dayCard(t)).join('')}</div>` : allDone(l);
  }
  SH.hubBlock = () => { const h = missed(); return h ? `<section class="dsh dsh-hub"><h2 class="dsh-h">PLAY A PAST DAY</h2>${h}<a class="dsh-btn dsh-quiet" href="#/daily/practice">SEE ALL PAST DAYS</a></section>` : ''; };
  // the buttons after a past day: the next one first
  SH.afterPast = function (t) {
    const l = list(), nx = l.find(x => !x.done), go = nx || (l.length ? random(l) : null);
    return { left: l.filter(x => x.done).length + ' OF ' + l.length + ' PAST DAYS PLAYED', all: !nx, label: nx ? 'NEXT PAST DAY' : 'PLAY A RANDOM DAY', title: nx ? '#' + nx.n + ' | ' + nx.title : 'YOU PLAYED THEM ALL', href: go ? href(go) : '#/daily/practice', again: href({ key: t }) };
  };
  SH.archive = function () {
    const l = list(), nx = l.find(t => !t.done), n = l.filter(t => t.done).length;
    if (!l.length) return '<section class="dsh dsh-arch"><h1 class="dsh-t">PAST DAYS</h1><p class="dsh-p">Nothing here yet. A day shows up here the day after it runs.</p><a class="dsh-btn dsh-quiet" href="#/daily">BACK</a></section>';
    return `<section class="dsh dsh-arch">
      <div class="dsh-top"><h1 class="dsh-t">PAST DAYS</h1>
        <p class="dsh-p">Missed a day? Play it now, with the same ten players. Just for fun: it does not change your streak.</p>
        <p class="dsh-prog-t"><b>${n} OF ${l.length}</b> PLAYED</p><div class="dsh-prog" role="progressbar" aria-label="Past days played" aria-valuemin="0" aria-valuemax="${l.length}" aria-valuenow="${n}"><i style="width:${(100 * n / l.length).toFixed(1)}%"></i></div>
        ${nx ? '' : '<p class="dsh-p"><b>You played every past day!</b></p>'}
        <div class="dsh-row"><a class="dsh-btn dsh-gold" href="${esc(href(nx || random(l)))}">${I.play}<span>${nx ? 'PLAY THE NEXT ONE' : 'RANDOM DAY'}</span></a><a class="dsh-btn dsh-quiet" href="#/daily">BACK TO TODAY</a></div></div>
      <div class="dsh-days dsh-grid"><div class="dsh-day lock"><span class="dsh-num">?</span><span class="dsh-dt"><b>TODAY'S AUCTION DAILY</b><small>Opens here tomorrow</small></span></div>${l.map(t => dayCard(t, t === nx)).join('')}</div></section>`;
  };

  // ---------- popups: focus stays inside, Escape and a tap outside close ----------
  // closing(user): user is false when the page moved on by itself. Returns close.
  SH.modal = function (el, panel, onClose, canClose) {
    let open = true;
    const close = user => {
      if (!open) return; open = false;
      document.removeEventListener('keydown', key, true); window.removeEventListener('hashchange', gone);
      el.remove(); if (onClose) onClose(user === true);
    };
    const gone = () => close(false);
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!canClose || canClose()) close(true); return; }
      if (e.key !== 'Tab') return;
      const f = [].slice.call(panel.querySelectorAll('a[href], button:not(:disabled)')).filter(x => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'); if (!f.length) return;
      const a = document.activeElement, first = f[0], last = f[f.length - 1];
      if (!panel.contains(a) || (e.shiftKey ? a === first || a === panel : a === last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    document.addEventListener('keydown', key, true); window.addEventListener('hashchange', gone);
    el.addEventListener('click', e => { if (e.target === el && (!canClose || canClose())) close(true); });
    panel.tabIndex = -1; panel.focus({ preventScroll: true });
    return close;
  };

  // the popup that sends you from one daily game to the other
  SH.nextUp = function (to, nope) {
    if (document.querySelector('.rk-tour, .dsh-wrap, #introCard')) return;
    const m = to === 'mantle', d = m ? null : UI.ranked.dailyToday(), el = document.createElement('div'); el.className = 'dsh dsh-wrap';
    el.innerHTML = `<div class="dsh-panel dsh-keep dsh-up" role="dialog" aria-modal="true" aria-labelledby="ssT"><button type="button" class="dsh-x" aria-label="Close">${I.x}</button>
      <p class="dsh-k">ONE DOWN, ONE TO GO</p>${m ? UI.mantle.art() : `<div class="dsh-chips" aria-hidden="true"><i>$7</i><i>$4</i><i>$9</i></div>`}
      <h2 class="dsh-t" id="ssT">${m ? 'WHO IS THE HIDDEN PLAYER?' : UI.esc(d && d.info ? d.info.title : "TODAY'S AUCTION")}</h2><p class="dsh-p">${m ? 'Guess any player. Your score says how close you are.' : 'Ten players, twenty dollars. Win five and beat the house.'}</p>
      <a class="dsh-btn dsh-gold" href="${m ? '#/mantle' : '#/daily'}">${I.play}<span>${m ? 'PLAY THE DAILY MANTLE' : 'PLAY THE AUCTION DAILY'}</span></a><button type="button" class="dsh-btn dsh-quiet" data-no>NOT NOW</button></div>`;
    document.body.appendChild(el); const close = SH.modal(el, el.firstElementChild, user => { if (user && nope) nope(); });
    el.querySelectorAll('.dsh-x, [data-no]').forEach(b => b.addEventListener('click', () => close(true)));
  };

  // after today's result is closed, once a day: send it to a friend, or play a day you missed
  SH.keepPlaying = function (o) {   // { day, pct, send, back }
    const nope = () => { const b = o.back && o.back(); if (b) b.focus({ preventScroll: true }); };
    if (get(KEPT) === o.day || document.querySelector('.rk-tour, .dsh-wrap, #introCard')) return nope();
    const past = missed(), ask = get(SHARED) !== o.day;
    if (!UI.mantle.today().done) { if (!put(KEPT, o.day)) return nope(); return SH.nextUp('mantle', nope); }   // the other daily game is the next thing to do
    if (!past && !ask) return nope();
    if (!put(KEPT, o.day)) return nope();   // no storage: it could not remember, so it would ask every time
    const el = document.createElement('div'); el.className = 'dsh dsh-wrap';
    const some = /dsh-days/.test(past);
    el.innerHTML = `<div class="dsh-panel dsh-keep" role="dialog" aria-modal="true" aria-labelledby="ssT"><button type="button" class="dsh-x" aria-label="Close">${I.x}</button>
      ${ask ? `<h2 class="dsh-t" id="ssT">THINK A FRIEND CAN BEAT <b>${o.pct.toFixed(1)}%</b>?</h2><button type="button" class="dsh-btn dsh-gold" data-send>${I.send}<span>SEND TO FRIENDS</span></button><p class="dsh-hint" role="status"></p>` : '<h2 class="dsh-t" id="ssT">KEEP PLAYING!</h2>'}
      ${past ? `<div class="dsh-more">${some ? '<h3 class="dsh-h">DAYS YOU MISSED</h3>' : ''}${past}<a class="dsh-btn dsh-quiet" href="#/daily/practice">SEE ALL PAST DAYS</a></div>` : ''}</div>`;
    document.body.appendChild(el);
    const close = SH.modal(el, el.firstElementChild, user => { if (user) nope(); });
    el.querySelector('.dsh-x').addEventListener('click', () => close(true));
    const b = el.querySelector('[data-send]'); if (b) SH.wireSend(b, o.send, el.querySelector('.dsh-hint'));
  };
})();
