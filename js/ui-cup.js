// #/cup: the NBA Cup (js/cup.js). Six group tables, the knockout bracket, and sims that stop at each step:
// the next Cup night, the end of group play, each knockout round, the final.
(function () {
  'use strict';
  const UI = window.UI;
  const P = UI.pages = UI.pages || {};
  const esc = UI.esc;
  const GN = UI.CUP_GROUPS;
  const RN = { qf: 'QUARTERFINALS', sf: 'SEMIFINALS', final: 'CHAMPIONSHIP', done: 'CHAMPIONS', group: 'GROUP PLAY' };
  const short = d => UI.dateLabel(d).replace(/, \d{4}$/, '');
  const sign = n => (n > 0 ? '+' : '') + n;

  function teamCell(a, u) {
    return `<a class="cup-t${a === u ? ' me' : ''}" href="#/team/${esc(a)}">${UI.logo(a, 22)}<span>${esc(a)}</span></a>`;
  }
  function groupCard(s, gid, u, q) {
    const C = window.CUP, rows = C.table(s, gid);
    const inKO = a => q && ['E', 'W'].some(c => q[c].some(x => x.abbr === a));
    const games = C.groupGames(s, gid).sort((x, y) => (x.date < y.date ? -1 : 1));
    const mine = rows.some(r => r.abbr === u);
    return `<section class="cup-g${mine ? ' mine' : ''}"><h3>${GN[gid] || gid}</h3>
      <table class="cup-tab"><thead><tr><th></th><th>W-L</th><th>DIFF</th><th>LEFT</th></tr></thead><tbody>
      ${rows.map(r => `<tr class="${inKO(r.abbr) ? 'ko' : ''}"><td>${r.rank}. ${teamCell(r.abbr, u)}${inKO(r.abbr) ? ' <small class="cup-q">' + (q && ['E', 'W'].some(c => q[c].some(x => x.abbr === r.abbr && x.wild)) ? 'WILD CARD' : 'IN') + '</small>' : ''}</td><td>${r.w}-${r.l}</td><td>${sign(r.pd)}</td><td>${r.left}</td></tr>`).join('')}
      </tbody></table>
      <details class="cup-gl"${mine ? ' open' : ''}><summary>GAMES</summary><ul>${games.map(x => {
        const g = x.g, w = g.played ? (g.hs > g.as ? g.home : g.away) : null;
        return `<li><small>${esc(short(x.date))}</small> <b class="${w === g.away ? 'w' : ''}">${esc(g.away)}</b> ${g.played ? g.as + '-' + g.hs : '@'} <b class="${w === g.home ? 'w' : ''}">${esc(g.home)}</b></li>`;
      }).join('')}</ul></details></section>`;
  }
  function matchBox(s, m, u, label) {
    if (!m) return `<div class="cup-m tbd"><small>${esc(label)}</small><div class="cup-mr"><span class="muted">TBD</span></div><div class="cup-mr"><span class="muted">TBD</span></div></div>`;
    const r = window.CUP.koResult(s, m);
    const line = a => `<div class="cup-mr${r && r.winner === a ? ' w' : r ? ' l' : ''}${a === u ? ' me' : ''}">${teamCell(a, u)}<b>${r ? (a === r.home ? r.hs : r.as) : ''}</b></div>`;
    return `<div class="cup-m"><small>${esc(label)}</small>${line(m.away)}${line(m.home)}</div>`;
  }
  function bracket(s, u) {
    const D = window.CUP.dates(s.year), V = D.venue || 'LAS VEGAS', SV = D.sfVenue || V, c = s.cup, ko = c.ko || [], qf = ko[0] || [], sf = ko[1] || [], fin = ko[2] || [];
    const q = c.qualified || (window.CUP.groupDone(s) ? null : projected(s));
    const pre = (conf, a, b) => q ? { away: q[conf][b].abbr, home: q[conf][a].abbr, proj: true } : null;
    const qbox = (i, conf, a, b, lbl) => qf[i] ? matchBox(s, qf[i], u, lbl) : projBox(pre(conf, a, b), lbl, u);
    return `<section class="cup-br" aria-label="NBA Cup knockout bracket">
      <div class="cup-col"><h4>EAST QUARTERFINALS</h4>${qbox(0, 'E', 0, 3, '1 VS 4')}${qbox(1, 'E', 1, 2, '2 VS 3')}</div>
      <div class="cup-col"><h4>EAST SEMIFINAL</h4>${matchBox(s, sf[0], u, SV)}</div>
      <div class="cup-col cup-fin"><h4>CHAMPIONSHIP</h4>${matchBox(s, fin[0], u, V)}${c.champion ? `<div class="cup-champ">${UI.logo(c.champion, 44)}<b>${esc(UI.teamName(c.champion).toUpperCase())}</b><small>NBA CUP CHAMPIONS</small></div>` : ''}</div>
      <div class="cup-col"><h4>WEST SEMIFINAL</h4>${matchBox(s, sf[1], u, SV)}</div>
      <div class="cup-col"><h4>WEST QUARTERFINALS</h4>${qbox(2, 'W', 0, 3, '1 VS 4')}${qbox(3, 'W', 1, 2, '2 VS 3')}</div>
    </section>`;
  }
  function projBox(p, label, u) {
    if (!p) return matchBox(null, null, u, label);
    return `<div class="cup-m proj"><small>${esc(label)} | IF IT ENDED TODAY</small><div class="cup-mr${p.away === u ? ' me' : ''}">${teamCell(p.away, u)}</div><div class="cup-mr${p.home === u ? ' me' : ''}">${teamCell(p.home, u)}</div></div>`;
  }
  function projected(s) { try { return window.CUP.qualifiers(s); } catch (e) { return null; } }

  function statusLine(s, u) {
    const c = s.cup, C = window.CUP;
    if (!u) return '';
    const gid = Object.keys(c.groups).find(k => c.groups[k].includes(u));
    if (c.stage === 'group') { const r = C.table(s, gid).find(x => x.abbr === u); return GN[gid] + ': ' + r.w + '-' + r.l + ', #' + r.rank + ' in the group' + (r.left ? ', ' + r.left + ' to play' : ''); }
    const q = c.qualified, me = q && ['E', 'W'].map(k => q[k].find(x => x.abbr === u)).find(Boolean);
    if (!me) return 'Out in group play';
    if (c.champion === u) return 'CUP CHAMPIONS';
    const lost = (c.ko || []).flat().map(m => C.koResult(s, m)).find(r => r && r.loser === u);
    return lost ? 'Out: lost to ' + lost.winner + ' ' + Math.max(lost.hs, lost.as) + '-' + Math.min(lost.hs, lost.as) : 'Still alive: #' + me.seed + ' seed in the ' + (q.E.includes(me) ? 'East' : 'West');
  }

  // the six group tables, also shown on the standings page (#/standings/cup)
  UI.cupGroupsHtml = function (s, u) {
    const c = s && s.cup; if (!c || !window.CUP) return '';
    return `<div class="cup-gs">${['EA', 'EB', 'EC', 'WA', 'WB', 'WC'].map(k => groupCard(s, k, u, c.qualified || null)).join('')}</div>`;
  };
  P.cup = function (app, arg) {
    if (!UI.canPlay() || !UI.state.game) { app.innerHTML = UI.empty('NO LEAGUE LOADED', 'Start an Association to play the NBA Cup.', '<div class="row-btns"><a class="btn btn-gold" href="#/new">PLAY THE ASSOCIATION</a></div>'); return; }
    const s = UI.state.season, u = UI.userTeam(), c = s && s.cup;
    if (!c) { app.innerHTML = UI.empty('NO NBA CUP THIS SEASON', 'The NBA Cup starts in 2023-24. It runs every November and December from then on.', '<div class="row-btns"><a class="btn" href="#/season">BACK</a></div>'); return; }
    const C = window.CUP, live = s.phase === 'regular' && UI.canPlay() && !UI.inOffseason();
    const nextDay = C.nextCupDay(s), nd = nextDay >= 0 ? s.days[nextDay] : null;
    const myNext = nd && nd.games.find(g => (g.cup || g.cupKO) && !g.played && (g.home === u || g.away === u));
    const stageDone = st => () => !s.cup || s.cup.stage !== st || UI.inOffseason();
    const btn = (id, label, gold) => `<button type="button" class="btn po-b${gold ? ' btn-gold' : ''}" id="${id}">${label}</button>`;
    let ctl = '';
    if (live && c.stage !== 'done' && nd) {
      ctl = `<div class="po-ctl" role="group" aria-label="Sim the NBA Cup">
        ${btn('cupNight', 'SIM TO NEXT CUP NIGHT (' + esc(short(nd.date).toUpperCase()) + ')', true)}
        ${myNext && nextDay === s.day && UI.pages.live ? '<a class="btn btn-gold po-b" href="#/live/watch">WATCH YOUR CUP GAME</a>' : ''}
        ${btn('cupStage', c.stage === 'group' ? 'SIM GROUP PLAY' : 'SIM THE ' + RN[c.stage])}
        ${btn('cupAll', 'SIM TO THE CHAMPION')}</div>`;
    }
    const mvp = c.mvp && UI.player(c.mvp);
    const champ = c.champion ? `<a class="po-cb" href="#/team/${esc(c.champion)}" style="--tc:${esc(UI.teamColor(c.champion))}">${UI.logo(c.champion, 40)}<span><small>${esc(UI.seasonLabel ? UI.seasonLabel(s.year) : s.year)} NBA CUP CHAMPIONS</small><b>${esc(UI.teamName(c.champion).toUpperCase())}</b></span>${mvp ? `<span class="po-cb-mvp"><small>CUP MVP</small><b>${esc(mvp.name)}</b></span>` : ''}</a>` : '';
    const st = statusLine(s, u);
    const view = arg === 'groups' || arg === 'knockouts' ? arg : c.stage === 'group' ? 'groups' : 'knockouts';
    app.innerHTML = `<div class="po-page cup-page">
      <section class="po-hero"${u ? ` style="--tc:${esc(UI.teamColor(u))}"` : ''}><div class="po-hk">${esc((s.year - 1) + '-' + String(s.year).slice(2))} NBA CUP</div><h1 class="po-rd">${RN[c.stage]}</h1>
      ${st ? `<div class="po-you">${u ? UI.logo(u, 30) : ''}<span>${esc(st)}</span></div>` : ''}</section>
      ${ctl}${champ}
      <nav class="tabs cup-tabs" aria-label="NBA Cup views"><a href="#/cup/groups" class="${view === 'groups' ? 'on' : ''}"${view === 'groups' ? ' aria-current="page"' : ''}>GROUPS</a><a href="#/cup/knockouts" class="${view === 'knockouts' ? 'on' : ''}"${view === 'knockouts' ? ' aria-current="page"' : ''}>KNOCKOUTS</a></nav>
      ${view === 'knockouts' ? bracket(s, u) + '<p class="cup-note muted">Quarterfinals and semifinals count in the standings. The championship does not, and every team still plays 82.</p>'
        : UI.cupGroupsHtml(s, u) + '<p class="cup-note muted">Group winners and the best runner-up in each conference reach the knockouts. Ties: head-to-head, then point differential, then points.</p>'}
    </div>`;
    const on = (id, fn) => { const b = UI.$('#' + id, app); if (b) b.addEventListener('click', fn); };
    on('cupNight', () => { const target = s.days[nextDay].date; UI.sim({ until: () => { const d = s.days[s.day]; return !d || d.date > target || UI.inOffseason(); } }); });
    on('cupStage', () => UI.sim({ until: stageDone(c.stage) }));
    on('cupAll', () => UI.sim({ until: () => !s.cup || s.cup.stage === 'done' || UI.inOffseason() }));
  };
  P.cup.navDesc = 'Groups, knockouts and the final';
})();
