// Tests tools/apply-ratings.js in small throwaway repos: sw.js conflict, finished days and today kept, a real conflict refused.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const TOOL = path.join(__dirname, 'apply-ratings.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const NAMES = v => Array.from({ length: 10 }, (_, i) => "P'" + v + i);
function setup(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apply-ratings-'));
  const git = (...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); if (r.status) throw new Error(a.join(' ') + r.stderr + r.stdout); return r.stdout.trim(); };
  const w = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  const rd = f => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : null;
  const board = (d, v) => { w('data/days/' + d + '.json', JSON.stringify({ ids: [v], players: [] })); w('data/reach/' + d + '.json', JSON.stringify({ names: NAMES(v), best: v === 'old' ? 80 : 90, s: [1] })); };
  git('init', '-q', '-b', 'main'); git('config', 'user.name', 't'); git('config', 'user.email', 't@example.com');
  w('sw.js', "var CACHE = '2k13-v100';\n"); w('data/start-2027.js', 'old\n'); w('ratings.txt', 'old\n'); w('supabase/daily_key.sql', 'old\n');
  ['2026-12-23', '2026-12-26', '2026-12-27'].forEach(d => board(d, 'old'));
  git('add', '-A'); git('commit', '-qm', 'base');
  git('checkout', '-qb', 'ratings/2026-12-23');
  w('sw.js', "var CACHE = '2k13-v101';\n"); w('data/start-2027.js', 'new\n'); w('ratings.txt', 'new\n'); w('supabase/daily_key.sql', 'new\n');
  ['2026-12-23', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].forEach(d => board(d, 'new'));   // 12-25 is not on main at all
  git('add', '-A'); git('commit', '-qm', 'ratings');
  git('checkout', '-q', 'main'); w('sw.js', "var CACHE = '2k13-v107';\n"); if (extra) extra(w);
  git('add', '-A'); git('commit', '-qm', 'main moves on');
  const run = () => spawnSync('node', [TOOL, 'ratings/2026-12-23', '2026-12-26'], { cwd: dir, encoding: 'utf8' });
  return { dir, git, rd, run };
}
{
  const t = setup(), r = t.run();
  ok(r.status === 0, 'a sw.js conflict does not block it' + (r.status ? ': ' + r.stderr + r.stdout : ''));
  ok(/2k13-v108'/.test(t.rd('sw.js')), 'the cache number is one above main');
  ok(t.rd('data/start-2027.js') === 'new\n', 'the new ratings are in');
  ok(t.git('diff', '--name-only', 'HEAD^1', 'HEAD', '--', 'data/days/2026-12-23.json', 'data/reach/2026-12-23.json') === '', 'a finished day is untouched');
  ok(t.git('diff', '--name-only', 'HEAD^1', 'HEAD', '--', 'data/days/2026-12-26.json', 'data/reach/2026-12-26.json') === '', "today's board is untouched");
  ok(t.rd('data/days/2026-12-25.json') === null && t.rd('data/reach/2026-12-25.json') === null, 'a finished day main never had is not added');
  ok(/new/.test(t.rd('data/days/2026-12-27.json')) && /new/.test(t.rd('data/reach/2026-12-28.json') || ''), 'tomorrow and later are taken');
  const sql = t.rd('supabase/daily_key.sql');
  ok(/2026-12-27/.test(sql) && /2026-12-28/.test(sql) && !/2026-12-2[356]/.test(sql) && /P''new0/.test(sql), 'the SQL key holds only the days taken');
  ok(t.git('status', '--porcelain') === '' && t.git('rev-list', '--parents', '-1', 'HEAD').split(' ').length === 3, 'one clean merge commit');
}
{
  const t = setup(w => w('data/start-2027.js', 'edited on main\n')), head = t.git('rev-parse', 'HEAD'), r = t.run();
  ok(r.status !== 0 && /start-2027/.test(r.stderr + r.stdout), 'a conflict in the ratings themselves fails and names the file');
  ok(t.git('rev-parse', 'HEAD') === head && t.git('status', '--porcelain') === '', 'and leaves main as it was');
}
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
