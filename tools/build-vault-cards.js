// Builds The Vault's card catalog from the Draft Challenge pool (every player-season with ratings):
//   data/vault-cards.js      the client copy (names, teams, colors, numbers, raw stats)
//   supabase/vault-cards.sql the server seed (paste after supabase/vault.sql; safe to run twice)
// node tools/build-vault-cards.js
// Raw stats (0 to 99) blend the season's overall with the attribute groups used by the Draft Challenge grades:
//   OFF shooting and finishing, DEF perimeter, interior, steals, blocks and defensive IQ,
//   REB offensive and defensive boards plus strength, PM passing, handle and offensive IQ.
const fs = require('fs');
global.window = global;
require('../data/challenge-pool.js');
require('../data/player-index.js');
require('../data/numbers.js');
const R = require('../js/vault-rules.js');
const POOL = window.CHALLENGE_POOL, IDX = window.PLAYER_INDEX, NUM = window.NUMBERS;

const avg = a => a.reduce((s, x) => s + (x || 0), 0) / a.length;
const clamp = v => Math.max(30, Math.min(99, Math.round(v)));
const blend = (comp, ovr) => clamp(0.65 * comp + 0.35 * ovr);

function raws(p) {
  const a = p.attrs;
  const shoot = avg([a.three, a.three, a.mid, a.ft]), fin = avg([a.layup, a.dunk, a.close, a.post]);
  const off = Math.max(shoot, fin) * 0.6 + avg([shoot, fin, a.oiq]) * 0.4;
  const def = avg([a.perD, a.intD, a.steal, a.block, a.diq]);
  const reb = (a.oreb + 2 * a.dreb) / 3 * 0.85 + a.strength * 0.15;
  const pm = avg([a.pass, a.pass, a.handle, a.oiq]);
  return [blend(off, p.ovr), blend(def, p.ovr), blend(reb, p.ovr), blend(pm, p.ovr)];
}
function number(id, season, team) {
  const rows = NUM[id] || [];
  const upTo = rows.filter(r => r[0] <= season);
  const hit = upTo.filter(r => r[1] === team).pop() || upTo.pop() || rows[0];
  return hit ? String(hit[2]) : '';
}
// the card type: ROOKIE (his first two seasons), ICON (an all-time great at his best), THROWBACK (before 1980),
// LEGEND (a retired star), SUPERSTAR (everyone else from a star season); the rest by era
function kind(p) {
  const e = IDX[p.id], seasons = e ? e[1].map(r => r[0]) : [p.season];
  const first = Math.min.apply(null, seasons), last = Math.max.apply(null, seasons);
  const peak = e ? Math.max.apply(null, e[1].map(r => r[2])) : p.ovr;
  if (p.season - first <= 1 || p.age <= 21) return 'ROOKIE';
  if (peak >= 97 && p.ovr >= 95) return 'ICON';
  if (p.season < 1980) return 'THROWBACK';
  if (last <= 2020 && peak >= 90) return 'LEGEND';
  if (p.ovr >= 86 || p.season >= 2010) return 'SUPERSTAR';
  return 'THROWBACK';
}

const rows = [];
POOL.players.forEach(p => {
  if (!p.attrs) return;
  const teams = POOL.teams[p.season] || [], t = teams.find(x => x.abbr === p.team) || {};
  const col = t.colors || ['#333333', '#bbbbbb'];
  const [off, def, reb, pm] = raws(p);
  rows.push([p.id + '@' + p.season, p.name, p.season, p.team, String(p.pos || 'SF'), R.tierOfOvr(p.ovr), kind(p), number(p.id, p.season, p.team), off, def, reb, pm, col[0], col[1] || '#bbbbbb', p.ovr]);
});
// every player on a 2026-27 roster gets a CURRENT card (a ROOKIE card in his first two seasons): the low tiers are mostly these
require('../data/start-2027.js');
require('../data/today-2027.js');
{
  const L = window.START_LEAGUES[2027], mv = ((window.TODAY_LEAGUES || {})[2027] || {}).moves || {}, have = {};
  rows.forEach(r => { have[r[0]] = true; });
  L.players.forEach(p => {
    if (!p.attrs || !p.team) return;
    const team = mv[p.id] || p.team, t = L.teams.find(x => x.abbr === team) || {}, col = t.colors || ['#333333', '#bbbbbb'], id = p.id + '@2027';
    if (have[id]) return;
    const [off, def, reb, pm] = raws(p), k = kind(Object.assign({}, p, { season: 2027 }));
    rows.push([id, p.name, 2027, team, String(p.pos || 'SF'), R.tierOfOvr(p.ovr), k === 'ROOKIE' ? 'ROOKIE' : 'CURRENT', number(p.id, 2027, team), off, def, reb, pm, col[0], col[1] || '#bbbbbb', p.ovr]);
  });
}
rows.sort((a, b) => b[14] - a[14] || (a[0] < b[0] ? -1 : 1));

