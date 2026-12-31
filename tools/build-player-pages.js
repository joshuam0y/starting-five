// Real, crawlable pages built from the game's own ratings data, so search engines (and the AdSense review) see
// unique content without running the app: /players/<id>/ for every player who peaked at 75+, /players/ (A-Z),
// /seasons/<year>/ and /teams/<abbr>/ with written summaries (tools/team-copy.js), /top/, the home page guide and sitemap.xml.
// Run after ratings or rosters change, then rebuild info pages if the guides changed:
//   node tools/build-player-pages.js
'use strict';
const fs = require('fs'), path = require('path');
const { ROOT, SITE, esc, shell, write, words, siteLd, writeSitemap } = require('./page-shell');
global.window = global; console.warn = () => {}; global.document = undefined;
require(ROOT + 'data/league2012.js');
require(ROOT + 'js/challenge.js');
const C = window.CHALLENGE;
const MIN_PEAK = 75;
require(ROOT + 'data/awards-prior.js'); require(ROOT + 'data/awards-recent.js');
require(ROOT + 'data/stat-leaders.js');
require(ROOT + 'data/draft-results.js');
require(ROOT + 'data/targets.js');
require(ROOT + 'js/progression.js');
// The award tables hold titles only through 2011-12, and only for players in AWARDS_PRIOR. Every other title comes from the
// season files: he was on the champion's roster that year.
const awardsOf = id => {
  const prior = (window.AWARDS_PRIOR || {})[id], list = (prior || []).concat((window.AWARDS_RECENT || {})[id] || []);
  ((by[id] || {}).rows || []).forEach(r => {
    if (prior && r.year <= 2012) return;
    const c = seasons[r.year].champion, ab = c && typeof c === 'object' ? c.abbr : c;
    if (ab && ab === r.team && !list.some(a => a.award === 'Champion' && +a.year === r.year)) list.push({ award: 'Champion', year: r.year });
  });
  return list.sort((a, b) => a.year - b.year);
};
const lbl = y => (y - 1) + '-' + String(y).slice(2);
const ATTR_NAME = { close: 'close shooting', mid: 'mid-range shooting', three: 'three-point shooting', ft: 'free throws', layup: 'finishing at the rim',
  dunk: 'dunking', post: 'post scoring', handle: 'ball handling', pass: 'passing', oreb: 'offensive rebounding', dreb: 'defensive rebounding',
  steal: 'steals', block: 'shot blocking', perD: 'perimeter defense', intD: 'interior defense', speed: 'speed', vert: 'leaping', strength: 'strength',
  stamina: 'stamina', durability: 'durability', oiq: 'offensive IQ', diq: 'defensive IQ' };
