// /guides/ and each guide. The words are written here; every table and quoted board comes from the game's own data through
// tools/daily-lib.js, so a number cannot drift from what the game does. Boards quoted are finished ones only.
// When a guide's text changes, change its date too.   node tools/build-guides.js
'use strict';
const { ROOT, SITE, esc, shell, write, words, writeSitemap } = require('./page-shell');
const D = require('./daily-lib');
require(ROOT + 'data/challenge-pool.js'); require(ROOT + 'data/cap-history.js');
const C = global.CHALLENGE, POOL = global.CHALLENGE_POOL.players, CAP = global.CAP_HISTORY.seasons, fs = require('fs');
const lbl = y => (y - 1) + '-' + String(y).slice(2), f1 = n => Number(n).toFixed(1);
const plink = p => { const id = p.base || String(p.id).split('@')[0]; return fs.existsSync(ROOT + 'players/' + id + '/index.html') ? `<a href="/players/${id}/">${esc(p.name)}</a>` : esc(p.name); };
const table = (head, rows) => `<div class="pg-scroll"><table class="pg-tbl"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const day = no => { const d = new Date(Date.parse(D.START) + (no - 1) * 864e5).toISOString().slice(0, 10); return D.board(d); };
const dlink = (no, text) => `<a href="/daily/archive/${day(no).day}/">${text}</a>`;
// a finished board as a table: the order, the ratings and one set of bids that reaches the best score
const boardTable = no => { const b = day(no); return table(['#', 'Player', 'Rating', 'Best line'], b.players.map((p, i) => { const s = b.line.log.find(x => x.id === p.id); return [i + 1, plink(p), '<b>' + p.ovr + '</b>', !s ? '' : (s.side ? 'House ' : '<b>You</b> ') + (s.price ? '$' + s.price : 'free')]; })); };
const N = 44, B = Array.from({ length: N }, (_, i) => day(i + 1));   // the boards the numbers in these guides were taken from: #1 to #44
const mine = b => b.line.log.filter(x => !x.side);
const freeBoards = B.filter(b => mine(b).some(x => !x.price)).length, avgSpent = B.reduce((a, b) => a + b.line.spent, 0) / N, under16 = B.filter(b => b.line.spent <= 15).length;
const topBid = Math.max(...B.map(b => Math.max(...mine(b).map(x => x.price))));
const ranked = b => b.players.slice().sort((x, y) => y.ovr - x.ovr);
const house = {}; B.forEach(b => { const s = ranked(b); b.line.log.forEach(x => { if (x.side && x.price) { const k = s.findIndex(p => p.id === x.id); (house[k] = house[k] || []).push(x.price); } }); });
const fitWord = { PLAYMAKING: 'Playmaking', SHOOTING: 'Shooting', 'RIM PROTECTION': 'Rim protection', REBOUNDING: 'Rebounding', 'PERIMETER D': 'Perimeter defense', 'BALL SHARING': 'Ball sharing' };
const sign = v => v > 0 ? '+' + v : String(v);
const avg = five => five.reduce((a, p) => a + p.ovr, 0) / 5, score = five => Math.round((avg(five) + C.lineupFit(five).team * 0.6) * 10) / 10;

const G = [];
const guide = (slug, title, desc, body, play) => G.push({ slug, title, desc, body, play, date: '2026-12-26' });

// ---------- 1 ----------
guide('daily-bidding-strategy', 'Daily Bidding Strategy, With Real Boards', 'What the best possible bids looked like on 44 finished Dailies, and the habits they share: spend late, let the house fill up, take the last star free.', () => `
<p>We went back over the first ${N} Dailies and worked out, for each one, a set of bids that reaches the highest score the auction allowed. The house plays the same way for everyone, so these are real results you could have had. Three habits kept showing up, and a fourth is worth adding.</p>
<h2 class="pg-h2">1. THE BEST PRICE IS FREE</h2>
<p>When one side has five players, the auction is over for that side, and everyone left goes to the other side at no cost. On ${freeBoards} of the ${N} boards, the best line ends with at least one free player. So count the house's spots as closely as you count your money. If it has four players and two good names are still to come, you want it to buy its fifth right now.</p>
<p>${dlink(29, 'Daily #29, the Class of 2017')}, is the cleanest example. Four of its five best players came up seventh to tenth. The winning line buys Bam Adebayo, lets the house fill up on everyone else, and collects the rest without another bid.</p>
${boardTable(29)}
<p>That five scores ${f1(day(29).best)}, which is the perfect five for that board, for $${day(29).line.spent}. On ${dlink(9, 'Daily #9')} and ${dlink(22, 'Daily #22')} the best line spent nothing at all. Pass on everyone, let the house fill up, and the stars still come to you.</p>
<h2 class="pg-h2">2. MONEY LEFT OVER IS NOT A MISTAKE</h2>
<p>The best lines spent $${f1(avgSpent)} of the $20 on average, and ${under16} of the ${N} spent $15 or less. Unspent dollars score nothing, but neither does overpaying for a player who adds half a point. Spend when a name moves your average. Otherwise let the house pay.</p>
<h2 class="pg-h2">3. ONE BIG BID IS ENOUGH</h2>
<p>No best line on these boards ever paid more than $${topBid} for one player. A five is an average, so a 99 in place of a 91 is worth 1.6 points on the final score. That is a lot, and usually worth $7 or $8. It is not worth $14 if the other four spots then go to whoever is left at $1.</p>
<p>Look at ${dlink(15, 'Daily #15, the 2001-02 Kings')}. Chris Webber was a 95 on a board where nobody else was above 85. The house wanted him just as much and paid $10. The best line lets him go and fills up on the other starters instead.</p>
${boardTable(15)}
<p>It is also the board where the house hurts the most: the best score was ${f1(day(15).best)} against a perfect five of ${f1(day(15).perfect.score)}. Some days 93% is a great result.</p>
<h2 class="pg-h2">4. DROP OUT ONE DOLLAR LATE</h2>
<p>A raise you expect to lose still costs the house a dollar. If it is clearly staying in, push once more and then pass. The risk is that it passes first and you own the player, so only do it with someone you could live with.</p>
<h2 class="pg-h2">A PLAN FOR ANY BOARD</h2>
<ol><li>Look at the theme. A single team's season usually has two or three real stars and a steep drop. An all-time board is flat, and price matters more than names.</li>
<li>In the first three players, bid to your number and stop. You do not know what is coming, so keep enough to answer it.</li>
<li>From the fourth player on, check the house's money and open spots before every bid.</li>
<li>When the house has one spot left, stop helping it wait. Let it have the next ordinary player for $1 or $2.</li>
<li>For your last spot you can spend everything you have. Before that, $1 stays back for each other spot.</li></ol>
<p>To see how the other side thinks, read <a href="/guides/how-the-house-bids/">how the house bids</a>. To see why the five highest ratings are not always the best five, read <a href="/guides/lineup-fit/">how fit works</a>. Every board mentioned here is in the <a href="/daily/archive/">archive</a>, and you can play each of them again.</p>`, ['/#/daily', "PLAY TODAY'S AUCTION DAILY"]);

// ---------- 2 ----------
guide('how-the-house-bids', 'How the House Bids in the Auction Daily', 'What the house will pay for each player, why its limit moves during the auction, and how to use that against it.', () => `
<p>The house in the Auction Daily is mostly predictable. It cannot see your plan, though it does know one thing you do not: how good the best and worst of the ten are, even before they come up. It puts a value on the player in front of it, bids one dollar at a time up to that value, and passes. Once you know how the value is set, you can guess its limit most of the time.</p>
<h2 class="pg-h2">WHAT SETS ITS LIMIT</h2>
<p>Two things. First, where the player's rating sits between the lowest and the highest of the day's ten. Second, how much money the house has for each spot it still has to fill. With $20 and five spots, that is $4 a spot.</p>
<p>At the start, the best player of the ten is worth about twice that amount, so $7 to $9. The weakest is worth $1 or $2. A player halfway between is worth $3 to $5, not the $5 or so you might expect, because the value climbs faster near the top. There is a small random part, less than a dollar either way, which is why the same kind of player can go for $7 one day and $9 the next.</p>
<p>Here is what the house paid in the best lines from the first ${N} Dailies, sorted by where the player ranked on his board. Players it got for free are left out.</p>
${table(['Rank among the ten', 'Times bought', 'Average price', 'Highest'], Object.keys(house).map(Number).sort((a, b) => a - b).map(k => [k + 1, house[k].length, '$' + f1(house[k].reduce((a, c) => a + c, 0) / house[k].length), '$' + Math.max(...house[k])]))}
<p>The first two ranks are where it really fights. After that the price drops off quickly, and for the bottom half it rarely goes past $2 or $3.</p>
<h2 class="pg-h2">ITS LIMIT MOVES</h2>
<p>The $4 a spot is only the starting point. If the house wins two cheap players at $1 each, it has $18 for three spots, and that is $6 a spot. Now a player it valued at $8 at the start can be worth $12. If it spends $8 on the first star, it has $12 for four, or $3 a spot, and it turns careful.</p>
<p>So a house that has been quiet is dangerous, and a house that has just paid for a star is not. On ${dlink(42, 'Daily #42, the all-time Rockets')}, it paid $10 for Hakeem Olajuwon as the third player. After that it did not go past $3 for anyone.</p>
${boardTable(42)}
<h2 class="pg-h2">IT ONLY LOOKS AT RATINGS</h2>
<p>The house does not think about fit. It does not know it already has three centers or that nobody on its side can shoot. Two players with the same rating are the same to it. You are scored on fit, so an 86 who defends and shoots can be worth more to you than an 88 who does neither, and he will be cheaper.</p>
<h2 class="pg-h2">HOW TO USE IT</h2>
<ul><li><b>Jump to your number.</b> The house raises by $1 at a time, but you can name any bid. If you think its limit is $7, bidding $7 straight away ends it there. It will not get attached to a player because the bidding was slow.</li>
<li><b>Bid it up on the second star, not the first.</b> The first star is worth a real fight to both of you. The second is where it still pays $5 or more, and that money is gone when the third comes up.</li>
<li><b>Do the math on its last spots.</b> It keeps $1 back for each other open spot, the same as you. With $4 and three spots to fill, the most it can bid is $2.</li>
<li><b>Fill it up.</b> A house with four players and one spot will often take the next name for $1. Then the rest of the board is yours for free.</li></ul>
<p>The same house plays in practice, so the <a href="/daily/archive/">archive</a> is the place to test this. Pick an old board, note what you think each player will go for, and see how close you get.</p>`, ['/daily/archive/', 'PICK A PAST BOARD']);

// ---------- 3 ----------
guide('lineup-fit', 'Lineup Fit: How Your Five Is Graded', 'The six things the game checks in a lineup, the marks each one needs, and a real board where a lower rated five scored more.', () => {
  const b = day(2), top = ranked(b).slice(0, 5), best = b.perfect.five, F1 = C.lineupFit(top), F2 = C.lineupFit(best);
  return `
