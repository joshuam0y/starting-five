/* Trades and the AI GM: player and pick values, AI trade evaluation, the trade finder,
   the trading block (shop), AI offers to the user, AI to AI trades and trade execution.
   Plain classic script on window.TRADE (module.exports for Node). Uses window.CBA when it is loaded,
   otherwise a simple 2012 CBA check (125% + $100,000 salary matching for teams over the cap). */
(function (root) {
  "use strict";
  var W = root;

  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------
  var BASE_CAP = 58044000;          // 2012-13 salary cap
  var BASE_TAX = 70307000;          // 2012-13 luxury tax line
  var ROSTER_MIN = 13, ROSTER_MAX = 15, OFFSEASON_MAX = 20;   // offseason rosters may carry up to 20 (CBA)
  var OFFSEASON = ["draftLottery", "draft", "resign", "freeAgency", "training"];
  // Real trade deadlines by season-ending year (month-day); later seasons use the recent early-February date
  var DEADLINES = { 2013: "02-21", 2014: "02-20", 2015: "02-19", 2016: "02-18", 2017: "02-23", 2018: "02-08", 2019: "02-07",
    2020: "02-06", 2021: "03-25", 2022: "02-10", 2023: "02-09", 2024: "02-08", 2025: "02-06", 2026: "02-05" };
  function deadlineMD(year) { return DEADLINES[year] || "02-05"; }
  var DEADLINE_MD = "02-21";        // 2012-13 deadline, kept for older callers; use deadlineMD(year)
  var DIFFICULTY = {                // margin the AI wants: base + pct of the value it gives
    easy: { base: 0, pct: 0 },
    normal: { base: 0.2, pct: 0.025 },   // small: the AI takes deals that are close in value for it
    hard: { base: 0.5, pct: 0.06 },
    hof: { base: 0.9, pct: 0.10 }
  };
  var AI_MARGIN = { base: 0.25, pct: 0.02 };   // AI to AI deals: each side wants a small edge
  var MAX_AI_TRADES = 30, MAX_TEAM_TRADES = 3, MAX_OFFERS = 5;   // a real year has about 20 to 30 in-season deals plus the summer's

  function cba() { return W.CBA || null; }
  function isArr(x) { return Object.prototype.toString.call(x) === "[object Array]"; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function round2(x) { return Math.round(x * 100) / 100; }

  // ---------------------------------------------------------------------------
  // Context: one snapshot of the league for a call (rosters, payrolls, caches)
  // ---------------------------------------------------------------------------
  function salaryYear(state) {
    return OFFSEASON.indexOf(state.phase) >= 0 ? state.year + 1 : state.year;
  }
  // the next draft that has not happened yet
  function draftYear(state) {
    var p = state.phase;
    if (p === "resign" || p === "freeAgency" || p === "training") return state.year + 1;
    return state.year;
  }
  function rulesFor(year) {
    var C = cba(), r = null;
    if (C && typeof C.rules === "function") { try { r = C.rules(year); } catch (e) { r = null; } }
    var grow = Math.pow(1.045, Math.max(0, year - 2013));
    return {
      cap: r && r.cap ? r.cap : Math.round(BASE_CAP * grow),
      tax: r && r.tax ? r.tax : Math.round(BASE_TAX * grow)
    };
  }

  function salaryOf(p, year) {
    if (!p) return 0;
    if (p.contract && isArr(p.contract.salaries)) {
      for (var i = 0; i < p.contract.salaries.length; i++) if (p.contract.salaries[i].year === year) return p.contract.salaries[i].amount || 0;
      return 0;
    }
    if (p.salary && p.contractEnd && p.contractEnd >= year) return p.salary;
    return 0;
  }
  function remaining(p, year) {
    var out = [];
    if (p.contract && isArr(p.contract.salaries)) {
      p.contract.salaries.forEach(function (s) { if (s.year >= year && s.amount > 0) out.push({ year: s.year, amount: s.amount }); });
      out.sort(function (a, b) { return a.year - b.year; });
    } else if (p.salary && p.contractEnd) {
      for (var y = year; y <= p.contractEnd; y++) out.push({ year: y, amount: p.salary });
    }
    return out;
  }

  function isStashed(state, p) { return !!(p.stashedUntil && p.stashedUntil > state.year); }
  function isTwoWay(p) { return !!(p.contract && p.contract.twoWay); }
  function countsOnRoster(state, p) { return !isStashed(state, p) && !isTwoWay(p); }

  function injuryGames(state, p) {
    var g = 0;
    if (p.injury && p.injury.games > 0 && p.injury.type !== "Playing overseas") g = p.injury.games;
    var si = state.season && state.season.injuries && state.season.injuries[p.id];
    if (si && si.games > g) g = si.games;
    return g;
  }

  function currentDate(state) {
    var s = state.season;
    if (!s || !isArr(s.days) || !s.days.length) return null;
    var d = s.days[Math.min(s.day || 0, s.days.length - 1)];
    return d ? d.date : null;
  }

  function makeCtx(state) {
    var year = salaryYear(state);
    var rules = rulesFor(year);
    var ctx = {
      state: state, year: year, draftYear: draftYear(state), rules: rules,
      capRatio: rules.cap / BASE_CAP,
      user: state.userTeam, rosters: {}, counts: {}, pay: {}, posInfo: {},
      vcache: {}, tvcache: {}, proj: null
    };
    setEra(state);
    Object.keys(state.teams || {}).forEach(function (a) { ctx.rosters[a] = []; ctx.counts[a] = 0; ctx.pay[a] = 0; });
    var ids = Object.keys(state.players || {});
    for (var i = 0; i < ids.length; i++) {
      var p = state.players[ids[i]];
      if (!p || p.retired || !ctx.rosters[p.team]) continue;
      ctx.rosters[p.team].push(p.id);
      if (countsOnRoster(state, p)) ctx.counts[p.team]++;
      ctx.pay[p.team] += salaryOf(p, year);
    }
    var C = cba();
    if (C && typeof C.payrolls === "function") {
      try {
        var all = C.payrolls(state, year);
        Object.keys(ctx.pay).forEach(function (a) { var v = all[a]; if (typeof v === "number" && isFinite(v)) ctx.pay[a] = v; });
      } catch (e) { /* keep ours */ }
    } else if (C && typeof C.payroll === "function") {
      Object.keys(ctx.pay).forEach(function (a) {
        try { var v = C.payroll(state, a, year); if (typeof v === "number" && isFinite(v)) ctx.pay[a] = v; } catch (e) { /* keep ours */ }
      });
    }
    return ctx;
  }

  // ---------------------------------------------------------------------------
  // Team direction (contend, rebuild, neutral)
  // ---------------------------------------------------------------------------
  function teamProfile(ctx, abbr) {
    var st = ctx.state, list = ctx.rosters[abbr].map(function (id) { return st.players[id]; })
      .filter(function (p) { return countsOnRoster(st, p); })
      .sort(function (a, b) { return b.ovr - a.ovr; });
    var w = [1.3, 1.2, 1.1, 1, 0.9, 0.8, 0.7, 0.6], sum = 0, ws = 0, age = 0;
    for (var i = 0; i < Math.min(8, list.length); i++) {
      var p = list[i], inj = injuryGames(st, p) >= 40 ? 0.6 : 1;
      sum += p.ovr * w[i] * inj + (1 - inj) * 60 * w[i]; ws += w[i]; age += p.age * w[i];
    }
    var rec = st.season && st.season.standings && st.season.standings[abbr];
    var gp = rec ? (rec.w || 0) + (rec.l || 0) : 0;
    return { rating: ws ? sum / ws : 60, age: ws ? age / ws : 27, star: list.length ? list[0].ovr : 60,
      gp: gp, wp: gp ? rec.w / gp : 0.5 };
  }

  function computeDirections(ctx) {
    var abbrs = Object.keys(ctx.rosters), prof = {}, st = ctx.state;
    abbrs.forEach(function (a) {
      var pr = teamProfile(ctx, a);
      pr.score = pr.rating + (pr.gp >= 10 ? (pr.wp - 0.5) * 14 * Math.min(1, pr.gp / 40) : 0);
      prof[a] = pr;
    });
    var order = abbrs.slice().sort(function (a, b) { return prof[b].score - prof[a].score; });
    var out = {};
    // relative to the league that season, not fixed ranks of a 30-team league: the top 28% contend (or the top 42% with a star),
    // the bottom 28% rebuild (or the bottom 55% with an old core), a team that is losing badly rebuilds
    var n = order.length;
    order.forEach(function (a, i) {
      var pct = n > 1 ? 1 - i / (n - 1) : 1, pr = prof[a], prev = st.teams[a] && st.teams[a].direction, d = "neutral";
      if (pct >= 0.72 || (pct >= 0.58 && pr.star >= 88)) d = "contend";
      else if (pct <= 0.28 || (pct <= 0.45 && pr.age >= 29.5) || (pr.gp >= 25 && pr.wp < 0.35)) d = "rebuild";
      // hysteresis: keep a plan unless the situation clearly changed
      if (d === "neutral" && prev === "contend" && pct >= 0.58) d = "contend";
      if (d === "neutral" && prev === "rebuild" && pct <= 0.42) d = "rebuild";
      out[a] = d;
    });
    ctx.profiles = prof;
    return out;
  }

  function meta(state) {
    var m = state.tradeMeta;
    if (!m || m.year !== state.year) {
      m = state.tradeMeta = { year: state.year, ai: 0, offers: 0, teams: {}, dirDay: null, dirPhase: null };
    }
    return m;
  }

  // sets team.direction for every team; run by aiTrades every few weeks
  function updateDirections(state) {
    var ctx = makeCtx(state), dirs = computeDirections(ctx);
    Object.keys(dirs).forEach(function (a) { state.teams[a].direction = dirs[a]; });
    var m = meta(state); m.dirDay = state.day || 0; m.dirPhase = state.phase;
    return dirs;
  }
  function ensureDirections(state) {
    var m = meta(state);
    if (m.dirDay === null) updateDirections(state);
  }
  function dirOf(ctx, abbr) {
    var t = ctx.state.teams[abbr];
    if (t && (t.direction === "contend" || t.direction === "rebuild" || t.direction === "neutral")) return t.direction;
    if (!ctx.dirs) ctx.dirs = computeDirections(ctx);
    return ctx.dirs[abbr] || "neutral";
  }

  // ---------------------------------------------------------------------------
  // Player value
  // ---------------------------------------------------------------------------
  function projRating(p, n) {
    var r = p.ovr, a = p.age || 27, pot = Math.max(p.pot || p.ovr, p.ovr);
    for (var i = 0; i < n; i++) {
      if (a <= 22) r += (pot - r) * 0.3;
      else if (a <= 25) r += (pot - r) * 0.22;
      else if (a <= 27) r += (pot - r) * 0.12;
      if (a >= 30) r -= (a - 29) * 0.9;
      a++;
    }
    return r;
  }
  function effRating(p, dir) {
    var e;
    if (dir === "contend") {
      e = 0.85 * p.ovr + 0.15 * projRating(p, 2);
      if (p.age <= 22 && p.ovr < 70) e -= 1;              // raw kids do not help a contender
    } else if (dir === "rebuild") {
      e = 0.35 * p.ovr + 0.65 * projRating(p, 3);
      if (p.age > 29) e -= (p.age - 29) * 0.6;
    } else {
      e = 0.6 * p.ovr + 0.4 * projRating(p, 2);
    }
    return e;
  }
  // value grows about 2.7 times every 8 OVR: stars are worth far more than depth
  var CURVE = 8;
  var REPLACEMENT = Math.exp(2 / CURVE);   // a 62 overall is worth nothing above a minimum signing
  // Ratings are judged against the player's own league, not a fixed scale: older eras rate lower (Mikan is an 86, and a
  // 1950 bench is far below a modern one). A rating is placed by rank in its league and read off the 2012-13 league at the
  // same rank (REF: its ratings at every 5th percentile, best first). A league already on the modern scale is left exactly
  // as it is. Set by makeCtx for the league being valued.
  var ERA = null, REF = [98, 86, 82, 79, 78, 76, 75, 73, 72, 70, 69, 68, 67, 66, 64, 62, 61, 59, 57, 54, 49];
  function eraRating(r) {
    if (!ERA) return r;
    var q = ERA.q;   // this league's ratings at the same percentiles, best first
    if (r >= q[0]) return REF[0] + (r - q[0]);
    if (r <= q[20]) return REF[20] + (r - q[20]);
    for (var i = 0; i < 20; i++) {
      if (r <= q[i] && r >= q[i + 1]) { var span = q[i] - q[i + 1], f = span > 0 ? (q[i] - r) / span : 0; return REF[i] + (REF[i + 1] - REF[i]) * f; }
    }
    return r;
  }
  function setEra(state) {
    if (!(+state.startYear < 2004)) { ERA = null; return; }   // only leagues that start in the older eras; a modern save never drifts onto it
    var o = [];
    Object.keys(state.players || {}).forEach(function (id) { var x = state.players[id]; if (x && !x.retired && state.teams[x.team] && countsOnRoster(state, x)) o.push(x.ovr || 0); });
    if (o.length < 60) { ERA = null; return; }
    o.sort(function (a, b) { return b - a; });
    var q = [], off = 0;
    for (var i = 0; i <= 20; i++) { q.push(o[Math.min(o.length - 1, Math.round(i / 20 * (o.length - 1)))]); off += Math.abs(q[i] - REF[i]); }
    ERA = off / 21 < 2 ? null : { q: q };   // within 2 points a percentile on average: the modern scale, untouched
  }
  function talentCurve(eff) { return Math.max(0, Math.exp((eraRating(eff) - 60) / CURVE) - REPLACEMENT); }

  function marketSalary(r, capRatio) {
    var x = clamp((eraRating(r) - 60) / 32, 0, 1);
    return (800000 + 17500000 * x * x) * capRatio;
  }

  function fitMult(ctx, abbr, p) {
    if (!ctx.posInfo[abbr]) {
      var info = {}, st = ctx.state;
      ctx.rosters[abbr].forEach(function (id) {
        var q = st.players[id]; if (!countsOnRoster(st, q)) return;
        (info[q.pos] = info[q.pos] || []).push({ id: q.id, ovr: q.ovr });
      });
      Object.keys(info).forEach(function (k) { info[k].sort(function (a, b) { return b.ovr - a.ovr; }); });
      ctx.posInfo[abbr] = info;
    }
    var others = (ctx.posInfo[abbr][p.pos] || []).filter(function (o) { return o.id !== p.id; });
    var best = others.length ? others[0].ovr : 0;
    var m = 1;
    if (p.ovr >= best + 8) m = 1.1;                  // a big upgrade where the team is weak
    else if (p.ovr >= best + 3) m = 1.06;
    else if (others.filter(function (o) { return o.ovr >= p.ovr; }).length >= 2) m = 0.94;   // already covered
    if (p.team === abbr && m > 1.03) m = 1.03;      // a team's own starter: no premium on top of his market value
    return m * taste(abbr, p.id);
  }
  // every front office reads a player a little differently (fixed per team and player): this is what
  // lets a like-for-like swap make sense for both sides
  function taste(abbr, id) {
    var h = 2166136261 >>> 0, k = abbr + ":" + id;
    for (var i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return 0.95 + (h % 1001) / 10000;
  }

  // value parts of a player as seen by team abbr: talent (on-court, depth weighted later) and contract
  function parts(ctx, id, abbr) {
    var key = abbr + "|" + id;
    if (ctx.vcache[key]) return ctx.vcache[key];
    var st = ctx.state, p = st.players[id], dir = dirOf(ctx, abbr);
    var eff = effRating(p, dir);
    var talent = talentCurve(eff);
    var away = isStashed(st, p) ? Math.max(1, +p.stashedUntil - ctx.year + 1) : 0;
    if (away) {
      // overseas or redshirting: worth less the longer he is away (Embiid sitting one season out is
      // still Embiid), more so for a contender that needs help now
      talent *= Math.pow(dir === "rebuild" ? 0.9 : dir === "contend" ? 0.7 : 0.82, away);
    } else {
      // hurt: he misses part of this season, not the years after it, so the discount shrinks with the years left on his
      // deal (a contender still wants help now; a rebuilding team barely cares). Injured players get traded, like the real league.
      var g = injuryGames(st, p);
      if (g > 0) {
        var yrsLeft = Math.max(1, remaining(p, ctx.year).length || 1), now = 1 / (1 + 0.8 * (yrsLeft - 1));
        talent *= 1 - Math.min(1, g / 82) * (dir === "contend" ? 0.65 : dir === "rebuild" ? 0.3 : 0.5) * Math.max(0.35, now);
      }
    }
    if (ctx.rosters[abbr]) talent *= fitMult(ctx, abbr, p);
    if (p.tradeRequest && p.team === abbr) talent *= 0.85;   // an unhappy player is easier to pry loose

    // contract: what he is paid against what a player of his level earns, year by year
    var w = dir === "contend" ? 0.25 : dir === "rebuild" ? 0.45 : 0.35;
    var rem = remaining(p, ctx.year), surplus = 0, opt = p.contract && p.contract.option;
    // draft rights with no deal yet (a stash, a redshirt, a pick not signed): the cheap rookie deal he
    // will sign is part of his value, like it is for a signed rookie
    var lead = 0;
    if (!rem.length && p.draft && !p.retired) {
      var C = cba(), start = away ? +p.stashedUntil : ctx.year, rs = null;
      if (C && typeof C.rookieScale === "function" && p.draft.round === 1) { try { rs = C.rookieScale(p.draft.pick, start); } catch (e) { rs = null; } }
      if (rs && rs.salaries) rem = rs.salaries.map(function (a, k) { return { year: start + k, amount: a }; });
      else { var mn = C && typeof C.minSalary === "function" ? C.minSalary(0, start) : 1e6 * ctx.capRatio; rem = [{ year: start, amount: mn }, { year: start + 1, amount: mn }]; }
      lead = Math.max(0, start - ctx.year);
    }
    for (var i = 0; i < rem.length; i++) {
      var ratio = ctx.capRatio * Math.pow(1.045, i);
      var s = (marketSalary(projRating(p, i), ratio) - rem[i].amount) / 1e6 / ratio;
      if (opt && opt.year === rem[i].year) {
        if (opt.type === "team" && s < 0) s = 0;                       // team would decline
        if ((opt.type === "player" || opt.type === "eto") && s > 0) s = 0;  // player would opt out
      }
      surplus += s * Math.pow(0.88, i + lead);
    }
    var contract = surplus * w;
    if (rem.length === 1) {
      var m = rem[0].amount / 1e6 / ctx.capRatio;
      if (m > 4) contract += m * (dir === "rebuild" ? 0.1 : dir === "neutral" ? 0.04 : 0);   // cap relief
    }
    var out = { talent: talent, contract: contract, total: talent + contract, eff: eff };
    ctx.vcache[key] = out;
    return out;
  }

  // ---------------------------------------------------------------------------
  // Pick value
  // ---------------------------------------------------------------------------
  function pickCurve(round, s) {
    // on the player scale: a number one pick is worth about an 84 overall player
    return round === 1 ? 1.5 + 18 * Math.exp(-(s - 1) / 6.5) : 0.3 + 1.0 * Math.exp(-(s - 1) / 10);
  }
  function projections(ctx) {
    if (ctx.proj) return ctx.proj;
    var st = ctx.state, abbrs = Object.keys(ctx.rosters), base = {}, ages = {};
    abbrs.forEach(function (a) { var pr = teamProfile(ctx, a); base[a] = pr; });
    var n = abbrs.length || 30, mid = (n + 1) / 2;
    // games played share of the season, for current-year certainty
    var gpAvg = 0;
    abbrs.forEach(function (a) { gpAvg += base[a].gp; });
    gpAvg = gpAvg / Math.max(1, n);
    var progress = OFFSEASON.indexOf(st.phase) >= 0 && ctx.draftYear === st.year ? 1 : clamp(gpAvg / 82, 0, 1);
    var proj = { mid: mid, n: n, byD: [] , progress: progress, order: null };
    // real draft order once the season is over, if the draft module offers it
    if (ctx.draftYear === st.year && progress >= 1 && W.DRAFT && typeof W.DRAFT.order === "function") {
      try {
        var ord = W.DRAFT.order(st, st.year);
        if (isArr(ord) && ord.length) proj.order = ord;
      } catch (e) { proj.order = null; }
    }
    for (var d = 0; d <= 7; d++) {
      var score = {};
      abbrs.forEach(function (a) {
        var pr = base[a], rating = pr.rating - Math.max(0, pr.age - 27) * 0.8 * d + Math.max(0, 26 - pr.age) * 0.6 * d;
        var wpW = d === 0 ? Math.min(0.85, pr.gp / 60) : 0;
        score[a] = (1 - wpW) * rating + wpW * (60 + (pr.wp - 0.5) * 40);
      });
      var order = abbrs.slice().sort(function (a, b) { return score[a] - score[b]; });   // worst first
      var slots = {};
      order.forEach(function (a, i) {
        var raw = i + 1, reg = Math.pow(0.8, d);
        slots[a] = { mu: mid + (raw - mid) * reg, sd: d === 0 ? 1.5 + 4 * (1 - progress) : 2.5 + 3 * d };
      });
      proj.byD.push(slots);
    }
    ctx.proj = proj;
    return proj;
  }
  function slotOf(ctx, original, round, d) {
    var proj = projections(ctx);
    if (d === 0 && proj.order) {
      var count = 0;
      for (var i = 0; i < proj.order.length; i++) {
        var e = proj.order[i], t = typeof e === "string" ? e : e && (e.original || e.team || e.abbr);
        var r = e && e.round ? e.round : (i < proj.n ? 1 : 2);
        if (r !== round) continue;
        count++;
        if (t === original) return { mu: count, sd: 0.3 };
      }
    }
    var s = proj.byD[Math.min(d, proj.byD.length - 1)][original];
    return s || { mu: proj.mid, sd: 8 };
  }
  function rawPick(ctx, pick, depth) {
    var d = pick.year - ctx.draftYear;
    if (d < 0) return 0;
    var n = projections(ctx).n, sl = slotOf(ctx, pick.original, pick.round, d);
    var prot = pick.protection, top = protTop(prot, pick.year);
    var fallback = 0;
    var gone = prot && prot.extinguish && (prot.until == null || pick.year >= +prot.until);   // not conveyed: the pick is gone
    if (top && depth < 3 && !gone) {
      var next = { year: pick.year + 1, round: pick.round, original: pick.original,
        protection: prot.until != null && pick.year + 1 <= prot.until ? prot : null };
      fallback = 0.85 * rawPick(ctx, next, depth + 1);
    }
    var tw = 0, ev = 0;
    for (var s = 1; s <= n; s++) {
      var z = (s - sl.mu) / sl.sd, w = Math.exp(-0.5 * z * z);
      tw += w;
      var at = pick.round === 2 && top > 30 ? s + n : s;   // second round protections count the overall pick
      ev += w * (!top || at > top ? pickCurve(pick.round, s) : fallback);
    }
    return (tw ? ev / tw : 0) * Math.pow(0.92, d);
  }
  function pickVal(ctx, pick, abbr) {
    var dir = dirOf(ctx, abbr);
    var live = liveSlotValue(ctx, pick);
    if (live != null) {
      // draft night: a known slot and a known pool, so the plan matters less than for future picks
      return live * (dir === "rebuild" ? 1.2 : dir === "contend" ? 0.85 : 1);
    }
    var mult = dir === "rebuild" ? 1.35 : dir === "contend" ? 0.75 : 1;
    return rawPick(ctx, pick, 0) * mult;
  }

  // ---------------------------------------------------------------------------
  // Draft night: the live order (state.draft.order) and the prospects still on the board
  // ---------------------------------------------------------------------------
  function liveDraft(state) {
    var d = state && state.draft;
    if (!d || !isArr(d.order) || !d.order.length || d.done || +d.year !== +state.year) return null;
    if (state.phase !== "draft" && state.phase !== "draftLottery") return null;
    return d;
  }
  // the slot of the live draft a pick entry stands for (holder: the team that holds the entry)
  function slotForEntry(state, entry, holder) {
    var d = liveDraft(state), r = parsePickRef(entry);
    if (!d || !r || +r.year !== +d.year) return null;
    var same = null, swapped = null;
    for (var i = 0; i < d.order.length; i++) {
      var s = d.order[i];
      if (+s.round !== +r.round) continue;
      if (s.original === r.original) {
        if (!holder || s.team === holder) return s;
        if (!same) same = s;
      } else if (holder && s.team === holder && s.swapped && !swapped) swapped = s;
    }
    return swapped || same;
  }
  // the pick entry a slot stands for: the holder's entry for that original, else (pick swaps)
  // the holder's entry for the round that has no slot of its own
  function entryForSlot(state, slot) {
    if (!slot || !state.teams[slot.team]) return null;
    var t = state.teams[slot.team], list = t.picks || [], i;
    for (i = 0; i < list.length; i++) {
      var k = list[i];
      if (+k.year === +slot.year && +k.round === +slot.round && k.original === slot.original) return k;
    }
    for (i = 0; i < list.length; i++) {
      var q = list[i];
      if (+q.year !== +slot.year || +q.round !== +slot.round) continue;
      var s2 = slotForEntry(state, q, slot.team);
      if (s2 === slot) return q;
    }
    return homeEntry(state, slot);
  }
  // A protected pick that stayed home (even one whose protection ended it) is still the original
  // team's selection tonight. It has no pick entry (js/draft.js keeps the books that way), so one is
  // made the moment the pick is traded or shown in a trade list; finish() clears it after the draft.
  function homeEntry(state, slot) {
    var d = liveDraft(state);
    if (!d || !slot || slot.player || slot.team !== slot.original || +slot.year !== +d.year || !state.teams[slot.team]) return null;
    var held = Object.keys(state.teams).some(function (a) {
      return (state.teams[a].picks || []).some(function (k) { return +k.year === +slot.year && +k.round === +slot.round && k.original === slot.original; });
    });
    if (held) return null;
    var e = { year: slot.year, round: slot.round, original: slot.original, protection: null, draftNight: true };
    (state.teams[slot.team].picks = state.teams[slot.team].picks || []).push(e);
    return e;
  }
  function pickUsed(state, entry, holder) {
    var s = slotForEntry(state, entry, holder);
    return !!(s && s.player);
  }
  // a prospect is a long-term asset: what he is now and what he projects to in four years
  function prospectTalent(ovr, pot, age) {
    var q = { ovr: ovr, pot: Math.max(pot || ovr, ovr), age: age || 20 };
    return talentCurve(0.3 * ovr + 0.7 * projRating(q, 4));
  }
  function prospectScore(p) { return prospectTalent(p.ovr, p.pot, p.age); }
  // what a typical class offers at an overall pick (same curve js/draft.js uses for fictional classes)
  function baselineTalent(overall) {
    var x = clamp((overall - 1) / 69, 0, 1);
    return prospectTalent(74 - 20 * Math.pow(x, 0.7), 90 - 30 * Math.pow(x, 0.55), 20);
  }
  function boardOf(ctx) {
    if (ctx.board) return ctx.board;
    var st = ctx.state, d = liveDraft(st), out = [];
    if (d) {
      var ids = Object.keys(st.players);
      for (var i = 0; i < ids.length; i++) {
        var p = st.players[ids[i]];
        if (p && p.team === "DRAFT" && +p.draftYear === +d.year && !p.undrafted && !p.retired) out.push(p);
      }
      out.sort(function (a, b) { return prospectScore(b) - prospectScore(a); });
    }
    ctx.board = out;
    return out;
  }
  // value of a current-draft pick by its slot and the prospects still available; null when not live
  function liveSlotValue(ctx, pick) {
    var st = ctx.state, d = liveDraft(st);
    if (!d || +pick.year !== +d.year) return null;
    var slot = slotForEntry(st, pick, null);
    if (!slot) return null;
    if (slot.player) return 0;
    var k = 0;
    for (var i = 0; i < d.order.length; i++) {
      var s = d.order[i];
      if (s.player) continue;
      k++;
      if (s === slot) break;
    }
    var board = boardOf(ctx), pr = board[k - 1];
    var curve = pickCurve(slot.round, slot.pickInRound || (slot.round === 1 ? slot.overall : slot.overall - 30));
    if (!pr) return curve * 0.4;
    var ratio = clamp((prospectScore(pr) + 1) / (baselineTalent(slot.overall) + 1), 0.5, 1.8);
    return curve * ratio;
  }
  // the order slot moves with the pick entry, so the new owner makes the pick right away
  function moveLiveSlot(state, entry, from, to) {
    var s = slotForEntry(state, entry, from);
    if (!s || s.player || s.team !== from) return null;
    s.team = to;
    s.via = s.original !== to ? s.original : null;
    s.traded = { from: from, day: state.day || 0 };
    var d = state.draft;
    if (d && d.userOnClock === s.overall && to !== state.userTeam) d.userOnClock = null;
    return s;
  }

  // ---------------------------------------------------------------------------
  // Trade helpers
  // ---------------------------------------------------------------------------
  function pickId(p) { return p.year + "-" + p.round + "-" + p.original; }
  function parsePickRef(ref) {
    if (!ref) return null;
    if (typeof ref === "string") {
      var m = ref.split("-");
      return { year: +m[0], round: +m[1], original: m.slice(2).join("-") };
    }
    return ref;
  }
  function findPick(state, abbr, ref) {
    var r = parsePickRef(ref), t = state.teams[abbr];
    if (!r || !t || !isArr(t.picks)) return null;
    for (var i = 0; i < t.picks.length; i++) {
      var p = t.picks[i];
      if (p.year === r.year && p.round === r.round && p.original === r.original) return p;
    }
    // tonight's pick of a protected selection that stayed home
    if (r.original === abbr && liveDraft(state)) {
      var d = state.draft;
      for (var j = 0; j < d.order.length; j++) {
        var sl = d.order[j];
        if (+sl.year === +r.year && +sl.round === +r.round && sl.original === abbr && sl.team === abbr) return homeEntry(state, sl);
      }
    }
    return null;
  }
  function sideOf(trade, abbr) {
    var g = trade.give && trade.give[abbr];
    return { players: (g && g.players) || [], picks: (g && g.picks) || [] };
  }
  // who receives an asset given by abbr: trade.dest[id] for 3-team deals, else the other team
  function receiver(trade, abbr, key) {
    if (trade.dest && trade.dest[key]) return trade.dest[key];
    for (var i = 0; i < trade.teams.length; i++) if (trade.teams[i] !== abbr) return trade.teams[i];
    return null;
  }
  function flows(state, trade, abbr) {
    var out = sideOf(trade, abbr), inP = [], inK = [];
    trade.teams.forEach(function (t) {
      if (t === abbr) return;
      var s = sideOf(trade, t);
      s.players.forEach(function (id) { if (receiver(trade, t, id) === abbr) inP.push(id); });
      s.picks.forEach(function (pk) {
        var r = parsePickRef(pk);
        if (receiver(trade, t, pickId(r)) === abbr) inK.push(findPick(state, t, r) || r);
      });
    });
    var outK = out.picks.map(function (pk) { var r = parsePickRef(pk); return findPick(state, abbr, r) || r; });
    return { outP: out.players.slice(), outK: outK, inP: inP, inK: inK };
  }
  function cloneTrade(t) {
    var c = { teams: t.teams.slice(), give: {} };
    t.teams.forEach(function (a) { var s = sideOf(t, a); c.give[a] = { players: s.players.slice(), picks: s.picks.slice() }; });
    if (t.dest) c.dest = JSON.parse(JSON.stringify(t.dest));
    return c;
  }

  // ---------------------------------------------------------------------------
  // Legality
  // ---------------------------------------------------------------------------
  function windowOpen(state) {
    if (state.phase === "playoffs") return false;
    if (state.season && state.season.phase === "playoffs" && OFFSEASON.indexOf(state.phase) < 0) return false;
    if (state.phase === "regular") {
      var d = currentDate(state);
      if (d && d > state.year + "-" + deadlineMD(state.year)) return false;
    }
    return true;
  }
  function inSeason(state) { return OFFSEASON.indexOf(state.phase) < 0; }
  function closedText(state) {
    return "The trade deadline has passed. Trades reopen after the playoffs.";
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dayNum(iso) { var t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); return Math.round(t / 864e5); }
  // the trade window for the UI: { open, status, date, label, daysLeft, text }
  //   status: "open" (before the deadline), "deadline" (deadline day), "closed" (after it, until the
  //   playoffs end), "offseason" (open: the real NBA reopens trades after the Finals)
  function deadline(state) {
    var md = deadlineMD(state.year), nmd = deadlineMD(state.year + 1);
    var date = state.year + "-" + md;
    var label = MONTHS[+md.slice(0, 2) - 1] + " " + (+md.slice(3));
    var nextLabel = MONTHS[+nmd.slice(0, 2) - 1] + " " + (+nmd.slice(3));
    var out = { open: windowOpen(state), date: date, label: label, daysLeft: null, status: "open", text: "" };
    if (OFFSEASON.indexOf(state.phase) >= 0) {
      out.status = "offseason";
      out.text = "Offseason: trades are open. Next deadline: " + nextLabel + ", " + (state.year + 1) + ".";
      return out;
    }
    if (!out.open) { out.status = "closed"; out.text = "Trade deadline passed (" + label + "). Trades reopen after the playoffs."; return out; }
    var d = currentDate(state);
    if (d) {
      var left = dayNum(date) - dayNum(d);
      out.daysLeft = left;
      if (left <= 0) { out.status = "deadline"; out.text = "Trade deadline: today, " + label + ". Last chance to deal."; return out; }
      out.text = "Trade deadline: " + label + ", " + left + " day" + (left === 1 ? "" : "s") + " left";
    } else out.text = "Trade deadline: " + label + ".";
    return out;
  }

  // simple 2012 CBA salary check, also used to find which side must change
  function salaryCheck(ctx, trade) {
    var st = ctx.state, bad = [];
    trade.teams.forEach(function (a) {
      var f = flows(st, trade, a), out = 0, inn = 0;
      f.outP.forEach(function (id) { out += salaryOf(st.players[id], ctx.year); });
      f.inP.forEach(function (id) { inn += salaryOf(st.players[id], ctx.year); });
      var after = ctx.pay[a] - out + inn;
      if (after > ctx.rules.cap && inn > out && inn > out * 1.25 + 100000) {
        bad.push({ team: a, incoming: inn, outgoing: out, need: inn - (out * 1.25 + 100000) });
      }
    });
    return bad;
  }
  function rosterCheck(ctx, trade) {
    var st = ctx.state, bad = [], season = inSeason(st), userless = trade.teams.indexOf(st.userTeam) < 0;
    trade.teams.forEach(function (a) {
      var f = flows(st, trade, a), before = ctx.counts[a], after = before;
      f.outP.forEach(function (id) { if (countsOnRoster(st, st.players[id])) after--; });
      f.inP.forEach(function (id) { if (countsOnRoster(st, st.players[id])) after++; });
      // offseason rosters may hold 20 in deals with the user; AI to AI deals stay at 15
      var min = season ? ROSTER_MIN : 10, max = season || userless ? ROSTER_MAX : OFFSEASON_MAX;
      if ((after > max && after > before) || (after < min && after < before)) bad.push({ team: a, after: after, over: after > ROSTER_MAX });
    });
    return bad;
  }
  // a team may not be without a first round pick in two straight future drafts
  function stepienCheck(ctx, trade) {
    var st = ctx.state, bad = [];
    trade.teams.forEach(function (a) {
      var f = flows(st, trade, a);
      if (!f.outK.some(function (k) { return k.round === 1; })) return;
      var held = {}, maxY = ctx.draftYear;
      var outIds = {};
      f.outK.forEach(function (k) { outIds[pickId(k)] = k; });
      (st.teams[a].picks || []).forEach(function (k) {
        if (k.year > maxY) maxY = k.year;
        if (k.round !== 1) return;
        var gone = outIds[pickId(k)];
        if (!gone || (gone.protection && gone.original === a)) held[k.year] = true;
      });
      f.inK.forEach(function (k) { if (k.round === 1) held[k.year] = true; });
      var y0 = liveDraft(st) && st.phase === "draft" ? ctx.draftYear + 1 : ctx.draftYear;
      for (var y = y0; y < maxY; y++) {
        if (!held[y] && !held[y + 1]) { bad.push({ team: a, years: [y, y + 1] }); break; }
      }
    });
    return bad;
  }

  function validate(state, trade, ctx) {
    ctx = ctx || makeCtx(state);
    var reasons = [], res = { ok: true, reasons: reasons, salary: [], roster: [], closed: false };
    if (!trade || !isArr(trade.teams) || trade.teams.length < 2) { res.ok = false; reasons.push("A trade needs two teams."); return res; }
    var seen = {};
    for (var i = 0; i < trade.teams.length; i++) {
      var a = trade.teams[i];
      if (!state.teams[a]) { res.ok = false; reasons.push("Unknown team " + a + "."); return res; }
      if (seen[a]) { res.ok = false; reasons.push("A team appears twice."); return res; }
      seen[a] = 1;
    }
    if (!windowOpen(state)) { res.ok = false; res.closed = true; reasons.push(closedText(state)); return res; }
    var any = 0;
    trade.teams.forEach(function (a) {
      var s = sideOf(trade, a);
      s.players.forEach(function (id) {
        any++;
        var p = state.players[id];
        if (!p || p.team !== a || p.retired) { res.ok = false; reasons.push((p ? p.name : id) + " is not on " + a + "."); }
        else if (expired(state, p)) { res.ok = false; reasons.push(p.name + "'s contract is up. He has to re-sign before he can be traded."); }
      });
      s.picks.forEach(function (pk) {
        any++;
        if (!findPick(state, a, pk)) { res.ok = false; reasons.push(a + " does not own that pick (" + pickId(parsePickRef(pk)) + ")."); }
        else if (pickUsed(state, pk, a)) { res.ok = false; reasons.push("The " + pickLabel(state, pk, a) + " pick has already been made."); }
      });
    });
    if (!any) { res.ok = false; reasons.push("The trade is empty."); }
    if (!res.ok) return res;

    res.roster = rosterCheck(ctx, trade);
    res.roster.forEach(function (b) {
      res.ok = false;
      reasons.push(teamName(state, b.team) + " would have " + b.after + " players (rosters hold " + ROSTER_MIN + " to " + ROSTER_MAX + ").");
    });
    stepienCheck(ctx, trade).forEach(function (b) {
      res.ok = false;
      reasons.push(teamName(state, b.team) + " cannot be without a first round pick in both " + b.years[0] + " and " + b.years[1] + ".");
    });

    var own = salaryCheck(ctx, trade), C = cba(), used = false;
    if (C && typeof C.validateTrade === "function") {
      try {
        var r = C.validateTrade(state, trade);
        if (r && typeof r.ok === "boolean") {
          used = true;
          if (!r.ok) {
            res.ok = false;
            (r.reasons || ["Breaks the salary rules."]).forEach(function (x) { reasons.push(x); });
            res.salary = own;
            res.cbaFail = true;
          }
        }
      } catch (e) { used = false; }
    }
    if (!used && own.length) {
      res.ok = false; res.salary = own;
      own.forEach(function (b) {
        reasons.push(teamName(state, b.team) + " is over the cap and can take back at most 125% plus $100,000 of outgoing salary ($" +
          fmtM(b.outgoing * 1.25 + 100000) + " allowed, $" + fmtM(b.incoming) + " incoming).");
      });
    }
    return res;
  }

  // ---------------------------------------------------------------------------
  // Valuing a trade for one team
  // ---------------------------------------------------------------------------
  function depthW(rank) { return rank < 5 ? 1 : rank < 8 ? 0.85 : rank < 10 ? 0.5 : 0.25; }
  function teamVal(ctx, abbr, ids) {
    var list = ids.map(function (id) { return parts(ctx, id, abbr); });
    var sorted = list.slice().sort(function (a, b) { return b.talent - a.talent; });
    var v = 0;
    for (var i = 0; i < sorted.length; i++) v += sorted[i].talent * depthW(i) + sorted[i].contract;
    return v;
  }
  function difficulty(state) {
    var d = state.settings && state.settings.difficulty;
    return DIFFICULTY[d] || DIFFICULTY.normal;
  }

  function gain(ctx, abbr, trade, marginRule) {
    var st = ctx.state, f = flows(st, trade, abbr);
    var before = ctx.rosters[abbr];
    if (ctx.tvcache[abbr] == null) ctx.tvcache[abbr] = teamVal(ctx, abbr, before);
    var outSet = {};
    f.outP.forEach(function (id) { outSet[id] = 1; });
    var after = before.filter(function (id) { return !outSet[id]; }).concat(f.inP);
    var playersDelta = teamVal(ctx, abbr, after) - ctx.tvcache[abbr];
    var pin = 0, pout = 0;
    f.inK.forEach(function (k) { pin += pickVal(ctx, k, abbr); });
    f.outK.forEach(function (k) { pout += pickVal(ctx, k, abbr); });

    // luxury tax: teams hate paying it, rebuilders most of all
    var outS = 0, inS = 0;
    f.outP.forEach(function (id) { outS += salaryOf(st.players[id], ctx.year); });
    f.inP.forEach(function (id) { inS += salaryOf(st.players[id], ctx.year); });
    var payB = ctx.pay[abbr], payA = payB - outS + inS, tax = ctx.rules.tax;
    var overB = Math.max(0, payB - tax), overA = Math.max(0, payA - tax);
    var dir = dirOf(ctx, abbr);
    var taxW = dir === "contend" ? 0.25 : dir === "rebuild" ? 0.6 : 0.45;
    var taxPenalty = (overA - overB) / 1e6 / ctx.capRatio * 1.5 * taxW;

    var outTalent = 0, inTalent = 0, best = null;
    before.forEach(function (id) { var t = parts(ctx, id, abbr).talent; if (!best || t > best.t) best = { id: id, t: t }; });
    f.outP.forEach(function (id) { outTalent += parts(ctx, id, abbr).talent; });
    f.inP.forEach(function (id) { inTalent += parts(ctx, id, abbr).talent; });
    var outValue = outTalent + pout, inValue = inTalent + pin;
    var rule = marginRule || difficulty(st);
    var required = rule.base + rule.pct * outValue;
    var starOut = best && outSet[best.id] && best.t >= 25 ? best.id : null;
    var bestIn = 0;
    f.inP.forEach(function (id) { bestIn = Math.max(bestIn, parts(ctx, id, abbr).talent); });
    if (starOut && bestIn < 0.75 * best.t) required += 0.04 * best.t;   // franchise players cost extra, unless a star comes back
    var g = playersDelta + pin - pout - taxPenalty;
    return { team: abbr, gain: g, required: required, margin: g - required, outValue: outValue, inValue: inValue,
      taxPenalty: taxPenalty, starOut: starOut, dir: dir, payAfter: payA, inSalary: inS, outSalary: outS, flows: f };
  }

  function aiTeamsOf(state, trade) {
    var ai = trade.teams.filter(function (a) { return a !== state.userTeam; });
    return ai;
  }

  function teamName(state, a) { var t = state.teams[a]; return t ? t.city + " " + t.name : a; }
  function shortName(state, a) { var t = state.teams[a]; return t ? t.name : a; }
  function fmtM(x) { return x > 0 && x < 1e6 ? Math.round(x / 1e3) + "K" : (x / 1e6).toFixed(1) + "M"; }

  function valueMessage(state, ctx, e) {
    var who = "The " + shortName(state, e.team), short = e.required - e.gain;
    if (e.margin >= 0) return who + " accept the trade.";
    if (e.taxPenalty > 0.5 && e.gain + e.taxPenalty >= e.required) return who + " need to shed salary. This deal adds to their luxury tax bill.";
    if (e.starOut && short > 0.15 * Math.max(5, e.outValue)) {
      return who + " are not looking to move " + state.players[e.starOut].name + ".";
    }
    if (e.gain < -0.5 * Math.max(4, e.outValue)) return "That's not even close. " + who + " want much more value.";
    var tail = "";
    var inPlayers = e.flows.inP.map(function (id) { return state.players[id]; });
    if (e.dir === "rebuild" && inPlayers.length && inPlayers.every(function (p) { return p.age >= 29; })) tail = " They are rebuilding and want young players and picks.";
    if (e.dir === "contend" && inPlayers.length && inPlayers.every(function (p) { return p.ovr < 72; }) && !e.flows.inK.length) tail = " They are trying to win now.";
    if (short <= 0.15 * Math.max(5, e.outValue) + 0.5) return who + " want a little more value." + tail;
    return who + " want more value." + tail;
  }
  function legalMessage(state, trade, v) {
    if (v.closed) return closedText(state);
    if (v.roster.length) return v.reasons[0];
    if (v.salary.length) {
      var b = v.salary[0];
      if (b.team !== state.userTeam) return "The " + shortName(state, b.team) + " need to shed salary: they cannot take back that much. " + v.reasons[v.reasons.length - 1];
      return "Your team cannot take back that much salary. Send more salary or take less. " + v.reasons[v.reasons.length - 1];
    }
    return "This trade breaks the rules: " + v.reasons.join(" ");
  }

  // ---------------------------------------------------------------------------
  // Public: value, pickValue, evaluate
  // ---------------------------------------------------------------------------
  function value(state, playerId, forAbbr) {
    var p = state.players[playerId];
    if (!p) return 0;
    ensureDirections(state);
    var ctx = makeCtx(state);
    var a = forAbbr || p.team;
    return round2(parts(ctx, playerId, a).total);
  }
  // Trade value in stars, 0.5 to 5 in half steps, on a log scale of the value (LeBron in 2012-13 is about
  // 121 = 5 stars, a solid starter about 14 = 3, the median player 1, a late second-round pick 0.5)
  function starsOf(v) { var x = 0.5 + 4.5 * Math.log(1 + Math.max(0, +v || 0)) / Math.log(121); return Math.max(0.5, Math.min(5, Math.round(x * 2) / 2)); }
  function stars(state, playerId, forAbbr) { return starsOf(value(state, playerId, forAbbr)); }
  function pickStars(state, pick, forAbbr) { return starsOf(pickValue(state, pick, forAbbr)); }
  function pickValue(state, pick, forAbbr) {
    ensureDirections(state);
    var ctx = makeCtx(state);
    var p = parsePickRef(pick);
    return round2(pickVal(ctx, p, forAbbr || p.original));
  }

  function evaluate(state, trade, opts) {
    opts = opts || {};
    ensureDirections(state);
    var ctx = opts.ctx || makeCtx(state);
    var v = validate(state, trade, ctx);
    if (!v.ok) return { accepts: false, margin: -Infinity, message: legalMessage(state, trade, v), reasons: v.reasons, legal: false };
    var ai = aiTeamsOf(state, trade), worst = null, all = {};
    var rule = opts.margin || (ai.length === trade.teams.length ? AI_MARGIN : null);
    ai.forEach(function (a) {
      var e = gain(ctx, a, trade, rule);
      all[a] = { gain: round2(e.gain), required: round2(e.required), margin: round2(e.margin) };
      if (!worst || e.margin < worst.margin) worst = e;
    });
    if (!worst) return { accepts: true, margin: 0, message: "No AI team in this trade.", legal: true, teams: all };
    return { accepts: worst.margin >= 0, margin: round2(worst.margin), message: valueMessage(state, ctx, worst), legal: true, teams: all };
  }

  // ---------------------------------------------------------------------------
  // Package builder (finder, AI offers, AI to AI)
  // ---------------------------------------------------------------------------
  // Offseason: a player whose contract ran out (no salary next season) is a free agent to be and
  // cannot be traded until he re-signs. Draft rights still move: picks just made, stashed players.
  function expired(state, p) {
    if (!p || OFFSEASON.indexOf(state.phase) < 0) return false;
    if (salaryOf(p, salaryYear(state)) > 0) return false;
    if (isStashed(state, p) || p.rights) return false;
    if (p.draft && +p.draft.year >= state.year) return false;   // this year's picks, signed or not
    return true;
  }
  function recentlyTraded(state, p) {
    var t = p.lastTrade;
    return !!(t && t.year === state.year && (state.day || 0) - (t.day || 0) < 30 && t.phase === state.phase);
  }
  function combos(n, k, fn) {
    var idx = [];
    function rec(start, depth) {
      if (depth === k) { fn(idx.slice()); return; }
      for (var i = start; i < n; i++) { idx.push(i); rec(i + 1, depth + 1); idx.pop(); }
    }
    rec(0, 0);
  }
  function addPlayer(trade, abbr, id) { trade.give[abbr].players.push(id); }

  function fixLegal(ctx, trade, G, R, opts) {
    var st = ctx.state;
    for (var step = 0; step < 8; step++) {
      var v = validate(st, trade, ctx);
      if (v.ok) return trade;
      if (v.closed) return null;
      var fixed = false;
      if (v.salary.length) {
        var b = v.salary[0], X = b.team;
        if (opts.noFiller && opts.noFiller[X]) return null;
        var other = X === G ? R : G;
        var used = {};
        trade.teams.forEach(function (a) { sideOf(trade, a).players.forEach(function (id) { used[id] = 1; }); });
        var need = b.need > 0 ? b.need / 1.25 : 1000000;
        // salary filler never comes from the team's core (its three best players or anyone worth 4+)
        var core = {};
        ctx.rosters[X].slice().sort(function (a, b2) { return parts(ctx, b2, X).talent - parts(ctx, a, X).talent; })
          .forEach(function (id, rk) { if (rk < 3 || parts(ctx, id, X).total >= 4) core[id] = 1; });
        var fill = ctx.rosters[X].filter(function (id) {
          var p = st.players[id];
          return !used[id] && !core[id] && countsOnRoster(st, p) && salaryOf(p, ctx.year) > 0 && !(opts.protect && opts.protect[id]);
        }).map(function (id) { return { id: id, s: salaryOf(st.players[id], ctx.year), v: parts(ctx, id, X).total }; });
        if (!fill.length) return null;
        // the filler closest to the salary needed (so the other side's matching still works), cheap in value
        var cost = function (f) { return (f.s - need) / 1e6 / ctx.capRatio + 0.6 * Math.max(0, f.v); };
        var enough = fill.filter(function (f) { return f.s >= need; }).sort(function (a, b2) { return cost(a) - cost(b2); });
        var pickF = enough.length ? enough[0] : fill.sort(function (a, b2) { return b2.s - a.s; })[0];
        addPlayer(trade, X, pickF.id);
        if (trade.dest) trade.dest[pickF.id] = other;
        fixed = true;
      } else if (v.roster.length) {
        var rb = v.roster[0];
        if (!rb.over) {
          // a 2-for-1 leaves a team short: the other side throws in its cheapest player
          var S = rb.team, O = S === G ? R : G;
          if (opts.noFiller && opts.noFiller[O]) return null;
          var used3 = {};
          trade.teams.forEach(function (a) { sideOf(trade, a).players.forEach(function (id) { used3[id] = 1; }); });
          var thr = ctx.rosters[O].filter(function (id) { return !used3[id] && countsOnRoster(st, st.players[id]) && !(opts.protect && opts.protect[id]); })
            .sort(function (a, b2) { return parts(ctx, a, O).total - parts(ctx, b2, O).total || salaryOf(st.players[a], ctx.year) - salaryOf(st.players[b2], ctx.year); });
          if (!thr.length) return null;
          addPlayer(trade, O, thr[0]);
          if (trade.dest) trade.dest[thr[0]] = S;
          fixed = true;
          continue;
        }
        var X2 = rb.team, other2 = X2 === G ? R : G;
        if (opts.noFiller && opts.noFiller[X2]) return null;
        var used2 = {};
        trade.teams.forEach(function (a) { sideOf(trade, a).players.forEach(function (id) { used2[id] = 1; }); });
        var cand = ctx.rosters[X2].filter(function (id) { return !used2[id] && countsOnRoster(st, st.players[id]) && !(opts.protect && opts.protect[id]); })
          .sort(function (a, b2) { return parts(ctx, a, X2).total - parts(ctx, b2, X2).total; });
        if (!cand.length) return null;
        addPlayer(trade, X2, cand[0]);
        fixed = true;
      }
      if (!fixed) return null;
    }
    return validate(st, trade, ctx).ok ? trade : null;
  }

  // G gives assets to R in exchange for wantIds (players of R). opts:
  //   rOk(eR), gOk(eG) acceptance tests, score(eR, eG), limit, maxAssets, rngJitter, aiGiver
  function buildPackages(ctx, G, R, wantIds, opts) {
    var st = ctx.state, limit = opts.limit || 3, maxAssets = opts.maxAssets || 3;
    var base = { teams: [G, R], give: {} };
    base.give[G] = { players: [], picks: [] };
    base.give[R] = { players: wantIds.slice(), picks: (opts.wantPicks || []).slice() };
    var protect = {};
    wantIds.forEach(function (id) { protect[id] = 1; });

    // candidate assets from G, ranked by what R thinks of them
    var pl = ctx.rosters[G].filter(function (id) {
      var p = st.players[id];
      return !protect[id] && !expired(st, p) && !(opts.skipRecent && recentlyTraded(st, p)) && !(opts.keep && opts.keep[id]);
    }).map(function (id) { return { kind: "p", id: id, vR: parts(ctx, id, R).total, vG: parts(ctx, id, G).total, s: salaryOf(st.players[id], ctx.year) }; });
    var spec = opts.spec || null;
    var top = pl.filter(function (c) { return c.vR > 0.2 && (!spec || !spec.cand || spec.cand(c)); })
      .sort(function (a, b) { return b.vR - a.vR; }).slice(0, opts.topN || 9);
    var topSet = {};
    top.forEach(function (c) { topSet[c.id] = 1; });
    var fillers = pl.filter(function (c) { return !topSet[c.id] && c.s >= 1500000 * ctx.capRatio; })
      .sort(function (a, b) { return a.vG - b.vG; }).slice(0, 3);
    var picks = ((st.teams[G].picks) || []).filter(function (k) { return k.year >= ctx.draftYear && !pickUsed(st, k, G); })
      .map(function (k) { return { kind: "k", pick: k, vR: pickVal(ctx, k, R), vG: pickVal(ctx, k, G) }; })
      .sort(function (a, b) { return b.vR - a.vR; });
    var seconds = picks.filter(function (c) { return c.pick.round === 2; });
    var pickC = picks.slice(0, opts.pickN || 5);
    // second-rounders too, so a pick can bring back a couple of seconds or a later first
    seconds.slice(0, 2).concat(seconds.slice(-1)).forEach(function (c) { if (pickC.indexOf(c) < 0) pickC.push(c); });
    var cands = top.concat(fillers, pickC);

    function make(sel) {
      var t = cloneTrade(base);
      sel.forEach(function (c) {
        if (c.kind === "p") t.give[G].players.push(c.id);
        else t.give[G].picks.push({ year: c.pick.year, round: c.pick.round, original: c.pick.original });
      });
      return t;
    }
    function check(t) {
      var eR = gain(ctx, R, t, opts.rRule);
      if (!opts.rOk(eR)) return null;
      var eG = gain(ctx, G, t, opts.gRule);
      if (opts.gOk && !opts.gOk(eG)) return null;
      return { eR: eR, eG: eG };
    }
    var passing = [];
    for (var k = 1; k <= maxAssets; k++) {
      combos(cands.length, k, function (ix) {
        var sel = ix.map(function (i) { return cands[i]; });
        if (spec && spec.ok && !spec.ok(sel)) return;
        if (opts.prune && opts.prune(sel)) return;
        var t = make(sel), r = check(t);
        if (!r) return;
        var main = sel.slice().sort(function (a, b) { return b.vR - a.vR; })[0];
        passing.push({ trade: t, sel: sel, eR: r.eR, eG: r.eG, main: main.kind === "p" ? main.id : pickId(main.pick),
          score: opts.score(r.eR, r.eG) + (opts.jitter ? opts.jitter() : 0) });
      });
    }
    // greedy fallback with more assets
    if (!passing.length && opts.greedy) {
      var sel = [], sorted = cands.slice().sort(function (a, b) { return b.vR - a.vR; });
      for (var i = 0; i < sorted.length && sel.length < 6; i++) {
        sel.push(sorted[i]);
        var t2 = make(sel), r2 = check(t2);
        if (r2) { passing.push({ trade: t2, sel: sel.slice(), eR: r2.eR, eG: r2.eG, main: "greedy", score: opts.score(r2.eR, r2.eG) }); break; }
      }
    }
    passing.sort(function (a, b) { return b.score - a.score; });

    // make the best candidates legal (salary filler, roster balance), then rescore and keep distinct ones
    // candidates that already pass the salary and roster checks go first
    var clean = [], dirty = [];
    passing.forEach(function (c) { (salaryCheck(ctx, c.trade).length || rosterCheck(ctx, c.trade).length ? dirty : clean).push(c); });
    passing = clean.slice(0, 40).concat(dirty);
    var finals = [], triedMain = {}, tries = 0, maxTries = opts.maxTries || 80;
    for (var j = 0; j < passing.length && tries < maxTries; j++) {
      var c = passing[j];
      triedMain[c.main] = (triedMain[c.main] || 0) + 1;
      if (triedMain[c.main] > 8) continue;
      tries++;
      var legal = fixLegal(ctx, cloneTrade(c.trade), G, R, { protect: protect, noFiller: opts.noFiller });
      if (!legal) continue;
      var r3 = check(legal);
      if (!r3) continue;
      if (opts.maxOverpay && r3.eR.margin > opts.maxOverpay(r3.eR)) continue;
      finals.push({ trade: legal, eR: r3.eR, eG: r3.eG, main: c.main, score: opts.score(r3.eR, r3.eG) + (opts.jitter ? opts.jitter() : 0) });
      if (finals.length >= limit * 4) break;
    }
    finals.sort(function (a, b) { return b.score - a.score; });
    var out = [], usedMain = {};
    for (var q = 0; q < finals.length && out.length < limit; q++) {
      if (usedMain[finals[q].main]) continue;
      usedMain[finals[q].main] = 1;
      out.push({ trade: finals[q].trade, eR: finals[q].eR, eG: finals[q].eG });
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Package kinds, like real NBA deals. G is the team that gives; ref is the OVR of what it wants.
  //   star:  one player within 3 OVR (or better), maybe with a pick or filler
  //   pair:  two good starters for one star (consolidation)
  //   youth: a young player plus picks (what rebuilders offer)
  //   value: anything (often a lesser player plus picks)
  // ---------------------------------------------------------------------------
  var KIND_LABEL = { star: "Star for star", pair: "Two starters", youth: "Youth and picks", value: "Players and picks", picks: "Picks" };
  function kindSpec(ctx, kind, ref) {
    var st = ctx.state;
    function P(c) { return c.kind === "p" ? st.players[c.id] : null; }
    function bigs(sel) { return sel.filter(function (c) { var p = P(c); return p && p.ovr >= ref - 3; }).length; }
    if (kind === "star") return {
      cand: function (c) { var p = P(c); return p && p.ovr >= ref - 3; },
      ok: function (sel) { return bigs(sel) === 1 && sel.filter(P).length <= 2; } };
    if (kind === "pair") return {
      cand: function (c) { var p = P(c); return p && p.ovr >= ref - 12 && p.ovr < ref - 2; },
      ok: function (sel) { return sel.filter(function (c) { var p = P(c); return p && p.ovr >= ref - 12; }).length >= 2 && !bigs(sel); } };
    if (kind === "youth") return {
      cand: function (c) { var p = P(c); return p && (p.age || 30) <= 23 && p.ovr >= ref - 20; },
      ok: function (sel) { return sel.some(function (c) { var p = P(c); return p && (p.age || 30) <= 23; }) && sel.some(function (c) { return c.kind === "k"; }); } };
    return null;
  }
  // the kind of a finished package (fillers added for salary can change it), from what giver sends
  function kindOf(state, trade, giver, ref) {
    var ps = sideOf(trade, giver).players.map(function (id) { return state.players[id]; }).filter(Boolean);
    var picks = sideOf(trade, giver).picks.length;
    if (ps.some(function (p) { return p.ovr >= ref - 3; })) return "star";
    if (ps.filter(function (p) { return p.ovr >= ref - 12; }).length >= 2) return "pair";
    if (picks && ps.some(function (p) { return (p.age || 30) <= 23; })) return "youth";
    if (picks && !ps.length) return "picks";
    return "value";
  }
  function sumOf(sel, key) { var v = 0; sel.forEach(function (c) { v += c[key]; }); return v; }

  // Fairness for the user: what he gets against what he gives, by his own team's needs.
  // { label: "Fair" | "You win" | "They win", score } (score: user gain over the size of the deal)
  // market value: what a typical (neutral) team pays, without one team's fit or taste
  function marketVal(ctx, id) {
    var key = "mkt|" + id;
    if (ctx.vcache[key]) return ctx.vcache[key];
    var st = ctx.state, p = st.players[id], talent = talentCurve(effRating(p, "neutral"));
    if (isStashed(st, p)) talent *= 0.6;
    else { var g = injuryGames(st, p); if (g > 0) talent *= 1 - Math.min(1, g / 82) * 0.5; }
    var rem = remaining(p, ctx.year), surplus = 0;
    for (var i = 0; i < rem.length; i++) {
      var ratio = ctx.capRatio * Math.pow(1.045, i);
      surplus += (marketSalary(projRating(p, i), ratio) - rem[i].amount) / 1e6 / ratio * Math.pow(0.88, i);
    }
    var v = talent + 0.35 * surplus;
    ctx.vcache[key] = v;
    return v;
  }
  // market value a team gets minus what it gives, from its flows (gain().flows)
  function marketNet(ctx, f) {
    var v = 0;
    f.inP.forEach(function (id) { v += marketVal(ctx, id); });
    f.outP.forEach(function (id) { v -= marketVal(ctx, id); });
    f.inK.forEach(function (k) { v += rawPick(ctx, k, 0); });
    f.outK.forEach(function (k) { v -= rawPick(ctx, k, 0); });
    return v;
  }
  // Fairness for the user, by market value: { label: "Fair" | "You win" | "They win", score, give, get }
  function fairnessOf(ctx, trade) {
    var st = ctx.state, user = st.userTeam;
    if (trade.teams.indexOf(user) < 0) return null;
    var f = flows(st, trade, user), give = 0, get = 0;
    f.outP.forEach(function (id) { give += marketVal(ctx, id); });
    f.inP.forEach(function (id) { get += marketVal(ctx, id); });
    f.outK.forEach(function (k) { give += rawPick(ctx, k, 0); });
    f.inK.forEach(function (k) { get += rawPick(ctx, k, 0); });
    var sc = (get - give) / Math.max(4, give, get);
    return { label: sc > 0.12 ? "You win" : sc < -0.12 ? "They win" : "Fair", score: round2(sc), give: round2(give), get: round2(get) };
  }
  function fairness(state, trade) {
    ensureDirections(state);
    return fairnessOf(makeCtx(state), trade);
  }

  // ---------------------------------------------------------------------------
  // Public: finder
  // ---------------------------------------------------------------------------
  function finder(state, userAbbr, targetAbbr, wantIds, opts) {
    opts = opts || {};
    ensureDirections(state);
    var ctx = makeCtx(state);
    if (!windowOpen(state) || !state.teams[userAbbr] || !state.teams[targetAbbr] || userAbbr === targetAbbr) return [];
    var want = (wantIds || []).filter(function (id) { var p = state.players[id]; return p && p.team === targetAbbr && !p.retired; });
    // opts.wantPicks: picks of the target team the user wants (draft night: "trade for this pick")
    var wantPicks = (opts.wantPicks || []).map(function (k) { return findPick(state, targetAbbr, k); })
      .filter(function (k) { return k && !pickUsed(state, k, targetAbbr); })
      .map(function (k) { return { year: k.year, round: k.round, original: k.original }; });
    if (!want.length && !wantPicks.length) return [];
    var ref = 0, wantR = 0;
    want.forEach(function (id) { ref = Math.max(ref, state.players[id].ovr); wantR += parts(ctx, id, targetAbbr).total; });
    wantPicks.forEach(function (k) { wantR += pickVal(ctx, k, targetAbbr); });
    // balanced packages of several kinds (like-for-like first), then the cheapest anything-goes deal
    var kinds = want.length ? ["star", "pair", "youth", "value"] : ["value"], out = [], seen = {};
    kinds.forEach(function (kind) {
      var spec = kindSpec(ctx, kind, ref);
      var res = buildPackages(ctx, userAbbr, targetAbbr, want, {
        limit: kind === "value" ? (opts.limit || 3) : 1, maxAssets: 3, greedy: kind === "value", wantPicks: wantPicks, spec: spec,
        topN: spec ? 6 : 9, pickN: spec ? 4 : 5, maxTries: spec ? 25 : 80,
        prune: function (sel) { return sumOf(sel, "vR") < 0.6 * wantR - 1; },   // they would never take that little
        rOk: function (e) { return e.margin >= 0; },
        // the best deal for the user by market value that they still accept, then by his own needs
        score: function (eR, eG) { return marketNet(ctx, eG.flows) + 0.4 * eG.gain - 0.2 * eR.margin; },
        maxOverpay: function (eR) { return 0.4 * eR.inValue + 2; },        // never suggest giving away the farm
        keep: opts.keep
      });
      res.forEach(function (r) {
        var key = sideOf(r.trade, userAbbr).players.slice().sort().join(",") + "|" + sideOf(r.trade, userAbbr).picks.map(function (k) { return pickId(parsePickRef(k)); }).sort().join(",");
        if (seen[key]) return;
        seen[key] = 1;
        var kd = want.length ? kindOf(state, r.trade, userAbbr, ref) : "value";
        out.push({ trade: r.trade, accepts: true, margin: round2(r.eR.margin), kind: kd, kindLabel: KIND_LABEL[kd],
          fair: fairnessOf(ctx, r.trade), text: describe(state, r.trade),
          message: "The " + shortName(state, targetAbbr) + " would accept this deal." });
      });
    });
    return out.slice(0, opts.max || 5);
  }

  // ---------------------------------------------------------------------------
  // Public: shop (the trading block). Every AI team says what it would give for the
  // user's block players. Each offer is legal and accepted by evaluate. Best for the user first.
  // ---------------------------------------------------------------------------
  // the user's assets a team might ask for on top of a block player: the one it likes most, one that
  // matches the salary it would send back, and the user's pick it likes most
  function extraAssets(ctx, T, user, be, block) {
    var st = ctx.state, out = [], seen = {};
    var ps = ctx.rosters[user].filter(function (id) {
      var p = st.players[id];
      return block.indexOf(id) < 0 && countsOnRoster(st, p) && !recentlyTraded(st, p) && !expired(st, p);
    }).map(function (id) { return { kind: "p", id: id, vT: parts(ctx, id, T).total, s: salaryOf(st.players[id], ctx.year) }; });
    ps.filter(function (c) { return c.vT > 0.5; }).sort(function (a, b) { return b.vT - a.vT; }).slice(0, 1)
      .forEach(function (c) { seen[c.id] = 1; out.push(c); });
    if (be.kind === "p") {   // one that matches the salary of the block player
      var sal = salaryOf(st.players[be.id], ctx.year);
      var match = ps.filter(function (c) { return !seen[c.id] && c.s >= sal * 0.5 && c.vT > 0; }).sort(function (a, b) { return b.s - a.s; })[0];
      if (match) out.push(match);
    }
    var pk = ((st.teams[user].picks) || []).filter(function (k) { return k.year >= ctx.draftYear && !pickUsed(st, k, user) && block.indexOf(pickId(k)) < 0; })
      .map(function (k) { return { kind: "k", pick: k, vT: pickVal(ctx, k, T) }; }).sort(function (a, b) { return b.vT - a.vT; })[0];
    if (pk) out.push(pk);
    return out;
  }
  function rawGive(ctx, x) { return x.kind === "p" ? marketVal(ctx, x.id) : rawPick(ctx, x.pick, 0); }

  function shop(state, userAbbr, playerIds, opts) {
    opts = opts || {};
    userAbbr = userAbbr || state.userTeam;
    if (!state.teams[userAbbr] || !windowOpen(state)) return [];
    // the block holds player ids and pick keys ("2014-1-CLE"); picks must still be the user's and unused
    var ids = [], pks = [];
    (playerIds || []).forEach(function (id) {
      var p = state.players[id];
      if (p) { if (p.team === userAbbr && !p.retired && ids.indexOf(id) < 0) ids.push(id); return; }
      var k = findPick(state, userAbbr, id);
      if (k && !pickUsed(state, k, userAbbr) && k.year >= draftYear(state) && !pks.some(function (q) { return q === k; })) pks.push(k);
    });
    if (!ids.length && !pks.length) return [];
    ensureDirections(state);
    var ctx = makeCtx(state), rule = difficulty(state);
    var ents = ids.map(function (id) { return { kind: "p", id: id }; }).concat(pks.map(function (k) { return { kind: "k", pick: k, id: pickId(k) }; }));
    var sets = ents.map(function (e) { return [e]; });
    if (ents.length > 1 && ents.length <= 3) sets.push(ents.slice());
    function entVal(e, T) { return e.kind === "p" ? parts(ctx, e.id, T).total : pickVal(ctx, e.pick, T); }
    // a pick's "OVR" for the package kinds: the player worth about the same to that team
    function entRef(e, T) { return e.kind === "p" ? state.players[e.id].ovr : Math.round(60 + CURVE * Math.log(Math.max(0.05, pickVal(ctx, e.pick, T)) + REPLACEMENT)); }
    function setPlayers(set) { return set.filter(function (e) { return e.kind === "p"; }).map(function (e) { return e.id; }); }
    function setPicks(set) { return set.filter(function (e) { return e.kind === "k"; }).map(function (e) { return { year: e.pick.year, round: e.pick.round, original: e.pick.original }; }); }
    var blockKeys = ents.map(function (e) { return e.id; });
    var noFiller = {}; noFiller[userAbbr] = 1;
    var found = [];
    // bigger deals are asked of the ten teams that want the block most (keeps the search quick)
    var interest = Object.keys(state.teams).filter(function (T) { return T !== userAbbr; }).map(function (T) {
      var v = 0; ents.forEach(function (e) { v = Math.max(v, entVal(e, T) - entVal(e, userAbbr) * 0.5); }); return { T: T, v: v };
    }).sort(function (a, b) { return b.v - a.v; });
    var bigTeams = {};
    interest.slice(0, 10).forEach(function (x) { bigTeams[x.T] = 1; });
    Object.keys(state.teams).forEach(function (T) {
      if (T === userAbbr || (opts.teams && opts.teams.indexOf(T) < 0)) return;
      sets.forEach(function (set) {
        var want = 0, ref = 0;
        set.forEach(function (e) { want += entVal(e, T); ref = Math.max(ref, entRef(e, T)); });
        if (want <= 0.3) return;     // this team has no use for them
        // several kinds of offers per team: star for star, two starters, youth and picks, anything
        var res = [];
        ["star", "pair", "youth", "value"].forEach(function (kind) {
          var spec = kindSpec(ctx, kind, ref);
          buildPackages(ctx, T, userAbbr, setPlayers(set), {
            limit: 1, maxAssets: 3, maxTries: spec ? 12 : 25, topN: spec ? 6 : 8, pickN: 4, spec: spec, wantPicks: setPicks(set),
            gRule: rule, rRule: { base: 0, pct: 0 }, noFiller: noFiller,
            prune: function (sel) { return sumOf(sel, "vG") > 1.4 * want + 2; },   // more than they think he is worth
            rOk: function (e) { return e.inValue > 0.2 || e.gain > 0; },
            gOk: function (e) { return e.margin >= 0; },
            score: function (eR) { return marketNet(ctx, eR.flows) + 0.5 * eR.gain; }
          }).forEach(function (r) { r.kind = kindOf(state, r.trade, T, ref); res.push(r); });
        });
        res.forEach(function (r) {
          var tr = { teams: [userAbbr, T], give: {} };
          tr.give[userAbbr] = r.trade.give[userAbbr];
          tr.give[T] = r.trade.give[T];
          var ev = evaluate(state, tr, { ctx: ctx });
          if (!ev.accepts) return;
          var C = cba();
          if (C && typeof C.validateTrade === "function") {
            var cv = null;
            try { cv = C.validateTrade(state, tr); } catch (e) { cv = { ok: false }; }
            if (!cv || !cv.ok) return;
          }
          var fair = fairnessOf(ctx, tr);
          if (fair && fair.score < -0.5) return;   // not a serious offer
          found.push({ from: T, trade: tr, accepts: true, value: round2(r.eR.gain), margin: ev.margin,
            kind: r.kind, kindLabel: KIND_LABEL[r.kind], fair: fair, extra: r.extra || null,
            text: describe(state, tr), message: r.extra ? "The " + shortName(state, T) + " would do a bigger deal if you add " + r.extra.name + "."
              : "The " + shortName(state, T) + " would do this deal." });
        });
      });
      // bigger deals: the team asks for one more asset of the user's (a player it likes or one that
      // matches salary, or a pick) and sends back a better player or a bigger package
      if (opts.bigger === false || !bigTeams[T]) return;
      ents.forEach(function (be) {
        if (entVal(be, T) <= 0.3) return;
        var plainBest = -Infinity;
        found.forEach(function (o) {
          var g = o.trade.give[userAbbr];
          if (o.from !== T || o.extra || g.players.length + g.picks.length !== 1) return;
          var only = g.players.length ? g.players[0] : pickId(parsePickRef(g.picks[0]));
          if (only === be.id) plainBest = Math.max(plainBest, marketNet(ctx, flows(state, o.trade, userAbbr)));
        });
        extraAssets(ctx, T, userAbbr, be, blockKeys).forEach(function (x) {
          var want = (be.kind === "p" ? [be.id] : []).concat(x.kind === "p" ? [x.id] : []);
          var wantPicks = (be.kind === "k" ? setPicks([be]) : []).concat(x.kind === "k" ? [{ year: x.pick.year, round: x.pick.round, original: x.pick.original }] : []);
          var ref = entRef(be, T), wantV = entVal(be, T);
          if (x.kind === "p") { ref = Math.max(ref, state.players[x.id].ovr); wantV += parts(ctx, x.id, T).total; }
          else wantV += pickVal(ctx, x.pick, T);
          (x.kind === "k" ? ["star"] : ["star", "value"]).forEach(function (kind) {
            var spec = kindSpec(ctx, kind, ref);
            buildPackages(ctx, T, userAbbr, want, {
              limit: 1, maxAssets: 3, maxTries: 8, topN: 5, pickN: 3, spec: spec, wantPicks: wantPicks,
              gRule: rule, rRule: { base: 0, pct: 0 }, noFiller: noFiller,
              prune: function (sel) { return sumOf(sel, "vG") > 1.4 * wantV + 2; },
              rOk: function (e) { return e.inValue > 0.2 || e.gain > 0; },
              gOk: function (e) { return e.margin >= 0; },
              score: function (eR) { return marketNet(ctx, eR.flows) + 0.5 * eR.gain; }
            }).forEach(function (r) {
              var tr = { teams: [userAbbr, T], give: {} };
              tr.give[userAbbr] = r.trade.give[userAbbr];
              tr.give[T] = r.trade.give[T];
              var mine = tr.give[userAbbr];
              if (mine.players.length + mine.picks.length !== 2) return;          // exactly one extra asset
              // the return must be better (a better player) or bigger (more coming back) than the plain offers
              var backBest = 0;
              tr.give[T].players.forEach(function (id) { backBest = Math.max(backBest, state.players[id].ovr); });
              if (backBest < entRef(be, T) && marketNet(ctx, flows(state, tr, userAbbr)) + rawGive(ctx, x) <= plainBest) return;
              var ev = evaluate(state, tr, { ctx: ctx });
              if (!ev.accepts) return;
              var C = cba();
              if (C && typeof C.validateTrade === "function") {
                var cv = null;
                try { cv = C.validateTrade(state, tr); } catch (e) { cv = { ok: false }; }
                if (!cv || !cv.ok) return;
              }
              var fair = fairnessOf(ctx, tr);
              if (fair && fair.score < -0.5) return;
              var kd = kindOf(state, tr, T, ref);
              var extra = x.kind === "p" ? { kind: "player", id: x.id, name: state.players[x.id].name }
                : { kind: "pick", pick: wantPicks[0], name: pickLabel(state, x.pick, userAbbr) };
              found.push({ from: T, trade: tr, accepts: true, value: round2(r.eR.gain), margin: ev.margin,
                kind: kd, kindLabel: KIND_LABEL[kd], fair: fair, extra: extra,
                text: describe(state, tr), message: "The " + shortName(state, T) + " would do a bigger deal if you add " + extra.name + "." });
            });
          });
        });
      });
    });
    found.sort(function (a, b) { return b.value - a.value; });
    // one offer per team, kind and block set; the best few of every kind make the list, then the best of the rest
    var seen = {}, uniq = [];
    found.forEach(function (o) {
      var key = o.from + "|" + o.kind + "|" + o.trade.give[userAbbr].players.slice().sort().join(",") + "|" + o.trade.give[userAbbr].picks.map(function (k) { return pickId(parsePickRef(k)); }).join(",");
      var same = o.from + "|" + describe(state, o.trade);
      if (seen[key] || seen[same]) return;
      seen[key] = seen[same] = 1; uniq.push(o);
    });
    // at most two offers per team (of different kinds), so many teams get a say; offers that ask for
    // a player or pick the user did not put on the block are at most a third of the list
    var limit = opts.limit || 15, out = [], taken = {}, perKind = {}, perTeam = {}, extras = 0, maxExtra = Math.floor(limit / 3);
    function take(o, i) { taken[i] = 1; perTeam[o.from] = (perTeam[o.from] || 0) + 1; if (o.extra) extras++; out.push(o); }
    function room(o) { return !o.extra || extras < maxExtra; }
    uniq.forEach(function (o, i) { var k = o.extra ? "x" + (o.extra.kind) : o.kind; if ((perKind[k] || 0) < 3 && (perTeam[o.from] || 0) < 2 && room(o)) { perKind[k] = (perKind[k] || 0) + 1; take(o, i); } });
    uniq.forEach(function (o, i) { if (!taken[i] && (perTeam[o.from] || 0) < 1 && room(o)) take(o, i); });
    uniq.forEach(function (o, i) { if (!taken[i] && (perTeam[o.from] || 0) < 2 && room(o)) take(o, i); });
    out = out.slice(0, limit);
    out.sort(function (a, b) { return b.value - a.value; });
    return out;
  }

  // ---------------------------------------------------------------------------
  // AI to AI trades and AI offers
  // ---------------------------------------------------------------------------
  function weighted(list, wfn, rng) {
    var tot = 0, ws = list.map(function (x) { var w = Math.max(0, wfn(x)); tot += w; return w; });
    if (tot <= 0) return null;
    var r = rng() * tot;
    for (var i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }

  // expected AI trade attempts for one call (one sim day in season, one step in the offseason)
  function attemptRate(state) {
    var ph = state.phase;
    if (ph === "draft") return 1.5;
    if (ph === "resign") return 0.8;
    if (ph === "freeAgency") return 0.12;
    if (ph === "training") return 0.8;
    if (ph === "preseason") return 0.5;
    if (ph === "draftLottery" || ph === "playoffs") return 0;
    var d = currentDate(state);
    if (!d) return 0.04;
    var y = state.year, dl = y + "-" + deadlineMD(y);
    if (d > dl) return 0;
    // the season builds to the deadline: quiet until mid-December (when signed free agents can be traded), busier in
    // January, a rush in the last weeks, the most on deadline day
    if (d === dl) return 6;
    if (d >= y + "-02-01") return 0.5;
    if (d >= (y - 1) + "-12-15") return 0.09;
    return 0.015;
  }

  function tryAiTrade(state, rng) {
    var ctx = makeCtx(state), m = meta(state);
    var ai = Object.keys(state.teams).filter(function (a) { return a !== state.userTeam && (m.teams[a] || 0) < MAX_TEAM_TRADES; });
    if (ai.length < 2) return null;
    for (var tries = 0; tries < 4; tries++) {
      var buyer = weighted(ai, function (a) { var d = dirOf(ctx, a); return d === "contend" ? 4 : d === "neutral" ? 1.5 : 0.4; }, rng);
      var sellers = ai.filter(function (a) { return a !== buyer; });
      var seller = weighted(sellers, function (a) { var d = dirOf(ctx, a); return d === "rebuild" ? 4 : d === "neutral" ? 1.5 : 0.4; }, rng);
      if (!buyer || !seller) continue;
      var targets = ctx.rosters[seller].filter(function (id) {
        var p = state.players[id];
        return countsOnRoster(state, p) && !recentlyTraded(state, p) && !expired(state, p) && parts(ctx, id, buyer).talent >= 1.5;
      }).map(function (id) {
        return { id: id, diff: parts(ctx, id, buyer).total - parts(ctx, id, seller).total };
      }).filter(function (t) { return t.diff > 0; })
        .sort(function (a, b) { return b.diff - a.diff; }).slice(0, 5);
      if (!targets.length) continue;
      var tgt = weighted(targets, function (t) { return t.diff; }, rng);
      var pk = buildPackages(ctx, buyer, seller, [tgt.id], {
        limit: 1, maxAssets: 3, skipRecent: true,
        rRule: AI_MARGIN, gRule: AI_MARGIN,
        rOk: function (e) { return e.margin >= 0; },
        gOk: function (e) { return e.margin >= 0; },
        score: function (eR, eG) { return Math.min(eR.margin, eG.margin); },
        jitter: function () { return rng() * 0.5; }
      });
      for (var q = 0; q < pk.length; q++) if (keepsFullRoster(ctx, pk[q].trade)) return pk[q].trade;
    }
    return null;
  }
  // AI to AI deals never leave a team short of a full 13 man roster, even in the offseason
  function keepsFullRoster(ctx, trade) {
    var st = ctx.state;
    return trade.teams.every(function (a) {
      var f = flows(st, trade, a), before = ctx.counts[a], after = before;
      f.outP.forEach(function (id) { if (countsOnRoster(st, st.players[id])) after--; });
      f.inP.forEach(function (id) { if (countsOnRoster(st, st.players[id])) after++; });
      return (after >= ROSTER_MIN || after >= before) && (after <= ROSTER_MAX || after <= before);
    });
  }

  function aiTrades(state, rng, opts) {
    rng = rng || Math.random;
    opts = opts || {};
    var m = meta(state);
    // re-plan directions every 20 days and at each new phase
    if (m.dirDay === null || m.dirPhase !== state.phase || (state.day || 0) - m.dirDay >= 20) updateDirections(state);
    if (!windowOpen(state)) return [];
    var rate = (opts.rate != null ? opts.rate : attemptRate(state)) * (opts.days || 1);
    var n = Math.floor(rate) + (rng() < rate - Math.floor(rate) ? 1 : 0);
    var done = [];
    for (var i = 0; i < n && m.ai < MAX_AI_TRADES; i++) {
      var t = tryAiTrade(state, rng);
      if (!t) continue;
      var r = execute(state, t);
      if (r.ok) {
        m.ai++;
        t.teams.forEach(function (a) { m.teams[a] = (m.teams[a] || 0) + 1; });
        done.push({ trade: t, text: r.text });
      }
    }
    return done;
  }

  // AI offers to the user. Realistic: teams mostly ask about role players, expiring deals and
  // upgrades a contender needs. A star is asked about rarely, and only with a clearly better package
  // for the user. The same player is not asked about again within 30 days, and offers come at most
  // about every 2 to 3 weeks (every few days in the run-up to the deadline, one per offseason phase).
  var OFFER_GAP = 18, OFFER_GAP_HOT = 5, ASK_AGAIN = 30;
  function aiOffers(state, rng, opts) {
    rng = rng || Math.random;
    opts = opts || {};
    var user = state.userTeam;
    if (!user || !state.teams[user] || !windowOpen(state)) return [];
    ensureDirections(state);
    var m = meta(state);
    m.asked = m.asked || {};
    if (m.offers >= MAX_OFFERS && !opts.force) return [];
    var d = currentDate(state), hot = d && d >= state.year + "-02-01";
    var off = OFFSEASON.indexOf(state.phase) >= 0, day = state.day || 0;
    if (!opts.force) {
      if (off) { if (m.lastOfferPhase === state.phase) return []; }
      else if (m.lastOfferDay != null && m.lastOfferPhase === state.phase && day - m.lastOfferDay < (hot ? OFFER_GAP_HOT : OFFER_GAP) * ((state.teams[user].tradeBlock || []).length ? 0.5 : 1)) return [];
    }
    var p = off ? 0.3 : hot ? 0.85 : 0.6;   // js/league.js asks on about 8% of days; the gap above caps the rate
    if ((state.teams[user].tradeBlock || []).length) p = Math.min(0.95, p + 0.25);   // a trading block gets more calls
    if (!opts.force && rng() >= p) return [];
    var ctx = makeCtx(state);
    var ai = Object.keys(state.teams).filter(function (a) { return a !== user; });
    // the user's stars: his two best players, anyone 85+, or a franchise-level talent
    var mine = ctx.rosters[user].filter(function (id) { return countsOnRoster(state, state.players[id]); })
      .sort(function (a, b) { return state.players[b].ovr - state.players[a].ovr; });
    var star = {};
    mine.forEach(function (id, i) { var q = state.players[id]; if (i < 2 || q.ovr >= 85 || parts(ctx, id, user).talent >= 20) star[id] = 1; });
    // the user's trading block: those players draw the calls, stars included, and teams stretch a little for them
    var blk = {};
    (state.teams[user].tradeBlock || []).forEach(function (id) { if (state.players[id] && state.players[id].team === user) { blk[id] = 1; delete star[id]; } });
    for (var tries = 0; tries < 6; tries++) {
      var T = weighted(ai, function (a) { var dd = dirOf(ctx, a); return dd === "contend" ? 3 : dd === "neutral" ? 2 : 1; }, rng);
      var tdir = dirOf(ctx, T);
      var targets = mine.filter(function (id) {
        var q = state.players[id], last = m.asked[id];
        if (last && last.phase === state.phase && day - last.day < ASK_AGAIN) return false;
        return parts(ctx, id, T).talent >= 1;
      }).map(function (id) {
        var q = state.players[id], vT = parts(ctx, id, T).total, vU = parts(ctx, id, user).total;
        var w = Math.max(0.2, (vT - vU) + 0.2 * vT);
        var rem = remaining(q, ctx.year);
        if (blk[id]) w *= 10;                                           // on the block: the phone rings
        if (star[id]) w *= 0.08;                                        // stars: rare
        else if (q.ovr >= 66) w *= 1.4;                                 // role players: the usual ask
        if (rem.length === 1 && tdir !== "rebuild") w *= 1.4;           // expiring deals
        if (tdir === "contend" && !star[id] && fitMult(ctx, T, q) > 1) w *= 1.5;   // a contender's upgrade
        if (tdir === "rebuild" && q.age >= 29) w *= 0.4;
        return { id: id, w: w };
      });
      if (!targets.length) continue;
      var tgt = weighted(targets, function (t) { return t.w; }, rng);
      var isStar = !!star[tgt.id];
      // T gives, the user (R) receives value close to fair, slightly favoring the AI; for a star the
      // user must come out clearly ahead
      // the kind of package: a star only for a star; contenders like like-for-like swaps and
      // consolidation, rebuilders offer youth and picks; anything else is players and picks
      var ref = state.players[tgt.id].ovr, r0 = rng(), kinds;
      if (isStar) kinds = ["star"];
      else if (tdir === "contend") kinds = r0 < 0.45 ? ["star", "value"] : r0 < 0.6 ? ["pair", "value"] : ["value"];
      else if (tdir === "rebuild") kinds = r0 < 0.5 ? ["youth", "value"] : ["value"];
      else kinds = r0 < 0.3 ? ["star", "value"] : ["value"];
      var pk = [];
      for (var kk = 0; kk < kinds.length && !pk.length; kk++) {
        var spec = kindSpec(ctx, kinds[kk], ref);
        pk = buildPackages(ctx, T, user, [tgt.id], {
          limit: 1, maxAssets: 3, skipRecent: true, gRule: difficulty(state), rRule: { base: 0, pct: 0 },
          spec: spec, topN: spec ? 6 : 9, pickN: spec ? 4 : 5, maxTries: spec ? 15 : 80,
          rOk: isStar ? function (e) { return e.gain >= 0.06 * e.outValue + 0.5; }
            : function (e) { return e.gain >= -(0.1 * e.outValue + 0.5) && e.gain <= 0.25 * e.outValue + 1.5; },
          gOk: blk[tgt.id] ? function (e) { return e.margin >= -(0.05 * e.outValue + 0.3); } : function (e) { return e.margin >= 0; },
          score: isStar ? function (eR) { return eR.gain; } : function (eR) { return -Math.abs(eR.gain + 0.04 * eR.outValue); },
          jitter: function () { return rng() * 0.3; }
        });
      }
      if (!pk.length) { m.asked[tgt.id] = { day: day, phase: state.phase }; continue; }
      m.offers++;
      m.lastOfferDay = day; m.lastOfferPhase = state.phase;
      m.asked[tgt.id] = { day: day, phase: state.phase };
      var tr = pk[0].trade, kd = kindOf(state, tr, T, ref);
      return [{ type: "tradeOffer", from: T, trade: tr, year: state.year, day: day,
        kind: kd, kindLabel: KIND_LABEL[kd], fair: fairnessOf(ctx, tr),
        text: describe(state, tr),
        message: "The " + shortName(state, T) + " want " + state.players[tgt.id].name + ". " + describe(state, tr) }];
    }
    return [];
  }

  // ---------------------------------------------------------------------------
  // Execute
  // ---------------------------------------------------------------------------
  // "2013 1st (DAL, top 20 protected)", "2015 2nd (BOS)"
  // the protection for a pick in its own year: byYear when the data has it, else top
  function protTop(prot, year) {
    if (!prot || typeof prot !== "object") return 0;
    if (prot.until != null && year != null && year > +prot.until) return 0;
    if (prot.byYear && year != null && prot.byYear[year] != null) return +prot.byYear[year];
    return prot.top != null ? +prot.top : 0;
  }
  function protectionText(prot, pick) {
    if (!prot) return "";
    if (typeof prot === "string") return prot;
    if (prot.text) return String(prot.text);
    var year = pick && pick.year, round = pick && pick.round || 1;
    var top = protTop(prot, year);
    if (!top) return prot.top == null ? "protected" : "";
    var t;
    if (round === 2 && top > 30) t = top >= 60 ? "fully protected" : "protected 31-" + top;
    else if (top >= 30) t = "fully protected";
    else t = "top " + top + (prot.range && prot.range.length === 2 ? " and " + prot.range[0] + "-" + prot.range[1] : "") + " protected";
    if (prot.until != null && (year == null || +prot.until > year)) t += " through " + prot.until;
    return t;
  }
  function pickText(k) {
    if (!k) return "";
    var r = parsePickRef(k), rd = r.round === 1 ? "1st" : r.round === 2 ? "2nd" : r.round + "th";
    var pr = protectionText(r.protection, r);
    return r.year + " " + rd + " (" + r.original + (pr ? ", " + pr : "") + ")";
  }
  // current-draft picks read "2013 #7 (from DET)" once the order is known; others use pickText
  function pickLabel(state, k, holder) {
    if (!k) return "";
    var r = parsePickRef(k), s = state ? slotForEntry(state, r, holder || null) : null;
    if (!s) return pickText(k);
    var own = holder || s.team;
    return r.year + " #" + s.overall + (s.original && s.original !== own ? " (from " + s.original + ")" : "");
  }
  function listText(arr) {
    if (!arr.length) return "nothing";
    if (arr.length === 1) return arr[0];
    return arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
  }
  function describe(state, trade) {
    var parts2 = [];
    trade.teams.forEach(function (a) {
      var s = sideOf(trade, a), items = [];
      s.players.forEach(function (id) { var p = state.players[id]; items.push(p ? p.name + " (" + p.ovr + ")" : id); });
      s.picks.forEach(function (pk) { var r = findPick(state, a, pk) || parsePickRef(pk); items.push(pickLabel(state, r, a)); });
      var to = trade.teams.length === 2 ? " to " + (a === trade.teams[0] ? trade.teams[1] : trade.teams[0]) : "";
      parts2.push(a + " sends " + listText(items) + to);
    });
    return parts2.join("; ") + ".";
  }

  // saved rotations: an incoming player takes the slot (and minutes) of the player he replaces
  function fixRotations(state, teams, moves) {
    teams.forEach(function (t) {
      var tm = state.teams[t];
      if (!tm || !isArr(tm.rotation)) return;
      var outIds = {}, inc = [];
      moves.forEach(function (mv) {
        if (mv.kind !== "p") return;
        if (mv.from === t) outIds[mv.id] = 1;
        if (mv.to === t) inc.push(mv.id);
      });
      inc.sort(function (a, b) { return (state.players[b].ovr || 0) - (state.players[a].ovr || 0); });
      var mins = tm.minutes && typeof tm.minutes === "object" ? tm.minutes : null, rot = [];
      tm.rotation.forEach(function (id) {
        if (!outIds[id]) { rot.push(id); return; }
        var nid = inc.shift();
        if (nid) { rot.push(nid); if (mins) mins[nid] = mins[id] != null ? mins[id] : 0; }
        if (mins) delete mins[id];
      });
      inc.forEach(function (id) { rot.push(id); if (mins && mins[id] == null) mins[id] = 0; });
      tm.rotation = rot.filter(function (id) { return state.players[id] && state.players[id].team === t; });
      if (isArr(tm.inactive)) tm.inactive = tm.inactive.filter(function (id) { return !outIds[id]; });
      if (state.season && state.season.lineups && state.season.lineups[t]) {
        state.season.lineups[t] = { starters: tm.rotation.slice(0, 5), minutes: mins };
      }
    });
  }

  function execute(state, trade, opts) {
    opts = opts || {};
    if (!trade || !isArr(trade.teams) || trade.teams.length < 2) return { ok: false, reason: "Not a trade." };
    // ownership must still hold (offers can go stale)
    for (var i = 0; i < trade.teams.length; i++) {
      var a = trade.teams[i], s = sideOf(trade, a);
      if (!state.teams[a]) return { ok: false, reason: "Unknown team " + a + "." };
      for (var j = 0; j < s.players.length; j++) {
        var p = state.players[s.players[j]];
        if (!p || p.team !== a) return { ok: false, reason: (p ? p.name : s.players[j]) + " is no longer on " + a + "." };
      }
      for (var k = 0; k < s.picks.length; k++) if (!findPick(state, a, s.picks[k])) return { ok: false, reason: a + " no longer owns that pick." };
    }
    // never let the user's team give players or picks away for nothing (salary dumps need opts.allowDump)
    if (state.userTeam && trade.teams.indexOf(state.userTeam) >= 0 && !opts.allowDump) {
      var us = sideOf(trade, state.userTeam), back = 0;
      trade.teams.forEach(function (a) { if (a !== state.userTeam) { var o = sideOf(trade, a); back += o.players.length + o.picks.length; } });
      if ((us.players.length || us.picks.length) && !back) return { ok: false, reason: "You would get nothing back in this trade." };
    }
    var text = describe(state, trade), ids = [], moves = [];
    trade.teams.forEach(function (a) {
      var s = sideOf(trade, a);
      s.players.forEach(function (id) { moves.push({ kind: "p", id: id, from: a, to: receiver(trade, a, id) }); });
      s.picks.forEach(function (pk) { var r = findPick(state, a, pk); moves.push({ kind: "k", pick: r, from: a, to: receiver(trade, a, pickId(r)) }); });
    });
    moves.forEach(function (mv) {
      if (mv.kind === "p") {
        var p = state.players[mv.id];
        p.team = mv.to; p.yearsWithTeam = 0; p.gleague = false;
        p.lastTrade = { year: state.year, day: state.day || 0, phase: state.phase };
        ids.push(mv.id);
      } else {
        var from = state.teams[mv.from], to = state.teams[mv.to];
        moveLiveSlot(state, mv.pick, mv.from, mv.to);
        var idx = from.picks.indexOf(mv.pick);
        if (idx >= 0) from.picks.splice(idx, 1);
        (to.picks = to.picks || []).push(mv.pick);
      }
    });
    fixRotations(state, trade.teams, moves);
    var day = state.day || 0;
    state.transactions = state.transactions || [];
    state.transactions.push({ year: state.year, day: day, type: "trade", text: text, ids: ids, teams: trade.teams.slice() });
    // headline names the best player moved
    var star = ids.map(function (id) { return state.players[id]; }).sort(function (x, y) { return y.ovr - x.ovr; })[0];
    var headline = star ? star.name + " traded to the " + teamName(state, star.team)
      : shortName(state, trade.teams[0]) + " and " + shortName(state, trade.teams[1]) + " swap picks";
    state.news = state.news || [];
    state.news.unshift({ year: state.year, day: day, headline: headline, body: text, ids: ids });
    if (state.news.length > 300) state.news.length = 300;
    return { ok: true, text: text, headline: headline };
  }

  // ---------------------------------------------------------------------------
  // Ask for more: the AI team adds one pick or player to its own offer, if it still says yes.
  // Returns { trade, added: { kind, id|pick }, text } or null ("that is our best offer").
  // ---------------------------------------------------------------------------
  function askForMore(state, trade, fromAbbr) {
    var user = state.userTeam;
    if (!trade || !isArr(trade.teams) || trade.teams.length !== 2 || trade.teams.indexOf(user) < 0) return null;
    var T = fromAbbr || (trade.teams[0] === user ? trade.teams[1] : trade.teams[0]);
    if (!state.teams[T] || !windowOpen(state)) return null;
    ensureDirections(state);
    var ctx = makeCtx(state), base = cloneTrade(trade);
    if (!validate(state, base, ctx).ok) return null;
    var used = {};
    base.teams.forEach(function (a) { sideOf(base, a).players.forEach(function (id) { used[id] = 1; }); });
    var usedK = {};
    sideOf(base, T).picks.forEach(function (k) { usedK[pickId(parsePickRef(k))] = 1; });
    // the team's core never goes in as an add-on
    var core = {};
    ctx.rosters[T].slice().sort(function (a, b) { return parts(ctx, b, T).talent - parts(ctx, a, T).talent; })
      .forEach(function (id, rk) { if (rk < 4) core[id] = 1; });
    var cands = [];
    (state.teams[T].picks || []).forEach(function (k) {
      if (k.year < ctx.draftYear || usedK[pickId(k)] || pickUsed(state, k, T)) return;
      cands.push({ kind: "k", pick: k, vT: pickVal(ctx, k, T), vU: pickVal(ctx, k, user) });
    });
    ctx.rosters[T].forEach(function (id) {
      var p = state.players[id];
      if (used[id] || core[id] || !countsOnRoster(state, p)) return;
      cands.push({ kind: "p", id: id, vT: parts(ctx, id, T).total, vU: parts(ctx, id, user).total });
    });
    // cheapest for them first, so the search finds something they can live with
    cands.sort(function (a, b) { return a.vT - b.vT; });
    var best = null;
    for (var i = 0; i < cands.length && i < 40; i++) {
      var c = cands[i];
      if (c.vU <= 0.05) continue;
      var t = cloneTrade(base);
      if (c.kind === "k") t.give[T].picks.push({ year: c.pick.year, round: c.pick.round, original: c.pick.original });
      else t.give[T].players.push(c.id);
      var ev = evaluate(state, t, { ctx: ctx });
      if (!ev.accepts) continue;
      if (!best || c.vU > best.c.vU) best = { c: c, trade: t };
    }
    if (!best) return null;
    var added = best.c.kind === "k" ? pickLabel(state, best.c.pick, T) : state.players[best.c.id].name;
    return { trade: best.trade, added: best.c.kind === "k" ? { kind: "pick", pick: best.c.pick } : { kind: "player", id: best.c.id },
      addedText: added, text: describe(state, best.trade),
      message: "The " + shortName(state, T) + " agree to add " + added + "." };
  }

  // ---------------------------------------------------------------------------
  // Draft night AI to AI pick trades: a team that loves a prospect moves up to the pick on the
  // clock, sending its later first and a sweetener. Called by js/draft.js before each AI pick.
  // ---------------------------------------------------------------------------
  var MAX_DRAFT_TRADES = 3;
  function draftNightTrade(state, rng, opts) {
    opts = opts || {};
    rng = rng || Math.random;
    var d = liveDraft(state);
    if (!d || state.phase !== "draft") return null;
    var slot = d.order[d.index];
    if (!slot || slot.player || slot.round !== 1 || slot.team === state.userTeam) return null;
    d.aiTrades = d.aiTrades || 0;
    if (d.aiTrades >= MAX_DRAFT_TRADES) return null;
    if (!opts.force && rng() >= (opts.rate != null ? opts.rate : 0.07)) return null;
    ensureDirections(state);
    var ctx = makeCtx(state), S = slot.team;
    var upEntry = entryForSlot(state, slot);
    if (!upEntry) return null;
    // buyers: AI teams with a later first-round pick in this draft
    var later = d.order.filter(function (s) {
      return !s.player && s.round === 1 && s.overall > slot.overall && s.overall <= slot.overall + 14 &&
        s.team !== S && s.team !== state.userTeam;
    });
    var seen = {}, buyers = [];
    later.forEach(function (s) { if (!seen[s.team]) { seen[s.team] = 1; buyers.push(s); } });
    for (var i = buyers.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), x = buyers[i]; buyers[i] = buyers[j]; buyers[j] = x; }
    var rule = { base: 0.1, pct: 0.02 };
    for (var b = 0; b < buyers.length && b < 6; b++) {
      var bs = buyers[b], B = bs.team, downEntry = entryForSlot(state, bs);
      if (!downEntry) continue;
      var love = 0.15 + rng() * 0.35;   // how much the buyer wants the player on the board
      var vUp = pickVal(ctx, upEntry, B) * (1 + love);
      // sweeteners: nothing, then the buyer's second-rounders and future picks, cheapest first
      var extras = [null].concat((state.teams[B].picks || []).filter(function (k) {
        return k !== downEntry && k.year >= d.year && !pickUsed(state, k, B) && (k.year > d.year || k.round === 2);
      }).sort(function (a, c) { return pickVal(ctx, a, B) - pickVal(ctx, c, B); }));
      for (var e = 0; e < extras.length && e < 8; e++) {
        var t = { teams: [B, S], give: {} };
        t.give[B] = { players: [], picks: [{ year: downEntry.year, round: downEntry.round, original: downEntry.original }] };
        if (extras[e]) t.give[B].picks.push({ year: extras[e].year, round: extras[e].round, original: extras[e].original });
        t.give[S] = { players: [], picks: [{ year: upEntry.year, round: upEntry.round, original: upEntry.original }] };
        var eS = gain(ctx, S, t, rule);
        if (eS.margin < 0) continue;
        var cost = pickVal(ctx, downEntry, B) + (extras[e] ? pickVal(ctx, extras[e], B) : 0);
        if (vUp - cost < 0) break;   // more sweetener only costs more
        if (!validate(state, t, ctx).ok) continue;
        var upNo = slot.overall, downNo = bs.overall;
        var r = execute(state, t);
        if (!r.ok) return null;
        d.aiTrades++;
        var head = "The " + teamName(state, B) + " trade up to No. " + upNo;
        var body = "Draft night deal: the " + shortName(state, B) + " move up from No. " + downNo + " to No. " + upNo +
          ", sending " + listText(t.give[B].picks.map(function (k) { return k.year === d.year && k.round === downEntry.round && k.original === downEntry.original ? "No. " + downNo : pickLabel(state, findPick(state, S, k) || k, B); })) +
          " to the " + shortName(state, S) + ".";
        if (state.news && state.news[0] && state.news[0].body === r.text) { state.news[0].headline = head; state.news[0].body = body; state.news[0].draftTrade = true; }
        return { trade: t, text: r.text, headline: head, body: body };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Why a search came back empty, in plain words (never a blank list in the UI).
  //   mode "shop":   explain(state, { mode: "shop", user, ids })          (the trading block)
  //   mode "finder": explain(state, { mode: "finder", user, partner, ids, picks })  (What would it take)
  // ---------------------------------------------------------------------------
  function fmtMoney(x) { return x > 0 && x < 1e6 ? "$" + Math.round(x / 1e3) + "K" : "$" + (x / 1e6).toFixed(1) + "M"; }
  function explain(state, o) {
    o = o || {};
    var user = o.user || state.userTeam;
    if (!windowOpen(state)) {
      if (state.phase === "playoffs" || (state.season && state.season.phase === "playoffs")) return "Trades are closed until after the playoffs.";
      return "The trade deadline has passed. Trades are closed until after the playoffs.";
    }
    ensureDirections(state);
    var ctx = makeCtx(state), rules = ctx.rules;
    function pkName(k, holder) { return "the " + pickLabel(state, k, holder) + " pick"; }
    if (o.mode === "finder") {
      var T = o.partner, ids = (o.ids || []).filter(function (id) { return state.players[id]; });
      var picks = (o.picks || []).map(function (k) { return findPick(state, T, k); }).filter(Boolean);
      var what = ids.length ? state.players[ids[0]].name : picks.length ? pkName(picks[0], T) : "that";
      var tn = "The " + shortName(state, T);
      if (ids.length) {
        var p = state.players[ids[0]], sal = salaryOf(p, ctx.year), t = parts(ctx, p.id, T).talent;
        var best = 0; ctx.rosters[T].forEach(function (id) { best = Math.max(best, parts(ctx, id, T).talent); });
        if (t >= 25 && t >= best - 0.01) return tn + " will not move " + p.name + ", their franchise player, for anything on your roster that fits the rules.";
        var after = ctx.pay[user] + sal;
        if (sal > 0 && after > rules.cap) {
          var needOut = Math.max(0, (sal - 100000) / 1.25);
          var C = cba();
          if (C && typeof C.maxIncoming === "function") {
            // smallest outgoing salary that lets the user take him back
            var lo = 0, hi = sal * 1.5 + 1e6;
            for (var i = 0; i < 30; i++) { var mid = (lo + hi) / 2, ok = false; try { ok = C.maxIncoming(ctx.year, mid, { overTax: after - mid > rules.tax }) >= sal; } catch (e) { ok = mid >= needOut; } if (ok) hi = mid; else lo = mid; }
            needOut = hi;
          }
          return tn + " would not trade " + p.name + " for anything you have that fits. You are over the cap, so to take back his " + fmtMoney(sal) +
            " salary you must send out at least " + fmtMoney(needOut) + " in salary, and they want real value for him too. Try a bigger package in the trade screen.";
        }
        return tn + " would not trade " + p.name + " for anything you have that fits the salary and roster rules. Try adding players or picks in the trade screen.";
      }
      return tn + " would not trade " + what + " for anything you have that fits the rules right now.";
    }
    // shop: the user's block
    var list = (o.ids || []).map(function (id) {
      var p = state.players[id];
      if (p) return { kind: "p", id: id, name: p.name, p: p };
      var k = findPick(state, user, id);
      return k ? { kind: "k", id: id, k: k, name: pkName(k, user) } : null;
    }).filter(Boolean);
    if (!list.length) return "Put players or picks on the block first.";
    var others = Object.keys(state.teams).filter(function (a) { return a !== user; });
    var msgs = list.map(function (e) {
      var wanted = others.filter(function (T) { return (e.kind === "p" ? parts(ctx, e.id, T).total : pickVal(ctx, e.k, T)) > 0.3; }).length;
      if (e.kind === "k") {
        var slot = slotForEntry(state, e.k, user);
        var nm = slot ? "the #" + slot.overall + " pick" : e.name;
        if (e.k.round === 2) return "No team wants to trade for " + nm + " right now. Second-round picks rarely bring back players; try adding it to a bigger deal with a player.";
        if (!wanted) return "No team wants to give anything for " + nm + " right now. Try adding it to a bigger deal with a player.";
        return "Teams like " + nm + ", but none has a deal that fits the rules. Add a player to the block or build the deal in the trade screen.";
      }
      var p = e.p, sal = salaryOf(p, ctx.year), inj = injuryGames(state, p);
      if (!wanted) {
        if (inj >= 30) return "No team wants " + p.name + " while he is hurt (out about " + inj + " games).";
        if (sal > marketSalary(p.ovr, ctx.capRatio) * 1.4 && sal > 6e6) return "No team wants " + p.name + "'s " + fmtMoney(sal) + " contract at his level of play. Attach a pick or a young player to move him.";
        if ((p.age || 0) >= 33) return "No team sees enough value in " + p.name + " at age " + p.age + " to give something back.";
        return "No team sees enough value in " + p.name + " to give something back right now.";
      }
      if (sal >= 6e6) return "No team can take " + p.name + "'s " + fmtMoney(sal) + " salary under the cap rules and still send back value. Teams over the cap must match salaries: try the trade screen with a player of theirs.";
      return "Teams are interested in " + p.name + ", but no offer fits the salary and roster rules right now. Try again later or build the deal in the trade screen.";
    });
    return msgs.join(" ");
  }

  var API = {
    value: value, pickValue: pickValue, evaluate: evaluate, finder: finder,
    aiOffers: aiOffers, aiTrades: aiTrades, execute: execute,
    // extras
    validate: function (state, trade) { return validate(state, trade); },
    expired: function (state, p) { return expired(state, p); },
    describe: describe, updateDirections: updateDirections, windowOpen: windowOpen, pickId: pickId,
    shop: shop, pickText: pickText, protectionText: protectionText, stars: stars, pickStars: pickStars, starsOf: starsOf,
    // draft night and trade screen helpers
    pickLabel: pickLabel, slotForEntry: slotForEntry, entryForSlot: entryForSlot, pickUsed: pickUsed,
    deadline: deadline, deadlineMD: deadlineMD, explain: explain, fairness: fairness, KIND_LABEL: KIND_LABEL, askForMore: askForMore, draftNightTrade: draftNightTrade, liveDraft: liveDraft
  };
  W.TRADE = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
