// Mantle's news desk. Every night, before midnight Pacific, it writes tomorrow's hidden player into data/mantle-live.js:
//   1. a traded player's first game for his new team   2. the biggest night in the league   3. nobody in the news: the usual list
// Players used in the last months are pushed down, so repeats stay rare. It also records each new team, but only once the
// player has really played for it, and only from the next day on, so today's scores never move under somebody.
//   node tools/mantle-live.js            shows what it would do, without the name
//   node tools/mantle-live.js --write    writes data/mantle-live.js        --since 2026-10-20  reads older games for the teams
// The day that is being played is never changed.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'data/mantle-live.js'), WRITE = process.argv.includes('--write');
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const w = {}, run = f => new Function('window', 'atob', fs.readFileSync(path.join(ROOT, f), 'utf8'))(w, atob);
run('data/mantle.js'); const base = w.MANTLE_DATA, had = base.players.map(p => p[3] || ''); if (fs.existsSync(OUT)) run('data/mantle-live.js');
const L = w.MANTLE_LIVE || { teams: [], days: {} }; delete w.MANTLE_LIVE; run('js/mantle-rules.js'); const M = w.MANTLE;
const EPOCH = Date.parse('2026-12-31T00:00:00Z'), DAY = 864e5, clock = arg('--now') ? Date.parse(arg('--now')) : Date.now();
const pac = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }), east = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), num = d => Math.round((Date.parse(d + 'T00:00:00Z') - EPOCH) / DAY), plus = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * DAY).toISOString().slice(0, 10);
const FULL = { ATL: 'Atlanta', BOS: 'Boston', BRK: 'Brooklyn', CHO: 'Charlotte', CHI: 'Chicago', CLE: 'Cleveland', DAL: 'Dallas', DEN: 'Denver', DET: 'Detroit', GSW: 'Golden State', HOU: 'Houston', IND: 'Indiana', LAC: 'the Clippers', LAL: 'the Lakers', MEM: 'Memphis', MIA: 'Miami', MIL: 'Milwaukee', MIN: 'Minnesota', NOP: 'New Orleans', NYK: 'New York', OKC: 'Oklahoma City', ORL: 'Orlando', PHI: 'Philadelphia', PHO: 'Phoenix', POR: 'Portland', SAC: 'Sacramento', SAS: 'San Antonio', TOR: 'Toronto', UTA: 'Utah', WAS: 'Washington' };
const AB = { NY: 'NYK', GS: 'GSW', SA: 'SAS', NO: 'NOP', UTAH: 'UTA', WSH: 'WAS', PHX: 'PHO', BKN: 'BRK', CHA: 'CHO' }, ab = a => AB[a] || a;
const get = async u => { for (let k = 0; k < 3; k++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) { /* again */ } await new Promise(r => setTimeout(r, 800 * (k + 1))); } throw new Error('ESPN did not answer'); };
const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/', plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const byName = {}; for (let i = 0; i < M.count; i++) { const k = plain(M.who(i).name), o = byName[k]; if (o == null || M.who(i).to > M.who(o).to) byName[k] = i; }
const ALIAS = { ronaldholland: 'ronholland', nicolasclaxton: 'nicclaxton', herbertjones: 'herbjones', cameronthomas: 'camthomas' }, find = n => { const k = plain(n), i = byName[k] != null ? byName[k] : byName[ALIAS[k]]; return i != null && M.who(i).to >= 2024 ? i : null; };
const mask = d => (d * 7919 + 4051) & 8191, pack = (d, i, why) => Buffer.from(encodeURIComponent(JSON.stringify([i ^ mask(d), why]))).toString('base64'), open = (d, s) => { const a = JSON.parse(decodeURIComponent(Buffer.from(s, 'base64').toString())); return [a[0] ^ mask(d), a[1]]; };
const word = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
(async () => {
  const today = pac(clock), day = num(today) + 1, list = M.list('daily'), season = +east(clock).slice(0, 4) + (+east(clock).slice(5, 7) >= 9 ? 1 : 0), from = arg('--since') || plus(east(clock), -3), upto = east(clock);
  const ids = []; for (let d = from; d <= upto; d = plus(d, 1)) { const sb = await get(API + 'scoreboard?dates=' + d.replace(/-/g, '')); for (const e of sb.events || []) if (e.season && e.season.type >= 2 && e.season.type !== 4 && e.competitions[0].status.type.completed) ids.push([d, e.id]); }
  const lines = [];
  await Promise.all([0, 1, 2, 3].map(async k => { for (let q = k; q < ids.length; q += 4) { const [d, id] = ids[q], bx = await get(API + 'summary?event=' + id); for (const t of (bx.boxscore && bx.boxscore.players) || []) { const st = t.statistics && t.statistics[0]; if (!st) continue; for (const x of st.athletes || []) { if (x.didNotPlay || !x.stats || !x.stats.length) continue; const i = find(x.athlete.displayName); if (i == null) continue; const v = n => +(x.stats[st.labels.indexOf(n)] || 0) || 0; if (!v('MIN')) continue; lines.push({ d, i, team: ab(t.team.abbreviation), pts: v('PTS'), reb: v('REB'), ast: v('AST'), stl: v('STL'), blk: v('BLK'), to: v('TO') }); } } } }));
  lines.sort((a, b) => a.d < b.d ? -1 : 1);
  // new teams: only after a real game
  const fresh = [], knows = (i, t) => M.who(i).seasons.has(t + season) || L.teams.some(x => x[0] === i && x[1] === t && x[2] === season);
  for (const g of lines) { if (!FULL[g.team]) continue; if (!knows(g.i, g.team)) { L.teams.push([g.i, g.team, season, day]); fresh.push(g); } else if (L.teams.some(x => x[0] === g.i && x[1] === g.team && x[2] === season && x[3] >= day - 2) && !fresh.some(f => f.i === g.i)) fresh.push(g); }   // a second run sees them too, and a debut that lost to a bigger night waits its turn
  // who was the hidden player lately
  const used = {}; for (let d = Math.max(0, day - 120); d < day; d++) used[L.days[d] ? open(d, L.days[d])[0] : list[d % list.length]] = d; const ago = i => used[i] == null ? 999 : day - used[i];
  const tired = i => { const a = ago(i); return a <= 14 ? 150 : a <= 30 ? 90 : a <= 60 ? 35 : a <= 100 ? 12 : 0; }, video = new Set(list.slice(-18)), pool = new Set(list), offDay = i => video.has(i) && day < 32;
  const last = lines.length ? lines[lines.length - 1].d : '', cand = [];
  const had2 = i => had[i].split('|').some(s => s.slice(3).split(',').some(r => { const [a, b] = r.split('-').map(Number); return a <= season && (b || a) >= season; })) || L.teams.some(x => x[0] === i && x[2] === season && !fresh.some(f => f.i === i && f.team === x[1]));
  for (const g of fresh) if (g.d >= plus(upto, -3) && pool.has(g.i) && had2(g.i)) cand.push({ i: g.i, s: 125 + g.pts / 2, why: 'First game for ' + FULL[g.team] + ' on ' + word(g.d) + ': ' + g.pts + ' points' });
  for (const g of lines) if (g.d === last && g.d >= plus(upto, -1) && pool.has(g.i)) { const tens = [g.pts, g.reb, g.ast, g.stl, g.blk].filter(x => x >= 10).length, s = g.pts + 1.2 * g.reb + 1.5 * g.ast + 3 * (g.stl + g.blk) - g.to + (g.pts >= 60 ? 60 : g.pts >= 50 ? 35 : g.pts >= 40 ? 15 : 0) + (tens >= 3 ? 10 : 0); if (s < 58) continue;
    cand.push({ i: g.i, s, why: g.pts + ' points' + (g.reb >= 10 ? ', ' + g.reb + ' rebounds' : '') + (g.ast >= 10 ? ', ' + g.ast + ' assists' : '') + ' on ' + word(g.d) }); }
  const best = cand.filter(c => !offDay(c.i)).map(c => Object.assign(c, { net: c.s - tired(c.i) })).sort((a, b) => b.net - a.net)[0];
  let pick = best && best.net >= 50 ? best : null;
  if (!pick) { let k = day; while (ago(list[k % list.length]) <= 60) k += 97; pick = { i: list[k % list.length], why: '', net: 0 }; }
  L.days[day] = pack(day, pick.i, pick.why);
  if (!pool.has(pick.i) || pick.i === list[0] && day < 60) throw new Error('that is not a player from the list');
  console.log('day ' + (day + 1) + ': ' + (pick.why ? 'somebody in the news' : 'from the list') + ', ' + ids.length + ' games read, ' + cand.length + ' in the news, new teams ' + fresh.length + (process.env.SHOW ? ' | ' + M.who(pick.i).name + ' | ' + pick.why + ' | ' + cand.sort((a, b) => b.net - a.net).slice(0, 6).map(c => M.who(c.i).name + ' ' + Math.round(c.net)).join(', ') + ' | ' + fresh.map(g => M.who(g.i).name + ' ' + g.team).join(', ') : ''));
  if (WRITE) { if (pac(Date.now()) !== today && !arg('--now')) throw new Error('midnight passed, nothing written'); fs.writeFileSync(OUT, '/* Mantle: written every night by tools/mantle-live.js. Do not edit by hand. */\nwindow.MANTLE_LIVE = ' + JSON.stringify(L) + ';\n'); }
})().catch(e => { console.error(String(e.message || e)); process.exit(1); });
