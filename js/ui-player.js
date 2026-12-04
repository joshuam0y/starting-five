/* Player card page (overrides the one in ui-hub.js): NBA 2K13 style header, then tabs for
   ratings, career stats, awards and (during a season) the game log. Route: #/player/<id>[/<tab>].
   Career = real seasons before 2012-13 (window.CAREER_PRIOR) + seasons played in this save
   (player.careerStats) + the season in progress. Awards = real awards (window.AWARDS_PRIOR) +
   awards won in the save (player.awards, titles from state.history). Potential is never shown. */
(function () {
  'use strict';
  const UI = window.UI;
  if (!UI) return;
  const P = UI.pages = UI.pages || {};
  const esc = UI.esc;

  // ---------- ratings ----------
  const GROUPS = [
    ['SHOOTING', [['close', 'Shot Close'], ['mid', 'Mid-Range'], ['three', 'Three-Point'], ['ft', 'Free Throw']]],
    ['INSIDE', [['layup', 'Layup'], ['dunk', 'Dunk'], ['post', 'Post Control']]],
    ['PLAYMAKING', [['handle', 'Ball Handling'], ['pass', 'Passing']]],
    ['DEFENSE', [['perD', 'On-Ball Defense'], ['intD', 'Interior Defense'], ['steal', 'Steal'], ['block', 'Block']]],
    ['REBOUNDING', [['oreb', 'Offensive Rebound'], ['dreb', 'Defensive Rebound']]],
    ['ATHLETICISM', [['speed', 'Speed'], ['vert', 'Vertical'], ['strength', 'Strength'], ['stamina', 'Stamina'], ['durability', 'Durability']]],
    ['IQ', [['oiq', 'Offensive IQ'], ['diq', 'Defensive IQ']]]
  ];
  const num = v => (typeof v === 'number' && !isNaN(v) ? v : Number(v) || 0);

  function ratingsHtml(p) {
    const a = p.attrs || {};
    const groups = GROUPS.map(([title, keys]) => {
      const vals = keys.map(k => num(a[k[0]]));
      const avg = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
      return { title, keys, avg };
    });
    const strip = groups.map(g => `<div class="pk-gsum"><b class="${UI.ovrClass(g.avg)}">${g.avg || '-'}</b><small>${esc(g.title)}</small></div>`).join('');
    const cards = groups.map(g => `<div class="pk-group">
        <div class="pk-ghead"><span>${esc(g.title)}</span><b class="${UI.ovrClass(g.avg)}">${g.avg || '-'}</b></div>
        ${g.keys.map(([k, label]) => {
          const v = num(a[k]);
          return `<div class="pk-attr"><span class="pk-al">${esc(label)}</span><span class="pk-track"><i class="${UI.ovrClass(v)}" style="width:${Math.max(0, Math.min(100, v))}%"></i></span><span class="pk-av ${UI.ovrClass(v)}">${v || '-'}</span></div>`;
        }).join('')}
      </div>`).join('');
    return `<div class="pk-gstrip">${strip}</div><div class="pk-groups">${cards}</div>`;
  }

  // ---------- tendencies (style, not skill: bars and words, no numbers) ----------
  const TEND_ROWS = [
    ['usage', 'USAGE', [[80, 'Takes over the offense'], [62, 'Looks for his shot'], [39, 'Balanced scorer'], [0, 'Rarely looks for his own shot']]],
    ['three', 'THREE', [[80, 'Lives behind the arc'], [62, 'Shoots a lot of threes'], [39, 'Takes some threes'], [11, 'Rarely shoots threes'], [0, 'Never shoots threes']]],
    ['mid', 'MID-RANGE', [[75, 'Loves the pull-up jumper'], [60, 'Takes plenty of mid-range shots'], [36, 'Some mid-range jumpers'], [0, 'Avoids the mid-range']]],
    ['rim', 'AT THE RIM', [[75, 'Attacks the rim'], [60, 'Gets to the basket often'], [36, 'Finishes inside now and then'], [0, 'Rarely goes to the rim']]],
    ['post', 'POST-UP', [[70, 'Posts up a lot'], [55, 'Works in the post'], [31, 'Some post-ups'], [0, 'Almost never posts up']]],
    ['pass', 'PASSING', [[80, 'Pass-first playmaker'], [62, 'Looks to set up teammates'], [36, 'Moves the ball'], [0, 'Rarely sets up teammates']]],
    ['drawFoul', 'DRAWS FOULS', [[75, 'Lives at the free throw line'], [60, 'Draws a lot of fouls'], [36, 'Gets to the line sometimes'], [0, 'Rarely draws fouls']]]
  ];
  function tendencyHtml(p) {
    const E = window.ENGINE, t = E && typeof E.tendencyOf === 'function' ? E.tendencyOf(p) : null;
    if (!t) return UI.empty('NO TENDENCIES', 'Tendencies are not available for ' + esc(p.name) + '.');
    const rows = TEND_ROWS.map(([k, label, words]) => {
      const v = Math.max(0, Math.min(100, Number(t[k]) || 0));
      const word = (words.find(w => v >= w[0]) || words[words.length - 1])[1];
      const lvl = v >= 75 ? 'hi' : v >= 58 ? 'up' : v >= 36 ? 'mid' : 'lo';
      return `<div class="pk-tend"><span class="pk-al">${esc(label)}</span><span class="pk-track pk-ttrack" role="img" aria-label="${esc(word)}"><i class="pk-t-${lvl}" style="width:${Math.max(3, v)}%"></i><b></b></span><span class="pk-tw">${esc(word)}</span></div>`;
    }).join('');
    const src = t.generated ? 'from his ratings, since he has no NBA track record yet' : 'from his real stats' + (p.tend ? ', and they shift a little each season as his game and role change' : '');
    return `<div class="pk-group pk-tends"><div class="pk-ghead"><span>TENDENCIES</span><small>HOW HE PLAYS</small></div>${rows}</div>
      <p class="pk-note">Style, not skill: what he likes to do with the ball, ${esc(src)}. The mark is the league average.</p>`;
  }

  // ---------- draft line: the save's draft, else the real one (data/drafts.js, data/draft-prior.js) ----------
  let draftIdx = null;
  function draftOf(p) {
    if (p.draft && p.draft.year) return { year: +p.draft.year, pick: +p.draft.pick || null, team: p.draft.team || '' };
    if (!draftIdx) {
      draftIdx = {};
      const D = window.DRAFTS || {};
      Object.keys(D).forEach(y => (D[y] || []).forEach(x => { if (x && x.id) draftIdx[x.id] = { year: +(x.draftYear || y), pick: x.undrafted ? null : +x.realPick || null }; }));
      const P = window.DRAFT_PRIOR || {};
      Object.keys(P).forEach(id => { if (!draftIdx[id]) draftIdx[id] = { year: +P[id][0], pick: +P[id][1] || null }; });
    }
    return draftIdx[p.id] || (p.draftYear ? { year: +p.draftYear, pick: p.realPick || null } : null);
  }
  function draftCell(p) {
    const d = draftOf(p);
    if (!d) return '';
    const cell = (k, v, sub) => `<div class="pk-cell"><small>${k}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
    return cell('DRAFT', d.pick ? esc(d.year) + ' <span>#' + esc(d.pick) + '</span>' : esc(d.year) + ' <span>UNDRAFTED</span>', d.team ? esc(d.team) : '');
  }

  // ---------- career ----------
  const priorOf = id => (window.CAREER_PRIOR && Array.isArray(window.CAREER_PRIOR[id]) ? window.CAREER_PRIOR[id] : []);
  const pct = v => (v == null || isNaN(v) ? null : Number(v) > 1 ? Number(v) / 100 : Number(v));

  function careerRows(p) {
    const rows = [], g0 = UI.state.game;
    // real turnovers, fouls and triple-doubles per season (ESPN game logs, data/highs-YYYY.js), where known
    const ex = g0 && window.CAREER_HIGHS && window.CAREER_HIGHS[g0.startYear] && window.CAREER_HIGHS[g0.startYear][p.id];
    priorOf(p.id).forEach(c => {
      const team = c.team === 'TOT' && Array.isArray(c.teams) && c.teams.length ? c.teams.join('/') : c.team;
      const x = ex && ex.s && ex.s[c.year], n = x && x[0];
      rows.push({ year: c.year, team, s: { g: c.g, mpg: c.mpg, pts: c.pts, reb: c.reb, ast: c.ast, stl: c.stl, blk: c.blk, fgp: pct(c.fgp), tpp: pct(c.tpp), ftp: pct(c.ftp), tpm: c.tpm != null ? +c.tpm : null,
        tov: n ? x[1] / n : (c.tov != null ? c.tov : null), pf: n ? x[2] / n : (c.pf != null ? c.pf : null), td: n ? x[3] : (c.td != null ? c.td : null) } });
    });
    const seen = new Set(rows.map(r => r.year));
    (Array.isArray(p.careerStats) ? p.careerStats : []).forEach(c => {
      if (!c || seen.has(c.year)) return;
      const pg = UI.perGame(c);
      if (!pg) return;
      rows.push({ year: c.year, team: c.team, s: pg });
      seen.add(c.year);
    });
    const g = UI.state.game, s = UI.state.season;
    if (g && s && !seen.has(g.year) && (g.phase === 'regular' || g.phase === 'playoffs' || g.phase === 'preseason')) {
      const pg = UI.perGame(UI.seasonTotals()[p.id]);
      if (pg) rows.push({ year: g.year, team: p.team, s: pg, live: true });
    }
    // no league open: the newest real season shows its games so far (data/today-YYYY.js, rebuilt daily)
    if (!g && UI.viewNow) {
      const vy = UI.viewYear || UI.newestYear(), T = window.TODAY_LEAGUES && window.TODAY_LEAGUES[vy], t = T && T.totals && T.totals[p.id];
      if (t && t[0] && !seen.has(vy)) {
        const line = {}; ['g', 'gs', 'min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'td'].forEach((k, i) => { line[k] = t[i] || 0; });
        const pg = UI.perGame(line);
        if (pg) rows.push({ year: vy, team: p.team, s: pg, live: true });
      }
    }
    return rows.sort((a, b) => a.year - b.year);
  }

  function careerHtml(p) {
    if (UI.state.game) needHighs(UI.state.game.startYear);
    const rows = careerRows(p);
    if (!rows.length) return UI.empty('NO NBA GAMES YET', esc(p.name) + ' has not played an NBA game.');
    // Career line weighted by games (percentages skip seasons with no attempts).
    const avg = k => {
      let w = 0, v = 0;
      rows.forEach(r => { const x = r.s[k], n = Number(r.s.g) || 0; if (x == null || isNaN(x) || !n) return; v += Number(x) * n; w += n; });
      return w ? v / w : null;
    };
    const G = rows.reduce((t, r) => t + (Number(r.s.g) || 0), 0);
    const tdSum = rows.some(r => r.s.td != null) ? rows.reduce((t, r) => t + (Number(r.s.td) || 0), 0) : null;
    const total = { g: G, mpg: avg('mpg'), pts: avg('pts'), reb: avg('reb'), ast: avg('ast'), stl: avg('stl'), blk: avg('blk'), fgp: avg('fgp'), tpm: avg('tpm'), tpp: avg('tpp'), ftp: avg('ftp'), pm: avg('pm'), td: tdSum, ofg: avg('ofg'), tov: avg('tov'), pf: avg('pf') };
    const best = {};
    ['pts', 'reb', 'ast', 'stl', 'blk'].forEach(k => { best[k] = Math.max.apply(null, rows.map(r => Number(UI.fmt1(r.s[k])) || 0)); });
    const hi = (r, k) => (rows.length > 1 && best[k] > 0 && Number(UI.fmt1(r.s[k])) === best[k] ? ' class="pk-hi"' : '');
    const col = {}; ['tov', 'pf', 'pm', 'td', 'ofg'].forEach(k => { col[k] = rows.some(r => r.s[k] != null); });
    const cells = (st, r) => `<td>${esc(st.g == null ? '-' : st.g)}</td><td>${UI.fmt1(st.mpg)}</td><td${r ? hi(r, 'pts') : ''}><b>${UI.fmt1(st.pts)}</b></td><td${r ? hi(r, 'reb') : ''}>${UI.fmt1(st.reb)}</td><td${r ? hi(r, 'ast') : ''}>${UI.fmt1(st.ast)}</td><td${r ? hi(r, 'stl') : ''}>${UI.fmt1(st.stl)}</td><td${r ? hi(r, 'blk') : ''}>${UI.fmt1(st.blk)}</td><td>${UI.fmtPct(st.fgp)}</td><td>${st.tpm == null ? '-' : UI.fmt1(st.tpm)}</td><td>${UI.fmtPct(st.tpp)}</td><td>${UI.fmtPct(st.ftp)}</td>${col.tov ? `<td>${st.tov == null ? '-' : UI.fmt1(st.tov)}</td>` : ''}${col.pf ? `<td>${st.pf == null ? '-' : UI.fmt1(st.pf)}</td>` : ''}${col.pm ? `<td>${st.pm == null ? '-' : (st.pm > 0 ? '+' : '') + UI.fmt1(st.pm)}</td>` : ''}${col.td ? `<td>${st.td == null ? '-' : st.td}</td>` : ''}${col.ofg ? `<td>${UI.fmtPct(st.ofg)}</td>` : ''}`;
    const known = abbr => UI.teams().some(t => t.abbr === abbr);
    const teamCell = abbr => {
      const parts = String(abbr || '').split('/');
      return parts.length > 1 ? `<span class="pk-tot">${esc(parts.join(', '))}</span>` : `<span class="pk-tm">${known(abbr) ? UI.logo(abbr, 18) : ''}${esc(abbr || '')}</span>`;
    };
    return `<div class="tscroll"><table class="stats pk-career"><thead><tr><th class="l">SEASON</th><th class="l">TEAM</th><th>G</th><th>MPG</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG%</th><th title="Threes made per game">3PM</th><th>3P%</th><th>FT%</th>${col.tov ? '<th title="Turnovers per game">TOV</th>' : ''}${col.pf ? '<th title="Personal fouls per game">PF</th>' : ''}${col.pm ? '<th title="Plus-minus per game">+/-</th>' : ''}${col.td ? '<th title="Triple-doubles">TD</th>' : ''}${col.ofg ? '<th title="Field goal percentage of the shots he guarded">OPP FG%</th>' : ''}</tr></thead>
      <tbody>${rows.map(r => `<tr${r.live ? ' class="pk-live"' : ''}><td class="l">${esc(UI.seasonLabel(r.year))}${r.live ? ' <small>so far</small>' : ''}</td><td class="l">${teamCell(r.team)}</td>${cells(r.s, r)}</tr>`).join('')}</tbody>
      <tfoot><tr><td class="l">CAREER</td><td class="l">${rows.length} season${rows.length > 1 ? 's' : ''}</td>${cells(total)}</tr></tfoot></table></div>
      <p class="pk-note">Regular season, per game. Gold marks a career high. TD counts triple-doubles. OPP FG% is how often the shots he guarded went in (tracked in this save only).</p>
      ${highsHtml(p)}`;
  }

  // Career highs (single games, js/records.js) and career totals with the all-time rank.
  // real career highs for a start year (tools/build-highs.js), loaded the first time a player page needs them
  const HIGHS_FILES = { 2013: 'data/highs-2013.js', 2027: 'data/highs-2027.js' };
  let highsLoading = {};
  function needHighs(year) {
    const f = HIGHS_FILES[year];
    if (!f || (window.CAREER_HIGHS && window.CAREER_HIGHS[year]) || highsLoading[year]) return false;
    highsLoading[year] = true;
    const sc = document.createElement('script');
    sc.src = f;
    sc.onload = () => { if (/^#\/player\//.test(location.hash)) window.dispatchEvent(new HashChangeEvent('hashchange')); };
    document.head.appendChild(sc);
    return true;
  }
  function highsHtml(p) {
    const R = window.RECORDS, g = UI.state.game;
    if (!R || !g) return '';
    needHighs(g.startYear);
    const realOn = !!(window.CAREER_HIGHS && window.CAREER_HIGHS[g.startYear]);
    const hi = R.careerHighs(g, p);
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = d => { const x = String(d || '').split('-'); return x.length === 3 ? `${MON[+x[1] - 1]} ${+x[2]}, ${x[0]}` : ''; };
    const cellHi = x => x ? `<b>${esc(x[0])}</b><small>vs ${esc(x[3])}, ${esc(day(x[2]))}${x[1] > 1 ? ' (' + esc(x[1]) + 'x)' : ''}</small>` : '<span class="muted">-</span>';
    const any = ['r', 'p'].some(ph => Object.keys(hi[ph]).length);
    const y = R.trackingSince(g);
    const since = realOn ? 'Single games: his real NBA career plus this save.' : 'Single games since this save started tracking' + (y ? ' (' + UI.seasonLabel(y) + ')' : '') + '.';
    const cellTot = (ph, k) => {
      const r = R.rankOf(g, p, ph, k);
      return r.v ? `<b>${R.comma(r.v)}</b>${r.rank ? `<small>${esc(R.ord(r.rank))} all-time</small>` : ''}` : '<span class="muted">-</span>';
    };
    return `${UI.header('CAREER HIGHS', esc(since))}
      ${any ? `<div class="tscroll"><table class="stats pk-highs"><thead><tr><th class="l">STAT</th><th class="l">REGULAR SEASON</th><th class="l">PLAYOFFS</th></tr></thead><tbody>${R.HI.map(k =>
        `<tr><td class="l">${esc(R.SHORT[k])}</td><td class="l">${cellHi(hi.r[k])}</td><td class="l">${cellHi(hi.p[k])}</td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted">No games recorded since this save started tracking.</p>`}
      ${UI.header('CAREER TOTALS', 'Real NBA career plus this Association, with the rank on the all-time list.')}
      <div class="tscroll"><table class="stats pk-highs"><thead><tr><th class="l">STAT</th><th class="l">REGULAR SEASON</th><th class="l">PLAYOFFS</th></tr></thead><tbody>${R.TOT.slice(1).concat('g').map(k =>
        `<tr><td class="l">${esc(R.SHORT[k])}</td><td class="l">${cellTot('r', k)}</td><td class="l">${cellTot('p', k)}</td></tr>`).join('')}</tbody></table></div>
      <p class="pk-note">Steals and blocks were first tracked in 1973-74 and threes in 1979-80. <a href="#/history/records/career/r/pts">ALL-TIME LEADERS</a></p>`;
  }

  // Seasons played before the current one: real seasons plus completed seasons in the save.
  function yearsPro(p) {
    const cur = UI.year();
    const yrs = new Set();
    priorOf(p.id).forEach(c => { if (c.year < cur) yrs.add(c.year); });
    (Array.isArray(p.careerStats) ? p.careerStats : []).forEach(c => { if (c && c.year < cur && c.g) yrs.add(c.year); });
    return yrs.size;
  }

  // ---------- awards ----------
  const ORDER = ['Champion', 'MVP', 'Finals MVP', 'DPOY', 'ROY', '6MOY', 'MIP', 'Comeback Player of the Year', 'Hustle Award', 'Teammate of the Year', 'Iron Man Award', 'Scoring Champion', 'Rebounding Champion', 'Assists Champion',
    'Steals Champion', 'Blocks Champion', 'Three-Point Champion',
    'All-NBA 1st Team', 'All-NBA 2nd Team', 'All-NBA 3rd Team', 'All-Defensive 1st Team', 'All-Defensive 2nd Team',
    'All-Defensive 3rd Team', 'All-Rookie 1st Team', 'All-Rookie 2nd Team', 'All-Rookie 3rd Team', 'All-Star'];
  const FULL = {
    Champion: 'NBA Champion', MVP: 'Most Valuable Player', 'Finals MVP': 'Finals MVP', DPOY: 'Defensive Player of the Year',
    ROY: 'Rookie of the Year', '6MOY': 'Sixth Man of the Year', MIP: 'Most Improved Player', 'Scoring Champion': 'Scoring Champion'
  };
  // Header badges: short label per award family (All-NBA and All-Defensive teams count together).
  const BADGE = [['Champion', 'Champion'], ['MVP', 'MVP'], ['Finals MVP', 'Finals MVP'], ['DPOY', 'DPOY'], ['ROY', 'ROY'],
    ['6MOY', '6MOY'], ['MIP', 'MIP'], ['Comeback Player of the Year', 'Comeback'], ['Hustle Award', 'Hustle'], ['Teammate of the Year', 'Teammate'], ['Iron Man Award', 'Iron Man'], ['Scoring Champion', 'Scoring Champ'], ['Rebounding Champion', 'Rebounding Champ'], ['Assists Champion', 'Assists Champ'],
    ['Steals Champion', 'Steals Champ'], ['Blocks Champion', 'Blocks Champ'], ['Three-Point Champion', '3PT Champ'], [/^All-NBA/, 'All-NBA'], [/^All-Defensive/, 'All-Defense'], ['All-Star', 'All-Star']];
  const rankOf = a => { const i = ORDER.indexOf(a); return i < 0 ? ORDER.length : i; };
  const major = a => rankOf(a) <= 7;

  // Scoring champion of a season in the save: best points per game with 58 games or 1400 points.
  const scoringCache = new WeakMap();
  function scoringChamp(year) {
    const g = UI.state.game;
    if (!g || !g.players) return null;
    let c = scoringCache.get(g);
    if (!c || c.ver !== UI.state.ver) { c = { ver: UI.state.ver, by: {} }; scoringCache.set(g, c); }
    if (year in c.by) return c.by[year];
    let best = null;
    for (const id in g.players) {
      (g.players[id].careerStats || []).forEach(r => {
        if (!r || r.year !== year || !r.g) return;
        if (r.g < 58 && (r.pts || 0) < 1400) return;
        const ppg = (r.pts || 0) / r.g;
        if (!best || ppg > best.ppg) best = { id, ppg };
      });
    }
    c.by[year] = best ? best.id : null;
    return c.by[year];
  }

  function awardsOf(p) {
    const list = [];
    const seen = new Set();
    const add = (year, award) => {
      if (!award || award === 'COY') return;
      const k = year + '|' + award;
      if (seen.has(k)) return;
      seen.add(k);
      list.push({ year: year == null ? null : year, award: String(award) });
    };
    const prior = window.AWARDS_PRIOR && Array.isArray(window.AWARDS_PRIOR[p.id]) ? window.AWARDS_PRIOR[p.id] : [];
    prior.forEach(a => add(a.year, a.award));
    // the real stat titles before the save started (data/stat-leaders.js)
    const g0 = UI.state.game;
    if (window.AWARDS && window.AWARDS.realTitles) window.AWARDS.realTitles(p.id, (g0 && +g0.startYear) || 2013).forEach(a => add(a.year, a.award));
    (Array.isArray(p.awards) ? p.awards : []).forEach(a => {
      if (a && typeof a === 'object') add(a.year, a.award || a.name);
      else if (typeof a === 'string') add(null, a);
    });
    // Seasons finished in this save: state.history.seasons[].awards (js/awards.js season() result),
    // the champion, the Finals MVP and the scoring title.
    const g = UI.state.game;
    const idOf = x => (x && typeof x === 'object' ? x.id : x);
    if (g && g.history && Array.isArray(g.history.seasons)) {
      const nth = ['1st', '2nd', '3rd'];
      g.history.seasons.forEach(hs => {
        if (!hs || !hs.year) return;
        const y = hs.year, aw = hs.awards || {};
        [['mvp', 'MVP'], ['dpoy', 'DPOY'], ['roy', 'ROY'], ['smoy', '6MOY'], ['mip', 'MIP'], ['finalsMvp', 'Finals MVP']].forEach(([k, name]) => {
          if (idOf(aw[k]) === p.id) add(y, name);
        });
        [['allNba', 'All-NBA'], ['allDefense', 'All-Defensive'], ['allRookie', 'All-Rookie']].forEach(([k, name]) => {
          (Array.isArray(aw[k]) ? aw[k] : []).forEach((team, i) => {
            if (Array.isArray(team) && team.some(x => idOf(x) === p.id)) add(y, name + ' ' + (nth[i] || (i + 1) + 'th') + ' Team');
          });
        });
        let fm = idOf(hs.finalsMvp);
        if (!fm && g.season && g.season.playoffs && y === g.year) fm = idOf(g.season.playoffs.finalsMvp);
        if (fm === p.id) add(y, 'Finals MVP');
        const row = (p.careerStats || []).find(r => r && r.year === y);
        if (!row) return;
        if (hs.champion && row.team === hs.champion) add(y, 'Champion');
        if (scoringChamp(y) === p.id) add(y, 'Scoring Champion');
      });
    }
    return list.sort((a, b) => (a.year || 0) - (b.year || 0) || rankOf(a.award) - rankOf(b.award));
  }

  function badgeCounts(list) {
    const out = [];
    BADGE.forEach(([m, label]) => {
      const n = list.filter(a => (m instanceof RegExp ? m.test(a.award) : a.award === m)).length;
      if (n) out.push({ n, label, top: label === 'Champion' || label === 'MVP' || label === 'Finals MVP' });
    });
    return out;
  }

  function awardsHtml(p, list) {
    if (!list.length) return UI.empty('NO AWARDS YET', esc(p.name) + ' has not won an NBA award yet.');
    const groups = {};
    list.forEach(a => { (groups[a.award] = groups[a.award] || []).push(a.year); });
    const keys = Object.keys(groups).sort((a, b) => rankOf(a) - rankOf(b) || a.localeCompare(b));
    const cards = keys.map(k => {
      const yrs = groups[k].filter(y => y != null).sort((a, b) => a - b);
      return `<div class="pk-trophy${major(k) ? ' major' : ''}">
        <div class="pk-tcount">${groups[k].length}<small>x</small></div>
        <div class="pk-tbody"><div class="pk-tname">${esc(FULL[k] || k)}</div>
        <div class="pk-tyears">${yrs.map(y => `<span>${esc(UI.seasonLabel(y))}</span>`).join('')}</div></div>
      </div>`;
    }).join('');
    const byYear = {};
    list.forEach(a => { if (a.year != null) (byYear[a.year] = byYear[a.year] || []).push(a.award); });
    const years = Object.keys(byYear).map(Number).sort((a, b) => b - a);
    const timeline = years.map(y => `<tr><td class="l">${esc(UI.seasonLabel(y))}</td><td class="l pk-chips">${byYear[y].map(a => `<span class="pk-chip${major(a) ? ' major' : ''}">${esc(a)}</span>`).join('')}</td></tr>`).join('');
    return `<div class="pk-trophies">${cards}</div>
      ${years.length ? `${UI.header('BY SEASON')}<div class="tscroll"><table class="stats pk-timeline"><thead><tr><th class="l">SEASON</th><th class="l">AWARDS</th></tr></thead><tbody>${timeline}</tbody></table></div>` : ''}`;
  }

  // ---------- game log ----------
  function gameLogHtml(p) {
    const log = UI.gameLog(p.id);
    if (!log.length) return UI.empty('NO GAMES THIS SEASON', esc(p.name) + ' has not played a game this season.');
    return `<div class="tscroll"><table class="stats"><thead><tr><th class="l">GAME</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG</th><th>3P</th><th>FT</th><th>+/-</th><th></th></tr></thead><tbody>${log.map(({ game: g, side, row: r }) => {
      const opp = side === 'home' ? g.away : g.home;
      const won = side === 'home' ? g.hs > g.as : g.as > g.hs;
      return `<tr><td class="l">${esc(UI.gameDay(g))} ${side === 'home' ? 'vs' : '@'} ${esc(opp)} <span class="${won ? 'win' : 'loss'}">${won ? 'W' : 'L'}</span>${g.playoff ? ' <small>PO</small>' : ''}${UI.cupTag(g) ? ' <small>CUP</small>' : ''}</td><td>${Math.round(r.min || 0)}</td><td><b>${r.pts || 0}</b></td><td>${r.reb != null ? r.reb : (r.oreb || 0) + (r.dreb || 0)}</td><td>${r.ast || 0}</td><td>${r.stl || 0}</td><td>${r.blk || 0}</td><td>${r.fgm || 0}-${r.fga || 0}</td><td>${r.tpm || 0}-${r.tpa || 0}</td><td>${r.ftm || 0}-${r.fta || 0}</td><td>${r.pm > 0 ? '+' : ''}${r.pm || 0}</td><td><a href="#/game/${encodeURIComponent(g.id)}">BOX</a></td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  // ---------- header pieces ----------
  function contractInfo(p) {
    const c = p.contract;
    const y = UI.year();
    if (p.retired) return { main: 'Retired', sub: '' };
    if (p.team === 'DRAFT') return { main: 'Draft prospect', sub: '' };
    if (c && Array.isArray(c.salaries) && c.salaries.length) {
      const left = c.salaries.filter(s => s.year >= y);
      const cur = c.salaries.find(s => s.year === y) || left[0] || c.salaries[0];
      const n = left.length || 1;
      return { main: UI.fmtMoney(cur.amount), sub: n + (n === 1 ? ' yr left' : ' yrs left') + ', thru ' + UI.fmtSeasonEnd(c.salaries[c.salaries.length - 1].year), note: UI.contractNote(p) };
    }
    if (p.team === 'FA' || !p.team) return { main: 'Unsigned', sub: 'Free agent' };
    if (p.salary) {
      const n = p.contractEnd ? Math.max(1, p.contractEnd - y + 1) : null;
      return { main: UI.fmtMoney(p.salary), sub: n ? n + (n === 1 ? ' yr left' : ' yrs left') + ', thru ' + UI.fmtSeasonEnd(p.contractEnd) : '' };
    }
    return { main: '-', sub: '' };
  }

  function moodInfo(p) {
    const g = UI.state.game;
    if (!g || !g.players || !window.MOOD || typeof window.MOOD.of !== 'function' || p.retired || !g.teams || !g.teams[p.team] || !g.players[p.id]) return null;
    let m = null;
    try { m = window.MOOD.of(g, p.id); } catch (e) { m = null; }
    let score = m && typeof m.score === 'number' ? m.score : (typeof p.mood === 'number' ? p.mood : null);
    if (score == null || isNaN(score)) return null;
    score = Math.round(score);
    const label = score >= 75 ? 'Happy' : score >= 58 ? 'Content' : score >= 42 ? 'Restless' : 'Unhappy';
    return { score, label, cls: score >= 58 ? 'good' : score >= 42 ? 'mid' : 'bad', reasons: (m && Array.isArray(m.reasons) && m.reasons) || [] };
  }

  // ---------- compare ----------
  // Group averages for the compare view.
  const groupAvgs = p => {
    const a = p.attrs || {};
    return GROUPS.map(([title, keys]) => ({ title, v: Math.round(keys.reduce((s, k) => s + num(a[k[0]]), 0) / keys.length) }));
  };
  // The most recent season line: the season in progress, else the last real or saved season.
  const lastSeason = p => { const r = careerRows(p); return r.length ? r[r.length - 1] : null; };
  const STAT_ROWS = [['g', 'GAMES', v => (v == null ? '-' : String(v))], ['mpg', 'MINUTES', UI.fmt1], ['pts', 'POINTS', UI.fmt1], ['reb', 'REBOUNDS', UI.fmt1],
    ['ast', 'ASSISTS', UI.fmt1], ['stl', 'STEALS', UI.fmt1], ['blk', 'BLOCKS', UI.fmt1], ['fgp', 'FG%', UI.fmtPct], ['tpp', '3P%', UI.fmtPct], ['ftp', 'FT%', UI.fmtPct]];

  function cmpSide(p, right) {
    const onTeam = p.team && p.team !== 'FA' && p.team !== 'DRAFT' && !p.retired;
    return `<a class="cmp-side${right ? ' r' : ''}" href="#/player/${encodeURIComponent(p.id)}" style="--c1:${esc(UI.teamColor(onTeam ? p.team : 'FA'))}">
        <span class="cmp-hs">${UI.headshot(p)}</span>
        <span class="cmp-who"><span class="cmp-tm">${UI.logo(onTeam ? p.team : 'FA', 22)}${esc(onTeam ? p.team : 'FA')}</span><b>${esc(p.name)}</b>
        <small>${esc(window.POSITIONS ? window.POSITIONS.label(p) : p.pos || '-')} | Age ${esc(p.age == null ? '-' : p.age)} | ${UI.fmtHt(p.ht)}</small></span>
        <span class="cmp-ovr"><b>${esc(p.ovr == null ? '-' : p.ovr)}</b><small>OVR</small></span>
      </a>`;
  }
  // One compare row: values on both sides with bars growing out from the label; the better side is gold.
  function cmpRow(label, a, b, fmt, max, cls) {
    const x = a == null || isNaN(a) ? null : Number(a), y = b == null || isNaN(b) ? null : Number(b);
    const win = x != null && y != null && fmt(x) !== fmt(y) ? (x > y ? 'l' : 'r') : '';
    const w = v => (v == null ? 0 : Math.max(2, Math.min(100, v / max * 100)));
    return `<div class="cmp-row${cls ? ' ' + cls : ''}">
        <span class="cmp-v${win === 'l' ? ' win' : ''}">${x == null ? '-' : fmt(x)}</span>
        <span class="cmp-bar l"><i class="${win === 'l' ? 'win' : ''}" style="width:${w(x)}%"></i></span>
        <span class="cmp-l">${esc(label)}</span>
        <span class="cmp-bar r"><i class="${win === 'r' ? 'win' : ''}" style="width:${w(y)}%"></i></span>
        <span class="cmp-v r${win === 'r' ? ' win' : ''}">${y == null ? '-' : fmt(y)}</span>
      </div>`;
  }
  function compareHtml(p, q) {
    const pick = `<div class="cmp-pick"><div class="cmp-find" id="cmpSearch"></div>${q ? '' : `<div class="cmp-sugg" id="cmpSugg"></div>`}</div>`;
    if (!q) return `${pick}<p class="pk-note">Pick a player to compare with ${esc(p.name)}: OVR, attribute groups and the latest season side by side.</p>`;
    const ga = groupAvgs(p), gb = groupAvgs(q);
    const sa = lastSeason(p), sb = lastSeason(q);
    const sLabel = r => (r ? UI.seasonLabel(r.year) + (r.live ? ' so far' : '') : 'No games');
    const id = v => String(Math.round(v));
    const statMax = { g: 82, mpg: 48, pts: 35, reb: 15, ast: 12, stl: 3, blk: 4, fgp: 0.7, tpp: 0.5, ftp: 1 };
    const stats = STAT_ROWS.map(([k, l, f]) => cmpRow(l, sa ? sa.s[k] : null, sb ? sb.s[k] : null, f, statMax[k] || 1)).join('');
    return `${pick}
      <div class="cmp">
        <div class="cmp-head">${cmpSide(p)}<span class="cmp-vs">VS</span>${cmpSide(q, true)}</div>
        <div class="cmp-sec">RATINGS</div>
        ${cmpRow('OVERALL', p.ovr, q.ovr, id, 99, 'big')}
        ${ga.map((g, i) => cmpRow(g.title, g.v, gb[i].v, id, 99)).join('')}
        <div class="cmp-sec"><span>${esc(sLabel(sa))}</span>SEASON STATS<span>${esc(sLabel(sb))}</span></div>
        ${stats}
      </div>
      <p class="pk-note">Per game. Gold marks the better number. Group scores average the attributes in each group.</p>`;
  }

  const TABS = [['ratings', 'RATINGS'], ['tendencies', 'TENDENCIES'], ['career', 'CAREER STATS'], ['awards', 'AWARDS'], ['log', 'GAME LOG'], ['compare', 'COMPARE']];

  P.player = function (app, arg) {
    const parts = String(arg || '').split('/');
    const id = parts[0];
    const p = UI.player(id);
    if (!p) { app.innerHTML = UI.empty('PLAYER NOT FOUND', 'No player with the id ' + esc(id) + '.', '<a class="btn" href="#/teams">ALL ROSTERS</a>'); return; }
    const hasLog = !!UI.state.season && UI.gameLog(p.id).length > 0;
    const tabs = TABS.filter(t => t[0] !== 'log' || hasLog);
    let tab = tabs.some(t => t[0] === parts[1]) ? parts[1] : 'ratings';
    let cmpId = tab === 'compare' && parts[2] && parts[2] !== p.id && UI.player(parts[2]) ? parts[2] : null;

    const onTeam = p.team && p.team !== 'FA' && p.team !== 'DRAFT' && !p.retired;
    const team = onTeam ? p.team : 'FA';
    const t = UI.team(team);
    const c1 = (t.colors && t.colors[0]) || '#333', c2 = (t.colors && t.colors[1]) || '#777';
    const nm = String(p.name || '').split(' ');
    const first = nm.length > 1 ? nm.slice(0, -1).join(' ') : '';
    const last = nm[nm.length - 1];
    const awards = awardsOf(p);
    const badges = badgeCounts(awards);
    const ctr = contractInfo(p);
    const mood = moodInfo(p);
    const injury = UI.injuryOf(p);
    const yp = yearsPro(p);
    const teamLabel = p.retired ? 'Retired' : p.team === 'DRAFT' ? 'Draft prospect' : onTeam ? UI.teamName(p.team) : 'Free Agent';
    const draft = p.draft && p.draft.year ? `${p.draft.year} draft${p.draft.round ? ', round ' + p.draft.round : ''}${p.draft.pick ? ', pick ' + p.draft.pick : ''}${p.draft.team ? ' (' + p.draft.team + ')' : ''}` : '';

    const status = [];
    if (injury && injury.hurt) status.push(`<span class="pk-st mid" title="He plays through it at a lower rating until it heals, unless he is sat"><i></i>Playing through ${esc(injury.type || 'an injury')}: -${esc(injury.hurt)} overall, ${esc(injury.games)} ${injury.games === 1 ? 'game' : 'games'} to heal</span>`);
    else if (injury) status.push(`<span class="pk-st bad"><i></i>OUT: ${esc(injury.type || 'Injured')}${injury.games && injury.games < 900 ? ', ' + esc(injury.games) + (injury.games === 1 ? ' game' : ' games') : ', season-ending'}</span>`);
    else if (!p.retired && p.team !== 'DRAFT') status.push('<span class="pk-st good"><i></i>Healthy</span>');
    if (mood) status.push(`<span class="pk-st ${mood.cls}" title="${esc(mood.reasons.join('. '))}"><i></i>Mood: ${esc(mood.label)} (${mood.score})</span>`);
    if (p.gleague) status.push('<span class="pk-st mid"><i></i>G League assignment</span>');
    if (draft) status.push(`<span class="pk-st plain">${esc(draft)}</span>`);

    const cell = (k, v, sub, cls) => `<div class="pk-cell${cls ? ' ' + cls : ''}"><small>${k}</small><b>${v}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;

    app.innerHTML = `
      <section class="pk-card" style="--c1:${esc(c1)};--c2:${esc(c2)}">
        <div class="pk-photo">${UI.headshot(p, 'hs-big pk-hs')}</div>
        <div class="pk-main">
          ${onTeam
            ? `<a class="pk-team" href="#/team/${esc(p.team)}">${UI.logo(p.team, 30)}<span>${esc(teamLabel)}${p.jersey != null && p.jerseyTeam === p.team ? ' <b class="pk-num">#' + esc(p.jersey) + '</b>' : ''}</span></a>`
            : `<span class="pk-team">${UI.logo('FA', 30)}<span>${esc(teamLabel)}</span></span>`}
          <h1 class="pk-name">${first ? `<span>${esc(first)}</span>` : ''}${esc(last)}</h1>
          <div class="pk-cells">
            ${cell('POS', esc(window.POSITIONS ? window.POSITIONS.label(p) : (p.pos || '-')))}
            ${cell('AGE', esc(p.age == null ? '-' : p.age))}
            ${cell('HEIGHT', UI.fmtHt(p.ht))}
            ${cell('WEIGHT', p.wt ? esc(p.wt) + ' <span>lbs</span>' : '-')}
            ${cell('YEARS PRO', yp ? esc(yp) : 'Rookie')}
            ${draftCell(p)}${p.college ? cell('COLLEGE', esc(p.college)) : ''}
            ${cell('CONTRACT', esc(ctr.main), esc([ctr.sub, ctr.note].filter(Boolean).join(' | ')), 'wide')}
          </div>
          <div class="pk-status">${status.join('')}</div>
          ${badges.length ? `<div class="pk-badges">${badges.map(b => `<span class="pk-badge${b.top ? ' top' : ''}"><b>${b.n}x</b> ${esc(b.label)}</span>`).join('')}</div>` : ''}
          <div class="row-btns pk-acts">
            ${UI.state.game && onTeam && UI.pages.trade ? `<a class="btn btn-gold" href="#/trade/for/${encodeURIComponent(p.id)}">${p.team === UI.state.game.userTeam ? 'SHOP HIM' : 'TRADE FOR HIM'}</a>` : ''}
            ${UI.state.game && !onTeam && p.team === 'FA' && UI.pages.fa ? `<a class="btn btn-gold" href="#/fa">SIGN IN FREE AGENCY</a>` : ''}
            <a class="btn" id="pkCompare" href="#/player/${encodeURIComponent(p.id)}/compare">COMPARE</a>
          </div>
        </div>
        <div class="pk-ovr"><b>${esc(p.ovr == null ? '-' : p.ovr)}</b><small>OVERALL</small></div>
      </section>
      <nav class="pk-tabs" role="tablist">${tabs.map(([k, l]) => `<a href="#/player/${encodeURIComponent(p.id)}/${k}" data-tab="${k}" role="tab" class="${k === tab ? 'on' : ''}" aria-selected="${k === tab}">${l}</a>`).join('')}</nav>
      <div class="pk-panel" id="pkPanel"></div>`;

    const panel = UI.$('#pkPanel', app);
    const setHash = h => { try { history.replaceState(null, '', h); } catch (err) { /* sandboxed */ } };
    const base = '#/player/' + encodeURIComponent(p.id);
    const drawCompare = focus => {
      const q = cmpId ? UI.player(cmpId) : null;
      panel.innerHTML = compareHtml(p, q);
      const box = UI.$('#cmpSearch', panel);
      const choose = other => { cmpId = other.id; setHash(base + '/compare/' + encodeURIComponent(other.id)); drawCompare(false); };
      if (box && UI.playerSearch) UI.playerSearch(box, { placeholder: q ? 'Compare with someone else' : 'Search a player to compare, like Kevin Durant', exclude: p.id, onPick: choose, autofocus: focus });
      const sugg = UI.$('#cmpSugg', panel);
      if (sugg) {
        // Quick picks: the closest OVRs at the same primary position.
        const pos = window.POSITIONS ? window.POSITIONS.of(p).pos : p.pos;
        const list = UI.allPlayers().filter(x => x && x.id !== p.id && !x.retired && x.team !== 'DRAFT' && (window.POSITIONS ? window.POSITIONS.of(x).pos : x.pos) === pos)
          .sort((a, b) => Math.abs((a.ovr || 0) - (p.ovr || 0)) - Math.abs((b.ovr || 0) - (p.ovr || 0)) || (b.ovr || 0) - (a.ovr || 0)).slice(0, 4);
        sugg.innerHTML = list.length ? `<small>SIMILAR ${esc(pos)}S</small>${list.map(x => `<button type="button" class="btn btn-small" data-id="${esc(x.id)}">${esc(x.name)} <b>${esc(x.ovr)}</b></button>`).join('')}` : '';
        UI.$$('button[data-id]', sugg).forEach(b => b.addEventListener('click', () => choose(UI.player(b.getAttribute('data-id')))));
      }
    };
    const draw = (k, focus) => {
      if (k === 'career') panel.innerHTML = careerHtml(p);
      else if (k === 'tendencies') panel.innerHTML = tendencyHtml(p);
      else if (k === 'awards') panel.innerHTML = awardsHtml(p, awards);
      else if (k === 'log') panel.innerHTML = gameLogHtml(p);
      else if (k === 'compare') drawCompare(focus);
      else panel.innerHTML = ratingsHtml(p);
    };
    const show = (k, focus) => {
      tab = k;
      UI.$$('.pk-tabs a', app).forEach(x => { const on = x.getAttribute('data-tab') === k; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
      draw(k, focus);
      setHash(base + '/' + k + (k === 'compare' && cmpId ? '/' + encodeURIComponent(cmpId) : ''));
    };
    draw(tab, false);
    // Switch tabs in place (no re-render or scroll jump); the hash still records the tab.
    UI.$$('.pk-tabs a', app).forEach(a => a.addEventListener('click', e => { e.preventDefault(); show(a.getAttribute('data-tab'), true); }));
    UI.$('#pkCompare', app).addEventListener('click', e => {
      e.preventDefault();
      show('compare', true);
      const tabs = UI.$('.pk-tabs', app);
      if (tabs && tabs.getBoundingClientRect().top > window.innerHeight * 0.6) tabs.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
})();
