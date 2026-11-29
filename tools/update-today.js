// Rebuilds the "start today" snapshot of the 2026-27 season (data/today-2027.js, which replaces START_LEAGUES[2027].today
// in the browser; js/ui-core.js loadToday) from ESPN's
// public scoreboard, box scores and injury report: every finished game with its real score, every player's season totals,
// today's injuries, and the NBA Cup (group play and knockout games, tagged by round).
//   node tools/update-today.js           check only (prints what it found)
//   node tools/update-today.js --write   writes data/today-2027.js (only this file, so it never collides with a ratings branch)
// Games before `date` (today, US Eastern) count in a league started today; the Cup final does not count in the standings.
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'start-2027.js'), OUT = path.join(__dirname, '..', 'data', 'today-2027.js');
const WRITE = process.argv.includes('--write');
const SEASON_START = '2026-10-20';
const ABBR = { NY: 'NYK', GS: 'GSW', SA: 'SAS', NO: 'NOH', NOP: 'NOH', UTAH: 'UTA', WSH: 'WAS' };
const ab = a => ABBR[a] || a;
const plain = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const ALIAS = { ronaldholland: 'ronholland', nicolasclaxton: 'nicclaxton', herbertjones: 'herbjones', cameronthomas: 'camthomas' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 3) {
  for (let k = 0; k < tries; k++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* retry */ }
    await sleep(800 * (k + 1));
  }
  throw new Error('ESPN did not answer: ' + url);
}
const eastern = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const dayPlus = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);