<p>Your lineup score is the average rating of your five plus or minus a fit bonus. Fit is worth up to 1.8 points if everything works and can cost up to 4.8 if nothing does. On a flat board that is the difference between a good result and the best one.</p>
<h2 class="pg-h2">THE SIX GRADES</h2>
<p>Each grade looks at attributes, not positions or names. You can see them on any <a href="/players/">player page</a>.</p>
${table(['Grade', 'What it looks at', 'Top mark', 'Worst mark'], [
    ['Playmaking', 'Your best ball handler: mostly handle, partly passing', '85 or better: +1', 'Under 66: -4'],
    ['Shooting', 'How many of the five shoot threes at 75 or better. A 70 to 74 counts as half', 'Four or more: +1', 'None: -3'],
    ['Rim protection', 'Your best big: shot blocking and interior defense averaged', '80 or better: +0.5', 'Under 60: -3'],
    ['Rebounding', 'Your three best defensive rebounders, averaged', '70 or better: +0.5', 'Under 48: -3'],
    ['Perimeter defense', 'Whoever ends up at guard and small forward, averaged', '76 or better: +0.5', 'Under 62: -1'],
    ['Ball sharing', 'How many are high scorers who also handle the ball, rated 86 or higher', 'Two or fewer: 0', 'Four or more: -1.5']])}
