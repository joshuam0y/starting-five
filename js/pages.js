// The readable pages (tools/build-info-pages.js): tabs, the next-Daily countdown, the bid calculator, patch note search
(function () {
  'use strict';
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  // tabs (how-to-play): the hash remembers the tab, so a link can open one (#assoc)
  const tabs = $$('[data-tab]');
  const show = id => { tabs.forEach(b => { const on = b.dataset.tab === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); $$('[data-panel]').forEach(p => p.classList.toggle('on', p.dataset.panel === id)); };
  tabs.forEach(b => b.addEventListener('click', () => { show(b.dataset.tab); try { history.replaceState(null, '', '#' + b.dataset.tab); } catch (e) { /* file:// */ } }));
  const h = location.hash.slice(1); if (h && tabs.some(b => b.dataset.tab === h)) show(h);
  // install/: the right phone first, a note inside other apps, and a real button where the browser offers one
  const inst = document.querySelector('[data-install]');
  if (inst) {
    const ua = navigator.userAgent, droid = /Android/i.test(ua);
    if (droid && !h) show('android');
    document.querySelector('[data-inapp]').hidden = !/Instagram|FBAN|FBAV|BytedanceWebview|musical_ly|TikTok|Snapchat|; wv\)/i.test(ua);
    document.querySelector('[data-installed]').hidden = !(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
    let ask = null;
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; inst.hidden = false; });
    inst.querySelector('button').addEventListener('click', () => { if (ask) { ask.prompt(); ask = null; inst.hidden = true; } });
  }
  // today's Daily number, counted from #1 on the Pacific calendar like the game does (js/ui-ranked.js dayNo)
  const no = document.querySelector('[data-daily-no]');
  if (no) {
    const put = () => { const pt = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); no.textContent = 'DAILY #' + (Math.round((Date.parse(pt) - Date.parse(no.dataset.dailyNo)) / 864e5) + 1) + ' IS LIVE'; };
    put(); setInterval(put, 30000);
  }
  // the next Daily: midnight Pacific
  const nx = document.querySelector('[data-next-daily]');
  if (nx) {
    const tick = () => {
      const now = new Date(), pt = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
      const left = Math.max(0, Math.floor(((24 * 3600) - (pt.getHours() * 3600 + pt.getMinutes() * 60 + pt.getSeconds()))));
      const p = n => String(n).padStart(2, '0');
      nx.textContent = 'Next Daily in ' + p(Math.floor(left / 3600)) + ':' + p(Math.floor(left / 60) % 60) + ':' + p(left % 60);
    };
    tick(); setInterval(tick, 1000);
  }
  // the bid calculator: money minus $1 for every other open spot (the Daily's rule, js/challenge.js aucMax)
  const calc = document.querySelector('[data-calc]');
  if (calc) {
    const i = k => calc.querySelector('[data-i="' + k + '"]'), o = k => calc.querySelector('[data-o="' + k + '"]');
    const upd = () => {
      const m = +i('money').value, have = +i('have').value, other = Math.max(0, 5 - have - 1), max = Math.max(0, m - other);
      o('money').textContent = '$' + m; o('have').textContent = have + ' of 5';
      o('max').textContent = max >= 1 ? '$' + max : '$' + Math.max(0, max);
      o('why').textContent = other ? '$' + m + ' minus $1 for each of your other ' + other + ' open spot' + (other > 1 ? 's' : '') + '.' : 'Your last spot: everything you have left.';
      if (m < 5 - have) o('why').textContent = 'Not possible: you always keep $1 for every open spot.';
    };
    calc.addEventListener('input', upd); upd();
  }
  // patch notes: search and topic chips
  const list = document.querySelector('[data-notes]'), q = document.querySelector('[data-notes-q]'), cnt = document.querySelector('[data-notes-n]');
  if (list && q) {
    const items = $$('li', list), base = items.map(li => li.querySelector('span').textContent);
    let chip = '';
    const run = () => {
      const s = (q.value || chip).trim().toLowerCase(); let n = 0;
      items.forEach((li, k) => {
        const hit = !s || li.dataset.text.indexOf(s) >= 0; li.hidden = !hit; if (hit) n++;
        const sp = li.querySelector('span'), t = base[k];
        if (s && hit) { const at = t.toLowerCase().indexOf(s); sp.innerHTML = ''; sp.append(t.slice(0, at)); const mk = document.createElement('mark'); mk.textContent = t.slice(at, at + s.length); sp.append(mk, t.slice(at + s.length)); }
        else sp.textContent = t;
      });
      cnt.textContent = n + (s ? ' of ' + items.length : '') + ' updates';
    };
    q.addEventListener('input', () => { chip = ''; $$('[data-chip]').forEach(b => b.classList.remove('on')); run(); });
    $$('[data-chip]').forEach(b => b.addEventListener('click', () => { const on = !b.classList.contains('on'); $$('[data-chip]').forEach(x => x.classList.remove('on')); if (on) b.classList.add('on'); chip = on ? b.dataset.chip : ''; q.value = ''; run(); }));
  }
})();
