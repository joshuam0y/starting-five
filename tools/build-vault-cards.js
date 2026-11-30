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
rows.sort((a, b) => b[14] - a[14] || (a[0] < b[0] ? -1 : 1));

const fields = ['id', 'name', 'season', 'team', 'pos', 'tier', 'kind', 'num', 'off', 'def', 'reb', 'pm', 'c1', 'c2', 'ovr'];
fs.writeFileSync('data/vault-cards.js', '/* The Vault card catalog, built by tools/build-vault-cards.js from data/challenge-pool.js. Same rows as supabase/vault-cards.sql. */\n' +
  'window.VAULT_CARDS = ' + JSON.stringify({ fields, rows }) + ';\n');

const q = s => "'" + String(s).replace(/'/g, "''") + "'";
let sql = '-- The Vault card catalog, built by tools/build-vault-cards.js. Paste after supabase/vault.sql. Safe to run twice.\n';
for (let i = 0; i < rows.length; i += 400) {
  sql += 'insert into public.vault_catalog (id, name, season, team, pos, tier, kind, num, r_off, r_def, r_reb, r_pm, c1, c2, ovr) values\n' +
    rows.slice(i, i + 400).map(r => '(' + [q(r[0]), q(r[1]), r[2], q(r[3]), q(r[4]), r[5], q(r[6]), q(r[7]), r[8], r[9], r[10], r[11], q(r[12]), q(r[13]), r[14]].join(',') + ')').join(',\n') +
    '\non conflict (id) do update set name = excluded.name, season = excluded.season, team = excluded.team, pos = excluded.pos, tier = excluded.tier, kind = excluded.kind, num = excluded.num,' +
    ' r_off = excluded.r_off, r_def = excluded.r_def, r_reb = excluded.r_reb, r_pm = excluded.r_pm, c1 = excluded.c1, c2 = excluded.c2, ovr = excluded.ovr;\n';
}
fs.writeFileSync('supabase/vault-cards.sql', sql);
const byTier = R.TIERS.map((n, i) => n + ' ' + rows.filter(r => r[5] === i).length).join(', ');
const byKind = {}; rows.forEach(r => { byKind[r[6]] = (byKind[r[6]] || 0) + 1; });
console.log('cards', rows.length, '|', byTier);
console.log(byKind, Math.round(fs.statSync('data/vault-cards.js').size / 1024) + ' KB client,', Math.round(sql.length / 1024) + ' KB sql');