// Starter cards: five per team from the newest roster (data/start-2027.js), the same for everyone who picks that team.
// Picked by rating so every tier holds players of about the same level (the same bands the whole catalog uses):
// 1 Gold (the team's best player, its face: a Tatum, a Maxey), 2 Silver (role players rated 76 to 79) and 2 Bronze (rated 66 to 75). Other stars
// stay out of the starter pack and come later. A higher tier card of the same player can drop later too. If a team has nobody
// in a band, the nearest player below it stands in, then anyone left. vault_init adds 3 random Bronze current players as bench.
// Rosters follow the moves since opening night in data/today-2027.js. Ids end in '@2027s' so they never clash with the
// normal card; they never drop from packs or boards.
const NOW = window.START_LEAGUES[2027], starters = {}, MOVES = ((window.TODAY_LEAGUES || {})[2027] || {}).moves || {};
NOW.players.forEach(p => { if (MOVES[p.id]) p.team = MOVES[p.id]; });
NOW.teams.forEach(t => {
  const ros = NOW.players.filter(p => p.team === t.abbr && p.attrs).sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
  if (ros.length < 5) return;
  const left = ros.slice(1);   // the team's best player is its Gold below
  // n players rated at most hi, best first, preferring those rated at least lo; then the nearest below lo; then anyone left
  const pick = (n, lo, hi) => {
    const out = [];
    const grab = ok => left.filter(ok).forEach(p => { if (out.length < n) { out.push(p); left.splice(left.indexOf(p), 1); } });
    grab(p => p.ovr >= lo && p.ovr <= hi); grab(p => p.ovr < lo); grab(() => true);
    return out;
  };
  const gold = [ros[0]], silver = pick(2, 76, 79), bronze = pick(2, 66, 75);
  const col = t.colors || ['#333333', '#bbbbbb'];
  starters[t.abbr] = [];
  // each starter is a real catalog card: the player's own 2026-27 card when it has the same tier, else a version of him at the starter's tier (it drops from packs too)
  gold.map(p => [p, 2]).concat(silver.map(p => [p, 1]), bronze.map(p => [p, 0])).forEach(([p, tier]) => {
    const regId = p.id + '@2027', reg = rows.find(r => r[0] === regId);
    if (reg && reg[5] === tier) { starters[t.abbr].push(regId); return; }
    const [off, def, reb, pm] = raws(p), id = p.id + '@2027t' + tier;
    if (!rows.find(r => r[0] === id)) rows.push([id, p.name, 2027, t.abbr, String(p.pos || 'SF'), tier, 'CURRENT', number(p.id, 2027, t.abbr), off, def, reb, pm, col[0], col[1] || '#bbbbbb', p.ovr]);
    starters[t.abbr].push(id);
  });
});


