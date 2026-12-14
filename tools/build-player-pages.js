// Real, crawlable pages built from the game's own ratings data, so search engines (and the AdSense review) see
// unique content without running the app: /players/<id>/ for every player who peaked at 75+, /players/ (A-Z),
// /seasons/<year>/ for every season, /seasons/, /daily/ and a full sitemap.xml (also keeps the info pages from build-info-pages.js).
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
require(ROOT + 'data/awards-prior.js'); require(ROOT + 'data/awards-recent.js');
const awardsOf = id => ((window.AWARDS_PRIOR || {})[id] || []).concat((window.AWARDS_RECENT || {})[id] || []);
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
// 2026-27 is still being played, so start-2027.js has no final record. The morning snapshot
// (data/today-2027.js, written by tools/update-today.js) has every finished game. Count them the
// same way the game does (js/ui-hub.js): [date, home, away, homeScore, awayScore]. The Cup final
// is already left out of that list.
(function applyTodayRecords() {
  const f = ROOT + 'data/today-2027.js';
  if (!fs.existsSync(f)) return;
  const w = {};
  new Function('window', fs.readFileSync(f, 'utf8'))(w);
  const T = w.TODAY_LEAGUES && w.TODAY_LEAGUES[2027];
  const S = seasons[2027];
  if (!T || !S || !T.results) return;
  const tally = {};
  S.teams.forEach(t => { tally[t.abbr] = { w: 0, l: 0 }; });
  T.results.forEach(r => {
    const home = r[1], away = r[2], hw = r[3] > r[4];
    if (!tally[home] || !tally[away]) return;
    [[home, hw], [away, !hw]].forEach(([ab, won]) => { tally[ab][won ? 'w' : 'l']++; });
  });
  S.teams.forEach(t => {
    if (t.real && (t.real.w || t.real.l)) return;
    if (tally[t.abbr]) t.real = tally[t.abbr];
  });
  S.asOf = T.date || '';
})();
const teamName = (y, ab) => { const t = seasons[y] && seasons[y].teamBy[ab]; return t ? t.city + ' ' + t.name : (ab === 'FA' ? 'free agency' : ab); };
const teamShort = (y, ab) => { const t = seasons[y] && seasons[y].teamBy[ab]; return t ? t.name : ab; };
// Win-loss lives on team.real after challenge.js loads a season (era files store team.record, start files store league.real[abbr]).
function recOf(t) {
  const r = t && (t.real || t.record);
  if (!r || r.w == null || r.l == null) return null;
  return { w: r.w, l: r.l };
}
function champName(y, champ) {
  if (!champ) return '';
  if (typeof champ === 'object') champ = champ.abbr || champ.name || '';
  const ab = String(champ).trim();
  if (!ab) return '';
  const named = teamName(y, ab);
  return named !== ab ? named : ab;
}
// The 2016-17 era file codes the Pelicans as NOP. Every other season of that franchise is NOH.
const FRANCHISE_ALIAS = { NOP: 'NOH' };
const canonAb = ab => FRANCHISE_ALIAS[ab] || ab;

