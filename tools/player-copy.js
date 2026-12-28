// Career copy for /players/<id>/, built only from data the page builder already loaded.
// Pool cuts match js/challenge.js allTimePool. Daily theme pools match js/ui-ranked.js
// (top 12 of each theme). Nothing here is a biography beyond those files.
'use strict';

const FAMOUS = [
  ['CHI', 1996], ['GSW', 2016], ['BOS', 1986], ['LAL', 2001], ['SAS', 2014], ['MIA', 2013], ['CLE', 2016], ['ATL', 2015],
  ['DET', 2004], ['PHI', 2001], ['DAL', 2011], ['BOS', 2008], ['MIL', 2021], ['DEN', 2023], ['TOR', 2019], ['SAC', 2002],
  ['PHX', 2005], ['UTA', 1998], ['HOU', 1995], ['IND', 2000], ['SEA', 1996], ['ORL', 1995], ['OKC', 2012], ['POR', 2000], ['NYK', 1999]
];
const FRANCH = { BOS: 'Boston Celtics', LAL: 'Los Angeles Lakers', CHI: 'Chicago Bulls', GSW: 'Golden State Warriors', NYK: 'New York Knicks', PHI: 'Philadelphia 76ers', DET: 'Detroit Pistons', SAS: 'San Antonio Spurs', HOU: 'Houston Rockets', MIA: 'Miami Heat', DAL: 'Dallas Mavericks', DEN: 'Denver Nuggets', MIL: 'Milwaukee Bucks', POR: 'Portland Trail Blazers', UTA: 'Utah Jazz', ATL: 'Atlanta Hawks', IND: 'Indiana Pacers', CLE: 'Cleveland Cavaliers', PHX: 'Phoenix Suns', SEA: 'Seattle SuperSonics' };
const MODERN = ['ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NOH', 'NYK', 'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS'];
const DECS = ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'];
const DRAFTYRS = [1996, 1999, 2003, 2008, 2009, 2011, 2016, 2017];
const ROOKIE_YEARS = [1985, 1997, 2000, 2004, 2010, 2011, 2013, 2018, 2019, 2020];
const RINGLESS = ['Charles Barkley', 'Karl Malone', 'John Stockton', 'Patrick Ewing', 'Steve Nash', 'Allen Iverson', 'Reggie Miller', 'Chris Paul', 'Carmelo Anthony', 'Tracy McGrady', 'Vince Carter', 'Dominique Wilkins', 'Elgin Baylor', 'George Gervin', 'Alex English', 'Chris Webber', 'Anfernee Hardaway', 'Tim Hardaway', 'Mitch Richmond', 'Bob Lanier', 'Pete Maravich', 'Dikembe Mutombo', 'Sidney Moncrief', 'Bernard King', 'Damian Lillard', 'Paul George', 'Elvin Hayes', 'Nate Thurmond'];
const EUROPE = ['Tony Parker', 'Rudy Gobert', 'Victor Wembanyama', 'Nicolas Batum', 'Boris Diaw', 'Evan Fournier', 'Joakim Noah', 'Bilal Coulibaly', 'Alex Sarr', 'Zaccharie Risacher', 'Pau Gasol', 'Marc Gasol', 'Ricky Rubio', 'Jose Calderon', 'Serge Ibaka', 'Santi Aldama', 'Rudy Fernandez', 'Nikola Mirotic', 'Nikola Jokic', 'Luka Doncic', 'Drazen Petrovic', 'Toni Kukoc', 'Vlade Divac', 'Peja Stojakovic', 'Dino Radja', 'Nikola Vucevic', 'Bogdan Bogdanovic', 'Bojan Bogdanovic', 'Goran Dragic', 'Dario Saric', 'Jusuf Nurkic', 'Ivica Zubac', 'Nikola Pekovic', 'Mehmet Okur', 'Hedo Turkoglu', 'Alperen Sengun', 'Dirk Nowitzki', 'Detlef Schrempf', 'Dennis Schroder', 'Franz Wagner', 'Giannis Antetokounmpo', 'Arvydas Sabonis', 'Domantas Sabonis', 'Zydrunas Ilgauskas', 'Jonas Valanciunas', 'Sarunas Marciulionis', 'Danilo Gallinari', 'Andrea Bargnani', 'Kristaps Porzingis', 'Lauri Markkanen', 'Clint Capela', 'Jakob Poeltl', 'Andrei Kirilenko', 'Rik Smits'];
const AMERICAS = ['Steve Nash', 'Shai Gilgeous-Alexander', 'Jamal Murray', 'Andrew Wiggins', 'RJ Barrett', 'Tristan Thompson', 'Kelly Olynyk', 'Dillon Brooks', 'Luguentz Dort', 'Rick Fox', 'Bennedict Mathurin', 'Manu Ginobili', 'Nene', 'Al Horford', 'Luis Scola', 'Andres Nocioni', 'Leandro Barbosa', 'Anderson Varejao', 'Karl-Anthony Towns', 'Tiago Splitter', 'Rolando Blackman'];
const COUNTRIES = [
  ['the Balkans', ['Nikola Jokic', 'Luka Doncic', 'Drazen Petrovic', 'Toni Kukoc', 'Vlade Divac', 'Peja Stojakovic', 'Dino Radja', 'Nikola Vucevic', 'Bogdan Bogdanovic', 'Bojan Bogdanovic', 'Goran Dragic', 'Dario Saric', 'Jusuf Nurkic', 'Ivica Zubac', 'Nikola Pekovic', 'Mehmet Okur', 'Hedo Turkoglu', 'Alperen Sengun']],
  ['Made in Europe', EUROPE],
  ['the Americas', AMERICAS],
  ['Born Abroad', EUROPE.concat(AMERICAS, ['Hakeem Olajuwon', 'Dikembe Mutombo', 'Joel Embiid', 'Pascal Siakam', 'Manute Bol', 'Luol Deng', 'Gorgui Dieng', 'Bismack Biyombo', 'Andrew Bogut', 'Ben Simmons', 'Patty Mills', 'Joe Ingles', 'Josh Giddey', 'Luc Longley', 'Steven Adams', 'Yao Ming', 'Rui Hachimura', 'Deni Avdija', 'Patrick Ewing', 'Kyrie Irving'])]
];
const FINALS = [[2026, 'NYK', 'SAS'], [2025, 'OKC', 'IND'], [2024, 'BOS', 'DAL'], [2023, 'DEN', 'MIA'], [2022, 'GSW', 'BOS'], [2021, 'MIL', 'PHX'], [2020, 'LAL', 'MIA'], [2019, 'TOR', 'GSW'], [2016, 'CLE', 'GSW'], [2014, 'SAS', 'MIA'], [2013, 'MIA', 'SAS'], [2012, 'MIA', 'OKC'], [2011, 'DAL', 'MIA'], [2010, 'LAL', 'BOS'], [2008, 'BOS', 'LAL'], [2006, 'MIA', 'DAL'], [2004, 'DET', 'LAL'], [2001, 'LAL', 'PHI'], [1998, 'CHI', 'UTA'], [1996, 'CHI', 'SEA'], [1995, 'HOU', 'ORL'], [1993, 'CHI', 'PHX'], [1991, 'CHI', 'LAL'], [1987, 'LAL', 'BOS'], [1984, 'BOS', 'LAL']];
const BUCKETS = [
  { key: 'classic', label: 'Classic (1947 to 1979)', from: 1947, to: 1979 },
  { key: 'golden', label: 'the 80s and 90s', from: 1980, to: 1999 },
  { key: 'noughts', label: 'the 2000s', from: 2000, to: 2009 },
  { key: 'tens', label: 'the 2010s', from: 2010, to: 2019 },
  { key: 'now', label: 'the 2020s', from: 2020, to: 2027 },
  { key: 'all', label: 'the all-time pool', from: 1947, to: 2027 }
];
const STYLE = [
  { k: 'PG', label: 'point guards', ok: e => e.pos === 'PG', score: e => e.ovr },
  { k: 'SG', label: 'shooting guards', ok: e => e.pos === 'SG', score: e => e.ovr },
  { k: 'SF', label: 'wings', ok: e => e.pos === 'SF', score: e => e.ovr },
  { k: 'PF', label: 'power forwards', ok: e => e.pos === 'PF', score: e => e.ovr },
  { k: 'C', label: 'centers', ok: e => e.pos === 'C', score: e => e.ovr },
  { k: 'SNIPE', label: 'snipers', ok: e => e.ovr >= 85 && e.attrs, score: e => (e.attrs.three || 0) * 2 + (e.attrs.ft || 0) + e.ovr * 0.2 },
  { k: 'BLOCK', label: 'rim protectors', ok: e => e.ovr >= 85 && e.attrs, score: e => (e.attrs.block || 0) * 2 + (e.attrs.intD || 0) + e.ovr * 0.2 },
  { k: 'SMALL', label: 'small ball', ok: e => e.ht && e.ht <= 76 && e.ovr >= 80, score: e => e.ovr },
  { k: 'TALL', label: 'seven-footers', ok: e => e.ht && e.ht >= 84 && e.ovr >= 80, score: e => e.ovr }
];
const STAT_WORD = { pts: 'points', reb: 'rebounds', ast: 'assists', stl: 'steals', blk: 'blocks', tpm: 'threes made' };
const STAT_ORDER = ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm'];