const POS_NAME = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };
const ht = n => n ? Math.floor(n / 12) + "'" + (n % 12) + '"' : '';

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
const simMemo = {};
const similar = e => {
  if (simMemo[e.id]) return simMemo[e.id];
  const a = peakRow(e).attrs; if (!a || a.close == null) return (simMemo[e.id] = []);
  const out = [];
  keep.forEach(o => { if (o.id === e.id) return; const b = peakRow(o).attrs; if (!b || b.close == null) return;
    let d = 0; AK.forEach(k => { const x = (a[k] || 0) - (b[k] || 0); d += x * x; }); out.push([d, o]); });
  return (simMemo[e.id] = out.sort((x, y) => x[0] - y[0]).slice(0, 5).map(x => x[1]));
};
const AW_ORDER = ['Champion', 'MVP', 'Finals MVP', 'DPOY', 'ROY', 'Scoring Champion', '6MOY', 'MIP', 'All-NBA 1st Team', 'All-NBA 2nd Team', 'All-NBA 3rd Team', 'All-Defensive 1st Team', 'All-Defensive 2nd Team', 'All-Rookie 1st Team', 'All-Rookie 2nd Team', 'All-Star'];
const copy = require('./player-copy').create({
  seasons, years, keep, teamName, teamShort, lbl, esc, plink, peakOf, peakRow, similar, awardsOf, recOf, canonAb, POS_NAME, ATTR_NAME, ht
});
function playerPage(e, blurb) {
  const rows = e.rows, peak = rows.reduce((a, b) => b.ovr > a.ovr ? b : a);
  const at = peak.attrs, ak = Object.keys(at).filter(k => at[k] != null).sort((a, b) => at[b] - at[a]);
  blurb = blurb || copy.bits(e);

  const attrRows = ak.slice(0, 10).map(k => `<tr><td>${esc(ATTR_NAME[k] || k)}</td><td><div class="pg-bar"><i style="width:${Math.max(4, Math.min(100, at[k]))}%"></i></div></td><td>${at[k]}</td></tr>`).join('');
  const seasonRows = rows.slice().reverse().map(r => {
    const s = r.stats || {};
    return `<tr><td><a href="/seasons/${r.year}/">${lbl(r.year)}</a></td><td>${tlink(r.year, r.team)}</td><td>${esc(r.pos)}</td><td>${r.age || ''}</td><td><b>${r.ovr}</b></td><td>${num(s.pts)}</td><td>${num(s.reb)}</td><td>${num(s.ast)}</td><td>${pct(s.fgp)}</td><td>${pct(s.tpp)}</td></tr>`;
  }).join('');
  const mates = (seasons[peak.year].players || []).filter(p => p.team === peak.team && p.id !== e.id).sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const mateLinks = mates.map(p => `<li>${plink(p.id, p.name)} <span>${p.ovr}</span></li>`).join('');
  const aw = awardsOf(e.id), cnt = {}; aw.forEach(a => { (cnt[a.award] = cnt[a.award] || []).push(a.year); });
  const awRows = AW_ORDER.filter(k => cnt[k]).map(k => `<tr><td>${esc(k)}</td><td>${cnt[k].length}</td><td>${cnt[k].map(y => lbl(y)).join(', ')}</td></tr>`).join('');
  const sim = similar(e), simP = sim.length ? `<h2 class="pg-h2">SIMILAR PLAYERS</h2><p class="pg-lead">Closest attribute profiles at peak.</p><ul class="pg-list">${sim.map(o => `<li>${plink(o.id, o.name)} <span>${peakOf(o)} peak</span></li>`).join('')}</ul>` : '';
  const posName = POS_NAME[peak.pos] || 'player';
  const bio = [peak.ht ? ht(peak.ht) : '', peak.wt ? peak.wt + ' lb' : '', posName].filter(Boolean).join(' | ');
  const body = `<p class="pg-crumb"><a href="/players/">Players</a> / ${esc(e.name)}</p>
<h1>${esc(e.name).toUpperCase()}</h1>
<p class="pg-lead">${esc(bio)}${bio ? ' | ' : ''}Peak ${peak.ovr} OVR (${lbl(peak.year)})</p>
<div class="pg-prose">${blurb.career}</div>
<h2 class="pg-h2">IN THE GAME</h2>
<div class="pg-prose">${blurb.game}</div>
<h2 class="pg-h2">PEAK RATINGS, ${lbl(peak.year)}</h2>
<table class="pg-tbl pg-attr"><tbody>${attrRows}</tbody></table>
<h2 class="pg-h2">SEASON BY SEASON</h2>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Season</th><th>Team</th><th>Pos</th><th>Age</th><th>OVR</th><th>PTS</th><th>REB</th><th>AST</th><th>FG%</th><th>3P%</th></tr></thead><tbody>${seasonRows}</tbody></table></div>
${awRows ? `<h2 class="pg-h2">HONORS</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Honor</th><th>Times</th><th>Seasons</th></tr></thead><tbody>${awRows}</tbody></table></div>` : ''}
${simP}
${mateLinks ? `<h2 class="pg-h2">${lbl(peak.year)} ${esc(teamShort(peak.year, peak.team).toUpperCase())} TEAMMATES</h2><ul class="pg-list">${mateLinks}</ul>` : ''}
<div class="pg-cta"><a class="pg-btn gold big" href="/#/daily">PLAY TODAY'S AUCTION DAILY</a></div>`;
  const branded = (blurb.title + ' | Starting Five').length <= 60;
  return shell('/players/' + e.id + '/', blurb.title, blurb.desc, body, '/players/', { crumbs: [['Players', '/players/'], [e.name, '/players/' + e.id + '/']], exactTitle: !branded });
}
const packed = keep.map(e => ({ e, b: copy.bits(e) }));
const titleN = {}, descN = {};
packed.forEach(p => { titleN[p.b.title] = (titleN[p.b.title] || 0) + 1; descN[p.b.desc] = (descN[p.b.desc] || 0) + 1; });
const proseWords = [];
packed.forEach(p => {
  if (titleN[p.b.title] > 1) p.b.title += ' (' + p.e.id + ')';
  if (descN[p.b.desc] > 1) p.b.desc += ' (' + p.e.id + ')';
  if (p.b.desc.length > 155) p.b.desc = p.b.desc.slice(0, 155).replace(/\s+\S*$/, '').replace(/[,.;]$/, '');
  const html = playerPage(p.e, p.b);
  write('players/' + p.e.id + '/', html);
  const chunks = html.match(/<div class="pg-prose">[\s\S]*?<\/div>/g) || [];
  const text = chunks.join(' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  proseWords.push({ id: p.e.id, n: text.split(/\s+/).filter(Boolean).length, text });
});
// Pages that dropped under the peak cut still sit on disk and in the sitemap. Refresh their titles too.
if (fs.existsSync(ROOT + 'players')) {
  fs.readdirSync(ROOT + 'players', { withFileTypes: true }).forEach(ent => {
    if (!ent.isDirectory() || keepIds.has(ent.name) || !by[ent.name]) return;
    write('players/' + ent.name + '/', playerPage(by[ent.name], copy.bits(by[ent.name])));
  });
}
proseWords.sort((a, b) => a.n - b.n);
const bad = proseWords.filter(w => /undefined|NaN|\bnull\b|\[object/.test(w.text) || /[\u2013\u2014]/.test(w.text));
console.log('prose words min ' + proseWords[0].n + ' (' + proseWords[0].id + '), median ' + proseWords[Math.floor(proseWords.length / 2)].n + ', under 120: ' + proseWords.filter(w => w.n < 120).length + ', bad: ' + bad.length);
if (bad.length) bad.slice(0, 8).forEach(w => console.log('BAD ' + w.id));

// ---------- players index (A-Z) ----------
const groups = {};
keep.forEach(e => { const ln = e.name.trim().split(/\s+/).slice(-1)[0]; const L = (ln[0] || '#').toUpperCase(); (groups[L] = groups[L] || []).push(e); });
const letters = Object.keys(groups).sort();
write('players/', shell('/players/', 'NBA Player Stats and Ratings, A to Z', `Browse ${keep.length} NBA players with peak ratings, career stats and season by season lines. Open a player for attributes, teammates and honors. A to Z list.`,
  `<h1>PLAYERS</h1><p class="pg-lead">${keep.length} players rated 75 or higher at their peak, across ${years.length} seasons from ${lbl(years[0])} to ${lbl(years[years.length - 1])}.</p>
<div class="pg-chips pg-az">${letters.map(L => `<a href="#l-${L}">${L}</a>`).join('')}</div>
${letters.map(L => `<h2 class="pg-h2" id="l-${L}">${L}</h2><ul class="pg-list pg-cols">${groups[L].sort((a, b) => a.name.localeCompare(b.name)).map(e => `<li><a href="/players/${e.id}/">${esc(e.name)}</a> <span>${peakOf(e)}</span></li>`).join('')}</ul>`).join('')}`, '/players/'));

if (process.env.PLAYERS_ONLY === '1') process.exit(0);

const { teamStory, seasonStory, rosterTable } = require('./team-copy').create({ seasons, years, lbl, esc, plink, recOf, champName, teamName, num, POS_NAME });
// A team or season page is only offered to search engines when it has something to read; the alias pages never are.
const MIN_WORDS = 250;
const indexable = (url, title, desc, body, on, opts) => {
  const html = shell(url, title, desc, body, on, opts), n = words(html);
  if (n >= MIN_WORDS) return html;
  console.log('thin, left as noindex: ' + url + ' (' + n + ' words)');
  return shell(url, title, desc, body, on, Object.assign({}, opts, { robots: 'noindex, follow' }));
};
const clip = (t, n) => t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '').replace(/[,.;]$/, '') + '...';
const TITLE_BRAND = ' | Starting Five';
function fitDesc(base, extras, pads) {
  let d = base;
  (extras || []).forEach(x => {
    const next = d + ' ' + x;
    if (next.length <= 155) d = next;
  });
  (pads || []).forEach(p => {
    if (d.length >= 140) return;
    if ((d + p).length <= 155) d += p;
  });
  return d;
}
function seoTeamName(ab, names) {
  if (ab === 'CHA') return 'Charlotte Hornets';
  if (ab === 'CHH') return 'Original Charlotte Hornets';
  if (ab === 'DNN') return '1949-50 Denver Nuggets';
  if (ab === 'DEN') return 'Denver Nuggets';
  if (ab === 'BAL') return 'Baltimore Bullets';
  if (ab === 'BLB') return 'Original Baltimore Bullets';
  if (names.length > 1) return names[names.length - 1];
  return names[0];
}
function teamSerpTitle(name) {
  const cores = [
    name + ' Starting Five and Ratings',
    name + ' Roster and Ratings',
    name + ' Ratings and Roster',
    name + ' Ratings'
  ];
  const hook = cores[0];
  if ((hook + TITLE_BRAND).length <= 60) return { title: hook, exactTitle: false };
  if (hook.length >= 50 && hook.length <= 60) return { title: hook, exactTitle: true };
  // One character over 60 is fine when it keeps the Starting Five hook and the brand.
  if ((hook + TITLE_BRAND).length <= 61) return { title: hook, exactTitle: false };
  for (let i = 1; i < cores.length; i++) {
    if ((cores[i] + TITLE_BRAND).length <= 60) return { title: cores[i], exactTitle: false };
    if (cores[i].length <= 60) return { title: cores[i], exactTitle: cores[i].length >= 50 };
  }
  return { title: name + ' Ratings', exactTitle: true };
}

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
    (champ ? ` The ${champ} won the title.` : '') + (mvp ? ` ${mvp} was the league MVP.` : '') +
    (S.asOf ? ` Standings are the real games played before ${S.asOf}.` : '') +
    ` ${top[0] ? top[0].name + ' is the highest rated player at ' + top[0].ovr + ' overall.' : ''}`;
  const near = [y - 1, y + 1].filter(z => seasons[z]);
  const body = `<p class="pg-crumb"><a href="/seasons/">Seasons</a> / ${S.label}</p>
<h1>${S.label} SEASON</h1>
<div class="pg-prose"><p>${esc(intro)}</p><p>Every player below is rated on the 2K13 scale, fitted from real Basketball-Reference stats for that year. Pick any of these seasons in Build Any Team or the Draft Challenge and play with the roster.</p>${seasonStory(y)}</div>
<h2 class="pg-h2">TOP 25 PLAYERS</h2>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>OVR</th></tr></thead><tbody>${top.map((p, i) => `<tr><td>${i + 1}</td><td>${plink(p.id, p.name)}</td><td>${tlink(y, p.team)}</td><td>${esc(String(p.pos || '').split(/[-\/]/)[0])}</td><td><b>${p.ovr}</b></td></tr>`).join('')}</tbody></table></div>
${recs.length ? `<h2 class="pg-h2">STANDINGS</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Team</th><th>W</th><th>L</th></tr></thead><tbody>${recs.map(x => `<tr><td><a href="/teams/${canonAb(x.t.abbr).toLowerCase()}/">${esc(x.t.city + ' ' + x.t.name)}</a></td><td>${x.rec.w}</td><td>${x.rec.l}</td></tr>`).join('')}</tbody></table></div>` : ''}
<p class="pg-lead">${near.map(z => `<a href="/seasons/${z}/">${lbl(z)} season</a>`).join(' | ')}</p>
<div class="pg-cta"><a class="pg-btn gold big" href="/">PLAY STARTING FIVE</a></div>`;
  return indexable('/seasons/' + y + '/', `${S.label} NBA Season Ratings`, clip(intro, 160), body, '/seasons/', { crumbs: [['Seasons', '/seasons/'], [S.label, '/seasons/' + y + '/']] });
}
years.forEach(y => write('seasons/' + y + '/', seasonPage(y)));
const LASTY = years[years.length - 1];
const yearRow = y => { const S = seasons[y], b = S.players.slice().sort((p, q) => q.ovr - p.ovr)[0]; return `<tr><td><a href="/seasons/${y}/">${lbl(y)}</a></td><td>${S.teams.length}</td><td>${esc(champName(y, S.champion) || 'In progress')}</td><td>${b ? plink(b.id, b.name) + ' ' + b.ovr : ''}</td></tr>`; };
write('seasons/', shell('/seasons/', 'All Seasons', `Every NBA season from ${lbl(years[0])} to ${lbl(LASTY)} in Starting Five: the champion, the top rated player, and the standings.`,
  `<h1>SEASONS</h1><p class="pg-lead">${years.length} seasons, ${lbl(years[0])} to ${lbl(LASTY)}, with the real champion and the highest rated player of each.</p>
<div class="pg-prose"><p>The league opened in ${lbl(years[0])} with ${seasons[years[0]].teams.length} teams and has ${seasons[LASTY].teams.length} now. Each season here has its own rosters and ratings, worked out from that year's stats and that year's pace, so a star of the 1960s is measured against his own league first. Open a season for the top 25 players, the standings and a short summary of how the year looked in our ratings.</p><p>Any of these years can be played: start an Association there, draft from it in Season Mode, or switch it on for a Head to Head pool. <a href="/guides/how-the-ratings-work/">How the ratings work</a> explains how one scale covers every era.</p></div>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Season</th><th>Teams</th><th>Champion</th><th>Top rated</th></tr></thead><tbody>${years.slice().reverse().map(yearRow).join('')}</tbody></table></div>`, '/seasons/', { crumbs: [['Seasons', '/seasons/']] }));

