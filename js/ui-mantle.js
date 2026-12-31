// Mantle: guess the hidden player. Every guess gets a score for how close the two careers are.
// Routes: #/mantle (today's player), #/mantle/past/12 (an old day), #/mantle/hard (a lesser known player, new every time).
// Rules and data load on the first visit: js/mantle-rules.js and data/mantle.js. Styles: css/ui-mantle.css.
(function () {
  'use strict';
  const esc = UI.esc, KEY = 'a13-mantle', HARD = 'a13-mantle-hard', OPEN_HINT = 3;
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const EPOCH = '2026-12-31';   // day #1 here. The answers run in the original order from the top of the list
  const dayNo = () => Math.max(0, Math.round((Date.parse(today() + 'T00:00:00Z') - Date.parse(EPOCH + 'T00:00:00Z')) / 86400000));
  const all = () => get(KEY) || {};
  const won = s => !!(s && s.fin === 'won');
  function streak() { const m = all(); let n = dayNo(), c = 0; if (!won(m[n])) n--; while (won(m[n]) && !m[n].late) { c++; n--; } return c; }
  UI.mantle = { today: () => { const s = all()[dayNo()]; return { done: !!(s && s.fin), won: won(s), guesses: s ? s.g.length : 0, n: streak(), no: dayNo() + 1 }; },
    // a link to today's player for the end of the Auction Daily; nothing once it is played
    next: cls => UI.mantle.today().done ? '' : `<a class="${cls}" href="#/mantle"><span>TRY THE DAILY MANTLE</span></a>` };

  let loading = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.appendChild(s); });
  const load = () => window.MANTLE ? Promise.resolve() : loading || (loading = script('data/mantle.js').then(() => script('js/mantle-rules.js')).catch(e => { loading = null; throw e; }));

  const word = s => s >= 100 ? 'YOU GOT HIM' : s >= 70 ? 'SO CLOSE' : s >= 45 ? 'CLOSE' : s >= 25 ? 'WARM' : 'COLD';
  const heat = s => s >= 70 ? 'h4' : s >= 45 ? 'h3' : s >= 25 ? 'h2' : 'h1';
  const POS = { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' };
  const span = d => (d.from - 1) + ' to ' + d.to;
  const why = r => [[r.together, 'Teammates'], [r.teams, r.together ? '' : 'Same team, other years'], [r.pos === 10, 'Same position'], [r.pos === 5, 'Close position'], [r.era >= 7, 'Same era'],
    [r.star, 'All-Stars together'], [r.nba, 'All-NBA together'], [r.def, 'All-Defense together'], [r.rookie, 'All-Rookie together'], [r.award, 'Same award']].filter(x => x[0] && x[1]).map(x => x[1]);
  const STARS = ['LeBron James', 'Michael Jordan', 'Stephen Curry', 'Shaquille O\'Neal', 'Larry Bird', 'Wilt Chamberlain'];
  const face = (d, cls) => UI.faceImg({ id: d.br || '', name: d.name, nbaId: d.nbaId || 0 }, '#463f35', cls);

  UI.pages.mantle = function (app, arg) {
    app.innerHTML = '<div class="loading">Opening Mantle...</div>';
    const here = location.hash;
    load().then(() => { if (location.hash === here) play(app, String(arg || '')); }, () => { if (location.hash === here) app.innerHTML = UI.empty('MANTLE DID NOT LOAD', 'Check your connection and try again.', '<a class="btn btn-gold" href="#/home">HOME</a>'); });
  };
  UI.pages.mantle.navLabel = 'Mantle';

  function play(app, arg) {
    const M = window.MANTLE, now = dayNo(), hard = arg.indexOf('hard') === 0, pm = /^past\/(\d+)/.exec(arg), past = pm && +pm[1] >= 1 && +pm[1] <= now;
    const n = past ? +pm[1] - 1 : now;
    if (arg === 'past' && now) return archive(app, now);
    let S;
    if (hard) { S = get(HARD); const l = M.list('hard'); if (!S || S.fin || !Array.isArray(S.g) || S.t == null) S = { t: l[Math.floor(Math.random() * l.length)], g: [], h: 0 }; } else S = all()[n] || { g: [], h: 0 };
    const T = hard ? S.t : M.target('daily', n), D = M.who(T);
    const save = () => { if (hard) return put(HARD, S); const m = all(); m[n] = S; put(KEY, m); };
    const scoreOf = i => i === T ? { total: 100 } : M.score(i, T);
    const kick = hard ? 'MANTLE | HARD' : past ? 'MANTLE | PAST DAY #' + (n + 1) : 'MANTLE #' + (n + 1) + ' | NEW EVERY DAY';

    app.innerHTML = `<section class="mt2">
      <div class="mt2-top"><div><small>${kick}</small><h1>WHO IS THE HIDDEN PLAYER?</h1></div><nav class="mt2-nav" aria-label="More Mantle"></nav></div>
      <div class="mt2-box"><div id="mtMain"></div></div>
      <div id="mtList"></div></section>`;
    const main = UI.$('#mtMain', app), listEl = UI.$('#mtList', app), more = UI.$('.mt2-nav', app);

    let guess = () => {};
    function ask() {
      main.innerHTML = `<form class="mt2-ask" autocomplete="off"><label for="mtIn">Guess any NBA player, past or present</label>
        <div class="mt2-in"><input id="mtIn" type="text" placeholder="Type a name" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="go" role="combobox" aria-expanded="false" aria-controls="mtSug" aria-autocomplete="list"><button class="btn btn-gold" type="submit">GUESS</button></div>
        <ul id="mtSug" role="listbox" hidden></ul></form>
        <p class="mt2-say" id="mtSay" role="status"></p><div class="mt2-know" id="mtKnow"></div><div class="mt2-hints" id="mtHints"></div>`;
      const inp = UI.$('#mtIn', main), sug = UI.$('#mtSug', main), form = UI.$('form', main); let hits = [], on = 0;
      const mark = () => UI.$$('li', sug).forEach((li, k) => { li.classList.toggle('on', k === on); li.setAttribute('aria-selected', k === on); if (k === on) inp.setAttribute('aria-activedescendant', li.id); });
      const shut = () => { hits = []; sug.hidden = true; sug.innerHTML = ''; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
      const open = () => {
        hits = M.search(inp.value, 6); on = 0; if (!hits.length) return shut();
        sug.innerHTML = hits.map((i, k) => { const d = M.who(i), used = S.g.includes(i); return `<li id="mtS${k}" role="option" data-i="${i}"${used ? ' class="used"' : ''}>${face(d, 'mt2-sf')}<b>${esc(d.name)}</b><small>${used ? 'Already guessed' : esc((d.pos ? d.pos + ' | ' : '') + span(d))}</small></li>`; }).join('');
        sug.hidden = false; inp.setAttribute('aria-expanded', 'true'); mark();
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
      const g = S.g.map(i => ({ d: M.who(i), r: scoreOf(i) })), names = l => esc(l.slice(-2).map(x => x.d.name).join(', '));
      const pos = S.h > 0 || g.some(x => x.r.pos === 10), mate = g.filter(x => x.r.together), club = g.filter(x => x.r.teams && !x.r.together), era = g.filter(x => x.r.era >= 7).sort((a, b) => a.r.era - b.r.era);
      const box = (k, v) => `<div class="${v ? 'on' : ''}"><small>${k}</small><b>${v || '?'}</b></div>`;
      el.innerHTML = box('POSITION', pos ? esc(HINTS[0]()[1]) : '') + box('YEARS', S.h > 1 ? esc(HINTS[1]()[1]) : era.length ? 'Started near ' + esc(era[era.length - 1].d.name) : '') +
        box('TEAM', mate.length ? 'Played with ' + names(mate) : S.h > 2 ? esc(HINTS[2]()[1]) : club.length ? 'Same team as ' + names(club) : '') + box('NAME', S.h > 3 ? esc(HINTS[3]()[1]) : '');
    }
    // one hint at a time, from vague to strong
    const HINTS = [() => ['POSITION', POS[D.pos] || D.pos || 'Not listed'], () => ['YEARS', span(D)], () => { const c = {}; D.seasons.forEach(x => { const t = x.slice(0, 3); c[t] = (c[t] || 0) + 1; }); return ['A TEAM', Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'None']; }, () => ['FIRST LETTERS', D.name.split(' ').map(x => x[0] + '.').join(' ')]];
    function hints() {
      const el = UI.$('#mtHints', main); if (!el) return;
      const left = OPEN_HINT - S.g.length;
      know();
      el.innerHTML =
        (S.h < HINTS.length ? `<button type="button" class="btn btn-small" data-hint${left > 0 ? ' disabled' : ''}>${left > 0 ? 'HINT AFTER ' + left + ' MORE ' + (left === 1 ? 'GUESS' : 'GUESSES') : S.h ? 'ANOTHER HINT' : 'GET A HINT'}</button>` : '') +
        (S.g.length >= OPEN_HINT ? '<button type="button" class="btn btn-small" data-give>SHOW THE ANSWER</button>' : '');
      const h = UI.$('[data-hint]', el), g = UI.$('[data-give]', el);
      if (h) h.addEventListener('click', () => { S.h++; save(); hints(); });
      if (g) g.addEventListener('click', () => { if (g.dataset.sure) { S.fin = 'gave'; save(); end(true); } else { g.dataset.sure = 1; g.textContent = 'TAP AGAIN TO GIVE UP'; } });
    }
    function rows(fresh) {
      const l = S.g.map((i, k) => ({ i, k, r: scoreOf(i) })).sort((a, b) => b.r.total - a.r.total || a.k - b.k);
      if (!l.length) { listEl.innerHTML = `<h2 class="mt2-h">NOT SURE? TAP A STAR TO START</h2><div class="mt2-stars">${STARS.map(n => M.search(n, 1)[0]).filter(i => i != null).map(i => `<button type="button" data-star="${i}">${face(M.who(i), 'mt2-stf')}<b>${esc(M.who(i).name)}</b></button>`).join('')}</div>`; UI.$$('[data-star]', listEl).forEach(b => b.addEventListener('click', () => guess(+b.dataset.star))); return; }
      const row = x => { const d = M.who(x.i), w = why(x.r); return `<li class="mt2-row ${heat(x.r.total)}${x.i === fresh ? ' new' : ''}${x.i === T ? ' hit' : ''}"><b class="mt2-sc">${x.r.total}</b>${face(d, 'mt2-rf')}<div><h3>${esc(d.name)}</h3><p>${x.i === T ? 'That is him!' : w.length ? w.map(t => `<span>${t}</span>`).join('') : 'Not much in common'}</p><i style="--w:${x.r.total}%"></i></div><small>${word(x.r.total)}</small></li>`; };
      
      listEl.innerHTML = `<h2 class="mt2-h">${l.length} ${l.length === 1 ? 'GUESS' : 'GUESSES'} | CLOSEST FIRST</h2><ul class="mt2-rows" tabindex="0" aria-label="Your guesses">${l.map(row).join('')}</ul>`;
      const nw = UI.$('.mt2-row.new', listEl), ul = UI.$('.mt2-rows', listEl); if (nw && ul) ul.scrollTop = Math.max(0, nw.offsetTop - ul.offsetTop - 60);
    }
    const sq = s => s >= 100 ? '\u{1F7E9}' : s >= 70 ? '\u{1F7E8}' : s >= 45 ? '\u{1F7E7}' : s >= 25 ? '\u{1F7EB}' : '\u{2B1B}';
    function end(fresh) {
      const ok = S.fin === 'won', c = S.g.length, close = M.closest(T, 5), st = streak();
      const text = 'Starting Five Mantle' + (hard ? ' (Hard)' : ' #' + (n + 1)) + '\n' + (ok ? 'Got him in ' + c + (c === 1 ? ' guess' : ' guesses') + (S.h ? ', ' + S.h + (S.h === 1 ? ' hint' : ' hints') : '') : 'He beat me') + '\n' + S.g.slice(-10).map(i => sq(scoreOf(i).total)).join('') + '\nplaystartingfive.com/#/mantle';
      const dd = (() => { try { return UI.ranked.dailyToday(); } catch (e) { return null; } })();
      main.innerHTML = `<div class="mt2-end${fresh ? ' in' : ''}">${face(D, 'mt2-face')}<div class="mt2-ans"><small>${ok ? 'YOU GOT HIM IN ' + c + (c === 1 ? ' GUESS' : ' GUESSES') : 'THE HIDDEN PLAYER WAS'}</small><h2>${esc(D.name)}</h2><p>${esc([POS[D.pos] || D.pos, span(D)].filter(Boolean).join(' | '))}${!hard && !past && ok && st > 1 ? ' | <b>' + st + ' day streak</b>' : ''}</p></div>
        <div class="mt2-acts">${hard ? '<button type="button" class="btn btn-gold btn-big" data-again>PLAY ANOTHER</button>' : dd && !dd.done && !past ? '<a class="btn btn-gold btn-big" href="#/daily">PLAY THE AUCTION DAILY</a>' : ''}<button type="button" class="btn${hard || (dd && !dd.done && !past) ? '' : ' btn-gold'} btn-big" data-share>SHARE</button></div>
        <div class="mt2-five"><h3>CLOSEST TO HIM</h3><ol>${close.map(([i, s]) => `<li><b>${esc(M.who(i).name)}</b><span>${s}</span></li>`).join('')}</ol></div></div>`;
      UI.$('[data-share]', main).addEventListener('click', () => UI.copy(text, 'Copied. Paste it to a friend.'));
      const ag = UI.$('[data-again]', main); if (ag) ag.addEventListener('click', () => { put(HARD, null); play(app, 'hard'); window.scrollTo(0, 0); });
      if (S.g.length) rows(); else listEl.innerHTML = '';
      if (fresh) { if (ok && window.SFX && window.SFX.win) { try { window.SFX.win(); } catch (e) { /* no sound */ } } window.scrollTo({ top: 0, behavior: 'smooth' }); }
    }
    more.innerHTML = (hard || past ? '<a class="btn btn-small" href="#/mantle">TODAY</a>' : '') + (now && !past ? '<a class="btn btn-small" href="#/mantle/past">PAST</a>' : '') + (hard ? '' : '<a class="btn btn-small" href="#/mantle/hard">HARD</a>') + '<button type="button" class="btn btn-small" data-how aria-label="How to play">?</button>';
    UI.$('[data-how]', app).addEventListener('click', () => how()); fit();
    if (S.fin) end(false); else { ask(); rows(); }
  }

  // the room under the top bar; off again on any other page
  function fit() { const b = document.querySelector('.topbar'); document.body.classList.add('mt2-on'); document.body.style.setProperty('--mt-top', Math.round(b ? b.getBoundingClientRect().height : 60) + 'px'); window.scrollTo(0, 0); }
  window.addEventListener('hashchange', () => { if (!/^#\/mantle/.test(location.hash)) document.body.classList.remove('mt2-on'); });
  window.addEventListener('resize', () => { if (document.body.classList.contains('mt2-on')) fit(); });

  function archive(app, now) {
    const m = all(), l = []; for (let i = now - 1; i >= Math.max(0, now - 60); i--) l.push(i);
    const date = i => new Date(Date.parse(EPOCH + 'T12:00:00Z') + i * 86400000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    app.innerHTML = `<section class="mt2"><div class="mt2-top"><div><small>MANTLE</small><h1>PAST DAYS</h1></div><a class="btn btn-small" href="#/mantle">TODAY'S PLAYER</a></div>
      <div class="mt2-days">${l.map(i => { const s = m[i]; return `<a href="#/mantle/past/${i + 1}"${s && s.fin ? ' class="done"' : ''}><b>#${i + 1}</b><span>${date(i)}</span><small>${won(s) ? 'GOT HIM IN ' + s.g.length : s && s.fin ? 'SEEN' : s && s.g.length ? 'KEEP GOING' : 'PLAY'}</small></a>`; }).join('')}</div></section>`; fit();
  }

  function how() {
    const el = document.createElement('div'); el.className = 'dsh dsh-wrap';
    el.innerHTML = `<div class="dsh-panel dsh-keep mt2-how" role="dialog" aria-modal="true" aria-label="How to play Mantle"><button type="button" class="dsh-x" aria-label="Close">${UI.shareSheet.icons.x}</button><h2 class="dsh-t">HOW MANTLE WORKS</h2>
      <p>One NBA player is hidden. Everyone gets the same one each day.</p><p>Guess any player. You get a score from <b>0 to 99</b> for how alike the two careers are. <b>100</b> means you found him.</p>
      <p>Playing together counts the most. Then the same teams, position, era, awards and career length.</p><button type="button" class="dsh-btn dsh-gold" data-ok>GOT IT</button></div>`;
    document.body.appendChild(el); const close = UI.shareSheet.modal(el, el.firstElementChild);
    el.querySelector('.dsh-x').addEventListener('click', () => close(true)); el.querySelector('[data-ok]').addEventListener('click', () => close(true));
  }
})();