function plainName(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/gi, '').toLowerCase();
}
function joinAnd(arr) {
  if (!arr || !arr.length) return '';
  if (arr.length === 1) return arr[0];
  if (arr.length === 2) return arr[0] + ' and ' + arr[1];
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}
function ord(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return n + 'th';
  const d = n % 10;
  return n + (d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th');
}
// 'a 76', 'an 89'
function an(n) { return (/^(8|11$|18$)/.test(String(n)) ? 'an ' : 'a ') + n; }
function pick(id, salt, n) {
  let h = 2166136261;
  const s = String(id) + '|' + salt;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % n;
}
function num(v, d) {
  if (v == null || v === '' || isNaN(v)) return null;
  return Number(v).toFixed(d == null ? 1 : d);
}
function pct1(v) {
  if (v == null || v === '' || isNaN(v)) return null;
  const n = Number(v) <= 1 ? Number(v) * 100 : Number(v);
  if (!n) return null;
  return n.toFixed(1);
}
function byOvrId(a, b) { return b.ovr - a.ovr || (a.id < b.id ? -1 : 1); }
function topN(list, n) { return list.slice().sort(byOvrId).slice(0, n); }
function bestById(list) {
  const best = {};
  list.forEach(e => {
    const cur = best[e.id];
    if (!cur || e.ovr > cur.ovr || (e.ovr === cur.ovr && e.year < cur.year)) best[e.id] = e;
  });
  return best;
}
function decKey(y) { return ((y - 1) - ((y - 1) % 10)) + 's'; }
function poolOk(r) {
  if (!r || r.team === 'FA' || r.rookie) return false;
  const st = r.stats;
  if (st && (st.g < 20 || st.mpg < 12)) return false;
  return true;
}
function clean(s) {
  return String(s || '').replace(/[ \t]+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
// SERP titles: keep the player name first, then stats/ratings. Brand suffix is 16 chars.
function pickPlayerTitle(name, variants) {
  const brand = ' | Starting Five';
  for (let i = 0; i < variants.length; i++) {
    const core = name + ' | ' + variants[i];
    if ((core + brand).length <= 60) return core;
  }
  for (let i = 0; i < variants.length; i++) {
    const core = name + ' | ' + variants[i];
    if (core.length <= 60 && core.length >= 45) return core;
  }
  const fallback = name + ' | Stats and Ratings';
  if ((fallback + brand).length <= 60 || fallback.length <= 60) return fallback;
  return name + ' Stats';
}

function create(ctx) {
  const { seasons, years, keep, teamName, teamShort, lbl, esc, plink, peakOf, peakRow, similar, awardsOf, recOf, canonAb, POS_NAME, ATTR_NAME, ht } = ctx;
  const keepIds = new Set(keep.map(e => e.id));
  const curYear = years[years.length - 1];
  const index = {};
  function touch(id) {
    if (!keepIds.has(id)) return null;
    return index[id] || (index[id] = { poolN: 0, decades: [], buckets: [], themes: [], ringOut: false, countryOut: [] });
  }
  keep.forEach(e => touch(e.id));

  const cards = [];
  const seenCard = {};
  years.forEach(y => {
    (seasons[y].players || []).forEach(p => {
      if (p.rookie) return;
      const st = p.stats;
      if (st && (st.g < 20 || st.mpg < 12)) return;
      const k = p.id + ':' + y;
      if (seenCard[k]) return;
      seenCard[k] = 1;
      cards.push({
        id: p.id, name: p.name, year: y, ovr: p.ovr, team: p.team,
        pos: String(p.pos || '').split(/[-\/]/)[0], ht: p.ht, attrs: p.attrs || {}
      });
      const rec = touch(p.id);
      if (rec) rec.poolN++;
    });
  });
  const allBest = Object.values(bestById(cards));

  DECS.forEach(d => {
    const ranked = Object.values(bestById(cards.filter(e => decKey(e.year) === d))).sort(byOvrId);
    ranked.forEach((e, i) => {
      const rec = touch(e.id);
      if (!rec) return;
      rec.decades.push({ d, year: e.year, ovr: e.ovr, rank: i + 1, of: ranked.length });
      if (i < 12) rec.themes.push('the ' + d);
    });
  });

  Object.keys(FRANCH).forEach(ab => {
    const nick = /Trail Blazers$/.test(FRANCH[ab]) ? 'Trail Blazers' : FRANCH[ab].split(' ').slice(-1)[0];
    topN(Object.values(bestById(cards.filter(e => e.team === ab))), 12).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push('all-time ' + nick);
    });
  });

  function teamPool(year, abbrs) {
    const S = seasons[year];
    if (!S) return [];
    const set = {};
    abbrs.forEach(a => { set[a] = 1; });
    return topN((S.players || []).filter(p => set[p.team]).map(p => ({ id: p.id, ovr: p.ovr, name: p.name, team: p.team })));
  }
  function recBit(year, ab) { return lbl(year) + ' ' + teamShort(year, ab); }
  MODERN.forEach(ab => {
    if (!seasons[2027] || !seasons[2027].teamBy[ab]) return;
    teamPool(2027, [ab]).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push(recBit(2027, ab));
    });
  });
  FAMOUS.forEach(([ab, y]) => {
    if (!seasons[y] || !seasons[y].teamBy[ab]) return;
    teamPool(y, [ab]).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push(recBit(y, ab));
    });
  });
  FINALS.forEach(([y, a, b]) => {
    if (!seasons[y]) return;
    const label = y + ' Finals (' + teamShort(y, a) + ' vs ' + teamShort(y, b) + ')';
    teamPool(y, [a, b]).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push(label);
    });
  });

  STYLE.forEach(st => {
    const ranked = allBest.filter(st.ok).map(e => ({ e, s: st.score(e) })).sort((a, b) => b.s - a.s || (a.e.id < b.e.id ? -1 : 1)).slice(0, 12);
    ranked.forEach(({ e }) => {
      const rec = touch(e.id);
      if (rec) rec.themes.push(st.label);
    });
  });

  const DRAFT = (typeof window !== 'undefined' && window.DRAFT_RESULTS) || {};
  DRAFTYRS.forEach(y => {
    const rows = DRAFT[y] || DRAFT[String(y)];
    if (!rows) return;
    const ids = new Set(rows.map(r => r[1]));
    topN(allBest.filter(e => ids.has(e.id)), 12).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push('the class of ' + y);
    });
  });

  ROOKIE_YEARS.forEach(y => {
    const S = seasons[y];
    if (!S) return;
    const T = (typeof window !== 'undefined' && window.TARGETS) || null;
    const PR = (typeof window !== 'undefined' && window.PROG) || null;
    const list = (S.players || []).filter(p => p.rookie).map(p => {
      const raw = T && T[p.id] && T[p.id][y];
      const v = raw != null && PR && PR.scaleRating ? Math.round(PR.scaleRating(y, +raw)) : null;
      return { id: p.id, ovr: v || p.ovr };
    });
    topN(list, 12).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push('the ' + lbl(y) + ' rookies');
    });
  });

  if (seasons[2027]) {
    topN(seasons[2027].players.filter(p => p.age < 25).map(p => ({ id: p.id, ovr: p.ovr })), 12).forEach(e => {
      const rec = touch(e.id);
      if (rec) rec.themes.push('Young Guns');
    });
  }

  const ringNames = new Set(RINGLESS.map(plainName));
  const ringPool = allBest.filter(e => ringNames.has(plainName(e.name)));
  const ringTop = new Set(topN(ringPool, 12).map(e => e.id));
  ringPool.forEach(e => {
    const rec = touch(e.id);
    if (!rec) return;
    if (ringTop.has(e.id)) rec.themes.push('No Ring');
    else rec.ringOut = true;
  });

  COUNTRIES.forEach(([label, names]) => {
    const set = new Set(names.map(plainName));
    const pool = allBest.filter(e => set.has(plainName(e.name)));
    const top = new Set(topN(pool, 12).map(e => e.id));
    pool.forEach(e => {
      const rec = touch(e.id);
      if (!rec) return;
      if (top.has(e.id)) rec.themes.push(label);
      else if (rec.countryOut.indexOf(label) < 0) rec.countryOut.push(label);
    });
  });

  BUCKETS.forEach(b => {
    const ranked = Object.values(bestById(cards.filter(e => e.year >= b.from && e.year <= b.to))).sort(byOvrId);
    ranked.forEach((e, i) => {
      const rec = touch(e.id);
      if (rec) rec.buckets.push({ key: b.key, label: b.label, year: e.year, ovr: e.ovr, rank: i + 1, of: ranked.length });
    });
  });

  const posGroup = {};
  keep.forEach(e => {
    const r = peakRow(e);
    (posGroup[r.pos] = posGroup[r.pos] || []).push(e);
  });

  function theFull(y, ab) { return ab && ab !== 'FA' ? 'the ' + teamName(y, ab) : 'no team'; }
  function theShort(y, ab) { return ab && ab !== 'FA' ? 'the ' + teamShort(y, ab) : 'free agency'; }

  function stintsOf(rows) {
    const out = [];
    rows.forEach(r => {
      if (r.team === 'FA') return;
      const short = teamShort(r.year, r.team);
      const last = out[out.length - 1];
      if (last && last.abbr === r.team && last.short === short) { last.to = r.year; last.n++; }
      else out.push({ abbr: r.team, short, from: r.year, to: r.year, n: 1 });
    });
    return out;
  }
  function stintBit(s) {
    const span = s.from === s.to ? lbl(s.from) : lbl(s.from) + ' to ' + lbl(s.to);
    return 'the ' + s.short + ' (' + span + (s.n > 1 && s.n !== s.to - s.from + 1 ? ', ' + s.n + ' seasons' : '') + ')';
  }

  function titlesOf(id) {
    const SL = (typeof window !== 'undefined' && window.STAT_LEADERS) || {};
    const out = [];
    Object.keys(SL).forEach(y => {
      const row = SL[y] || {};
      STAT_ORDER.forEach(k => {
        if (row[k] && row[k][0] === id) out.push({ year: +y, k, label: STAT_WORD[k], value: row[k][2] });
      });
    });
    return out.sort((a, b) => a.year - b.year || STAT_ORDER.indexOf(a.k) - STAT_ORDER.indexOf(b.k));
  }

  function bits(e) {
    const rows = e.rows;
    const peak = peakRow(e);
    const first = rows[0], last = rows[rows.length - 1];
    const pos = POS_NAME[peak.pos] || 'player';
    const ix = index[e.id] || { poolN: 0, decades: [], buckets: [], themes: [], ringOut: false, countryOut: [] };
    const stints = stintsOf(rows);
    const faYears = rows.filter(r => r.team === 'FA').map(r => r.year);
    const teamSeasons = rows.length - faYears.length;
    const atPeak = rows.filter(r => r.ovr === peak.ovr);
    const oneClub = stints.length === 1;

    const career = [];
    const team = theFull(peak.year, peak.team);
    const now = peak.year === curYear;             // peak season still being played
    const active = last.year === curYear;
    const was = now ? 'is' : 'was';
    const clubs = [];
    stints.forEach(s => { const c = canonAb(s.abbr); if (clubs.indexOf(c) < 0) clubs.push(c); });
    const journeyman = clubs.length >= 4;
    const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const span = rows.length === 1 ? '' : ' He has ' + rows.length + ' rated seasons, ' + lbl(first.year) + ' to ' + lbl(last.year) + '.';
    const noTeam = peak.team === 'FA';
    const fors = noTeam ? '' : ' for ' + team, withs = noTeam ? '' : ' with ' + team;
    const home = stints.length ? theFull(stints[0].to, stints[0].abbr) : team;
    let lead;
    if (rows.length === 1) {
      const n = pick(e.id, 'one', 2);
      lead = n === 0 ? e.name + ' has one season in Starting Five: ' + lbl(peak.year) + ', rated ' + peak.ovr + ' overall as a ' + pos + fors + '.'
        : lbl(peak.year) + ' is the only season ' + e.name + ' has in the game. He ' + was + ' a ' + pos + fors + ', rated ' + peak.ovr + '.';
    } else if (active && last.ovr === peak.ovr && last.team !== 'FA') {
      lead = e.name + ' is rated ' + last.ovr + ' overall for the ' + lbl(last.year) + ' ' + teamShort(last.year, last.team) + ', ' + (atPeak.length > 1 ? 'matching the best rating of his career.' : 'the best rating of his career.');
      if (atPeak.length > 1) lead += ' He was also ' + an(peak.ovr) + ' in ' + joinAnd(atPeak.filter(r => r.year !== last.year).map(r => lbl(r.year))) + '.';
      lead += span;
    } else if (oneClub) {
      const st = stints[0], onTeam = faYears.length ? ' on a team' : '';
      const howMany = teamSeasons === 1 ? 'his one season' + onTeam : (teamSeasons === 2 ? 'both of his seasons' : 'all ' + teamSeasons + ' of his seasons') + onTeam;
      lead = e.name + (active && last.team !== 'FA' ? ' has spent ' : ' spent ') + howMany + ' with ' + home + ', ' + (st.from === st.to ? lbl(st.from) : lbl(st.from) + ' to ' + lbl(st.to)) + '. He peaked at ' + peak.ovr + ' overall in ' + lbl(peak.year) + ', as a ' + pos + '.';
    } else if (journeyman) {
      lead = e.name + (active ? ' has played' : ' played') + ' for ' + clubs.length + ' franchises between ' + lbl(first.year) + ' and ' + lbl(last.year) + '. His best season ' + was + ' ' + lbl(peak.year) + ', ' + an(peak.ovr) + ' overall as a ' + pos + fors + '.';
    } else {
      const n = pick(e.id, 'open', 3);
      lead = n === 0 ? e.name + ', a ' + pos + ', peaked at ' + peak.ovr + ' overall in ' + lbl(peak.year) + withs + '.'
        : n === 1 ? 'At his best, ' + e.name + ' ' + was + ' ' + an(peak.ovr) + ' overall ' + pos + fors + ' in ' + lbl(peak.year) + '.'
          : e.name + ' had his best season in ' + lbl(peak.year) + ', ' + an(peak.ovr) + ' overall as a ' + pos + fors + '.';
      lead += span;
    }
    career.push(clean(lead));

    if (stints.length > 1) {
      let s;
      if (stints.length <= 6) {
        const seen = {};
        const hops = stints.map((x, i) => {
          const back = seen[x.abbr]; seen[x.abbr] = 1;
          return (i === 0 ? '' : back ? 'back to ' : 'to ') + stintBit(x);
        });
        const rest = hops.slice(1);
        s = 'He went from ' + hops[0] + ' ' + (rest.length === 1 ? rest[0] : rest.slice(0, -1).join(', ') + ' and then ' + rest[rest.length - 1]) + '.';
      } else {
        const show = stints.slice().sort((a, b) => b.n - a.n).slice(0, 4);
        s = 'His longest stays were with ' + joinAnd(show.map(stintBit)) + '.';
      }
      career.push(s);
    }
    if (faYears.length) career.push('The game has him as a free agent in ' + joinAnd(faYears.map(lbl)) + '.');

    const posKeys = [];
    rows.forEach(r => { if (r.pos && posKeys.indexOf(r.pos) < 0) posKeys.push(r.pos); });
    if (posKeys.length > 1) {
      career.push('He is listed as ' + joinAnd(posKeys.map(p => {
        const n = rows.filter(r => r.pos === p).length;
        const name = POS_NAME[p] || p;
        return n === 1 ? 'a ' + name + ' in ' + lbl(rows.filter(r => r.pos === p)[0].year) : 'a ' + name + ' in ' + n + ' seasons';
      })) + '.');
    }

    const ps = peak.stats || {};
    const bits = [];
    if (ps.pts != null) bits.push(num(ps.pts) + ' points');
    if (ps.reb != null) bits.push(num(ps.reb) + ' rebounds');
    if (ps.ast != null) bits.push(num(ps.ast) + ' assists');
    if (ps.stl != null && ps.stl >= 1.5) bits.push(num(ps.stl) + ' steals');
    if (ps.blk != null && ps.blk >= 1.2) bits.push(num(ps.blk) + ' blocks');
    const shots = [];
    const fg = pct1(ps.fgp);
    if (fg) shots.push(fg + '% from the field');
    const threeish = peak.year >= 1980 && (((peak.tend || {}).three >= 20) || ((peak.attrs || {}).three >= 75));
    const tp = threeish ? pct1(ps.tpp) : null;
    if (tp) shots.push(tp + '% from three');
    const ftp = pct1(ps.ftp);
    if (ftp && Number(ftp) >= 80) shots.push(ftp + '% at the line');
    const size = [peak.ht ? ht(peak.ht) : '', peak.wt ? peak.wt + ' pounds' : ''].filter(Boolean);
    const self = (peak.age ? [String(peak.age) + ' years old'] : []).concat(size);
    let line = self.length ? 'In ' + lbl(peak.year) + ' he ' + was + ' ' + joinAnd(self) + '.' : '';
    let played = '';
    if (ps.g != null) {
      played = ps.g + ' game' + (ps.g === 1 ? '' : 's');
      if (ps.gs != null && ps.gs === ps.g && ps.g > 1) played = 'and started ' + (ps.g === 2 ? 'both' : 'all ' + ps.g) + ' games';
      else if (ps.gs) played += ' and started ' + ps.gs + ' of them';
      else if (ps.gs === 0) played += ' off the bench';
    }
    if (ps.mpg != null && peak.year >= 1952) played += (played ? ', at ' : '') + num(ps.mpg) + ' minutes a game';
    if (played) line += ps.g == null ? ' He played ' + played + '.' : ' He ' + (now ? 'has played ' : 'played ') + played + '.';
    line = line.replace(/He (has )?played and started/, 'He $1started');
    if (bits.length) line += ' He averaged ' + joinAnd(bits) + (shots.length ? ', shooting ' + joinAnd(shots) : '') + '.';
    else if (shots.length) line += ' He shot ' + joinAnd(shots) + '.';
    else if (now) line += ' That season is still being played.';

    const roster = (seasons[peak.year].players || []).slice().sort(byOvrId);
    const higher = roster.filter(p => p.ovr > peak.ovr && p.id !== e.id);
    const tiedTop = roster.filter(p => p.ovr === peak.ovr && p.id !== e.id);
    let rank = ' That ' + peak.ovr + ' rating ';
    if (!higher.length && !tiedTop.length) rank += was + ' the best in the league';
    else if (!higher.length) rank += was + ' tied for the best in the league with ' + joinAnd(tiedTop.slice(0, 2).map(p => p.name)) + (tiedTop.length > 2 ? ' and ' + (tiedTop.length - 2) + ' more' : '');
    else rank += (now ? 'ranks ' : 'ranked ') + ord(higher.length + 1) + ' in the league' + (higher.length <= 3 ? ', behind ' + joinAnd(higher.map(p => p.name + ' (' + p.ovr + ')')) : '');
    line += rank;
    if (peak.team !== 'FA') {
      const onClub = roster.filter(p => p.team === peak.team);
      const clubHigher = onClub.filter(p => p.ovr > peak.ovr && p.id !== e.id).length;
      const clubTied = onClub.filter(p => p.ovr === peak.ovr && p.id !== e.id).length;
      const spot = onClub.length < 2 ? '' : clubHigher ? ord(clubHigher + 1) + ' on ' : clubTied ? 'tied for first on ' : 'first on ';
      const short = teamShort(peak.year, peak.team);
      const rec = recOf(seasons[peak.year].teamBy[peak.team]);
      const champ = seasons[peak.year].champion;
      let cab = champ && typeof champ === 'object' ? (champ.abbr || '') : String(champ || '');
      cab = String(cab || '').trim();
      const won = cab && (cab === peak.team || canonAb(cab) === canonAb(peak.team));
      if (spot && higher.length) line += (higher.length <= 3 ? ', and ' : ' and ') + spot + 'the ' + short;
      line += '.';
      if (rec) {
        const asOf = seasons[peak.year].asOf;
        line += ' The ' + short + (asOf ? ' are ' + rec.w + '-' + rec.l + ' through ' + longDate(asOf) : ' went ' + rec.w + '-' + rec.l + (won ? ' and won the title' : '')) + '.';
      } else if (won) line += ' The ' + short + ' won the title.';
    } else line += '.';
    const mvp = seasons[peak.year].realMvp;
    const mvpId = typeof mvp === 'string' ? mvp : (mvp && mvp.id);
    career.push(clean(line));
    if (mvpId === e.id) {
      const aw = awardsOf(e.id).some(a => a.award === 'MVP' && +a.year === +peak.year);
      if (!aw) career.push('He was the league MVP in ' + lbl(peak.year) + '.');
    }

    function bestStat(key, min) {
      let best = null;
      rows.forEach(r => {
        const v = r.stats && r.stats[key];
        if (v == null || v < min) return;
        if (!best || v > best.v) best = { v, row: r };
      });
      return best;
    }
    const extra = [];
    const peakPts = ps.pts, peakReb = ps.reb, peakAst = ps.ast;
    const bPts = bestStat('pts', 12), bReb = bestStat('reb', 8), bAst = bestStat('ast', 5);
    if (bPts && bPts.row.year !== peak.year && (peakPts == null || bPts.v >= peakPts + 1)) extra.push('He scored the most in ' + lbl(bPts.row.year) + ', at ' + num(bPts.v) + ' points a game' + (bPts.row.team === 'FA' ? '' : ' with ' + theShort(bPts.row.year, bPts.row.team)) + '.');
    if (bReb && bReb.row.year !== peak.year && (peakReb == null || bReb.v >= peakReb + 1)) extra.push('His best rebounding season was ' + lbl(bReb.row.year) + ' at ' + num(bReb.v) + ' a game.');
    if (bAst && bAst.row.year !== peak.year && (peakAst == null || bAst.v >= peakAst + 1)) extra.push('His best passing season was ' + lbl(bAst.row.year) + ' at ' + num(bAst.v) + ' assists a game.');
    if (extra.length) career.push(clean(extra.join(' ')));

    if (rows.length > 1) {
      const path = [];
      if (first.year !== peak.year) {
        if (peak.ovr - first.ovr >= 3) path.push('His rating climbed from ' + first.ovr + ' in ' + lbl(first.year) + ' to ' + peak.ovr + ' in ' + lbl(peak.year) + '.');
        else if (first.ovr < peak.ovr) path.push('He was already ' + an(first.ovr) + ' in ' + lbl(first.year) + '.');
      }
      if (atPeak.length >= 2 && !(active && last.ovr === peak.ovr)) path.push('He reached ' + peak.ovr + ' again in ' + joinAnd(atPeak.filter(r => r.year !== peak.year).map(r => lbl(r.year))) + '.');
      let run = [], bestRun = [];
      rows.forEach(r => {
        if (peak.ovr - r.ovr <= 3) { run.push(r); if (run.length > bestRun.length) bestRun = run.slice(); }
        else run = [];
      });
      if (bestRun.length >= 3 && bestRun.length > atPeak.length) path.push('His longest run within 3 points of his best was ' + bestRun.length + ' seasons, ' + lbl(bestRun[0].year) + ' to ' + lbl(bestRun[bestRun.length - 1].year) + '.');
      let jump = null, drop = null;
      for (let i = 1; i < rows.length; i++) {
        const d = rows[i].ovr - rows[i - 1].ovr;
        if (d >= 6 && (!jump || d > jump.d)) jump = { d, row: rows[i], prev: rows[i - 1] };
        if (d <= -8 && (!drop || d < drop.d)) drop = { d, row: rows[i], prev: rows[i - 1] };
      }
      if (jump && rows.length > 2) path.push('The biggest jump was ' + jump.prev.ovr + ' to ' + jump.row.ovr + ' in ' + lbl(jump.row.year) + '.');
      if (drop && rows.length > 2) path.push('The biggest drop was ' + drop.prev.ovr + ' to ' + drop.row.ovr + ' in ' + lbl(drop.row.year) + '.');
      if (last.year !== peak.year && last.ovr !== peak.ovr) {
        const withT = last.team !== 'FA' ? ' with ' + theShort(last.year, last.team) : '';
        path.push(active ? 'He is ' + an(last.ovr) + withT + ' in ' + lbl(last.year) + '.' : 'By ' + lbl(last.year) + ', his last season here, he was ' + an(last.ovr) + withT + '.');
      }
      if (path.length) career.push(clean(path.join(' ')));
    }

    const at = peak.attrs || {};
    const ak = Object.keys(at).filter(k => at[k] != null && ATTR_NAME[k]).sort((a, b) => at[b] - at[a]);
    if (ak.length) {
      const best = k => Math.max.apply(null, rows.map(r => (r.stats && +r.stats[k]) || 0));
      // Never call something a weakness when the real numbers say otherwise.
      const strong = { block: best('blk') >= 1.2, steal: best('stl') >= 1.5, three: best('tpm') >= 1.5, dreb: best('reb') >= 8, oreb: best('reb') >= 10, pass: best('ast') >= 5 };
      const weak = ak.filter(k => !strong[k]);
      const hi = ak[0], lo = weak.length ? weak[weak.length - 1] : hi;
      const two = ak[1] && at[ak[1]] >= at[hi] - 8;
      let s = 'His best rating' + (two ? 's' : '') + ' in ' + lbl(peak.year) + (two ? (now ? ' are ' : ' were ') : ' ' + was + ' ') + ATTR_NAME[hi] + ' (' + at[hi] + ')' + (two ? ' and ' + ATTR_NAME[ak[1]] + ' (' + at[ak[1]] + ')' : '');
      if (lo !== hi && at[lo] <= at[hi] - 25) s += ', and his weakest ' + was + ' ' + ATTR_NAME[lo] + ' (' + at[lo] + ')';
      s += '.';
      const group = posGroup[peak.pos] || [];
      if (group.length > 8) {
        const higherA = group.filter(o => ((peakRow(o).attrs || {})[hi] || 0) > at[hi]).length;
        const tiedA = group.filter(o => o.id !== e.id && ((peakRow(o).attrs || {})[hi] || 0) === at[hi]).length;
        const one = POS_NAME[peak.pos] || 'player';
        if (higherA < 12) {
          if (!higherA && tiedA) s += ' No ' + one + ' on this site tops that ' + ATTR_NAME[hi] + ' at his peak, though ' + tiedA + ' other' + (tiedA === 1 ? ' matches' : 's match') + ' it.';
          else if (!higherA) s += ' That is the best peak ' + ATTR_NAME[hi] + ' of any ' + one + ' on this site.';
          else s += ' On this site, only ' + higherA + ' other ' + one + (higherA === 1 ? ' has' : 's have') + ' better ' + ATTR_NAME[hi] + ' at their peak.';
        }
      }
      const t = peak.tend || {};
      const diet = [];
      if (t.usage >= 70) diet.push('runs a lot of the offense');
      else if (t.usage != null && t.usage <= 32) diet.push('has a small role on offense');
      if (t.post >= 70) diet.push('posts up often');
      if (t.rim >= 70) diet.push('takes most of his shots at the rim');
      if (t.mid >= 65) diet.push('shoots a lot from mid-range');
      if (peak.year >= 1980 && t.three >= 55) diet.push('shoots a lot of threes');
      else if (peak.year >= 1980 && t.three != null && t.three <= 8) diet.push('almost never shoots threes');
      if (t.pass >= 75) diet.push('passes first');
      if (t.drawFoul >= 70) diet.push('gets to the line often');
      if (diet.length) s += ' When you play with him, he ' + joinAnd(diet) + '.';
      career.push(clean(s));
    }

    const aw = awardsOf(e.id);
    const cnt = {};
    aw.forEach(a => { (cnt[a.award] = cnt[a.award] || []).push(a.year); });
    Object.keys(cnt).forEach(k => cnt[k].sort((a, b) => a - b));
    const titles = titlesOf(e.id);
    const titleYears = {};
    titles.forEach(t => { if (t.k === 'pts') (titleYears[t.year] = 1); });
    function awBit(label, years, noun) {
      if (!years || !years.length) return '';
      const ys = years.map(lbl);
      if (ys.length === 1) return label + ' in ' + ys[0];
      if (ys.length <= 4) return label + ' in ' + joinAnd(ys);
      return years.length + ' ' + (noun || label) + ' seasons (' + ys[0] + ' to ' + ys[ys.length - 1] + ')';
    }
    const honorBits = [];
    [['MVP', 'MVP'], ['Finals MVP', 'Finals MVP'], ['DPOY', 'Defensive Player of the Year'], ['ROY', 'Rookie of the Year'], ['6MOY', 'Sixth Man of the Year'], ['MIP', 'Most Improved']].forEach(([k, label]) => {
      const bit = awBit(label, cnt[k]);
      if (bit) honorBits.push(bit);
    });
    if (cnt.Champion) honorBits.push((cnt.Champion.length === 1 ? 'a title in ' + lbl(cnt.Champion[0]) : cnt.Champion.length <= 4 ? cnt.Champion.length + ' titles (' + joinAnd(cnt.Champion.map(lbl)) + ')' : cnt.Champion.length + ' titles from ' + lbl(cnt.Champion[0]) + ' to ' + lbl(cnt.Champion[cnt.Champion.length - 1])));
    const scoreYears = (cnt['Scoring Champion'] || []).filter(y => !titleYears[y]);
    if (scoreYears.length) honorBits.push(awBit('scoring champion', scoreYears, 'scoring-champion'));
    const nba = ['1st', '2nd', '3rd'].reduce((n, t) => n + ((cnt['All-NBA ' + t + ' Team'] || []).length), 0);
    const def = ['1st', '2nd'].reduce((n, t) => n + ((cnt['All-Defensive ' + t + ' Team'] || []).length), 0);
    if (nba) honorBits.push(nba + ' All-NBA team' + (nba === 1 ? '' : 's'));
    if (def >= 2) honorBits.push(def + ' All-Defense teams');
    if (cnt['All-Star']) honorBits.push(awBit('All-Star', cnt['All-Star'], 'All-Star'));
    if (!honorBits.length && cnt['All-Rookie 1st Team']) honorBits.push(awBit('All-Rookie first team', cnt['All-Rookie 1st Team']));
    if (honorBits.length) career.push(clean('His honors include ' + joinAnd(honorBits.slice(0, 6)) + '.' + (first.year < 2012 && !((typeof window !== 'undefined' && window.AWARDS_PRIOR) || {})[e.id] ? ' MVP and All-Star awards from his era are not tracked here.' : '')));
    if (titles.length) {
      const byK = {};
      titles.forEach(t => { (byK[t.k] = byK[t.k] || []).push(t); });
      const parts = STAT_ORDER.filter(k => byK[k]).map(k => {
        const ts = byK[k];
        const unit = k === 'tpm' ? '' : ' a game';
        if (ts.length === 1) return ts[0].label + ' in ' + lbl(ts[0].year) + ' (' + ts[0].value + unit + ')';
        if (ts.length <= 3) return ts[0].label + ' in ' + joinAnd(ts.map(t => lbl(t.year) + ' (' + t.value + unit + ')'));
        return ts[0].label + ' ' + ts.length + ' times, including ' + ts[0].value + unit + ' in ' + lbl(ts[0].year) + ' and ' + ts[ts.length - 1].value + unit + ' in ' + lbl(ts[ts.length - 1].year);
      });
      career.push(clean('He led the league in ' + parts[0] + '.' + (parts.length > 1 ? ' He also led the league in ' + joinAnd(parts.slice(1)) + '.' : '')));
    }

    const game = [];
    game.push(rows.length === 1 ? 'You can play with him in ' + lbl(first.year) + ', his one season in the game.'
      : 'You can play with him in any of his ' + rows.length + ' seasons, ' + lbl(first.year) + ' to ' + lbl(last.year) + '.');
    // The all-time draft, decade boards and Ranked share one pool. Only say something when a season is missing from it.
    const poolRows = rows.filter(poolOk);
    const yearList = list => joinAnd(list.map(r => lbl(r.year)));
    const rookieLeft = rows.filter(r => r.rookie && r.team !== 'FA');
    const shortLeft = rows.filter(r => !r.rookie && r.team !== 'FA' && r.stats && (r.stats.g < 20 || r.stats.mpg < 12));
    const why = [];
    if (rookieLeft.length) why.push(yearList(rookieLeft) + ' (' + (rookieLeft.length === 1 ? 'his rookie year' : 'rookie years') + ')');
    if (faYears.length) why.push(joinAnd(faYears.map(lbl)) + ' (no team)');
    if (shortLeft.length) why.push(yearList(shortLeft) + ' (too few games or minutes)');
    if (why.length) game.push((poolRows.length ? 'The all-time draft leaves out ' : 'He is not in the all-time draft, which leaves out ') + why.join(', plus ') + '.');

    const decShow = ix.decades.slice().sort((a, b) => a.rank - b.rank).filter((d, i) => i < 1 || d.rank <= 20).slice(0, 3);
    if (decShow.length) {
      game.push(decShow.map((d, i) => i === 0
        ? 'Among players from the ' + d.d + ', his ' + lbl(d.year) + ' season (' + d.ovr + ') ranks ' + ord(d.rank) + ' of ' + d.of + '.'
        : 'In the ' + d.d + ' he is ' + ord(d.rank) + ', with ' + lbl(d.year) + ' (' + d.ovr + ').').join(' '));
    }
    const rankedIn = ix.buckets.filter(b => b.rank <= 80 && b.key !== 'all').sort((a, b) => a.rank - b.rank);
    const allB = ix.buckets.filter(b => b.key === 'all')[0];
    const inAll = allB && allB.rank <= 80;
    if (rankedIn.length || inAll) {
      const spots = rankedIn.slice(0, 3).map(b => ord(b.rank) + ' in ' + b.label);
      if (inAll) spots.push(ord(allB.rank) + ' in the all-time pool');
      game.push(clean('He can come up in Ranked, where he is ' + joinAnd(spots) + '.'));
    } else if (poolRows.length) game.push('He does not come up in Ranked, which uses the top 80 players of each era.');

    const themes = [];
    ix.themes.forEach(t => { if (themes.indexOf(t) < 0) themes.push(t); });
    if (themes.length) {
      const show = themes.slice(0, 10).map(esc);
      if (themes.length > 10) show.push((themes.length - 10) + ' more');
      game.push('Daily themes he can appear in: ' + joinAnd(show) + '.');
    }

    const mates = (seasons[peak.year].players || []).filter(p => p.team === peak.team && p.id !== e.id).sort((a, b) => b.ovr - a.ovr).slice(0, 3);
    if (mates.length && peak.team !== 'FA') {
      game.push('In ' + lbl(peak.year) + ' his best teammates on the ' + esc(teamShort(peak.year, peak.team)) + (now ? ' are ' : ' were ') + joinAnd(mates.map(p => plink(p.id, p.name) + ' (' + p.ovr + ')')) + '.');
    }
    const sim = similar(e).slice(0, 3);
    if (sim.length) game.push('The players closest to him at their peaks are ' + joinAnd(sim.map(o => plink(o.id, o.name) + ' (' + peakOf(o) + ')')) + '.');

    const statShort = [ps.pts != null ? num(ps.pts) + ' points' : '', ps.reb != null ? num(ps.reb) + ' rebounds' : ''].filter(Boolean).join(', ');
    const mvpN = (cnt.MVP || []).length;
    const cur = active ? last : peak;
    const club = cur.team !== 'FA' ? teamShort(cur.year, cur.team) : '';
    const variants = [];
    if (mvpN) {
      const mvpBit = mvpN === 1 ? 'MVP' : mvpN + 'x MVP';
      variants.push('Stats, ' + mvpBit + ', ' + peak.ovr + ' Rating');
      variants.push(mvpBit + ', Stats and Ratings');
    } else if (titles.length) {
      const leadWord = titles[0].k === 'tpm' ? 'Threes' : titles[0].label.replace(/\b[a-z]/g, c => c.toUpperCase());
      variants.push('Stats, ' + leadWord + ' Leader');
    }
    if (club) {
      variants.push('Stats, ' + club + ', ' + peak.ovr + ' Rating');
      variants.push(club + ' Stats and Ratings');
    }
    variants.push('Career Stats, ' + peak.ovr + ' Rating');
    variants.push('Stats and Ratings');
    variants.push('NBA Stats');
    const title = pickPlayerTitle(e.name, variants);

    const clubFull = peak.team === 'FA' ? '' : ' for the ' + teamName(peak.year, peak.team);
    let desc = e.name + ' career stats and ratings. Peak ' + peak.ovr + ' overall in ' + lbl(peak.year) + ' as a ' + pos + clubFull + '.';
    const extras = [];
    if (statShort) extras.push('Peak line: ' + statShort + '.');
    if (mvpN) extras.push(mvpN === 1 ? 'Won MVP.' : 'Won ' + mvpN + ' MVPs.');
    else if (titles.length) extras.push('Led the league in ' + titles[0].label + '.');
    if (rows.length > 1) extras.push('Season by season from ' + lbl(first.year) + ' to ' + lbl(last.year) + '.');
    extras.push('Attributes, teammates and honors on the page.');
    extras.push('See attributes and teammates.');
    extras.push('Season stats and ratings.');
    extras.push('Stats by season.');
    extras.forEach(x => {
      const next = desc + ' ' + x;
      if (next.length <= 155) desc = next;
    });
    if (desc.length < 140) {
      [' Open for the full season table.', ' Full season table on the page.', ' Season table included.', ' Season stats included.', ' Stats by season.'].forEach(p => {
        if (desc.length >= 140) return;
        if ((desc + p).length <= 155) desc += p;
      });
    }

    return {
      title: clean(title),
      desc: clean(desc),
      career: career.map(p => '<p>' + esc(p) + '</p>').join(''),
      game: game.map(p => '<p>' + p + '</p>').join('')
    };
  }

  return { bits, index };
}

module.exports = { create, plainName };