// ---------- page shell (same look as the info pages) ----------
const NAV = [['/players/', 'Players'], ['/top/', 'Top 100'], ['/teams/', 'Teams'], ['/seasons/', 'Seasons'], ['/how-to-play/', 'How to Play'], ['/daily-guide/', 'Daily Guide']];
const FOOT = [['how-to-play', 'How to Play'], ['daily-guide', 'Daily Guide'], ['patch-notes', 'Patch Notes'], ['players', 'Players'], ['top', 'Top 100'], ['teams', 'Teams'], ['seasons', 'Seasons'],
  ['about', 'About'], ['faq', 'FAQ'], ['contact', 'Contact'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['disclaimer', 'Disclaimer']];
function shell(url, title, desc, body, on, opts) {
  opts = opts || {};
  const canon = opts.canonical || (SITE + url);
  const robots = opts.robots ? `<meta name="robots" content="${esc(opts.robots)}">\n` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Starting Five</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}">
${robots}<meta property="og:title" content="${esc(title)} | Starting Five"><meta property="og:description" content="${esc(desc)}">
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
const teamIds = {}; years.forEach(y => seasons[y].teams.forEach(t => { teamIds[t.abbr] = 1; }));
const tlink = (y, ab) => {
  const dest = canonAb(ab);
  return (teamIds[ab] || teamIds[dest]) ? `<a href="/teams/${dest.toLowerCase()}/">${esc(teamShort(y, ab))}</a>` : esc(teamShort(y, ab));
};
const plink = (id, name) => keepIds.has(id) ? `<a href="/players/${id}/">${esc(name)}</a>` : esc(name);
const num = (v, d) => v == null || isNaN(v) ? '' : Number(v).toFixed(d == null ? 1 : d);
const pct = v => v == null || isNaN(v) ? '' : (v <= 1 ? (v * 100).toFixed(1) : Number(v).toFixed(1));

const peakOf = e => Math.max.apply(null, e.rows.map(r => r.ovr));
const AK = Object.keys(ATTR_NAME);
const peakRow = e => e.rows.reduce((a, b) => b.ovr > a.ovr ? b : a);
const similar = e => {
  const a = peakRow(e).attrs; if (!a || a.close == null) return [];
  const out = [];
  keep.forEach(o => { if (o.id === e.id) return; const b = peakRow(o).attrs; if (!b || b.close == null) return;
    let d = 0; AK.forEach(k => { const x = (a[k] || 0) - (b[k] || 0); d += x * x; }); out.push([d, o]); });
  return out.sort((x, y) => x[0] - y[0]).slice(0, 5).map(x => x[1]);
};
const AW_ORDER = ['Champion', 'MVP', 'Finals MVP', 'DPOY', 'ROY', 'Scoring Champion', '6MOY', 'MIP', 'All-NBA 1st Team', 'All-NBA 2nd Team', 'All-NBA 3rd Team', 'All-Defensive 1st Team', 'All-Defensive 2nd Team', 'All-Rookie 1st Team', 'All-Rookie 2nd Team', 'All-Star'];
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
    return `<tr><td><a href="/seasons/${r.year}/">${lbl(r.year)}</a></td><td>${tlink(r.year, r.team)}</td><td>${esc(r.pos)}</td><td>${r.age || ''}</td><td><b>${r.ovr}</b></td><td>${num(s.pts)}</td><td>${num(s.reb)}</td><td>${num(s.ast)}</td><td>${pct(s.fgp)}</td><td>${pct(s.tpp)}</td></tr>`;
  }).join('');
  const mates = (seasons[peak.year].players || []).filter(p => p.team === peak.team && p.id !== e.id).sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const mateLinks = mates.map(p => `<li>${plink(p.id, p.name)} <span>${p.ovr}</span></li>`).join('');
  const aw = awardsOf(e.id), cnt = {}; aw.forEach(a => { (cnt[a.award] = cnt[a.award] || []).push(a.year); });
  const awRows = AW_ORDER.filter(k => cnt[k]).map(k => `<tr><td>${esc(k)}</td><td>${cnt[k].length}</td><td>${cnt[k].map(y => lbl(y)).join(', ')}</td></tr>`).join('');
  const hl = [];
  if (cnt.MVP) hl.push(cnt.MVP.length + 'x MVP'); if (cnt.Champion) hl.push(cnt.Champion.length + 'x champion'); if (cnt['Finals MVP']) hl.push(cnt['Finals MVP'].length + 'x Finals MVP');
  if (cnt.DPOY) hl.push(cnt.DPOY.length + 'x Defensive Player of the Year'); if (cnt['All-Star']) hl.push(cnt['All-Star'].length + 'x All-Star');
  const nba = ['1st', '2nd', '3rd'].reduce((n, t) => n + (cnt['All-NBA ' + t + ' Team'] || []).length, 0); if (nba) hl.push(nba + 'x All-NBA');
  const awP = hl.length ? `<p>${esc(e.name)}'s real honors in our records: ${esc(hl.join(', '))}. Awards are tracked from the 1991-92 season on.</p>` : '';
  const sim = similar(e), simP = sim.length ? `<h2 class="pg-h2">SIMILAR PLAYERS</h2><p class="pg-lead">Closest attribute profiles at peak.</p><ul class="pg-list">${sim.map(o => `<li>${plink(o.id, o.name)} <span>${peakOf(o)} peak</span></li>`).join('')}</ul>` : '';
  const bio = [peak.ht ? ht(peak.ht) : '', peak.wt ? peak.wt + ' lb' : '', pos].filter(Boolean).join(' | ');
  const body = `<p class="pg-crumb"><a href="/players/">Players</a> / ${esc(e.name)}</p>
<h1>${esc(e.name).toUpperCase()}</h1>
<p class="pg-lead">${esc(bio)}${bio ? ' | ' : ''}Peak ${peak.ovr} OVR (${lbl(peak.year)})</p>
<div class="pg-prose"><p>${esc(p1)}</p><p>${esc(p2)}</p>${awP}<p>${esc(p3)}</p></div>
<h2 class="pg-h2">PEAK RATINGS, ${lbl(peak.year)}</h2>
<table class="pg-tbl pg-attr"><tbody>${attrRows}</tbody></table>
<h2 class="pg-h2">SEASON BY SEASON</h2>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Season</th><th>Team</th><th>Pos</th><th>Age</th><th>OVR</th><th>PTS</th><th>REB</th><th>AST</th><th>FG%</th><th>3P%</th></tr></thead><tbody>${seasonRows}</tbody></table></div>
${awRows ? `<h2 class="pg-h2">HONORS</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Honor</th><th>Times</th><th>Seasons</th></tr></thead><tbody>${awRows}</tbody></table></div>` : ''}
${simP}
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
write('players/', shell('/players/', 'All Players', `${keep.length} NBA players rated in Starting Five, with peak ratings, attributes and season by season stats.`,
  `<h1>PLAYERS</h1><p class="pg-lead">${keep.length} players rated 75 or higher at their peak, across ${years.length} seasons from ${lbl(years[0])} to ${lbl(years[years.length - 1])}.</p>
