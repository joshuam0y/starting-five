// Mantle's rules: how close two careers are (0 to 99) and who today's player is. No page code here.
// The scoring is the NBA Mantle model, unchanged: shared seasons, teams, teammates, position, era, career length, honors.
(function () {
  'use strict';
  const D = window.MANTLE_DATA, P = D.players, cache = new Map(), rosters = new Map();
  // the news desk (data/mantle-live.js, tools/mantle-live.js): players on new teams count from their day on, and some days have
  // a player in the news instead of the next one on the list
  const LIVE = window.MANTLE_LIVE || { teams: [], days: {} }, NOW = Math.round((Date.parse(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }) + 'T00:00:00Z') - Date.parse('2026-12-31T00:00:00Z')) / 86400000);
  LIVE.teams.forEach(([i, t, y, from]) => { if (P[i] && from <= NOW) P[i][3] = t + y + (P[i][3] ? '|' + P[i][3] : ''); });
  const news = n => { try { const a = JSON.parse(decodeURIComponent(atob(LIVE.days[n]))); a[0] ^= (n * 7919 + 4051) & 8191; return P[a[0]] ? a : null; } catch (e) { return null; } };
  const years = s => { const out = []; String(s || '').split(',').forEach(r => { if (!r) return; const [a, b] = r.split('-').map(Number); for (let y = a; y <= (b || a); y++) out.push(y); }); return out; };
  const stints = i => String(P[i][3] || '').split('|').filter(Boolean).map(s => [s.slice(0, 3), years(s.slice(3))]);
  P.forEach((p, i) => stints(i).forEach(([t, ys]) => ys.forEach(y => { const k = t + y; if (!rosters.has(k)) rosters.set(k, []); rosters.get(k).push(i); })));
  function who(i) {
    let d = cache.get(i); if (d) return d;
    const p = P[i], st = stints(i), seasons = new Set(), teams = new Set(), ys = new Set(), mates = new Set();
    st.forEach(([t, l]) => { teams.add(t); l.forEach(y => { seasons.add(t + y); ys.add(y); rosters.get(t + y).forEach(m => { if (m !== i) mates.add(m); }); }); });
    const picks = {}; String(p[5] || '').split('|').filter(Boolean).forEach(s => { const c = s.lastIndexOf(':'); picks[s.slice(0, c)] = new Set(years(s.slice(c + 1))); });
    const all = [...ys].sort((a, b) => a - b);
    d = { i, name: p[0], pos: String(p[1] || '').split('-')[0].trim(), start: p[2] || 0, from: all[0] || p[2] || 0, to: all[all.length - 1] || p[2] || 0, len: ys.size, seasons, teams, mates, stars: new Set(years(p[4])), picks, awards: new Set(String(p[6] || '').split('|').filter(Boolean)), nbaId: p[7] || 0, br: p[8] || '' };
    cache.set(i, d); return d;
  }
  const both = (a, b) => { const s = a.size <= b.size ? a : b, l = s === a ? b : a, out = []; s.forEach(x => { if (l.has(x)) out.push(x); }); return out; };
  const NEXT = { PG: ['SG'], SG: ['PG', 'SF'], SF: ['SG', 'PF'], PF: ['SF', 'C'], C: ['PF'] };
  // { total, together, teams, mates, pos, era, len, star, nba, def, rookie, award }: the points for each thing they share
  function score(i, j) {
    const a = who(i), b = who(j), r = {}, n = both(a.seasons, b.seasons).length, m = both(a.mates, b.mates).length, t = both(a.teams, b.teams).length;
    r.together = n >= 6 ? 60 : n >= 4 ? 50 : n >= 2 ? 40 : n ? 30 : 0;
    r.mates = m >= 40 ? 5 : m >= 25 ? 3 : m >= 10 ? 2 : m >= 3 ? 1 : 0;
    r.teams = t >= 3 ? 10 : t === 2 ? 8 : t ? 5 : 0;
    r.pos = a.pos && a.pos === b.pos ? 10 : a.pos && b.pos && (NEXT[a.pos] || []).includes(b.pos) ? 5 : 0;
    const e = a.start && b.start ? Math.abs(a.start - b.start) : 99; r.era = e === 0 ? 10 : e <= 5 ? 7 : e <= 10 ? 4 : 0;
    const l = Math.abs(a.len - b.len); r.len = l <= 3 ? 6 : l <= 5 ? 3 : 0;
    r.star = both(a.stars, b.stars).length ? 5 : 0;
    const pick = k => a.picks[k] && b.picks[k] && both(a.picks[k], b.picks[k]).length ? 5 : 0;
    r.nba = pick('All-NBA'); r.def = pick('All-Defense'); r.rookie = pick('All-Rookie');
    r.award = both(a.awards, b.awards).length ? 8 : 0;
    let sum = 0; Object.keys(r).forEach(k => { sum += r[k]; }); r.total = Math.min(99, sum); return r;
  }
  const show = s => JSON.parse(atob(s)).map((v, i) => v ^ ((i * 7919 + 4051) & 8191)), lists = {};
  const list = k => lists[k] || (lists[k] = show(D[k]));
  const target = (k, n) => { const x = k === 'daily' && LIVE.days[n] ? news(n) : null; if (x) return x[0]; const l = list(k); return l[((n % l.length) + l.length) % l.length]; };
  const closest = (t, n) => { const out = []; for (let i = 0; i < P.length; i++) if (i !== t) out.push([i, score(i, t).total]); return out.sort((x, y) => y[1] - x[1]).slice(0, n || 5); };
  // names without accents, spaces or dots, so "doncic" finds Dončić
  const LET = { 'ı': 'i', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe' };
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ıøłđðþßæœ]/g, c => LET[c]).replace(/[^a-z0-9 ]/g, '');
  let keys = null;
  function search(q, n) {
    q = fold(q).trim(); if (!q) return [];
    keys = keys || P.map((p, i) => [fold(p[0]), i]);
    const flat = q.replace(/ /g, ''), out = [];
    keys.forEach(([k, i]) => { const w = k.split(' '), all = k.replace(/ /g, ''); const at = all === flat ? 0 : all.startsWith(flat) ? 1 : w.some(x => x.startsWith(q)) ? 1 : all.includes(flat) ? 3 : 9; if (at < 9) out.push([at, -fame(i), i]); });
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n || 6).map(x => x[2]);
  }
  function fame(i) { const d = who(i); let s = d.stars.size * 10 + d.awards.size * 15 + Math.min(20, d.len) * 1.5; Object.values(d.picks).forEach(x => { s += x.size * 6; }); return d.to >= 2015 ? s * 1.15 : s; }
  window.MANTLE = { who, score, target, list, why: n => { const x = LIVE.days[n] ? news(n) : null; return x ? x[1] : ''; }, closest, search, count: P.length };
})();