// ---------- collections ----------
// Sets of catalog cards: own every card in a set (nothing is used up) and claim it once for coins sized to how hard it is,
// an exclusive COLLECTOR card (the set's best player, one tier up, +3 on every raw stat), a free pack one tier up and a badge.
require('../data/history.js');
require('../data/awards-recent.js');
require('../data/draft-results.js');
require('../data/drafts.js');
const regular = rows.filter(r => !r[15]), byId = {};
regular.forEach(r => { byId[r[0]] = r; });
const base = r => r[0].split('@')[0];
const bestPer = list => { const m = {}; list.forEach(r => { const b = base(r); if (!m[b] || r[14] > m[b][14]) m[b] = r; }); return Object.values(m).sort((a, b) => b[14] - a[14] || (a[0] < b[0] ? -1 : 1)); };
const seasonLabel = y => (y - 1) + '-' + String(y).slice(2);
const sets = [];
function addSet(id, name, kind, cards) {
  if (kind !== 'current') return;   // random packs can never finish a set of named historic cards (odds audit 2026-12-02), so only rosters you can chase with the weekly team pack remain
  cards = cards.slice().sort((a, b) => b[14] - a[14] || (a[0] < b[0] ? -1 : 1));
  if (kind === 'team' && cards.length > 8) cards = cards.slice(0, 8);   // team seasons stay 4 to 8 cards
  if (kind === 'current' && cards.length > 13) cards = cards.slice(0, 13);   // a current roster: up to 13
  if (cards.length < 3) return;
  const top = Math.max.apply(null, cards.map(r => r[5])), star = cards[0];
  let coins = Math.max(300, Math.round(cards.reduce((t, r) => t + R.SELL[r[5]] * 3, 0) / 50) * 50);
  // a current roster pays 1.5x what about three weekly team packs cost at its median tier (price = CARD_PRICE x 7)
  if (kind === 'current') { const mt = cards.map(r => r[5]).sort((x, y) => x - y)[cards.length >> 1]; coins = Math.min(6000, Math.max(500, Math.round(1.5 * 3 * 7 * R.CARD_PRICE[mt] / 50) * 50)); }
  // a current roster pays a Collector card at its star's tier (Sapphire at most) and a pack at the median tier
  const med = cards.map(r => r[5]).sort((a, b) => a - b)[cards.length >> 1], ct = kind === 'current' ? Math.min(4, star[5]) : Math.min(9, star[5] + 1), pk = kind === 'current' ? med : Math.min(R.PACKS.length - 1, top + 1);
  const rid = base(star) + '@' + star[2] + 'c-' + id;
  rows.push([rid, star[1], star[2], star[3], star[4], ct, 'COLLECTOR', star[7], Math.min(99, star[8] + 3), Math.min(99, star[9] + 3), Math.min(99, star[10] + 3), Math.min(99, star[11] + 3), star[12], star[13], star[14], null, id]);
  sets.push({ id, name, kind, cards: cards.map(r => r[0]), coins, reward: rid, pack: pk });
}
// team-seasons with four or more cards, and every champion with three or more
const champs = {}; (window.HISTORY_PRIOR.champions || []).forEach(c => { champs[c.year] = c.abbr; });
const ts = {}; regular.forEach(r => { const k = r[3] + '|' + r[2]; (ts[k] = ts[k] || []).push(r); });
Object.keys(ts).sort().forEach(k => {
  const [team, y] = k.split('|'), list = ts[k], t = (POOL.teams[y] || []).find(x => x.abbr === team) || {};
  if (+y === 2027) return;   // this season is the CURRENT roster set below
  if (list.length >= 4 || (list.length >= 3 && champs[y] === team)) addSet('ts-' + team + '-' + y, seasonLabel(+y) + ' ' + (t.name || team).toUpperCase(), 'team', list);
});
// franchises: the eight best players to wear each current team's name (his best card there)
NOW.teams.forEach(t => addSet('fr-' + t.abbr, (t.city + ' ' + t.name).toUpperCase() + ' GREATS', 'franchise', bestPer(regular.filter(r => r[3] === t.abbr)).slice(0, 8)));
// current rosters: each team's best eight cards from the 2026-27 season (the cards that drop most)
NOW.teams.forEach(t => addSet('cur-' + t.abbr, 'CURRENT ' + (t.city + ' ' + t.name).toUpperCase(), 'current', bestPer(regular.filter(r => r[3] === t.abbr && r[2] === 2027))));
// tiers: every card of a tier
R.TIERS.forEach((n, i) => addSet('tier-' + i, 'BEST OF ' + n, 'tier', bestPer(regular.filter(r => r[5] === i)).slice(0, 12)));   // the 12 best of each tier, not all of them
// themes: the best eight at each position by decade, MVP seasons by era, draft classes, the icons
for (let d = 1950; d <= 2020; d += 10) {
  [['G', 'GUARDS'], ['F', 'FORWARDS'], ['C', 'CENTERS']].forEach(([g, nm]) =>
    addSet('th-' + d + '-' + g, String(d).slice(2) + 'S ' + nm, 'theme', bestPer(regular.filter(r => r[2] > d && r[2] <= d + 10 && R.posGroup(r[4]) === g)).slice(0, 8)));
}
const mvp = {};
Object.entries(window.HISTORY_PRIOR.mvp || {}).forEach(([y, m]) => { mvp[y] = { name: m.name }; });
Object.entries({ 2013: 'jamesle01', 2014: 'duranke01', 2015: 'curryst01', 2016: 'curryst01' }).forEach(([y, id]) => { mvp[y] = { id }; });
Object.entries(window.AWARDS_RECENT || {}).forEach(([id, a]) => a.forEach(x => { if (x.award === 'MVP') mvp[x.year] = { id }; }));
const mvpCard = y => regular.find(r => r[2] === +y && (mvp[y].id ? base(r) === mvp[y].id : r[1] === mvp[y].name));
[[1956, 1979, 'CLASSIC'], [1980, 1999, '80S AND 90S'], [2000, 2013, '2000S'], [2014, 2027, 'MODERN']].forEach(([a, b, nm]) =>
  addSet('th-mvp-' + a, nm + ' MVP SEASONS', 'theme', Object.keys(mvp).filter(y => +y >= a && +y <= b).map(mvpCard).filter(Boolean)));
