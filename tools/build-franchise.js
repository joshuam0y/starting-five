// Franchise history (data/franchise.js, loaded only on the franchise page): every season's record and playoff result,
// and every player-season with each franchise, 1946-47 to 2025-26, from Basketball-Reference. The page shows it as of the
// save's start year (only seasons before it), then adds what the save has played.
//   node tools/build-franchise.js --write
// window.FRANCHISE = { names: {id: name}, seasons: {ABBR: [[year, w, l, playoffs]]}, players: {ABBR: [[year, id, g, pts, reb, ast, stl, blk, tpm]]} }
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const WRITE = process.argv.includes('--write');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CACHE = path.join(os.tmpdir(), 'sf-bbref-fr');
if (!fs.existsSync(CACHE)) fs.mkdirSync(CACHE);
async function page(url) {
  const f = path.join(CACHE, url.replace(/[^a-z0-9]+/gi, '_'));
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  for (let k = 0; k < 5; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': 'starting-five-data-build' } }); if (r.ok) { const t = (await r.text()).replace(/<!--|-->/g, ''); fs.writeFileSync(f, t); await sleep(3600); return t; } if (r.status === 404) return ''; } catch (e) { /* retry */ }
    await sleep(12000 * (k + 1));
  }
  throw new Error('Basketball-Reference did not answer: ' + url);
}
// every team code Basketball-Reference has used -> the franchise in this game (NBA lineage: Charlotte keeps 1988-2002)
const LINE = {
  ATL: 'ATL', STL: 'ATL', MLH: 'ATL', TRI: 'ATL', BOS: 'BOS', NJN: 'BKN', BRK: 'BKN', NYN: 'BKN', NYA: 'BKN', NJA: 'BKN',
  CHA: 'CHA', CHO: 'CHA', CHH: 'CHA', CHI: 'CHI', CLE: 'CLE', DAL: 'DAL', DEN: 'DEN', DNA: 'DEN', DET: 'DET', FTW: 'DET',
  GSW: 'GSW', SFW: 'GSW', PHW: 'GSW', HOU: 'HOU', SDR: 'HOU', IND: 'IND', INA: 'IND', LAC: 'LAC', SDC: 'LAC', BUF: 'LAC',
  LAL: 'LAL', MNL: 'LAL', MEM: 'MEM', VAN: 'MEM', MIA: 'MIA', MIL: 'MIL', MIN: 'MIN', NOH: 'NOH', NOK: 'NOH', NOP: 'NOH',
  NYK: 'NYK', OKC: 'OKC', SEA: 'OKC', ORL: 'ORL', PHI: 'PHI', SYR: 'PHI', PHO: 'PHX', POR: 'POR', SAC: 'SAC', KCK: 'SAC',
  KCO: 'SAC', CIN: 'SAC', ROC: 'SAC', SAS: 'SAS', SAA: 'SAS', TOR: 'TOR', UTA: 'UTA', NOJ: 'UTA', WAS: 'WAS', WSB: 'WAS',
  CAP: 'WAS', BAL: 'WAS', CHZ: 'WAS', CHP: 'WAS'
};
const FR = ['ATL', 'BOS', 'NJN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NOH', 'NYK', 'OKC', 'ORL', 'PHI', 'PHO', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS'];
const rows = html => html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
const cell = (r, k) => { const m = r.match(new RegExp('data-stat="' + k + '"[^>]*>([\\s\\S]*?)</t[dh]>')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };

(async () => {
  const out = { names: {}, seasons: {}, players: {} };
  // franchise pages: one row per season (NBA seasons only; the ABA years of the Spurs, Pacers, Nuggets and Nets stay out)
  for (const f of FR) {
    const html = await page('https://www.basketball-reference.com/teams/' + f + '/');
    rows(html).forEach(r => {
      const lg = cell(r, 'lg_id'), season = cell(r, 'season'), w = +cell(r, 'wins'), l = +cell(r, 'losses');
      if (!/NBA|BAA/.test(lg) || !/^\d{4}-\d{2}$/.test(season)) return;
      const y = +season.slice(0, 4) + 1, team = (r.match(/\/teams\/(\w{3})\//) || [])[1], abbr = LINE[team] || LINE[f] || f;
      const po = cell(r, 'rank_team_playoffs') || '';
      (out.seasons[abbr] = out.seasons[abbr] || []).push([y, w, l, po.replace(/\s+/g, ' ')]);
    });
    console.log(f + ': ' + ((out.seasons[LINE[f] || f] || []).length) + ' seasons');
  }
  // league totals pages: every player-season with each team
  for (let y = 1947; y <= 2026; y++) {
    const html = await page('https://www.basketball-reference.com/leagues/' + (y <= 1949 ? 'BAA' : 'NBA') + '_' + y + '_totals.html');
    let n = 0;
    rows(html).forEach(r => {
      const id = (r.match(/\/players\/\w\/(\w+)\.html/) || [])[1], tm = cell(r, 'team_id') || cell(r, 'team_name_abbr');
      const abbr = LINE[tm]; if (!id || !abbr) return;   // TOT / 2TM rows and defunct teams skip
      const v = k => +cell(r, k) || 0;
      out.names[id] = out.names[id] || cell(r, 'player') || cell(r, 'name_display');
      (out.players[abbr] = out.players[abbr] || []).push([y, id, v('g') || v('games'), v('pts'), v('trb'), v('ast'), v('stl'), v('blk'), v('fg3')]);
      n++;
    });
    if (y % 10 === 0) console.log(y + ': ' + n + ' player-seasons');
  }
  const bos = (out.players.BOS || []).reduce((m, x) => { m[x[1]] = (m[x[1]] || 0) + x[3]; return m; }, {});
  console.log('Celtics points leaders:', Object.keys(bos).sort((a, b) => bos[b] - bos[a]).slice(0, 3).map(id => out.names[id] + ' ' + bos[id]).join(', '));
  if (!WRITE) return;
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'franchise.js'), '/* Franchise history from Basketball-Reference (tools/build-franchise.js): seasons [year, w, l, playoffs] and\n   player-seasons [year, id, g, pts, reb, ast, stl, blk, 3pm] by franchise. Loaded only by the franchise page. */\n' +
    'window.FRANCHISE = ' + JSON.stringify(out) + ';\n');
  console.log('wrote data/franchise.js (' + Math.round(fs.statSync(path.join(__dirname, '..', 'data', 'franchise.js')).size / 1024) + ' KB)');
})().catch(e => { console.error(e.message || e); process.exit(1); });
