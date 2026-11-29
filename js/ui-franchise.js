// #/franchise/ABBR: a franchise's history as of this save. The real seasons before the save's start year come from
// data/franchise.js (Basketball-Reference, loaded here only), then everything the save has played: season by season,
// all-time franchise leaders, the best single seasons and the titles.
(function () {
  'use strict';
  const UI = window.UI, P = UI.pages = UI.pages || {}, esc = UI.esc;
  let loading = false;
  function need() {
    if (window.FRANCHISE || loading) return !!window.FRANCHISE;
    loading = true;
    const s = document.createElement('script');
    s.src = 'data/franchise.js';
    s.onload = () => { if (/^#\/franchise\//.test(location.hash)) window.dispatchEvent(new HashChangeEvent('hashchange')); };
    document.head.appendChild(s);
    return false;
  }
  // real single-game highs (data/highs-YYYY.js, the player page's file) for this start
  const HIGHS_FILES = { 2013: 'data/highs-2013.js', 2027: 'data/highs-2027.js' };
  let hLoading = {};
  function needHighs(y) {
    const f = HIGHS_FILES[y];
    if (!f || (window.CAREER_HIGHS && window.CAREER_HIGHS[y]) || hLoading[y]) return;
    hLoading[y] = true;
    const s = document.createElement('script');
    s.src = f;
    s.onload = () => { if (/^#\/franchise\//.test(location.hash)) window.dispatchEvent(new HashChangeEvent('hashchange')); };
    document.head.appendChild(s);
  }
  const OLD = { SEA: 'OKC', NJN: 'BKN', BRK: 'BKN', CHH: 'CHA', CHO: 'CHA', NOK: 'NOH', NOP: 'NOH', VAN: 'MEM', PHO: 'PHX', WSB: 'WAS' };
  const seasonOf = d => { const m = String(d || '').split('-'); return m.length === 3 ? (+m[1] >= 8 ? +m[0] + 1 : +m[0]) : null; };
  // the franchise's best single games: real career-high games played for it before the start, and this save's
  function gameRecords(g, abbr, start) {
    const out = { pts: [], reb: [], ast: [], stl: [], blk: [], tpm: [] };
    const H = window.CAREER_HIGHS && window.CAREER_HIGHS[start], CP = window.CAREER_PRIOR || {};
    if (H) Object.keys(H).forEach(id => {
      const r = H[id].r || {};
      Object.keys(out).forEach(k => {
        const x = r[k]; if (!x) return;
        const y = seasonOf(x[2]); if (!y || y >= start) return;
        const row = (CP[id] || []).find(c => c && c.year === y);
        const tm = row && row.team !== 'TOT' ? (OLD[row.team] || row.team) : null;
        if (tm === abbr) out[k].push({ id, v: x[0], date: x[2], opp: x[3] });
      });
    });
    const R = window.RECORDS;
    Object.keys(g.players || {}).forEach(id => {
      const p = g.players[id], hi = R && R.careerHighs ? R.careerHighs(g, p).r : null;
      if (!hi) return;
      Object.keys(out).forEach(k => {
        const x = hi[k]; if (!x) return;
        const y = seasonOf(x[2]); if (!y || y < start) return;
        const cs = (p.careerStats || []).filter(c => c && c.year === y);
        const tm = cs.length === 1 ? cs[0].team : y === g.year ? p.team : null;
        if (tm === abbr && !out[k].some(o => o.id === id && o.v === x[0])) out[k].push({ id, v: x[0], date: x[2], opp: x[3] });
      });
    });
    Object.keys(out).forEach(k => out[k].sort((a, b) => b.v - a.v));
    return out;
  }
  const KEYS = [['pts', 'POINTS'], ['reb', 'REBOUNDS'], ['ast', 'ASSISTS'], ['stl', 'STEALS'], ['blk', 'BLOCKS'], ['tpm', 'THREES'], ['g', 'GAMES']];

  P.franchise = function (app, abbr) {
    const g = UI.state.game;
    abbr = String(abbr || (g && g.userTeam) || '').toUpperCase();
    if (!g) { app.innerHTML = UI.empty('NO LEAGUE LOADED', 'Load an Association to see franchise history.', '<a class="btn" href="#/home">MAIN MENU</a>'); return; }
    if (!need()) { app.innerHTML = '<div class="loading">Loading franchise history...</div>'; return; }
    const F = window.FRANCHISE, start = g.startYear || 2013, name = UI.teamName(abbr);
    needHighs(start);
    // seasons: real ones before the start, then the save's
    const seasons = (F.seasons[abbr] || []).filter(x => x[0] < start).map(x => ({ y: x[0], w: x[1], l: x[2], po: x[3] || '', real: true }));
    ((g.history && g.history.seasons) || []).forEach(h => {
      const st = h.standings && h.standings[abbr]; if (!st) return;
      seasons.push({ y: h.year, w: st.w, l: st.l, po: h.champion === abbr ? 'Won Finals' : '' });
    });
    seasons.sort((a, b) => b.y - a.y);
    // player totals with this franchise: real seasons before the start, then the save's (careerStats, this season so far)
    const tot = {}, best = [];
    const add = (id, y, g2, pts, reb, ast, stl, blk, tpm) => {
      const t = tot[id] || (tot[id] = { id, g: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tpm: 0, from: y, to: y });
      t.g += g2; t.pts += pts; t.reb += reb; t.ast += ast; t.stl += stl; t.blk += blk; t.tpm += tpm; t.from = Math.min(t.from, y); t.to = Math.max(t.to, y);
      if (g2 >= 40) best.push({ id, y, ppg: pts / g2, rpg: reb / g2, apg: ast / g2 });
    };
    (F.players[abbr] || []).forEach(x => { if (x[0] < start) add(x[1], x[0], x[2], x[3], x[4], x[5], x[6], x[7], x[8]); });
    const n = v => Number(v) || 0;
    Object.keys(g.players || {}).forEach(id => {
      const p = g.players[id];
      (p && Array.isArray(p.careerStats) ? p.careerStats : []).forEach(c => {
        if (!c || c.team !== abbr || c.year < start || !c.g) return;
        add(id, c.year, n(c.g), n(c.pts), c.reb != null ? n(c.reb) : n(c.oreb) + n(c.dreb), n(c.ast), n(c.stl), n(c.blk), n(c.tpm));
      });
    });
    const live = UI.seasonTotals ? UI.seasonTotals() : {};
    Object.keys(live || {}).forEach(id => { const p = g.players[id], t = live[id]; if (p && p.team === abbr && t && t.g) add(id, g.year, n(t.g), n(t.pts), t.reb != null ? n(t.reb) : n(t.oreb) + n(t.dreb), n(t.ast), n(t.stl), n(t.blk), n(t.tpm)); });
    const nm = id => (g.players[id] && g.players[id].name) || F.names[id] || id;
    const link = id => g.players[id] ? `<a href="#/player/${esc(id)}">${esc(nm(id))}</a>` : esc(nm(id));
    const titles = seasons.filter(x => /Won Finals/i.test(x.po)).length;
    const wins = seasons.reduce((a, x) => a + x.w, 0), losses = seasons.reduce((a, x) => a + x.l, 0);
    const leaders = KEYS.map(([k, label]) => {
      const top = Object.values(tot).sort((a, b) => b[k] - a[k]).slice(0, 10).filter(x => x[k] > 0);
      return `<section class="frn-card"><h4>${label}</h4><ol>${top.map(x => `<li><span>${link(x.id)}<small>${esc(x.from)}-${esc(x.to)}</small></span><b>${x[k].toLocaleString('en-US')}</b></li>`).join('')}</ol></section>`;
    }).join('');
    const bestOf = (k, label) => `<section class="frn-card"><h4>${label}</h4><ol>${best.slice().sort((a, b) => b[k] - a[k]).slice(0, 8).map(x => `<li><span>${link(x.id)}<small>${esc(UI.seasonLabel(x.y))}</small></span><b>${x[k].toFixed(1)}</b></li>`).join('')}</ol></section>`;
    const poText = s => s ? s.replace(/^Lost/, 'Lost').replace(/^Won Finals/, 'CHAMPIONS') : '';
    app.innerHTML = `<section class="frn-hero" style="--tc:${esc(UI.teamColor(abbr))}">${UI.logo(abbr, 64)}<div><small>FRANCHISE HISTORY</small><h1>${esc(name.toUpperCase())}</h1>
        <p>${seasons.length} seasons | ${wins.toLocaleString('en-US')}-${losses.toLocaleString('en-US')} | ${titles} title${titles === 1 ? '' : 's'}${start > 1947 ? ' | real history through ' + esc(UI.seasonLabel(start - 1)) + ', then this save' : ''}</p></div></section>
      ${UI.header('FRANCHISE LEADERS', 'Career totals with this franchise.')}<div class="frn-grid">${leaders}</div>
      ${(() => { const GR = gameRecords(g, abbr, start), L2 = { pts: 'POINTS', reb: 'REBOUNDS', ast: 'ASSISTS', stl: 'STEALS', blk: 'BLOCKS', tpm: 'THREES' };
        const cards = Object.keys(L2).filter(k => GR[k].length).map(k => `<section class="frn-card"><h4>${L2[k]}</h4><ol>${GR[k].slice(0, 5).map(x => `<li><span>${link(x.id)}<small>vs ${esc(x.opp)}, ${esc(x.date)}</small></span><b>${esc(x.v)}</b></li>`).join('')}</ol></section>`).join('');
        return cards ? UI.header('SINGLE-GAME BESTS', 'Real games since 1997-98 and this save.') + '<div class="frn-grid">' + cards + '</div>' : ''; })()}
      ${UI.header('BEST SEASONS', 'Per game, 40 games or more.')}<div class="frn-grid">${bestOf('ppg', 'POINTS')}${bestOf('rpg', 'REBOUNDS')}${bestOf('apg', 'ASSISTS')}</div>
      ${UI.header('SEASON BY SEASON')}<div class="tscroll"><table class="stats"><thead><tr><th class="l">SEASON</th><th>W</th><th>L</th><th>PCT</th><th class="l">PLAYOFFS</th></tr></thead>
      <tbody>${seasons.map(x => `<tr${/CHAMPIONS|Won Finals/i.test(x.po) ? ' class="frn-champ"' : ''}><td class="l">${esc(UI.seasonLabel(x.y))}${x.real ? '' : ' <small class="muted">save</small>'}</td><td>${x.w}</td><td>${x.l}</td><td>${UI.fmtWinPct(x.w, x.l)}</td><td class="l">${esc(poText(x.po)) || '<span class="muted">-</span>'}</td></tr>`).join('')}</tbody></table></div>
      <div class="row-btns center"><a class="btn" href="#/team/${esc(abbr)}">BACK TO THE TEAM</a><a class="btn" href="#/history/jerseys">RETIRED NUMBERS</a></div>`;
  };
  P.franchise.navDesc = 'Season by season, franchise leaders and best seasons';
})();
