// The NBA Cup (2023-24 on, CBA.rules(year).nbaCup): six groups of five (three a conference), four group games a team on
// Cup nights in November, then eight teams (the six group winners and the best runner-up in each conference) play
// quarterfinals, semifinals and a final in December. Like the real NBA, group games, quarterfinals and semifinals count in
// the standings and the championship does not; each counting knockout game takes the place of a later regular game, so
// every team still plays 82. Knockout lines also go to season.cupStats (the Cup MVP).
// Group tables are worked out from the games themselves (g.cup = group id), so a real score, a simmed one or a watched
// one all count the same way. state.season.cup = { year, groups: {EA: [5 abbrs]...}, stage, ko: [rounds], champion, mvp }.
(function (root) {
  'use strict';
  var W = root;
  var DAY = 86400000;
  var pd = function (s) { return Date.parse(s + 'T12:00:00Z'); };
  var fmt = function (t) { return new Date(t).toISOString().slice(0, 10); };
  var add = function (s, n) { return fmt(pd(s) + n * DAY); };
  var wd = function (s) { return new Date(pd(s)).getUTCDay(); };
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // The real Cups (NBA.com, Wikipedia, CBS, ESPN): the draw and the dates. Keyed by the season's end year (2027 = 2026-27).
  var REAL = {
    2024: { from: '2023-11-03', to: '2023-11-28', qf1: '2023-12-04', qf2: '2023-12-05', sf: '2023-12-07', fin: '2023-12-09', venue: 'LAS VEGAS',
      g: { EA: 'IND CLE PHI ATL DET', EB: 'MIL NYK MIA CHA WAS', EC: 'BOS ORL BKN TOR CHI', WA: 'LAL PHX UTA POR MEM', WB: 'NOH HOU DAL DEN LAC', WC: 'SAC GSW MIN OKC SAS' } },
    2025: { from: '2024-11-12', to: '2024-12-03', qf1: '2024-12-10', qf2: '2024-12-11', sf: '2024-12-14', fin: '2024-12-17', venue: 'LAS VEGAS',
      g: { EA: 'NYK ORL PHI BKN CHA', EB: 'MIL DET MIA TOR IND', EC: 'ATL BOS CLE CHI WAS', WA: 'HOU LAC MIN POR SAC', WB: 'OKC PHX LAL SAS UTA', WC: 'DEN DAL NOH GSW MEM' } },
    2026: { from: '2025-10-31', to: '2025-11-28', qf1: '2025-12-09', qf2: '2025-12-10', sf: '2025-12-13', fin: '2025-12-16', venue: 'LAS VEGAS',
      g: { EA: 'TOR ATL CLE IND WAS', EB: 'ORL BOS DET PHI BKN', EC: 'NYK MIA MIL CHA CHI', WA: 'OKC PHX MIN UTA SAC', WB: 'LAL MEM LAC DAL NOH', WC: 'HOU DEN GSW POR SAS' } },
    2027: { from: '2026-10-30', to: '2026-11-27', qf1: '2026-12-04', qf2: '2026-12-05', sf: '2026-12-08', sf2: '2026-12-09', fin: '2026-12-11', venue: 'INDIANAPOLIS', sfHome: true,
      qf: { E1: '2026-12-05', E2: '2026-12-04', W1: '2026-12-04', W2: '2026-12-05' },
      g: { EA: 'DET TOR ORL MIL BKN', EB: 'NYK CLE PHI MIA IND', EC: 'BOS ATL CHA CHI WAS', WA: 'DEN HOU PHX DAL UTA', WB: 'OKC MIN LAC NOH MEM', WC: 'SAS LAL POR GSW SAC' } }
  };
  function dates(year) {
    var R = REAL[year]; if (R) return { from: R.from, to: R.to, qf1: R.qf1, qf2: R.qf2, qf: R.qf || {}, sf: R.sf, sf2: R.sf2 || R.sf, fin: R.fin, venue: R.venue, sfVenue: R.sfHome ? 'HIGHER SEED HOSTS' : R.venue };
    var y = year - 1;
    return { from: y + '-11-01', to: y + '-12-03', qf1: y + '-12-09', qf2: y + '-12-10', qf: {}, sf: y + '-12-13', sf2: y + '-12-13', fin: y + '-12-16', venue: 'LAS VEGAS', sfVenue: 'LAS VEGAS' };
  }
  // the real draw for that season, when every team in it is in the league in the right conference
  function realDraw(s) {
    var R = REAL[s.year]; if (!R) return null;
    var conf = {}; s.teams.forEach(function (t) { conf[t.abbr] = t.conf === 'West' ? 'W' : 'E'; });
    var out = {}, ok = true;
    Object.keys(R.g).forEach(function (k) { out[k] = R.g[k].split(' '); out[k].forEach(function (a) { if (conf[a] !== k[0]) ok = false; }); });
    return ok ? out : null;
  }
  function cupNights(year) {
    var D = dates(year), out = [];
    for (var d = add(D.from, 6); d <= D.to; d = add(d, 1)) if (wd(d) === 2 || wd(d) === 5) out.push(d);   // Tuesdays and Fridays
    return out;
  }

  // ---------- schedule helpers ----------
  function dayIndex(s, date) { for (var i = 0; i < s.days.length; i++) if (s.days[i].date === date) return i; return -1; }
  // the day for a date, made when missing (only after today, so the day the season is on never shifts)
  function dayFor(s, date) {
    var i = dayIndex(s, date);
    if (i >= 0) return s.days[i];
    var at = s.days.length;
    for (var k = 0; k < s.days.length; k++) if (s.days[k].date > date) { at = k; break; }
    if (at <= (s.day || 0)) return null;
    var d = { date: date, games: [] };
    s.days.splice(at, 0, d);
    return d;
  }
  function busy(s, abbr, date) {
    var i = dayIndex(s, date);
    return i >= 0 && s.days[i].games.some(function (g) { return g.home === abbr || g.away === abbr; });
  }
  function isFuture(s, date) { var cur = s.days[s.day || 0]; return !cur || date >= cur.date; }
  // moves a team's regular game off a date it needs for the Cup, to the next date both teams are free
  function clearDate(s, abbr, date) {
    var i = dayIndex(s, date); if (i < 0) return true;
    var day = s.days[i], g = day.games.find(function (x) { return !x.played && !x.cupKO && (x.home === abbr || x.away === abbr); });
    if (!g) return !day.games.some(function (x) { return x.home === abbr || x.away === abbr; });
    for (var k = 1; k < 30; k++) {
      var d = add(date, k);
      if (busy(s, g.home, d) || busy(s, g.away, d)) continue;
      var to = dayFor(s, d); if (!to) continue;
      day.games.splice(day.games.indexOf(g), 1); to.games.push(g);
      return true;
    }
    return false;
  }

  // ---------- the draw ----------
  function strength(state, abbr) {
    var o = Object.keys(state.players).map(function (id) { return state.players[id]; }).filter(function (p) { return p.team === abbr && !p.retired; })
      .map(function (p) { return p.ovr || 0; }).sort(function (a, b) { return b - a; }).slice(0, 8);
    return o.reduce(function (a, x) { return a + x; }, 0) / Math.max(1, o.length);
  }
  function realGroups(s, rows) {   // teams that met in group play share a group
    var parent = {}, find = function (a) { while (parent[a] && parent[a] !== a) a = parent[a]; return a; };
    rows.forEach(function (r) { if (!/group/i.test(r[5] || '')) return; [r[1], r[2]].forEach(function (a) { if (!parent[a]) parent[a] = a; }); var x = find(r[1]), y = find(r[2]); if (x !== y) parent[x] = y; });
    var by = {};
    Object.keys(parent).forEach(function (a) { var k = find(a); (by[k] = by[k] || []).push(a); });
    var list = Object.keys(by).map(function (k) { return by[k].sort(); });
    if (list.length !== 6 || list.some(function (g) { return g.length !== 5; })) return null;
    var known = realDraw(s);   // the real letters: the group that holds the same teams as the real draw
    if (known) {
      var named = {};
      list.forEach(function (g) { Object.keys(known).forEach(function (k) { if (known[k].slice().sort().join() === g.join()) named[k] = known[k]; }); });
      if (Object.keys(named).length === 6) return named;
    }
    var conf = {}; s.teams.forEach(function (t) { conf[t.abbr] = t.conf; });
    var out = {}, n = { East: 0, West: 0 };
    list.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).forEach(function (g) { var c = conf[g[0]] === 'West' ? 'West' : 'East'; out[c[0] + 'ABC'[n[c]++]] = g; });
    return n.East === 3 && n.West === 3 ? out : null;
  }
  function draw(state, s) {
    var groups = {}, seed = hash('cup|' + s.year + '|' + (state.seed || state.created || ''));
    var rnd = function () { seed = hash('r' + seed); return seed / 4294967296; };
    ['East', 'West'].forEach(function (c) {
      var t = s.teams.filter(function (x) { return (x.conf === 'West' ? 'West' : 'East') === c; }).map(function (x) { return x.abbr; });
      if (t.length !== 15) return;
      t.sort(function (a, b) { return strength(state, b) - strength(state, a) || (a < b ? -1 : 1); });
      var g = [[], [], []];
      for (var pot = 0; pot < 5; pot++) {
        var p = t.slice(pot * 3, pot * 3 + 3);
        for (var i = p.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = p[i]; p[i] = p[j]; p[j] = x; }
        p.forEach(function (a, k) { g[k].push(a); });
      }
      g.forEach(function (x, k) { groups[c[0] + 'ABC'[k]] = x; });
    });
    return Object.keys(groups).length === 6 ? groups : null;
  }

  // ---------- setup: groups, and one game for each pair inside a group tagged as a Cup game ----------
  function setup(state, opts) {
    opts = opts || {};
    var s = state.season, CBA = W.CBA;
    if (!s || s.cup || s.cancelled || !s.teams || s.teams.length !== 30) return null;
    var on = CBA && CBA.rules ? CBA.rules(s.year).nbaCup : s.year >= 2024;
    if (!on) return null;
    var rows = opts.real || [];
    var groups = (rows.length && realGroups(s, rows)) || realDraw(s) || draw(state, s);
    if (!groups) return null;
    var D = dates(s.year), nights = cupNights(s.year), realKey = {};
    rows.forEach(function (r) { realKey[r[0] + ':' + r[1] + ':' + r[2]] = r; });
    var nightOf = {};   // abbr -> {date: 1} Cup nights already used by that team
    var mark = function (g, gid, date) { g.cup = gid; [g.home, g.away].forEach(function (a) { (nightOf[a] = nightOf[a] || {})[date] = 1; }); };
    var all = [];
    s.days.forEach(function (d) { d.games.forEach(function (g) { all.push({ g: g, d: d }); }); });
    Object.keys(groups).forEach(function (gid) {
      var t = groups[gid];
      for (var i = 0; i < t.length; i++) for (var j = i + 1; j < t.length; j++) {
        var a = t[i], b = t[j];
        var meet = all.filter(function (x) { return !x.g.cup && !x.g.cupKO && ((x.g.home === a && x.g.away === b) || (x.g.home === b && x.g.away === a)); });
        var pick = meet.find(function (x) { return realKey[x.d.date + ':' + x.g.home + ':' + x.g.away]; })
          || (rows.length ? null : meet.find(function (x) { return nights.indexOf(x.d.date) >= 0; }))
          || (rows.length ? null : meet.find(function (x) { return x.d.date >= D.from && x.d.date <= D.to; }));
        if (pick) { mark(pick.g, gid, pick.d.date); continue; }
        // no meeting on a Cup night: their next unplayed meeting moves to a Cup night both are free
        var mv = meet.find(function (x) { return !x.g.played; });
        var free = function (n) { return isFuture(s, n) && !busy(s, a, n) && !busy(s, b, n) && !(nightOf[a] || {})[n] && !(nightOf[b] || {})[n]; };
        var night = nights.find(free);
        for (var dd = D.from; !night && dd <= D.to; dd = add(dd, 1)) if (free(dd)) night = dd;   // no Cup night free: any November date both are free
        if (!night) continue;
        var to = dayFor(s, night); if (!to) continue;
        var g = mv ? mv.g : { home: a, away: b, id: 'c' + s.year + gid + i + j, played: false, hs: null, as: null };
        if (mv) mv.d.games.splice(mv.d.games.indexOf(mv.g), 1);
        to.games.push(g); mark(g, gid, night);
      }
    });
    s.cup = { year: s.year, groups: groups, stage: 'group', ko: [], champion: null, mvp: null, real: rows.filter(function (r) { return !/group/i.test(r[5] || ''); }) };
    advance(s);
    return s.cup;
  }

  // ---------- tables ----------
  function groupGames(s, gid) {
    var out = [];
    s.days.forEach(function (d) { d.games.forEach(function (g) { if (g.cup === gid) out.push({ g: g, date: d.date }); }); });
    return out;
  }
  function table(s, gid) {
    var c = s.cup, t = c.groups[gid], row = {}, games = groupGames(s, gid);
    t.forEach(function (a) { row[a] = { abbr: a, w: 0, l: 0, pf: 0, pa: 0, left: 0, h2h: {} }; });
    games.forEach(function (x) {
      var g = x.g, h = row[g.home], a = row[g.away];
      if (!h || !a) return;
      if (!g.played) { h.left++; a.left++; return; }
      var hw = g.hs > g.as;
      h.pf += g.hs; h.pa += g.as; a.pf += g.as; a.pa += g.hs;
      (hw ? h : a).w++; (hw ? a : h).l++;
      h.h2h[g.away] = (h.h2h[g.away] || 0) + (hw ? 1 : -1); a.h2h[g.home] = (a.h2h[g.home] || 0) + (hw ? -1 : 1);
    });
    var list = t.map(function (a) { var r = row[a]; r.pd = r.pf - r.pa; r.group = gid; return r; });
    // NBA tiebreakers: record, then head-to-head among all the tied teams, then point differential, then points scored
    var tiedH2H = function (r) { var n = 0; list.forEach(function (o) { if (o !== r && o.w === r.w) n += r.h2h[o.abbr] || 0; }); return n; };
    list.forEach(function (r) { r.tie = tiedH2H(r); });
    list.sort(function (x, y) { return y.w - x.w || y.tie - x.tie || y.pd - x.pd || y.pf - x.pf || (x.abbr < y.abbr ? -1 : 1); });
    list.forEach(function (r, i) { r.rank = i + 1; });
    return list;
  }
  var better = function (x, y) { return y.w - x.w || y.pd - x.pd || y.pf - x.pf || (x.abbr < y.abbr ? -1 : 1); };
  // the eight: in each conference the three group winners (seeded by record) and the best runner-up
  function qualifiers(s) {
    var out = {};
    ['E', 'W'].forEach(function (c) {
      var tabs = ['A', 'B', 'C'].map(function (k) { return table(s, c + k); });
      var winners = tabs.map(function (t) { return t[0]; }).sort(better);
      var wild = tabs.map(function (t) { return t[1]; }).sort(better)[0];
      out[c] = winners.concat([wild]).map(function (r, i) { return { abbr: r.abbr, seed: i + 1, wild: i === 3, group: r.group, w: r.w, l: r.l, pd: r.pd }; });
    });
    return out;
  }
  function groupDone(s) { return Object.keys(s.cup.groups).every(function (gid) { return groupGames(s, gid).every(function (x) { return x.g.played; }); }); }

  // ---------- knockouts ----------
  // a quarterfinal or semifinal counts, so the two teams give up a later regular game: their own next meeting, or
  // (when they do not meet again) one game each against two other teams, who then play each other instead
  function futureGames(s, abbr, not) {
    var out = [];
    for (var i = (s.day || 0) + 1; i < s.days.length; i++) s.days[i].games.forEach(function (g) {
      if (!g.played && !g.cup && !g.cupKO && !g.series && !g.playIn && (g.home === abbr || g.away === abbr) && !(not && (g.home === not || g.away === not))) out.push({ g: g, d: s.days[i] });
    });
    return out;
  }
  function drop(x) { x.d.games.splice(x.d.games.indexOf(x.g), 1); }
  function balance(s, a, b) {
    var meet = futureGames(s, a).find(function (x) { return x.g.home === b || x.g.away === b; });
    if (meet) { drop(meet); return true; }
    var ga = futureGames(s, a, b), gb = futureGames(s, b, a);
    for (var i = 0; i < ga.length; i++) {
      var X = ga[i].g.home === a ? ga[i].g.away : ga[i].g.home;
      for (var j = 0; j < gb.length; j++) {
        var Y = gb[j].g.home === b ? gb[j].g.away : gb[j].g.home;
        if (X === Y) continue;
        var from = ga[i].d.date > gb[j].d.date ? ga[i].d.date : gb[j].d.date, gx = ga[i].g, gy = gb[j].g, to = null;
        drop(ga[i]); drop(gb[j]);
        for (var k = 0; k < 40 && !to; k++) { var dt = add(from, k); if (!busy(s, X, dt) && !busy(s, Y, dt)) to = dt; }
        var day = to && (s.days[dayIndex(s, to)] || dayFor(s, to));
        if (!day) { ga[i].d.games.push(gx); gb[j].d.games.push(gy); continue; }
        day.games.push({ home: X, away: Y, id: gx.id + 'x', played: false, hs: null, as: null });
        return true;
      }
    }
    return false;
  }
  function koGame(s, round, key, hi, lo, date) {
    var c = s.cup;
    var g = { home: hi, away: lo, id: 'c' + s.year + round + key, played: false, hs: null, as: null, cupKO: round };
    var real = (c.real || []).find(function (r) { return (r[1] === hi && r[2] === lo) || (r[1] === lo && r[2] === hi); });
    var cur = s.days[s.day || 0];
    if (real && cur && real[0] < cur.date) {   // a start-today league: this game is already played, with its real score
      g.home = real[1]; g.away = real[2]; g.real = true;
      var past = s.days[dayIndex(s, real[0])] || s.days[Math.max(0, (s.day || 0) - 1)];
      past.games.push(g);
      if (W.ENGINE && W.ENGINE.recordScore) W.ENGINE.recordScore(s, g, real[3], real[4]); else { g.played = true; g.hs = real[3]; g.as = real[4]; }
    } else {
      if (cur && date < cur.date) date = cur.date;
      var d = null;
      for (var k = 0; k < 10 && !d; k++) {
        var dt = add(date, k);
        if (!clearDate(s, hi, dt) || !clearDate(s, lo, dt)) continue;
        d = dayFor(s, dt) || (s.days[dayIndex(s, dt)]);
      }
      if (!d) d = dayFor(s, add(date, 10)) || s.days[s.days.length - 1];
      d.games.push(g);
    }
    if (round !== 'final') balance(s, hi, lo);
    return { key: key, round: round, home: g.home, away: g.away, id: g.id };
  }
  function koResult(s, m) {
    var g = null;
    s.days.some(function (d) { return d.games.some(function (x) { if (x.id === m.id) { g = x; return true; } return false; }); });
    if (!g || !g.played) return null;
    return { winner: g.hs > g.as ? g.home : g.away, loser: g.hs > g.as ? g.away : g.home, hs: g.hs, as: g.as, home: g.home, away: g.away };
  }
  // moves the Cup forward when a round is complete: groups -> quarterfinals -> semifinals -> final -> champion
  function advance(s) {
    var c = s && s.cup; if (!c) return;
    var D = dates(s.year);
    for (var guard = 0; guard < 4; guard++) {
      if (c.stage === 'group') {
        if (!groupDone(s)) return;
        var q = qualifiers(s); c.qualified = q;
        c.ko = [[koGame(s, 'qf', 'E1', q.E[0].abbr, q.E[3].abbr, D.qf.E1 || D.qf1), koGame(s, 'qf', 'E2', q.E[1].abbr, q.E[2].abbr, D.qf.E2 || D.qf1),
          koGame(s, 'qf', 'W1', q.W[0].abbr, q.W[3].abbr, D.qf.W1 || D.qf2), koGame(s, 'qf', 'W2', q.W[1].abbr, q.W[2].abbr, D.qf.W2 || D.qf2)]];
        c.stage = 'qf'; continue;
      }
      var round = c.ko[c.ko.length - 1], res = round.map(function (m) { return koResult(s, m); });
      if (res.some(function (r) { return !r; })) return;
      var seedOf = function (a) { var all = c.qualified.E.concat(c.qualified.W), x = all.find(function (z) { return z.abbr === a; }); return x ? x.seed + (x.wild ? 0.5 : 0) : 9; };
      var order = function (a, b) { return seedOf(a) <= seedOf(b) ? [a, b] : [b, a]; };
      if (c.stage === 'qf') {
        var e = order(res[0].winner, res[1].winner), w = order(res[2].winner, res[3].winner);
        c.ko.push([koGame(s, 'sf', 'E', e[0], e[1], D.sf), koGame(s, 'sf', 'W', w[0], w[1], D.sf2)]);
        c.stage = 'sf'; continue;
      }
      if (c.stage === 'sf') {
        var f = order(res[0].winner, res[1].winner);
        c.ko.push([koGame(s, 'final', 'F', f[0], f[1], D.fin)]);
        c.stage = 'final'; continue;
      }
      if (c.stage === 'final') {
        c.champion = res[0].winner; c.runnerUp = res[0].loser; c.stage = 'done';
        c.mvp = mvpOf(s, c.champion);
        return;
      }
      return;
    }
  }
  function mvpOf(s, abbr) {   // the champion's best knockout player (season.cupStats keeps each line's team)
    var best = null, score = -1, cs = s.cupStats || {};
    Object.keys(cs).forEach(function (id) {
      var x = cs[id]; if (!x || x.team !== abbr) return;
      var v = (x.pts || 0) + 0.8 * ((x.oreb || 0) + (x.dreb || 0)) + (x.ast || 0) + (x.stl || 0) + (x.blk || 0);
      if (v > score) { score = v; best = id; }
    });
    return best;
  }
  function onResult(season, g) { if (season && season.cup && (g.cup || g.cupKO)) advance(season); }

  // what the UI needs: the next unplayed Cup game day index, the user's Cup games
  function nextCupDay(s) {
    for (var i = s.day || 0; i < s.days.length; i++) if (s.days[i].games.some(function (g) { return (g.cup || g.cupKO) && !g.played; })) return i;
    return -1;
  }

  var CUP = { setup: setup, table: table, groupGames: groupGames, qualifiers: qualifiers, groupDone: groupDone, advance: advance, onResult: onResult,
    koResult: koResult, nextCupDay: nextCupDay, dates: dates };
  root.CUP = CUP;
  if (typeof module !== 'undefined' && module.exports) module.exports = CUP;
})(typeof window !== 'undefined' ? window : this);
