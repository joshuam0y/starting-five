// Ratings and progression: window.PROG (and module.exports under Node).
// offseason(state, rng): aging, development toward window.TARGETS for history players,
// a 2K-style age curve toward potential for everyone else, and retirements.
// inSeason(state, rng): one month of small hot and cold streak changes.
(function (root) {
  'use strict';

  var ATTR_KEYS = ['close', 'mid', 'three', 'ft', 'layup', 'dunk', 'post', 'handle', 'pass', 'oreb', 'dreb',
    'steal', 'block', 'perD', 'intD', 'speed', 'vert', 'strength', 'stamina', 'durability', 'oiq', 'diq'];

  // Position weights for the overall, same key order as ATTR_KEYS.
  var POS_WEIGHTS = {
    PG: [0.6, 1.0, 1.2, 0.5, 1.0, 0.3, 0.1, 1.6, 1.6, 0.1, 0.3, 1.0, 0.1, 1.1, 0.1, 1.3, 0.5, 0.2, 0.6, 0.3, 1.3, 0.8],
    SG: [0.7, 1.2, 1.4, 0.6, 1.1, 0.6, 0.2, 1.1, 0.8, 0.2, 0.4, 1.0, 0.2, 1.1, 0.2, 1.1, 0.7, 0.3, 0.6, 0.3, 1.2, 0.8],
    SF: [0.9, 1.1, 1.1, 0.5, 1.0, 0.8, 0.5, 0.8, 0.7, 0.5, 0.7, 0.8, 0.5, 1.0, 0.6, 0.9, 0.8, 0.6, 0.6, 0.3, 1.1, 0.9],
    PF: [1.2, 0.8, 0.5, 0.4, 0.8, 0.9, 1.0, 0.3, 0.4, 1.1, 1.3, 0.4, 1.0, 0.4, 1.2, 0.4, 0.7, 1.1, 0.5, 0.3, 1.0, 1.0],
    C: [1.3, 0.4, 0.2, 0.3, 0.6, 1.0, 1.1, 0.1, 0.3, 1.3, 1.5, 0.3, 1.4, 0.2, 1.5, 0.3, 0.6, 1.3, 0.5, 0.3, 0.9, 1.1]
  };
  var PHYSICAL = { speed: 1, vert: 1, stamina: 1, durability: 1, strength: 0.5 };
  var CRAFT = { three: 1, mid: 1, ft: 1, pass: 1, oiq: 1, diq: 1, post: 0.5 };

  var GAP_ROOM = 2;      // a season inside a gap of his real career: at most this much above his real level
  var LAST_DATA_YEAR = 2026;   // the last season the real ratings cover
  var FORM_MAX = 4;      // in-season form moves a player at most 4 points either way (like 2K's +4 / -4)
  var OVR_MIN = 35, OVR_MAX = 99, ATTR_MIN = 25, ATTR_MAX = 99;

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function mulberry32(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rng) {
    var u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function makeRng(state, rng, salt) {
    if (typeof rng === 'function') return rng;
    var seed = ((state && state.rngSeed) || 12345) ^ Math.imul((state && state.year) || 2013, 2654435761) ^ (salt || 0);
    return mulberry32(seed);
  }
  function primaryPos(pos) {
    var p = String(pos || 'SF').toUpperCase().split(/[-\/ ,]/)[0];
    if (p === 'G') return 'SG';
    if (p === 'F') return 'SF';
    return POS_WEIGHTS[p] ? p : 'SF';
  }
  function teamsOf(state) { return (state && state.teams) || {}; }
  function isNbaTeam(state, abbr) { return !!(abbr && teamsOf(state)[abbr]); }
  function targets() { return root.TARGETS || null; }
  function addTransaction(state, t) { if (state) (state.transactions = state.transactions || []).push(t); }
  function addNews(state, n) { if (state) (state.news = state.news || []).push(n); }

  // Position-weighted mean of the attributes (raw, before the player's own calibration offset).
  function weightedOvr(attrs, pos) {
    if (!attrs) return null;
    var w = POS_WEIGHTS[primaryPos(pos)], s = 0, ws = 0;
    for (var i = 0; i < ATTR_KEYS.length; i++) {
      var v = attrs[ATTR_KEYS[i]];
      if (v == null) continue;
      s += w[i] * v; ws += w[i];
    }
    return ws ? s / ws : null;
  }

  // A hard clamp at 99 piled every attribute of a 97+ player onto 99 (Giannis was 99 in everything, shooting too).
  // Above SOFT_CAP the scaled value bends toward 99 and only nearly reaches it, so a star's weak spots stay lower.
  var SOFT_CAP = 88;
  function softCap(v) { return v <= SOFT_CAP ? v : SOFT_CAP + (ATTR_MAX - SOFT_CAP) * (1 - Math.exp(-(v - SOFT_CAP) / (ATTR_MAX - SOFT_CAP))); }

  // Scales a player's attributes so the position-weighted overall moves by the same amount
  // as the overall, then sets p.ovr. The player's own offset (ovr minus weighted mean) is kept,
  // so the 2K13 calibration of each player survives every change.
  function setOvr(p, target, opts) {
    opts = opts || {};
    target = Math.round(clamp(target, OVR_MIN, OVR_MAX));
    if (!p.attrs) { p.ovr = target; return p; }
    var cur = weightedOvr(p.attrs, p.pos);
    var offset = (p.ovr != null ? p.ovr : cur) - cur;
    var want = target - offset;
    var age = p.age || 25;
    var base = {};
    ATTR_KEYS.forEach(function (k) { base[k] = p.attrs[k] != null ? p.attrs[k] : 50; });
    var declining = want < cur;
    function tilt(k) {
      if (declining && age >= 30) return 1 + 0.7 * (PHYSICAL[k] || 0) - 0.5 * (CRAFT[k] || 0);
      if (!declining && age <= 23) return 1 + 0.3 * (CRAFT[k] || 0) - 0.3 * (PHYSICAL[k] || 0);
      return 1;
    }
    var tilts = {};
    ATTR_KEYS.forEach(function (k) { tilts[k] = tilt(k); });
    function build(kf, round) {
      var a = {};
      ATTR_KEYS.forEach(function (k) {
        var v = base[k] * (1 + (kf - 1) * tilts[k]);
        v = softCap(clamp(v, ATTR_MIN, 400));
        a[k] = round ? Math.round(v) : v;
      });
      return a;
    }
    // Bisection on the scale factor (weighted mean is monotonic in it)
    var lo = 0.3, hi = 2.5;
    for (var it = 0; it < 40; it++) {
      var mid = (lo + hi) / 2;
      if (weightedOvr(build(mid, false), p.pos) < want) lo = mid; else hi = mid;
    }
    var next = build((lo + hi) / 2, true);
    Object.keys(p.attrs).forEach(function (k) { if (next[k] == null) next[k] = p.attrs[k]; });
    p.attrs = next;
    p.ovr = target;
    if (opts.keepPot !== true && p.pot != null && p.pot < target) p.pot = target;
    return p;
  }

  // ---------------------------------------------------------------------------
  // Targets
  // ---------------------------------------------------------------------------
  // state (optional): a save where an injury-fate player stayed healthy carries his own targets
  // in state.prog.fateTargets[id]; everyone else follows window.TARGETS.
  function targetInfo(id, state) {
    var T = targets();
    var ft = state && state.prog && state.prog.fateTargets;
    var t = (ft && ft[id]) || (T && T[id]);
    if (!t) return null;
    // seasons he was out of the NBA (overseas, unsigned, hurt) carry a placeholder 2K rating, not his
    // level: they are skipped and the seasons around them fill the gap (Nate Wolters 72, then 56 in Europe)
    if (Array.isArray(t.out) && t.out.length) {
      var t2 = {};
      Object.keys(t).forEach(function (k) { if (!(/^\d{4}$/.test(k) && t.out.indexOf(+k) >= 0)) t2[k] = t[k]; });
      t = t2;
    }
    var years = Object.keys(t).filter(function (k) { return /^\d{4}$/.test(k) && t[k] != null; })
      .map(Number).sort(function (a, b) { return a - b; });
    if (!years.length && t.retire == null) return null;
    return { t: t, years: years, first: years[0], last: years[years.length - 1], retire: t.retire != null ? +t.retire : null };
  }
  // Target overall for a season (season-ending year). Interpolates gaps; null outside the known range.
  // Always on the 2K13 scale (scaleRating), whatever 2K game the real rating came from.
  function targetFor(info, year) {
    if (!info || !info.years.length) return null;
    var t = info.t;
    if (t[year] != null) return scaleRating(year, +t[year]);
    if (year < info.first || year > info.last) return null;
    var a = info.first, b = info.last;
    info.years.forEach(function (y) { if (y < year && y > a) a = y; if (y > year && y < b) b = y; });
    return scaleRating(year, +t[a] + (+t[b] - +t[a]) * (year - a) / (b - a));
  }

  // ---------------------------------------------------------------------------
  // One rating scale for every era. The real ratings come from each year's 2K game, and later games
  // rate everyone higher (2K13: median 68, bottom tenth 56, top 3% 87; 2K26: 76, 70 and 92), so an
  // undrafted rookie in 2021 came in at 77. scaleRating(year, v) maps a rating to the 2K13 rating at
  // the same league percentile (from the real ratings of that season, data/targets.js), so a role
  // player looks like a 2K13 role player in every season. 2013 and earlier stay as they are; years
  // after the data use its last season.
  // ---------------------------------------------------------------------------
  // the tables follow the targets table in use: a league that opens in another season swaps it (league.js useStart),
  // and one cache for every league made a later league's ratings depend on which league was built first
  var BASE_YEAR = 2013, scaleCache = null, scaleFor = null;
  function scaleTables() {
    var T = targets();
    if (scaleCache && scaleFor === T) return scaleCache;
    scaleFor = T;
    var by = {};
    if (T) Object.keys(T).forEach(function (id) {
      var t = T[id];
      for (var k in t) if (/^\d{4}$/.test(k) && typeof t[k] === 'number') (by[k] = by[k] || []).push(t[k]);
    });
    Object.keys(by).forEach(function (k) { by[k].sort(function (a, b) { return a - b; }); });
    var years = Object.keys(by).map(Number).filter(function (y) { return by[y].length >= 200; }).sort(function (a, b) { return a - b; });
    scaleCache = { by: by, years: years, last: years.length ? years[years.length - 1] : BASE_YEAR };
    return scaleCache;
  }
  function midRank(a, v) {
    var lo = 0, hi = a.length;
    while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; }
    var below = lo, eq = 0;
    while (below + eq < a.length && a[below + eq] === v) eq++;
    if (eq) return (below + eq / 2) / a.length;
    // between two values: interpolate the rank
    if (below === 0 || below === a.length) return below / a.length;
    var x0 = a[below - 1], x1 = a[below];
    return (below - 0.5 + (v - x0) / (x1 - x0)) / a.length;
  }
  function quantileOf(a, r) {
    var x = r * a.length - 0.5, i = Math.floor(x), f = x - i;
    if (i < 0) return a[0];
    if (i >= a.length - 1) return a[a.length - 1];
    return a[i] + (a[i + 1] - a[i]) * f;
  }
  function scaleRating(year, v) {
    if (v == null || !isFinite(v)) return v;
    year = +year;
    if (!(year > BASE_YEAR)) return v;
    var S = scaleTables(), base = S.by[BASE_YEAR];
    if (!base || !S.years.length) return v;
    var y = Math.min(year, S.last), A = S.by[y];
    if (!A) { S.years.forEach(function (k) { if (k <= year) y = k; }); A = S.by[y]; }
    if (!A || A === base) return v;
    if (v >= A[A.length - 1]) return Math.min(99, base[base.length - 1] - (A[A.length - 1] - v));
    if (v <= A[0]) return base[0] - (A[0] - v);
    return Math.round(quantileOf(base, midRank(A, v)) * 10) / 10;
  }

  // ---------------------------------------------------------------------------
  // Injury fates: careers real injuries derailed. Once per save (deterministic from the seed) each one
  // either follows the real story or stays healthy from the injury season on: his targets hold near the
  // pre-injury level, then age normally, and he retires at a normal age. Never shown in the UI.
  // from = the season (season-ending year) the injury hit.
  // ---------------------------------------------------------------------------
  var INJURY_FATES = {
    bynuman01: { from: 2013, note: 'knees, missed all of 2012-13 and was done after 2013-14' },
    roybr01: { from: 2013, note: 'degenerative knees, retired in 2011, five games for Minnesota in 2012-13' },
    rosede01: { from: 2013, note: 'torn ACL in April 2012, then torn meniscus in 2013-14 and more knee trouble' },
    grangda01: { from: 2013, note: 'knee tendinosis in 2012-13, never the same' },
    thomais02: { from: 2018, note: 'hip injury in 2017-18' },
    walljo01: { from: 2019, note: 'heel surgery and a ruptured Achilles in 2019' },
    couside01: { from: 2018, note: 'ruptured Achilles in January 2018, torn ACL in 2019' },
    thompkl01: { from: 2020, note: 'torn ACL in the 2019 Finals, ruptured Achilles in 2020' },
    duranke01: { from: 2020, note: 'ruptured Achilles in the 2019 Finals, recovered', small: true },
    haywago01: { from: 2018, note: 'broken leg in the 2017-18 opener' },
    parsoch01: { from: 2017, note: 'knee surgeries from 2016 on' },
    georgpa01: { from: 2015, note: 'broken leg in August 2014, recovered', small: true },
    leonaka01: { from: 2018, note: 'quad injury in 2017-18, torn ACL in 2021' },
    willizi01: { from: 2020, note: 'knee and foot injuries from his rookie season on' },
    balllo01: { from: 2022, note: 'knee injury in January 2022, out two full seasons' },
    parkeja01: { from: 2015, note: 'torn ACL in December 2014 and again in 2017' },
    exumda01: { from: 2016, note: 'torn ACL in August 2015' },
    embiijo01: { from: 2015, note: 'foot injuries, missed 2014-15 and 2015-16' },
    jennibr01: { from: 2015, note: 'ruptured Achilles in January 2015, never the same' },
    matthwe02: { from: 2015, note: 'ruptured Achilles in March 2015' },
    gayru01: { from: 2017, note: 'ruptured Achilles in January 2017' },
    bradlav01: { from: 2019, note: 'sports hernia surgery in 2018 and leg injuries after' },
    // a number 1 pick whose shoulder condition derailed him: the healthy path grows toward his projection
    fultzma01: { from: 2018, note: 'thoracic outlet syndrome in 2017-18', grow: [82, 86], quiet: true },
    // career fate (not an injury): left the NBA in 2015; the other path keeps him playing
    sandela01: { from: 2015, note: 'left the NBA in 2015', type: 'career', chance: 0.4, quiet: true }
  };
  function hashStr(str) {
    var h = 2166136261 >>> 0;
    str = String(str);
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  // Healthy projection: hold the pre-injury level (young players grow a little), then age normally.
  // Never below what he really did (players who recovered, like Durant, change little).
  function healthyTargets(id, p, fate, rng) {
    var T = targets(), t = T && T[id];
    if (!t || !p) return null;
    var from = fate.from;
    var base = p.draftYear && p.team === 'DRAFT' ? +p.draftYear : 2013;
    var ageAt = function (y) { return (p.age || 22) + (y - base); };
    var before = t[from - 1] != null ? +t[from - 1] : null, at = t[from] != null ? +t[from] : null;
    var L = Math.max(before != null ? before : -1, at != null ? at : -1);
    if (L < 0) L = p.ovr || 70;
    var star = L >= 85;
    var retireAge = (star ? 34 : 33) + Math.floor(rng() * 3);   // last season played at this age
    var retireH = from + Math.max(1, retireAge - ageAt(from) + 1);
    var out = {};
    Object.keys(t).forEach(function (k) { out[k] = Array.isArray(t[k]) ? t[k].slice() : t[k]; });
    var years = Object.keys(t).filter(function (k) { return /^\d{4}$/.test(k); }).map(Number);
    var lastReal = years.length ? Math.max.apply(null, years) : from;
    var end = Math.max(lastReal, Math.min(2026, retireH - 1));
    var young = ageAt(from) <= 22;
    var v = L, goal = fate.grow ? fate.grow[0] + rng() * (fate.grow[1] - fate.grow[0]) : null;
    for (var y = from; y <= end; y++) {
      var a = ageAt(y);
      if (y > from && goal != null && a <= 25) v += Math.max(0, (goal - v) * 0.4);   // develops like a top pick
      // hold the pre-injury level (only a very young player still grows a little), then age normally
      else if (y > from) v += a <= 25 && young ? 1 : a <= 29 ? 0 : a === 30 ? -1 : a <= 32 ? -1.5 : a <= 34 ? -2.5 : -3.5;
      v = Math.min(v, goal != null ? goal : young ? L + 4 : L);
      var real = t[y] != null ? +t[y] : null;
      out[y] = Math.round(Math.max(real != null ? real : 0, Math.min(99, v)));
    }
    if (Array.isArray(out.out)) { out.out = out.out.filter(function (y) { return y < from; }); if (!out.out.length) delete out.out; }
    if (t.retire != null) out.retire = Math.max(+t.retire, retireH);
    return out;
  }
  // Rolls every injury fate once for a new save. Sets p.fate = "healthy" | "real" and, for healthy ones,
  // state.prog.fateTargets[id]. Clears a real 2012-13 injury and an injury redshirt for healthy players.
  function rollFates(state) {
    state.prog = state.prog || {};
    if (state.prog.fatesRolled) return state.prog.fateTargets || {};
    state.prog.fatesRolled = true;
    state.prog.fateTargets = state.prog.fateTargets || {};
    var players = state.players || {};
    Object.keys(INJURY_FATES).forEach(function (id) {
      var p = players[id], fate = INJURY_FATES[id];
      if (!p || p.retired) return;
      var r = mulberry32(hashStr((state.rngSeed || 1) + ':fate:' + id));
      if (r() >= (fate.chance != null ? fate.chance : 0.5)) { p.fate = 'real'; return; }
      var ht = healthyTargets(id, p, fate, r);
      if (!ht) { p.fate = 'real'; return; }
      p.fate = 'healthy';
      state.prog.fateTargets[id] = ht;
      var peak = 0;
      Object.keys(ht).forEach(function (k) { if (/^\d{4}$/.test(k)) peak = Math.max(peak, scaleRating(+k, +ht[k])); });
      if (peak && (p.pot == null || p.pot < peak)) p.pot = Math.min(99, peak);
      if (fate.from <= (state.year || 2013) && p.injury && p.injury.type !== 'Playing overseas') p.injury = null;
      // a prospect who really sat out his first seasons hurt arrives on time
      if (p.team === 'DRAFT' && p.arrivalYear != null && p.draftYear != null && fate.from <= +p.draftYear + 1) p.arrivalYear = +p.draftYear + 1;
    });
    return state.prog.fateTargets;
  }
  // News when a healthy fate matters: he played the season his real injury took away.
  function fateNews(state, year) {
    var out = [], ps = (state.season && state.season.playerStats) || {};
    Object.keys(INJURY_FATES).forEach(function (id) {
      var p = state.players && state.players[id], fate = INJURY_FATES[id], T = targets();
      if (!p || p.fate !== 'healthy' || p.retired || fate.small || fate.quiet) return;
      var real = T && T[id], st = ps[id];
      var hurtYear = year === fate.from || (real && Array.isArray(real.out) && real.out.indexOf(year) >= 0);
      if (!hurtYear || !st || st.g < 60) return;
      out.push({ headline: p.name + ' plays ' + st.g + ' games', body: p.name + ' stayed healthy all season and played ' + st.g + ' games.', ids: [id] });
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // Variety for history players: a persistent personal offset p.prog = { drift, boost }.
  // drift: a random walk each offseason, pulled back toward 0, clamped to +-6.
  // boost: breakouts and stalls, which fade slowly, clamped to +-10.
  // Playing time (25 and under) and major injuries move drift for everyone (fictional players too).
  // ---------------------------------------------------------------------------
  var SETTINGS = { variety: true };   // PROG.settings.variety = false: careers follow history with tiny noise
  var DRIFT_SD = 1.2, DRIFT_MEAN = 0.2, DRIFT_PULL = 0.7, DRIFT_PULL_UP = 0.7, DRIFT_MAX = 6, BOOST_KEEP = 0.9, BOOST_MAX = 8, STAR = 90, STAR_CAP = 2, OFF_MAX = 9;
  var BREAKOUT = 0.05, STALL = 0.05, NO_BLOOM = 0.15, OFF_PATH = 0.3, HEALTHY_CAP_FROM = 85, LOST_MAX = 25, NON_STAR_PEAK = 88, NON_STAR_MAX = 93;   // per young player per season (breakouts up to +9 over his real arc)
  var MAJOR_INJURY = /ACL|Achilles|Patellar/i;
  function seasonContext(state, done) {
    var season = state.season && (state.season.year == null || +state.season.year === done) ? state.season : null;
    var teamGames = 0;
    if (season && season.standings) Object.keys(season.standings).forEach(function (a) { var s = season.standings[a]; teamGames = Math.max(teamGames, (s.w || 0) + (s.l || 0)); });
    var gl = state.gleague && +state.gleague.year === done ? state.gleague.stats || {} : {};
    return { stats: (season && season.playerStats) || {}, gl: gl, inj: (season && season.injuryLog) || {}, teamGames: teamGames || 82, has: !!(season && season.playerStats && Object.keys(season.playerStats).length) };
  }
  // Drift change from last season's minutes (25 and under) and injuries. age = his age during that season.
  function seasonEffects(state, p, id, age, C, rng) {
    var out = { pt: 0, inj: 0, major: false };
    if (!C.has) return out;
    var lg = C.inj[id];
    if (lg && (lg.games >= 40 || lg.total >= 40 || MAJOR_INJURY.test(lg.type || ''))) {
      out.major = true;
      out.inj = -((age >= 30 ? 2 : 1) + rng() * 2);
    }
    if (age <= 25 && !(p.stashedUntil && +p.stashedUntil > (state.year || 0))) {
      var st = C.stats[id], g2 = C.gl[id];
      var nbaMin = st ? +st.min || 0 : 0, glMin = g2 ? +g2.min || 0 : 0;
      var missed = lg ? Math.min(C.teamGames, lg.total || lg.games || 0) : 0;
      var avail = Math.max(10, C.teamGames - missed);
      var mpg = (nbaMin + 0.5 * glMin) / avail;
      var played = (st && st.g) || (g2 && g2.g) || isNbaTeam(state, p.team);
      if (played) out.mpg = mpg;   // for the growth he misses when he does not play (offseason)
      if (played && mpg >= 24) out.pt = 0.5 + Math.min(0.5, (mpg - 24) / 20);
      else if (played && mpg < 10 && !out.major) out.pt = -(0.75 + Math.min(0.75, (10 - mpg) / 13));
    } else if (age <= 29) {
      // role in his prime (26 to 29): a real starter's role keeps him a little above his real path,
      // being buried on a bench pushes him a little below it (Harden-type role changes)
      var st2 = C.stats[id], lg2 = C.inj[id];
      var miss2 = lg2 ? Math.min(C.teamGames, lg2.total || lg2.games || 0) : 0;
      var mpg2 = st2 ? (+st2.min || 0) / Math.max(10, C.teamGames - miss2) : 0;
      if (st2 && st2.g && mpg2 >= 30) out.pt = 0.3 + Math.min(0.3, (mpg2 - 30) / 20);
      else if (isNbaTeam(state, p.team) && mpg2 < 12 && !out.major) out.pt = -(0.4 + Math.min(0.4, (12 - mpg2) / 15));
    }
    // How well he played: production per minute against what is normal for his overall this season.
    // A great season pushes him up about a point, a bad one pulls him down (less for a star; 31 and up
    // get half the upside). Only real minutes count.
    out.prod = 0;
    var ln = C.stats[id], fit = prodFit(state, C);
    if (fit && ln && (+ln.min || 0) >= PROD_MIN) {
      var z = (eff36(ln) - (fit.a + fit.b * (p.ovr || 0))) / fit.sd;
      // a bad season costs an established player less (a 75 the full amount, a 95 about half): one off
      // year from LeBron does not mean what it means for a role player
      var level = z < 0 ? clamp(1 - ((p.ovr || 0) - 75) / 40, 0.45, 1) : 1;
      out.prod = clamp(z, -2, 2) * PROD_K * (z > 0 && age >= 31 ? 0.5 : 1) * level;
    }
    return out;
  }
  // production per 36 minutes: points, rebounds, assists, steals, blocks, minus missed shots and turnovers
  function eff36(ln) {
    var e = (ln.pts || 0) + (ln.oreb || 0) + (ln.dreb || 0) + (ln.ast || 0) + (ln.stl || 0) + (ln.blk || 0)
      - ((ln.fga || 0) - (ln.fgm || 0)) - ((ln.fta || 0) - (ln.ftm || 0)) - (ln.tov || 0);
    return 36 * e / Math.max(1, ln.min || 0);
  }
  var PROD_MIN = 800, PROD_K = 0.6;
  // the season's line of production by overall (minutes weighted least squares) and its spread, once per offseason
  function prodFit(state, C) {
    if (C.prodFit !== undefined) return C.prodFit;
    var xs = [], ys = [], ws = [];
    Object.keys(C.stats).forEach(function (id) {
      var ln = C.stats[id], p = state.players && state.players[id];
      if (!p || !ln || (+ln.min || 0) < PROD_MIN) return;
      xs.push(p.ovr || 0); ys.push(eff36(ln)); ws.push(+ln.min);
    });
    if (xs.length < 60) return (C.prodFit = null);
    var W = 0, mx = 0, my = 0;
    xs.forEach(function (x, i) { W += ws[i]; mx += ws[i] * x; my += ws[i] * ys[i]; });
    mx /= W; my /= W;
    var sxy = 0, sxx = 0;
    xs.forEach(function (x, i) { sxy += ws[i] * (x - mx) * (ys[i] - my); sxx += ws[i] * (x - mx) * (x - mx); });
    var b = sxx > 0 ? sxy / sxx : 0, a = my - b * mx, ss = 0;
    xs.forEach(function (x, i) { var r = ys[i] - (a + b * x); ss += ws[i] * r * r; });
    return (C.prodFit = { a: a, b: b, sd: Math.max(0.5, Math.sqrt(ss / W)) });
  }
  function realPeak(info) {
    if (info.peak == null) { var b = 0; info.years.forEach(function (y) { b = Math.max(b, scaleRating(y, +info.t[y])); }); info.peak = b; }
    return info.peak;
  }
  function peakYear(info) {
    var best = null, by = null;
    info.years.forEach(function (y) { var v = scaleRating(y, +info.t[y]); if (best == null || v > best) { best = v; by = y; } });
    return by;
  }

  // ---------------------------------------------------------------------------
  // Age curve (players without a history target for the season)
  // ---------------------------------------------------------------------------
  function ageCurveDelta(age, ovr, pot, rng) {
    var gap = Math.max(0, (pot || ovr) - ovr), mean, sd;
    if (age <= 20) { mean = 0.5 + gap * 0.28; sd = 2.2; }
    else if (age <= 22) { mean = 0.4 + gap * 0.26; sd = 2.1; }
    else if (age <= 24) { mean = 0.2 + gap * 0.24; sd = 1.9; }
    else if (age <= 26) { mean = gap * 0.22; sd = 1.7; }
    else if (age <= 28) { mean = gap * 0.18; sd = 1.5; }
    else if (age <= 30) { mean = -0.4 + gap * 0.1; sd = 1.5; }
    else if (age <= 32) { mean = -1.5; sd = 1.5; }
    else if (age <= 34) { mean = -2.6; sd = 1.6; }
    else if (age <= 36) { mean = -4.0; sd = 1.8; }
    else { mean = -5.5; sd = 2.0; }
    var d = mean + gauss(rng) * sd;
    // Occasional breakout or bust for young players
    if (age <= 25 && rng() < 0.05) d += (rng() < 0.55 ? 1 : -1) * (3 + rng() * 3);
    return d;
  }
  // A real career that ended young (James Young, RJ Hampton, AJ Griffin; a top-10 pick up to 27, like
  // Derrick Williams) has no real ratings left, so
  // each save draws once what he might have been: the upside of his draft slot (about 85 for a top 5
  // pick, 77 mid first round, 73 second round) with a wide spread. Minutes and breakouts take him there.
  // his real overall pick: from the save's draft, else data/draft-prior.js for the October 2012 league
  function draftPick(p) {
    if (p.draft && +p.draft.pick) return +p.draft.pick;
    var D = root && root.DRAFT_PRIOR, d = D && D[p.id];
    return d ? +d[1] : null;
  }
  function whatIf(p, rng) {
    if (p.whatIf == null) {
      var slot = draftPick(p) || 50;
      var up = 72 + 14 * Math.exp(-(slot - 1) / 15);
      p.whatIf = Math.round(clamp(up + gauss(rng) * 4, p.ovr + 1, 90));
    }
    return Math.max(p.ovr, p.whatIf);
  }
  function adjustPot(p, age, rng, isHistory, info, next) {
    if (isHistory) {
      // Potential follows what happens in this save: the best real rating still ahead of him (his
      // healthy path for healthy-fate players) plus his personal drift and breakouts or stalls
      if (SETTINGS.variety && info && info.years && info.years.length) {
        var rem = null;
        info.years.forEach(function (y) { if (y >= next) { var v = scaleRating(y, +info.t[y]); if (rem == null || v > rem) rem = v; } });
        // what-if ceiling: careers that ended by 25, or by 27 for a top-10 pick (Derrick Williams, Bennett)
        if (p.offPath) rem = null;
        var wi = rem == null && (age <= 25 || (age <= 27 && (draftPick(p) || 99) <= 10) || (p.offPath && age <= 28));
        if (rem == null) rem = wi ? whatIf(p, rng) : p.ovr;
        // his real ratings stop at the last real season: a young player's ceiling comes from the age curve instead
        // (about +10 at 19, +7 at 21, +4 at 23), drawn once per save with a spread, so some boom and some stall
        var lastY = Math.max.apply(null, info.years);
        if (lastY >= LAST_DATA_YEAR && age <= 25 && !p.offPath) {
          if (p.projPot == null) {
            var grow = { 18: 11, 19: 10, 20: 9, 21: 7, 22: 5, 23: 4, 24: 2, 25: 1 }[age] || 0;
            p.projPot = Math.round(clamp(p.ovr + grow * (0.55 + 0.5 * rng()) + gauss(rng) * 2.5, p.ovr, 97));
          }
          rem = Math.max(rem, p.projPot);
        }
        var pr = p.prog || {}, off = (pr.drift || 0) + (pr.boost || 0);
        if (wi) off = Math.min(off, 3);   // the what-if ceiling moves only a little with his form
        off += pr.lost || 0;   // growth he missed by not playing also lowers his ceiling
        if (rem >= STAR || (p.fate === 'healthy' && rem >= HEALTHY_CAP_FROM)) off = Math.min(off, STAR_CAP);
        var pot = rem + off * (age <= 27 ? 1 : 0.5);
        p.pot = clamp(Math.max(Math.round(pot), p.ovr), OVR_MIN, OVR_MAX);
        return;
      }
      if (p.pot == null || p.pot < p.ovr) p.pot = p.ovr;
      return;
    }
    var pot = p.pot != null ? p.pot : p.ovr;
    // a real young player with no ratings past the real data (the newest draft classes): the same age-curve ceiling
    if (p.pot == null && age <= 25 && p.projPot == null) {
      var g2 = { 18: 11, 19: 10, 20: 9, 21: 7, 22: 5, 23: 4, 24: 2, 25: 1 }[age] || 0;
      p.projPot = Math.round(clamp(p.ovr + g2 * (0.55 + 0.5 * rng()) + gauss(rng) * 2.5, p.ovr, 97));
    }
    if (p.projPot != null && age <= 25) pot = Math.max(pot, p.projPot);
    if (age <= 25) pot += Math.round(gauss(rng) * 1.2);
    if (age >= 30) pot = p.ovr;
    else if (age >= 27) pot = Math.min(pot, p.ovr + 3);
    p.pot = clamp(Math.max(pot, p.ovr), OVR_MIN, OVR_MAX);
  }

  // ---------------------------------------------------------------------------
  // Retirement
  // ---------------------------------------------------------------------------
  function ageRetireChance(age, ovr, unsigned) {
    var table = { 30: 0.02, 31: 0.04, 32: 0.07, 33: 0.12, 34: 0.2, 35: 0.32, 36: 0.45, 37: 0.6, 38: 0.72, 39: 0.85, 40: 0.92 };
    var p = age < 30 ? 0 : (age > 40 ? 1 : table[age]);
    if (ovr >= 85) p *= 0.2; else if (ovr >= 80) p *= 0.4; else if (ovr >= 75) p *= 0.7;
    else if (ovr < 55) p *= 2.5; else if (ovr < 62) p *= 1.5;
    if (unsigned) {
      if (age >= 25 && ovr < 62) p += 0.35;
      else if (age >= 23 && ovr < 55) p += 0.3;
      else if (age >= 31) p += 0.15;
    }
    return clamp(p, 0, 1);
  }
  // seasonDone = the season just finished (season-ending year).
  // Real retirements happen in the real summer: TARGETS retire is the first season he did not play,
  // so retire - 1 is his last real season. Nobody keeps playing past it unless the sim has made him
  // clearly better than he really was, and even then only for a season or two.
  var KEEP_OVR = 76;   // still a starter: retirement by age and rating instead of the real calendar
  function historyRetireChance(info, seasonDone, p, unsigned) {
    var r = info.retire != null ? info.retire - 1 : null;
    if (r == null) {
      if (info.last != null && seasonDone >= info.last) return null; // past the data: use the age model
      return 0;
    }
    var d = seasonDone - r, ch;
    var real = targetFor(info, Math.min(seasonDone, r));   // how good he really was at that point
    var better = real != null ? p.ovr - real : 0;           // positive: the sim made him better
    // History as a guide, not a script: around his real last season he may stay a year or two
    // longer when he is still playing well, or leave early when he is old and slipping
    var age = p.age || 0, good = (p.ovr || 0) >= 82;
    // careers that injuries really ended (Bynum's knees on his real-fate path) end on time
    if (INJURY_FATES[p.id] && p.fate !== 'healthy' && d >= 0) return d === 0 ? 0.96 : 1;
    // past his real exit and still a starter (or clearly better than he really was): the calendar stops
    // deciding, age and rating do, like for made-up players (a 75+ player can last to 38 or so, rarely 40)
    if (d >= 0 && ((p.ovr || 0) >= KEEP_OVR || better >= 4)) return ageRetireChance(age + 1, p.ovr || 0, unsigned);
    if (d < -2) ch = 0;
    else if (d === -2) ch = age >= 35 && better <= -4 ? 0.12 : 0;
    else if (d === -1) ch = age >= 34 ? 0.1 : 0.03;
    else if (d === 0) ch = 0.75;
    else if (d === 1) ch = 0.7;
    else if (d === 2) ch = 0.85;
    else ch = 1;
    if (d >= 0 && d <= 2) {
      if (better >= 6) ch = d === 0 ? 0.3 : d === 1 ? 0.5 : 0.75;        // much better than he really was
      else if (better >= 3) ch = d === 0 ? 0.45 : d === 1 ? 0.6 : 0.8;
      else if (better <= -3) ch = Math.max(ch, d === 0 ? 0.95 : 1);     // already worse: on time
      if (good) ch *= 0.7;                                              // still a starter-level player
    }
    // his personal arc: well below his real self may retire a year early
    var off = p.prog ? (p.prog.drift || 0) + (p.prog.boost || 0) : 0;
    if (off <= -4 && d === -1) ch = Math.max(ch, 0.25);
    if (d === -1 && better <= -4 && age >= 33) ch = Math.max(ch, 0.3);
    if (d < 0 && better > 2) ch *= 0.5;
    // The sim made him much worse than he really was: he leaves earlier
    if (real != null && better < -8 && age >= 30) ch = Math.max(ch, 0.25);
    // nobody signed him: veterans past their real exit mostly call it a career
    if (unsigned && d >= 0) ch = Math.max(ch, 0.85);
    // Young players whose real careers ended early (MKG at 26, Bennett at 25) did not really retire:
    // they went unsigned. Here they stay in free agency, keep playing if a team wants them, and only
    // retire after going unsigned for a season or two.
    // Careers that injuries really ended (Bynum's knees on his real-fate path) still end on time.
    var injuryEnded = INJURY_FATES[p.id] && p.fate !== 'healthy';
    if (d >= 0 && (p.age || 0) < 31 && !injuryEnded) ch = unsigned ? (d === 0 ? 0.35 : d === 1 ? 0.6 : 1) : 0;
    return clamp(ch, 0, 1);
  }
  function retire(state, p, year) {
    p.retired = true;
    p.retiredYear = year;
    p.lastTeam = p.team;
    p.team = 'RET';
    p.injury = null;
    p.stashedUntil = null;
    p.contract = { salaries: [], option: null, rookie: false, twoWay: false, signedYear: p.contract && p.contract.signedYear || null };
    var day = state.day || 0;
    addTransaction(state, { year: year, day: day, type: 'retire', text: p.name + ' retired' + (p.lastTeam && p.lastTeam !== 'FA' ? ' (' + p.lastTeam + ')' : '') + ' at ' + p.age + '.', ids: [p.id] });
    if (p.ovr >= 78 || (p.awards && p.awards.length >= 3)) {
      addNews(state, { year: year, day: day, headline: p.name + ' retires', body: p.name + ' announced his retirement at age ' + p.age + ', after ' + (p.yearsPro || 'many') + ' seasons.', ids: [p.id] });
    }
  }

  // ---------------------------------------------------------------------------
  // Offseason
  // ---------------------------------------------------------------------------
  var OFFSEASON_PHASES = { playoffs: 1, draftLottery: 1, draft: 1, resign: 1, freeAgency: 1, training: 1 };
  function seasonAhead(state) {
    // Before the year rolls over (offseason phases) the next season is year + 1.
    return OFFSEASON_PHASES[state.phase] ? state.year + 1 : state.year;
  }
  function draftedThisSummer(p, seasonDone) {
    if (p.team === 'DRAFT') return true;
    if (p.draft && p.draft.year === seasonDone) return true;
    if (p.draftYear === seasonDone && !p.yearsPro) return true;
    return false;
  }

  function retireRoll(state, p, seasonDone, rng) {
    var info = targetInfo(p.id, state);
    var age = (p.age || 22) + 1; // his age next season
    var ch = info && !p.offPath ? historyRetireChance(info, seasonDone, p, !isNbaTeam(state, p.team)) : null;
    if (ch == null) ch = ageRetireChance(age, p.ovr - (p.form || 0), !isNbaTeam(state, p.team));
    if (p.farewellYear && p.farewellYear <= seasonDone) ch = 1;   // he announced his final season (js/stories.js)
    if (p.stashedUntil) ch *= 0.2; // rights held, still overseas
    return ch > 0 && rng() < ch;
  }

  // Retirements for the summer after seasonDone. Runs once per summer: DRAFT.lottery calls it right
  // after the season (so teams can replace retirees in free agency); offseason() runs it if nobody did.
  function retirements(state, rng, opts) {
    opts = opts || {};
    rng = makeRng(state, rng, 0x77);
    var done = opts.seasonDone != null ? opts.seasonDone : (OFFSEASON_PHASES[state.phase] ? state.year : state.year - 1);
    state.prog = state.prog || {};
    var out = [];
    if (state.prog.lastRetire != null && state.prog.lastRetire >= done && !opts.force) return out;
    state.prog.lastRetire = done;
    var players = state.players || {};
    Object.keys(players).forEach(function (id) {
      var p = players[id];
      if (!p || p.retired || p.team === 'RET' || draftedThisSummer(p, done)) return;
      if (retireRoll(state, p, done, rng)) { retire(state, p, done); out.push(id); }
    });
    return out;
  }

  // opts.year: the season being prepared (season-ending year); default from state.phase.
  function offseason(state, rng, opts) {
    opts = opts || {};
    rng = makeRng(state, rng, 0x51);
    var next = opts.year != null ? opts.year : seasonAhead(state);
    var done = next - 1;
    state.prog = state.prog || {};
    var out = { year: next, retired: [], changes: [] };
    if (state.prog.lastOffseason != null && state.prog.lastOffseason >= next && !opts.force) return out;
    state.prog.lastOffseason = next;
    out.retired = retirements(state, rng, { seasonDone: done, force: opts.force });
    var players = state.players || {};
    if (!state.prog.fatesRolled) rollFates(state);
    var C = seasonContext(state, done);
    // Before and after numbers for the progression page: { id: [old, new, age] } (no potential)
    var report = { year: next, players: {}, rookies: [] };
    Object.keys(players).forEach(function (id) {
      var p = players[id];
      if (!p || p.retired || p.team === 'RET') return;
      if (draftedThisSummer(p, done)) {
        if (isNbaTeam(state, p.team)) report.rookies.push(id);
        return;
      }
      var shown = p.ovr;
      // Remove any in-season streak before developing
      if (p.form) { setOvr(p, p.ovr - p.form, { keepPot: true }); }
      p.form = 0;
      if (p.moodAdj) { setOvr(p, p.ovr - p.moodAdj, { keepPot: true }); p.moodAdj = 0; }   // the mood swing starts over next season
      // most of what a long injury took comes back over the summer (about 60%)
      if (p.injPen) { setOvr(p, p.ovr + Math.ceil(p.injPen * 0.6), { keepPot: true }); p.injPen = 0; }
      var before = p.ovr;
      var seasonAge = p.age || 22;
      p.age = seasonAge + 1;
      var info = targetInfo(id, state);
      var tgt = info ? targetFor(info, next) : null;
      // A top-10 pick on a real bust path who plays well here may leave it (Derrick Williams, Anthony
      // Bennett): from then on he grows toward his draft slot's ceiling instead of following real life
      if (tgt != null && !p.offPath && SETTINGS.variety && p.age <= 25 && (draftPick(p) || 99) <= 10 && C.has) {
        var promise = 72 + 14 * Math.exp(-(draftPick(p) - 1) / 15), lnB = C.stats[id];
        var mpgB = lnB && lnB.g ? (+lnB.min || 0) / lnB.g : 0, fitB = prodFit(state, C);
        var zB = fitB && lnB && (+lnB.min || 0) >= PROD_MIN ? (eff36(lnB) - (fitB.a + fitB.b * (p.ovr || 0))) / fitB.sd : -9;
        if (tgt <= promise - 5 && mpgB >= 24 && zB >= 0.5 && rng() < OFF_PATH) p.offPath = next;
      }
      if (p.offPath) tgt = null;
      // no real rating for that season (past the real data): his own age curve and potential decide, not his last
      // real rating (a start-today breakout like Acuff stays a breakout instead of sliding back to his pre-season 75)
      if (tgt != null && info && info.years && info.years.length && Math.max.apply(null, info.years) < next) tgt = null;
      var eff = SETTINGS.variety ? seasonEffects(state, p, id, seasonAge, C, rng) : { pt: 0, inj: 0, prod: 0 };
      var newOvr;
      if (tgt != null && !SETTINGS.variety) {
        // no-variance mode (tests and comparisons): stay close to the real arc
        var prevT = targetFor(info, done), prevDev = prevT != null ? before - prevT : 0;
        newOvr = tgt + clamp(0.3 * prevDev + gauss(rng) * 0.8, -2.5, 2.5);
      } else if (tgt != null) {
        // History as a guide, with real variety: real target + personal drift + breakouts + small noise
        var pr = p.prog = p.prog || { drift: 0, boost: 0 };
        var d0 = pr.drift || 0;
        pr.drift = clamp(d0 * (d0 > 0 ? DRIFT_PULL_UP : DRIFT_PULL) + DRIFT_MEAN + gauss(rng) * DRIFT_SD + eff.pt + eff.inj + (eff.prod || 0), -DRIFT_MAX, DRIFT_MAX);   // the small mean offsets injuries and the star cap
        var prevTgt = targetFor(info, done), realMove = prevTgt != null ? tgt - prevTgt : 0;
        // A real drop before 31 often came from injuries or a lost role that did not happen here: a
        // healthy starter who played big minutes keeps about half of it (Avery Bradley at 28)
        var line0 = C.stats[id], gp0 = line0 ? +line0.g || 0 : 0, mpg0 = gp0 ? (+line0.min || 0) / gp0 : 0;
        if (realMove <= -3 && p.age <= 30 && gp0 >= 0.7 * C.teamGames && mpg0 >= 28) pr.drift = Math.min(DRIFT_MAX + 2, pr.drift - 0.5 * realMove);
        // the tight cap is for stars and healthy-fate stars (Rose, Klay); a healthy-fate role player
        // (Bradley, Jennings) gets the normal room to grow
        // Growth he never got: a young player on the user's team grows only as much as he plays (24+ mpg
        // all of his real growth, under 8 about a third). It stays lost, and he wins a quarter of it back
        // each season he plays 24+. AI teams follow how the real teams developed their players.
        pr.lost = pr.lost || 0;
        if (p.team === state.userTeam && eff.mpg != null && seasonAge <= 24 && realMove > 0) {
          var share = eff.mpg >= 24 ? 1 : eff.mpg >= 15 ? 0.8 : eff.mpg >= 8 ? 0.55 : 0.35;
          pr.lost -= realMove * (1 - share);
        }
        if (pr.lost < 0 && eff.mpg != null && eff.mpg >= 24) pr.lost *= 0.75;
        if (pr.lost < 0 && p.team !== state.userTeam && line0 && gp0 && mpg0 >= 24) pr.lost *= 0.75;
        pr.lost = clamp(pr.lost, -LOST_MAX, 0);
        var star = tgt >= STAR, capped = star || (p.fate === 'healthy' && tgt >= HEALTHY_CAP_FROM);
        // stars and healthy-fate players: positive drift pulled back hard
        if (capped && pr.drift > STAR_CAP) pr.drift = STAR_CAP + (pr.drift - STAR_CAP) * 0.3;
        pr.boost = (pr.boost || 0) * BOOST_KEEP;
        var py = peakYear(info);
        var young = p.age <= 25 && !star && (py == null || next <= py + 1);
        if (young && rng() < BREAKOUT) pr.boost += 4 + rng() * 5;                                // breakout (the James Young story)
        else if (young && (p.pot || 0) >= 78 && (p.pot - p.ovr) >= 4 && rng() < STALL) pr.boost -= 4 + rng() * 4; // stall
        // a real late bloomer may never bloom here: when his real rating jumps, sometimes most of the
        // jump does not happen (it fades back in slowly over the next seasons, if at all)
        else if (realMove >= 5 && p.age <= 27 && !pr.noBloom && rng() < NO_BLOOM) { pr.boost -= 0.8 * realMove; pr.noBloom = next; }   // once a career
        pr.boost = clamp(pr.boost, -BOOST_MAX, BOOST_MAX);
        if (star && pr.boost > 0) pr.boost = 0;
        var off = pr.drift + pr.boost;
        if (off < 0 && star) off *= 0.6;   // stars stay stars
        if (off > OFF_MAX) off = OFF_MAX;   // breakouts make a role player a star, not an 87 into a 99
        off += pr.lost;
        newOvr = tgt + off + gauss(rng) * 0.6;
        // a player who was never really a 90 only gets half of anything above 90
        var soft = Math.max(STAR, tgt + STAR_CAP);
        if (!capped && newOvr > soft) newOvr = soft + (newOvr - soft) * 0.5;
        // never more than 2 above the real rating once he is a 90+ player, or on a healthy-fate path
        if (capped) newOvr = Math.min(newOvr, tgt + STAR_CAP);
      } else {
        newOvr = p.ovr + ageCurveDelta(p.age, p.ovr, p.pot, rng) + eff.pt + eff.inj + (eff.prod || 0);
        // past his real career or a made-up player: young ones can still break out (if they play)
        if (SETTINGS.variety && p.age <= 25 && eff.pt >= 0 && rng() < BREAKOUT) newOvr += 3 + rng() * 4;
        // well past his ceiling, gains come slowly (a what-if bust can become a star, rarely an MVP)
        var ceil = Math.max(p.pot || 0, p.whatIf || 0) + 1;
        if (newOvr > p.ovr && newOvr > ceil) newOvr = Math.max(p.ovr, ceil) + (newOvr - Math.max(p.ovr, ceil)) * 0.25;
      }
      // Seasons his real path does not cover: inside a gap of his real NBA career (Europe, a long injury) the
      // interpolated target is a guess, not a level, so breakouts and drift there stop near his real level
      // (Sergio Rodriguez, real 74 before and after Spain, was reaching 83). After a real career that ended
      // before the data does (he went overseas for good, or out of the league), he keeps about his last real
      // level instead of developing like an unknown.
      if (info && info.years.length && SETTINGS.variety) {
        var t0 = info.t, lastY = null, nextY = null;
        info.years.forEach(function (y) { if (y < next) lastY = y; if (y > next && nextY == null) nextY = y; });
        var lastR = lastY != null ? scaleRating(lastY, +t0[lastY]) : null;
        if (t0[next] == null && lastR != null) {
          if (nextY != null) newOvr = Math.min(newOvr, Math.max(lastR, tgt != null ? tgt : lastR) + GAP_ROOM);
          else if (info.last < LAST_DATA_YEAR && p.age >= 24) newOvr = Math.min(newOvr, Math.max(lastR, before) + 1);
        }
      }
      // a player who was never really a star (real peak under 88) can become a very good player here,
      // rarely an MVP: past 90 his gains count about 30%, and 93 is the most he reaches
      var rp = info ? realPeak(info) : null;
      if (rp != null && rp < NON_STAR_PEAK && newOvr > 90) newOvr = Math.min(NON_STAR_MAX, 90 + (newOvr - 90) * 0.3);
      setOvr(p, newOvr, { keepPot: true });
      adjustPot(p, p.age, rng, !!info, info, next);
      if (rp != null && rp < NON_STAR_PEAK && p.pot > NON_STAR_MAX) p.pot = Math.max(p.ovr, NON_STAR_MAX);
      p.formBase = p.ovr;
      if (p.ovr !== before) out.changes.push({ id: id, from: before, to: p.ovr });
      if (p.team !== 'DRAFT') { report.players[id] = [shown, p.ovr, p.age]; p.ovrMove = { d: p.ovr - shown, year: next, day: 0 }; }   // the arrow next to his rating
      // Stashed players keep their overseas status until they arrive
      if (p.stashedUntil && p.stashedUntil > next) p.injury = { type: 'Playing overseas', games: 999 };
    });
    ageTendencies(state, next, done);
    state.progressReport = report;
    out.report = report;
    return out;
  }

  // ---------------------------------------------------------------------------
  // Tendencies (ENGINE.tendencyOf) age slowly each offseason, kept per save as player.tend:
  // threes rise like the real league did from 2013 to 2026 (about +2 a season), usage follows role
  // (last season's minutes) and overall, and players past 30 attack the rim a bit less.
  // ---------------------------------------------------------------------------
  var TEND_KEYS = ['usage', 'three', 'mid', 'rim', 'post', 'pass', 'drawFoul'];
  var REAL_TEND_KEYS = ['usage', 'three', 'pass', 'drawFoul'];
  var REAL_PULL = { usage: 0.75, three: 0.75, drawFoul: 0.6, pass: 0.4 };
  // sim assists per 36 run about this much above the pass tendency's real per-36 scale (fitted), so
  // last season's sim line maps back onto the tendency without inflating it year after year
  var ENGINE_PASS_CAL = 0.96;
  // His real season (2013 to 2026): { usage, three, pass, drawFoul, min } or null
  function realTendency(id, year) {
    var H = root && root.TENDENCY_HISTORY, v = H && H[id];
    if (!v) return null;
    for (var i = 0; i + 5 < v.length; i += 6) {
      if (v[i] === year) return { usage: v[i + 1], three: v[i + 2], pass: v[i + 3], drawFoul: v[i + 4], min: v[i + 5] * 10 };
    }
    return null;
  }
  // His real blocks and steals per 36 that season (data/defense-history.js): { blk, stl, min } or null
  function realDefense(id, year) {
    var H = root && root.DEFENSE_HISTORY, v = H && H[id];
    if (!v) return null;
    for (var i = 0; i + 3 < v.length; i += 4) if (v[i] === year) return { blk: v[i + 1] / 10, stl: v[i + 2] / 10, min: v[i + 3] * 10 };
    return null;
  }
  function ageTendencies(state, next, done) {
    var E = root && root.ENGINE;
    if (!E || typeof E.tendencyOf !== 'function') return 0;
    var players = state.players || {}, ps = (state.season && state.season.playerStats) || {}, n = 0;
    Object.keys(players).forEach(function (id) {
      var p = players[id];
      if (!p || p.retired || p.team === 'RET' || p.team === 'DRAFT') return;
      if (p.tendYear != null && p.tendYear >= next) return;
      var t = E.tendencyOf(p), cur = {};
      if (!t) return;
      TEND_KEYS.forEach(function (k) { cur[k] = +t[k] || 0; });
      if (t.generated && !p.tend) {
        // first time for a made-up player: rating-based style, shooting threes like the era he arrives in
        cur.three += Math.min(20, 1.5 * Math.max(0, next - 2013));
      } else if (!draftedThisSummer(p, done)) {
        cur.three += cur.three < 8 ? 0.5 : (next <= 2026 ? 2 : 0.5);
        var line = ps[id], mpg = line && line.g ? line.min / line.g : 0;
        var role = line && line.g >= 10 ? clamp((mpg - 24) / 12, -1, 1) : 0;
        var dOvr = p.tendOvr != null ? p.ovr - p.tendOvr : 0;
        // a little toward what his overall and role call for (his rating-based usage, more for starters)
        var gen = E.generateTendencies(p), want = clamp(gen.usage + 10 * role, 0, 100);
        cur.usage += 1.2 * dOvr + 0.12 * (want - cur.usage);
        // passing develops in the save: toward what his ratings now say (a passing rating that grew
        // in this save makes a passer) and toward the role he really had last season on his team
        // (running the offense on a thin team keeps the assists up, a stacked team spreads them)
        cur.pass += 0.15 * (gen.pass - cur.pass);
        if (line && line.g >= 20 && line.min >= 400) {
          var ast36 = 36 * (line.ast || 0) / line.min;
          var eraAst = state.season && state.season.era ? state.season.era.ast : E.eraFor ? E.eraFor(done).ast : 1;
          cur.pass += 0.15 * (E.tEncode('pass', ast36 / (ENGINE_PASS_CAL * eraAst)) - cur.pass);
        }
        var age = p.age || 25;
        if (age >= 30) { var drop = age >= 33 ? 2.5 : 1.5; cur.rim -= drop; cur.mid += drop * 0.6; }
      }
      // History players: toward how he really played that season (data/tendency-history.js), so Jokic
      // becomes a passer, Harden runs the point and the league follows the real three-point era
      var real = realTendency(id, next), gen0 = !!t.generated;
      if (real) {
        // a guide, not a script: scoring role and shot mix follow his real career closely, passing
        // only loosely (it develops with his ratings and his role in this save)
        var w = clamp(real.min / 1500, 0.25, 1);
        var oldThree = E.tDecode('three', cur.three);
        REAL_TEND_KEYS.forEach(function (k) { cur[k] += w * REAL_PULL[k] * (real[k] - cur[k]); });
        // rim, mid and post are shares of all his shots: they make room for the new three share
        var f = (1 - E.tDecode('three', cur.three)) / Math.max(0.05, 1 - oldThree);
        ['rim', 'mid', 'post'].forEach(function (k) { cur[k] = E.tEncode(k, E.tDecode(k, cur[k]) * f); });
        gen0 = false;
      }
      var o = {};
      TEND_KEYS.forEach(function (k) { o[k] = clamp(Math.round(cur[k]), 0, 100); });
      if (gen0) o.generated = true;
      // blocks and steals per 36 (x10): move with his block and steal ratings, a little toward what the
      // ratings call for, and toward his real season when there is one (data/defense-history.js)
      if (E.defRates && E.genDefRates) {
        var dr = E.defRates(p), g = E.genDefRates(p);
        if (t.gb && t.gs) { dr.blk *= clamp(g.blk * 100 / t.gb, 0.6, 1.6); dr.stl *= clamp(g.stl * 100 / t.gs, 0.6, 1.6); }
        dr.blk += 0.05 * (g.blk - dr.blk); dr.stl += 0.05 * (g.stl - dr.stl);
        var rd = realDefense(id, next);
        if (rd) { var wd = 0.6 * clamp(rd.min / 1500, 0.25, 1); dr.blk += wd * (rd.blk - dr.blk); dr.stl += wd * (rd.stl - dr.stl); }
        o.blk = clamp(Math.round(dr.blk * 10), 0, 60); o.stl = clamp(Math.round(dr.stl * 10), 2, 40);
        o.gb = Math.round(g.blk * 100); o.gs = Math.round(g.stl * 100);
      }
      p.tend = o; p.tendYear = next; p.tendOvr = p.ovr; n++;
    });
    return n;
  }

  // ---------------------------------------------------------------------------
  // In season: one month of streaks (call once per month)
  // ---------------------------------------------------------------------------
  // In-season form, like 2K's +1 / +2 / -1: every few weeks a player can move a point or two. Whether up or
  // down follows how he is playing for his rating (game score per 36 against what players of his rating
  // put up this season) and his mood, and drifts back toward zero (p.form = his change since opening night).
  function gameScore36(t) {
    if (!t || !(t.min > 0)) return null;
    var gs = (t.pts || 0) + 0.4 * (t.fgm || 0) - 0.7 * (t.fga || 0) - 0.4 * ((t.fta || 0) - (t.ftm || 0)) + 0.7 * (t.oreb || 0) + 0.3 * (t.dreb || 0)
      + (t.stl || 0) + 0.7 * (t.ast || 0) + 0.7 * (t.blk || 0) - 0.4 * (t.pf || 0) - (t.tov || 0);
    return gs * 36 / t.min;
  }
  function formModel(state) {
    var st = state.season && state.season.playerStats || {}, xs = [];
    Object.keys(st).forEach(function (id) { var p = state.players[id], t = st[id]; if (p && t && t.min >= 150) { var g = gameScore36(t); if (g != null) xs.push([p.ovr, g]); } });
    if (xs.length < 40) return null;
    var n = xs.length, mx = 0, my = 0;
    xs.forEach(function (x) { mx += x[0]; my += x[1]; }); mx /= n; my /= n;
    var sxy = 0, sxx = 0; xs.forEach(function (x) { sxy += (x[0] - mx) * (x[1] - my); sxx += (x[0] - mx) * (x[0] - mx); });
    var b = sxx ? sxy / sxx : 0, a = my - b * mx, sd = 0;
    xs.forEach(function (x) { var r = x[1] - (a + b * x[0]); sd += r * r; });
    return { a: a, b: b, sd: Math.sqrt(sd / n) || 1 };
  }
  function inSeason(state, rng) {
    rng = makeRng(state, rng, (state.day || 0) * 7919 + 0x99);
    var out = [];
    var players = state.players || {};
    var M = formModel(state), stats = state.season && state.season.playerStats || {};
    Object.keys(players).forEach(function (id) {
      var p = players[id];
      if (!p || p.retired || !isNbaTeam(state, p.team)) return;
      if (p.stashedUntil && p.stashedUntil > state.year) return; // overseas
      var form = p.form || 0;
      if (rng() < 0.5) return;
      var t = stats[id], z = 0;
      if (M && t && t.min >= 120) { var g = gameScore36(t); if (g != null) z = clamp((g - (M.a + M.b * p.ovr)) / M.sd, -2.5, 2.5); }
      // bigger jumps only for players far above or below their rating
      var az = Math.abs(z), r0 = rng();
      var step = 1;   // form moves one rating point at a time
      var mood = p.mood != null ? (p.mood - 60) / 200 : 0;
      var up = rng() < clamp(0.5 + 0.17 * z + mood - 0.15 * form, 0.08, 0.92);
      var nf = clamp(form + (up ? step : -step), -FORM_MAX, FORM_MAX);
      if (nf === form) return;
      var before = p.ovr;
      setOvr(p, p.ovr + (nf - form), { keepPot: true });
      p.form = form + (p.ovr - before);
      if (p.ovr !== before) { var mv = p.ovrMove && p.ovrMove.year === state.year ? p.ovrMove : { d: 0, year: state.year }; mv.d += p.ovr - before; mv.day = state.day || 0; p.ovrMove = mv; p.formLast = { d: p.ovr - before, day: state.day || 0, year: state.year }; out.push({ id: id, from: before, to: p.ovr }); }
    });
    return out;
  }

  var PROG = {
    ATTR_KEYS: ATTR_KEYS,
    POS_WEIGHTS: POS_WEIGHTS,
    offseason: offseason,
    inSeason: inSeason,
    retirements: retirements,
    setOvr: setOvr,
    weightedOvr: weightedOvr,
    targetFor: function (id, year, state) { return targetFor(targetInfo(id, state), year); },
    scaleRating: scaleRating,
    targetsOf: function (state, id) { var i = targetInfo(id, state); return i ? i.t : null; },
    settings: SETTINGS,
    rollFates: rollFates,
    fateNews: fateNews,
    INJURY_FATES: INJURY_FATES,
    ageCurveDelta: ageCurveDelta,
    retireChance: function (p, seasonDone, unsigned, state) {
      var info = targetInfo(p.id, state);
      var ch = info && !p.offPath ? historyRetireChance(info, seasonDone, p, !isNbaTeam(state, p.team)) : null;   // off his real path: by age and rating
      return ch == null ? ageRetireChance((p.age || 22) + 1, p.ovr, unsigned) : ch;
    },
    primaryPos: primaryPos,
    ageTendencies: ageTendencies,
    mulberry32: mulberry32,
    gauss: gauss
  };

  if (root) root.PROG = PROG;
  if (typeof module !== 'undefined' && module.exports) module.exports = PROG;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
