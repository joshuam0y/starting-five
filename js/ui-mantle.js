// Mantle: guess the hidden player. Every guess gets a score for how close the two careers are.
// Routes: #/mantle (today's player), #/mantle/past/12 (an old day), #/mantle/hard (a lesser known player, new every time).
// Rules and data load on the first visit: js/mantle-rules.js and data/mantle.js. Styles: css/ui-mantle.css.
(function () {
  'use strict';
  const esc = UI.esc, KEY = 'a13-mantle', HARD = 'a13-mantle-hard', OPEN_HINT = 3;
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const EPOCH = '2026-12-31';   // day #1 here. The answers are in data/mantle.js and data/mantle-live.js
  const dayNo = () => Math.max(0, Math.round((Date.parse(today() + 'T00:00:00Z') - Date.parse(EPOCH + 'T00:00:00Z')) / 86400000));
  const all = () => get(KEY) || {};
  const won = s => !!(s && s.fin === 'won');
  function streak() { const m = all(); let n = dayNo(), c = 0; if (!won(m[n])) n--; while (won(m[n]) && !m[n].late) { c++; n--; } return c; }
  UI.mantle = { today: () => { const s = all()[dayNo()]; return { done: !!(s && s.fin), won: won(s), guesses: s ? s.g.length : 0, n: streak(), no: dayNo() + 1 }; },
    // a link to today's player for the end of the Auction Daily; nothing once it is played
    next: cls => UI.mantle.today().done ? '' : `<a class="${cls}" href="#/mantle"><span>PLAY THE DAILY MANTLE</span></a>`,
    // one line at the bottom of the Auction Daily
    strip: () => UI.mantle.today().done ? '' : strip('#/mantle', 'DAILY MANTLE', 'Who is the hidden player?', UI.mantle.today().guesses ? 'KEEP GOING' : 'PLAY'),
    art: () => `<div class="dsh-js" aria-hidden="true">${[[12, 12], [38, 38], [71, 71], [94, '?']].map(([k, t]) => `<span class="mt2-row" style="--k:${tint(k)}">${jersey(t)}</span>`).join('')}</div>` };
  const strip = (href, name, line, go) => `<a class="nx" href="${href}"><b>${name}</b><small>${esc(line)}</small><em>${go}</em></a>`;
  const auction = () => { try { const d = UI.ranked.dailyToday(); return d && !d.done ? d : null; } catch (e) { return null; } };   // today's Auction Daily, while it is not played

  // ---------- your Starting Five account: every day you played is kept there, so it is the same on every device ----------
  const OWNER = 'a13-mantle-acct', SENT = 'a13-mantle-sent';
  const better = (a, b) => !a ? b : !b ? a : won(a) !== won(b) ? (won(a) ? a : b) : !!a.fin !== !!b.fin ? (a.fin ? a : b) : b.g.length > a.g.length || (b.g.length === a.g.length && (b.h || 0) > (a.h || 0)) ? b : a;
  const okDay = s => s && Array.isArray(s.g) && s.g.every(Number.isInteger);
  async function me() { if (!UI.profile || !UI.profile.account()) return ''; const c = await UI.profile.client(); if (!c) return ''; const s = await c.auth.getSession(); return s.data && s.data.session ? s.data.session.user.id : ''; }
  let line = Promise.resolve(), redraw = null;
  // an account with other days than this device: draw the page again, unless a name is being typed
  const fresh = () => { const i = document.getElementById('mtIn'); if (redraw && /^#\/mantle/.test(location.hash) && !(i && i.value)) redraw(); };
  // brings both sides together
  const sync = () => (line = line.then(async () => {
    const id = await me(); if (!id) return false;
    const got = await UI.profile.rpc('load_games', { p_game: 'mantle' }), far = (got && got[0] && got[0].data && got[0].data.days) || {};
    const own = get(OWNER), was = JSON.stringify(all()), out = !own || own === id ? all() : {};   // another account's days stay with that account
    Object.keys(far).forEach(k => { if (/^\d+$/.test(k) && okDay(far[k])) out[k] = better(out[k], far[k]); });
    put(KEY, out); put(OWNER, id);
    if (Object.keys(out).some(k => JSON.stringify(out[k]) !== JSON.stringify(far[k]))) await UI.profile.rpc('save_game', { p_game: 'mantle', p_data: { days: out } });
    if (JSON.stringify(out) !== was) fresh();
  }).catch(() => { /* offline: next time */ }));
  let soonT = 0; const soon = () => { clearTimeout(soonT); soonT = setTimeout(sync, 2500); };
  // today's result joins the day's numbers, once
  async function report(n) {
    if (n !== dayNo() || !UI.profile) return;
    await sync(); const id = await me(), s = all()[n], key = today() + ':' + id;   // by date: #1 could be played the evening before it began, and still has to count on its own day
    if (get(SENT) === key || !s || !s.fin || s.late || (id && get(OWNER) !== id)) return;   // only this account's own result
    await UI.profile.rpc('submit_mantle', { p_day: today(), p_gid: UI.guestId ? UI.guestId() : null, p_won: won(s), p_guesses: s.g.length, p_hints: s.h || 0 }); put(SENT, key);
  }
  // who you guessed joins the most guessed list, once
  const PICKS = 'a13-mantle-picks';
  async function reportPicks(n) {
    const id = await me(), s = all()[n], key = today() + ':' + id;
    if (n !== dayNo() || get(PICKS) === key || get(SENT) !== key || !s || !s.fin || s.late || !s.g.length) return;
    await UI.profile.rpc('add_mantle_picks', { p_day: today(), p_gid: UI.guestId ? UI.guestId() : null, p_picks: s.g }); put(PICKS, key);
  }
  const dateOf = n => new Date(Date.parse(EPOCH + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  // the Mantle part of a player's profile
  UI.mantle.profile = async (el, name) => {
    try { const d = await UI.profile.rpc('mantle_profile', { p_name: name }); if (!d || !d.played || !el.isConnected) return;
      const c = (k, v) => `<div class="rk-card"><small>${k}</small><b>${v}</b></div>`;
      el.innerHTML = `<div class="ch-step"><div class="ch-step-k">MANTLE</div><div class="rk-cards">${c('SOLVED', d.won + ' of ' + d.played)}${c('AVERAGE GUESSES', d.avg == null ? '-' : +d.avg)}${c('BEST', d.best == null ? '-' : d.best)}${c('STREAK', d.streak + (d.best_streak > d.streak ? ' | BEST ' + d.best_streak : ''))}</div></div>`;
    } catch (e) { /* offline */ }
  };

  let loading = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.appendChild(s); });
  let loadedOn = null;   // a tab left open past midnight gets the new day's file
  const load = () => window.MANTLE ? (loadedOn !== dayNo() ? (location.reload(), new Promise(() => {})) : Promise.resolve()) : loading || (loadedOn = dayNo(), loading = Promise.all([script('data/mantle.js'), script('data/mantle-live.js?d=' + dayNo()).catch(() => {})]).then(() => script('js/mantle-rules.js')).catch(e => { loading = null; throw e; }));

  const word = s => s >= 100 ? 'YOU GOT HIM' : s >= 70 ? 'ON FIRE' : s >= 45 ? 'HOT' : s >= 25 ? 'WARM' : 'COLD';
  const heat = s => s >= 100 ? 'h5' : s >= 70 ? 'h4' : s >= 45 ? 'h3' : s >= 25 ? 'h2' : 'h1';
  // the color of a score, blue (cold) to red (on fire), a little different for every number; gold when it is him
  const RAMP = [[0, 52, 100, 158], [24, 104, 166, 205], [25, 226, 184, 60], [45, 235, 146, 38], [70, 228, 88, 34], [99, 205, 32, 36]];
  const tint = s => { if (s >= 100) return '#f3cf5e'; let i = 1; while (s > RAMP[i][0]) i++; const a = RAMP[i - 1], b = RAMP[i], t = (s - a[0]) / (b[0] - a[0]); return 'rgb(' + [1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * t)).join(',') + ')'; };
  // scores run 0 to 99 like jersey numbers, so each one is worn on a jersey
  const jersey = (s, cls) => `<b class="mt2-sc${cls || ''}"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11.5 2h6.2c.2 5 2.7 8 6.3 8s6.1-3 6.3-8h6.2c.1 7.5 2.300 12 7.5 14v27.5a2.5 2.5 0 0 1-2.5 2.5h-35A2.5 2.5 0 0 1 4 43.500V16c5.200-2 7.400-6.500 7.5-14z"/><path class="tr" d="M17.7 2c.2 5 2.700 8 6.3 8s6.1-3 6.3-8M11.500 2C11.400 9.500 9.200 14 4 16M36.500 2c.1 7.5 2.300 12 7.5 14M4.500 41.500h39"/></svg><span>${s}</span></b>`;
  const POS = { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' };
  const span = d => (d.from - 1) + ' to ' + d.to;
  const why = r => [[r.together, 'Teammates'], [r.teams, r.together ? '' : 'Same team, other years'], [r.pos === 10, 'Same position'], [r.pos === 5, 'Close position'], [r.era >= 7, 'Same era'],
    [r.star, 'All-Stars together'], [r.nba, 'All-NBA together'], [r.def, 'All-Defense together'], [r.rookie, 'All-Rookie together'], [r.award, 'Same award']].filter(x => x[0] && x[1]).map(x => x[1]);
  const STARS = ['LeBron James', 'Michael Jordan', 'Stephen Curry', 'Shaquille O\'Neal', 'Larry Bird', 'Wilt Chamberlain'];
  const face = (d, cls) => UI.faceImg({ id: d.br || '', name: d.name, nbaId: d.nbaId || 0 }, '#463f35', cls);

  UI.pages.mantle = function (app, arg) {
    app.innerHTML = '<div class="loading">Opening Mantle...</div>';
    const here = location.hash;
    load().then(() => { if (location.hash === here) { play(app, String(arg || '')); sync(); } }, () => { if (location.hash === here) app.innerHTML = UI.empty('MANTLE DID NOT LOAD', 'Check your connection and try again.', '<a class="btn btn-gold" href="#/home">HOME</a>'); });
  };
  UI.pages.mantle.navLabel = 'Mantle';

  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  // the new number runs up to its score
  function countUp(el) { const to = +el.textContent; if (calm() || to < 2) return; const t0 = performance.now(), ms = 300 + to * 5; const f = t => { if (!el.isConnected) return; const p = Math.min(1, Math.max(0, (t - t0) / ms)); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); }; el.textContent = 0; requestAnimationFrame(f); setTimeout(() => { el.textContent = to; }, ms + 200); }
  // found him: gold, orange and cream paper from the top
  function party() {
    if (calm()) return; const c = ['#f3cf5e', '#d4af37', '#eb9226', '#cd2024', '#f2ead8'], el = document.createElement('div'); el.className = 'mt2-party'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = Array.from({ length: 60 }, (_, i) => `<i style="left:${(i * 37 + Math.random() * 20) % 100}%;background:${c[i % 5]};--d:${(Math.random() * .7).toFixed(2)}s;--t:${(1.8 + Math.random() * 1.4).toFixed(2)}s;--x:${Math.round(Math.random() * 120 - 60)}px"></i>`).join('');
    document.body.appendChild(el); setTimeout(() => el.remove(), 4200);
  }
  let more2 = () => {};
  window.addEventListener('a13-profile', sync);
  function play(app, arg) {
    more2 = () => {}; redraw = () => play(app, arg);
    const M = window.MANTLE, now = dayNo(), hard = arg.indexOf('hard') === 0, pm = /^past\/(\d+)/.exec(arg), past = pm && +pm[1] >= 1 && +pm[1] <= now;
    const n = past ? +pm[1] - 1 : now;
    if (arg === 'past' && now) return archive(app, now);
    let S;
    if (hard) { S = get(HARD); const l = M.list('hard'); if (!S || S.fin || !Array.isArray(S.g) || S.t == null) { const seen = Array.isArray(get('a13-mantle-hard-seen')) ? get('a13-mantle-hard-seen') : [], fr = l.filter(i => !seen.includes(i)), t = (fr.length ? fr : l)[Math.floor(Math.random() * (fr.length || l.length))]; S = { t, g: [], h: 0 }; put('a13-mantle-hard-seen', seen.concat(t).slice(-120)); } } else S = all()[n] || { g: [], h: 0 };
    const T = hard ? S.t : M.target('daily', n), D = M.who(T);
    const save = () => { if (hard) return put(HARD, S); const m = all(); m[n] = S; put(KEY, m); if (S.fin) sync(); else soon(); };
    const scoreOf = i => i === T ? { total: 100 } : M.score(i, T);
    let crowdOf = null;   // player -> share of people who guessed him today, once the day's numbers are in
    const dn0 = auction(), kick = hard ? 'MANTLE HARD | NEW EVERY GAME' : past ? 'MANTLE | PAST DAY #' + (n + 1) : 'MANTLE #' + (n + 1) + ' | NEW EVERY DAY';

    app.innerHTML = `<section class="mt2">
      <div class="mt2-top"><div><small>${kick.replace(' | NEW EVERY DAY', '<span class="mt2-wide"> | NEW EVERY DAY</span>').replace(' | NEW EVERY GAME', '<span class="mt2-wide"> | NEW EVERY GAME</span>')}</small><h1>WHO IS THE HIDDEN PLAYER?</h1></div><nav class="mt2-nav" aria-label="More Mantle"></nav></div>
      <div class="mt2-box"><div id="mtMain"></div></div>
      <div id="mtList"></div><p class="mt2-day" id="mtDay"></p>${dn0 ? strip('#/daily', 'AUCTION DAILY', dn0.info.title, 'PLAY') : ''}</section>`;
    const main = UI.$('#mtMain', app), listEl = UI.$('#mtList', app), more = UI.$('.mt2-nav', app);

    let guess = () => {};
    const again = () => { if (listEl.isConnected) more2(); else window.removeEventListener('resize', again); }; window.addEventListener('resize', again);
    function ask() {
      main.innerHTML = `<form class="mt2-ask" autocomplete="off"><label for="mtIn">Guess any NBA player, past or present</label>
        <div class="mt2-in"><input id="mtIn" type="text" placeholder="Type a name" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="go" role="combobox" aria-expanded="false" aria-controls="mtSug" aria-autocomplete="list"><button class="btn btn-gold" type="submit">GUESS</button></div>
        <ul id="mtSug" role="listbox" hidden></ul></form>
        <p class="mt2-say" id="mtSay" role="status"></p><div class="mt2-know" id="mtKnow"></div><div class="mt2-hints" id="mtHints"></div>`;
      const inp = UI.$('#mtIn', main), sug = UI.$('#mtSug', main), form = UI.$('form', main); let hits = [], on = 0;
      const mark = () => UI.$$('li', sug).forEach((li, k) => { li.classList.toggle('on', k === on); li.setAttribute('aria-selected', k === on); if (k === on) inp.setAttribute('aria-activedescendant', li.id); });
      const shut = () => { hits = []; sug.hidden = true; app.firstElementChild.classList.remove('sug'); sug.innerHTML = ''; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
      const open = () => {
        hits = M.search(inp.value, 6); on = 0; if (!hits.length) return shut();
        sug.innerHTML = hits.map((i, k) => { const d = M.who(i), used = S.g.includes(i); return `<li id="mtS${k}" role="option" data-i="${i}"${used ? ' class="used"' : ''}>${face(d, 'mt2-sf')}<b>${esc(d.name)}</b><small>${used ? 'Already guessed' : esc((d.pos ? d.pos + ' | ' : '') + span(d))}</small></li>`; }).join('');
        sug.hidden = false; app.firstElementChild.classList.add('sug'); inp.setAttribute('aria-expanded', 'true'); mark();
      };
      inp.addEventListener('input', open);
      inp.addEventListener('keydown', e => { if (!hits.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; mark(); } else if (e.key === 'Escape') shut(); });
      sug.addEventListener('pointerdown', e => e.preventDefault());   // the keyboard stays open
      sug.addEventListener('click', e => { const li = e.target.closest('li'); if (li) go(+li.dataset.i); });
      form.addEventListener('submit', e => { e.preventDefault(); if (hits.length) go(hits[on]); else if (inp.value.trim()) say('No player with that name. Check the spelling.'); });
      guess = go;
      function go(i) {
        inp.value = ''; shut();
        if (S.g.includes(i)) return say('You already guessed ' + M.who(i).name + '.');
        S.g.push(i); if (i === T) { S.fin = 'won'; if (past) S.late = 1; }
        save();
        if (S.fin) return end(true);
        const r = scoreOf(i).total, best = Math.max.apply(null, S.g.slice(0, -1).map(x => scoreOf(x).total).concat(-1));
        say(M.who(i).name + ': ' + r + '. ' + (r > best && S.g.length > 1 ? 'Your best yet!' : word(r).charAt(0) + word(r).slice(1).toLowerCase() + '.')); hints(); rows(i); inp.focus({ preventScroll: true });
      }
      hints();
      if (window.matchMedia && matchMedia('(hover: hover)').matches) inp.focus({ preventScroll: true });
    }
    const say = t => { const el = UI.$('#mtSay', main); if (el) el.textContent = t; };
    // what the guesses and hints have shown so far: four boxes that fill in
    function know() {
      const el = UI.$('#mtKnow', main); if (!el) return;
      const g = S.g.map(i => ({ d: M.who(i), r: scoreOf(i) })), names = l => esc(l.slice(-1).map(x => x.d.name).join(', '));
      const pos = S.h > 0 || g.some(x => x.r.pos === 10), mate = g.filter(x => x.r.together), club = g.filter(x => x.r.teams && !x.r.together), era = g.filter(x => x.r.era >= 7).sort((a, b) => a.r.era - b.r.era);
      const box = (k, v) => `<div class="${v ? 'on' : ''}"><small>${k}</small><b>${v || '?'}</b></div>`;
      el.innerHTML = box('POSITION', pos ? esc(HINTS[0]()[1]) : '') + box('YEARS', S.h > 1 ? esc(HINTS[1]()[1]) : era.length ? 'Near ' + esc(era[era.length - 1].d.name) : '') +
        box('TEAM', mate.length ? 'With ' + names(mate) : S.h > 2 ? esc(HINTS[2]()[1]) : club.length ? 'One of ' + names(club) + '&#39;s' : '') + box('NAME', S.h > 3 ? esc(HINTS[3]()[1]) : '');
    }
    // one hint at a time, from vague to strong
    const HINTS = [() => ['POSITION', POS[D.pos] || D.pos || 'Not listed'], () => ['YEARS', span(D)], () => { const c = {}; D.seasons.forEach(x => { const t = x.slice(0, 3); c[t] = (c[t] || 0) + 1; }); return ['A TEAM', Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'None']; }, () => ['FIRST LETTERS', D.name.split(' ').map(x => x[0] + '.').join(' ')]];
    function hints() {
      const el = UI.$('#mtHints', main); if (!el) return;
      const left = OPEN_HINT - S.g.length;
      know();
      el.innerHTML =
        ((hard || past) && S.h < HINTS.length ? `<button type="button" class="btn btn-small" data-hint${left > 0 ? ' disabled' : ''}>${left > 0 ? 'HINT AFTER ' + left + ' MORE ' + (left === 1 ? 'GUESS' : 'GUESSES') : S.h ? 'ANOTHER HINT' : 'GET A HINT'}</button>` : '') +
        (S.g.length >= OPEN_HINT ? '<button type="button" class="btn btn-small" data-give>SHOW THE ANSWER</button>' : '');
      const h = UI.$('[data-hint]', el), g = UI.$('[data-give]', el);
      if (h) h.addEventListener('click', () => { S.h++; save(); hints(); });
      if (g) g.addEventListener('click', () => { if (g.dataset.sure) { S.fin = 'gave'; save(); end(true); } else { g.dataset.sure = 1; g.textContent = 'TAP AGAIN TO GIVE UP'; } });
    }
    // stars you have not tried yet. They never depend on the answer
    const stars = () => STARS.map(n => M.search(n, 1)[0]).filter(i => i != null && !S.g.includes(i)).map(i => `<button type="button" data-star="${i}">${face(M.who(i), 'mt2-stf')}<b>${esc(M.who(i).name)}</b></button>`);
    const tapStars = () => UI.$$('[data-star]', listEl).forEach(b => b.addEventListener('click', () => guess(+b.dataset.star)));
    function rows(fresh) {
      const l = S.g.map((i, k) => ({ i, k, r: scoreOf(i) })).sort((a, b) => b.r.total - a.r.total || a.k - b.k);
      if (!l.length) { listEl.innerHTML = `<h2 class="mt2-h">NOT SURE? TAP A STAR TO START</h2><div class="mt2-stars">${stars().join('')}</div>`; tapStars(); return; }
      const row = x => { const d = M.who(x.i), w = why(x.r); return `<li class="mt2-row ${heat(x.r.total)}${x.i === fresh ? ' new' : ''}${x.i === T ? ' hit' : ''}" style="--k:${tint(x.r.total)};--w:${x.r.total}%">${jersey(x.r.total)}${face(d, 'mt2-rf')}<div><h3><span>${esc(d.name)}</span>${crowdOf && x.i !== T && crowdOf[x.i] ? `<em>${crowdOf[x.i]}</em>` : ''}</h3><p>${x.i === T ? 'That is him!' : w.length ? w.join(', ') : 'Not much in common'}</p><i></i></div><small>${word(x.r.total)}</small></li>`; };
      listEl.innerHTML = `<h2 class="mt2-h">${l.length} ${l.length === 1 ? 'GUESS' : 'GUESSES'} | CLOSEST FIRST${l[0].r.total < 100 ? `<span class="mt2-meter" title="Your best so far" aria-hidden="true"><i style="left:${l[0].r.total}%;--k:${tint(l[0].r.total)}"></i></span>` : ''}</h2><ul class="mt2-rows" tabindex="0" aria-label="Your guesses">${l.map(row).join('')}</ul><button type="button" class="mt2-down" hidden></button>${S.fin ? '' : `<div class="mt2-idea"><h2 class="mt2-h">NEED AN IDEA? TAP ONE</h2><div class="mt2-stars">${stars().slice(0, 3).join('')}</div></div>`}`; tapStars();
      const ul = UI.$('.mt2-rows', listEl), dn = UI.$('.mt2-down', listEl);
      // how many names are still under the edge of the list
      const idea = UI.$('.mt2-idea', listEl);
      const left = () => { if (idea) { idea.hidden = false; idea.hidden = ul.scrollHeight > ul.clientHeight + 2 || listEl.getBoundingClientRect().bottom - idea.getBoundingClientRect().top < 118; } const b = ul.getBoundingClientRect().bottom, c = UI.$$('.mt2-row', ul).filter(x => x.getBoundingClientRect().bottom > b + 12).length; dn.hidden = !c; dn.textContent = c + ' MORE BELOW'; };
      const nw = UI.$('.mt2-row.new .mt2-sc span', ul); if (nw) countUp(nw);
      ul.addEventListener('scroll', left, { passive: true }); dn.addEventListener('click', () => ul.scrollBy({ top: ul.clientHeight - 20, behavior: 'smooth' })); left(); more2 = left;
    }
    const sq = s => s >= 100 ? '\u{1F3C0}' : s >= 70 ? '\u{1F7E5}' : s >= 45 ? '\u{1F7E7}' : s >= 25 ? '\u{1F7E8}' : '\u{1F7E6}';
    const again2 = () => { put(HARD, null); play(app, 'hard'); window.scrollTo(0, 0); };
    let vs = '', popVs = null, beatLine = '', pic = null;   // how you did against everybody, for the share text and the picture
    function end(fresh) {
      const ok = S.fin === 'won', c = S.g.length, close = M.closest(T, 5), st = streak();
      // the message: what you did, every guess as a color, how close you came, and a dare. Never his name
      const sc = S.g.map(i => scoreOf(i).total), miss = sc.filter(x => x < 100), top = miss.length ? Math.max(...miss) : 0;
      const text = '\u{1F3C0} Mantle' + (hard ? ' Hard' : ' #' + (n + 1)) + '\n' + (ok ? (c === 1 ? 'I found the hidden NBA player on my FIRST guess' : 'I found the hidden NBA player in ' + c + ' guesses') + (S.h ? ' (' + S.h + (S.h === 1 ? ' hint)' : ' hints)') : '') : 'The hidden NBA player got away from me') + '\n\n' + (sc.length > 12 ? '+' + (sc.length - 12) + ' ' : '') + sc.slice(-12).map(sq).join('') + (top ? '\nClosest miss: ' + top + ' out of 100' + (top >= 90 ? ' \u{1F525}' : '') : '') + '\n__B__\n' + (ok ? 'Can you beat me?' : 'Can you find him?');
      const dd = (() => { try { return UI.ranked.dailyToday(); } catch (e) { return null; } })();
      const I = UI.shareSheet.icons, first = dd && !dd.done;
      const acts = `<div class="dsh mt2-acts">${first ? `<a class="dsh-btn dsh-gold" href="#/daily">${I.play}<span>PLAY THE AUCTION DAILY</span></a>` : ''}<button type="button" class="dsh-btn ${first ? 'dsh-next' : 'dsh-gold'}" data-share>${I.send}<span>SEND TO FRIENDS</span></button><button type="button" class="dsh-btn dsh-quiet" data-pic>${I.pic}<span>COPY PICTURE</span></button>${hard ? `<button type="button" class="dsh-btn dsh-quiet" data-again>${I.play}<span>PLAY ANOTHER</span></button>` : first || past ? '' : `<a class="dsh-btn dsh-quiet" href="#/mantle/hard">${I.play}<span>MANTLE HARD</span></a>`}<p class="dsh-hint" role="status"></p></div>`;
      main.innerHTML = `<div class="mt2-end${fresh ? ' in' : ''}">${face(D, 'mt2-face')}<div class="mt2-ans"><small>${ok ? 'YOU GOT HIM IN ' + c + (c === 1 ? ' GUESS' : ' GUESSES') + (S.h ? ', ' + S.h + (S.h === 1 ? ' HINT' : ' HINTS') : '') : 'THE HIDDEN PLAYER WAS'}</small><h2>${esc(D.name)}</h2><p>${esc([POS[D.pos] || D.pos, span(D)].filter(Boolean).join(' | '))}${!hard && !past && ok && st > 1 ? ' | <b>' + st + ' day streak</b>' : ''}</p>${!hard && M.why(n) ? '<p class="mt2-why"><b>IN THE NEWS</b> ' + esc(M.why(n)) + '</p>' : ''}</div>
        ${acts}
        <div class="mt2-tabs" id="mtTabs" hidden></div><div class="mt2-all" id="mtAll" hidden></div>
        <div class="mt2-five"><h3>CLOSEST TO HIM</h3><ol>${close.map(([i, s]) => `<li><b>${esc(M.who(i).name)}</b><span style="color:${tint(Math.max(s, 45))}">${s}</span></li>`).join('')}</ol></div></div>`;
      const dayEl = UI.$('#mtDay', app); if (dayEl && past) dayEl.innerHTML = mine();
      if (!hard && !past) day(); else if (past) everybody();
      // the picture never shows who he is
      pic = UI.shareSheet.picture({ n: hard ? 'hard' : n + 1, link: 'mantle', paint, kick: hard ? 'MANTLE HARD' : 'MANTLE #' + (n + 1), ok, count: c, hints: S.h || 0, scores: S.g.map(i => scoreOf(i).total) }); pic.draw();
      const wire = root => {
        const hint = UI.$('.dsh-hint', root);
        UI.shareSheet.wireSend(UI.$('[data-share]', root), () => UI.shareCard({}, text.replace('__B__', beatLine), '#/mantle', true), hint, 'mantle');
        UI.$('[data-pic]', root).addEventListener('click', async () => { const r = await pic.copy(); if (r === 'copied') UI.toast('Picture copied. Paste it in a chat.'); hint.textContent = r === 'copied' ? 'Picture copied. Paste it in a chat.' : r === 'sent' ? 'Thanks for sharing!' : r ? 'Picture saved. Send it to a friend.' : r === false ? 'The picture did not work. Try SEND TO FRIENDS.' : ''; });
      };
      wire(main);
      const ag = UI.$('[data-again]', main); if (ag) ag.addEventListener('click', again2);
      if (S.g.length) rows(); else listEl.innerHTML = '';
      if (fresh) { if (ok) party(); if (ok && window.SFX && window.SFX.win) { try { window.SFX.win(); } catch (e) { /* no sound */ } } window.scrollTo({ top: 0, behavior: 'smooth' }); if (!past) setTimeout(() => { if (main.isConnected && /^#\/mantle/.test(location.hash)) resultPop(ok, c, acts, wire); }, ok ? 1100 : 500); }
    }
    // the popup when the game ends: how you did, send it to a friend, and what to play next
    function resultPop(ok, c, acts, wire) {
      if (document.querySelector('.dsh-wrap')) return;
      const el = document.createElement('div'); el.className = 'dsh dsh-wrap';
      el.innerHTML = `<div class="dsh-panel dsh-keep mt2-st mt2-pop" role="dialog" aria-modal="true" aria-label="Your result"><button type="button" class="dsh-x" aria-label="Close">${UI.shareSheet.icons.x}</button>
        <p class="dsh-k">${kick.split(' | ')[0]}<span>${ok ? 'YOU GOT HIM IN ' + c + (c === 1 ? ' GUESS' : ' GUESSES') + (S.h ? ', ' + S.h + (S.h === 1 ? ' HINT' : ' HINTS') : '') : 'HE BEAT YOU THIS TIME'}</span></p>${face(D, 'mt2-face')}<h2 class="dsh-t">${esc(D.name)}</h2><div data-vs></div>${acts}</div>`;
      document.body.appendChild(el); const close = UI.shareSheet.modal(el, el.firstElementChild, user => { if (user && !hard && auction() && get('a13-mantle-next') !== today()) { put('a13-mantle-next', today()); UI.shareSheet.nextUp('daily'); } }); popVs = UI.$('[data-vs]', el); if (vs) popVs.innerHTML = vs;
      wire(el); UI.$('.dsh-x', el).addEventListener('click', () => close(true));
      const ag = UI.$('[data-again]', el); if (ag) ag.addEventListener('click', () => { close(false); again2(); });
    }
    // everybody who played that day: how many guesses they needed and who they guessed, with yours marked
    function everybody() {
      if (!UI.profile || !UI.profile.rpc) return;
      numbers(dateOf(n)).then(([d, t]) => {
        const box = UI.$('#mtAll', main), tabs = UI.$('#mtTabs', main), five = UI.$('.mt2-five', main); if (!box || !okCrowd(d) || !d.played) return;
        const times = {}; d.top.forEach(x => { times[x[0]] = x[1]; });
        vs = `<div class="mt2-all">${versus(t, S) + shots(d, S, t)}</div>`; if (popVs && popVs.isConnected) popVs.innerHTML = vs;
        const p = beats(t, S); if (p && t.played >= 5) { beatLine = 'Better than ' + p + '% of players\n'; } if (pic && t && t.avg != null) pic.draw({ tier: p && t.played >= 5 ? 'BETTER THAN ' + p + '% OF PLAYERS' : '', crowd: { dots: spots(d, S).dots, avg: d.played > 1 ? +t.avg : 0 } });
        const cols = versus(t, S) + shots(d, S, t), top = topFive(d, S, T, past);
        const views = [['EVERYBODY', cols]].concat(top ? [['MOST GUESSED', top]] : [], [['CLOSEST', '']], S.g.length ? [['MY GUESSES', null]] : []), sec = app.firstElementChild;   // MY GUESSES: phones only, a computer shows them on the right
        sec.classList.add('crowd');
        tabs.innerHTML = views.map((v, k) => `<button type="button"${v[1] === null ? ' class="mt2-gt"' : ''} data-k="${k}">${v[0]}</button>`).join('');
        const show = k => { UI.$$('button', tabs).forEach((b, j) => { b.classList.toggle('on', j === k); b.setAttribute('aria-pressed', j === k); }); const own = views[k][1] === null; sec.classList.toggle('mine', own); box.innerHTML = views[k][1] || ''; box.hidden = !views[k][1]; five.hidden = own || !!views[k][1]; more2(); };
        tabs.hidden = false; UI.$$('button', tabs).forEach(b => b.addEventListener('click', () => show(+b.dataset.k)));
        if (d.shared > 2 && !past) { crowdOf = {}; S.g.forEach(i => { if (times[i]) crowdOf[i] = times[i] === 1 ? 'only you' : Math.round(100 * times[i] / d.shared) + '% guessed<u> him</u>'; }); if (S.g.length) rows(); }
        show(0);
      }).catch(() => { /* offline: the five closest still show */ });
    }
    // when the next player comes (midnight Pacific), and your own numbers
    function mine() {
      const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' }).split(':').map(Number), left = 1440 - (h % 24) * 60 - m;
      const l = Object.values(all()).filter(s => s && s.fin && Array.isArray(s.g)), w = l.filter(won), avg = w.length ? Math.round(10 * w.reduce((a, s) => a + s.g.length, 0) / w.length) / 10 : 0;
      return (past ? '' : `<span>Next player in <b>${left >= 60 ? Math.floor(left / 60) + 'h ' : ''}${left % 60}m</b></span>`) + (l.length > 1 ? `<span>You solved <b>${w.length} of ${l.length}</b></span>${avg ? `<span>Your average <b>${avg}</b></span>` : ''}` : '');
    }
    // how everybody did today, and a way to keep the streak
    function day() {
      const el = UI.$('#mtDay', app), join = () => { if (UI.profile && !UI.profile.account()) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-small'; b.textContent = 'SIGN IN TO KEEP YOUR STREAK'; b.addEventListener('click', () => UI.profile.open()); el.appendChild(b); } };
      el.innerHTML = mine(); join(); if (!UI.profile || !UI.profile.rpc) return;
      report(n).then(() => reportPicks(n)).catch(() => {}).then(() => { everybody(); return UI.profile.rpc('mantle_stats', { p_day: today(), p_gid: UI.guestId ? UI.guestId() : null }); }).then(d => {
        if (!d || !(d.played > 1) || !el.isConnected) return;
        el.innerHTML = [`<b>${d.played}</b> played today`, `<b>${Math.round(100 * d.won / d.played)}%</b> got him`, d.avg != null ? `<b>${+d.avg}</b> guesses on average` : ''].filter(Boolean).map(t => `<span>${t}</span>`).join('') + mine(); join();
      }).catch(() => { /* offline: the result still shows */ });
    }
    more.innerHTML = (hard || past ? '<a class="btn btn-small" href="#/mantle">TODAY</a>' : '') + (now && !past ? '<a class="btn btn-small" href="#/mantle/past">PAST</a>' : '') + (hard ? '' : '<a class="btn btn-small" href="#/mantle/hard">HARD</a>') + '<button type="button" class="btn btn-small" data-stats>STATS</button><button type="button" class="btn btn-small" data-how aria-label="How to play">?</button>';
    UI.$('[data-how]', app).addEventListener('click', () => how()); UI.$('[data-stats]', app).addEventListener('click', statsPop); fit();
    if (S.fin) end(false); else { ask(); rows(); }
    // before you find him: how many guesses most people need today, once enough have played
    if (!S.fin && !hard && !past && UI.profile && UI.profile.rpc) UI.profile.rpc('mantle_crowd', { p_day: today() }).then(d => {
      const el = UI.$('#mtSay', main); if (!d || !Array.isArray(d.dist) || d.won < 5 || !el || el.textContent) return;
      const w = d.dist.slice(0, 6); el.textContent = 'Most people get him in ' + ['1 to 3', '4 to 6', '7 to 10', '11 to 15', '16 to 25', 'over 25'][w.indexOf(Math.max.apply(null, w))] + ' guesses today.';
    }).catch(() => { /* offline */ });
  }

  // ---------- everybody's numbers: every player counts, signed in or not ----------
  const okCrowd = d => !!d && Array.isArray(d.dist) && Array.isArray(d.top);
  // the shot chart: every player is a dot on a half court, closer to the hoop for fewer guesses. You are the gold ball, the dashed arc is the average,
  // people who gave up sit on the bench. S: your game that day, once it is over
  const EDGE = [[0, 20], [3, 50], [6, 80], [10, 108], [15, 134], [25, 158], [60, 174]];   // guesses, and how far from the hoop that is
  const reach = v => { let k = 1; while (k < 6 && v > EDGE[k][0]) k++; const [a, x] = EDGE[k - 1], [b, y] = EDGE[k]; return x + (y - x) * Math.min(1, (v - a) / (b - a)); };
  // one spot on the floor for each player who found him (a busy day: one spot stands for a few people)
  function spots(d, S) {
    const X = 180, Y = 176, mine = S && S.fin === 'won' ? S.g.length : 0, dots = [];
    const all = (Array.isArray(d.each) ? d.each : d.dist.slice(0, 6).map((c, i) => [[2, 5, 8, 13, 20, 30][i], c])).map(x => x.slice()), me = all.find(x => x[0] === mine); if (me && me[1]) me[1]--;
    const total = all.reduce((n, x) => n + x[1], 0), per = Math.max(1, Math.ceil(total / 140)), size = total > 60 ? 3.6 : total > 20 ? 4.8 : 6.2;
    let k = 0;
    all.forEach(([v, c]) => { for (let i = 0; i < Math.ceil(c / per); i++, k++) { let u = (.17 + k * .618034) % 1; if (mine && Math.abs(v - mine) < 3 && Math.abs(u - .5) < .09) u += u < .5 ? -.1 : .1; const g = Math.PI * (.07 + .86 * u), r = reach(v); dots.push({ x: X + r * Math.cos(g), y: Y - r * Math.sin(g), fill: tint(v <= 3 ? 94 : v <= 6 ? 76 : v <= 10 ? 56 : v <= 15 ? 38 : v <= 25 ? 20 : 6) }); } });
    return { dots, per, size };
  }
  // the picture you send: how many guesses, where that lands on the floor, and the score of each guess. Never who he is.
  function paint(o, im) {
    const c = document.createElement('canvas'), W = 1080, H = 1350, mid = 540; c.width = W; c.height = H; const g = c.getContext('2d'); if (!g) return null;
    const gold = '#e7c75a', cream = '#f2ead8', soft = '#c9c2b0', ink = '#16140f', D = (s, w) => (w || 600) + ' ' + s + 'px Oswald, sans-serif';
    const say = (t, x, y, font, fill, al) => { g.font = font; g.fillStyle = fill; g.textAlign = al || 'center'; g.fillText(t, x, y); return g.measureText(t).width; };
    const box = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    g.fillStyle = ink; g.fillRect(0, 0, W, H); let gr = g.createRadialGradient(mid, 900, 40, mid, 900, 760); gr.addColorStop(0, 'rgba(212,175,55,.24)'); gr.addColorStop(1, 'rgba(212,175,55,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // who made it and which day
    if (im) { g.save(); box(56, 44, 84, 84, 20); g.clip(); g.drawImage(im, 56, 44, 84, 84); g.restore(); }
    say('STARTING', im ? 158 : 56, 105, D(50), cream, 'left'); const w1 = g.measureText('STARTING ').width; say('FIVE', (im ? 158 : 56) + w1, 105, D(50), gold, 'left'); say(o.kick, W - 56, 105, D(50), gold, 'right'); g.fillStyle = 'rgba(212,175,55,.5)'; g.fillRect(56, 150, W - 112, 3);
    // the number
    say('WHO IS THE HIDDEN PLAYER?', mid, 226, D(52), cream);
    const n = o.ok ? String(o.count) : '?', a = o.ok ? 'GOT HIM IN' : 'HE GOT', b = o.ok ? (o.count === 1 ? 'GUESS' : 'GUESSES') : 'AWAY'; g.font = D(70); const wa = g.measureText(a).width, wb = g.measureText(b).width; g.font = D(290); const wn = g.measureText(n).width, tot = wa + wn + wb + 72, x0 = mid - tot / 2;
    say(a, x0, 450, D(70), cream, 'left'); say(n, x0 + wa + 36, 492, D(290), gold, 'left'); say(b, x0 + wa + wn + 72, 450, D(70), cream, 'left');
    const tag = o.tier || (o.hints ? 'WITH ' + o.hints + (o.hints === 1 ? ' HINT' : ' HINTS') : ''); if (tag) { g.font = D(46); const w = g.measureText(tag).width + 64; g.fillStyle = gold; box(mid - w / 2, 524, w, 74, 10); g.fill(); say(tag, mid, 578, D(46), ink); }
    // the floor: closer to the hoop means fewer guesses
    const k = 2.22, fy = 1026, X = x => mid + (x - 180) * k, Y = y => fy + (y - 176) * k, half = r => { g.beginPath(); g.arc(mid, fy, r * k, Math.PI, 0); };
    half(178); g.fillStyle = 'rgba(212,175,55,.10)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(201,194,176,.30)'; EDGE.slice(1, 6).forEach(([v, r]) => { half(r); g.stroke(); say(String(v), mid + r * k, fy + 34, D(26), soft); });
    g.fillStyle = soft; g.fillRect(mid - 178 * k, fy - 2, 356 * k, 5); g.strokeStyle = '#e45822'; g.lineWidth = 6; g.beginPath(); g.arc(mid, fy - 22, 14, 0, 7); g.stroke();
    if (o.crowd) { o.crowd.dots.forEach(p => { g.beginPath(); g.arc(X(p.x), Y(p.y), o.crowd.dots.length > 60 ? 8 : 13, 0, 7); g.fillStyle = p.fill; g.fill(); g.lineWidth = 3; g.strokeStyle = ink; g.stroke(); }); if (o.crowd.avg) { g.setLineDash([12, 12]); g.lineWidth = 5; g.strokeStyle = cream; half(reach(o.crowd.avg)); g.stroke(); g.setLineDash([]); say('AVERAGE ' + o.crowd.avg, mid - reach(o.crowd.avg) * k, fy + 34, D(26), cream); } }
    if (o.ok) { const y = fy - reach(o.count) * k, R = 27; g.beginPath(); g.arc(mid, y, R, 0, 7); g.fillStyle = '#d4af37'; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(mid - R, y); g.lineTo(mid + R, y); g.moveTo(mid, y - R); g.lineTo(mid, y + R); g.moveTo(mid - 19, y - 19); g.quadraticCurveTo(mid - 2, y, mid - 19, y + 19); g.moveTo(mid + 19, y - 19); g.quadraticCurveTo(mid + 2, y, mid + 19, y + 19); g.stroke(); g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = ink; g.font = D(44); g.textAlign = 'left'; g.strokeText('ME', mid + 40, y + 16); say('ME', mid + 40, y + 16, D(44), gold, 'left'); }
    // every guess as a jersey, first to last (a long game: the last eight)
    const l = o.scores.slice(-8), z = 112, gap = 12, L = mid - (l.length * z + (l.length - 1) * gap) / 2, shirt = new Path2D('M11.5 2h6.2c.2 5 2.7 8 6.3 8s6.1-3 6.3-8h6.2c.1 7.5 2.3 12 7.5 14v27.5a2.5 2.5 0 0 1-2.5 2.5h-35A2.500 2.500 0 0 1 4 43.500V16c5.200-2 7.400-6.500 7.500-14z');
    l.forEach((v, i) => { const x = L + i * (z + gap), y = 1082; g.save(); g.translate(x, y); g.scale(z / 48, z / 48); g.fillStyle = tint(v); g.fill(shirt); g.restore(); say(String(v), x + z / 2, y + 88, D(v > 99 ? 46 : 54), v >= 100 || (v >= 25 && v < 70) ? ink : '#fff'); });
    // the dare
    g.fillStyle = gold; g.fillRect(0, 1222, W, 128); say(o.ok ? 'CAN YOU BEAT ME?' : 'CAN YOU FIND HIM?', 56, 1308, D(60), ink, 'left'); say('playstartingfive.com/mantle', W - 56, 1303, '700 36px Barlow, sans-serif', ink, 'right');
    return c;
  }
  function shots(d, S, t) {
    const X = 180, Y = 176, on = S && S.fin, ok = on && S.fin === 'won', mine = ok ? S.g.length : 0, a = t && t.avg != null && d.played > 1 ? +t.avg : 0;
    const P = spots(d, S), per = P.per, dots = P.dots.map((o, k) => `<circle class="dot" cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${P.size}" fill="${o.fill}" style="--o:${Math.min(k, 40)}"/>`);
    const arc = (r, cls) => `<path class="${cls}" d="M${X - r} ${Y}A${r} ${r} 0 0 1 ${X + r} ${Y}"/>`;
    const quit = d.dist[6] || 0, benchMe = on && !ok, bench = Math.min(quit, 14), my = Y - reach(mine);
    return `<svg class="mt2-court" viewBox="0 0 360 212" role="img" aria-label="${ok ? 'You needed ' + mine + '. ' : ''}${a ? 'The average is ' + a + '. ' : ''}${d.played} played, ${quit} gave up."><path class="floor" d="M2 ${Y}A178 178 0 0 1 358 ${Y}Z"/>
      ${EDGE.slice(1, 6).map(([v, r]) => arc(r, 'ring') + `<text x="${X + r}" y="${Y + 12}">${v}</text>`).join('')}<path class="line" d="M2 ${Y}H358"/><path class="line" d="M164 ${Y - 3}h32"/><circle class="rim" cx="${X}" cy="${Y - 9}" r="6"/>
      ${dots.join('')}${a ? arc(reach(a), 'avg') + `<text class="avgt" x="${X - reach(a)}" y="${Y + 12}">AVG ${a}</text>` : ''}
      ${ok ? `<g class="me"><circle cx="${X}" cy="${my}" r="9.5"/><path d="M${X - 9.5} ${my}h19M${X} ${my - 9.5}v19M${X - 6.7} ${my - 6.7}q6 6.7 0 13.4M${X + 6.7} ${my - 6.7}q-6 6.7 0 13.4"/><text x="${X + 14}" y="${my + 5}">YOU ${mine}</text></g>` : ''}
      ${quit ? `<text class="bench" x="4" y="${Y + 31}">BENCH</text>${Array.from({ length: bench }, (_, i) => `<circle class="quit${benchMe && !i ? ' my' : ''}" cx="${54 + i * 15}" cy="${Y + 26}" r="5"/>`).join('')}<text class="bench" x="${54 + bench * 15}" y="${Y + 31}">${benchMe ? 'YOU' + (quit > 1 ? ' AND ' + (quit - 1) + ' MORE' : '') : quit} GAVE UP</text>` : ''}</svg>
      <p class="mt2-note">${d.played === 1 && on ? 'First one in today. Check back later.' : 'Closer to the hoop means fewer guesses.' + (per > 1 ? ' Each dot is ' + per + ' people.' : '')}</p>`;
  }
  // you next to everybody: the share of players you beat, or the average when you beat nobody yet
  const beats = (t, S) => t && won(S) && t.played > 1 ? Math.round(100 * t.beat / (t.played - 1)) : 0;
  function versus(t, S) {
    if (!t || t.avg == null || !S.fin || t.played < 2) return '';
    const p = beats(t, S); return p ? `<p class="mt2-beat">BETTER THAN <b>${p}%</b> OF PLAYERS</p>` : won(S) && S.g.length <= +t.avg ? '<p class="mt2-beat">TIED FOR THE BEST TODAY</p>' : '';
  }
  const numbers = day => Promise.all([UI.profile.rpc('mantle_crowd', { p_day: day }), UI.profile.rpc('mantle_stats', { p_day: day, p_gid: UI.guestId ? UI.guestId() : null }).catch(() => null)]);
  // the players guessed the most, never the answer itself; '' until two people's guesses are in
  function topFive(d, S, T, past) {
    const M = window.MANTLE, times = {}, mineToo = i => S.g.includes(i), list = d.shared > 1 ? d.top.filter(x => x[0] !== T && x[0] < M.count).slice(0, 5) : []; if (!list.length) return '';
    d.top.forEach(x => { times[x[0]] = x[1]; });
    const solo = d.top.length < 600 ? S.g.filter(i => i !== T && times[i] === 1) : [], hit = S.g.filter(i => i !== T && times[i] > 1).length;
    return `<ol class="mt2-top5">${list.map(([i, c]) => { const p = M.who(i); return `<li class="${mineToo(i) ? 'me' : ''}" style="--k:${tint(M.score(i, T).total)}">${face(p, 'mt2-ff')}<b>${esc(p.name)}</b>${mineToo(i) ? '<em>YOU TOO</em>' : ''}<span>${Math.round(100 * c / d.shared)}%</span></li>`; }).join('')}</ol><p class="mt2-note">${solo.length && !past ? 'Only you guessed <b>' + esc(M.who(solo[solo.length - 1]).name) + '</b>' : hit ? '<b>' + hit + '</b> of your guesses ' + (hit === 1 ? 'was' : 'were') + ' popular' : 'Nobody thinks like you'}</p>`;
  }
  // the same five as faces in one row, for the stats screen
  function topRow(d, S, T) {
    const M = window.MANTLE, list = d.shared > 1 ? d.top.filter(x => x[0] !== T && x[0] < M.count).slice(0, 5) : []; if (!list.length) return '';
    return `<div class="mt2-mg"><h3>MOST GUESSED</h3><ol>${list.map(([i, c]) => { const p = M.who(i), w = p.name.split(' '); return `<li class="${S.g.includes(i) ? 'me' : ''}" title="${esc(p.name)}">${face(p, 'mt2-ff')}<b>${esc(w.slice(1).join(' ') || w[0])}</b><span>${Math.round(100 * c / d.shared)}%</span></li>`; }).join('')}</ol></div>`;
  }
  // the STATS button: today's numbers and your own, at any time
  function statsPop() {
    const M = window.MANTLE, n = dayNo(), S = all()[n] || { g: [], h: 0 }, T = M.target('daily', n), el = document.createElement('div'); el.className = 'dsh dsh-wrap';
    const l = Object.values(all()).filter(s => s && s.fin && okDay(s)), w = l.filter(won), card = (k, v) => `<div><b>${v}</b><small>${k}</small></div>`;
    el.innerHTML = `<div class="dsh-panel dsh-keep mt2-st" role="dialog" aria-modal="true" aria-label="Mantle stats"><button type="button" class="dsh-x" aria-label="Close">${UI.shareSheet.icons.x}</button><h2 class="dsh-t">MANTLE #${n + 1}</h2>
      <div data-day><p class="mt2-note">Counting everybody...</p></div>
      <div class="mt2-you"><h3>YOU, ALL TIME</h3><div class="mt2-nums">${card('PLAYED', l.length) + card('GOT HIM', w.length) + card('AVERAGE GUESSES', w.length ? Math.round(10 * w.reduce((a, s) => a + s.g.length, 0) / w.length) / 10 : '-') + card('STREAK', streak())}</div></div></div>`;
    document.body.appendChild(el); const close = UI.shareSheet.modal(el, el.firstElementChild), box = el.querySelector('[data-day]');
    el.querySelector('.dsh-x').addEventListener('click', () => close(true));
    const send = S.fin ? report(n).then(() => reportPicks(n)).catch(() => {}) : Promise.resolve();
    send.then(() => numbers(today())).then(([d, t]) => {
      if (!okCrowd(d)) throw new Error('no numbers');
      if (!d.played) { box.innerHTML = '<p class="mt2-note">Nobody has found today\'s player yet. Be the first.</p>'; return; }
      const top = S.fin ? topRow(d, S, T) : '';
      box.innerHTML = `<div class="mt2-nums">${card(d.played === 1 ? 'PERSON PLAYED' : 'PEOPLE PLAYED', d.played) + card('GOT HIM', Math.round(100 * d.won / d.played) + '%') + card('AVERAGE GUESSES', t && t.avg != null ? +t.avg : '-')}</div><div class="mt2-sh">${versus(t, S)}${shots(d, S, t)}</div>` + (top || (S.fin ? '' : '<p class="mt2-note">Finish today\'s player to see who got guessed the most.</p>'));
    }).catch(() => { box.innerHTML = '<p class="mt2-note">The numbers did not load. Check your connection and try again.</p>'; });
  }

  // the room under the top bar; off again on any other page
  function fit() { const b = document.querySelector('.topbar'); document.body.classList.add('mt2-on'); document.body.style.setProperty('--mt-top', Math.round(b ? b.getBoundingClientRect().height : 60) + 'px'); window.scrollTo(0, 0); }
  window.addEventListener('hashchange', () => { if (!/^#\/mantle/.test(location.hash)) document.body.classList.remove('mt2-on'); });
  window.addEventListener('resize', () => { if (document.body.classList.contains('mt2-on')) fit(); });

  function archive(app, now) {
    redraw = () => archive(app, now);
    const m = all(), l = []; for (let i = now - 1; i >= Math.max(0, now - 60); i--) l.push(i);
    const date = i => new Date(Date.parse(EPOCH + 'T12:00:00Z') + i * 86400000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    app.innerHTML = `<section class="mt2"><div class="mt2-top"><div><small>MANTLE</small><h1>PAST DAYS</h1></div><a class="btn btn-small" href="#/mantle">TODAY'S PLAYER</a></div>
      <div class="mt2-days">${l.map(i => { const s = m[i]; return `<a href="#/mantle/past/${i + 1}"${s && s.fin ? ' class="done"' : ''}><b>#${i + 1}</b><span>${date(i)}</span><small>${won(s) ? 'GOT HIM IN ' + s.g.length : s && s.fin ? 'SEEN' : s && s.g.length ? 'KEEP GOING' : 'PLAY'}</small></a>`; }).join('')}</div></section>`; fit();
  }

  // signed in: today's result is known before the main menu is read
  if (UI.profile && UI.profile.account()) setTimeout(sync, 1500);

  function how() {
    const el = document.createElement('div'); el.className = 'dsh dsh-wrap';
    el.innerHTML = `<div class="dsh-panel dsh-keep mt2-how" role="dialog" aria-modal="true" aria-label="How to play Mantle"><button type="button" class="dsh-x" aria-label="Close">${UI.shareSheet.icons.x}</button><h2 class="dsh-t">HOW MANTLE WORKS</h2>
      <p>One NBA player is hidden. Everyone gets the same one each day.</p><p>Guess any player. You get a score from <b>0 to 99</b> for how alike the two careers are. <b>100</b> means you found him.</p><p>Everybody's results count, signed in or not. The daily has no hints. Hard and past days do.</p><p>Blue is <b>cold</b>, gold is <b>warm</b>, orange is <b>hot</b>, red is <b>on fire</b>.</p>
      <p>Playing together counts the most. Then the same teams, position, era, awards and career length.</p><button type="button" class="dsh-btn dsh-gold" data-ok>GOT IT</button></div>`;
    document.body.appendChild(el); const close = UI.shareSheet.modal(el, el.firstElementChild);
    el.querySelector('.dsh-x').addEventListener('click', () => close(true)); el.querySelector('[data-ok]').addEventListener('click', () => close(true));
  }
})();
