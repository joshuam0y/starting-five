// Mantle data (data/mantle.js), from the NBA Mantle project (github.com/ddzhang04/nba-deployment, made with ddzhang04).
// Run: node tools/build-mantle-data.mjs /path/to/nba-deployment
// It packs every player's teams and years, honors and photo id, plus the daily order, then checks that js/mantle-rules.js
// scores exactly like the original on 40,000 random pairs. Teammates are not stored: they follow from the rosters.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
const SRC = path.resolve(process.argv[2] || '.'), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = f => import(pathToFileURL(path.join(SRC, f)).href);
const db = JSON.parse(gunzipSync(readFileSync(path.join(SRC, 'api/_data/players.json.gz'))).toString('utf8'));
const { DAILY_PLAYERS } = await mod('src/data/dailyPlayers.js');
const { BALL_KNOWLEDGE_DAILY_PLAYERS } = await mod('src/data/ballKnowledgeDailyPlayers.js');
import { photoIds } from './photo-ids.mjs';
const { computeSimilarity, resolvePlayer } = await mod('api/_mantle.js');
const photos = JSON.parse(readFileSync(path.join(SRC, 'public/player-images.json'), 'utf8'));
const MULTI = new Set(['2TM', '3TM', '4TM', '5TM', '6TM', 'TOT']), names = Object.keys(db);
const runs = ys => { ys = [...new Set(ys)].sort((a, b) => a - b); const out = []; for (const y of ys) { const l = out[out.length - 1]; if (l && l[1] === y - 1) l[1] = y; else out.push([y, y]); } return out.map(([a, b]) => a === b ? a : a + '-' + b).join(','); };
const find = photoIds(ROOT);
const rows = names.map(n => {
  const p = db[n], by = {};
  (p.seasons || []).forEach(s => { if (!MULTI.has(s.team)) (by[s.team] = by[s.team] || []).push(s.season); });
  const extra = (p.teams || []).filter(t => !MULTI.has(t) && !by[t]);
  if (extra.length) console.warn('team without a season', n, extra);
  const sel = {}; (p.all_team_selections || []).forEach(s => { (sel[s.type] = sel[s.type] || []).push(s.season); });
  const ys = (p.seasons || []).map(s => s.season), own = find(n, Math.min(...ys, p.start_year || 9999), Math.max(...ys, p.start_year || 0));
  const id = photos[n] && /^\d+$/.test(String(photos[n].id)) && /cdn\.nba\.com/.test(photos[n].imageUrl || '') ? find.real(photos[n].id) || own && own.nba || 0 : own && own.nba || 0;
  const row = [n, p.position || '', p.start_year || 0, Object.entries(by).map(([t, y]) => t + runs(y)).join('|'), runs(p.all_star_seasons || []),
    Object.entries(sel).map(([t, y]) => t + ':' + runs(y)).join('|'), [...new Set(p.awards_won || [])].join('|'), id, own ? own.id : 0];
  while (row.length > 4 && !row[row.length - 1]) row.pop();
  return row;
});
const at = new Map(names.map((n, i) => [n, i]));
const order = list => list.map(n => { const k = resolvePlayer(n); if (!k) throw new Error('not in the data: ' + n); return at.get(k); });
// the order is scrambled a little so nobody reads tomorrow's answer by accident
const hide = a => Buffer.from(JSON.stringify(a.map((v, i) => v ^ ((i * 7919 + 4051) & 8191)))).toString('base64');
writeFileSync(path.join(ROOT, 'data/mantle.js'), '/* Mantle: built by tools/build-mantle-data.mjs. */\nwindow.MANTLE_DATA = ' + JSON.stringify({ daily: hide(order(DAILY_PLAYERS)), hard: hide(order(BALL_KNOWLEDGE_DAILY_PLAYERS)), players: rows }) + ';\n');
// ---------- same scores as the original ----------
const w = {}; const ctx = vm.createContext({ window: w, atob, console });
for (const f of ['data/mantle.js', 'js/mantle-rules.js']) vm.runInContext(readFileSync(path.join(ROOT, f), 'utf8'), ctx);
const R = w.MANTLE; let bad = 0; const N = 40000, daily = order(DAILY_PLAYERS);
for (let k = 0; k < N; k++) {
  const i = Math.floor(Math.random() * names.length), j = k % 2 ? daily[Math.floor(Math.random() * daily.length)] : Math.floor(Math.random() * names.length); if (i === j) continue;
  const a = computeSimilarity(names[i], names[j])[0], b = R.score(i, j).total; if (a !== b && bad++ < 5) console.log('DIFFERENT', names[i], names[j], a, b);
}
daily.forEach((v, i) => { if (R.target('daily', i) !== v) bad++; });
console.log(names.length + ' players, ' + daily.length + ' daily, ' + N + ' pairs checked, ' + bad + ' different'); if (bad) process.exit(1);