<p>The grades are added up, capped at +3 and -8, and multiplied by 0.6. That is the number added to your average.</p>
<h2 class="pg-h2">WHAT THIS MEANS WHEN YOU BID</h2>
<p><b>One is enough for some jobs.</b> Playmaking and rim protection only look at your single best player. A second great point guard or a second shot blocker adds rating and nothing else. If you already have one, the next one is only worth his number.</p>
<p><b>Shooting needs a crowd.</b> Three shooters is a small plus, two is neutral and one is a real cost. It is the easiest grade to lose by accident on a board from before the three-point line.</p>
<p><b>The bad marks are bigger than the good ones.</b> Fixing a hole is worth more than stacking a strength. Going from no real ball handler to a good one is worth four grade points. Going from good to great is worth one.</p>
<p><b>Stars can crowd each other.</b> A third high scoring ball handler costs half a point on the grade and a fourth costs one and a half. Most of the time the extra rating still wins. On an all-time board, where everyone is above 90, it may not.</p>
<h2 class="pg-h2">A BOARD WHERE THE LOWER FIVE WON</h2>
<p>${dlink(2, 'Daily #2')} was current players under 25. These are the five highest ratings on the board next to the five that scored best.</p>
${table(['', 'Five highest ratings', 'Best five'], [
    ['Players', top.map(p => plink(p) + ' ' + p.ovr).join('<br>'), best.map(p => plink(p) + ' ' + p.ovr).join('<br>')],
    ['Average rating', f1(avg(top)), f1(avg(best))]].concat(F1.parts.map((x, i) => [fitWord[x.k], sign(x.v), sign(F2.parts[i].v)]), [['<b>Score</b>', '<b>' + f1(score(top)) + '</b>', '<b>' + f1(score(best)) + '</b>']]))}