<div class="pg-chips pg-az">${letters.map(L => `<a href="#l-${L}">${L}</a>`).join('')}</div>
${letters.map(L => `<h2 class="pg-h2" id="l-${L}">${L}</h2><ul class="pg-list pg-cols">${groups[L].sort((a, b) => a.name.localeCompare(b.name)).map(e => `<li><a href="/players/${e.id}/">${esc(e.name)}</a> <span>${peakOf(e)}</span></li>`).join('')}</ul>`).join('')}`, '/players/'));

// Team and season pages stay on the site for readers. They are left out of the sitemap and marked noindex
// so a review does not treat a thousand near-copies as the whole site.
const QUIET = { robots: 'noindex, follow' };

// ---------- season pages ----------
function seasonPage(y) {
  const S = seasons[y], top = S.players.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 25);
  const recs = S.teams.map(t => ({ t, rec: recOf(t) })).filter(x => x.rec).sort((a, b) => {
    const ap = a.rec.w / (a.rec.w + a.rec.l || 1), bp = b.rec.w / (b.rec.w + b.rec.l || 1);
    return bp - ap || b.rec.w - a.rec.w || a.rec.l - b.rec.l;
  });
  const champ = champName(y, S.champion);
  const mvp = typeof S.realMvp === 'string' ? S.realMvp : (S.realMvp && S.realMvp.name) || '';
  const intro = `The ${S.label} NBA season in Starting Five: ${S.teams.length} teams and ${S.players.length} rated players.` +
    (champ ? ` ${champ} won the title.` : '') + (mvp ? ` ${mvp} was the league MVP.` : '') +
    (S.asOf ? ` Standings are the real games played before ${S.asOf}.` : '') +
    ` ${top[0] ? top[0].name + ' is the highest rated player at ' + top[0].ovr + ' overall.' : ''}`;
  const near = [y - 1, y + 1].filter(z => seasons[z]);
  const body = `<p class="pg-crumb"><a href="/seasons/">Seasons</a> / ${S.label}</p>
