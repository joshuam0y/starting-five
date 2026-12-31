// /daily/ (the last finished board), /daily/archive/ (every finished day) and /daily/archive/<day>/. Then the sitemap.
// Run by .github/workflows/today-daily.yml after midnight Pacific. A day gets a page only once it is over in Pacific time
// (tools/daily-lib.js refuses the rest), so today's board and the ones after it are never written.   node tools/build-daily-pages.js
'use strict';
const fs = require('fs');
const { ROOT, SITE, esc, shell, write, words, writeSitemap } = require('./page-shell');
const D = require('./daily-lib');
require(ROOT + 'data/challenge-pool.js');
const TEAMS = global.CHALLENGE_POOL.teams, C = global.CHALLENGE;
const lbl = y => (y - 1) + '-' + String(y).slice(2);
const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const teamOf = p => { const t = (TEAMS[p.season] || []).find(x => x.abbr === p.team) || global.LEAGUE_2012.teams.find(x => x.abbr === p.team); return t ? t.city + ' ' + t.name : p.team; };
const colors = p => { const t = (TEAMS[p.season] || []).find(x => x.abbr === p.team); return (t && t.colors && t.colors[0]) || '#3a352a'; };
const baseId = p => p.base || String(p.id).split('@')[0];
const plink = p => fs.existsSync(ROOT + 'players/' + baseId(p) + '/index.html') ? `<a href="/players/${baseId(p)}/">${esc(p.name)}</a>` : esc(p.name);
const title = t => t.toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());   // ALL-TIME BUCKS to All-Time Bucks
const f1 = n => Number(n).toFixed(1), pct = (a, b) => f1(100 * a / b) + '%';
const days = D.pastDays(), boards = days.map(D.board).filter(Boolean);
if (!boards.length) throw new Error('no finished Daily on file');
D.saveLines();
const NO_PHOTO = new Set(require('./nba-no-photo.json'));
const newest = {}; boards.forEach(b => { newest[b.info.key] = b.day; });   // a practice link replays the newest day of a theme
const practice = b => newest[b.info.key] === b.day ? '/#/daily/practice/' + b.info.key : '/#/daily/practice';
const sale = (b, p) => b.line && b.line.log.find(x => x.id === p.id);
const mine = b => b.line ? b.line.log.filter(x => !x.side).map(x => Object.assign({ p: b.players.find(p => p.id === x.id) }, x)) : [];

// one auction card: the lot number, his face over the team color, the rating and what became of him in the best line
function card(b, p, i) {
  const s = sale(b, p), ini = p.name.split(' ').map(w => w[0]).slice(0, 2).join('');
  const tag = !s ? '' : s.side ? `<em class="dl-s">HOUSE ${s.price ? '$' + s.price : 'FREE'}</em>` : `<em class="dl-s you">YOU ${s.price ? '$' + s.price : 'FREE'}</em>`;
  return `<li class="dl${s && !s.side ? ' won' : ''}" style="--c:${esc(colors(p))}"><i class="dl-n">${i + 1}</i><b class="dl-o">${p.ovr}</b>
<span class="dl-f"><u aria-hidden="true">${esc(ini)}</u>${shot(p)[0] ? `<img${/basketball-ref/.test(shot(p)[0]) ? ' class="br"' : ''} src="${shot(p)[0]}"${shot(p)[1] ? ` data-br="${shot(p)[1]}"` : ''} alt="${esc(p.name)}" width="260" height="190" loading="lazy" referrerpolicy="no-referrer" onerror="var b=this.dataset.br;if(b){this.dataset.br='';this.className='br';this.src=b}else this.remove()">` : ''}</span>
<strong>${plink(p)}</strong><small>${esc(teamOf(p))}<br>${esc(D.posLabel(p))} | ${lbl(p.season)}</small>${tag}</li>`;
}
// nba.com's gray figure is no photo: the Basketball Reference one then
function shot(p) { const id = String(p.base || p.id || '').split('@')[0], nba = p.nbaId && !NO_PHOTO.has(+p.nbaId), br = /^[a-z]{2,7}\d{2}$/.test(id) ? 'https://www.basketball-reference.com/req/202106291/images/headshots/' + id + '.jpg' : ''; return nba ? ['https://cdn.nba.com/headshots/nba/latest/260x190/' + p.nbaId + '.png', br] : [br, '']; }
const cards = b => `<ol class="dl-w">${b.players.map((p, i) => card(b, p, i)).join('\n')}</ol>`;
const partName = k => k === 'PERIMETER D' ? 'perimeter defense' : k.toLowerCase();
const facts = b => `<div class="pg-facts"><div><small>BEST POSSIBLE SCORE</small><b>${f1(b.best)}</b></div><div><small>PERFECT FIVE</small><b>${f1(b.perfect.score)}</b></div><div><small>TOP PERCENT</small><b>${pct(b.best, b.perfect.score)}</b></div>${b.line ? `<div><small>SPENT</small><b>$${b.line.spent}</b></div>` : ''}</div>`;

