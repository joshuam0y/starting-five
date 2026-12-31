// The order of Mantle's answers. Run it after tools/build-mantle-data.mjs, never on its own once a season is under way
// (it would change the days people already played):   node tools/mantle-key.js --write
// Daily: every recognizable player in data/mantle.js's list plus this season's breakout players, in a fixed shuffle. Four of
// every seven are stars, never two from one team in a row, and the players used in our videos come last.
// Hard: the deeper cuts plus this season's rotation players. Hard picks one at random each game.
// tools/mantle-live.js puts players in the news in front of this list, one day at a time.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), F = path.join(ROOT, 'data/mantle.js');
const w = {}; const run = f => new Function('window', 'atob', fs.readFileSync(path.join(ROOT, f), 'utf8'))(w, atob);
run('data/mantle.js'); run('js/mantle-rules.js'); run('data/today-2027.js');
const M = w.MANTLE, D = w.MANTLE_DATA, P = D.players, T = w.TODAY_LEAGUES[2027].totals, by = {}; P.forEach((p, i) => { if (p[8]) by[p[8]] = i; });
const now = {}; for (const k in T) if (by[k] != null) now[by[k]] = { g: T[k][0], min: T[k][2] / T[k][0], pts: T[k][3] / T[k][0] };
let seed = 20270101; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const first = M.list('daily')[0], daily = new Set(M.list('daily')), hard = new Set(M.list('hard'));
for (const i in now) { const n = now[i]; if (n.g >= 12 && n.pts >= 15) { daily.add(+i); hard.delete(+i); } else if (n.g >= 15 && n.min >= 20 && !daily.has(+i)) hard.add(+i); }
const known = i => { const d = M.who(i), n = now[i]; let s = d.stars.size * 10 + d.awards.size * 15; Object.values(d.picks).forEach(x => { s += x.size * 6; }); return s + (d.to >= 2015 ? 12 : 0) + (n && n.g > 5 ? n.pts * 2.2 : 0); };
const LAST = (process.env.MANTLE_LAST || 'LeBron James|Tim Duncan|Giannis Antetokounmpo|Scottie Pippen|Chris Paul|Hakeem Olajuwon|Kawhi Leonard|Magic Johnson|Dennis Rodman|Kyle Lowry|Patrick Ewing|Manu Ginóbili|Jamal Murray|Charles Barkley|John Stockton|Udonis Haslem|Tracy McGrady|Ray Allen').split('|').map(n => { const i = M.search(n, 9).find(k => M.who(k).name === n); if (i == null) throw new Error('not found: ' + n); return i; });
const pool = [...daily].filter(i => i !== first && !LAST.includes(i)).sort((a, b) => known(b) - known(a)), cut = Math.round(pool.length * 4 / 7), A = mix(pool.slice(0, cut)), B = mix(pool.slice(cut));
const out = [first], team = i => [...M.who(i).seasons].sort((a, b) => b.slice(3) - a.slice(3))[0].slice(0, 3);
while (A.length || B.length) { const l = ([1, 0, 1, 1, 0, 1, 0][out.length % 7] && A.length) || !B.length ? A : B, p = out[out.length - 1]; let k = l.findIndex(i => team(i) !== team(p) && !(M.who(i).to < 2015 && M.who(p).to < 2015)); if (k < 0) k = 0; out.push(l.splice(k, 1)[0]); }
out.push(...mix(LAST));
const hide = a => Buffer.from(JSON.stringify(a.map((v, i) => v ^ ((i * 7919 + 4051) & 8191)))).toString('base64');
const H = mix([...hard]); if (new Set(out).size !== out.length || out.some(i => !P[i]) || H.some(i => daily.has(i))) throw new Error('the lists are not right');
console.log(out.length + ' daily, ' + H.length + ' hard, ' + pool.slice(0, cut).length + ' stars');
if (process.argv.includes('--write')) fs.writeFileSync(F, '/* Mantle: built by tools/build-mantle-data.mjs, ordered by tools/mantle-key.js. */\nwindow.MANTLE_DATA = ' + JSON.stringify(Object.assign({}, D, { daily: hide(out), hard: hide(H) })) + ';\n');
