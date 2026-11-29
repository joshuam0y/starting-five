// Rebuilds the defensive ratings (perD, intD, diq, steal, block) of the start files from real defense, because the
// overall-driven ratings gave every star elite defense (Jokic had 98 interior D, Gobert 90). Evidence, the three seasons
// before the start: defensive box plus-minus, minutes, steal and block rates (Basketball-Reference advanced pages, from
// 1973-74, so starts from 1975-76 on), real DPOY and All-Defensive picks, and a small cost for a heavy offensive load,
// compared within position. Every overall stays exactly as it is (the Daily and its answer keys read overalls), and
// each defensive rating keeps its minutes-weighted league average, so stars lose what stoppers gain.
// Each changed player gets p.defFix = {rating: change}, which js/league.js uses to bring older saves up to date once.
// The weekly bot scales all ratings together (js/progression.js setOvr), so it keeps this shape.
//   node tools/fix-defense.js [--year 2027 | --all] [--only-new] [--write]
//   --only-new: players without p.defFix (the weekly bot runs this for players it adds)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const WRITE = process.argv.includes('--write'), ONLY_NEW = process.argv.includes('--only-new'), ALL = process.argv.includes('--all');
const DEF = ['perD', 'intD', 'diq', 'steal', 'block'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
global.window = global;
console.warn = () => {};
require('../data/awards-prior.js');
require('../data/awards-recent.js');
require('../data/tendencies.js');
const CACHE = path.join(os.tmpdir(), 'sf-bbref-adv');
if (!fs.existsSync(CACHE)) fs.mkdirSync(CACHE);

// one season's advanced page: { id: {mp, dbpm, stl, blk} } (a traded player's first row is his season total)
async function season(y) {
  const f = path.join(CACHE, y + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  let html = '';
  for (let k = 0; k < 4 && !html; k++) {
    try { const r = await fetch('https://www.basketball-reference.com/leagues/NBA_' + y + '_advanced.html', { headers: { 'User-Agent': 'starting-five-data-build' } }); if (r.ok) html = (await r.text()).replace(/<!--|-->/g, ''); } catch (e) { /* retry */ }
    if (!html) await sleep(10000 * (k + 1));
  }
  if (!html) throw new Error('Basketball-Reference did not answer for ' + y);
  const out = {};
  (html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []).forEach(row => {
    const id = (row.match(/\/players\/\w\/(\w+)\.html/) || [])[1];
    if (!id || out[id]) return;
    const cell = k => { const m = row.match(new RegExp('data-stat="' + k + '"[^>]*>([^<]*)<')); return m ? +m[1] : NaN; };
    const mp = cell('mp'), dbpm = cell('dbpm');
    if (!(mp > 0) || isNaN(dbpm)) return;
    out[id] = { mp, dbpm, stl: cell('stl_pct') || 0, blk: cell('blk_pct') || 0 };
  });
  fs.writeFileSync(f, JSON.stringify(out));
  await sleep(3500);
  return out;
}

async function fixYear(Y) {
  const F = 'data/start-' + Y + '.js';
  if (!fs.existsSync(F)) return;
  const SEASONS = [Y - 3, Y - 2, Y - 1].filter(y => y >= 1974);
  if (SEASONS.length < 2) { console.log(Y + ': no steals or blocks on record yet, left alone'); return; }
  const s = fs.readFileSync(F, 'utf8'), tag = 'window.START_LEAGUES[' + Y + '] = ';
  const a = s.indexOf(tag) + tag.length, b = s.indexOf(';\n', a) < 0 ? s.trimEnd().lastIndexOf(';') : s.indexOf(';\n', a);
  const L = JSON.parse(s.slice(a, b));
  const players = L.players.filter(p => p.attrs);
  const adv = {};
  for (const y of SEASONS) adv[y] = await season(y);
  const W = { [Y - 1]: 1, [Y - 2]: 0.7, [Y - 3]: 0.45 };
  const awards = id => [].concat((window.AWARDS_PRIOR || {})[id] || [], (L.prior && L.prior.awards && L.prior.awards[id]) || [], (window.AWARDS_RECENT || {})[id] || []);
  const REP = { 'DPOY': 4, 'All-Defensive 1st Team': 3, 'All-Defensive 2nd Team': 2 };
  const DECAY = { [Y - 1]: 1, [Y - 2]: 0.8, [Y - 3]: 0.6, [Y - 4]: 0.4, [Y - 5]: 0.25 };
  const grp = p => { const t = String(p.pos || '').toUpperCase().split(/[-\/ ]/)[0]; return t === 'C' || (t === 'PF' && (+p.ht || 0) >= 82) ? 'B' : t === 'PG' || t === 'SG' ? 'G' : 'W'; };
  const ev = {};
  players.forEach(p => {
    let wm = 0, wd = 0, ws = 0, wb = 0, mins = 0;
    SEASONS.forEach(y => { const x = adv[y][p.id]; if (!x) return; const w = W[y] * x.mp; wm += w; wd += w * x.dbpm; ws += w * x.stl; wb += w * x.blk; mins += x.mp; });
    if (!wm) return;                                                   // no NBA defense on record (rookies): left alone
    const seen = {}; let rep = 0;
    awards(p.id).forEach(x => { const k = x.year + x.award; if (REP[x.award] && DECAY[x.year] && !seen[k]) { seen[k] = 1; rep += REP[x.award] * DECAY[x.year]; } });
    ev[p.id] = { p, g: grp(p), dbpm: wd / (wm + 1200), stl: ws / wm, blk: wb / wm, rep: Math.min(rep, 8), mins };
  });
  const E = Object.values(ev).filter(x => !ONLY_NEW || !x.p.defFix);
  const POOL = Object.values(ev);
  if (!E.length) { console.log(Y + ': nothing to do'); return; }
  const z = (list, f) => { const v = list.map(f), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length) || 1; return x => (f(x) - m) / sd; };
  const load = x => { const t = x.p.tend || window.TENDENCIES[x.p.id]; return x.g !== 'B' && t && t.usage > 60 ? (t.usage - 60) * 0.03 : 0; };   // post-up bigs still protect the rim
  ['G', 'W', 'B'].forEach(g => {
    const list = POOL.filter(x => x.g === g && x.mins >= 500);
    if (list.length < 5) return;
    const zd = z(list, x => x.dbpm), zs = z(list, x => x.stl + 0.6 * x.blk);
    POOL.filter(x => x.g === g).forEach(x => { x.S = 0.5 * zd(x) + 0.2 * zs(x) + 0.32 * x.rep - load(x); });
  });
  const pctOf = f => { const v = POOL.filter(x => x.mins >= 500).map(f).sort((a, b) => a - b); return x => { let i = 0; while (i < v.length && v[i] < f(x)) i++; return i / v.length; }; };
  const bp = pctOf(x => x.blk), sp = pctOf(x => x.stl);
  POOL.forEach(x => {
    const lvl = 64 + 9.5 * (x.S || 0);
    x.t = { diq: lvl, perD: x.g === 'B' ? lvl - 16 : lvl + 1, intD: x.g === 'B' ? 0.6 * (lvl + 4) + 0.4 * (30 + 69 * Math.pow(bp(x), 1.25)) : x.g === 'W' ? lvl - 7 : lvl - 15,
      block: 30 + 69 * Math.pow(bp(x), 1.25), steal: 36 + 60 * sp(x) };
  });
  // blend toward the evidence, bend the top toward 99 (js/progression.js softCap), and hold each league average
  const mins = p => (ev[p.id] ? ev[p.id].mins : 0);
  const soft = v => v <= 88 ? v : 88 + 11 * (1 - Math.exp(-(v - 88) / 11));
  const changing = new Set(E.map(x => x.p.id));
  DEF.forEach(k => {
    let w = 0, s0 = 0;
    players.forEach(p => { const m = mins(p); w += m; s0 += m * p.attrs[k]; });
    E.forEach(x => { x.n = x.n || {}; x.n[k] = 0.15 * x.p.attrs[k] + 0.85 * x.t[k]; });
    const mean = sh => { let t = 0; players.forEach(p => { const m = mins(p); t += m * (changing.has(p.id) ? soft(clamp(ev[p.id].n[k] + sh, 25, 400)) : p.attrs[k]); }); return t / w; };
    let lo = -30, hi = 40;
    if (!ONLY_NEW) for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (mean(mid) < s0 / w) lo = mid; else hi = mid; }
    const shift = ONLY_NEW ? (L.defShift && L.defShift[k]) || 0 : (lo + hi) / 2;   // new players get the league's shift
    E.forEach(x => { x.n[k] = Math.round(clamp(soft(clamp(x.n[k] + shift, 25, 400)), 25, 99)); });
    if (!ONLY_NEW) (L.defShift = L.defShift || {})[k] = Math.round(shift * 10) / 10;
  });
  const show = n => { const x = E.find(e => e.p.name.includes(n)); if (x) console.log('  ' + n.padEnd(18) + DEF.map(k => k + ' ' + x.p.attrs[k] + '>' + x.n[k]).join(' ')); };
  console.log(Y + ': ' + E.length + ' players');
  ({ 1980: ['Kareem', 'Dennis Johnson'], 1990: ['Michael Jordan', 'Dennis Rodman'], 2000: ['Shaquille', 'Gary Payton'], 2010: ['LeBron', 'Dwight Howard'], 2017: ['Stephen Curry', 'Kawhi'], 2027: ['Nikola Jok', 'Rudy Gobert'] }[Y] || []).forEach(show);
  if (!WRITE) return;
  E.forEach(x => {
    const d = x.p.defFix || {};
    DEF.forEach(k => { d[k] = (d[k] || 0) + (x.n[k] - x.p.attrs[k]); x.p.attrs[k] = x.n[k]; });   // p.ovr is untouched
    x.p.defFix = d;
  });
  fs.writeFileSync(F, s.slice(0, a) + JSON.stringify(L) + s.slice(b));
}

(async () => {
  const years = ALL ? fs.readdirSync('data').map(x => (x.match(/^start-(\d+)\.js$/) || [])[1]).filter(Boolean).map(Number).sort() : [+(arg('--year') || 2027)];
  for (const y of years) await fixYear(y);
  if (!WRITE) console.log('dry run: nothing written (use --write).');
})().catch(e => { console.error(e.message || e); process.exit(1); });
