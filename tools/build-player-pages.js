// Real, crawlable pages built from the game's own ratings data, so search engines (and the AdSense review) see
// unique content without running the app: /players/<id>/ for every player who peaked at 75+, /players/ (A-Z),
// /seasons/<year>/ for every season, /seasons/ and a full sitemap.xml (also keeps the info pages from build-info-pages.js).
// Run after ratings or rosters change, then rebuild info pages if the guides changed:
//   node tools/build-player-pages.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..') + '/', SITE = 'https://playstartingfive.com', YEAR = new Date().getFullYear();
global.window = global; console.warn = () => {}; global.document = undefined;
require(ROOT + 'data/league2012.js');
require(ROOT + 'js/challenge.js');
const C = window.CHALLENGE;
const MIN_PEAK = 75;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lbl = y => (y - 1) + '-' + String(y).slice(2);
const ATTR_NAME = { close: 'close shooting', mid: 'mid-range shooting', three: 'three-point shooting', ft: 'free throws', layup: 'finishing at the rim',
  dunk: 'dunking', post: 'post scoring', handle: 'ball handling', pass: 'passing', oreb: 'offensive rebounding', dreb: 'defensive rebounding',
  steal: 'steals', block: 'shot blocking', perD: 'perimeter defense', intD: 'interior defense', speed: 'speed', vert: 'leaping', strength: 'strength',
  stamina: 'stamina', durability: 'durability', oiq: 'offensive IQ', diq: 'defensive IQ' };
const POS_NAME = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };
const ht = n => n ? Math.floor(n / 12) + "'" + (n % 12) + '"' : '';
const tier = o => o >= 90 ? 'an all-time great' : o >= 85 ? 'a superstar' : o >= 80 ? 'an All-Star level player' : o >= 75 ? 'a quality starter' : 'a role player';

