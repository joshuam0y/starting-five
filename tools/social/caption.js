// Caption and hashtags from the files the site already ships. No network, no paid API.
// Daily players: data/days/<date>.json and data/reach/<date>.json.
// Season story: data/today-2027.js (scores, totals, injuries, NBA Cup) plus names from data/start-2027.js.
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT, dayNo, rotateMode, hash, clean, tagify, prettyDate } = require('./lib');

function loadJs(file, seed) {
  const w = seed || {};
  const src = fs.readFileSync(file, 'utf8');
  new Function('window', src)(w);
  return w;
}

function loadStart(root) {
  const w = loadJs(path.join(root, 'data/start-2027.js'), { START_LEAGUES: {} });
  return (w.START_LEAGUES && w.START_LEAGUES[2027]) || null;
}

function loadToday(root) {
  const w = loadJs(path.join(root, 'data/today-2027.js'), { TODAY_LEAGUES: {} });
  return (w.TODAY_LEAGUES && w.TODAY_LEAGUES[2027]) || null;
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

function oneDec(n) { return (Math.round(n * 10) / 10).toFixed(1); }

function standings(results, teams) {
  const by = {};
  (teams || []).forEach(t => {
    by[t.abbr] = { abbr: t.abbr, name: clean((t.city || '') + ' ' + (t.name || '')), conf: t.conf || '', w: 0, l: 0, diff: 0 };
  });
  (results || []).forEach(r => {
    const home = by[r[1]], away = by[r[2]];
    if (!home || !away) return;
    const hs = +r[3], as = +r[4];
    if (hs > as) { home.w++; away.l++; }
    else if (as > hs) { away.w++; home.l++; }
    home.diff += hs - as;
    away.diff += as - hs;
  });
  const list = Object.values(by).filter(t => t.w + t.l > 0);
  list.sort((a, b) => b.w - a.w || b.diff - a.diff || a.name.localeCompare(b.name));
  return list;
}

function leaders(totals, names) {
  const rows = Object.keys(totals || {}).map(id => {
    const t = totals[id];
    const gp = t[0] || 0;
    return {
      id, name: names[id] || '', gp,
      ppg: gp ? t[3] / gp : 0,
      rpg: gp ? ((t[10] || 0) + (t[11] || 0)) / gp : 0,
      apg: gp ? (t[12] || 0) / gp : 0
    };
  }).filter(x => x.name && x.gp >= 8);
  const top = (k) => rows.slice().sort((a, b) => b[k] - a[k] || b.gp - a.gp)[0] || null;
  return { pts: top('ppg'), reb: top('rpg'), ast: top('apg') };
}

function lastSlate(results, byAbbr) {
  if (!results || !results.length) return null;
  const date = results[results.length - 1][0];
  const games = results.filter(r => r[0] === date);
  const name = a => (byAbbr[a] && byAbbr[a].name) || a;
  const line = games.slice(-3).map(r => {
    const hs = +r[3], as = +r[4];
    const hw = hs > as;
    return (hw ? name(r[1]) : name(r[2])) + ' ' + Math.max(hs, as) + ', ' + (hw ? name(r[2]) : name(r[1])) + ' ' + Math.min(hs, as);
  }).join('. ');
  return { date, line };
}

function cupLine(cup, byAbbr) {
  if (!cup || !cup.length) return '';
  const last = cup[cup.length - 1];
  const round = last[5] || 'NBA Cup';
  const same = cup.filter(g => g[0] === last[0] && g[5] === last[5]);
  const name = a => (byAbbr[a] && byAbbr[a].name.split(' ').slice(-1)[0]) || a;
  const bits = same.map(g => {
    const hs = +g[3], as = +g[4], hw = hs > as;
    return (hw ? name(g[1]) : name(g[2])) + ' beat ' + (hw ? name(g[2]) : name(g[1])) + ' ' + Math.max(hs, as) + '-' + Math.min(hs, as);
  });
  return 'NBA Cup ' + round + ': ' + bits.join('. ') + '.';
}

function injuryLine(injuries, totals, names) {
  const rows = Object.keys(injuries || {}).map(id => {
    const inj = injuries[id];
    const note = clean(inj.note || inj.type || '');
    const out = /^(Out|Out for the season)/i.test(note) || /out for the season/i.test(String(inj.type || ''));
    const pts = (totals[id] && totals[id][0]) ? totals[id][3] / totals[id][0] : 0;
    return { id, name: names[id] || '', note, out, pts };
  }).filter(x => x.name && x.out);
  rows.sort((a, b) => b.pts - a.pts);
  const x = rows[0];
  if (!x) return '';
  const status = x.note.match(/^(?:Out for the season|Out|Day-To-Day|Questionable|Doubtful|Probable)\s*(?:\(([^)]*)\))?\s*/i);
  const part = (status && status[1]) || '';
  let bit = x.note.replace(/^(?:Out for the season|Out|Day-To-Day|Questionable|Doubtful|Probable)\s*(?:\([^)]*\))?\s*/i, '');
  const last = x.name.split(' ').slice(-1)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const plain = bit.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (last && plain.toLowerCase().indexOf(last.toLowerCase()) === 0) bit = bit.slice(last.length).replace(/^[\s,.:]+/, '');
  const again = (bit.match(/^\(([^)]+)\)/) || [])[1] || '';
  if (part && again && again.toLowerCase() === part.toLowerCase()) bit = bit.replace(/^\([^)]+\)\s*/, '');
  bit = bit.split('. ')[0].replace(/\.+$/, '');
  const lead = x.name + (part ? ' (' + part + ')' : '');
  const line = bit ? lead + ' ' + bit.charAt(0).toLowerCase() + bit.slice(1) : lead + ' is out';
  return line.replace(/\s+/g, ' ').slice(0, 180);
}

