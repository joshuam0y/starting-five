// Real pages a search engine (and the AdSense review) can read without running the app: the info pages from
// js/ui-info.js (about, faq, contact, privacy, terms, disclaimer), three guides (how-to-play, daily-guide,
// patch-notes from js/whats-new.js) and sitemap.xml. Shared look in css/pages.css, small scripts in js/pages.js.
// Run after changing js/ui-info.js, js/whats-new.js or the guides below:  node tools/build-info-pages.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), { shell, esc } = require('./page-shell');
global.window = { UI: { pages: {} } };
new Function('window', fs.readFileSync(path.join(ROOT, 'js/social.js'), 'utf8'))(global.window);
new Function('window', fs.readFileSync(path.join(ROOT, 'js/ui-info.js'), 'utf8'))(global.window);
const INFO = global.window.UI.INFO_PAGES;
if (!INFO) throw new Error('js/ui-info.js did not expose UI.INFO_PAGES');
const W = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'js/whats-new.js'), 'utf8'))(W);
const NEWS = W.WHATS_NEW || [];

const INFOS = [['about', 'About'], ['faq', 'FAQ'], ['contact', 'Contact'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['disclaimer', 'Disclaimer']];
const TITLE = { about: 'About', faq: 'FAQ', contact: 'Contact', privacy: 'Privacy Policy', terms: 'Terms of Use', disclaimer: 'Disclaimer',
  'how-to-play': 'How to Play', 'daily-guide': 'The Auction Daily: Rules and Strategy', 'patch-notes': 'Patch Notes', install: 'Put Starting Five on Your Phone' };
const DESC = { about: 'Starting Five is a free basketball sim: a daily auction draft, head to head, ranked, tournaments and a full franchise mode.',
  faq: 'Answers to common questions about Starting Five: the Auction Daily, ratings, accounts, ranked play and the franchise sim.',
  contact: 'Contact the maker of Starting Five: bugs, ideas and questions.', privacy: 'How Starting Five handles your data, cookies, Google Analytics and Google AdSense ads.',
  terms: 'The terms of use for Starting Five.', disclaimer: 'Starting Five is a fan project, not affiliated with the NBA or any team or player.',
  'how-to-play': 'Every way to play Starting Five: the Auction Daily, Head to Head, Ranked, Tournaments, Season Mode and The Association franchise sim.',
  'daily-guide': 'How the Starting Five Auction Daily works: ten players, $20, one auction against the house. Rules, scoring and strategy, with a bid calculator.',
  'patch-notes': 'Everything new in Starting Five, newest first.',
  install: 'Add Starting Five to your home screen in about 20 seconds and open it like an app. Steps for iPhone and Android. Free, no app store.' };
const fix = html => html.replace(/href="#\/(about|faq|contact|privacy|terms|disclaimer)"/g, 'href="/$1/"').replace(/href="#\//g, 'href="/#/');

function page(k, body, opts) {
  opts = opts || {};
  return shell('/' + k + '/', TITLE[k], DESC[k], (opts.hero ? '' : `<h1>${esc(TITLE[k]).toUpperCase()}</h1>\n`) + body, '/' + k + '/',
    { hero: opts.hero, wide: opts.wide, head: opts.head, crumbs: [[TITLE[k], '/' + k + '/']], foot: '<script src="/js/pages.js" defer></script>\n' });
}
const play = (href, label, cls) => `<a class="pg-btn${cls ? ' ' + cls : ''}" href="${href}">${label}</a>`;

// ---------- How to Play ----------
const MODES = [
  ['daily', 'AUCTION DAILY', 'One auction a day, the same ten players for everyone.', '/#/daily', 'daily.jpg', [
    'Ten players go up for auction one at a time. You and the house each have <b>$20</b> and need <b>five</b>.',
    'Bid or pass. A pass sells him to whoever holds the bid, at that price. Every spot you still have to fill keeps $1 back.',
    'Your five are scored on their ratings and how well they fit together, shown as a percent of the best five anyone could get that day.',
    'A new theme every day at midnight Pacific: one team\'s season, an era, a position. Share your score and keep your streak going.']],
  ['mantle', 'MANTLE', 'One hidden NBA player a day. Can you find him?', '/#/mantle', null, [
    'Guess any player, past or present. Your guess gets a score from 0 to 99 for how alike the two careers are.',
    'Playing together counts the most. Then the same teams, position, era, awards and career length.',
    'Stuck? Hard mode and past days have hints. The daily has none, so everybody plays the same game.']],
  ['budget', 'BUDGET BALL', 'Build a champion without going broke.', '/budget-ball/', null, [
    'You have <b>$140</b> for five players, picked from thousands of real player seasons since 1974. Stars cost the most.',
    'Teammates from the same real team play better together, and your five need different jobs: scoring, passing, defense and size.',
    'Then play the season game by game or sim it, and try to win the playoffs.']],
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
const howHero = `<section class="pg-hero"><div class="pg-in"><small>HOW TO PLAY</small><h1>EIGHT WAYS TO PLAY</h1>
<p>Free, in the browser, on any phone. No download and no account needed to start. <a href="/install/">Put it on your home screen</a>.</p>
<div class="pg-hero-btns">${play('/#/daily', "PLAY TODAY'S AUCTION DAILY", 'gold')}${play('/daily-guide/', 'DAILY RULES')}</div></div></section>`;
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

// ---------- The Auction Daily guide ----------
const dailyHero = `<section class="pg-hero"><div class="pg-in"><small>THE AUCTION DAILY</small><h1>TEN PLAYERS. TWENTY DOLLARS. BEAT THE HOUSE.</h1>
<p>A new auction every day at midnight Pacific. <span class="pg-next" data-next-daily>Next Daily in --:--:--</span></p>
<div class="pg-hero-btns">${play('/#/daily', "PLAY TODAY'S AUCTION DAILY", 'gold')}${play('/daily/archive/', 'PRACTICE OLD ONES')}</div></div></section>`;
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
<figure class="pg-shot"><img src="/assets/shots/daily.jpg" alt="An Auction Daily in progress" loading="lazy" width="390" height="760"></figure></div>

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
  ['Practice old Dailies', 'The <a href="/daily/archive/">Daily archive</a> has every past board with its best score, and a link to play it again. Today\'s theme stays hidden there until tomorrow.']]
  .map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
</div>
<p class="pg-lead">Go deeper: <a href="/guides/daily-bidding-strategy/">bidding strategy with real boards</a>, <a href="/guides/how-the-house-bids/">how the house bids</a> and <a href="/guides/lineup-fit/">how fit is scored</a>.</p>
<div class="pg-cta">${play('/#/daily', "PLAY TODAY'S AUCTION DAILY", 'gold big')}</div>`;

// ---------- Put it on your phone ----------
// The manifest is on this page too, so adding it from here opens the game and not these steps.
const installHead = `<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png?v=2"><meta name="apple-mobile-web-app-title" content="Starting Five">\n`;
const installHero = `<section class="pg-hero"><div class="pg-in"><small>20 SECONDS, FREE</small><h1>PUT IT ON YOUR PHONE</h1>
<p>Starting Five gets its own icon and opens full screen, like an app. No app store, nothing to download.</p></div></section>`;
const installBody = `
<div class="pg-hint" data-inapp hidden><b>Open this page in your browser first.</b> You are inside another app, and it cannot add icons. Tap its menu (three dots) and choose <b>Open in browser</b>, or go to <b>playstartingfive.com/install</b> in Safari or Chrome.</div>
<div class="pg-hint" data-installed hidden><b>You did it.</b> You are in the app right now.</div>
<div class="pg-tabs" role="tablist"><button type="button" role="tab" data-tab="iphone" class="on" aria-selected="true">IPHONE</button><button type="button" role="tab" data-tab="android" aria-selected="false">ANDROID</button></div>
<section class="pg-panel on" data-panel="iphone" role="tabpanel">
<ol class="pg-steps">
  <li>Open this page in <b>Safari</b>.</li>
  <li>Tap <b>Share</b>, the square with an arrow pointing up. Do not see it? Tap the <b>three dots</b> first.</li>
  <li>Scroll down and tap <b>Add to Home Screen</b>. It can be under <b>View More</b>.</li>
  <li>Tap <b>Add</b>. The icon is on your home screen.</li>
</ol>
</section>
<section class="pg-panel" data-panel="android" role="tabpanel">
<div class="pg-cta" data-install hidden><button type="button" class="pg-btn gold big">ADD IT NOW</button></div>
<ol class="pg-steps">
  <li>Open this page in <b>Chrome</b>.</li>
  <li>Tap the <b>three dots</b> in the top corner.</li>
  <li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li>
  <li>Tap <b>Install</b> or <b>Add</b>. The icon is on your phone.</li>
</ol>
</section>
<h2 class="pg-h2">GOOD TO KNOW</h2>
<div class="pg-cards">
  <div><h3>Sign in once</h3><p>On an iPhone the app starts fresh. Sign in with your free account and your ranked rating, Mantle days and Budget Ball saves come with you.</p></div>
  <div><h3>Saved leagues stay put</h3><p>A league you started in Safari stays in Safari. Finish it there, and start the next one in the app.</p></div>
  <div><h3>Updates by itself</h3><p>It is always the newest version. To remove it, hold the icon and delete it like any app.</p></div>
</div>
<div class="pg-cta">${play('/#/daily', "PLAY TODAY'S AUCTION DAILY", 'gold big')}</div>`;

// ---------- Patch notes ----------
const notes = NEWS.map(n => `<li data-text="${esc(String(n.t).toLowerCase())}"><b>v${(n.v / 100).toFixed(2)}</b><span>${esc(n.t)}</span></li>`).join('');
const patchBody = `<p class="pg-lead">What changed, newest first. The version is at the bottom of every page in the game.</p>
<div class="pg-search"><input type="search" placeholder="Search the notes: Daily, calendar, trades, Cup..." data-notes-q aria-label="Search the patch notes"><span data-notes-n>${NEWS.length} updates</span></div>
<div class="pg-chips">${['Daily', 'Association', 'Head to Head', 'Ranked', 'Tournament', 'Cup', 'Draft', 'Trade', 'Phone'].map(c => `<button type="button" data-chip="${esc(c.toLowerCase())}">${esc(c)}</button>`).join('')}</div>
<ol class="pg-notes" data-notes>${notes}</ol>`;

// ---------- Mantle and Budget Ball: a page each that a search engine can read (the games themselves run in the app) ----------
const mw = {}; new Function('window', 'atob', fs.readFileSync(path.join(ROOT, 'data/mantle.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'js/mantle-rules.js'), 'utf8'))(mw, atob);
const MT = mw.MANTLE, mid = n => MT.search(n, 1)[0], DUNCAN = mid('Tim Duncan');
const gameLd = (name, url, about) => ({ '@context': 'https://schema.org', '@type': ['VideoGame', 'WebApplication'], name, url: 'https://playstartingfive.com' + url, description: about, genre: 'Sports', applicationCategory: 'GameApplication', operatingSystem: 'Any', gamePlatform: 'Web browser', playMode: 'SinglePlayer', inLanguage: 'en', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@id': 'https://playstartingfive.com/#org' } });
const faqLd = l => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: l.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
const acc = l => `<div class="pg-acc">${l.map(([q, a]) => `<details open><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`;
const table = (head, l) => `<div class="pg-scroll"><table class="pg-tbl wrap"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${l.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const WHY = { together: 'played together', teams: 'same teams', mates: 'shared teammates', pos: 'position', era: 'era', len: 'career length', star: 'All-Star the same year', nba: 'All-NBA the same year', def: 'All-Defense the same year', rookie: 'All-Rookie the same year', award: 'the same awards' };
const why = n => { const r = MT.score(mid(n), DUNCAN); return [esc(MT.who(mid(n)).name), '<b>' + r.total + '</b>', Object.keys(WHY).filter(k => r[k]).sort((a, b) => r[b] - r[a]).slice(0, 4).map(k => WHY[k]).join(', ')]; };
const mFaq = [['Is Mantle free?', 'Yes. It runs in the browser on a phone or a computer, with no download and no account.'],
  ['When does the player change?', 'Every day at midnight Pacific. Everybody in the world gets the same one.'],
  ['Does my result count if I am not signed in?', 'Yes. Every finished game counts in the day\'s numbers. A free account only keeps your streak on all your devices.'],
  ['Are there hints?', 'Not in the daily, so everybody plays the same game. Hard mode and past days have four hints, from his position to his first letters.'],
  ['How many guesses do I get?', 'As many as you need. After three you can also show the answer.'],
  ['Which players can be hidden?', `The list has ${MT.count.toLocaleString('en-US')} players, from the first NBA seasons to this one. The daily picks a well known name. Hard mode picks a lesser known one.`]];
const mantleBody = `
<h2 class="pg-h2 first">HOW MANTLE WORKS</h2>
<ol class="pg-steps">
  <li>Type any NBA player, past or present. There is no clue at the start, so begin with a star you know.</li>
  <li>You get a score from <b>0 to 99</b> for how alike his career is to the hidden player's. <b>100</b> means you found him.</li>
  <li>Blue is cold, gold is warm, orange is hot, red is on fire. The line under each name says what the two have in common.</li>
  <li>Use what you learn: a teammate, an era, a position. Then guess again.</li>
  <li>When you find him, a shot chart shows how you did against everybody who played that day. Closer to the hoop means fewer guesses.</li>
</ol>
<div class="pg-cta">${play('/#/mantle', "PLAY TODAY'S MANTLE", 'gold big')}</div>
<h2 class="pg-h2">WHAT A SCORE LOOKS LIKE</h2>
<p class="pg-lead">Say the hidden player was Tim Duncan. These are the real scores the game would give.</p>
${table(['Your guess', 'Score', 'What they share'], ['David Robinson', 'Tony Parker', 'Bruce Bowen', 'Kevin Garnett', 'LeBron James', 'Stephen Curry', 'Bill Russell'].map(why))}
<h2 class="pg-h2">WHERE THE POINTS COME FROM</h2>
${table(['What they share', 'Points'], [['Seasons together on one team', '30 for one, up to 60 for six or more'], ['The same teams, at any time', '5 to 10'], ['The same position', '10, or 5 for the next position over'], ['Started within ten years of each other', '4 to 10'], ['The same awards', '8'], ['Careers of about the same length', '3 to 6'], ['All-Star, All-NBA, All-Defense or All-Rookie in the same year', '5 each'], ['Teammates in common', '1 to 5']])}
<h2 class="pg-h2">HOW TO FIND HIM FASTER</h2>
<div class="pg-cards">
  <div><h3>Start in different eras</h3><p>One guess from the 1980s, one from the 2000s and one from today tells you when he played.</p></div>
  <div><h3>Then the position</h3><p>Two players from the same era at different positions will show which one is closer.</p></div>
  <div><h3>Chase the teammate</h3><p>A score over 40 often means they played together. Go through that team's roster, year by year.</p></div>
</div>
<h2 class="pg-h2">QUESTIONS</h2>
${acc(mFaq)}
<p class="pg-lead">Look up careers on the <a href="/players/">player pages</a>, or try the other daily game, the <a href="/daily/">Auction Daily</a>.</p>`;
const bFaq = [['Is Budget Ball free?', 'Yes. The money is only in the game. It runs in the browser with no download and no account.'],
  ['Which players are in it?', 'Thousands of real player seasons since 1974. The same player can be in it more than once, at a different price for each season. Pick a year or a team to see everybody who played at least 15 games.'],
  ['Does it save?', 'Yes, by itself, as you play. You can keep five teams going at once and pick up where you left off. Sign in with a free Starting Five account and they follow you to your other devices.']];
const bbBody = `
<h2 class="pg-h2 first">HOW BUDGET BALL WORKS</h2>
<ol class="pg-steps">
  <li>You have <b>$140</b> to spend on five players, one for each position.</li>
  <li>Every player is one real season with a price. The better the season, the higher the price, so you cannot buy five stars.</li>
  <li>Teammates from the same real team play better together. Your five also need different jobs: scoring, passing, defense and size.</li>
  <li>Play the season one game at a time, or sim it, and watch the standings and the league leaders.</li>
  <li>Make the playoffs and win the title. Then do it again next season.</li>
</ol>
<div class="pg-cta">${play('/budget-ball/', 'PLAY BUDGET BALL', 'gold big')}</div>
<h2 class="pg-h2">HOW TO SPEND $140</h2>
<div class="pg-cards">
  <div><h3>One star, not three</h3><p>Two huge contracts leave a few dollars for the other three spots. One star and four solid players usually fit better.</p></div>
  <div><h3>Cheap and useful</h3><p>A defender or a passer who does not score much costs less, and he does a job your stars do not.</p></div>
  <div><h3>Look for teammates</h3><p>Two players from the same real team help each other. Check who your star really played with before you pick the next one.</p></div>
  <div><h3>Fill every spot</h3><p>Players you can afford come first in the list, and one tap fills the spots that are still open.</p></div>
</div>
<h2 class="pg-h2">QUESTIONS</h2>
${acc(bFaq)}
<p class="pg-lead">More ways to build a team: the <a href="/daily/">Auction Daily</a>, <a href="/mantle/">Mantle</a> and <a href="/how-to-play/">every other mode</a>.</p>`;
const gameHero = (small, h1, p, btns) => `<section class="pg-hero"><div class="pg-in"><small>${small}</small><h1>${h1}</h1><p>${p}</p><div class="pg-hero-btns">${btns}</div></div></section>`;
const gamePage = (rel, title, desc, body, hero, name, img, faq, crumbs) => out.push([rel, shell('/' + rel + '/', title, desc, body, '/' + rel + '/', { exactTitle: true, hero, crumbs, image: img, ld: [gameLd(name, rel === 'mantle' ? '/mantle/' : '/budget-ball/', desc), faqLd(faq)], foot: '<script src="/js/pages.js" defer></script>\n' })]);

// ---------- write ----------
const out = [];
gamePage('mantle', 'Mantle: Guess the Hidden NBA Player | Starting Five', 'A free daily NBA guessing game. Guess any player and see how close his career is to the hidden one, from cold to on fire. A new player every day.', mantleBody,
  gameHero('MANTLE | NEW EVERY DAY', 'WHO IS THE HIDDEN NBA PLAYER?', 'Guess anybody, past or present. Every guess tells you how close you are. <span class="pg-next">A new player at midnight Pacific</span>', play('/#/mantle', "PLAY TODAY'S MANTLE", 'gold') + play('/#/mantle/hard', 'HARD MODE')),
  'Mantle', { src: '/assets/share-mantle.jpg', alt: 'Mantle. Who is the hidden NBA player?' }, mFaq, [['Mantle', '/mantle/']]);
gamePage('budget-ball/how-to-play', 'Budget Ball: Build an NBA Champion for $140 | Starting Five', 'A free NBA team building game. Spend $140 on five real player seasons, keep them under budget, then play the season and win the title.', bbBody,
  gameHero('BUDGET BALL', 'BUILD A CHAMPION WITHOUT GOING BROKE', 'Five real player seasons, $140, one title to win.', play('/budget-ball/', 'PLAY BUDGET BALL', 'gold')),
  'Budget Ball', { src: '/assets/share-budget-ball.jpg', alt: 'Budget Ball. Build a champion for $140.' }, bFaq, [['Budget Ball', '/budget-ball/'], ['How to Play', '/budget-ball/how-to-play/']]);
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
out.push(['install', page('install', installBody, { hero: installHero, head: installHead })]);
out.forEach(([k, html]) => { fs.mkdirSync(path.join(ROOT, k), { recursive: true }); fs.writeFileSync(path.join(ROOT, k, 'index.html'), html); });
// sitemap.xml is written by tools/build-player-pages.js (it lists these pages plus every player and season page)
console.log('wrote ' + out.map(x => x[0] + '/').join(' ') + '(run tools/build-player-pages.js for sitemap.xml)');
