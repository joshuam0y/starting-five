// Tournament (#/challenge/tournament): 4 or 8 friends on ONE device (hot seat). Everyone drafts five with
// the wheel (pass the phone between players), then a single-elimination bracket of best-of-1 or best-of-3
// series, simmed with CHALLENGE.playVersus (all five play 48 minutes). Every game can be watched on the
// court, with box scores, and the last one standing gets the champion screen. The tournament in progress
// is kept in localStorage ('a13-tournament'), so a reload picks up where it was.
// Logic lives in js/challenge.js; the wheel and the lineup card come from js/ui-challenge.js.
(function () {
  'use strict';
  const P = UI.pages, esc = UI.esc, C = window.CHALLENGE;
  if (!C || typeof P.challenge !== 'function') return;
  const KEY = 'a13-tournament';
  const ls = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del() { try { localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  };
  const ALL_YEARS = C.SEASONS.map(s => s.year);
  const ERAS = [[2013, 'MODERN'], [2003, '2000S'], [1993, '1990S'], [1985, '1980S'], [1975, '1970S'], [1965, '1960S'], [1955, '1950S']];   // the rules a mixed-seasons game plays by: pace, the three-point line (none before 1979-80), shooting
  const FRESH = () => ({ v: 1, page: 'setup', n: 4, humans: 0, ai: [], cpu: false, names: [], skip: [], opts: { timer: 24, cap: 0, bestOf: 7, seeding: 'random', ratings: true, board: 0, dupes: 0, bench: 0, auction: 0, bans: 0 },
    cfg: null, auc: null, teams: [], picks: [], who: 0, hand: false, spin: null, spun: [], respins: [], seeds: [], rounds: [], cur: null, champ: -1 });
  let TN = Object.assign(FRESH(), ls.get() || {});
  if (TN.page === 'setup') TN.skip = [];   // a new tournament starts with every season on, not the last one's picks
  TN.opts = Object.assign({ timer: 24, cap: 0, bestOf: 7, seeding: 'random', ratings: true }, TN.opts || {});
  if (!TN.bo7 && TN.page === 'setup') { TN.opts.bestOf = 7; TN.bo7 = 1; }   // best of 7 is the default now (once for old saves)
  const HOOK = { pages: {} };   // filled in by the online tournament (js/ui-tournament-online.js)
  const save = () => { if (HOOK.on) { if (HOOK.save) HOOK.save(TN); } else ls.set(TN); };
  const ctl = () => !HOOK.on || !!HOOK.host;   // online, only the host runs the bracket
  // online, moving on (sim a round, sim a series, watch, skip) takes every human still connected: the host's tap asks, the others agree
  const gate = (key, label, fn) => {
    if (!HOOK.on || !HOOK.host || !HOOK.humansLive || HOOK.humansLive() < 2) { fn(); return; }
    if (TN.adv && TN.adv.key === key && TN.adv.go) { TN.adv = null; save(); fn(); return; }
    TN.adv = { key, label, by: [HOOK.mySeat()], go: false }; save(); render();
  };
  const advBar = () => {
    if (!HOOK.on || !TN.adv || TN.adv.go) return '';
    const by = TN.adv.by || [];
    const need = Math.floor(HOOK.humansLive() / 2) + 1;   // a majority moves it on
    if (HOOK.host) return `<p class="muted tn-adv">WAITING FOR A MAJORITY: ${esc(TN.adv.label)} (${by.length} OF ${need} NEEDED)</p>`;
    return by.indexOf(HOOK.mySeat()) >= 0 ? '<p class="muted tn-adv">YOU AGREED. WAITING FOR A MAJORITY...</p>' : `<button type="button" class="btn btn-gold btn-big" id="tnAgree">AGREE: ${esc(TN.adv.label)}</button>`;
  };
  const advBind = app => {
    const ag = UI.$('#tnAgree', app); if (ag) ag.addEventListener('click', () => { ag.disabled = true; HOOK.agree(TN.adv.key); });
    if (HOOK.on && HOOK.host && TN.adv && TN.adv.go) { const b = app.querySelector('[data-adv="' + TN.adv.key + '"]'); if (b) setTimeout(() => b.click(), 60); else { TN.adv = null; save(); } }   // everyone agreed: the host's own button runs it
  };
  let APP = null;

  // ---------- small helpers ----------
  const decOf = y => (y - 1) - (y - 1) % 10;
  const lbl = y => (y ? (y - 1) + '-' + String(y).slice(2) : 'EVERY SEASON');
  const short = y => "'" + String(y - 1).slice(2) + "-'" + String(y).slice(2);
  const chosen = () => ALL_YEARS.filter(y => TN.skip.indexOf(y) < 0);
  const inPlay = (cfg, y) => !cfg.seasons || cfg.seasons.indexOf(+y) >= 0;
  const lblC = cfg => {
    if (cfg.year || !cfg.seasons) return lbl(cfg.year);
    const s = cfg.seasons.slice().sort((a, b) => a - b), run = s.every((y, i) => !i || y === s[i - 1] + 1);
    return run ? lbl(s[0]) + ' TO ' + lbl(s[s.length - 1]) : s.length + ' SEASONS';
  };
  const logo = (t, n) => UI.logoFor(t || { abbr: '?' }, n);
  const tOf = (teams, a) => teams.find(t => t.abbr === a) || { abbr: a, city: a, name: '', colors: ['#333', '#777'] };
  const tName = t => ((t.city || '') + ' ' + (t.name || '')).trim();
  const nm = i => (i >= 0 && TN.names[i]) || (i >= 0 ? 'PLAYER ' + (i + 1) : 'TBD');
  // AI slots: old saved tournaments have no ai flags, so everyone there is human
  const isAI = i => i >= 0 && !!(TN.ai && TN.ai[i]);
  const hum = () => (TN.humans > 0 ? Math.min(TN.humans, TN.n) : TN.n);
  const humDone = () => (TN.ai && TN.ai.length ? TN.ai.filter(a => !a).length : TN.n);
  const aiTag = i => (isAI(i) ? ' <i class="tn-ai">AI</i>' : '');
  const CPU_NAMES = ['CPU LeBron', 'CPU Jordan', 'CPU Kobe', 'CPU Curry', 'CPU Magic', 'CPU Bird', 'CPU Shaq', 'CPU Kareem', 'CPU Wilt', 'CPU Russell', 'CPU Duncan', 'CPU Dirk', 'CPU Durant', 'CPU Jokic', 'CPU Giannis', 'CPU Luka', 'CPU Wemby', 'CPU Hakeem', 'CPU Iverson', 'CPU Kawhi'];
  const grpOf = p => { const x = String(p.pos || 'SF').toUpperCase().split(/[-\/ ,]/)[0]; return x === 'PG' || x === 'SG' || x === 'G' ? 'G' : x === 'C' || x === 'PF' || x === 'F' ? 'B' : 'W'; };
  // best fit with a little randomness: rating, a nudge for a missing position group, a penalty for a crowded one, price weighed under a cap
  function aiChoose(cap, five, ros, rnd) {
    const cnt = { G: 0, W: 0, B: 0 }; five.forEach(q => { cnt[grpOf(q)]++; });
    let best = null, bs = -1e9;
    ros.forEach(p => {
      if (cap && !C.capFits(cap, five, p)) return;
      const g = grpOf(p);
      let sc = (+p.ovr || 0) + (rnd || Math.random)() * 4;
      if (cnt[g] >= 2) sc -= 6 * (cnt[g] - 1);
      if (five.length >= 2 && cnt[g] === 0) sc += 3;
      if ((p.age || 27) >= 35) sc -= 2;
      if (cap && C.capState) sc -= 0.1 * (C.capState(cap, five.concat([p])).spent - C.capState(cap, five).spent);
      if (sc > bs) { bs = sc; best = p; }
    });
    return best;
  }
  const f1 = v => (v == null ? '-' : (+v).toFixed(1));
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // take-turns drafts: the phone goes round in snake order, one pick each (1 2 3 4, then 4 3 2 1, ...)
  const turnsOn = () => TN.opts.order !== 'all' && humDone() > 1;
  function nextSeat() {
    const H = humDone(), c = Array.from({ length: H }, () => 0);
    for (let j = 0; j < H * per(); j++) {
      const r = Math.floor(j / H), i = j % H, sd = r % 2 === 0 ? i : H - 1 - i;
      if (TN.picks[sd].length > c[sd]) { c[sd]++; continue; }
      return sd;
    }
    return -1;
  }
  // picks each: five, plus the bench when it is on (8-man)
  const per = () => 5 + (TN.cfg && +TN.cfg.bench > 0 ? +TN.cfg.bench : 0);
  const rounds = () => (TN.n === 8 ? 3 : 2);
  const roundName = r => { const left = rounds() - r; return left === 1 ? 'FINAL' : left === 2 ? 'SEMIFINALS' : 'QUARTERFINALS'; };
  const baseYear = cfg => (cfg && cfg.year) || 2013;
  const teamsOf = () => (C.seasonData(baseYear(TN.cfg)) || { teams: [] }).teams;
  const teamOf = i => tOf(teamsOf(), TN.teams[i]);

  // loads what a page needs (the season, or the all-time pool plus every season a pick came from), then fn()
  function ensure(app, cfg, fn) {
    const years = [];
    if (!cfg || !cfg.year) {
      years.push('pool', 2013);
      (TN.picks || []).forEach(l => l.forEach(k => { const y = +String(k).split('@')[1]; if (y && y !== 2013 && years.indexOf(y) < 0) years.push(y); }));
    } else years.push(cfg.year);
    const todo = years.filter(y => !C.loaded(y));
    if (!todo.length) { fn(); return; }
    app.innerHTML = `<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE ROSTERS...</div></section>`;
    Promise.all(todo.map(y => C.load(y))).then(fn).catch(e => { app.innerHTML = UI.empty('ROSTERS DID NOT LOAD', esc(e.message || e), '<div class="row-btns"><a class="btn" href="#/home">BACK</a></div>'); });
  }

  // the draft board: one season's league, or the all-time pool (keys id@season, nobody twice)
  function board(cfg) {
    C.setCapSlots(5 + (+cfg.bench || 0));
    const era = !cfg.year, d = C.seasonData(era ? 2013 : cfg.year), teams = d.teams, byId = {};
    const players = era ? C.allTimePool().filter(e => inPlay(cfg, e.season)).map(e => Object.assign({}, e, { id: e.key, team: e.from })) : d.players.slice();
    players.forEach(p => { byId[p.id] = p; });
    if (era) ALL_YEARS.forEach(y => {
      if (!inPlay(cfg, y) || y !== 2013 && !C.loaded(y)) return;
      const sd = C.seasonData(y);
      if (sd) sd.players.forEach(q => { const k = q.id + '@' + y; if (byId[k]) return; const e = Object.assign({}, q, { id: k, key: k, base: q.id, from: q.team, season: y, full: 1 }); byId[k] = e; players.push(e); });
    });
    if (!era) d.free.forEach(p => { byId[p.id] = p; });
    const base = p => (era ? (cfg.dupes ? p.id : p.base) : p.id);   // duplicates on: another season of the same player is a different pick
    const extra = !era ? d.free.slice() : [];
    // the auction pool (as in Head to Head): over more than three seasons only the hand-picked players, one best season each
    const auctionPool = () => {
      const many = era && new Set(players.filter(p => !p.full).map(p => p.season)).size > 3, best = {};
      players.concat(extra).forEach(p => { if (many && p.full) return; const k = base(p); if (!best[k] || p.ovr > best[k].ovr) best[k] = p; });
      return Object.keys(best).map(k => best[k]);
    };
    return { era, teams, byId, players, extra, base, auctionPool, cap: +cfg.cap || 0,
      takenSet: ids => new Set(ids.concat(cfg.bans || []).map(id => (byId[id] ? base(byId[id]) : id))),   // banned players are gone for everyone
      teamFor: (abbr, year) => (era && C.eraTeam(year, abbr)) || tOf(teams, abbr),
      groupKey: p => (era ? p.season : cfg.year) + ':' + p.team };
  }
  const flat = () => [].concat.apply([], TN.picks);
  const rosterOf = (B, key, taken) => { const tk = B.takenSet(taken); return B.players.filter(p => B.groupKey(p) === key && !tk.has(B.base(p))); };
  function spinFor(cfg, B, taken, avoid) {
    const tk = B.takenSet(taken), groups = {};
    const PT = window.CHALLENGE_POOL && window.CHALLENGE_POOL.teams;
    if (B.era && PT) (cfg.seasons || Object.keys(PT).map(Number)).forEach(y => (PT[y] || PT[y - 1] || []).forEach(t => { groups[y + ':' + t.abbr] = { abbr: t.abbr, year: +y, key: y + ':' + t.abbr }; }));
    else B.players.forEach(p => { if (tk.has(B.base(p))) return; const k = B.groupKey(p); if (!groups[k]) groups[k] = { abbr: p.team, year: B.era ? p.season : cfg.year, key: k }; });
    const keys = Object.keys(groups);
    let pool = keys.filter(k => TN.spun.indexOf(k) < 0 && k !== avoid);
    if (B.era) { const got = {}; TN.spun.forEach(k => { got[C.franchise(String(k).split(':')[1])] = 1; }); const fresh = pool.filter(k => !got[C.franchise(k.split(':')[1])]); if (fresh.length) pool = fresh; }   // never two years of one franchise while others are left
    if (!pool.length) pool = keys.filter(k => k !== avoid);
    if (!pool.length) pool = keys;
    const g = groups[pool[Math.floor(Math.random() * pool.length)]];
    return g ? { abbr: g.abbr, year: g.year, key: g.key, who: TN.who, pick: TN.picks[TN.who].length, n: Date.now() + '-' + Math.floor(Math.random() * 1e6) } : null;
  }
  const ovrTag = p => `<b class="ch-ovr ${UI.ovrClass(p.ovr)}">${esc(p.ovr)}</b>`;
  const AUC = () => TN.auc;
  const paidSm = id => { const a = AUC(), s = a && a.log ? a.log.filter(x => x.id === id)[0] : null; return s ? ` <em class="ch-paid sm">${s.price ? '$' + s.price : 'FREE'}</em>` : ''; };
  // what the auction paid for each player, next to his name on every roster after the auction
  function playerRow(p, B, btn) {
    const t = B.teamFor(p.team, p.season);
    const sale = AUC() && AUC().log ? AUC().log.filter(x => x.id === p.id)[0] : null;
    const paid = sale ? `<em class="ch-paid" title="What the auction paid for him">${sale.price ? '$' + sale.price : 'FREE'}</em>` : '';
    return `<li class="ch-pl">${UI.faceImg(p, (t.colors || ['#444'])[0])}<span class="ch-pl-b"><b>${esc(p.name)}</b><small>${logo(t, 18)} ${esc(C.posLabel(p))}${UI.heightStr && UI.heightStr(p) ? ' | ' + UI.heightStr(p) : ''}${B.era && p.season ? ' | ' + short(p.season) : p.age ? ' | ' + p.age : ''}</small>${UI.gradesHtml ? UI.gradesHtml(p) : ''}</span>${B.cap ? UI.challengeCap.priceTag(p) : ''}${paid}${ovrTag(p)}${btn}</li>`;
  }

  // ---------- bracket logic (pure, no DOM) ----------
  // seeds: player indexes best to worst. 4 players: 1v4, 2v3. 8 players: 1v8, 4v5, 2v7, 3v6.
  function buildBracket(seeds, bestOf) {
    const n = seeds.length, order = n === 8 ? [[0, 7], [3, 4], [1, 6], [2, 5]] : [[0, 3], [1, 2]];
    const mk = (a, b) => ({ a, b, seed: Math.floor(Math.random() * 2147483646) + 1, shown: 0, done: false, winner: -1, wins: [0, 0], bestOf });
    const out = [order.map(([x, y]) => mk(seeds[x], seeds[y]))];
    for (let size = order.length / 2; size >= 1; size /= 2) out.push(Array.from({ length: size }, () => mk(-1, -1)));
    return out;
  }
  // puts a finished match's winner into the next round
  function advance(r, i, winner) {
    if (r + 1 >= TN.rounds.length) { TN.champ = winner; return; }
    const nx = TN.rounds[r + 1][i >> 1];
    if (i % 2 === 0) nx.a = winner; else nx.b = winner;
  }
  const ready = m => m.a >= 0 && m.b >= 0;
  function curRound() { for (let r = 0; r < TN.rounds.length; r++) if (TN.rounds[r].some(m => !m.done)) return r; return TN.rounds.length - 1; }
  const matchCfg = m => ({ mode: 'versus', year: TN.cfg.year, seasons: TN.cfg.seasons, era: TN.cfg.era || 2013, bestOf: m.bestOf, blind: false, cap: TN.cfg.cap, bench: TN.cfg.bench || 0, noBench: !!TN.cfg.noBench, timer: 0, injuries: false, seed: m.seed,
    sides: [m.a, m.b].map(i => ({ team: TN.teams[i], name: nm(i), picks: TN.picks[i] })) });
  const RUNS = {};   // match key -> the series with its play-by-play (deterministic from the seed)
  function run(m) {
    const k = [m.seed, m.a, m.b, m.bestOf].join(':');
    if (!RUNS[k]) RUNS[k] = C.playVersus(matchCfg(m), { pbp: true });
    return RUNS[k];
  }
  // a series that has been fully shown: record the winner and move him on
  function finish(r, i) {
    const m = TN.rounds[r][i];
    if (m.done) return;
    const res = run(m);
    m.shown = res.games.length; m.done = true;
    m.wins = [res.wins[TN.teams[m.a]], res.wins[TN.teams[m.b]]];
    m.winner = res.winner === TN.teams[m.a] ? m.a : m.b;
    advance(r, i, m.winner);
    if (TN.champ >= 0 && r === TN.rounds.length - 1) TN.champ = m.winner;
  }
  function simMatch(r, i) { const m = TN.rounds[r][i]; if (m.done || !ready(m)) return; m.shown = run(m).games.length; finish(r, i); }
  window.TOURNAMENT = { buildBracket, advance, seedOrder: n => (n === 8 ? [[0, 7], [3, 4], [1, 6], [2, 5]] : [[0, 3], [1, 2]]) };

  // ---------- routing ----------
  // a new screen starts at the top; a redraw of the same screen (a pick, a bid, the other phones) keeps your place,
  // and the draft and the match come back to the live part (the wheel, the bid, the court) instead of the top
  let RPAGE = '';
  const live = (app, sels) => { if (UI.toLive) UI.toLive(app, sels || (TN.page === 'match' ? UI.LIVE_SERIES : UI.LIVE_DRAFT)); };
  function render() {
    if (APP) APP.classList.toggle('tn-noR', TN.opts && TN.opts.ratings === false);
    if (!APP) return;
    const app = APP;
    stopTick(); dropCourt();
    const fresh = RPAGE !== TN.page; RPAGE = TN.page;
    if (fresh) window.scrollTo(0, 0);
    if (HOOK.on && HOOK.pages[TN.page]) { HOOK.pages[TN.page](app); return; }
    if (TN.page === 'draft' && TN.cfg) draft(app);
    else if (TN.page === 'bracket' && TN.rounds.length) bracketPage(app);
    else if (TN.page === 'match' && TN.cur) matchPage(app);
    else if (TN.page === 'champ' && TN.champ >= 0) champPage(app);
    else { TN.page = 'setup'; setup(app); }
  }
  function go(page) { TN.page = page; if (page !== 'match') TN.watch = null; save(); render(); }

  // ---------- setup ----------
  const TDET = { s2: false, s3: false };   // the season and rules steps start folded and stay as you left them
  function setup(app) {
    const o = TN.opts, n = TN.n;
    const names = Array.from({ length: n }, (_, i) => TN.names[i] || '');
    const decs = [...new Set(ALL_YEARS.map(decOf))];
    const chips = (list, cur, attr) => list.map(([v, l]) => `<button type="button" class="ch-chip${cur === v ? ' on' : ''}" data-${attr}="${v}">${l}</button>`).join('');
    const ch = chosen();
    app.innerHTML = `
      <section class="ch-hero"><div class="ch-hero-k">TOURNAMENT</div><h1 class="ch-hero-t">LAST FIVE STANDING.</h1>
        <p class="ch-hero-p">Four or eight teams, one phone. Humans draft five (or eight) with the wheel or an open board, passing the phone along, and AI teams can fill any empty seats. Then a bracket: winner moves on, all five play 48 minutes, and every game can be watched on the court.</p></section>
      <div class="ch-setup tn-setup">
        <div class="ch-step"><div class="ch-step-k">1 | PLAYERS</div>
          <div class="ch-chips">${chips([[4, '4 TEAMS'], [8, '8 TEAMS']], n, 'n')}</div>
          <div class="ts-start-k tn-hk">HUMAN PLAYERS</div>
          <div class="ch-chips">${chips(Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]), hum(), 'hum')}</div>
          <small class="muted">${hum() < n ? (n - hum()) + ' AI team' + (n - hum() > 1 ? 's' : '') + ' fill the rest of the bracket and draft on their own.' : 'Everyone is human. Pick fewer to add AI teams.'}</small>
          <div class="tn-names">${names.slice(0, hum()).map((v, i) => `<label class="field"><span>PLAYER ${i + 1}</span><input data-name="${i}" name="p${i}-${Date.now()}" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="20" placeholder="Player ${i + 1}" value="${esc(v)}" autocomplete="off"></label>`).join('')}</div>
          <div class="ch-go"><button type="button" class="btn btn-small" id="tnResetNames">RESET NAMES</button></div></div>
        <details class="ch-step vs-det tn-det" data-tdet="s2"${TDET.s2 ? ' open' : ''}><summary class="ch-step-k">2 | THE SEASON <em>${esc(!ch.length ? 'NONE PICKED' : ch.length === C.SEASONS.length ? 'EVERY SEASON' : ch.length === 1 ? lbl(ch[0]) : ch.length + ' SEASONS')}</em></summary>
          <div class="row-btns vs-seas-all"><button type="button" class="btn btn-small${!TN.skip.length ? ' on' : ''}" data-seas="all">ALL</button><button type="button" class="btn btn-small" data-seas="none">CLEAR</button>
            ${decs.map(d => `<button type="button" class="btn btn-small${ALL_YEARS.filter(y => decOf(y) === d).every(y => TN.skip.indexOf(y) < 0) ? ' on' : ''}" data-dec="${d}">${d}S</button>`).join('')}</div>
          <div class="vs-seas">${C.SEASONS.map(s => `<button type="button" class="ch-chip${TN.skip.indexOf(s.year) < 0 ? ' on' : ''}" data-yr="${s.year}">${esc(s.label)}</button>`).join('')}</div>
          <small class="muted">${!ch.length ? 'Pick at least one season.' : ch.length === 1 ? 'One season: the whole ' + esc(lbl(ch[0])) + ' league.' : 'Every spin lands on a team and a season from the ones on.'}</small></details>
        <details class="ch-step vs-det tn-det" data-tdet="s3"${TDET.s3 ? ' open' : ''}><summary class="ch-step-k">3 | THE RULES <em>${esc(['BEST OF ' + o.bestOf, o.auction ? 'AUCTION' : o.board ? 'OPEN BOARD' : 'WHEEL', o.bench ? '8-MAN' : 'JUST THE FIVE'].concat(o.cap && !o.auction ? ['$' + o.cap + 'M CAP'] : []).join(' | '))}</em></summary>
          <div class="tn-rules">
            <div><span class="ts-start-k">EACH ROUND</span><div class="ch-chips">${chips([[1, 'BEST OF 1'], [3, 'BEST OF 3'], [5, 'BEST OF 5'], [7, 'BEST OF 7']], o.bestOf, 'bo')}</div></div>
            ${hum() > 1 ? `<div><span class="ts-start-k">DRAFT ORDER</span><div class="ch-chips">${chips([['turns', 'TAKE TURNS'], ['all', 'ALL FIVE AT ONCE']], o.order || 'turns', 'order')}</div></div>` : ''}
            ${chosen().length === 1 ? '' : `<div><span class="ts-start-k">GAME RULES</span><div class="ch-chips">${ERAS.map(([v, l]) => `<button type="button" class="ch-chip${(o.era || 2013) === v ? ' on' : ''}" data-era="${v}">${l}</button>`).join('')}</div></div>`}
            <div><span class="ts-start-k">SEEDING</span><div class="ch-chips">${chips([['random', 'RANDOM'], ['rating', 'BY TEAM RATING']], o.seeding, 'seed')}</div></div>
            <div><span class="ts-start-k">SHOT CLOCK</span><div class="ch-chips">${chips([[24, '24 SEC'], [0, 'OFF']], o.timer ? 24 : 0, 'timer')}</div></div>
            <div><span class="ts-start-k">RATINGS</span><div class="ch-chips">${[[true, 'ON'], [false, 'OFF']].map(([v, l]) => `<button type="button" class="ch-chip${(o.ratings !== false) === v ? ' on' : ''}" data-rate="${v}">${l}</button>`).join('')}</div></div>
            ${chosen().length === 1 ? '' : `<div><span class="ts-start-k">SAME PLAYER TWICE</span><div class="ch-chips"><button type="button" class="ch-chip${!o.dupes ? ' on' : ''}" data-dupes="0">NO DUPLICATES</button><button type="button" class="ch-chip${o.dupes ? ' on' : ''}" data-dupes="1">DUPLICATES ON</button></div>
              <small class="muted">${o.dupes ? 'The same player can be drafted from different seasons. Only that exact season is gone once taken.' : 'A player is gone for good once taken, whatever the season.'}</small></div>`}
            <div><span class="ts-start-k">DRAFT STYLE</span><div class="ch-chips"><button type="button" class="ch-chip${!o.board && !o.auction ? ' on' : ''}" data-board="0">THE WHEEL</button><button type="button" class="ch-chip${o.board && !o.auction ? ' on' : ''}" data-board="1">OPEN BOARD</button><button type="button" class="ch-chip${o.auction ? ' on' : ''}" data-board="2">AUCTION</button></div>
              <small class="muted">${o.auction ? 'A hidden pool of players goes up one at a time and every team bids, round the table. Raise or drop out; the last team in gets him. Bidding is public, so everyone watches the same screen.' : o.board ? 'No wheel: take turns picking anyone left on the board. Every season you picked loads in, so anyone who ever played can go.' : 'Every pick comes from the team the wheel lands on.'}</small></div>
            ${o.auction ? `<div><span class="ts-start-k">MONEY EACH</span><div class="ch-chips">${[10, 15, 20, 30].map(v => `<button type="button" class="ch-chip${(o.aBudget || 20) === v ? ' on' : ''}" data-habud="${v}">$${v}</button>`).join('')}</div></div>
            <div><span class="ts-start-k">WHO IS IN THE POOL</span><div class="ch-chips">${[['stars', 'STARS ONLY'], ['mixed', 'STARS + ROLE PLAYERS'], ['any', 'EVERYONE']].map(([v, l]) => `<button type="button" class="ch-chip${(o.aQ || 'mixed') === v ? ' on' : ''}" data-haq="${v}">${l}</button>`).join('')}</div></div>
            <div><span class="ts-start-k">THE POOL</span><div class="ch-chips">${[[0, 'HIDDEN'], [1, 'VISIBLE']].map(([v, l]) => `<button type="button" class="ch-chip${(o.aShow ? 1 : 0) === v ? ' on' : ''}" data-hashow="${v}">${l}</button>`).join('')}</div></div>` : ''}
            <div><span class="ts-start-k">BENCH</span><div class="ch-chips"><button type="button" class="ch-chip${!o.bench ? ' on' : ''}" data-bench="0">JUST THE FIVE</button><button type="button" class="ch-chip${o.bench ? ' on' : ''}" data-bench="3">8-MAN: +3 BENCH</button></div>
              <small class="muted">${o.bench ? 'Everyone drafts eight. The first five start, the last three come off the bench.' + (o.cap ? ' The cap grows to $' + C.capFor(o.cap, o.bench) + 'M to cover all eight.' : '') : 'Five players each, all 48 minutes.'}</small></div>
            ${o.auction ? '' : `<div><span class="ts-start-k">BANS</span><div class="ch-chips">${[[0, 'NONE'], [1, '1 EACH'], [2, '2 EACH']].map(([v, l]) => `<button type="button" class="ch-chip${(o.bans || 0) === v ? ' on' : ''}" data-tbans="${v}">${l}</button>`).join('')}</div>
              <small class="muted">${o.bans ? 'Before the draft, each player bans ' + o.bans + ' player' + (o.bans > 1 ? 's' : '') + ' in turn. Banned players are off the wheel and the board.' : 'Nobody is banned.'}</small></div>`}
            ${o.bench ? `<div><span class="ts-start-k">IN THE GAMES</span><div class="ch-chips"><button type="button" class="ch-chip${!o.noBench ? ' on' : ''}" data-nb="0">BENCH PLAYS</button><button type="button" class="ch-chip${o.noBench ? ' on' : ''}" data-nb="1">STARTERS ONLY</button></div>
              <small class="muted">${o.noBench ? 'All eight are drafted, but only the five starters play, all 48 minutes.' : 'The bench subs in during the games.'}</small></div>` : ''}
            ${o.auction ? '' : `<div><span class="ts-start-k">SALARY CAP</span><div class="ch-chips">${UI.challengeCap.CAPS.map(v => `<button type="button" class="ch-chip${(o.cap || 0) === v ? ' on' : ''}" data-cap="${v}">${v ? '$' + v + 'M' : 'OFF'}</button>`).join('')}</div></div>`}
          </div></details>
        <div class="ch-go"><button type="button" class="btn btn-gold btn-big" id="tnStart">START THE DRAFT</button><a class="btn" href="#/challenge/tournament/online">PLAY ONLINE</a><a class="btn" href="#/home">HOME</a></div>
      </div>`;
    UI.centerChips(app);
    app.querySelectorAll('[data-tdet]').forEach(d => d.addEventListener('toggle', () => { TDET[d.dataset.tdet] = d.open; }));
    const readNames = () => { app.querySelectorAll('[data-name]').forEach(inp => { TN.names[+inp.dataset.name] = inp.value.trim().slice(0, 20); }); };
    const redraw = () => { readNames(); save(); setup(app); };
    app.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { const was = hum() === TN.n; TN.n = +b.dataset.n; TN.humans = was ? TN.n : Math.min(hum(), TN.n); redraw(); }));
    app.querySelectorAll('[data-hum]').forEach(b => b.addEventListener('click', () => { TN.humans = +b.dataset.hum; redraw(); }));
    app.querySelectorAll('[data-name]').forEach(inp => inp.addEventListener('change', () => { readNames(); save(); }));
    const rnm = app.querySelector('#tnResetNames'); if (rnm) rnm.addEventListener('click', () => { TN.names = TN.names.map(() => ''); save(); app.querySelectorAll('[data-name]').forEach(i => { i.value = ''; }); });
    app.querySelectorAll('[data-yr]').forEach(b => b.addEventListener('click', () => { const y = +b.dataset.yr, i = TN.skip.indexOf(y); if (!TN.skip.length) TN.skip = ALL_YEARS.filter(x => x !== y); else if (i >= 0) TN.skip.splice(i, 1); else TN.skip.push(y); redraw(); }));
    app.querySelectorAll('[data-dec]').forEach(b => b.addEventListener('click', () => {
      const ys = ALL_YEARS.filter(y => decOf(y) === +b.dataset.dec), allOn = ys.every(y => TN.skip.indexOf(y) < 0);
      TN.skip = !TN.skip.length ? ALL_YEARS.filter(y => ys.indexOf(y) < 0) : allOn ? [...new Set(TN.skip.concat(ys))] : TN.skip.filter(y => ys.indexOf(y) < 0); redraw();
    }));
    app.querySelectorAll('[data-seas]').forEach(b => b.addEventListener('click', () => { TN.skip = b.dataset.seas === 'all' ? [] : ALL_YEARS.slice(); redraw(); }));
    app.querySelectorAll('[data-bo]').forEach(b => b.addEventListener('click', () => { o.bestOf = +b.dataset.bo; redraw(); }));
    app.querySelectorAll('[data-era]').forEach(b => b.addEventListener('click', () => { o.era = +b.dataset.era; redraw(); }));
    app.querySelectorAll('[data-order]').forEach(b => b.addEventListener('click', () => { o.order = b.dataset.order; redraw(); }));
    app.querySelectorAll('[data-seed]').forEach(b => b.addEventListener('click', () => { o.seeding = b.dataset.seed; redraw(); }));
    app.querySelectorAll('[data-timer]').forEach(b => b.addEventListener('click', () => { o.timer = +b.dataset.timer; redraw(); }));
    app.querySelectorAll('[data-rate]').forEach(b => b.addEventListener('click', () => { o.ratings = b.dataset.rate === 'true'; redraw(); }));
    app.querySelectorAll('[data-cap]').forEach(b => b.addEventListener('click', () => { o.cap = +b.dataset.cap; redraw(); }));
    app.querySelectorAll('[data-dupes]').forEach(b => b.addEventListener('click', () => { o.dupes = +b.dataset.dupes; redraw(); }));
    app.querySelectorAll('[data-board]').forEach(b => b.addEventListener('click', () => { const v = +b.dataset.board; o.board = v === 1 ? 1 : 0; o.auction = v === 2 ? 1 : 0; if (v === 2) o.cap = 0; redraw(); }));
    app.querySelectorAll('[data-bench]').forEach(b => b.addEventListener('click', () => { o.bench = +b.dataset.bench; redraw(); }));
    app.querySelectorAll('[data-nb]').forEach(b => b.addEventListener('click', () => { o.noBench = +b.dataset.nb; redraw(); }));
    app.querySelectorAll('[data-habud]').forEach(b => b.addEventListener('click', () => { o.aBudget = +b.dataset.habud; redraw(); }));
    app.querySelectorAll('[data-haq]').forEach(b => b.addEventListener('click', () => { o.aQ = b.dataset.haq; redraw(); }));
    app.querySelectorAll('[data-hashow]').forEach(b => b.addEventListener('click', () => { o.aShow = +b.dataset.hashow; redraw(); }));
    app.querySelectorAll('[data-tbans]').forEach(b => b.addEventListener('click', () => { o.bans = +b.dataset.tbans; redraw(); }));
    UI.$('#tnStart', app).addEventListener('click', () => {
      readNames();
      const c = chosen();
      if (!c.length) { UI.toast('Switch on at least one season', 'error'); return; }
      const year = c.length === 1 ? c[0] : 0;
      const cfg = { mode: 'versus', year, seasons: c.length > 1 && c.length < ALL_YEARS.length ? c : null, bestOf: o.bestOf, blind: false, cap: o.auction ? 0 : C.capFor(+o.cap || 0, o.bench), timer: o.timer ? 24 : 0, era: +o.era || 2013, injuries: false, board: o.board && !o.auction ? 1 : 0, auction: o.auction ? { budget: o.aBudget || 20, start: 1, raise: 1, pool: TN.n * (5 + (+o.bench || 0)), quality: o.aQ || 'mixed', show: o.aShow ? 1 : 0 } : null, first: Math.floor(Math.random() * TN.n), dupes: year === 0 && o.dupes ? 1 : 0, bench: +o.bench || 0, noBench: !!(o.bench && o.noBench), bansN: o.auction ? 0 : +o.bans || 0, bans: [], seed: Math.floor(Math.random() * 2147483646) + 1 };
      ensure(app, cfg, () => {
        const d = C.seasonData(year || 2013);
        TN.cfg = cfg;
        const hn = hum(), bots = shuffle(CPU_NAMES.slice());
        TN.names = Array.from({ length: TN.n }, (_, i) => (i < hn ? (TN.names[i] || ('PLAYER ' + (i + 1))) : bots[i - hn]));
        TN.ai = TN.names.map((_, i) => i >= hn); TN.cpu = false;
        TN.teams = shuffle(d.teams.map(t => t.abbr)).slice(0, TN.n);
        TN.picks = TN.names.map(() => []);
        TN.respins = TN.names.map(() => 1);
        TV.pos = ''; TV.q = ''; TV.season = ''; TV.sort = ''; TV.lim = 60; BGT.skip = [];
        TN.who = 0; TN.hand = true; TN.spin = null; TN.spun = []; TN.rounds = []; TN.seeds = []; TN.cur = null; TN.champ = -1;
        TN.auc = null;
        if (cfg.auction) {   // one entry for each player, his best season (every season of him with duplicates on); bidding is public, so there is no pass-the-phone screen
          const B0 = board(cfg), best = {};
          B0.players.concat(B0.extra || []).forEach(p => { const k = B0.base(p); if (!best[k] || p.ovr > best[k].ovr) best[k] = p; });
          cfg.first = Math.floor(Math.random() * TN.n);   // who opens the bidding, then round the table: the wheel shows it
          TN.auc = C.auctionNStart(cfg, TN.n, B0.auctionPool ? B0.auctionPool() : Object.keys(best).map(k => best[k]));
          TN.auc.until = cfg.timer && !TN.auc.done ? Date.now() + cfg.timer * 1000 : null;
          TN.hand = false; TN.opts.order = 'all';
        }
        go('draft');
      });
    });
  }

  // ---------- the open board (no wheel): everyone left, filtered and sorted; every season's roster loads in the background ----------
  const TV = { pos: '', q: '', season: '', sort: '', bud: '', lim: 60 };
  const BGT = { run: false, fill: null, skip: [] };
  const POSL = ['PG', 'SG', 'SF', 'PF', 'C'];
  const noRt = () => TN.opts && TN.opts.ratings === false;
  function boardHtml(cfg, B, five) {
    const S = UI.boardSorts || [], blind = noRt();
    return `<div class="ch-filters">${[''].concat(POSL).map(x => `<button type="button" class="ch-chip sm${(TV.pos || '') === x ? ' on' : ''}" data-bpos="${x}">${x || 'ALL'}</button>`).join('')}
        ${B.era ? `<select id="vsBSeason" aria-label="Season"><option value="">ALL SEASONS</option>${ALL_YEARS.filter(y => inPlay(cfg, y)).map(y => `<option value="${y}"${+TV.season === y ? ' selected' : ''}>${esc(lbl(y))}</option>`).join('')}</select>` : ''}
        <select id="vsBSort" aria-label="Sort players">${S.filter(x => (!blind || x[0] === 'az') && (x[3] !== 'cap' || cfg.cap)).map(x => `<option value="${x[0]}"${(TV.sort || (blind ? 'az' : 'ovr')) === x[0] ? ' selected' : ''}>${x[1]}</option>`).join('')}</select>
        ${cfg.cap ? UI.challengeCap.budgetSel('vsBBud', TV.bud) : ''}
        <input id="vsBQ" placeholder="Search players" value="${esc(TV.q || '')}" autocomplete="off"></div>
      ${cfg.cap ? UI.challengeCap.bar(cfg.cap, five) : ''}
      <p class="muted ch-small" id="vsLoadN"></p><p class="muted ch-small" id="vsBN"></p><ul class="ch-list" id="vsBList"></ul>`;
  }
  function boardBind(app, cfg, B, five, takeP, canTake) {
    if (canTake === undefined) canTake = true;
    const S = UI.boardSorts || [], blind = noRt(), tkn = B.takenSet(flat());
    const fill = () => {
      if (B.era) { const nb = board(cfg); if (nb.players.length !== B.players.length) { B.players = nb.players; Object.assign(B.byId, nb.byId); } }
      const q = (TV.q || '').trim().toLowerCase();
      const all = B.players.concat(B.extra || []).filter(p => !tkn.has(B.base(p)) && (!TV.pos || C.primaryPos(p.pos) === TV.pos) && (!TV.season || p.season === +TV.season) && (!q || p.name.toLowerCase().indexOf(q) >= 0) && (!cfg.cap || UI.challengeCap.budgetOk(TV.bud, cfg.cap, five, p)));
      const so = S.find(x => x[0] === (blind ? 'az' : (TV.sort || 'ovr')) && (x[3] !== 'cap' || cfg.cap)) || S[0];
      if (so && so[2]) all.sort((a, b) => so[2](b) - so[2](a) || b.ovr - a.ovr); else all.sort((a, b) => a.name.localeCompare(b.name));
      const shown = p => (blind || !so || !so[2] || so[0] === 'ovr' || so[0] === 'low' ? '' : '<span class="vs-sortv">' + esc(String(Math.round(so[3] === 'cap' ? (so[0] === 'cheap' ? -so[2](p) : so[2](p)) * 10 : so[2](p) * 10) / 10)) + '</span>');
      const L = UI.$('#vsBList', app), N = UI.$('#vsBN', app);
      if (!L) return;
      L.innerHTML = all.slice(0, TV.lim).map(p => playerRow(p, B, shown(p) + (canTake ? UI.challengeCap.btn(cfg.cap, five, p, `<button type="button" class="btn btn-small btn-gold" data-bpick="${esc(p.id)}">TAKE</button>`) : ''))).join('');
      N.innerHTML = all.length ? (all.length > TV.lim ? 'Showing ' + TV.lim + ' of ' + all.length + '. <button type="button" class="btn btn-small" id="vsMore">SHOW 60 MORE</button> <button type="button" class="btn btn-small" id="vsMoreAll">SHOW ALL</button>' : all.length + ' left.') : 'Nobody matches.';
      const mo = UI.$('#vsMore', app), ma = UI.$('#vsMoreAll', app);
      if (mo) mo.addEventListener('click', () => { TV.lim += 60; fill(); });
      if (ma) ma.addEventListener('click', () => { TV.lim = 1e6; fill(); });
    };
    fill();
    BGT.fill = fill;
    app.querySelectorAll('[data-bpos]').forEach(b => b.addEventListener('click', () => { TV.pos = b.dataset.bpos; TV.lim = 60; app.querySelectorAll('[data-bpos]').forEach(x => x.classList.toggle('on', x === b)); fill(); }));
    const sb = UI.$('#vsBBud', app); if (sb) sb.addEventListener('change', () => { TV.bud = sb.value; TV.lim = 60; fill(); });
    const so = UI.$('#vsBSort', app); if (so) so.addEventListener('change', () => { TV.sort = so.value; TV.lim = 60; fill(); });
    const sq = UI.$('#vsBQ', app); if (sq) sq.addEventListener('input', () => { TV.q = sq.value; TV.lim = 60; fill(); });
    const need = () => ALL_YEARS.filter(y => inPlay(cfg, y) && y !== 2013 && !C.loaded(y) && BGT.skip.indexOf(y) < 0);
    const ss = UI.$('#vsBSeason', app);
    if (ss) ss.addEventListener('change', () => {
      TV.season = ss.value; TV.lim = 60; const y = +ss.value;
      if (y && y !== 2013 && !C.loaded(y)) { UI.$('#vsLoadN', app).textContent = 'Loading the ' + lbl(y) + ' rosters...'; C.load(y).then(() => fill()).catch(() => fill()); return; }
      fill();
    });
    const L = UI.$('#vsBList', app); if (L) L.addEventListener('click', e => { const b = e.target.closest('[data-bpick]'); if (b) takeP(b.dataset.bpick); });
    const note = UI.$('#vsLoadN', app);
    if (B.era && need().length && !BGT.run) {
      BGT.run = true; const total = need().length;
      const step = () => {
        const left = need();
        const n2 = UI.$('#vsLoadN');
        if (!left.length || !/^#\/challenge\/tournament/.test(location.hash)) { BGT.run = false; if (n2 && !left.length) n2.textContent = 'Every roster is loaded: anyone who ever played is on the board.'; return; }
        if (n2) n2.textContent = 'Loading every roster: ' + (total - left.length) + ' of ' + total + '. The board fills up as they arrive.';
        C.load(left[0]).then(() => { if (BGT.fill) BGT.fill(); step(); }).catch(() => { BGT.skip.push(left[0]); step(); });
      };
      step();
    } else if (note && B.era) note.textContent = need().length ? 'Loading every roster...' : 'Every roster is loaded: anyone who ever played is on the board.';
  }

  // ---------- the draft: pass the phone, one player at a time ----------
  const ANIM = {};   // spins already animated on this page load
  let TICK = null, CLOCK = null;
  // ---------- the auction screen: every team bids, round the table (hot-seat and online) ----------
  // o: { t (names, ai, n, opts, watching), cfg, B, st, w (the seat that is acting on this device, -1 for a spectator), act(a, to), now(), redraw(), still() }
  const TA = { i: -1, price: -1, amt: 0 };   // the amount picked on this device for the player who is up
  // the reveal (as in Head to Head): players the rules settled (the last team with spots gets the rest free, nobody could
  // top the price) are shown one by one before the auction moves on. TA.seen: the sales this device has shown.
  function aucPending(st) { if (!st || !st.log) return []; if (TA.st !== st) { TA.st = st; TA.seen = st.i <= 0 ? 0 : st.log.length; /* joined late or reloaded: no replay of old sales */ } return st.log.slice(TA.seen).filter(x => x.auto); }
  function aucReveal(app, o, then) {
    const autos = aucPending(o.st); TA.seen = o.st.log.length;
    if (!autos.length || !UI.aucReveal || TA.rev) return false;
    TA.rev = true; live(app);
    UI.aucReveal(app, { entries: autos, byId: o.B.byId, blind: o.t && o.t.opts && o.t.opts.ratings === false, me: o.w, name: i => (o.t.names && o.t.names[i]) || '', color: p => (((o.B.teamFor ? o.B.teamFor(p.team, p.season) : null) || {}).colors || ['#555'])[0], onDone: () => { TA.rev = false; then(); } });
    return true;
  }
  // the auction's sounds: a tick on every new bid, a chime when a player is sold (a thump when he is yours)
  function aucSound(st, w, o) {
    const S = window.SFX; if (!st || !st.log) return;
    const k = TA.snd, nm = i => ((o && o.t && o.t.names && o.t.names[i]) || '').toUpperCase(), pop = text => { TA.pop = { text, until: Date.now() + 1700 }; };
    if (!k || k.st !== st) { TA.snd = { st, i: st.i, price: st.price, n: st.log.length, turn: st.turn }; return; }
    if (st.log.length > k.n) {
      const last = st.log[st.log.length - 1], p = last && o && o.B ? o.B.byId[last.id] : null, sales = st.log.slice(k.n).filter(x => !x.auto && o && o.B && o.B.byId[x.id]), sale = sales[sales.length - 1];
      const tc = q => ((o.B.teamFor ? o.B.teamFor(q.team, q.season) : null) || {}).colors;
      if (sale && UI.aucSold) sales.forEach(e => { const sp = o.B.byId[e.id], c = tc(sp); UI.aucSold({ e, p: sp, name: nm(e.side), me: w >= 0 && e.side === w, blind: o.t && o.t.opts && o.t.opts.ratings === false, color: c ? c[0] : null }); });   // a SOLD card for each sale, in order (they wait in line; it also plays the sound)
      else if (S) S.play(last && last.side === w && w >= 0 ? 'land' : 'chime');
      if (last) pop('SOLD: ' + (p ? p.name.toUpperCase() : 'HIM') + ' TO ' + nm(last.side) + ' FOR $' + last.price);
    } else if (st.i === k.i && st.price > k.price) { if (S) S.play('tick'); pop(nm(st.holder) + ' BIDS $' + st.price); }
    else if (st.i === k.i && st.turn !== k.turn && k.turn >= 0 && k.turn !== w) pop(nm(k.turn) + ' PASSES');
    k.i = st.i; k.price = st.price; k.n = st.log.length; k.turn = st.turn;
  }
  function aucView(app, o) {
    aucSound(o.st, o.w, o);
    if (TA.rev) return;   // a reveal is playing: its end redraws
    if (aucReveal(app, o, () => { if (!o.still || o.still()) o.redraw(); })) return;
    stopTick();
    const t = o.t, cfg = o.cfg, B = o.B, st = o.st, ao = st.o, per_ = st.per, byId = B.byId, w = o.w, money = n => '$' + n, showR = t.opts.ratings !== false;
    const cur = byId[st.ids[st.i]], tm = B.teamFor(cur.team, cur.season), left = st.ids.length - st.i - 1;
    const mineTurn = w >= 0 && st.turn === w, inIt = w >= 0 && st.active[w], canRaise = mineTurn && C.aucNCanRaise(st, w);
    const min = st.price + ao.raise, max = w >= 0 ? C.aucNMax(st, w) : 0, have = w >= 0 ? ao.budget - st.spent[w] : 0;
    if (TA.i !== st.i || TA.price !== st.price || TA.amt < min || TA.amt > max) { TA.i = st.i; TA.price = st.price; TA.amt = min; }
    const yr = p => { const y = p && (p.season || cfg.year); return y ? ' <small class="auc-yr">' + esc(short(y)) + '</small>' : ''; };
    const teamsHtml = t.names.map((nm2, i) => {
      const tt = teamOf(i), won = st.won[i].map(id => byId[id]).filter(Boolean);
      return `<div class="atm${st.turn === i ? ' turn' : ''}${st.holder === i ? ' holds' : ''}${i === w ? ' me' : ''}${st.active[i] ? '' : ' out'}" style="--c1:${esc((tt.colors || ['#444'])[0])}"><div class="atm-h">${logo(tt, 24)}<b>${esc(nm2)}${t.ai && t.ai[i] ? ' <i class="tn-ai">AI</i>' : ''}</b></div>
        <div class="atm-m"><span>${money(ao.budget - st.spent[i])}</span><small>${st.won[i].length} OF ${per_}${st.holder === i ? ' | HOLDS' : !st.active[i] && st.won[i].length < per_ ? ' | OUT' : ''}</small></div>
        <ol>${won.map(p => `<li>${esc(p.name)}${yr(p)}</li>`).join('')}</ol></div>`;
    }).join('');
    const reserve = w >= 0 ? Math.max(0, per_ - st.won[w].length - 1) * ao.start : 0, who2 = i => esc(t.names[i] || '');
    let bid;
    if (w < 0) bid = '<div class="auc-wait"><b>You are watching.</b></div>';
    else if (mineTurn && !canRaise) bid = `<div class="auc-bid"><div class="auc-broke"><b>${o.hot ? who2(w).toUpperCase() + " CAN'T TOP " : "YOU CAN'T TOP "}${money(st.price)}</b><span>${o.hot ? who2(w) + ' has' : 'You have'} ${money(have)}${reserve ? ' and must keep ' + money(reserve) + ' for the other open spots, so the top bid is ' + money(Math.max(0, max)) : ''}. Pass and drop out on him.</span></div>
        <div class="auc-go"><button type="button" class="btn btn-big" disabled>BID<small>can't top ${money(st.price)}</small></button><button type="button" class="btn btn-gold btn-big" id="tAucPass">PASS<small>drop out on him</small></button></div></div>`;
    else if (mineTurn) bid = `<div class="auc-bid">${o.hot ? `<div class="auc-turn">${who2(w).toUpperCase()}'S TURN</div>` : ''}<div class="auc-maxline">${o.hot ? 'MAX BID' : 'YOUR MAX BID'} IS <b>${money(max)}</b></div>
        <div class="auc-step"><button type="button" class="btn" id="tAucDn"${TA.amt - ao.raise < min ? ' disabled' : ''}>&minus;</button><div class="auc-amt"><small>${o.hot ? 'THE BID' : 'YOUR BID'}</small><b>${money(TA.amt)}</b></div><button type="button" class="btn" id="tAucUp"${TA.amt + ao.raise > max ? ' disabled' : ''}>+</button></div>
        <div class="auc-chips">${[ao.raise, 2, 5].filter((v, k, a2) => a2.indexOf(v) === k && v >= ao.raise).map(v => ({ to: v, label: '+' + money(v) })).filter(x => st.price + x.to <= max).map(x => `<button type="button" class="ch-chip" data-tadd="${x.to}">${x.label}</button>`).join('')}<button type="button" class="ch-chip" data-tto="${max}">ALL IN ${money(max)}</button></div>
        <div class="auc-go"><button type="button" class="btn btn-gold btn-big" id="tAucBid">BID</button><button type="button" class="btn btn-big" id="tAucPass">PASS<small>drop out on him</small></button></div></div>`;
    else bid = `<div class="auc-wait"><b>${who2(st.turn)} ${t.ai && t.ai[st.turn] ? '(AI) is thinking<i class="auc-dots3"><i>.</i><i>.</i><i>.</i></i>' : 'is deciding...'}</b><span>${who2(st.holder)} holds the bid at ${money(st.price)}.${w >= 0 && !inIt ? ' You are out on this one.' : ''}</span></div>`;
    const myKey = st.i + ':' + st.turn + ':' + st.price;
    if (mineTurn && TA.myKey !== myKey) {
      bid = bid.replace('class="auc-bid"', 'class="auc-bid auc-yours"');
      try { navigator.vibrate && navigator.vibrate([70, 40, 70]); } catch (e) { /* no buzz */ }
      if (window.SFX) window.SFX.play('whistle');
    }
    TA.myKey = mineTurn ? myKey : null;
    const popHtml = TA.pop && Date.now() < TA.pop.until ? `<div class="auc-pop">${esc(TA.pop.text)}</div>` : '';
    const dots = st.ids.map((id, k) => `<i class="${k < st.i ? 'sold' : k === st.i ? 'now' : ''}"></i>`).join('');
    const pool = ao.show ? `<div class="auc-poolrow">${st.ids.map((id, k) => { const p = byId[id], sale = st.log.filter(x => x.id === id)[0], col = (B.teamFor(p.team, p.season).colors || ['#555'])[0], y = p.season || cfg.year; return `<div class="apc${k < st.i ? ' sold' : k === st.i ? ' now' : ''}" style="--c1:${esc(col)}"><div class="apc-f">${UI.faceImg(p, col)}</div><b>${esc(p.name)}</b><small>${y ? esc(short(y)) : ''}${showR ? ' | ' + esc(p.ovr) : ''}</small>${sale ? `<em>${esc(t.names[sale.side])} ${sale.price ? money(sale.price) : 'FREE'}</em>` : k === st.i ? '<em>UP NOW</em>' : ''}</div>`; }).join('')}</div>` : `<p class="auc-more">${left} MORE IN THE HIDDEN POOL</p>`;
    const timed = cfg.timer > 0 && st.until;
    app.innerHTML = `<div class="ch-top auc-top"><div><div class="ch-top-k">${esc(lblC(cfg))} | ${t.n} TEAMS | AUCTION | ${money(ao.budget)} EACH${t.watching ? ' | &#128065; ' + t.watching + ' WATCHING' : ''}</div><div class="ch-top-t">PLAYER ${st.i + 1} OF ${st.ids.length}</div></div><span class="ch-top-acts">${RULES_BTN}${o.quit ? '<button type="button" class="btn btn-small" id="tnQuit">QUIT</button>' : ''}</span></div>
      ${rulesBox(cfg)}
      <main class="auc-stage tauc">
        ${timed ? UI.timerBar(st.until, cfg.timer || 24, o.now()) : ''}
        <section class="auc-card" style="--c1:${esc((tm.colors || ['#444'])[0])}">
          <div class="auc-face">${UI.faceImg(cur, (tm.colors || ['#444'])[0])}</div>
          <div class="auc-info"><small>UP FOR BID</small><h2>${esc(cur.name)}</h2><p>${esc(C.posLabel(cur))}${cur.season || cfg.year ? ' | ' + esc(short(cur.season || cfg.year)) : ''}${(() => { const tn = (p => C.teamNick(p.season || cfg.year || 2013, p.from || p.team))(cur); return tn ? ' | ' + esc(tn) : ''; })()}${showR ? ' | <b class="ch-ovr ' + UI.ovrClass(cur.ovr) + '">' + esc(cur.ovr) + '</b>' : ''}</p></div>
          <div class="auc-price"><small>${who2(st.holder).toUpperCase()} HOLDS</small><b>${money(st.price)}</b></div>
        </section>
        ${popHtml}${bid}
        <div class="auc-dots">${dots}</div>${pool}
      </main>
      <div class="atm-grid">${teamsHtml}</div>`;
    const dn = UI.$('#tAucDn', app), up = UI.$('#tAucUp', app);
    const setAmt = v => { TA.amt = Math.max(min, Math.min(max, Math.round(v))); o.redraw(); };
    if (dn) dn.addEventListener('click', () => setAmt(TA.amt - ao.raise));
    if (up) up.addEventListener('click', () => setAmt(TA.amt + ao.raise));
    app.querySelectorAll('[data-tto]').forEach(b => b.addEventListener('click', () => setAmt(+b.dataset.tto)));
    app.querySelectorAll('[data-tadd]').forEach(b => b.addEventListener('click', () => setAmt(TA.amt + +b.dataset.tadd)));
    const bd = UI.$('#tAucBid', app); if (bd) bd.addEventListener('click', () => { o.act('raise', TA.amt); live(app); });
    const ps = UI.$('#tAucPass', app); if (ps) ps.addEventListener('click', () => { o.act('pass'); live(app); });
    const qt = UI.$('#tnQuit', app); if (qt && o.quit) qt.addEventListener('click', o.quit);
    bindRules(app);
    if (timed) {
      const total = cfg.timer * 1000;
      TICK = setInterval(() => {
        const el = UI.$('#vsTimer', app);
        if (!el || !o.still()) { stopTick(); return; }
        const lf = st.until - o.now();
        el.querySelector('span').textContent = Math.max(0, Math.ceil(lf / 1000));
        el.querySelector('i').style.setProperty('--w', Math.max(0, Math.min(100, 100 * lf / total)) + '%');
        el.classList.toggle('low', lf < 8000);
        if (o.expire && lf <= 0) { stopTick(); o.expire(); }
      }, 250);
    }
  }
  // hot-seat auction: AI teams bid on their own, a human's turn waits for a tap
  let WKH = '';   // the pick order wheel spins once per auction
  function aucHS(app, cfg, B) {
    const st = TN.auc;
    const wk = st.ids.slice(0, 3).join(',') + '|' + cfg.first + '|' + TN.n;
    if (UI.spinWheel && WKH !== wk && st.i <= 0 && !st.log.length && !st.done) {
      WKH = wk;
      const f = (cfg.first || 0) % TN.n, order = TN.names.map((_, k) => TN.names[(f + k) % TN.n]);
      UI.spinWheel(app, { title: 'PICK ORDER', names: TN.names, winner: f, after: 'Order: ' + order.join(', '), onDone: () => { if (cfg.timer && TN.auc === st) st.until = Date.now() + cfg.timer * 1000; if (TN.auc === st && TN.page === 'draft') aucHS(app, cfg, B); } });
      return;
    }
    const step = () => {
      if (st.done) { aucSound(st, -1, { st, B, t: TN }); if (!aucReveal(app, { st, B, t: TN }, () => finishAuc(app, cfg, B))) finishAuc(app, cfg, B); return; }   // the sale that ends it gets its SOLD card too
      st.until = cfg.timer && st.turn < humDone() ? Date.now() + cfg.timer * 1000 : null; save(); draft(app);
    };
    // a bot's turn: "(AI) is deciding..." for a beat, then one move, then the next turn (not all at once, so you see who did what)
    const botTurn = !st.done && st.turn >= humDone();
    if (botTurn) { clearTimeout(TA.aiT); TA.aiT = setTimeout(() => { if (TN.auc !== st || st.done || st.turn < humDone() || TN.page !== 'draft') return; const m = C.aucNAI(st, st.turn, B.byId, Math.random); C.auctionNAct(st, st.turn, m.a, m.to); step(); }, 1100 + Math.random() * 800); }
    aucView(app, { t: TN, cfg, B, st, w: botTurn ? 0 : st.turn, hot: true, now: () => Date.now(), still: () => TN.auc === st && TN.page === 'draft', quit, redraw: () => draft(app),
      act: (a, to) => { if (C.auctionNAct(st, st.turn, a, to)) step(); }, expire: () => { if (C.auctionNAct(st, st.turn, 'pass')) step(); } });
  }
  function finishAuc(app, cfg, B) {
    TN.picks = TN.auc.won.map(w => w.slice()); TN.auc.until = null;
    if (cfg.bench) { TN.who = 0; TN.hand = true; TN.lineup = true; TN.sw = null; save(); draft(app); }   // each human sets their starters in turn
    else if (humDone() < TN.n) { TN.cpu = true; TN.spin = null; save(); draft(app); }
    else startBracket(B);
    live(app);
  }
  // the ban round: each human bans players in turn before the draft. o: { cfg, B, name, k (this ban, from 0), total, mine, onBan(id), redraw(), quit() }
  const BQ = { q: '' };
  function banUI(app, o) {
    const cfg = o.cfg, B = o.B, bans = cfg.bans || [], q = BQ.q.trim().toLowerCase(), blind = !!o.blind;
    const list = B.players.concat(B.extra || []).filter(p => bans.indexOf(p.id) < 0 && (!q || p.name.toLowerCase().indexOf(q) >= 0));
    if (blind) list.sort((a, b) => a.name.localeCompare(b.name)); else list.sort((a, b) => b.ovr - a.ovr);
    app.innerHTML = `<div class="ch-top"><div><div class="ch-top-k">${esc(lblC(cfg))} | ${TN.n} TEAMS | BAN ROUND</div><div class="ch-top-t">${esc(o.name).toUpperCase()} BANS A PLAYER</div></div>${o.quit ? '<button type="button" class="btn btn-small" id="tnQuit">QUIT</button>' : ''}</div>
      <div class="vs-clock">BAN ${o.k + 1} OF ${o.total}: <b>${esc(o.name)}</b> <span class="muted">${o.mine ? 'Pick a player nobody gets.' : 'is choosing.'}</span></div>
      ${bans.length ? `<div class="vs-bans"><small>BANNED</small>${bans.map(id => `<span class="vs-ban">${esc(B.byId[id] ? B.byId[id].name : id)}</span>`).join('')}</div>` : ''}
      <label class="field"><span>SEARCH</span><input id="tnBanQ" value="${esc(BQ.q)}" placeholder="Name" autocomplete="off"></label>
      <ul class="ch-list">${list.slice(0, 40).map(p => playerRow(p, B, o.mine ? `<button type="button" class="btn btn-small btn-gold" data-ban="${esc(p.id)}">BAN</button>` : '')).join('')}</ul>
      <p class="muted">${list.length > 40 ? 'Showing 40 of ' + list.length + '. Search to find anyone.' : list.length + ' players.'}</p>`;
    const qi = UI.$('#tnBanQ', app);
    qi.addEventListener('input', () => { BQ.q = qi.value; const pos = qi.selectionStart; o.redraw(); const n2 = UI.$('#tnBanQ', app); if (n2) { n2.focus(); n2.setSelectionRange(pos, pos); } });
    const qt = UI.$('#tnQuit', app); if (qt && o.quit) qt.addEventListener('click', o.quit);
    app.querySelectorAll('[data-ban]').forEach(b => b.addEventListener('click', () => { BQ.q = ''; if (window.SFX) window.SFX.play('chime'); o.onBan(b.dataset.ban); }));
  }
  // the rules of this tournament, for the RULES button
  function rulesBox(cfg) {
    const o = TN.opts, per5 = per(), li = t => '<li>' + t + '</li>', hh = humDone();
    const rows = [li(`<b>The bracket:</b> ${TN.n} teams, single elimination (${rounds()} rounds). Every series is best of ${o.bestOf || 1}${o.seeding === 'rating' ? ', seeded by team rating' : ', seeded at random'}.`),
      li(`<b>The draft:</b> everyone drafts ${per5} players${cfg.bench ? ' (the first five start, the last ' + cfg.bench + ' come off the bench)' : ''}. ${cfg.auction ? 'Auction: a hidden pool of ' + (cfg.auction.pool || TN.n * per5) + ' players goes up one at a time, ' + cfg.auction.budget + ' dollars each. Bidding opens at $' + cfg.auction.start + ' and goes round the table: raise (any amount, $' + cfg.auction.raise + ' or more above the price) or pass and drop out on that player. The last team in gets him. Keep $' + cfg.auction.start + ' for every spot you still have to fill. A team with its full roster stops bidding.' : cfg.board ? 'Open board: pick anyone left.' : 'The wheel picks a team and a season, and you take one player from it.'}${cfg.auction ? '' : hh > 1 ? (o.order === 'all' ? ' Everybody drafts at the same time.' : ' Players take turns.') : ''}${TN.n > hh ? ' Empty seats are AI teams that ' + (cfg.auction ? 'bid for themselves.' : 'draft for themselves.') : ''}`),
      ...(cfg.bansN ? [li(`<b>Bans:</b> before the draft each player bans ${cfg.bansN}, in turn. Banned players are off the wheel and the board.`)] : []),
      li(cfg.timer ? `<b>Shot clock:</b> ${cfg.timer} seconds a pick. Run out and ${cfg.board ? 'you get the best player left' : 'the wheel spins for you, or you get a random player from the team it lands on'}.` : '<b>No shot clock.</b>'),
      li(`<b>The games:</b> ${cfg.bench && !cfg.noBench ? 'starters play about 34 minutes and the bench the rest' : 'all five play the full 48 minutes'}, so positions and fit count.`)];
    if (cfg.cap) rows.push(li(`<b>Salary cap:</b> every player costs from $1 to $45 by rating. Your whole roster has to fit under $${cfg.cap}M.`));
    if (o.ratings === false) rows.push(li('<b>Blind:</b> no ratings until the games are played.'));
    if (!cfg.year || (cfg.seasons && cfg.seasons.length > 1)) rows.push(li(cfg.dupes ? '<b>Duplicates on:</b> the same player can be drafted from different seasons.' : '<b>No duplicates:</b> a player is gone once taken, whatever the season.'));
    return `<div class="vs-rulesbox" id="tnRulesBox" hidden><b>THE RULES</b><ul>${rows.join('')}</ul></div>`;
  }
  const RULES_BTN = '<button type="button" class="btn btn-small" id="tnRules">RULES</button>';
  const bindRules = app => { const rb = UI.$('#tnRules', app); if (rb) rb.addEventListener('click', () => { const bx = UI.$('#tnRulesBox', app); if (bx) bx.hidden = !bx.hidden; }); };
  function stopTick() { if (TICK) { clearInterval(TICK); TICK = null; } }
  function draft(app) {
    if (UI.challengeWheel.busy && UI.challengeWheel.busy()) return;   // a spin is running: its landing redraws the page
    const cfg = TN.cfg;
    ensure(app, cfg, () => {
      const B = board(cfg), teams = B.teams, byId = B.byId, w = TN.who, mineIds = TN.picks[w], k = mineIds.length;
      const t = teamOf(w), five = mineIds.map(id => byId[id]).filter(Boolean);
      const meta = `${esc(lblC(cfg))} | ${TN.n} TEAMS | BEST OF ${TN.opts.bestOf}${cfg.timer ? ' | ' + cfg.timer + ' SEC CLOCK' : ''}${cfg.cap ? ' | $' + cfg.cap + 'M CAP' : ''}`;
      if (TN.cpu) { cpuPage(app, B); return; }
      if (cfg.auction && TN.auc && !TN.auc.done) { aucHS(app, cfg, B); return; }
      if ((cfg.bansN || 0) > 0 && (cfg.bans || []).length < humDone() * cfg.bansN) {   // the ban round: the humans take turns on this phone
        const kk = (cfg.bans || []).length, who2 = kk % humDone();
        banUI(app, { cfg, B, name: nm(who2), k: kk, total: humDone() * cfg.bansN, mine: true, blind: TN.opts.ratings === false, redraw: () => draft(app), quit, onBan: id => { cfg.bans = (cfg.bans || []).concat([id]); save(); draft(app); live(app); } });
        return;
      }
      if (TN.hand) {
        const done = TN.picks.map((l, i) => i < w ? `<li><b>${esc(nm(i))}</b><small class="muted">locked in</small></li>` : '').join('');
        app.innerHTML = `<section class="tn-pass" style="--c1:${esc(t.colors[0])}">
            <div class="ch-hero-k">${meta}</div>${logo(t, 84)}
            <div class="tn-pass-k">PASS THE PHONE TO</div><h1 class="tn-pass-n">${esc(nm(w)).toUpperCase()}</h1>
            <p class="muted">${esc(tName(t))}. ${turnsOn() ? 'Pick ' + (k + 1) + ' of ' + per() + (cfg.board ? '.' : ', one re-spin each.') : 'Player ' + (w + 1) + ' of ' + humDone() + '. ' + (cfg.board ? per() + ' picks from the board.' : per() + ' spins, one re-spin.') + ' Everyone else look away.'}</p>
            <button type="button" class="btn btn-gold btn-big" id="tnReady">I AM ${esc(nm(w)).toUpperCase()}, LET'S GO</button>
            ${done ? `<ul class="tn-locked">${done}</ul>` : ''}
            <button type="button" class="btn btn-small" id="tnQuit">QUIT TOURNAMENT</button></section>`;
        UI.$('#tnReady', app).addEventListener('click', () => { TN.hand = false; save(); draft(app); });
        UI.$('#tnQuit', app).addEventListener('click', quit);
        return;
      }
      const spin = TN.spin && TN.spin.who === w && TN.spin.pick === k ? TN.spin : null;
      const mine = ids => ids.map(id => byId[id]).filter(Boolean);
      let body = '';
      if (TN.lineup) {
        body = '<div class="ch-ready"><div><b>YOUR ' + per() + ' ARE IN.</b><span class="muted"> Tap a starter, then a bench player, to swap who starts. The first five start.</span></div><button type="button" class="btn btn-gold btn-big" id="tnLineup">LOCK IN MY LINEUP</button></div>';
      } else if (cfg.board) {
        body = boardHtml(cfg, B, five);
      } else if (!spin || !ANIM[spin.n]) {
        body = `<section class="ch-wheel">${UI.challengeWheel.strip(teams, { mode: B.era ? 'alltime' : 'versus', seasons: cfg.seasons })}<div class="ch-wheel-k">${spin ? 'SPINNING...' : 'YOUR SPIN'}</div>
          ${spin ? '' : '<button type="button" class="btn btn-gold btn-big" id="chSpin">SPIN THE WHEEL</button>'}</section>`;
      } else if (B.era && spin.year !== 2013 && !C.loaded(spin.year)) {
        body = `<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE ${esc(lbl(spin.year))} ROSTER...</div></section>`;
        C.load(spin.year).then(() => { if (TN.spin && TN.spin.n === spin.n) draft(app); }).catch(() => UI.toast('That roster did not load. Try a re-spin.', 'error'));
      } else {
        const st = B.teamFor(spin.abbr, spin.year), ros = UI.challengeAlpha(rosterOf(B, spin.key, flat()));
        const none = cfg.cap && !ros.some(p => C.capFits(cfg.cap, five, p));
        body = `<section class="ch-landed" style="--c1:${esc(st.colors[0])}">${logo(st, 64)}<div><div class="ch-wheel-k">THE WHEEL SAYS</div><div class="ch-landed-t">${B.era ? esc(lbl(spin.year)) + ' ' : ''}${esc(tName(st))}</div></div>
            ${TN.respins[w] > 0 ? '<button type="button" class="btn btn-small" id="chRespin">RE-SPIN (1 LEFT)</button>' : ''}</section>
          ${cfg.cap ? UI.challengeCap.bar(cfg.cap, five) : ''}
          ${none ? '<div class="ch-ready"><div><b>NOBODY HERE FITS UNDER YOUR CAP.</b><span class="muted"> Spin again, on the house.</span></div><button type="button" class="btn btn-gold" id="tnFree">SPIN AGAIN</button></div>' : ''}
          <ul class="ch-list">${ros.map(p => playerRow(p, B, UI.challengeCap.btn(cfg.cap, five, p, `<button type="button" class="btn btn-small btn-gold" data-add="${esc(p.id)}">TAKE</button>`))).join('')}</ul>`;
      }
      const fit = five.length ? UI.challengeFit(C.lineupFit(five.slice(0, 5)), { compact: true, title: (nm(w) + "'s lineup").toUpperCase() }) : '';
      app.innerHTML = `<div class="ch-top"><div><div class="ch-top-k">${meta}</div><div class="ch-top-t">THE DRAFT</div></div><span class="ch-top-acts">${RULES_BTN}<button type="button" class="btn btn-small" id="tnQuit">QUIT</button></span></div>
        ${rulesBox(cfg)}
        <div class="tn-dots">${TN.names.slice(0, humDone()).map((_, i) => `<i class="${i < w ? 'done' : i === w ? 'on' : ''}" title="${esc(nm(i))}"></i>`).join('')}</div>
        <div class="vs-side tn-me" style="--c1:${esc(t.colors[0])}"><div class="vs-side-h">${logo(t, 36)}<div><small>${esc(nm(w))} | PLAYER ${w + 1} OF ${humDone()}</small><b>${esc(tName(t))}</b>${cfg.cap ? ' <small class="vs-pay">' + UI.challengeCap.money(C.capState(cfg.cap, five).spent) + ' of $' + cfg.cap + 'M</small>' : ''}</div></div>
          ${UI.swapOl(per(), i => (five[i] ? esc(five[i].name) + ' <small class="muted">' + esc(C.posLabel(five[i])) + (B.era && five[i].season ? ' ' + short(five[i].season) : '') + '</small> <b class="' + UI.ovrClass(five[i].ovr) + '">' + esc(five[i].ovr) + '</b>' : '<span class="muted">-</span>'), TN.sw != null ? TN.sw : null, !!cfg.bench && five.length > 5)}</div>
        <div class="vs-clock">${TN.lineup ? 'SET YOUR STARTERS' : 'PICK <b>' + (k + 1) + '</b> OF ' + per()}</div>
        ${cfg.timer && !TN.lineup ? `<div class="vs-timer" id="vsTimer"><i style="--w:100%"></i><span>${cfg.timer}</span></div>` : ''}
        ${body}${fit}`;
      UI.$('#tnQuit', app).addEventListener('click', quit);
      bindRules(app);
      const doSpin = avoid => {
        const s = spinFor(cfg, B, flat(), avoid);
        if (!s) return null;
        TN.spin = s; TN.spun = TN.spun.concat([s.key]); save(); draft(app); return s;
      };
      if (spin && !ANIM[spin.n]) UI.challengeWheel.animate(app, teams, () => { ANIM[spin.n] = true; if (TN.spin && TN.spin.n === spin.n) draft(app); }, { year: spin.year, abbr: spin.abbr }, { mode: B.era ? 'alltime' : 'versus', seasons: cfg.seasons });
      const sp = UI.$('#chSpin', app); if (sp) sp.addEventListener('click', () => doSpin(null));
      const takeChecked = id => {
        const p = byId[id];
        if (cfg.cap && p && !C.capFits(cfg.cap, five, p)) { UI.toast('That contract does not fit under the cap.', 'error'); return; }
        if (B.takenSet(flat()).has(p ? B.base(p) : id)) { UI.toast('Already drafted.', 'error'); return; }
        take(id);
      };
      const fr = UI.$('#tnFree', app); if (fr) fr.addEventListener('click', () => doSpin(spin && spin.key));
      const re = UI.$('#chRespin', app);
      if (re) re.addEventListener('click', () => { if (TN.respins[w] > 0) { TN.respins[w]--; doSpin(spin && spin.key); } });
      const take = id => {
        TN.picks[w].push(id); TN.spin = null;
        if (window.SFX) window.SFX.play('chime');
        if (cfg.bench && TN.picks[w].length >= per() && (!turnsOn() || nextSeat() < 0)) { TN.lineup = true; TN.sw = null; save(); draft(app); live(app); return; }
        advance();
      };
      const advance = () => {
        if (turnsOn()) {
          const nx = nextSeat();
          if (nx >= 0) { TN.who = nx; TN.hand = true; save(); draft(app); live(app); return; }
          if (humDone() < TN.n) { runAI(B); TN.cpu = true; TN.spin = null; save(); draft(app); } else startBracket(B);
          return;
        }
        if (TN.picks[w].length >= per()) {
          if (w + 1 < humDone()) { TN.who = w + 1; TN.hand = true; UI.toast(nm(w) + ' is locked in. Pass the phone.'); save(); draft(app); }
          else if (humDone() < TN.n) { runAI(B); TN.cpu = true; TN.spin = null; save(); draft(app); }
          else startBracket(B);
          return;
        }
        save(); draft(app); live(app);
      };
      UI.swapBind(app, i => {
        const pk = TN.picks[w];
        if (TN.sw == null) TN.sw = i;
        else if (TN.sw === i) TN.sw = null;
        else { const x = pk[i]; pk[i] = pk[TN.sw]; pk[TN.sw] = x; TN.sw = null; }
        save(); draft(app);
      });
      const lk = UI.$('#tnLineup', app);
      if (lk) lk.addEventListener('click', () => {
        TN.sw = null;
        if (cfg.auction && w + 1 < humDone()) { TN.who = w + 1; TN.hand = true; TN.lineup = true; UI.toast(nm(w) + ' is locked in. Pass the phone.'); save(); draft(app); live(app); return; }   // after an auction every human sets their starters in turn
        TN.lineup = false; save(); advance();
      });
      if (cfg.board && !TN.lineup) boardBind(app, cfg, B, five, takeChecked);
      app.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
        const p = byId[b.dataset.add];
        if (cfg.cap && p && !C.capFits(cfg.cap, five, p)) { UI.toast('That contract does not fit under the cap.', 'error'); return; }
        take(b.dataset.add);
      }));
      // the shot clock: runs out, the wheel spins itself, then the best player that fits is taken
      stopTick();
      if (cfg.timer && !TN.lineup) {
        const phase = cfg.board || (spin && ANIM[spin.n]) ? 'pick' : 'spin', ck = w + ':' + k + ':' + phase;
        if (!CLOCK || CLOCK.key !== ck) CLOCK = { key: ck, until: Date.now() + cfg.timer * 1000 };
        const clk = CLOCK, total = cfg.timer * 1000;
        const tick = () => {
          const el = UI.$('#vsTimer', app);
          if (!el || CLOCK !== clk) { stopTick(); return; }
          const left = clk.until - Date.now();
          el.querySelector('span').textContent = Math.max(0, Math.ceil(left / 1000));
          el.querySelector('i').style.setProperty('--w', Math.max(0, Math.min(100, 100 * left / total)) + '%');
          el.classList.toggle('low', left < 10000);
          if (left > 0) return;
          stopTick();
          if (cfg.board) {
            const tk = B.takenSet(flat()), rp = B.players.concat(B.extra || []).filter(p => !tk.has(B.base(p)) && C.capFits(cfg.cap, five, p)).sort((a, b) => b.ovr - a.ovr)[0];
            if (rp) { UI.toast('Time: ' + nm(w) + ' gets ' + rp.name + '.'); take(rp.id); }
            return;
          }
          if (phase === 'spin') { if (!TN.spin || TN.spin.pick !== k) doSpin(null); return; }
          const pool = rosterOf(B, spin.key, flat()).filter(p => C.capFits(cfg.cap, five, p));
          if (!pool[0]) { doSpin(spin.key); return; }
          const rp = pool[Math.floor(Math.random() * pool.length)];
          UI.toast('Time: ' + nm(w) + ' gets ' + rp.name + '.');
          take(rp.id);
        };
        TICK = setInterval(tick, 250); tick();
      }
    });
  }
  // the AI teams draft with the same wheel, pool, cap and season rules, no pass-the-phone screen
  function runAI(B) {
    const cfg = TN.cfg, keepWho = TN.who;
    for (let i = humDone(); i < TN.n; i++) {
      TN.who = i;
      let tries = 0;
      while (TN.picks[i].length < per() && tries++ < 80) {
        const five = TN.picks[i].map(id => B.byId[id]).filter(Boolean);
        if (cfg.board) {
          const tk = B.takenSet(flat()), cands = B.players.filter(p => !tk.has(B.base(p)) && (!cfg.cap || C.capFits(cfg.cap, five, p))).sort((a, b) => b.ovr - a.ovr).slice(0, 300);
          const bp = aiChoose(cfg.cap, five, cands);
          if (bp) TN.picks[i].push(bp.id);
          continue;
        }
        const s = spinFor(cfg, B, flat(), null);
        if (s) TN.spun.push(s.key);
        let pick = s && aiChoose(cfg.cap, five, rosterOf(B, s.key, flat()));
        if (!pick && tries > 40) pick = aiChoose(cfg.cap, five, B.players.concat(B.extra || []).filter(p => !B.takenSet(flat()).has(B.base(p))).sort((x, y) => (cfg.cap ? C.price(x) - C.price(y) : 0)).slice(0, 400))   // under a cap the cheapest players are the ones that still fit;
        if (pick) TN.picks[i].push(pick.id);
      }
    }
    TN.who = keepWho;
  }
  function cpuPage(app, B) {
    const cards = [];
    for (let i = humDone(); i < TN.n; i++) {
      const t = teamOf(i), five = TN.picks[i].map(id => B.byId[id]).filter(Boolean);
      cards.push(`<li class="tn-cpu-c" style="--c1:${esc((t.colors || ['#333'])[0])};--d:${cards.length * 0.35}s"><div class="tn-cpu-h">${logo(t, 30)}<b>${esc(nm(i))}${aiTag(i)}</b><small>${esc(t.name)}</small></div>
        <ol>${five.map(q => `<li>${esc(q.name)} <small class="muted">${esc(C.posLabel(q))}${B.era && q.season ? ' ' + short(q.season) : ''}</small> ${ovrTag(q)}</li>`).join('')}</ol></li>`);
    }
    app.innerHTML = `<section class="tn-cpu"><div class="ch-hero-k">${esc(lblC(TN.cfg))} | ${TN.n} TEAMS</div><h1 class="tn-cpu-t">CPU DRAFTING<span class="tn-dotsa"><i>.</i><i>.</i><i>.</i></span></h1>
      <p class="muted">The AI teams spun the wheel and picked their fives${TN.cfg.cap ? ' under the $' + TN.cfg.cap + 'M cap' : ''}.</p>
      <ul class="tn-cpu-l">${cards.join('')}</ul>
      <button type="button" class="btn btn-gold btn-big" id="tnCpuGo">TO THE BRACKET</button></section>`;
    UI.$('#tnCpuGo', app).addEventListener('click', () => { TN.cpu = false; startBracket(B); });
  }
  function quit() {
    if (HOOK.on) { HOOK.quit(); return; }
    if (!window.confirm('Quit this tournament? Everything drafted so far is lost.')) return;
    ls.del(); TN = FRESH(); RUNS_CLEAR(); render();
  }
  function RUNS_CLEAR() { Object.keys(RUNS).forEach(k => { delete RUNS[k]; }); CLOCK = null; }

  // all five picked: rate each team, seed, build the bracket
  function startBracket(B) {
    const rating = TN.picks.map(l => { const v = l.slice(0, 5).map(id => (B.byId[id] ? B.byId[id].ovr : 0)); return v.reduce((s, x) => s + x, 0) / (v.length || 1); });
    TN.rating = rating.map(x => Math.round(x * 10) / 10);
    const idx = TN.picks.map((_, i) => i);
    TN.seeds = TN.opts.seeding === 'rating' ? idx.sort((a, b) => rating[b] - rating[a]) : shuffle(idx);
    TN.rounds = buildBracket(TN.seeds, TN.opts.bestOf);
    TN.champ = -1; TN.cur = null; TN.spin = null;
    go('bracket');
  }

  // ---------- the bracket ----------
  function slot(m, side, r) {
    const i = side ? m.b : m.a;
    if (i < 0) return `<div class="tn-slot tbd"><span class="tn-seed">-</span><span class="tn-nm">TBD</span><b class="tn-w"></b></div>`;
    const t = teamOf(i), win = m.done && m.winner === i, lose = m.done && m.winner !== i;
    return `<div class="tn-slot${win ? ' won' : ''}${lose ? ' lost' : ''}" style="--c1:${esc((t.colors || ['#333'])[0])}"><span class="tn-seed">${TN.seeds.indexOf(i) + 1}</span>${logo(t, 24)}<span class="tn-nm"><b>${esc(nm(i))}${aiTag(i)}</b><small>${esc(t.name)}</small></span><b class="tn-w">${m.done ? m.wins[side] : ''}</b></div>`;
  }
  function bracketPage(app) {
    ensure(app, TN.cfg, () => {
      const B = board(TN.cfg), cr = curRound();
      const cols = TN.rounds.map((round, r) => `<div class="tn-col"><div class="tn-col-k">${roundName(r)}<small>BEST OF ${round[0].bestOf}</small></div>
        <div class="tn-col-b">${round.map((m, i) => `<div class="tn-match${m.done ? ' done' : ''}${ready(m) && !m.done ? ' live' : ''}">${slot(m, 0, r)}${slot(m, 1, r)}
          <div class="tn-match-a">${ready(m) && !m.done && !ctl() ? '<span class="muted">UP NEXT</span>' : ready(m) && !m.done ? `<button type="button" class="btn btn-small btn-gold" data-watch="${r}:${i}" data-adv="watch:${r}:${i}">WATCH</button><button type="button" class="btn btn-small" data-sim="${r}:${i}" data-adv="sim:${r}:${i}">SIM</button>`
            : m.done ? `<button type="button" class="btn btn-small" data-open="${r}:${i}">BOX SCORES</button>` : '<span class="muted">WAITING</span>'}</div></div>`).join('')}</div></div>`).join('');
      const rosters = TN.seeds.map((p, s) => {
        const t = teamOf(p), five = TN.picks[p].map(id => B.byId[id]).filter(Boolean);
        return `<details class="tn-roster" style="--c1:${esc((t.colors || ['#333'])[0])}"><summary>${logo(t, 24)}<b>#${s + 1} ${esc(nm(p))}${aiTag(p)}</b><small>${esc(t.name)} | ${f1(TN.rating && TN.rating[p])} AVG</small></summary>
          <ul>${five.map(q => `<li>${esc(q.name)} <small class="muted">${esc(C.posLabel(q))}${B.era && q.season ? ' ' + short(q.season) : ''}</small>${paidSm(q.id)} <b class="tn-ovr ${UI.ovrClass(q.ovr)}">${esc(q.ovr)}</b></li>`).join('')}</ul></details>`;
      }).join('');
      const over = TN.champ >= 0;
      app.innerHTML = `<div class="ch-top"><div><div class="ch-top-k">${esc(lblC(TN.cfg))} | ${TN.n} TEAMS | BEST OF ${TN.opts.bestOf}${TN.cfg.cap ? ' | $' + TN.cfg.cap + 'M CAP' : ''}</div><div class="ch-top-t">THE BRACKET</div></div>
          <button type="button" class="btn btn-small" id="tnQuit">NEW</button></div>
        <div class="row-btns center ch-acts tn-acts">${over ? '<button type="button" class="btn btn-gold btn-big" id="tnCrown">THE CHAMPION</button>'
          : !ctl() ? '<p class="muted">The host runs the bracket. Everyone watches the same games.</p>'
          : `<button type="button" class="btn btn-gold" id="tnRound" data-adv="round${cr}">SIM ${esc(roundName(cr))}</button><button type="button" class="btn" id="tnAll" data-adv="all">SIM THE WHOLE THING</button>`}${advBar()}</div>
        <div class="tn-bracket" style="--rounds:${TN.rounds.length}">${cols}</div>
        <section class="tn-rosters">${UI.header('THE FIVES', 'Tap to open')}${rosters}</section>`;
      UI.$('#tnQuit', app).addEventListener('click', quit);
      const crown = UI.$('#tnCrown', app); if (crown) crown.addEventListener('click', () => go('champ'));
      const simRound = () => { TN.rounds[curRound()].forEach((m, i) => simMatch(curRound(), i)); };
      const after = () => { save(); if (TN.champ >= 0) { if (window.SFX) window.SFX.play('crowd'); go('champ'); } else bracketPage(app); };
      const rd = UI.$('#tnRound', app); if (rd) rd.addEventListener('click', () => gate('round' + curRound(), 'SIM ' + roundName(curRound()), () => { const r = curRound(); TN.rounds[r].forEach((m, i) => simMatch(r, i)); after(); }));
      const al = UI.$('#tnAll', app); if (al) al.addEventListener('click', () => gate('all', 'SIM THE WHOLE THING', () => { let g = 0; while (TN.champ < 0 && g++ < 10) simRound(); after(); }));
      const pr = s => s.split(':').map(Number);
      app.querySelectorAll('[data-sim]').forEach(b => b.addEventListener('click', () => { const [r, i] = pr(b.dataset.sim); gate(b.dataset.adv, 'SIM A SERIES', () => { simMatch(r, i); after(); }); }));
      app.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { const [r, i] = pr(b.dataset.open); TN.cur = { r, i }; WATCH = 0; go('match'); }));
      app.querySelectorAll('[data-watch]').forEach(b => b.addEventListener('click', () => gate(b.dataset.adv, 'WATCH A SERIES', () => {
        const [r, i] = pr(b.dataset.watch); TN.cur = { r, i }; WATCH = (TN.rounds[r][i].shown || 0) + 1; AUTO = true; TN.watch = { r, i, n: WATCH }; go('match');
      })));
      advBind(app);
    });
  }

  // ---------- one series: watch each game on the court, or sim it, with box scores ----------
  let AUTO = false;   // a WATCH pressed on the bracket: start the court as soon as the page is up
  let WATCH = 0;   // the game being watched (1-based), 0 = none
  let courtCtl = null;
  function dropCourt() { if (courtCtl) { try { courtCtl.destroy(); } catch (e) { /* gone */ } courtCtl = null; } }
  function gameBox(S, side, pts) {
    const i = S.findIndex(s => s.abbr === side.abbr), rows = side.box || [], sum = k => rows.reduce((s, x) => s + (+x[k] || 0), 0), ms = (a, b) => a + '-' + b;
    const tr = x => `<td>${x.pts}</td><td>${(x.oreb || 0) + (x.dreb || 0)}</td><td>${x.ast}</td><td>${x.stl}</td><td>${x.blk}</td><td>${x.tov}</td><td>${ms(x.fgm, x.fga)}</td><td>${ms(x.tpm, x.tpa)}</td><td>${ms(x.ftm, x.fta)}</td>`;
    return `<div class="vs-res" style="--c1:${esc(((S[i] || S[0]).team.colors || ['#333'])[0])}"><div class="vs-side-h">${logo(S[i].team, 26)}<div><small>${esc(pts.who)}</small><b>${esc(pts.name)} ${side.pts}</b></div></div>
      <div class="vs-tbl-w"><table class="vs-tbl"><thead><tr><th class="l">PLAYER</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>FG</th><th>3P</th><th>FT</th><th>+/-</th></tr></thead>
      <tbody>${rows.map(x => `<tr><td class="l">${esc(x.name)}</td>${tr(x)}<td>${x.pm > 0 ? '+' : ''}${x.pm || 0}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td class="l">TOTALS</td>${tr({ pts: sum('pts'), oreb: sum('oreb'), dreb: sum('dreb'), ast: sum('ast'), stl: sum('stl'), blk: sum('blk'), tov: sum('tov'), fgm: sum('fgm'), fga: sum('fga'), tpm: sum('tpm'), tpa: sum('tpa'), ftm: sum('ftm'), fta: sum('fta') })}<td></td></tr></tfoot></table></div></div>`;
  }
  function matchPage(app) {
    const { r: ri, i: mi } = TN.cur, m = TN.rounds[ri] && TN.rounds[ri][mi];
    if (!m || !ready(m)) { go('bracket'); return; }
    ensure(app, TN.cfg, () => {
      let res;
      try { res = run(m); } catch (e) { app.innerHTML = UI.empty('COULD NOT PLAY IT', esc(e.message || e), '<div class="row-btns"><button type="button" class="btn" id="tnBk">BACK</button></div>'); UI.$('#tnBk', app).addEventListener('click', () => go('bracket')); return; }
      const shown = Math.min(res.games.length, m.shown || 0), done = shown >= res.games.length;
      if (WATCH && (WATCH <= shown || done)) WATCH = 0;
      const S = res.sides, A = TN.teams[m.a], Bt = TN.teams[m.b];
      const pOf = abbr => (abbr === A ? m.a : m.b);
      const w = shown ? res.games[shown - 1].wins : { [A]: 0, [Bt]: 0 };
      const PL = {}; S.forEach(sd => sd.five.forEach(p => { PL[p.id] = Object.assign({ team: sd.abbr }, p); }));
      const tm = abbr => S.find(s => s.abbr === abbr).team;
      const score = `<div class="vs-score">${[m.a, m.b].map((p, k) => `<div class="vs-score-t${done && m.winner === p ? ' won' : ''}" style="--c1:${esc((teamOf(p).colors || ['#333'])[0])}">${logo(teamOf(p), 40)}<span><small>#${TN.seeds.indexOf(p) + 1} SEED</small><b>${esc(nm(p))}${aiTag(p)}</b></span><strong>${w[TN.teams[p]]}</strong></div>`).join('<i>-</i>')}</div>`;
      const final = ri === TN.rounds.length - 1;
      const head = done
        ? `<section class="vs-win" style="--c1:${esc((teamOf(m.winner).colors || ['#333'])[0])}">${logo(teamOf(m.winner), 64)}<div><div class="ch-hero-k">${roundName(ri)} | BEST OF ${res.bestOf}</div>
            <h1>${esc(nm(m.winner)).toUpperCase()} ${final ? 'IS THE CHAMPION' : 'ADVANCES'}</h1>
            ${res.mvp ? `<p>Series MVP: <b>${esc(res.mvp.name)}</b> (${esc(f1(res.mvp.line.pts) + ' PTS, ' + f1(res.mvp.line.reb) + ' REB, ' + f1(res.mvp.line.ast) + ' AST')})</p>` : ''}</div></section>`
        : `<section class="vs-next"><div class="ch-hero-k">${roundName(ri)} | BEST OF ${res.bestOf}</div><h1>${WATCH ? 'GAME ' + WATCH + ', LIVE' : res.bestOf === 1 ? 'ONE GAME, WINNER MOVES ON' : shown ? 'GAME ' + (shown + 1) + ' IS NEXT' : 'THE SERIES'}</h1>
            <p class="muted">${esc(nm(pOf(res.home)))} has home court. First to ${res.need}. All ten players go the full 48.</p></section>`;
      const games = res.games.slice(0, shown).map(g => {
        const t = g.top && PL[g.top.id];
        return `<li><span class="vs-g-n">GAME ${g.n}</span><span class="vs-g-s"><b class="${g.winner === g.away ? 'w' : ''}">${esc(nm(pOf(g.away)))} ${g.as}</b> @ <b class="${g.winner === g.home ? 'w' : ''}">${esc(nm(pOf(g.home)))} ${g.hs}</b>${g.ot ? ' <small>(' + (g.ot > 1 ? g.ot : '') + 'OT)</small>' : ''}</span>${t ? `<small class="muted">${esc(t.name)}: ${g.top.pts} pts, ${g.top.reb} reb, ${g.top.ast} ast</small>` : ''}
          <button type="button" class="btn btn-small vs-rewatch" data-rewatch="${g.n}">WATCH</button>
          ${g.res ? `<details class="vs-gbox"><summary>BOX SCORE</summary>${['away', 'home'].map(k => gameBox(S, g.res[k], { who: 'PLAYER ' + (pOf(g.res[k].abbr) + 1), name: nm(pOf(g.res[k].abbr)) })).join('')}</details>` : ''}</li>`;
      }).join('');
      const next = shown + 1;
      const acts = !ctl() && !done ? '<p class="muted">The host runs the games. Everyone watches together.</p>'
        : done
        ? `<button type="button" class="btn btn-gold btn-big" id="tnBack">${final ? 'THE CHAMPION' : 'BACK TO THE BRACKET'}</button>`
        : WATCH ? '<button type="button" class="btn btn-gold" id="tnFinal" data-adv="mf">SKIP TO THE END OF THIS GAME</button>'
        : `<button type="button" class="btn btn-gold btn-big" id="tnWatch" data-adv="mw${next}">WATCH GAME ${next}</button><button type="button" class="btn" id="tnNext" data-adv="mn${next}">SIM GAME ${next}</button>${res.bestOf > 1 ? '<button type="button" class="btn" id="tnRest" data-adv="mr">SIM THE REST</button>' : ''}<button type="button" class="btn" id="tnBack">BRACKET</button>`;
      const lines = done ? `<section class="vs-box">${UI.header('SERIES BOX', 'Per game')}<div class="vs-sides">${S.map(sd => { const p = pOf(sd.abbr); return `<div class="vs-res" style="--c1:${esc((sd.team.colors || ['#333'])[0])}"><div class="vs-side-h">${logo(sd.team, 32)}<div><small>${esc(nm(p))}</small><b>${esc(sd.team.name)}</b></div></div>
          <div class="vs-tbl-w"><table class="vs-tbl"><thead><tr><th class="l">PLAYER</th><th>SPOT</th><th class="tn-ovr">OVR</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>3PM</th><th>FG%</th><th>3P%</th><th>FT%</th></tr></thead><tbody>${(() => { const row = q => { const l = res.lines[q.id] || {}; return `<tr><td class="l">${esc(q.name)}${q.season && !TN.cfg.year ? ' <small class="muted">' + esc(short(q.season)) + '</small>' : ''}</td><td>${esc(q.slot || '')}</td><td class="tn-ovr">${esc(q.ovr)}</td><td>${f1(l.pts)}</td><td>${f1(l.reb)}</td><td>${f1(l.ast)}</td><td>${f1(l.stl)}</td><td>${f1(l.blk)}</td><td>${f1(l.tov)}</td><td>${f1(l.tpm)}</td><td>${f1(l.fgp)}</td><td>${f1(l.tpp)}</td><td>${f1(l.ftp)}</td></tr>`; }; return sd.five.slice().sort((a, b) => C.SLOTS.indexOf(a.slot) - C.SLOTS.indexOf(b.slot)).map(row).join('') + (sd.bench && sd.bench.length ? '<tr class="vs-bench-row"><td class="l" colspan="13">BENCH</td></tr>' + sd.bench.map(row).join('') : ''); })()}</tbody></table></div></div>`; }).join('')}</div></section>` : '';
      app.innerHTML = `${head}${score}${WATCH ? '<div class="ct-host" id="vsCourt"></div>' : ''}
        <div class="row-btns center ch-acts vs-acts">${acts}${done ? '' : advBar()}</div>
        ${games ? `<ol class="vs-glist">${games}</ol>` : ''}${lines}`;
      const $ = id => UI.$(id, app);
      const mountCourt = (el, g, onEnd) => {
        if (!el || !g || !g.res || !(window.COURT && window.COURT.available(g.res))) { if (el) el.innerHTML = '<p class="muted">The court view did not load.</p>'; return null; }
        return window.COURT.mount(el, { game: g.res, start: 0, autoplay: true, team: a => tm(a), player: id => PL[id] || null, logo: (a, size) => logo(tm(a), size), onEnd, onControl: (k, v) => { if (HOOK.on && HOOK.court) HOOK.court(WATCH, k, v); } });
      };
      // reveals up to game n; the last one closes the series and moves the winner on
      const reveal = n => {
        WATCH = 0; dropCourt(); TN.watch = null;
        m.shown = Math.max(m.shown || 0, n);
        if (m.shown >= res.games.length) { if (window.SFX) window.SFX.play('crowd'); finish(ri, mi); }
        save(); matchPage(app); live(app, UI.LIVE_SERIES);
      };
      const watch = n => {
        WATCH = n; if (ctl()) { TN.watch = { r: ri, i: mi, n }; save(); }
        matchPage(app);
        const el = UI.$('#vsCourt', app);
        courtCtl = mountCourt(el, res.games[n - 1], () => { if (WATCH === n && n > (m.shown || 0) && ctl()) reveal(n); });
        if (courtCtl && UI.extras && typeof UI.extras.onLeave === 'function') UI.extras.onLeave(dropCourt);
        if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      };
      if ($('#tnWatch')) $('#tnWatch').addEventListener('click', () => gate('mw' + next, 'WATCH GAME ' + next, () => watch(next)));
      if ($('#tnNext')) $('#tnNext').addEventListener('click', () => gate('mn' + next, 'SIM GAME ' + next, () => reveal(next)));
      if ($('#tnRest')) $('#tnRest').addEventListener('click', () => gate('mr', 'SIM THE REST', () => reveal(res.games.length)));
      if ($('#tnFinal')) $('#tnFinal').addEventListener('click', () => gate('mf', 'SKIP TO THE END OF THIS GAME', () => reveal(WATCH)));
      advBind(app);
      if ($('#tnBack')) $('#tnBack').addEventListener('click', () => { WATCH = 0; go(done && final && TN.champ >= 0 ? 'champ' : 'bracket'); });
      app.querySelectorAll('[data-rewatch]').forEach(b => b.addEventListener('click', () => {
        const g = res.games[+b.dataset.rewatch - 1], el = document.createElement('div');
        dropCourt(); el.className = 'ct-host'; b.closest('li').after(el);
        courtCtl = mountCourt(el, g, null);
      }));
      // a WATCH from the bracket: start the court right away
      if (AUTO) { AUTO = false; if (WATCH && WATCH === shown + 1) watch(WATCH); }
    });
  }

  // ---------- the champion ----------
  function champPage(app) {
    ensure(app, TN.cfg, () => {
      const B = board(TN.cfg), c = TN.champ, t = teamOf(c), five = TN.picks[c].map(id => B.byId[id]).filter(Boolean);
      const path = TN.rounds.map((round, r) => { const m = round.find(x => x.done && (x.a === c || x.b === c)); if (!m) return ''; const o = m.a === c ? m.b : m.a, k = m.a === c ? 0 : 1; return `<li><span>${roundName(r)}</span><b>beat ${esc(nm(o))}</b><strong>${m.wins[k]}-${m.wins[1 - k]}</strong></li>`; }).join('');
      const final = TN.rounds[TN.rounds.length - 1][0], runnerUp = final.a === c ? final.b : final.a;
      // the champion's run in numbers: every series he played, averages weighted by games, the MVP of the run and of the final
      const runs = []; TN.rounds.forEach(round => round.forEach(m => { if (m.done && (m.a === c || m.b === c)) { try { runs.push(run(m)); } catch (e) { /* no stats */ } } }));
      const agg = {}; runs.forEach(r => Object.keys(r.lines || {}).forEach(id => { const l = r.lines[id], a = agg[id] || (agg[id] = { g: 0, pts: 0, reb: 0, ast: 0 }); a.g += l.g || 0; ['pts', 'reb', 'ast'].forEach(k => { a[k] += (l[k] || 0) * (l.g || 0); }); }));
      const avg = id => { const a = agg[id]; return a && a.g ? { g: a.g, pts: a.pts / a.g, reb: a.reb / a.g, ast: a.ast / a.g } : null; };
      const f1s = x => (Math.round(x * 10) / 10).toFixed(1), statLine = a => a ? `${f1s(a.pts)} PTS | ${f1s(a.reb)} REB | ${f1s(a.ast)} AST` : '';
      const mvpQ = five.slice().sort((x, y) => { const a = avg(x.id) || {}, b = avg(y.id) || {}; return ((b.pts || 0) + (b.reb || 0) + (b.ast || 0)) - ((a.pts || 0) + (a.reb || 0) + (a.ast || 0)); })[0];
      let finR = null; try { finR = run(final); } catch (e) { finR = null; }
      const fmvp = finR && finR.mvp ? finR.mvp : null;
      const mvpCard = mvpQ && avg(mvpQ.id) ? `<div class="tn-mvp"><small>TOURNAMENT MVP</small><b>${esc(mvpQ.name)}</b><span>${statLine(avg(mvpQ.id))} | ${avg(mvpQ.id).g} GAMES</span>${fmvp ? `<em>FINALS MVP: ${esc(fmvp.name)}${fmvp.line ? ' (' + f1s(fmvp.line.pts) + ' PTS)' : ''}</em>` : ''}</div>` : '';
      app.innerHTML = `<section class="tn-champ" style="--c1:${esc((t.colors || ['#d4af37'])[0])}">
          <div class="ch-hero-k">${esc(lblC(TN.cfg))} | ${TN.n} PLAYER TOURNAMENT</div>${logo(t, 110)}
          <div class="tn-champ-k">CHAMPION</div><h1 class="tn-champ-n">${esc(nm(c)).toUpperCase()}${aiTag(c)}</h1>
          <p class="muted">${esc(tName(t))}. Runner-up: ${esc(nm(runnerUp))}.</p>
          ${mvpCard}
          <ol class="tn-champ-five">${five.map(q => `<li><b>${esc(q.name)}${mvpQ && q.id === mvpQ.id ? ' <i class="tn-mvp-tag">MVP</i>' : ''}</b><small>${esc(C.posLabel(q))}${B.era && q.season ? ' | ' + short(q.season) : ''}${avg(q.id) ? ' | ' + statLine(avg(q.id)) : ''}</small>${ovrTag(q)}</li>`).join('')}</ol>
          <ul class="tn-path">${path}</ul>
          <div class="row-btns center ch-acts">${ctl() ? '<button type="button" class="btn btn-gold btn-big" id="tnNew">NEW TOURNAMENT</button>' : '<button type="button" class="btn btn-gold btn-big" id="tnLeave">LEAVE ROOM</button>'}<button type="button" class="btn" id="tnBracket">SEE THE BRACKET</button><button type="button" class="btn" id="tnFinalBox">FINAL BOX SCORES</button></div></section>`;
      if (window.SFX) { try { window.SFX.play('crowd'); } catch (e) { /* no sound */ } }
      const nw = UI.$('#tnNew', app); if (nw) nw.addEventListener('click', () => { if (HOOK.on) { HOOK.again(); return; } ls.del(); TN = FRESH(); RUNS_CLEAR(); render(); });
      const lv = UI.$('#tnLeave', app); if (lv) lv.addEventListener('click', quit);
      UI.$('#tnBracket', app).addEventListener('click', () => go('bracket'));
      UI.$('#tnFinalBox', app).addEventListener('click', () => { TN.cur = { r: TN.rounds.length - 1, i: 0 }; WATCH = 0; go('match'); });
    });
  }

  // what the online tournament drives: the same bracket, match and champion screens on every phone
  window.TOURNAMENT.api = { hook: HOOK, get: () => TN, render, save, ensure, board, banUI, aucView, aucPending, aucSound, rulesBox, RULES_BTN, bindRules, boardHtml, boardBind, TV, BGT, rosterOf, spinFor, aiChoose, ovrTag, startBracket, teamOf, tName, logo, lblC, short, lbl,
    live, ALL_YEARS, decOf, shuffle, CPU_NAMES, clearRuns: RUNS_CLEAR, nm, f1,
    nm2: nm, mount(app) { APP = app; render(); },
    swap(obj) { TN = Object.assign(FRESH(), obj || ls.get() || {}); TN.opts = Object.assign({ timer: 24, cap: 0, bestOf: 7, seeding: 'random', ratings: true }, TN.opts || {}); RUNS_CLEAR(); WATCH = 0; AUTO = false; dropCourt(); },
    setWatch(n) { WATCH = n; AUTO = true; }, court: () => courtCtl, watchN: () => WATCH };

  const prev = P.challenge;
  P.challenge = function (app, arg) {
    const part = String(arg || '').split('/');
    if (part[0] !== 'tournament') { app.classList.remove('tn-noR'); stopTick(); if (APP) dropCourt(); return prev.apply(this, arguments); }
    APP = app;
    return render();
  };
  Object.keys(prev).forEach(k => { P.challenge[k] = prev[k]; });
})();
