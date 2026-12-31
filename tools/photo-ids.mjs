// Photo numbers from the site's own season files: name -> [{ id (basketball-reference), nba (nba.com), years }]
// nba.com answers with a gray figure when it has no photo: those numbers are in nba-no-photo.json and count as none, so the
// Basketball Reference photo is used. br-players.json is that site's player list (id, name, first and last season).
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
  const j = f => JSON.parse(readFileSync(path.join(root, 'tools', f), 'utf8')), none = new Set(j('nba-no-photo.json')), all = new Map();
  j('br-players.json').forEach(([id, name, a, b]) => { const k = plain(name); if (!all.has(k)) all.set(k, []); all.get(k).push({ id, name, nba: 0, a, b }); });
  const real = n => n && !none.has(+n) ? +n : 0;
  // the player of that name who played in these years
  const list = [...all.values()].flat();
  const find = (name, from, to) => {
    const l = out.get(plain(name)) || [], hit = l.filter(r => [...r.years].some(y => y >= from && y <= to)), own = hit[0] || (l.length === 1 ? l[0] : null);
    const near = (all.get(plain(name)) || []).filter(r => r.a <= to + 1 && r.b >= from - 1).sort((x, y) => Math.abs(x.a - from) + Math.abs(x.b - to) - Math.abs(y.a - from) - Math.abs(y.b - to))[0];
    const last = n => plain(String(n).replace(/ \(.*| (jr|sr|i+v?)\.?$/gi, '').split(' ').pop());
    // a nickname on one side (Bill, William): the only player with that last name and exactly those seasons
    const only = near || own ? [] : list.filter(r => r.a === from && r.b === to && last(r.name) === last(name)), one = only.length === 1 ? only[0] : null;
    const id = near ? near.id : own ? own.id : one && one.id; if (!id) return null;
    const same = own && own.id === id ? own : l.find(r => r.id === id); return { id, name, nba: real(same && same.nba) };
  };
  find.real = real; return find;
}