const classes = {};
Object.entries(window.DRAFT_RESULTS || {}).forEach(([y, list]) => { classes[y] = list.map(x => x[1]); });
Object.entries(window.DRAFTS || {}).forEach(([y, list]) => { classes[+y - 1] = classes[+y - 1] || list.map(x => x.id); });
Object.keys(classes).sort().forEach(y => {
  const ids = {}; classes[y].forEach(id => { ids[id] = true; });
  const list = bestPer(regular.filter(r => ids[base(r)])).slice(0, 10);
  if (list.length >= 5) addSet('th-draft-' + y, y + ' DRAFT CLASS', 'theme', list);
});
addSet('th-icons', 'THE ICONS', 'theme', bestPer(regular.filter(r => r[6] === 'ICON')));

// NBA headshot ids by player (client only, for the pictures)
const nba = {};
POOL.players.forEach(p => { if (p.nbaId) nba[p.id] = p.nbaId; });
window.START_LEAGUES[2027].players.forEach(p => { if (p.nbaId) nba[p.id] = p.nbaId; });
const fields = ['id', 'name', 'season', 'team', 'pos', 'tier', 'kind', 'num', 'off', 'def', 'reb', 'pm', 'c1', 'c2', 'ovr', 'starter', 'reward_of'];
fs.writeFileSync('data/vault-cards.js', '/* The Vault card catalog, built by tools/build-vault-cards.js from data/challenge-pool.js. Same rows as supabase/vault-cards.sql. */\n' +
  'window.VAULT_CARDS = ' + JSON.stringify({ fields, rows, starters, sets, nba, teams: NOW.teams.map(t => ({ abbr: t.abbr, city: t.city, name: t.name, colors: t.colors, logo: t.logo })) }) + ';\n');

const q = s => "'" + String(s).replace(/'/g, "''") + "'";
let sql = '-- The Vault card catalog, built by tools/build-vault-cards.js. Paste after supabase/vault.sql. Safe to run twice.\n';
for (let i = 0; i < rows.length; i += 400) {
  sql += 'insert into public.vault_catalog (id, name, season, team, pos, tier, kind, num, r_off, r_def, r_reb, r_pm, c1, c2, ovr, starter, reward_of) values\n' +
    rows.slice(i, i + 400).map(r => '(' + [q(r[0]), q(r[1]), r[2], q(r[3]), q(r[4]), r[5], q(r[6]), q(r[7]), r[8], r[9], r[10], r[11], q(r[12]), q(r[13]), r[14], r[15] ? q(r[15]) : 'null', r[16] ? q(r[16]) : 'null'].join(',') + ')').join(',\n') +
    '\non conflict (id) do update set name = excluded.name, season = excluded.season, team = excluded.team, pos = excluded.pos, tier = excluded.tier, kind = excluded.kind, num = excluded.num,' +
    ' r_off = excluded.r_off, r_def = excluded.r_def, r_reb = excluded.r_reb, r_pm = excluded.r_pm, c1 = excluded.c1, c2 = excluded.c2, ovr = excluded.ovr, starter = excluded.starter, reward_of = excluded.reward_of;\n';
}
for (let i = 0; i < sets.length; i += 50) {
  sql += 'insert into public.vault_sets (id, name, kind, cards, coins, reward, pack) values\n' +
    sets.slice(i, i + 50).map(x => '(' + [q(x.id), q(x.name), q(x.kind), 'array[' + x.cards.map(q).join(',') + ']', x.coins, q(x.reward), x.pack].join(',') + ')').join(',\n') +
    '\non conflict (id) do update set name = excluded.name, kind = excluded.kind, cards = excluded.cards, coins = excluded.coins, reward = excluded.reward, pack = excluded.pack;\n';
}
sql += 'update public.vault_catalog set starter = \'OLD\' where starter is not null and starter <> \'OLD\';   -- starters from an older build stay for whoever owns them, but are no longer given out\n';
sql += 'delete from public.vault_start;\ninsert into public.vault_start (team, card_id) values\n' + Object.keys(starters).reduce((a, t) => a.concat(starters[t].map(id => '(' + q(t) + ',' + q(id) + ')')), []).join(',\n') + ';\n';
sql += 'delete from public.vault_sets where id not in (' + sets.map(x => q(x.id)).join(',') + ');\n';
fs.writeFileSync('supabase/vault-cards.sql', sql);
const byTier = R.TIERS.map((n, i) => n + ' ' + rows.filter(r => r[5] === i).length).join(', ');
const byKind = {}; rows.forEach(r => { byKind[r[6]] = (byKind[r[6]] || 0) + 1; });
console.log('cards', rows.length, '|', byTier);
const sk = {}; sets.forEach(x => { sk[x.kind] = (sk[x.kind] || 0) + 1; });
console.log('sets', sets.length, sk);
console.log('BOS', starters.BOS.join(' '), '| LAL', starters.LAL.join(' '));
console.log(byKind, Math.round(fs.statSync('data/vault-cards.js').size / 1024) + ' KB client,', Math.round(sql.length / 1024) + ' KB sql');
