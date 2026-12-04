// Real NBA awards from 2016-17 on (the start files stop after 2015-16, except titles), from Basketball-Reference:
// MVP, ROY, DPOY, 6MOY, MIP, All-NBA, All-Defensive, All-Rookie, All-Star, Finals MVP, Scoring Champion.
//   node tools/build-awards-recent.js           check only
//   node tools/build-awards-recent.js --write   writes data/awards-recent.js
// window.AWARDS_RECENT = { [bbrefId]: [{year, award}] }; js/league.js mergePrior adds the seasons before the start year.
'use strict';
const fs = require('fs');
const path = require('path');
const WRITE = process.argv.includes('--write');
const FIRST = +process.env.FIRST || 2017, LAST = 2026;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function page(url) {
  for (let k = 0; k < 4; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': 'starting-five-data-build' } }); if (r.ok) return (await r.text()).replace(/<!--|-->/g, ''); } catch (e) { /* retry */ }
    await sleep(8000 * (k + 1));
  }
  throw new Error('Basketball-Reference did not answer: ' + url);
}
const table = (html, id) => { const m = html.match(new RegExp('<table[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)</table>')); return m ? m[1] : ''; };
const rows = t => (t.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []);
const pid = r => { const m = r.match(/\/players\/\w\/(\w+)\.html/); return m ? m[1] : null; };
const cell = (r, stat) => { const m = r.match(new RegExp('data-stat="' + stat + '"[^>]*>([\\s\\S]*?)</t[dh]>')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
const ORD = { 1: '1st', 2: '2nd', 3: '3rd' };
// From 2024-25 the All-Star Game is a four-team tournament and the page has box scores for the final only:
// the full selections (with injury replacements and those hurt), from Wikipedia
const ALLSTARS = {
  2025: "Jalen Brunson, Donovan Mitchell, Jayson Tatum, Giannis Antetokounmpo, Karl-Anthony Towns, Jaylen Brown, Cade Cunningham, Darius Garland, Tyler Herro, Damian Lillard, Evan Mobley, Pascal Siakam, Trae Young, Shai Gilgeous-Alexander, Stephen Curry, LeBron James, Kevin Durant, Nikola Jokic, Anthony Edwards, James Harden, Jaren Jackson Jr., Jalen Williams, Anthony Davis, Alperen Sengun, Victor Wembanyama, Kyrie Irving",
  2026: "Giannis Antetokounmpo, Jaylen Brown, Jalen Brunson, Cade Cunningham, Tyrese Maxey, Scottie Barnes, Jalen Duren, Brandon Ingram, Jalen Johnson, Donovan Mitchell, Norman Powell, Pascal Siakam, Karl-Anthony Towns, Stephen Curry, Luka Doncic, Shai Gilgeous-Alexander, Nikola Jokic, Victor Wembanyama, Deni Avdija, Devin Booker, Kevin Durant, Anthony Edwards, Chet Holmgren, LeBron James, Kawhi Leonard, Jamal Murray, Alperen Sengun, De'Aaron Fox"
};
const plain = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]/g, '');
const W27 = {}; new Function('window', fs.readFileSync(path.join(__dirname, '..', 'data', 'start-2027.js'), 'utf8'))(W27);
const BY_NAME = {}; W27.START_LEAGUES[2027].players.forEach(p => { BY_NAME[plain(p.name)] = p.id; });

