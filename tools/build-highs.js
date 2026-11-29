// Real single-game career highs for everyone in data/start-2027.js, from ESPN's public game logs:
// points, rebounds, assists, steals, blocks and threes, regular season and playoffs, with the date and the opponent.
//   node tools/build-highs.js [--year 2013] [--write]   writes data/highs-YYYY.js (2027 by default; 2013 is the
//   October 2012 league; other years read data/start-YYYY.js). Game logs reach back to 1997-98.
// window.CAREER_HIGHS[2027] = { id: { r: {pts: [value, games at that value, first date, opp]}, p: {...}, t: {...} } }
//   r and p: every season before 2026-27. t: 2026-27 regular season games so far (a start-today league counts them).
//   s: { year: [games, turnovers, fouls, triple-doubles] } for each real regular season before 2026-27.
'use strict';
const fs = require('fs');
const path = require('path');
const WRITE = process.argv.includes('--write');
const START = +(process.argv[process.argv.indexOf('--year') + 1] || 0) || 2027;
const ABBR = { NY: 'NYK', GS: 'GSW', SA: 'SAS', NO: 'NOH', NOP: 'NOH', UTAH: 'UTA', WSH: 'WAS', NJ: 'NJN', PHO: 'PHX' };
const ab = a => ABBR[a] || a;
const plain = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const ALIAS = { ronaldholland: 'ronholland', nicolasclaxton: 'nicclaxton', herbertjones: 'herbjones', cameronthomas: 'camthomas' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 6) {
  for (let k = 0; k < tries; k++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) { /* retry */ }
    await sleep(1500 * (k + 1));
  }
  return null;
}
const NBA = {};   // every NBA abbreviation, current and old (SEA, NJN, CHH, VAN...)
'ATL BOS BKN NJN CHA CHH CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM VAN MIA MIL MIN NOH NOK NYK OKC SEA ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' ').forEach(a => { NBA[a] = 1; });
const KEYS = ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm'];