<h1>${S.label} SEASON</h1>
<div class="pg-prose"><p>${esc(intro)}</p><p>Every player below is rated on the 2K13 scale, fitted from real Basketball-Reference stats for that year. Pick any of these seasons in Build Any Team or the Draft Challenge and play with the roster.</p></div>
<h2 class="pg-h2">TOP 25 PLAYERS</h2>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>OVR</th></tr></thead><tbody>${top.map((p, i) => `<tr><td>${i + 1}</td><td>${plink(p.id, p.name)}</td><td>${esc(teamShort(y, p.team))}</td><td>${esc(String(p.pos || '').split(/[-\/]/)[0])}</td><td><b>${p.ovr}</b></td></tr>`).join('')}</tbody></table></div>
${recs.length ? `<h2 class="pg-h2">STANDINGS</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Team</th><th>W</th><th>L</th></tr></thead><tbody>${recs.map(x => `<tr><td>${esc(x.t.city + ' ' + x.t.name)}</td><td>${x.rec.w}</td><td>${x.rec.l}</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="pg-lead">${near.map(z => `<a href="/seasons/${z}/">${lbl(z)} season</a>`).join(' | ')}</p>
<div class="pg-cta"><a class="pg-btn gold big" href="/">PLAY STARTING FIVE</a></div>`;
  return shell('/seasons/' + y + '/', `${S.label} NBA Season Ratings`, intro.slice(0, 200), body, '/seasons/', QUIET);
}
years.forEach(y => write('seasons/' + y + '/', seasonPage(y)));
write('seasons/', shell('/seasons/', 'All Seasons', `Every NBA season from ${lbl(years[0])} to ${lbl(years[years.length - 1])} in Starting Five: top players, and standings when that year's record is on file.`,
  `<h1>SEASONS</h1><p class="pg-lead">${years.length} seasons, ${lbl(years[0])} to ${lbl(years[years.length - 1])}. Top players for each, and the real standings when we have that year's record.</p>
<ul class="pg-list pg-cols">${years.slice().reverse().map(y => `<li><a href="/seasons/${y}/">${lbl(y)}</a></li>`).join('')}</ul>`, '/seasons/', QUIET));

// ---------- top 100 ----------
const top = keep.slice().sort((a, b) => peakOf(b) - peakOf(a) || a.name.localeCompare(b.name)).slice(0, 100);
write('top/', shell('/top/', 'Top 100 Players by Peak Rating', 'The 100 highest rated peak seasons of NBA players in Starting Five, with team, position and season.',
  `<h1>TOP 100 PLAYERS</h1><p class="pg-lead">Ranked by peak overall rating across ${years.length} seasons. Ratings are on the 2K13 scale.</p>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>#</th><th>Player</th><th>Peak</th><th>Season</th><th>Team</th><th>Pos</th></tr></thead><tbody>${top.map((e, i) => { const r = peakRow(e); return `<tr><td>${i + 1}</td><td>${plink(e.id, e.name)}</td><td><b>${r.ovr}</b></td><td><a href="/seasons/${r.year}/">${lbl(r.year)}</a></td><td>${tlink(r.year, r.team)}</td><td>${esc(r.pos)}</td></tr>`; }).join('')}</tbody></table></div>
<div class="pg-cta"><a class="pg-btn gold big" href="/#/daily">PLAY TODAY'S DAILY</a></div>`, '/top/'));