<p>The second five gives up ${f1(avg(top) - avg(best))} of average rating and wins by ${f1(score(best) - score(top))}. Across the first ${N} Dailies, the perfect five was not the five highest ratings ten times. It is not the usual case, but it is common enough to check before you spend your last dollars.</p>
<h2 class="pg-h2">POSITIONS MATTER MORE IN A SERIES</h2>
<p>The Auction Daily score uses only the six grades. In Head to Head, ranked and tournaments the two fives play real games, and there a player out of position also loses ground himself. Most players cover two spots. One spot beyond that is a small cost, and it grows quickly: a center playing the wing is a problem at both ends. There is more in the <a href="/guides/head-to-head-and-ranked/">Head to Head and ranked guide</a>.</p>`; }, ['/#/daily', "PLAY TODAY'S AUCTION DAILY"]);

// ---------- 4 ----------
guide('how-the-ratings-work', 'How the Ratings Work', 'Where a rating comes from, how a 1965 center and a 2025 guard share one scale, and what is estimated because nobody wrote it down.', () => {
  const dec = [1960, 1970, 1980, 1990, 2000, 2010, 2020].map(d => { const l = POOL.filter(p => p.season < 2027 && p.season - 1 >= d && p.season - 1 < d + 10).sort((a, b) => b.ovr - a.ovr), seen = new Set(), t = l.filter(p => !seen.has(p.base || p.id) && seen.add(p.base || p.id)).slice(0, 3); return [d + 's', t.map(p => plink(p) + ' ' + p.ovr + ' (' + lbl(p.season) + ')').join(', ')]; });
  return `
<p>Every player in Starting Five has one overall rating and 22 attributes for every season he played, from 1946-47 to now. They are our own estimates. They are not official, and they are not 2K's numbers. This page explains how they are made, so you can decide how far to trust them.</p>
<h2 class="pg-h2">ONE SCALE</h2>
<p>Everything sits on the scale of the 2012-13 season, the first one in the game. There, 68 is a middle of the pack NBA player, 80 is a solid starter, 87 and up is roughly the top 3% and 99 is as good as a season gets. We picked one year and measured every other year against it, because a scale that moves is no use for a draft that mixes eras.</p>
<h2 class="pg-h2">OLDER SEASONS</h2>
<p>Raw numbers from the 1960s look unreal today. Teams played at a much faster pace, so there were more shots, more misses and more rebounds to go around. In 1964-65 the league averaged about 117 possessions a game.</p>
<p>So each player is first compared with his own league. His stats per 36 minutes are adjusted for that season's pace and league averages, and his shooting is measured against what was normal that year. Then a model fitted on the 2012-13 ratings turns the result into an overall and the 22 attributes, blended a little with his season before so that one odd year does not swing too far.</p>
<p>That is why <a href="/players/chambwi01/">Wilt Chamberlain</a> scoring 34.7 a game in <a href="/seasons/1965/">1964-65</a> is an 84 and not a 99, and why <a href="/players/russebi01/">Bill Russell</a> tops that season at 87 with 14.1 points a game.</p>
<h2 class="pg-h2">WHAT NOBODY WROTE DOWN</h2>
<p>The box score used to be shorter. Steals, blocks and the split between offensive and defensive rebounds were not kept until 1973-74. Turnovers came in 1977-78, and the three-point line in 1979-80. For seasons before those dates the game predicts them from height, weight, position, points, rebounds, assists, fouls, shooting and minutes.</p>
<p>Treat those attributes as good guesses. A 1950s guard with a high three-point rating is there because he shot well for his time, not because he took threes.</p>
<h2 class="pg-h2">SEASONS AFTER 2012-13</h2>
<p>Ratings in basketball games have crept up over the years. A middle player in a recent game is in the mid 70s, where in 2012-13 he was a 68. To undo that, we take where a player stood in his own season, say better than 85% of the league, and give him the 2012-13 rating at that same point. A role player looks like a role player in every season.</p>
<h2 class="pg-h2">THIS SEASON</h2>
<p>Ratings for 2026-27 can move toward what players are really doing, using games and minutes so far. A hot week does little, and nobody moves more than six points from where he opened the season. The <a href="/seasons/2027/">2026-27 page</a> has the current list.</p>
<h2 class="pg-h2">THE TOP THREE OF EACH DECADE</h2>
<p>Each player's best season inside the decade, from the all-time draft pool.</p>
${table(['Decade', 'Highest rated'], dec)}
<p>You will notice the older decades top out lower. There are fewer stats on record from those years to show how good a season was, so take the gap as a limit of the data and not a verdict on the players.</p>
<h2 class="pg-h2">WHERE THEY ARE WEAK</h2>
<p>Box scores miss a lot. Defenders who do not block shots or get steals tend to come out low. Players on bad teams with big numbers can come out high. If one looks badly wrong to you, <a href="/contact/">write in</a> with the player and the season.</p>
<p>From here, see the <a href="/top/">top 100</a>, or the <a href="/guides/best-value-picks-by-era/">best value picks by era</a>.</p>`; }, ['/top/', 'SEE THE TOP 100']);

// ---------- 5 ----------
guide('best-value-picks-by-era', 'Best Value Picks by Era', 'Players rated 86 or lower who help a lineup in three or more ways. The names to remember when the stars are gone.', () => {
  const at = (p, k) => p.attrs && p.attrs[k] != null ? p.attrs[k] : 50;
  const jobs = p => [at(p, 'three') >= 75 && 'shooting', at(p, 'perD') >= 76 && 'perimeter defense', (at(p, 'block') + at(p, 'intD')) / 2 >= 80 && 'rim protection', at(p, 'dreb') >= 70 && 'rebounding', at(p, 'handle') * 0.6 + at(p, 'pass') * 0.4 >= 85 && 'playmaking'].filter(Boolean);
  const pick = (d, n) => { const seen = new Set(); return POOL.filter(p => p.season < 2027 && p.season - 1 >= d && p.season - 1 < d + 10 && p.ovr <= 86).map(p => ({ p, j: jobs(p) })).filter(x => x.j.length >= 3).sort((a, b) => b.j.length - a.j.length || a.p.ovr - b.p.ovr).filter(x => !seen.has(x.p.base || x.p.id) && seen.add(x.p.base || x.p.id)).slice(0, n); };
  const cnt = d => POOL.filter(p => p.season < 2027 && p.season - 1 >= d && p.season - 1 < d + 10 && p.ovr <= 86 && jobs(p).length >= 3).length;
  const T = (d, n) => table(['Player', 'Season', 'Pos', 'Rating', 'Helps with'], pick(d, n).map(x => [plink(x.p), lbl(x.p.season), esc(C.posLabel(x.p)), '<b>' + x.p.ovr + '</b>', x.j.join(', ')]));
  return `