(async () => {
  const src = fs.readFileSync(FILE, 'utf8').split('\n');
  const li = src.findIndex(l => l.startsWith('window.START_LEAGUES[2027] = '));
  if (li < 0) throw new Error('START_LEAGUES[2027] line not found');
  const L = JSON.parse(src[li].slice('window.START_LEAGUES[2027] = '.length).replace(/;\s*$/, ''));
  let old = L.today || {};
  if (fs.existsSync(OUT)) { const w = {}; new Function('window', fs.readFileSync(OUT, 'utf8'))(w); if (w.TODAY_LEAGUES && w.TODAY_LEAGUES[2027]) old = w.TODAY_LEAGUES[2027]; }
  const byName = {};
  L.players.forEach(p => { const k = plain(p.name); if (!byName[k] || p.team !== 'FA') byName[k] = p.id; });
  const idOf = n => { const k = plain(n); return byName[k] || byName[ALIAS[k]] || null; };

  const today = eastern(Date.now());
  const results = [], cup = [], totals = {}, unmatched = {};
  let games = 0;
  for (let d = SEASON_START; d < today; d = dayPlus(d, 1)) {
    const sb = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + d.replace(/-/g, ''));
    for (const e of sb.events || []) {
      const c = e.competitions[0];
      if (!c.status.type.completed || !e.season || e.season.type !== 2) continue;
      const h = c.competitors.find(t => t.homeAway === 'home'), a = c.competitors.find(t => t.homeAway === 'away');
      const date = eastern(e.date), row = [date, ab(h.team.abbreviation), ab(a.team.abbreviation), +h.score, +a.score];
      const note = ((c.notes || []).find(n => /NBA Cup/i.test(n.headline || '')) || {}).headline || '';
      const stage = note.replace(/^NBA Cup\s*-\s*/i, '');
      if (note) cup.push(row.concat([stage]));
      if (/championship|final$/i.test(stage) && !/semi|quarter/i.test(stage)) continue;   // the Cup final is not a regular-season game
      results.push(row);
      games++;
      const bx = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=' + e.id);
      for (const team of (bx.boxscore && bx.boxscore.players) || []) {
        const st = team.statistics && team.statistics[0]; if (!st) continue;
        const ix = n => st.labels.indexOf(n);
        for (const x of st.athletes || []) {
          if (x.didNotPlay || !x.stats || !x.stats.length) continue;
          const id = idOf(x.athlete.displayName);
          if (!id) { unmatched[x.athlete.displayName + ' ' + ab(team.team.abbreviation)] = 1; continue; }
          const v = n => +(x.stats[ix(n)] || 0) || 0, pair = n => String(x.stats[ix(n)] || '0-0').split('-').map(Number);
          const [fgm, fga] = pair('FG'), [tpm, tpa] = pair('3PT'), [ftm, fta] = pair('FT');
          const pts = v('PTS'), reb = v('REB'), ast = v('AST'), stl = v('STL'), blk = v('BLK');
          const t = totals[id] || (totals[id] = new Array(18).fill(0));
          const line = [1, x.starter ? 1 : 0, v('MIN'), pts, fgm, fga, tpm, tpa, ftm, fta, v('OREB'), v('DREB'), ast, stl, blk, v('TO'), v('PF'),
            [pts, reb, ast, stl, blk].filter(s => s >= 10).length >= 3 ? 1 : 0];
          line.forEach((s, i) => { t[i] += s; });
        }
      }
    }
  }

  // injuries: days out (about one game every two days). ESPN's returnDate is often just "tomorrow" when nobody knows,
  // so the time stated in the report ("four to six weeks", "season-ending") counts from the day it was written, and the
  // longer of the two wins. Out for the season (OFS) sits the rest of the year.
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const W = '(\\d+|' + Object.keys(NUM).join('|') + ')';
  const spanDays = text => {   // the longest time out the report states, in days
    const s = String(text || '').toLowerCase();
    if (/season-ending|rest of the (regular )?season|remainder of the season|out for the season/.test(s)) return 999;
    let best = /several months|"months"|\bmonths\b/.test(s) ? 75 : /several weeks/.test(s) ? 21 : 0;
    const re = new RegExp('\\b' + W + '(?:\\s*(?:-|to|or)\\s*' + W + ')?[\\s-]+(day|week|month)s?\\b(?!-)', 'g');
    for (let m; (m = re.exec(s));) {
      const v = w => NUM[w] != null ? NUM[w] : +w, k = Math.max(v(m[1]), m[2] ? v(m[2]) : 0);
      best = Math.max(best, k * ({ day: 1, week: 7, month: 30 })[m[3]]);
    }
    return best || null;
  };
  const injuries = {}, DAY = 864e5, now = Date.parse(today);
  const inj = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries');
  for (const t of inj.injuries || []) for (const x of t.injuries || []) {
    const id = idOf(x.athlete && x.athlete.displayName); if (!id) continue;
    const det = x.details || {}, ret = det.returnDate, out = /out/i.test(x.status || '');
    const fs_ = ((det.fantasyStatus || {}).abbreviation || '').toUpperCase(), type = det.type || 'Injury';
    const note = (x.status || '') + ' (' + type + ') ' + (x.shortComment || '');
    const said = Date.parse(x.date) || now, stale = now - said > 3 * DAY;
    let left = ret ? Math.round((Date.parse(ret) - now) / DAY) : null;
    if (left != null && left <= 1 && stale) left = null;                     // "tomorrow" from an old report: unknown
    const span = spanDays(x.shortComment) || spanDays(x.longComment);   // the latest update first; the background can be months old
    if (fs_ === 'OFS' || span === 999 || left > 200) { injuries[id] = { type: 'Out for the season', games: 999, note }; continue; }
    if (span) left = Math.max(left || 0, Math.round((said + span * DAY - now) / DAY));
    if (!out && left == null && !/day/i.test(x.status || '')) continue;
    const g = left > 0 ? Math.max(1, Math.round(left / 2)) : out && stale ? 3 : 1;   // still out past the stated time: a few more
    injuries[id] = { type, games: g, note };
  }

  const um = Object.keys(unmatched);
  console.log('games ' + games + ' (through ' + dayPlus(today, -1) + '), cup games ' + cup.length + ', players with totals ' + Object.keys(totals).length + ', injuries ' + Object.keys(injuries).length);
  if (um.length) console.log('box score names not in the league (' + um.length + '): ' + um.slice(0, 40).join(', '));
  if (games < (old.results || []).length) { console.log('Fewer games than the snapshot already has (' + (old.results || []).length + '): nothing written'); process.exit(1); }
  if (!WRITE) return;
  const T = { date: today, results, totals, moves: old.moves || {}, injuries, cup };
  fs.writeFileSync(OUT, '/* The 2026-27 season so far, from ESPN (tools/update-today.js, run daily by .github/workflows/today-daily.yml): real scores before\n   `date`, season totals, injuries and the NBA Cup games. Replaces START_LEAGUES[2027].today when it loads. */\n' +
    'window.TODAY_LEAGUES = window.TODAY_LEAGUES || {};\nwindow.TODAY_LEAGUES[2027] = ' + JSON.stringify(T) + ';\n');
  console.log('wrote data/today-2027.js: today is ' + today);
})().catch(e => { console.error(e.message || e); process.exit(1); });