(async () => {
  const out = {}, add = (id, year, award) => { if (!id) return; (out[id] = out[id] || []); if (!out[id].some(x => x.year === year && x.award === award)) out[id].push({ year, award }); };
  for (let y = FIRST; y <= LAST; y++) {
    const aw = await page('https://www.basketball-reference.com/awards/awards_' + y + '.html');
    [['mvp', 'MVP'], ['roy', 'ROY'], ['dpoy', 'DPOY'], ['smoy', '6MOY'], ['mip', 'MIP']].forEach(([id, name]) => {
      const win = rows(table(aw, id)).find(r => /^1T?$/.test(cell(r, 'rank')));
      add(win && pid(win), y, name);
    });
    [['leading_all_nba', 'All-NBA'], ['leading_all_defense', 'All-Defensive'], ['leading_all_rookie', 'All-Rookie']].forEach(([id, name]) => {
      rows(table(aw, id)).forEach(r => {
        const team = (cell(r, 'all_team') || cell(r, 'number_tm') || r.replace(/<[^>]+>/g, '|').split('|').map(x => x.trim()).filter(Boolean)[0] || '').match(/^([123])/);
        if (team && pid(r)) add(pid(r), y, name + ' ' + ORD[team[1]] + ' Team');
      });
    });
    await sleep(3500);
    const as = await page('https://www.basketball-reference.com/allstar/NBA_' + y + '.html');
    // every player on an All-Star roster (selected, replacements, and those hurt who could not play)
    const ids = new Set();
    (as.match(/<table[^>]*class="[^"]*stats_table[^"]*"[^>]*>[\s\S]*?<\/table>/g) || []).forEach(t => rows(t).forEach(r => { const i = pid(r); if (i) ids.add(i); }));
    (as.match(/<div[^>]*id="[^"]*(injur|not_play|dnp)[^"]*"[\s\S]*?<\/div>/gi) || []).forEach(t => (t.match(/\/players\/\w\/(\w+)\.html/g) || []).forEach(h => ids.add(h.match(/(\w+)\.html/)[1])));
    // selected but hurt: the notes under the box scores ("Did not play due to injury; replaced by ...")
    (as.match(/<a href="\/players\/\w\/(\w+)\.html">[^<]+<\/a>[^<]*?Did not play due to injury/g) || []).forEach(m => ids.add(m.match(/\/(\w+)\.html/)[1]));
    if (ALLSTARS[y]) ALLSTARS[y].split(', ').forEach(n => { const i = BY_NAME[plain(n)]; if (i) ids.add(i); else console.log('  no id for All-Star ' + n); });
    ids.forEach(i => add(i, y, 'All-Star'));
    console.log(y + ': ' + Object.values(out).reduce((n, l) => n + l.filter(x => x.year === y).length, 0) + ' awards, ' + ids.size + ' All-Stars');
    await sleep(3500);
  }
  const fm = await page('https://www.basketball-reference.com/awards/finals_mvp.html');
  rows(table(fm, 'finals_mvp_NBA') || table(fm, 'finals_mvp')).forEach(r => { const y = +(cell(r, 'season') || '').slice(0, 4) + 1; if (y >= FIRST && y <= LAST) add(pid(r), y, 'Finals MVP'); });
  await sleep(3500);
  const sc = await page('https://www.basketball-reference.com/leaders/pts_per_g_yearly.html');
  rows(table(sc, 'stats_NBA') || table(sc, 'leaders')).forEach(r => { const y = +(cell(r, 'season') || '').slice(0, 4) + 1; if (y >= FIRST && y <= LAST && pid(r)) add(pid(r), y, 'Scoring Champion'); });
  Object.keys(out).forEach(id => out[id].sort((a, b) => a.year - b.year));
  const show = id => id + ': ' + (out[id] || []).map(x => x.year + ' ' + x.award).join(', ');
  ['tatumja01', 'jokicni01', 'jamesle01', 'gilgesh01', 'wembavi01'].forEach(id => console.log(show(id)));
  const kinds = {}; Object.values(out).forEach(l => l.forEach(x => { kinds[x.award] = (kinds[x.award] || 0) + 1; }));
  console.log(JSON.stringify(kinds));
  if (!WRITE) return;
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'awards-recent.js'), '/* Real NBA awards ' + (FIRST - 1) + '-' + String(FIRST).slice(2) + ' to ' + (LAST - 1) + '-' + String(LAST).slice(2) + ' (tools/build-awards-recent.js, Basketball-Reference), same names as data/awards-prior.js.\n   js/league.js adds the seasons before a start year to that start\'s awards. */\n' +
    'window.AWARDS_RECENT = ' + JSON.stringify(out) + ';\n');
  console.log('wrote data/awards-recent.js');
})().catch(e => { console.error(e.message || e); process.exit(1); });