function themeFromPlayers(players, byAbbr) {
  if (!players || !players.length) return { title: "Today's auction", tag: '', kind: '', fallback: true };
  const teams = {};
  players.forEach(p => { teams[p.team] = (teams[p.team] || 0) + 1; });
  const top = Object.keys(teams).sort((a, b) => teams[b] - teams[a])[0];
  const same = teams[top] === players.length;
  const star = players.slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
  const tm = byAbbr && byAbbr[top];
  const label = tm ? clean((tm.city || '') + ' ' + (tm.name || '')) : top;
  return {
    title: same && label ? label : "Today's auction",
    tag: star ? star.name + ' leads the ratings at ' + star.ovr : '',
    kind: same ? 'CURRENT TEAM' : '',
    fallback: true
  };
}

function gather(root, date) {
  const start = loadStart(root);
  const today = loadToday(root);
  const names = {};
  ((start && start.players) || []).forEach(p => { if (p.id && p.name) names[p.id] = p.name; });
  const byAbbr = {};
  ((start && start.teams) || []).forEach(t => { byAbbr[t.abbr] = t; });
  const dayFile = readJson(path.join(root, 'data/days', date + '.json'));
  const reach = readJson(path.join(root, 'data/reach', date + '.json'));
  const players = ((dayFile && dayFile.players) || []).map(p => ({
    id: p.id, name: p.name, team: p.team, pos: p.pos, ovr: p.ovr
  })).sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  const table = standings(today && today.results, start && start.teams);
  const conf = (c) => table.filter(t => t.conf === c)[0] || null;
  const slate = lastSlate(today && today.results, byAbbr);
  return {
    date,
    dayNo: dayNo(date),
    modes: ['daily', rotateMode(date)],
    snapshotDate: (today && today.date) || '',
    players,
    theme: themeFromPlayers(players, byAbbr),
    best: reach && reach.best != null ? reach.best : null,
    bestRecord: table[0] || null,
    east: conf('East'),
    west: conf('West'),
    leaders: leaders(today && today.totals, names),
    slate,
    cup: cupLine(today && today.cup, byAbbr),
    injury: injuryLine(today && today.injuries, (today && today.totals) || {}, names)
  };
}

function sentences(list) {
  return list.map(clean).filter(Boolean).join(' ');
}

function buildCaption(facts) {
  const theme = facts.theme && facts.theme.title ? facts.theme.title : "Today's auction";
  const names = (facts.players || []).slice(0, 4).map(p => p.name);
  const star = (facts.players || [])[0];
  const rec = facts.bestRecord;
  const pts = facts.leaders && facts.leaders.pts;
  const board = names.length ? names.join(', ') : '';
  const templates = [
    () => [
      'Daily #' + facts.dayNo + ' is ' + theme + '.',
      board ? 'The pool includes ' + board + '.' : '',
      star ? star.name + ' is the top rating on the board at ' + star.ovr + '.' : '',
      facts.best != null ? 'A perfect five scores ' + facts.best + '.' : '',
      '$20 budget, five spots, one try. Beat the house at playstartingfive.com.'
    ],
    () => [
      prettyDate(facts.date) + ' Daily: ' + theme + '.',
      rec ? rec.name + ' have the best record so far, ' + rec.w + '-' + rec.l + '.' : '',
      pts ? pts.name + ' leads the league at ' + oneDec(pts.ppg) + ' points a game.' : '',
      facts.cup || '',
      'Build your five. playstartingfive.com'
    ],
    () => [
      'Can you beat the house on ' + theme + '?',
      board ? 'Names in the pool: ' + board + '.' : '',
      facts.injury ? 'Injury watch: ' + facts.injury + '.' : '',
      facts.slate && facts.slate.line ? 'Latest finals: ' + facts.slate.line + '.' : '',
      'Free daily auction. playstartingfive.com'
    ]
  ];
  const pick = templates[hash(facts.date) % templates.length];
  return sentences(pick());
}

function buildHook(facts) {
  const star = (facts.players || [])[0];
  const last = star ? star.name.split(' ').slice(-1)[0].toUpperCase() : '';
  const hooks = [
    'ONE TRY. BEAT THE HOUSE.',
    last ? last + ' IS IN THE POOL.' : 'BID OR PASS.',
    '$20. FIVE SPOTS.',
    'DAILY #' + facts.dayNo + '. GO.'
  ];
  let hook = hooks[(hash(facts.date) + 1) % hooks.length];
  if (hook.length > 28) hook = 'BID OR PASS.';
  return hook;
}