// ---------- load every season ----------
const seasons = {};            // year -> { label, teams, champion, realMvp, players }
const by = {};                 // id -> { name, rows: [{year, team, ovr, pos, age, ht, wt, stats, attrs, tend, rookie}] }
C.SEASONS.forEach(s => {
  if (s.ready === false) return;
  if (!C.loaded(s.year)) {
    const f = s.file && ROOT + s.file.replace(/^\//, '').replace(/\?.*$/, '');
    if (!f || !fs.existsSync(f)) return;
    require(f);
  }
  const d = C.seasonData(s.year);
  if (!d) return;
  const teamBy = {}; (d.teams || []).forEach(t => { teamBy[t.abbr] = t; });
  const list = d.players.concat(d.free || []).filter(p => p && p.id && p.name && p.ovr);
  seasons[s.year] = { year: s.year, label: d.label || lbl(s.year), teams: d.teams || [], teamBy, champion: d.champion, realMvp: d.realMvp, players: list };
  list.forEach(p => {
    const e = by[p.id] || (by[p.id] = { id: p.id, name: p.name, rows: [] });
    e.rows.push({ year: s.year, team: p.team || 'FA', ovr: p.ovr, pos: String(p.pos || '').split(/[-\/]/)[0], age: p.age, ht: p.ht, wt: p.wt,
      stats: p.stats || {}, attrs: p.attrs || {}, tend: p.tend || {}, rookie: !!p.rookie });
  });
});
Object.values(by).forEach(e => e.rows.sort((a, b) => a.year - b.year));
const years = Object.keys(seasons).map(Number).sort((a, b) => a - b);
const teamName = (y, ab) => { const t = seasons[y] && seasons[y].teamBy[ab]; return t ? t.city + ' ' + t.name : (ab === 'FA' ? 'free agency' : ab); };
const teamShort = (y, ab) => { const t = seasons[y] && seasons[y].teamBy[ab]; return t ? t.name : ab; };

// ---------- page shell (same look as the info pages) ----------
const NAV = [['/players/', 'Players'], ['/seasons/', 'Seasons'], ['/how-to-play/', 'How to Play'], ['/daily-guide/', 'Daily Guide']];
const FOOT = [['how-to-play', 'How to Play'], ['daily-guide', 'Daily Guide'], ['patch-notes', 'Patch Notes'], ['players', 'Players'], ['seasons', 'Seasons'],
  ['about', 'About'], ['faq', 'FAQ'], ['contact', 'Contact'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['disclaimer', 'Disclaimer']];
function shell(url, title, desc, body, on) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Starting Five</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:title" content="${esc(title)} | Starting Five"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/assets/icon-512.png"><meta property="og:url" content="${SITE}${url}">
<link rel="icon" href="/favicon.ico" sizes="48x48"><meta name="theme-color" content="#16140f">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/pages.css">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8351957055640154" crossorigin="anonymous"></script>
</head>
<body>
<header class="pg-top"><div class="pg-in"><a class="pg-wm" href="/">STARTING <b>FIVE</b></a><nav class="pg-nav">${NAV.map(([h, l]) => `<a href="${h}"${h === on ? ' class="on"' : ''}>${esc(l)}</a>`).join('')}</nav><a class="pg-play" href="/">PLAY</a></div></header>
<main class="pg-in pg-main">
${body}
</main>
<footer class="pg-foot"><div class="pg-in"><div class="pg-fl">${FOOT.map(([r, l]) => `<a href="/${r}/">${esc(l)}</a>`).join('')}</div>
<p>&copy; ${YEAR} Starting Five. A free, fan-made basketball game. Not affiliated with the NBA, its teams or players. Ratings are our own estimates.</p></div></footer>
</body></html>
`;
}
const write = (rel, html) => { fs.mkdirSync(ROOT + rel, { recursive: true }); fs.writeFileSync(ROOT + rel + 'index.html', html); };

// ---------- player pages ----------
const keep = Object.values(by).filter(e => Math.max.apply(null, e.rows.map(r => r.ovr)) >= MIN_PEAK).sort((a, b) => a.name.localeCompare(b.name));
const keepIds = new Set(keep.map(e => e.id));
const plink = (id, name) => keepIds.has(id) ? `<a href="/players/${id}/">${esc(name)}</a>` : esc(name);
const num = (v, d) => v == null || isNaN(v) ? '' : Number(v).toFixed(d == null ? 1 : d);
const pct = v => v == null || isNaN(v) ? '' : (v <= 1 ? (v * 100).toFixed(1) : Number(v).toFixed(1));

function playerPage(e) {
  const rows = e.rows, peak = rows.reduce((a, b) => b.ovr > a.ovr ? b : a);
  const first = rows[0], last = rows[rows.length - 1];
  const teams = []; rows.forEach(r => { const n = teamShort(r.year, r.team); if (r.team !== 'FA' && teams.indexOf(n) < 0) teams.push(n); });
  const pos = POS_NAME[peak.pos] || 'player';
  const at = peak.attrs, ak = Object.keys(at).filter(k => at[k] != null).sort((a, b) => at[b] - at[a]);
  const best = ak.slice(0, 3).map(k => ATTR_NAME[k] || k), worst = ak.slice(-2).map(k => ATTR_NAME[k] || k);
  const span = first.year === last.year ? lbl(first.year) : lbl(first.year) + ' to ' + lbl(last.year);
  const up = rows.filter(r => r.year < peak.year), down = rows.filter(r => r.year > peak.year);
  let arc = '';
  if (rows.length === 1) arc = `${e.name} appears in one season of the game, ${lbl(peak.year)}.`;
  else if (!up.length) arc = `${e.name} starts at his best in ${lbl(first.year)} and ${down.length ? 'trends down from there' : 'holds steady'}.`;
  else if (!down.length) arc = `${e.name} is still climbing: his highest rating is his latest season, ${lbl(last.year)}.`;
  else arc = `${e.name} peaks in ${lbl(peak.year)} at ${peak.ovr} overall, after ${up.length} season${up.length > 1 ? 's' : ''} of growth, and has ${down.length} season${down.length > 1 ? 's' : ''} on the way down.`;
  const t = peak.tend || {};
  const style = [];
  if (t.usage != null) style.push(t.usage >= 75 ? 'a high-usage scorer who wants the ball' : t.usage <= 40 ? 'a low-usage role player who fits around stars' : 'a balanced offensive piece');
  if (t.three != null && t.three >= 60) style.push('takes plenty of threes');
  if (t.rim != null && t.rim >= 65) style.push('lives at the rim');
  if (t.pass != null && t.pass >= 65) style.push('looks to pass first');
  const ps = peak.stats || {};
  const line = (ps.pts != null) ? `${num(ps.pts)} points, ${num(ps.reb)} rebounds and ${num(ps.ast)} assists per game` : '';
  const lede = `${e.name} is ${tier(peak.ovr)} in Starting Five, rated ${peak.ovr} overall at his peak in ${lbl(peak.year)} as a ${pos} for ${teamName(peak.year, peak.team)}.`;
  const p1 = `${lede} In the game he covers ${span} (${rows.length} season${rows.length > 1 ? 's' : ''})${teams.length ? ' with ' + teams.slice(0, 6).join(', ') + (teams.length > 6 ? ' and more' : '') : ''}. ${arc}`;
  const p2 = `At his peak the ratings point to ${best.join(', ')} as his strengths${worst.length ? ', and ' + worst.join(' and ') + ' as the weakest parts of his game' : ''}.` +
    (style.length ? ` On the court he plays as ${style.join(', ')}.` : '') + (line ? ` That season's line in our data: ${line}.` : '');
  const p3 = `Ratings in Starting Five are fitted from real Basketball-Reference stats to the 2K13 scale, so a ${peak.ovr} here means what it meant in that game. Use ${e.name} in the Daily auction, Head to Head or Build Any Team, and see how he fits next to four other players.`;

  const attrRows = ak.slice(0, 10).map(k => `<tr><td>${esc(ATTR_NAME[k] || k)}</td><td><div class="pg-bar"><i style="width:${Math.max(4, Math.min(100, at[k]))}%"></i></div></td><td>${at[k]}</td></tr>`).join('');
  const seasonRows = rows.slice().reverse().map(r => {
    const s = r.stats || {};
    return `<tr><td><a href="/seasons/${r.year}/">${lbl(r.year)}</a></td><td>${esc(teamShort(r.year, r.team))}</td><td>${esc(r.pos)}</td><td>${r.age || ''}</td><td><b>${r.ovr}</b></td><td>${num(s.pts)}</td><td>${num(s.reb)}</td><td>${num(s.ast)}</td><td>${pct(s.fgp)}</td><td>${pct(s.tpp)}</td></tr>`;
  }).join('');
  const mates = (seasons[peak.year].players || []).filter(p => p.team === peak.team && p.id !== e.id).sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const mateLinks = mates.map(p => `<li>${plink(p.id, p.name)} <span>${p.ovr}</span></li>`).join('');
  const bio = [peak.ht ? ht(peak.ht) : '', peak.wt ? peak.wt + ' lb' : '', pos].filter(Boolean).join(' | ');
  const body = `<p class="pg-crumb"><a href="/players/">Players</a> / ${esc(e.name)}</p>
<h1>${esc(e.name).toUpperCase()}</h1>
<p class="pg-lead">${esc(bio)}${bio ? ' | ' : ''}Peak ${peak.ovr} OVR (${lbl(peak.year)})</p>
<div class="pg-prose"><p>${esc(p1)}</p><p>${esc(p2)}</p><p>${esc(p3)}</p></div>
<h2 class="pg-h2">PEAK RATINGS, ${lbl(peak.year)}</h2>
<table class="pg-tbl pg-attr"><tbody>${attrRows}</tbody></table>
<h2 class="pg-h2">SEASON BY SEASON</h2>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Season</th><th>Team</th><th>Pos</th><th>Age</th><th>OVR</th><th>PTS</th><th>REB</th><th>AST</th><th>FG%</th><th>3P%</th></tr></thead><tbody>${seasonRows}</tbody></table></div>
${mateLinks ? `<h2 class="pg-h2">${lbl(peak.year)} ${esc(teamShort(peak.year, peak.team).toUpperCase())} TEAMMATES</h2><ul class="pg-list">${mateLinks}</ul>` : ''}
<div class="pg-cta"><a class="pg-btn gold big" href="/#/daily">PLAY TODAY'S DAILY</a></div>`;
  const title = `${e.name} Ratings and Career | Peak ${peak.ovr} OVR`;
  const desc = `${e.name}: ${peak.ovr} overall at his ${lbl(peak.year)} peak, ${rows.length} season${rows.length > 1 ? 's' : ''} of ratings, attributes and stats in Starting Five.`;
  return shell('/players/' + e.id + '/', title, desc, body, '/players/');
}
keep.forEach(e => write('players/' + e.id + '/', playerPage(e)));

// ---------- players index (A-Z) ----------
const groups = {};
keep.forEach(e => { const ln = e.name.trim().split(/\s+/).slice(-1)[0]; const L = (ln[0] || '#').toUpperCase(); (groups[L] = groups[L] || []).push(e); });
const letters = Object.keys(groups).sort();
const peakOf = e => Math.max.apply(null, e.rows.map(r => r.ovr));
write('players/', shell('/players/', 'All Players', `${keep.length} NBA players rated in Starting Five, with peak ratings, attributes and season by season stats.`,
  `<h1>PLAYERS</h1><p class="pg-lead">${keep.length} players rated 75 or higher at their peak, across ${years.length} seasons from ${lbl(years[0])} to ${lbl(years[years.length - 1])}.</p>
<div class="pg-chips pg-az">${letters.map(L => `<a href="#l-${L}">${L}</a>`).join('')}</div>
${letters.map(L => `<h2 class="pg-h2" id="l-${L}">${L}</h2><ul class="pg-list pg-cols">${groups[L].sort((a, b) => a.name.localeCompare(b.name)).map(e => `<li><a href="/players/${e.id}/">${esc(e.name)}</a> <span>${peakOf(e)}</span></li>`).join('')}</ul>`).join('')}`, '/players/'));

// ---------- season pages ----------
function seasonPage(y) {
  const S = seasons[y], top = S.players.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 25);
  const recs = S.teams.filter(t => t.record).sort((a, b) => b.record.w - a.record.w);
  const champ = typeof S.champion === 'string' ? S.champion : (S.champion && (S.champion.name || S.champion.abbr)) || '';
  const mvp = typeof S.realMvp === 'string' ? S.realMvp : (S.realMvp && S.realMvp.name) || '';
  const intro = `The ${S.label} NBA season in Starting Five: ${S.teams.length} teams and ${S.players.length} rated players.` +
    (champ ? ` ${champ} won the title.` : '') + (mvp ? ` ${mvp} was the league MVP.` : '') +
    ` ${top[0] ? top[0].name + ' is the highest rated player at ' + top[0].ovr + ' overall.' : ''}`;
  const near = [y - 1, y + 1].filter(z => seasons[z]);
  const body = `<p class="pg-crumb"><a href="/seasons/">Seasons</a> / ${S.label}</p>
<h1>${S.label} SEASON</h1>
<div class="pg-prose"><p>${esc(intro)}</p><p>Every player below is rated on the 2K13 scale, fitted from real Basketball-Reference stats for that year. Pick any of these seasons in Build Any Team or the Draft Challenge and play with the roster.</p></div>
<h2 class="pg-h2">TOP 25 PLAYERS</h2>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>OVR</th></tr></thead><tbody>${top.map((p, i) => `<tr><td>${i + 1}</td><td>${plink(p.id, p.name)}</td><td>${esc(teamShort(y, p.team))}</td><td>${esc(String(p.pos || '').split(/[-\/]/)[0])}</td><td><b>${p.ovr}</b></td></tr>`).join('')}</tbody></table></div>
${recs.length ? `<h2 class="pg-h2">STANDINGS</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Team</th><th>W</th><th>L</th></tr></thead><tbody>${recs.map(t => `<tr><td>${esc(t.city + ' ' + t.name)}</td><td>${t.record.w}</td><td>${t.record.l}</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="pg-lead">${near.map(z => `<a href="/seasons/${z}/">${lbl(z)} season</a>`).join(' | ')}</p>
<div class="pg-cta"><a class="pg-btn gold big" href="/">PLAY STARTING FIVE</a></div>`;
  return shell('/seasons/' + y + '/', `${S.label} NBA Season Ratings`, intro.slice(0, 200), body, '/seasons/');
}
years.forEach(y => write('seasons/' + y + '/', seasonPage(y)));
write('seasons/', shell('/seasons/', 'All Seasons', `Every NBA season from ${lbl(years[0])} to ${lbl(years[years.length - 1])} in Starting Five: top players, standings and ratings.`,
  `<h1>SEASONS</h1><p class="pg-lead">${years.length} seasons, ${lbl(years[0])} to ${lbl(years[years.length - 1])}. Top players and standings for each.</p>
<ul class="pg-list pg-cols">${years.slice().reverse().map(y => `<li><a href="/seasons/${y}/">${lbl(y)}</a></li>`).join('')}</ul>`, '/seasons/'));

// ---------- sitemap ----------
const info = ['', 'how-to-play/', 'daily-guide/', 'patch-notes/', 'about/', 'faq/', 'contact/', 'privacy/', 'terms/', 'disclaimer/', 'players/', 'seasons/'];
const urls = info.concat(years.map(y => 'seasons/' + y + '/'), keep.map(e => 'players/' + e.id + '/'));
fs.writeFileSync(ROOT + 'sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => '  <url><loc>' + SITE + '/' + u + '</loc></url>').join('\n') + '\n</urlset>\n');
console.log(keep.length + ' player pages, ' + years.length + ' season pages, sitemap ' + urls.length + ' urls');