// ---------- top 100 ----------
const top = keep.slice().sort((a, b) => peakOf(b) - peakOf(a) || a.name.localeCompare(b.name)).slice(0, 100);
write('top/', shell('/top/', 'Top 100 Players by Peak Rating', 'The 100 highest rated peak seasons of NBA players in Starting Five, with team, position and season.',
  `<h1>TOP 100 PLAYERS</h1><p class="pg-lead">Ranked by peak overall rating across ${years.length} seasons. Ratings are on the 2K13 scale.</p>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>#</th><th>Player</th><th>Peak</th><th>Season</th><th>Team</th><th>Pos</th></tr></thead><tbody>${top.map((e, i) => { const r = peakRow(e); return `<tr><td>${i + 1}</td><td>${plink(e.id, e.name)}</td><td><b>${r.ovr}</b></td><td><a href="/seasons/${r.year}/">${lbl(r.year)}</a></td><td>${tlink(r.year, r.team)}</td><td>${esc(r.pos)}</td></tr>`; }).join('')}</tbody></table></div>
<div class="pg-cta"><a class="pg-btn gold big" href="/#/daily">PLAY TODAY'S AUCTION DAILY</a></div>`, '/top/'));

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
<div class="pg-prose"><p>${esc(intro)}</p>${teamStory(ab, h, rs)}</div>
<h2 class="pg-h2">TOP RATED PLAYERS</h2><ul class="pg-list pg-cols">${starList.map(o => `<li>${plink(o.id, o.name)} <span>${o.ovr} | ${lbl(o.year)}</span></li>`).join('')}</ul>
<h2 class="pg-h2">SEASON BY SEASON</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr>${headCells}</tr></thead><tbody>${rs.slice().reverse().map(r => { const rec = recOf(r.t); return `<tr><td><a href="/seasons/${r.y}/">${lbl(r.y)}</a></td><td>${esc(r.t.city + ' ' + r.t.name)}</td>${withRec.length ? `<td>${rec ? rec.w + '-' + rec.l : ''}</td>` : ''}<td>${r.best ? plink(r.best.id, r.best.name) : ''}</td><td>${r.best ? r.best.ovr : ''}</td></tr>`; }).join('')}</tbody></table></div>
${rs.length <= 4 ? rs.slice().reverse().map(rosterTable).join('\n') : ''}
<div class="pg-cta"><a class="pg-btn gold big" href="/">PLAY STARTING FIVE</a></div>`;
  const seoName = seoTeamName(ab, names);
  const serp = teamSerpTitle(seoName);
  const nTitles = rs.filter(r => champName(r.y, seasons[r.y].champion) === teamName(r.y, r.code)).length;
  const desc = fitDesc(
    seoName + ' roster ratings, ' + span + '.',
    [
      bestSeason ? 'Best record ' + bestSeason.rec.w + '-' + bestSeason.rec.l + ' in ' + lbl(bestSeason.r.y) + '.' : '',
      starList[0] ? 'Top rated: ' + starList[0].name + ', ' + starList[0].ovr + ' overall.' : '',
      nTitles ? nTitles + ' title' + (nTitles === 1 ? '' : 's') + ' in this stop.' : '',
      'Season rosters, records and the highest rated five.',
      'See every season roster and top players.',
      'Season rosters included.'
    ].filter(Boolean),
    [' Open a season for the full roster.', ' Full rosters on the page.', ' Season rosters included.', ' See the rosters.']
  );
  return indexable('/teams/' + ab.toLowerCase() + '/', serp.title, desc, body, '/teams/', { crumbs: [['Teams', '/teams/'], [h, '/teams/' + ab.toLowerCase() + '/']], exactTitle: serp.exactTitle });
}
function aliasPage(ab, dest) {
  const rs = teamRows(dest), h = heading(dest, namesOf(rs), rs);
  const mine = years.filter(y => seasons[y].teamBy[ab]);
  const span = mine.length ? lbl(mine[0]) + (mine.length > 1 ? ' to ' + lbl(mine[mine.length - 1]) : '') : '';
  const body = `<p class="pg-crumb"><a href="/teams/">Teams</a> / ${esc(ab)}</p><h1>NEW ORLEANS PELICANS, ${esc(span).toUpperCase()}</h1>
