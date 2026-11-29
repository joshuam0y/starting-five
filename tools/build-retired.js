// Every retired number today (Wikipedia, List of NBA retired numbers) with the player's last NBA season (data/franchise.js):
// a number can only be retired after his career, so the jerseys page shows it in a league that starts after that season.
//   node tools/build-retired.js [file.wiki] --write   (writes data/retired.js: window.RETIRED = [[team, number, name, tenureEnd, lastSeason]])
'use strict';
const fs = require('fs');
const path = require('path');
const WRITE = process.argv.includes('--write');
const TEAMS = { 'Atlanta Hawks': 'ATL', 'Boston Celtics': 'BOS', 'Brooklyn Nets': 'BKN', 'Charlotte Hornets': 'CHA', 'Chicago Bulls': 'CHI', 'Cleveland Cavaliers': 'CLE',
  'Dallas Mavericks': 'DAL', 'Denver Nuggets': 'DEN', 'Detroit Pistons': 'DET', 'Golden State Warriors': 'GSW', 'Houston Rockets': 'HOU', 'Indiana Pacers': 'IND',
  'Los Angeles Clippers': 'LAC', 'Los Angeles Lakers': 'LAL', 'Memphis Grizzlies': 'MEM', 'Miami Heat': 'MIA', 'Milwaukee Bucks': 'MIL', 'Minnesota Timberwolves': 'MIN',
  'New Orleans Pelicans': 'NOH', 'New York Knicks': 'NYK', 'Oklahoma City Thunder': 'OKC', 'Orlando Magic': 'ORL', 'Philadelphia 76ers': 'PHI', 'Phoenix Suns': 'PHX',
  'Portland Trail Blazers': 'POR', 'Sacramento Kings': 'SAC', 'San Antonio Spurs': 'SAS', 'Toronto Raptors': 'TOR', 'Utah Jazz': 'UTA', 'Washington Wizards': 'WAS' };
const plain = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const src = fs.readFileSync(process.argv.find(a => /\.wiki$/.test(a)), 'utf8');
const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '..', 'data', 'franchise.js'), 'utf8'))(w);
const F = w.FRANCHISE, last = {};
Object.keys(F.players).forEach(t => F.players[t].forEach(x => { const n = plain(F.names[x[1]]); last[n] = Math.max(last[n] || 0, x[0]); }));
const out = [];
let team = null;
src.split(/\n\|-\s*\n/).forEach(block => {
  const tm = block.match(/\[\[([A-Z][^\]|]+?)\]\]/); if (tm && TEAMS[tm[1]]) team = TEAMS[tm[1]];
  const num = (block.match(/\{\{nts\|(\d+)\}\}/) || [])[1];
  const sn = block.match(/\{\{sortname\|([^|}]+)\|([^|}]+)/);
  const ten = block.match(/\|\s*(\d{4})\s*[–-]\s*(\d{4}|present)?/);
  if (!team || num == null || !sn) return;
  const name = (sn[1] + ' ' + sn[2]).trim(), end = ten && ten[2] && /\d/.test(ten[2]) ? +ten[2] : ten ? +ten[1] : null;
  out.push([team, num, name, end, last[plain(name)] || null]);
});
console.log(out.length + ' retired numbers; samples:', out.filter(x => /Bryant|Duncan|Nowitzki|Garnett|Russell/.test(x[2])).map(x => x.join(' ')).join(' | '));
if (WRITE) fs.writeFileSync(path.join(__dirname, '..', 'data', 'retired.js'), '/* Retired numbers today (Wikipedia) with the player\'s last NBA season (tools/build-retired.js):\n   [team, number, name, last season with that team, last NBA season]. */\nwindow.RETIRED = ' + JSON.stringify(out) + ';\n');