(async () => {
  const w = {};
  if (START === 2013) new Function('window', fs.readFileSync(path.join(__dirname, '..', 'data', 'league2012.js'), 'utf8'))(w);
  else new Function('window', fs.readFileSync(path.join(__dirname, '..', 'data', 'start-' + START + '.js'), 'utf8'))(w);
  const L = START === 2013 ? w.LEAGUE_2012 : w.START_LEAGUES[START];
  const byName = {};
  L.players.forEach(p => { byName[plain(p.name)] = p.id; });
  const idOf = n => { const k = plain(n); return byName[k] || byName[ALIAS[k]] || null; };

  // ESPN athlete ids from the 30 rosters
  const teams = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams');
  const espn = {};
  for (const t of teams.sports[0].leagues[0].teams) {
    if (START === 2027) {
      const r = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/' + t.team.id + '/roster');
      for (const a of (r && r.athletes) || []) { const id = idOf(a.displayName || a.fullName); if (id) espn[id] = a.id; }
      continue;
    }
    continue;
  }
  // an older league: ESPN ids from that season's box scores (every player who played), a scoreboard a day
  if (START !== 2027) {
    const fmt = d => d.toISOString().slice(0, 10).replace(/-/g, '');
    for (let d = new Date(Date.UTC(START - 1, 9, 25)); d < new Date(Date.UTC(START, 3, 20)); d = new Date(d.getTime() + 864e5)) {
      const sb = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + fmt(d));
      for (const e of (sb && sb.events) || []) {
        const bx = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=' + e.id);
        for (const team of (bx && bx.boxscore && bx.boxscore.players) || []) for (const st of team.statistics || []) for (const x of st.athletes || []) {
          const id = x.athlete && idOf(x.athlete.displayName); if (id && !espn[id]) espn[id] = x.athlete.id;
        }
      }
    }
  }
  for (const t of []) {
    for (const yy of [START, START - 1]) {
      const r = await get('https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/' + yy + '/teams/' + t.team.id + '/athletes?limit=80');
      const refs = ((r && r.items) || []).map(x => (x.$ref.match(/athletes\/(\d+)/) || [])[1]).filter(Boolean).filter(x => !Object.values(espn).includes(x));
      for (let i = 0; i < refs.length; i += 8) await Promise.all(refs.slice(i, i + 8).map(async aid => {
        const a = await get('https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/' + yy + '/athletes/' + aid);
        const id = a && idOf(a.displayName || a.fullName); if (id && !espn[id]) espn[id] = aid;
      }));
    }
  }
  const ids = Object.keys(espn);
  console.log('players matched to ESPN: ' + ids.length + ' of ' + L.players.length);

  const out = {};
  const take = (box, k, v, date, opp) => {
    if (!(v > 0)) return;
    const c = box[k];
    if (!c || v > c[0]) box[k] = [v, 1, date, opp];
    else if (v === c[0]) { c[1]++; if (date < c[2]) { c[2] = date; c[3] = opp; } }
  };
  let done = 0;
  async function one(id) {
    const base = await get('https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/' + espn[id] + '/gamelog');
    if (!base) return;
    const seasons = ((base.filters || []).find(f => f.name === 'season') || { options: [] }).options.map(o => +o.value);
    const rec = { r: {}, p: {}, t: {} };
    for (const y of seasons) {
      const j = +y === +base.filters.find(f => f.name === 'season').value ? base : await get('https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/' + espn[id] + '/gamelog?season=' + y);
      if (!j || !j.labels) continue;
      const ix = n => j.labels.indexOf(n);
      for (const st of j.seasonTypes || []) {
        const post = /post/i.test(st.displayName || ''), reg = /regular/i.test(st.displayName || '');
        if (!post && !reg) continue;
        const box = y >= START ? (reg ? rec.t : null) : post ? rec.p : rec.r;
        if (!box) continue;
        // each real regular season before the start: games, turnovers, fouls and triple-doubles (the career table's TOV, PF and TD)
        const line = reg && y < START ? ((rec.s = rec.s || {})[y] = rec.s[y] || [0, 0, 0, 0]) : null;
        for (const cat of st.categories || []) for (const e of cat.events || []) {
          const ev = j.events && j.events[e.eventId], s = e.stats || [];
          if (!ev) continue;
          const date = new Date(ev.gameDate).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), opp = ab((ev.opponent && ev.opponent.abbreviation) || '');
          if (!NBA[opp]) continue;   // All-Star games (Team Durant, Team LeBron) and exhibitions
          const v = n => +(s[ix(n)] || 0) || 0;
          take(box, 'pts', v('PTS'), date, opp); take(box, 'reb', v('REB'), date, opp); take(box, 'ast', v('AST'), date, opp);
          take(box, 'stl', v('STL'), date, opp); take(box, 'blk', v('BLK'), date, opp);
          take(box, 'tpm', +String(s[ix('3PT')] || '0-0').split('-')[0] || 0, date, opp);
          if (line) { line[0]++; line[1] += v('TO'); line[2] += v('PF'); if ([v('PTS'), v('REB'), v('AST'), v('STL'), v('BLK')].filter(n => n >= 10).length >= 3) line[3]++; }
        }
      }
    }
    ['r', 'p', 't'].forEach(k => { if (!Object.keys(rec[k]).length) delete rec[k]; });
    if (rec.s) Object.keys(rec.s).forEach(y => { if (!rec.s[y][0]) delete rec.s[y]; });
    if (Object.keys(rec).length) out[id] = rec;
    if (++done % 50 === 0) console.log('  ' + done + ' players');
  }
  const PAR = START === 2027 ? 6 : 2;   // older players have many more seasons: go easy on ESPN
  for (let i = 0; i < ids.length; i += PAR) await Promise.all(ids.slice(i, i + PAR).map(one));

  const show = n => { const id = idOf(n), x = out[id]; return n + ': ' + (x ? KEYS.map(k => k + ' ' + (x.r && x.r[k] ? x.r[k][0] + ' (' + x.r[k][2] + ' ' + x.r[k][3] + ')' : '-')).join(', ') : 'none'); };
  (START === 2027 ? ['Luka Doncic', 'Stephen Curry', 'Victor Wembanyama', 'Devin Booker'] : ['Tim Duncan', 'Kobe Bryant', 'LeBron James', 'Kevin Durant']).forEach(n => console.log(show(n)));
  console.log('players with highs: ' + Object.keys(out).length);
  if (!WRITE) return;
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'highs-' + START + '.js'), '/* Real single-game career highs (tools/build-highs.js, from ESPN game logs). r/p: regular season and playoffs before 2026-27,\n   t: 2026-27 regular season games so far. [value, games at that value, first date, opponent] */\n' +
    'window.CAREER_HIGHS = window.CAREER_HIGHS || {};\nwindow.CAREER_HIGHS[' + START + '] = ' + JSON.stringify(out) + ';\n');
  console.log('wrote data/highs-' + START + '.js (' + Math.round(fs.statSync(path.join(__dirname, '..', 'data', 'highs-' + START + '.js')).size / 1024) + ' KB)');
})().catch(e => { console.error(e.message || e); process.exit(1); });