<p>Anyone can spot a 99. The points you can steal are further down, with players the other side lets go for $1 or $2 because the rating is ordinary. The house bids on the rating alone, and most people do too. Your lineup is scored on <a href="/guides/lineup-fit/">fit</a> as well.</p>
<p>So we searched the all-time draft pool, ${POOL.length.toLocaleString('en-US')} player seasons, for anyone rated 86 or lower who meets the top or near top mark in at least three of five jobs: shooting (threes at 75 or better), perimeter defense (76), rim protection (80), rebounding (70) and playmaking (85). Ratings are for that exact season. The same player a year later can be a different deal.</p>
<h2 class="pg-h2">BEFORE 1980</h2>
<p>Hard ground. The league was small, and there are only ${cnt(1950) + cnt(1960) + cnt(1970)} such seasons in three decades. Players who do three jobs are usually stars already. When one of these comes up, he is worth going a dollar or two past your number, since the next one may not be there.</p>
${T(1960, 2)}${T(1970, 4)}
<h2 class="pg-h2">THE 1980S AND 1990S</h2>
<p>This is the era of the specialist, so look for guards who shoot and defend, then buy your size separately. <a href="/players/rodmade01/">Dennis Rodman</a> is the exception that fixes defense and rebounding in one spot. He gives you no shooting, so have three shooters before you take him.</p>
${T(1980, 4)}${T(1990, 5)}
<h2 class="pg-h2">THE 2000S</h2>
<p>Big wings start to do everything. A small forward who rebounds and handles the ball lets you play smaller at guard without losing the rebounding mark.</p>
${T(2000, 5)}
<h2 class="pg-h2">THE 2010S AND 2020S</h2>
<p>The richest ground by a distance: ${cnt(2010)} seasons from the 2010s qualify, more than the ${cnt(1980) + cnt(1990) + cnt(2000)} from the three decades before put together. Players who meet all five marks exist here in the low and mid 80s. In a modern pool, do not panic when you miss a star. Part of that is the pool itself, which holds more players a season from 2003-04 on. Either way, someone who shoots, defends and rebounds is usually still coming.</p>
${T(2010, 6)}${T(2020, 6)}
<h2 class="pg-h2">HOW TO USE THE LIST</h2>
<ul><li>In an Auction Daily, he is your fourth or fifth player, bought after the big names have drained the house.</li>
<li>In Head to Head, ratings are hidden in a blind draft. Knowing that a quiet name is an 83 who does five jobs is a real edge.</li>
<li>In Season Mode, fit moves your five's ratings the same way, so he helps all year.</li></ul>
<p>Every name links to a page with all of his seasons and his peak attributes. The method behind the numbers is in <a href="/guides/how-the-ratings-work/">how the ratings work</a>.</p>`; }, ['/#/challenge/vs', 'TRY THEM IN A DRAFT']);

// ---------- 6 ----------
guide('head-to-head-and-ranked', 'Head to Head and Ranked Tips', 'How to draft for a series and not just a score: positions, the order of picks, hidden ratings and what the ranked pool looks like.', () => `
<p>In the Auction Daily you are building a number. In Head to Head the two fives play a series, up to best of seven, game by game. The draft can be the same auction, but the winner is decided on the court, and that changes what is worth paying for.</p>
<h2 class="pg-h2">PLAY PEOPLE WHERE THEY BELONG</h2>
<p>The game puts your five into point guard through center in whatever order costs the least. Most players cover two neighboring spots, so a shooting guard may also be fine at small forward. Beyond that, each step costs more than the one before.</p>
${table(['Spots away from his range', 'Cost', 'What it does'], [['0', 'None', 'Plays at his full rating'], ['1', '1.5', 'About one point off his rating'], ['2', '4', 'Two or three points off, and the attributes that matter at that spot drop by about six'], ['3', '7', 'Four points off, and close to ten off those attributes'], ['4', '10', 'Six points off, and fourteen off those attributes']])}
<p>A big playing too small loses perimeter defense, speed and ball handling. A small playing too big loses interior defense, rebounding, strength and post play. The Auction Daily never charges you for this directly. A series does, in every possession.</p>
<h2 class="pg-h2">THE STARTERS NEVER SIT</h2>
<p>By default there is no bench and all ten players go the full 48 minutes. Tired players shoot worse, so stamina counts for more here than anywhere else in the game. If you turn on the bench option, starters play about 34 minutes and the three reserves share the rest. Then your sixth pick really matters.</p>
<h2 class="pg-h2">THE WHEEL AND THE OPEN BOARD</h2>
<p>These use a snake order: one pick for the first player, then two for the second, then two, and so on. If you pick second, think in pairs. Take a guard and a big together and you have covered the two jobs that are hardest to fill late. You also get the very last pick, so leave the easiest spot for it. If you pick first, you wait for two picks after your first one, so take the player you cannot replace.</p>
<p>Bans, one or two each, come before the draft. Banning the best player is the obvious move. It is often better to ban the one who fits the hole you expect the other side to have.</p>
<h2 class="pg-h2">RANKED</h2>
<p>A ranked match is always the same: an auction with $20 each, ten hidden players, a 24 second clock, then a best of seven. Each match is played in one of six pools: 1947 to 1979, the 80s and 90s, the 2000s, the 2010s, the 2020s, or all of history. Both players get the same one.</p>
<ul><li><b>Ratings are hidden.</b> You bid on what you know. A look at the <a href="/seasons/">season pages</a> for the pools you find hardest is the best practice there is.</li>
<li><b>The players come from the pool's best 80 seasons.</b> There are few duds, so a $1 player is still useful.</li>
<li><b>The ten are balanced by position:</b> about four guards, four forwards and two bigs. Two bigs for two players means that if you let the first go, the other side can make you pay for the second, or take both and leave you with no rim protection.</li>
<li><b>You face each opponent once.</b> A second match only happens if nobody new is searching or you both ask for it, so nobody learns your habits.</li></ul>
<p>Everyone starts at 1200, the bottom of Silver. Beating someone at your own level is worth about 16 points, and each division is 100 points wide. If your connection drops you have 90 seconds to come back before it is a forfeit.</p>
<h2 class="pg-h2">THREE HABITS THAT WIN SERIES</h2>
<ol><li>Get one real ball handler and one real rim protector in your first three players. They are the two costliest holes in <a href="/guides/lineup-fit/">fit</a>, and one of each is enough.</li>
<li>Watch the other side's open spots. If it has two bigs already, it will not fight you for a third.</li>
<li>With the last dollar, take the defender. In a series, the fifth starter touches the ball least and guards someone every time down.</li></ol>`, ['/#/challenge/vs', 'PLAY HEAD TO HEAD']);

// ---------- 7 ----------
guide('tournament-tips', 'Tournament Tips: Four or Eight Teams, One Pool', 'A bracket auction is not a bigger Daily. How bidding goes around the table, why bigs run out, and when to spend.', () => `
<p>A tournament seats four or eight, on one device or each on their own phone, with CPU teams for any empty seats. Everyone drafts five, then a bracket decides it. Series are best of seven unless you change it. The draft can be the wheel, an open board or an auction, and the auction is where the most is won and lost.</p>
<h2 class="pg-h2">BIDDING GOES AROUND THE TABLE</h2>
<p>Each player opens at the starting price, held by one team. That job rotates. The bid then goes around: raise, or pass. A pass here is final. You are out for that player, even if the price stops one dollar later. The last team still in gets him.</p>
<p>That makes the early pass more costly than in the Auction Daily. If you want the player at all, stay in until the price passes your number. If you do not, get out right away and let the others thin each other out.</p>
<h2 class="pg-h2">COUNT THE BIGS</h2>
<p>The pool normally holds just enough players for every team to fill five spots, and it is built by position: about 40% guards, 40% forwards and 20% bigs. In numbers:</p>
${table(['Teams', 'Players', 'Guards', 'Forwards', 'Bigs'], [['4', '20', '8', '8', '4'], ['8', '40', '16', '16', '8']])}
<p>That is one big for each team. The moment somebody takes two, someone else has none, and a five without one gives up rim protection and rebounding for the whole bracket. If you are two bigs from the end of the supply and still need yours, pay for it. If you already have one, bidding the next up is free pressure on whoever does not.</p>
<h2 class="pg-h2">THE MIDDLE IS WHERE IT IS CHEAP</h2>
<p>In the opening rounds everyone has money and every star gets a fight. In the closing rounds, teams with cash and open spots are forced to spend it. In between, several teams are short on money and others are waiting. Good starters go for $1 or $2 there.</p>
<p>CPU teams value a player by his rating against the players still to come, and by the money they have for each open spot. So they pay more for a decent player when the rest of the pool is weak. If they are bidding high on someone ordinary, take it as a hint that not much is left.</p>
<h2 class="pg-h2">BUILD FOR MORE THAN ONE OPPONENT</h2>
<p>In Head to Head you can draft against one five. In a bracket you may meet three different ones. A balanced lineup travels better than a clever one, so avoid the worst marks in <a href="/guides/lineup-fit/">fit</a> before chasing the best: one real handler, two or three shooters, one rim protector.</p>
<h2 class="pg-h2">SETTINGS WORTH A LOOK</h2>
<ul><li><b>Seeding.</b> Random is the default. By team rating keeps the two strongest fives apart until late, which makes for a better final and a harder road for weak teams.</li>
<li><b>Same player twice.</b> With duplicates off, one season of a star removes his other seasons too. With them on, two teams can both have a version of the same player.</li>
<li><b>Seasons.</b> Switch seasons off to set the theme. One decade makes a fairer game for people who know that era. All of history rewards the person who has read the <a href="/guides/best-value-picks-by-era/">value picks</a>.</li>
<li><b>Bans.</b> One or two each before a wheel or board draft. With eight teams, two bans each removes 16 players, and the pool feels very different.</li></ul>
<p>If people are new, play one <a href="/daily/">Daily</a> each first. It teaches the money in five minutes, and nobody has to learn it in front of seven others.</p>`, ['/#/challenge/tournament', 'START A TOURNAMENT']);

// ---------- 8 ----------
guide('association-first-season', 'The Association: Your First Season as GM', 'Chemistry, injuries, the trade deadline and the salary cap in franchise mode, and what to do in each part of the year.', () => {
  const m = n => n == null ? 'None yet' : '$' + (n / 1e6).toFixed(1) + 'M', yrs = [1985, 2013, 2027];
  return `
