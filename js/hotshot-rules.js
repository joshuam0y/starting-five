// Hot Shot rules (no DOM, so tools/test-hotshot.js can run them in node). Pass the ball with basketball categories:
// the room shares one hidden clock (15 to 35 seconds; fuseEnd in the code). Whoever holds the ball names a real player
// who fits the category; a player already named for this category does not count. A good answer passes the ball (and
// the time left on the clock) to the next player; with under 10 seconds left the clock goes back to 10. When it runs
// out (a pop), the holder loses one of 2 lives (both gone: out), a new category and a new clock start, and the last
// player left wins.
// Names are forgiving: case, accents and punctuation do not matter, a last name alone works (the best known player
// with it who fits), and a small typo is fixed. Rarer answers score more, by the player's peak rating (our ratings
// come from each season's real box scores): a star is +1, a regular +2, a deep cut +3, a way deep cut +5.
// The game object g is shared with every phone; the clock (h.fuseEnd) stays on the host's phone, so nobody sees it.
// Answers are checked against data/player-index.js: { id: [name, [[season, team, ovr, pos], ...]] }.
(function () {
  'use strict';
  const FUSE_MIN = 15000, FUSE_MAX = 35000, FUSE_FLOOR = 10000, LIVES = 2, MIN_ANSWERS = 25;
  // franchises, with the cities they moved from
  const TEAMS = {
    LAL: ['Lakers', ['LAL', 'MNL']], BOS: ['Celtics', ['BOS']], CHI: ['Bulls', ['CHI']], GSW: ['Warriors', ['GSW', 'PHW', 'SFW']],
    NYK: ['Knicks', ['NYK']], MIA: ['Heat', ['MIA']], SAS: ['Spurs', ['SAS']], DET: ['Pistons', ['DET', 'FTW']], PHI: ['76ers', ['PHI', 'SYR']],
    HOU: ['Rockets', ['HOU', 'SDR']], PHX: ['Suns', ['PHX']], DAL: ['Mavericks', ['DAL']], DEN: ['Nuggets', ['DEN']],
    OKC: ['Thunder or SuperSonics', ['OKC', 'SEA']], CLE: ['Cavaliers', ['CLE']], MIL: ['Bucks', ['MIL']], ATL: ['Hawks', ['ATL', 'STL', 'MLH', 'TRI']],
    POR: ['Trail Blazers', ['POR']], UTA: ['Jazz', ['UTA', 'NOJ']], LAC: ['Clippers', ['LAC', 'SDC', 'BUF']], SAC: ['Kings', ['SAC', 'KCK', 'KCO', 'CIN', 'ROC']],
    IND: ['Pacers', ['IND']], MIN: ['Timberwolves', ['MIN']], TOR: ['Raptors', ['TOR']], ORL: ['Magic', ['ORL']], WAS: ['Wizards or Bullets', ['WAS', 'WSB', 'CAP', 'BAL', 'CHZ', 'CHP']],
    BKN: ['Nets', ['BKN', 'NJN', 'NYN']], MEM: ['Grizzlies', ['MEM', 'VAN']], NOP: ['Pelicans', ['NOH', 'NOP']], CHA: ['Hornets', ['CHA', 'CHH']]
  };
  const POS = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };
  const DECS = [1960, 1970, 1980, 1990, 2000, 2010, 2020];
  const decOf = y => (y - 1) - (y - 1) % 10;   // the 2020s: 2020-21 on
  const lbl = y => (y - 1) + '-' + String(y).slice(2);
  // a category key -> its line and its test over one player's seasons
  function cat(k) {
    const a = String(k).split(':');
    const team = ab => (TEAMS[ab] || ['', []])[1], tn = ab => (TEAMS[ab] || [ab])[0];
    switch (a[0]) {
      case 'team': return { t: 'Played for the ' + tn(a[1]), f: ss => ss.some(s => team(a[1]).indexOf(s[1]) >= 0) };
      case 'dec': return { t: 'Played in the ' + a[1] + 's', f: ss => ss.some(s => decOf(s[0]) === +a[1]) };
      case 'posdec': return { t: 'A ' + POS[a[1]] + ' in the ' + a[2] + 's', f: ss => ss.some(s => s[3] === a[1] && decOf(s[0]) === +a[2]) };
      case 'teamdec': return { t: 'Played for the ' + (a[1] === 'OKC' ? (+a[2] < 2010 ? 'SuperSonics' : 'Thunder') : tn(a[1])) + ' in the ' + a[2] + 's', f: ss => ss.some(s => team(a[1]).indexOf(s[1]) >= 0 && decOf(s[0]) === +a[2]) };
      case 'two': return { t: 'Played for the ' + tn(a[1]) + ' and the ' + tn(a[2]), f: ss => ss.some(s => team(a[1]).indexOf(s[1]) >= 0) && ss.some(s => team(a[2]).indexOf(s[1]) >= 0) };
      case 'ovr': return { t: 'Had a season rated ' + a[1] + ' or higher', f: ss => ss.some(s => s[2] >= +a[1]) };
      case 'year': return { t: 'Played in ' + lbl(+a[1]), f: ss => ss.some(s => s[0] === +a[1]) };
      case 'long': return { t: 'Played ' + a[1] + ' or more seasons', f: ss => ss.length >= +a[1] };
      default: return { t: '?', f: () => false };
    }
  }
  // every category the game can ask, before the "enough known answers" filter
  function allKeys() {
    const ks = [];
    Object.keys(TEAMS).forEach(t => { ks.push('team:' + t); [1980, 1990, 2000, 2010, 2020].forEach(d => ks.push('teamdec:' + t + ':' + d)); });
    DECS.forEach(d => { ks.push('dec:' + d); Object.keys(POS).forEach(p => ks.push('posdec:' + p + ':' + d)); });
    [['LAL', 'BOS'], ['LAL', 'MIA'], ['BOS', 'NYK'], ['CHI', 'NYK'], ['GSW', 'HOU'], ['LAL', 'PHX'], ['MIA', 'CLE'], ['SAS', 'DAL'], ['PHI', 'BKN'], ['DEN', 'POR'], ['LAC', 'LAL'], ['OKC', 'HOU']].forEach(p => ks.push('two:' + p[0] + ':' + p[1]));
    [85, 90].forEach(o => ks.push('ovr:' + o));
    [1987, 1992, 1996, 2001, 2004, 2008, 2013, 2016, 2019, 2023, 2026].forEach(y => ks.push('year:' + y));
    [15].forEach(n => ks.push('long:' + n));
    return ks;
  }
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  let NAMES = null, IDX = null;   // normalized name -> [ids]
  function useIndex(idx) {
    if (IDX === idx && NAMES) return;
    IDX = idx; NAMES = {};
    Object.keys(idx || {}).forEach(id => { const n = norm(idx[id][0]); (NAMES[n] = NAMES[n] || []).push(id); });
  }
  const known = e => e[1].some(s => s[2] >= 70);   // a player a fan would name (the CPU answers only these, and a category needs enough of them)
  let POOL = null;
  function pool(idx) {
    useIndex(idx);
    if (POOL && POOL.idx === idx) return POOL.keys;
    const ids = Object.keys(idx).filter(id => known(idx[id]));
    const keys = allKeys().filter(k => { const f = cat(k).f; let n = 0; for (let i = 0; i < ids.length && n < MIN_ANSWERS; i++) if (f(idx[ids[i]][1])) n++; return n >= MIN_ANSWERS; });   // only categories with plenty of well known answers
    POOL = { idx, keys };
    return keys;
  }
  // every player with that name (two players can share one)
  function find(idx, text) { useIndex(idx); return (NAMES[norm(text)] || []).slice(); }
  const peak = e => Math.max.apply(null, e[1].map(s => s[2]));
  // how rare an answer is, from the player's peak rating
  function rarity(e) { const p = peak(e); return p >= 85 ? { pts: 1, label: 'Star' } : p >= 78 ? { pts: 2, label: 'Regular' } : p >= 70 ? { pts: 3, label: 'Deep cut' } : { pts: 5, label: 'Way deep cut' }; }
  // what fans call them (normalized)
  const NICK = { shaq: 'shaquille oneal', magic: 'magic johnson', lebron: 'lebron james', 'king james': 'lebron james', giannis: 'giannis antetokounmpo', kobe: 'kobe bryant', mj: 'michael jordan', kd: 'kevin durant',
    ai: 'allen iverson', 'dr j': 'julius erving', wilt: 'wilt chamberlain', kareem: 'kareem abduljabbar', hakeem: 'hakeem olajuwon', dirk: 'dirk nowitzki', melo: 'carmelo anthony', cp3: 'chris paul',
    steph: 'stephen curry', luka: 'luka doncic', wemby: 'victor wembanyama', 'the admiral': 'david robinson', 'the mailman': 'karl malone', 'the glove': 'gary payton', 'penny': 'anfernee hardaway', 'zion': 'zion williamson', 'ja': 'ja morant', 'sga': 'shai gilgeousalexander', 'kat': 'karlanthony towns', 'ad': 'anthony davis', 'pg13': 'paul george', 'dwade': 'dwyane wade', 'tmac': 'tracy mcgrady', 'vince': 'vince carter', 'yao': 'yao ming', 'manu': 'manu ginobili', 'russ': 'russell westbrook' };
  function lev(a, b, max) {   // edit distance, giving up past max
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < low) low = cur[j]; }
      if (low > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  // what the holder typed -> the players it could mean, best guess first: the exact name, else a last name
  // (or the end of a name), else a near spelling (1 letter off, 2 for long names)
  function resolve(idx, text) {
    useIndex(idx);
    const q = norm(text);
    if (NICK[q] && NAMES[NICK[q]]) return { ids: NAMES[NICK[q]].slice(), how: 'nick' };
    if (q.length < 3 || /^(jr|sr|ii|iii|iv)$/.test(q)) return { ids: [], how: '' };
    if (NAMES[q]) return { ids: NAMES[q].slice(), how: 'exact' };
    const byPeak = ids => ids.sort((a, b) => peak(idx[b]) - peak(idx[a]));
    const tail = []; for (const k in NAMES) if (k.length > q.length && k.slice(-q.length - 1) === ' ' + q) tail.push.apply(tail, NAMES[k]);
    if (tail.length) return { ids: byPeak(tail), how: 'last' };
    const max = q.length >= 8 ? 2 : 1, near = [];
    for (const k in NAMES) { const d = lev(q, k, max); if (d <= max) near.push.apply(near, NAMES[k].map(id => [id, d])); }
    near.sort((a, b) => a[1] - b[1] || peak(idx[b[0]]) - peak(idx[a[0]]));
    return { ids: near.map(x => x[0]), how: near.length ? 'near' : '' };
  }
  function suggest(idx, text, n) {
    useIndex(idx);
    const q = norm(text); if (q.length < 2) return [];
    const out = [], best = id => Math.max.apply(null, idx[id][1].map(s => s[2]));
    for (const k in NAMES) if (k.indexOf(q) === 0 || k.indexOf(' ' + q) > 0) out.push([idx[NAMES[k][0]][0], Math.max.apply(null, NAMES[k].map(best))]);
    return out.sort((a, b) => b[1] - a[1]).slice(0, n || 5).map(x => x[0]);   // the best known first
  }
  const alive = g => g.pl.map((p, i) => (p.out ? -1 : i)).filter(i => i >= 0);
  function nextAlive(g, from) { const n = g.pl.length; for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (!g.pl[i].out) return i; } return from; }
  function newGame(hostName) { return { v: 1, ep: 0, phase: 'lobby', pl: [{ name: hostName }], turn: 0, cat: null, used: [], log: [], pop: null, pops: 0, round: 0, winner: -1, last: null, bonus: null, hits: 0 }; }
  function newRound(g, h, now, rnd, idx) {
    // a kind first (a team, a decade, a position, two teams, a rating, a season), then one of that kind, so teams do not crowd out the rest
    const keys = pool(idx).filter(k => !g.cat || k !== g.cat.k), kinds = [...new Set(keys.map(k => k.split(':')[0]))];
    const kind = kinds[Math.floor(rnd() * kinds.length)], some = keys.filter(k => k.split(':')[0] === kind);
    const k = some[Math.floor(rnd() * some.length)];
    g.cat = { k, t: cat(k).t }; g.used = []; g.round++;
    h.fuseEnd = now + FUSE_MIN + Math.floor(rnd() * (FUSE_MAX - FUSE_MIN + 1));
  }
  function start(g, h, now, rnd, idx) {
    if (g.pl.length < 2) return 'You need at least 2 players.';
    g.pl.forEach(p => { p.out = false; p.lives = LIVES; p.pts = 0; });
    g.phase = 'play'; g.winner = -1; g.pop = null; g.last = null; g.bonus = null; g.log = []; g.round = 0;
    g.turn = Math.floor(rnd() * g.pl.length);
    newRound(g, h, now, rnd, idx);
    g.v++;
    return null;
  }
  const say = (g, m) => { g.log.push(m); if (g.log.length > 30) g.log.shift(); };
  // the holder names a player: null when it counts (the ball moves on), else why not
  function answer(g, h, seat, text, now, idx) {
    if (g.phase !== 'play') return 'The game is not on.';
    if (seat !== g.turn) return 'You do not have the ball.';
    if (now >= h.fuseEnd) return 'Too late. Time ran out.';
    const r = resolve(idx, text), ids = r.ids, c = cat(g.cat.k);
    if (!ids.length) return 'No player by that name. Check the spelling.';
    const fit = ids.filter(id => c.f(idx[id][1]));
    const name = idx[ids[0]][0];
    if (!fit.length) { say(g, g.pl[seat].name + ': ' + name + ' does not fit.'); g.v++; return name + ' does not fit: ' + g.cat.t + '.'; }
    const id = fit.find(x => g.used.indexOf(x) < 0);
    if (!id) return idx[fit[0]][0] + ' was already named.';
    g.used.push(id);
    const rr = rarity(idx[id]), p = g.pl[seat];
    p.pts = (p.pts || 0) + rr.pts; g.hits = (g.hits || 0) + 1;
    g.last = { seat, name: idx[id][0] };
    g.bonus = { seat, name: idx[id][0], pts: rr.pts, label: rr.label, n: g.hits };
    say(g, p.name + ': ' + idx[id][0] + ' (' + rr.label + ' +' + rr.pts + ')');
    g.turn = nextAlive(g, seat);
    if (h.fuseEnd - now < FUSE_FLOOR) h.fuseEnd = now + FUSE_FLOOR;   // the time left passes with the ball, but never under 10 seconds
    g.v++;
    return null;
  }
  // the host checks the fuse: true when something changed (a pop)
  function tick(g, h, now, rnd, idx) {
    if (g.phase !== 'play' || now < h.fuseEnd) return false;
    const out = g.turn, p = g.pl[out];
    p.lives = Math.max(0, (p.lives == null ? LIVES : p.lives) - 1); if (!p.lives) p.out = true;
    g.pops++;
    g.pop = { seat: out, name: p.name, n: g.pops, lives: p.lives };
    say(g, 'POP! ' + p.name + (p.out ? ' is out.' : ' loses a life (' + p.lives + ' left).'));
    const left = alive(g);
    if (left.length <= 1) { g.phase = 'over'; g.winner = left.length ? left[0] : out; g.cat = null; say(g, g.pl[g.winner].name + ' is the last one standing.'); }
    else { g.turn = nextAlive(g, out); newRound(g, h, now, rnd, idx); }
    g.v++;
    return true;
  }
  // the CPU's answer: a known player who fits and was not named yet (or none, and the fuse keeps burning)
  function botAnswer(g, idx, rnd) {
    if (!g.cat) return null;
    const c = cat(g.cat.k), ids = Object.keys(idx).filter(id => g.used.indexOf(id) < 0 && known(idx[id]) && c.f(idx[id][1]));
    if (!ids.length) return null;
    const stars = ids.filter(id => peak(idx[id]) >= 80), from = stars.length && rnd() < 0.7 ? stars : ids;   // mostly the names everyone knows
    return idx[from[Math.floor(rnd() * from.length)]][0];
  }
  window.HOTSHOT = { FUSE_MIN, FUSE_MAX, FUSE_FLOOR, LIVES, MIN_ANSWERS, TEAMS, cat, allKeys, pool, find, resolve, rarity, suggest, norm, alive, nextAlive, newGame, newRound, start, answer, tick, botAnswer };
})();