// what the numbers say about one board
function story(b) {
  const ps = b.players, by = ps.slice().sort((x, y) => y.ovr - x.ovr), hi = by[0], lo = by[9], at = ps.indexOf(hi) + 1, out = [];
  const g = ps.filter(p => /^(PG|SG)/.test(p.pos)).length, c = ps.filter(p => /C/.test(p.pos)).length, gap = by[0].ovr - by[4].ovr;
  const same = ps.every(p => p.season === ps[0].season && p.team === ps[0].team);
  out.push(`The ten ran from ${plink(hi)} at ${hi.ovr} down to ${plink(lo)} at ${lo.ovr}, with ${g} guards, ${c} listed at center and ${10 - g - c} forwards. ${at <= 3 ? `The top rating came up early, as player ${at}, while both sides still had most of their money.` : at >= 8 ? `The top rating came up late, as player ${at}, so the side that had saved its money or its opponent's last spot decided where he went.` : `The top rating came up in the middle, as player ${at}.`} ${gap >= 12 ? 'The drop from the best to the fifth best was ' + gap + ' points, so one star carried a lot of the score.' : gap <= 4 ? 'Only ' + (gap || 'no') + ' point' + (gap === 1 ? '' : 's') + ' separated the best from the fifth best, so fit and price mattered more than any one name.' : ''}`);
  const m = mine(b);
  if (m.length) {
    const paid = m.filter(x => x.price), free = m.filter(x => !x.price), top = paid.slice().sort((x, y) => y.price - x.price)[0];
    const fit = b.fit(m.map(x => x.p)), good = fit.parts.filter(x => x.v > 0).map(x => partName(x.k)), bad = fit.parts.filter(x => x.v < 0).map(x => partName(x.k));
    out.push(`${b.line.spent ? `One way to reach ${f1(b.best)} spends $${b.line.spent}: ${and(paid.map(x => plink(x.p) + ' for $' + x.price))}` : `The best line spent nothing at all. Pass on every bid, let the house fill up, and the rest arrive free`}${free.length ? `${b.line.spent ? '. The house then had its five, so ' : ': '}${and(free.map(x => plink(x.p)))}${b.line.spent ? ' came free' : ''}` : ''}. ${top && top.price >= 6 ? `The biggest check was $${top.price} for ${esc(top.p.name)}. ` : ''}${good.length ? `That five gains on ${and(good)}` + (bad.length ? ` and gives a little back on ${and(bad)}` : '') + '.' : bad.length ? `That five loses a little on ${and(bad)}.` : ''}`);
    const h = b.line.log.filter(x => x.side && x.price).sort((x, y) => y.price - x.price)[0], hp = h && ps.find(p => p.id === h.id);
    if (hp && h.price >= 4) out.push(`The house's biggest buy in that line was ${plink(hp)} (${hp.ovr}) at $${h.price}.${hp.id === hi.id ? ' Letting the best player go was right here: the money did more elsewhere.' : ''}`);
  }
  const short = b.perfect.score - b.best;
  out.push(`${short < 0.05 ? `The best result matches the perfect five, ${and(b.perfect.five.map(plink))}, so 100% was there for anyone who bid it right.` : `With no bidding at all, the best five from these ten would be ${and(b.perfect.five.map(plink))}, worth ${f1(b.perfect.score)}. The house stops you ${f1(short)} short of that.`} Finished auctions on this board score anywhere from ${f1(b.low)} to ${f1(b.best)}.`);
  return out.map(t => '<p>' + t + '</p>').join('\n');
}

// ---------- one page per finished day ----------
boards.forEach((b, i) => {
  const t = title(b.info.title), url = '/daily/archive/' + b.day + '/', prev = boards[i - 1], next = boards[i + 1];
  const body = `<p class="pg-crumb"><a href="/daily/">Daily</a> / <a href="/daily/archive/">Archive</a> / #${b.no}</p>
<h1>DAILY #${b.no}: ${esc(b.info.title)}</h1>
<p class="pg-lead">${esc(b.date)} | ${esc(title(b.info.kind))} | ${esc(b.info.tag)}</p>
${facts(b)}
<h2 class="pg-h2">THE TEN, IN AUCTION ORDER</h2>
<p class="pg-lead">Ratings as they were that day.${b.line ? ' The tags show one line of bids that reaches the best score.' : ''}</p>
${cards(b)}
<h2 class="pg-h2">HOW IT PLAYED</h2>
<div class="pg-prose">${story(b)}
<p>New to this? The <a href="/daily-guide/">Daily guide</a> has the rules, and <a href="/guides/daily-bidding-strategy/">bidding strategy</a> works through boards like this one.</p></div>
<div class="pg-cta"><a class="pg-btn gold big" href="${esc(practice(b))}">PLAY THIS BOARD</a></div>
<p class="pg-pn"><span>${prev ? `<a href="/daily/archive/${prev.day}/">#${prev.no} ${esc(title(prev.info.title))}</a>` : ''}</span><span>${next ? `<a href="/daily/archive/${next.day}/">#${next.no} ${esc(title(next.info.title))}</a>` : ''}</span></p>`;
  write(url.slice(1), shell(url, `Daily #${b.no}: ${t}, ${b.date.replace(/^\w+, /, '')}`, `Starting Five Daily #${b.no}, ${t}: the ten players in auction order, the best possible score of ${f1(b.best)} and one way to bid for it.`, body, '/daily/',
    { crumbs: [['Daily', '/daily/'], ['Archive', '/daily/archive/'], ['Daily #' + b.no, url]] }));
});

// ---------- the list ----------
const rev = boards.slice().reverse(), hard = boards.slice().sort((x, y) => x.best / x.perfect.score - y.best / y.perfect.score)[0], tops = boards.slice().sort((x, y) => y.best - x.best)[0];
const freeN = boards.filter(b => mine(b).some(x => !x.price)).length;
write('daily/archive/', shell('/daily/archive/', 'Daily Archive: Every Past Board', `All ${boards.length} finished Starting Five Dailies: the date, the theme, the ten players and the best score each auction allowed.`,
  `<p class="pg-crumb"><a href="/daily/">Daily</a> / Archive</p><h1>THE AUCTION DAILY ARCHIVE</h1>
<p class="pg-lead">${boards.length} finished boards, newest first. Today's stays hidden until it is over.</p>
<div class="pg-prose"><p>Every Auction Daily since #1 on ${esc(D.longDate(D.START))} is here with its ten players, the ratings they had that day and the best score the auction could reach. Open one to see how the bidding could have gone, or play the board again. Practice runs do not touch your streak or the leaderboard.</p>
<p>A few marks so far: the highest best score is ${f1(tops.best)} on <a href="/daily/archive/${tops.day}/">${esc(title(tops.info.title))}</a>. The stingiest board is <a href="/daily/archive/${hard.day}/">${esc(title(hard.info.title))}</a>, where even flawless bidding tops out at ${pct(hard.best, hard.perfect.score)} of the perfect five. On ${freeN} of the ${boards.length} boards, the best line picks up at least one player for free after the house has filled its five.</p></div>
<div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>#</th><th>Theme</th><th>Date</th><th>Type</th><th>Top player</th><th>Best score</th></tr></thead><tbody>${rev.map(b => { const h = b.players.slice().sort((x, y) => y.ovr - x.ovr)[0]; return `<tr><td>${b.no}</td><td><a href="/daily/archive/${b.day}/">${esc(title(b.info.title))}</a></td><td>${esc(b.date.replace(/^\w+, /, ''))}</td><td>${esc(title(b.info.kind))}</td><td>${esc(h.name)} ${h.ovr}</td><td><b>${f1(b.best)}</b></td></tr>`; }).join('')}</tbody></table></div>
<div class="pg-cta"><a class="pg-btn gold big" href="/#/daily">PLAY TODAY'S AUCTION DAILY</a> <a class="pg-btn big" href="/#/daily/practice">PRACTICE IN THE GAME</a></div>`, '/daily/', { crumbs: [['Daily', '/daily/'], ['Archive', '/daily/archive/']] }));

// ---------- the hub ----------
const L = boards[boards.length - 1];
const hero = `<section class="pg-hero dl-hero"><div class="pg-in"><small data-daily-no="${D.START}">TODAY'S AUCTION DAILY IS LIVE</small><h1>TEN PLAYERS. TWENTY DOLLARS. BEAT THE HOUSE.</h1>
<p>One auction a day, the same for everyone. Can you build the best five? <span class="pg-next" data-next-daily>A new board at midnight Pacific</span></p>
<div class="pg-hero-btns"><a class="pg-btn gold big" id="dailyPlay" data-cta="daily_page" href="/#/daily">PLAY TODAY'S AUCTION DAILY</a><a class="pg-btn big" href="/daily/archive/">PAST BOARDS</a></div></div></section>`;
const hub = `<h2 class="pg-h2 first">LAST BOARD: ${esc(L.info.title)}</h2>
<p class="pg-lead">Daily #${L.no} | ${esc(L.date)} | ${esc(L.info.tag)}. The gold cards are a five that reaches the best score.</p>
${cards(L)}
${facts(L)}
<div class="pg-prose">${story(L)}
<p><a href="/daily/archive/${L.day}/">Daily #${L.no} in the archive</a> | <a href="${esc(practice(L))}">Play this board yourself</a></p></div>
<h2 class="pg-h2">HOW IT WORKS</h2>
<div class="pg-cards">
<div><h3>1. Bid</h3><p>You and the house each have $20 and five spots. Players come up one at a time. Raise or pass. A pass sells him to whoever holds the bid.</p></div>
<div><h3>2. Fill your five</h3><p>$1 stays back for every other spot you still need, so you can never run out. Once one side has five, the other gets the rest free.</p></div>
<div><h3>3. Get your score</h3><p>The average rating of your five, moved up or down by how they fit. Then see your rank and share it.</p></div>
</div>
<h2 class="pg-h2">HOW THE SCORE IS WORKED OUT</h2>
<div class="pg-prose"><p>Start with the average rating of your five. Then the game grades the lineup on playmaking, shooting, rim protection, rebounding, perimeter defense and how many players need the ball. Good grades add up to 1.8 points. Bad ones can take away as much as 4.8. The percent on your result compares that score with the perfect five, the best lineup anyone could pick from the ten with no bidding.</p>
<p>The best possible score is a different number: the most you can reach against the house in the real auction. It is usually a little lower, because the house has $20 too. The rank stamp on your result measures you against that.</p>
<p>The theme changes at midnight Pacific. It can be one team's season, a franchise's best ever, a decade, a draft class, a rookie year or a type of player. No account is needed. Sign in only if you want your score on the board.</p>
<p>Rules and a bid calculator are in the <a href="/daily-guide/">Daily guide</a>. For the thinking behind good bids, read <a href="/guides/daily-bidding-strategy/">bidding strategy with real boards</a> and <a href="/guides/how-the-house-bids/">how the house bids</a>.</p></div>
<h2 class="pg-h2">RECENT BOARDS</h2>
<div class="pg-gl">${rev.slice(1, 7).map(b => `<a href="/daily/archive/${b.day}/"><b>#${b.no} ${esc(b.info.title)}</b><span>${esc(b.date.replace(/, \d{4}$/, ''))}. Best score ${f1(b.best)}.</span></a>`).join('')}</div>
<div class="pg-cta"><a class="pg-btn big" href="/daily/archive/">ALL ${boards.length} PAST BOARDS</a></div>
<script>(function () { var a = document.getElementById('dailyPlay'); if (a && location.search) a.href = '/' + location.search + '#/daily'; if (a) a.addEventListener('click', function () { if (window.gtag) gtag('event', 'cta_play_daily', { place: 'daily_page', transport_type: 'beacon' }); }); })();</script>`;
const html = shell('/daily/', 'The Auction Daily', 'One basketball auction a day: the same ten players for everyone, $20 to spend, five spots to fill. See the last board, its best score, and play today\'s.', hub, '/daily/',
  { hero, image: { src: '/assets/share-daily.jpg', alt: "Today's Auction Daily. Can you build the perfect five?" }, crumbs: [['Daily', '/daily/']], foot: '<script src="/js/pages.js" defer></script>\n' });
write('daily/', html);
console.log(boards.length + ' finished Dailies, last ' + L.day + ' (#' + L.no + '), hub ' + words(html) + ' words, sitemap ' + writeSitemap() + ' urls');
