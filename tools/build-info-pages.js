// Real pages a search engine (and the AdSense review) can read without running the app: the info pages from
// js/ui-info.js (about, faq, contact, privacy, terms, disclaimer), three guides (how-to-play, daily-guide,
// patch-notes from js/whats-new.js) and sitemap.xml. Shared look in css/pages.css, small scripts in js/pages.js.
// Run after changing js/ui-info.js, js/whats-new.js or the guides below:  node tools/build-info-pages.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SITE = 'https://playstartingfive.com', YEAR = new Date().getFullYear();
global.window = { UI: { pages: {} } };
new Function('window', fs.readFileSync(path.join(ROOT, 'js/ui-info.js'), 'utf8'))(global.window);
const INFO = global.window.UI.INFO_PAGES;
if (!INFO) throw new Error('js/ui-info.js did not expose UI.INFO_PAGES');
const W = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'js/whats-new.js'), 'utf8'))(W);
const NEWS = W.WHATS_NEW || [];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const GUIDES = [['how-to-play', 'How to Play'], ['daily-guide', 'Daily Guide'], ['patch-notes', 'Patch Notes']];
const INFOS = [['about', 'About'], ['faq', 'FAQ'], ['contact', 'Contact'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['disclaimer', 'Disclaimer']];
const TITLE = { about: 'About', faq: 'FAQ', contact: 'Contact', privacy: 'Privacy Policy', terms: 'Terms of Use', disclaimer: 'Disclaimer',
  'how-to-play': 'How to Play', 'daily-guide': 'The Daily: Rules and Strategy', 'patch-notes': 'Patch Notes' };
const DESC = { about: 'Starting Five is a free basketball sim: a daily auction draft, head to head, ranked, tournaments and a full franchise mode.',
  faq: 'Answers to common questions about Starting Five: the Daily, ratings, accounts, ranked play and the franchise sim.',
  contact: 'Contact the maker of Starting Five: bugs, ideas and questions.', privacy: 'How Starting Five handles your data, cookies and Google AdSense ads.',
  terms: 'The terms of use for Starting Five.', disclaimer: 'Starting Five is a fan project, not affiliated with the NBA or any team or player.',
  'how-to-play': 'Every way to play Starting Five: the Daily auction, Head to Head, Ranked, Tournaments, Season Mode and The Association franchise sim.',
  'daily-guide': 'How the Starting Five Daily works: ten players, $20, one auction against the house. Rules, scoring and strategy, with a bid calculator.',
  'patch-notes': 'Everything new in Starting Five, newest first.' };
const fix = html => html.replace(/href="#\/(about|faq|contact|privacy|terms|disclaimer)"/g, 'href="/$1/"').replace(/href="#\//g, 'href="/#/');

function page(k, body, opts) {
  opts = opts || {};
  const nav = GUIDES.map(([r, l]) => `<a href="/${r}/"${r === k ? ' class="on"' : ''}>${esc(l)}</a>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(TITLE[k])} | Starting Five</title>
<meta name="description" content="${esc(DESC[k])}">
<link rel="canonical" href="${SITE}/${k}/">
<meta property="og:title" content="${esc(TITLE[k])} | Starting Five"><meta property="og:description" content="${esc(DESC[k])}">
<meta property="og:image" content="${SITE}/assets/icon-512.png"><meta property="og:url" content="${SITE}/${k}/">
<link rel="icon" href="/favicon.ico" sizes="48x48"><meta name="theme-color" content="#16140f">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/pages.css">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8351957055640154" crossorigin="anonymous"></script>
</head>
<body>
<header class="pg-top"><div class="pg-in"><a class="pg-wm" href="/">STARTING <b>FIVE</b></a><nav class="pg-nav">${nav}</nav><a class="pg-play" href="/">PLAY</a></div></header>
${opts.hero || ''}
<main class="pg-in pg-main${opts.wide ? ' wide' : ''}">${opts.hero ? '' : `<h1>${esc(TITLE[k]).toUpperCase()}</h1>`}
${body}
</main>
<footer class="pg-foot"><div class="pg-in"><div class="pg-fl">${GUIDES.concat([['players', 'Players'], ['top', 'Top 100'], ['teams', 'Teams'], ['seasons', 'Seasons']], INFOS).map(([r, l]) => `<a href="/${r}/">${esc(l)}</a>`).join('')}</div>
<p>&copy; ${YEAR} Starting Five. A free, fan-made basketball game. Not affiliated with the NBA, its teams or players.</p></div></footer>
<script src="/js/pages.js" defer></script>
</body></html>
`;
}
const play = (href, label, cls) => `<a class="pg-btn${cls ? ' ' + cls : ''}" href="${href}">${label}</a>`;

// ---------- How to Play ----------
const MODES = [
  ['daily', 'DAILY', 'One auction a day, the same ten players for everyone.', '/#/daily', 'daily.jpg', [
    'Ten players go up for auction one at a time. You and the house each have <b>$20</b> and need <b>five</b>.',
    'Bid or pass. A pass sells him to whoever holds the bid, at that price. Every spot you still have to fill keeps $1 back.',
    'Your five are scored on their ratings and how well they fit together, shown as a percent of the best five anyone could get that day.',
    'A new theme every day at midnight Pacific: one team\'s season, an era, a position. Share your score and keep your streak going.']],
  ['h2h', 'HEAD TO HEAD', 'You and a friend draft, then play a series.', '/#/challenge/vs', null, [
    'Play on one phone, online with a room code, or against the CPU.',
    'Draft by the wheel (it picks the team you choose from), an open board, or an auction.',
    'Then the two fives play a best of five or seven, game by game, with box scores.']],
  ['ranked', 'RANKED', 'Online auctions that move you up a ladder.', '/#/ranked', null, [
    'Find a match against a player near your rating. Both of you bid on ten hidden players.',
    'Win the series to climb from Bronze through Silver, Gold, Platinum and Diamond to Master, Grandmaster and Legend.',
    'Needs a free account, so your rating follows you.']],
  ['tour', 'TOURNAMENT', 'Four or eight friends, one bracket.', '/#/challenge/tournament', null, [
    'Everyone drafts on one device, or each on their own phone online.',
    'Seeded bracket, best-of series, a champion at the end. AI teams can fill empty seats.']],
  ['season', 'SEASON MODE', 'Pick any team from any era and sim a season.', '/#/challenge', null, [
    'Draft five players from one real season or from all of NBA history.',
    'Sim a full schedule against that league and see how far your five go.']],
  ['assoc', 'THE ASSOCIATION', 'A full franchise: seasons, trades, drafts, history.', '/#/new', 'season.jpg', [
    'Start from a real season (1947 to today) or from today\'s standings, and run any team for as long as you like.',
    'Set the rotation, make trades, sign free agents, scout and draft, re-sign your stars.',
    'Real schedules, the NBA Cup, the All-Star break, the play-in and the playoffs. A calendar shows every game and date, and ADVANCE TO stops right before the next one.',
    'After the real data ends, the league keeps going: new rules you decide on as GM, expansion, new awards and the odd surprise.']]
];
const howHero = `<section class="pg-hero"><div class="pg-in"><small>HOW TO PLAY</small><h1>SIX WAYS TO BUILD A STARTING FIVE</h1>
<p>Free, in the browser, on any phone. No download and no account needed to start.</p>
<div class="pg-hero-btns">${play('/#/daily', "PLAY TODAY'S DAILY", 'gold')}${play('/daily-guide/', 'DAILY RULES')}</div></div></section>`;
const howBody = `
<div class="pg-tabs" role="tablist">${MODES.map(([id, n], i) => `<button type="button" role="tab" data-tab="${id}"${i ? '' : ' class="on" aria-selected="true"'}>${n}</button>`).join('')}</div>
${MODES.map(([id, n, lead, href, img, steps], i) => `<section class="pg-panel${i ? '' : ' on'}" data-panel="${id}" role="tabpanel">
  <div class="pg-mode${img ? '' : ' noimg'}"><div><h2>${n}</h2><p class="pg-lead">${lead}</p>
  <ol class="pg-steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>${play(href, 'PLAY ' + n, 'gold')}</div>
  ${img ? `<figure class="pg-shot"><img src="/assets/shots/${img}" alt="${esc(n)} on a phone" loading="lazy" width="390" height="760"></figure>` : ''}</div></section>`).join('')}
<h2 class="pg-h2">THE ASSOCIATION, SHORTCUTS</h2>
<div class="pg-keys">${[['N', 'Sim or play the next game'], ['W', 'Sim a week'], ['M', 'Sim a month'], ['R', 'Your roster'], ['T', 'Trades'], ['F', 'Free agents'], ['S', 'Standings'], ['?', 'Help']].map(([k, t]) => `<div><kbd>${k}</kbd><span>${t}</span></div>`).join('')}</div>
<h2 class="pg-h2">GOOD TO KNOW</h2>
<div class="pg-cards">
  <div><h3>Saved on your device</h3><p>Leagues and settings stay in your browser. Clearing site data starts you fresh.</p></div>
  <div><h3>Ratings</h3><p>Built from real stats and adjusted for each era, so a 1965 center and a 2025 guard compare fairly.</p></div>
  <div><h3>Install it</h3><p>On a phone, use Add to Home Screen. It opens full screen and works offline once loaded.</p></div>
</div>
<figure class="pg-wide-shot"><img src="/assets/shots/calendar.jpg" alt="The season calendar" loading="lazy" width="390" height="760"><figcaption>The season calendar: your games, the NBA Cup, the deadline and the playoffs. Tap a day to sim to it.</figcaption></figure>`;

// ---------- The Daily guide ----------
const dailyHero = `<section class="pg-hero"><div class="pg-in"><small>THE DAILY</small><h1>TEN PLAYERS. TWENTY DOLLARS. BEAT THE HOUSE.</h1>
<p>A new auction every day at midnight Pacific. <span class="pg-next" data-next-daily>Next Daily in --:--:--</span></p>
<div class="pg-hero-btns">${play('/#/daily', "PLAY TODAY'S DAILY", 'gold')}${play('/#/daily/practice', 'PRACTICE OLD ONES')}</div></div></section>`;
const dailyBody = `
<div class="pg-mode"><div>
<h2 class="pg-h2 first">THE RULES</h2>
<ol class="pg-steps">
  <li><b>Ten players</b> come up one at a time, in the same order for everyone. You see each one's position, season and rating.</li>
  <li>You and the house each start with <b>$20</b> and need <b>five</b> players. Whoever opens the bidding holds him at <b>$1</b>.</li>
  <li>On your turn, <b>raise</b> (any amount) or <b>pass</b>. A pass sells him to whoever holds the bid, at that price. You have 24 seconds; time runs out and you pass.</li>
  <li>Every spot you still have to fill keeps <b>$1</b> back, so you can never spend yourself out of a full five.</li>
  <li>When one side has five, the rest go to the other side for free. Every player gets his SOLD card.</li>
</ol></div>
<figure class="pg-shot"><img src="/assets/shots/daily.jpg" alt="A Daily auction in progress" loading="lazy" width="390" height="760"></figure></div>

<h2 class="pg-h2">HOW MUCH CAN I BID?</h2>
<div class="pg-calc" data-calc>
  <label>Money left <output data-o="money">$20</output><input type="range" min="1" max="20" value="20" data-i="money"></label>
  <label>Players you have <output data-o="have">0</output><input type="range" min="0" max="4" value="0" data-i="have"></label>
  <div class="pg-calc-out"><small>YOUR TOP BID RIGHT NOW</small><b data-o="max">$16</b><span data-o="why">$20 minus $1 for each of your other 4 open spots.</span></div>
</div>

<h2 class="pg-h2">SCORING</h2>
<div class="pg-cards">
  <div><h3>Ratings</h3><p>The base is the average rating of your five.</p></div>
  <div><h3>Fit</h3><p>A real lineup scores more: guards, wings and bigs, shooting and defense. Five centers do not.</p></div>
  <div><h3>Percent of perfect</h3><p>Your score is shown against the best five the auction could give anyone that day, with a rank stamp.</p></div>
</div>

<h2 class="pg-h2">STRATEGY</h2>
<div class="pg-acc">
${[['Do not chase the first star', 'The house bids hard early. Overpaying for player one leaves $2 a spot for the rest. Know who is still coming: the dots under the card show how many are left.'],
  ['Let the house overpay', 'Raise a player you do not need to a price the house will still pay. It spends money it will not have for the star at the end.'],
  ['Count the spots', 'Late in the auction, a side that needs three players with $4 left can only bid $2. Watch the house\'s money and spots and time your big bid for when it cannot answer.'],
  ['Fit beats a fifth star', 'Two bigs who cannot shoot hurt the fit score. A cheap shooter or a defensive guard can be worth more than a higher rating that duplicates what you have.'],
  ['Practice old Dailies', 'The archive has every past theme. Today\'s theme stays hidden there until tomorrow.']]
  .map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
</div>
<div class="pg-cta">${play('/#/daily', "PLAY TODAY'S DAILY", 'gold big')}</div>`;

// ---------- Patch notes ----------
const notes = NEWS.map(n => `<li data-text="${esc(String(n.t).toLowerCase())}"><b>v${(n.v / 100).toFixed(2)}</b><span>${esc(n.t)}</span></li>`).join('');
const patchBody = `<p class="pg-lead">What changed, newest first. The version is at the bottom of every page in the game.</p>
<div class="pg-search"><input type="search" placeholder="Search the notes: Daily, calendar, trades, Cup..." data-notes-q aria-label="Search the patch notes"><span data-notes-n>${NEWS.length} updates</span></div>
<div class="pg-chips">${['Daily', 'Association', 'Head to Head', 'Ranked', 'Tournament', 'Cup', 'Draft', 'Trade', 'Phone'].map(c => `<button type="button" data-chip="${esc(c.toLowerCase())}">${esc(c)}</button>`).join('')}</div>
<ol class="pg-notes" data-notes>${notes}</ol>`;

// ---------- write ----------
const out = [];
const contactForm = `<p>This form sits on the page, so you can write without opening the game. It emails <a href="mailto:hello@playstartingfive.com">hello@playstartingfive.com</a>. Say what you were doing when something broke, and a reply goes to the address you type.</p>
<form class="pg-form" action="https://formsubmit.co/hello@playstartingfive.com" method="POST">
<label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
<label>Your email, so a reply can get back<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
<label>Message<textarea name="message" required rows="5" maxlength="2000"></textarea></label>
<input type="hidden" name="_subject" value="Message from the site contact form"><input type="hidden" name="_template" value="table"><input type="hidden" name="_next" value="https://playstartingfive.com/contact/"><input type="text" name="_honey" tabindex="-1" autocomplete="off" class="pg-honey">
<button class="pg-btn gold" type="submit">SEND</button>
</form>`;
INFOS.forEach(([k]) => {
  const body = fix(INFO[k][1].replace('__FORM__', k === 'contact' ? contactForm : ''));
  out.push([k, page(k, '<div class="pg-prose">' + body + '</div>')]);
});
out.push(['how-to-play', page('how-to-play', howBody, { hero: howHero })]);
out.push(['daily-guide', page('daily-guide', dailyBody, { hero: dailyHero })]);
out.push(['patch-notes', page('patch-notes', patchBody)]);
out.forEach(([k, html]) => { fs.mkdirSync(path.join(ROOT, k), { recursive: true }); fs.writeFileSync(path.join(ROOT, k, 'index.html'), html); });
// sitemap.xml is written by tools/build-player-pages.js (it lists these pages plus every player and season page)
console.log('wrote ' + out.map(x => x[0] + '/').join(' ') + '(run tools/build-player-pages.js for sitemap.xml)');
