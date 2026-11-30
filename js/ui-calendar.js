// #/calendar: the season as a month grid (2K style). Your games with the result or the matchup, NBA Cup nights,
// the trade deadline, All-Star, the play-in, the playoffs. Tap a day still to come to sim to the morning of it.
// UI.simTargets(): the "advance to" stops. Every one stops right BEFORE that day's games, never through them.
(function () {
  'use strict';
  const UI = window.UI, P = UI.pages = UI.pages || {}, esc = UI.esc;
  const MON = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const addD = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const today = () => { const s = UI.state.season, d = s && s.days && s.days[s.day]; return d ? d.date : null; };
  const mineIn = (d, u) => d && (d.games || []).some(x => !x.played && (x.home === u || x.away === u));

  // playoff days are put on the schedule only when they come up: put the next one there now, so the sim can stop before it
  function peek() {
    const s = UI.state.season, E = window.ENGINE;
    if (s && s.phase === 'playoffs' && s.day >= (s.days || []).length && E && E.schedulePlayoffDay) { try { E.schedulePlayoffDay(s); } catch (e) { /* the sim schedules it */ } }
  }
  // stop when this is true for the day that is up next (its games not played yet)
  function stopWhen(fn) {
    return { until: () => { peek(); const s = UI.state.season; if (!s || UI.inOffseason()) return true; const d = s.days[s.day]; return !!d && fn(d, s); } };
  }
  UI.simStopBefore = stopWhen;

  // -> [{ key, label, sub, how }] (how: for UI.sim; null: not possible now)
  UI.simTargets = function () {
    const g = UI.state.game, s = g && g.season;
    if (!s || UI.inOffseason()) return [];
    const u = g.userTeam, reg = s.phase === 'regular', cal = UI.seasonCalendar ? UI.seasonCalendar() : null, t = today();
    const out = [], add = (key, label, sub, how) => out.push({ key, label, sub, how });
    peek();
    const nextMine = UI.games().find(x => !x.played && (x.home === u || x.away === u));
    if (nextMine && nextMine.day > s.day) add('mine', 'YOUR NEXT GAME', (UI.cupTag(nextMine) ? 'NBA CUP | ' : '') + UI.gameDay(nextMine), stopWhen(d => mineIn(d, u)));
    const cupNext = reg && UI.games().find(x => !x.played && x.cup && (x.home === u || x.away === u) && x.day > s.day);
    if (cupNext && (!nextMine || cupNext.id !== nextMine.id)) add('cup', 'YOUR NEXT CUP GAME', UI.gameDay(cupNext), stopWhen(d => d.date >= cupNext.date));
    if (reg && s.cup && s.cup.stage === 'group') add('cupKO', 'NBA CUP KNOCKOUTS', 'Quarterfinals', stopWhen((d, z) => (d.games || []).some(x => x.cupKO && !x.played) || (z.cup && z.cup.stage === 'done')));
    if (reg && cal && cal.deadline && t && t < cal.deadline) add('deadline', 'TRADE DEADLINE', UI.dateLabel(cal.deadline).replace(/, \d{4}$/, ''), 'tradeDeadline');
    if (reg && cal && cal.allStar && t && t < cal.allStar) add('allStar', 'ALL-STAR BREAK', UI.dateLabel(cal.allStar).replace(/, \d{4}$/, ''), 'allStar');
    const pi = cal && cal.events.some(e => e.key === 'playIn');
    if (reg) add('post', pi ? 'PLAY-IN' : 'PLAYOFFS', 'After the last regular season game', 'endRegular');
    const poPending = s.phase === 'playoffs' && !(s.days || []).slice(s.day).some(d => d.playoff && !d.playIn && (d.games || []).length);
    if (pi && (reg || (s.phase === 'playoffs' && poPending))) add('playoffs', 'PLAYOFFS', 'Game 1 of the first round', stopWhen(d => d.playoff && !d.playIn && (d.games || []).some(x => !x.played && x.series)));
    if (s.phase !== 'done') add('end', 'END OF PLAYOFFS', 'The champion is crowned', 'endPlayoffs');
    return out;
  };
  UI.simToHtml = function () {
    return UI.simTargets().map(x => `<button type="button" class="btn sim-to" data-simto="${esc(x.key)}">${esc(x.label)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</button>`).join('');
  };
  UI.wireSimTo = function (root) {
    root.querySelectorAll('[data-simto]').forEach(b => b.addEventListener('click', () => {
      const x = UI.simTargets().find(y => y.key === b.dataset.simto);
      if (x && x.how) UI.sim(x.how);
    }));
  };

  // ---------- the month grid ----------
  let VIEW = null;   // 'YYYY-MM' on screen
  P.calendar = function (app, arg) {
    const g = UI.state.game, s = g && g.season;
    if (!s || !Array.isArray(s.days) || !s.days.length) { app.innerHTML = UI.empty('NO SEASON', 'Load an Association to see its calendar.', '<a class="btn" href="#/home">MAIN MENU</a>'); return; }
    const u = g.userTeam, cal = UI.seasonCalendar ? UI.seasonCalendar() : null, t = UI.inOffseason() ? null : today();
    const first = s.days[0].date, lastKnown = s.days[s.days.length - 1].date;
    const end = cal && cal.events ? cal.events.filter(e => e.date && !/draft|fa|camp/.test(e.key)).reduce((m, e) => (e.date > m ? e.date : m), lastKnown) : lastKnown;
    const months = []; for (let m = first.slice(0, 7); m <= end.slice(0, 7); m = addD(m + '-28', 5).slice(0, 7)) months.push(m);
    if (/^\d{4}-\d{2}$/.test(arg || '')) VIEW = arg;
    if (!VIEW || !months.includes(VIEW)) VIEW = (t || lastKnown).slice(0, 7);
    if (!months.includes(VIEW)) VIEW = months[months.length - 1];
    // what is on each date
    const games = {}, flags = {};
    UI.games().forEach(x => { if (x.date && (x.home === u || x.away === u)) (games[x.date] = games[x.date] || []).push(x); });
    const flag = (d, label, cls) => { if (d) (flags[d] = flags[d] || []).push({ label, cls }); };
    if (cal) cal.events.forEach(e => {
      const L = { opening: ['OPENING NIGHT', 'f-open'], cup: ['CUP FINAL', 'f-cup'], deadline: ['TRADE DEADLINE', 'f-dl'], allStar: ['ALL-STAR', 'f-as'], endRegular: ['LAST DAY', 'f-end'], playIn: ['PLAY-IN', 'f-po'], playoffs: ['PLAYOFFS', 'f-po'], finals: ['FINALS', 'f-fin'], draft: ['DRAFT', 'f-dr'] }[e.key];
      if (L && e.date) flag(e.date, L[0] + (e.approx ? '*' : ''), L[1]);
    });
    (s.days || []).forEach(d => { if ((d.games || []).some(x => x.cupKO === 'qf')) flag(d.date, 'CUP QF', 'f-cup'); if ((d.games || []).some(x => x.cupKO === 'sf')) flag(d.date, 'CUP SEMIS', 'f-cup'); });
    const [Y, M] = VIEW.split('-').map(Number), start = new Date(Date.UTC(Y, M - 1, 1)), lead = start.getUTCDay(), nDays = new Date(Date.UTC(Y, M, 0)).getUTCDate();
    const cells = [];
    for (let k = 0; k < lead; k++) cells.push('<div class="cl-d cl-pad"></div>');
    let wins = 0, losses = 0, left = 0;
    for (let day = 1; day <= nDays; day++) {
      const iso = VIEW + '-' + String(day).padStart(2, '0'), gs = games[iso] || [], fl = flags[iso] || [];
      const past = t ? iso < t : true, isT = iso === t;
      const body = gs.map(x => {
        const home = x.home === u, opp = home ? x.away : x.home, cup = x.cup || x.cupKO;
        let res = '';
        if (x.played) { const my = home ? x.hs : x.as, th = home ? x.as : x.hs, w = my > th; w ? wins++ : losses++; res = `<b class="${w ? 'w' : 'l'}">${w ? 'W' : 'L'} ${my}-${th}</b>`; }
        else { left++; res = `<b class="up">${x.playoff ? (x.gameNum ? 'G' + x.gameNum : 'PLAYOFFS') : x.cupKO ? 'CUP KO' : 'NEXT'}</b>`; }
        return `<a class="cl-g${cup ? ' cup' : ''}${x.playoff ? ' po' : ''}" href="#/game/${encodeURIComponent(x.id)}">${UI.logo(opp, 26)}<span>${home ? 'vs' : '@'} ${esc(opp)}</span>${res}${cup ? '<i class="cl-cup">CUP</i>' : ''}</a>`;
      }).join('');
      const canSim = t && iso > t && !UI.inOffseason();
      cells.push(`<div class="cl-d${past && !isT ? ' past' : ''}${isT ? ' today' : ''}${gs.length ? ' has' : ''}${canSim ? ' can' : ''}" data-date="${iso}"><div class="cl-n"><span>${day}</span>${isT ? '<em>TODAY</em>' : ''}</div>${fl.map(f => `<small class="cl-f ${f.cls}">${esc(f.label)}</small>`).join('')}${body}</div>`);
    }
    const i = months.indexOf(VIEW), prev = months[i - 1], next = months[i + 1];
    const targets = UI.simToHtml();
    app.innerHTML = `${UI.header(UI.seasonLabel(g.year) + ' CALENDAR', UI.teamName(u) + (t ? ' | Today: ' + UI.dateLabel(t) : ''))}
      <div class="cl-top"><a class="btn btn-small${prev ? '' : ' disabled'}" ${prev ? `href="#/calendar/${prev}"` : 'aria-disabled="true"'}>&lsaquo;</a>
        <div class="cl-m"><b>${MON[M - 1]} ${Y}</b><small>${wins + losses ? wins + '-' + losses + ' this month' : ''}${left ? (wins + losses ? ' | ' : '') + left + ' to play' : ''}</small></div>
        <a class="btn btn-small${next ? '' : ' disabled'}" ${next ? `href="#/calendar/${next}"` : 'aria-disabled="true"'}>&rsaquo;</a></div>
      <div class="cl-months">${months.map(m => `<a href="#/calendar/${m}" class="${m === VIEW ? 'on' : ''}">${MON[+m.slice(5) - 1].slice(0, 3)}</a>`).join('')}</div>
      <div class="cl-wk">${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cl-grid">${cells.join('')}</div>
      <p class="cl-key"><span><i class="k-cup"></i>NBA Cup</span><span><i class="k-po"></i>Playoffs</span><span><i class="k-t"></i>Today</span><span class="muted">Tap a day ahead to sim to that morning. * date not set yet</span></p>
      ${targets ? `${UI.header('ADVANCE TO', 'Stops right before tip-off, so you can set the rotation or watch.')}<div class="sim-to-list">${targets}</div>` : ''}`;
    UI.wireSimTo(app);
    app.querySelectorAll('.cl-d.can').forEach(c => c.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      const iso = c.dataset.date;
      UI.confirm({ title: 'SIM TO ' + UI.dateLabel(iso).toUpperCase() + '?', text: 'Stops that morning, before any game that day.', yes: 'SIM' }).then(ok => { if (ok) UI.sim(stopWhen(d => d.date >= iso)); });
    }));
  };
  P.calendar.navLabel = 'Calendar';
  P.calendar.navDesc = 'Month by month: your games, the Cup, the deadline, All-Star and the playoffs';
})();
