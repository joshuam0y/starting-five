// #/expansion: the user protects players before an expansion draft (js/expansion.js). Real NBA rules from the 1995 and
// 2004 expansions: each team protects 8 players under contract, loses at most one, and the new teams pick until they
// have 14. Players left unchecked are exposed; with no list saved the GM protects the 8 most valuable.
(function () {
  'use strict';
  const UI = window.UI, P = UI.pages = UI.pages || {}, esc = UI.esc;
  P.expansion = function (app) {
    const g = UI.state.game, X = window.EXPANSION;
    const Y = g && X && X.nextDraftYear ? X.nextDraftYear(g) : null;
    if (!g || !X || !Y) { app.innerHTML = UI.header('EXPANSION DRAFT') + UI.empty('NO EXPANSION DRAFT COMING', 'When the league votes to expand, you protect 8 players here before the draft.', '<a class="btn" href="#/season">BACK</a>'); return; }
    const N = X.PROTECT || 8, list = X.protectable(g, Y);
    const saved = g.expansion && Array.isArray(g.expansion.userProtect) && g.expansion.userProtect.length ? g.expansion.userProtect : list.slice(0, N).map(p => p.id);
    const on = new Set(saved.filter(id => list.some(p => p.id === id)));
    const newTeams = g.expansion && g.expansion.pending2 ? g.expansion.pending2.teams.map(t => t.city + ' ' + t.name) : (X.TEAMS || []).map(t => t.city + ' ' + t.name);
    const draw = () => {
      app.innerHTML = UI.header('EXPANSION DRAFT', 'Protect ' + N + ' players. ' + esc(newTeams.join(' and ')) + ' pick from everyone else, and you lose at most one.') +
        `<div class="xp-bar"><b class="${on.size > N ? 'loss' : ''}">${on.size} OF ${N}</b> PROTECTED<span class="xp-save"><button type="button" class="btn btn-gold" id="xpSave"${on.size > N ? ' disabled' : ''}>SAVE MY LIST</button></span></div>
        <ul class="xp-list">${list.map(p => `<li class="${on.has(p.id) ? 'on' : ''}"><label><input type="checkbox" data-id="${esc(p.id)}"${on.has(p.id) ? ' checked' : ''}>
          <span class="xp-h">${UI.headshot(p)}</span><span class="xp-n"><b>${esc(p.name)}</b><small>${esc(p.pos || '')} | ${esc(p.age || '-')} yrs</small></span><span class="xp-o">${esc(p.ovr || '-')}</span><em>${on.has(p.id) ? 'PROTECTED' : 'EXPOSED'}</em></label></li>`).join('')}</ul>
        <p class="muted">Two-way players, players overseas and this summer's draft picks are exempt. Real NBA rules, 1995 and 2004 expansions.</p>`;
      app.querySelectorAll('input[data-id]').forEach(c => c.addEventListener('change', () => { if (c.checked) on.add(c.dataset.id); else on.delete(c.dataset.id); draw(); }));
      const b = UI.$('#xpSave', app);
      if (b) b.addEventListener('click', () => { g.expansion = g.expansion || {}; g.expansion.userProtect = Array.from(on); try { UI.saveNow ? UI.saveNow() : UI.bump && UI.bump(); } catch (e) { /* saved next time */ } UI.toast('Protected list saved.'); });
    };
    draw();
  };
  P.expansion.navDesc = 'Protect 8 players before an expansion draft';
})();
