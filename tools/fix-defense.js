// Rebuilds the defensive ratings of data/start-2027.js (perD, intD, diq, steal, block) from real defense, because the
// overall-driven ratings gave every star elite defense (Jokic 98 interior D, Gobert 90). Evidence, last three seasons:
// defensive box plus-minus and minutes (Basketball-Reference advanced pages), blocks and steals per 36
// (data/defense-history.js), and real DPOY and All-Defensive picks (data/awards-recent.js), compared within position.
// Every overall stays exactly as it is (the Daily and its answer keys read overalls), and each defensive rating keeps
// its league average (minutes weighted), so stars lose what stoppers gain and league scoring does not drift.
// The weekly bot scales all ratings together (js/progression.js setOvr), so it keeps this shape.
//   node tools/fix-defense.js           dry run (prints the biggest changes and a few names)
//   node tools/fix-defense.js --write   writes data/start-2027.js
'use strict';
const fs = require('fs');
const WRITE = process.argv.includes('--write');
const SEASONS = [2024, 2025, 2026];
const DEF = ['perD', 'intD', 'diq', 'steal', 'block'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
global.window = global;
require('../data/defense-history.js');
require('../data/awards-recent.js');
require('../data/tendencies.js');

(async () => {
  const F = 'data/start-2027.js', s = fs.readFileSync(F, 'utf8'), tag = 'window.START_LEAGUES[2027] = ';
  const a = s.indexOf(tag) + tag.length, b = s.indexOf(';\n', a);
  const L = JSON.parse(s.slice(a, b));
  const players = L.players.filter(p => p.attrs);

  // DBPM and minutes per season (the first row of a traded player is his season total)
  const adv = {};
  for (const y of SEASONS) {
    const r = await fetch('https://www.basketball-reference.com/leagues/NBA_' + y + '_advanced.html', { headers: { 'User-Agent': 'starting-five-data-build' } });
    const html = (await r.text()).replace(/<!--|-->/g, '');
    const seen = {};
    (html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []).forEach(row => {
      const id = (row.match(/\/players\/\w\/(\w+)\.html/) || [])[1];
      if (!id || seen[id]) return;
      const cell = k => { const m = row.match(new RegExp('data-stat="' + k + '"[^>]*>([^<]*)<')); return m ? +m[1] : NaN; };
      const mp = cell('mp'), dbpm = cell('dbpm');
      if (!(mp > 0) || isNaN(dbpm)) return;
      seen[id] = 1;
      (adv[id] = adv[id] || []).push({ y, mp, dbpm });
    });
    console.log(y + ': ' + Object.keys(seen).length + ' players');
    await sleep(3500);
  }

  const W = { 2026: 1, 2025: 0.7, 2024: 0.45 };
  const REP = { 'DPOY': 4, 'All-Defensive 1st Team': 3, 'All-Defensive 2nd Team': 2 };
  const DECAY = { 2026: 1, 2025: 0.8, 2024: 0.6, 2023: 0.4, 2022: 0.25 };
  const grp = p => { const t = String(p.pos || '').toUpperCase().split(/[-\/ ]/)[0]; return t === 'C' || (t === 'PF' && (+p.ht || 0) >= 82) ? 'B' : t === 'PG' || t === 'SG' ? 'G' : 'W'; };
  const ev = {};
  players.forEach(p => {
    const A = adv[p.id] || [];
    let wm = 0, wd = 0, mins = 0;
    A.forEach(x => { const w = (W[x.y] || 0) * x.mp; wm += w; wd += w * x.dbpm; mins += x.mp; });
    const dbpm = wm ? wd / (wm + 1200) : null;                       // shrunk toward 0 on small samples
    const D = window.DEFENSE_HISTORY[p.id] || [];
    let bm = 0, bl = 0, st = 0;
    for (let i = 0; i < D.length; i += 4) if (SEASONS.includes(D[i])) { const m = D[i + 3] * 10 * (W[D[i]] || 0); bm += m; bl += m * D[i + 1] / 10; st += m * D[i + 2] / 10; }
    const blk36 = bm ? bl / bm : null, stl36 = bm ? st / bm : null;
    let rep = 0;
    (window.AWARDS_RECENT[p.id] || []).forEach(x => { if (REP[x.award] && DECAY[x.year]) rep += REP[x.award] * DECAY[x.year]; });
    if (dbpm == null && blk36 == null) return;                       // no NBA defense on record (rookies): left alone
    ev[p.id] = { p, g: grp(p), dbpm: dbpm || 0, blk36: blk36 || 0, stl36: stl36 || 0, rep: Math.min(rep, 8), mins };
  });

  // z-scores within position group
  const z = (list, f) => { const v = list.map(f), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length) || 1; return x => (f(x) - m) / sd; };
  const E = Object.values(ev);
  ['G', 'W', 'B'].forEach(g => {
    const list = E.filter(x => x.g === g && x.mins >= 500);
    const zd = z(list, x => x.dbpm), zs = z(list, x => x.stl36 + 1.4 * x.blk36);
    // a heavy offensive load costs a little on defense (the box score stats flatter high-usage stars)
    const load = x => { const t = x.p.tend || window.TENDENCIES[x.p.id]; return t && t.usage > 60 ? (t.usage - 60) * 0.03 : 0; };
    E.filter(x => x.g === g).forEach(x => { x.S = 0.5 * zd(x) + 0.2 * zs(x) + 0.32 * x.rep - load(x); });
  });
  // block and steal ratings are absolute (Wembanyama blocks like nobody), from league percentiles
  const pctOf = f => { const v = E.filter(x => x.mins >= 500).map(f).sort((a, b) => a - b); return x => { let i = 0; while (i < v.length && v[i] < f(x)) i++; return i / v.length; }; };
  const bp = pctOf(x => x.blk36), sp = pctOf(x => x.stl36);
  E.forEach(x => {
    const lvl = 64 + 9.5 * x.S;                                      // his defense, on the rating scale
    const t = {
      diq: lvl,
      perD: x.g === 'B' ? lvl - 16 : lvl + 1,
      intD: x.g === 'B' ? lvl + 4 : x.g === 'W' ? lvl - 7 : lvl - 15,
      block: 30 + 69 * Math.pow(bp(x), 1.25),
      steal: 36 + 60 * sp(x)
    };
    x.t = t;
  });
  // blend toward the evidence (a little of the old rating stays), then hold each league average where it was
  const mpgW = p => (ev[p.id] ? ev[p.id].mins : 0);   // real minutes, last three seasons
  const before = {}, after = {};
  DEF.forEach(k => {
    let w = 0, s0 = 0;
    players.forEach(p => { const m = mpgW(p); w += m; s0 += m * p.attrs[k]; });
    before[k] = s0 / w;
    E.forEach(x => { x.n = x.n || {}; x.n[k] = 0.15 * x.p.attrs[k] + 0.85 * x.t[k]; });
    let s1 = 0;
    players.forEach(p => { const m = mpgW(p); s1 += m * (ev[p.id] ? ev[p.id].n[k] : p.attrs[k]); });
    // the top bends toward 99 like every other rating (js/progression.js softCap), and the shift is solved with it
    const soft = v => v <= 88 ? v : 88 + 11 * (1 - Math.exp(-(v - 88) / 11));
    const mean = sh => { let t = 0; players.forEach(p => { const m = mpgW(p); t += m * (ev[p.id] ? soft(clamp(ev[p.id].n[k] + sh, 25, 400)) : p.attrs[k]); }); return t / w; };
    let lo = -30, hi = 40;
    for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (mean(mid) < before[k]) lo = mid; else hi = mid; }
    const shift = (lo + hi) / 2;
    E.forEach(x => { x.n[k] = Math.round(clamp(soft(clamp(x.n[k] + shift, 25, 400)), 25, 99)); });
    after[k] = shift;
  });
  console.log('league average shift kept at zero by adding: ' + DEF.map(k => k + ' ' + after[k].toFixed(1)).join(', '));
  const show = n => { const x = E.find(e => e.p.name.includes(n)); if (!x) return; console.log(n.padEnd(20), 'S ' + x.S.toFixed(2), 'dbpm ' + x.dbpm.toFixed(1), 'rep ' + x.rep.toFixed(1), '|', DEF.map(k => k + ' ' + x.p.attrs[k] + '>' + x.n[k]).join(' ')); };
  ['Wembanyama', 'Rudy Gobert', 'Nikola Jok', 'LeBron', 'LaMelo', 'Kevin Durant', 'Luka Don', 'Trae Young', 'Herbert Jones', 'Alex Caruso', 'Dyson Daniels', 'Derrick White', 'Ausar', 'Jalen Brunson', 'Anthony Edwards', 'Bam Adebayo', 'Chet Holmgren', 'Jaren Jackson', 'Alperen', 'Stephen Curry', 'Shai'].forEach(show);
  if (!WRITE) { console.log('dry run: nothing written (use --write).'); return; }
  E.forEach(x => { DEF.forEach(k => { x.p.attrs[k] = x.n[k]; }); });   // p.ovr is untouched
  fs.writeFileSync(F, s.slice(0, a) + JSON.stringify(L) + s.slice(b));
  console.log('wrote ' + F + ': ' + E.length + ' players');
})().catch(e => { console.error(e.message || e); process.exit(1); });