<p>The Association is the long game: pick a franchise in any season from 1946-47 on, and run it for as many years as you like. There is a lot in it. This guide covers what makes the most difference in your first year.</p>
<h2 class="pg-h2">PICK THE RIGHT START</h2>
<p>A good first team has one star under 27 and room to improve. You will learn more from fixing something than from simming a champion. An older start is simpler too: in the 1980s there is no tax apron to think about, and the league is smaller. A start today uses the real standings, scores and injuries. You have five save slots, so try two.</p>
<h2 class="pg-h2">CHEMISTRY IS A REAL NUMBER</h2>
<p>Every team has chemistry from 0 to 100, starting around 60. It gives each player a small push, from about three points down to two and a half up. For a whole roster, that is the gap between a good team and a very good one. Three things move it:</p>
<ul><li><b>Winning lately.</b> Your last ten games.</li><li><b>Continuity.</b> How many of your top eight were on the team on opening night.</li><li><b>Mood.</b> How happy those eight are.</li></ul>
<p>Continuity is the one new GMs forget. A trade that swaps three rotation players at once can be fair on paper and still cost you for weeks. Make your big move early, or make it for someone clearly better.</p>
<h2 class="pg-h2">SET THE ROTATION ONCE, THEN CHECK IT MONTHLY</h2>
<p>Auto rotation is good, and it has a style setting. Best Fit is the safe choice. Young Players gives minutes to young players, which matters because players 25 and under grow partly from the minutes they played the season before. Under 10 minutes a game sets them back, and 24 or more helps. The eight man rotation is a tight one, made for the playoffs.</p>
<p>A hurt player loses a big share of his rating while he is hurt: about 14% if he plays through it and 24% if he is out. A 99 playing hurt is an 85. Often your healthy backup is simply better that week.</p>
<h2 class="pg-h2">THE DEADLINE</h2>
<p>Trades close at the deadline and reopen after the playoffs. The date follows the real one, which is early February in recent seasons and later in February before 2017-18. ADVANCE TO stops right before key dates, so you will not sim past it by accident.</p>
<p>Other teams want a small edge in value before they say yes, so an exactly even offer usually needs a little more. Second round picks are good for closing that gap. During the season you must carry 13 to 15 players. In the summer you can hold up to 20.</p>
<h2 class="pg-h2">THE CAP, IN ONE TABLE</h2>
<p>The game uses each season's own money rules. These are the lines for three starts:</p>
${table(['Line'].concat(yrs.map(lbl)), [['Salary cap', 'cap'], ['Luxury tax', 'tax'], ['Mid-level exception', 'mle'], ['First apron', 'apron'], ['Second apron', 'apron2']].map(([l, k]) => [l].concat(yrs.map(y => m(CAP[y][k])))))}
<p>Under the cap, you can sign anyone who fits. Over it, you sign with exceptions, or with minimum deals. You can go over the cap to keep your own players, and after three years with you a player can get the longest deal. So a good player on an expiring deal is worth more to his current team than to anyone else. Keep that in mind on both sides of a trade.</p>
<h2 class="pg-h2">A SIMPLE FIRST YEAR</h2>
<ol><li><b>October.</b> Look at your top eight. Find the worst starter by rating and the worst hole by position.</li>
<li><b>November and December.</b> Sim a week at a time (W) and watch who the coach plays. Do not trade yet.</li>
<li><b>January.</b> Decide what you are. In the top half of your conference, buy one starter. Near the bottom, sell a veteran for a pick and a young player.</li>
<li><b>The deadline.</b> One move, not four.</li>
<li><b>April on.</b> Switch to the eight man rotation.</li>
<li><b>Summer.</b> The draft first, then your own free agents, then everyone else's.</li></ol>
<p>All of the shortcuts and modes are in <a href="/how-to-play/">How to Play</a>. To see how good a roster really was before you take it over, open its <a href="/teams/">team page</a>.</p>`; }, ['/#/new', 'START A FRANCHISE']);

// ---------- write ----------
const DATE = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
G.forEach((g, i) => {
  const url = '/guides/' + g.slug + '/', next = G[(i + 1) % G.length], html = shell(url, g.title, g.desc, `<p class="pg-crumb"><a href="/guides/">Guides</a> / ${esc(g.title)}</p>
