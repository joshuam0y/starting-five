// Photo numbers from the site's own season files: name -> [{ id (basketball-reference), nba (nba.com), years }]
// Used by tools/build-mantle-data.mjs and tools/build-budget-ball.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
export const plain = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
export function photoIds(root) {
  const ids = new Map(), out = new Map();
  const put = (id, name, nba, y) => { let r = ids.get(id); if (!r) { ids.set(id, r = { id, name, nba: 0, years: new Set() }); const k = plain(name); if (!out.has(k)) out.set(k, []); out.get(k).push(r); } if (nba) r.nba = nba; if (y) r.years.add(y); };
  for (const f of readdirSync(path.join(root, 'data'))) {
    const y = /^era-(\d{4})\.js$/.exec(f), s = y || /^(league2012|challenge-pool|drafts|prospects-2027)\.js$/.test(f) ? readFileSync(path.join(root, 'data', f), 'utf8') : '';
    if (y) s.split(/\[(?="[a-z]{2,7}\d{2}","[^"]+","[A-Z]{3}")/).slice(1).forEach(c => { const m = /^"(\w+)","([^"]+)"/.exec(c), e = /,(\d+)\],?(?:\]|$)/.exec(c.slice(0, 700)); put(m[1], JSON.parse('"' + m[2] + '"'), e ? +e[1] : 0, +y[1]); });
    else s.split('{"id":"').slice(1).forEach(c => { const m = /^([a-z]{2,7}\d{2})","name":"([^"]+)"/.exec(c), e = /"nbaId":(\d+)/.exec(c); if (m) put(m[1], JSON.parse('"' + m[2] + '"'), e ? +e[1] : 0, 0); });
  }
  // the player of that name who played in these years
  return (name, from, to) => { const l = out.get(plain(name)) || [], hit = l.filter(r => [...r.years].some(y => y >= from && y <= to)); return hit[0] || (l.length === 1 ? l[0] : null); };
}
