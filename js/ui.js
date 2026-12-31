// UI entry point: boot, hash router, header chrome and "not built yet" messages.
// Other modules add pages with UI.pages[name] = function (app, arg) { ... } in files loaded
// after this one; they get a route (#/name/arg) and a nav entry automatically.
(function () {
  'use strict';
  const UI = window.UI;
  const esc = UI.esc;

  UI.notBuilt = function (what) {
    if (what === 'data') {
      return UI.empty('LEAGUE DATA NOT BUILT YET',
        'The league file <code>data/league2012.js</code> has not loaded, so there are no teams or players to show yet. It is still being built. Try again soon, or open the site with <code>?stub=1</code> to use a small test league.',
        '<div class="row-btns"><a class="btn btn-gold" href="?stub=1#/home">OPEN WITH TEST DATA</a></div>');
    }
    const missing = [!UI.state.engine && 'js/engine.js', !UI.state.L && 'js/league.js'].filter(Boolean).map(f => '<code>' + f + '</code>').join(' and ');
    return UI.empty('SIM ENGINE NOT BUILT YET',
      'The game files ' + missing + ' have not loaded, so seasons cannot be played yet. Rosters and player cards still work.',
      '<div class="row-btns"><a class="btn" href="#/teams">ROSTERS</a><a class="btn" href="?stub=1#/home">OPEN WITH TEST DATA</a></div>');
  };

  // ---------- more games: our other sites, linked from the top-bar Menu and the main menu (each opens a new tab) ----------
  UI.MORE_GAMES = [{ name: 'NBA Mantle', url: 'https://nba-deployment.vercel.app', line: 'guess the mystery player from similarity scores' }];

  // ---------- back to the live screen ----------
  // After a pick, a bid, a spin or a sim: bring the active part of the page (the wheel, the bid, the court) into
  // view under the sticky top bar, instead of jumping to the top of the document. sels: CSS selectors, the first
  // visible match of each counts, and the block from the highest to the lowest is what we try to show. When it
  // fits on the screen, scroll only as far as needed (more of the page above stays in view); when it does not,
  // its top goes just under the top bar. Nothing found: the top of root (the #app element), never the guide.
  UI.LIVE_DRAFT = ['.vs-timer', '.vs-clock', '.ch-wheel', '.ch-landed', '.ch-ready', '.ch-filters', '.auc-turn', '.auc-card', '.auc-bid', '.auc-wait'];   // the wheel, the board, the bid
  UI.LIVE_SERIES = ['.vs-score', '.vs-acts', '.vs-glist > li:last-child'];   // the series score, the sim buttons, the newest game
  UI.toLive = function (root, sels, opt) {
    root = root || document.getElementById('app');
    if (!root) return;
    const o = opt || {};
    const vis = el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    const els = (sels || []).map(s => [...root.querySelectorAll(s)].find(vis)).filter(Boolean);
    const bar = document.querySelector('.topbar'), pos = bar ? getComputedStyle(bar).position : '';
    const top0 = bar && (pos === 'sticky' || pos === 'fixed') ? bar.getBoundingClientRect().height : 0, pad = 8;
    let y;
    if (!els.length) {
      y = root.getBoundingClientRect().top + window.scrollY - top0;
      if (window.scrollY < y) return;   // already at or above the screen: leave it
    } else {
      const rs = els.map(e => e.getBoundingClientRect());
      const t = Math.min.apply(null, rs.map(r => r.top)), b = Math.max.apply(null, rs.map(r => r.bottom));
      const yTop = window.scrollY + t - top0 - pad, yFit = window.scrollY + b - window.innerHeight + pad;
      y = o.top || b - t > window.innerHeight - top0 - 2 * pad ? yTop : Math.min(yTop, Math.max(window.scrollY < yTop ? yFit : yTop, 0));
      if (!o.top && t >= top0 && b <= window.innerHeight) return;   // already all in view: do not move the page under the thumb
    }
    window.scrollTo({ top: Math.max(0, Math.round(y)), behavior: o.smooth ? 'smooth' : 'auto' });
  };

  // ---------- navigation ----------
  // The top bar (index.html) holds five links: My Team, Schedule, Standings, Stats, League (plus Menu).
  // Every page is also in the grouped Menu (MENU below).
  const CORE = ['about', 'faq', 'contact', 'privacy', 'terms', 'disclaimer', 'home', 'new', 'continue', 'teams', 'team', 'player', 'season', 'game', 'standings', 'leaders', 'stats', 'league', 'playoffs', 'saves'];
  const MORE = [
    ['trade', 'Trades'], ['manage', 'Rotation'], ['draft', 'Draft'], ['league', 'League'], ['playoffs', 'Playoffs'],
    ['live', 'Watch Live'], ['saves', 'Saves'], ['challenge', 'Draft Challenge'], ['fantasy', 'Fantasy Draft'], ['commish', 'Commissioner']
  ];
  // Aliases and pages reached another way; never listed on their own.
  const SKIP = ['trades', 'myteam', 'gm', 'fa', 'freeagency', 'commissioner', 'news', 'awards', 'history', 'classes'];
  UI.extraPages = function () {
    const pages = UI.pages || {};
    const out = MORE.filter(([route]) => typeof pages[route] === 'function').map(([route, label]) => ({ route, label, desc: pages[route].navDesc || '' }));
    Object.keys(pages).forEach(route => {
      const fn = pages[route];
      if (typeof fn !== 'function' || fn.hidden || CORE.includes(route) || SKIP.includes(route) || out.some(x => x.route === route)) return;
      out.push({ route, label: fn.navLabel || route.replace(/^./, c => c.toUpperCase()), desc: fn.navDesc || '' });
    });
    return out;
  };
  // Every page, grouped. The menu opens as a panel under the top bar that fits the screen (it scrolls when the
  // window is short) and sits above the music bar; pages not grouped here land under MORE.
  // Every page, in five tabs (2K style): the main pages as big tiles, the rest as small links under them.
  // [title, primary, secondary]; pages not listed land under GAME.
  const MENU = [
    ['MY TEAM', [['team', 'Roster'], ['manage', 'Rotation'], ['trade', 'Trades'], ['fa', 'Free Agency'], ['draft', 'Draft'], ['finances', 'Finances']],
      [['progress', 'Progression'], ['rights', 'Draft Rights'], ['rookies', 'Rookies'], ['gleague', 'G League']]],
    ['SEASON', [['season', 'Season Home'], ['calendar', 'Calendar'], ['standings', 'Standings'], ['stats', 'Stats'], ['playoffs', 'Playoffs'], ['cup', 'NBA Cup']],
      [['leaders', 'Leaders'], ['allstar', 'All-Star'], ['live', 'Watch Live'], ['share', 'Share Season']]],
    ['LEAGUE', [['league', 'League Home'], ['news', 'News'], ['awards', 'Awards'], ['history', 'History'], ['records', 'Records'], ['history/franchise', 'Franchise History']],
      [['news/transactions', 'Transactions'], ['awardshow', 'Awards Show'], ['retirements', 'Retirements'], ['classes', 'Draft Classes'], ['top20', 'Top 20'], ['teams', 'All Teams']]],
    ['MODES', [['daily', 'Daily'], ['ranked', 'Ranked'], ['challenge/vs', 'Head to Head'], ['challenge/tournament', 'Tournament'], ['challenge', 'Season Mode']].concat(window.VAULT_RULES && window.VAULT_RULES.LAUNCHED ? [['vault', 'The Vault']] : []),
      [['new', 'New League'], ['challenge/tournament/online', 'Online Tournament'], ['fantasy', 'Fantasy Draft']].concat(UI.SHOW_HOTSHOT ? [['hotshot', 'Hot Shot']] : [])],
    ['GAME', [['home', 'Main Menu'], ['saves', 'Saves'], ['settings', 'Settings'], ['me', 'My Profile']], [['commish', 'Commissioner']]]
  ];
  const INFO = [['about', 'About'], ['faq', 'FAQ'], ['contact', 'Contact'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['disclaimer', 'Disclaimer']];
  let NM_TAB = null;
  function buildExtraNav() {
    const nav = document.getElementById('mainnav');
    nav.querySelectorAll('.nav-extra, .navmore').forEach(x => x.remove());
    const pages = UI.pages || {}, has = r => typeof pages[r.split('/')[0]] === 'function';
    const listed = {};
    const groups = MENU.map(([title, a, b]) => [title, a.filter(([r]) => has(r)), b.filter(([r]) => has(r))]).filter(g => g[1].length || g[2].length);
    groups.forEach(g => g[1].concat(g[2]).forEach(([r]) => { listed[r.split('/')[0]] = true; }));
    INFO.forEach(([r]) => { listed[r] = true; });
    const rest = UI.extraPages().filter(x => !listed[x.route] && x.route !== 'watch' && x.route !== 'u').map(x => [x.route, x.label]);
    if (rest.length) groups[groups.length - 1][2] = groups[groups.length - 1][2].concat(rest);
    const link = cls => ([r, l]) => `<a class="${cls}" href="#/${esc(r)}" data-nav="${esc(r.split('/')[0])}" role="menuitem">${esc(l)}</a>`;
    const more = document.createElement('details');
    more.className = 'navmore';
    more.innerHTML = `<summary>Menu</summary><div class="navmore-list nm2" role="menu">
      <div class="nm-tabs">${groups.map(([t]) => `<button type="button" class="nm-tab" data-grp="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      ${groups.map(([t, a, b]) => `<div class="nm-group" data-grp="${esc(t)}"><div class="nm-tiles">${a.map(link('nm-tile')).join('')}</div>${b.length ? `<div class="nm-sub">${b.map(link('nm-s')).join('')}</div>` : ''}</div>`).join('')}
      <div class="nm-more">MORE GAMES ${UI.MORE_GAMES.map(gm => `<a class="nm-i" href="${esc(gm.url)}" target="_blank" rel="noopener" role="menuitem"><b>${esc(gm.name)}</b>: ${esc(gm.line)}</a>`).join('')}</div>
      <div class="nm-foot">${INFO.filter(([r]) => has(r)).map(link('nm-i')).join('')}${window.SFX ? `<a href="#" class="nm-i" id="nmSfx" role="menuitem">Sound: ${window.SFX.on ? 'on' : 'off'}</a>` : ''}</div></div>`;
    const tabs = [...more.querySelectorAll('.nm-tab')], grps = [...more.querySelectorAll('.nm-group')];
    const show = t => { NM_TAB = t; tabs.forEach(b => b.classList.toggle('on', b.dataset.grp === t)); grps.forEach(gr => gr.classList.toggle('on', gr.dataset.grp === t)); };
    tabs.forEach(b => b.addEventListener('click', e => { e.preventDefault(); show(b.dataset.grp); }));
    // opening: the tab of the page you are on, else the last one used, else the first one shown
    const pick = () => {
      const vis = tabs.filter(b => getComputedStyle(b).display !== 'none').map(b => b.dataset.grp);
      const r = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home', a = more.querySelector('.nm-group a[data-nav="' + r.replace(/"/g, '') + '"]');
      const here = a && a.closest('.nm-group').dataset.grp;
      more.querySelectorAll('.nm-group a').forEach(x => x.classList.toggle('on', x.dataset.nav === r));
      show(vis.includes(here) ? here : vis.includes(NM_TAB) ? NM_TAB : vis[0]);
    };
    more.addEventListener('toggle', () => { if (more.open) pick(); });
    const nmSfx = more.querySelector('#nmSfx');
    if (nmSfx) nmSfx.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); window.SFX.set(!window.SFX.on); nmSfx.textContent = 'Sound: ' + (window.SFX.on ? 'on' : 'off'); });
    nav.appendChild(more);
    const place = () => {
      const bar = document.querySelector('.topbar'), list = more.querySelector('.navmore-list');
      if (bar && list) list.style.top = Math.round(bar.getBoundingClientRect().bottom) + 'px';
    };
    more.addEventListener('toggle', () => { place(); document.body.classList.toggle('menu-open', more.open); });
    window.addEventListener('resize', place);
    more.addEventListener('click', e => { if (e.target.closest('a')) more.open = false; });
    document.addEventListener('click', e => { if (!more.contains(e.target)) more.open = false; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') more.open = false; });
  }

  UI.updateChrome = function () {
    const chip = document.getElementById('userchip');
    const user = UI.userTeam();
    if (user && UI.state.season) {
      const d = UI.currentDate ? UI.currentDate() : null;
      let sub = UI.inOffseason && UI.inOffseason() ? (UI.PHASES[UI.state.game.phase] || '').toUpperCase() : d ? UI.dateLabel(d).toUpperCase() : 'DAY ' + (UI.currentDay() + 1);
      let hot = false, when = d ? UI.dateLabel(d) : '';
      // The current moment from the season calendar (js/ui-season.js): "TRADE DEADLINE IN 3 DAYS", "NBA DRAFT".
      try {
        const st = UI.seasonStatus ? UI.seasonStatus() : null;
        if (st && st.text) { sub = st.text; hot = !!st.hot; when = st.title || when; }
      } catch (e) { console.warn('Status chip failed', e); }
      const pend = UI.pendingEvents ? UI.pendingEvents() : 0;
      chip.innerHTML = `<a href="#/season" title="${esc(when ? when + ': ' : '')}${esc(sub)}. Back to your season.">${UI.logo(user, 30)}<span><b>${esc(user)} ${esc(UI.record(user))}</b><small class="chip-status${hot ? ' hot' : ''}">${esc(sub)}</small></span>${pend ? `<i class="chip-dot" title="${pend} decisions waiting">${pend}</i>` : ''}</a>`;
    } else chip.innerHTML = '';
    UI.updateNext();
  };

  // ---------- NEXT ----------
  // One gold button that always does the obvious next step (UI.nextAction in js/ui-season.js): the next
  // game, the awards show, the playoffs, the next offseason step. In the top bar on wide screens, a
  // sticky bar above the music bar on phones. N on the keyboard presses it.
  const NEXT_HIDDEN = ['new', 'live', 'fantasy', 'challenge',   // pages with their own flow
    'home', 'daily', 'ranked', 'top20', 'me', 'u', 'watch', 'about', 'faq', 'contact', 'privacy', 'terms', 'disclaimer'];   // and pages outside the Association
  function nextBtn() {
    let b = document.getElementById('nextBtn');
    if (b) return b;
    const bar = document.querySelector('.topbar');
    if (!bar) return null;
    b = document.createElement('button');
    b.type = 'button';
    b.id = 'nextBtn';
    b.className = 'next-btn';
    b.hidden = true;
    b.innerHTML = '<b class="nx-l"></b><i class="nx-ar" aria-hidden="true"></i>';
    b.addEventListener('click', () => UI.next());
    bar.insertBefore(b, document.getElementById('userchip'));
    return b;
  }
  UI.updateNext = function () {
    const b = nextBtn();
    if (!b) return;
    const page = (location.hash || '#/home').replace(/^#\/?/, '').split('/')[0] || 'home';
    let a = null;
    if (!NEXT_HIDDEN.includes(page) && !(UI.state && UI.state.game && UI.state.game.expansionDraft)) {   // no sim while an expansion draft is open
      try { a = typeof UI.nextAction === 'function' ? UI.nextAction() : null; } catch (e) { console.warn('NEXT button failed', e); a = null; }
    }
    b.hidden = !a;
    document.body.classList.toggle('has-next', !!a);
    // your next game: a WATCH button beside NEXT GAME, so watching it live is one tap from anywhere in the Association
    let wb = document.getElementById('watchBtn');
    if (!wb && b.parentNode) {
      wb = document.createElement('a'); wb.id = 'watchBtn'; wb.className = 'watch-btn'; wb.href = '#/live/watch';
      wb.innerHTML = '<i class="nx-ar" aria-hidden="true"></i>WATCH'; wb.title = 'Watch your next game live';
      b.parentNode.insertBefore(wb, b);
    }
    const watch = !!(a && a.watch && UI.pages && UI.pages.live);
    if (wb) wb.hidden = !watch;
    document.body.classList.toggle('has-watch', watch);
    if (a) {
      b.querySelector('.nx-l').textContent = a.label;
      b.title = a.title + ' (N)';
      b.setAttribute('aria-label', a.label + '. ' + a.title + '. Shortcut N.');
      b.setAttribute('data-kind', a.kind || 'sim');
      b.disabled = !!UI.simming;
    }
    fitTopbar();
  };
  // Wide screens: when the nav, NEXT and the team chip do not fit on one row, the nav gets a row of its own.
  function fitTopbar() {
    const body = document.body, nav = document.getElementById('mainnav');
    if (!nav) return;
    body.classList.remove('tb-tight');
    if (window.innerWidth > 900 && nav.scrollWidth > nav.clientWidth + 1) body.classList.add('tb-tight');
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTopbar).catch(() => {});
  let fitQueued = false;
  window.addEventListener('resize', () => { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitTopbar(); }); });
  UI.next = async function () {
    if (UI.simming || UI._nextBusy) return;
    let a = null;
    try { a = UI.nextAction ? UI.nextAction() : null; } catch (e) { console.warn('NEXT failed', e); }
    if (!a) return;
    UI._nextBusy = true;
    try { await a.run(); } catch (e) { console.warn('NEXT failed', e); UI.toast('That step failed: ' + (e && e.message ? e.message : e), 'error'); }
    finally { UI._nextBusy = false; }
    UI.updateNext();
  };
  // N presses NEXT on every page. This runs before js/ui-guide.js's keys, which skip a handled key.
  document.addEventListener('keydown', e => {
    if (e.key !== 'n' && e.key !== 'N') return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.isComposing) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    if (document.querySelector('.gd-layer, .gd-sheet') || document.body.classList.contains('ts-lock')) return;   // the guide's tour or help, a trade confirm
    const m = document.getElementById('eventModal');
    if (m && !m.hidden) return;
    const b = document.getElementById('nextBtn');
    if (!b || b.hidden) return;
    e.preventDefault();
    UI.next();
  });
  // Pages that change the state without a new route (a draft pick, a signing) refresh the label after a click.
  document.addEventListener('click', () => setTimeout(() => { if (!UI.simming) UI.updateNext(); }, 0));

  function setBanner() {
    const b = document.getElementById('banner');
    const msgs = [];
    if (window.__A13_STUB) msgs.push('Test mode: a two-team stub league and a fake engine are loaded (?stub=1).');
    else if (UI.state.league && !UI.canPlay()) msgs.push('The sim engine is not built yet. Rosters and player cards work; season play is waiting on it.');
    b.hidden = !msgs.length;
    b.textContent = msgs.join(' ');
  }

  const NAV = { new: 'home', continue: 'home', team: 'team', player: 'teams', game: 'season', leaders: 'stats', freeagency: 'fa', trades: 'trade', news: 'league', awards: 'league', history: 'league', classes: 'league', myteam: 'manage', gm: 'manage', commissioner: 'commish' };

  UI.route = function () {
    const app = document.getElementById('app');
    const parts = (location.hash || '#/home').replace(/^#\/?/, '').split('/');
    let page = parts[0] || 'home';
    const arg = parts.slice(1).join('/');
    if (page !== 'continue' && typeof (UI.pages || {})[page] !== 'function') page = 'home';
    // Expansion mode: until the expansion draft is done the league has no season for the new team, so its pages wait
    const g0 = UI.state && UI.state.game;
    if (g0 && g0.expansionDraft && !['expansion', 'home', 'saves', 'settings', 'new', 'daily', 'ranked', 'challenge', 'me', 'u', 'squad'].concat(UI.INFO_ROUTES || []).includes(page) && UI.pages.expansion) { location.replace('#/expansion'); return; }
    const guide = document.getElementById('homeGuide');
    if (guide) guide.hidden = page !== 'home';   // the reading guide sits under the main menu only, never under a game
    const navKey = NAV[page] || page;
    document.body.dataset.page = page + (arg ? '/' + arg : '');   // css/look.css gives each area its own accent color
    // the top links belong to the Association; the home screen, Season Mode, Head to Head and the info pages are bare
    document.body.classList.toggle('no-assoc-nav', ['home', 'challenge', 'new', 'saves', 'continue', 'ranked', 'daily', 'me', 'u', 'squad', 'catan', 'hotshot'].concat(UI.INFO_ROUTES || []).includes(page) || (!UI.state.game && ['teams', 'team', 'player'].includes(page)));
    UI.$$('#mainnav a').forEach(a => a.classList.toggle('on', a.getAttribute('data-nav') === navKey));
    const more = UI.$('#mainnav .navmore');
    if (more) more.classList.toggle('on', !UI.$(`#mainnav > a[data-nav="${navKey}"]`) && !!more.querySelector(`a[data-nav="${navKey}"]`));
    // Phones: keep the current tab visible in the scrolling nav.
    const nav = UI.$('#mainnav');
    const cur = UI.$('#mainnav > a.on') || (more && more.classList.contains('on') ? more : null);
    if (nav && cur && nav.scrollWidth > nav.clientWidth + 2) {
      const n = nav.getBoundingClientRect(), c = cur.getBoundingClientRect();
      if (c.left < n.left || c.right > n.right) nav.scrollLeft += c.left - n.left - 12;
    }

    if (!UI.state.league && !(UI.INFO_ROUTES || []).includes(page)) { app.innerHTML = UI.notBuilt('data'); return; }
    if (page === 'continue') { continueLatest(); return; }
    // no league: rosters, teams and players show the newest real season, loaded on first visit
    UI.viewNow = !UI.state.game && ['teams', 'team', 'player'].includes(page);
    // #/teams/1996 picks a season; it sticks for the team and player pages until another is picked
    if (UI.viewNow && page === 'teams' && /^\d{4}$/.test(arg)) UI.viewYear = UI.START_YEARS.some(y => y.year === +arg) ? +arg : null;
    const vy = UI.viewYear || UI.newestYear();
    if (UI.viewNow && vy !== 2013 && !(window.START_LEAGUES && window.START_LEAGUES[vy])) {
      app.innerHTML = UI.empty('LOADING ROSTERS', '', '');
      UI.loadStart(vy).then(() => UI.route(), () => { UI.viewYear = null; UI.route(); });
      return;
    }
    // viewing a real season with no league: career, awards and history tables must be that season's, not the 2012 base
    if (UI.viewNow && window.LEAGUE && window.LEAGUE.useStart) { try { window.LEAGUE.useStart(vy); } catch (e) { console.warn('useStart', e); } }
    let decoded = arg;
    try { decoded = decodeURIComponent(arg); } catch (e) { /* keep raw */ }
    try {
      UI.pages[page](app, decoded);
    } catch (e) {
      console.warn('Page failed', page, e);
      app.innerHTML = UI.empty('SOMETHING WENT WRONG', 'This page could not be drawn: ' + esc(e && e.message ? e.message : e), '<a class="btn" href="#/home">HOME</a>');
    }
    UI.updateNext();
  };

  async function continueLatest() {
    const latest = UI.saves.latest();
    if (!latest) { location.replace('#/home'); return; }
    if (UI.state.slot !== latest.slot || !UI.state.game) {
      document.getElementById('app').innerHTML = '<div class="loading">Loading your league...</div>';
      try { await UI.saves.load(latest.slot); } catch (e) { UI.toast('Could not load the save: ' + e.message, 'error'); location.replace('#/saves'); return; }
    }
    UI.updateChrome();
    location.replace('#/season');
  }

  let lastPage = null;
  function onHash() {
    const page = (location.hash || '#/home').replace(/^#\/?/, '').split('/')[0];
    UI.route();
    if (page !== lastPage || page === 'player' || page === 'team' || page === 'game') window.scrollTo(0, 0);
    lastPage = page;
  }

  async function boot() {
    UI.state.league = window.LEAGUE_2012 && Array.isArray(window.LEAGUE_2012.teams) ? window.LEAGUE_2012 : null;
    UI.state.engine = window.ENGINE && typeof window.ENGINE.simDays === 'function' ? window.ENGINE : null;
    UI.state.L = window.LEAGUE && typeof window.LEAGUE.newLeague === 'function' ? window.LEAGUE : null;
    setBanner();
    buildExtraNav();
    if (UI.state.league && UI.canPlay()) {
      const slot = UI.saves.activeSlot();
      if (slot && UI.saves.list().some(x => x.slot === slot && x.meta)) {
        document.getElementById('app').innerHTML = '<div class="loading">Loading your league...</div>';
        try { await UI.saves.load(slot); } catch (e) { console.warn('Could not restore the active save', e); }
      }
    }
    UI.updateChrome();
    // the top bar's real height (it wraps to two rows on phones), for anything that sticks just under it
    const tb = document.querySelector('.topbar');
    if (tb && 'ResizeObserver' in window) new ResizeObserver(() => document.documentElement.style.setProperty('--tb-h', tb.offsetHeight + 'px')).observe(tb);
    // a record or score (67-15, W 4-1, 94.0%) never breaks across two lines on a phone: any short leaf that is just one gets nowrap
    const SCORE = /^\s*(?:[WL]\s*)?\d{1,3}(?:\.\d+)?\s*-\s*\d{1,3}(?:\.\d+)?%?\s*$/;
    let nwQueued = false;
    const nwSweep = () => { nwQueued = false; const root = document.getElementById('app'); if (!root) return;
      root.querySelectorAll('b, strong, td, span, small, em, i, div, li').forEach(el => { if (el.childElementCount === 0 && el.textContent.length < 14 && SCORE.test(el.textContent)) el.style.whiteSpace = 'nowrap'; }); };
    const appEl = document.getElementById('app');
    if (appEl && 'MutationObserver' in window) new MutationObserver(() => { if (!nwQueued) { nwQueued = true; requestAnimationFrame(nwSweep); } }).observe(appEl, { childList: true, subtree: true });
    window.addEventListener('hashchange', onHash);
    // the name in the top left always lands on the top of the main menu, even when you are already on it
    const wm = document.querySelector('.wordmark');
    if (wm) wm.addEventListener('click', () => { if (/^(#\/?(home)?)?$/.test(location.hash)) window.scrollTo(0, 0); });
    if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#/home');
    onHash();
    if (UI.pendingEvents && UI.pendingEvents() && /^#\/season/.test(location.hash)) UI.showEvents();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
