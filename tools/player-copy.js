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
  function recBit(year, ab) {
    const t = seasons[year] && seasons[year].teamBy[ab];
    const r = recOf(t);
    const name = teamShort(year, ab);
    if (!r) return lbl(year) + ' ' + name;
    let s = lbl(year) + ' ' + name + ' (' + r.w + '-' + r.l;
    if (seasons[year].asOf) s += ' through ' + seasons[year].asOf;
    return s + ')';
  }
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

  function theFull(y, ab) { return ab && ab !== 'FA' ? 'the ' + teamName(y, ab) : 'free agency'; }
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
    return 'the ' + s.short + ' (' + span + (s.n > 1 ? ', ' + s.n + ' seasons' : '') + ')';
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
    const journeyman = stints.length >= 4;
    const decades = [];
    rows.forEach(r => { const d = decKey(r.year); if (decades.indexOf(d) < 0) decades.push(d); });

    const career = [];
    const span = rows.length === 1 ? '' : ' The file runs from ' + lbl(first.year) + ' to ' + lbl(last.year) + ', ' + rows.length + ' seasons.';
    const team = theFull(peak.year, peak.team);
    let lead;
    if (rows.length === 1) {
      const n = pick(e.id, 'one', 3);
      lead = n === 0 ? e.name + ' shows up in one season of Starting Five: ' + lbl(peak.year) + ', ' + peak.ovr + ' overall as a ' + pos + ' for ' + team + '.'
        : n === 1 ? lbl(peak.year) + ' is the only season of ' + e.name + ' in the game. He is a ' + pos + ' for ' + team + ', rated ' + peak.ovr + '.'
          : e.name + ', a ' + pos + ' for ' + team + ', is rated ' + peak.ovr + ' in ' + lbl(peak.year) + ', his only season in the file.';
    } else if (last.year === curYear && last.ovr === peak.ovr && last.team !== 'FA') {
      lead = e.name + ' is on the ' + lbl(last.year) + ' ' + teamShort(last.year, last.team) + ' at ' + last.ovr + ' overall, which is as high as he gets in the game.';
      if (atPeak.length > 1) lead += ' He also hits ' + peak.ovr + ' in ' + joinAnd(atPeak.filter(r => r.year !== last.year).map(r => lbl(r.year))) + '.';
      lead += span;
    } else if (oneClub) {
      const howMany = teamSeasons === 1 ? 'his one team season' : teamSeasons === 2 ? 'both team seasons' : 'all ' + teamSeasons + ' team seasons';
      const n = pick(e.id, 'club', 2);
      lead = n === 0
        ? e.name + ' spends ' + howMany + ' with ' + team + '. His peak is ' + peak.ovr + ' overall in ' + lbl(peak.year) + ', as a ' + pos + '.'
        : 'Every team season of ' + e.name + ' is with ' + team + '. The high rating is ' + peak.ovr + ' overall in ' + lbl(peak.year) + ', as a ' + pos + '.';
      lead += span;
    } else if (journeyman) {
      lead = e.name + ' plays for ' + stints.length + ' teams in the file, from ' + lbl(first.year) + ' to ' + lbl(last.year) + '. The peak is ' + peak.ovr + ' overall in ' + lbl(peak.year) + ', as a ' + pos + ' for ' + team + '.';
    } else {
      const n = pick(e.id, 'open', 3);
      lead = n === 0 ? e.name + ', a ' + pos + ', peaks at ' + peak.ovr + ' overall in ' + lbl(peak.year) + ' with ' + team + '.'
        : n === 1 ? 'The highest rating for ' + e.name + ' is ' + peak.ovr + ' overall in ' + lbl(peak.year) + ', as a ' + pos + ' for ' + team + '.'
          : lbl(peak.year) + ' is the top of the curve for ' + e.name + ': ' + peak.ovr + ' overall as a ' + pos + ' for ' + team + '.';
      lead += span;
    }
    career.push(clean(lead));

    if (stints.length > 1) {
      const show = stints.length <= 6 ? stints : stints.slice().sort((a, b) => b.n - a.n).slice(0, 4);
      let s = stints.length <= 6
        ? 'Teams in the file: ' + joinAnd(stints.map(stintBit)) + '.'
        : 'The longest stops are ' + joinAnd(show.map(stintBit)) + ', among ' + stints.length + ' teams.';
      career.push(s);
    }
    if (faYears.length) career.push('The file also lists him as a free agent in ' + joinAnd(faYears.map(lbl)) + ', with no team line.');

    const posKeys = [];
    rows.forEach(r => { if (r.pos && posKeys.indexOf(r.pos) < 0) posKeys.push(r.pos); });
    if (posKeys.length > 1) {
      career.push('The roster lists him as ' + joinAnd(posKeys.map(p => {
        const n = rows.filter(r => r.pos === p).length;
        const name = POS_NAME[p] || p;
        return n === 1 ? 'a ' + name + ' in ' + lbl(rows.filter(r => r.pos === p)[0].year) : 'a ' + name + ' in ' + n + ' seasons';
      })) + '.');
    }
    if (decades.length > 1) career.push('The seasons fall in the ' + joinAnd(decades) + '.');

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
    let who = 'In ' + lbl(peak.year) + ' he is';
    if (peak.age) who += ' ' + peak.age + ',';
    const size = [peak.ht ? ht(peak.ht) : '', peak.wt ? peak.wt + ' pounds' : ''].filter(Boolean);
    if (size.length) who += ' listed at ' + joinAnd(size) + ',';
    who += ' a ' + pos + ' for ' + team + '.';
    let line = who;
    let played = '', notedStarts = false;
    if (ps.g != null) {
      played = ps.g + ' game' + (ps.g === 1 ? '' : 's');
      if (ps.gs != null && ps.gs === ps.g) { played += ', all starts'; notedStarts = true; }
      else if (ps.gs != null) { played += ', ' + ps.gs + ' start' + (ps.gs === 1 ? '' : 's'); notedStarts = true; }
    }
    if (ps.mpg != null && peak.year >= 1952) played += (played ? (notedStarts ? ', at ' : ' at ') : '') + num(ps.mpg) + ' minutes a game';
    if (played) line += ' He played ' + played + '.';
    if (bits.length) line += ' The line in the file is ' + joinAnd(bits) + (shots.length ? ', shooting ' + joinAnd(shots) : '') + '.';
    else if (shots.length) line += ' He shot ' + joinAnd(shots) + '.';
    else if (peak.year === curYear && seasons[curYear] && seasons[curYear].asOf) line += ' No per-game line is on file for ' + lbl(peak.year) + ' yet.';
    const roster = (seasons[peak.year].players || []).slice().sort(byOvrId);
    const higher = roster.filter(p => p.ovr > peak.ovr && p.id !== e.id);
    const tiedTop = roster.filter(p => p.ovr === peak.ovr && p.id !== e.id);
    const ahead = higher.slice(0, 3).map(p => p.name + ' (' + p.ovr + ')');
    if (!higher.length && !tiedTop.length) line += ' That ' + peak.ovr + ' is the top rating on the ' + lbl(peak.year) + ' roster.';
    else if (!higher.length) line += ' That ' + peak.ovr + ' ties for the top rating on the ' + lbl(peak.year) + ' roster, with ' + joinAnd(tiedTop.slice(0, 2).map(p => p.name)) + (tiedTop.length > 2 ? ' and ' + (tiedTop.length - 2) + ' more' : '') + '.';
    else line += ' That ' + peak.ovr + ' ranks ' + ord(higher.length + 1) + ' on the ' + lbl(peak.year) + ' roster, behind ' + joinAnd(ahead) + (higher.length > 3 ? ', and ' + (higher.length - 3) + ' more' : '') + '.';
    if (peak.team !== 'FA') {
      const onClub = roster.filter(p => p.team === peak.team);
      const clubHigher = onClub.filter(p => p.ovr > peak.ovr && p.id !== e.id).length;
      const clubTied = onClub.filter(p => p.ovr === peak.ovr && p.id !== e.id).length;
      if (onClub.length > 1) line += ' On ' + theShort(peak.year, peak.team) + ' he is ' + (clubHigher ? ord(clubHigher + 1) : clubTied ? 'tied for first' : 'first') + '.';
      const t = seasons[peak.year].teamBy[peak.team];
      const rec = recOf(t);
      if (rec) {
        let rs = ' The ' + teamShort(peak.year, peak.team) + ' record in the file is ' + rec.w + '-' + rec.l;
        if (seasons[peak.year].asOf) rs += ' through ' + seasons[peak.year].asOf;
        line += rs + '.';
      }
      const champ = seasons[peak.year].champion;
      let cab = champ && typeof champ === 'object' ? (champ.abbr || '') : String(champ || '');
      cab = String(cab || '').trim();
      if (cab && (cab === peak.team || canonAb(cab) === canonAb(peak.team))) line += ' He is on the title roster that year.';
    }
    const mvp = seasons[peak.year].realMvp;
    const mvpId = typeof mvp === 'string' ? mvp : (mvp && mvp.id);
    career.push(clean(line));
    if (mvpId === e.id) {
      const aw = awardsOf(e.id).some(a => a.award === 'MVP' && +a.year === +peak.year);
      if (!aw) career.push('The ' + lbl(peak.year) + ' season file lists him as the league MVP.');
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
    if (bPts && bPts.row.year !== peak.year && (peakPts == null || bPts.v >= peakPts + 1)) extra.push('his best scoring season in the file is ' + lbl(bPts.row.year) + ' at ' + num(bPts.v) + ' points, with ' + theShort(bPts.row.year, bPts.row.team));
    if (bReb && bReb.row.year !== peak.year && (peakReb == null || bReb.v >= peakReb + 1)) extra.push('his best rebounding season is ' + lbl(bReb.row.year) + ' at ' + num(bReb.v) + ' a game');
    if (bAst && bAst.row.year !== peak.year && (peakAst == null || bAst.v >= peakAst + 1)) extra.push('his best assist season is ' + lbl(bAst.row.year) + ' at ' + num(bAst.v) + ' a game');
    if (extra.length) career.push(clean(extra.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('. ') + '.'));

    if (rows.length > 1) {
      const path = [];
      if (first.year !== peak.year) path.push('He comes in at ' + first.ovr + ' in ' + lbl(first.year) + '.');
      if (atPeak.length >= 2) path.push('He is at ' + peak.ovr + ' in ' + joinAnd(atPeak.map(r => lbl(r.year))) + '.');
      let run = [], bestRun = [];
      rows.forEach(r => {
        if (peak.ovr - r.ovr <= 3) { run.push(r); if (run.length > bestRun.length) bestRun = run.slice(); }
        else run = [];
      });
      if (bestRun.length >= 3 && bestRun.length > atPeak.length) path.push('He stays within 3 points of ' + peak.ovr + ' for ' + bestRun.length + ' seasons, ' + lbl(bestRun[0].year) + ' through ' + lbl(bestRun[bestRun.length - 1].year) + '.');
      let jump = null, drop = null;
      for (let i = 1; i < rows.length; i++) {
        const d = rows[i].ovr - rows[i - 1].ovr;
        if (d >= 6 && (!jump || d > jump.d)) jump = { d, row: rows[i], prev: rows[i - 1] };
        if (d <= -8 && (!drop || d < drop.d)) drop = { d, row: rows[i], prev: rows[i - 1] };
      }
      if (jump) path.push('The biggest jump is ' + jump.prev.ovr + ' to ' + jump.row.ovr + ' in ' + lbl(jump.row.year) + '.');
      if (drop) path.push('The sharpest drop is ' + drop.prev.ovr + ' to ' + drop.row.ovr + ' in ' + lbl(drop.row.year) + '.');
      if (last.year !== peak.year && !(last.year === curYear && last.ovr === peak.ovr)) {
        path.push('The latest season in the file is ' + lbl(last.year) + ' at ' + last.ovr + (last.team !== 'FA' ? ' with ' + theShort(last.year, last.team) : '') + '.');
      }
      if (path.length) career.push(clean(path.join(' ')));
    }

    const at = peak.attrs || {};
    const ak = Object.keys(at).filter(k => at[k] != null && ATTR_NAME[k]).sort((a, b) => at[b] - at[a]);
    if (ak.length) {
      const hi = ak[0], lo = ak[ak.length - 1];
      let s = 'On the ' + lbl(peak.year) + ' ratings, ' + ATTR_NAME[hi] + ' is the high mark at ' + at[hi];
      if (ak[1] && at[ak[1]] >= at[hi] - 8) s += ', with ' + ATTR_NAME[ak[1]] + ' at ' + at[ak[1]];
      s += '.';
      if (lo !== hi && at[lo] <= at[hi] - 25) s += ' The low mark is ' + ATTR_NAME[lo] + ' at ' + at[lo] + '.';
      const group = posGroup[peak.pos] || [];
      if (group.length > 8) {
        const higherA = group.filter(o => ((peakRow(o).attrs || {})[hi] || 0) > at[hi]).length;
        const tiedA = group.filter(o => o.id !== e.id && ((peakRow(o).attrs || {})[hi] || 0) === at[hi]).length;
        const who = POS_NAME[peak.pos] ? POS_NAME[peak.pos] + 's' : 'players';
        if (higherA < 12) {
          if (!higherA && tiedA) s += ' That ' + at[hi] + ' ties for the best ' + ATTR_NAME[hi] + ' among the ' + who + ' on these pages, with ' + tiedA + ' other' + (tiedA === 1 ? '' : 's') + ' at ' + at[hi] + '.';
          else if (!higherA) s += ' That is the best ' + ATTR_NAME[hi] + ' among the ' + who + ' on these pages.';
          else s += ' That ' + at[hi] + ' in ' + ATTR_NAME[hi] + ' ranks ' + ord(higherA + 1) + ' among the ' + who + ' on these pages.';
        }
      }
      const t = peak.tend || {};
      const diet = [];
      if (t.usage >= 70) diet.push('a high share of the offense');
      else if (t.usage != null && t.usage <= 32) diet.push('a small share of the offense');
      if (t.post >= 70) diet.push('a lot of post-ups');
      if (t.rim >= 70) diet.push('most of his shots at the rim');
      if (t.mid >= 65) diet.push('a lot of mid-range');
      if (peak.year >= 1980 && t.three >= 55) diet.push('a lot of threes');
      else if (peak.year >= 1980 && t.three != null && t.three <= 8) diet.push('almost no threes');
      if (t.pass >= 75) diet.push('a very high assist rate');
      if (t.drawFoul >= 70) diet.push('a lot of trips to the line');
      if (diet.length) s += ' The tendencies that year show ' + joinAnd(diet) + '.';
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
    if (cnt.Champion) honorBits.push(awBit('a title', cnt.Champion, 'title'));
    const scoreYears = (cnt['Scoring Champion'] || []).filter(y => !titleYears[y]);
    if (scoreYears.length) honorBits.push(awBit('scoring champion', scoreYears, 'scoring-champion'));
    const nba = ['1st', '2nd', '3rd'].reduce((n, t) => n + ((cnt['All-NBA ' + t + ' Team'] || []).length), 0);
    const def = ['1st', '2nd'].reduce((n, t) => n + ((cnt['All-Defensive ' + t + ' Team'] || []).length), 0);
    if (nba) honorBits.push(nba + ' All-NBA team' + (nba === 1 ? '' : 's'));
    if (def >= 2) honorBits.push(def + ' All-Defense teams');
    if (cnt['All-Star']) honorBits.push(awBit('an All-Star', cnt['All-Star'], 'All-Star'));
    if (!honorBits.length && cnt['All-Rookie 1st Team']) honorBits.push(awBit('All-Rookie first team', cnt['All-Rookie 1st Team']));
    if (honorBits.length) career.push(clean('Honors on file (the award tables start in 1991-92): ' + joinAnd(honorBits.slice(0, 6)) + '.'));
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
    const modeAlts = [
      'Those seasons can be picked in the Association, Season Mode, Head to Head, Build Any Team, and the Draft Challenge.',
      'The Association, Season Mode, Head to Head, Build Any Team, and the Draft Challenge can all use these seasons.',
      'Head to Head, Season Mode, the Draft Challenge, Build Any Team, and the Association can each open on one of these seasons.'
    ];
    const modes = modeAlts[pick(e.id, 'modes', modeAlts.length)];
    if (rows.length === 1) game.push(lbl(rows[0].year) + ' is his season in the Association, Season Mode, Head to Head, Build Any Team, and the Draft Challenge.');
    else game.push('He is in ' + rows.length + ' seasons, ' + lbl(first.year) + ' to ' + lbl(last.year) + '. ' + modes);
    const poolRows = rows.filter(poolOk);
    const rookieLeft = rows.filter(r => r.rookie && r.team !== 'FA');
    const shortLeft = rows.filter(r => !r.rookie && r.team !== 'FA' && r.stats && (r.stats.g < 20 || r.stats.mpg < 12));
    function yearList(list) { return joinAnd(list.map(r => lbl(r.year))); }
    if (!poolRows.length) {
      if (rows.length === 1 && rows[0].rookie) game.push('That year is marked as a rookie season, so the all-time draft leaves it out. Decade boards and ranked draws use that same pool.');
      else if (rows.every(r => r.rookie || r.team === 'FA')) game.push('Every season in the file is a rookie year or a free agent line, so the all-time draft leaves him out. Decade boards and ranked draws use that pool.');
      else game.push('None of those seasons clear the all-time draft. That draft keeps veteran seasons with at least 20 games and 12 minutes when the line is on file. Decade boards and ranked draws use the same pool, so they leave him out.');
    } else if (poolRows.length === rows.length) {
      const all = poolRows.length === 1 ? 'That season clears' : poolRows.length === 2 ? 'Both seasons clear' : 'All ' + poolRows.length + ' seasons clear';
      game.push(all + ' the all-time draft: a veteran year, and at least 20 games with 12 minutes when those numbers are on file. A decade board or a ranked board keeps only his best season in that span.');
    }
    else {
      const why = [];
      if (rookieLeft.length) why.push(rookieLeft.length === 1 ? yearList(rookieLeft) + ' is a rookie year' : yearList(rookieLeft) + ' are rookie years');
      if (faYears.length) why.push(faYears.length === 1 ? lbl(faYears[0]) + ' is a free agent line' : faYears.map(lbl).join(', ') + ' are free agent lines');
      if (shortLeft.length) why.push(shortLeft.length === 1 ? yearList(shortLeft) + ' is under 20 games or 12 minutes' : yearList(shortLeft) + ' are short on games or minutes');
      const verb = poolRows.length === 1 ? '1 season clears' : poolRows.length + ' seasons clear';
      game.push(verb + ' the all-time draft (a veteran year of 20 games and 12 minutes, when the line is on file). ' + (why.length ? 'Left out: ' + joinAnd(why) + '. ' : '') + 'Decade and ranked boards keep his best season in the span.');
    }

    const decShow = ix.decades.slice().sort((a, b) => a.rank - b.rank).filter((d, i) => i < 2 || d.rank <= 20).slice(0, 3);
    if (decShow.length) {
      game.push(decShow.map(d => 'His best ' + d.d + ' season in that draft pool is ' + lbl(d.year) + ' at ' + d.ovr + ', ' + ord(d.rank) + ' of ' + d.of + '.').join(' '));
    }
    const rankedIn = ix.buckets.filter(b => b.rank <= 80 && b.key !== 'all').sort((a, b) => a.rank - b.rank);
    const allB = ix.buckets.filter(b => b.key === 'all')[0];
    if (rankedIn.length || (allB && allB.rank <= 80)) {
      let s = 'Ranked auctions draw from the top 80 of an era.';
      if (rankedIn.length) s += ' He is inside that cut for ' + joinAnd(rankedIn.slice(0, 3).map(b => b.label + ', ' + ord(b.rank) + ' (' + lbl(b.year) + ' at ' + b.ovr + ')')) + '.';
      if (allB && allB.rank <= 80) s += ' He is ' + ord(allB.rank) + ' in the all-time pool (' + lbl(allB.year) + ' at ' + allB.ovr + ').';
      game.push(clean(s));
    } else if (poolRows.length) {
      const bestB = ix.buckets.slice().sort((a, b) => a.rank - b.rank)[0];
      game.push('Ranked auctions draw from the top 80 of an era. His best rank is ' + (bestB ? ord(bestB.rank) + ' in ' + bestB.label + ', ' + lbl(bestB.year) + ' at ' + bestB.ovr : 'outside that cut') + ', so a ranked draw does not include him. A Head to Head game of one of his seasons still does.');
    }

    const themes = [];
    ix.themes.forEach(t => { if (themes.indexOf(t) < 0) themes.push(t); });
    if (themes.length) {
      const show = themes.slice(0, 10).map(esc);
      let s = 'On the Daily, each theme auctions its top 12. He is in these: ' + joinAnd(show);
      if (themes.length > 10) s += ', plus ' + (themes.length - 10) + ' more';
      game.push(s + '.');
    } else {
      const club = peak.team !== 'FA' ? ' A ' + peak.ovr + ' peak with the ' + esc(teamShort(peak.year, peak.team)) + ' in ' + lbl(peak.year) + ' does not reach those top 12s.' : '';
      game.push('On the Daily, each theme auctions its top 12.' + club + ' Pick ' + lbl(peak.year) + ' in Head to Head and he is on that roster.');
    }
    if (ix.ringOut) game.push('His name is on the Daily list called No Ring. That board auctions 12 names from the list, and his best pool season is outside those 12.');
    if (ix.countryOut.length) game.push('His name is on the Daily list ' + joinAnd(ix.countryOut.map(esc)) + '. That board auctions the top 12 names on the list, and he is outside that cut.');

    const mates = (seasons[peak.year].players || []).filter(p => p.team === peak.team && p.id !== e.id).sort((a, b) => b.ovr - a.ovr).slice(0, 3);
    if (mates.length && peak.team !== 'FA') {
      game.push('In ' + lbl(peak.year) + ' the highest rated teammates on the ' + esc(teamShort(peak.year, peak.team)) + ' are ' + joinAnd(mates.map(p => plink(p.id, p.name) + ' (' + p.ovr + ')')) + '.');
    }
    const sim = similar(e).slice(0, 3);
    if (sim.length) game.push('The closest peak attribute profiles are ' + joinAnd(sim.map(o => plink(o.id, o.name) + ' (' + peakOf(o) + ' peak)')) + '.');

    const statShort = [ps.pts != null ? num(ps.pts) + ' points' : '', ps.reb != null ? num(ps.reb) + ' rebounds' : ''].filter(Boolean).join(', ');
    const mvpN = (cnt.MVP || []).length;
    const now = last.year === curYear ? last : peak;
    const club = now.team !== 'FA' ? teamShort(now.year, now.team) : '';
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

    const clubFull = peak.team === 'FA' ? 'a free agent line' : 'the ' + teamName(peak.year, peak.team);
    let desc = e.name + ' career stats and ratings. Peak ' + peak.ovr + ' overall in ' + lbl(peak.year) + ' as a ' + pos + ' for ' + clubFull + '.';
    const extras = [];
    if (statShort) extras.push('Peak line: ' + statShort + '.');
    if (mvpN) extras.push(mvpN === 1 ? 'MVP on file.' : mvpN + ' MVPs on file.');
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