// ---------- team pages ----------
const abbrs = Object.keys(teamIds).sort();
// Fold an alias (NOP) into the franchise it actually is (NOH), so one stray season code does not become a second Pelicans page.
function teamRows(ab) {
  const codes = [ab].concat(Object.keys(FRANCHISE_ALIAS).filter(k => FRANCHISE_ALIAS[k] === ab));
  const rows = [];
  codes.forEach(code => years.forEach(y => {
    const t = seasons[y].teamBy[code];
    if (!t) return;
    const best = seasons[y].players.filter(p => p.team === code).sort((a, b) => b.ovr - a.ovr)[0];
    rows.push({ y, t, code, best });
  }));
  rows.sort((a, b) => a.y - b.y);
  return rows;
}
function namesOf(rs) { const names = []; rs.forEach(r => { const n = r.t.city + ' ' + r.t.name; if (names.indexOf(n) < 0) names.push(n); }); return names; }
// These pairs share a nickname across two different franchises, or one franchise split by a code. The heading says which one.
function heading(ab, names, rs) {
  const span = lbl(rs[0].y) + ' to ' + lbl(rs[rs.length - 1].y);
  if (ab === 'CHA') return 'Charlotte Hornets, formerly the Bobcats (' + span + ')';
  if (ab === 'CHH') return 'Original Charlotte Hornets (' + span + ')';
  if (ab === 'DNN') return 'Denver Nuggets of 1949-50';
  if (ab === 'DEN') return 'Denver Nuggets (' + span + ')';
  if (ab === 'BAL') return 'Baltimore Bullets (' + span + ')';
  if (ab === 'BLB') return 'Original Baltimore Bullets (' + span + ')';
  if (names.length > 1) return names.join(' / ');
  return names[0];
}
function teamPage(ab) {
  const rs = teamRows(ab), names = namesOf(rs);
  const h = heading(ab, names, rs);
  const withRec = rs.map(r => ({ r, rec: recOf(r.t) })).filter(x => x.rec);
  const bestSeason = withRec.slice().sort((a, b) => b.rec.w - a.rec.w || a.rec.l - b.rec.l)[0];
  const stars = {};
  rs.forEach(r => seasons[r.y].players.filter(p => p.team === r.code).forEach(p => { if (!stars[p.id] || stars[p.id].ovr < p.ovr) stars[p.id] = { id: p.id, name: p.name, ovr: p.ovr, year: r.y }; }));
  const starList = Object.values(stars).sort((a, b) => b.ovr - a.ovr).slice(0, 15);
  const nSeason = rs.length + ' season' + (rs.length === 1 ? '' : 's');
  const span = rs[0].y === rs[rs.length - 1].y ? lbl(rs[0].y) : lbl(rs[0].y) + ' to ' + lbl(rs[rs.length - 1].y);
  const intro = `${h} (${ab}) covers ${nSeason} in Starting Five, ${span}.` +
    (bestSeason ? ` The best record is ${bestSeason.rec.w}-${bestSeason.rec.l} in ${lbl(bestSeason.r.y)}.` : '') +
    (starList[0] ? ` The highest rated player to wear the uniform is ${starList[0].name} at ${starList[0].ovr} overall (${lbl(starList[0].year)}).` : '');
  const headCells = `<th>Season</th><th>Name</th>${withRec.length ? '<th>Record</th>' : ''}<th>Best player</th><th>OVR</th>`;
  const body = `<p class="pg-crumb"><a href="/teams/">Teams</a> / ${esc(ab)}</p><h1>${esc(h).toUpperCase()}</h1>
<div class="pg-prose"><p>${esc(intro)}</p></div>
<h2 class="pg-h2">TOP RATED PLAYERS</h2><ul class="pg-list pg-cols">${starList.map(o => `<li>${plink(o.id, o.name)} <span>${o.ovr} | ${lbl(o.year)}</span></li>`).join('')}</ul>
<h2 class="pg-h2">SEASON BY SEASON</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr>${headCells}</tr></thead><tbody>${rs.slice().reverse().map(r => { const rec = recOf(r.t); return `<tr><td><a href="/seasons/${r.y}/">${lbl(r.y)}</a></td><td>${esc(r.t.city + ' ' + r.t.name)}</td>${withRec.length ? `<td>${rec ? rec.w + '-' + rec.l : ''}</td>` : ''}<td>${r.best ? plink(r.best.id, r.best.name) : ''}</td><td>${r.best ? r.best.ovr : ''}</td></tr>`; }).join('')}</tbody></table></div>
<div class="pg-cta"><a class="pg-btn gold big" href="/">PLAY STARTING FIVE</a></div>`;
  return shell('/teams/' + ab.toLowerCase() + '/', `${h} Ratings and History`, intro.slice(0, 220), body, '/teams/', QUIET);
}
function aliasPage(ab, dest) {
  const rs = teamRows(dest), h = heading(dest, namesOf(rs), rs);
  const mine = years.filter(y => seasons[y].teamBy[ab]);
  const span = mine.length ? lbl(mine[0]) + (mine.length > 1 ? ' to ' + lbl(mine[mine.length - 1]) : '') : '';
  const body = `<p class="pg-crumb"><a href="/teams/">Teams</a> / ${esc(ab)}</p><h1>NEW ORLEANS PELICANS, ${esc(span).toUpperCase()}</h1>
<div class="pg-prose"><p>The ${esc(span)} Pelicans are the same franchise as the <a href="/teams/${dest.toLowerCase()}/">${esc(h)}</a>. That page has the full run, including this season. The roster file for ${esc(span)} uses the code ${esc(ab)}. Every other season of the franchise uses ${esc(dest)}.</p></div>
<div class="pg-cta"><a class="pg-btn gold big" href="/teams/${dest.toLowerCase()}/">NEW ORLEANS PELICANS</a></div>`;
  return shell('/teams/' + ab.toLowerCase() + '/', 'New Orleans Pelicans, ' + span, 'The ' + span + ' Pelicans are part of the New Orleans Pelicans franchise page.', body, '/teams/', { robots: 'noindex, follow', canonical: SITE + '/teams/' + dest.toLowerCase() + '/' });
}
abbrs.forEach(ab => write('teams/' + ab.toLowerCase() + '/', FRANCHISE_ALIAS[ab] ? aliasPage(ab, FRANCHISE_ALIAS[ab]) : teamPage(ab)));
const listed = abbrs.filter(ab => !FRANCHISE_ALIAS[ab]);
const teamLabel = ab => heading(ab, namesOf(teamRows(ab)), teamRows(ab));
write('teams/', shell('/teams/', 'All Teams', `${listed.length} franchises in Starting Five with season records and their best rated players.`,
  `<h1>TEAMS</h1><p class="pg-lead">${listed.length} franchises across ${years.length} seasons.</p><ul class="pg-list pg-cols">${listed.map(ab => `<li><a href="/teams/${ab.toLowerCase()}/">${esc(teamLabel(ab))}</a></li>`).join('')}</ul>`, '/teams/', QUIET));

