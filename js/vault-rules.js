// The Vault: every game rule and number in one place. The browser mock (js/vault-mock.js) and the page (js/ui-vault.js)
// read it here; supabase/vault.sql mirrors the same numbers and formulas (look for "mirrors js/vault-rules.js").
// Change a number here, change it there too. All math is whole numbers so both sides give the same result.
(function (root) {
  'use strict';
  const R = {};

  // ---------- tiers ----------
  // the switch for the public launch: the menu tile, the menu link and the intro card show only when true.
  // To launch, also set vault_can in supabase/vault.sql to "select me is not null", add a line to js/whats-new.js and bump sw.js.
  R.LAUNCHED = true;
  R.TIERS = ['BRONZE', 'SILVER', 'GOLD', 'EMERALD', 'SAPPHIRE', 'RUBY', 'AMETHYST', 'DIAMOND', 'PINK DIAMOND', 'GALAXY'];
  R.TIER_OVR = [0, 76, 80, 83, 86, 89, 92, 95, 97, 99];        // base tier: the highest whose overall floor the season reaches
  R.TIER_MULT = [100, 132, 174, 230, 303, 400, 528, 697, 920, 1214];   // percent on every power number
  R.tierOfOvr = ovr => { let t = 0; R.TIER_OVR.forEach((f, i) => { if (ovr >= f) t = i; }); return t; };
  R.stepName = step => R.TIERS[Math.floor(step / 3)] + ' ' + (step % 3 + 1);   // board level: 0 = BRONZE 1 ... 29 = GALAXY 3
  R.MAX_STEP = 29;

  // ---------- card stats ----------
  R.STATS = ['off', 'def', 'reb', 'pm'];
  R.STAT_LABEL = { off: 'OFF', def: 'DEF', reb: 'REB', pm: 'PM' };
  R.STAT_NAME = { off: 'Offense', def: 'Defense', reb: 'Rebounding', pm: 'Playmaking' };
  R.MAX_LEVEL = 19; R.MAX_STARS = 3;
  R.maxLevel = tier => 10 + tier;   // higher tiers take more levels to max out: Bronze 10 up to Galaxy 19
  R.LEVEL_PCT = 2;     // +2% per level above 1
  R.STAR_PCT = 4;      // +4% per star
  // a Pro's bonus: 10% plus the average level of the two copies (two level 10s make +20%, two level 1s +11%)
  R.proPct = (la, lb) => 4 + Math.floor((la + lb) / 2);
  // the big number: raw 0 to 99 (from the ratings, tools/build-vault-cards.js) times tier, level, Pro and stars
  R.power = (raw, tier, level, pro, stars, pres) =>
    Math.floor((5 + raw) * R.TIER_MULT[tier] * (100 + R.LEVEL_PCT * (level - 1) + pro + R.STAR_PCT * stars + R.PRESTIGE_PCT * (pres || 0)) / 10000);
  R.powers = c => { const o = {}; R.STATS.forEach(s => { o[s] = R.power(c['r_' + s], c.tier, c.level || 1, c.pro_pct || 0, c.stars || 0, c.prestige || 0); }); return o; };
  // what players see is the power itself: Bronze about 50s and 60s, Silver 90s, Gold 140s, up to Galaxy 1,000 and more
  R.disp = p => p; R.disp1 = p => String(p); R.dispD = d => String(d); R.pts = x => x;
  R.strength = p => Math.floor((p.off + p.def + p.reb + p.pm) / 4);

  // ---------- levels ----------
  R.xpNeed = (level, tier) => level * (80 + 20 * tier);            // XP from this level to the next
  R.FEED_XP = [40, 60, 90, 130, 180, 250, 340, 460, 620, 850];      // XP a fed card gives, by its tier
  // a fed card gives its tier's XP, +25% per level above 1, x3 for a Pro and +1 more per star; the same player gives double
  R.feedXp = (food, target) => Math.floor(R.FEED_XP[food.tier] * (100 + 25 * ((food.level || 1) - 1)) / 100) * (food.pro ? 3 + (food.stars || 0) : 1) * (food.base === target.base ? 2 : 1);
  R.feeFor = (targetTier, n) => n * (10 + 10 * targetTier);           // coins per fed card
  R.addXp = (level, xp, tier, add) => {
    xp += add;
    while (level < R.maxLevel(tier) && xp >= R.xpNeed(level, tier)) { xp -= R.xpNeed(level, tier); level++; }
    if (level >= R.maxLevel(tier)) xp = 0;
    return { level, xp };
  };

  // ---------- store ----------
  // odds are percent per card, [tier, percent]; every pack has 3 cards
  R.PACK_CARDS = 3;
  R.CARD_LIMIT = 250;   // cards held at once (vault_room in supabase/vault.sql)
  R.LIMIT_WARN = 230;   // warn from here
  R.PACKS = [
    { name: 'BRONZE', price: 250, odds: [[0, 88], [1, 11], [2, 1]] },
    { name: 'SILVER', price: 500, odds: [[0, 30], [1, 58], [2, 11], [3, 1]] },
    { name: 'GOLD', price: 1000, odds: [[1, 30], [2, 58], [3, 11], [4, 1]] },
    { name: 'EMERALD', price: 2000, odds: [[2, 30], [3, 58], [4, 11], [5, 1]] },
    { name: 'SAPPHIRE', price: 3500, odds: [[3, 30], [4, 58], [5, 11], [6, 1]] },
    { name: 'RUBY', price: 6000, odds: [[4, 30], [5, 58], [6, 11], [7, 1]] },
    { name: 'AMETHYST', price: 10000, odds: [[5, 30], [6, 58], [7, 11], [8, 1]] },
    { name: 'DIAMOND', price: 16000, odds: [[6, 35], [7, 55], [8, 9], [9, 1]] }
  ];
  R.rollOdds = (odds, roll100) => { let acc = 0; for (const [t, p] of odds) { acc += p; if (roll100 < acc) return t; } return odds[odds.length - 1][0]; };
  // trade-in: spare cards of one tier for one random card a tier higher. The cards you give are worth about 60% of the next tier's store price
  // (price = CARD_PRICE, spare cards count at their quick-sell), so Bronze 7, Silver 8, Gold 10, Emerald 10. Sapphire is the top, and Sapphire cards cannot be traded in.
  R.TRADE_UP = [7, 8, 10, 10];
  R.SELL = [15, 25, 40, 65, 100, 160, 250, 400, 650, 1000];        // quick-sell coins by tier
  R.sellValue = c => R.SELL[c.tier] * (c.pro ? 2 : 1) * (1 + (c.stars || 0)) + 5 * ((c.level || 1) - 1);

  // ---------- energy ----------
  R.ENERGY_MAX = 10; R.ENERGY_SEC = 1800; R.GAME_COST = 1;
  R.REFILL_COINS = 150; R.AD_PER_DAY = 3;
  R.ADS_ON = false;   // ad rewards (refill, extra pick, double coins, daily pack) come back when real ads run; also see vault_refill_energy in supabase/vault.sql

  // ---------- start ----------
  R.START_COINS = 0;
  R.START_CARDS = [0, 0, 0, 0, 0, 0, 1, 1];                         // tiers of the 8 starter cards
  R.START_BOOSTS = { hot: 1, clamp: 1, pass: 1, clutch: 1 };

  // ---------- daily ----------
  R.loginCoins = streak => 100 + 50 * Math.min(Math.max(streak, 1) - 1, 6);   // day 1: 100, day 7 and on: 400
  // three a day, in turn: day number d gets MISSIONS[(3d + k) % 7] for k = 0, 1, 2
  R.MISSIONS = [
    { id: 'play3', label: 'Play 3 games', key: 'games', goal: 3, coins: 150 },
    { id: 'win2', label: 'Win 2 games', key: 'wins', goal: 2, coins: 200 },
    { id: 'pick3', label: 'Flip 3 board tiles', key: 'picks', goal: 3, coins: 120 },
    { id: 'feed5', label: 'Feed 5 cards', key: 'fed', goal: 5, coins: 150 },
    { id: 'pack1', label: 'Open a pack', key: 'packs', goal: 1, coins: 100 },
    { id: 'ranked1', label: 'Play a ranked game', key: 'ranked', goal: 1, coins: 150 },
    { id: 'sweep', label: 'Win a game 4-0', key: 'sweeps', goal: 1, coins: 250, boost: 'hot' }
  ];
  R.missionsFor = day => [0, 1, 2].map(k => R.MISSIONS[(3 * day + k) % R.MISSIONS.length]);
  // the day number (days since 1970-01-01) in Pacific time, like the Daily
  R.dayNum = (now) => {
    const s = new Date(now || Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
    return Math.round(Date.parse(s + 'T00:00:00Z') / 86400000);
  };

  // ---------- boosts (one use each) ----------
  R.BOOSTS = {
    hot: { name: 'HOT HAND', text: 'Your cards score 20% more this quarter', pct: 20, ot: true, q: true },
    clamp: { name: 'CLAMP', text: 'Their cards score 15% less this quarter', pct: 15, ot: true, q: true },
    pass: { name: 'FREE PASS', text: 'Ignore the position rule this quarter', pct: 0, ot: false, q: true },
    clutch: { name: 'CLUTCH', text: 'Your card scores 30% more in overtime', pct: 30, ot: true, q: false }
  };
  R.BOOST_KEYS = ['hot', 'clamp', 'pass', 'clutch'];
  R.BOOST_PRICE = 300;   // coins a boost in the store

  // ---------- games ----------
  R.POS_BONUS = 15;    // a quarter that favors a position: +15% for those cards
  R.PICK_SECS = 15;    // the pick clock each quarter
  R.REPLAY_SECS = 4;   // the last quarter plays out first
  R.PICK_HARD = 25;    // the server picks for you after this many seconds
  R.POS_LOCK = 40;     // a quarter locked to a position: other cards lose 40%
  R.posGroup = pos => { const p = String(pos || '').split('-')[0]; return p === 'C' ? 'C' : (p === 'PG' || p === 'SG') ? 'G' : 'F'; };
  R.POS_NAME = { G: 'GUARDS', F: 'FORWARDS', C: 'CENTERS' };
  // team chemistry: +3% for each other card from his team, at most +12%
  R.chemPct = (c, five) => {
    let t = 0;
    five.forEach(o => { if (o !== c && o.team === c.team) t++; });
    return Math.min(12, 3 * t);
  };
  // prestige (Silver and up): games played with a card. Silver and Gold have 3 tiers, Emerald and up 5. Each gives +2% stats.
  R.PRESTIGE_AT = [25, 75, 200, 400, 750];
  R.PRESTIGE_PCT = 0;   // prestige is chevrons and coins only, no stats
  R.prestigeMax = tier => (tier < 1 ? 0 : tier < 3 ? 3 : 5);
  R.prestige = (tier, games) => { let n = 0; const m = R.prestigeMax(tier); for (let i = 0; i < m; i++) if (games >= R.PRESTIGE_AT[i]) n = i + 1; return n; };
  // four quarters, made by the server: one or two stats each, a position rule sometimes, one quarter takes two cards
  R.genQuarters = rnd => {
    const dbl = Math.floor(rnd() * 4), qs = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.floor(rnd() * 4), stats = [R.STATS[a]];
      if (rnd() < 0.3) stats.push(R.STATS[(a + 1 + Math.floor(rnd() * 3)) % 4]);
      const x = rnd(), pos = ['G', 'F', 'C'][Math.floor(rnd() * 3)];
      const rule = x < 0.35 ? { t: 'bonus', pos } : x < 0.5 ? { t: 'lock', pos } : null;
      qs.push({ stats, rule, n: i === dbl ? 2 : 1 });
    }
    return qs;
  };
  R.genOt = rnd => ({ stats: [R.STATS[Math.floor(rnd() * 4)]], rule: null, n: 1 });
  // one card's points in a quarter
  R.cardQ = (c, q, pass) => {
    let v = 0; q.stats.forEach(s => { v += c[s]; });
    let m = 100 + (c.chem || 0);
    if (q.rule && !pass) {
      const hit = R.posGroup(c.pos) === q.rule.pos;
      if (q.rule.t === 'bonus' && hit) m += R.POS_BONUS;
      if (q.rule.t === 'lock' && !hit) m -= R.POS_LOCK;
    }
    return Math.floor(v * m / 100);
  };
  // a side's points: its cards, then its own boost (hot, clutch) and the other side's clamp
  R.sideQ = (cards, q, boost, clampedBy) => {
    let t = 0; cards.forEach(c => { t += R.cardQ(c, q, boost === 'pass'); });
    if (boost === 'hot' || boost === 'clutch') t = Math.floor(t * (100 + R.BOOSTS[boost].pct) / 100);
    if (clampedBy) t = Math.floor(t * (100 - R.BOOSTS.clamp.pct) / 100);
    return t;
  };
  // the server's pick for a bot or a saved five: the cards best suited to this quarter compared with what they are good at
  // (points here minus their average power times the stats in play), ties to more points, then to the lower slot
  R.botPick = (cards, used, q) => {
    const left = cards.map((c, i) => i).filter(i => used.indexOf(i) < 0);
    const key = i => { const c = cards[i]; return R.cardQ(c, q, false) - Math.floor((c.off + c.def + c.reb + c.pm) * q.stats.length / 4); };
    left.sort((a, b) => key(b) - key(a) || R.cardQ(cards[b], q, false) - R.cardQ(cards[a], q, false) || a - b);
    return left.slice(0, q.n);
  };
  // overtime: each side picks any one of its five again; the bot takes the most points
  R.botOtPick = (cards, q) => {
    let best = 0; cards.forEach((c, i) => { if (R.cardQ(c, q, false) > R.cardQ(cards[best], q, false)) best = i; });
    return [best];
  };
  // ladder tier from your lineup's average strength: the highest tier whose floor (a 60 raw card at level 1) you reach
  R.tierFloor = t => R.power(60, t, 1, 0, 0);
  // rank cutoffs: a tier's cutoff sits well above its level 1 median, so a fresh five stays Bronze 2 and leveling is what ranks you up.
  // Galaxy's band ends at 3,900. Same numbers as vault_rank_at in supabase/vault.sql.
  R.RANK_AT = [88, 115, 158, 219, 301, 450, 650, 920, 1300, 1850, 2600];
  R.ladderTier = avg => { let t = 0; for (let i = 1; i < R.TIERS.length; i++) if (avg >= R.RANK_AT[i]) t = i; return t; };
  R.BOT_FACTOR = 96;   // a bot's average strength aims at 96% of yours (its level is set to get closest)
  R.BOT_NAMES = ['Night Shift', 'Glass Cleaners', 'Bench Mob', 'Iron Five', 'Fast Break Club', 'Paint Patrol', 'Corner Three', 'Full Court', 'Pick and Roll', 'Backdoor Bunch', 'Shot Clock', 'The Rim Rattlers'];

  // ---------- rewards ----------
  R.reward = (kind, won, tier) => ({
    coins: 0,
    picks: won ? 2 : 1
  });
  R.ELO_K = 32; R.RATING_START = 1000;
  R.elo = (me, opp, won) => Math.round(R.ELO_K * ((won ? 1 : 0) - 1 / (1 + Math.pow(10, (opp - me) / 400))));
  R.weekPoints = won => (won ? 3 : 1);
  R.WEEKLY_PAY = [[1, 5000], [3, 3000], [10, 1500], [50, 700], [100, 300]];   // [up to rank, coins]
  R.weeklyPrize = rank => { for (const [r, c] of R.WEEKLY_PAY) if (rank <= r) return c; return 0; };

  // ---------- the board ----------
  // 25 tiles: the top card, 21 more players, 2 coin piles and 1 boost
  R.BOARD_CARDS = 21;   // the top card, 21 players, 2 coin piles and 1 boost
  R.topLevel = step => R.topCard(step)[1];
  // board rank comes from your five, like a deck tier: the tier of its average power, and a third of the way to the next tier per step
  R.rankBand = t => [R.RANK_AT[t], R.RANK_AT[t + 1]];
  R.rankStep = avg => { const t = R.ladderTier(avg), [f, n] = R.rankBand(t); return t * 3 + Math.max(0, Math.min(2, Math.floor(3 * (avg - f) / (n - f)))); };
  R.rankNext = step => { const t = Math.floor(step / 3), s = step % 3, [f, n] = R.rankBand(t); return s < 2 ? Math.ceil(f + (n - f) * (s + 1) / 3) : n; };
  // the top card resets the board: a level 1 player one tier above your rank
  R.topCard = step => { const t = Math.floor(step / 3), s = step % 3; return t < R.TIERS.length - 1 ? [t + 1, 1] : [t, 1]; };
  R.topCoins = step => 0;   // no coins on the top card, coins are found on their own tiles
  R.incomeMult = bt => Math.floor((100 + 50 * bt) * (window.HOLIDAY ? window.HOLIDAY.pct() : 100) / 100);   // percent on daily, mission, weekly and timed quest coins: x1 at Bronze, +50% a tier, +25% on holidays (vault_holiday_pct)
  R.boardCoins = bt => 150 + 75 * bt;   // a coin pile on the board, about 150 to 825 by rank
  // a regular card's tier: mostly at or below your ladder tier (capped by the board's), two of the 24 one above
  R.boardTier = (k, ladder, bt, rnd) => {
    const base = Math.min(ladder, bt);
    if (k < 2) return Math.min(base + 1, bt);
    const x = rnd();
    return Math.max(0, x < 0.5 ? base : x < 0.85 ? base - 1 : base - 2);
  };

  // ---------- the store: one pack that follows your board ----------
  // the same tier as the board's cards (your ladder tier, capped by the board's), so coins never buy past your level
  R.storeBase = (ladder, bt) => Math.min(ladder, bt);
  // elite pack (vault_buy_special 'elite'): opens at Emerald, a gamble: [tier offset, percent] per card
  R.ELITE_MIN = 2; R.ELITE_ODDS = [[2, 10], [1, 35], [0, 35], [-1, 20]];
  R.eliteOdds = base => { const out = []; R.ELITE_ODDS.forEach(([o, p]) => { const t = Math.max(0, Math.min(9, base + o)), x = out.find(y => y[0] === t); if (x) x[1] += p; else out.push([t, p]); }); return out; };
  R.storeOdds = base => {
    const raw = [[base + 1, 8], [base, 46], [base - 1, 32], [base - 2, 14]], out = [];
    raw.forEach(([t, p]) => { t = Math.max(0, Math.min(R.TIERS.length - 1, t)); const o = out.find(x => x[0] === t); if (o) o[1] += p; else out.push([t, p]); });
    return out.sort((a, b) => b[0] - a[0]);
  };
  R.CARD_PRICE = [80, 160, 320, 640, 1100, 1900, 3200, 5200, 8000, 12000];   // coins a card, by the store's tier
  R.BUNDLES = [{ n: 3, pay: 3 }, { n: 10, pay: 9 }, { n: 25, pay: 20 }];       // 10 for the price of 9, 25 for 20
  R.bundlePrice = (base, i) => R.CARD_PRICE[base] * R.BUNDLES[i].pay;
  // the store's odds by tier: the top one first (+1 tier is capped at the board's tier, like the board)
  R.storeOddsFor = (ladder, bt) => { const b = R.storeBase(ladder, bt); return R.storeOdds(b).map(([t, p]) => [Math.min(t, bt), p]).reduce((a, [t, p]) => { const o = a.find(x => x[0] === t); if (o) o[1] += p; else a.push([t, p]); return a; }, []); };

  // ---------- who drops: mostly players from today ----------
  // a card from a board, a pack or a bot five is a recent one (2023-24 on) this often, by tier; legends fill the rest
  R.RECENT_FROM = 2024;
  R.RECENT_SHARE = [100, 95, 85, 70, 60, 50, 40, 40, 40, 40];


  // ---------- quests (mirrors vault_weekly_defs, vault_life_defs, vault_timed_defs in supabase/vault.sql) ----------
  R.WEEKLY = [
    { id: 'w_win10', label: 'Win 10 games', key: 'wins', goal: 10, coins: 800 }, { id: 'w_play20', label: 'Play 20 games', key: 'games', goal: 20, coins: 700 },
    { id: 'w_pick25', label: 'Flip 25 board tiles', key: 'picks', goal: 25, coins: 600 }, { id: 'w_feed20', label: 'Feed 20 cards', key: 'fed', goal: 20, coins: 600 },
    { id: 'w_pack3', label: 'Buy 3 packs', key: 'packs', goal: 3, coins: 600 }, { id: 'w_sweep2', label: 'Win 2 games 4-0', key: 'sweeps', goal: 2, coins: 900 },
    { id: 'w_rank5', label: 'Play 5 games', key: 'ranked', goal: 5, coins: 700 }
  ];
  R.weekNum = day => { const mon = day - ((day + 3) % 7); return Math.round((mon - 4) / 7); };   // Mondays since 1970-01-05
  R.weeklyFor = wk => [0, 1, 2].map(k => R.WEEKLY[(3 * wk + k) % R.WEEKLY.length]);
  const L = (id, label, key, goal, coins) => ({ id, label, key, goal, coins });
  R.LIFE = [
    L('l_win5', 'Win 5 games', 'wins', 5, 300),
    L('l_win10', 'Win 10 games', 'wins', 10, 500),
    L('l_win25', 'Win 25 games', 'wins', 25, 700),
    L('l_win50', 'Win 50 games', 'wins', 50, 1000),
    L('l_win100', 'Win 100 games', 'wins', 100, 2000),
    L('l_win250', 'Win 250 games', 'wins', 250, 4000),
    L('l_win500', 'Win 500 games', 'wins', 500, 8000),
    L('l_win1000', 'Win 1,000 games', 'wins', 1000, 10000),
    L('l_game10', 'Play 10 games', 'games', 10, 300),
    L('l_game25', 'Play 25 games', 'games', 25, 500),
    L('l_game50', 'Play 50 games', 'games', 50, 700),
    L('l_game100', 'Play 100 games', 'games', 100, 1000),
    L('l_game250', 'Play 250 games', 'games', 250, 2000),
    L('l_game500', 'Play 500 games', 'games', 500, 4000),
    L('l_game1000', 'Play 1,000 games', 'games', 1000, 8000),
    L('l_pick25', 'Flip 25 tiles', 'picks', 25, 300),
    L('l_pick100', 'Flip 100 tiles', 'picks', 100, 500),
    L('l_pick250', 'Flip 250 tiles', 'picks', 250, 800),
    L('l_pick500', 'Flip 500 tiles', 'picks', 500, 1500),
    L('l_pick1000', 'Flip 1,000 tiles', 'picks', 1000, 2500),
    L('l_pick2000', 'Flip 2,000 tiles', 'picks', 2000, 4000),
    L('l_pack3', 'Buy 3 packs', 'packs', 3, 300),
    L('l_pack10', 'Buy 10 packs', 'packs', 10, 500),
    L('l_pack25', 'Buy 25 packs', 'packs', 25, 1000),
    L('l_pack50', 'Buy 50 packs', 'packs', 50, 2000),
    L('l_pack100', 'Buy 100 packs', 'packs', 100, 4000),
    L('l_feed10', 'Feed 10 cards', 'fed', 10, 300),
    L('l_feed25', 'Feed 25 cards', 'fed', 25, 500),
    L('l_feed50', 'Feed 50 cards', 'fed', 50, 700),
    L('l_feed100', 'Feed 100 cards', 'fed', 100, 1200),
    L('l_feed250', 'Feed 250 cards', 'fed', 250, 2500),
    L('l_sweep1', 'Win 1 games 4-0', 'sweeps', 1, 300),
    L('l_sweep3', 'Win 3 games 4-0', 'sweeps', 3, 600),
    L('l_sweep5', 'Win 5 games 4-0', 'sweeps', 5, 1000),
    L('l_sweep10', 'Win 10 games 4-0', 'sweeps', 10, 2000),
    L('l_sweep25', 'Win 25 games 4-0', 'sweeps', 25, 4000),
    L('l_card25', 'Own 25 cards', 'cards', 25, 300),
    L('l_card50', 'Own 50 cards', 'cards', 50, 500),
    L('l_card100', 'Own 100 cards', 'cards', 100, 1000),
    L('l_card150', 'Own 150 cards', 'cards', 150, 2000),
    L('l_card250', 'Own 250 cards', 'cards', 250, 3500),
    L('l_pro1', 'Make a Pro', 'pros', 1, 500),
    L('l_pro3', 'Own 3 Pros', 'pros', 3, 1000),
    L('l_pro10', 'Own 10 Pros', 'pros', 10, 2500),
    L('l_pro25', 'Own 25 Pros', 'pros', 25, 5000),
    L('l_set1', 'Finish a set', 'sets', 1, 500),
    L('l_set3', 'Finish 3 sets', 'sets', 3, 1000),
    L('l_set5', 'Finish 5 sets', 'sets', 5, 1500),
    L('l_set10', 'Finish 10 sets', 'sets', 10, 3000),
    L('l_set25', 'Finish 25 sets', 'sets', 25, 6000),
    L('l_rank1', 'Reach a SILVER board', 'rank', 1, 1000),
    L('l_rank2', 'Reach a GOLD board', 'rank', 2, 2000),
    L('l_rank3', 'Reach an EMERALD board', 'rank', 3, 3000),
    L('l_rank4', 'Reach a SAPPHIRE board', 'rank', 4, 5000),
    L('l_rank5', 'Reach a RUBY board', 'rank', 5, 7000),
    L('l_rank6', 'Reach an AMETHYST board', 'rank', 6, 9000),
    L('l_rank7', 'Reach a DIAMOND board', 'rank', 7, 10000)
  ];
  R.TIMED = [
    L('t_win3', 'Win 3 games', 'wins', 3, 500), L('t_play5', 'Play 5 games', 'games', 5, 400), L('t_pick8', 'Flip 8 tiles', 'picks', 8, 400),
    L('t_feed10', 'Feed 10 cards', 'fed', 10, 450), L('t_pack1', 'Buy a pack', 'packs', 1, 350), L('t_sweep1', 'Win a game 4-0', 'sweeps', 1, 600)
  ];
  R.TIMED_HOURS = 24;
  // bot challenges, five rules for each board tier: win 3 for a 5 card pack one tier above (1 energy a game)
  R.CHAL_RULES = ['ALL PROS', 'ONE TEAM', 'ALL GUARDS', 'ALL BIGS', 'ALL LEGENDS'];
  R.CHAL_NOTE = ['Five Pros', 'Five players from one team', 'Five guards', 'Five big men', 'Five players from before 2024'];
  R.CHAL_WINS = 3;

  root.VAULT_RULES = R;
  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
