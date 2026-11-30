// Storylines (window.STORIES): the season's drama around the games. Plain JS, classic script, module.exports under Node.
//   Player drama: an unhappy star's complaint gets real choices (js/mood.js pushes it), a bench player wants minutes,
//     two teammates feud. Promises are remembered and checked later.
//   Rivalries: close games and playoff meetings build heat between two teams; a rivalry gets named, grudge matches get news.
//   Legacy: a great veteran announces his farewell season (he retires after it), and an MVP ladder runs twice a season.
//   Front office: an owner unhappy with a losing team (or a contender that is not contending) puts the user on notice.
// Realistic pace: at most four choice pop-ups a season for the user, three weeks apart; the rest is news.
// state.stories = { rivals: {"A|B": {heat, named}}, told: {}, lastEvent, count: {year: n}, promises: [], scanned, owner }
(function (root) {
  'use strict';
  var W = root;
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rngOf(state, tag) { var a = hash((state.rngSeed || 1) + ':story:' + tag); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function S(state) {
    var s = state.stories || (state.stories = {});
    s.rivals = s.rivals || {}; s.told = s.told || {}; s.count = s.count || {}; s.promises = s.promises || [];
    if (s.lastEvent == null) s.lastEvent = -99;
    return s;
  }
  function day(state) { return state.season ? state.season.day || 0 : 0; }
  function dateOf(state) { var d = state.season && state.season.days && state.season.days[day(state)]; return d ? d.date : ''; }
  function news(state, headline, body, ids, type) {
    state.news = state.news || [];
    state.news.unshift({ year: state.year, day: state.day || 0, headline: headline, body: body || '', ids: ids || [], type: type || 'league' });
    if (state.news.length > 300) state.news.length = 300;
  }
  function name(state, a) { var t = state.teams && state.teams[a]; return t ? t.name || a : a; }
  function line(state, id) {
    var t = state.season && state.season.playerStats && state.season.playerStats[id];
    if (!t || !t.g) return null;
    var reb = t.reb != null ? t.reb : (t.oreb || 0) + (t.dreb || 0);
    return { g: t.g, mpg: (t.min || 0) / t.g, ppg: (t.pts || 0) / t.g, rpg: reb / t.g, apg: (t.ast || 0) / t.g };
  }
  function roster(state, a) { return Object.keys(state.players).map(function (id) { return state.players[id]; }).filter(function (p) { return p && p.team === a && !p.retired && !p.gleague; }); }
  function rec(state, a) { var st = state.season && state.season.standings && state.season.standings[a]; return st || { w: 0, l: 0 }; }
  function pct(r) { return r.w + r.l ? r.w / (r.w + r.l) : 0.5; }
  function grp(p) { var t = String(p.pos || '').toUpperCase().split(/[-\/ ]/)[0]; return t === 'PG' || t === 'SG' ? 'G' : t === 'C' || t === 'PF' ? 'B' : 'W'; }
  function mood(p, d) { p.mood = clamp(Math.round((typeof p.mood === 'number' ? p.mood : 60) + d), 0, 100); }
  function popupsOn(state) { var a = state.settings && state.settings.auto; return !(a && a.storyPopups === false); }
  function canAsk(state) { var s = S(state); if (!popupsOn(state)) return false; return (s.count[state.year] || 0) < 4 && day(state) - s.lastEvent >= 21; }
  function ask(state, ev) { var s = S(state); s.lastEvent = day(state); s.count[state.year] = (s.count[state.year] || 0) + 1; ev.story = true; ev.year = state.year; state.events.push(ev); }
  function allStars(p) { return ((W.AWARDS_PRIOR && W.AWARDS_PRIOR[p.id]) || []).concat(p.awards || []).filter(function (a) { return a && a.award === 'All-Star'; }).length; }

  // ---------------------------------------------------------------------------
  // Rivalries: heat from close games and playoff meetings, cooling 25 percent a season
  // ---------------------------------------------------------------------------
  function key(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  function rivalries(state) {
    var s = S(state), se = state.season;
    if (s.heatYear !== state.year) {
      Object.keys(s.rivals).forEach(function (k) { s.rivals[k].heat *= 0.75; if (s.rivals[k].heat < 1) delete s.rivals[k]; });
      s.heatYear = state.year; s.scanned = 0;
    }
    for (var i = s.scanned || 0; i < day(state) && i < se.days.length; i++) {
      (se.days[i].games || []).forEach(function (g) {
        if (!g.played || g.hs == null) return;
        var k = key(g.home, g.away), r = s.rivals[k] || (s.rivals[k] = { heat: 0 });
        var close = Math.abs(g.hs - g.as) <= 3, win = g.hs > g.as ? g.home : g.away;
        r.heat += (se.days[i].playoff ? 0.7 : 0.2) + (close ? 0.6 : 0);
        (r.wins = r.wins || {})[win] = (r.wins[win] || 0) + 1;
        // a named rivalry game the user played: the locker room feels it, and it makes bigger news
        if (r.named && (g.home === state.userTeam || g.away === state.userTeam)) {
          var won = win === state.userTeam, opp2 = g.home === state.userTeam ? g.away : g.home;
          roster(state, state.userTeam).forEach(function (q) { mood(q, won ? 2 : -1); });
          news(state, (won ? name(state, state.userTeam) + ' Win The Grudge Match Over The ' : name(state, opp2) + ' Take The Grudge Match From The ') + name(state, won ? opp2 : state.userTeam),
            g.away + ' ' + g.as + ', ' + g.home + ' ' + g.hs + '. The series: ' + name(state, state.userTeam) + ' ' + (r.wins[state.userTeam] || 0) + '-' + (r.wins[opp2] || 0) + '.', [], 'league');
        }
        if (r.heat >= 4.5 && !r.named) {
          r.named = state.year;
          var ab = k.split('|');
          news(state, 'A Rivalry Is Born: ' + name(state, ab[0]) + ' vs ' + name(state, ab[1]), 'Close finishes and big games have turned ' + name(state, ab[0]) + ' and ' + name(state, ab[1]) + ' into a real rivalry. Every meeting is circled now.', [], 'league');
        }
      });
    }
    s.scanned = day(state);
    // the engine plays named rivalry games with a louder home crowd (js/engine.js playGame)
    se.rivals = {}; Object.keys(s.rivals).forEach(function (k) { if (s.rivals[k].named) se.rivals[k] = 1; });
    // grudge match: the user's next game is against a named rival
    var u = state.userTeam, next = null;
    for (var j = day(state); j < Math.min(se.days.length, day(state) + 3) && !next; j++) (se.days[j].games || []).forEach(function (g) { if (!next && !g.played && (g.home === u || g.away === u)) next = g; });
    if (next) {
      var opp = next.home === u ? next.away : next.home, rr = s.rivals[key(u, opp)];
      if (rr && rr.named && !s.told['grudge' + next.id]) {
        s.told['grudge' + next.id] = 1;
        news(state, 'Grudge Match: ' + name(state, u) + ' vs ' + name(state, opp), 'The rivalry renews. ' + name(state, u) + ' (' + rec(state, u).w + '-' + rec(state, u).l + ') and ' + name(state, opp) + ' (' + rec(state, opp).w + '-' + rec(state, opp).l + ') meet again.', [], 'league');
      }
    }
  }
  function rivalsOf(state, a) {
    var s = S(state);
    return Object.keys(s.rivals).filter(function (k) { return k.split('|').indexOf(a) >= 0 && s.rivals[k].heat >= 1.5; }).map(function (k) {
      var r = s.rivals[k], o = k.split('|').filter(function (x) { return x !== a; })[0];
      return { team: o, heat: r.heat, named: r.named || null, w: (r.wins || {})[a] || 0, l: (r.wins || {})[o] || 0 };
    }).sort(function (x, y) { return y.heat - x.heat; }).slice(0, 5);
  }
  function rivalOf(state, a) { var s = S(state), best = null; Object.keys(s.rivals).forEach(function (k) { var r = s.rivals[k]; if (r.named && k.split('|').indexOf(a) >= 0 && (!best || r.heat > best.heat)) best = { team: k.split('|').filter(function (x) { return x !== a; })[0], heat: r.heat }; }); return best; }

  // ---------------------------------------------------------------------------
  // Legacy: farewell seasons and the MVP ladder
  // ---------------------------------------------------------------------------
  function farewell(state) {
    var s = S(state); if (s.told['fw' + state.year]) return;
    s.told['fw' + state.year] = 1;
    var rng = rngOf(state, 'fw' + state.year), n = 0;
    Object.keys(state.players).map(function (id) { return state.players[id]; })
      .filter(function (p) { return p && !p.retired && state.teams[p.team] && (p.age || 0) >= 36 && !p.farewellYear && allStars(p) >= 5; })
      .sort(function (a, b) { return allStars(b) - allStars(a); })
      .forEach(function (p) {
        if (n >= 2 || rng() > ((p.age || 0) >= 38 ? 0.7 : 0.35)) return;
        n++; p.farewellYear = state.year;
        news(state, p.name + ' Announces This Is His Final Season', p.name + ', ' + allStars(p) + '-time All-Star, says the ' + (state.year - 1) + '-' + String(state.year).slice(2) + ' season will be his last. Every arena is planning a send-off.', [p.id], 'milestone');
        if (p.team === state.userTeam) state.events.push({ type: 'storyFarewell', playerId: p.id, story: true, year: state.year, text: p.name + ' tells the team this is his final season. The league will honor him in every city on the road.', options: [{ value: 'ok', label: 'GIVE HIM A SEND-OFF' }] });
      });
  }
  function mvpLadder(state, tag) {
    var s = S(state); if (s.told['mvp' + tag + state.year]) return;
    s.told['mvp' + tag + state.year] = 1;
    var list = Object.keys(state.season.playerStats || {}).map(function (id) {
      var p = state.players[id], l = line(state, id); if (!p || !l || l.g < 15 || !state.teams[p.team]) return null;
      return { p: p, l: l, v: (l.ppg + 0.7 * l.rpg + 0.9 * l.apg) * (0.6 + pct(rec(state, p.team))) };
    }).filter(Boolean).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
    if (!list.length) return;
    news(state, (tag === 'a' ? 'First' : 'Late-Season') + ' MVP Ladder: ' + list[0].p.name + ' Leads The Race',
      list.map(function (x, i) { var r = rec(state, x.p.team); return (i + 1) + '. ' + x.p.name + ' (' + x.p.team + ', ' + r.w + '-' + r.l + '): ' + x.l.ppg.toFixed(1) + ' pts, ' + x.l.rpg.toFixed(1) + ' reb, ' + x.l.apg.toFixed(1) + ' ast'; }).join('. ') + '.',
      list.map(function (x) { return x.p.id; }), 'award');
  }

  // ---------------------------------------------------------------------------
  // The user's team: minutes, feuds, the owner, promises
  // ---------------------------------------------------------------------------
  function minutesStory(state) {
    var s = S(state), u = state.userTeam, r = roster(state, u).sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); });
    var p = r.slice(0, 7).filter(function (x) { var l = line(state, x.id); return l && l.g >= 15 && l.mpg < 22 && (x.mood == null || x.mood < 60) && !s.told['min' + x.id + state.year]; })[0];
    if (!p) return false;
    s.told['min' + p.id + state.year] = 1;
    var l = line(state, p.id);
    ask(state, { type: 'storyMinutes', playerId: p.id, mpg: Math.round(l.mpg), text: p.name + ' (' + (p.ovr || '') + ' overall) is playing ' + l.mpg.toFixed(1) + ' minutes a night and wants a bigger role. He asked to meet.',
      options: [{ value: 'promise', label: 'PROMISE MORE MINUTES' }, { value: 'earn', label: 'TELL HIM TO EARN IT' }, { value: 'rotation', label: 'OPEN ROTATION' }] });
    return true;
  }
  function feudStory(state) {
    var s = S(state), u = state.userTeam, rng = rngOf(state, 'feud' + state.year + day(state));
    if (s.told['feud' + state.year] || rng() > 0.35) return false;
    var r = roster(state, u).sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 9).filter(function (p) { return (p.mood == null ? 60 : p.mood) < 52; });
    for (var i = 0; i < r.length; i++) for (var j = i + 1; j < r.length; j++) if (grp(r[i]) === grp(r[j])) {
      s.told['feud' + state.year] = 1;
      ask(state, { type: 'storyFeud', ids: [r[i].id, r[j].id], a: r[i].id, b: r[j].id, text: r[i].name + ' and ' + r[j].name + ' got into it at practice over shots and minutes. The locker room is picking sides.',
        options: [{ value: 'a', label: 'BACK ' + r[i].name.toUpperCase() }, { value: 'b', label: 'BACK ' + r[j].name.toUpperCase() }, { value: 'meeting', label: 'CALL A TEAM MEETING' }] });
      return true;
    }
    return false;
  }
  function ownerStory(state) {
    var s = S(state), u = state.userTeam, r = rec(state, u), g = r.w + r.l;
    if (s.told['owner' + state.year] || g < 30) return false;
    var ovrRank = Object.keys(state.teams).map(function (a) { var t = roster(state, a).sort(function (x, y) { return (y.ovr || 0) - (x.ovr || 0); }).slice(0, 8); return { a: a, v: t.reduce(function (m, p) { return m + (p.ovr || 0); }, 0) }; })
      .sort(function (x, y) { return y.v - x.v; }).map(function (x) { return x.a; }).indexOf(u);
    var losing = pct(r) < 0.375, flop = ovrRank >= 0 && ovrRank < 4 && pct(r) < 0.5;
    if (!losing && !flop) return false;
    s.told['owner' + state.year] = 1;
    ask(state, { type: 'storyOwner', text: (flop ? 'The owner built this roster to contend, and at ' : 'At ') + r.w + '-' + r.l + ' he is out of patience. He wants to know the plan, and he wants it now.',
      options: [{ value: 'promise', label: 'PROMISE A TURNAROUND' }, { value: 'rebuild', label: 'COMMIT TO A REBUILD' }, { value: 'trade', label: 'MAKE A TRADE' }] });
    return true;
  }
  function promises(state) {
    var s = S(state), d = day(state);
    s.promises = s.promises.filter(function (pr) {
      if (pr.year !== state.year) return false;
      if (d < pr.until) return true;
      var p = state.players[pr.id]; if (!p || p.retired) return false;
      if (pr.kind === 'trade') {
        if (p.team !== state.userTeam) return false;
        mood(p, -20); p.tradeRequest = true;
        news(state, p.name + ' Says The Team Broke Its Promise', p.name + ' was told he would be traded. He is still here, and he is not happy about it.', [p.id], 'league');
        return false;
      }
      var l = line(state, p.id);
      if (p.team !== state.userTeam || !l) return false;
      if (l.mpg >= pr.mpg + 2.5) { mood(p, 6); news(state, p.name + ' Thriving In A Bigger Role', 'The extra minutes are paying off. ' + p.name + ' is up to ' + l.mpg.toFixed(1) + ' a night.', [p.id], 'league'); }
      else { mood(p, -15); news(state, p.name + ' Frustrated: "They Told Me Things Would Change"', p.name + ' was promised a bigger role and is still at ' + l.mpg.toFixed(1) + ' minutes a game.', [p.id], 'league'); }
      return false;
    });
  }

  // weekly: the league stories, then at most one choice for the user
  function tick(state) {
    var se = state.season; if (!se || !se.days || !state.teams || !state.players) return;
    var s = S(state);
    if (se.phase === 'regular' || se.phase === 'playoffs') safe(function () { rivalries(state); });
    if (se.phase !== 'regular') return;
    if (day(state) - (s.lastTick || -99) < 7 && s.tickYear === state.year) return;
    s.lastTick = day(state); s.tickYear = state.year;
    safe(function () { farewell(state); });
    safe(function () { promises(state); });
    var m = dateOf(state).slice(5, 7);
    if (m === '01') safe(function () { mvpLadder(state, 'a'); });
    if (m === '03') safe(function () { mvpLadder(state, 'b'); });
    if (!state.teams[state.userTeam] || !canAsk(state)) return;
    safe(function () { ownerStory(state) || minutesStory(state) || feudStory(state); });
  }
  function safe(fn) { try { return fn(); } catch (e) { if (W.console) console.warn('[stories]', e && e.message); return null; } }

  // the user's answers (LEAGUE.resolveEvent); returns { text, navigate }
  function handles(e) { return !!e && (e.story || e.type === 'complaint'); }
  function answer(state, e, ans) {
    var s = S(state), p = e.playerId && state.players[e.playerId], rng = rngOf(state, 'ans' + state.year + day(state) + e.type), d = day(state);
    if (ans === 'rotation') return { navigate: '#/manage' };
    if (ans === 'trade') return { navigate: '#/trade' };
    if (e.type === 'complaint' && p) {
      if (ans === 'talk') {
        var ok = rng() < 0.35 + (p.mood || 0) / 100 * 0.6;
        if (ok) { mood(p, 12); p.tradeRequest = false; return { text: p.name + ' feels heard. He is back on board.' }; }
        mood(p, -5); return { text: 'The talk did not go well. ' + p.name + ' is still unhappy.' };
      }
      if (ans === 'promiseTrade') { mood(p, 10); s.promises.push({ kind: 'trade', id: p.id, until: d + 30, year: state.year }); return { text: 'You promised to move him within a month. He will hold you to it.' }; }
      if (ans === 'minutes') { var l0 = line(state, p.id); mood(p, 10); s.promises.push({ kind: 'minutes', id: p.id, until: d + 20, mpg: l0 ? l0.mpg : 20, year: state.year }); return { text: 'You promised him more minutes. Set them in Rotation.' }; }
      return null;
    }
    if (e.type === 'storyMinutes' && p) {
      if (ans === 'promise') { mood(p, 12); s.promises.push({ kind: 'minutes', id: p.id, until: d + 20, mpg: e.mpg || 15, year: state.year }); return { text: 'Promise made. Give him more minutes in Rotation in the next few weeks.', navigate: '#/manage' }; }
      if (ans === 'earn') { mood(p, -6); return { text: p.name + ' did not love it, but the message is clear.' }; }
    }
    if (e.type === 'storyFeud') {
      var A = state.players[e.a], B = state.players[e.b];
      if (!A || !B) return null;
      if (ans === 'a') { mood(A, 10); mood(B, -15); return { text: 'You sided with ' + A.name + '. ' + B.name + ' took it badly.' }; }
      if (ans === 'b') { mood(B, 10); mood(A, -15); return { text: 'You sided with ' + B.name + '. ' + A.name + ' took it badly.' }; }
      if (rng() < 0.55) { mood(A, 6); mood(B, 6); news(state, A.name + ' And ' + B.name + ' Squash The Beef', 'A team meeting cleared the air.', [A.id, B.id], 'league'); return { text: 'The meeting worked. They shook hands.' }; }
      mood(A, -6); mood(B, -6); return { text: 'The meeting made it worse. Both left angry.' };
    }
    if (e.type === 'storyOwner') {
      if (ans === 'promise') { s.owner = { year: state.year, promise: true }; return { text: 'The owner gave you until the end of the season. He expects a winning finish.' }; }
      if (ans === 'rebuild') {
        s.owner = { year: state.year, rebuild: true };
        roster(state, state.userTeam).forEach(function (q) { if ((q.age || 30) <= 24) mood(q, 5); else if ((q.ovr || 0) >= 80 && (q.age || 0) >= 28) mood(q, -8); });
        return { text: 'The owner signed off on a rebuild. The young players love it; the veterans want to win now.' };
      }
    }
    return null;
  }
  // end of the regular season: a broken promise to the owner costs the head coach his job
  function summer(state) {
    var s = S(state), o = s.owner;
    if (!o || o.year !== state.year || !o.promise || o.settled) return;
    o.settled = true;
    var r = rec(state, state.userTeam), half = r.w + r.l ? r.w / (r.w + r.l) : 0;
    if (half >= 0.45) news(state, 'Owner Pleased With ' + name(state, state.userTeam) + ' Turnaround', 'The turnaround came. The owner says the team is headed the right way.', [], 'league');
    else {
      // the owner acts: the head coach is fired and the best coach on the market takes over
      var C = W.COACH, u = state.userTeam, gone = null, hired = null;
      try {
        var cur = C && C.of ? C.of(state, u) : null;
        if (cur && C.fire && C.hire) {
          gone = cur.name; state._aiFiring = true; C.fire(state, u); state._aiFiring = false;
          var free = Object.keys(state.coaches || {}).map(function (id) { return state.coaches[id]; }).filter(function (c) { return c && c.status === 'free' && c.id !== cur.id && !((c.available || 0) > state.year); })
            .sort(function (a, b) { return (C.ovr ? C.ovr(b) : 0) - (C.ovr ? C.ovr(a) : 0); });
          if (free[0] && C.hire(state, u, free[0].id).ok) hired = free[0].name;
        }
      } catch (e) { state._aiFiring = false; }
      news(state, 'Owner Fires ' + (gone || 'The Coach') + ' After ' + name(state, state.userTeam) + ' Miss The Turnaround', 'The promised turnaround never came (' + r.w + '-' + r.l + ').' + (gone ? ' The owner fired ' + gone + (hired ? ' and hired ' + hired + '.' : '.') : ''), [], 'league');
      if (state.events) state.events.push({ type: 'storyOwner', story: true, text: 'The owner kept his word. ' + (gone ? gone + ' is out' + (hired ? ' and ' + hired + ' is your new head coach.' : '.') : 'Changes are coming.'), options: [{ value: 'ok', label: 'UNDERSTOOD' }] });
    }
  }

  // every answer says what it did: whose mood moved, and what that means on the floor (about 13 mood = 1 overall, js/league.js)
  function answerShown(state, e, ans) {
    var ids = Object.keys(state.players || {}).filter(function (k) { var q = state.players[k]; return q && q.team === state.userTeam; });
    var before = {}; ids.forEach(function (k) { before[k] = typeof state.players[k].mood === 'number' ? state.players[k].mood : 60; });
    var tr = {}; ids.forEach(function (k) { tr[k] = !!state.players[k].tradeRequest; });
    var r = answer(state, e, ans);
    if (!r || !r.text) return r;
    var moves = ids.map(function (k) { var q = state.players[k]; return { q: q, d: Math.round((typeof q.mood === 'number' ? q.mood : 60) - before[k]) }; })
      .filter(function (x) { return Math.abs(x.d) >= 3; }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); });
    var parts = moves.slice(0, 3).map(function (x) { var ov = x.d / 13; return x.q.name + ' ' + (x.d > 0 ? '+' : '') + x.d + ' mood' + (Math.abs(ov) >= 0.5 ? ' (about ' + (ov > 0 ? '+' : '') + Math.round(ov) + ' overall)' : ''); });
    if (moves.length > 3) parts.push(moves.length - 3 + ' more');
    var reqs = ids.filter(function (k) { return !!state.players[k].tradeRequest !== tr[k]; }).map(function (k) { return state.players[k].name + (state.players[k].tradeRequest ? ' wants out' : ' no longer wants a trade'); });
    var fx = parts.concat(reqs);
    if (fx.length) r.text += ' Effect: ' + fx.join(', ') + '. Mood also moves team chemistry.';
    return r;
  }
  var STORIES = { rivalsOf: rivalsOf, tick: tick, answer: answerShown, handles: handles, summer: summer, rivalOf: rivalOf };
  root.STORIES = STORIES;
  if (typeof module !== 'undefined' && module.exports) module.exports = STORIES;
})(typeof window !== 'undefined' ? window : this);
