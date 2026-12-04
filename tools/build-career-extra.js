// Builds data/career-extra.js from tools/career-extra-cache.json (tools/fetch-career-extra.py):
// window.CAREER_EXTRA = { bbrefId: { year: [tov per game, pf per game, triple-doubles] } }, for every player in any career table.
// Turnovers from 1977-78 (first full year BBRef has them), triple-doubles from 1977-78 (earlier counts are incomplete); fouls always.
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..'), cache = require('./career-extra-cache.json');
const ids = new Set();
global.window = global;
eval(fs.readFileSync(path.join(root, 'data/career-prior.js'), 'utf8'));
Object.keys(window.CAREER_PRIOR).forEach(i => ids.add(i));
fs.readdirSync(path.join(root, 'data')).filter(f => /^start-\d+\.js$/.test(f)).forEach(f => {
  global.START_LEAGUES = {};
  vm.runInThisContext(fs.readFileSync(path.join(root, 'data', f), 'utf8'));
  Object.values(global.START_LEAGUES).forEach(S => Object.keys((S.prior && S.prior.career) || {}).forEach(i => ids.add(i)));
});
const r1 = v => Math.round(v * 10) / 10;
const out = {}; let n = 0;
Object.keys(cache).forEach(y => {
  const by = {};
  cache[y].forEach(r => { if (ids.has(r[0]) && (!by[r[0]] || r[1] === 'TOT')) by[r[0]] = r; });
  Object.values(by).forEach(r => {
    const g = r[2]; if (!g) return;
    const late = +y >= 1978;
    const tov = late && r[3] != null ? r1(r[3] / g) : null, pf = r[4] != null ? r1(r[4] / g) : null, td = late && r[5] != null ? r[5] : null;
    if (tov == null && pf == null && td == null) return;
    (out[r[0]] = out[r[0]] || {})[y] = [tov, pf, td]; n++;
  });
});
const body = Object.keys(out).sort().map(i => JSON.stringify(i) + ':' + JSON.stringify(out[i])).join(',\n');
fs.writeFileSync(path.join(root, 'data/career-extra.js'), '/* Turnovers and fouls per game and triple-doubles per season, from Basketball-Reference season totals (tools/build-career-extra.js).\n   window.CAREER_EXTRA = { bbrefId: { seasonEndYear: [tov, pf, td] } }; null = not recorded that year. Merged onto career rows by js/league.js. */\nwindow.CAREER_EXTRA = {\n' + body + '\n};\n');
console.log(ids.size, 'players', Object.keys(out).length, 'with data', n, 'seasons');