// ---------- home page crawlable block ----------
// Sits under the app, in normal type, so the game still loads in #app and a crawler can read the guide without JavaScript.
const homeBlock = `<!--seo-start--><details class="home-guide-wrap"><summary class="home-guide-more">Learn more about Starting Five</summary><article class="home-guide">
<h1>A free basketball game in the browser</h1>
<p>Starting Five is a free basketball game you play in the browser. Nothing to download, and you can start without an account. You draft a five-man lineup from real NBA seasons, then the site sims the games. The ratings are our own estimates, fitted from real box scores onto the 2K13 scale: 99 is a peak season, and 80 is a solid starter. This is a fan project. It is not affiliated with the NBA, any team, or 2K.</p>
<h2>How a game starts</h2>
<p>Most modes open the same way. A pool of players is set in front of you. You and the other side take turns filling five spots, then those lineups play a series. The pool can be one season, a decade, or every year from ${lbl(years[0])} through ${lbl(years[years.length - 1])}.</p>
<p>The Daily is the one everyone shares. At midnight Pacific a new theme goes up: one team's year, a position, or an era. Ten players are auctioned in the same order for everyone. You and the house each have $20 and each need five. Raise or pass. A pass sells the player to whoever holds the bid, and you keep $1 back for every open spot, so you cannot bid yourself out of a full lineup. The score is your five's ratings, adjusted for fit, as a percent of the best five that auction could produce. No account needed. The <a href="/daily-guide/">Daily guide</a> has the rest of the bidding math.</p>
<h2>The other modes</h2>
<p>Head to Head is that draft against a friend, on one phone, online with a room code, or against the CPU. You can auction, pick off an open board, or let a wheel choose the team. Then you play a best of five or seven. A tournament seats four or eight friends in a bracket, together or each on their own phone.</p>
<p>Ranked matches you with someone near your rating for an auction and a best of 7. A free account keeps the rating. Everyone starts at 1200. Wins and losses move you from Bronze up through Legend. Drop the connection and you have 90 seconds to rejoin. After that it is a forfeit. Each pairing counts once.</p>
<p>Season Mode is one year: pick five players and sim the schedule. The Association is the long game. Take a franchise from 1947 through this season, set the rotation, trade, sign free agents, and draft. The calendar has the real schedule, the Cup, and the playoffs. Those saves live in this browser. An account is only for ranked play, friends, and your profile. <a href="/how-to-play/">How to Play</a> covers each mode. In the Association, N sims the next game, W a week, and M a month.</p>
<h2>Where the numbers come from</h2>
<p>Rosters run from ${lbl(years[0])} to ${lbl(years[years.length - 1])}. Each year's ratings come from that season's stats, adjusted for the pace of the era, so old and new players can share a floor. <a href="/players/">Player pages</a> show the peak rating, the attributes, and the teammates from the best year. <a href="/teams/">Team pages</a> show who wore the uniform and the real record when we have it. <a href="/seasons/">Season pages</a> list the top of each year. Start an Association on today and the scores and injuries are the real ones, updated each morning. On the Daily, leave money for the players still to come. The dots under the card are that list.</p>
<p class="home-links"><a href="/how-to-play/">How to Play</a> | <a href="/daily-guide/">Daily Guide</a> | <a href="/players/">Players</a> | <a href="/top/">Top 100</a> | <a href="/teams/">Teams</a> | <a href="/seasons/">Seasons</a> | <a href="/faq/">FAQ</a> | <a href="/about/">About</a> | <a href="/contact/">Contact</a> | <a href="/privacy/">Privacy</a> | <a href="/terms/">Terms</a> | <a href="/disclaimer/">Disclaimer</a></p>
</article></details><!--seo-end-->`;
let idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
idx = /<!--seo-start-->[\s\S]*?<!--seo-end-->/.test(idx) ? idx.replace(/<!--seo-start-->[\s\S]*?<!--seo-end-->/, () => homeBlock) : idx.replace('<div id="appVer"', () => homeBlock + '\n  <div id="appVer"');
fs.writeFileSync(ROOT + 'index.html', idx);

