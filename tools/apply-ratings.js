// Merges a ratings branch into the checked-out main as one commit (nothing is pushed). Used by .github/workflows/ratings-apply.yml.
//   node tools/apply-ratings.js origin/ratings/2026-12-23 2026-12-26      (the second date is today, Pacific time)
// Boards (data/days, data/reach) are only taken for days AFTER today: a finished day and today's game never change.
// sw.js keeps main's copy with the cache number one higher, so it can never block the merge. Any other conflict stops with exit code 1 and main as it was.
const fs = require('fs'), { spawnSync } = require('child_process');
const ref = process.argv[2], today = process.argv[3];
if (!ref || !/^\d{4}-\d\d-\d\d$/.test(today || '')) { console.log('usage: node tools/apply-ratings.js <branch> <today YYYY-MM-DD>'); process.exit(1); }
const run = (...a) => spawnSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const git = (...a) => { const r = run(...a); if (r.status !== 0) throw new Error('git ' + a.slice(0, 3).join(' ') + ': ' + (r.stderr || r.stdout)); return r.stdout; };
const list = s => s.split('\n').filter(Boolean);
const BOARD = /^data\/(?:days|reach)\/(\d{4}-\d\d-\d\d)\.json$/;
const SQL = 'supabase/daily_key.sql';
const generated = f => f === 'sw.js' || f === SQL || f === 'ratings.txt' || BOARD.test(f);   // rebuilt or picked below, so a conflict in them does not matter
const has = (rev, f) => run('cat-file', '-e', rev + ':' + f).status === 0;

if (git('status', '--porcelain', '--untracked-files=no').trim()) { console.log('the working tree has changes, stopping'); process.exit(1); }
const head = git('rev-parse', 'HEAD').trim();
try {
  const m = run('merge', '--no-ff', '--no-commit', ref);
  if (run('rev-parse', '-q', '--verify', 'MERGE_HEAD').status !== 0) throw new Error('nothing to merge from ' + ref + ': ' + m.stdout + m.stderr);
  const real = list(git('diff', '--name-only', '--diff-filter=U')).filter(f => !generated(f));
  if (real.length) throw new Error('conflict in ' + real.join(', '));

  // boards: main's copy up to and including today, the branch's copy after today
  const boards = new Set([head, ref].flatMap(r => list(git('ls-tree', '-r', '--name-only', r, '--', 'data/days', 'data/reach'))).filter(f => BOARD.test(f)));
  const mine = [], theirs = [], drop = [];
  boards.forEach(f => {
    if (BOARD.exec(f)[1] > today) (has(ref, f) ? theirs : mine).push(f);
    else (has(head, f) ? mine : drop).push(f);
  });
  if (mine.length) git('checkout', head, '--', ...mine);
  if (theirs.length) git('checkout', ref, '--', ...theirs);
  if (drop.length) git('rm', '-q', '-f', '--ignore-unmatch', '--', ...drop);
  git('checkout', ref, '--', 'ratings.txt');

  const sw = git('show', head + ':sw.js'), next = sw.replace(/2k13-v(\d+)/, (_, n) => '2k13-v' + (+n + 1));
  if (next === sw) throw new Error('no cache number found in sw.js');
  fs.writeFileSync('sw.js', next);

  // the SQL copy of the key: only the days after today, from the boards that are really going live
  const q = s => "'" + String(s).replace(/'/g, "''") + "'";
  const rows = [...boards].filter(f => f.startsWith('data/reach/') && BOARD.exec(f)[1] > today).sort().map(f => {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    return '  (' + q(BOARD.exec(f)[1]) + ', array[' + j.names.map(q).join(', ') + '], ' + j.best.toFixed(2) + ')';
  });
  if (!rows.length) throw new Error('no boards after ' + today);
  fs.writeFileSync(SQL, '-- answer key for the daily: the ten players and the best score the auction can reach, one row a day.\n-- Written by tools/apply-ratings.js to match data/reach; a day with no row is simply not checked.\n' +
    'insert into public.daily_key (day, names, best) values\n' + rows.join(',\n') + '\non conflict (day) do update set names = excluded.names, best = excluded.best;\n');
  git('add', '--', 'sw.js', SQL);

  const late = list(git('diff', '--cached', '--name-only', head)).filter(f => BOARD.test(f) && BOARD.exec(f)[1] <= today);
  if (late.length) throw new Error('would change a day already played: ' + late.join(', '));
  git('commit', '-q', '-m', 'Ratings update from ' + ref.replace(/^origin\//, '') + ' | boards after ' + today);
  const changed = list(git('diff', '--name-only', head, 'HEAD')).map(f => BOARD.exec(f)).filter(Boolean).map(x => x[1]).sort();
  console.log('merged ' + ref + ' | boards changed from ' + (changed[0] || 'none') + ' | ' + next.match(/2k13-v\d+/)[0]);
} catch (e) {
  git('reset', '-q', '--hard', head);
  console.log('NOT merged: ' + e.message);
  process.exit(1);
}