function modeHook(mode) {
  if (mode === 'vault') return 'COLLECT. BUILD. PLAY.';
  if (mode === 'h2h') return 'YOU VS ME. ONE PHONE.';
  return 'ONE TRY. BEAT THE HOUSE.';
}

function modeLabel(mode) {
  if (mode === 'vault') return 'The Vault';
  if (mode === 'h2h') return 'Head to Head';
  return 'Daily';
}

function buildTags(facts) {
  const tags = ['StartingFive', 'NBA', 'Basketball', 'DailyPuzzle', 'NBADraft'];
  (facts.modes || []).forEach(m => {
    if (m === 'vault') tags.push('TheVault');
    if (m === 'h2h') tags.push('HeadToHead');
  });
  (facts.players || []).slice(0, 2).forEach(p => { const t = tagify(p.name); if (t) tags.push(t); });
  if (facts.bestRecord) {
    const nick = facts.bestRecord.name.split(' ').slice(-1)[0];
    const t = tagify(nick);
    if (t) tags.push(t);
  }
  const out = [];
  tags.forEach(t => { if (t && out.indexOf(t) < 0 && out.length < 12) out.push(t); });
  return out.map(t => '#' + t);
}

function clipName(mode, date) { return mode + '-' + date + '.mp4'; }

function burnedLine(facts, mode) {
  if (mode === 'vault') return 'THE VAULT';
  if (mode === 'h2h') return 'HEAD TO HEAD';
  const title = (facts.theme && facts.theme.title) || 'DAILY';
  const line = 'DAILY #' + facts.dayNo + '  |  ' + title.toUpperCase();
  return line.length > 42 ? 'DAILY #' + facts.dayNo : line;
}

function compose(facts, clips) {
  const modes = facts.modes.slice();
  const files = (clips || []).filter(c => c && c.file);
  return {
    date: facts.date,
    modes: modes.map(modeLabel),
    modeKeys: modes,
    clips: files.map(c => c.file),
    caption: buildCaption(facts),
    hashtags: buildTags(facts),
    hook: buildHook(facts),
    hooks: modes.reduce((m, mode) => { m[mode] = mode === 'daily' ? buildHook(facts) : modeHook(mode); return m; }, {}),
    burned: modes.reduce((m, mode) => { m[mode] = burnedLine(facts, mode); return m; }, {}),
    theme: facts.theme,
    dayNo: facts.dayNo,
    best: facts.best,
    players: (facts.players || []).slice(0, 10).map(p => ({ name: p.name, team: p.team, ovr: p.ovr })),
    notes: facts.notes || []
  };
}

function applyRecording(facts, recorded) {
  const notes = (facts.notes || []).slice();
  (recorded || []).forEach(r => {
    if (r.theme && r.theme.title && !r.theme.fallback) facts.theme = r.theme;
    if (r.note) notes.push(r.note);
    if (r.base) notes.push(modeLabel(r.mode) + ' recorded from ' + r.base + '.');
    if (r.sawResult) notes.push(modeLabel(r.mode) + ' clip includes the result' + (r.score ? ' (' + r.score + ')' : '') + '.');
    else if (r.file) notes.push(modeLabel(r.mode) + ' clip is live play. The full result did not land inside the take.');
  });
  facts.notes = notes;
  return facts;
}

function toMarkdown(post) {
  const lines = [
    '# Starting Five social | ' + post.date,
    '',
    'Modes: ' + post.modes.join(', '),
    '',
    '## Hook',
    post.hook,
    '',
    '## Caption',
    post.caption,
    '',
    '## Hashtags',
    post.hashtags.join(' '),
    '',
    '## Clips'
  ];
  if (post.clips.length) post.clips.forEach(f => lines.push('- ' + f));
  else lines.push('- None. See notes.');
  if (post.theme && post.theme.title) {
    lines.push('', '## Daily', post.theme.kind ? post.theme.kind + ': ' + post.theme.title : post.theme.title);
    if (post.theme.tag) lines.push(post.theme.tag);
  }
  if (post.notes && post.notes.length) {
    lines.push('', '## Notes');
    post.notes.forEach(n => lines.push('- ' + n));
  }
  lines.push('');
  return lines.join('\n');
}

function writePost(dir, post) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'post.json'), JSON.stringify(post, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'post.md'), toMarkdown(post));
}

module.exports = { gather, compose, applyRecording, writePost, toMarkdown, clipName, modeLabel, buildHook, modeHook };

if (require.main === module) {
  const date = (process.argv.slice(2).find(a => /^\d{4}-\d{2}-\d{2}$/.test(a))) || require('./lib').pacificToday();
  const facts = gather(ROOT, date);
  const post = compose(facts, facts.modes.map(mode => ({ file: clipName(mode, date) })));
  const dir = path.join(__dirname, 'out', date);
  writePost(dir, post);
  process.stdout.write(post.caption + '\n' + post.hashtags.join(' ') + '\nHOOK ' + post.hook + '\nMODES ' + post.modes.join(', ') + '\n');
}
