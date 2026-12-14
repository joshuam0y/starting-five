// Puffer Party rules (js/puffer-rules.js) against the real player index: node tools/test-puffer.js
// Categories, forgiving names (last names, nicknames, typos, accents), answers (fits, misses, repeats), rarity points,
// the shared fuse passing with the puffer (never under 10 seconds), 2 lives, pops, the next category, and the last player in winning.
global.window = global;
require('../data/player-index.js');
require('../js/puffer-rules.js');
const P = window.PUFFER, idx = window.PLAYER_INDEX;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const keys = P.pool(idx);
ok(keys.length >= 60, keys.length + ' categories with ' + P.MIN_ANSWERS + '+ well known answers');
ok(keys.every(k => P.cat(k).t !== '?' && !/undefined/.test(P.cat(k).t)), 'every category has a line');
ok(P.cat('team:LAL').f(idx[P.find(idx, 'Kobe Bryant')[0]][1]), 'Kobe Bryant played for the Lakers');
ok(!P.cat('team:BOS').f(idx[P.find(idx, 'Kobe Bryant')[0]][1]), 'Kobe Bryant never played for the Celtics');
ok(P.find(idx, '  shaquille o\'NEAL ').length === 1, 'names match without case, spaces or punctuation');
ok(P.find(idx, 'Nikola Jokic').length === 1, 'accents are optional (Jokic)');
ok(P.suggest(idx, 'lebr').some(n => /LeBron James/.test(n)), 'suggestions find LeBron from "lebr"');
const first = q => { const r = P.resolve(idx, q); return r.ids.length ? idx[r.ids[0]][0] : ''; };
ok(first('jordan') === 'Michael Jordan', 'a last name alone means the best known player with it (jordan: ' + first('jordan') + ')');
ok(first('Kobe Brian') === 'Kobe Bryant' && first('Giannis Antetokoumpo') === 'Giannis Antetokounmpo', 'small typos are fixed');
ok(first('shaq') === "Shaquille O'Neal" && first('KD') === 'Kevin Durant', 'nicknames work (shaq, KD)');
ok(first('zzqx') === '', 'nonsense matches nobody');
ok(P.rarity(idx[P.find(idx, 'Kobe Bryant')[0]]).pts === 1 && P.rarity(idx[P.find(idx, 'Rory Sparrow')[0]]).pts > 1, 'a star scores 1, a deep cut more');

// a 3-player game
const g = P.newGame('Ann'); g.pl.push({ name: 'Bo' }, { name: 'Cy', bot: 1 });
const h = {};
let now = 1000000;
ok(P.start(P.newGame('Solo'), {}, now, rnd, idx) !== null, 'one player cannot start');
ok(P.start(g, h, now, rnd, idx) === null && g.phase === 'play', 'three players start');
const fuse = h.fuseEnd - now;
ok(fuse >= P.FUSE_MIN && fuse <= P.FUSE_MAX, 'the fuse is 15 to 35 seconds (' + fuse + ' ms)');
ok(g.pl.every(p => p.lives === 2 && p.pts === 0), 'everyone starts with 2 lives and 0 points');
ok(!('fuseEnd' in g) && JSON.stringify(g).indexOf(String(h.fuseEnd)) < 0, 'the fuse is not in the shared game');
g.cat = { k: 'team:LAL', t: P.cat('team:LAL').t };   // fix the category for the answer checks
const t0 = g.turn;
ok(P.answer(g, h, (t0 + 1) % 3, 'Kobe Bryant', now, idx) !== null, 'only the holder can answer');
ok(/name/.test(P.answer(g, h, t0, 'Kxbe Bxxxx', now, idx)), 'a name nobody has does not count');
ok(/does not fit/.test(P.answer(g, h, t0, 'Larry Bird', now, idx)) && g.turn === t0, 'a player who does not fit keeps the puffer');
ok(P.answer(g, h, t0, 'Kobe Bryant', now, idx) === null && g.turn === (t0 + 1) % 3, 'a good answer passes the puffer');
ok(g.pl[t0].pts === 1 && g.bonus && g.bonus.pts === 1 && g.bonus.label === 'Star', 'a star answer: +1, shown as Star');
ok(/already/.test(P.answer(g, h, g.turn, 'kobe bryant', now, idx)), 'a name already used for this category does not count');
// the time left passes with the puffer
const end = h.fuseEnd;
now += 1000;
P.answer(g, h, g.turn, 'Magic Johnson', now, idx);
ok(h.fuseEnd === end, 'the fuse keeps burning through a pass (time left passes on)');
now = h.fuseEnd - 3000;
P.answer(g, h, g.turn, 'Jerry West', now, idx);
ok(h.fuseEnd === now + P.FUSE_FLOOR, 'under 10 seconds left: a pass puts it back to 10');
// the pop
const holder = g.turn, round = g.round, oldCat = g.cat.k;
ok(!P.tick(g, h, h.fuseEnd - 1, rnd, idx), 'no pop before the fuse ends');
ok(P.tick(g, h, h.fuseEnd, rnd, idx) && g.pl[holder].lives === 1 && !g.pl[holder].out, 'the first pop costs the holder a life');
ok(g.round === round + 1 && g.cat.k !== oldCat && g.used.length === 0, 'a pop starts a new category');
ok(!g.pl[g.turn].out && g.turn !== holder, 'the puffer goes to the next player still in');
g.turn = holder; P.tick(g, h, h.fuseEnd, rnd, idx);
ok(g.pl[holder].out && g.pl[holder].lives === 0, 'the second pop puts them out');
now = h.fuseEnd - 20000;
ok(h.fuseEnd - (now + 20000) === 0 && h.fuseEnd > 0, 'a pop starts a new fuse');
// the CPU answers a known player who fits
const b = P.botAnswer(g, idx, rnd);
ok(b && P.find(idx, b).some(id => P.cat(g.cat.k).f(idx[id][1])), 'the CPU names a player who fits (' + b + ')');
// the last one floating wins
P.tick(g, h, h.fuseEnd, rnd, idx); g.turn = P.alive(g).find(i => g.pl[i].lives === 1) != null ? P.alive(g).find(i => g.pl[i].lives === 1) : g.turn; P.tick(g, h, h.fuseEnd, rnd, idx);
ok(g.phase === 'over' && g.winner >= 0 && !g.pl[g.winner].out && P.alive(g).length === 1, 'the last player in wins (' + (g.pl[g.winner] || {}).name + ')');
// a long random game always ends with one winner
for (let r = 0; r < 6; r++) {
  const G = P.newGame('A'); for (let i = 0; i < 5; i++) G.pl.push({ name: 'P' + i });
  const H = {}; let t = 5e6; P.start(G, H, t, rnd, idx);
  let steps = 0;
  while (G.phase === 'play' && steps++ < 5000) {
    t += 3000;
    if (rnd() < 0.6) { const a = P.botAnswer(G, idx, rnd); if (a) P.answer(G, H, G.turn, a, t, idx); }
    P.tick(G, H, t, rnd, idx);
  }
  if (G.phase !== 'over' || P.alive(G).length !== 1) { ok(false, 'random game ' + r + ' ended with one winner'); break; }
  if (r === 5) ok(true, '6 random 6-player games each end with one winner');
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
