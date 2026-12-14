// Court Builder: a 2 to 4 player online board game (Colonist rules, NBA skin).
// LeBron = wood, Curry = brick, KD = sheep, Harden = wheat, Westbrook = ore.
// The host's phone is the referee: guests send moves, the host checks them and sends the whole state back.
// Rooms ride the same public MQTT relays as Head to Head, encrypted with a key made from the room code.
(function () {
  'use strict';
  const P = UI.pages, esc = UI.esc;
  const RES = ['L', 'C', 'K', 'H', 'W'];
  const PL = {
    L: { n: 'LeBron', id: 2544, col: '#2f7d32' },
    C: { n: 'Curry', id: 201939, col: '#b4532a' },
    K: { n: 'KD', id: 201142, col: '#8fc43f' },
    H: { n: 'Harden', id: 201935, col: '#e2b93b' },
    W: { n: 'Westbrook', id: 201566, col: '#7b8591' }
  };
  const COST = { road: { L: 1, C: 1 }, jersey: { L: 1, C: 1, K: 1, H: 1 }, trophy: { H: 2, W: 3 }, dev: { K: 1, H: 1, W: 1 } };
  const DEV = {
    timeout: { n: 'Timeout', d: 'Move the Defender, steal a card' },
    fast: { n: 'Fast Break', d: '2 free passes' },
    pick: { n: 'Draft Pick', d: 'Take any 2 cards' },
    take: { n: 'Takeover', d: 'Take one card type from everyone' },
    mvp: { n: 'MVP', d: '1 point' }, roy: { n: 'Rookie of the Year', d: '1 point' }, smoy: { n: '6th Man', d: '1 point' },
    dpoy: { n: 'DPOY', d: '1 point' }, fmvp: { n: 'Finals MVP', d: '1 point' }
  };
  const USE = { L: 'Pass, Jersey', C: 'Pass, Jersey', K: 'Jersey, Playbook', H: 'Jersey, Trophy, Playbook', W: 'Trophy, Playbook' };
  const VPC = ['mvp', 'roy', 'smoy', 'dpoy', 'fmvp'];
  const COLS = ['#e5383b', '#3a86ff', '#ff9f1c', '#2dc653'];
  const DEF = { vp: 10, dice: 'random', timer: 90, limit: 7, friendly: false, cpu: 'medium', maxp: 4, start: 'none', map: 'random', trading: true, playbook: true };
  const OPTS = { vp: [8, 10, 12, 15], dice: ['random', 'balanced'], timer: [0, 30, 60, 90, 120, 180], limit: [7, 9, 11, 13], friendly: [false, true], cpu: ['easy', 'medium', 'hard'], maxp: [2, 3, 4], start: ['none', '1 each', '2 each'], map: ['random', 'balanced'], trading: [true, false], playbook: [true, false] };
  const turnMs = g => ((g.opt && g.opt.timer !== undefined ? g.opt.timer : 90) * 1000);
  // shorter clocks for quick steps: a road or a roll should not take 90 seconds
  const dlFor = (g, ph) => {
    const t = turnMs(g); if (!t) return 0;
    const cap = ph === 'setup' ? (g.setup && g.setup.step === 'road' ? 20000 : 40000) : ph === 'roll' ? 30000 : ph === 'robber' ? 45000 : ph === 'steal' ? 20000 : ph === 'discard' ? 45000 : t;
    return Date.now() + Math.min(cap, t);
  };

  // ---------- board geometry (the same on every phone) ----------
  const S = 44, R3 = Math.sqrt(3);
  const HX = [], VX = [], ED = [], vmap = {}, emap = {};
  for (let r = -2; r <= 2; r++) for (let q = Math.max(-2, -r - 2); q <= Math.min(2, -r + 2); q++) HX.push({ q, r, x: S * R3 * (q + r / 2), y: S * 1.5 * r, v: [] });
  const vid = (x, y) => { const k = Math.round(x) + ',' + Math.round(y); if (!(k in vmap)) { vmap[k] = VX.length; VX.push({ x, y, h: [], e: [], n: [] }); } return vmap[k]; };
  HX.forEach((h, i) => {
    for (let k = 0; k < 6; k++) { const a = (60 * k - 30) * Math.PI / 180, v = vid(h.x + S * Math.cos(a), h.y + S * Math.sin(a)); h.v.push(v); VX[v].h.push(i); }
    for (let k = 0; k < 6; k++) {
      const a = h.v[k], b = h.v[(k + 1) % 6], lo = Math.min(a, b), hi = Math.max(a, b), key = lo + '-' + hi;
      if (!(key in emap)) { emap[key] = ED.length; ED.push({ a: lo, b: hi, h: [] }); }
      ED[emap[key]].h.push(i);
    }
  });
  ED.forEach((e, i) => { VX[e.a].e.push(i); VX[e.b].e.push(i); VX[e.a].n.push(e.b); VX[e.b].n.push(e.a); });
  const emid = i => ({ x: (VX[ED[i].a].x + VX[ED[i].b].x) / 2, y: (VX[ED[i].a].y + VX[ED[i].b].y) / 2 });
  const COAST = ED.map((e, i) => i).filter(i => ED[i].h.length === 1).sort((a, b) => Math.atan2(emid(a).y, emid(a).x) - Math.atan2(emid(b).y, emid(b).x));
  const PORT_AT = [0, 3, 6, 10, 13, 16, 20, 23, 26];
  const ISL = [[0, -2], [2, -2], [2, 0], [0, 2], [-2, 2], [-2, 0]].map(c => {
    const x = S * R3 * (c[0] + c[1] / 2), y = S * 1.5 * c[1], d = Math.hypot(x, y) || 1, k = 1 + (S * 0.55) / d;
    return (x * k).toFixed(1) + ',' + (y * k).toFixed(1);
  }).join(' ');
  const hexAdj = (i, j) => HX[i].v.filter(v => HX[j].v.includes(v)).length === 2;

  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const zero = () => ({ L: 0, C: 0, K: 0, H: 0, W: 0 });
  const total = p => RES.reduce((s, r) => s + p.res[r], 0);
  const sumOf = o => RES.reduce((s, r) => s + (o[r] | 0), 0);
  const norm = o => { const x = zero(); RES.forEach(r => { x[r] = Math.max(0, Math.min(19, ((o && o[r]) | 0))); }); return x; };

  function newBoard(opt) {
    let terr = shuffle(['L', 'L', 'L', 'L', 'C', 'C', 'C', 'K', 'K', 'K', 'K', 'H', 'H', 'H', 'H', 'W', 'W', 'W', 'D']);
    if (opt && opt.map === 'balanced') for (let t = 0; t < 600; t++) {
      let ok = true;
      for (let i = 0; i < 19 && ok; i++) for (let j = i + 1; j < 19; j++) if (terr[i] === terr[j] && terr[i] !== 'D' && hexAdj(i, j)) { ok = false; break; }
      if (ok) break;
      terr = shuffle(terr);
    }
    let hexes = null;
    for (let tries = 0; tries < 4000; tries++) {
      const nums = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
      let k = 0;
      hexes = terr.map(t => ({ t, n: t === 'D' ? 0 : nums[k++] }));
      const red = i => hexes[i].n === 6 || hexes[i].n === 8;
      let bad = false;
      // no two red numbers touch, and no number ever sits next to the same number
      for (let i = 0; i < 19 && !bad; i++) if (hexes[i].n) for (let j = i + 1; j < 19; j++) if (hexes[j].n && hexAdj(i, j) && ((red(i) && red(j)) || hexes[i].n === hexes[j].n)) { bad = true; break; }
      if (!bad) break;
    }
    const types = shuffle(['3', '3', '3', '3', 'L', 'C', 'K', 'H', 'W']);
    return { hexes, ports: PORT_AT.map((ix, i) => ({ e: COAST[ix], t: types[i] })) };
  }
  function newGame(lobby, opt) {
    const b = newBoard(opt);
    const deck = [];
    for (let i = 0; i < 14; i++) deck.push('timeout');
    ['fast', 'fast', 'pick', 'pick', 'take', 'take'].concat(VPC).forEach(c => deck.push(c));
    const gm = {
      v: 1, phase: 'setup', hx: b.hexes, ports: b.ports, rob: b.hexes.findIndex(h => h.t === 'D'), jer: {}, rd: {},
      deck: shuffle(deck), bank: { L: 19, C: 19, K: 19, H: 19, W: 19 },
      pl: lobby.map(p => ({ name: p.name, col: p.col, res: zero(), dev: [], nd: [], kn: 0 })),
      turn: 0, setup: { i: 0, step: 'jersey', last: -1 }, dice: [0, 0], chat: [], longest: -1, army: -1, free: 0, played: false,
      offer: null, disc: null, vic: null, ret: 'main', winner: -1, opt: Object.assign({}, DEF, opt || {}), dl: 0
    };
    const k = gm.opt.start === '1 each' ? 1 : gm.opt.start === '2 each' ? 2 : 0;
    if (k) gm.pl.forEach(p => RES.forEach(r => { p.res[r] += k; gm.bank[r] -= k; }));
    return gm;
  }

  // ---------- rules ----------
  const owned = (g, i, c) => Object.keys(g.jer).filter(v => g.jer[v].p === i && !!g.jer[v].c === !!c).length;
  const roads = (g, i) => Object.keys(g.rd).filter(e => g.rd[e] === i).length;
  const can = (p, cost) => RES.every(r => p.res[r] >= (cost[r] | 0));
  function pay(g, p, cost) { if (!can(p, cost)) return false; RES.forEach(r => { const n = cost[r] | 0; p.res[r] -= n; g.bank[r] += n; }); return true; }
  function say(g, t) { g.chat.push({ p: -1, t }); if (g.chat.length > 60) g.chat.shift(); }
  function legalJersey(g, p, v, setup) {
    if (g.jer[v] || VX[v].n.some(n => g.jer[n])) return false;
    return setup || VX[v].e.some(e => g.rd[e] === p);
  }
  function legalRoad(g, p, e) {
    if (e in g.rd) return false;
    if (g.phase === 'setup') return ED[e].a === g.setup.last || ED[e].b === g.setup.last;
    return [ED[e].a, ED[e].b].some(v => {
      const j = g.jer[v];
      if (j) return j.p === p;
      return VX[v].e.some(x => x !== e && g.rd[x] === p);
    });
  }
  function chain(g, p) {
    let best = 0; const used = new Set();
    const dfs = (v, len) => {
      if (len > best) best = len;
      if (len > 0 && g.jer[v] && g.jer[v].p !== p) return;
      VX[v].e.forEach(e => {
        if (used.has(e) || g.rd[e] !== p) return;
        used.add(e); dfs(ED[e].a === v ? ED[e].b : ED[e].a, len + 1); used.delete(e);
      });
    };
    Object.keys(g.rd).forEach(k => { if (g.rd[k] === p) { dfs(ED[k].a, 0); dfs(ED[k].b, 0); } });
    return best;
  }
  function updateLongest(g) {
    const lens = g.pl.map((p, i) => chain(g, i)), max = Math.max.apply(null, lens);
    if (max < 5) { g.longest = -1; return; }
    if (g.longest >= 0 && lens[g.longest] === max) return;
    const c = []; lens.forEach((l, i) => { if (l === max) c.push(i); });
    g.longest = c.length === 1 ? c[0] : -1;
  }
  function vpPub(g, i) {
    let s = 0;
    Object.keys(g.jer).forEach(v => { if (g.jer[v].p === i) s += g.jer[v].c ? 2 : 1; });
    return s + (g.longest === i ? 2 : 0) + (g.army === i ? 2 : 0);
  }
  const vpAll = (g, i) => vpPub(g, i) + g.pl[i].dev.concat(g.pl[i].nd).filter(d => VPC.includes(d)).length;
  function ratio(g, i, r) {
    let best = 4;
    g.ports.forEach(pt => {
      const e = ED[pt.e];
      if ([e.a, e.b].some(v => g.jer[v] && g.jer[v].p === i)) { if (pt.t === '3') best = Math.min(best, 3); else if (pt.t === r) best = 2; }
    });
    return best;
  }
  function produce(g, s) {
    const want = {};
    g.hx.forEach((h, hi) => {
      if (h.n !== s || hi === g.rob) return;
      HX[hi].v.forEach(v => { const j = g.jer[v]; if (j) (want[h.t] = want[h.t] || []).push([j.p, j.c ? 2 : 1]); });
    });
    Object.keys(want).forEach(r => {
      const tot = want[r].reduce((a, x) => a + x[1], 0), who = new Set(want[r].map(x => x[0]));
      if (tot <= g.bank[r]) { want[r].forEach(x => { g.pl[x[0]].res[r] += x[1]; }); g.bank[r] -= tot; }
      else if (who.size === 1) { g.pl[want[r][0][0]].res[r] += g.bank[r]; g.bank[r] = 0; }
    });
  }
  function robOk(g, i, h) {
    if (!g.opt.friendly) return true;
    return !HX[h].v.some(v => { const j = g.jer[v]; return j && j.p !== i && vpPub(g, j.p) <= 2; });
  }
  // tiles the Defender may go to: with Friendly Defender, never onto a player with 2 points or less (unless every tile is blocked)
  function robTiles(g, i) {
    const all = HX.map((x, k) => k).filter(k => k !== g.rob), ok = all.filter(k => robOk(g, i, k));
    return ok.length ? ok : all;
  }
  const evt = (g, e) => { g.eid = (g.eid || 0) + 1; g.ev = Object.assign({ id: g.eid }, e); };
  function steal(g, i, k) {
    const v = g.pl[k], hand = []; RES.forEach(r => { for (let n = 0; n < v.res[r]; n++) hand.push(r); });
    if (hand.length) { const r = hand[rnd(hand.length)]; v.res[r]--; g.pl[i].res[r]++; evt(g, { k: 'steal', from: k, to: i, r }); say(g, g.pl[i].name + ' stole a card from ' + v.name); }
    g.phase = g.ret || 'main'; g.vic = null;
  }
  function swap(g, i, k, gi, gk) {
    const A = g.pl[i], B = g.pl[k];
    if (RES.some(r => gi[r] > A.res[r] || gk[r] > B.res[r])) return false;
    RES.forEach(r => { A.res[r] += gk[r] - gi[r]; B.res[r] += gi[r] - gk[r]; });
    evt(g, { k: 'trade', a: i, b: k, give: gi, get: gk });
    return true;
  }
  function act(g, i, a) {
    const me = g.pl[i], cur = g.turn === i, n = g.pl.length;
    if (g.phase === 'over' && a.a !== 'chat') return 'Game over';
    switch (a.a) {
      case 'chat': g.chat.push({ p: i, t: String(a.text || '').slice(0, 140) }); if (g.chat.length > 60) g.chat.shift(); return null;
      case 'roll': {
        if (!cur || g.phase !== 'roll') return 'Not now';
        let d1, d2;
        if (g.opt.dice === 'balanced') {
          if (!g.dd || !g.dd.length) { g.dd = []; for (let x = 1; x <= 6; x++) for (let y = 1; y <= 6; y++) g.dd.push([x, y]); shuffle(g.dd); }
          const pr = g.dd.pop(); d1 = pr[0]; d2 = pr[1];
        } else { d1 = 1 + rnd(6); d2 = 1 + rnd(6); }
        const s = d1 + d2; g.dice = [d1, d2]; say(g, me.name + ' rolled ' + s);
        if (s === 7) {
          g.disc = {}; g.pl.forEach((p, k) => { const t = total(p); if (t > g.opt.limit) g.disc[k] = Math.floor(t / 2); });
          g.ret = 'main'; g.phase = Object.keys(g.disc).length ? 'discard' : 'robber'; evt(g, { k: 'seven', who: i });
        } else { produce(g, s); g.phase = 'main'; }
        return null;
      }
      case 'discard': {
        if (g.phase !== 'discard' || !g.disc || !(i in g.disc)) return 'Not now';
        const x = norm(a.res);
        if (sumOf(x) !== g.disc[i]) return 'Discard ' + g.disc[i];
        if (RES.some(r => x[r] > me.res[r])) return 'Not enough';
        RES.forEach(r => { me.res[r] -= x[r]; g.bank[r] += x[r]; });
        delete g.disc[i]; if (!Object.keys(g.disc).length) { g.phase = 'robber'; g.disc = null; }
        return null;
      }
      case 'robber': {
        if (!cur || g.phase !== 'robber') return 'Not now';
        if (!(a.h >= 0 && a.h < 19) || a.h === g.rob) return 'Pick another spot';
        if (!robTiles(g, i).includes(a.h)) return 'Friendly Defender: that player has 2 points or less';
        g.rob = a.h;
        const vic = []; HX[a.h].v.forEach(v => { const j = g.jer[v]; if (j && j.p !== i && total(g.pl[j.p]) > 0 && !vic.includes(j.p)) vic.push(j.p); });
        if (!vic.length) g.phase = g.ret || 'main'; else if (vic.length === 1) steal(g, i, vic[0]); else { g.phase = 'steal'; g.vic = vic; }
        return null;
      }
      case 'steal': if (!cur || g.phase !== 'steal' || !g.vic || !g.vic.includes(a.p)) return 'Not now'; steal(g, i, a.p); return null;
      case 'jersey': {
        if (!cur) return 'Not your turn';
        if (g.phase === 'setup') {
          if (g.setup.step !== 'jersey') return 'Place a pass';
          if (!legalJersey(g, i, a.v, true)) return 'Not there';
          g.jer[a.v] = { p: i, c: 0 }; g.setup.step = 'road'; g.setup.last = a.v;
          if (g.setup.i >= n) VX[a.v].h.forEach(h => { const t = g.hx[h].t; if (t !== 'D' && g.bank[t] > 0) { me.res[t]++; g.bank[t]--; } });
          return null;
        }
        if (g.phase !== 'main') return 'Not now';
        if (!legalJersey(g, i, a.v, false)) return 'Not there';
        if (owned(g, i, 0) >= 5) return 'No jerseys left';
        if (!pay(g, me, COST.jersey)) return 'Need cards';
        g.jer[a.v] = { p: i, c: 0 }; updateLongest(g); say(g, me.name + ' built a jersey'); return null;
      }
      case 'trophy': {
        if (!cur || g.phase !== 'main') return 'Not now';
        const j = g.jer[a.v]; if (!j || j.p !== i || j.c) return 'Pick your jersey';
        if (owned(g, i, 1) >= 4) return 'No trophies left';
        if (!pay(g, me, COST.trophy)) return 'Need cards';
        j.c = 1; say(g, me.name + ' built a trophy'); return null;
      }
      case 'road': {
        if (!cur) return 'Not your turn';
        if (g.phase === 'setup') {
          if (g.setup.step !== 'road' || !legalRoad(g, i, a.e)) return 'Not there';
          g.rd[a.e] = i; g.setup.i++; g.setup.step = 'jersey'; g.setup.last = -1;
          if (g.setup.i >= 2 * n) { g.phase = 'roll'; g.turn = 0; } else g.turn = g.setup.i < n ? g.setup.i : 2 * n - 1 - g.setup.i;
          return null;
        }
        if (g.phase !== 'main' && !(g.free > 0 && g.phase === 'roll')) return 'Not now';
        if (!legalRoad(g, i, a.e)) return 'Not there';
        if (roads(g, i) >= 15) return 'No passes left';
        if (g.free > 0) g.free--; else if (!pay(g, me, COST.road)) return 'Need cards';
        g.rd[a.e] = i; updateLongest(g); say(g, me.name + ' built a pass'); return null;
      }
      case 'freeDone': if (cur) g.free = 0; return null;
      case 'buy': {
        if (!cur || g.phase !== 'main') return 'Not now';
        if (g.opt.playbook === false) return 'Playbook cards are off';
        if (!g.deck.length) return 'No cards left';
        if (!pay(g, me, COST.dev)) return 'Need cards';
        me.nd.push(g.deck.pop()); say(g, me.name + ' bought a playbook card'); return null;
      }
      case 'play': {
        if (!cur || g.played || (g.phase !== 'main' && g.phase !== 'roll')) return 'Not now';
        const k = me.dev.indexOf(a.c);
        if (k < 0 || VPC.includes(a.c)) return 'Not available';
        if (a.c === 'pick') { const x = a.x, y = a.y; if (!RES.includes(x) || !RES.includes(y)) return 'Pick 2'; const need = zero(); need[x]++; need[y]++; if (RES.some(r => need[r] > g.bank[r])) return 'Bank is short'; me.dev.splice(k, 1); me.res[x]++; me.res[y]++; g.bank[x]--; g.bank[y]--; }
        else if (a.c === 'take') { if (!RES.includes(a.r)) return 'Pick a card'; me.dev.splice(k, 1); let t = 0; g.pl.forEach((p, q) => { if (q !== i) { t += p.res[a.r]; p.res[a.r] = 0; } }); me.res[a.r] += t; say(g, me.name + ' took ' + t + ' ' + PL[a.r].n); }
        else if (a.c === 'fast') { me.dev.splice(k, 1); g.free = 2; }
        else if (a.c === 'timeout') {
          me.dev.splice(k, 1); me.kn++;
          if (g.army !== i && me.kn >= 3 && (g.army < 0 || me.kn > g.pl[g.army].kn)) g.army = i;
          g.ret = g.phase; g.phase = 'robber';
        } else return 'Not available';
        g.played = true; say(g, me.name + ' played ' + DEV[a.c].n); evt(g, { k: 'play', who: i, c: a.c }); return null;
      }
      case 'bank': {
        if (!cur || g.phase !== 'main') return 'Not now';
        if (!RES.includes(a.give) || !RES.includes(a.get) || a.give === a.get) return 'Pick two';
        const rt = ratio(g, i, a.give);
        if (me.res[a.give] < rt) return 'Need ' + rt;
        if (g.bank[a.get] < 1) return 'Bank is out';
        me.res[a.give] -= rt; g.bank[a.give] += rt; me.res[a.get]++; g.bank[a.get]--; evt(g, { k: 'bank', who: i, give: a.give, n: rt, get: a.get });
        say(g, me.name + ' traded with the bank'); return null;
      }
      case 'offer': {
        if (!cur || g.phase !== 'main') return 'Not now';
        if (g.opt.trading === false) return 'Player trading is off';
        const give = norm(a.give), get = norm(a.get);
        if (!sumOf(give) || !sumOf(get)) return 'Add cards';
        if (RES.some(r => give[r] > me.res[r])) return 'Not enough';
        g.offer = { from: i, give, get, resp: {}, ctr: {}, t: Date.now() }; return null;
      }
      case 'cancelOffer': if (cur) g.offer = null; return null;
      case 'resp': {
        const o = g.offer; if (!o || o.from === i) return 'No offer';
        o.resp[i] = a.ok ? 'y' : 'n'; return null;
      }
      case 'counter': {
        const o = g.offer; if (!o || o.from === i) return 'No offer';
        const give = norm(a.give), get = norm(a.get);
        if (!sumOf(give) || !sumOf(get)) return 'Add cards';
        o.resp[i] = 'c'; o.ctr[i] = { give, get }; return null;
      }
      case 'confirm': {
        const o = g.offer; if (!cur || !o || !g.pl[a.with]) return 'No offer';
        const st = o.resp[a.with];
        let ok = false;
        if (st === 'y') ok = swap(g, i, a.with, o.give, o.get);
        else if (st === 'c') { const c = o.ctr[a.with]; ok = swap(g, i, a.with, c.get, c.give); }
        if (!ok) return 'Someone is short';
        say(g, me.name + ' traded with ' + g.pl[a.with].name); g.offer = null; return null;
      }
      case 'end': {
        if (!cur || g.phase !== 'main') return 'Not now';
        me.dev = me.dev.concat(me.nd); me.nd = []; g.played = false; g.offer = null; g.free = 0;
        g.turn = (g.turn + 1) % n; g.phase = 'roll'; g.boffer = false; return null;
      }
      default: return 'Unknown move';
    }
  }
  function autoMove(g) {
    const t = g.turn;
    if (g.phase === 'setup') {
      if (g.setup.step === 'jersey') { const o = VX.map((x, v) => v).filter(v => legalJersey(g, t, v, true)); act(g, t, { a: 'jersey', v: o[rnd(o.length)] }); }
      else { const o = ED.map((x, e) => e).filter(e => legalRoad(g, t, e)); act(g, t, { a: 'road', e: o[rnd(o.length)] }); }
    } else if (g.phase === 'roll') act(g, t, { a: 'roll' });
    else if (g.phase === 'discard') {
      Object.keys(g.disc || {}).forEach(k => {
        const p = g.pl[k], x = zero(); let need = g.disc[k];
        while (need > 0) { const r = RES[rnd(5)]; if (p.res[r] - x[r] > 0) { x[r]++; need--; } }
        act(g, +k, { a: 'discard', res: x });
      });
    } else if (g.phase === 'robber') { const o = robTiles(g, t); act(g, t, { a: 'robber', h: o[rnd(o.length)] }); }
    else if (g.phase === 'steal') act(g, t, { a: 'steal', p: g.vic[0] });
    else if (g.phase === 'main') act(g, t, { a: 'end' });
  }

  window.CB_RULES = { botPlan, newGame, act, autoMove, vpAll, legalJersey, legalRoad, ratio, VX, ED, HX };
  // ---------- online ----------
  const MQTT_SRC = 'https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js';
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081'];
  const ST = { hostSeat: 0, spec: false, beat: 0, g: null, role: null, seat: null, name: '', tok: '', toks: [], net: null, timer: 0, miss: 0, code: '' };
  const V = { seen: {}, seenOn: false, build: null, modal: null, tab: 'b', bg: null, br: null, tg: zero(), tr: zero(), cm: false, dc: zero(), pk: [] };
  const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } };
  function loadMqtt() {
    if (window.mqtt) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = MQTT_SRC; s.onload = res;
      s.onerror = () => rej(new Error('No connection. Check the internet.')); document.head.appendChild(s);
    });
  }
  const topic = net => 'sfcb/v1/' + net.code;
  async function keyFor(code) {
    const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sf-courtbuilder:' + code));
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  async function seal(net, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), data = new TextEncoder().encode(JSON.stringify(obj));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, net.key, data));
    const all = new Uint8Array(iv.length + ct.length); all.set(iv); all.set(ct, iv.length);
    let b = ''; all.forEach(x => { b += String.fromCharCode(x); });
    return btoa(b);
  }
  async function open64(net, txt) {
    const all = Uint8Array.from(atob(txt), c => c.charCodeAt(0));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, net.key, all.slice(12));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  function send(obj) {
    const net = ST.net; if (!net || !net.key || !net.client) return;
    seal(net, Object.assign({ from: net.me }, obj)).then(txt => { try { net.client.publish(topic(net), txt, { qos: 1 }); } catch (e) { /* reconnecting */ } }).catch(() => {});
  }
  function connect(code, role) {
    closeNet();
    const net = ST.net = { code, me: Math.random().toString(36).slice(2, 10), client: null, key: null, up: false };
    ST.role = role; ST.code = code;
    return Promise.all([loadMqtt(), keyFor(code)]).then(r => {
      net.key = r[1];
      const tryB = i => {
        if (ST.net !== net) return;
        const c = window.mqtt.connect(BROKERS[i % BROKERS.length], { clientId: 'sfcb_' + net.me + '_' + i, clean: true, connectTimeout: 7000, reconnectPeriod: 2000, keepalive: 20 });
        net.client = c; let up = false;
        const gu = setTimeout(() => { if (!up && ST.net === net && i < BROKERS.length * 2 - 1) { try { c.end(true); } catch (e) { /* gone */ } tryB(i + 1); } }, 9000);
        c.on('connect', () => { up = true; clearTimeout(gu); net.up = true; c.subscribe(topic(net), { qos: 1 }, () => { if (role === 'guest') hello(); else broadcast(); render(); }); });
        c.on('close', () => { net.up = false; });
        c.on('message', (t, b) => { open64(net, b.toString()).then(onMsg).catch(() => {}); });
        c.on('error', () => { /* mqtt.js retries */ });
      };
      tryB(0);
    }).catch(e => { UI.toast(e.message || 'No connection'); closeNet(); ST.g = null; render(); });
  }
  function closeNet() { const n = ST.net; ST.net = null; if (n && n.client) { try { n.client.end(true); } catch (e) { /* gone */ } } }
  const hello = () => send({ t: 'hello', name: ST.name, tok: ST.tok, v: ST.g ? ST.g.v : 0, seat: ST.seat });
  function broadcast() {
    const g = ST.g; if (!g || ST.role !== 'host') return;
    const copy = Object.assign({}, g, { rem: g.dl ? g.dl - Date.now() : 0 });
    send({ t: 'state', g: copy });
  }
  // 3 or 4 players: 10 points, discard over 7, no friendly Defender. 1v1: 15 points, discard over 9, friendly Defender.
  // A setting the host changed by hand is left alone.
  function autoOpts(g) {
    if (!g || g.phase !== 'lobby') return;
    g.opt = Object.assign({}, DEF, g.opt || {});
    const man = g.opt.man || {}, v = g.pl.length === 2 ? { vp: 15, limit: 9, friendly: true } : { vp: 10, limit: 7, friendly: false };
    Object.keys(v).forEach(k => { if (!man[k]) g.opt[k] = v[k]; });
  }
  function commit() {
    autoOpts(ST.g);
    lsSet('cb_host', { code: ST.code, g: ST.g, toks: ST.toks, name: ST.name });
    broadcast(); render();
  }
  const sig = g => g.phase + '|' + g.turn + '|' + g.setup.i + '|' + g.setup.step + '|' + (g.disc ? Object.keys(g.disc).length : 0);
  function hostAct(i, a) {
    const g = ST.g; if (!g) return;
    if (g.phase === 'lobby') { if (a.a === 'ready' && g.pl[i] && !g.pl[i].bot) { g.pl[i].rdy = !g.pl[i].rdy; g.v++; commit(); } return; }
    const before = sig(g); let err;
    try { err = act(g, i, a); } catch (e) { err = 'Bad move'; }
    if (err) { if (i === ST.hostSeat) UI.toast(err); else if (!g.pl[i].bot) send({ t: 'err', tok: ST.toks[i], m: err }); return; }
    if (g.phase !== 'setup' && g.phase !== 'over') { const t = g.turn; if (vpAll(g, t) >= g.opt.vp) { g.phase = 'over'; g.winner = t; say(g, g.pl[t].name + ' wins!'); } }
    if (sig(g) !== before) g.dl = dlFor(g, g.phase);
    g.v++; commit();
  }
  function onMsg(m) {
    if (!m || typeof m !== 'object' || (ST.net && m.from === ST.net.me)) return;
    if (ST.role === 'host') {
      const g = ST.g; if (!g) return;
      if (m.t === 'state' && m.g && (m.g.ep || 0) > (g.ep || 0)) { UI.toast('Another phone took over as host'); leave(); return; }
      if (m.t === 'hello') {
        let i = ST.toks.indexOf(m.tok);
        if (i < 0 && Number.isInteger(m.seat) && g.pl[m.seat] && ST.toks[m.seat] === 'pending' + m.seat && typeof m.tok === 'string') { ST.toks[m.seat] = m.tok; i = m.seat; }
        if (i >= 0) { send({ t: 'seat', tok: m.tok, seat: i }); if (m.v !== g.v) broadcast(); }
        else if (g.phase === 'lobby' && g.pl.length < (g.opt.maxp || 4) && typeof m.tok === 'string' && m.tok) {
          ST.toks.push(m.tok); g.pl.push({ name: String(m.name || 'Player').slice(0, 14), col: COLS[g.pl.length] });
          g.v++; send({ t: 'seat', tok: m.tok, seat: g.pl.length - 1 }); commit();
        } else send({ t: 'seat', tok: m.tok, seat: -1 });
      } else if (m.t === 'act' && m.a && typeof m.a === 'object') { const i = ST.toks.indexOf(m.tok); if (i >= 0) hostAct(i, m.a); }
    } else if (m.t === 'state') {
      if (ST.g && (m.g.ep || 0) < (ST.g.ep || 0)) return;
      ST.beat = Date.now(); ST.g = m.g; if (m.g.rem) ST.g.dl = Date.now() + m.g.rem; render();
    } else if (m.t === 'beat') ST.beat = Date.now();
    else if (m.t === 'seat' && m.tok === ST.tok) { ST.spec = m.seat < 0; ST.seat = m.seat < 0 ? null : m.seat; render(); }
    else if (m.t === 'err' && m.tok === ST.tok) UI.toast(m.m);
  }
  const mySeat = () => (ST.role === 'host' ? ST.hostSeat : ST.seat);
  function doAct(a) {
    if (ST.role === 'host') hostAct(ST.hostSeat, a); else send({ t: 'act', tok: ST.tok, a });
  }
  const newCode = () => { let c = ''; const A = 'ABCDEFGHJKMNPQRSTUVWXYZ'; for (let i = 0; i < 4; i++) c += A[rnd(A.length)]; return c; };
  const newTok = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  function startHost(name, code) {
    ST.name = name; ST.tok = newTok(); ST.toks = [ST.tok]; ST.seat = 0;
    ST.g = { v: 1, phase: 'lobby', pl: [{ name, col: COLS[0] }], chat: [], opt: Object.assign({}, DEF) };
    connect(code, 'host'); commit();
  }
  function resumeHost(s) {
    ST.name = s.name; ST.toks = s.toks; ST.tok = s.toks[0]; ST.seat = 0; ST.g = s.g;
    ST.g.opt = ST.g.opt || Object.assign({}, DEF, { dice: ST.g.dmode || 'random' }); if (ST.g.dl) ST.g.dl = dlFor(ST.g, ST.g.phase);
    connect(s.code, 'host'); render();
  }
  function startGuest(name, code, tok) {
    ST.name = name; ST.tok = tok || newTok(); ST.seat = null; ST.g = null;
    lsSet('cb_guest', { code, tok: ST.tok, name });
    connect(code, 'guest'); render();
  }
  function maybeTakeover() {
    const g = ST.g;
    if (!g || ST.role !== 'guest' || ST.seat === null || g.phase === 'lobby' || g.phase === 'over' || !ST.net || !ST.net.up) return;
    const hs = g.hs || 0; if (ST.seat === hs) return;
    let rank = 0; g.pl.forEach((p, k) => { if (k < ST.seat && k !== hs && !p.bot) rank++; });
    if (Date.now() - (ST.beat || Date.now()) < 15000 + rank * 6000) return;
    ST.role = 'host'; ST.hostSeat = ST.seat; g.pl[hs].bot = true; g.hs = ST.seat; g.ep = (g.ep || 0) + 1;
    ST.toks = g.pl.map((p, k) => (k === ST.seat ? ST.tok : p.bot ? newTok() : 'pending' + k));
    ST.beat = Date.now(); g.dl = dlFor(g, g.phase); g.v++; lsSet('cb_guest', null); commit(); UI.toast('You are the host now');
  }
  function stat(won) { const t = lsGet('cb_stats') || { g: 0, w: 0 }; t.g++; if (won) t.w++; lsSet('cb_stats', t); }
  function addBot() { const g = ST.g, k = g.pl.length; g.pl.push({ name: BOTS[(k - 1) % BOTS.length], col: COLS[k], bot: true, rdy: true }); ST.toks.push(newTok()); g.v++; }
  function startGame() {
    if (ST.role !== 'host' || ST.g.pl.length < 2 || !ST.g.pl.every(q => q.rdy || q.bot)) return;
    const old = ST.g; ST.g = newGame(old.pl, old.opt); ST.g.hs = ST.hostSeat; ST.g.ep = old.ep || 0; ST.g.pl.forEach((p, k) => { if (old.pl[k].bot) p.bot = true; });
    ST.g.opt = Object.assign({}, DEF, old.opt || {}); ST.g.dl = dlFor(ST.g, 'setup'); ST.g.chat = old.chat; say(ST.g, 'Game on'); commit();
  }
  function leave() {
    closeNet(); lsSet('cb_host', null); lsSet('cb_guest', null);
    ST.g = null; ST.role = null; ST.seat = null; V.modal = null; V.build = null; render();
  }


  // ---------- CPU players (run on the host's phone) ----------
  const BOTS = ['CPU Kobe', 'CPU Shaq', 'CPU Duncan', 'CPU Magic'];
  const pips = h => (h.n ? 6 - Math.abs(7 - h.n) : 0);
  function vScoreBase(g, v) { let s = 0; const k = new Set(); VX[v].h.forEach(h => { s += pips(g.hx[h]); if (g.hx[h].t !== 'D') k.add(g.hx[h].t); }); return s + k.size * 0.6 + Math.random() * 0.3; }
  const best = (list, f) => { let b = null, bs = -1e9; list.forEach(x => { const v = f(x); if (v > bs) { bs = v; b = x; } }); return b; };
  const portOf = (g, v) => { let r = null; g.ports.forEach(pt => { if (ED[pt.e].a === v || ED[pt.e].b === v) r = pt.t; }); return r; };
  function botPlan(g, i) {
    const lvl = g.opt.cpu || 'medium', me = g.pl[i], vs = () => VX.map((x, v) => v);
    const mine = new Set(); Object.keys(g.jer).forEach(v => { if (g.jer[v].p === i) VX[v].h.forEach(h => mine.add(g.hx[h].t)); });
    const vScore = (gg, v) => { let sc = vScoreBase(gg, v); if (lvl !== 'easy' && g.phase === 'setup') VX[v].h.forEach(h => { const t = g.hx[h].t; if (t !== 'D' && !mine.has(t)) sc += 1.1; }); const pt = portOf(gg, v); if (pt && lvl === 'hard') sc += pt === '3' ? 1 : (VX[v].h.some(h => gg.hx[h].t === pt) ? 3 : 0.5); return sc; };
    if (g.phase === 'setup') {
      if (g.setup.step === 'jersey') return { a: 'jersey', v: best(vs().filter(v => legalJersey(g, i, v, true)), v => vScore(g, v)) };
      const es = ED.map((x, e) => e).filter(e => legalRoad(g, i, e));
      return { a: 'road', e: best(es, e => vScore(g, ED[e].a === g.setup.last ? ED[e].b : ED[e].a)) };
    }
    if (g.phase === 'roll') return { a: 'roll' };
    if (g.phase === 'steal') return { a: 'steal', p: lvl === 'hard' ? best(g.vic, k => vpPub(g, k) + total(g.pl[k]) / 10) : g.vic[0] };
    if (g.phase === 'robber') {
      const h = best(robTiles(g, i), k => { let sc = Math.random(); if (lvl === 'easy') return sc; HX[k].v.forEach(v => { const j = g.jer[v]; if (j) sc += (j.p === i ? -2 : 1 + (lvl === 'hard' ? vpPub(g, j.p) / 4 : 0)) * (j.c ? 2 : 1) * pips(g.hx[k]); }); return sc; });
      return { a: 'robber', h };
    }
    if (g.phase !== 'main') return null;
    const pickRoad = es => {
      if (lvl !== 'hard') return best(es, e => Math.max(vScore(g, ED[e].a), vScore(g, ED[e].b)));
      const open = vs().filter(v => !g.jer[v] && !VX[v].n.some(n => g.jer[n])).sort((a, b) => vScore(g, b) - vScore(g, a)).slice(0, 5);
      const dist = open.map(t => { const d = new Array(VX.length).fill(99); d[t] = 0; const q = [t]; while (q.length) { const v = q.shift(); VX[v].e.forEach(e => { if (g.rd[e] !== undefined && g.rd[e] !== i) return; const u = ED[e].a === v ? ED[e].b : ED[e].a; if (d[u] > d[v] + 1) { d[u] = d[v] + 1; q.push(u); } }); } return d; });
      return best(es, e => Math.max.apply(null, open.map((t, k) => vScore(g, t) / (1 + Math.min(dist[k][ED[e].a], dist[k][ED[e].b])))));
    };
    const jspots = vs().filter(v => legalJersey(g, i, v, false));
    if (g.free > 0) { const es = ED.map((x, e) => e).filter(e => legalRoad(g, i, e)); return es.length ? { a: 'road', e: pickRoad(es) } : { a: 'freeDone' }; }
    if (g.offer && g.offer.from === i) {
      const y = Object.keys(g.offer.resp).find(k => g.offer.resp[k] === 'y');
      if (y !== undefined) return { a: 'confirm', with: +y };
      if (g.pl.some((q, k) => k !== i && !q.bot && !g.offer.resp[k]) && Date.now() - g.offer.t < 14000) return { a: 'wait' };
      return { a: 'cancelOffer' };
    }
    if (lvl === 'easy' && Math.random() < 0.2) return null;
    if (lvl !== 'easy' && !g.played && me.dev.includes('timeout')) return { a: 'play', c: 'timeout' };
    if (lvl === 'hard' && !g.played && me.dev.includes('fast') && ED.some((x, e) => legalRoad(g, i, e)) && roads(g, i) < 12) return { a: 'play', c: 'fast' };
    if (lvl === 'hard' && !g.played && me.dev.includes('take')) { const r = best(RES, q => g.pl.reduce((a, p, k) => a + (k === i ? 0 : p.res[q]), 0)); if (g.pl.reduce((a, p, k) => a + (k === i ? 0 : p.res[r]), 0) >= 4) return { a: 'play', c: 'take', r }; }
    if (can(me, COST.trophy) && owned(g, i, 1) < 4) { const v = best(Object.keys(g.jer).filter(v => g.jer[v].p === i && !g.jer[v].c), v => vScore(g, v)); if (v !== null) return { a: 'trophy', v: +v }; }
    if (can(me, COST.jersey) && owned(g, i, 0) < 5 && jspots.length) return { a: 'jersey', v: best(jspots, v => vScore(g, v)) };
    if (g.opt.playbook !== false && can(me, COST.dev) && g.deck.length) return { a: 'buy' };
    if (!jspots.length && can(me, COST.road) && roads(g, i) < 12) {
      const es = ED.map((x, e) => e).filter(e => legalRoad(g, i, e));
      if (es.length) return { a: 'road', e: lvl === 'hard' ? pickRoad(es) : best(es, e => { const far = v => (g.jer[v] || VX[v].n.some(n => g.jer[n])) ? 0 : vScore(g, v); return Math.max(far(ED[e].a), far(ED[e].b)); }) };
    }
    const goal = jspots.length || owned(g, i, 0) < 2 ? COST.jersey : COST.trophy;
    const need = RES.filter(r => (goal[r] | 0) > me.res[r] && g.bank[r] > 0);
    if (lvl === 'hard' && !g.played && me.dev.includes('pick') && need.length && (need.length > 1 || g.bank[need[0]] >= 2)) return { a: 'play', c: 'pick', x: need[0], y: need[1] || need[0] };
    if (lvl === 'hard' && g.opt.trading !== false && !g.boffer && need.length && !g.offer && g.pl.some(q => !q.bot)) {
      const sur = RES.find(r => !(goal[r] | 0) && me.res[r] >= 2);
      if (sur) { g.boffer = true; const give = zero(), get = zero(); give[sur] = 1; get[need[0]] = 1; return { a: 'offer', give, get }; }
    }
    if (lvl === 'easy') return null;
    if (need.length) {
      const give = RES.find(r => !(goal[r] | 0) && me.res[r] >= ratio(g, i, r)) || RES.find(r => me.res[r] >= ratio(g, i, r) + (goal[r] | 0) && me.res[r] > (goal[r] | 0));
      if (give && give !== need[0]) return { a: 'bank', give, get: need[0] };
    }
    return null;
  }
  function botStep() {
    const g = ST.g; if (!g || g.phase === 'lobby' || g.phase === 'over') return;
    const v0 = g.v;
    const run = (i, a) => { hostAct(i, a); if (g.v === v0) { ST.bf = (ST.bf || 0) + 1; if (ST.bf >= 2) { try { autoMove(g); } catch (e) { /* skip */ } g.dl = dlFor(g, g.phase); g.v++; commit(); ST.bf = 0; } } else ST.bf = 0; };
    if (g.phase === 'discard') {
      const k = Object.keys(g.disc || {}).find(q => g.pl[q].bot);
      if (k !== undefined) {
        const p = g.pl[k], x = zero(); let need = g.disc[k]; const smart = (g.opt.cpu || 'medium') !== 'easy';
        const keep = Object.assign({}, COST.jersey); RES.forEach(r => { if (COST.trophy[r]) keep[r] = (keep[r] | 0) + 1; });
        while (need > 0) {
          let br = null, bs = -99;
          RES.forEach(r => { const have = p.res[r] - x[r]; if (have <= 0) return; const sc = smart ? have - (keep[r] | 0) + Math.random() * 0.1 : Math.random(); if (sc > bs) { bs = sc; br = r; } });
          x[br]++; need--;
        }
        run(+k, { a: 'discard', res: x });
      }
      return;
    }
    if (g.offer) {
      const b = g.pl.findIndex((p, k) => p.bot && k !== g.offer.from && !g.offer.resp[k]);
      if (b >= 0) {
        const o = g.offer, me = g.pl[b], lvl = g.opt.cpu || 'medium', goal = COST.jersey;
        const helpful = RES.some(r => (goal[r] | 0) > me.res[r] && o.give[r] > 0), afford = RES.every(r => me.res[r] >= o.get[r]);
        const keeps = RES.every(r => !(o.get[r] > 0) || me.res[r] - o.get[r] >= (goal[r] | 0));
        const ok = lvl !== 'easy' && helpful && afford && keeps && sumOf(o.give) >= sumOf(o.get);
        run(b, { a: 'resp', ok }); return;
      }
    }
    if (!g.pl[g.turn].bot) return;
    const plan = botPlan(g, g.turn); if (plan && plan.a === 'wait') return; run(g.turn, plan || { a: 'end' });
  }

  // ---------- drawing ----------
  window.CBfb = el => {
    el.onerror = null; const u = UI.faceGen(el.getAttribute('data-n') || 'x', el.getAttribute('data-c') || '#444', '#e9e9e9');
    if (el.tagName.toLowerCase() === 'image') el.setAttribute('href', u); else el.setAttribute('src', u);
  };
  function mix(hex, amt) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)))));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  const hs = id => 'https://cdn.nba.com/headshots/nba/latest/260x190/' + id + '.png';
  const face = (r, cls) => `<img class="${cls || 'cb-face'}" src="${hs(PL[r].id)}" data-n="${PL[r].n}" data-c="${PL[r].col}" alt="" referrerpolicy="no-referrer" onerror="CBfb(this)">`;
  const chips = o => RES.filter(r => o[r] > 0).map(r => `<span class="cb-ch">${o[r]}${face(r, 'cb-mini')}</span>`).join('') || '<span class="cb-ch">nothing</span>';
  function status(g, my) {
    const nm = i => esc(g.pl[i].name), t = g.turn, you = t === my;
    switch (g.phase) {
      case 'setup': return you ? (g.setup.step === 'jersey' ? 'Place your jersey' : 'Place a pass next to it') : nm(t) + ' is placing';
      case 'roll': return you ? 'Your turn: roll' : nm(t) + ' to roll';
      case 'main': return you ? 'Your turn' : nm(t) + "'s turn";
      case 'discard': return g.disc && my !== null && my in g.disc ? 'Discard ' + g.disc[my] : 'Waiting for discards';
      case 'robber': return you ? 'Move the Defender' : nm(t) + ' moves the Defender';
      case 'steal': return you ? 'Pick who to steal from' : nm(t) + ' is stealing';
      case 'over': return nm(g.winner) + ' wins';
    }
    return '';
  }
  function boardSVG(g, my) {
    const you = g.turn === my;
    let s = `<svg class="cb-board" viewBox="-236 -228 472 456"><defs> ${RES.map(r => `<radialGradient id="gr${r}" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="${mix(PL[r].col, 0.38)}"/><stop offset=".6" stop-color="${PL[r].col}"/><stop offset="1" stop-color="${mix(PL[r].col, -0.3)}"/></radialGradient>`).join('')}<radialGradient id="grD" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#e6c88f"/><stop offset="1" stop-color="#b98e55"/></radialGradient><linearGradient id="cbo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b7ab8"/><stop offset="1" stop-color="#1a4f80"/></linearGradient><pattern id="cbwv" width="46" height="22" patternUnits="userSpaceOnUse"><path d="M0 11q11.5-9 23 0t23 0" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="2"/></pattern><radialGradient id="cbv" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient><filter id="cbsh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#000" flood-opacity=".55"/></filter><pattern id="cbw" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="#c9924e"/><path d="M0 11h44M0 22h44M0 33h44" stroke="#a9772f" stroke-width="1.2"/><path d="M14 0v11M30 11v11M8 22v11M36 33v11" stroke="#a9772f" stroke-width="1"/></pattern><clipPath id="cbc"><circle r="22"/></clipPath><clipPath id="cbs"><circle cy="-5" r="9"/></clipPath></defs>`;
    const nw = k => { const f = V.seenOn && !V.seen[k]; V.seen[k] = 1; return f; };
    s += '<g filter="url(#cbsh)">';
    g.hx.forEach((h, i) => {
      const H = HX[i], pts = H.v.map(v => VX[v].x.toFixed(1) + ',' + VX[v].y.toFixed(1)).join(' ');
      const hit = g.phase !== 'setup' && g.dice[0] && h.n === g.dice[0] + g.dice[1] && i !== g.rob;
      s += `<polygon points="${pts}" fill="url(#gr${h.t})" stroke="${hit ? '#fff' : '#12202b'}" stroke-width="${hit ? 4 : 2}"${hit ? ' class="cb-pulse"' : ''}/><polygon points="${H.v.map(v => (H.x + (VX[v].x - H.x) * 0.88).toFixed(1) + ',' + (H.y + (VX[v].y - H.y) * 0.88).toFixed(1)).join(' ')}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5"/>`;
      if (h.t === 'D') s += `<text x="${H.x}" y="${H.y + 9}" text-anchor="middle" font-size="26">🏀</text>`;
      else {
        s += `<g transform="translate(${H.x},${H.y - 9})"><circle r="25" fill="${mix(PL[h.t].col, -0.35)}"/><circle r="23" fill="#fff" fill-opacity=".95" stroke="#fff" stroke-width="1"/><g clip-path="url(#cbc)"><image href="${hs(PL[h.t].id)}" x="-25" y="-25" width="50" height="50" preserveAspectRatio="xMidYMin slice" data-n="${PL[h.t].n}" data-c="${PL[h.t].col}" onerror="CBfb(this)"/></g></g>`;
        const red = h.n === 6 || h.n === 8;
        s += `<g transform="translate(${H.x},${H.y + 21})"><circle r="13" fill="#f4e7c5" stroke="#6b5a2e" stroke-width="2"/><circle r="10" fill="none" stroke="#c9b27a" stroke-width=".8"/><text y="4" text-anchor="middle" font-size="13" font-weight="700" fill="${red ? '#c1121f' : '#12202b'}">${h.n}</text><text y="10" text-anchor="middle" font-size="5" fill="${red ? '#c1121f' : '#12202b'}">${'•'.repeat(6 - Math.abs(7 - h.n))}</text></g>`;
      }
    });
    s += '</g>';
    g.ports.forEach(pt => {
      const e = ED[pt.e], m = emid(pt.e), d = Math.hypot(m.x, m.y), px = m.x * (1 + 34 / d), py = m.y * (1 + 34 / d);
      [e.a, e.b].forEach(v => { s += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${VX[v].x.toFixed(1)}" y2="${VX[v].y.toFixed(1)}" stroke="#e8d8a0" stroke-width="2" stroke-dasharray="3 3"/>`; });
      s += `<g transform="translate(${px.toFixed(1)},${py.toFixed(1)})"><circle r="16" fill="#12202b" stroke="#e8d8a0" stroke-width="1.5"/>`;
      if (pt.t === '3') s += `<text y="4" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">3:1</text>`;
      else s += `<g clip-path="url(#cbs)"><image href="${hs(PL[pt.t].id)}" x="-10" y="-15" width="20" height="20" preserveAspectRatio="xMidYMin slice" data-n="${PL[pt.t].n}" data-c="${PL[pt.t].col}" onerror="CBfb(this)"/></g><text y="12" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">2:1</text>`;
      s += '</g>';
    });
    Object.keys(g.rd).forEach(k => {
      const e = ED[k], a = VX[e.a], b = VX[e.b], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), ux = dx / L * 7, uy = dy / L * 7, col = g.pl[g.rd[k]].col;
      const ln = (w, c) => `<line x1="${(a.x + ux).toFixed(1)}" y1="${(a.y + uy).toFixed(1)}" x2="${(b.x - ux).toFixed(1)}" y2="${(b.y - uy).toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
      s += `<g${nw('r' + k) ? ' class="cb-pop"' : ''}>` + ln(10, '#0b121a') + ln(6, col) + '</g>';
    });
    Object.keys(g.jer).forEach(v => {
      const j = g.jer[v], X = VX[v], col = g.pl[j.p].col;
      const pop = nw('j' + v + (j.c ? 'c' : '')) ? ' class="cb-pop"' : '';
      s += `<g${pop}>`;
      if (j.c) s += `<g transform="translate(${X.x.toFixed(1)},${X.y.toFixed(1)})"><circle r="13" fill="#0b121a"/><circle r="11" fill="${col}" stroke="#f3cf5e" stroke-width="2.5"/><text y="5" text-anchor="middle" font-size="13">🏆</text></g>`;
      else s += `<polygon transform="translate(${X.x.toFixed(1)},${X.y.toFixed(1)}) scale(1.15)" points="-7,-8 -3,-8 0,-5 3,-8 7,-8 6,-2 6,8 -6,8 -6,-2" fill="${col}" stroke="#fff" stroke-width="1.8" paint-order="stroke"/><polygon transform="translate(${X.x.toFixed(1)},${X.y.toFixed(1)}) scale(1.15)" points="-7,-8 -3,-8 0,-5 3,-8 7,-8 6,-2 6,8 -6,8 -6,-2" fill="none" stroke="#0b121a" stroke-width="1.3"/>`;
      s += '</g>';
    });
    V.pawnMove = (V.lastRob !== undefined && V.lastRob !== g.rob) ? { dx: HX[V.lastRob].x - HX[g.rob].x, dy: HX[V.lastRob].y - HX[g.rob].y } : null; V.lastRob = g.rob;
    const R = HX[g.rob]; s += `<g transform="translate(${(R.x + 17).toFixed(1)},${(R.y - 4).toFixed(1)})"><g id="cb-pawn"><title>Defender</title><ellipse cy="14" rx="10" ry="3.6" fill="#000" opacity=".4"/><path d="M-9 13 Q-8 2 -3.5 -2 L3.5 -2 Q8 2 9 13 Z" fill="#4b5059" stroke="#fff" stroke-width="1.5"/><circle cy="-8" r="6.5" fill="#4b5059" stroke="#fff" stroke-width="1.5"/></g></g>`;
    if (V.pend) {
      const q = V.pend, col = g.pl[my] ? g.pl[my].col : '#fff';
      if (q.k === 'road') { const E = ED[q.id], a = VX[E.a], b = VX[E.b]; s += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#fff" stroke-width="13" stroke-linecap="round" class="cb-pulse"/><line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`; }
      else if (q.k === 'robber') { const H = HX[q.id]; s += `<polygon points="${H.v.map(v => VX[v].x.toFixed(1) + ',' + VX[v].y.toFixed(1)).join(' ')}" fill="rgba(0,0,0,.35)" stroke="#fff" stroke-width="5" class="cb-pulse"/><text x="${H.x}" y="${H.y + 6}" text-anchor="middle" font-size="18" font-weight="700" fill="#fff">DEF</text>`; }
      else { const X = VX[q.id]; s += `<circle cx="${X.x.toFixed(1)}" cy="${X.y.toFixed(1)}" r="16" fill="${col}" stroke="#fff" stroke-width="4" class="cb-pulse"/>`; }
    }
    // clickable spots
    if (you && my !== null) {
      const me = g.pl[my], hot = (x, y, attr, cls) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15" class="${cls || 'cb-hot'}" ${attr}/>`;
      const mainOn = g.phase === 'main', want = k => !V.build || V.build === k;
      const roadOn = (g.phase === 'setup' && g.setup.step === 'road') || ((g.phase === 'main' || g.phase === 'roll') && (g.free > 0 || (mainOn && want('road') && can(me, COST.road)))) && roads(g, my) < 15;
      if (roadOn) ED.forEach((E, e) => { if (legalRoad(g, my, e)) { const a = VX[E.a], b = VX[E.b]; s += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" class="cb-hotl" data-e="${e}"/>`; } });
      if (g.phase === 'setup' && g.setup.step === 'jersey') VX.forEach((X, v) => { if (legalJersey(g, my, v, true)) s += hot(X.x, X.y, `data-v="${v}" data-k="jersey"`); });
      if (mainOn && want('jersey') && can(me, COST.jersey) && owned(g, my, 0) < 5) VX.forEach((X, v) => { if (legalJersey(g, my, v, false)) s += hot(X.x, X.y, `data-v="${v}" data-k="jersey"`); });
      if (mainOn && want('trophy') && can(me, COST.trophy) && owned(g, my, 1) < 4) Object.keys(g.jer).forEach(v => { if (g.jer[v].p === my && !g.jer[v].c) s += hot(VX[v].x, VX[v].y, `data-v="${v}" data-k="trophy"`, 'cb-hot cb-hotg'); });
      if (g.phase === 'robber') { const okT = robTiles(g, my); HX.forEach((H, i) => { if (okT.includes(i)) s += `<polygon points="${H.v.map(v => VX[v].x.toFixed(1) + ',' + VX[v].y.toFixed(1)).join(' ')}" class="cb-hoth" data-h="${i}"/>`; }); }
    }
    if (V.pend) {
      const q = V.pend; let ax, ay;
      if (q.k === 'road') { const m = emid(q.id); ax = m.x; ay = m.y; } else if (q.k === 'robber') { ax = HX[q.id].x; ay = HX[q.id].y; } else { ax = VX[q.id].x; ay = VX[q.id].y; }
      ay = Math.max(-185, ay - 34); ax = Math.max(-170, Math.min(170, ax));
      s += `<g transform="translate(${ax.toFixed(1)},${ay.toFixed(1)})" style="animation:none;transition:none"><rect x="-54" y="-23" width="108" height="46" rx="23" fill="#0b0b0b" stroke="#f3cf5e" stroke-width="2.5"/><g data-do="place" style="cursor:pointer"><circle cx="-28" r="19" fill="#2dc653" stroke="#fff" stroke-width="2"/><text x="-28" y="8" text-anchor="middle" font-size="24" font-weight="800" fill="#fff">&#10003;</text></g><g data-do="unplace" style="cursor:pointer"><circle cx="28" r="19" fill="#e5383b" stroke="#fff" stroke-width="2"/><text x="28" y="8" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">&#10005;</text></g></g>`;
    }
    return s + '</svg>';
  }
  function playersBar(g, my) {
    return `<div class="cb-pl">${g.pl.map((p, i) => {
      const cards = total(p), devs = p.dev.length + p.nd.length;
      const stk = '<span class="cb-stk">' + '<i></i>'.repeat(Math.min(cards, 7)) + (devs ? '<u></u>'.repeat(Math.min(devs, 3)) : '') + '</span>';
      return `<div class="cb-p${g.turn === i ? ' on' : ''}${i === my ? ' me' : ''}" data-i="${i}" style="--c:${p.col}"><b>${esc(p.name)}</b><span class="cb-vp">${i === my ? vpAll(g, i) : vpPub(g, i)} pts</span><small>${stk}${cards} card${cards === 1 ? '' : 's'}${devs ? ' | ' + devs + ' playbook' : ''}${p.kn ? ' | ' + p.kn + ' timeouts' : ''}</small>${g.longest === i ? '<em>CHAIN ' + chain(g, i) + '</em>' : ''}${g.army === i ? '<em>TIMEOUTS</em>' : ''}</div>`;
    }).join('')}</div>`;
  }
  // two hands in your team's sleeves, holding the cards
  const gripSVG = (side, col) => {
    const f = `url(#sk${side})`, fi = (x, y, h) => `<rect x="${x}" y="${y}" width="17" height="${h}" rx="8.5" fill="${f}"/>`;
    return `<svg class="cb-grip ${side}" viewBox="0 0 100 92"><defs><linearGradient id="sk${side}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2cba4"/><stop offset="1" stop-color="#cd9669"/></linearGradient></defs><g stroke="#5c3a1e" stroke-width="2.2" stroke-linejoin="round"><rect x="80" y="40" width="16" height="36" rx="8" transform="rotate(26 88 58)" fill="${f}"/><path d="M8 92 L8 44 Q8 32 22 32 L76 32 Q93 32 93 52 L93 92 Z" fill="${f}"/>${fi(11, 18, 36)}${fi(30, 10, 40)}${fi(49, 8, 42)}${fi(68, 16, 38)}</g><g stroke="#5c3a1e" stroke-width="1.4" stroke-linecap="round" opacity=".55"><path d="M20 36v14M39 32v18M58 30v20M77 36v16"/></g><rect x="3" y="76" width="94" height="18" rx="4" fill="${col}" stroke="#111" stroke-width="2.2"/></svg>`;
  };
  function handHTML(g, my) {
    const me = g.pl[my]; if (!me) return '';
    let h = `<div class="cb-hand"><div class="cb-fan">${RES.map((r, k) => `<div class="cb-card" data-r="${r}" style="--c:${PL[r].col};--rot:${(k - 2) * 6}deg;--dy:${Math.abs(k - 2) * 7}px">${face(r)}<b>${me.res[r]}</b><span>${PL[r].n}</span><i>${USE[r]}</i></div>`).join('')}</div>${gripSVG('l', me.col)}${gripSVG('r', me.col)}</div>`;
    const you = g.turn === my, ok = you && !g.played && (g.phase === 'main' || g.phase === 'roll');
    const cnt = {}; me.dev.forEach(c => { cnt[c] = (cnt[c] || 0) + 1; });
    let dv = Object.keys(cnt).map(c => VPC.includes(c) ? `<span class="cb-dv">${DEV[c].n} +1</span>` : `<button class="cb-b sm" data-do="play" data-c="${c}" title="${DEV[c].d}" ${ok ? '' : 'disabled'}>${DEV[c].n}${cnt[c] > 1 ? ' x' + cnt[c] : ''}</button>`).join('');
    dv += me.nd.map(c => `<span class="cb-dv new">NEW ${VPC.includes(c) ? DEV[c].n : 'card'}</span>`).join('');
    return h + `<div class="cb-dvs">${dv}</div>`;
  }
  const cfHTML = () => `<div class="cb-modal cb-cfm"><div class="cb-mb"><h3>${esc(V.cf.msg)}</h3><button class="cb-b big" data-do="cfyes">Confirm</button><button class="cb-b" data-do="cfno">Cancel</button></div></div>`;
  function endHTML(g, my) {
    const won = g.winner === my, spec = my === null || my === undefined, w = g.pl[g.winner];
    const rows = g.pl.map((q, i) => ({ q, i, pts: vpAll(g, i) })).sort((x, y) => y.pts - x.pts).map((r, k) => {
      const i = r.i, bits = [owned(g, i, 0) + ' jerseys', owned(g, i, 1) + ' trophies'];
      if (g.longest === i) bits.push('longest chain');
      if (g.army === i) bits.push('most timeouts');
      const aw = q => q.dev.concat(q.nd).filter(d => VPC.includes(d)).length; if (aw(r.q)) bits.push(aw(r.q) + ' awards');
      return `<div class="cb-sr${r.i === g.winner ? ' w' : ''}" style="--c:${r.q.col}"><span class="cb-rk">${k + 1}</span><b>${esc(r.q.name)}${r.i === my ? ' (you)' : ''}</b><small>${bits.join(', ')}</small><em>${r.pts}</em></div>`;
    }).join('');
    const conf = won ? Array.from({ length: 28 }, (x, k) => `<i style="left:${(k * 37) % 100}%;background:${['#f3cf5e', '#e5383b', '#3a86ff', '#2dc653', '#fff'][k % 5]};animation-delay:${(k % 7) * 0.18}s;animation-duration:${2 + (k % 5) * 0.4}s"></i>`).join('') : '';
    return `<div class="cb-end ${won ? 'won' : spec ? 'spec' : 'lost'}"><div class="cb-conf2">${conf}</div><div class="cb-ec"><div class="cb-et">${spec ? esc(w.name) + ' WINS' : won ? 'YOU WON!' : 'YOU LOST'}</div><div class="cb-es">${won ? 'Championship ' + esc(w.name) + '. ' + vpAll(g, g.winner) + ' points.' : esc(w.name) + ' won with ' + vpAll(g, g.winner) + ' points.'}</div><div class="cb-st2">${rows}</div><div class="cb-eb">${ST.role === 'host' ? '<button class="cb-b big" data-do="rematch">Rematch</button>' : '<span class="cb-sub">Waiting for the host to rematch</span>'}<button class="cb-b" data-do="leave">Leave room</button></div></div></div>`;
  }
  // the whole screen is the court
  function floorSVG() {
    const v = window.innerHeight > window.innerWidth, W = v ? 500 : 940, H = v ? 940 : 500, ln = 'fill="none" stroke="#f6f0e0" stroke-opacity=".8" stroke-width="3.2"';
    const court = `<rect x="10" y="10" width="920" height="480" ${ln}/><line x1="470" y1="10" x2="470" y2="490" ${ln}/><circle cx="470" cy="250" r="62" ${ln}/><circle cx="470" cy="250" r="22" ${ln}/>
      <rect x="10" y="170" width="190" height="160" fill="rgba(120,60,20,.22)" ${ln.replace('fill="none"', '')}/><rect x="930" y="170" width="-190" height="160" transform="translate(0 0)" fill="none" stroke="none"/><rect x="740" y="170" width="190" height="160" fill="rgba(120,60,20,.22)" ${ln.replace('fill="none"', '')}/>
      <path d="M200 190A62 62 0 0 1 200 310" ${ln}/><path d="M740 190A62 62 0 0 0 740 310" ${ln}/>
      <path d="M10 62H140A238 238 0 0 1 140 438H10" ${ln}/><path d="M930 62H800A238 238 0 0 0 800 438H930" ${ln}/>
      <line x1="46" y1="222" x2="46" y2="278" ${ln}/><circle cx="62" cy="250" r="9" ${ln}/><line x1="894" y1="222" x2="894" y2="278" ${ln}/><circle cx="878" cy="250" r="9" ${ln}/>`;
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs><pattern id="fw" width="52" height="52" patternUnits="userSpaceOnUse"><rect width="52" height="52" fill="#c9924e"/><path d="M0 13h52M0 26h52M0 39h52" stroke="#a9772f" stroke-width="1.4"/><path d="M16 0v13M36 13v13M9 26v13M42 39v13" stroke="#a9772f" stroke-width="1.1"/></pattern><radialGradient id="fv" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#fw)"/><g ${v ? 'transform="translate(500 0) rotate(90)"' : ''}>${court}</g><rect width="${W}" height="${H}" fill="url(#fv)"/></svg>`;
  }
  function hintHTML(g, my) {
    if (my === null || my === undefined || g.phase === 'over') return '<div class="cb-hint">&nbsp;</div>';
    const you = g.turn === my; let t = '';
    if (V.pend) t = 'Tap the green check on the board to place it, or the red X to cancel. Tap another glowing spot to move it.';
    else if (g.phase === 'setup') t = you ? (g.setup.step === 'jersey' ? 'Tap a glowing dot to place your jersey. It earns cards from the tiles touching it, so pick tiles with good numbers (6 and 8 roll most).' : 'Tap a glowing line next to your jersey to place a pass (road).') : 'Wait for your turn to place.';
    else if (g.phase === 'roll') t = you ? 'Tap ROLL. Every tile with the rolled number pays one card to each jersey touching it.' : '';
    else if (g.phase === 'main' && you) t = V.build ? 'Tap a glowing spot on the board, then Confirm.' : 'Spend cards to build: a Pass links your jerseys, a Jersey is +1 point, a Trophy upgrades a jersey for +2. Missing a card? Trade. Tap End turn when done.';
    else if (g.phase === 'robber' && you) t = 'Tap a tile to move the Defender there. That tile stops paying, and you steal a card.';
    else if (g.phase === 'discard' && g.disc && my in g.disc) t = 'A 7 was rolled and you hold too many cards. Pick cards to discard.';
    else if (g.phase === 'main' && !you) t = 'Waiting for ' + g.pl[g.turn].name + '. You can answer their trade offers.';
    return `<div class="cb-hint">${t || '&nbsp;'}</div>`;
  }
  function barHTML(g, my) {
    const me = g.pl[my]; if (!me || g.turn !== my) return '<div class="cb-bar"></div>';
    if (V.pend) return '';
    let h = '';
    if (g.phase === 'roll') h += `<button class="cb-b big" data-do="roll">ROLL <small style="font-size:11px;opacity:.6">space</small></button>`;
    if (g.free > 0) h += `<span class="cb-dv">Free passes: ${g.free}</span><button class="cb-b" data-do="freeDone">Done</button>`;
    if (g.phase === 'main') {
      const cc = o => RES.filter(r => o[r] > 0).map(r => `<span class="cb-cc">${o[r]}${face(r, 'cb-xs')}</span>`).join('');
      const out = k => (k === 'jersey' && owned(g, my, 0) >= 5) || (k === 'road' && roads(g, my) >= 15) || (k === 'trophy' && (owned(g, my, 1) >= 4 || owned(g, my, 0) === 0));
      // Pass, Jersey and Trophy are only a price list: you build by tapping a glowing spot on the board
      const b = (lab, k, ck, pt) => `<div class="cb-b cb-bb cb-ref${!out(k) && (can(me, COST[ck]) || (k === 'road' && g.free > 0)) ? '' : ' dim'}" title="${out(k) ? 'No pieces left' : ''}"><span>${lab}${pt ? ' +' + pt : ''}</span><span class="cb-cs">${cc(COST[ck])}</span></div>`;
      h += b('Pass', 'road', 'road', 0) + b('Jersey', 'jersey', 'jersey', 1) + b('Trophy', 'trophy', 'trophy', 2);
      h += `${g.opt.playbook === false ? '' : '<button class="cb-b cb-bb" data-do="buy" ' + (can(me, COST.dev) && g.deck && g.deck.length ? '' : 'disabled') + '><span>Playbook</span><span class="cb-cs">' + RES.filter(r => COST.dev[r]).map(r => '<span class="cb-cc">1' + face(r, 'cb-xs') + '</span>').join('') + '</span></button>'}<button class="cb-b" data-do="trade">Trade</button><button class="cb-b end" data-do="end">End turn</button>`;
    }
    return `<div class="cb-bar">${h}</div>`;
  }
  function offerHTML(g, my) {
    const o = g.offer; if (!o) return '';
    const from = g.pl[o.from];
    if (o.from === my) {
      const rows = g.pl.map((p, k) => {
        if (k === my) return '';
        const st = o.resp[k];
        if (st === 'y') return `<div class="cb-or"><b>${esc(p.name)}</b> accepts <button class="cb-b sm" data-do="confirm" data-w="${k}">Trade</button></div>`;
        if (st === 'c') { const c = o.ctr[k]; return `<div class="cb-or"><b>${esc(p.name)}</b> counters: you give ${chips(c.get)} you get ${chips(c.give)} <button class="cb-b sm" data-do="confirm" data-w="${k}">Accept</button></div>`; }
        return `<div class="cb-or"><b>${esc(p.name)}</b> ${st === 'n' ? 'declined' : 'thinking'}</div>`;
      }).join('');
      return `<div class="cb-offer"><div>Your offer: give ${chips(o.give)} get ${chips(o.get)}</div>${rows}<button class="cb-b sm" data-do="cancelOffer">Cancel</button></div>`;
    }
    const me = g.pl[my]; if (!me) return '';
    const st = o.resp[my], afford = RES.every(r => me.res[r] >= o.get[r]);
    return `<div class="cb-offer"><div><b>${esc(from.name)}</b> offers ${chips(o.give)} for your ${chips(o.get)}</div>${st === 'y' ? '<div class="cb-or">You accepted</div>' : st === 'c' ? '<div class="cb-or">Counter sent</div>' : `<button class="cb-b sm" data-do="resp" data-ok="1" ${afford ? '' : 'disabled'}>Accept</button>`}<button class="cb-b sm" data-do="resp" data-ok="0">Decline</button><button class="cb-b sm" data-do="counterOpen">Counter</button></div>`;
  }
  const stepper = (side, r, val, max) => `<div class="cb-st"><button data-do="step" data-s="${side}" data-r="${r}" data-d="-1">-</button><b>${val}</b><button data-do="step" data-s="${side}" data-r="${r}" data-d="1" ${val >= max ? 'disabled' : ''}>+</button></div>`;
  function modalHTML(g, my) {
    const me = g.pl[my]; if (!me) return '';
    let body = '';
    if (g.phase === 'discard' && g.disc && my in g.disc) {
      const need = g.disc[my], got = sumOf(V.dc);
      body = `<h3>Discard ${need} (${got})</h3>${RES.map(r => `<div class="cb-mr">${face(r, 'cb-mini')}<span>${PL[r].n} (${me.res[r]})</span>${stepper('d', r, V.dc[r], me.res[r])}</div>`).join('')}<button class="cb-b big" data-do="discard" ${got === need ? '' : 'disabled'}>Discard</button>`;
    } else if (g.phase === 'steal' && g.turn === my) {
      body = `<h3>Steal from</h3>${g.vic.map(k => `<button class="cb-b big" data-do="steal" data-p="${k}">${esc(g.pl[k].name)} (${total(g.pl[k])})</button>`).join('')}`;
    } else if (V.modal === 'trade') {
      const tabs = `<div class="cb-tabs"><button class="${V.tab === 'b' ? 'on' : ''}" data-do="tab" data-t="b">Bank</button><button class="${V.tab === 'p' ? 'on' : ''}" data-do="tab" data-t="p">Players</button></div>`;
      if (V.tab === 'b') {
        const ok = V.bg && V.br && V.bg !== V.br && me.res[V.bg] >= ratio(g, my, V.bg) && g.bank[V.br] > 0;
        body = `<h3>Trade</h3>${tabs}<p>Give</p><div class="cb-rr">${RES.map(r => `<button class="cb-rb${V.bg === r ? ' on' : ''}" data-do="bg" data-r="${r}" ${me.res[r] >= ratio(g, my, r) ? '' : 'disabled'}>${face(r, 'cb-mini')}<small>${ratio(g, my, r)}:1</small></button>`).join('')}</div><p>Get</p><div class="cb-rr">${RES.map(r => `<button class="cb-rb${V.br === r ? ' on' : ''}" data-do="br" data-r="${r}" ${g.bank[r] > 0 ? '' : 'disabled'}>${face(r, 'cb-mini')}</button>`).join('')}</div><button class="cb-b big" data-do="bank" ${ok ? '' : 'disabled'}>Trade</button>`;
      } else {
        const ok = sumOf(V.tg) > 0 && sumOf(V.tr) > 0 && RES.every(r => V.tg[r] <= me.res[r]);
        body = `<h3>${V.cm ? 'Counter' : 'Offer'}</h3>${V.cm ? '' : tabs}<div class="cb-mr cb-hd"><span></span><span>You give</span><span>You get</span></div>${RES.map(r => `<div class="cb-mr">${face(r, 'cb-mini')}<span>${PL[r].n}</span>${stepper('g', r, V.tg[r], me.res[r])}${stepper('r', r, V.tr[r], 9)}</div>`).join('')}<button class="cb-b big" data-do="${V.cm ? 'counter' : 'offer'}" ${ok ? '' : 'disabled'}>${V.cm ? 'Send counter' : 'Offer to all'}</button>`;
      }
    } else if (V.modal === 'pick') {
      body = `<h3>Draft Pick: take 2 (${V.pk.length}/2)</h3><div class="cb-rr">${RES.map(r => `<button class="cb-rb" data-do="pickres" data-r="${r}" ${V.pk.length < 2 && g.bank[r] > 0 ? '' : 'disabled'}>${face(r, 'cb-mini')}</button>`).join('')}</div><div>${V.pk.map(r => PL[r].n).join(', ')}</div><button class="cb-b big" data-do="pickok" ${V.pk.length === 2 ? '' : 'disabled'}>Take</button><button class="cb-b" data-do="pickclr">Clear</button>`;
    } else if (V.modal === 'take') {
      body = `<h3>Takeover: name a card</h3><div class="cb-rr">${RES.map(r => `<button class="cb-rb" data-do="takeres" data-r="${r}">${face(r, 'cb-mini')}</button>`).join('')}</div>`;
    }
    if (!body) return '';
    const closable = V.modal && !(g.phase === 'discard' || g.phase === 'steal');
    return `<div class="cb-modal"><div class="cb-mb">${body}${closable ? '<button class="cb-x" data-do="close">Close</button>' : ''}</div></div>`;
  }
  function homeHTML() {
    const h = lsGet('cb_host'), gs = lsGet('cb_guest'), nm = ST.name || localStorage.getItem('cb_name') || '';
    return `<div class="cb-home"><h2>COURT BUILDER</h2><p class="cb-sub">2 to 4 players online. LeBron, Curry, KD, Harden, Westbrook.</p>
      <input id="cb-name" maxlength="14" placeholder="Your name" value="${esc(nm)}">
      <div class="cb-sub">Play vs CPU</div>
      <div class="cb-join cb-lvl">${['easy', 'medium', 'hard'].map(l => `<button class="cb-b${(localStorage.getItem('cb_cpu') || 'medium') === l ? ' on' : ''}" data-do="lvl" data-l="${l}">${l.charAt(0).toUpperCase() + l.slice(1)}</button>`).join('')}</div>
      <div class="cb-join"><button class="cb-b big" data-do="solo" data-n="1">1v1</button><button class="cb-b big" data-do="solo" data-n="2">3 players</button><button class="cb-b big" data-do="solo" data-n="3">4 players</button></div>
      <button class="cb-b big" data-do="create">Create room</button>
      <div class="cb-join"><input id="cb-code" maxlength="4" placeholder="CODE" value="${esc((ST.pre || '').toUpperCase())}"><button class="cb-b big" data-do="join">Join</button></div>
      <div class="cb-how"><b>How to win</b><ol><li>Place 2 jerseys and 2 passes.</li><li>Each turn, roll. Tiles with that number pay you cards (the five stars).</li><li>Spend cards to build passes, jerseys and trophies.</li><li>First to the point goal wins: jersey 1, trophy 2.</li></ol></div>
      ${(() => { const st = lsGet('cb_stats'); return st ? `<p class="cb-sub">Your record: ${st.w} wins, ${st.g - st.w} losses</p>` : ''; })()}
      ${h && h.g ? `<button class="cb-b" data-do="resume">Resume your room ${esc(h.code)}</button>` : ''}
      ${gs ? `<button class="cb-b" data-do="rejoin">Rejoin room ${esc(gs.code)}</button>` : ''}
      <details class="cb-rules"><summary>Costs</summary><p>Pass: LeBron + Curry<br>Jersey: LeBron + Curry + KD + Harden<br>Trophy: 2 Harden + 3 Westbrook<br>Playbook: KD + Harden + Westbrook<br>Jersey 1 point, Trophy 2, Chain 5+ gives 2, 3+ Timeouts gives 2. The host sets the point goal.</p></details></div>`;
  }
  function optsHTML(g, host) {
    const o = Object.assign({}, DEF, g.opt || {});
    const rows = [['vp', 'Victory points', o.vp], ['dice', 'Dice', o.dice === 'balanced' ? 'Balanced' : 'Random'], ['timer', 'Turn timer', o.timer ? o.timer + 's' : 'Off'], ['limit', 'Discard limit', o.limit], ['friendly', 'Friendly Defender', o.friendly ? 'On' : 'Off'], ['cpu', 'CPU level', o.cpu.charAt(0).toUpperCase() + o.cpu.slice(1)], ['maxp', 'Max players', o.maxp], ['map', 'Map', o.map === 'balanced' ? 'Balanced' : 'Random'], ['start', 'Starting cards', o.start === 'none' ? 'None' : o.start], ['trading', 'Player trading', o.trading ? 'On' : 'Off'], ['playbook', 'Playbook cards', o.playbook ? 'On' : 'Off']];
    return `<div class="cb-opts">${rows.map(r => host ? `<button class="cb-o" data-do="opt" data-k="${r[0]}"><span>${r[1]}</span><b>${r[2]}</b></button>` : `<div class="cb-o"><span>${r[1]}</span><b>${r[2]}</b></div>`).join('')}</div>`;
  }
  function lobbyHTML(g) {
    const host = ST.role === 'host';
    return `<div class="cb-home"><p class="cb-sub">${ST.net && ST.net.up ? 'Room code. Friends type it under Join.' : 'Connecting...'}</p><div class="cb-code" data-do="copycode">${esc(ST.code)}<small>tap to copy</small></div>
      <button class="cb-b" data-do="copy">Copy invite link</button>
      <div class="cb-pl">${g.pl.map(p => `<div class="cb-p on" style="--c:${p.col}"><b>${esc(p.name)}</b><span class="cb-rdy ${p.rdy || p.bot ? 'y' : ''}">${p.rdy || p.bot ? 'READY' : 'NOT READY'}</span></div>`).join('')}</div>
      ${ST.seat !== null && ST.seat !== undefined && g.pl[ST.role === 'host' ? ST.hostSeat : ST.seat] ? `<button class="cb-b big" data-do="ready">${g.pl[ST.role === 'host' ? ST.hostSeat : ST.seat].rdy ? 'Not ready' : 'Ready up'}</button>` : ''}
      ${host ? `<div class="cb-join"><button class="cb-b" data-do="addbot" ${g.pl.length < (g.opt.maxp || 4) ? '' : 'disabled'}>Add CPU</button>${g.pl.some(p => p.bot) ? '<button class="cb-b" data-do="rmbot">Remove CPU</button>' : ''}</div>` : ''}
      ${optsHTML(g, host)}
      ${host ? `<button class="cb-b big" data-do="start" ${g.pl.length >= 2 && g.pl.every(q => q.rdy || q.bot) ? '' : 'disabled'}>Start (${g.pl.filter(q => q.rdy || q.bot).length}/${g.pl.length} ready)</button>` : '<p class="cb-sub">Waiting for everyone to ready up, then the host starts</p>'}
      <button class="cb-b sm" data-do="leave">Leave</button></div>`;
  }
  let SN = null;
  function sounds(g) {
    const p = (n) => { try { if (window.SFX) window.SFX.play(n); } catch (e) { /* silent */ } };
    const cnt = x => Object.keys(x.jer).length + Object.keys(x.jer).filter(v => x.jer[v].c).length + Object.keys(x.rd).length;
    const now = g && g.phase !== 'lobby' ? { d: g.dice.join(), ph: g.phase, t: g.turn, n: cnt(g), c: g.chat.length, w: g.winner } : null;
    if (now && SN) {
      if (now.d !== SN.d && g.dice[0]) p(g.dice[0] + g.dice[1] === 7 ? 'whistle' : 'dribble');
      else if (now.ph === 'robber' && SN.ph !== 'robber') p('buzzer');
      else if (now.n > SN.n) p(Object.keys(g.jer).some(v => g.jer[v].c) && now.n - SN.n === 1 ? 'dunk' : 'swish');
      else if (now.t !== SN.t && now.t === mySeat()) p('chime');
      else if (now.c > SN.c) p('tick');
      if (now.ph === 'over' && SN.ph !== 'over') { p(g.winner === mySeat() ? 'win' : 'lose'); if (mySeat() !== null && mySeat() !== undefined) stat(g.winner === mySeat()); }
    }
    const my = mySeat(), me = g && g.pl && g.pl[my];
    if (now && me && me.res) {
      const res = Object.assign({}, me.res);
      if (SN && SN.res && SN.d !== undefined && g.phase !== 'setup') {
        const gain = RES.filter(r => res[r] > SN.res[r]).map(r => '+' + (res[r] - SN.res[r]) + ' ' + PL[r].n);
        if (gain.length && now.d !== SN.d) {
          UI.toast(gain.join('  ')); p('coin');
          const sum = g.dice[0] + g.dice[1], left = {}; RES.forEach(r => { left[r] = Math.max(0, res[r] - SN.res[r]); });
          const fl = [];
          g.hx.forEach((h, hi) => { if (h.n !== sum || hi === g.rob || h.t === 'D') return; HX[hi].v.forEach(v => { const j = g.jer[v]; if (j && j.p === my) for (let q = 0; q < (j.c ? 2 : 1); q++) if (left[h.t] > 0) { left[h.t]--; fl.push({ r: h.t, h: hi }); } }); });
          V.fly = fl;
        }
      }
      now.res = res;
    }
    SN = now;
  }
  function render() {
    const root = document.getElementById('cb-main'); if (!root) return;
    if (V.pend && (!ST.g || ST.g.turn !== mySeat() || ST.g.phase === 'over')) V.pend = null;
    if (V.cf && !ST.g) V.cf = null;
    sounds(ST.g);
    const wrap = document.getElementById('cb-chatwrap'), g = ST.g, fs = !!(g && g.phase !== 'lobby');
    document.getElementById('cb-root').classList.toggle('cb-fs', fs); document.getElementById('cb-root').classList.toggle('cb-arena', fs); document.body.classList.toggle('cb-lock', fs);
    wrap.classList.toggle('drawer', fs); wrap.classList.toggle('open', fs && !!V.chatOpen);
    if (!g) {
      root.innerHTML = ST.role === 'guest' ? `<div class="cb-home"><h2>Joining ${esc(ST.code)}</h2><p class="cb-sub">${ST.net && ST.net.up ? 'Looking for the host' : 'Connecting...'}</p><button class="cb-b sm" data-do="leave">Cancel</button></div>` : homeHTML();
      wrap.style.display = 'none'; return;
    }
    wrap.style.display = '';
    if (g.phase === 'lobby') { V.seen = {}; V.seenOn = false; V.sd = undefined; V.lastRob = undefined; V.eseen = undefined; root.innerHTML = lobbyHTML(g); drawChat(); return; }
    const my = mySeat();
    const d = g.dice, ds = d.join(), rolled = V.sd !== undefined && V.sd !== ds && d[0], dice = d[0] ? `<span class="cb-die${rolled ? ' cb-roll' : ''}">${'\u2680\u2681\u2682\u2683\u2684\u2685'[d[0] - 1]}</span><span class="cb-die${rolled ? ' cb-roll' : ''}">${'\u2680\u2681\u2682\u2683\u2684\u2685'[d[1] - 1]}</span>` : ''; V.sd = ds;
    root.innerHTML = `<div class="cb-floor">${floorSVG()}</div><div class="cb-tb"><span class="cb-rc" data-do="copycode">Room ${esc(ST.code)}</span><span class="cb-tbs"><b>GOAL ${g.opt.vp} pts</b> | Jersey 1 | Trophy 2 | Chain 2 | Timeouts 2</span><button class="cb-b sm" data-do="snd" id="cb-snd">${window.SFX && window.SFX.on === false ? 'Sound off' : 'Sound on'}</button><button class="cb-b sm" data-do="chattog">Chat <i id="cb-ub"></i></button><button class="cb-b sm" data-do="leave">Leave</button></div>${playersBar(g, my)}<div class="cb-pr"><span>${ST.spec ? 'Spectating | ' : ''}${status(g, my)}</span><span id="cb-t"></span></div>${hintHTML(g, my)}<div class="cb-bw">${boardSVG(g, my)}${offerHTML(g, my)}<div class="cb-dbig">${dice}${d[0] ? '<small>' + (d[0] + d[1]) + '</small>' : ''}</div></div>${barHTML(g, my)}${handHTML(g, my)}${g.phase === 'over' ? endHTML(g, my) : ''}${my !== null && my !== undefined ? modalHTML(g, my) : ''}`;
    V.seenOn = true; drawChat(); tickTimer();
    if (V.cf) root.insertAdjacentHTML('beforeend', cfHTML());
    runFly(); runEv();
  }
  function announce(text) {
    const el = document.createElement('div'); el.className = 'cb-ann'; el.textContent = text; document.body.appendChild(el); setTimeout(() => el.remove(), 2000);
  }
  const anchorEl = (seat, my) => (seat === my ? document.querySelector('.cb-fan') : document.querySelector('.cb-p[data-i="' + seat + '"]'));
  const ctr = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  function flyOne(a, b, r, delay) {
    const el = document.createElement('div'); el.className = 'cb-fly' + (r ? '' : ' back'); el.style.left = (a.x - 22) + 'px'; el.style.top = (a.y - 28) + 'px';
    if (r) { el.style.borderColor = PL[r].col; el.innerHTML = face(r, 'cb-flyimg'); } else el.innerHTML = '<span>🏀</span>';
    document.body.appendChild(el);
    if (!el.animate) { setTimeout(() => el.remove(), 800); return; }
    const an = el.animate([
      { transform: 'translate(0,0) scale(.7) rotate(-8deg)', opacity: 0 },
      { offset: 0.18, transform: 'translate(0,-14px) scale(1.15)', opacity: 1 },
      { transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px) scale(.6) rotate(10deg)', opacity: 0.95 }
    ], { duration: 800, delay, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'both' });
    an.onfinish = () => el.remove();
  }
  function runEv() {
    const g = ST.g; if (!g) return;
    if (V.eseen === undefined) { V.eseen = g.eid || 0; }
    // the Defender hops to its new tile
    const pm = V.pawnMove; V.pawnMove = null;
    const pw = document.getElementById('cb-pawn');
    if (pm && pw && pw.animate) pw.animate([{ transform: 'translate(' + pm.dx + 'px,' + pm.dy + 'px)' }, { offset: 0.5, transform: 'translate(' + pm.dx / 2 + 'px,' + (pm.dy / 2 - 34) + 'px) scale(1.25)' }, { transform: 'translate(0,0)' }], { duration: 750, easing: 'ease-in-out' });
    if (!g.ev || g.ev.id <= V.eseen) return;
    V.eseen = g.ev.id;
    const e = g.ev, my = mySeat(), nm = i => (g.pl[i] ? g.pl[i].name : '?');
    if (e.k === 'steal') {
      const a = anchorEl(e.from, my), b = anchorEl(e.to, my);
      if (a && b) flyOne(ctr(a), ctr(b), e.from === my || e.to === my ? e.r : null, 0);
    } else if (e.k === 'trade') {
      const a = anchorEl(e.a, my), b = anchorEl(e.b, my); if (!a || !b) return;
      let k = 0; RES.forEach(r => { for (let n = 0; n < Math.min(3, e.give[r] | 0); n++) flyOne(ctr(a), ctr(b), r, 120 * k++); for (let n = 0; n < Math.min(3, e.get[r] | 0); n++) flyOne(ctr(b), ctr(a), r, 120 * k++); });
    } else if (e.k === 'bank') {
      const a = anchorEl(e.who, my), bd = document.querySelector('.cb-board'); if (!a || !bd) return;
      const c = ctr(bd); for (let n = 0; n < Math.min(4, e.n); n++) flyOne(ctr(a), c, e.give, 110 * n);
      flyOne(c, ctr(a), e.get, 110 * Math.min(4, e.n) + 250);
    } else if (e.k === 'play') announce(nm(e.who) + ' played ' + (DEV[e.c] ? DEV[e.c].n : 'a card'));
    else if (e.k === 'seven') announce('SEVEN! Defender time');
  }
  // cards lift off the tile that paid you and fly into your hand
  function runFly() {
    const f = V.fly; V.fly = null; if (!f || !f.length) return;
    const svg = document.querySelector('.cb-board'); if (!svg || !svg.getScreenCTM) return;
    const m = svg.getScreenCTM(); if (!m) return;
    f.forEach((it, k) => {
      const tgt = document.querySelector('.cb-card[data-r="' + it.r + '"]'); if (!tgt || !tgt.animate) return;
      const H = HX[it.h], x = H.x * m.a + m.e, y = H.y * m.d + m.f, tr = tgt.getBoundingClientRect(), tx = tr.left + tr.width / 2, ty = tr.top + tr.height / 2;
      const el = document.createElement('div'); el.className = 'cb-fly'; el.style.left = (x - 22) + 'px'; el.style.top = (y - 28) + 'px'; el.style.borderColor = PL[it.r].col; el.innerHTML = face(it.r, 'cb-flyimg');
      document.body.appendChild(el);
      const a = el.animate([
        { transform: 'translate(0,0) scale(.7) rotate(-8deg)', opacity: 0 },
        { offset: 0.18, transform: 'translate(0,-16px) scale(1.15) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + (tx - x) + 'px,' + (ty - y) + 'px) scale(.6) rotate(10deg)', opacity: 0.95 }
      ], { duration: 850, delay: k * 140, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'both' });
      a.onfinish = () => { el.remove(); const t2 = document.querySelector('.cb-card[data-r="' + it.r + '"]'); if (t2) { t2.classList.remove('cb-bump'); void t2.offsetWidth; t2.classList.add('cb-bump'); } };
    });
  }
  function drawChat() {
    const el = document.getElementById('cb-log'), g = ST.g; if (!el || !g || !g.chat) return;
    V.ct = V.ct || 'chat'; V.cseen = V.cseen || { chat: 0, log: 0 };
    const my = mySeat(), chatL = g.chat.filter(c => c.p >= 0), logL = g.chat.filter(c => c.p < 0);
    const cur = V.ct === 'chat' ? chatL : logL;
    const fsM = document.getElementById('cb-root').classList.contains('cb-fs');
    if (V.chatOpen || !fsM) V.cseen[V.ct] = cur.length;
    const html = V.ct === 'chat'
      ? (chatL.slice(-50).map(c => { const pl = g.pl[c.p], mine = c.p === my; return `<div class="cb-m${mine ? ' me' : ''}"><b style="color:${pl ? pl.col : '#fff'}">${esc(pl ? pl.name : '?')}</b><span>${esc(c.t)}</span></div>`; }).join('') || '<div class="cb-ev">No messages yet. Tap a quick reply below.</div>')
      : logL.slice(-60).map(c => `<div class="cb-ev">${esc(c.t)}</div>`).join('');
    if (el.getAttribute('data-h') !== html) {
      const near = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      el.innerHTML = html; el.setAttribute('data-h', html); if (near || !el.getAttribute('data-i')) { el.scrollTop = el.scrollHeight; el.setAttribute('data-i', '1'); }
    }
    document.querySelectorAll('.cb-ct button').forEach(b => b.classList.toggle('on', b.getAttribute('data-t') === V.ct));
    const ub = document.getElementById('cb-ub'); if (ub) { const n = (chatL.length - V.cseen.chat) + (logL.length - V.cseen.log > 0 && false ? 1 : 0); ub.textContent = n > 0 ? n : ''; }
    const u1 = document.getElementById('cb-u1'), u2 = document.getElementById('cb-u2');
    if (u1) { const n = chatL.length - V.cseen.chat; u1.textContent = n > 0 ? n : ''; }
    if (u2) { const n = logL.length - V.cseen.log; u2.textContent = n > 0 ? n : ''; }
  }
  function tickTimer() {
    const el = document.getElementById('cb-t'), g = ST.g; if (!el || !g || !g.dl || g.phase === 'over' || g.phase === 'lobby') { if (el) el.textContent = ''; return; }
    const s = Math.max(0, Math.ceil((g.dl - Date.now()) / 1000)); el.textContent = s + 's'; el.className = s < 15 ? 'low' : '';
  }

  // ---------- clicks ----------
  function ask(msg, fn) { V.cf = { msg, fn }; render(); }
  function onClick(e) {
    const t = e.target.closest('[data-do],[data-v],[data-e],[data-h]'); if (!t) return;
    const g = ST.g, my = mySeat(), D = t.dataset;
    if (D.v !== undefined) { V.pend = { k: D.k, id: +D.v }; render(); return; }
    if (D.e !== undefined) { V.pend = { k: 'road', id: +D.e }; render(); return; }
    if (D.h !== undefined) { V.pend = { k: 'robber', id: +D.h }; render(); return; }
    const r = D.r;
    switch (D.do) {
      case 'create': { const n = (document.getElementById('cb-name').value || 'Player').trim().slice(0, 14) || 'Player'; try { localStorage.setItem('cb_name', n); } catch (x) { /* private */ } startHost(n, newCode()); break; }
      case 'join': {
        const n = (document.getElementById('cb-name').value || 'Player').trim().slice(0, 14) || 'Player', c = document.getElementById('cb-code').value.trim().toUpperCase();
        if (c.length !== 4) { UI.toast('Enter the 4 letter code'); break; }
        try { localStorage.setItem('cb_name', n); } catch (x) { /* private */ }
        startGuest(n, c); break;
      }
      case 'resume': { const s = lsGet('cb_host'); if (s && s.g) resumeHost(s); break; }
      case 'rejoin': { const s = lsGet('cb_guest'); if (s) startGuest(s.name, s.code, s.tok); break; }
      case 'leave': if (ST.g) ask('Leave the room?', leave); else leave(); break;
      case 'cfyes': { const q = V.cf; V.cf = null; render(); if (q) q.fn(); break; }
      case 'cfno': V.cf = null; render(); break;
      case 'copycode': try { navigator.clipboard.writeText(ST.code); UI.toast('Code ' + ST.code + ' copied'); } catch (x) { UI.toast('Code ' + ST.code); } break;
      case 'copy': { const u = location.origin + location.pathname + '#/catan/' + ST.code; try { navigator.clipboard.writeText(u); UI.toast('Link copied'); } catch (x) { UI.toast(u); } break; }
      case 'start': startGame(); break;
      case 'rematch': if (ST.role === 'host' && g.phase === 'over') { ST.g = { v: g.v + 1, phase: 'lobby', pl: g.pl.map(q => ({ name: q.name, col: q.col, bot: q.bot, rdy: !!q.bot })), chat: g.chat, opt: g.opt, hs: ST.hostSeat, ep: g.ep || 0 }; commit(); } break;
      case 'addbot': if (ST.role === 'host' && ST.g.phase === 'lobby' && ST.g.pl.length < (ST.g.opt.maxp || 4)) { addBot(); commit(); } break;
      case 'rmbot': if (ST.role === 'host' && ST.g.phase === 'lobby') { const k = ST.g.pl.map(p => !!p.bot).lastIndexOf(true); if (k > 0) { ST.g.pl.splice(k, 1); ST.toks.splice(k, 1); ST.g.v++; commit(); } } break;
      case 'solo': { const n = (document.getElementById('cb-name').value || 'Player').trim().slice(0, 14) || 'Player'; try { localStorage.setItem('cb_name', n); } catch (x) { /* private */ } startHost(n, newCode()); ST.g.opt.cpu = localStorage.getItem('cb_cpu') || 'medium'; ST.g.pl[0].rdy = true; for (let q = 0; q < Math.max(1, Math.min(3, +D.n || 3)); q++) addBot(); autoOpts(ST.g); startGame(); break; }
      case 'place': {
        const q = V.pend; V.pend = null; if (!q) break;
        if (q.k === 'road') { if (!(g.free > 1)) V.build = null; doAct({ a: 'road', e: q.id }); }
        else if (q.k === 'robber') doAct({ a: 'robber', h: q.id });
        else { V.build = null; doAct({ a: q.k, v: q.id }); }
        break;
      }
      case 'unplace': V.pend = null; render(); break;
      case 'lvl': try { localStorage.setItem('cb_cpu', D.l); } catch (x) { /* private */ } render(); break;
      case 'ready': doAct({ a: 'ready' }); break;
      case 'roll': doAct({ a: 'roll' }); break;
      case 'opt': if (ST.role === 'host' && ST.g.phase === 'lobby' && OPTS[D.k]) { const o = ST.g.opt = Object.assign({}, DEF, ST.g.opt || {}), L = OPTS[D.k]; let ix = L.indexOf(o[D.k]); for (let q = 0; q < L.length; q++) { ix = (ix + 1) % L.length; if (D.k !== 'maxp' || L[ix] >= ST.g.pl.length) break; } o[D.k] = L[ix]; if (D.k === 'vp' || D.k === 'limit' || D.k === 'friendly') o.man = Object.assign({}, o.man, { [D.k]: 1 }); ST.g.v++; commit(); } break;
      case 'build': V.build = V.build === D.k ? null : D.k; render(); break;
      case 'buy': ask('Buy a Playbook card?', () => doAct({ a: 'buy' })); break;
      case 'end': ask('End your turn?', () => { V.build = null; doAct({ a: 'end' }); }); break;
      case 'freeDone': doAct({ a: 'freeDone' }); break;
      case 'trade': V.modal = 'trade'; V.tab = 'b'; V.cm = false; V.tg = zero(); V.tr = zero(); V.bg = V.br = null; render(); break;
      case 'close': V.modal = null; render(); break;
      case 'tab': V.tab = D.t; render(); break;
      case 'bg': V.bg = r; render(); break;
      case 'br': V.br = r; render(); break;
      case 'bank': { const bg = V.bg, br = V.br; ask('Trade ' + ratio(g, my, bg) + ' ' + PL[bg].n + ' for 1 ' + PL[br].n + '?', () => { doAct({ a: 'bank', give: bg, get: br }); V.bg = V.br = null; V.modal = null; render(); }); break; }
      case 'step': {
        const o = D.s === 'g' ? V.tg : D.s === 'r' ? V.tr : V.dc, me = g.pl[my], lim = D.s === 'r' ? 9 : me.res[r];
        o[r] = Math.max(0, Math.min(lim, o[r] + (+D.d))); render(); break;
      }
      case 'offer': ask('Send this offer to everyone?', () => { doAct({ a: 'offer', give: V.tg, get: V.tr }); V.modal = null; render(); }); break;
      case 'counterOpen': { const o = g.offer; V.modal = 'trade'; V.tab = 'p'; V.cm = true; V.tg = Object.assign(zero(), o.get); V.tr = Object.assign(zero(), o.give); render(); break; }
      case 'counter': ask('Send this counter offer?', () => { doAct({ a: 'counter', give: V.tg, get: V.tr }); V.modal = null; V.cm = false; render(); }); break;
      case 'cancelOffer': doAct({ a: 'cancelOffer' }); break;
      case 'resp': { const ok = D.ok === '1'; if (ok) ask('Accept this trade?', () => doAct({ a: 'resp', ok: true })); else doAct({ a: 'resp', ok: false }); break; }
      case 'confirm': { const w = +D.w; ask('Trade with ' + g.pl[w].name + '?', () => doAct({ a: 'confirm', with: w })); break; }
      case 'discard': { const dc = Object.assign({}, V.dc); ask('Discard these cards?', () => { doAct({ a: 'discard', res: dc }); V.dc = zero(); }); break; }
      case 'steal': { const k = +D.p; ask('Steal from ' + g.pl[k].name + '?', () => doAct({ a: 'steal', p: k })); break; }
      case 'play': {
        if (D.c === 'pick') { V.modal = 'pick'; V.pk = []; render(); }
        else if (D.c === 'take') { V.modal = 'take'; render(); }
        else { const c = D.c; ask('Play ' + DEV[c].n + '? ' + DEV[c].d + '.', () => doAct({ a: 'play', c })); }
        break;
      }
      case 'pickres': if (V.pk.length < 2) V.pk.push(r); render(); break;
      case 'pickclr': V.pk = []; render(); break;
      case 'pickok': { const x = V.pk[0], y = V.pk[1]; ask('Take ' + PL[x].n + ' and ' + PL[y].n + '?', () => { doAct({ a: 'play', c: 'pick', x, y }); V.modal = null; V.pk = []; render(); }); break; }
      case 'takeres': ask('Take every ' + PL[r].n + ' card from the other players?', () => { doAct({ a: 'play', c: 'take', r }); V.modal = null; render(); }); break;
      case 'chat': sendChat(); break;
      case 'snd': { if (window.SFX) { window.SFX.set(!window.SFX.on); if (window.SFX.on) window.SFX.play('tick'); } t.textContent = window.SFX && window.SFX.on === false ? 'Sound off' : 'Sound on'; break; }
      case 'chattog': V.chatOpen = !V.chatOpen; render(); break;
      case 'quick': doAct({ a: 'chat', text: D.q }); break;
      case 'ctab': V.ct = D.t; V.cseen = V.cseen || {}; drawChat(); break;
    }
  }
  function sendChat() {
    const el = document.getElementById('cb-in'); if (!el) return;
    const t = el.value.trim(); el.value = ''; if (t) doAct({ a: 'chat', text: t });
  }

  // ---------- page ----------
  P.catan = function (app, arg) {
    app.innerHTML = `<div id="cb-root" class="cb"><div id="cb-main"></div><div id="cb-chatwrap" style="display:none"><div class="cb-ct"><button data-do="ctab" data-t="chat" class="on">Chat <i id="cb-u1"></i></button><button data-do="ctab" data-t="log">Game log <i id="cb-u2"></i></button></div><div id="cb-log"></div><div class="cb-qk">${['GG', 'Nice!', 'Trade?', 'Bucket!', 'Brick!', 'Ugh', 'Hurry up'].map(q => `<button data-do="quick" data-q="${q}">${q}</button>`).join('')}</div><div class="cb-ci"><input id="cb-in" maxlength="140" placeholder="Say something"><button class="cb-b sm" data-do="chat">Send</button></div></div></div>`;
    const root = document.getElementById('cb-root');
    root.addEventListener('click', onClick);
    root.querySelector('#cb-in').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
    ST.pre = /^[A-Za-z]{4}$/.test(arg || '') ? arg : '';
    if (!window.__cbKey) {
      window.__cbKey = 1;
      window.addEventListener('keydown', e => {
        if (!document.getElementById('cb-root') || !ST.g) return;
        const tag = (e.target && e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') return;
        const g = ST.g, my = mySeat();
        if (e.key === ' ' || e.code === 'Space') { if (g.phase === 'roll' && g.turn === my && !V.cf && !V.modal) { e.preventDefault(); doAct({ a: 'roll' }); } else if (V.cf) { e.preventDefault(); } }
        else if (e.key === 'Enter') { if (V.cf) { e.preventDefault(); const q = V.cf; V.cf = null; render(); q.fn(); } else if (V.pend) { e.preventDefault(); const q = V.pend; V.pend = null; if (q.k === 'road') { if (!(g.free > 1)) V.build = null; doAct({ a: 'road', e: q.id }); } else if (q.k === 'robber') doAct({ a: 'robber', h: q.id }); else { V.build = null; doAct({ a: q.k, v: q.id }); } } }
        else if (e.key === 'Escape') { if (V.cf) { V.cf = null; render(); } else if (V.pend) { V.pend = null; render(); } else if (V.modal && g.phase !== 'discard' && g.phase !== 'steal') { V.modal = null; render(); } }
      });
      window.addEventListener('keyup', e => { if ((e.key === ' ' || e.code === 'Space') && document.getElementById('cb-root') && ST.g && document.activeElement && document.activeElement.tagName === 'BUTTON') e.preventDefault(); });
    }
    if (!window.__cbRs) { window.__cbRs = 1; window.addEventListener('resize', () => { if (document.getElementById('cb-root') && ST.g && ST.g.phase !== 'lobby') render(); }); }
    if (!window.__cbHash) { window.__cbHash = 1; window.addEventListener('hashchange', () => { if (!/^#\/catan/.test(location.hash)) document.body.classList.remove('cb-lock'); }); }
    clearInterval(ST.timer); ST.miss = 0;
    ST.timer = setInterval(() => {
      if (!document.getElementById('cb-root')) { document.body.classList.remove('cb-lock'); if (++ST.miss >= 2) { clearInterval(ST.timer); closeNet(); ST.g = null; ST.role = null; } return; }
      ST.miss = 0; tickTimer();
      if (ST.role === 'host') { send({ t: 'beat' }); try { botStep(); } catch (e) { /* keep going */ } } else maybeTakeover();
      const g = ST.g;
      if (ST.role === 'host' && g && g.dl && g.phase !== 'lobby' && g.phase !== 'over' && Date.now() > g.dl) {
        try { autoMove(g); } catch (e) { /* keep going */ }
        g.dl = Date.now() + turnMs(g); g.v++; commit();
      } else if (ST.role === 'guest' && ST.net && ST.net.up) hello();
    }, 1000);
    if (ST.g && ST.net) render();   // came back to the page while still in a room
    else { ST.g = null; ST.role = null; render(); }
  };
  P.catan.navLabel = 'Court Builder';   // off the main menu; the top-bar Menu (GAME tab) still links here
  P.catan.navDesc = '2 to 4 players, an online board game';
})();
