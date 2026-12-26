// The written summaries on team and season pages, from the roster data only (records, ratings, champions). No opinions it cannot back up.
'use strict';
exports.create = function (X) {
  const { seasons, years, lbl, esc, plink, recOf, champName, teamName, teamShort, num, POS_NAME } = X;
  const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const wl = r => r.w + '-' + r.l, pctOf = r => r.w / (r.w + r.l || 1), avg = l => l.reduce((a, b) => a + b, 0) / (l.length || 1);
  const pos1 = p => String(p.pos || '').split(/[-\/]/)[0];
  const five = (y, code) => seasons[y].players.filter(p => p.team === code).sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const LAST = years[years.length - 1];
  const WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const n2w = n => WORD[n] || String(n), Cap = s => s[0].toUpperCase() + s.slice(1);
  const possessive = n => n + (/s$/.test(n) ? "'" : "'s");

  function teamStory(ab, h, rs, stars) {
    const out = [], done = rs.filter(r => r.y !== LAST), recs = done.map(r => ({ r, rec: recOf(r.t) })).filter(x => x.rec && x.rec.w + x.rec.l > 0);
    const names = []; rs.forEach(r => { const n = r.t.city + ' ' + r.t.name; if (!names.length || names[names.length - 1].n !== n) names.push({ n, y: r.y }); });
    if (names.length > 1 && names.length < 7) out.push('The name over that stretch: ' + and(names.map(x => x.n + ' from ' + lbl(x.y))) + '.');
    // record
    const won = done.filter(r => champName(r.y, seasons[r.y].champion) === teamName(r.y, r.code));
    const p = [];
    if (won.length) p.push(won.length === 1 ? `The one title in this uniform came in ${lbl(won[0].y)}.` : `${Cap(n2w(won.length))} titles came in this uniform: ${and(won.map(r => lbl(r.y)))}.`);
    else if (done.length) p.push(done.length === 1 ? 'It did not win the title.' : `No season here ended in a title.`);
    if (recs.length > 1) {
      const w = recs.reduce((a, x) => a + x.rec.w, 0), l = recs.reduce((a, x) => a + x.rec.l, 0), over = recs.filter(x => x.rec.w > x.rec.l).length;
      const worst = recs.slice().sort((a, b) => pctOf(a.rec) - pctOf(b.rec))[0], best = recs.slice().sort((a, b) => pctOf(b.rec) - pctOf(a.rec))[0];
      p.push(`Across the ${recs.length} finished seasons with a record on file the team went ${w}-${l}, with a winning record in ${over} of them.`);
      p.push(`By winning percentage the high point is ${lbl(best.r.y)} (${wl(best.rec)}) and the low point is ${lbl(worst.r.y)} (${wl(worst.rec)}).`);
    } else if (recs.length === 1) {
      const y = recs[0].r.y, all = seasons[y].teams.map(t => recOf(t)).filter(Boolean), rank = 1 + all.filter(q => pctOf(q) > pctOf(recs[0].rec)).length;
      p.push(`At ${wl(recs[0].rec)} it had the ${rank === 1 ? 'best record of' : rank === all.length ? 'worst record of' : 'number ' + rank + ' record of'} the ${all.length} teams in ${lbl(y)}.`);
    }
    out.push(p.join(' '));
    // the strongest five by our ratings
    const q = rs.map(r => { const f = five(r.y, r.code); return { r, f, a: f.length === 5 ? avg(f.map(x => x.ovr)) : 0 }; }).filter(x => x.a);
    if (q.length) {
      const b = q.slice().sort((m, n) => n.a - m.a)[0], lg = seasons[b.r.y].teams.map(t => { const f = five(b.r.y, t.abbr); return f.length === 5 ? avg(f.map(x => x.ovr)) : 0; }).filter(Boolean), rk = 1 + lg.filter(v => v > b.a + 1e-9).length;
      out.push(`${q.length > 1 ? 'By our ratings the strongest top five is ' + lbl(b.r.y) : 'The top five by our ratings'}: ${and(b.f.map(x => plink(x.id, x.name) + ' (' + x.ovr + ')'))}. ${q.length > 1 ? 'That' : 'The'} group averages ${b.a.toFixed(1)}, ${rk === 1 ? 'the best top five in the league that season' : 'number ' + rk + ' of ' + lg.length + ' in the league that season'}.`);
      if (q.length > 5) {
        const lo = q.slice().sort((m, n) => m.a - n.a)[0];
        out.push(`The weakest is ${lbl(lo.r.y)}, when the top five averaged ${lo.a.toFixed(1)} and ${plink(lo.f[0].id, lo.f[0].name)} led the way at ${lo.f[0].ovr}.`);
      }
    }
    // who carried it
    const lead = {}; rs.forEach(r => { if (r.best) (lead[r.best.id] = lead[r.best.id] || { id: r.best.id, name: r.best.name, n: 0 }).n++; });
    const ll = Object.values(lead).sort((a, b) => b.n - a.n).slice(0, 3).filter(x => x.n > 1);
    if (ll.length) out.push(`${plink(ll[0].id, ll[0].name)} was the top rated player on the roster in ${ll[0].n} seasons, more than anyone else here${ll.length > 1 && ll[1].n === ll[0].n ? ' except ' + plink(ll[1].id, ll[1].name) + ', who did it as often' : ll.length > 1 ? '. Next ' + (ll.length > 2 ? 'are ' : 'is ') + and(ll.slice(1).map(x => plink(x.id, x.name) + ' (' + x.n + ')')) : ''}.`);
    // an all-time five by position
    const at = {}; rs.forEach(r => seasons[r.y].players.filter(x => x.team === r.code).forEach(x => { const k = pos1(x); if (POS_NAME[k] && (!at[k] || x.ovr > at[k].ovr)) at[k] = { id: x.id, name: x.name, ovr: x.ovr, y: r.y }; }));
    const used = ['PG', 'SG', 'SF', 'PF', 'C'].filter(k => at[k]);
    if (rs.length > 1 && used.length === 5 && new Set(used.map(k => at[k].id)).size === 5) out.push(`Best season at each position: ${and(used.map(k => plink(at[k].id, at[k].name) + ' at ' + POS_NAME[k] + ' (' + at[k].ovr + ', ' + lbl(at[k].y) + ')'))}.`);
    // the last season here, or the current one
    const end = rs[rs.length - 1], er = recOf(end.t);
    if (end.y === LAST && end.best) out.push(`In ${lbl(LAST)}, still being played, ${plink(end.best.id, end.best.name)} is the highest rated player at ${end.best.ovr}${er && er.w + er.l ? ' and the team is ' + wl(er) + ' in the latest snapshot' : ''}.`);
    else if (rs.length > 1) out.push(`${lbl(end.y)} is the last season under this code${er ? ', a ' + wl(er) + ' finish' : ''}.`);
    return out.filter(Boolean).map(t => '<p>' + t + '</p>').join('');
  }

  // the whole roster of one season, for teams with only a few seasons to show
  function rosterTable(r) {
    const ps = seasons[r.y].players.filter(p => p.team === r.code).sort((a, b) => b.ovr - a.ovr);
    return `<h2 class="pg-h2">${lbl(r.y)} ROSTER</h2><div class="pg-scroll"><table class="pg-tbl"><thead><tr><th>Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>G</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead><tbody>${ps.map(p => { const s = p.stats || {}; return `<tr><td>${plink(p.id, p.name)}</td><td>${esc(pos1(p))}</td><td>${p.age || ''}</td><td><b>${p.ovr}</b></td><td>${s.g || ''}</td><td>${num(s.pts)}</td><td>${num(s.reb)}</td><td>${num(s.ast)}</td></tr>`; }).join('')}</tbody></table></div>`;
  }

  function seasonStory(y) {
    const S = seasons[y], out = [], T = ab => esc(teamName(y, ab));
    const recs = S.teams.map(t => ({ t, rec: recOf(t) })).filter(x => x.rec && x.rec.w + x.rec.l > 0).sort((a, b) => pctOf(b.rec) - pctOf(a.rec));
    const champ = champName(y, S.champion);
    if (recs.length) {
      const b = recs[0], bn = b.t.city + ' ' + b.t.name, w = recs[recs.length - 1], ci = recs.findIndex(x => x.t.city + ' ' + x.t.name === champ);
      out.push(`The ${esc(bn)} ${y === LAST ? 'have' : 'had'} the best record at ${wl(b.rec)}${champ && ci === 0 ? ' and went on to win it all' : ''}. ${champ && ci > 0 ? 'The champions finished the regular season ' + wl(recs[ci].rec) + ', number ' + (ci + 1) + ' in the standings. ' : ''}The ${esc(w.t.city + ' ' + w.t.name)} ${y === LAST ? 'are' : 'were'} last at ${wl(w.rec)}.`);
    }
    const tf = S.teams.map(t => { const f = five(y, t.abbr); return { t, f, a: f.length === 5 ? avg(f.map(p => p.ovr)) : 0 }; }).filter(x => x.a).sort((a, b) => b.a - a.a);
    if (tf.length) out.push(`The strongest top five by our ratings belongs to the ${T(tf[0].t.abbr)}, averaging ${tf[0].a.toFixed(1)}: ${and(tf[0].f.map(p => plink(p.id, p.name) + ' (' + p.ovr + ')'))}.${tf[1] ? ' The ' + T(tf[1].t.abbr) + ' came next at ' + tf[1].a.toFixed(1) + '.' : ''}`);
    const bp = ['PG', 'SG', 'SF', 'PF', 'C'].map(k => { const p = S.players.filter(x => pos1(x) === k).sort((a, b) => b.ovr - a.ovr)[0]; return p ? plink(p.id, p.name) + ' at ' + POS_NAME[k] + ' (' + p.ovr + ')' : ''; }).filter(Boolean);
    if (bp.length === 5) out.push('Top rated at each position: ' + and(bp) + '.');
    const min = y === LAST ? 10 : 40, lead = k => S.players.filter(p => p.stats && p.stats[k] != null && p.stats.g >= min).sort((a, b) => b.stats[k] - a.stats[k])[0];
    const L = [['pts', 'points'], ['reb', 'rebounds'], ['ast', 'assists']].map(([k, w]) => { const p = lead(k); return p ? plink(p.id, p.name) + ' in ' + w + ' (' + num(p.stats[k]) + ')' : ''; }).filter(Boolean);
    if (L.length) out.push(`Per game, among players with at least ${min} games on file, the leaders were ${and(L)}.`);
    const n90 = S.players.filter(p => p.ovr >= 90).length, n80 = S.players.filter(p => p.ovr >= 80).length, rk = S.players.filter(p => p.rookie).sort((a, b) => b.ovr - a.ovr)[0];
    out.push(`${n90 ? Cap(n2w(n90)) + ' player' + (n90 > 1 ? 's' : '') + ' rated 90 or higher that year, and ' : ''}${n90 ? n80 : Cap(n2w(n80))} reached 80.${rk ? ' The best rookie by our ratings was ' + plink(rk.id, rk.name) + ' at ' + rk.ovr + '.' : ''}`);
    return out.map(t => '<p>' + t + '</p>').join('');
  }
  return { teamStory, seasonStory, rosterTable };
};
