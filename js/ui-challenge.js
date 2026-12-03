// Draft Challenge pages (#/challenge): setup, the pick board (free pick or the wheel), the all-time snake
// draft, the season sim with a live record, and the results card. Logic lives in js/challenge.js.
// Results stay in this browser (localStorage), apart from the Association saves.
(function () {
  'use strict';
  const UI = window.UI;
  const C = window.CHALLENGE;
  if (!UI || !C) return;
  const P = UI.pages = UI.pages || {};
  const esc = UI.esc;
  const KEY_SETUP = 'a13-ch-setup', KEY_CUR = 'a13-ch-cur', KEY_RES = 'a13-ch-results';
  const POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  const BUILD = {
    free: { label: 'PICK ANY FIVE', note: 'Search the whole league and take whoever you want.' },
    wheel: { label: 'SPIN THE WHEEL', note: 'Five spins. Take one player from each team the wheel lands on. One re-spin.' }
  };

  const ls = {
    get(k) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const NEWEST = ((C.SEASONS || []).filter(x => x.ready !== false).slice(-1)[0] || { year: 2013 }).year;   // a first visit opens on the newest season
  let SETUP = Object.assign({ mode: 'year', year: NEWEST, build: 'free', team: '', name: '', injuries: true, era: 2013, cap: 0, ratings: true }, {});   // every visit starts fresh, last game's setup is not remembered
  SETUP.skip = [];   // every visit starts with all seasons on, not the last game's picks
  let CUR = null;        // { cfg, used: [], respins, spin, dr }
  let RUN = null;        // the season being simmed { ch, fast, paused }
  let VIEW = { pos: '', q: '', team: '', season: '', letter: '', sort: 'ovr', bud: '', lim: 60 };   // stars first (ratings off falls back to A to Z)
  let ODDS = null;       // run it back 10 times

  // ---------- small helpers ----------
  // ratings off (cfg.noRatings): no overalls and no fit grades while you draft; they show once the season is played
  const noR = () => !!(CUR && CUR.cfg && CUR.cfg.noRatings);
  const ovrSpan = (v, txt) => (noR() ? '' : `<span class="ch-ovr ${UI.ovrClass(v)}">${txt != null ? txt : v}</span>`);
  const seasonLabel = y => (C.seasonInfo(y) || {}).label || String(y);
  const short = y => "'" + String(y - 1).slice(2) + '-' + String(y).slice(2);
  function teamOf(list, abbr) { return (list || []).find(t => t.abbr === abbr) || { abbr, city: abbr, name: '', colors: ['#333', '#777'], logo: null }; }
  function tName(t) { return ((t.city || '') + ' ' + (t.name || '')).trim(); }
  function logo(t, size) {
    if (!t.logo && UI.logoSrc) { const src = UI.logoSrc(t); if (src) t = Object.assign({}, t, { logo: src }); }
    if (UI.noArt && UI.noArt()) t = Object.assign({}, t, { logo: null });
    const c1 = (t.colors && t.colors[0]) || '#333', c2 = (t.colors && t.colors[1]) || '#999';
    const img = t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy"${t.logoNoRef ? ' referrerpolicy="no-referrer"' : ''} onerror="this.parentNode.classList.add('nologo');this.remove()">` : '';
    return `<span class="logo${t.logo ? '' : ' nologo'}${UI.darkLogo && UI.darkLogo(t) ? ' dark' : ''}" style="--c1:${esc(c1)};--c2:${esc(c2)};--sz:${size || 40}px" title="${esc(tName(t))}">${img}<b>${esc(t.abbr)}</b></span>`;
  }
  function face(p, color, cls) { return UI.faceImg(p, color, cls); }
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const pct = v => v == null ? '-' : v.toFixed(1);
  function saveCur() {
    if (!CUR) { ls.del(KEY_CUR); return; }
    ls.set(KEY_CUR, { cfg: CUR.cfg, used: CUR.used, respins: CUR.respins, spin: CUR.spin, draft: CUR.dr ? CUR.dr.picks.map(x => x.key) : null, ext: CUR.dr ? Object.keys(CUR.dr.ext || {}).map(Number) : [] });
  }
  function results() { return ls.get(KEY_RES) || []; }
  function keepResult(r) {
    const list = results();
    list.unshift(r);
    while (list.length > 8) list.pop();
    // a full browser storage: drop the oldest until it fits
    while (list.length && !ls.set(KEY_RES, list)) list.pop();
  }
  function seasonTeams(cfg) { const d = C.seasonData(cfg.mode === 'alltime' ? 2013 : cfg.year); return d ? d.teams : []; }

  // Restores a challenge in progress after a reload.
  function restore() {
    if (CUR) return true;
    const s = ls.get(KEY_CUR);
    if (!s || !s.cfg) return false;
    if (s.cfg.mode === 'alltime' && !C.loaded(2013)) return false;
    if (s.cfg.mode !== 'alltime' && !needYears(s.cfg).every(y => C.loaded(y))) return false;
    if (s.cfg.mode === 'alltime' && (s.ext || []).some(y => !C.loaded(y))) return false;   // the seasons whose full rosters joined the pool load first
    try {
      CUR = { cfg: s.cfg, used: s.used || [], respins: s.respins != null ? s.respins : 1, spin: s.spin || null, dr: null };
      if (s.cfg.mode === 'alltime') {
        CUR.dr = C.newDraft(s.cfg);
        (s.ext || []).forEach(y => C.extendPool(CUR.dr, y));
        (s.draft || []).forEach(k => C.draftPick(CUR.dr, k));
      }
      return true;
    } catch (e) { console.warn('[challenge] could not restore', e); CUR = null; ls.del(KEY_CUR); return false; }
  }

  const needYears = cfg => cfg.mode === 'alltime' ? ['pool', 2013] : cfg.custom ? [...new Set(['pool', cfg.year].concat(cfg.customYears || []))] : [cfg.year];
  const loadFor = cfg => Promise.all(needYears(cfg).map(y => C.load(y)));
  function ensureData(cfg, app, then, extra) {
    const years = needYears(cfg).concat(extra || []);
    if (years.every(y => C.loaded(y))) { then(); return; }
    app.innerHTML = `<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE ${cfg.mode === 'alltime' ? 'ALL-TIME POOL' : esc(seasonLabel(cfg.year)) + ' ROSTERS'}...</div></section>`;
    Promise.all(years.map(y => C.load(y)))
      .then(then)
      .catch(e => { app.innerHTML = UI.empty('ROSTERS DID NOT LOAD', esc(e && e.message ? e.message : e), '<div class="row-btns"><a class="btn" href="#/challenge">BACK</a></div>'); });
  }

  // =====================================================================
  // Setup
  // =====================================================================
  P.challenge = function (app, arg) {
    if (String(arg || '').split('/')[0] === 'r') {   // a shared result card (read only)
      const o = UI.slib && UI.slib.read(String(arg).split('/').slice(1).join('/'));
      if (!o || o.k !== 's') { UI.slib ? UI.slib.bad(app) : (location.hash = '#/challenge'); return; }
      drawSolo(app, o); return;
    }
    if (!(window.ENGINE && typeof window.ENGINE.newSeason === 'function')) {
      app.innerHTML = UI.empty('SIM ENGINE NOT LOADED', 'Season Mode needs the game engine (<code>js/engine.js</code>), which did not load.', '<div class="row-btns"><a class="btn" href="#/home">HOME</a></div>');
      return;
    }
    const part = String(arg || '').split('/');
    if (part[0] === 'pick') {
      if (!restore()) { const s = ls.get(KEY_CUR); if (s && s.cfg) { ensureData(s.cfg, app, () => P.challenge(app, 'pick'), s.ext); return; } location.hash = '#/challenge'; return; }
      ensureData(CUR.cfg, app, () => (CUR.cfg.mode === 'alltime' ? drawDraft(app) : drawPick(app)));
      return;
    }
    if (part[0] === 'setup') { drawAnySetup(app); return; }
    if (part[0] === 'any') { drawAny(app); return; }
    if (part[0] === 'custom') { drawSetup(app); return; }
    if (part[0] === 'sim') { drawSim(app); return; }
    if (part[0] === 'game') { drawGame(app, +part[1] || 0, part[2] || ''); return; }
    if (part[0] === 's') { openShared(app, part.slice(1).join('/')); return; }
    if (part[0] === 'result') { drawResult(app, part[1] != null && part[1] !== '' ? +part[1] : 0); return; }
    drawHome(app);
  };
  P.challenge.navLabel = 'Season Mode';
  P.challenge.navDesc = 'Pick a starting five from any season and sim it';

  // =====================================================================
  // Build any team (#/challenge/any): 5 to 10 players from any season, repeats allowed, then sim a season
  // in a real league. Tap to add, tap again to remove. The first five start.
  // =====================================================================
  const KEY_ANY = 'a13-ch-any';
  let ANY = Object.assign({ keys: [], ext: [], q: '', from: 'all', year: 0, team: '' }, {});   // a new visit starts with an empty five, not the last one you made
  if (!ANY.v2) { ANY.from = 'all'; ANY.v2 = 1; }   // the search now covers every player of every season by default
  ANY.keys = ANY.keys.slice(0, 5);   // Season Mode is five players (v633): the five play all 48
  const anySave = () => ls.set(KEY_ANY, ANY);
  // leaving Pick Any Five (not into its setup, game or result) clears the five, so the next visit starts empty
  window.addEventListener('hashchange', () => { if (!/^#\/challenge\/(any|setup|result|pick)/.test(location.hash)) { ANY.keys = []; ANY.ext = []; ANY.q = ''; ANY.ft = ''; ANY.fp = ''; ANY.sort = 'ovr'; ANY.rev = false; anySave(); } });
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let POOLC = null;
  const poolList = () => POOLC || (POOLC = window.CHALLENGE_POOL.players.map(p => ({ p, key: p.id + '@' + p.season, n: norm(p.name) })).sort((a, b) => b.p.ovr - a.p.ovr));
  // every player of every season (data/player-index.js, loaded on first use): role players too, each season his own row
  let IDXC = null, idxLoading = null;
  const loadIndex = () => window.PLAYER_INDEX ? Promise.resolve() : (idxLoading = idxLoading || new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'data/player-index.js'; sc.onload = () => (window.PLAYER_INDEX ? ok() : no(new Error('The player list did not load.'))); sc.onerror = () => { idxLoading = null; no(new Error('The player list did not load. Check the connection and try again.')); }; document.head.appendChild(sc); }));
  const allList = () => IDXC || (IDXC = (() => { const out = []; Object.keys(window.PLAYER_INDEX || {}).forEach(id => { const [name, ss] = window.PLAYER_INDEX[id], n = norm(name); ss.forEach(([y, team, ovr, pos]) => out.push({ p: { id, name, season: y, team, ovr, pos }, key: id + '@' + y, n })); }); return out.sort((a, b) => b.p.ovr - a.p.ovr); })());
  const seasonList = y => { const d = C.seasonData(y); return d ? d.players.map(p => ({ p: Object.assign({ season: y }, p), key: p.id + '@' + y, n: norm(p.name) })).sort((a, b) => b.p.ovr - a.p.ovr) : []; };
  const ANY_IDEAS = [
    ['RANDOM FIVE', L => { const seen = {}, top = L.filter(e => !seen[e.p.id] && (seen[e.p.id] = 1)).slice(0, 250), out = []; while (out.length < 5 && top.length) out.push(top.splice(Math.floor(Math.random() * top.length), 1)[0].key); return out; }],
    ['5 KEVIN DURANTS', L => { const kd = L.find(x => x.p.name === 'Kevin Durant'); return kd ? Array(5).fill(kd.key) : []; }],
    ['5 SHAQS', L => { const x = L.find(e => e.p.name === "Shaquille O'Neal"); return x ? Array(5).fill(x.key) : []; }],
    ['ALL-TIME TOP 5', L => { const seen = {}; return L.filter(e => !seen[e.p.id] && (seen[e.p.id] = 1)).slice(0, 5).map(e => e.key); }],
    ['BEST SHOOTERS', L => { const seen = {}; return L.slice().sort((a, b) => ((b.p.attrs || {}).three || 0) - ((a.p.attrs || {}).three || 0)).filter(e => !seen[e.p.id] && (seen[e.p.id] = 1)).slice(0, 5).map(e => e.key); }],
    ['ALL 7-FOOTERS', L => { const seen = {}; return L.filter(e => (e.p.ht || 0) >= 84 && !seen[e.p.id] && (seen[e.p.id] = 1)).slice(0, 5).map(e => e.key); }],
    ['ALL GUARDS', L => { const seen = {}; return L.filter(e => /^(PG|SG|G)/.test(String(e.p.pos || '')) && !seen[e.p.id] && (seen[e.p.id] = 1)).slice(0, 5).map(e => e.key); }]
  ];
  // the screen before the player list: the league season, your franchise and a few settings (QUICK takes the newest season and a random team)
  function drawAnySetup(app) {
    const ready = SEASONS_READY(), lastY = ready.length ? ready[ready.length - 1].year : 2013;
    if (!ANY.year || !ready.some(x => x.year === ANY.year)) ANY.year = lastY;
    ANY.set = Object.assign({ injuries: true, name: '' }, ANY.set || {});
    if (!C.loaded(ANY.year)) {
      app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE LEAGUE...</div></section>';
      C.load(ANY.year).then(() => { if (/^#\/challenge\/setup/.test(location.hash)) drawAnySetup(app); }).catch(e => UI.toast(e.message, 'error'));
      return;
    }
    const teams = C.seasonData(ANY.year).teams.slice().sort((a, b) => tName(a).localeCompare(tName(b)));
    if (!teams.some(t => t.abbr === ANY.team)) ANY.team = teams[Math.floor(Math.random() * teams.length)].abbr;
    const decOf = y => (y - 1) - (y - 1) % 10, decs = [...new Set(ready.map(x => decOf(x.year)))];
    const dec = decs.indexOf(+ANY.decade) >= 0 ? +ANY.decade : decOf(ANY.year);
    const decBtns = decs.length > 1 ? `<div class="ch-chips ch-decades">${decs.map(d => `<button type="button" class="ch-chip sm${d === dec ? ' on' : ''}" data-decade="${d}">${d}s</button>`).join('')}</div>` : '';
    const seasonBtns = ready.filter(x => decs.length < 2 || decOf(x.year) === dec).map(x => `<button type="button" class="ch-chip${ANY.year === x.year ? ' on' : ''}" data-year="${x.year}">${esc(x.label)}</button>`).join('');
    app.innerHTML = `<div class="pk-head"><div><small>SEASON MODE</small><h1>SET UP</h1></div><a class="btn btn-small" href="#/challenge">BACK</a></div>
      <div class="ch-setup">
        <button type="button" class="sm-main" id="anyQuick"><small>FASTEST</small><b>QUICK PLAY</b><span>The newest season, a random team. Straight to your five.</span><em>GO &rsaquo;</em></button>
        <div class="ch-step"><div class="ch-step-k">1 | LEAGUE SEASON</div>${decBtns}<div class="ch-chips ch-swipe">${seasonBtns}</div></div>
        <div class="ch-step"><div class="ch-step-k">2 | YOUR TEAM</div><p class="muted ch-small">Its real roster leaves. Your five move in.</p>
          <div class="ch-teams">${teams.map(t => `<button type="button" class="ch-team${ANY.team === t.abbr ? ' on' : ''}" data-team="${esc(t.abbr)}" style="--c1:${esc(t.colors[0])}">${logo(t, 34)}<span>${esc(t.name)}</span></button>`).join('')}</div></div>
        <div class="ch-step"><div class="ch-step-k">3 | SETTINGS</div>
          <div class="ch-row">
            <div class="field"><span>INJURIES (OTHER TEAMS)</span><div class="ch-seg ch-seg-sm"><button type="button" class="ch-seg-b${ANY.set.injuries ? ' on' : ''}" data-inj="1"><b>ON</b></button><button type="button" class="ch-seg-b${!ANY.set.injuries ? ' on' : ''}" data-inj="0"><b>OFF</b></button></div></div>
            <label class="field"><span>TEAM NAME (OPTIONAL)</span><input id="anyName" maxlength="32" placeholder="Keep the real name" value="${esc(ANY.set.name || '')}"></label>
          </div></div>
        <div class="ch-go"><button type="button" class="btn btn-gold btn-big" id="anyNext">CHOOSE YOUR FIVE</button></div>
      </div>`;
    UI.centerChips(app);
    const redo = () => { anySave(); drawAnySetup(app); };
    UI.$('#anyQuick', app).addEventListener('click', () => { ANY.year = lastY; ANY.team = ''; ANY.set.injuries = true; anySave(); C.load(lastY).then(() => { const ts = C.seasonData(lastY).teams; ANY.team = ts[Math.floor(Math.random() * ts.length)].abbr; anySave(); location.hash = '#/challenge/any'; }).catch(e => UI.toast(e.message, 'error')); });
    app.querySelectorAll('[data-decade]').forEach(b => b.addEventListener('click', () => { ANY.decade = +b.dataset.decade; redo(); }));
    app.querySelectorAll('[data-year]').forEach(b => b.addEventListener('click', () => { ANY.year = +b.dataset.year; ANY.team = ''; redo(); }));
    app.querySelectorAll('[data-team]').forEach(b => b.addEventListener('click', () => { ANY.team = b.dataset.team; redo(); }));
    app.querySelectorAll('[data-inj]').forEach(b => b.addEventListener('click', () => { ANY.set.injuries = b.dataset.inj === '1'; redo(); }));
    UI.$('#anyName', app).addEventListener('input', e => { ANY.set.name = e.target.value; anySave(); });
    UI.$('#anyNext', app).addEventListener('click', () => { anySave(); location.hash = '#/challenge/any'; });
  }
  function drawAny(app) {
    const ready = SEASONS_READY();
    const lastY = ready.length ? ready[ready.length - 1].year : 2013;
    if (!ANY.year || !ready.some(x => x.year === ANY.year)) ANY.year = lastY;
    const used = new Set(ANY.keys.map(k => +k.split('@')[1]));
    const need = ['pool', ANY.year].concat(ANY.from !== 'pool' && ANY.from !== 'all' ? [+ANY.from] : [], ANY.ext.filter(y => used.has(y)));
    const idxOk = ANY.from !== 'all' || !!window.PLAYER_INDEX;
    if (!need.every(y => C.loaded(y)) || !idxOk) {
      app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING PLAYERS...</div></section>';
      Promise.all(need.map(y => C.load(y)).concat(idxOk ? [] : [loadIndex()])).then(() => { if (/^#\/challenge\/any/.test(location.hash)) drawAny(app); })
        .catch(e => { app.innerHTML = UI.empty('PLAYERS DID NOT LOAD', esc(e && e.message ? e.message : e), '<div class="row-btns"><a class="btn" href="#/challenge/any">TRY AGAIN</a></div>'); });
      return;
    }
    const teams = C.seasonData(ANY.year).teams.slice().sort((a, b) => tName(a).localeCompare(tName(b)));
    if (!teams.some(t => t.abbr === ANY.team)) ANY.team = teams[Math.floor(Math.random() * teams.length)].abbr;
    const SORTS = { ovr: ['Best overall'], three: ['Best shooters', ['three']], inside: ['Best inside scorers', ['close', 'layup', 'dunk', 'post']], play: ['Best playmakers', ['pass', 'handle']], def: ['Best defenders', ['perD', 'intD', 'steal', 'block']], reb: ['Best rebounders', ['oreb', 'dreb']], ath: ['Most athletic', ['speed', 'vert', 'strength']], new: ['Newest first'], name: ['Name A to Z'] };
    if (!SORTS[ANY.sort]) ANY.sort = 'ovr';
    const attrSort = SORTS[ANY.sort][1] || null;
    const swapped = attrSort && ANY.from === 'all';   // skill scores exist for one season at a time and for the all-time stars
    const src = ANY.from === 'pool' || swapped ? poolList() : ANY.from === 'all' ? allList() : seasonList(+ANY.from);
    const q = norm(ANY.q).trim();
    const score = e => attrSort ? attrSort.reduce((t, k) => t + ((e.p.attrs || {})[k] || 0), 0) / attrSort.length : 0;
    const once = list => { const seen = {}; return list.filter(e => !seen[e.p.id] && (seen[e.p.id] = 1)); };
    const posOk = e => !ANY.fp || String(e.p.pos || '').split(/[-\/]/).indexOf(ANY.fp) >= 0;
        const teamList = [...new Set(src.map(e => e.p.team).filter(Boolean))].sort();
    if (ANY.ft && teamList.indexOf(ANY.ft) < 0) ANY.ft = '';
    let base = src.filter(e => posOk(e) && (!ANY.ft || e.p.team === ANY.ft) && (!q || e.n.indexOf(q) >= 0));
    if (!q && (ANY.from === 'pool' || ANY.from === 'all' || swapped)) base = once(base);
    const sorter = ANY.sort === 'name' ? (a, b) => a.p.name.localeCompare(b.p.name) : ANY.sort === 'new' ? (a, b) => b.p.season - a.p.season || b.p.ovr - a.p.ovr : attrSort ? (a, b) => score(b) - score(a) : q && ANY.from === 'all' ? (a, b) => a.p.name.localeCompare(b.p.name) || b.p.season - a.p.season : null;
    const dir = ANY.rev ? -1 : 1;
    const hits = (sorter ? base.slice().sort((a, b) => dir * sorter(a, b)) : ANY.rev ? base.slice().reverse() : base).slice(0, 60);
    const nMatch = q ? new Set(base.map(e => e.p.id)).size : 0;
    const ent = k => { const e = C.customEntry(k); return e; };
    const lab = y => "'" + String(y - 1).slice(2) + '-' + String(y).slice(2);
    // five boxes, filled in order; tap one to take him off
    const n = ANY.keys.length;
    const slots = Array.from({ length: 5 }, (_, i) => {
      const k = ANY.keys[i], e = k ? ent(k) : null;
      return e ? `<button type="button" class="pk-slot on" data-rm="${i}" aria-label="Remove ${esc(e.name)}">${face(e, '#444', 'pk-hs')}<b>${esc(lastName(e.name))}</b><small>${esc(lab(e.season))}</small>${ovrSpan(e.ovr)}<i aria-hidden="true">&times;</i></button>`
        : `<div class="pk-slot"><span>${i + 1}</span></div>`;
    }).join('');
    const seasonOpts = ['<option value="all"' + (ANY.from === 'all' ? ' selected' : '') + '>Every season</option>', '<option value="pool"' + (ANY.from === 'pool' ? ' selected' : '') + '>All-time stars</option>'].concat(ready.slice().reverse().map(x => `<option value="${x.year}"${String(ANY.from) === String(x.year) ? ' selected' : ''}>${esc(x.label)}</option>`)).join('');
    const leagueOpts = ready.slice().reverse().map(x => `<option value="${x.year}"${ANY.year === x.year ? ' selected' : ''}>${esc(x.label)}</option>`).join('');
    const me = teams.find(t => t.abbr === ANY.team) || teams[0];
    app.innerHTML = `<section class="pk">
      <div class="pk-head"><div><small>SEASON MODE</small><h1>PICK ANY FIVE</h1></div><a class="btn btn-small" href="#/challenge/setup">BACK</a></div>
      <div class="pk-slots">${slots}</div>
      ${n ? '<div class="pk-ideas"><button type="button" class="pk-clear" id="anyClear">CLEAR ALL</button></div>' : ''}
      <div class="pk-find"><input id="anyQ" type="search" placeholder="Search any player" value="${esc(ANY.q)}" autocomplete="off" autocorrect="off" spellcheck="false"><select id="anyFrom" aria-label="Players from">${seasonOpts}</select></div>
      <div class="pk-filt"><select id="anyTeam" aria-label="Team"><option value="">All teams</option>${teamList.map(t => `<option value="${esc(t)}"${ANY.ft === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <div class="pk-pos">${['', 'PG', 'SG', 'SF', 'PF', 'C'].map(x => `<button type="button" class="ch-chip${(ANY.fp || '') === x ? ' on' : ''}" data-pos="${x}">${x || 'ALL'}</button>`).join('')}</div>
        <select id="anySort" aria-label="Sort">${Object.keys(SORTS).map(k => `<option value="${k}"${ANY.sort === k ? ' selected' : ''}>${esc(SORTS[k][0])}</option>`).join('')}</select>
        <button type="button" class="ch-chip pk-dir" id="anyDir" aria-label="Flip the order">${ANY.rev ? 'WORST FIRST' : 'BEST FIRST'}</button></div>
      <p class="pk-note">${swapped ? 'Skill sorts use the all-time stars. Pick one season to sort its whole league.' : q ? (nMatch ? nMatch + (nMatch === 1 ? ' player' : ' players') + (ANY.from === 'all' ? ', every season he played' : '') + '. Tap a season to add it.' : '') : ANY.from === 'all' ? 'Each player at his best season. Search a name to pick another season.' : ANY.from === 'pool' ? 'The best of every season.' : 'The whole league that season.'}</p>
      <ul class="pk-list">${hits.map(e => { const on = ANY.keys.filter(k => k === e.key).length; return `<li${on ? ' class="in"' : ''}><button type="button" data-add="${esc(e.key)}"${n >= 5 ? ' disabled' : ''}>${face(e.p, '#444', 'pk-hs')}<span class="pk-n"><b>${esc(e.p.name)}</b><small>${esc(lab(e.p.season))} ${esc(e.p.team || '')} | ${esc(String(e.p.pos || '').replace(/-/g, '/'))}${on ? ' | <em>ON YOUR TEAM' + (on > 1 ? ' x' + on : '') + '</em>' : ''}</small></span>${attrSort ? '<span class="pk-sc">' + Math.round(score(e)) + '</span>' : ''}${ovrSpan(e.p.ovr)}<i class="pk-plus" aria-hidden="true">+</i></button></li>`; }).join('') || `<li class="muted pk-none">No player by that name${ANY.from === 'all' ? '' : ' here. Try Every season'}.</li>`}</ul>
      <a class="pk-league-link" href="#/challenge/setup">PLAYING IN <b>${esc((ready.find(x => x.year === ANY.year) || {}).label || '')}</b> AS THE <b>${esc((me && me.name) || '')}</b> <span>CHANGE</span></a>
      <div class="pk-go"><div class="pk-go-n"><b>${n}/5</b><small>${n >= 5 ? 'Your five is set' : 'Pick ' + (5 - n) + ' more'}</small></div><button type="button" class="btn btn-gold btn-big" id="anyStart"${n >= 5 ? '' : ' disabled'}>SIM THE SEASON</button></div>
    </section>`;
    const redraw = () => { anySave(); drawAny(app); };
    const qi = UI.$('#anyQ', app);
    let tm = null;
    qi.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { ANY.q = qi.value; const pos = qi.selectionStart; redraw(); const q2 = UI.$('#anyQ', app); if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { /* */ } } }, 160); });
    app.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
      if (ANY.keys.length >= 5) return;
      const k = b.getAttribute('data-add'), y = +k.split('@')[1];
      ANY.keys.push(k);
      if (ANY.from !== 'pool' && !poolList().some(e => e.key === k) && ANY.ext.indexOf(y) < 0) ANY.ext.push(y);
      if (window.SFX) { try { window.SFX.play('tick'); } catch (e) { /* */ } }
      redraw();
    }));
    app.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { ANY.keys.splice(+b.getAttribute('data-rm'), 1); redraw(); }));
    app.querySelectorAll('[data-idea]').forEach(b => b.addEventListener('click', () => { ANY.keys = ANY_IDEAS[+b.getAttribute('data-idea')][1](poolList()); redraw(); }));
    const clr = UI.$('#anyClear', app); if (clr) clr.addEventListener('click', () => { ANY.keys = []; redraw(); });
    UI.$('#anyTeam', app).addEventListener('change', e => { ANY.ft = e.target.value; redraw(); });
    UI.$('#anyDir', app).addEventListener('click', () => { ANY.rev = !ANY.rev; redraw(); });
    UI.$('#anySort', app).addEventListener('change', e => { ANY.sort = e.target.value; redraw(); });
    app.querySelectorAll('[data-pos]').forEach(b => b.addEventListener('click', () => { ANY.fp = b.dataset.pos; redraw(); }));
    UI.$('#anyFrom', app).addEventListener('change', e => { ANY.from = e.target.value === 'pool' || e.target.value === 'all' ? e.target.value : +e.target.value; redraw(); });
    UI.$('#anyStart', app).addEventListener('click', () => {
      if (ANY.keys.length < 5) return;
      const ys = [...new Set(ANY.keys.map(k => +k.split('@')[1]).filter(y => ANY.ext.indexOf(y) >= 0))];
      const cfg = { mode: 'year', year: ANY.year, build: 'any', team: ANY.team, name: ((ANY.set && ANY.set.name) || '').trim(), seed: Math.floor(Math.random() * 2147483646) + 1,
        injuries: !(ANY.set && ANY.set.injuries === false), ratings: true, cap: 0, custom: ANY.keys.slice(0, 5), customYears: ys, picks: [] };
      CUR = { cfg, used: [], respins: 0, spin: null, dr: null };
      ensureData(cfg, app, () => startSim(app));
    });
  }
  const SEASONS_READY = () => C.SEASONS.filter(x => x.ready !== false);

  // =====================================================================
  // #/challenge: Season Mode's home. One big way in (pick any five), the wheel in one tap, the rest under CUSTOM.
  // =====================================================================
  function drawHome(app) {
    const past = results(), cur = ls.get(KEY_CUR);
    app.innerHTML = `<section class="sm-hero"><small>SEASON MODE</small><h1>PICK FIVE.<br>SIM A SEASON.</h1><p>Anyone who ever played. They play all 48 minutes, every night.</p></section>
      ${cur ? '<a class="sm-continue" href="#/challenge/pick"><span><small>IN PROGRESS</small><b>CONTINUE YOUR DRAFT</b></span><i aria-hidden="true">&rsaquo;</i></a>' : ''}
      <a class="sm-main" href="#/challenge/setup"><small>START HERE</small><b>PICK ANY FIVE</b><span>Search every player from every season and take any five. Your call.</span><em>PLAY &rsaquo;</em></a>
      <div class="sm-cards">
        <button type="button" class="sm-card" id="smSpin"><b>SPIN THE WHEEL</b><span>Five spins, a random team each time. Take one player from each.</span></button>
        <a class="sm-card" href="#/challenge/vs"><b>HEAD TO HEAD</b><span>Draft against a friend or the CPU, then play a series.</span></a>
        <a class="sm-card" href="#/challenge/custom"><b>CUSTOM</b><span>One season, the all-time draft, a salary cap, ratings off, your franchise.</span></a>
      </div>
      ${past.length ? `<section class="sm-past">${UI.header('YOUR SEASONS', 'Saved on this device')}<div class="ch-past-list">${past.map((r, i) => `<a class="ch-past-i${r.exit === 'champion' ? ' champ' : ''}" href="#/challenge/result/${i}">${logo(r.team, 30)}<span><b>${esc(tName(r.team))}</b><small>${esc(r.label)} | ${esc(r.five.map(x => lastName(x.name)).join(', '))}</small></span><span class="ch-past-r"><b>${r.w}-${r.l}</b><small>${esc(r.exit === 'champion' ? 'CHAMPIONS' : r.result)}</small></span></a>`).join('')}</div></section>` : ''}`;
    UI.$('#smSpin', app).addEventListener('click', () => {
      // the newest season, the wheel, a random franchise: straight to the first spin
      const ready = SEASONS_READY(), y = ready[ready.length - 1].year;
      app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE LEAGUE...</div></section>';
      C.load(y).then(() => {
        const ts = C.seasonData(y).teams;
        startFrom(app, Object.assign({}, SETUP, { mode: 'year', year: y, build: 'wheel', team: ts[Math.floor(Math.random() * ts.length)].abbr, name: '', cap: 0, ratings: true }));
      }).catch(e => UI.toast(e.message, 'error'));
    });
  }
  // a draft from setup choices (the CUSTOM page and the one-tap wheel)
  function startFrom(app, S) {
    const isAll = S.mode === 'alltime';
    const cfg = { mode: S.mode, year: isAll ? 2013 : S.year, build: S.build, team: S.team, name: (S.name || '').trim(),
      injuries: S.injuries !== false, era: S.era || 2013, cap: +S.cap || 0, seasons: isAll && (S.skip || []).length ? C.SEASONS.map(x => x.year).filter(y => S.skip.indexOf(y) < 0) : null, noRatings: S.ratings === false && !S.cap, dupes: isAll && S.dupes ? 1 : 0, seed: Math.floor(Math.random() * 2147483646) + 1, picks: [] };
    ensureData(cfg, app, () => {
      try {
        CUR = { cfg, used: [], respins: 1, spin: null, dr: isAll ? C.newDraft(cfg) : null };
        VIEW = { pos: '', q: '', team: '', season: '', letter: '', sort: 'ovr', bud: '', lim: 60 };
        saveCur();
        location.hash = '#/challenge/pick';
      } catch (e) { UI.toast('Could not start: ' + (e && e.message ? e.message : e), 'error'); }
    });
  }

  let MOREOPEN = false;   // MORE OPTIONS stays open across redraws
  function drawSetup(app) {
    const s = SETUP;
    const isAll = s.mode === 'alltime';
    const year = isAll ? 2013 : s.year;
    const ready = C.loaded(year);
    const teams = ready ? C.seasonData(year).teams.slice().sort((a, b) => tName(a).localeCompare(tName(b))) : [];
    if (s.team && ready && !teams.some(t => t.abbr === s.team)) s.team = '';
    const past = results();
    // seasons by decade (the 2000s hold 2000-01 to 2009-10), one decade shown at a time
    const decOf = y => (y - 1) - (y - 1) % 10, decs = [...new Set(C.SEASONS.map(x => decOf(x.year)))];
    const dec = decs.indexOf(+s.decade) >= 0 ? +s.decade : decOf(isAll ? 2013 : s.year);
    const decBtns = decs.length > 1 ? `<div class="ch-chips ch-decades">${decs.map(d => `<button type="button" class="ch-chip sm${d === dec ? ' on' : ''}" data-decade="${d}">${d}s</button>`).join('')}</div>` : '';
    const skip = Array.isArray(s.skip) ? s.skip : [];
    const seasonBtns = C.SEASONS.filter(x => decs.length < 2 || decOf(x.year) === dec).map(x => {
      const off = x.ready === false;
      return `<button type="button" class="ch-chip${!isAll && s.year === x.year ? ' on' : ''}" data-year="${x.year}"${off ? ' disabled' : ''}>${esc(x.label)}${off ? '<small>SOON</small>' : ''}</button>`;
    }).join('');
    const eraBtns = C.SEASONS.filter(x => x.ready !== false).map(x => `<button type="button" class="ch-chip${+s.era === x.year ? ' on' : ''}" data-era="${x.year}">${esc(x.label)}</button>`).join('');
    app.innerHTML = `
      <div class="pk-head"><div><small>SEASON MODE</small><h1>CUSTOM</h1></div><a class="btn btn-small" href="#/challenge">BACK</a></div>
      <div class="ch-setup">
        <div class="ch-step"><div class="ch-step-k">1 | THE POOL</div>
          <div class="ch-seg">
            <button type="button" class="ch-seg-b${!isAll ? ' on' : ''}" data-mode="year"><b>ONE SEASON</b><small>The real league of one year</small></button>
            <button type="button" class="ch-seg-b${isAll ? ' on' : ''}" data-mode="alltime"><b>ALL-TIME</b><small>Vets from every season, 30 teams draft</small></button>
            <a class="ch-seg-b" href="#/challenge/vs"><b>HEAD TO HEAD</b><small>Draft against a friend, online or one phone</small></a>
          </div>
          <small class="ch-hint">${isAll ? 'Every season left on goes in one pool.' : 'Draft from one real season.'}</small>
          ${isAll ? `<div class="ch-sub">SEASONS IN THE POOL <span class="muted">(${C.SEASONS.length - skip.length} of ${C.SEASONS.length} on)</span></div>
            <div class="row-btns vs-seas-all"><button type="button" class="btn btn-small${!skip.length ? ' on' : ''}" data-askip="all">ALL</button><button type="button" class="btn btn-small" data-askip="none">CLEAR</button>${decs.length > 1 ? decs.map(d => { const ys = C.SEASONS.filter(x => decOf(x.year) === d).map(x => x.year), n = ys.filter(y => skip.indexOf(y) < 0).length; return `<button type="button" class="btn btn-small${n === ys.length ? ' on' : n ? ' part' : ''}" data-adec="${d}">${d}s</button>`; }).join('') : ''}</div>
            <div class="vs-seas">${C.SEASONS.map(x => `<button type="button" class="ch-chip${skip.indexOf(x.year) < 0 ? ' on' : ''}" data-ayr="${x.year}">${esc(x.label)}</button>`).join('')}</div>
            <div class="ch-sub">ERA RULES (PACE AND THREES)</div><div class="ch-chips ch-swipe">${eraBtns}</div>` : `${decBtns}<div class="ch-chips ch-swipe">${seasonBtns}</div>`}
        </div>
        <div class="ch-step"><div class="ch-step-k">2 | HOW YOU BUILD</div>
          <div class="ch-seg">${Object.keys(BUILD).map(k => `<button type="button" class="ch-seg-b${s.build === k ? ' on' : ''}" data-build="${k}"><b>${BUILD[k].label}</b><small>${esc(isAll && k === 'free' ? 'Snake draft: take anyone left when you are up.' : isAll ? 'When you are up, the wheel picks a team and season.' : BUILD[k].note)}</small></button>`).join('')}</div>
        </div>
        <div class="ch-step"><div class="ch-step-k">3 | YOUR FRANCHISE</div>
          <p class="muted ch-small">${isAll ? 'You get its name and court.' : 'Its real roster leaves. Yours moves in.'}</p>
          ${ready ? `<div class="ch-teams">${teams.map(t => `<button type="button" class="ch-team${s.team === t.abbr ? ' on' : ''}" data-team="${esc(t.abbr)}" style="--c1:${esc(t.colors[0])}">${logo(t, 34)}<span>${esc(t.name)}</span></button>`).join('')}</div>` : '<p class="muted">Loading teams...</p>'}
          <details class="ch-more" id="chMore"${MOREOPEN ? ' open' : ''}><summary>MORE OPTIONS</summary>
          <div class="ch-row">
            <label class="field"><span>TEAM NAME (OPTIONAL)</span><input id="chName" maxlength="32" placeholder="${esc(s.team ? tName(teamOf(teams, s.team)) : 'Keep the real name')}" value="${esc(s.name || '')}"></label>
            ${isAll ? '' : `<div class="field"><span>INJURIES (OTHER TEAMS)</span><div class="ch-seg ch-seg-sm"><button type="button" class="ch-seg-b${s.injuries ? ' on' : ''}" data-inj="1"><b>ON</b></button><button type="button" class="ch-seg-b${!s.injuries ? ' on' : ''}" data-inj="0"><b>OFF</b></button></div><small class="ch-hint">${s.injuries ? 'Rival teams lose players to injuries as the season goes on.' : 'Every rival team is healthy all year.'}</small></div>`}
            <div class="field"><span>RATINGS</span><div class="ch-seg ch-seg-sm"><button type="button" class="ch-seg-b${s.ratings !== false || s.cap ? ' on' : ''}" data-rat="1"><b>ON</b></button><button type="button" class="ch-seg-b${s.ratings === false && !s.cap ? ' on' : ''}" data-rat="0"${s.cap ? ' disabled title="The salary cap prices give the ratings away"' : ''}><b>OFF</b></button></div><small class="ch-hint">${s.ratings === false && !s.cap ? 'Overalls and fit grades stay hidden until the season is played.' : 'Overalls and fit grades show while you draft.'}</small></div>
            ${isAll ? `<div class="field"><span>SAME PLAYER TWICE</span><div class="ch-seg ch-seg-sm"><button type="button" class="ch-seg-b${!s.dupes ? ' on' : ''}" data-dupes="0"><b>NO DUPLICATES</b></button><button type="button" class="ch-seg-b${s.dupes ? ' on' : ''}" data-dupes="1"><b>DUPLICATES ON</b></button></div><small class="ch-hint">${s.dupes ? 'The same player can be drafted from different seasons, by you or any team. Only that exact season is gone once taken.' : 'A player is gone for good once taken, whatever the season.'}</small></div>` : ''}
            <div class="field"><span>SALARY CAP</span><div class="ch-seg ch-seg-sm">${CAPS.map(v => `<button type="button" class="ch-seg-b${(s.cap || 0) === v ? ' on' : ''}" data-cap="${v}"><b>${v ? '$' + v + 'M' : 'OFF'}</b></button>`).join('')}</div><small class="ch-hint">${s.cap ? 'Every player has a price from his rating. Your five must fit under $' + s.cap + 'M.' : 'No cap: take anyone.'}</small></div>
          </div>
          </details>
        </div>
        <div class="ch-go"><button type="button" class="btn btn-gold btn-big" id="chStart"${s.team ? '' : ' disabled'}>${s.team ? 'START THE DRAFT' : 'PICK A FRANCHISE'}</button>
          ${ls.get(KEY_CUR) ? '<a class="btn" href="#/challenge/pick">BACK TO MY DRAFT</a>' : ''}</div>
      </div>
`;

    UI.centerChips(app);
    const redraw = () => { ls.set(KEY_SETUP, SETUP); drawSetup(app); };
    app.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { SETUP.mode = b.dataset.mode; SETUP.team = ''; redraw(); }));
    app.querySelectorAll('[data-year]').forEach(b => b.addEventListener('click', () => {
      SETUP.year = +b.dataset.year; SETUP.team = '';
      if (!C.loaded(SETUP.year)) C.load(SETUP.year).then(() => drawSetup(app)).catch(e => UI.toast(e.message, 'error'));
      redraw();
    }));
    // all-time seasons on and off (SETUP.skip): a season, a decade, all or none
    app.querySelectorAll('[data-ayr]').forEach(b => b.addEventListener('click', () => { const y = +b.dataset.ayr, k = (SETUP.skip = SETUP.skip || []).indexOf(y); if (k >= 0) SETUP.skip.splice(k, 1); else SETUP.skip.push(y); redraw(); }));
    app.querySelectorAll('[data-adec]').forEach(b => b.addEventListener('click', () => {
      const ys = C.SEASONS.filter(x => decOf(x.year) === +b.dataset.adec).map(x => x.year), cur = SETUP.skip || [], allOn = ys.every(y => cur.indexOf(y) < 0);
      SETUP.skip = allOn ? [...new Set(cur.concat(ys))] : cur.filter(y => ys.indexOf(y) < 0); redraw();
    }));
    app.querySelectorAll('[data-askip]').forEach(b => b.addEventListener('click', () => { SETUP.skip = b.dataset.askip === 'all' ? [] : C.SEASONS.map(x => x.year); redraw(); }));
    app.querySelectorAll('[data-decade]').forEach(b => b.addEventListener('click', () => { SETUP.decade = +b.dataset.decade; redraw(); }));
    app.querySelectorAll('[data-era]').forEach(b => b.addEventListener('click', () => { SETUP.era = +b.dataset.era; redraw(); }));
    app.querySelectorAll('[data-build]').forEach(b => b.addEventListener('click', () => { SETUP.build = b.dataset.build; redraw(); }));
    const more = UI.$('#chMore', app); if (more) more.addEventListener('toggle', () => { MOREOPEN = more.open; });
    app.querySelectorAll('[data-inj]').forEach(b => b.addEventListener('click', () => { SETUP.injuries = b.dataset.inj === '1'; redraw(); }));
    app.querySelectorAll('[data-dupes]').forEach(b => b.addEventListener('click', () => { SETUP.dupes = +b.dataset.dupes; redraw(); }));
    app.querySelectorAll('[data-cap]').forEach(b => b.addEventListener('click', () => { SETUP.cap = +b.dataset.cap; redraw(); }));
    app.querySelectorAll('[data-rat]').forEach(b => b.addEventListener('click', () => { SETUP.ratings = b.dataset.rat === '1'; redraw(); }));
    app.querySelectorAll('[data-team]').forEach(b => b.addEventListener('click', () => { SETUP.team = b.dataset.team; redraw(); }));
    const nm = UI.$('#chName');
    nm.addEventListener('input', () => { SETUP.name = nm.value; ls.set(KEY_SETUP, SETUP); });
    if (!ready) C.load(year).then(() => drawSetup(app)).catch(e => UI.toast(e.message, 'error'));
    UI.$('#chStart').addEventListener('click', () => { if (SETUP.team) startFrom(app, SETUP); });
  }

  // =====================================================================
  // One season: pick five
  // =====================================================================
  // The lineup card: where each pick plays and how the five fit (js/challenge.js lineupFit). Shared with js/ui-versus.js.
  const lastName = n => { const w = String(n || '').split(' '); return w.length > 1 && /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1]) ? w[w.length - 2] : w[w.length - 1]; };
  const FIT_CLS = v => (v > 0 ? 'up' : v < 0 ? 'down' : 'ok');
  function fitHtml(fit, opts) {
    if (!fit) return '';
    opts = opts || {};
    const nameN = {};
    fit.slots.forEach(x => { if (x.id) nameN[x.name] = (nameN[x.name] || 0) + 1; });
    const slots = fit.slots.map(x => x.id
      ? `<li class="${x.pen >= 1.5 ? 'off' : ''}" title="${esc(x.name)}"><i>${x.slot}</i><b>${esc(nameN[x.name] > 1 && x.season ? short(x.season) : lastName(x.name))}</b>${x.pen >= 1.5 ? `<small>natural ${esc(x.pos)}</small>` : ''}</li>`
      : `<li class="open"><i>${x.slot}</i><b class="muted">open</b></li>`).join('');
    const parts = fit.parts.map(x => `<li class="${FIT_CLS(x.v)}"><span>${esc(x.k)}</span><b>${esc(x.word)}</b></li>`).join('');
    return `<section class="ch-fit${opts.compact ? ' compact' : ''}"><div class="ch-fit-h"><span class="ch-fit-k">${esc(opts.title || 'LINEUP')}</span>${fit.word ? `<b class="ch-fit-w ${fit.team >= 0.5 && !/BAD|HOLES/.test(fit.word) ? 'up' : /BAD/.test(fit.word) ? 'down' : 'ok'}">${esc(fit.word)}</b>` : '<span class="muted ch-small">Pick five to see how they fit</span>'}</div>
      <ul class="ch-fit-slots">${slots}</ul>${parts ? `<ul class="ch-fit-parts">${parts}</ul>` : ''}</section>`;
  }
  UI.challengeFit = fitHtml;
  // ---------- salary cap: a price on every player, a bar for the five, picks that do not fit are locked ----------
  const CAPS = [0, 80, 100, 120];
  const money = v => '$' + (+v).toFixed(1) + 'M';
  const priceTag = p => `<span class="ch-price">${money(C.price(p))}</span>`;
  function capBar(cap, list) {
    if (!cap) return '';
    const s = C.capState(cap, list), pct = Math.min(100, Math.round(100 * s.spent / cap));
    return `<div class="ch-cap${s.left < 0 ? ' over' : ''}"><div class="ch-cap-h"><span>SALARY CAP</span><b>${money(s.spent)}</b><small>of ${money(cap)}</small></div><div class="ch-cap-bar"><i style="width:${pct}%"></i></div>
      <small class="muted">${s.open ? `${money(s.left)} left for ${s.open} spot${s.open === 1 ? '' : 's'}. The next pick can cost up to ${money(s.max)}.` : `${money(s.left)} under the cap.`}</small></div>`;
  }
  const capBtn = (cap, list, p, html) => (!cap || C.capFits(cap, list, p) ? html : '<button type="button" class="btn btn-small" disabled>OVER CAP</button>');
  // 8-man rosters: the first five picks start. Tap one player, then another, to swap a starter with the bench.
  // swapOl draws the list (inner(k) is a row's html), swapBind wires the taps: onTap(k).
  UI.swapOl = (per, inner, sel, can) => `<ol${can ? ' class="vs-swap"' : ''}>${Array.from({ length: per }, (_, k) => k).map(k => `<li${k === 5 ? ' class="vs-bench-1"' : ''}${can && inner(k) && inner(k).indexOf('class="muted">-<') < 0 ? ` data-sw="${k}"` : ''}${sel === k ? ' data-sel="1"' : ''}>${inner(k)}</li>`).join('')}</ol>${can ? '<small class="muted vs-swap-h">' + (sel == null ? 'Tap a starter, then a bench player, to swap who starts.' : 'Now tap who to swap with.') + '</small>' : ''}`;
  UI.swapBind = (root, onTap) => root.querySelectorAll('[data-sw]').forEach(li => li.addEventListener('click', () => onTap(+li.dataset.sw, li)));
  // budget filter for the open boards: any price, only what still fits under the cap, or a price ceiling
  const BUDGETS = [['', 'ANY PRICE'], ['fit', 'I CAN AFFORD'], ['5', 'UNDER $5M'], ['10', 'UNDER $10M'], ['20', 'UNDER $20M'], ['30', 'UNDER $30M']];
  const budgetSel = (id, cur) => `<select id="${id}" aria-label="Budget">${BUDGETS.map(b => `<option value="${b[0]}"${String(cur || '') === b[0] ? ' selected' : ''}>${b[1]}</option>`).join('')}</select>`;
  const budgetOk = (bud, cap, list, p) => !bud || (bud === 'fit' ? C.capFits(cap, list, p) : C.price(p) <= +bud + 1e-9);
  UI.challengeCap = { CAPS, money, priceTag, bar: capBar, btn: capBtn, budgetSel, budgetOk };
  // the wheel, for js/ui-versus.js: UI.challengeWheel.strip(teams) and .animate(app, teams, done, spin, cfg)
  let SPINNING = 0;   // while a spin is running, other redraws (a ping, a friend's pick, the clock) wait: they cut the spin short or restart it
  UI.challengeWheel = { busy: () => Date.now() < SPINNING, strip: (teams, cfg) => wheelStrip(teams, cfg), animate: (app, teams, done, s, cfg) => animateSpin(app, teams, done, s, cfg) };
  // Draft lists go A to Z by last name, never by rating (the order would give the ratings away). A long list
  // shows one letter at a time (the letter bar) unless a search or a team narrows it.
  const sortKey = n => { const w = String(n || '').split(' '); const last = w.length > 1 && /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1]) ? w[w.length - 2] : w[w.length - 1]; return (last + ' ' + w.join(' ')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  const alpha = list => list.slice().sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name)));
  UI.challengeAlpha = alpha;
  function byLetter(list, narrowed) {
    const sorted = alpha(list);
    if (narrowed || sorted.length <= 60) return { rows: sorted, bar: '' };
    const letter = p => sortKey(p.name).charAt(0).toUpperCase();
    const letters = [...new Set(sorted.map(letter))];
    if (!letters.includes(VIEW.letter)) VIEW.letter = letters[0];
    const bar = `<div class="ch-letters ch-swipe">${letters.map(l => `<button type="button" class="ch-chip sm${l === VIEW.letter ? ' on' : ''}" data-letter="${l}">${l}</button>`).join('')}</div>`;
    return { rows: sorted.filter(p => letter(p) === VIEW.letter), bar };
  }
  // sort menu and budget filter on the solo boards. A to Z (the default) keeps the letter bar; any other sort is one ranked list with a show-more button.
  function sortBar(cfg) {
    const S = (UI.boardSorts || []).filter(x => !cfg.noRatings || x[0] === 'az').filter(x => x[3] !== 'cap' || cfg.cap);
    return `<select id="chSort" aria-label="Sort players">${S.map(x => `<option value="${x[0]}"${(VIEW.sort || 'az') === x[0] ? ' selected' : ''}>${x[1]}</option>`).join('')}</select>${cfg.cap ? UI.challengeCap.budgetSel('chBud', VIEW.bud) : ''}`;
  }
  function listView(list, narrowed, cfg, mine) {
    if (cfg.cap && VIEW.bud) list = list.filter(p => UI.challengeCap.budgetOk(VIEW.bud, cfg.cap, mine, p));
    const so = cfg.noRatings || !VIEW.sort || VIEW.sort === 'az' ? null : (UI.boardSorts || []).find(x => x[0] === VIEW.sort && (x[3] !== 'cap' || cfg.cap));
    if (!so || !so[2]) {
      const L = byLetter(list, narrowed || !!VIEW.bud); L.n = list.length;
      if (VIEW.bud && L.rows.length > (VIEW.lim || 60)) { const k = VIEW.lim || 60; L.more = `<p class="muted ch-small">Showing ${k} of ${L.rows.length}. <button type="button" class="btn btn-small" data-more="60">SHOW 60 MORE</button> <button type="button" class="btn btn-small" data-more="all">SHOW ALL</button></p>`; L.rows = L.rows.slice(0, k); }
      return L;
    }
    const rows = list.slice().sort((a, b) => so[2](b) - so[2](a) || b.ovr - a.ovr);
    const shown = rows.slice(0, VIEW.lim || 60);
    const more = rows.length > shown.length ? `<p class="muted ch-small">Showing ${shown.length} of ${rows.length}. <button type="button" class="btn btn-small" data-more="60">SHOW 60 MORE</button> <button type="button" class="btn btn-small" data-more="all">SHOW ALL</button></p>` : '';
    return { rows: shown, bar: '', more, n: rows.length };
  }
  function slotsHtml(list, teams, removable) {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const p = list[i];
      if (!p) { out.push(`<div class="ch-slot empty"><span class="ch-slot-n">${i + 1}</span><span class="ch-slot-e">PICK ${i + 1}</span></div>`); continue; }
      const from = p.from || p.team;
      const t = p.season && p.season !== 2013 && C.eraTeam(p.season, from) || teamOf(teams, from);
      out.push(`<div class="ch-slot" style="--c1:${esc((t.colors || ['#333'])[0])}">${face(p, (t.colors || ['#444'])[0], 'ch-slot-hs')}
        <span class="ch-slot-b"><b>${esc(p.name)}</b><small>${esc(C.primaryPos(p.pos))} | ${p.label ? esc(short(p.season)) + ' ' : ''}${esc(t.abbr)}${CUR && CUR.cfg && CUR.cfg.cap ? ' | ' + money(C.price(p)) : ''}</small></span>${ovrSpan(p.ovr)}
        ${removable ? `<button type="button" class="ch-x" data-drop="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">&times;</button>` : ''}</div>`);
    }
    return `<div class="ch-slots">${out.join('')}</div>`;
  }
  // height and letter grades for the draft boards: shooting, finishing, playmaking, rebounding, defense, athleticism
  const heightStr = p => (p && p.ht >= 60 && p.ht <= 95 ? Math.floor(p.ht / 12) + "'" + (p.ht % 12) + '"' : '');
  const letter = v => (v >= 94 ? 'A+' : v >= 88 ? 'A' : v >= 83 ? 'A-' : v >= 78 ? 'B+' : v >= 73 ? 'B' : v >= 68 ? 'B-' : v >= 63 ? 'C+' : v >= 58 ? 'C' : v >= 53 ? 'C-' : v >= 45 ? 'D' : 'F');
  const GRADES = [['SHT', ['three', 'mid', 'ft']], ['FIN', ['layup', 'dunk', 'close']], ['PLY', ['pass', 'handle']], ['REB', ['oreb', 'dreb']], ['DEF', ['perD', 'intD', 'steal', 'block']], ['ATH', ['speed', 'vert', 'strength']]];
  function gradesHtml(p) {
    if (!p || !p.attrs) return '';
    return '<span class="ch-grades">' + GRADES.map(([k, a]) => {
      const v = a.reduce((s, x) => s + (p.attrs[x] || 0), 0) / a.length, g = letter(v);
      return '<i class="gr gr-' + g[0].toLowerCase() + '" title="' + k + ' ' + Math.round(v) + '"><u>' + k + '</u>' + g + '</i>';
    }).join('') + '</span>';
  }
  UI.heightStr = heightStr; UI.gradesHtml = gradesHtml;
  function playerRow(p, teams, btn) {
    const from = p.from || p.team;
    const t = p.season && p.season !== 2013 && C.eraTeam(p.season, from) || teamOf(teams, from);
    return `<li class="ch-pl">${face(p, (t.colors || ['#444'])[0])}<span class="ch-pl-b"><b>${esc(p.name)}</b><small>${logo(t, 18)} ${esc(String(p.pos || '').replace(/-/g, '/'))}${heightStr(p) ? ' | ' + heightStr(p) : ''}${p.age ? ' | ' + p.age : ''}${p.label ? ' | ' + esc(p.label) : ''}</small>${noR() ? '' : gradesHtml(p)}</span>
      ${CUR && CUR.cfg && CUR.cfg.cap ? priceTag(p) : ''}${ovrSpan(p.ovr)}${btn || ''}</li>`;
  }

  function drawPick(app) {
    const cfg = CUR.cfg, d = C.seasonData(cfg.year), teams = d.teams;
    const me = teamOf(teams, cfg.team);
    const byId = {};
    d.players.concat(d.free).forEach(p => { byId[p.id] = p; });
    const mine = cfg.picks.map(id => byId[id]).filter(Boolean);
    const full = mine.length >= 5;
    let body = '';
    if (cfg.build === 'wheel') body = wheelHtml(cfg, teams, full);
    else if (!full) {
      const q = VIEW.q.trim().toLowerCase();
      const list = d.players.filter(p => cfg.picks.indexOf(p.id) < 0 && (!VIEW.pos || C.primaryPos(p.pos) === VIEW.pos) && (!VIEW.team || p.team === VIEW.team) && (!q || p.name.toLowerCase().indexOf(q) >= 0));
      body = `<div class="ch-filters">${[''].concat(POS).map(x => `<button type="button" class="ch-chip sm${VIEW.pos === x ? ' on' : ''}" data-pos="${x}">${x || 'ALL'}</button>`).join('')}
          <select id="chTeamF" aria-label="Team"><option value="">ALL TEAMS</option>${teams.slice().sort((a, b) => tName(a).localeCompare(tName(b))).map(t => `<option value="${esc(t.abbr)}"${VIEW.team === t.abbr ? ' selected' : ''}>${esc(tName(t))}</option>`).join('')}</select>
          ${sortBar(cfg)}<input id="chQ" placeholder="Search players" value="${esc(VIEW.q)}" autocomplete="off"></div>
        ${(() => { const L = listView(list, !!(q || VIEW.team), cfg, mine); list.length = L.n; return L.bar + `<ul class="ch-list">${L.rows.map(p => playerRow(p, teams, capBtn(cfg.cap, mine, p, `<button type="button" class="btn btn-small btn-gold" data-add="${esc(p.id)}">ADD</button>`))).join('')}</ul>${L.more || ''}`; })()}
        ${list.length ? '' : '<p class="muted">Nobody matches.</p>'}`;
    }
    app.innerHTML = `
      <div class="ch-top">${logo(me, 48)}<div><div class="ch-top-k">${esc(seasonLabel(cfg.year))} | ${esc(BUILD[cfg.build].label)}${cfg.noRatings ? ' | RATINGS OFF' : ''}${cfg.cap ? ' | $' + cfg.cap + 'M CAP' : ''}</div><div class="ch-top-t">${esc(cfg.name || tName(me))}</div></div>
        <a class="btn btn-small" href="#/challenge/custom">SETUP</a></div>
      ${slotsHtml(mine, teams, cfg.build === 'free')}
      ${capBar(cfg.cap, mine)}
      ${mine.length && !noR() ? fitHtml(C.lineupFit(mine)) : ''}
      ${full ? `<div class="ch-ready"><div><b>YOUR FIVE IS SET.</b><span class="muted"> They play all 48, every night.</span></div><button type="button" class="btn btn-gold btn-big" id="chSim">SIM THE SEASON</button></div>` : ''}
      ${body}`;
    bindPick(app);
  }

  // the five picked so far (players, not ids), for the cap
  function myFive(cfg) {
    if (cfg.mode === 'alltime') return CUR.dr ? C.teamPicks(CUR.dr, cfg.team) : [];
    if (cfg.custom) return cfg.custom.slice(0, 5).map(k => C.customEntry(k)).filter(Boolean);
    const d = C.seasonData(cfg.year), byId = {};
    d.players.concat(d.free).forEach(p => { byId[p.id] = p; });
    return cfg.picks.map(id => byId[id]).filter(Boolean);
  }
  function wheelHtml(cfg, teams, full) {
    const left = 5 - cfg.picks.length;
    if (full) return '';
    if (!CUR.spin) {
      return `<section class="ch-wheel">${wheelStrip(teams, cfg)}<div class="ch-wheel-k">SPIN ${cfg.picks.length + 1} OF 5</div>
        <button type="button" class="btn btn-gold btn-big" id="chSpin">SPIN THE WHEEL</button><p class="muted ch-small">${left} spin${left === 1 ? '' : 's'} left${CUR.respins ? ', one re-spin saved' : ''}.</p></section>`;
    }
    const s = CUR.spin, t = cfg.mode === 'alltime' ? (C.eraTeam(s.year, s.abbr) || teamOf(teams, s.abbr)) : teamOf(teams, s.abbr);
    const ros = alpha(C.spinRoster(cfg, s, CUR.dr)), mine = myFive(cfg), none = cfg.cap && !ros.some(p => C.capFits(cfg.cap, mine, p));
    return `<section class="ch-landed" style="--c1:${esc(t.colors[0])}">${logo(t, 64)}<div><div class="ch-wheel-k">THE WHEEL SAYS</div><div class="ch-landed-t">${cfg.mode === 'alltime' ? esc(seasonLabel(s.year)) + ' ' : ''}${esc(tName(t))}</div></div>
        ${CUR.respins ? '<button type="button" class="btn btn-small" id="chRespin">RE-SPIN (1 LEFT)</button>' : ''}</section>
      ${none ? '<div class="ch-ready"><div><b>NOBODY HERE FITS UNDER YOUR CAP.</b><span class="muted"> Spin again, on the house.</span></div><button type="button" class="btn btn-gold" id="chSpin">SPIN AGAIN</button></div>' : ''}
      <ul class="ch-list">${ros.map(p => playerRow(p, teams, capBtn(cfg.cap, mine, p, `<button type="button" class="btn btn-small btn-gold" data-take="${esc(p.key || p.id)}">TAKE</button>`))).join('')}</ul>`;
  }
  // The wheel: a reel of team cards that speeds past and slows to a stop exactly on the team you got.
  const REEL_W = 132, REEL_GAP = 10, REEL_AT = 32, REEL_N = 38;
  function reelCard(t, season, cls) {
    const c1 = (t.colors && t.colors[0]) || '#333', c2 = (t.colors && t.colors[1]) || '#777';
    return `<div class="ch-rcard${cls ? ' ' + cls : ''}" style="--c1:${esc(c1)};--c2:${esc(c2)}">${logo(t, 58)}<b>${esc(t.name || t.abbr)}</b>${season ? `<small>${esc(seasonLabel(season))}</small>` : ''}</div>`;
  }
  // the team-seasons the wheel can really land on in an all-seasons draft: only the seasons switched on (never a team that did not exist then)
  function eraDeck(cfg) {
    const PT = window.CHALLENGE_POOL && window.CHALLENGE_POOL.teams, pool = C.poolSeasons();
    if (!cfg || cfg.mode !== 'alltime' || !PT) return [];
    const on = cfg.seasons && cfg.seasons.length ? cfg.seasons : null, yrs = on && pool.filter(y => on.indexOf(y) >= 0).length ? pool.filter(y => on.indexOf(y) >= 0) : pool, out = [];
    yrs.forEach(y => (PT[y] || PT[y - 1] || []).forEach(t => out.push({ t, y })));
    return out;
  }
  // n reel cards of real team-seasons (the seasons switched on), every franchise once per pass and never the one in `except`
  function eraReel(cfg, n, except) {
    const by = {};
    eraDeck(cfg).forEach(x => { const f = C.franchise(x.t.abbr); if (f !== except) (by[f] = by[f] || []).push(x); });
    const frs = Object.keys(by), out = [];
    if (!frs.length) return null;
    while (out.length < n) {
      const pass = frs.slice();
      for (let k = pass.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pass[k], pass[j]] = [pass[j], pass[k]]; }
      if (out.length && pass.length > 1 && C.franchise(out[out.length - 1].t.abbr) === pass[0]) pass.push(pass.shift());
      pass.forEach(f => out.push(by[f][Math.floor(Math.random() * by[f].length)]));
    }
    return out.slice(0, n);
  }
  function wheelStrip(teams, cfg) {
    const pick = eraReel(cfg, 9, null);
    if (pick) {
      return `<div class="ch-reel" aria-hidden="true"><div class="ch-reel-in">${pick.concat(pick).map(x => reelCard(x.t, x.y)).join('')}</div><i class="ch-reel-mark"></i></div>`;
    }
    const list = teams.slice(0, 9);
    return `<div class="ch-reel" aria-hidden="true"><div class="ch-reel-in">${list.concat(list).map(t => reelCard(t)).join('')}</div><i class="ch-reel-mark"></i></div>`;
  }
  // lands on spin s (a { year, abbr } from C.spin); done() runs once the winning card has lit up
  function animateSpin(app, teams, done, s, cfg) {
    const btn = UI.$('#chSpin') || UI.$('#chRespin');
    if (btn) btn.disabled = true;
    SPINNING = Date.now() + 8500;   // the longest a spin can take, in case it never reports back
    let reel = app.querySelector('.ch-reel');
    if (!reel) {
      // a re-spin from the landed card: put a reel in its place
      const host = app.querySelector('.ch-landed');
      if (!host) { done(); return; }
      host.insertAdjacentHTML('beforebegin', '<section class="ch-wheel">' + wheelStrip(teams, cfg) + '</section>');
      reel = app.querySelector('.ch-reel');
    }
    const strip = reel.querySelector('.ch-reel-in');
    const alltime = cfg && cfg.mode === 'alltime';
    // the years on the reel's cards: only the seasons switched on for this draft
    const on = cfg && cfg.seasons && cfg.seasons.length ? cfg.seasons : null, pool = C.poolSeasons(), yrs = on && pool.filter(y => on.indexOf(y) >= 0).length ? pool.filter(y => on.indexOf(y) >= 0) : pool;
    const winner = s ? (alltime ? C.eraTeam(s.year, s.abbr) : null) || teams.find(t => t.abbr === s.abbr) : null;
    if (!strip || !winner) { done(); return; }
    // the reel deals teams like a shuffled deck: every team once per pass, never the same one twice in a row
    const deck = [];
    while (deck.length < REEL_N + 2) {
      const sh = teams.slice();
      for (let k = sh.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [sh[k], sh[j]] = [sh[j], sh[k]]; }
      if (deck.length && sh[0].abbr === deck[deck.length - 1].abbr) sh.push(sh.shift());
      deck.push(...sh);
    }
    [REEL_AT - 1, REEL_AT + 1].forEach(k => { if (deck[k] && deck[k].abbr === winner.abbr) { const j = k + 3; [deck[k], deck[j]] = [deck[j], deck[k]]; } });
    const cards = [], seq = eraReel(cfg, REEL_N, C.franchise(winner.abbr));
    for (let i = 0; i < REEL_N; i++) {
      if (i === REEL_AT) { cards.push(reelCard(winner, alltime ? s.year : null, 'win')); continue; }
      if (seq) { cards.push(reelCard(seq[i].t, seq[i].y)); continue; }
      const t = deck[i];
      cards.push(reelCard(t, null));
    }
    strip.innerHTML = cards.join('');
    strip.style.transition = 'none';
    strip.style.transform = 'translateX(0px)';
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const jitter = (Math.random() - 0.5) * REEL_W * 0.6;
    let view = reel.clientWidth, target = REEL_AT * (REEL_W + REEL_GAP) + REEL_W / 2 - view / 2 + jitter;
    const land = () => {
      const w = strip.querySelector('.ch-rcard.win');
      if (w) w.classList.add('lit');
      reel.classList.add('landed');
      setTimeout(() => { SPINNING = 0; done(); }, reduce ? 150 : 1500);
    };
    if (reduce) { strip.style.transform = `translateX(${-target}px)`; land(); return; }
    // the reel is driven frame by frame and only counts time while the page is showing, so a phone that dims or a
    // background tab can never skip the spin: the landing waits until the reel has really travelled the whole way
    // full speed for the first part, then a long, even slowdown into the winner: it never looks parked before it lands
    const DUR = 6200, T1 = 0.5, V0 = 1 / (T1 + (1 - T1) / 2), ease = t => t < T1 ? V0 * t : V0 * (T1 + (1 - T1) * (((t - T1) / (1 - T1)) - Math.pow((t - T1) / (1 - T1), 2) / 2));
    let elapsed = 0, last = 0, lastCard = null, fired = false;
    const end = () => { if (fired) return; fired = true; if (window.SFX) window.SFX.play('land'); land(); };
    const frame = now => {
      if (fired) return;
      if (!strip.isConnected) { SPINNING = 0; fired = true; return; }   // the page was redrawn under it: the next draw spins again
      if (last && !document.hidden) elapsed += Math.min(now - last, 100);
      last = now;
      const p = Math.min(1, elapsed / DUR), x = ease(p) * target;
      strip.style.transform = `translateX(${-x}px)`;
      if (window.SFX && window.SFX.on) {   // a click for every card that passes the pointer, slowing down with the reel
        const at = Math.floor((x + view / 2) / (REEL_W + REEL_GAP));
        if (lastCard !== null && at !== lastCard) window.SFX.play('tick');
        lastCard = at;
      }
      SPINNING = Date.now() + 9000;   // still running: keep other redraws away
      if (p >= 1) { strip.style.transform = `translateX(${-target}px)`; end(); return; }
      requestAnimationFrame(frame);
    };
    strip.style.transition = 'none';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      view = reel.clientWidth || view; target = REEL_AT * (REEL_W + REEL_GAP) + REEL_W / 2 - view / 2 + jitter;   // measured once the layout is settled
      requestAnimationFrame(frame);
    }));
  }

  function bindPick(app) {
    const cfg = CUR.cfg;
    const redraw = () => { saveCur(); cfg.mode === 'alltime' ? drawDraft(app) : drawPick(app); };
    // an all-seasons spin lands: the whole roster of that team-season joins the pool first (its season file loads), then the page draws
    const landed = sp => {
      if (cfg.mode !== 'alltime' || !CUR.dr || !sp || !sp.year) { redraw(); return; }
      if (!C.loaded(sp.year)) app.innerHTML = `<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE ${esc(seasonLabel(sp.year))} ROSTER...</div></section>`;
      C.load(sp.year).then(() => { C.extendPool(CUR.dr, sp.year); redraw(); }).catch(() => { CUR.dr.ext = CUR.dr.ext || {}; CUR.dr.ext[sp.year] = true; redraw(); });
    };
    // a spin that landed before this page knew about full rosters (a draft in progress, or a reload): upgrade it now
    if (cfg.mode === 'alltime' && CUR.dr && CUR.spin && CUR.spin.year && !(CUR.dr.ext && CUR.dr.ext[CUR.spin.year])) { landed(CUR.spin); return; }
    app.querySelectorAll('[data-pos]').forEach(b => b.addEventListener('click', () => { VIEW.pos = b.dataset.pos; redraw(); }));
    app.querySelectorAll('[data-letter]').forEach(b => b.addEventListener('click', () => { VIEW.letter = b.dataset.letter; redraw(); }));
    UI.centerChips(app);
    const so = UI.$('#chSort'); if (so) so.addEventListener('change', () => { VIEW.sort = so.value; VIEW.lim = 60; redraw(); });
    const sb = UI.$('#chBud'); if (sb) sb.addEventListener('change', () => { VIEW.bud = sb.value; VIEW.lim = 60; redraw(); });
    app.querySelectorAll('[data-more]').forEach(b => b.addEventListener('click', () => { VIEW.lim = b.dataset.more === 'all' ? 1e6 : (VIEW.lim || 60) + 60; redraw(); }));
    const tf = UI.$('#chTeamF');
    if (tf) tf.addEventListener('change', () => { VIEW.team = tf.value; redraw(); });
    const sf = UI.$('#chSeasonF');
    if (sf) sf.addEventListener('change', () => { VIEW.season = sf.value; redraw(); });
    const qi = UI.$('#chQ');
    if (qi) qi.addEventListener('input', () => {
      VIEW.q = qi.value;
      const at = qi.selectionStart;
      redraw();
      const again = UI.$('#chQ');
      if (again) { again.focus(); try { again.setSelectionRange(at, at); } catch (e) { /* ignore */ } }
    });
    app.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
      if (cfg.picks.length >= 5) return;
      if (cfg.cap) { const d = C.seasonData(cfg.year), p = d.players.concat(d.free).find(x => x.id === b.dataset.add); if (p && !C.capFits(cfg.cap, myFive(cfg), p)) { UI.toast('That contract does not fit under the cap.', 'error'); return; } }
      cfg.picks.push(b.dataset.add);
      if (window.SFX) window.SFX.play('chime');
      redraw();
      if (cfg.picks.length === 5) window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    app.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', () => { cfg.picks = cfg.picks.filter(id => id !== b.dataset.drop); redraw(); }));
    const spinBtn = UI.$('#chSpin');
    if (spinBtn) spinBtn.addEventListener('click', () => {
      const s = C.spin(cfg, CUR.used, Math.random, CUR.dr);
      if (!s) { UI.toast('No teams left to spin.', 'error'); return; }
      animateSpin(app, seasonTeams(cfg), () => { CUR.spin = s; CUR.used.push(s.key); landed(s); }, s, cfg);
    });
    const re = UI.$('#chRespin');
    if (re) re.addEventListener('click', () => {
      if (!CUR.respins) return;
      const s = C.spin(cfg, CUR.used, Math.random, CUR.dr);
      if (!s) { UI.toast('No other teams left.', 'error'); return; }
      CUR.respins--;
      animateSpin(app, seasonTeams(cfg), () => { CUR.spin = s; CUR.used.push(s.key); landed(s); }, s, cfg);
    });
    app.querySelectorAll('[data-take]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.take;
      if (cfg.mode === 'alltime') {
        const r = C.draftPick(CUR.dr, id);
        if (!r.ok) { UI.toast(r.reason, 'error'); return; }
        CUR.spin = null;
        C.simToUser(CUR.dr);
        cfg.picks = C.teamPicks(CUR.dr, cfg.team).map(e => e.key);
      } else {
        const p = cfg.cap && C.spinRoster(cfg, CUR.spin, CUR.dr).find(x => (x.key || x.id) === id);
        if (p && !C.capFits(cfg.cap, myFive(cfg), p)) { UI.toast('That contract does not fit under the cap.', 'error'); return; }
        cfg.picks.push(id); CUR.spin = null;
      }
      if (window.SFX) window.SFX.play('chime');
      redraw();
    }));
    const sim = UI.$('#chSim');
    if (sim) sim.addEventListener('click', () => startSim(app));
  }

  // =====================================================================
  // All-time snake draft
  // =====================================================================
  function drawDraft(app) {
    const cfg = CUR.cfg, dr = CUR.dr, base = C.seasonData(2013), teams = base.teams;
    const me = teamOf(teams, cfg.team);
    const c = C.onClock(dr);
    const youUp = c && c.team === cfg.team;
    const mine = C.teamPicks(dr, cfg.team);
    cfg.picks = mine.map(e => e.key);
    const full = mine.length >= 5;
    const N = dr.order.length;
    let untilYou = null;
    if (c && !youUp) for (let n = c.n; n < N * C.ROUNDS; n++) if (C.draftSlot(dr, n).team === cfg.team) { untilYou = n - c.n; break; }
    const ct = c ? teamOf(teams, c.team) : null;
    const clock = !c ? '' : `<section class="ch-clock${youUp ? ' you' : ''}">${logo(ct, 46)}<div class="ch-clock-t"><div class="ch-top-k">ROUND ${c.round} | PICK ${c.pick} | #${c.n + 1} OF ${N * C.ROUNDS}</div>
        <div class="ch-clock-n">${youUp ? 'YOU ARE ON THE CLOCK' : esc(tName(ct)).toUpperCase() + ' ARE UP'}</div>
        <div class="muted ch-small">${youUp ? (cfg.build === 'wheel' ? 'Spin, then take one player from that team and season.' : 'Take anyone left on the board.') : untilYou != null ? 'Your next pick comes in ' + untilYou + '.' : ''}</div></div>
        ${youUp ? '' : '<button type="button" class="btn btn-gold" id="chToMe">SIM TO MY PICK</button>'}</section>`;
    let board = '';
    if (youUp && cfg.build === 'wheel') board = wheelHtml(cfg, teams, false);
    else if (youUp) {
      const q = VIEW.q.trim().toLowerCase();
      const list = C.available(dr).filter(e => (!VIEW.pos || C.primaryPos(e.pos) === VIEW.pos) && (!VIEW.season || e.season === +VIEW.season) && (!q || e.name.toLowerCase().indexOf(q) >= 0));
      board = `<div class="ch-filters">${[''].concat(POS).map(x => `<button type="button" class="ch-chip sm${VIEW.pos === x ? ' on' : ''}" data-pos="${x}">${x || 'ALL'}</button>`).join('')}
          <select id="chSeasonF" aria-label="Season"><option value="">ALL SEASONS</option>${C.SEASONS.filter(s => C.poolSeasons().indexOf(s.year) >= 0 && (!cfg.seasons || cfg.seasons.indexOf(s.year) >= 0)).map(s => `<option value="${s.year}"${+VIEW.season === s.year ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select>
          ${sortBar(cfg)}<input id="chQ" placeholder="Search players" value="${esc(VIEW.q)}" autocomplete="off"></div>
        ${(() => { const L = listView(list, !!q, cfg, mine); list.length = L.n; return L.bar + `<ul class="ch-list">${L.rows.map(e => playerRow(e, teams, capBtn(cfg.cap, mine, e, `<button type="button" class="btn btn-small btn-gold" data-take="${esc(e.key)}">DRAFT</button>`))).join('')}</ul>${L.more || ''}`; })()}
        ${list.length ? '' : '<p class="muted">Nobody matches.</p>'}`;
    }
    const recent = dr.picks.slice().reverse();   // every pick so far, newest first: who is off the board
    app.innerHTML = `
      <div class="ch-top">${logo(me, 48)}<div><div class="ch-top-k">ALL-TIME | ${esc(BUILD[cfg.build].label)} | ${esc(seasonLabel(cfg.era))} RULES${cfg.noRatings ? ' | RATINGS OFF' : ''}${cfg.cap ? ' | $' + cfg.cap + 'M CAP' : ''}</div><div class="ch-top-t">${esc(cfg.name || tName(me))}</div></div>
        <a class="btn btn-small" href="#/challenge/custom">SETUP</a></div>
      ${slotsHtml(mine, teams, false)}
      ${capBar(cfg.cap, mine)}
      ${mine.length && !noR() ? fitHtml(C.lineupFit(mine)) : ''}
      ${full ? `<div class="ch-ready"><div><b>THE DRAFT IS DONE.</b><span class="muted"> 30 teams, five each, everybody plays all 48.</span></div><button type="button" class="btn btn-gold btn-big" id="chSim">SIM THE SEASON</button></div>` : clock}
      ${board}
      ${full ? leagueBoard(dr, teams) : recent.length ? `<section>${UI.header('OFF THE BOARD', recent.length + (recent.length === 1 ? ' player' : ' players') + ' drafted')}<ol class="ch-feed ch-offboard">${recent.map(x => { const e = dr.pool.find(q => q.key === x.key); const t = teamOf(teams, x.team); return `<li><span class="ch-feed-n">#${x.n}</span>${logo(t, 22)}<b>${esc(e.name)}</b><small class="muted">${esc(short(e.season))}${noR() ? '' : ' | ' + e.ovr}</small></li>`; }).join('')}</ol></section>` : ''}`;
    bindPick(app);
    if (youUp && cfg.build !== 'wheel') autoLoadRosters(app);
    const toMe = UI.$('#chToMe');
    if (toMe) toMe.addEventListener('click', () => { C.simToUser(dr); saveCur(); drawDraft(app); });
  }
  // the open board: every season's full roster joins the pool in the background, so anyone who ever played can be drafted
  const BGL = { run: false, skip: [] };
  function autoLoadRosters(app) {
    const left = () => C.poolSeasons().filter(y => !(CUR.dr.ext && CUR.dr.ext[y]) && (!CUR.cfg.seasons || CUR.cfg.seasons.indexOf(y) >= 0) && BGL.skip.indexOf(y) < 0);
    if (BGL.run || !left().length) return;
    BGL.run = true;
    let n = 0;
    const step = () => {
      const y = left()[0];
      if (y == null || !CUR || !CUR.dr || CUR.cfg.mode !== 'alltime' || !/^#\/challenge/.test(location.hash)) {
        BGL.run = false;
        if (y == null && CUR && CUR.dr && /^#\/challenge/.test(location.hash)) { const sy = window.scrollY; saveCur(); drawDraft(app); window.scrollTo(0, sy); }
        return;
      }
      C.load(y).then(() => {
        C.extendPool(CUR.dr, y);
        const ae = document.activeElement;
        if (++n % 8 === 0 && !(ae && ae.tagName === 'INPUT')) { const sy = window.scrollY; saveCur(); drawDraft(app); window.scrollTo(0, sy); }
        step();
      }).catch(() => { BGL.skip.push(y); step(); });
    };
    step();
  }
  function leagueBoard(dr, teams) {
    const rows = dr.order.map(a => {
      const list = C.teamPicks(dr, a);
      const avg = list.length ? list.reduce((s, e) => s + e.ovr, 0) / list.length : 0;
      return { a, list, avg };
    }).sort((x, y) => y.avg - x.avg);
    return `<section>${UI.header('EVERY FIVE', 'Ranked by average overall')}<ol class="ch-board">${rows.map((r, i) => {
      const t = teamOf(teams, r.a);
      return `<li class="${r.a === CUR.cfg.team ? 'me' : ''}"><span class="ch-feed-n">${i + 1}</span>${logo(t, 26)}<span class="ch-board-b"><b>${esc(r.a === CUR.cfg.team && CUR.cfg.name ? CUR.cfg.name : t.name)}</b><small>${r.list.map(e => esc(e.name.split(' ').slice(-1)[0]) + ' ' + esc(short(e.season))).join(', ')}</small></span>${ovrSpan(Math.round(r.avg), r.avg.toFixed(1))}</li>`;
    }).join('')}</ol></section>`;
  }

  // =====================================================================
  // The season
  // =====================================================================
  function buildChallenge(cfg, dr) {
    const ch = cfg.mode === 'alltime' ? C.buildAllTime(cfg, dr) : C.buildYear(cfg);
    C.start(ch);
    return ch;
  }
  function startSim(app) {
    let five = [];
    try { five = myFive(CUR.cfg); } catch (e) { five = []; }
    if (five.length && UI.slib) UI.slib.intro([{ label: 'YOUR STARTERS', players: five }], { ratings: !noR() }, () => beginSim(app));
    else beginSim(app);
  }
  function beginSim(app) {
    if (!CUR) return;
    try {
      RUN = { ch: buildChallenge(CUR.cfg, CUR.dr), fast: false, paused: false, ticker: [], stop: 'regular', halt: null, done: 0 };
    } catch (e) { UI.toast('Could not start the season: ' + (e && e.message ? e.message : e), 'error'); return; }
    location.hash = '#/challenge/sim';
  }
  const onSim = () => /^#\/challenge\/sim/.test(location.hash);
  // The season in stages (made to screen-record): the regular season runs, then a recap (record, seed, your five, the award
  // race); then the play-in if you are in it, then one playoff round at a time, each with a series card; then the title.
  // RUN.stop: what ends the stage running now ('regular', 'playIn', 'round', 'end'); RUN.halt: the card on screen.
  const RNAMES = ['FIRST ROUND', 'CONFERENCE SEMIFINALS', 'CONFERENCE FINALS', 'NBA FINALS'];
  function mySeries(ch) {
    const b = ch.season.playoffs, out = [];
    ((b && b.rounds) || []).forEach((list, ri) => (list || []).forEach(x => { if (x && (x.hi === ch.user || x.lo === ch.user)) out.push({ ri, x }); }));
    return out;
  }
  const roundName = (ch, ri) => { const R = (ch.season.playoffs && ch.season.playoffs.rounds || []).length || 4, n = (ch.season.playoffs && ch.season.playoffs.R) || Math.max(R, 4); return RNAMES[ri + 4 - n] || 'ROUND ' + (ri + 1); };
  const inPlayIn = ch => { const b = ch.season.playoffs; if (!b || b.stage !== 'playIn' || !b.playIn) return false; return JSON.stringify(b.playIn).indexOf('"' + ch.user + '"') >= 0; };
  const outNow = ch => mySeries(ch).some(o => o.x.winner && o.x.winner !== ch.user);
  function stageOver() {
    const ch = RUN.ch, s = ch.season;
    if (s.phase === 'done') return true;
    if (RUN.stop === 'regular') return s.phase !== 'regular';
    if (RUN.stop === 'playIn') return !s.playoffs || s.playoffs.stage !== 'playIn';
    if (RUN.stop === 'round') return outNow(ch) || mySeries(ch).filter(o => o.x.winner).length > RUN.done;
    return false;
  }
  function drawSim(app) {
    if (!RUN) { location.hash = results().length ? '#/challenge/result' : '#/challenge'; return; }
    const ch = RUN.ch, me = teamOf(ch.teams, ch.user);
    app.innerHTML = `<section class="ch-sim" style="--c1:${esc(me.colors[0])}">
        <div class="ss-head">${logo(me, 60)}<div><div class="ch-sim-t">${esc(tName(me))}</div><div class="ch-sim-k" id="chPhase">REGULAR SEASON</div></div><div class="ch-sim-rec" id="chRec">0-0</div></div>
        <div class="ch-bar"><i id="chBar"></i></div>
        <div id="chStage"><ol class="ch-tick" id="chTick">${RUN.ticker.join('')}</ol>
        <div class="row-btns center"><button type="button" class="btn btn-gold" id="chWatch"${RUN.fast ? ' disabled' : ''}>WATCH THE NEXT GAME</button><button type="button" class="btn" id="chFast"${RUN.fast ? ' disabled' : ''}>FAST FORWARD</button></div></div>
      </section>`;
    UI.$('#chFast').addEventListener('click', () => { RUN.fast = true; RUN.watch = false; UI.$('#chFast').disabled = true; UI.$('#chWatch').disabled = true; });
    UI.$('#chWatch').addEventListener('click', () => { RUN.watch = true; UI.$('#chWatch').textContent = 'FINDING YOUR NEXT GAME...'; UI.$('#chWatch').disabled = true; });
    if (RUN.seen == null) RUN.seen = ch.season.order.length;
    RUN.paused = false;
    RUN.watching = null;
    paintTop();
    if (RUN.halt) { paintHalt(app); return; }
    tick();
  }
  function paintTop() {
    const ch = RUN.ch, s = ch.season, pr = C.progress(ch);
    const rec = UI.$('#chRec'), bar = UI.$('#chBar'), ph = UI.$('#chPhase');
    if (rec) rec.textContent = pr.w + '-' + pr.l;
    if (bar) bar.style.width = (pr.frac * 100).toFixed(1) + '%';
    if (ph) ph.textContent = s.phase === 'regular' ? 'REGULAR SEASON' : s.phase === 'done' ? 'FINAL' : s.playoffs && s.playoffs.stage === 'playIn' ? 'PLAY-IN' : 'PLAYOFFS | ' + roundName(ch, (s.playoffs && s.playoffs.round || 1) - 1);
  }
  function tick() {
    if (!RUN) return;
    if (!onSim()) { RUN.paused = true; return; }
    const ch = RUN.ch, s = ch.season;
    if (RUN.watching || RUN.halt) return;
    const beforeGames = Object.keys(s.boxScores).length;
    const done = C.step(ch, RUN.fast ? (RUN.stop === 'end' ? 30 : 6) : RUN.watch ? 1 : RUN.stop === 'regular' ? 3 : 1);
    // the user's game that was just played, kept whole for the court view
    let mine = null;
    while (RUN.seen < s.order.length) {
      const id = s.order[RUN.seen++], b = s.boxScores[id];
      if (b && b.home && typeof b.home === 'object' && (b.home.abbr === ch.user || b.away.abbr === ch.user) && b.pbx) mine = b;
    }
    if (RUN.watch && mine && !done) { RUN.watch = false; RUN.watching = JSON.parse(JSON.stringify(mine)); drawWatch(document.getElementById('app'), RUN.watching); return; }
    paintTop();
    const tk = UI.$('#chTick');
    if (tk && Object.keys(s.boxScores).length > beforeGames) {
      Object.keys(s.boxScores).slice(beforeGames).forEach(id => {
        const b = s.boxScores[id];
        if (!b || !b.home || typeof b.home !== 'object') return;
        const side = b.home.abbr === ch.user ? 'home' : b.away.abbr === ch.user ? 'away' : null;
        if (!side) return;
        const us = b[side], them = b[side === 'home' ? 'away' : 'home'];
        let top = null;
        us.box.forEach(r => { if (!top || r.pts > top.pts) top = r; });
        RUN.ticker.unshift(`<li class="${us.pts > them.pts ? 'w' : 'l'}"><b>${us.pts > them.pts ? 'W' : 'L'}</b> ${us.pts}-${them.pts} ${side === 'home' ? 'vs' : 'at'} ${esc(them.abbr)}<small>${top && ch.players[top.id] ? esc(ch.players[top.id].name) + ' ' + top.pts : ''}</small></li>`);
      });
      RUN.ticker.length = Math.min(RUN.ticker.length, 5);
      if (!RUN.fast) tk.innerHTML = RUN.ticker.join('');
    }
    if (RUN.stop !== 'end' && stageOver()) { RUN.halt = RUN.stop === 'regular' ? 'regular' : s.phase === 'done' || outNow(ch) || RUN.stop === 'playIn' && !mySeries(ch).length ? 'final' : RUN.stop; RUN.fast = false; paintHalt(document.getElementById('app')); return; }
    if (done) { finish(); return; }
    setTimeout(tick, RUN.fast ? 0 : RUN.stop === 'regular' ? 16 : 260);   // a playoff game at a time, slow enough to feel
  }
  // the card between stages
  function paintHalt(app) {
    const ch = RUN.ch, s = ch.season, me = teamOf(ch.teams, ch.user), st = s.standings[ch.user] || { w: 0, l: 0 };
    const el = UI.$('#chStage', app); if (!el) return;
    const go = (label, fn) => `<button type="button" class="btn btn-gold btn-big ss-go" id="ssGo">${label}</button>` + (fn ? '' : '');
    const next = (stop, label) => ({ stop, label });
    let html = '', act = null;
    if (RUN.halt === 'regular') {
      const S = C.summary(ch), conf = (S.team && S.team.conf) || 'West', list = (S.standings && S.standings[conf]) || [], seed = list.findIndex(x => x.abbr === ch.user) + 1;
      const aw = S.awards || {}, awRow = (k, n) => aw[k] ? `<li class="${aw[k].mine ? 'mine' : ''}"><small>${n}</small><b>${esc(aw[k].name)}</b><span>${aw[k].line ? f1(aw[k].line.pts) + ' PTS' : ''}</span></li>` : '';
      const pi = inPlayIn(ch), ser = mySeries(ch);
      act = pi ? next('playIn', 'PLAY THE PLAY-IN') : ser.length ? next('round', 'START THE PLAYOFFS') : next('end', 'SEE THE FULL SEASON');
      const opp = ser.length ? (ser[0].x.hi === ch.user ? ser[0].x.lo : ser[0].x.hi) : null;
      const pct = st.w + st.l ? Math.round(st.w / (st.w + st.l) * 100) : 0;
      html = `<div class="ss-card ss-reg" style="--tc:${esc((me.colors && me.colors[0]) || '#d4af37')}"><div class="ss-hero">${logo(me, 72)}<div><small class="ss-k">REGULAR SEASON FINAL</small><div class="ss-big">${st.w}-${st.l}</div></div></div>
        <div class="ss-chips"><span>#${seed} ${esc(conf.toUpperCase())}</span><span>${pct}% WINS</span><span class="${pi ? 'pi' : ser.length ? 'in' : 'out'}">${pi ? 'PLAY-IN' : ser.length ? 'PLAYOFFS' : 'MISSED'}</span></div>
        <p class="ss-sub">#${seed} in the ${esc(conf)}${pi ? ' | INTO THE PLAY-IN' : ser.length ? ' | PLAYOFFS: ' + esc(roundName(ch, 0)) + ' vs ' + esc(teamOf(ch.teams, opp).name) : ' | MISSED THE PLAYOFFS'}</p>
        <div class="ss-grid">
          <section class="ss-five"><h4>YOUR FIVE</h4><ul class="ss-pl">${S.five.map(p => `<li><div class="ss-pn"><b>${esc(lastName(p.name))}</b>${p.tags && p.tags.length ? '<em>' + esc(p.tags.slice(0, 2).join(' | ')) + '</em>' : ''}</div><div class="ss-sts"><span><i>PTS</i><b>${p.line ? f1(p.line.pts) : '-'}</b></span><span><i>REB</i><b>${p.line ? f1(p.line.reb) : '-'}</b></span><span><i>AST</i><b>${p.line ? f1(p.line.ast) : '-'}</b></span></div></li>`).join('')}</ul></section>
          <section><h4>AWARDS</h4><ul class="ss-aw">${awRow('mvp', 'MVP')}${awRow('dpoy', 'DEFENSIVE PLAYER')}${awRow('roy', 'ROOKIE')}${awRow('smoy', 'SIXTH MAN')}</ul></section>
          <section><h4>${esc(conf.toUpperCase())}</h4><ol class="ss-conf">${list.slice(0, 10).map((x, i) => `<li class="${x.abbr === ch.user ? 'mine' : ''}${i === 5 || i === 9 ? ' cut' : ''}"><span>${i + 1}</span>${logo(teamOf(ch.teams, x.abbr), 20)}<b>${esc(teamOf(ch.teams, x.abbr).name)}</b><small>${x.w}-${x.l}</small></li>`).join('')}</ol></section>
        </div>${go(act.label)}</div>`;
      if (window.SFX) { try { window.SFX.play(ser.length || pi ? 'chime' : 'buzzer'); } catch (e) { /* */ } }
    } else {
      const ser = mySeries(ch), last = ser.filter(o => o.x.winner).slice(-1)[0], champ = s.phase === 'done' && (s.champion || (s.playoffs && s.playoffs.champion)) === ch.user;
      const lostPI = RUN.stop === 'playIn' && !ser.length;
      if (last || lostPI) {
        const x = last && last.x, won = x && x.winner === ch.user, oppA = x ? (x.hi === ch.user ? x.lo : x.hi) : null, w = x ? (x.hi === ch.user ? x.hw : x.lw) : 0, l = x ? (x.hi === ch.user ? x.lw : x.hw) : 0;
        const opp = oppA ? teamOf(ch.teams, oppA) : null;
        const games = x ? (s.order || []).map(id => s.boxScores[id]).filter(b => b && b.playoff && b.home && typeof b.home === 'object' && ((b.home.abbr === ch.user && b.away.abbr === oppA) || (b.away.abbr === ch.user && b.home.abbr === oppA))) : [];
        const dots = games.map(b => { const us = b.home.abbr === ch.user ? b.home : b.away, th = b.home.abbr === ch.user ? b.away : b.home; return `<i class="${us.pts > th.pts ? 'w' : 'l'}" title="${us.pts}-${th.pts}">${us.pts > th.pts ? 'W' : 'L'}</i>`; }).join('');
        const alive = won && !champ;
        act = alive ? next('round', 'SIM THE ' + roundName(ch, last.ri + 1)) : next('end', champ ? 'SEE THE FULL SEASON' : 'FINISH THE PLAYOFFS');
        if (champ) {
          html = `<div class="ss-card ss-champ" style="--tc:${esc((me.colors && me.colors[0]) || '#d4af37')}"><div class="ss-confetti" aria-hidden="true">${Array.from({ length: 24 }, (_, k) => `<i style="--k:${k}"></i>`).join('')}</div><small class="ss-k">${esc(roundName(ch, last.ri))} | ${w}-${l} vs ${esc(opp.name)}</small>${logo(me, 96)}<div class="ss-big">CHAMPIONS</div><p class="ss-sub">${esc(tName(me))} | ${st.w}-${st.l}</p>${go(act.label)}</div>`;
          if (window.SFX) { try { window.SFX.play('crowd'); } catch (e) { /* */ } }
        } else if (lostPI) {
          html = `<div class="ss-card ss-out"><small class="ss-k">PLAY-IN</small><div class="ss-big">OUT IN THE PLAY-IN</div><p class="ss-sub">So close. ${st.w}-${st.l} and one game short.</p>${go(act.label)}</div>`;
          if (window.SFX) { try { window.SFX.play('buzzer'); } catch (e) { /* */ } }
        } else {
          html = `<div class="ss-card${won ? ' ss-won' : ' ss-out'}" style="--tc:${esc((me.colors && me.colors[0]) || '#d4af37')}"><small class="ss-k">${esc(roundName(ch, last.ri))}</small>
            <div class="ss-vs">${logo(me, 64)}<div class="ss-score"><b>${w}</b><span>-</span><b>${l}</b></div>${logo(opp, 64)}</div>
            <div class="ss-big">${won ? 'SERIES WON' : 'ELIMINATED'}</div><p class="ss-sub">${won ? 'Past the ' : 'Out to the '}${esc(tName(opp))}</p><div class="ss-dots">${dots}</div>${go(act.label)}</div>`;
          if (window.SFX) { try { window.SFX.play(won ? 'land' : 'buzzer'); } catch (e) { /* */ } }
        }
      } else {
        // straight from the play-in into the bracket
        act = next('round', 'START THE PLAYOFFS');
        const ser0 = mySeries(ch)[0], opp = ser0 ? teamOf(ch.teams, ser0.x.hi === ch.user ? ser0.x.lo : ser0.x.hi) : null;
        html = `<div class="ss-card ss-won"><small class="ss-k">PLAY-IN</small><div class="ss-big">YOU'RE IN</div><p class="ss-sub">${opp ? esc(roundName(ch, 0)) + ' vs the ' + esc(tName(opp)) : 'On to the playoffs'}</p>${go(act.label)}</div>`;
        if (window.SFX) { try { window.SFX.play('land'); } catch (e) { /* */ } }
      }
    }
    el.innerHTML = html;
    el.scrollIntoView && window.scrollTo({ top: 0, behavior: 'smooth' });
    const b = UI.$('#ssGo', el);
    if (b) b.addEventListener('click', () => {
      if (act.stop === 'round') RUN.done = mySeries(ch).filter(o => o.x.winner).length;
      RUN.stop = act.stop; RUN.halt = null; RUN.fast = act.stop === 'end';
      if (ch.season.phase === 'done') { finish(); return; }
      drawSim(document.getElementById('app'));
    });
  }
  const f1 = v => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toFixed(1));
  function finish() {
    const ch = RUN.ch;
    const r = C.summary(ch);
    if (RUN.shared) r.sharedFrom = RUN.shared;
    RUN = null;
    if (window.SFX) window.SFX.play(r.exit === 'champion' ? 'crowd' : 'buzzer');
    keepResult(r);
    ls.del(KEY_CUR);
    CUR = null;
    ODDS = null;
    location.hash = '#/challenge/result/0';
  }

  // A challenge game on the court: lookups from the challenge, not the save
  function courtOpts(teams, names, game) {
    return { game, start: 0, autoplay: true, team: a => teamOf(teams, a), player: id => names(id),
      logo: (a, size) => logo(teamOf(teams, a), size) };
  }
  let courtCtl = null;
  function mountCourt(el, opts) {
    if (courtCtl) { try { courtCtl.destroy(); } catch (e) { /* gone */ } courtCtl = null; }
    if (!(window.COURT && typeof window.COURT.mount === 'function' && window.COURT.available(opts.game))) { el.innerHTML = '<p class="muted">The court view needs the play-by-play of this game, which is not kept.</p>'; return; }
    courtCtl = window.COURT.mount(el, opts);
    if (courtCtl && UI.extras && typeof UI.extras.onLeave === 'function') UI.extras.onLeave(() => { if (courtCtl) { courtCtl.destroy(); courtCtl = null; } });
  }
  function drawWatch(app, b) {
    const ch = RUN.ch, teams = ch.teams, s = ch.season, st = s.standings[ch.user] || { w: 0, l: 0 };
    const opp = b.home.abbr === ch.user ? b.away.abbr : b.home.abbr, home = b.home.abbr === ch.user;
    app.innerHTML = `<div class="ch-top">${logo(teamOf(teams, ch.user), 40)}<div><div class="ch-top-k">${b.playoff ? 'PLAYOFFS' : 'GAME ' + (st.w + st.l)} | ${esc(UI.dateLabel ? UI.dateLabel(b.date) : b.date)}</div>
        <div class="ch-top-t">${home ? 'vs' : 'at'} ${esc(tName(teamOf(teams, opp)))}</div></div></div>
      <div class="ct-host" id="chCourt"></div>
      <div class="row-btns center"><button type="button" class="btn btn-gold" id="chGoOn">BACK TO THE SEASON</button><button type="button" class="btn" id="chAgainW">WATCH THE NEXT ONE TOO</button></div>`;
    mountCourt(UI.$('#chCourt'), courtOpts(teams, id => ch.players[id] || null, b));
    UI.$('#chGoOn').addEventListener('click', () => drawSim(app));
    UI.$('#chAgainW').addEventListener('click', () => { drawSim(app); RUN.watch = true; const w = UI.$('#chWatch'); if (w) { w.disabled = true; w.textContent = 'FINDING YOUR NEXT GAME...'; } });
  }

  // ---------- replays: the season again from its seed, so any game of it can be opened ----------
  let REPLAY = null;   // { when, boxes: { gid: box }, names: { id: player }, done }
  function chFromResult(r) {
    const cfg = Object.assign({}, r.cfg);
    return buildChallenge(cfg, cfg.mode === 'alltime' ? draftFromResult(r, cfg) : null);
  }
  function replay(r, onProgress) {
    if (REPLAY && REPLAY.when === r.when && REPLAY.done) return Promise.resolve(REPLAY);
    return loadFor(r.cfg).then(() => new Promise((res, rej) => {
      let ch;
      try { ch = chFromResult(r); } catch (e) { rej(e); return; }
      const rp = { when: r.when, boxes: {}, names: {}, done: false, seen: 0 };
      Object.keys(ch.players).forEach(id => { const p = ch.players[id]; rp.names[id] = { name: p.name, pos: p.pos, nbaId: p.nbaId || null, team: p.team }; });
      REPLAY = rp;
      const go = () => {
        if (REPLAY !== rp) return;
        let fin = false;
        try {
          for (let i = 0; i < 12 && !fin; i++) {
            fin = C.step(ch, 1);
            const sn = ch.season;
            while (rp.seen < sn.order.length) {
              const id = sn.order[rp.seen++], b = sn.boxScores[id];
              if (b && b.home && typeof b.home === 'object' && (b.home.abbr === ch.user || b.away.abbr === ch.user)) rp.boxes[id] = JSON.parse(JSON.stringify(b));
            }
          }
        } catch (e) { rej(e); return; }
        if (onProgress) onProgress(C.progress(ch).frac);
        if (fin) { rp.done = true; res(rp); } else setTimeout(go, 0);
      };
      go();
    }));
  }
  function drawGame(app, idx, gid) {
    const r = results()[idx];
    if (!r) { location.hash = '#/challenge'; return; }
    const back = `<div class="row-btns"><a class="btn" href="#/challenge/result/${idx}">BACK TO THE RESULTS</a></div>`;
    const show = rp => {
      if (location.hash.indexOf('#/challenge/game/' + idx + '/' + gid) !== 0) return;
      const b = rp.boxes[gid];
      if (!b) { app.innerHTML = UI.empty('GAME NOT FOUND', 'That game is not in this season.', back); return; }
      gamePage(app, r, idx, b, rp);
    };
    if (REPLAY && REPLAY.when === r.when && REPLAY.done) { show(REPLAY); return; }
    app.innerHTML = `<section class="ch-load"><div class="ch-spin-ring"></div><div>REPLAYING THE SEASON...</div><div class="ch-bar ch-load-bar"><i id="chRpBar"></i></div><p class="muted ch-small">Same seed, same luck. Only the first game you open takes a moment.</p></section>`;
    replay(r, f => { const el = UI.$('#chRpBar'); if (el) el.style.width = (f * 100).toFixed(0) + '%'; })
      .then(show)
      .catch(e => { app.innerHTML = UI.empty('COULD NOT REPLAY', esc(e && e.message ? e.message : e), back); });
  }
  function gamePage(app, r, idx, b, rp) {
    const teams = r.teams, me = r.team.abbr;
    const nm = id => (rp.names[id] || {}).name || id;
    const pm = v => (v > 0 ? '+' : '') + (v || 0);
    const table = side => {
      const t = teamOf(teams, b[side].abbr);
      const rows = b[side].box.filter(x => x.min > 0).sort((x, y) => (y.starter ? 1 : 0) - (x.starter ? 1 : 0) || y.min - x.min);
      return `<h3 class="ch-bx-h">${logo(t, 26)}<span>${esc(b[side].abbr === me ? tName(r.team) : tName(t))}</span><b>${b[side].pts}</b></h3>
        <div class="tscroll"><table class="stats ch-bx"><thead><tr><th class="l">PLAYER</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG</th><th>3P</th><th>FT</th><th>TO</th><th>+/-</th></tr></thead><tbody>${rows.map(x =>
          `<tr${x.starter ? ' class="ch-st"' : ''}><td class="l">${esc(nm(x.id))}${r.mode === 'alltime' && (rp.names[x.id] || {}).season ? ' <small class="muted">' + esc(short((rp.names[x.id] || {}).season)) + '</small>' : ''}</td><td>${Math.round(x.min || 0)}</td><td><b>${x.pts || 0}</b></td><td>${(x.oreb || 0) + (x.dreb || 0)}</td><td>${x.ast || 0}</td><td>${x.stl || 0}</td><td>${x.blk || 0}</td><td>${x.fgm || 0}-${x.fga || 0}</td><td>${x.tpm || 0}-${x.tpa || 0}</td><td>${x.ftm || 0}-${x.fta || 0}</td><td>${x.tov || 0}</td><td>${pm(x.pm)}</td></tr>`).join('')}</tbody></table></div>`;
    };
    const q = Array.isArray(b.quarters) ? b.quarters : [];
    const qh = q.map((x, i) => `<th>${i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3)}</th>`).join('');
    const qr = side => q.map(x => `<td>${x[side === 'home' ? 0 : 1]}</td>`).join('');
    const A = teamOf(teams, b.away.abbr), H = teamOf(teams, b.home.abbr);
    const won = (b.home.abbr === me) === (b.home.pts > b.away.pts);
    app.innerHTML = `<div class="ch-top"><div><div class="ch-top-k">${esc(r.label)} | ${b.playoff ? 'PLAYOFFS | ' : ''}${esc(UI.dateLabel ? UI.dateLabel(b.date) : b.date)}</div>
        <div class="ch-top-t">${won ? 'WIN' : 'LOSS'} ${Math.max(b.home.pts, b.away.pts)}-${Math.min(b.home.pts, b.away.pts)}</div></div><a class="btn btn-small" href="#/challenge/result/${idx}">RESULTS</a></div>
      <div class="ch-score"><span>${logo(A, 44)}<b>${b.away.pts}</b></span><small>FINAL${b.ot ? ' / ' + (b.ot > 1 ? b.ot : '') + 'OT' : ''}</small><span><b>${b.home.pts}</b>${logo(H, 44)}</span></div>
      ${q.length ? `<div class="tscroll"><table class="stats ch-q"><thead><tr><th class="l"></th>${qh}<th>T</th></tr></thead><tbody><tr><td class="l">${esc(A.abbr)}</td>${qr('away')}<td><b>${b.away.pts}</b></td></tr><tr><td class="l">${esc(H.abbr)}</td>${qr('home')}<td><b>${b.home.pts}</b></td></tr></tbody></table></div>` : ''}
      <div class="row-btns center"><button type="button" class="btn btn-gold" id="chCourtGo"${b.pbx ? '' : ' disabled'}>WATCH ON THE COURT</button></div>
      <div class="ct-host" id="chCourt"></div>
      ${table('away')}${table('home')}
      <div class="row-btns"><a class="btn" href="#/challenge/result/${idx}">BACK TO THE RESULTS</a></div>`;
    const go = UI.$('#chCourtGo');
    go.addEventListener('click', () => { go.hidden = true; mountCourt(UI.$('#chCourt'), courtOpts(teams, id => rp.names[id] || null, b)); UI.$('#chCourt').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  // ---------- share links: the setup and the seed, so the same season plays on any device ----------
  function b64(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(code) { const t = code.replace(/-/g, '+').replace(/_/g, '/'); return decodeURIComponent(escape(atob(t + '==='.slice((t.length + 3) % 4)))); }

  // ---------- result links (#/challenge/r/CODE, #/challenge/vs/r/CODE): the finished result in the link, read only ----------
  // Shared with js/ui-versus.js as UI.slib. The code is compact JSON in base64url; nothing is simmed when it opens.
  function slUrl(kind, o) { return location.origin + location.pathname + '#/challenge/' + (kind === 'vs' ? 'vs/r/' : 'r/') + b64(JSON.stringify(o)); }
  function slCopy(url, title, text) {
    return slClip(url);
  }
  function slClip(url) {
    const done = () => UI.toast('Link copied. Paste it in a text to your friends.');
    const old = () => { try { const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (ok) done(); else UI.toast(url); } catch (e) { UI.toast(url); } };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(url).then(done).catch(old);
    old(); return Promise.resolve();
  }
  const slPlayer = a => ({ id: a[0], name: a[1], pos: a[2], ovr: a[3], nbaId: a[4] || null });
  const slFiveRow = (a, c, ratings) => { const p = slPlayer(a); return `<li class="sl-p">${face(p, c, 'sl-hs')}<span class="sl-pn"><b>${esc(p.name)}</b><small>${esc(p.pos || '')}</small></span>${ratings && p.ovr != null ? `<span class="ch-ovr ${UI.ovrClass(p.ovr)}">${esc(p.ovr)}</span>` : ''}${a[5] ? `<span class="sl-pl">${esc(a[5])}</span>` : ''}</li>`; };
  function slBad(app) { app.innerHTML = UI.empty('LINK NOT READABLE', 'This result link is broken or cut off.', '<div class="row-btns"><a class="btn btn-gold" href="#/challenge">PLAY YOUR OWN</a></div>'); }
  function slRead(code) { try { const o = JSON.parse(unb64(code)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
  function soloCode(r) {
    const me = r.team && typeof r.team === 'object' ? r.team : {};
    const po = (r.series || []).reduce((t, x) => [t[0] + (x.w || 0), t[1] + (x.l || 0)], [0, 0]);
    return { v: 1, k: 's', m: r.mode === 'alltime' ? 'a' : 'y', y: r.year || 0, lb: r.label || '', t: me.abbr || '', tn: tName(me), c: (me.colors || []).slice(0, 2),
      w: r.w, l: r.l, x: r.exit, rs: r.result || '', po: po,
      f: r.five.map(x => [x.id, x.name, C.primaryPos(x.pos), x.ovr, x.nbaId || 0, x.line ? x.line.pts.toFixed(1) + ' PTS' : '']),
      o: { i: r.cfg && r.cfg.injuries === false ? 0 : 1, c: r.cfg && r.cfg.cap || 0, r: r.cfg && r.cfg.noRatings ? 0 : 1 } };
  }
  function drawSolo(app, o) {
    const c1 = (o.c && o.c[0]) || '#444', c2 = (o.c && o.c[1]) || c1, champ = o.x === 'champion';
    const opts = o.o || {};
    app.innerHTML = `<section class="sl-wrap"><div class="ch-res ${champ ? 'champ' : ''} sl-card" style="--c1:${esc(c1)};--c2:${esc(c2)}">
        <div class="ch-res-k">${esc(o.lb || '')} SEASON MODE | SHARED RESULT</div>
        <div class="ch-res-main"><div><div class="ch-res-t">${esc(o.tn || 'MY FIVE')}</div><div class="ch-res-rec">${+o.w || 0}-${+o.l || 0}</div>
          <div class="ch-res-seed">${o.m === 'a' ? 'All-time pool' : 'One season'}${opts.i === 0 ? ' | injuries off' : ''}${opts.c ? ' | $' + esc(opts.c) + 'M cap' : ''}</div></div></div>
        <div class="ch-res-banner">${champ ? '<span class="ch-trophy" aria-hidden="true"></span>' : ''}<b>${esc(EXIT[o.x] || '')}</b><span>${esc(champ ? '' : o.rs || '')}</span></div>
        ${o.po && (o.po[0] || o.po[1]) ? `<div class="ch-res-real">Playoffs: ${+o.po[0]}-${+o.po[1]}</div>` : ''}
      </div>
      ${UI.header('THE FIVE')}<ul class="sl-five">${(o.f || []).map(a => slFiveRow(a, c1, opts.r !== 0)).join('')}</ul>
      <p class="muted sl-note">A shared result. Nothing is simmed here.</p>
      <div class="row-btns center"><a class="btn btn-gold btn-big" href="#/challenge">PLAY YOUR OWN</a></div></section>`;
  }
  function drawVsCard(app, o) {
    const T = o.tm || [], N = o.n || ['', ''], wi = o.wi === 1 ? 1 : 0, sc = o.sc || [0, 0];
    const col = i => (T[i] && T[i][2]) || '#444';
    app.innerHTML = `<section class="sl-wrap"><div class="vs-win sl-card" style="--c1:${esc(col(wi))}"><div><div class="ch-hero-k">HEAD TO HEAD | BEST OF ${+o.bo || ''} | ${esc(o.lb || '')} | SHARED RESULT</div>
        <h1>${esc(String(N[wi] || 'PLAYER ' + (wi + 1)).toUpperCase())} WINS ${+sc[wi] || 0}-${+sc[1 - wi] || 0}</h1>
        ${o.mv ? `<p>Series MVP: <b>${esc(o.mv[0])}</b> (${esc(o.mv[1] + ' PTS, ' + o.mv[2] + ' REB, ' + o.mv[3] + ' AST')})</p>` : ''}</div></div>
      <div class="sl-sides">${[0, 1].map(i => `<div class="sl-side${i === wi ? ' won' : ''}" style="--c1:${esc(col(i))}"><div class="sl-side-h"><small>${esc(N[i] || 'PLAYER ' + (i + 1))}</small><b>${esc((T[i] && T[i][1]) || '')}</b><strong>${+sc[i] || 0}</strong></div>
        <ul class="sl-five">${((o.f || [])[i] || []).map(a => slFiveRow(a, col(i), o.r !== 0)).join('')}</ul></div>`).join('')}</div>
      ${o.g && o.g.length ? `<ol class="sl-games">${o.g.map((g, k) => `<li><small>GAME ${k + 1}</small><b class="${g[0] > g[1] ? 'w' : ''}">${esc(N[0] || 'P1')} ${+g[0]}</b><b class="${g[1] > g[0] ? 'w' : ''}">${esc(N[1] || 'P2')} ${+g[1]}</b>${g[2] ? '<small>OT</small>' : ''}</li>`).join('')}</ol>` : ''}
      <p class="muted sl-note">A shared result. Nothing is simmed here.</p>
      <div class="row-btns center"><a class="btn btn-gold btn-big" href="#/challenge/vs">PLAY YOUR OWN</a></div></section>`;
  }
  // The starters intro: about 3 seconds, tap to skip. Pure DOM and CSS; the overlay is fixed, so nothing shifts.
  // groups: [{ label, color, players: [{ name, pos, ovr, nbaId }] }]; opts.ratings false hides the overalls.
  function slIntro(groups, opts, done) {
    opts = opts || {};
    const list = [];
    groups.forEach((g, gi) => (g.players || []).forEach(p => list.push({ g: gi, p })));
    if (!list.length) { done(); return; }
    const many = list.length > 5, per = many ? 260 : 480, lead = 250, total = lead + per * list.length + (many ? 3200 : 450);   // two full rosters: they stay up longer
    const el = document.createElement('div');
    el.className = 'in-wrap' + (groups.length > 1 && list.length > 6 ? ' in-many' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Starters introduction. Tap to skip.');
    let k = 0;
    el.innerHTML = `<div class="in-box">${groups.map((g, gi) => `<div class="in-grp"><div class="in-k">${esc(g.label || 'STARTERS')}</div><ol class="in-list">${(g.players || []).map(p => {
        const d = lead + per * k++, name = p.name || '', pos = C.primaryPos ? C.primaryPos(p.pos) : p.pos;
        return `<li class="in-c" style="animation-delay:${d}ms">${face(p, g.color || '#888', 'in-hs')}<span class="in-n"><b>${esc(name)}</b><small>${esc(pos || '')}${p.season ? ' | ' + esc("'" + String(p.season - 1).slice(2) + "-'" + String(p.season).slice(2)) : ''}${C.teamNick && (p.from || p.team) ? ' | ' + esc(C.teamNick(p.season, p.from || p.team)) : ''}</small></span>${opts.ratings === false || p.ovr == null ? '' : `<span class="ch-ovr in-o ${UI.ovrClass(p.ovr)}">${esc(p.ovr)}</span>`}</li>`;
      }).join('')}</ol></div>`).join('')}<div class="in-skip">TAP TO SKIP</div></div>`;
    document.body.appendChild(el);
    const timers = [];
    let over = false;
    const stop = go => {
      if (over) return; over = true;
      timers.forEach(clearTimeout);
      window.removeEventListener('hashchange', onHash);
      el.classList.add('in-out');
      setTimeout(() => el.remove(), 180);
      if (go) done();
    };
    const onHash = () => stop(false);
    window.addEventListener('hashchange', onHash);
    el.addEventListener('click', () => stop(true));
    list.forEach((x, i) => { timers.push(setTimeout(() => { if (window.SFX) { try { window.SFX.play('chime'); } catch (e) { /* no audio */ } } }, lead + per * i)); });
    timers.push(setTimeout(() => stop(true), total));
  }
  UI.slib = { b64, unb64, url: slUrl, copy: slCopy, read: slRead, bad: slBad, vsCard: drawVsCard, intro: slIntro };
  function slButton(r) {
    const b = UI.$('#chCopy');
    if (b) b.addEventListener('click', () => { let u; try { u = slUrl('solo', soloCode(r)); } catch (e) { UI.toast('Could not make a link for this result.', 'error'); return; } slCopy(u, 'Season Mode result', (r.label || '') + ' Season Mode: ' + r.w + '-' + r.l + '. Think you can do better?'); });
  }
  function shareCode(r) {
    const c = r.cfg, o = { v: 1, m: c.mode === 'alltime' ? 'a' : 'y', y: c.year, b: c.build === 'wheel' ? 'w' : 'f', t: c.team, n: c.name || '', s: c.seed,
      i: c.injuries === false ? 0 : 1, e: c.era || 2013, w: r.w, l: r.l };
    if (c.dupes) o.u = 1;
    if (c.custom) { o.c = c.custom; o.cy = c.customYears || []; }
    if (c.mode === 'alltime') { const ix = {}; C.allTimePool().forEach((e, k) => { ix[e.key] = k; }); o.d = (r.draft || []).map(x => ix[x.key]); }
    else o.p = c.picks;
    return b64(JSON.stringify(o));
  }
  function openShared(app, code) {
    let o;
    try { o = JSON.parse(unb64(code)); } catch (e) { app.innerHTML = UI.empty('LINK NOT READABLE', 'This challenge link is broken or cut off.', '<div class="row-btns"><a class="btn" href="#/challenge">SEASON MODE</a></div>'); return; }
    const cfg = { mode: o.m === 'a' ? 'alltime' : 'year', year: +o.y || 2013, build: o.b === 'w' ? 'wheel' : 'free', team: o.t, name: o.n || '', seed: +o.s,
      injuries: o.i !== 0, era: +o.e || 2013, dupes: o.u ? 1 : 0, picks: o.p || [] };
    if (Array.isArray(o.c)) { cfg.build = 'any'; cfg.custom = o.c.slice(0, 10).map(String); cfg.customYears = (o.cy || []).map(Number); }
    ensureData(cfg, app, () => {
      try {
        let dr = null;
        if (cfg.mode === 'alltime') {
          dr = C.newDraft(cfg);
          (o.d || []).forEach(k => { const e = dr.pool[k]; if (e) C.draftPick(dr, e.key); });
        }
        RUN = { ch: buildChallenge(cfg, dr), fast: false, paused: false, ticker: [], shared: { w: o.w, l: o.l } };
        location.hash = '#/challenge/sim';
      } catch (e) { app.innerHTML = UI.empty('COULD NOT OPEN THE CHALLENGE', esc(e && e.message ? e.message : e), '<div class="row-btns"><a class="btn" href="#/challenge">SEASON MODE</a></div>'); }
    });
  }

  // =====================================================================
  // Results
  // =====================================================================
  const EXIT = { champion: 'NBA CHAMPIONS', finals: 'LOST IN THE FINALS', conf: 'CONFERENCE FINALS', semis: 'SECOND ROUND', first: 'FIRST ROUND EXIT', missed: 'MISSED THE PLAYOFFS' };
  function drawResult(app, idx) {
    const list = results();
    const r = list[idx];
    if (!r) { location.hash = '#/challenge'; return; }
    const teams = r.teams, me = r.team;
    const realT = r.mode === 'year' && me.real;
    const conf = me.conf;
    const seedTxt = r.confRank ? ord(r.confRank) + ' in the ' + conf : '';
    const line = x => x ? `<div class="ch-line">${[['PTS', pct(x.pts)], ['REB', pct(x.reb)], ['AST', pct(x.ast)], ['STL', pct(x.stl)], ['BLK', pct(x.blk)], ['FG%', pct(x.fgp)], ['3P%', pct(x.tpp)], ['MIN', pct(x.mpg)]].map(([k, v]) => `<span><b>${v}</b><small>${k}</small></span>`).join('')}</div>` : '<div class="muted ch-small">Did not play.</div>';
    const card = x => {
      const from = x.from;
      const t = x.fromTeam || teamOf(teams, from);
      return `<article class="ch-card" style="--c1:${esc(((t.colors) || ['#444'])[0])}">
        <header>${face(x, (t.colors || ['#444'])[0], 'ch-card-hs')}<div><b>${esc(x.name)}</b><small>${esc(C.primaryPos(x.pos))} | ${x.ovr} OVR | ${x.label ? esc(x.label) + ' ' : ''}via ${esc(tName(t) || from || '')}</small>
          ${x.tags.length ? `<div class="ch-tags">${x.tags.map(g => `<span class="ch-tag${/MVP/.test(g) ? ' gold' : ''}">${esc(g)}</span>`).join('')}</div>` : ''}</div></header>
        ${line(x.line)}
        ${x.po ? `<div class="ch-po"><small>PLAYOFFS</small> ${x.po.pts} pts | ${x.po.reb} reb | ${x.po.ast} ast in ${x.po.g} games</div>` : ''}

      </article>`;
    };
    const fiveCards = r.five.map(card).join('');
    // a Build Any Team bench (picks 6 to 10): the same cards, then one table with everyone's season
    const myBench = (r.bench || []).filter(b => b.custom);
    const benchCards = myBench.map(b => card(Object.assign({ tags: [] }, b))).join('');
    const tRows = r.five.map(x => ({ x, role: 'start' })).concat(myBench.map(x => ({ x, role: 'bench' })), (r.bench || []).filter(b => !b.custom && b.line && b.line.g).map(x => ({ x, role: 'bench' })));
    const TCOLS = [['ovr', 'OVR'], ['g', 'G'], ['mpg', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['fgp', 'FG%'], ['tpp', '3P%']];
    const TS = { sort: 'pts', dir: -1, show: 'all' };
    const tVal = (row, k) => k === 'name' ? row.x.name : k === 'ovr' ? row.x.ovr : row.x.line ? row.x.line[k] : null;
    const tHead = k => { const on = TS.sort === k, l = k === 'name' ? 'PLAYER' : TCOLS.find(c => c[0] === k)[1];
      return `<th class="sortable${k === 'name' ? ' l sc-name' : ''}${on ? ' on' : ''}"><button type="button" class="sc-sort" data-ch-sort="${k}">${l}${on ? `<i aria-hidden="true">${TS.dir < 0 ? '&#9660;' : '&#9650;'}</i>` : ''}</button></th>`; };
    const teamTableHtml = () => {
      const list = tRows.filter(row => TS.show === 'all' || row.role === TS.show).slice().sort((a, b) => {
        const av = tVal(a, TS.sort), bv = tVal(b, TS.sort);
        if (TS.sort === 'name') return String(av).localeCompare(String(bv)) * TS.dir;
        if (av == null || bv == null) return av == null && bv == null ? 0 : av == null ? 1 : -1;
        return (av - bv) * TS.dir;
      });
      const body = list.map((row, i) => { const x = row.x, L = x.line;
        return `<tr class="${row.role === 'start' ? 'mine' : ''}"><td class="sc-rk">${i + 1}</td><td class="l sc-name"><span class="sc-pn">${esc(x.name)}</span> <small class="muted">${x.season ? esc(short(x.season)) + ' ' : ''}${esc(C.primaryPos(x.pos))}</small></td><td>${x.ovr}</td>${L ? `<td>${L.g}</td><td>${pct(L.mpg)}</td><td><b>${pct(L.pts)}</b></td><td>${pct(L.reb)}</td><td>${pct(L.ast)}</td><td>${pct(L.stl)}</td><td>${pct(L.blk)}</td><td>${pct(L.fgp)}</td><td>${pct(L.tpp)}</td>` : '<td colspan="9" class="muted">Did not play</td>'}</tr>`; }).join('');
      return `<table class="stats sc-table ch-team-t"><thead><tr><th class="sc-rk">#</th>${tHead('name')}${TCOLS.map(c => tHead(c[0])).join('')}</tr></thead><tbody>${body || '<tr><td colspan="12" class="l muted">No players here.</td></tr>'}</tbody></table>`;
    };
    const hasBench = tRows.some(row => row.role === 'bench');
    const teamTable = `${hasBench ? `<div class="sc-filters ch-tfilter"><label class="sc-f"><span>SHOW</span><select id="chTShow"><option value="all">Everyone</option><option value="start">Starters</option><option value="bench">Bench</option></select></label></div>` : ''}<div class="tscroll sc-scroll" id="chTeamT">${teamTableHtml()}</div>`;
    const series = r.series.map(s => { const t = teamOf(teams, s.opp); return `<li class="${s.won ? 'w' : 'l'}"><small>${esc(s.name.toUpperCase())}</small>${logo(t, 24)}<b>${s.won ? 'W' : 'L'} ${s.w}-${s.l}</b><span>${esc(t.name)}</span></li>`; }).join('');
    const aw = r.awards || {};
    const awardRow = (k, label) => { const a = aw[k]; if (!a) return ''; const t = teamOf(teams, a.team); return `<li class="${a.mine ? 'me' : ''}"><small>${label}</small>${logo(t, 22)}<b>${esc(a.name)}</b>${a.season ? `<span class="muted">${esc(short(a.season))}</span>` : ''}${a.line ? `<span class="muted">${a.line.pts} / ${a.line.reb} / ${a.line.ast}</span>` : ''}</li>`; };
    const stand = c => `<div class="ch-stand"><h4>${c.toUpperCase()}</h4><ol>${r.standings[c].map((x, i) => `<li class="${x.abbr === me.abbr ? 'me' : ''}${i === 7 ? ' cut' : ''}"><span class="ch-feed-n">${i + 1}</span>${logo(teamOf(teams, x.abbr), 20)}<span class="ch-stand-n">${esc(x.abbr === me.abbr ? tName(me) : x.name)}</span><b>${x.w}-${x.l}</b>${r.mode === 'year' && x.real ? `<small class="muted" title="Real record">${x.real.w}-${x.real.l}</small>` : ''}</li>`).join('')}</ol></div>`;
    const benchRows = r.bench.filter(b => b.line && b.line.g).map(b => `<tr><td class="l">${esc(b.name)}</td><td>${esc(b.pos)}</td><td>${b.ovr}</td><td>${b.line.g}</td><td>${pct(b.line.mpg)}</td><td>${pct(b.line.pts)}</td><td>${pct(b.line.reb)}</td><td>${pct(b.line.ast)}</td></tr>`).join('');
    const log = r.log.map(g => `<li class="${g.won ? 'w' : 'l'}${g.playoff ? ' po' : ''}"><a href="#/challenge/game/${idx}/${esc(g.id)}"><span class="ch-log-d">${esc(UI.dateLabel ? UI.dateLabel(g.date) : g.date)}</span><b>${g.won ? 'W' : 'L'}</b><span>${g.us}-${g.them}</span><span>${g.home ? 'vs' : 'at'} ${esc(g.opp)}</span><small class="muted">${esc(g.top)}</small></a></li>`).join('');
    app.innerHTML = `
      <section class="ch-res ${r.exit === 'champion' ? 'champ' : ''}" style="--c1:${esc(me.colors[0])};--c2:${esc(me.colors[1] || me.colors[0])}">
        <div class="ch-res-k">${r.build === 'any' ? esc(r.label) + ' | ANY TEAM' : esc(r.label) + ' SEASON MODE | ' + esc(BUILD[r.build] ? BUILD[r.build].label : '')}</div>
        <div class="ch-res-main">${logo(me, 92)}<div><div class="ch-res-t">${esc(tName(me))}</div><div class="ch-res-rec">${r.w}-${r.l}</div><div class="ch-res-seed">${esc(seedTxt)}${r.injuries ? '' : ' | injuries off'}</div></div></div>
        <div class="ch-res-banner">${r.exit === 'champion' ? '<span class="ch-trophy" aria-hidden="true"></span>' : ''}<b>${esc(EXIT[r.exit] || '')}</b><span>${esc(r.exit === 'champion' ? (r.series.length ? 'Beat the ' + r.series[r.series.length - 1].oppName + ' ' + r.series[r.series.length - 1].w + '-' + r.series[r.series.length - 1].l + ' in the Finals' : '') : r.result)}</span></div>
        ${realT ? `<div class="ch-res-real">The real ${esc(seasonLabel(r.year))} ${esc(tName(me.orig || me))} went ${realT.w}-${realT.l}.</div>` : ''}
        ${series ? `<ol class="ch-series">${series}</ol>` : ''}
      </section>
      ${r.sharedFrom ? `<div class="note">${r.sharedFrom.w === r.w && r.sharedFrom.l === r.l ? 'Shared challenge: the same season your friend simmed.' : 'Shared challenge: the original run went ' + r.sharedFrom.w + '-' + r.sharedFrom.l + '. A different browser rolled the luck a little differently.'}</div>` : ''}
      <button type="button" class="btn btn-share" id="chShare">${UI.shareIcon || ''}SEND THIS TO YOUR FRIENDS</button>
      <button type="button" class="btn sl-copy" id="chCopy">COPY LINK</button>
      <div class="row-btns center ch-acts"><button type="button" class="btn btn-gold" id="chAgain">RUN IT BACK</button><button type="button" class="btn" id="chOdds">SIM 10 MORE SEASONS</button><a class="btn" href="#/challenge">NEW CHALLENGE</a></div>
      <div id="chOddsBox">${oddsHtml(r)}</div>
      ${UI.header(myBench.length ? 'YOUR STARTERS' : 'YOUR FIVE')}${r.fit ? fitHtml(r.fit) : ''}<div class="ch-cards">${fiveCards}</div>
      ${myBench.length ? `${UI.header('YOUR BENCH')}<div class="ch-cards">${benchCards}</div>` : ''}
      ${UI.header('TEAM STATS', 'Regular season, per game')}${teamTable}
      ${r.poBest && r.poBest.length ? `${UI.header('PLAYOFF HIGHS', 'Your five in the postseason')}<ol class="ch-best">${r.poBest.map(b => `<li><a href="#/challenge/game/${idx}/${esc(b.gid)}"><b>${b.pts}</b><span><b>${esc(b.name)}</b><small>${b.reb} reb | ${b.ast} ast | vs ${esc(b.opp)}, ${esc(UI.dateLabel ? UI.dateLabel(b.date) : b.date)}</small></span><i class="ch-go-i">BOX</i></a></li>`).join('')}</ol>` : ''}
      ${r.best.length ? `${UI.header('BEST NIGHTS', 'Regular season')}<ol class="ch-best">${r.best.map(b => `<li>${b.gid ? `<a href="#/challenge/game/${idx}/${esc(b.gid)}">` : '<span class="ch-best-a">'}<b>${b.pts}</b><span><b>${esc(b.name)}</b><small>${b.reb} reb | ${b.ast} ast | ${b.playoff ? 'playoffs ' : ''}vs ${esc(b.opp)}, ${esc(UI.dateLabel ? UI.dateLabel(b.date) : b.date)}</small></span>${b.gid ? '<i class="ch-go-i">BOX</i></a>' : '</span>'}</li>`).join('')}</ol>` : ''}
      ${UI.header('AROUND THE LEAGUE')}
      <div class="ch-league">
        <ul class="ch-awards"><li class="${r.champion && r.champion.abbr === me.abbr ? 'me' : ''}"><small>CHAMPION</small>${r.champion ? logo(teamOf(teams, r.champion.abbr), 22) + '<b>' + esc(tName(r.champion)) + '</b>' : '<b>-</b>'}</li>
          ${awardRow('fmvp', 'FINALS MVP')}${awardRow('mvp', 'MVP')}${awardRow('dpoy', 'DEFENSIVE POY')}${awardRow('roy', 'ROOKIE OF THE YEAR')}${awardRow('smoy', 'SIXTH MAN')}</ul>
        <div class="ch-leaders">${[['pts', 'POINTS'], ['reb', 'REBOUNDS'], ['ast', 'ASSISTS']].map(([k, l]) => `<div><h4>${l}</h4><ol>${(r.leaders[k] || []).map(x => `<li class="${x.mine ? 'me' : ''}"><span>${esc(x.name)}${x.season ? ' <small class="muted">' + esc(short(x.season)) + '</small>' : ''}</span><b>${x.v}</b></li>`).join('')}</ol></div>`).join('')}</div>
      </div>
      ${UI.header('STANDINGS', r.mode === 'year' ? 'Gray number: the real record' : '')}<div class="ch-stands">${stand('East')}${stand('West')}</div>
      <details class="ch-logbox"><summary>GAME LOG (${r.log.length} GAMES) | TAP A GAME FOR THE BOX SCORE</summary><ol class="ch-log">${log}</ol></details>`;
    const tBox = UI.$('#chTeamT');
    if (tBox) tBox.addEventListener('click', e => {
      const b = e.target.closest('[data-ch-sort]'); if (!b) return;
      const k = b.getAttribute('data-ch-sort');
      if (TS.sort === k) TS.dir = -TS.dir; else { TS.sort = k; TS.dir = k === 'name' ? 1 : -1; }
      tBox.innerHTML = teamTableHtml();
    });
    const tShow = UI.$('#chTShow');
    if (tShow) tShow.addEventListener('change', () => { TS.show = tShow.value; tBox.innerHTML = teamTableHtml(); });
    UI.$('#chAgain').addEventListener('click', () => rerun(r));
    UI.$('#chShare').addEventListener('click', () => share(r));
    slButton(r);
    UI.$('#chOdds').addEventListener('click', () => runOdds(r));
  }

  function cfgFromResult(r) { return Object.assign({}, r.cfg, { seed: Math.floor(Math.random() * 2147483646) + 1 }); }
  function draftFromResult(r, cfg) {
    const dr = C.newDraft(r.cfg);
    (r.draft || []).forEach(x => { const y = +String(x.key).split('@')[1]; if (y && C.loaded(y)) C.extendPool(dr, y); });   // picks from a season's full roster
    // every pick goes back on the team that made it (replaying by the clock put a pick on the wrong team whenever an earlier one was missing)
    (r.draft || []).forEach((x, i) => {
      const e = dr.pool.find(q => q.key === x.key);
      if (!e || dr.taken[C.takenKey(dr, e)]) return;
      dr.taken[C.takenKey(dr, e)] = true;
      dr.picks.push({ n: x.n || i + 1, round: x.round || Math.floor(i / dr.order.length) + 1, team: x.team, key: x.key });
    });
    dr.cfg = cfg;
    return dr;
  }
  function rerun(r) {
    const cfg = cfgFromResult(r);
    const years = [...new Set((r.draft || []).map(x => +String(x.key).split('@')[1]).filter(y => y && y !== 2013))];   // the seasons the picks came from
    ensureData(cfg, document.getElementById('app'), () => {
      try {
        const dr = cfg.mode === 'alltime' ? draftFromResult(r, cfg) : null;
        RUN = { ch: buildChallenge(cfg, dr), fast: false, paused: false, ticker: [] };
        location.hash = '#/challenge/sim';
      } catch (e) { UI.toast('Could not run it back: ' + (e && e.message ? e.message : e), 'error'); }
    }, years);
  }

  // Ten more seasons with the same five: how often they win it all
  function oddsHtml(r) {
    if (!ODDS || ODDS.key !== r.when) return '';
    const o = ODDS, n = o.rows.length;
    const avgW = n ? o.rows.reduce((s, x) => s + x.w, 0) / n : 0, avgL = n ? o.rows.reduce((s, x) => s + x.l, 0) / n : 0;
    const best = n ? o.rows.slice().sort((a, b) => b.w - a.w)[0] : null, worst = n ? o.rows.slice().sort((a, b) => a.w - b.w)[0] : null;
    const titles = o.rows.filter(x => x.exit === 'champion').length;
    const counts = {};
    o.rows.forEach(x => { counts[x.exit] = (counts[x.exit] || 0) + 1; });
    return `<section class="ch-odds">${UI.header('TEN MORE SEASONS', n < o.total ? 'Simming ' + (n + 1) + ' of ' + o.total + '...' : 'Same five, new luck')}
      <div class="ch-odds-g"><span><b>${titles}</b><small>TITLES</small></span><span><b>${n ? Math.round(avgW) + '-' + Math.round(avgL) : '-'}</b><small>AVERAGE</small></span>
        <span><b>${best ? best.w + '-' + best.l : '-'}</b><small>BEST</small></span><span><b>${worst ? worst.w + '-' + worst.l : '-'}</b><small>WORST</small></span></div>
      <div class="ch-bar"><i style="width:${(n / o.total * 100).toFixed(0)}%"></i></div>
      <ul class="ch-odds-l">${['champion', 'finals', 'conf', 'semis', 'first', 'missed'].filter(k => counts[k]).map(k => `<li><b>${counts[k]}</b> ${esc(EXIT[k].toLowerCase())}</li>`).join('')}</ul></section>`;
  }
  function runOdds(r) {
    if (ODDS && ODDS.key === r.when && ODDS.rows.length < ODDS.total) return;
    ODDS = { key: r.when, total: 10, rows: [], ch: null, r };
    const btn = UI.$('#chOdds');
    if (btn) { btn.disabled = true; btn.textContent = 'SIMMING 1 OF 10...'; }
    const bx = UI.$('#chOddsBox'); if (bx) { bx.innerHTML = oddsHtml(r); bx.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    loadFor(r.cfg).then(oddsTick).catch(e => { ODDS = null; if (btn) btn.disabled = false; UI.toast(e && e.message ? e.message : String(e), 'error'); });
  }
  function oddsTick() {
    const o = ODDS;
    if (!o || !/^#\/challenge\/result/.test(location.hash)) { if (o) o.ch = null; ODDS = o && o.rows.length === o.total ? o : null; return; }
    try {
      if (!o.ch) { const cfg = cfgFromResult(o.r); o.ch = buildChallenge(cfg, cfg.mode === 'alltime' ? draftFromResult(o.r, cfg) : null); }
      if (C.step(o.ch, 25)) {
        const s = o.ch.season, st = s.standings[o.ch.user];
        const sum = C.summary(o.ch);
        o.rows.push({ w: st.w, l: st.l, exit: sum.exit });
        o.ch = null;
      }
    } catch (e) { console.warn('[challenge] odds failed', e); ODDS = null; return; }
    const box = UI.$('#chOddsBox');
    if (box) box.innerHTML = oddsHtml(o.r);
    const ob = UI.$('#chOdds');
    if (o.rows.length < o.total) { if (ob) ob.textContent = 'SIMMING ' + (o.rows.length + 1) + ' OF ' + o.total + '...'; setTimeout(oddsTick, 0); }
    else if (ob) { ob.disabled = false; ob.textContent = 'SIM 10 MORE AGAIN'; }
  }

  function share(r) {
    loadFor(r.cfg).then(() => shareNow(r)).catch(() => shareNow(r, true));
  }
  function shareNow(r, plain) {
    const last = n => String(n || '').split(' ').filter(w => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w)).pop();
    const ns = r.five.map(x => last(x.name)), names = ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1];
    // the details that make it a story: playoff record, the five's top scorer, the biggest night
    const po = (r.series || []).reduce((t, x) => [t[0] + (x.w || 0), t[1] + (x.l || 0)], [0, 0]);
    const top = r.five.filter(x => x.line).sort((x, y) => y.line.pts - x.line.pts)[0];
    const big = (r.best || [])[0];
    const oppNick = a => { const all = [].concat((r.standings && r.standings.East) || [], (r.standings && r.standings.West) || []); const t = all.find(x => x.abbr === a); return t ? String(t.name).split(' ').pop() : a; };
    const lastSeries = (r.series || [])[r.series ? r.series.length - 1 : 0];
    const extra = [top ? `${last(top.name)} put up ${top.line.pts.toFixed(1)} a night` : '', big && big.pts >= 45 ? `${last(big.name)} dropped ${big.pts} on the ${oppNick(big.opp)}` : ''].filter(Boolean).join(', ');
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const real = r.mode === 'year' && r.team && r.team.real && r.team.real.w != null ? r.team.real : null;
    const vsReal = real ? (r.w > real.w ? ` The real ${r.team.name || 'team'} only won ${real.w}.` : r.w < real.w ? ` The real ${r.team.name || 'team'} won ${real.w}, so... yeah.` : '') : '';
    const close = r.exit === 'champion' ? pick(['Your five vs mine?', 'Beat that.', 'Your move.', 'Think you can top it?'])
      : r.exit === 'missed' ? pick(["Your five can't do worse. Prove it:", 'Go ahead, laugh. Then try it:', 'Bet yours is worse:'])
      : pick(['Run it back with your five:', "Bet you can't do better:", 'Your turn:', 'Think you can get further?']);
    let text;
    if (r.exit === 'champion') text = `${pick(['🏆 Built a title team out of', '🏆 Won it all with a five from', '🏆 Ring secured. Drafted out of'])} ${r.label}: ${names}. ${r.w}-${r.l}, then ${po[0]}-${po[1]} in the playoffs.${extra ? ' ' + extra + '.' : ''}${vsReal} ${close}`;
    else if (r.exit === 'missed') text = `Drafted ${names} out of ${r.label} and somehow went ${r.w}-${r.l} and missed the playoffs. 😬${extra ? ' At least ' + extra + '.' : ''}${vsReal} ${close}`;
    else text = `Drafted ${names} out of ${r.label}. ${r.w}-${r.l}, then ${lastSeries && lastSeries.oppName ? 'the ' + lastSeries.oppName + ' sent us home in the ' + String(lastSeries.name || 'playoffs').toLowerCase() + ' (' + lastSeries.w + '-' + lastSeries.l + ')' : String(r.result || '').toLowerCase()}.${extra ? ' ' + extra + '.' : ''}${vsReal} ${close}`;
    let url = location.origin + location.pathname + '#/challenge';
    if (!plain) { try { url += '/s/' + shareCode(r); } catch (e) { /* plain link */ } }
    const me = r.team && typeof r.team === 'object' ? r.team : {};
    const spec = { kicker: (r.label || '') + (r.build === 'any' ? ' | ANY TEAM' : ' | SEASON MODE'), title: tName(me) || 'MY FIVE', big: r.w + '-' + r.l, gold: r.exit === 'champion',
      banner: r.exit === 'champion' ? 'NBA CHAMPIONS' : String(r.result || '').toUpperCase(), colors: me.colors, logo: me.logo,
      lines: r.five.map(x => [C.primaryPos(x.pos), x.name + (x.line ? '   ' + x.line.pts.toFixed(1) + ' PTS' : '')]) };
    if (UI.shareResult) { UI.shareResult(spec, text, url, 'draft-challenge'); return; }
    UI.copy(text + '\n' + url, 'Copied. Paste it anywhere.');
  }
})();
