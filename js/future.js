// 2K13 Association: the league after the real data ends (window.FUTURE). Classic script, plain JS, also module.exports under Node.
// Real history runs through 2025-26. After that each save writes its own future:
//   - the style of play keeps drifting (pace, threes, shooting, passing), so 2035 does not play like 2026
//   - each summer the league may announce a rule change for the next season: game rules (the arc moves
//     back, a 20 second shot clock, a 4-point line), the season format (72 games, flatter lottery odds),
//     money and the draft (a new media deal lifts the cap, the supermax goes away, high schoolers return)
//   - expansion to 32 teams (window.EXPANSION, js/expansion.js): announced two summers ahead
// Everything lives in state.future = { changes: [{ id, year, announced }], base: { year: era }, rolled: year,
// expansion: { year, announced, done } }. The engine reads season.era (set at the start of each season),
// CBA.rules goes through FUTURE's hook for cap and lottery changes, and js/draft-gen.js asks
// FUTURE.youngDraft for the share of 18 year olds. state.settings.futureRules and futureExpansion
// (true unless set to false on the settings page) switch each part off.
(function (root) {
  'use strict';

  var LAST_REAL = 2026;   // the last season with real league data
  // [pace, three, make2, ast, tov, make3, four] of 2025-26 (js/engine.js ERA plus the two new slots)
  var START_ERA = [1.07, 1.681, 0.0606, 1.048, 0.923, 0, 0];

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function rngOf(state, tag) { return mulberry32(hash((state.rngSeed || 1) + ':future:' + tag)); }
  function gauss(rng) { return (rng() + rng() + rng() + rng() - 2) * 1.732; }
  function name(state, a) { var t = state.teams && state.teams[a]; return t ? ((t.city ? t.city + ' ' : '') + (t.name || a)) : a; }
  function seasonLabel(y) { return (y - 1) + '-' + String(y).slice(2); }

  // ---------------------------------------------------------------------------
  // The changes. mods: pace, three, ast, tov multiply; make2, make3, four add. cba(r): changes CBA.rules.
  // ---------------------------------------------------------------------------
  var CHANGES = [
    { id: 'arcBack', cat: 'game', w: 1, once: true, mods: { three: 0.86, make3: -0.012 },
      headline: 'NBA Moves The Three-Point Line Back',
      body: 'Starting in {season}, the arc moves back to 25 feet all the way around. The league expects fewer threes and a lower percentage on them.' },
    { id: 'shotClock20', cat: 'game', w: 1, once: true, mods: { pace: 1.06, tov: 1.03 },
      headline: 'Shot Clock Cut To 20 Seconds',
      body: 'The Board of Governors approved a 20 second shot clock for {season}. Expect more possessions, more points and a few more rushed turnovers.' },
    { id: 'freedom', cat: 'game', w: 1.1, mods: { make2: 0.01, make3: 0.005 },
      headline: 'Officials Told To Crack Down On Contact',
      body: 'A new freedom of movement point of emphasis for {season} takes away grabbing and hand-checking off the ball. Scorers should find it easier to get open.' },
    { id: 'physical', cat: 'game', w: 0.8, mods: { make2: -0.008, make3: -0.004, tov: 0.97 },
      headline: 'Referees Told To Let Them Play',
      body: 'After complaints about free throw parades, officials will call fewer marginal fouls in {season}. Defenses get to be more physical.' },
    { id: 'defThree', cat: 'game', w: 0.8, once: true, mods: { make2: -0.012, pace: 0.99 },
      headline: 'Defensive Three Seconds Rule Eliminated',
      body: 'Big men can now stay in the paint as long as they want on defense starting in {season}. Shots at the rim should get harder.' },
    { id: 'fourPoint', cat: 'game', w: 0.35, once: true, from: 2029, mods: { four: 0.06 },
      headline: 'NBA Adds A 4-Point Line',
      body: 'Starting in {season}, shots from beyond 30 feet are worth four points. The league expects a handful a game, and some wild comebacks.' },
    { id: 'season72', cat: 'format', w: 0.5, once: true, games: 72,
      headline: 'Regular Season Cut To 72 Games',
      body: 'Teams will play 72 games starting in {season}, to cut down on rest days and keep stars on the floor.' },
    { id: 'lotteryFlat', cat: 'format', w: 0.7, once: true,
      cba: function (r) { if (!r.lotteryOdds || r.lotteryOdds.length < 7) return; var s = 0, i; for (i = 0; i < 7; i++) s += +r.lotteryOdds[i]; for (i = 0; i < 7; i++) r.lotteryOdds[i] = Math.round(s / 7 * 100) / 100; },
      headline: 'Lottery Reform: Flatter Odds To Stop Tanking',
      body: 'The seven worst teams will all have the same chance at the top pick from the {season} draft lottery on.' },
    { id: 'mediaDeal', cat: 'money', w: 0.9, once: true, from: 2028,
      cba: function (r) {
        var k = 1.15;
        ['cap', 'tax', 'apron', 'apron2', 'firstApron', 'secondApron', 'minPayroll', 'mle', 'taxMle', 'roomException', 'bae'].forEach(function (f) { if (typeof r[f] === 'number') r[f] = Math.round(r[f] * k); });
        if (Array.isArray(r.maxTiers)) for (var i = 0; i < r.maxTiers.length; i++) r.maxTiers[i] = Math.round(r.maxTiers[i] * k);
      },
      headline: 'New Media Deal Sends The Salary Cap Soaring',
      body: 'The money from the new national TV deals arrives in {season}: the cap and every threshold jump 15 percent at once. Expect big free agent contracts.' },
    { id: 'supermaxGone', cat: 'money', w: 0.5, once: true,
      cba: function (r) { r.supermax = false; },
      headline: 'Supermax Contracts Eliminated',
      body: 'The new CBA removes the designated veteran extension starting in {season}. Stars top out at the regular max, which makes it harder to keep them.' },
    { id: 'highSchool', cat: 'money', w: 0.6, once: true, young: 0.6,
      headline: 'High Schoolers Can Enter The Draft Again',
      body: 'The one-and-done rule is gone: 18 year olds are eligible again from the {season} draft on (the draft held the summer before). Classes get younger and rawer.' }
  ];
  // playoff formats (js/future.js startSeason sets them on the season's playoff spec)
  CHANGES.push(
    { id: 'firstFive', cat: 'format', w: 0.6, once: true, from: 2028, headline: 'First Round Goes Back To Best-Of-Five', body: 'From {season}, first-round series are best-of-five: less rest for the favorites, more upsets.' },
    { id: 'reseed', cat: 'format', w: 0.6, once: true, from: 2028, headline: 'Playoffs Reseeded Every Round', body: 'From {season}, the best seed left in each conference always plays the lowest seed left.' });
  // a bigger play-in: seeds 7 to 12 (9 v 12 and 10 v 11 first, the winners become the 9 and 10)
  CHANGES.push(
    { id: 'bigPlayIn', cat: 'format', w: 0.6, once: true, from: 2028, headline: 'Play-In Grows To Seeds 7 Through 12', body: 'From {season}, twelve teams a conference stay alive: 9 v 12 and 10 v 11 open the play-in, the winners play on for the last spots.' });
  // alternatives the GM can pick instead of a proposal (alt: never proposed on their own)
  CHANGES.push(
    { id: 'shotClock22', cat: 'game', alt: true, once: true, mods: { pace: 1.03, tov: 1.015 }, headline: 'Shot Clock Cut To 22 Seconds', body: 'A smaller step: 22 seconds from {season}. A little more pace, a few more rushed shots.' },
    { id: 'shotClock28', cat: 'game', alt: true, once: true, mods: { pace: 0.95, tov: 0.98 }, headline: 'Shot Clock Goes Up To 28 Seconds', body: 'More time to run an offense from {season}: fewer possessions and fewer rushed shots.' },
    { id: 'season76', cat: 'format', alt: true, once: true, games: 76, headline: 'Regular Season Cut To 76 Games', body: 'Teams play 76 games from {season}: more rest, the same playoff race.' },
    { id: 'draft17', cat: 'money', alt: true, once: true, young: 1, headline: 'Draft Age Lowered To 17', body: 'The best high school juniors can declare from the {season} draft on. Classes get very young and very raw.' });
  // officiating: robot refs call every foul by the book, so the crowd no longer sways the whistle
  CHANGES.push(
    { id: 'robotRefs', cat: 'game', w: 0.9, once: true, from: 2030, mods: { foul: 0.9, home: 0.5 }, headline: 'Robot Referees Call Every Game', body: 'From {season}, an AI system makes every call on the floor, with humans only to break up fights. Fewer fouls, and no more home cooking.' },
    { id: 'replayAll', cat: 'game', alt: true, once: true, mods: { foul: 0.96, home: 0.8 }, headline: 'AI Replay Reviews Every Whistle', body: 'From {season}, human refs stay, but the AI replay center checks every call in seconds. A little less home cooking.' });
  // world events: not voted on, they just happen (js/future.js world), some for one season only
  CHANGES.push(
    { id: 'pandemic', cat: 'world', oneYear: true, games: 66, headline: 'Pandemic Pauses The NBA', body: 'A new virus shuts arenas down. The {season} season will be cut to 66 games, with testing, empty arenas for weeks and a bubble if it comes to that.' },
    { id: 'lockout', cat: 'world', oneYear: true, games: 66, headline: 'Lockout: Owners And Players Cannot Agree', body: 'The CBA talks broke down. The {season} season starts late and is cut to 66 games.' });
  var BY_ID = {};
  CHANGES.forEach(function (c) { BY_ID[c.id] = c; });

  function settingOn(state, key) { return !(state && state.settings && state.settings[key] === false); }
  function fut(state) {
    var f = state.future || (state.future = {});
    f.changes = f.changes || [];
    f.base = f.base || {};
    return f;
  }
  function active(state, year) {
    if (!state || !state.future || !settingOn(state, 'futureRules')) return [];
    return state.future.changes.filter(function (c) { return c.year <= year && BY_ID[c.id] && (!BY_ID[c.id].oneYear || c.year === year); });
  }

  // ---------------------------------------------------------------------------
  // The style of play after 2026: a slow random walk per save (threes keep rising toward a ceiling,
  // pace and passing wander, the other numbers pull back toward 2026), then the rule changes on top
  // ---------------------------------------------------------------------------
  function baseEra(state, year) {
    var f = fut(state);
    if (year <= LAST_REAL) return START_ERA.slice();
    if (f.base[year]) return f.base[year].slice();
    var prev = baseEra(state, year - 1), rng = rngOf(state, 'era' + year), e = prev.slice();
    e[0] = clamp(prev[0] + 0.25 * (1.07 - prev[0]) + 0.008 * gauss(rng), 0.97, 1.16);
    e[1] = clamp(prev[1] + 0.07 * (2.0 - prev[1]) + 0.025 * gauss(rng), 1.4, 2.15);
    e[2] = clamp(prev[2] + 0.2 * (0.065 - prev[2]) + 0.002 * gauss(rng), 0.04, 0.08);
    e[3] = clamp(prev[3] + 0.2 * (1.05 - prev[3]) + 0.01 * gauss(rng), 0.95, 1.12);
    e[4] = clamp(prev[4] + 0.25 * (0.92 - prev[4]) + 0.008 * gauss(rng), 0.85, 1);
    e[5] = 0; e[6] = 0;
    e = e.map(function (x) { return Math.round(x * 10000) / 10000; });
    f.base[year] = e;
    return e.slice();
  }
  // The season's style for the engine (ENGINE.simGame opts.era), or null through 2026
  function eraFor(state, year) {
    if (!state || year <= LAST_REAL) return null;
    var e = baseEra(state, year);
    var m = { pace: e[0], three: e[1], make2: e[2], ast: e[3], tov: e[4], make3: e[5], four: e[6], foul: 1, home: 1 };
    var mods = active(state, year).map(function (c) { return BY_ID[c.id].mods; });
    // news that changes the game (HL_FX): from the season it broke
    var hl = (state.future && state.future.hl) || {};
    if (settingOn(state, 'futureRules')) Object.keys(hl).forEach(function (id) { if (HL_FX[id] && HL_FX[id].mods && hl[id] <= year) mods.push(HL_FX[id].mods); });
    mods.forEach(function (d) {
      if (!d) return;
      ['pace', 'three', 'ast', 'tov', 'foul', 'home'].forEach(function (k) { if (d[k] != null) m[k] *= d[k]; });
      ['make2', 'make3', 'four'].forEach(function (k) { if (d[k] != null) m[k] += d[k]; });
    });
    return m;
  }

  // ---------------------------------------------------------------------------
  // Summer announcements (LEAGUE.endSeason calls FUTURE.summer once the season is over)
  // ---------------------------------------------------------------------------
  function post(state, headline, body) {
    state.news = state.news || [];
    state.news.unshift({ year: state.year, day: state.day || 0, headline: headline, body: body, ids: [], tag: 'league' });
  }
  function summer(state) {
    var f = fut(state), done = state.year, next = done + 1;
    if (done < LAST_REAL || f.rolled >= done) return null;
    f.rolled = done;
    var rng = rngOf(state, 'summer' + done), out = null;
    // expansion: once, announced two summers ahead (a team starts play in next + 1)
    var X = root && root.EXPANSION;
    if (X && typeof X.addTeams === 'function' && settingOn(state, 'futureExpansion') && !f.expansion) {
      var odds = done >= 2030 ? 1 : done === LAST_REAL ? 0.2 : 0.3;
      if (rng() < odds) {
        f.expansion = { year: next + 1, announced: done };
        post(state, 'NBA Votes To Expand To 32 Teams', 'Seattle and Las Vegas join the league for the ' + seasonLabel(next + 1) + ' season. An expansion draft follows the ' + next + ' draft, and the conferences will be realigned.');
        X.addTeams(state, { year: next + 1 });   // pending: it happens right after next summer's draft (EXPANSION.applyPending)
        out = { expansion: next + 1 };
      }
    }
    // a world event now and then: pandemics, lockouts, disasters, a franchise on the move, and the odd UFO
    // one world event every summer
    if (settingOn(state, 'futureRules')) world(state, next, done, rng);
    // a second wave to 34 teams, years after the first: two of the cities that do not have a team
    if (X && X.addSecond && settingOn(state, 'futureExpansion') && f.expansion && X.isExpanded(state) && !f.expansion2 && done - f.expansion.year >= 5 && rng() < 0.25) {
      var west = NEW_HOMES.filter(function (h) { return !state.teams[h[0]] && /MEX|VAN|KCK/.test(h[0]); })[0], east = NEW_HOMES.filter(function (h) { return !state.teams[h[0]] && /MTL|LOU/.test(h[0]); })[0];
      if (west && east) {
        var two = [{ abbr: west[0], city: west[1], name: west[2], colors: west[3], conf: 'West', div: 'Southwest' }, { abbr: east[0], city: east[1], name: east[2], colors: east[3], conf: 'East', div: 'Atlantic' }];
        if (X.addSecond(state, two, next + 1)) {
          f.expansion2 = { year: next + 1, announced: done };
          news2(state, 'NBA Votes To Expand To ' + (Object.keys(state.teams).length + 2) + ' Teams', 'The ' + two[0].city + ' ' + two[0].name + ' and the ' + two[1].city + ' ' + two[1].name + ' join for the ' + seasonLabel(next + 1) + ' season. An expansion draft follows the ' + next + ' draft: every team protects 8 players.');
        }
      }
    }
    if (!settingOn(state, 'futureRules')) { activate(state); return out; }
    // a rule change most summers, never two in one summer
    if (rng() < 0.4) {
      var used = {};
      f.changes.forEach(function (c) { used[c.id] = c.year; });
      var pool = CHANGES.filter(function (c) {
        if (c.alt || c.cat === 'world') return false;
        if (c.from && next < c.from) return false;
        if (c.once && used[c.id] != null) return false;
        if (used[c.id] != null && next - used[c.id] < 6) return false;
        if (c.id === 'physical' && used.freedom != null && next - used.freedom < 3) return false;
        if (c.id === 'freedom' && used.physical != null && next - used.physical < 3) return false;
        return true;
      });
      var tot = 0;
      pool.forEach(function (c) { tot += c.w; });
      var r = rng() * tot, pick = null;
      for (var i = 0; i < pool.length && !pick; i++) { r -= pool[i].w; if (r <= 0) pick = pool[i]; }
      pick = pick || pool[pool.length - 1];
      if (pick) {
        // the Board of Governors votes on it (two thirds, 20 of 30, to pass); the user's team votes too
        propose(state, pick, next, done, rng);
        out = out || {};
        out.proposal = pick.id;
      }
    }
    activate(state);
    return out;
  }


  // ---------------------------------------------------------------------------
  // The owners' vote. Each AI team leans by the rule and its own spot (tankers hate flatter lottery odds, contenders
  // like the money rules, everyone fears a 4-point line a little); the user's vote decides the close ones.
  // ---------------------------------------------------------------------------
  var LEAN = { arcBack: 0.58, shotClock20: 0.6, freedom: 0.66, physical: 0.55, fourPoint: 0.5, season72: 0.52, lotteryFlat: 0.6, mediaDeal: 0.75, supermaxGone: 0.55, highSchool: 0.62 };
  var PASS = 20;
  function winPct(state, a) { var st = state.season && state.season.standings && state.season.standings[a]; return st && (st.w + st.l) ? st.w / (st.w + st.l) : 0.5; }
  // The league office proposes; the user, the GM with the deciding say, picks the proposal, an alternative or no change.
  var ALTS = {
    shotClock20: [['shotClock20', '20-SECOND SHOT CLOCK'], ['shotClock22', '22 SECONDS'], ['shotClock28', '28 SECONDS'], ['none', 'KEEP 24']],
    season72: [['season72', '72 GAMES'], ['season76', '76 GAMES'], ['none', 'KEEP 82']],
    highSchool: [['highSchool', 'LET 18-YEAR-OLDS IN'], ['draft17', 'GO TO 17'], ['none', 'KEEP ONE-AND-DONE']],
    arcBack: [['arcBack', 'MOVE THE LINE BACK'], ['none', 'KEEP THE LINE']],
    fourPoint: [['fourPoint', 'ADD THE 4-POINT LINE'], ['none', 'NO 4-POINTERS']],
    lotteryFlat: [['lotteryFlat', 'FLATTEN THE ODDS'], ['none', 'KEEP THE ODDS']],
    mediaDeal: [['mediaDeal', 'SIGN THE DEAL'], ['none', 'WAIT FOR A BETTER ONE']],
    supermaxGone: [['supermaxGone', 'ELIMINATE IT'], ['none', 'KEEP THE SUPERMAX']],
    firstFive: [['firstFive', 'BEST-OF-FIVE FIRST ROUND'], ['none', 'KEEP BEST-OF-SEVEN']],
    reseed: [['reseed', 'RESEED EVERY ROUND'], ['none', 'KEEP THE BRACKET']],
    bigPlayIn: [['bigPlayIn', 'SEEDS 7 TO 12'], ['none', 'KEEP 7 TO 10']],
    robotRefs: [['robotRefs', 'ROBOT REFS'], ['replayAll', 'AI REPLAY ONLY'], ['none', 'KEEP HUMAN REFS']]
  };
  function propose(state, c, next, done, rng) {
    var f = fut(state);
    f.vote = { id: c.id, year: next, announced: done, user: null };
    post(state, 'League Proposes: ' + c.headline.replace(/^NBA /, ''), 'The league office wants it for the ' + seasonLabel(next) + ' season. The decision is yours.');
    var opts = (ALTS[c.id] || [[c.id, 'MAKE IT HAPPEN'], ['none', 'NO THANKS']]).map(function (o) { return { value: o[0], label: o[1] }; });
    if (state.events && state.teams && state.teams[state.userTeam]) state.events.push({ type: 'ruleVote', ruleId: c.id, year: next, options: opts });
  }
  function tally(state) { var v = state.future && state.future.vote; return v ? { id: v.id, year: v.year } : null; }
  // the user's call (LEAGUE.resolveEvent); with no answer by the next season nothing changes
  function castVote(state, answer) {
    var f = fut(state), v = f.vote; if (!v || v.done) return null;
    var pick = BY_ID[answer] ? answer : null, c = BY_ID[v.id];
    v.done = true; v.user = pick || 'none';
    (f.votes = f.votes || []).push({ id: v.id, year: v.year, pick: v.user });
    if (pick) {
      var d = BY_ID[pick];
      f.changes.push({ id: pick, year: v.year, announced: v.announced });
      post(state, 'Approved: ' + d.headline.replace(/^NBA /, ''), d.body.replace('{season}', 'the ' + seasonLabel(v.year) + ' season'));
    } else post(state, 'No Change: ' + c.headline.replace(/^NBA /, '') + ' Shelved', 'The proposal is off the table. Nothing changes for the ' + seasonLabel(v.year) + ' season.');
    f.vote = null;
    activate(state);
    return { passed: !!pick, pick: pick, label: pick ? BY_ID[pick].headline : 'No change' };
  }

  var NEW_HOMES = [['MEX', 'Mexico City', 'Aztecas', ['#006847', '#CE1126']], ['VAN', 'Vancouver', 'Grizzlies', ['#00B2A9', '#E43C40']], ['KCK', 'Kansas City', 'Monarchs', ['#1D428A', '#C4A353']],
    ['LOU', 'Louisville', 'Colonels', ['#C8102E', '#041E42']], ['MTL', 'Montreal', 'Voyageurs', ['#003DA5', '#E4002B']]];
  var ODD = [
    ['UFO Sighting Delays Tip-Off', 'Fans and both benches watched bright lights hover over the arena for 20 minutes before the game. The league says it is "aware of the reports".'],
    ['Player Claims He Was Abducted By Aliens', 'He missed two practices and says he spent them "somewhere very far away". The team fined him anyway.'],
    ['League Explores A Game On The Moon', 'The commissioner says a regular-season game in low gravity is "a long way off, but on the list". Dunk contest ideas are already pouring in.'],
    ['Robot Referee Tested In Summer League', 'An AI official called a perfect game, then ejected a mascot. The union has questions.']
  ];
  // Headlines that fit the real calendar (season-ending year from, to): once each, as summer news or in-season pop-ups
  var HEADLINES = [
    ['europe', 2028, null, 'NBA Europe Tips Off', 'The league\'s new European competition opens in London, Paris, Berlin, Madrid and Milan. Scouts say its best teenagers will be in the draft within a few years.'],
    ['olyLA', 2029, 2029, 'Team USA Wins Gold In Los Angeles', 'At home, in the 2028 Olympics. The final in Inglewood drew the biggest TV audience for basketball in years.'],
    ['prez', 2029, 2029, 'America Elects Its First Woman President', 'Election night made history. At the inauguration she promised to throw out the first pitch, then corrected herself: "the first jump ball."'],
    ['aiRef', 2031, null, 'AI Replay Center Now Rules On Every Call', 'Every whistle is checked by the league\'s replay system in under two seconds. Coaches say they miss yelling at a person.'],
    ['olyBris', 2033, 2033, 'Team USA Takes Gold In Brisbane', 'The 2032 Olympic final went to overtime. Three NBA stars said it was the best game of their lives.'],
    ['heat', 2034, null, 'Record Heat: Phoenix Game Moved To A Midnight Tip-Off', 'With the city past 120 degrees and the power grid strained, the league moved the game to midnight. Fans came anyway.'],
    ['taxi', 2036, null, 'Flying Taxis Take Off; Teams Ban Players From Riding Them', 'Air taxis now cross Dallas, Los Angeles and Miami. Every team added the same line to its contracts within a week.'],
    ['mars', 2038, null, 'Astronauts Land On Mars, Ask For League Pass', 'The first crew on Mars watches games on a 20-minute delay. Their first message home asked who won the night before.'],
    ['woman', 2040, null, 'First Woman Drafted Into The NBA', 'A 6-foot-6 guard from the WNBA pipeline went in the second round to a standing ovation. She says she plans to make the roster, not history.'],
    ['coast', 2042, null, 'Climate Report: Coastal Arenas Face Rising Seas', 'A new report warns that arenas in Miami, New Orleans and Boston could flood at high tide within 20 years. Owners are reading it closely.']
  ];
  // what a headline does to the game (shown in its pop-up as WHAT IT MEANS); mods as in CHANGES, fn(state, year, inSeason)
  var HL_FX = {
    europe: { mods: { ast: 1.02, three: 1.02 }, say: 'European-style ball spreads: a little more passing and more threes league-wide.' },
    aiRef: { mods: { foul: 0.95, home: 0.75 }, say: 'Fewer fouls get called, and home teams lose a quarter of their whistle edge.' },
    heat: { say: 'The Suns lose their home-court edge for the season: midnight tip-offs, half-empty arena.',
      fn: function (state, year, inSeason) {
        var t = state.teams && state.teams.PHX; if (!t) return false;
        if (inSeason && state.season) (state.season.displaced = state.season.displaced || {}).PHX = 'Phoenix (midnight tip-offs)';
        else t.displaced = { year: year, city: 'Phoenix (midnight tip-offs)' };
        return true;
      } },
    olyLA: { say: 'Team USA\'s Olympians start the season worn down: a step slower early on.', fn: function (state) { return tire(state); } },
    olyBris: { say: 'The Olympians come back tired: a step slower early in the season.', fn: function (state) { return tire(state); } }
  };
  // the best American stars played all summer: a small dip they win back during the season (mood, js/league.js moodRating)
  function tire(state) {
    var ps = Object.keys(state.players || {}).map(function (k) { return state.players[k]; })
      .filter(function (p) { var A = root && root.ALLSTAR; return p && !p.retired && state.teams[p.team] && !(A && A.isIntl ? A.isIntl(p) : p.country && p.country !== 'USA'); })
      .sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 12);
    ps.forEach(function (p) { p.mood = Math.max(0, (typeof p.mood === 'number' ? p.mood : 60) - 14); });
    return ps.length > 0;
  }
  function pickHeadline(state, year, rng, inSeason) {
    var f = fut(state), used = f.hl || (f.hl = {});
    var refsDone = (f.changes || []).some(function (c) { return c.id === 'robotRefs' || c.id === 'replayAll'; });
    var pool = HEADLINES.filter(function (h) { return !used[h[0]] && year >= h[1] && (h[2] == null || year <= h[2]) && !(h[0] === 'aiRef' && refsDone); });
    if (!pool.length) return null;
    var h = pool[Math.floor(rng() * pool.length)];
    used[h[0]] = year;
    if (h[0] === 'prez' && rng() < 0.5) return ['New President Takes Office, Visits The Champions', 'The new President hosted last season\'s champions in the first month and challenged the Finals MVP to a game of H-O-R-S-E.'];
    var fx = HL_FX[h[0]], ok = fx && (!fx.fn || fx.fn(state, year, inSeason));
    // in season the style changes right away
    if (fx && fx.mods && inSeason && state.season && state.season.year === year) { var era = eraFor(state, year); if (era) state.season.era = era; }
    return [h[3], h[4], ok ? fx.say : null];
  }
  // in-season breaking news (LEAGUE simChunk): one pop-up each January after the real data ends
  function midSeason(state) {
    var se = state.season; if (!se || se.phase !== 'regular' || state.year <= LAST_REAL || !settingOn(state, 'futureRules')) return;
    var d = se.days && se.days[se.day || 0], mo = d ? String(d.date).slice(0, 7) : null, f = fut(state);
    // one a season, in January (the summer has its own): enough to keep it interesting, never a flood
    if (!mo || mo.slice(5) !== '01' || (f.midDone || {})[state.year]) return;
    (f.midDone = f.midDone || {})[state.year] = 1;
    var rng = rngOf(state, 'mid' + mo);
    var h = pickHeadline(state, state.year, rng, true) || ODD[Math.floor(rng() * ODD.length)];
    post(state, h[0], h[1] + (h[2] ? ' ' + h[2] : ''));
    if (state.events) state.events.push({ type: 'worldNews', year: state.year, headline: h[0], text: h[1], effect: h[2] || null, options: [{ value: 'ok', label: 'GOT IT' }] });
  }
  function news2(state, headline, body, effect) { post(state, headline, body + (effect ? ' ' + effect : '')); if (state.events) state.events.push({ type: 'worldNews', year: state.year + 1, headline: headline, text: body, effect: effect || null, options: [{ value: 'ok', label: 'GOT IT' }] }); }
  function world(state, next, done, rng) {
    var f = fut(state), used = {}, pool = [];
    (f.world || []).forEach(function (w) { used[w.id] = Math.max(used[w.id] || 0, w.year); });
    var gap = function (id, n) { return used[id] == null || next - used[id] >= n; };
    if (next >= 2028 && gap('pandemic', 20)) pool.push(['pandemic', 0.8]);
    if (gap('lockout', 12)) pool.push(['lockout', 0.6]);
    if (next >= 2032 && !used.cancel && gap('lockout', 12)) pool.push(['cancel', 0.12]);
    if (gap('disaster', 5)) pool.push(['disaster', 1.2]);
    if (next >= 2029 && (f.world || []).filter(function (w) { return w.id === 'relocation'; }).length < 2 && gap('relocation', 6)) pool.push(['relocation', 0.9]);
    if (gap('odd', 2)) pool.push(['odd', 0.8]);
    if (HEADLINES.some(function (h) { return !(f.hl || {})[h[0]] && next >= h[1] && (h[2] == null || next <= h[2]); })) pool.push(['hl', 1.6]);
    if (gap('abduct', 8)) pool.push(['abduct', 0.35]);
    if (gap('president', 4)) pool.push(['president', 0.7]);
    if (next >= 2045 && state.teams.MIA && !used.seaRise) pool.push(['seaRise', 0.35]);
    if (state.teams.BOS && !used.maine) pool.push(['maine', 0.08]);
    var tot = 0; pool.forEach(function (x) { tot += x[1]; });
    var r = rng() * tot, id = null;
    pool.forEach(function (x) { if (id == null) { r -= x[1]; if (r <= 0) id = x[0]; } });
    if (!id) return;
    var teams = Object.keys(state.teams || {});
    if (id === 'pandemic' || id === 'lockout') {
      if (f.changes.some(function (c) { return c.year === next && BY_ID[c.id] && BY_ID[c.id].games; })) return;
      var gms = (id === 'pandemic' ? [50, 58, 65, 72] : [50, 62, 66, 70])[Math.floor(rng() * 4)];
      f.changes.push({ id: id, year: next, announced: done, games: gms });
      news2(state, BY_ID[id].headline, BY_ID[id].body.replace('{season}', 'the ' + seasonLabel(next)).replace('66 games', gms + ' games'));
    } else if (id === 'cancel') {
      if (f.changes.some(function (c) { return c.year === next && BY_ID[c.id] && BY_ID[c.id].games; })) return;
      f.changes.push({ id: 'lockout', year: next, announced: done, games: 0, cancelled: true });
      news2(state, 'Lockout Cancels The ' + seasonLabel(next) + ' Season', 'Talks between the owners and the players collapsed for good. There will be no games, no playoffs and no champion this season. Contracts still run, players still age, and the draft and free agency go on next summer.');
    } else if (id === 'disaster') {
      var a = teams[Math.floor(rng() * teams.length)], t = state.teams[a], kind = ['A Hurricane', 'An Earthquake', 'Wildfires', 'A Flood'][Math.floor(rng() * 4)];
      var host = ['Las Vegas', 'Kansas City', 'Nashville', 'Louisville', 'Seattle'][Math.floor(rng() * 5)];
      t.displaced = { year: next, city: host };
      news2(state, kind + ' Forces The ' + (t.city || '') + ' ' + (t.name || a) + ' Out Of Their Arena', kind.charAt(0) + kind.slice(1).toLowerCase() + ' badly damaged the arena. The team will play its ' + seasonLabel(next) + ' home games in ' + host + ' while it is rebuilt.' + (a === state.userTeam ? ' That means a lot of travel for your team.' : ''));
    } else if (id === 'relocation') {
      var L = root && root.LEAGUE, M = root && root.MOOD;
      var cands = teams.filter(function (x) { return x !== state.userTeam; }).map(function (x) {
        var st = state.season && state.season.standings && state.season.standings[x], w = st && st.w + st.l ? st.w / (st.w + st.l) : 0.5;
        return { a: x, v: w + ((M && M.MARKET && M.MARKET[x]) || 0.4) };
      }).sort(function (x, y) { return x.v - y.v; });
      var home = NEW_HOMES.filter(function (h) { return !state.teams[h[0]]; })[0];
      if (!home || !cands.length || !L || !L.relocate) return;
      var from = cands[0].a, ft = state.teams[from], old = (ft.city || '') + ' ' + (ft.name || from);
      var ok = L.relocate(state, { from: from, to: home[0], city: home[1], name: home[2], colors: home[3], headline: 'The ' + old + ' Move To ' + home[1], body: 'Low attendance and no new arena: the owners approved the move. The franchise is now the ' + home[1] + ' ' + home[2] + ', starting in ' + seasonLabel(next) + '. Players, contracts and picks all come along.' });
      if (!ok) return;
      var nt = state.teams[home[0]]; if (nt) { delete nt.logo; delete nt.logoNoRef; }   // new city, new look: the colors badge until it has art
      if (state.events) state.events.push({ type: 'worldNews', year: next, headline: 'The ' + old + ' Move To ' + home[1], text: 'Meet the ' + home[1] + ' ' + home[2] + '. Same players, same picks, new city.', options: [{ value: 'ok', label: 'WOW' }] });
    } else if (id === 'hl') {
      var hh = pickHeadline(state, next, rng, false); if (!hh) return;
      news2(state, hh[0], hh[1], hh[2]);
    } else if (id === 'seaRise' || id === 'maine') {
      // the joke relocations: rising seas take Miami (the Heat keep the name), and the Celtics head north
      var L2 = root && root.LEAGUE, mv = id === 'seaRise'
        ? { from: 'MIA', to: 'NSH', city: 'Nashville', name: 'Heat', colors: ['#98002E', '#F9A01B'], headline: 'Rising Seas Push The Heat Out Of Miami', body: 'Years of flooding left the arena underwater at high tide. The franchise moves to Nashville and keeps the name: meet the Nashville Heat, starting in ' + seasonLabel(next) + '.' }
        : { from: 'BOS', to: 'MAI', city: 'Maine', name: 'Celtics', colors: ['#007A33', '#BA9653'], headline: 'The Celtics Move To Maine', body: 'Nobody saw it coming. A new owner, a new arena in Portland and a lot of lobster: the Maine Celtics start play in ' + seasonLabel(next) + '. Banner 18 comes along.' };
      if (!L2 || !L2.relocate || state.teams[mv.to] || !L2.relocate(state, mv)) return;
      var mt = state.teams[mv.to]; if (mt) { delete mt.logo; delete mt.logoNoRef; }
      if (state.events) state.events.push({ type: 'worldNews', year: next, headline: mv.headline, text: mv.body, options: [{ value: 'ok', label: 'WOW' }] });
    } else if (id === 'abduct') {
      // a star vanishes for a dozen games, then turns up with a story nobody can disprove
      var stars = Object.keys(state.players).map(function (k) { return state.players[k]; }).filter(function (p) { return p && !p.retired && state.teams[p.team] && (p.ovr || 0) >= 82; });
      if (!stars.length) return;
      var v = stars[Math.floor(rng() * stars.length)];
      v.injury = { type: 'Abducted by aliens', games: 12 };
      news2(state, v.name + ' Taken By Aliens, Team Says', 'Witnesses saw a beam of light over ' + v.name + '\'s house. The ' + name(state, v.team) + ' list him as out indefinitely ("about 12 games, we think"). He is expected back early in the ' + seasonLabel(next) + ' season.');
    } else if (id === 'president') {
      var champ = (state.playoffs && state.playoffs.champion) || (state.season && state.season.playoffs && state.season.playoffs.champion) || null;
      var P = [
        ['The President Hosts The Champions', (champ ? 'The ' + name(state, champ) : 'The champions') + ' visit the White House. The President hit a free throw in the Rose Garden and asked for a jersey with his name on it.'],
        ['The President Challenges The MVP To H-O-R-S-E', 'It happened on the South Lawn. The President lost on H-O-R-S-E, then demanded a rematch "on a regulation hoop".'],
        ['Candidate Promises An NBA Team In Every State', 'A presidential hopeful wants 50 teams. The league says 30 is plenty, thanks.'],
        ['National Holiday Proposed For Game 7 Of The Finals', 'A bill in Congress would give everyone the day after a Finals Game 7 off. It has more support than most bills.']
      ];
      var q = P[Math.floor(rng() * P.length)];
      news2(state, q[0], q[1]);
    } else {
      var o = ODD[Math.floor(rng() * ODD.length)];
      news2(state, o[0], o[1]);
    }
    (f.world = f.world || []).push({ id: id, year: next });
  }

  // Real rule changes, announced in the season they started (older starts); the engine already plays each real era
  var REAL_CHANGES = {
    1977: ['The ABA Merger', 'The Nuggets, Pacers, Nets and Spurs join from the ABA. The league grows to 22 teams.'],
    1980: ['The Three-Point Line Arrives', 'The NBA adopts the ABA\'s three-point line at 23 feet 9 inches (22 in the corners).'],
    1985: ['The First Draft Lottery', 'The non-playoff teams now draw for the top picks instead of a coin flip.'],
    1995: ['The Arc Moves In', 'The three-point line is shortened to 22 feet all the way around to boost scoring.'],
    1998: ['The Arc Moves Back', 'The three-point line returns to 23 feet 9 inches.'],
    2002: ['Zone Defense Is Legal', 'Illegal defense rules are gone and zones are allowed, with a new defensive three seconds rule.'],
    2005: ['Hand-Checking Banned', 'Perimeter defenders can no longer use their hands on ball handlers. Guards will get to the rim more.'],
    2006: ['The One-And-Done Rule', 'Players must be 19 and a year out of high school to enter the draft.'],
    2012: ['A New CBA After The Lockout', 'The 2011 lockout ends with a 66-game season, a tougher luxury tax and the amnesty clause.'],
    2019: ['Lottery Reform', 'The three worst teams now share the best odds at the top pick, 14 percent each, and four picks are drawn.'],
    2021: ['The Play-In Tournament', 'Seeds 7 to 10 in each conference play in for the last two playoff spots.'],
    2024: ['The 65-Game Rule And The NBA Cup', 'Players need 65 games to win the big awards, and the in-season tournament becomes the NBA Cup.']
  };
  function realNews(state) {
    var y = state.year, r = REAL_CHANGES[y], f = fut(state);
    if (!r || y > LAST_REAL || (f.told || {})[y] || (state.startYear || 2013) > y) return;
    (f.told = f.told || {})[y] = 1;
    post(state, 'New This Season: ' + r[0], r[1]);
    if (state.events) state.events.push({ type: 'ruleNews', year: y, headline: r[0], text: r[1], options: [{ value: 'ok', label: 'GOT IT' }] });
  }

  // ---------------------------------------------------------------------------
  // The new season (LEAGUE.startSeason): its era for the engine, a shorter schedule if the league cut games
  // ---------------------------------------------------------------------------
  function seasonGames(state, year) {
    var g = 82;
    active(state, year).forEach(function (c) { if (c.games != null) g = c.games; else if (BY_ID[c.id].games) g = BY_ID[c.id].games; });   // 0: a cancelled season
    return g;
  }
  // Takes games off a generated 82 game schedule until every team plays `games` (random, retried until it fits)
  function trimSchedule(season, games, rng) {
    var days = season.days || [];
    var all = [];
    days.forEach(function (d, di) { (d.games || []).forEach(function (g, gi) { if (!g.playIn && !g.playoff) all.push([di, gi, g]); }); });
    var teams = {};
    all.forEach(function (x) { teams[x[2].home] = (teams[x[2].home] || 0) + 1; teams[x[2].away] = (teams[x[2].away] || 0) + 1; });
    var cut = null;
    for (var tries = 0; tries < 60 && !cut; tries++) {
      var need = {}, order = all.slice(), drop = [];
      Object.keys(teams).forEach(function (t) { need[t] = teams[t] - games; });
      for (var k = order.length - 1; k > 0; k--) { var j = Math.floor(rng() * (k + 1)); var tmp = order[k]; order[k] = order[j]; order[j] = tmp; }
      order.forEach(function (x) { var g = x[2]; if (need[g.home] > 0 && need[g.away] > 0) { need[g.home]--; need[g.away]--; drop.push(x); } });
      if (Object.keys(need).every(function (t) { return need[t] === 0; })) cut = drop;
    }
    if (!cut) return false;
    var gone = {};
    cut.forEach(function (x) { gone[x[0] + ':' + x[1]] = 1; });
    days.forEach(function (d, di) { d.games = (d.games || []).filter(function (g, gi) { return !gone[di + ':' + gi]; }); });
    season.days = days.filter(function (d) { return d.games.length || d.allStar || d.event; });
    season.seasonGames = games;
    return true;
  }
  function startSeason(state) {
    var s = state.season;
    if (!s) return;
    if (state.future && state.future.vote && !state.future.vote.done && state.future.vote.year <= state.year) castVote(state, 'abstain');
    realNews(state);
    // a new award arrives (js/awards.js gives it from 2027-28)
    var fz = fut(state);
    if (state.year === 2028 && !(fz.told || {}).comeback) {
      (fz.told = fz.told || {}).comeback = 1;
      post(state, 'New Award: Comeback Player Of The Year', 'Starting this season the league honors the best season by a player coming back from one he mostly missed.');
      if (state.events) state.events.push({ type: 'worldNews', year: state.year, headline: 'New Award: Comeback Player Of The Year', text: 'Starting this season the league honors the best season by a player who mostly missed the one before, usually to injury. The first winner is named with the other awards in the spring.', options: [{ value: 'ok', label: 'NICE' }] });
    }
    // a team forced out of its arena plays its home games elsewhere: no home court this season
    s.displaced = null;
    Object.keys(state.teams || {}).forEach(function (a) { var d = state.teams[a].displaced; if (d && d.year === state.year) (s.displaced = s.displaced || {})[a] = d.city; });
    var era = eraFor(state, state.year);
    if (era) s.era = era; else delete s.era;
    var g = seasonGames(state, state.year);
    if (g === 0) {
      // a cancelled season: the calendar runs, but nobody plays
      s.cancelled = true; s.seasonGames = 0;
      (s.days || []).forEach(function (d) { d.games = []; });
    } else if (g < 82 && !s.trimmed) { if (trimSchedule(s, g, rngOf(state, 'sched' + state.year))) s.trimmed = g; }
    // playoff formats the league adopted
    if (s.playoffSpec) {
      var act = active(state, state.year).map(function (c) { return c.id; });
      if (act.indexOf('firstFive') >= 0 && s.playoffSpec.wins && s.playoffSpec.wins.length >= 4) s.playoffSpec.wins[0] = 3;
      if (act.indexOf('reseed') >= 0) s.playoffSpec.reseed = true;
    }
    if (active(state, state.year).some(function (c) { return c.id === 'bigPlayIn'; })) s.playInBig = true; else delete s.playInBig;
    // new awards arrive (js/awards.js gives them from these seasons)
    var NEWAW = { 2029: ['hustle', 'Hustle Award', 'For the player who does the dirty work best: steals, blocks, offensive boards and loose balls.'],
      2030: ['teammate', 'Teammate Of The Year', 'For the veteran who makes his team better off the stat sheet: leadership, a winning culture and time for the young players.'],
      2031: ['ironman', 'Iron Man Award', 'For the player who never misses: the most games and minutes of the season.'] };
    var na = NEWAW[state.year], fy = fut(state);
    if (na && !(fy.told || {})[na[0]]) {
      (fy.told = fy.told || {})[na[0]] = 1;
      post(state, 'New Award: ' + na[1], 'Starting this season. ' + na[2]);
      if (state.events) state.events.push({ type: 'worldNews', year: state.year, headline: 'New Award: ' + na[1], text: 'Starting this season. ' + na[2] + ' The first winner is named with the other awards in the spring.', options: [{ value: 'ok', label: 'NICE' }] });
    }
    activate(state);
  }

  // ---------------------------------------------------------------------------
  // Hooks for CBA.rules and the draft generator (the save that is playing right now)
  // ---------------------------------------------------------------------------
  var current = null;
  function activate(state) {
    current = state || null;
    // expansion switched off before the teams joined: the announced expansion is called off
    var X = root && root.EXPANSION;
    if (state && state.future && state.future.expansion && !settingOn(state, 'futureExpansion') && state.expansion && state.expansion.pending && !(X && X.isExpanded(state))) {
      state.expansion.pending = null; state.future.expansion.cancelled = true;
    }
    if (state && state.future && state.future.expansion && state.future.expansion.cancelled && settingOn(state, 'futureExpansion') && X && !X.isExpanded(state) && state.future.expansion.year > state.year) {
      X.addTeams(state, { year: state.future.expansion.year }); state.future.expansion.cancelled = false;
    }
    var C = root && root.CBA;
    if (C && typeof C.setFuture === 'function') C.setFuture(state && state.future && state.future.changes.length ? cbaHook : null);
  }
  function cbaHook(r, year) {
    if (!current) return;
    active(current, year).forEach(function (c) { var d = BY_ID[c.id]; if (d.cba) d.cba(r, year); });
    var g = seasonGames(current, year);
    if (g !== 82) r.seasonGames = g;
  }
  // Extra share of 18 year olds in the draft held in the summer of `year` (0 = the real mix)
  function youngDraft(year) {
    if (!current) return 0;
    var y = 0;
    active(current, year + 1).forEach(function (c) { if (BY_ID[c.id].young) y = BY_ID[c.id].young; });
    return y;
  }

  // The list for the League page: every announced change, newest first
  function timeline(state) {
    var f = state && state.future;
    if (!f) return [];
    var out = (f.changes || []).map(function (c) { var d = BY_ID[c.id] || {}; return { year: c.year, announced: c.announced, id: c.id, cat: d.cat, headline: d.headline, body: (d.body || '').replace('{season}', 'the ' + seasonLabel(c.year) + ' season') }; });
    if (f.expansion) out.push({ year: f.expansion.year, announced: f.expansion.announced, id: 'expansion', cat: 'format', headline: 'Expansion To 32 Teams', body: 'Seattle and Las Vegas join for the ' + seasonLabel(f.expansion.year) + ' season.' + (f.expansion.cancelled ? ' (called off)' : root.EXPANSION && root.EXPANSION.isExpanded(state) ? '' : ' (coming)') });
    return out.sort(function (a, b) { return b.year - a.year; });
  }

  var FUTURE = {
    LAST_REAL: LAST_REAL, CHANGES: CHANGES,
    eraFor: eraFor, summer: summer, startSeason: startSeason, activate: activate,
    youngDraft: youngDraft, seasonGames: seasonGames, trimSchedule: trimSchedule, timeline: timeline,
    castVote: castVote, tally: tally, midSeason: midSeason, BY_ID: BY_ID, PASS: PASS
  };
  if (root) root.FUTURE = FUTURE;
  if (typeof module !== 'undefined' && module.exports) module.exports = FUTURE;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
