// The Daily for the page generators: past boards, their themes and what they were worth, read with the game's own code
// (js/ui-ranked.js, js/challenge.js), so a page can never disagree with the game. Only days that are over in Pacific time.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..') + '/', START = '2026-11-12';
global.window = global;
const none = () => {};
if (!global.localStorage) global.localStorage = { getItem: () => null, setItem: none, removeItem: none };
if (!global.location) global.location = { hash: '', search: '' };
if (!global.addEventListener) global.addEventListener = none;
if (!global.navigator) global.navigator = { onLine: true };   // Node 20 (the GitHub job) has none
const doc = global.document, warn = console.warn, si = global.setInterval;
global.document = { addEventListener: none, querySelector: () => null, getElementById: () => null, createElement: () => ({}), hidden: true };
console.warn = none; global.setInterval = () => 0;   // the UI file starts its pollers on load; a generator must not
if (!global.LEAGUE_2012) require(ROOT + 'data/league2012.js');
if (!global.CHALLENGE) require(ROOT + 'js/challenge.js');
const C = global.CHALLENGE, NAMES = {};
global.LEAGUE_2012.teams.forEach(t => { NAMES[t.abbr] = t.city + ' ' + t.name; });
global.UI = { pages: {}, esc: String, $: () => null, $$: () => [], teamName: a => NAMES[a] || a, profile: { signedIn: () => false, account: () => null, rpc: async () => [] } };
require(ROOT + 'js/ui-ranked.js');
global.document = doc; console.warn = warn; global.setInterval = si;
const RK = global.UI.ranked;

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const dayNo = d => Math.round((Date.parse(d) - Date.parse(START)) / 864e5) + 1;
const read = f => { try { return JSON.parse(fs.readFileSync(ROOT + f, 'utf8')); } catch (e) { return null; } };
const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// every finished day with both files, oldest first. Today and later never get in.
function pastDays() {
  const t = today();
  return fs.readdirSync(ROOT + 'data/days').map(f => f.replace(/\.json$/, '')).filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && d >= START && d < t && fs.existsSync(ROOT + 'data/reach/' + d + '.json')).sort();
}

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; };
const DAILY = { budget: 20, start: 1, raise: 1, pool: 10, quality: 'stars', show: 0 };
// a set of bids that reaches the day's best score: the same search as reachDist in js/ui-ranked.js, keeping the sales along the way
function bestLine(day, b) {
  const byId = {}; b.players.forEach(p => { byId[p.id] = p; });
  const cl = o => JSON.parse(JSON.stringify(o));
  let rs = 0;
  const rng = () => { const a = (rs + 0x6D2B79F5) | 0; rs = a; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const house = (st, s0) => { rs = s0; let n = 0; while (!st.done && st.turn === 1 && n++ < 50) C.auctionAct(st, 1, RK.houseMove(st, byId, rng)); return rs; };
  const st0 = C.auctionStart({ bench: 0, seed: hash(day + '|ALL'), auction: DAILY }, b.players); st0.ids = b.ids.slice();
  let beam = [{ st: st0, rs: house(st0, hash(day + 'ALLhouse') >>> 0) }];
  for (let lvl = 0; lvl < 16 && beam.some(n => !n.st.done); lvl++) {
    const next = new Map();
    beam.forEach(node => {
      const a = node.st;
      if (a.done) { const k = JSON.stringify([a.won[0].slice().sort(), a.spent]); if (!next.has(k)) next.set(k, node); return; }
      const i0 = a.i, seen = new Set();
      const rec = (st, r, depth) => {
        if (st.done || st.i !== i0) { const k = JSON.stringify([st.won[0].slice().sort(), st.spent, st.won[1].slice().sort(), st.i, r]); if (!next.has(k)) next.set(k, { st, rs: r }); return; }
        const vk = JSON.stringify([st.price, st.holder, st.turn, st.spent, st.won[0].length, st.won[1].length, r]);
        if (seen.has(vk) || depth > 60) return; seen.add(vk);
        if (st.turn === 1) { const s2 = cl(st); rec(s2, house(s2, r), depth + 1); return; }
        const p = cl(st); C.auctionAct(p, 0, 'pass'); rec(p, r, depth + 1);
        const mx = C.aucMax(st, 0);
        for (let t = st.price + st.o.raise; t <= mx; t++) { const s2 = cl(st); if (C.auctionAct(s2, 0, 'raise', t)) rec(s2, r, depth + 1); }
      };
      rec(cl(a), node.rs, 0);
    });
    beam = Array.from(next.values());
  }
  let top = null;
  beam.forEach(n => {
    if (!n.st.done) return;
    const score = RK.lineupScore(n.st.won[0].map(id => byId[id]));
    if (score != null && (!top || score > top.score || (score === top.score && n.st.spent[0] < top.spent))) top = { score, spent: n.st.spent[0], log: n.st.log };
  });
  return top;
}
// the best five of the ten with no bidding at all: the 100% mark on the result screen
function perfectFive(ps) {
  let best = null;
  const pick = (from, five) => {
    if (five.length === 5) { const s = RK.lineupScore(five); if (!best || s > best.score) best = { score: s, five: five.slice() }; return; }
    for (let k = from; k <= ps.length - (5 - five.length); k++) pick(k + 1, five.concat(ps[k]));
  };
  pick(0, []);
  return best;
}
// a finished day never changes, so its search (about ten seconds) runs once and is kept in tools/daily-lines.json;
// a different board or answer key for that day runs it again
const LINES = 'tools/daily-lines.json', lines = read(LINES) || {};
function lineFor(day, b, best) {
  const sig = b.ids.join(',') + '|' + best, had = lines[day];
  if (had && had.sig === sig) return had.line;
  const t = bestLine(day, b), line = t && Math.abs(t.score - best) < 0.051 ? { spent: t.spent, log: t.log } : null;   // kept only when it matches the answer key
  lines[day] = { sig, line };
  return line;
}
const saveLines = () => fs.writeFileSync(ROOT + LINES, '{\n' + Object.keys(lines).sort().map(d => JSON.stringify(d) + ': ' + JSON.stringify(lines[d])).join(',\n') + '\n}\n');
const memo = {};
function board(day) {
  if (memo[day]) return memo[day];
  if (!(day < today())) throw new Error(day + ' is not over yet');
  const b = read('data/days/' + day + '.json'), r = read('data/reach/' + day + '.json');
  if (!b || !r || !b.players || b.players.length < 10) return null;
  const byId = {}; b.players.forEach(p => { byId[p.id] = p; });
  const players = b.ids.map(id => byId[id]), perfect = perfectFive(players), line = lineFor(day, b, r.best), s = r.s;
  return (memo[day] = { day, no: dayNo(day), date: longDate(day), info: RK.themeInfo(day), players, best: r.best, perfect,
    line, low: s[0] / 100, mid: s[Math.floor(s.length / 2)] / 100, fit: five => C.lineupFit(five) });
}
module.exports = { START, today, dayNo, longDate, pastDays, board, saveLines, posLabel: p => C.posLabel(p) };
// node tools/daily-lib.js 0 4   prints one quarter of the past days as JSON lines (to fill the cache in parallel)
if (require.main === module) pastDays().filter((d, i) => i % (+process.argv[3] || 1) === (+process.argv[2] || 0)).forEach(d => { board(d); console.log(JSON.stringify([d, lines[d]])); });