// ---------- Daily ----------
// A real page, not a redirect. Shared links still open the auction from the play button.
// Team and season pages stay on QUIET (noindex, and left out of the sitemap below).
const dailyDesc = 'The Starting Five Daily is one auction a day: the same ten players for everyone. You and the house each have $20 and need five. A new theme at midnight Pacific.';
write('daily/', shell('/daily/', 'The Daily Auction', dailyDesc, `<h1>THE DAILY</h1>
<p class="pg-lead">One shared auction a day. Ten players, twenty dollars, five spots.</p>
<div class="pg-cta"><a class="pg-btn gold big" id="dailyPlay" href="/#/daily">PLAY TODAY'S DAILY</a></div>
<div class="pg-prose">
<p>At midnight Pacific the theme changes. It might be one team's season, a single position, or a stretch of years. Everyone bids on the same ten players, in the same order.</p>
<p>You and the house each start with $20 and each have to field five. Raise, or pass. A pass sells the player to whoever holds the bid. One dollar stays back for every spot you still need, so a bid cannot leave you short of a full lineup. When the auction ends, your score is your five's ratings, adjusted for how they fit together, shown as a percent of the best five that auction could produce. You can play without an account.</p>
<p>Bidding details and scoring are in the <a href="/daily-guide/">Daily guide</a>.</p>
</div>
<script>(function () { var a = document.getElementById('dailyPlay'); if (a && location.search) a.href = '/' + location.search + '#/daily'; })();</script>`, ''));

// ---------- sitemap ----------
// Team and season URLs stay crawlable from links (noindex, follow) and are not submitted here.
const info = ['', 'daily/', 'how-to-play/', 'daily-guide/', 'patch-notes/', 'about/', 'faq/', 'contact/', 'privacy/', 'terms/', 'disclaimer/', 'players/', 'top/'];
const urls = info.concat(keep.map(e => 'players/' + e.id + '/'));
fs.writeFileSync(ROOT + 'sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => '  <url><loc>' + SITE + '/' + u + '</loc></url>').join('\n') + '\n</urlset>\n');
console.log(keep.length + ' player pages, ' + years.length + ' season pages, sitemap ' + urls.length + ' urls');