<div class="pg-prose"><p>The ${esc(span)} Pelicans are the same franchise as the <a href="/teams/${dest.toLowerCase()}/">${esc(h)}</a>. That page has the full run, including this season. The roster file for ${esc(span)} uses the code ${esc(ab)}. Every other season of the franchise uses ${esc(dest)}.</p></div>
<div class="pg-cta"><a class="pg-btn gold big" href="/teams/${dest.toLowerCase()}/">NEW ORLEANS PELICANS</a></div>`;
  return shell('/teams/' + ab.toLowerCase() + '/', 'New Orleans Pelicans, ' + span, fitDesc('The ' + span + ' Pelicans roster and ratings sit on the New Orleans Pelicans franchise page.', ['Season records and top players are there.', 'Open that page for the full roster and ratings.', 'Full roster on the franchise page.'], [' Full roster on the franchise page.', ' See the franchise page.']), body, '/teams/', { robots: 'noindex, follow', canonical: SITE + '/teams/' + dest.toLowerCase() + '/' });
}
abbrs.forEach(ab => write('teams/' + ab.toLowerCase() + '/', FRANCHISE_ALIAS[ab] ? aliasPage(ab, FRANCHISE_ALIAS[ab]) : teamPage(ab)));
const listed = abbrs.filter(ab => !FRANCHISE_ALIAS[ab]);
const teamLabel = ab => heading(ab, namesOf(teamRows(ab)), teamRows(ab));
const titles = rs => rs.filter(r => champName(r.y, seasons[r.y].champion) === teamName(r.y, r.code)).length;
const teamRow = ab => { const rs = teamRows(ab), top = rs.filter(r => r.best).sort((a, b) => b.best.ovr - a.best.ovr)[0];
  return `<tr><td><a href="/teams/${ab.toLowerCase()}/">${esc(teamLabel(ab))}</a></td><td>${rs.length}</td><td>${titles(rs) || ''}</td><td>${top ? plink(top.best.id, top.best.name) + ' ' + top.best.ovr : ''}</td></tr>`; };
const now = listed.filter(ab => teamRows(ab).some(r => r.y === LASTY)), gone = listed.filter(ab => now.indexOf(ab) < 0);
const teamTable = l => `<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Team</th><th>Seasons</th><th>Titles</th><th>Top rated</th></tr></thead><tbody>${l.map(teamRow).join('')}</tbody></table></div>`;
write('teams/', shell('/teams/', 'NBA Team Rosters, Ratings and History', `${listed.length} NBA teams, current and historic, with season rosters, records, titles and the highest rated player of each franchise stop. Season rosters on each page.`,
  `<h1>TEAMS</h1><p class="pg-lead">${listed.length} teams across ${years.length} seasons: ${now.length} playing now and ${gone.length} that moved, changed names or folded.</p>