<h1>${esc(g.title).toUpperCase()}</h1>
<p class="pg-lead">${esc(g.desc)}</p>
<p class="pg-upd">By <a href="/about/" rel="author">Joshua Moy</a> | Last updated <time datetime="${g.date}">${DATE(g.date)}</time></p>
<div class="pg-prose">${g.body()}</div>
<div class="pg-cta"><a class="pg-btn gold big" href="${g.play[0]}">${g.play[1]}</a></div>
<p class="pg-pn"><a href="/guides/">All guides</a><a href="/guides/${next.slug}/">Next: ${esc(next.title)}</a></p>`, '/guides/', { crumbs: [['Guides', '/guides/'], [g.title, url]],
    ld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.desc, url: SITE + url, dateModified: g.date, author: { '@type': 'Person', name: 'Joshua Moy', url: SITE + '/about/' }, publisher: { '@id': SITE + '/#org' } }] });
  if (/undefined|NaN|\[object|[\u2013\u2014]/.test(html)) throw new Error('bad text in ' + g.slug);
  write(url.slice(1), html); console.log(g.slug + ': ' + words(html) + ' words');
});
write('guides/', shell('/guides/', 'Guides: Strategy, Ratings and Tips', 'Strategy guides for Starting Five, built from real finished boards and the game\'s own rules: bidding, fit, ratings, value picks, Head to Head and franchise mode.', `<h1>GUIDES</h1>
<p class="pg-lead">How to win more, and how the game works underneath. Every number comes from the game's own rules and boards people really played.</p>
<div class="pg-prose"><p>If you are new, read the <a href="/daily-guide/">Daily guide</a> for the rules first, then bidding strategy. If you already score in the 90s, start with how the house bids and lineup fit. Those two explain most of the last few percent.</p></div>
<h2 class="pg-h2">THE AUCTION DAILY</h2><div class="pg-gl">${G.slice(0, 3).map(card).join('')}</div>
<h2 class="pg-h2">PLAYERS AND RATINGS</h2><div class="pg-gl">${G.slice(3, 5).map(card).join('')}</div>
<h2 class="pg-h2">OTHER MODES</h2><div class="pg-gl">${G.slice(5).map(card).join('')}</div>
<h2 class="pg-h2">REFERENCE</h2><div class="pg-gl"><a href="/daily/archive/"><b>Daily Archive</b><span>Every past board, its best score and one way to bid for it.</span></a><a href="/how-to-play/"><b>How to Play</b><span>Each mode in a few steps, with keyboard shortcuts.</span></a><a href="/top/"><b>Top 100</b><span>The highest rated seasons in the game.</span></a></div>`, '/guides/', { crumbs: [['Guides', '/guides/']] }));
function card(g) { return `<a href="/guides/${g.slug}/"><b>${esc(g.title)}</b><span>${esc(g.desc)}</span></a>`; }
console.log('sitemap ' + writeSitemap() + ' urls');
