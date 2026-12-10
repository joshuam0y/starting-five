// The Vault, a stand-in for the server: the same function names and answers as supabase/vault.sql, kept in this browser
// (localStorage). Used only when the address has ?vaultmock=1, so the owner can try the mode before pasting the SQL.
// Rules come from js/vault-rules.js; the order of steps follows the SQL so the two agree.
(function () {
  'use strict';
  const R = window.VAULT_RULES, KEY = 'a13-vault-mock';
  const rnd = Math.random;
  let CAT = null, BYTIER = null, NEWT = null, OLDT = null;
  function cat() {
    if (CAT) return;
    const V = window.VAULT_CARDS, f = V.fields;
    CAT = {}; BYTIER = R.TIERS.map(() => []); NEWT = R.TIERS.map(() => []); OLDT = R.TIERS.map(() => []);
    V.rows.forEach(r => {
      const o = {}; f.forEach((k, i) => { o[k] = r[i]; });
      o.r_off = o.off; o.r_def = o.def; o.r_reb = o.reb; o.r_pm = o.pm;
      CAT[o.id] = o;
      if (!o.starter && !o.reward_of) { BYTIER[o.tier].push(o.id); (o.season >= R.RECENT_FROM ? NEWT : OLDT)[o.tier].push(o.id); }
    });
  }
  const fail = m => { throw new Error(m); };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* private mode */ } };
  const day = () => R.dayNum();
  const week = () => { const d = day(), dow = (new Date(d * 86400000).getUTCDay() + 6) % 7; return d - dow; };   // Monday's day number
  const pickOne = a => a[Math.floor(rnd() * a.length)];
  const clone = x => JSON.parse(JSON.stringify(x));

  function catSnap(id, level, pro, stars, games) {
    const c = CAT[id];
    const o = { card_id: c.id, base: c.id.split('@')[0], name: c.name, season: c.season, team: c.team, pos: c.pos, tier: c.tier, kind: c.kind, num: c.num, c1: c.c1, c2: c.c2, ovr: c.ovr, level, pro_pct: pro, stars, games: games || 0, prestige: R.prestige(c.tier, games || 0) };
    R.STATS.forEach(s => { o[s] = R.power(c['r_' + s], c.tier, level, pro, stars, o.prestige); });
    return o;
  }
  const snap = (d, o) => Object.assign(catSnap(o.card_id, o.level, o.pro_pct, o.stars, o.games), { uid: o.id, xp: o.xp, pro: o.pro });
  const owned = (d, id) => d.cards.find(c => c.id === id);
  const withChem = cards => cards.map(c => Object.assign({}, c, { chem: R.chemPct(c, cards) }));
  const avg = cards => cards.length ? Math.floor(cards.reduce((t, c) => t + R.strength(c), 0) / cards.length) : 0;
  const lineupCards = d => withChem((d.lineup || []).map(id => owned(d, id)).filter(Boolean).map(o => snap(d, o)));
  const room = d => R.CARD_LIMIT - d.cards.length;
  const give = (d, cardId, level) => { const o = { id: d.next++, card_id: cardId, level: level || 1, xp: 0, pro: false, pro_pct: 0, stars: 0 }; d.cards.push(o); return o; };
  const randCard = t => {
    t = Math.max(0, Math.min(9, t));
    const recent = rnd() * 100 < R.RECENT_SHARE[t], pool = (recent ? NEWT : OLDT)[t];
    return pickOne(pool.length ? pool : BYTIER[t]);
  };
  function bump(d, k, n) {
    const dd = d.daily[day()] = d.daily[day()] || { counts: {}, claimed: [] }; dd.counts[k] = (dd.counts[k] || 0) + n;
    d.weekly = d.weekly || {}; const wk = d.weekly[R.weekNum(day())] = d.weekly[R.weekNum(day())] || { counts: {}, claimed: [] }; wk.counts[k] = (wk.counts[k] || 0) + n;
    d.life = d.life || { counts: {}, claimed: [] }; d.life.counts[k] = (d.life.counts[k] || 0) + n;
  }
  function lifeVal(d, k) {
    if (k === 'cards') return d.cards.length;
    if (k === 'rank') return d.board ? Math.floor(d.board.step / 3) : 0;
    if (k === 'pros') return d.cards.filter(c => c.pro).length;
    if (k === 'sets') return d.claims.length;
    return ((d.life || { counts: {} }).counts[k]) || 0;
  }
  function timedView(d) {
    let t = d.timed;
    if (t && t.picked && Date.now() > t.expires) t = d.timed = null;
    if (!t) { const pool = R.TIMED.slice(), offers = []; while (offers.length < 3) offers.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0].id); t = d.timed = { offers, picked: null, base: null, expires: null }; }
    let prog = 0;
    if (t.picked) { const q = R.TIMED.find(x => x.id === t.picked); prog = Math.max(0, lifeVal(d, q.key) - ((t.base || {})[q.key] || 0)); }
    return { offers: t.offers.slice(), picked: t.picked, prog, left: t.picked ? Math.max(0, Math.floor((t.expires - Date.now()) / 1000)) : null };
  }
  function rollBase(d, base, n, cap) {
    if (room(d) < n) fail('Make room for ' + n + ' cards first (250 max).');
    const out = [];
    for (let i = 0; i < n; i++) { const r = Math.floor(rnd() * 100); let t = r < 8 ? base + 1 : r < 54 ? base : r < 86 ? base - 1 : base - 2; t = Math.max(0, Math.min(t, cap, 9)); out.push(snap(d, give(d, randCard(t), 1))); }
    return out;
  }

  function syncEnergy(w) {
    const now = Date.now();
    if (w.energy >= R.ENERGY_MAX) { w.energy_at = now; return; }
    const n = Math.floor((now - w.energy_at) / 1000 / R.ENERGY_SEC);
    if (n > 0) { w.energy = Math.min(R.ENERGY_MAX, w.energy + n); w.energy_at = w.energy >= R.ENERGY_MAX ? now : w.energy_at + n * R.ENERGY_SEC * 1000; }
  }
  function need() {
    cat(); const d = load(); if (!d) fail('Pick your team first.'); syncEnergy(d.wallet);
    if (d.board && d.board.tiles.length === 25 && !d.board.tiles.some(t => t.k === 'boost')) { newBoard(d, d.board.step); save(d); }   // an old board without coin piles
    syncRank(d);
    return d;
  }

  // the board follows your five: a better five gets a new board at its rank right away
  function syncRank(d) { const r = R.rankStep(avg(lineupCards(d))); if (!d.board || r > d.board.step) { newBoard(d, r); save(d); } }
  function newBoard(d, step) {
    const bt = Math.floor(step / 3), lad = R.ladderTier(avg(lineupCards(d))), tiles = [];
    const tc = R.topCard(step); tiles.push({ k: 'top', card: catSnap(randCard(tc[0]), tc[1], 0, 0) });
    for (let k = 0; k < R.BOARD_CARDS; k++) tiles.push({ k: 'card', card: catSnap(randCard(R.boardTier(k, lad, bt, rnd)), 1, 0, 0) });
    for (let k = 0; k < 2; k++) tiles.push({ k: 'coins', coins: R.boardCoins(bt) });
    tiles.push({ k: 'boost', boost: pickOne(R.BOOST_KEYS) });
    for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
    tiles.forEach(t => { t.open = false; });
    if (/[?&]vaultdemo=1\b/.test(location.search)) {
      const rareId = CAT['antetgi01@2025'] ? 'antetgi01@2025' : ((BYTIER[5] && BYTIER[5][0]) || (BYTIER[3] && BYTIER[3][0]));
      if (rareId) tiles[0] = { k: 'card', card: catSnap(rareId, 1, 0, 0), open: false };
    }
    d.board = { step, tiles };
  }
  const boardView = d => ({ step: d.board.step, tiles: d.board.tiles.map((t, i) => (t.open ? Object.assign({ i }, t) : { i, open: false })) });

  function botFive(t, myAvg) {
    const seen = {}, ids = [];
    const pool = BYTIER[t].map(id => [id, (CAT[id].season >= R.RECENT_FROM ? 0 : 100) - R.RECENT_SHARE[t] + rnd() * 100]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    for (const id of pool) { const b = id.split('@')[0]; if (!seen[b]) { seen[b] = 1; ids.push(id); } if (ids.length === 5) break; }
    let best = 1, gap = null;
    for (let l = 1; l <= R.maxLevel(t); l++) {
      const g = avg(ids.map(id => catSnap(id, l, 0, 0))), x = Math.abs(g - Math.floor(myAvg * R.BOT_FACTOR / 100));
      if (gap === null || x < gap) { gap = x; best = l; }
    }
    return withChem(ids.map((id, i) => Object.assign(catSnap(id, best, 0, 0), { uid: i })));
  }
  function matchView(m) {
    return clone({
      id: m.id, kind: m.kind, opp_name: m.opp_name, opp_rating: m.opp_rating, tier: m.tier, mine: m.my_cards, opp: m.opp_cards,
      my_used: m.my_used, opp_used: m.opp_used,
      quarters: m.quarters.filter((q, i) => m.status !== 'live' || i <= m.q),
      ot: (m.status === 'live' && m.q === 4) || m.log.length === 5 ? m.ot_q : null,
      q: m.q, log: m.log, my_wins: m.my_wins, opp_wins: m.opp_wins, status: m.status, reward: m.reward || null,
      q_left: Math.max(0, Math.min(R.PICK_SECS, Math.ceil(R.PICK_SECS + R.REPLAY_SECS - (Date.now() - (m.q_at || Date.now())) / 1000)))
    });
  }
  function finish(d, m, won, forfeit) {
    const rw = R.reward(m.kind, won, m.tier);
    let coins = rw.coins, picks = rw.picks, delta = null;
    if (forfeit) { coins = 0; picks = 0; }
    d.wallet.coins += coins; d.wallet.picks += picks;
    if (!forfeit) (m.my_cards || []).forEach(c => { const o = owned(d, c.uid); if (o) o.games = (o.games || 0) + 1; });
    if (m.kind === 'chal' && won && !forfeit) { d.chal = d.chal || {}; const k = m.chal_tier + ':' + m.chal_idx; d.chal[k] = d.chal[k] || { wins: 0, claimed: false }; d.chal[k].wins++; }
    if (m.kind === 'ranked') bump(d, 'ranked', 1);
    bump(d, 'games', 1);
    if (won) bump(d, 'wins', 1);
    if (won && m.my_wins === 4) bump(d, 'sweeps', 1);
    m.status = won ? 'won' : 'lost';
    m.reward = { coins, picks, rating: delta, forfeit: !!forfeit };
  }
  const prizeOf = (rank) => R.weeklyPrize(rank);
  const fakeWeek = d => {
    const me = d.weeks[week()] || { points: 0, wins: 0, games: 0 };
    const rows = ['HoopsBot', 'BucketGetter', 'SixthMan', 'ClutchCity', 'GlassEater'].map((n, i) => ({ name: n, points: 18 - i * 4, wins: 6 - i, games: 8, rating: 1120 - i * 30, me: false }));
    rows.push({ name: 'You', points: me.points, wins: me.wins, games: me.games, rating: d.ladder.rating, me: true });
    rows.sort((a, b) => b.points - a.points || b.wins - a.wins);
    return rows.map((r, i) => Object.assign({ rank: i + 1 }, r));
  };

  const API = {
    vault_state() {
      cat();
      const d = load();
      if (!d) return { allowed: true, needs_team: true };
      syncEnergy(d.wallet); syncRank(d);
      const w = d.wallet, dn = day(), dd = d.daily[dn] || { counts: {}, claimed: [] };
      const live = d.matches.filter(m => m.status === 'live').pop();
      const lastWk = d.weeks[week() - 7];
      let prize = null;
      if (lastWk && !lastWk.claimed) prize = { rank: 1, coins: prizeOf(1) };
      timedView(d); save(d);
      return clone({
        allowed: true, day: dn, tester: true,
        wallet: { coins: w.coins, energy: w.energy, next_in: w.energy >= R.ENERGY_MAX ? 0 : Math.max(0, R.ENERGY_SEC - Math.floor((Date.now() - w.energy_at) / 1000)),
          boosts: w.boosts, picks: w.picks, streak: w.streak, login_ready: w.last_login !== dn, fav_team: w.fav_team, chase: w.chase || null, ads_left: w.ads_day === dn ? Math.max(0, R.AD_PER_DAY - w.ads_used) : R.AD_PER_DAY },
        cards: d.cards.map(o => snap(d, o)), lineup: d.lineup, board: boardView(d),
        missions: R.missionsFor(dn).map(m => Object.assign({}, m, { prog: dd.counts[m.key] || 0, claimed: dd.claimed.indexOf(m.id) >= 0 })),
        ladder: { rating: d.ladder.rating, games: d.ladder.games, wins: d.ladder.wins, losses: d.ladder.losses, week_points: (d.weeks[week()] || {}).points || 0 },
        weekly: (() => { const wn = R.weekNum(day()), wk = (d.weekly || {})[wn] || { counts: {}, claimed: [] };
          return { week: wn, quests: R.weeklyFor(wn).map(q => Object.assign({}, q, { prog: wk.counts[q.key] || 0, claimed: wk.claimed.indexOf(q.id) >= 0 })), pack: wk.claimed.indexOf('pack') >= 0 }; })(),
        life: R.LIFE.map(q => Object.assign({}, q, { val: lifeVal(d, q.key), claimed: ((d.life || {}).claimed || []).indexOf(q.id) >= 0 })),
        timed: timedView(d),
        chal: Object.keys(d.chal || {}).map(k => { const [tier, idx] = k.split(':').map(Number); return { tier, idx, wins: d.chal[k].wins, claimed: !!d.chal[k].claimed }; }),
        sets_claimed: d.claims, limit: R.CARD_LIMIT, prize,
        match: live ? matchView(live) : null
      });
    },
    vault_start({ p_team }) {
      cat();
      if (load()) fail('You already have your starter five.');
      const ids = (window.VAULT_CARDS.starters || {})[String(p_team || '').toUpperCase()];
      if (!ids || ids.length !== 5) fail('Pick a team.');
      const d = { next: 1, cards: [], lineup: [], matches: [], daily: {}, weeks: {}, claims: [], ladder: { rating: R.RATING_START, games: 0, wins: 0, losses: 0 },
        wallet: { coins: R.START_COINS, energy: R.ENERGY_MAX, energy_at: Date.now(), boosts: Object.assign({}, R.START_BOOSTS), picks: 0, streak: 0, last_login: null, ads_day: null, ads_used: 0, fav_team: String(p_team).toUpperCase() } };
      ids.forEach(id => { d.lineup.push(give(d, id, 1).id); });
      const cur = BYTIER[0].filter(id => CAT[id].season === 2027), bench = [];
      while (bench.length < 3 && cur.length) { const id = pickOne(cur), b = id.split('@')[0]; if (!bench.some(x => x.split('@')[0] === b) && ids.every(x => x.split('@')[0] !== b)) bench.push(id); }
      bench.forEach(id => give(d, id, 1));
      newBoard(d, R.rankStep(avg(lineupCards(d))));
      save(d);
      return { ok: true };
    },
    vault_buy_boost({ p_boost }) {
      const d = need(); if (R.BOOST_KEYS.indexOf(p_boost) < 0) fail('No such boost.');
      if (d.wallet.coins < R.BOOST_PRICE) fail('Not enough coins.');
      d.wallet.coins -= R.BOOST_PRICE; d.wallet.boosts[p_boost] = (d.wallet.boosts[p_boost] || 0) + 1; save(d);
      return { boost: p_boost };
    },
    vault_set_lineup({ p_cards }) {
      const d = need(), ids = (p_cards || []).map(Number);
      if (ids.length !== 5 || new Set(ids).size !== 5) fail('Pick five cards.');
      if (ids.some(id => !owned(d, id))) fail('Those are not your cards.');
      if (new Set(ids.map(id => owned(d, id).card_id.split('@')[0])).size !== 5) fail('Five different players.');
      d.lineup = ids; save(d);
      return { ok: true };
    },
    vault_buy_cards({ p_bundle }) {
      const d = need(), bu = R.BUNDLES[p_bundle];
      if (!bu) fail('No such pack.');
      const bt = Math.floor(d.board.step / 3), lad = R.ladderTier(avg(lineupCards(d))), base = R.storeBase(lad, bt), price = R.bundlePrice(base, p_bundle), odds = R.storeOddsFor(lad, bt);
      if (room(d) < bu.n) fail('Not enough room: ' + room(d) + ' of ' + R.CARD_LIMIT + ' free. Sell or feed cards.');
      if (d.wallet.coins < price) fail('Not enough coins.');
      d.wallet.coins -= price;
      const cards = [];
      for (let i = 0; i < bu.n; i++) cards.push(snap(d, give(d, randCard(R.rollOdds(odds, Math.floor(rnd() * 100))), 1)));
      bump(d, 'packs', 1); save(d);
      return { cards };
    },
    vault_start_match({ p_kind, p_tier, p_idx }) {
      const d = need();
      if (p_kind !== 'ranked' && p_kind !== 'chal') fail('No such game.');
      const live = d.matches.filter(m => m.status === 'live').pop();
      if (live) return matchView(live);
      if (d.wallet.energy < R.GAME_COST) fail('No energy left.');
      const mine = lineupCards(d);
      if (mine.length !== 5) fail('Set a lineup of five first.');
      const a = avg(mine), t = R.ladderTier(a);
      d.mid = (d.mid || 0) + 1;
      const m = { id: d.mid, kind: p_kind, tier: t, my_cards: mine, opp_cards: null, quarters: R.genQuarters(rnd), ot_q: R.genOt(rnd),
        q: 0, q_at: Date.now(), log: [], my_used: [], opp_used: [], my_wins: 0, opp_wins: 0, status: 'live', opp_rating: null };
      if (p_kind === 'chal') {
        if (p_tier == null || p_idx == null || p_tier < 0 || p_tier > Math.floor(d.board.step / 3) || p_idx < 0 || p_idx > 4) fail('That challenge is locked.');
        m.opp_cards = botFive(p_tier, Math.floor(a * 100 / R.BOT_FACTOR)); m.opp_name = R.CHAL_RULES[p_idx]; m.chal_tier = p_tier; m.chal_idx = p_idx;
      } else { m.opp_cards = botFive(t, Math.floor(a * (lifeVal(d, 'games') === 0 ? 55 : 100) / R.BOT_FACTOR)); m.opp_name = pickOne(R.BOT_NAMES); }
      if (d.wallet.energy >= R.ENERGY_MAX) d.wallet.energy_at = Date.now();
      d.wallet.energy -= R.GAME_COST;
      d.matches.push(m); if (d.matches.length > 30) d.matches = d.matches.slice(-30);
      save(d);
      return matchView(m);
    },
    vault_claim_wq({ p_id }) {
      const d = need(), wn = R.weekNum(day()), q = R.weeklyFor(wn).find(x => x.id === p_id);
      if (!q) fail('Not one of this week\'s quests.');
      d.weekly = d.weekly || {}; const wk = d.weekly[wn] = d.weekly[wn] || { counts: {}, claimed: [] };
      if ((wk.counts[q.key] || 0) < q.goal) fail('Not done yet.');
      if (wk.claimed.indexOf(p_id) >= 0) fail('Already claimed.');
      wk.claimed.push(p_id); d.wallet.coins += q.coins; save(d); return { coins: q.coins };
    },
    vault_claim_wpack() {
      const d = need(), wn = R.weekNum(day()), wk = (d.weekly || {})[wn];
      if (!wk) fail('Finish the three quests first.');
      if (wk.claimed.indexOf('pack') >= 0) fail('Already claimed.');
      if (R.weeklyFor(wn).some(q => wk.claimed.indexOf(q.id) < 0)) fail('Claim all three quests first.');
      const bt = Math.floor(d.board.step / 3), base = R.storeBase(R.ladderTier(avg(lineupCards(d))), bt);
      const cards = rollBase(d, base, 5, bt); wk.claimed.push('pack'); save(d); return { cards, pack: R.TIERS[base] };
    },
    vault_claim_life({ p_id }) {
      const d = need(), q = R.LIFE.find(x => x.id === p_id); if (!q) fail('No such milestone.');
      d.life = d.life || { counts: {}, claimed: [] };
      if (d.life.claimed.indexOf(p_id) >= 0) fail('Already claimed.');
      if (lifeVal(d, q.key) < q.goal) fail('Not done yet.');
      d.life.claimed.push(p_id); d.wallet.coins += q.coins; save(d); return { coins: q.coins };
    },
    vault_timed_pick({ p_id }) {
      const d = need(); timedView(d);
      if (d.timed.picked) fail('You already picked one.');
      if (d.timed.offers.indexOf(p_id) < 0) fail('Not one of the three.');
      d.timed.picked = p_id; d.timed.expires = Date.now() + R.TIMED_HOURS * 3600000; d.timed.base = Object.assign({}, (d.life || { counts: {} }).counts); save(d);
      return timedView(d);
    },
    vault_claim_timed() {
      const d = need(), v = timedView(d); if (!d.timed.picked) fail('Pick a quest first.');
      const q = R.TIMED.find(x => x.id === d.timed.picked); if (v.prog < q.goal) fail('Not done yet.');
      d.timed = null; d.wallet.coins += q.coins; save(d); return { coins: q.coins };
    },
    vault_claim_chal({ p_tier, p_idx }) {
      const d = need(), c = (d.chal || {})[p_tier + ':' + p_idx];
      if (!c || c.wins < R.CHAL_WINS) fail('Win 3 first.');
      if (c.claimed) fail('Already claimed.');
      const cards = rollBase(d, Math.min(9, p_tier + 1), 5, 9); c.claimed = true; save(d);
      return { cards, pack: R.TIERS[Math.min(9, p_tier + 1)] };
    },
    vault_profile() { return null; },
    vault_play_quarter({ p_match, p_cards, p_boost }) {
      const d = need(), m = d.matches.find(x => x.id === p_match && x.status === 'live');
      if (!m) fail('That game is over.');
      const ot = m.q >= 4, q = ot ? m.ot_q : m.quarters[m.q], late = Date.now() > (m.q_at || 0) + R.PICK_HARD * 1000;
      let ids = (p_cards || []).map(Number), bo = late ? null : p_boost || null;
      if (late) {
        const usedi = m.my_cards.map((c, i) => (m.my_used.indexOf(c.uid) >= 0 ? i : -1)).filter(i => i >= 0);
        ids = (ot ? R.botOtPick(m.my_cards, q) : R.botPick(m.my_cards, usedi, q)).map(i => m.my_cards[i].uid);
      }
      if (ids.length !== q.n || new Set(ids).size !== q.n) fail('Pick ' + q.n + ' card(s).');
      if (ids.some(id => !m.my_cards.some(c => c.uid === id))) fail('Those cards are not in this game.');
      if (!ot && ids.some(id => m.my_used.indexOf(id) >= 0)) fail('A card plays one quarter.');
      if (bo) {
        const B = R.BOOSTS[bo];
        if (!B || (ot && !B.ot) || (!ot && !B.q)) fail('That boost does not fit here.');
        if (!(d.wallet.boosts[bo] > 0)) fail('You have none of that boost.');
        d.wallet.boosts[bo]--;
      }
      const mine = ids.map(id => m.my_cards.find(c => c.uid === id));
      const oppi = ot ? R.botOtPick(m.opp_cards, q) : R.botPick(m.opp_cards, m.opp_used, q);
      const ms = R.sideQ(mine, q, bo, false), os = R.sideQ(oppi.map(i => m.opp_cards[i]), q, null, bo === 'clamp');
      const win = ms > os ? 'me' : os > ms ? 'opp' : 'tie';
      m.log.push({ q: m.q, my: ids, opp: oppi, ms, os, boost: bo, w: win, auto: late });
      m.q_at = Date.now();
      if (!ot) {
        m.my_used = m.my_used.concat(ids); m.opp_used = m.opp_used.concat(oppi);
        if (win === 'me') m.my_wins++; else if (win === 'opp') m.opp_wins++;
        m.q++;
      }
      if (ot) finish(d, m, win === 'me' || (win === 'tie' && avg(m.my_cards) >= avg(m.opp_cards)), false);
      else if (m.q === 4 && m.my_wins !== m.opp_wins) finish(d, m, m.my_wins > m.opp_wins, false);
      save(d);
      return matchView(m);
    },
    vault_forfeit({ p_match }) {
      const d = need(), m = d.matches.find(x => x.id === p_match && x.status === 'live');
      if (!m) fail('That game is over.');
      finish(d, m, false, true); save(d);
      return matchView(m);
    },
    vault_pick_board({ p_idx }) {
      const d = need();
      if (d.wallet.picks < 1) fail('No picks left. Play a game.');
      const t = d.board.tiles[p_idx];
      if (!t) fail('No such tile.');
      if (t.open) fail('Already flipped.');
      let got = null, sold = null, leveled = false, bonus = 0;
      if ((t.k === 'card' || t.k === 'top') && room(d) < 1) { sold = R.sellValue({ tier: t.card.tier, pro: false, stars: 0, level: t.card.level }); d.wallet.coins += sold; }
      else if (t.k === 'card' || t.k === 'top') got = snap(d, give(d, t.card.card_id, t.card.level));
      else if (t.k === 'coins') d.wallet.coins += t.coins;
      else if (t.k === 'energy') { d.wallet.energy = Math.max(d.wallet.energy, R.ENERGY_MAX); d.wallet.energy_at = Date.now(); }
      else if (t.k === 'boost') d.wallet.boosts[t.boost] = (d.wallet.boosts[t.boost] || 0) + 1;
      d.wallet.picks--; t.open = true;
      bump(d, 'picks', 1);
      const tile = Object.assign({ i: p_idx }, clone(t));
      if (t.k === 'top') { leveled = true; bonus = R.topCoins(d.board.step); d.wallet.coins += bonus; newBoard(d, R.rankStep(avg(lineupCards(d)))); }
      save(d);
      return { tile, card: got, sold, leveled, bonus };
    },
    vault_feed({ p_target, p_food }) {
      const d = need(), tg = owned(d, p_target), food = (p_food || []).map(Number);
      if (!tg) fail('That card is not yours.');
      if (tg.level >= R.maxLevel(CAT[tg.card_id].tier)) fail('Already max level.');
      if (!food.length || new Set(food).size !== food.length || food.indexOf(p_target) >= 0) fail('Pick cards to feed.');
      if (food.some(id => !owned(d, id))) fail('Those cards are not yours.');
      if (food.some(id => d.lineup.indexOf(id) >= 0)) fail('Take them out of the lineup first.');
      const tier = CAT[tg.card_id].tier, fee = R.feeFor(tier, food.length);
      if (d.wallet.coins < fee) fail('Not enough coins.');
      const tb = tg.card_id.split('@')[0];
      let gain = 0;
      food.forEach(id => { const f = owned(d, id); gain += R.feedXp({ tier: CAT[f.card_id].tier, level: f.level, pro: f.pro, stars: f.stars, base: f.card_id.split('@')[0] }, { base: tb }); });
      const r = R.addXp(tg.level, tg.xp, tier, gain);
      d.cards = d.cards.filter(c => food.indexOf(c.id) < 0);
      tg.level = r.level; tg.xp = r.xp; d.wallet.coins -= fee;
      bump(d, 'fed', food.length); save(d);
      return { card: snap(d, tg), fee, xp: gain };
    },
    vault_combine({ p_a, p_b }) {
      const d = need(), a = owned(d, p_a), b = owned(d, p_b);
      if (!a || !b || a === b) fail('Pick two of your cards.');
      if (a.card_id !== b.card_id) fail('Same player, same season and tier.');
      if (a.pro !== b.pro || a.stars !== b.stars) fail('Both must be the same: two cards, or two Pros with the same stars.');
      if (a.pro && a.stars >= R.MAX_STARS) fail('Already 3 stars.');
      const keep = d.lineup.indexOf(b.id) >= 0 ? b : a, gone = keep === a ? b : a;
      if (!a.pro) { keep.pro = true; keep.pro_pct = R.proPct(a.level, b.level); }
      else { keep.stars = a.stars + 1; keep.pro_pct = Math.max(a.pro_pct, b.pro_pct); }
      keep.level = Math.max(a.level, b.level); keep.xp = 0;
      d.cards = d.cards.filter(c => c !== gone); save(d);
      return { card: snap(d, keep) };
    },
    vault_quick_sell({ p_cards }) {
      const d = need(), ids = (p_cards || []).map(Number);
      if (!ids.length || ids.some(id => !owned(d, id))) fail('Those cards are not yours.');
      if (ids.some(id => d.lineup.indexOf(id) >= 0)) fail('Take them out of the lineup first.');
      let total = 0;
      ids.forEach(id => { const o = owned(d, id); total += R.sellValue({ tier: CAT[o.card_id].tier, pro: o.pro, stars: o.stars, level: o.level }); });
      d.cards = d.cards.filter(c => ids.indexOf(c.id) < 0); d.wallet.coins += total; save(d);
      return { coins: total, sold: ids.length };
    },
    vault_trade_up({ p_cards }) {
      const d = need(), ids = (p_cards || []).map(Number), os = ids.map(id => owned(d, id));
      if (!ids.length || os.some(o => !o)) fail('Those cards are not yours.');
      if (ids.some(id => d.lineup.indexOf(id) >= 0)) fail('Take them out of the lineup first.');
      const t = CAT[os[0].card_id].tier;
      if (os.some(o => CAT[o.card_id].tier !== t)) fail('Use cards of one tier.');
      if (t > 3) fail('Sapphire is the top.');
      if (ids.length !== R.TRADE_UP[t]) fail('Trade up takes ' + R.TRADE_UP[t] + ' cards.');
      d.cards = d.cards.filter(c => ids.indexOf(c.id) < 0);
      const card = snap(d, give(d, randCard(t + 1), 1)); save(d);
      return { card, gave: ids.length };
    },
    vault_set_chase({ p_set }) { const d = need(); d.wallet.chase = p_set || null; save(d); return { chase: d.wallet.chase }; },
    vault_claim_login() {
      const d = need(), w = d.wallet, dn = day();
      if (w.last_login === dn) fail('Come back tomorrow.');
      w.streak = w.last_login === dn - 1 ? w.streak + 1 : 1; w.last_login = dn;
      const c = R.loginCoins(w.streak); w.coins += c; save(d);
      return { coins: c, streak: w.streak };
    },
    vault_claim_mission({ p_id }) {
      const d = need(), dn = day(), m = R.missionsFor(dn).find(x => x.id === p_id);
      if (!m) fail('Not one of today\'s missions.');
      const dd = d.daily[dn];
      if (!dd || (dd.counts[m.key] || 0) < m.goal) fail('Not done yet.');
      if (dd.claimed.indexOf(p_id) >= 0) fail('Already claimed.');
      dd.claimed.push(p_id); d.wallet.coins += m.coins;
      if (m.boost) d.wallet.boosts[m.boost] = (d.wallet.boosts[m.boost] || 0) + 1;
      save(d);
      return { coins: m.coins, boost: m.boost || null };
    },
    vault_refill_energy({ p_how }) {
      const d = need(), w = d.wallet, dn = day();
      if (w.energy >= R.ENERGY_MAX) fail('Energy is full.');
      if (p_how === 'coins') { if (w.coins < R.REFILL_COINS) fail('Not enough coins.'); w.coins -= R.REFILL_COINS; }
      else if (p_how === 'ad') { if (w.ads_day === dn && w.ads_used >= R.AD_PER_DAY) fail('No more ads today.'); w.ads_used = w.ads_day === dn ? w.ads_used + 1 : 1; w.ads_day = dn; }
      else fail('No such refill.');
      w.energy = R.ENERGY_MAX; w.energy_at = Date.now(); save(d);
      return { energy: R.ENERGY_MAX };
    },
    vault_claim_set({ p_set }) {
      const d = need(), st = (window.VAULT_CARDS.sets || []).find(x => x.id === p_set);
      if (!st) fail('No such set.');
      if (d.claims.indexOf(p_set) >= 0) fail('Already claimed.');
      const have = {}; d.cards.forEach(c => { have[c.card_id] = true; });
      if (st.cards.some(id => !have[id])) fail('The set is not complete.');
      if (room(d) < 4) fail('Make room for 4 cards first (' + R.CARD_LIMIT + ' max).');
      d.claims.push(p_set); d.wallet.coins += st.coins;
      const card = snap(d, give(d, st.reward, 1)), pack = rollPack(d, st.pack);
      save(d);
      return { coins: st.coins, card, pack, pack_name: R.PACKS[st.pack].name };
    },
    vault_ladder_top() { return fakeWeek(need()); },
    vault_claim_weekly() {
      const d = need(), wk = d.weeks[week() - 7];
      if (!wk || wk.claimed) fail('Nothing to claim.');
      wk.claimed = true; const c = prizeOf(1); d.wallet.coins += c; save(d);
      return { rank: 1, coins: c };
    }
  };
  function rollPack(d, p) {
    const out = [];
    for (let i = 0; i < R.PACK_CARDS; i++) out.push(snap(d, give(d, randCard(R.rollOdds(R.PACKS[p].odds, Math.floor(rnd() * 100))), 1)));
    return out;
  }

  window.VAULT_MOCK = {
    rpc(name, args) {
      return new Promise((res, rej) => setTimeout(() => {
        try { if (!API[name]) fail('Unknown call ' + name); res(API[name](args || {})); } catch (e) { rej(e); }
      }, 60));
    },
    reset() { try { localStorage.removeItem(KEY); } catch (e) { /* private mode */ } },
    // test helper: lots of coins, for trying the store
    rich() { const d = load(); if (d) { d.wallet.coins += 100000; d.wallet.picks += 10; save(d); } }
  };
})();
