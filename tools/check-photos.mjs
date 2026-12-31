// nba.com answers with a gray figure when it has no photo of a player. This keeps the list of those photo numbers:
// tools/nba-no-photo.json (for the builds) and js/no-photo.js (for the pages, which then use the Basketball Reference photo).
// Run: node tools/check-photos.mjs <file with photo numbers, one a line>   (no file: only writes js/no-photo.js again)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), J = path.join(ROOT, 'tools/nba-no-photo.json'), GRAY = '7475ba9619305909d7998dd9dba02481';
const none = new Set(JSON.parse(readFileSync(J, 'utf8'))), ids = process.argv[2] ? readFileSync(process.argv[2], 'utf8').split(/\s+/).filter(Boolean).map(Number) : [];
let gray = 0;
for (let i = 0; i < ids.length; i += 4) { await Promise.all(ids.slice(i, i + 4).map(async id => {
  const r = await fetch('https://cdn.nba.com/headshots/nba/latest/260x190/' + id + '.png', { method: 'HEAD' });
  if (r.status !== 200 && r.status !== 404) throw new Error('nba.com said ' + r.status + ' for ' + id + ': nothing was changed, try later');   // a refused request says nothing about the photo
  if (r.status === 404 || (r.headers.get('etag') || '').includes(GRAY)) { none.add(id); gray++; } else none.delete(id);
})); await new Promise(ok => setTimeout(ok, 250)); }
const all = [...none].sort((a, b) => a - b); writeFileSync(J, JSON.stringify(all));
// each number as the step from the one before, base 36: a third of the size
writeFileSync(path.join(ROOT, 'js/no-photo.js'), `// Photo numbers nba.com has no photo for. Built by tools/check-photos.mjs.\n(function () { var n = 0, s = {}; '${all.map((x, i) => (x - (all[i - 1] || 0)).toString(36)).join(' ')}'.split(' ').forEach(function (d) { n += parseInt(d, 36); s[n] = 1; }); window.UI = window.UI || {}; UI.realPhoto = function (id) { return id && !s[id] ? id : 0; }; })();\n`);
console.log(ids.length + ' checked, ' + gray + ' without a photo, ' + all.length + ' in the list');