<div class="pg-prose"><p>A team is listed under the code it played with, so a franchise that moved has a page for each stop. Seasons, titles and records on a page are for that stop only. The top rated player is the best single season anyone had in that uniform, on our own 2K13 scale.</p><p>Every one of these teams can be played. Start an Association in a year the team existed, or put its season into a draft. All-time franchise boards also come up in the <a href="/daily/">Auction Daily</a>.</p></div>
<h2 class="pg-h2">CURRENT TEAMS</h2>${teamTable(now)}
<h2 class="pg-h2">EARLIER TEAMS</h2>${teamTable(gone)}`, '/teams/', { crumbs: [['Teams', '/teams/']] }));

// ---------- home page crawlable block ----------
// Sits under the app, in normal type, so the game still loads in #app and a crawler can read the guide without JavaScript.
const homeBlock = `<!--seo-start-->${siteLd()}
<article class="home-guide" id="homeGuide">
<h1>A free basketball game in the browser</h1>
<p>Starting Five is a free basketball game you play in the browser. Nothing to download, and you can start without an account. You draft a five-man lineup from real NBA seasons, then the site sims the games. The ratings are our own estimates, fitted from real box scores onto the 2K13 scale: 99 is a peak season, and 80 is a solid starter. This is a fan project. It is not affiliated with the NBA, any team, or 2K.</p>
<h2>How a game starts</h2>
<p>Most modes open the same way. A pool of players is set in front of you. You and the other side take turns filling five spots, then those lineups play a series. The pool can be one season, a decade, or every year from ${lbl(years[0])} through ${lbl(years[years.length - 1])}.</p>
<p>The Auction Daily is the one everyone shares. At midnight Pacific a new theme goes up: one team's year, a position, or an era. Ten players are auctioned in the same order for everyone. You and the house each have $20 and each need five. Raise or pass. A pass sells the player to whoever holds the bid, and you keep $1 back for every open spot, so you cannot bid yourself out of a full lineup. The score is your five's ratings, adjusted for fit, as a percent of the best five anyone could pick from those ten. No account needed. The <a href="/daily-guide/">Daily guide</a> has the rest of the bidding math, and the <a href="/daily/">Daily page</a> shows yesterday's board with the best score it allowed.</p>
<h2>The other modes</h2>
<p>Head to Head is that draft against a friend, on one phone, online with a room code, or against the CPU. You can auction, pick off an open board, or let a wheel choose the team. Then you play a best of five or seven. A tournament seats four or eight friends in a bracket, together or each on their own phone.</p>
<p>Mantle hides one NBA player a day. Guess anybody, past or present, and you get a score for how alike the two careers are: shared teams, position, era, awards. Budget Ball gives you $140 for five players, then a full season and playoffs to find out if you spent it well.</p>
<p>Ranked matches you with someone near your rating for an auction and a best of 7. A free account keeps the rating. Everyone starts at 1200. Wins and losses move you from Bronze up through Legend. Drop the connection and you have 90 seconds to rejoin. After that it is a forfeit. Each pairing counts once.</p>
<p>Season Mode is one year: pick five players and sim the schedule. The Association is the long game. Take a franchise from 1947 through this season, set the rotation, trade, sign free agents, and draft. The calendar has the real schedule, the Cup, and the playoffs. Those saves live in this browser. An account is only for ranked play, friends, and your profile. <a href="/how-to-play/">How to Play</a> covers each mode. In the Association, N sims the next game, W a week, and M a month.</p>
<h2>Where the numbers come from</h2>
<p>Rosters run from ${lbl(years[0])} to ${lbl(years[years.length - 1])}. Each year's ratings come from that season's stats, adjusted for the pace of the era, so old and new players can share a floor. <a href="/players/">Player pages</a> show the peak rating, the attributes, and the teammates from the best year. <a href="/teams/">Team pages</a> show who wore the uniform and the real record when we have it. <a href="/seasons/">Season pages</a> list the top of each year. Start an Association on today and the scores and injuries are the real ones, updated each morning. On the Auction Daily, leave money for the players still to come. The dots under the card are that list.</p>
<p class="home-links"><a href="/daily/">Auction Daily</a> | <a href="/daily/archive/">Daily Archive</a> | <a href="/guides/">Guides</a> | <a href="/how-to-play/">How to Play</a> | <a href="/daily-guide/">Daily Guide</a> | <a href="/players/">Players</a> | <a href="/top/">Top 100</a> | <a href="/teams/">Teams</a> | <a href="/seasons/">Seasons</a> | <a href="/faq/">FAQ</a> | <a href="/about/">About</a> | <a href="/contact/">Contact</a> | <a href="/privacy/">Privacy</a> | <a href="/terms/">Terms</a> | <a href="/disclaimer/">Disclaimer</a> | Made by <a href="https://joshuamoy.com/">Joshua Moy</a></p>
</article><!--seo-end-->`;
let idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
idx = /<!--seo-start-->[\s\S]*?<!--seo-end-->/.test(idx) ? idx.replace(/<!--seo-start-->[\s\S]*?<!--seo-end-->/, () => homeBlock) : idx.replace('<div id="appVer"', () => homeBlock + '\n  <div id="appVer"');
fs.writeFileSync(ROOT + 'index.html', idx);

// ---------- sitemap ----------
// daily/ and its archive come from tools/build-daily-pages.js, guides/ from tools/build-guides.js; the sitemap lists what is on disk.
console.log(keep.length + ' player pages, ' + years.length + ' season pages, sitemap ' + writeSitemap() + ' urls');
