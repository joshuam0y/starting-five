// 2K13 Association: head coaches (window.COACH).
// Classic script, plain JS, no libraries. Also module.exports under Node.
// Data comes from data/coaches.js (window.COACHES). Coaches live in state.coaches = { [id]: Coach },
// and each team points at its coach with team.coach = coachId (contract-v2).
(function (root) {
  'use strict';

  var MAX_EFFECT = 0;      // coaches are cosmetic: no gameplay effect

  function oldData() {
    if (typeof window !== 'undefined' && window.COACH_OLD) return window.COACH_OLD;
    if (root && root.COACH_OLD) return root.COACH_OLD;
    if (typeof require === 'function') { try { return require('../data/coach-old.js'); } catch (e) { /* ignore */ } }
    return null;
  }
  function data() {
    if (typeof window !== 'undefined' && window.COACHES) return window.COACHES;
    if (root && root.COACHES) return root.COACHES;
    if (typeof require === 'function') { try { return require('../data/coaches.js'); } catch (e) { /* ignore */ } }
    return { start: [], pool: [], startByTeam: {}, firstNames: ['Sam'], lastNames: ['Coach'] };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }
  function rngOf(r) { return typeof r === 'function' ? r : Math.random; }
  function yearOf(state) { return (state && state.year) || 2013; }

  function ovr(c) {
    if (!c) return 0;
    return Math.round(0.3 * c.offense + 0.3 * c.defense + 0.2 * c.development + 0.2 * c.motivation);
  }
  function age(c, year) { return c && c.born ? year - c.born : 50; }

  function makeCoach(src, status) {
    var c = copy(src);
    c.status = status;                 // "employed" | "free" | "retired"
    c.team = status === 'employed' ? src.team : null;
    c.hiredYear = status === 'employed' ? (src.since || 2013) : null;
    c.available = src.available || 1900;
    c.seasons = [];                    // [{ year, team, w, l }]
    c.firedYears = [];
    // No stored overall: it is shown through COACH.ovr(c) only, so no other module can turn it into
    // a gameplay effect (mood and free agency read coach.ovr when it exists).
    delete c.ovr;
    return c;
  }

  // Builds state.coaches and sets team.coach for every team. Safe to call more than once.
  function init(state) {
    if (!state) return state;
    var d = data();
    var early = !!state.coaches && +state.startYear !== 2013 && !!state.startYear;
    // a save started before 2003-04 with the 2012-13 coaches (before data/coach-old.js): the real coaches of the
    // season it is in, once
    if (state.coaches && +state.startYear < 2004 && +state.year < 2004 && state.coachOld !== 2 && oldData()) {
      Object.keys(state.teams || {}).forEach(function (a) { state.teams[a].coach = null; });
      state.coaches = null;
      if (startCoaches(state, d, +state.year)) early = true;
    }
    if (state.coaches && +state.startYear < 2004) state.coachOld = 2;
    if (!state.coaches) {
      early = startCoaches(state, d);
      if (!early) {
        state.coaches = {};
        d.start.forEach(function (c) { state.coaches[c.id] = makeCoach(c, 'employed'); });
        d.pool.forEach(function (c) { state.coaches[c.id] = makeCoach(c, 'free'); });
      }
    }
    Object.keys(state.coaches).forEach(function (k) { if (state.coaches[k]) delete state.coaches[k].ovr; }); // older saves
    var teams = state.teams || {};
    Object.keys(teams).forEach(function (abbr) {
      var t = teams[abbr];
      if (t.coach && state.coaches[t.coach]) return;
      var id = early ? null : d.startByTeam[abbr] || d.startByTeam[{ NOP: 'NOH', CHH: 'CHA' }[abbr]];
      if (id && state.coaches[id] && state.coaches[id].status !== 'retired' &&
          (!state.coaches[id].team || state.coaches[id].team === abbr)) {
        place(state, abbr, id, state.coaches[id].hiredYear || yearOf(state));
      } else {
        var best = available(state, yearOf(state))[0] || generate(state, yearOf(state), Math.random);
        place(state, abbr, best.id, yearOf(state));
      }
    });
    return state;
  }

  // A league that opens in another season than 2012-13: that season's real opening-night coaches get the jobs,
  // every coach who was hired later in real life becomes available from that season, and titles count only
  // those won before the start.
  function openingCoaches(d, H, Y, byName) {
    if (d.openByYear && d.openByYear[Y]) return d.openByYear[Y];
    if (!H[Y]) return null;
    var open = {}, nameAt = function (y, a) { return H[y] && (H[y][a] || (a === 'OKC' && H[y].SEA)); };
    Object.keys(H[Y]).forEach(function (a) {
      var c = byName[H[Y][a]];
      if (!c) return;
      var y = Y;
      while (y > 2004 && nameAt(y - 1, a) === H[Y][a]) y--;
      if (y === 2013 && c.since && c.team === a) y = Math.min(y, c.since);
      if (y === 2004 && d.openByYear && d.openByYear[2004] && d.openByYear[2004][a]) y = d.openByYear[2004][a].since;
      open[a] = { id: c.id, since: y };
    });
    return open;
  }
  function startCoaches(state, d, atYear) {
    var Y = atYear || +state.startYear;
    if (!Y || Y === 2013) return false;
    var H = (typeof window !== 'undefined' && window.COACH_HISTORY) || (root && root.COACH_HISTORY) || {};
    var all = {}, byName = {}, next = {};
    d.start.concat(d.early || [], d.pool).forEach(function (c) { if (!all[c.id]) { all[c.id] = c; byName[c.name] = c; } });
    var seen = function (id, y) { if (id && (!next[id] || y < next[id])) next[id] = y; };
    // before 2003-04 (data/coach-old.js): that season's real opening-night coaches, and every real coach of the
    // years after it, available from his first season on a bench
    var O = Y < 2004 ? oldData() : null, open = null, oldTitles = {};
    if (O && O.open && O.open[Y]) {
      Object.keys(O.coaches).forEach(function (id) {
        var r = O.coaches[id], yrs = r[5] || [], last = Math.max.apply(null, yrs.concat([0]));
        if (all[id]) { if (all[id].last != null && all[id].last < last) all[id] = Object.assign(copy(all[id]), { last: last }); }
        else { all[id] = { id: id, name: r[0], offense: r[1], defense: r[2], development: r[3], motivation: r[4], last: last >= 2003 ? null : last }; byName[r[0]] = all[id]; }
        yrs.forEach(function (y) { if (y > Y) seen(id, y); });
      });
      open = {};
      Object.keys(O.open[Y]).forEach(function (a) { var o = O.open[Y][a]; if (all[o[0]]) open[a] = { id: o[0], since: o[1] }; });
      oldTitles = O.titles || {};
    } else open = openingCoaches(d, H, Y, byName);
    if (!open) return false;
    Object.keys(H).forEach(function (k) {
      if (!/^\d{4}$/.test(k) || +k <= Y) return;
      Object.keys(H[k]).forEach(function (a) { var c = byName[H[k][a]]; if (c) seen(c.id, +k); });
    });
    // a later hire, interim jobs included (an interim head coach was still not on a bench before that season)
    (H.changes || []).forEach(function (c) { if (+c.season > Y && byName[c['in']] && (!c.interim || O)) seen(byName[c['in']].id, +c.season); });
    var hired = {};
    Object.keys(open).forEach(function (a) { hired[open[a].id] = a; });
    state.coaches = {};
    Object.keys(all).forEach(function (id) {
      var src = copy(all[id]), won = ((d.titleYears || {})[src.name] || []).concat(oldTitles[src.name] || []);
      src.titles = won.filter(function (t, i) { return t < Y && won.indexOf(t) === i; }).length;
      if (!src.titles) delete src.titles;
      if (hired[id]) {
        src.team = hired[id]; src.since = open[hired[id]].since; delete src.available;
        state.coaches[id] = makeCoach(src, 'employed');
      } else {
        delete src.team; delete src.since;
        src.available = next[id] ? Math.min(next[id], src.available || 9999) : src.available || 1900;
        // a league before 2003-04: a coach with no season on a bench up to then waits for the modern era
        if (O && !next[id] && !(O.coaches[id] && O.coaches[id][5].some(function (y) { return y <= Y; }))) src.available = Math.max(src.available, 2004);
        // done coaching in real life before the start: retired
        state.coaches[id] = makeCoach(src, src.last != null && src.last < Y && !next[id] ? 'retired' : 'free');
      }
    });
    Object.keys(open).forEach(function (a) {
      if (state.teams && state.teams[a] && state.coaches[open[a].id]) place(state, a, open[a].id, open[a].since);
    });
    return true;
  }

  function place(state, abbr, id, year) {
    var c = state.coaches[id];
    c.status = 'employed'; c.team = abbr; c.hiredYear = year;
    if (state.teams && state.teams[abbr]) state.teams[abbr].coach = id;
  }

  function of(state, abbr) {
    if (!state || !state.coaches) return null;
    var t = state.teams && state.teams[abbr];
    var id = t && t.coach;
    if (id && state.coaches[id]) return state.coaches[id];
    var found = null;
    Object.keys(state.coaches).forEach(function (k) {
      var c = state.coaches[k];
      if (!found && c.status === 'employed' && c.team === abbr) found = c;
    });
    return found;
  }

  // Coaches are cosmetic: names, records and hiring for display only. They have no effect on games,
  // development or morale, and neither does the team budget. effect() stays for callers and is always neutral.
  function effect() {
    return { offense: 0, defense: 0, development: 0, morale: 0 };
  }

  // Free coaches who can be hired this year, best first.
  function available(state, year) {
    year = year || yearOf(state);
    if (!state || !state.coaches) return [];
    return Object.keys(state.coaches).map(function (k) { return state.coaches[k]; }).filter(function (c) {
      return c.status === 'free' && (c.available || 0) <= year;
    }).sort(function (a, b) { return ovr(b) - ovr(a); });
  }

  function log(state, text, ids) {
    if (!state.transactions) return;
    state.transactions.push({ year: yearOf(state), day: state.day || 0, type: 'coach', text: text, ids: ids || [] });
  }

  function teamName(state, abbr) {
    var t = state.teams && state.teams[abbr];
    return t && t.name ? (t.city ? t.city + ' ' : '') + t.name : abbr;
  }

  function fire(state, abbr) {
    var c = of(state, abbr);
    if (!c) return { ok: false, reason: 'No head coach to fire.' };
    if (abbr === state.userTeam && !state._aiFiring) state.userCoachYear = yearOf(state);
    c.status = 'free'; c.team = null; c.hiredYear = null;
    c.firedYears.push(yearOf(state));
    if (state.teams && state.teams[abbr]) state.teams[abbr].coach = null;
    log(state, 'The ' + teamName(state, abbr) + ' fired head coach ' + c.name + '.', [c.id]);
    return { ok: true, coach: c.id };
  }

  function hire(state, abbr, coachId) {
    var c = state.coaches && state.coaches[coachId];
    if (!c) return { ok: false, reason: 'Unknown coach.' };
    if (c.status === 'retired') return { ok: false, reason: c.name + ' has retired.' };
    if (c.status === 'employed' && c.team !== abbr) return { ok: false, reason: c.name + ' is under contract with ' + c.team + '.' };
    if ((c.available || 0) > yearOf(state)) return { ok: false, reason: c.name + ' is not available yet.' };
    if (abbr === state.userTeam) state.userCoachYear = yearOf(state);
    var cur = of(state, abbr);
    if (cur && cur.id === coachId) return { ok: true, coach: coachId };
    if (cur) fire(state, abbr);
    place(state, abbr, coachId, yearOf(state));
    log(state, 'The ' + teamName(state, abbr) + ' hired ' + c.name + ' as head coach.', [c.id]);
    return { ok: true, coach: coachId };
  }

  // Adds each coach's regular season record from state.season.standings (once per year).
  function recordSeason(state) {
    if (!state || !state.coaches || !state.season || !state.season.standings) return;
    var year = state.season.year || yearOf(state);
    Object.keys(state.season.standings).forEach(function (abbr) {
      var c = of(state, abbr), s = state.season.standings[abbr];
      if (!c || !s) return;
      if (c.seasons.some(function (x) { return x.year === year; })) return;
      c.seasons.push({ year: year, team: abbr, w: s.w || 0, l: s.l || 0 });
    });
  }

  function tenure(state, c) { return c.hiredYear ? yearOf(state) - c.hiredYear + 1 : 0; }

  // Team strength from the roster (top eight overalls), used for expectations.
  function rosterStrength(state, abbr) {
    var list = [];
    var ps = state.players || {};
    Object.keys(ps).forEach(function (id) {
      var p = ps[id];
      if (p && p.team === abbr && !p.retired && !p.gleague) list.push(p.ovr || 0);
    });
    list.sort(function (a, b) { return b - a; });
    var top = list.slice(0, 8);
    if (!top.length) return 0;
    var w = [1.4, 1.3, 1.2, 1.1, 1, 0.8, 0.6, 0.5], s = 0, ws = 0;
    top.forEach(function (v, i) { s += v * w[i]; ws += w[i]; });
    return s / ws;
  }

  function expectedPct(state, abbr) {
    var teams = Object.keys((state.season && state.season.standings) || state.teams || {});
    if (!teams.length) return 0.5;
    var strength = teams.map(function (a) { return { a: a, s: rosterStrength(state, a) }; });
    strength.sort(function (x, y) { return y.s - x.s; });
    var rank = 0;
    strength.forEach(function (x, i) { if (x.a === abbr) rank = i; });
    return 0.72 - 0.44 * rank / Math.max(1, teams.length - 1);
  }

  function pickCoachFor(state, abbr, rng) {
    var list = available(state, yearOf(state));
    if (list.length < 3) { generate(state, yearOf(state), rng); list = available(state, yearOf(state)); }
    var t = state.teams && state.teams[abbr];
    var rebuild = t && t.direction === 'rebuild';
    var best = null, bestV = -1e9;
    list.forEach(function (c) {
      if (c.firedYears.indexOf(yearOf(state)) >= 0 && list.length > 3) return;   // not the one just let go
      var v = ovr(c) + (rebuild ? (c.development - 75) * 0.4 : (c.offense + c.defense - 150) * 0.2) + rng() * 6;
      if (c.seasons.some(function (x) { return x.team === abbr; }) && list.length > 3) v -= 8;
      if (v > bestV) { bestV = v; best = c; }
    });
    return best || generate(state, yearOf(state), rng);
  }

  // After the regular season: AI teams with bad or disappointing seasons may change coaches.
  // Returns [{ team, fired, hired }].
  function hist() { return (typeof window !== 'undefined' && window.COACH_HISTORY) || (root && root.COACH_HISTORY) || null; }
  // Real coaching history (data/coach-history.js): while the save is in the seasons the data covers, every
  // bench follows real life: each season's opening-night coach and the real mid-season changes on their
  // dates. The user's team too, unless he hired or fired his own coach that season.
  function realSync(state, date) {
    var H = hist();
    if (!H || !state || !state.coaches || !state.teams) return 0;
    var y = yearOf(state), open = H[y];
    if (!open) return 0;
    var byName = {};
    Object.keys(state.coaches).forEach(function (id) { byName[state.coaches[id].name] = state.coaches[id]; });
    var done = state.coachReal = state.coachReal || {}, n = 0;
    var find = function (name) {
      if (byName[name]) return byName[name];
      // an interim or a coach the lists do not have: a plain record so the bench is right
      var id = (H.ids && H.ids[name]) || 'real-' + String(name).toLowerCase().replace(/[^a-z]+/g, '');
      state.coaches[id] = makeCoach({ id: id, name: name, born: 1965, offense: 62, defense: 62, development: 62, motivation: 62, last: y }, 'free');
      byName[name] = state.coaches[id];
      return state.coaches[id];
    };
    var put = function (abbr, name, note) {
      if (abbr === state.userTeam && state.userCoachYear === y) return;
      var c = find(name), cur = of(state, abbr);
      if (cur && cur.id === c.id) return;
      if (cur) { cur.status = 'free'; cur.team = null; cur.hiredYear = null; state.teams[abbr].coach = null; }
      if (c.status === 'employed' && c.team && c.team !== abbr && state.teams[c.team]) state.teams[c.team].coach = null;
      place(state, abbr, c.id, y);
      if (note) log(state, note, [c.id]);
      n++;
    };
    var team = function (a) { return state.teams[a] ? a : a === 'SEA' && state.teams.OKC ? 'OKC' : a === 'OKC' && state.teams.SEA ? 'SEA' : null; };
    if (!done['open' + y]) {
      done['open' + y] = true;
      Object.keys(open).forEach(function (a) { var t = team(a); if (t) put(t, open[a], null); });
    }
    if (date) (H.changes || []).forEach(function (c, i) {
      if (+c.season !== y || c.date > date || done['c' + i]) return;
      done['c' + i] = true;
      var t = team(c.team);
      if (t) put(t, c['in'], 'The ' + teamName(state, t) + ' replace ' + c.out + ' with ' + c['in'] + (c.interim ? ' (interim)' : '') + '.');
    });
    return n;
  }

  function aiChanges(state, rng) {
    rng = rngOf(rng);
    if (!state || !state.coaches) return [];
    recordSeason(state);
    var Hh = hist();
    if (Hh && Hh[yearOf(state) + 1]) return [];   // next season's real benches come from the data (realSync)
    var changes = [];
    var st = (state.season && state.season.standings) || {};
    Object.keys(st).forEach(function (abbr) {
      if (abbr === state.userTeam) return;
      var c = of(state, abbr);
      if (!c) return;
      var s = st[abbr], g = (s.w || 0) + (s.l || 0);
      if (!g) return;
      var pct = s.w / g;
      var gap = expectedPct(state, abbr) - pct;             // positive = underachieved
      var p = 0;
      if (pct < 0.3) p += 0.35; else if (pct < 0.4) p += 0.2; else if (pct < 0.5) p += 0.06;
      if (gap > 0.15) p += 0.3; else if (gap > 0.08) p += 0.15;
      var ten = tenure(state, c);
      if (ten <= 1) p *= 0.3; else if (ten === 2) p *= 0.7;
      if (ovr(c) >= 88) p *= 0.4;
      var prev = c.seasons.filter(function (x) { return x.team === abbr && x.year < (state.season.year || yearOf(state)); });
      var last = prev[prev.length - 1];
      if (last && last.w / Math.max(1, last.w + last.l) < 0.4 && pct < 0.4) p += 0.15;   // hot seat
      if (pct >= 0.6 && gap < 0.05) p = 0.01;
      if (rng() < clamp(p, 0, 0.85)) {
        var old = c.id;
        fire(state, abbr);
        var next = pickCoachFor(state, abbr, rng);
        place(state, abbr, next.id, yearOf(state) + 1);
        log(state, 'The ' + teamName(state, abbr) + ' hired ' + next.name + ' as head coach.', [next.id]);
        changes.push({ team: abbr, fired: old, hired: next.id });
      }
    });
    return changes;
  }

  // Makes a fictional coach (used from 2027 on, or when the free pool runs dry).
  function generate(state, year, rng) {
    rng = rngOf(rng);
    var d = data();
    state.coaches = state.coaches || {};
    var n = 0, id;
    do { id = 'fic' + year + '-' + (n++); } while (state.coaches[id]);
    var fn = d.firstNames[Math.floor(rng() * d.firstNames.length)];
    var ln = d.lastNames[Math.floor(rng() * d.lastNames.length)];
    function r() { return Math.round(52 + rng() * 34); }
    var c = makeCoach({ id: id, name: fn + ' ' + ln, born: year - 38 - Math.floor(rng() * 16),
      offense: r(), defense: r(), development: r(), motivation: r(), available: year, last: null, fictional: true }, 'free');
    state.coaches[id] = c;
    return c;
  }

  // Offseason step: retirements, new fictional coaches after 2026, and vacancies filled.
  function offseason(state, rng) {
    rng = rngOf(rng);
    init(state);
    var year = yearOf(state);
    Object.keys(state.coaches).forEach(function (k) {
      var c = state.coaches[k];
      if (c.status === 'retired') return;
      var a = age(c, year);
      var pastReal = c.last != null && year > c.last + 1;
      if (c.status === 'free' && (pastReal || a >= 72) && rng() < 0.6) c.status = 'retired';
      else if (c.status === 'employed' && ((a >= 76 && rng() < 0.5) || (c.last != null && !c.fictional && year > c.last + 3 && rng() < 0.35))) {
        var abbr = c.team; fire(state, abbr); c.status = 'retired';
      }
    });
    if (year >= 2026) {
      // after the real coaching pool ends, a couple of new fictional names enter every offseason
      var free = available(state, year + 1).length;
      for (var i = 0; i < Math.max(2, 8 - free); i++) generate(state, year + 1, rng);
    }
    var filled = [];
    Object.keys(state.teams || {}).forEach(function (abbr) {
      if (of(state, abbr) || abbr === state.userTeam) return;
      var next = pickCoachFor(state, abbr, rng);
      place(state, abbr, next.id, year + 1);
      filled.push({ team: abbr, fired: null, hired: next.id });
    });
    return filled;
  }

  function record(c) {
    var w = 0, l = 0;
    (c && c.seasons || []).forEach(function (s) { w += s.w; l += s.l; });
    return { w: w, l: l };
  }

  // The team's head coaches, newest first, as stints: { name, from, to, interim, note } (season-ending
  // years). Real coaches from data/coach-history.js up to today (mid-season changes only once they
  // happened in this save's calendar), then the save's own coach for seasons past the data.
  function history(state, abbr, opts) {
    opts = opts || {};
    var H = opts.hist || (typeof window !== 'undefined' && window.COACH_HISTORY) || (root && root.COACH_HISTORY);
    var year = +(state && state.year) || 2013, today = opts.today || '';
    var seq = [];
    // a league that started before 2003-04 has its own history: the coaches of this save, season by season
    if (state && +state.startYear < 2004 && state.coaches) {
      var byYear = {};
      Object.keys(state.coaches).forEach(function (k) { var c = state.coaches[k]; (c.seasons || []).forEach(function (x) { if (x.team === abbr) byYear[x.year] = c.name; }); });
      var cur0 = of(state, abbr);
      if (cur0 && cur0.name) byYear[year] = cur0.name;
      Object.keys(byYear).map(Number).sort(function (a, b) { return a - b; }).forEach(function (y) { seq.push({ season: y, name: byYear[y] }); });
      H = null;
    }
    if (H) for (var y = 2004; y <= year; y++) {
      var open = H[y] && (H[y][abbr] || (abbr === 'OKC' && H[y].SEA));
      if (!open) continue;
      seq.push({ season: y, name: open });
      (H.changes || []).filter(function (c) { return c.team === abbr && +c.season === y && (y < year || !today || c.date <= today); })
        .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
        .forEach(function (c) { seq.push({ season: y, name: c['in'], interim: !!c.interim, note: 'replaced ' + c.out + (c.outRecord ? ' (' + c.outRecord + ')' : '') }); });
    }
    // past the real data: the save's own coach
    var dataYears = H ? Object.keys(H).filter(function (k) { return /^\d{4}$/.test(k); }).map(Number) : [];
    var lastData = dataYears.length ? Math.max.apply(null, dataYears) : 0, cur = of(state, abbr);
    if (H && year > lastData && cur && cur.name && (!seq.length || seq[seq.length - 1].name !== cur.name)) seq.push({ season: year, name: cur.name });
    var stints = [];
    seq.forEach(function (e) {
      var last = stints[stints.length - 1];
      if (last && last.name === e.name) { last.to = e.season; if (!e.interim) last.interim = false; return; }
      stints.push({ name: e.name, from: e.season, to: e.season, interim: !!e.interim, note: e.note || '' });
    });
    return stints.reverse();
  }

  // Retired players who become coaches (Chris Paul, a point guard who ran every huddle): each summer a few smart,
  // decorated veterans who retired in the last eight years join the free coaching pool, sharper the higher their IQ.
  function playersToCoaches(state, rng) {
    rng = rngOf(rng);
    if (!state || !state.players || !state.coaches) return [];
    var Y = yearOf(state), out = [];
    var cands = Object.keys(state.players).map(function (id) { return state.players[id]; }).filter(function (p) {
      if (!p || !p.retired || !p.attrs || state.coaches['pc-' + p.id]) return false;
      var a = p.age || 0, since = Y - (p.retiredYear || Y);
      var iq = ((+p.attrs.oiq || 50) + (+p.attrs.diq || 50)) / 2, pg = /^PG/.test(String(p.pos || ''));
      return a >= 36 && a <= 52 && since >= 1 && since <= 8 && (iq >= 82 || (pg && iq >= 76) || (p.awards || []).length >= 4);
    }).sort(function (x, y) { return (y.attrs.oiq + y.attrs.diq) - (x.attrs.oiq + x.attrs.diq); });
    cands.forEach(function (p) {
      if (out.length >= 2 || rng() > 0.18) return;
      var oi = +p.attrs.oiq || 60, di = +p.attrs.diq || 60, pg = /^PG/.test(String(p.pos || ''));
      var c = makeCoach({ id: 'pc-' + p.id, name: p.name, born: Y - (p.age || 40), offense: clamp(Math.round(45 + (oi - 60) * 0.8 + (pg ? 6 : 0) + rng() * 8), 45, 92),
        defense: clamp(Math.round(45 + (di - 60) * 0.8 + rng() * 8), 45, 92), development: clamp(Math.round(55 + rng() * 25), 45, 88),
        motivation: clamp(Math.round(55 + Math.min(20, (p.awards || []).length * 2) + rng() * 10), 45, 92), available: Y, formerPlayer: p.id }, 'free');
      state.coaches[c.id] = c;
      out.push(c);
      log(state, p.name + ' begins his coaching career and is available for head coaching jobs.', [p.id]);
    });
    return out;
  }

  var COACH = {
    playersToCoaches: playersToCoaches,
    history: history,
    realSync: realSync,
    init: init,
    ovr: ovr,
    of: of,
    effect: effect,
    available: available,
    hire: hire,
    fire: fire,
    recordSeason: recordSeason,
    aiChanges: aiChanges,
    offseason: offseason,
    generate: generate,
    record: record,
    expectedPct: expectedPct,
    MAX_EFFECT: MAX_EFFECT
  };

  if (typeof window !== 'undefined') window.COACH = COACH;
  else if (root) root.COACH = COACH;
  if (typeof module !== 'undefined' && module.exports) module.exports = COACH;
})(typeof self !== 'undefined' ? self : this);
