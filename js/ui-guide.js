/* First-time guide, help sheet and keyboard shortcuts.

   Tour: the first time a new league opens the season hub (day 0 of the first regular season,
   state.settings.guideDone not set), four coach marks point at the real hub tiles. Skip or Done
   sets state.settings.guideDone = true and saves, so it never shows on its own again.
   Help: the "?" button in the top bar (or the ? key) opens a short help sheet that can replay the tour.
   Keys (laptop, ignored while typing): N next game, W week, M month (they press the hub's own sim
   buttons, so every question before a key date still comes up), R roster, T trades, F free agency,
   S standings, ? help. UI.guide = { start(force), help(), close() }. */
(function () {
  'use strict';
  const UI = window.UI;
  if (!UI) return;
  const P = UI.pages = UI.pages || {};
  const esc = UI.esc;

  const STEPS = [
    { sel: ['.hub-grid .mt-play'], title: 'PLAY', text: 'Sim one game or a week. ADVANCE TO... stops right before a key date: your next game, the Cup, the deadline, the playoffs.' },
    { sel: ['.hub-grid a.mtile[href^="#/team/"]', '.hub-grid a.mtile[href="#/manage"]'], title: 'ROSTER AND ROTATION', text: 'See your players and their ratings, then set starters, bench order and minutes. Auto rotation picks the best lineup for you.' },
    { sel: ['.hub-grid a.mtile[href="#/trade"]', '.hub-grid a.mtile[href="#/fa"]'], title: 'TRADES AND FREE AGENCY', text: 'Build trades with any team and sign unsigned players. Salaries have to fit the cap rules of the era.' },
    { sel: ['.cal', '.hub-news'], first: true, title: 'CALENDAR AND NEWS', text: 'The calendar counts down to the next key dates. League news and your team\'s headlines are at the bottom of this page.' }
  ];

  const g = () => UI.state.game;
  const settings = () => { const s = g(); if (!s) return null; if (!s.settings || typeof s.settings !== 'object') s.settings = { difficulty: 'normal' }; return s.settings; };
  const onHub = () => /^#\/season\/?$/.test(location.hash || '') && !!document.querySelector('#app .hub-grid');
  const modalOpen = () => { const m = document.getElementById('eventModal'); return !!m && !m.hidden; };
  const simBusy = () => { const o = document.getElementById('simOverlay'); return !!UI.simming || (!!o && !o.hidden); };

  // ---------- tour ----------
  let tour = null;   // { i, layer, spot, card }

  // The box around a step's tiles: all of them, or the first one found for a "first" step.
  function rectOf(step) {
    let r = null;
    for (const sel of step.sel) {
      const el = document.querySelector('#app ' + sel);
      const b = el && el.getBoundingClientRect();
      if (!b || (!b.width && !b.height)) continue;
      r = r ? { left: Math.min(r.left, b.left), top: Math.min(r.top, b.top), right: Math.max(r.right, b.right), bottom: Math.max(r.bottom, b.bottom) }
        : { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
      if (step.first) break;
    }
    return r;
  }
  const topH = () => { const t = document.querySelector('.topbar'); return t ? Math.max(0, t.getBoundingClientRect().bottom) : 0; };

  // Phones get the card as a bottom sheet; wider screens get a card beside, below or above the target.
  // Either way the card never sits on top of the highlighted tiles.
  const isPhone = () => document.documentElement.clientWidth <= 600;
  const GAP = 12;

  // Where the card goes for a target box, or null when no spot next to it fits on screen.
  function placeCard(box, cw, ch, vw, vh, head) {
    const midX = (box.left + box.right) / 2, midY = (box.top + box.bottom) / 2;
    const clampX = x => Math.max(16, Math.min(x, vw - cw - 16));
    const clampY = y => Math.max(head + 8, Math.min(y, vh - ch - 12));
    if (vh - box.bottom >= ch + GAP + 12) return { left: clampX(midX - cw / 2), top: box.bottom + GAP, side: 'below' };
    if (box.top - head >= ch + GAP + 8) return { left: clampX(midX - cw / 2), top: box.top - ch - GAP, side: 'above' };
    if (vw - box.right >= cw + GAP + 16) return { left: box.right + GAP, top: clampY(midY - ch / 2), side: 'right' };
    if (box.left >= cw + GAP + 16) return { left: box.left - cw - GAP, top: clampY(midY - ch / 2), side: 'left' };
    return null;
  }

  // Scrolls the step into view so the card has room: on a phone the target sits between the top bar
  // and the bottom sheet; on wider screens near the top (card below) or centered (card beside it).
  function scrollTo(step) {
    const r = rectOf(step);
    if (!r) return;
    const head = topH() + 12;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const cw = tour.card.offsetWidth || 360, ch = tour.card.offsetHeight || 200;
    const h = r.bottom - r.top;
    let y;
    if (isPhone()) {
      const room = vh - ch - head - 8;
      y = window.scrollY + r.top - head - Math.max(0, (room - h) / 2);
    } else {
      const room = vh - head;
      const side = Math.max(vw - r.right, r.left) >= cw + GAP + 16;
      if (h + ch + GAP + 24 <= room) y = window.scrollY + r.top - head;
      else if (side) y = window.scrollY + r.top - head - Math.max(0, (room - h) / 2);
      else y = window.scrollY + r.top - head;
    }
    window.scrollTo(0, Math.max(0, y));
  }

  function layout() {
    if (!tour) return;
    const step = STEPS[tour.i];
    const r = rectOf(step);
    const card = tour.card, spot = tour.spot;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const phone = isPhone();
    card.classList.toggle('gd-bottom', phone);
    const cw = card.offsetWidth, ch = card.offsetHeight;
    if (!r) {
      spot.hidden = true;
      card.style.left = phone ? '0px' : Math.max(16, (vw - cw) / 2) + 'px';
      card.style.top = phone ? (vh - ch) + 'px' : Math.max(16, (vh - ch) / 2) + 'px';
      return;
    }
    const pad = 6;
    const head = topH();
    const box = { left: Math.max(4, r.left - pad), top: Math.max(4, r.top - pad), right: Math.min(vw - 4, r.right + pad), bottom: Math.min(vh - 4, r.bottom + pad) };
    spot.hidden = false;
    Object.assign(spot.style, { left: box.left + 'px', top: box.top + 'px', width: Math.max(0, box.right - box.left) + 'px', height: Math.max(0, box.bottom - box.top) + 'px' });
    let pos;
    if (phone) pos = { left: 0, top: vh - ch, side: 'sheet' };
    // nothing fits beside it (a target taller than the screen): dock the card at the bottom
    else pos = placeCard(box, cw, ch, vw, vh, head) || { left: Math.max(16, Math.min((box.left + box.right) / 2 - cw / 2, vw - cw - 16)), top: vh - ch - 12, side: 'dock' };
    card.style.left = pos.left + 'px';
    card.style.top = pos.top + 'px';
    card.setAttribute('data-side', pos.side);
    card.classList.toggle('gd-below', pos.side === 'below');
  }

  function show(i) {
    if (!tour) return;
    // Skip steps whose tiles are not on the page.
    while (i < STEPS.length && !rectOf(STEPS[i]) && i < STEPS.length - 1) i++;
    tour.i = i;
    const step = STEPS[i];
    const last = i === STEPS.length - 1;
    tour.card.classList.toggle('gd-bottom', isPhone());
    tour.card.innerHTML = `<div class="gd-k">GETTING STARTED <span>${i + 1} OF ${STEPS.length}</span></div>
      <div class="gd-t" id="gdTitle">${esc(step.title)}</div>
      <p class="gd-p" id="gdText">${esc(step.text)}</p>
      ${last ? '<p class="gd-p gd-tip">Press the ? button at the top any time for help and keyboard shortcuts.</p>' : ''}
      <div class="gd-btns">${last ? '' : '<button type="button" class="btn btn-small" data-gd="skip">SKIP</button>'}<button type="button" class="btn btn-gold btn-small" data-gd="next">${last ? 'DONE' : 'NEXT'}</button></div>`;
    scrollTo(step);
    layout();
    requestAnimationFrame(layout);
    const nb = tour.card.querySelector('[data-gd="next"]');
    if (nb) nb.focus({ preventScroll: true });
  }

  function finish() {
    if (!tour) return;
    tour.layer.remove();
    window.removeEventListener('resize', onMove);
    window.removeEventListener('scroll', onMove, true);
    tour = null;
    const s = settings();
    if (s && !s.guideDone) { s.guideDone = true; if (UI.saveNow) UI.saveNow(); }
  }
  let raf = 0;
  function onMove() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; layout(); }); }

  function start(force) {
    if (tour) return;
    if (!g() || !g().season) return;
    if (!onHub()) { if (force) { location.hash = '#/season'; setTimeout(() => start(true), 120); } return; }
    closeHelp();
    const layer = document.createElement('div');
    layer.className = 'gd-layer';
    layer.innerHTML = '<div class="gd-spot"></div><div class="gd-card" role="dialog" aria-modal="true" aria-labelledby="gdTitle" aria-describedby="gdText"></div>';
    document.body.appendChild(layer);
    tour = { i: 0, layer, spot: layer.querySelector('.gd-spot'), card: layer.querySelector('.gd-card') };
    layer.addEventListener('click', e => {
      const b = e.target.closest('[data-gd]');
      if (!b) return;
      if (b.getAttribute('data-gd') === 'skip') finish();
      else if (tour.i >= STEPS.length - 1) finish();
      else show(tour.i + 1);
    });
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    show(0);
  }

  // First visit: a brand new league on the hub. Waits for any decision popup or sim to finish.
  function maybeAuto() {
    const s = settings();
    const st = g();
    if (!s || s.guideDone || tour || !st || !st.season) return;
    if (UI.inOffseason && UI.inOffseason()) return;
    if (UI.currentDay() !== 0 || (st.history && Array.isArray(st.history.seasons) && st.history.seasons.length)) return;
    let tries = 0;
    (function wait() {
      if (tour || s.guideDone || !onHub()) return;
      if ((modalOpen() || simBusy() || helpEl) && tries++ < 600) { setTimeout(wait, 300); return; }
      if (modalOpen() || simBusy()) return;
      start(false);
    })();
  }

  // The hub keeps its own drawing; the guide runs after it, and follows it when it redraws.
  if (typeof P.season === 'function' && !P.season.__guide) {
    const draw = P.season;
    const wrapped = function (app, arg) {
      const out = draw.apply(this, arguments);
      if (tour) requestAnimationFrame(layout);
      else setTimeout(maybeAuto, 350);
      return out;
    };
    Object.keys(draw).forEach(k => { wrapped[k] = draw[k]; });
    wrapped.__guide = true;
    P.season = wrapped;
  }
  // Leaving the hub ends the tour (without marking it done when it was started by hand).
  window.addEventListener('hashchange', () => { if (tour && !/^#\/season\/?$/.test(location.hash)) finish(); });

  // ---------- help sheet ----------
  const KEYS = [['N', 'Sim to your next game'], ['W', 'Sim a week'], ['M', 'Sim a month'], ['R', 'Your roster'], ['T', 'Trades'], ['F', 'Free agency'], ['S', 'Standings'], ['?', 'This help']];
  // The help text follows the screen you are on: Head to Head, Season Mode, or the Association.
  const ASSOC_HELP = `        <p>You run one NBA team. Sim games from the PLAY tile on the Season page, make trades and signings, and set your rotation. The sim stops for decisions that need you.</p>
        <h3>THE OFFSEASON</h3>
        <ol class="gd-steps">
          <li><b>Draft Lottery.</b> The teams that missed the playoffs draw for the top picks, with the real odds of the era.</li>
          <li><b>NBA Draft.</b> Two rounds. Make your picks, or sim past and the AI picks for you.</li>
          <li><b>Re-Signing.</b> Offer new deals to your players whose contracts are ending before they hit the market.</li>
          <li><b>Free Agency.</b> Sign unsigned players with your cap space and exceptions. Other teams bid too.</li>
          <li><b>Training Camp.</b> The last stop before opening night. Set your rotation for the new season.</li>
        </ol>
        <p class="muted">Press NEXT on the PLAY tile to move to the next step.</p>
        <h3>RATINGS</h3>
        <dl class="gd-dl">
          <dt>OVR</dt><dd>A player's overall rating today on the 2K13 scale, from 25 to 99. 80 and up is a star, 70s are starters and rotation players.</dd>
          <dt>TEAM OVR</dt><dd>The rating of the whole team, from its top eight players. The best players count the most. G League and overseas players are left out.</dd>
        </dl>
        <h3>KEYBOARD SHORTCUTS</h3>
        <ul class="gd-keys">__KEYS__</ul>
        <p class="muted">N, W and M work on the Season page and still ask before a key date. Keys do nothing while you type in a box.</p>`;
  const SEASON_HELP = `<p>Draft five players and see how they do. Nothing else matters: no bench, no injuries, no trades.</p>
        <h3>HOW IT WORKS</h3>
        <ol class="gd-steps">
          <li><b>Set it up.</b> Pick one real season or ALL TIME, and a team. All time is a snake draft against 29 AI teams, and you can switch seasons on or off (ALL, CLEAR or a decade).</li>
          <li><b>Draft your five.</b> Pick free from the pool, or spin the wheel for a team and take someone from it. Each spot wants a position, and a lineup with no big man gets hurt on the boards.</li>
          <li><b>Sim.</b> 82 games and the playoffs. Your five play all 48 minutes and never get hurt, so the stats get big.</li>
          <li><b>Share.</b> Your season card has your record, your five and their stats.</li>
        </ol>
        <h3>OPTIONS</h3>
        <dl class="gd-dl">
          <dt>SHOT CLOCK</dt><dd>24 seconds to make each pick, or OFF.</dd>
          <dt>SALARY CAP</dt><dd>Every player has a price. Spend your cap on five, and leave enough for the open spots.</dd>
          <dt>RATINGS</dt><dd>Turn ratings off to draft on names and instinct.</dd>
          <dt>INJURIES</dt><dd>Only affects the other teams, and only in a one season run.</dd>
        </dl>`;
  const VS_HELP = `<p>Two people draft five players each and play a series. Same device, or online with a room code.</p>
        <h3>HOW IT WORKS</h3>
        <ol class="gd-steps">
          <li><b>Start a room.</b> Share the code or link and your friend joins from their phone. Or play both sides on one device.</li>
          <li><b>Draft.</b> Every pick is a wheel spin, and you alternate. BLIND DRAFT hides what the other side picks until the end.</li>
          <li><b>Series.</b> Best of 3, 5 or 7. Both fives play all 48 minutes. Size matters: height decides boards and shots near the rim, and positions matter.</li>
          <li><b>Watch.</b> WATCH plays a game on both screens at once. Pause, play, speed and skip stay in sync.</li>
          <li><b>Box scores.</b> Every game has one, and the series box shows 3P%, steals, blocks and more. Your head to head record is kept between the two of you.</li>
        </ol>
        <h3>ONLINE</h3>
        <p>Online, moving the series on takes both of you: the first player to tap WATCH or SIM asks, and the other taps to agree. Head to Head is casual and never touches the ladder. For a game that counts, use Ranked.</p>
        <h3>OPTIONS</h3>
        <dl class="gd-dl">
          <dt>SEASONS</dt><dd>Switch seasons on or off by year or decade. Players only come from seasons that are on.</dd>
          <dt>SHOT CLOCK</dt><dd>24 seconds per pick, or OFF.</dd>
          <dt>SALARY CAP</dt><dd>Every player has a price. Stay under the cap for all five.</dd>
        </dl>`;
  const RANKED_HELP = `<p>Ranked is a ladder for the auction draft. You need an account.</p>
        <h3>A MATCH IN THREE STEPS</h3>
        <ol class="gd-steps">
          <li><b>Find a match.</b> You get the closest rating searching now. Press ready in the lobby.</li>
          <li><b>Bid.</b> Ten hidden players, $20 each, bids start at $1, 24 seconds a bid, five each.</li>
          <li><b>Play it out.</b> A best of 7 decides who climbs.</li>
        </ol>
        <h3>THE LADDER</h3>
        <p>Start at 1200, the bottom of Silver. Win to climb, lose to drop. Open THE RANKS for every range.</p>
        <h3>LEAVING</h3>
        <p>Disconnect and you have 90 seconds to rejoin. Miss it and you forfeit. The lobby is free to leave.</p>
        <h3>FRIENDS</h3>
        <p>Tap a name to see a profile and add a friend. Play friends in Head to Head: it is casual.</p>`;
  const DAILY_HELP = `<p>A solo auction against the house, with a new theme every day. No account needed.</p>
        <h3>A DAILY IN FOUR STEPS</h3>
        <ol class="gd-steps">
          <li><b>Read the theme.</b> A team, a season, a franchise, a decade, a draft class and more. All ten players come from it.</li>
          <li><b>Bid.</b> You and the house get $20 each. Bids start at $1, 24 seconds a bid, five players each.</li>
          <li><b>See your score.</b> Your five as a percentage of the best five in the pool. An account puts it on today's board.</li>
          <li><b>Come back tomorrow.</b> One try a day. Your streak counts days in a row on this device.</li>
        </ol>
        <h3>TIPS</h3>
        <ul class="gd-tips">
          <li>The best player is not always the best buy. Watch what is left in the pool.</li>
          <li>Save a few dollars for your last picks.</li>
          <li>Bid on a player you don't need to make the house pay more for him.</li>
        </ul>
        <h3>PRACTICE</h3>
        <p>Replay any past theme any time. It never touches the board or your streak. Today's theme opens tomorrow.</p>`;
  const CATAN_HELP = `<p>Court Builder is a board game for 2 to 4 players, online. Collect the five stars, build, and be first to the point goal.</p>
        <h3>THE STARS</h3>
        <dl class="gd-dl">
          <dt>LEBRON</dt><dd>Wood.</dd><dt>CURRY</dt><dd>Brick.</dd><dt>KD</dt><dd>Sheep.</dd><dt>HARDEN</dt><dd>Wheat.</dd><dt>WESTBROOK</dt><dd>Ore.</dd>
        </dl>
        <h3>A GAME IN FOUR STEPS</h3>
        <ol class="gd-steps">
          <li><b>Room.</b> Create one and share the code or link, or tap Play vs CPU. The host sets the rules and adds CPUs.</li>
          <li><b>Setup.</b> Each player places two jerseys and two passes. The second jersey pays out the tiles around it.</li>
          <li><b>Your turn.</b> Roll. Every tile with that number pays each jersey touching it (trophies pay double). Then build and trade.</li>
          <li><b>Win.</b> First to the point goal on their own turn wins.</li>
        </ol>
        <h3>BUILDING</h3>
        <dl class="gd-dl">
          <dt>PASS</dt><dd>LeBron + Curry. Builds your road.</dd>
          <dt>JERSEY</dt><dd>LeBron + Curry + KD + Harden. 1 point. Needs a pass next to it and no jersey one step away.</dd>
          <dt>TROPHY</dt><dd>2 Harden + 3 Westbrook. Upgrades a jersey. 2 points.</dd>
          <dt>PLAYBOOK</dt><dd>KD + Harden + Westbrook. A hidden card, played the turn after you buy it.</dd>
        </dl>
        <h3>A SEVEN</h3>
        <p>Anyone over the discard limit loses half their cards. Then the roller moves the Defender onto a tile (it stops that tile paying) and steals a card.</p>
        <h3>TRADING</h3>
        <p>Bank: 4 of one card for 1. A jersey on a port gives 3:1, or 2:1 for that star. Players: tap Trade, then Players, and make an offer. Others accept, decline or counter.</p>
        <h3>PLAYBOOK CARDS</h3>
        <dl class="gd-dl">
          <dt>TIMEOUT</dt><dd>Move the Defender and steal. Three played gets Most Timeouts, 2 points.</dd>
          <dt>FAST BREAK</dt><dd>Two free passes.</dd>
          <dt>DRAFT PICK</dt><dd>Take any 2 cards.</dd>
          <dt>TAKEOVER</dt><dd>Name a star. Every player hands you all of theirs.</dd>
          <dt>AWARDS</dt><dd>MVP, Rookie of the Year, 6th Man, DPOY, Finals MVP. 1 point each, kept hidden.</dd>
        </dl>
        <h3>BONUS POINTS</h3>
        <p>Longest pass chain of 5 or more: 2 points. Most Timeouts, 3 or more: 2 points. A rival jersey cuts your chain.</p>
        <h3>ROOM SETTINGS</h3>
        <p>3 to 4 players default to 10 points, discard over 7. 1v1 defaults to 15 points, discard over 9, friendly Defender on. The host can change points, dice (random or balanced), turn timer, friendly Defender (no robbing players with 2 points or less), CPU level, max players, map, starting cards, trading and playbook cards.</p>
        <h3>OFFLINE AND LEAVING</h3>
        <p>Locked your phone? Reopen the page and tap Rejoin. If the host goes quiet, the next player takes over and the host's seat becomes a CPU. Late joiners can spectate.</p>`;
  const HOME_HELP = `<p>Tap a tile on the main menu to start.</p>
        <h3>SEASON MODE</h3>
        <p>Draft five players from one season or from all of NBA history, then sim a full season. Your five play every minute and never get hurt.</p>
        <h3>HEAD TO HEAD</h3>
        <p>Draft against a friend, online with a room code or on one phone, and play a best of 3, 5 or 7 series. It is casual.</p>
        <h3>COURT BUILDER</h3>
        <p>A 2 to 4 player online board game with LeBron, Curry, KD, Harden and Westbrook. Build, trade and race to the point goal. CPUs fill empty seats.</p>
        <h3>RANKED</h3>
        <p>Find a match against another player, bid in an auction draft and climb the ladder from Bronze to Legend.</p>
        <h3>DAILY</h3>
        <p>A new theme every day. A solo auction against the house. No account needed.</p>
        <h3>TOURNAMENT</h3>
        <p>Four or eight friends draft and play a bracket, on one phone or each on their own.</p>
        <h3>THE ASSOCIATION</h3>
        <p>A full franchise: run one team through trades, free agency, drafts and many seasons, from 1946-47 to today.</p>
        <h3>MORE</h3>
        <dl class="gd-dl">
          <dt>CONTINUE / LOAD</dt><dd>Pick up an Association league where you left off.</dd>
          <dt>MENU</dt><dd>About, FAQ, Contact and the legal pages.</dd>
        </dl>
        <p class="muted">Open the ? on any mode for its own rules.</p>`;
  function modeOf() {
    const h = location.hash || '';
    if (/^#\/daily(\/|$)/.test(h)) return { tag: ': DAILY', body: DAILY_HELP, assoc: false };
    if (/^#\/(ranked|me|u)(\/|$)/.test(h)) return { tag: ': RANKED', body: RANKED_HELP, assoc: false };
    if (/^#\/catan(\/|$)/.test(h)) return { tag: ': COURT BUILDER', body: CATAN_HELP, assoc: false };
    if (/^#\/challenge\/vs/.test(h)) return { tag: ': HEAD TO HEAD', body: VS_HELP, assoc: false };
    if (/^#\/challenge/.test(h)) return { tag: ': SEASON MODE', body: SEASON_HELP, assoc: false };
    if (document.body.classList.contains('no-assoc-nav')) return { tag: '', body: HOME_HELP, assoc: false };
    return { tag: ': THE ASSOCIATION', body: ASSOC_HELP, assoc: true };
  }
  let helpEl = null;
  function closeHelp() {
    if (!helpEl) return;
    helpEl.remove();
    helpEl = null;
    const b = document.getElementById('gdHelpBtn');
    if (b) b.setAttribute('aria-expanded', 'false');
  }
  function help() {
    if (helpEl) { closeHelp(); return; }
    if (tour) finish();
    const mode = modeOf();
    const body = mode.assoc ? ASSOC_HELP.replace('__KEYS__', KEYS.map(([k, t]) => `<li><kbd>${esc(k)}</kbd><span>${esc(t)}</span></li>`).join('')) : mode.body;
    const el = document.createElement('div');
    el.className = 'gd-sheet';
    el.innerHTML = `<div class="gd-box" role="dialog" aria-modal="true" aria-labelledby="gdHelpTitle">
      <div class="gd-head"><span id="gdHelpTitle">HOW TO PLAY${mode.tag}</span><button type="button" class="gd-x" data-gh="close" aria-label="Close help">&times;</button></div>
      <div class="gd-body">
${body}
      </div>
      <div class="gd-foot">${g() && g().season ? '<button type="button" class="btn btn-small" data-gh="tour">SHOW TOUR</button>' : ''}<button type="button" class="btn btn-gold btn-small" data-gh="close">CLOSE</button></div>
    </div>`;
    document.body.appendChild(el);
    helpEl = el;
    const b = document.getElementById('gdHelpBtn');
    if (b) b.setAttribute('aria-expanded', 'true');
    el.addEventListener('click', e => {
      if (e.target === el) { closeHelp(); return; }
      const x = e.target.closest('[data-gh]');
      if (!x) return;
      const what = x.getAttribute('data-gh');
      closeHelp();
      if (what === 'tour') start(true);
    });
    const c = el.querySelector('.gd-foot [data-gh="close"]');
    if (c) c.focus({ preventScroll: true });
  }

  // "?" in the top bar, next to the team chip.
  function addButton() {
    if (document.getElementById('gdHelpBtn')) return;
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'gdHelpBtn';
    b.className = 'gd-help-btn';
    b.setAttribute('aria-label', 'Help and keyboard shortcuts');
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.title = 'Help and shortcuts (?)';
    b.textContent = '?';
    b.addEventListener('click', help);
    bar.insertBefore(b, document.getElementById('userchip'));
  }
  addButton();

  // ---------- keyboard ----------
  function hubButton(how) {
    const want = JSON.stringify(how);
    return Array.from(document.querySelectorAll('#app .mt-play .sim-btn[data-how]')).find(b => b.getAttribute('data-how') === want && !b.disabled) || null;
  }
  function press(b) { if (b && !b.disabled) { b.click(); return true; } return false; }
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    const key = e.key;
    if (tour) {
      if (key === 'Escape') { e.preventDefault(); finish(); }
      else if (key === 'ArrowRight' && !e.repeat) { e.preventDefault(); if (tour.i >= STEPS.length - 1) finish(); else show(tour.i + 1); }
      return;
    }
    if (helpEl) {
      if (key === 'Escape' || key === '?') { e.preventDefault(); closeHelp(); }
      return;
    }
    if (e.repeat || modalOpen()) return;
    if (key === '?') { e.preventDefault(); help(); return; }
    if (e.shiftKey || simBusy() || !g()) return;
    const k = key.length === 1 ? key.toLowerCase() : '';
    const go = h => { e.preventDefault(); if (location.hash !== h) location.hash = h; };
    if (k === 'n' || k === 'w' || k === 'm') {
      if (!onHub()) return;
      e.preventDefault();
      if (k === 'n') { if (!press(document.querySelector('#app .mt-play .sim-next')) && !press(document.getElementById('nextPhase'))) UI.toast('No game left for your team. Use SIM DAY or ADVANCE TO...'); }
      else if (!press(hubButton({ days: k === 'w' ? 7 : 30 }))) UI.toast(UI.inOffseason && UI.inOffseason() ? 'It is the offseason. Press NEXT on the PLAY tile.' : 'That sim is not available right now.');
      return;
    }
    if (k === 'r' && g().userTeam) go('#/team/' + encodeURIComponent(g().userTeam));
    else if (k === 't' && P.trade) go('#/trade');
    else if (k === 'f' && P.fa) go('#/fa');
    else if (k === 's' && P.standings) go('#/standings');
  });

  UI.guide = { start, help, close: () => { finish(); closeHelp(); } };
})();
