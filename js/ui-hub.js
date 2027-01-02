// Hub pages: main menu, new league team picker, rosters, team roster, player card, league menu,
// draft classes. Also the shared menu tiles and icons (UI.icon, UI.tile).
(function () {
  'use strict';
  const UI = window.UI;
  const P = UI.pages = UI.pages || {};
  const esc = UI.esc;

  const confs = () => {
    const seen = [];
    UI.teams().forEach(t => { if (t.conf && !seen.includes(t.conf)) seen.push(t.conf); });
    return seen.sort((a, b) => (a === 'East' ? -1 : b === 'East' ? 1 : a.localeCompare(b)));
  };

  // ---------- icons and tiles ----------
  // Simple line icons (24 by 24, drawn in currentColor) for the menu tiles.
  const ICONS = {
    ball: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3v18M5.6 5.6c2.6 2.6 2.6 10.2 0 12.8M18.4 5.6c-2.6 2.6-2.6 10.2 0 12.8',
    play: 'M7 4l13 8-13 8z',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.3 15.3L21 21',
    money: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM6 9v.01M18 15v.01',
    roster: 'M8 3L3 6l2 5 2-1v11h10V10l2 1 2-5-5-3c0 2-2 3-4 3s-4-1-4-3z',
    rotation: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
    trade: 'M4 8h15l-4-4M20 16H5l4 4',
    fa: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
    standings: 'M9 6h11M9 12h11M9 18h11M4 6h1.5M4 12h1.5M4 18h1.5',
    stats: 'M5 20V11M11 20V5M17 20v-6M3 20h18',
    draft: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6',
    league: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6',
    load: 'M3 6h6l2 2h10v11H3z',
    phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
    news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7M7 16h4',
    awards: 'M12 14a5 5 0 1 0 0-10a5 5 0 0 0 0 10zM8.5 13L7 21l5-3 5 3-1.5-8',
    history: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3 3',
    classes: 'M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3.5a4 4 0 0 1 0 7.5M22 21c0-3-2-5.5-4.5-6.5',
    playoffs: 'M3 5h5v4H3zM3 15h5v4H3zM8 7h3v10H8M11 12h4M15 10h6v4h-6z',
    moves: 'M4 7h16M4 12h11M4 17h7',
    live: 'M3 6h18v12H3zM8 21h8M10 9.5l5 2.5-5 2.5z',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2',
    teams: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z'
  };
  UI.icon = (name, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ICONS.ball}"/></svg>`;
  // A big menu tile: an icon and one label. opts: { sub, cls, disabled, attrs }
  UI.tile = function (href, icon, label, opts) {
    const o = opts || {};
    const dis = o.disabled;
    return `<a class="mtile${o.cls ? ' ' + o.cls : ''}${dis ? ' disabled' : ''}" href="${dis ? '#/home' : esc(href)}"${dis ? ' aria-disabled="true" tabindex="-1"' : ''}${o.attrs || ''}>
      ${o.tag ? `<span class="mt-tag">${esc(o.tag)}</span>` : ''}${icon ? `<span class="mt-ic">${UI.icon(icon)}</span>` : ''}<span class="mt-l">${esc(label)}</span>${o.sub ? `<span class="mt-s">${o.sub}</span>` : ''}${o.cta ? `<span class="mt-cta">${esc(o.cta)}</span>` : ''}</a>`;
  };

  // a mode on the menu: a small picture, the name, what you do in it, and what you need
  const J = (x, y, w, c, t, tc) => `<g transform="translate(${x} ${y}) scale(${w / 48})"><path fill="${c}" d="M11.5 2h6.2c.2 5 2.7 8 6.3 8s6.1-3 6.3-8h6.2c.1 7.5 2.3 12 7.5 14v27.5a2.5 2.5 0 0 1-2.5 2.5h-35A2.5 2.5 0 0 1 4 43.5V16c5.2-2 7.4-6.5 7.5-14z"/><text x="24" y="35" fill="${tc || '#16140f'}">${t}</text></g>`;
  const card5 = (x, y, r, c) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-15" y="-22" width="30" height="44" rx="4" fill="${c}" stroke="#16140f" stroke-width="2"/><circle cy="-5" r="6" fill="#16140f"/><path d="M-10 13a10 9 0 0 1 20 0z" fill="#16140f"/></g>`;
  const G = '#d4af37', G2 = '#e7c75a', GR = '#8f887a', phoneArt = (x, on) => `<rect x="${x}" y="22" width="24" height="42" rx="4" fill="none" stroke="${on ? G : GR}" stroke-width="3"/><path d="M${x + 9} 58h6" stroke="${on ? G : GR}" stroke-width="2.5"/>`;
  const ART = {
    money: J(4, 22, 40, GR, '$7') + J(76, 22, 40, G2, '$34') + J(34, 10, 52, G, '$58'),
    season: `<text x="60" y="52" font-size="40" fill="${G}">82-0</text><path d="M14 66h92" stroke="${GR}" stroke-width="4"/><path d="M14 66h92" stroke="${G}" stroke-width="4" stroke-dasharray="6 3.6"/>`,
    assoc: `<path d="M12 70V34h26V18h44v16h26v36z" fill="none" stroke="${G}" stroke-width="3"/><path d="M46 28h28M46 38h28M20 44h10M20 54h10M90 44h10M90 54h10" stroke="${GR}" stroke-width="4"/><path d="M52 70V50h16v20" fill="${G}"/><path d="M4 70h112" stroke="${G2}" stroke-width="3"/>`,
    vault: card5(34, 46, -16, '#b87b4b') + card5(86, 46, 16, '#c9c2b0') + card5(60, 40, 0, G),
    vs: J(4, 16, 46, G, 'YOU') + J(70, 16, 46, GR, 'P2') + `<text x="60" y="46" style="font-size:17px;stroke:#16140f;stroke-width:4px;paint-order:stroke" fill="#e45822">VS</text>`,
    ranked: `<path d="M30 66l30-16 30 16M30 50l30-16 30 16" fill="none" stroke="${GR}" stroke-width="6"/><path d="M30 34l30-16 30 16" fill="none" stroke="${G}" stroke-width="6"/>`,
    cup: phoneArt(6, 1) + phoneArt(90, 1) + `<path d="M46 20h28v10a14 14 0 0 1-28 0zM60 44v12M48 60h24" fill="none" stroke="${G}" stroke-width="3.5"/>`,
    pass: `<path d="M10 20h22v14h22M10 48h22V34M110 20H88v14H66M110 48H88V34" fill="none" stroke="${GR}" stroke-width="3"/>` + `<rect x="48" y="16" width="24" height="42" rx="4" fill="#1e1b14" stroke="${G}" stroke-width="3"/><path d="M57 52h6" stroke="${G}" stroke-width="2.5"/>`
  };
  const mode = (href, art, name, what, need, off) => `<a class="md${off ? ' disabled' : ''}" href="${off ? '#/home' : href}"${off ? ' aria-disabled="true" tabindex="-1"' : ''}><svg class="md-art" viewBox="0 0 120 80" aria-hidden="true">${ART[art] || ''}</svg><span class="md-b"><b>${esc(name)}</b><span>${esc(what)}</span><small>${need.map(x => `<i>${esc(x)}</i>`).join('')}</small></span></a>`;

  // ---------- Main menu ----------
  // One-day holiday looks, on the Pacific date (the Auction Daily's day): a line under the logo and warm colors (css/style.css html.tg)
  const HOLIDAYS = { '2026-11-26': ['tg', '\u{1F983} HAPPY THANKSGIVING \u{1F342}'] };
  function holiday() {
    let d = ''; try { d = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); } catch (e) { return ''; }
    const h = HOLIDAYS[d];
    Object.values(HOLIDAYS).forEach(x => document.documentElement.classList.toggle(x[0], !!h && h[0] === x[0]));
    return h ? h[1] : '';
  }
  UI.SHOW_HOTSHOT = false;   // Hot Shot is off the menus for now; its route and room codes still work. true brings it back
  P.budget = function () { location.replace('budget-ball/'); };   // its own page: tools/build-budget-ball.mjs
  P.budget.navLabel = 'Budget Ball';
  P.home = function (app) {
    const latest = UI.saves.latest();
    const engineOk = UI.canPlay();
    const m = latest && latest.meta;
    const cont = m
      ? UI.tile('#/continue', null, 'CONTINUE', { cls: 'mt-continue', sub: `<span class="mt-team">${UI.logo(m.userTeam, 44)}<span><b>${esc(UI.teamName(m.userTeam))}</b><small>${esc(m.record || '0-0')}${m.year ? ' | ' + esc(UI.seasonLabel(m.year)) : ''}</small></span></span>`, disabled: !engineOk })
      : UI.tile('#/continue', 'play', 'CONTINUE', { cls: 'mt-continue', sub: 'No saved league yet', disabled: true });
    // the two daily games. The Auction Daily is always first. Once it is played, the Daily Mantle under it grows until it is played too
    const mt = UI.mantle ? UI.mantle.today() : {}, dd = UI.ranked && UI.ranked.dailyToday ? UI.ranked.dailyToday() : null, mantleNext = !!(dd && dd.done && !mt.done);
    const dailyTile = UI.tile('#/daily', 'calendar', 'AUCTION DAILY', { cls: 'mt-hero mt-versus mt-ranked mt-hot mt-daily mt-feat mt-play', attrs: ' data-cta="home"', disabled: !engineOk, tag: 'NEW EVERY DAY', cta: UI.ranked && UI.ranked.dailyToday && UI.ranked.dailyToday().done ? 'SEE THE BOARD' : "PLAY TODAY'S AUCTION DAILY", sub: (() => { const d = UI.ranked && UI.ranked.dailyToday ? UI.ranked.dailyToday() : null; if (!d) return 'A NEW THEME EVERY DAY'; return d.done ? 'DONE' + (d.n ? ' | STREAK ' + d.n : '') + ' | ' + d.info.title : 'TEN PLAYERS. TWENTY DOLLARS. BEAT THE HOUSE.<br>TODAY: ' + d.info.title + (d.n ? ' | STREAK ' + d.n : ''); })() });
    const mantleTile = UI.tile('#/mantle', 'search', mantleNext ? 'DAILY MANTLE' : 'MANTLE', { cls: 'mt-hero mt-versus mt-hot' + (mt.done ? '' : ' mt-daily mt-feat'), tag: mantleNext ? 'UP NEXT' : 'NEW EVERY DAY', cta: mt.done ? '' : mt.guesses ? 'KEEP GOING' : 'PLAY THE DAILY MANTLE',
      sub: mt.done ? 'DONE' + (mt.n > 1 ? ' | STREAK ' + mt.n : '') + ' | NEW PLAYER TOMORROW' : mt.guesses ? mt.guesses + (mt.guesses === 1 ? ' GUESS' : ' GUESSES') + ' SO FAR' : mantleNext ? 'YOUR DAILY IS DONE. NOW GUESS THE HIDDEN PLAYER' : 'GUESS THE HIDDEN PLAYER' });
    app.innerHTML = `
      <section class="mm">
        <div class="mm-brand"><span class="mm-2k">STARTING</span><span class="mm-a">FIVE</span></div>
        ${holiday() ? `<div class="mm-holiday">${holiday()}</div><div class="mm-leaves" aria-hidden="true">${['\u{1F342}', '\u{1F341}', '\u{1F342}', '\u{1F343}', '\u{1F341}', '\u{1F342}', '\u{1F341}'].map((l, i) => `<i style="--x:${[6, 22, 38, 55, 70, 84, 94][i]}%;--d:${[9, 12, 10, 13, 11, 9.5, 12.5][i]}s;--w:${[0, 3, 6, 1.5, 4.5, 7, 2.5][i]}s">${l}</i>`).join('')}</div>` : ''}
        <div class="mm-install" id="mmInstall">${UI.installButton ? UI.installButton() : ''}</div>
        <div class="mm-k">${m && m.year ? 'THE ' + esc(UI.seasonLabel(m.year)) + ' NBA SEASON' : 'EVERY SEASON FROM 1946-47 TO 2026-27'}</div>
        <h2 class="mm-h">PLAY TODAY<small>New at midnight Pacific. The same for everybody.</small></h2>
        <div class="mm-grid mm-today">${dailyTile + mantleTile.replace('</a>', `<svg class="mt-art" viewBox="0 0 190 70" aria-hidden="true">${J(0, 10, 50, '#4a80b3', '12', '#fff') + J(44, 6, 54, '#e2a63a', '38') + J(92, 4, 56, '#dc4a24', '71', '#fff') + J(136, 0, 60, G, '?')}</svg></a>`)}</div>
        <h2 class="mm-h">BUILD A TEAM<small>On your own, at your own speed.</small></h2>
        <div class="mm-modes">
          ${m ? `<div class="mm-cont">${cont}</div>` : ''}
          ${mode('budget-ball/', 'money', 'BUDGET BALL', 'You have $140 for five real players. Buy a team, play the season, win the title.', ['1 PLAYER', 'NO ACCOUNT'])}
          ${mode('#/challenge', 'season', 'SEASON MODE', 'Pick any five players in history and see how many of 82 games they win.', ['1 PLAYER', 'NO ACCOUNT'], !engineOk)}
          ${mode('#/new', 'assoc', 'THE ASSOCIATION', 'Run a whole NBA team for years: trades, the draft, contracts, the playoffs.', ['1 PLAYER', 'NO ACCOUNT', 'SAVES ON THIS DEVICE'], !engineOk)}
          ${window.VAULT_RULES && window.VAULT_RULES.LAUNCHED ? mode('#/vault', 'vault', 'THE VAULT', 'Open packs, collect player cards and play them in short four quarter games.', ['1 PLAYER', 'FREE ACCOUNT']) : ''}
        </div>
        <h2 class="mm-h">PLAY WITH FRIENDS<small>Or against anybody online.</small></h2>
        <div class="mm-modes">
          ${mode('#/challenge/vs', 'vs', 'HEAD TO HEAD', 'You and a friend each draft five. Then the two teams play a series.', ['2 PLAYERS', 'ONE PHONE OR ONLINE'], !engineOk)}
          ${mode('#/ranked', 'ranked', 'RANKED', 'Bid against a player near your level. Win to climb from Bronze to Legend.', ['2 PLAYERS', 'FREE ACCOUNT'], !engineOk)}
          ${mode('#/challenge/tournament/online', 'cup', 'ONLINE TOURNAMENT', 'Everybody drafts on their own phone. One bracket, one champion.', ['4 OR 8 PLAYERS', 'ROOM CODE'], !engineOk)}
          ${mode('#/challenge/tournament', 'pass', 'TOURNAMENT', 'The same bracket on one phone. Pass it around. The computer fills empty teams.', ['1 TO 8 PLAYERS', 'ONE PHONE'], !engineOk)}
          ${UI.SHOW_HOTSHOT && UI.pages.hotshot ? mode('#/hotshot', 'vs', 'HOT SHOT', 'Name a player, pass the ball.', ['FRIENDS']) : ''}
        </div>
        <h2 class="mm-h">MORE</h2>
        <div class="mm-links"><a href="#/saves">${UI.icon('load')}<span>SAVED GAMES</span></a><a href="#/top20">${UI.icon('awards')}<span>TOP 20 PLAYERS</span></a><a href="#/teams">${UI.icon('teams')}<span>TEAM ROSTERS</span></a><a href="how-to-play/">${UI.icon('news')}<span>HOW TO PLAY</span></a><a class="mm-app" href="install/">${UI.icon('phone')}<span>PUT IT ON YOUR PHONE</span></a></div>
        <form class="mm-join" id="mmJoin" autocomplete="off"><label for="mmCode">HAVE A CODE?</label><input id="mmCode" maxlength="5" placeholder="ROOM CODE" autocapitalize="characters" spellcheck="false"><button type="submit" class="btn btn-gold btn-small">JOIN</button></form>
        <nav class="mm-foot" aria-label="About and legal">${UI.infoLinks ? UI.infoLinks() : ''}</nav>
        ${window.SFX || window.THEME ? `<div class="mm-sfx">${window.SFX ? `<button type="button" class="btn btn-small" id="mmSfx">SOUND EFFECTS: ${window.SFX.on ? 'ON' : 'OFF'}</button>` : ''}${window.THEME ? `<button type="button" class="btn btn-small" id="mmTheme">LIGHT MODE: ${window.THEME.get() === 'light' ? 'ON' : 'OFF'}</button>` : ''}</div>` : ''}
      </section>`;
    // one place to join any online room: a tournament code starts with T, anything else is Head to Head
    const jf = UI.$('#mmJoin', app);
    if (jf) jf.addEventListener('submit', e => {
      e.preventDefault();
      const c = UI.$('#mmCode', app).value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c.length !== 5) { UI.toast('A room code has five letters and numbers.'); return; }
      location.hash = c[0] === 'T' ? '#/challenge/tournament/join/' + c : c[0] === 'H' ? '#/hotshot/' + c : '#/challenge/vs/join/' + c;
    });
    const sfxB = UI.$('#mmSfx', app); if (sfxB) sfxB.addEventListener('click', () => { window.SFX.set(!window.SFX.on); sfxB.textContent = 'SOUND EFFECTS: ' + (window.SFX.on ? 'ON' : 'OFF'); });
    const thB = UI.$('#mmTheme', app);
    const thLabel = () => { if (thB) thB.textContent = 'LIGHT MODE: ' + (window.THEME.get() === 'light' ? 'ON' : 'OFF'); };
    if (thB) thB.addEventListener('click', () => { window.THEME.set(window.THEME.get() === 'light' ? 'dark' : 'light'); thLabel(); });
    // launch cards wait until this visitor has finished an Auction Daily: a first visit gets the menu, nothing over it
    const finishedDaily = () => { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^a13-rk-d-\d{4}-/.test(k) && !/-rv$/.test(k) && (JSON.parse(localStorage.getItem(k)) || {}).fin) return true; } } catch (e) { /* private mode */ } return false; };
    const promo = finishedDaily() && !/^#\/daily/.test(location.hash);
    // one-time card for the Vault launch
    if (promo && UI.introCard && window.VAULT_RULES && window.VAULT_RULES.LAUNCHED) {
      const vt = (l, gold) => `<span class="ic-tile${gold ? ' hot' : ''}"><b>${l}</b></span>`;
      UI.introCard({
        key: 'the-vault', kicker: 'NEW', title: 'THE VAULT',
        text: 'Collect player cards, build your five, play four quarters, flip the board. Free, with a team to start.',
        preview: `<div class="ic-mock">${vt('COLLECT', true)}${vt('BUILD')}${vt('PLAY')}</div>`,
        primary: { label: 'OPEN THE VAULT', fn: () => { location.hash = '#/vault'; } }
      });
    }
    // one-time card for the light mode launch (skipped when already in light mode)
    if (promo && thB && UI.introCard && window.THEME.get() !== 'light') {
      const tile = (l, gold) => `<span class="ic-tile${gold ? ' hot' : ''}"><b>${l}</b></span>`;
      UI.introCard({
        key: 'light-mode', kicker: 'NEW', title: 'LIGHT MODE',
        text: 'A cream page with dark ink. Easier to read in the sun. Switch any time at the bottom of the menu.',
        preview: `<div class="ic-mock" data-theme="light">${tile('DAILY', true)}${tile('RANKED')}${tile('HEAD TO HEAD')}</div>`,
        primary: { label: 'TRY LIGHT MODE', fn: () => { window.THEME.set('light'); thLabel(); } }
      });
    }
  };


  // ---------- the version, on every screen: the cache this copy runs from against the newest one on the server; when they differ, one tap clears the old copy ----------
  (function () {
    let last = 0;
    const f = n => (n / 100).toFixed(2);
    async function paint() {
      const el = document.getElementById('appVer'); if (!el) return;
      last = Date.now();
      let run = 0, live = 0;
      try { run = (await caches.keys()).filter(k => /^2k13-v\d+$/.test(k)).map(k => +k.slice(6)).sort((a, b) => b - a)[0] || 0; } catch (e) { /* no cache API */ }
      try { const t = await (await fetch('sw.js', { cache: 'no-store' })).text(); live = +((t.match(/CACHE = '2k13-v(\d+)'/) || [])[1]) || 0; } catch (e) { /* offline */ }
      if (!run && !live) return;
      el.innerHTML = run && live && run < live
        ? 'VERSION ' + f(run) + ' | NEWEST ' + f(live) + ' <button type="button" class="btn btn-small btn-gold" id="appUpd">UPDATE NOW</button>'
        : 'VERSION ' + f(run || live);
      // tap the version: what changed in the last five updates (js/whats-new.js)
      if (window.WHATS_NEW && window.WHATS_NEW.length) el.insertAdjacentHTML('beforeend', ' <button type="button" class="app-new" id="appNew">WHAT\'S NEW</button>');
      if (window.socialHtml) el.insertAdjacentHTML('beforeend', window.socialHtml('app-soc') + '<div class="mm-foot">Made by <a href="https://joshuamoy.com/" target="_blank" rel="noopener">Joshua Moy</a></div>');
      const nw = document.getElementById('appNew');
      if (nw) nw.addEventListener('click', () => {
        const list = window.WHATS_NEW.slice(0, 5).map(x => `<li><b>${f(x.v)}</b><span>${UI.esc(x.t)}</span></li>`).join('');
        UI.choose({ title: "WHAT'S NEW", html: '<ul class="wn-list">' + list + '</ul>', buttons: [{ value: 'ok', label: 'NICE', gold: true }] });
      });
      const b = document.getElementById('appUpd');
      if (b) b.addEventListener('click', async () => {
        b.disabled = true; b.textContent = 'UPDATING...';
        try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.unregister())); (await caches.keys()).forEach(k => caches.delete(k)); } catch (e) { /* reload anyway */ }
        location.reload();
      });
    }
    paint();
    window.addEventListener('hashchange', () => { if (Date.now() - last > 60000) paint(); });   // look again at most once a minute
  })();

  // ---------- shared helpers: positions, best lineup, needs, payroll, player search ----------
  const SLOTS = ['PG', 'SG', 'SF', 'PF', 'C'];
  const posLabel = p => (window.POSITIONS ? window.POSITIONS.label(p) : (p.pos || '-'));
  const posPair = p => { if (window.POSITIONS) { const o = window.POSITIONS.of(p); return [o.pos, o.pos2]; } return [p.pos, p.pos]; };
  UI.posLabel = posLabel;
  const available = p => !UI.injuryOf(p) && !p.gleague && !(p.stashedUntil && UI.state.game && p.stashedUntil > UI.state.game.year);
  const byOvr = (a, b) => (b.ovr || 0) - (a.ovr || 0);
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const W8 = [1.6, 1.4, 1.3, 1.2, 1.1, 0.8, 0.7, 0.6];
  // TEAM OVR from a sorted roster (same weights as UI.teamOvr).
  const ovrFrom = list => {
    const r = list.slice(0, 8);
    if (!r.length) return 0;
    let s = 0, ws = 0;
    r.forEach((p, i) => { s += (p.ovr || 0) * W8[i]; ws += W8[i]; });
    return Math.round(s / ws);
  };
  // Where a team stands is relative: its rating against every other team in the league that season (rank and how far ahead or
  // behind the average), and how old the core is. A 76 is a contender in a weak 1950s league and a rebuild now.
  // list: [{ abbr, ovr, age, star }] -> { abbr: { tier, dir: 'contend' | 'neutral' | 'rebuild', pct } }
  UI.teamTiers = function (list) {
    const n = list.length, out = {};
    if (!n) return out;
    const sorted = list.slice().sort((a, b) => b.ovr - a.ovr);
    const mean = sorted.reduce((s, x) => s + x.ovr, 0) / n, sd = Math.sqrt(sorted.reduce((s, x) => s + (x.ovr - mean) * (x.ovr - mean), 0) / n) || 1;
    sorted.forEach((x, i) => {
      const pct = n > 1 ? 1 - i / (n - 1) : 1, z = (x.ovr - mean) / sd, age = x.age || 27;
      let tier;
      if (pct >= 0.9 && z >= 0.9) tier = 'Title favorite';
      else if (pct >= 0.72) tier = age >= 30 ? 'Aging contender' : 'Contender';
      else if (pct >= 0.55) tier = age <= 25 ? 'Rising' : 'Playoff team';
      else if (pct >= 0.38) tier = age >= 29.5 ? 'Declining' : age <= 24.8 ? 'Young core' : 'Bubble team';
      else if (pct >= 0.16) tier = age <= 25.5 ? 'Building' : age >= 29 ? 'Declining' : 'Retooling';
      else tier = 'Rebuild';
      const dir = pct >= 0.72 || (pct >= 0.58 && (x.star || 0) >= 88) ? 'contend' : pct <= 0.28 || (pct <= 0.45 && age >= 29.5) ? 'rebuild' : 'neutral';
      out[x.abbr] = { tier, dir, pct };
    });
    return out;
  };
  UI.teamTier = o => (o >= 81 ? 'Contender' : o >= 77 ? 'Playoff team' : 'Rebuild');   // old fixed cut-offs, kept for anything that only has a rating

  // Best starting five: one player per slot, highest total OVR, small penalties for playing off
  // the listed positions (secondary 1, next door 6, further 12+). Healthy players only when possible.
  UI.bestLineup = function (players) {
    let pool = players.filter(available);
    if (pool.length < 5) pool = players.slice();
    pool = pool.slice().sort(byOvr).slice(0, 10);
    const fit = (p, slot) => {
      const [a, b] = posPair(p);
      if (a === slot) return 0;
      if (b === slot) return 1;
      const d = Math.abs(SLOTS.indexOf(a) - SLOTS.indexOf(slot));
      return d <= 1 ? 6 : 12 + d * 4;
    };
    let best = null, top = -Infinity;
    const used = pool.map(() => false), pick = [];
    (function dfs(i, score) {
      if (i === SLOTS.length || i === pool.length) {
        if (i === SLOTS.length && score > top) { top = score; best = pick.slice(); }
        return;
      }
      for (let j = 0; j < pool.length; j++) {
        if (used[j]) continue;
        used[j] = true; pick.push(pool[j]);
        dfs(i + 1, score + (pool[j].ovr || 0) - fit(pool[j], SLOTS[i]));
        pick.pop(); used[j] = false;
      }
    })(0, 0);
    if (!best) best = pool.slice(0, 5);
    return SLOTS.map((slot, i) => ({ slot, p: best[i] || null }));
  };

  // Thin spots by position: rotation minutes that cannot be covered (POSITIONS.coverage over a
  // ten-man rotation), how many rotation players can play the spot, then the weakest starter.
  UI.teamNeeds = function (players, lineup) {
    const rot = players.filter(available).sort(byOvr).slice(0, 10);
    const MIN = [36, 34, 33, 32, 30, 24, 20, 15, 10, 6];
    const minutes = {};
    rot.forEach((p, i) => { minutes[p.id] = MIN[i]; });
    let cov = null;
    try { cov = window.POSITIONS && window.POSITIONS.coverage ? window.POSITIONS.coverage(rot, minutes) : null; } catch (e) { cov = null; }
    const starters = lineup.filter(x => x.p).map(x => x.p.ovr || 0);
    const avgStart = starters.length ? starters.reduce((s, v) => s + v, 0) / starters.length : 0;
    const rows = SLOTS.map(k => {
      const who = rot.filter(p => posPair(p).includes(k));
      const min = cov ? Math.min(48, cov.by[k].min) : Math.min(48, who.length * 20);
      const st = lineup.find(x => x.slot === k);
      const so = st && st.p ? st.p.ovr || 0 : 0;
      const score = (48 - min) * 2 + (who.length <= 1 ? 30 : who.length === 2 ? 12 : 0) + Math.max(0, avgStart - so);
      let why;
      if (!who.length) why = 'Nobody in the rotation plays it';
      else if (min < 48) why = `Only ${min} of 48 minutes covered`;
      else if (who.length <= 2) why = `Only ${who.length} in the rotation can play it`;
      else why = `Weakest starter, OVR ${so}`;
      return { pos: k, depth: who.length, min, starter: so, score, thin: min < 48 || who.length <= 2, why };
    }).sort((a, b) => b.score - a.score);
    const thin = rows.filter(r => r.thin).slice(0, 3);
    return thin.length ? thin : rows.slice(0, 1).map(r => Object.assign({}, r, { why: `No thin spots. Weakest starter, OVR ${r.starter}` }));
  };

  // Payroll against the cap and tax line. fromGame: read the live league (CBA.capStatus).
  UI.payrollInfo = function (abbr, roster, fromGame) {
    const g = UI.state.game;
    let pay = null, year = UI.year();
    if (fromGame && g && g.teams && g.teams[abbr] && window.CBA && window.CBA.capStatus) {
      try { const st = window.CBA.capStatus(g, abbr); pay = st.payroll; year = st.year; } catch (e) { pay = null; }
    }
    if (!fromGame) year = (UI.state.league && UI.state.league.season) || 2013;
    if (pay == null) pay = roster.filter(p => !(p.contract && p.contract.twoWay)).reduce((s, p) => s + (Number(p.contract ? UI.salaryOf(p) : p.salary) || 0), 0);
    let rules = null;
    try { rules = window.CBA && window.CBA.rules ? window.CBA.rules(year) : null; } catch (e) { rules = null; }
    if (!rules && window.CAP_HISTORY && window.CAP_HISTORY.seasons) rules = window.CAP_HISTORY.seasons[year] || null;
    const cap = rules ? rules.cap : 0, tax = rules ? rules.tax : 0;
    const word = !cap ? '' : pay < cap ? 'Space' : tax && pay >= tax ? 'Taxed' : 'Capped';
    let line = UI.fmtMoney(pay) + ' payroll';
    if (cap) {
      line += ` vs ${UI.fmtMoney(cap)} cap: `;
      if (word === 'Space') line += `${UI.fmtMoney(cap - pay)} in cap space`;
      else if (word === 'Capped') line += `over the cap, ${UI.fmtMoney(tax - pay)} under the tax`;
      else line += `${UI.fmtMoney(pay - tax)} over the tax line`;
    }
    return { pay, cap, tax, word, line };
  };

  // Name search over every active player (accents and punctuation ignored).
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  UI.findPlayers = function (q, opts) {
    const o = opts || {};
    const n = norm(q);
    if (!n) return [];
    const toks = n.split(' ');
    const out = [];
    UI.allPlayers().forEach(p => {
      if (!p || p.retired || p.team === 'DRAFT' || p.id === o.exclude) return;
      const nm = norm(p.name);
      const words = nm.split(' ');
      let rank;
      if (nm.startsWith(n)) rank = 0;
      else if (toks.every(t => words.some(w => w.startsWith(t)))) rank = 1;
      else if (nm.includes(n)) rank = 2;
      else return;
      out.push({ p, rank });
    });
    return out.sort((a, b) => a.rank - b.rank || byOvr(a.p, b.p)).slice(0, o.limit || 8).map(x => x.p);
  };

  // A search box with a dropdown of matches (team logo, name, position, OVR).
  // opts: { placeholder, exclude, onPick(player), autofocus }. Without onPick a match opens the player card.
  UI.playerSearch = function (host, opts) {
    const o = opts || {};
    host.innerHTML = `<div class="psearch">
      <svg class="ps-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21"/></svg>
      <input type="search" class="ps-in" placeholder="${esc(o.placeholder || 'Search any player by name')}" aria-label="Search players by name" autocomplete="off" spellcheck="false">
      <ul class="ps-list" role="listbox" hidden></ul></div>`;
    const input = UI.$('.ps-in', host), list = UI.$('.ps-list', host);
    let hits = [], on = -1;
    const pick = p => {
      if (!p) return;
      list.hidden = true;
      if (o.onPick) { input.value = ''; o.onPick(p); } else location.hash = '#/player/' + encodeURIComponent(p.id);
    };
    const mark = () => UI.$$('li[data-i]', list).forEach(li => li.classList.toggle('on', Number(li.getAttribute('data-i')) === on));
    const draw = () => {
      hits = UI.findPlayers(input.value, { exclude: o.exclude });
      on = hits.length ? 0 : -1;
      if (!input.value.trim()) { list.hidden = true; list.innerHTML = ''; return; }
      const team = p => (p.team && p.team !== 'FA' ? p.team : 'FA');
      list.innerHTML = hits.length ? hits.map((p, i) => `<li data-i="${i}" role="option"><a href="#/player/${encodeURIComponent(p.id)}" data-id="${esc(p.id)}">
          ${UI.logo(team(p), 28)}<span class="ps-nm"><b>${esc(p.name)}</b><small>${esc(team(p) === 'FA' ? 'Free agent' : UI.teamName(p.team))} | ${esc(posLabel(p))}</small></span>
          <span class="ps-ovr ${UI.ovrClass(p.ovr)}">${esc(p.ovr == null ? '-' : p.ovr)}${UI.mv(p)}</span></a></li>`).join('')
        : '<li class="ps-none">No players match.</li>';
      list.hidden = false;
      mark();
    };
    input.addEventListener('input', draw);
    input.addEventListener('focus', () => { if (input.value.trim()) draw(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); on = (on + 1) % hits.length; mark(); }
      else if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); on = (on - 1 + hits.length) % hits.length; mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(hits[on < 0 ? 0 : on]); }
      else if (e.key === 'Escape') { list.hidden = true; }
    });
    // Keep focus in the input while clicking a match; hide the list when focus leaves.
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('click', e => {
      const a = e.target.closest('a[data-id]');
      if (!a) return;
      e.preventDefault();
      pick(hits.find(p => p.id === a.getAttribute('data-id')));
    });
    input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 120));
    if (o.autofocus) setTimeout(() => input.focus(), 0);
    return input;
  };

  // ---------- New league: pick a team (2K13 style cards) ----------
  let newStart = null, newToday = false, newQuick = null, newReal = false, newSummer = false;   // newSummer: start at the draft before the season   // newReal: real-life mode   // newQuick: a quick start's team, opened once its season loads   // newToday: the season being played, from today (data/start-YYYY.js today)
  let newDec = null;   // the decade on show, when it is not the picked season's
  P.new = function (app) {
    if (!UI.canPlay()) { app.innerHTML = UI.notBuilt('engine'); return; }
    if (newStart == null) newStart = Math.max(...UI.START_YEARS.map(x => x.year));   // a new league opens on the newest season, not 2012-13
    // Always opening-night data: 2012-13 is LEAGUE_2012; other seasons load data/start-YYYY.js first.
    // draft night: the summer before the chosen season, from the season before's file (played out with its real results)
    const canSummer = y => y - 1 >= 2004 && y - 1 !== 2013 && UI.START_YEARS.some(x => x.year === y - 1 && x.file);
    const summer = newSummer && canSummer(newStart);
    const start = summer ? newStart - 1 : newStart;
    const S = start !== 2013 && window.START_LEAGUES && window.START_LEAGUES[start];
    if (start !== 2013 && (!S || !UI.startReady(start))) {
      app.innerHTML = `<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE ${esc((UI.START_YEARS.find(x => x.year === start) || {}).label || '')} LEAGUE...</div></section>`;
      UI.loadStart(start).then(() => P.new(app)).catch(e => { newStart = 2013; UI.toast(e.message, 'error'); P.new(app); });
      return;
    }
    const L = S || UI.state.league;
    const T = !summer && S && S.today && newToday ? S.today : null;
    const seasonLbl = (start - 1) + '-' + String(start).slice(2), lastLbl0 = (start - 2) + '-' + String(start - 1).slice(2);
    const lastLbl = T ? seasonLbl : lastLbl0;
    const teamLogo = (abbr, size) => (S ? UI.logoFor(L.teams.find(t => t.abbr === abbr) || { abbr }, size) : UI.logo(abbr, size));
    const rosters = {};
    // opening night shows the ratings before the season (p.ovr0, what js/league.js plays with); start today the current ones
    const asOf = p => (!T && p.ovr0 != null ? Object.assign({}, p, { ovr: p.ovr0 }) : p);
    L.players.forEach(p => { const tm = T && T.moves[p.id] || p.team; if (!p.retired && tm && tm !== 'FA' && tm !== 'DRAFT') (rosters[tm] = rosters[tm] || []).push(asOf(p)); });
    Object.keys(rosters).forEach(k => rosters[k].sort(byOvr));
    const H = S ? S.prior && S.prior.history : window.HISTORY_PRIOR;
    const nowRec = {};
    if (T) T.results.forEach(r => { const hw = r[3] > r[4]; [[r[1], hw], [r[2], !hw]].forEach(([a, w]) => { const x = nowRec[a] = nowRec[a] || [0, 0]; x[w ? 0 : 1]++; }); });
    const recOf = abbr => {
      if (T) return nowRec[abbr] ? nowRec[abbr].join('-') : '0-0';
      if (summer) { const x = S.real && S.real[abbr]; return x ? x.w + '-' + x.l : ''; }
      const r = H && H.records && (H.records[start - 1] || H.records[String(start - 1)]);
      const x = r && r[abbr];
      return x ? (typeof x === 'string' ? x : x.w != null ? x.w + '-' + x.l : '') : '';
    };
    const info = L.teams.map(t => {
      const r = rosters[t.abbr] || [];
      const ovr = ovrFrom(r);
      const top = r.slice(0, 8), age = top.length ? top.reduce((s, p) => s + (p.age || 27), 0) / top.length : 27;
      return { t, r, ovr, age, star: r[0] ? r[0].ovr : 0, cap: UI.payrollInfo(t.abbr, r, false), rec: recOf(t.abbr) };
    });
    const TIERS = UI.teamTiers(info.map(x => ({ abbr: x.t.abbr, ovr: x.ovr, age: x.age, star: x.star })));
    info.forEach(x => { x.tier = TIERS[x.t.abbr].tier; x.dir = TIERS[x.t.abbr].dir; });
    const byAbbr = {};
    info.forEach(x => { byAbbr[x.t.abbr] = x; });
    const tierCls = s => 'tier-' + s.split(' ')[0].toLowerCase();

    const card = x => {
      const t = x.t, c1 = (t.colors && t.colors[0]) || '#333';
      return `<button type="button" class="team-tile ts-card" data-team="${esc(t.abbr)}" style="--c1:${esc(c1)}">
        <span class="ts-top">${teamLogo(t.abbr, 54)}
          <span class="ts-nm"><small>${esc(t.city)}</small><b>${esc(t.name)}</b></span>
          <span class="ts-ovr" title="Team overall rating"><small>TEAM OVR</small><b>${x.ovr || '-'}</b></span></span>
        <span class="ts-tags"><span class="ts-tag ${tierCls(x.tier)}">${esc(x.tier.toUpperCase())}</span>${x.cap.word ? `<span class="ts-tag cap-${x.cap.word.toLowerCase()}" title="${esc(x.cap.line)}">${esc(x.cap.word.toUpperCase())}</span>` : ''}${x.rec ? `<span class="ts-tag ts-rec" title="${esc(lastLbl)} record">${esc(lastLbl)}: ${esc(x.rec)}</span>` : ''}</span>
        <span class="ts-stars">${x.r.slice(0, 3).map(p => `<span><i>${esc(p.name)}</i><b class="${UI.ovrClass(p.ovr)}">${esc(p.ovr)}</b></span>`).join('')}</span>
      </button>`;
    };
    const FILTERS = [['all', 'ALL'], ['East', 'EAST'], ['West', 'WEST'], ['contend', 'CONTENDERS'], ['neutral', 'IN BETWEEN'], ['rebuild', 'REBUILDS']];
    const visible = f => info.filter(x => f === 'all' || x.t.conf === f || x.dir === f);
    const slots = UI.saves.list();
    const first = UI.saves.firstEmpty() || 1;
    // one decade of seasons at a time
    const decOf = y => Math.floor((y - 1) / 10) * 10, dec = newDec != null ? newDec : decOf(newStart), decs = [...new Set(UI.START_YEARS.map(x => decOf(x.year)))].sort((a, b) => a - b);
    const decades = decs.map(d => `<button type="button" class="ch-chip${d === dec ? ' on' : ''}" data-dec="${d}" aria-pressed="${d === dec}">${d}s</button>`).join('');
    const seasons = UI.START_YEARS.filter(x => decOf(x.year) === dec).map(s => `<button type="button" class="ch-chip${s.year === newStart ? ' on' : ''}" data-start="${s.year}" title="${esc(s.note || '')}">${esc(s.label)}</button>`).join('');
    app.innerHTML = `${UI.header('THE ASSOCIATION', 'Run an NBA team for as many seasons as you like. Pick when to start, then tap your team.')}
      <div class="ts-start"><span class="ts-start-k">1 | START IN</span><div class="ch-chips ch-swipe ts-dec" role="group" aria-label="Decade">${decades}</div><div class="ch-chips ts-yrs" role="group" aria-label="Season">${seasons}</div><span class="muted ts-start-n">${summer ? 'Draft night ' + start + ': the ' + esc(seasonLbl) + ' season plays out with its real records, champion and stats, then you run the draft and free agency before ' + esc((newStart - 1) + '-' + String(newStart).slice(2)) + '.' : T ? 'The ' + esc(seasonLbl) + ' season from today: every game so far counts with its real score, real stats so far, today\'s rosters and injuries.' : esc((UI.START_YEARS.find(s => s.year === start) || {}).note || '') + ': the real ' + esc(seasonLbl) + ' rosters, contracts and draft picks.'}</span>
        <div class="ch-chips ch-swipe ts-when" role="group" aria-label="When"><button type="button" class="ch-chip${!summer && !T ? ' on' : ''}" data-when="open">OPENING NIGHT</button>${canSummer(newStart) ? `<button type="button" class="ch-chip${summer ? ' on' : ''}" data-when="summer">DRAFT NIGHT ${newStart - 1}</button>` : ''}${!summer && S && S.today ? `<button type="button" class="ch-chip${T ? ' on' : ''}" data-when="today">TODAY, ${esc(UI.dateLabel(S.today.date).toUpperCase())}</button>` : ''}</div></div>
      <div class="ts-start ts-real"><span class="ts-start-k">2 | REAL TRADES</span><div class="ch-chips"><button type="button" class="ch-chip${newReal ? '' : ' on'}" data-real="0">OFF</button><button type="button" class="ch-chip${newReal ? ' on' : ''}" data-real="1">ON</button></div>
        <span class="muted ts-start-n">${newReal ? 'The real trades, signings and releases happen on their real dates, as long as the players are still where real life had them. AI teams make no trades of their own, and your team is always yours.' : 'Off: the other teams make their own trades. On: the trades and signings that really happened come on their real dates.'}</span></div>
      <h2 class="ts-h">3 | TAP YOUR TEAM</h2>
      <div class="ts-bar">
        <div class="ts-filters" role="group" aria-label="Filter teams">${FILTERS.map(([k, l], i) => `<button type="button" data-f="${k}" class="${i ? '' : 'on'}" aria-pressed="${!i}">${l}</button>`).join('')}</div>
        <button type="button" class="btn btn-small btn-gold ts-random" id="randomBtn">PICK FOR ME</button>
        ${window.EXPANSION && window.EXPANSION.customTeam && !summer && !T ? '<button type="button" class="btn btn-small ts-random" id="expBtn">EXPANSION TEAM</button>' : ''}
      </div>
      <div id="tsGrid"></div>
      <div class="ts-modal" id="expForm" hidden role="dialog" aria-modal="true" aria-labelledby="expTitle">
        <div class="ts-box exp-box">
          <div class="ts-head"><div class="ts-hinfo"><div class="ct-k">EXPANSION MODE | ${esc(seasonLbl)}</div><h2 class="ct-t" id="expTitle">YOUR OWN TEAM</h2>
            <div class="ts-pay">Every team protects its best ${window.EXPANSION ? window.EXPANSION.PROTECT : 8} players. You build a ${window.EXPANSION ? window.EXPANSION.ROSTER : 14}-man roster from the rest, no more than one from each team.</div></div>
            <button type="button" class="ts-x" id="expClose" aria-label="Close">&times;</button></div>
          <div class="ts-form exp-form">
            <label class="field"><span>CITY</span><input id="expCity" maxlength="24" placeholder="Las Vegas"></label>
            <label class="field"><span>TEAM NAME</span><input id="expName" maxlength="24" placeholder="Aces"></label>
            <label class="field"><span>SHORT NAME (3 LETTERS)</span><input id="expAbbr" maxlength="3" placeholder="LVA" autocapitalize="characters"></label>
            <label class="field"><span>CONFERENCE</span><select id="expConf"><option>West</option><option>East</option></select></label>
            <label class="field"><span>MAIN COLOR</span><input type="color" id="expC1" value="#d4af37"></label>
            <label class="field"><span>SECOND COLOR</span><input type="color" id="expC2" value="#111111"></label>
            <label class="field"><span>SAVE SLOT</span><select id="expSlot">${slots.map(s => `<option value="${s.slot}" ${s.slot === first ? 'selected' : ''}>Slot ${s.slot}: ${s.meta ? esc(s.meta.name) + ' (overwrite)' : 'Empty'}</option>`).join('')}</select></label>
          </div>
          <p class="lv-err" id="expErr" hidden></p>
          <div class="confirm-actions"><button type="button" class="btn btn-gold btn-big" id="expGo">TO THE EXPANSION DRAFT</button></div>
        </div>
      </div>
      <div class="ts-modal" id="confirm" hidden role="dialog" aria-modal="true" aria-labelledby="confirmName">
        <div class="ts-box" id="confirmBox">
          <div class="ts-head" id="confirmTeam"></div>
          <div class="ts-roster" id="confirmRoster"></div>
          <div class="ts-form">
            <label class="field"><span>SAVE NAME</span><input id="saveName" maxlength="40"></label>
            <label class="field"><span>SAVE SLOT</span><select id="saveSlot">${slots.map(s => `<option value="${s.slot}" ${s.slot === first ? 'selected' : ''}>Slot ${s.slot}: ${s.meta ? esc(s.meta.name) + ' (overwrite)' : 'Empty'}</option>`).join('')}</select></label>
          </div>
          <div class="confirm-actions"><button type="button" class="btn btn-gold btn-big" id="startBtn">START</button><button type="button" class="btn" id="cancelBtn">CANCEL</button></div>
        </div>
      </div>`;
    let filter = 'all', picked = null;
    const grid = UI.$('#tsGrid', app);
    const drawGrid = () => {
      const list = visible(filter);
      if (filter === 'all' || filter === 'East' || filter === 'West') {
        grid.innerHTML = confs().filter(c => filter === 'all' || c === filter).map(c => `<h3 class="conf-label">${esc(c.toUpperCase())}</h3>
          <div class="ts-grid">${list.filter(x => x.t.conf === c).sort((a, b) => a.t.city.localeCompare(b.t.city) || a.t.name.localeCompare(b.t.name)).map(card).join('')}</div>`).join('');
      } else {
        grid.innerHTML = `<h3 class="conf-label">${esc(filter === 'contend' ? 'CONTENDERS' : filter === 'neutral' ? 'IN BETWEEN' : 'REBUILDS')} <small>${list.length} TEAMS, BEST FIRST</small></h3>
          <div class="ts-grid">${list.slice().sort((a, b) => b.ovr - a.ovr || a.t.city.localeCompare(b.t.city)).map(card).join('')}</div>`;
      }
      UI.$$('.ts-card', grid).forEach(b => {
        if (b.getAttribute('data-team') === picked) b.classList.add('picked');
        b.addEventListener('click', () => open(b.getAttribute('data-team')));
      });
    };
    const confirm = UI.$('#confirm', app);
    const close = () => {
      confirm.hidden = true; picked = null;
      document.body.classList.remove('ts-lock');
      UI.$$('.ts-card.picked', app).forEach(x => x.classList.remove('picked'));
    };
    const open = abbr => {
      const x = byAbbr[abbr];
      if (!x) return;
      picked = abbr;
      UI.$$('.ts-card', app).forEach(b => b.classList.toggle('picked', b.getAttribute('data-team') === abbr));
      const t = x.t;
      UI.$('#confirmBox', app).style.setProperty('--c1', (t.colors && t.colors[0]) || '#333');
      UI.$('#confirmTeam', app).innerHTML = `${teamLogo(abbr, 72)}
        <div class="ts-hinfo"><div class="ct-k">${esc(x.tier.toUpperCase())} | TEAM OVR ${x.ovr || '-'}${x.cap.word ? ' | ' + esc(x.cap.word.toUpperCase()) : ''}</div>
        <h2 class="ct-t" id="confirmName">${esc(t.city + ' ' + t.name)}</h2><div class="ts-pay">${esc(x.cap.line)}</div></div>
        <button type="button" class="ts-x" id="closeBtn" aria-label="Close">&times;</button>`;
      UI.$('#confirmRoster', app).innerHTML = `<table class="stats ts-rt"><thead><tr><th class="l">PLAYER</th><th>POS</th><th>AGE</th><th>OVR</th><th class="hide-sm">SALARY</th></tr></thead><tbody>${x.r.map(p => `<tr>
          <td class="l"><span class="ts-pn">${esc(p.name)}</span></td><td>${esc(posLabel(p))}</td><td>${esc(p.age)}</td><td class="${UI.ovrClass(p.ovr)}"><b>${esc(p.ovr)}</b>${UI.mv(p)}</td><td class="hide-sm">${UI.fmtMoney(p.contract ? UI.salaryOf(p) : p.salary)}</td></tr>`).join('')}</tbody></table>`;
      UI.$('#closeBtn', app).addEventListener('click', close);
      UI.$('#saveName', app).value = t.name + ' Association';
      confirm.hidden = false;
      document.body.classList.add('ts-lock');
      UI.$('#confirmRoster', app).scrollTop = 0;
      setTimeout(() => { const s = UI.$('#startBtn', app); if (s) s.focus({ preventScroll: true }); }, 0);
    };
    UI.$$('.ts-filters button', app).forEach(b => b.addEventListener('click', () => {
      filter = b.getAttribute('data-f');
      UI.$$('.ts-filters button', app).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      drawGrid();
    }));
    UI.$('#randomBtn', app).addEventListener('click', () => {
      const list = visible(filter);
      if (list.length) open(list[Math.floor(Math.random() * list.length)].t.abbr);
    });
    confirm.addEventListener('click', e => { if (e.target === confirm) close(); });
    const onKey = e => {
      if (!document.body.contains(confirm)) { document.removeEventListener('keydown', onKey); document.body.classList.remove('ts-lock'); return; }
      if (e.key === 'Escape' && !confirm.hidden) close();
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', () => document.body.classList.remove('ts-lock'), { once: true });
    drawGrid();
    UI.$$('[data-start]', app).forEach(b => b.addEventListener('click', () => { newStart = +b.getAttribute('data-start'); newDec = null; P.new(app); }));
    UI.$$('[data-dec]', app).forEach(b => b.addEventListener('click', () => { newDec = +b.getAttribute('data-dec'); P.new(app); }));
    UI.$$('[data-when]', app).forEach(b => b.addEventListener('click', () => { const w = b.getAttribute('data-when'); newToday = w === 'today'; newSummer = w === 'summer'; P.new(app); }));
    UI.centerChips(app);
    UI.$$('[data-real]', app).forEach(b => b.addEventListener('click', () => { newReal = b.getAttribute('data-real') === '1'; P.new(app); }));
    UI.$('#cancelBtn', app).addEventListener('click', close);
    const expForm = UI.$('#expForm', app), expBtn = UI.$('#expBtn', app);
    if (expBtn && expForm) {
      const expErr = t => { const e = UI.$('#expErr', app); e.textContent = t; e.hidden = !t; };
      expBtn.addEventListener('click', () => { expForm.hidden = false; document.body.classList.add('ts-lock'); setTimeout(() => UI.$('#expCity', app).focus(), 0); });
      UI.$('#expClose', app).addEventListener('click', () => { expForm.hidden = true; document.body.classList.remove('ts-lock'); });
      const autoAbbr = () => { const a = UI.$('#expAbbr', app); if (a.dataset.touched) return; a.value = (UI.$('#expCity', app).value.replace(/[^A-Za-z]/g, '').slice(0, 2) + UI.$('#expName', app).value.replace(/[^A-Za-z]/g, '').slice(0, 1)).toUpperCase(); };
      UI.$('#expCity', app).addEventListener('input', autoAbbr); UI.$('#expName', app).addEventListener('input', autoAbbr);
      UI.$('#expAbbr', app).addEventListener('input', e => { e.target.dataset.touched = '1'; e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
      UI.$('#expGo', app).addEventListener('click', async () => {
        const city = UI.$('#expCity', app).value.trim(), name = UI.$('#expName', app).value.trim(), abbr = UI.$('#expAbbr', app).value.trim().toUpperCase();
        if (!city || !name) { expErr('Give your team a city and a name.'); return; }
        if (!/^[A-Z]{3}$/.test(abbr)) { expErr('The short name needs three letters.'); return; }
        if (L.teams.some(t => t.abbr === abbr)) { expErr(abbr + ' is already taken. Pick another short name.'); return; }
        const go = UI.$('#expGo', app); go.disabled = true; go.textContent = 'BUILDING THE LEAGUE...'; expErr('');
        await new Promise(r => setTimeout(r, 30));
        try {
          await UI.saves.create(Number(UI.$('#expSlot', app).value), city + ' ' + name + ' Expansion', L.teams[0].abbr, start, { realLife: false });
          const r = window.EXPANSION.customTeam(UI.state.game, { abbr, city, name, conf: UI.$('#expConf', app).value, colors: [UI.$('#expC1', app).value, UI.$('#expC2', app).value] });
          if (!r.ok) throw new Error(r.reason);
          await UI.saves.write();
          document.body.classList.remove('ts-lock');
          UI.updateChrome();
          location.hash = '#/expansion';
        } catch (e) { expErr('Could not start: ' + e.message); go.disabled = false; go.textContent = 'TO THE EXPANSION DRAFT'; }
      });
    }
    UI.$('#startBtn', app).addEventListener('click', async () => {
      if (!picked) return;
      const btn = UI.$('#startBtn');
      btn.disabled = true;
      btn.textContent = 'BUILDING THE LEAGUE...';
      await new Promise(r => setTimeout(r, 30));
      try {
        await UI.saves.create(Number(UI.$('#saveSlot').value), UI.$('#saveName').value.trim() || 'My Association', picked, start, { today: !!T, realLife: newReal, summer });
        UI.updateChrome();
        location.hash = '#/season';
      } catch (e) {
        console.warn(e);
        UI.toast('Could not start the league: ' + e.message, 'error');
        btn.disabled = false;
        btn.textContent = 'START';
      }
    });
  };

  // ---------- Expansion draft (Expansion mode): the user picks his roster from the unprotected players ----------
  let expPos = '';
  P.expansion = function (app) {
    const st = UI.state.game, E = window.EXPANSION, d = st && st.expansionDraft;
    if (!st || !E || !d) { location.hash = st ? '#/season' : '#/new'; return; }
    const t = st.teams[d.team], mine = d.picks.map(x => st.players[x.id]).filter(Boolean), left = d.need - d.picks.length;
    const pool = E.draftPool(st).filter(p => !expPos || String(p.pos || '').split(/[-\/]/)[0] === expPos).sort((a, b) => b.ovr - a.ovr || a.age - b.age);
    const row = (p, btn) => `<li class="ex-row"><span class="ex-ovr ${UI.ovrClass(p.ovr)}">${esc(p.ovr)}</span><span class="ex-main"><b>${esc(p.name)}</b><small>${esc(p.pos || '-')} | ${esc(p.age)} YRS | ${UI.fmtMoney(UI.salaryOf(p))}${btn ? ' | from ' + esc((st.teams[p.lastTeam || p.team] || {}).name || p.team) : ''}</small></span>${btn || ''}</li>`;
    app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">${UI.logo(d.team, 28)} ${esc(t.city + ' ' + t.name)} | EXPANSION DRAFT</div>
        <h1 class="ch-hero-t">${left ? 'PICK ' + (d.picks.length + 1) + ' OF ' + d.need : 'YOUR ROSTER IS SET'}</h1>
        <p class="ch-hero-p">Every team protected its best ${d.protect}. You can take one player from each team.</p></section>
      ${mine.length ? `<h3 class="dy-h3">YOUR TEAM (${mine.length})</h3><ul class="ex-list">${mine.sort((a, b) => b.ovr - a.ovr).map(p => row(p, '')).join('')}</ul>` : ''}
      ${left ? `<h3 class="dy-h3">AVAILABLE (${E.draftPool(st).length})</h3>
        <div class="ch-chips ch-swipe ex-pos">${['', 'PG', 'SG', 'SF', 'PF', 'C'].map(x => `<button type="button" class="ch-chip sm${expPos === x ? ' on' : ''}" data-pos="${x}">${x || 'ALL'}</button>`).join('')}</div>
        <ul class="ex-list">${pool.slice(0, 80).map(p => row(p, `<button type="button" class="btn btn-small btn-gold" data-take="${esc(p.id)}">TAKE</button>`)).join('')}</ul>` : ''}
      <div class="ch-go ex-go">${left ? `<button type="button" class="btn btn-big" id="exAuto">AUTO-PICK THE LAST ${left}</button>` : `<button type="button" class="btn btn-gold btn-big" id="exDone">START THE SEASON</button>`}</div>`;
    const save = () => UI.saves.write();
    app.querySelectorAll('[data-pos]').forEach(b => b.addEventListener('click', () => { expPos = b.dataset.pos; P.expansion(app); }));
    app.querySelectorAll('[data-take]').forEach(b => b.addEventListener('click', async () => { b.disabled = true; const r = E.draftPick(st, b.dataset.take); if (!r.ok) UI.toast(r.reason, 'error'); await save(); P.expansion(app); }));
    const au = UI.$('#exAuto', app); if (au) au.addEventListener('click', async () => { au.disabled = true; E.draftAuto(st); await save(); P.expansion(app); });
    const dn = UI.$('#exDone', app); if (dn) dn.addEventListener('click', async () => { dn.disabled = true; dn.textContent = 'BUILDING THE SCHEDULE...'; await new Promise(r => setTimeout(r, 30)); E.draftFinish(st); await save(); UI.updateChrome(); location.hash = '#/season'; });
  };

  // ---------- Rosters: all teams ----------
  P.teams = function (app) {
    const user = UI.userTeam();
    const hasSeason = !!UI.state.season;
    const card = t => `<a class="team-card${t.abbr === user ? ' mine' : ''}" href="#/team/${esc(t.abbr)}" style="--c1:${esc(t.colors[0])}">
        ${UI.logo(t.abbr, 48)}
        <span class="tc-name"><span class="tc-city">${esc(t.city)}${hasSeason ? ' | ' + esc(UI.record(t.abbr)) : ''}</span><span class="tc-team">${esc(t.name)}</span></span>
        <span class="tc-ovr"><b>${UI.teamOvr(t.abbr) || '-'}</b><small>TEAM OVR</small></span>
      </a>`;
    const fa = UI.roster('FA');
    const mine = user ? UI.teams().find(t => t.abbr === user) : null;
    // no league: any season's opening-night rosters, the newest first
    const vy = UI.viewYear || UI.newestYear();
    const pick = UI.state.game ? '' : `<label class="field ro-yr"><span>SEASON</span><select id="roYear">${UI.START_YEARS.slice().reverse().map(y => `<option value="${y.year}"${y.year === vy ? ' selected' : ''}>${esc(y.label)}${y.year === UI.newestYear() ? ' (NOW)' : ''}</option>`).join('')}</select></label>`;
    const faN = UI.roster('FA').length;
    const pickRow = pick ? `<div class="ro-bar">${pick}${faN ? `<a class="btn" href="#/team/FA">FREE AGENTS (${faN})</a>` : ''}</div>` : '';
    app.innerHTML = UI.header('ROSTERS', UI.state.game ? 'Find any player by name, or open a team.' : 'Opening night rosters and free agents, any season.') + pickRow +
      '<div class="teams-search" id="teamsSearch"></div>' +
      (mine ? `<h3 class="conf-label">YOUR TEAM</h3><div class="team-cards">${card(mine)}${fa.length ? `<a class="team-card" href="#/team/FA" style="--c1:#55555c">${UI.logo('FA', 48)}<span class="tc-name"><span class="tc-city">Unsigned</span><span class="tc-team">Free Agents</span></span><span class="tc-ovr"><b>${fa.length}</b><small>PLAYERS</small></span></a>` : ''}</div>` : '') +
      confs().map(c => `<h3 class="conf-label">${esc(c.toUpperCase())}</h3><div class="team-cards">${UI.teams().filter(t => t.conf === c).sort((a, b) => a.city.localeCompare(b.city)).map(card).join('')}</div>`).join('') +
      (!mine && fa.length ? `<h3 class="conf-label">UNSIGNED</h3><div class="team-cards"><a class="team-card" href="#/team/FA" style="--c1:#55555c">${UI.logo('FA', 48)}<span class="tc-name"><span class="tc-city">Unsigned</span><span class="tc-team">Free Agents</span></span><span class="tc-ovr"><b>${fa.length}</b><small>PLAYERS</small></span></a></div>` : '');
    UI.playerSearch(UI.$('#teamsSearch', app), { placeholder: 'Search any player by name, like Kemba or Durant' });
    const ry = UI.$('#roYear', app); if (ry) ry.addEventListener('change', () => { location.hash = '#/teams/' + ry.value; });
  };

  // Team totals for the regular season from the stored box scores: points, rebounds, assists
  // and points allowed per game, with league ranks.
  let tsCache = { ver: -1 };
  UI.teamSeasonStats = function () {
    const s = UI.state.season;
    if (!s) return null;
    if (tsCache.ver === UI.state.ver && tsCache.season === s) return tsCache.out;
    const acc = {};
    const get = a => (acc[a] = acc[a] || { g: 0, pts: 0, opp: 0, reb: 0, ast: 0, bg: 0 });
    UI.games().forEach(g => {
      if (!g.played || g.playoff) return;
      const r = g.result;
      [['home', g.hs, g.as], ['away', g.as, g.hs]].forEach(([side, us, them]) => {
        const abbr = g[side];
        const x = get(abbr);
        x.g++; x.pts += Number(us) || 0; x.opp += Number(them) || 0;
        const box = r && r[side] && r[side].box;
        if (Array.isArray(box) && box.length) {
          x.bg++;
          box.forEach(b => { if (!b) return; x.reb += b.reb != null ? b.reb : (b.oreb || 0) + (b.dreb || 0); x.ast += b.ast || 0; });
        }
      });
    });
    const out = {};
    Object.keys(acc).forEach(a => {
      const x = acc[a];
      out[a] = { g: x.g, pts: x.pts / x.g, opp: x.opp / x.g, reb: x.bg ? x.reb / x.bg : null, ast: x.bg ? x.ast / x.bg : null, rank: {} };
    });
    const list = Object.keys(out);
    [['pts', -1], ['reb', -1], ['ast', -1], ['opp', 1]].forEach(([k, dir]) => {
      list.filter(a => out[a][k] != null).sort((a, b) => (out[a][k] - out[b][k]) * dir).forEach((a, i) => { out[a].rank[k] = i + 1; });
    });
    tsCache = { ver: UI.state.ver, season: s, out };
    return out;
  };

  // The summary block above a team's roster: best starting five, thin spots, payroll, team ranks.
  function teamSummary(abbr, roster) {
    if (abbr === 'FA' || !roster.length) return '';
    const five = UI.bestLineup(roster);
    const needs = UI.teamNeeds(roster, five);
    const pay = UI.payrollInfo(abbr, roster, !!UI.state.game);
    const ts = UI.teamSeasonStats();
    const me = ts && ts[abbr] && ts[abbr].g ? ts[abbr] : null;
    const n = me ? Object.keys(ts).length : 0;
    const rankCell = (k, label, v) => `<div class="tm-rk"><small>${label}</small><b>${UI.fmt1(v)}</b><em class="${me.rank[k] <= 5 ? 'good' : me.rank[k] > n - 5 ? 'bad' : ''}">${me.rank[k] ? ordinal(me.rank[k]) + ' of ' + n : '-'}</em></div>`;
    const pct = v => Math.max(0, Math.min(100, v));
    const scale = pay.tax ? Math.max(pay.pay, pay.tax) * 1.08 : pay.pay || 1;
    return `<section class="tm-sum">
      <div class="tm-box tm-five">
        <h3>STARTING FIVE <small>best lineup by OVR</small></h3>
        <ol>${five.map(({ slot, p }) => p ? `<li><span class="tm-slot">${slot}</span>
            <a class="tm-pl" href="#/player/${encodeURIComponent(p.id)}"><span class="tm-hs">${UI.headshot(p)}</span><span class="tm-nm"><b>${esc(p.name)}</b><small>${esc(posLabel(p))} | Age ${esc(p.age)}</small></span></a>
            <b class="tm-ovr ${UI.ovrClass(p.ovr)}">${esc(p.ovr)}${UI.mv(p)}</b></li>` : `<li><span class="tm-slot">${slot}</span><span class="muted">Nobody</span></li>`).join('')}</ol>
      </div>
      <div class="tm-side">
        <div class="tm-box tm-needs"><h3>TOP NEEDS</h3>
          <ul>${needs.map(x => `<li><b>${x.pos}</b><span>${esc(x.why)}</span></li>`).join('')}</ul></div>
        <div class="tm-box tm-pay"><h3>PAYROLL ${pay.word ? `<span class="ts-tag cap-${pay.word.toLowerCase()}">${esc(pay.word.toUpperCase())}</span>` : ''}</h3>
          <p>${esc(pay.line)}</p>
          ${pay.cap ? `<div class="tm-bar" aria-hidden="true"><i style="width:${pct(pay.pay / scale * 100)}%"></i><span class="tm-mk" style="left:${pct(pay.cap / scale * 100)}%"><em>CAP</em></span><span class="tm-mk" style="left:${pct(pay.tax / scale * 100)}%"><em>TAX</em></span></div>` : ''}
        </div>
        ${me ? `<div class="tm-box tm-ranks"><h3>TEAM STATS <small>per game, ${me.g} games</small></h3><div class="tm-rks">
          ${rankCell('pts', 'POINTS', me.pts)}${me.reb != null ? rankCell('reb', 'REBOUNDS', me.reb) : ''}${me.ast != null ? rankCell('ast', 'ASSISTS', me.ast) : ''}${rankCell('opp', 'DEFENSE', me.opp)}
        </div><p class="tm-note">Defense is points allowed.</p></div>` : ''}
      </div>
    </section>`;
  }

  // ---------- Team roster ----------
  // Head coaches of a team, newest first (cosmetic, from js/coaches.js COACH.history)
  const seasonLbl = y => (y - 1) + '-' + String(y).slice(2);
  function coachBox(abbr) {
    const C = window.COACH, g = UI.state.game;
    if (!C || typeof C.history !== 'function' || !g || abbr === 'FA') return '';
    let list = [];
    try { list = C.history(g, abbr, { today: window.LEAGUE && LEAGUE.currentDate ? LEAGUE.currentDate(g) || '' : '' }); } catch (e) { list = []; }
    if (!list.length) return '';
    return `<details class="tm-coach-d"><summary>${UI.header('COACHES', list.length + ' head coaches. Tap to show.')}</summary><ul class="tm-coaches">${list.map((c, i) => `<li${i === 0 ? ' class="now"' : ''}>
      <b>${esc(c.name)}</b>${c.interim ? ' <span class="ts-tag">INTERIM</span>' : ''}${i === 0 ? ' <span class="ts-tag">CURRENT</span>' : ''}
      <small>${c.from === c.to ? seasonLbl(c.from) : seasonLbl(c.from) + ' to ' + seasonLbl(c.to)}${c.note ? ' | ' + esc(c.note) : ''}</small></li>`).join('')}</ul></details>`;
  }

  // the team's rivals (js/stories.js): heat from close games and playoff meetings, the series since this save began
  function rivalBox(abbr) {
    const g = UI.state.game, R = window.STORIES;
    const list = g && R && R.rivalsOf ? R.rivalsOf(g, abbr) : [];
    if (!list.length) return '';
    return `${UI.header('RIVALRIES', 'Built by close games and playoff meetings. Named rivalries get a louder home crowd.')}
      <ul class="rv-list">${list.map(x => `<li><a href="#/team/${esc(x.team)}">${UI.logo(x.team, 30)}<span><b>${esc(UI.teamName(x.team))}</b><small>${x.named ? 'RIVALRY SINCE ' + esc(UI.seasonLabel(x.named)) : 'HEATING UP'}</small></span>
        <span class="rv-heat" title="Heat ${x.heat.toFixed(1)}"><i style="width:${Math.min(100, x.heat / 8 * 100)}%"></i></span><span class="rv-h2h">${x.w}-${x.l}</span></a></li>`).join('')}</ul>`;
  }
  P.team = function (app, abbr) {
    if (!abbr) abbr = UI.userTeam() || '';   // #/team on its own (the menu's My Team): the user's team
    const t = UI.team(abbr);
    const known = abbr === 'FA' || UI.teams().some(x => x.abbr === abbr);
    if (!known) { app.innerHTML = UI.empty('TEAM NOT FOUND', 'There is no team with the code ' + esc(abbr) + '.', '<a class="btn" href="#/teams">ALL ROSTERS</a>'); return; }
    const roster = UI.roster(abbr);
    const tot = UI.seasonTotals();
    const hasSeason = !!UI.state.season;
    const c1 = (t.colors && t.colors[0]) || '#333', c2 = (t.colors && t.colors[1]) || c1;
    const rec = hasSeason && abbr !== 'FA' ? UI.record(abbr) : null;
    const rank = rec ? (UI.confTable(t.conf).find(r => r.abbr === abbr) || {}).rank : null;
    const isUser = abbr === UI.userTeam();

    // Sortable roster: click a header to sort, click again to flip. OVR, high to low, by default.
    const lastName = p => { const s = String(p.name || '').split(' '); return (s.length > 1 ? s.slice(1).join(' ') + ' ' + s[0] : s[0]).toLowerCase(); };
    const data = roster.map(p => {
      const pg = hasSeason ? UI.perGame(tot[p.id]) : null;
      const end = UI.contractEndOf(p);
      const pp = posPair(p);
      return { p, pg, end, v: {
        name: lastName(p), pos: SLOTS.indexOf(pp[0]) * 10 + SLOTS.indexOf(pp[1]), age: Number(p.age) || 0, ht: Number(p.ht) || 0, ovr: Number(p.ovr) || 0,
        g: pg ? pg.g : 0, pts: pg ? pg.pts : -1, reb: pg ? pg.reb : -1, ast: pg ? pg.ast : -1, salary: Number(UI.salaryOf(p)) || 0, thru: end || 0
      } };
    });
    const COLS = [['name', 'PLAYER', 'l'], ['ovr', 'OVR'], ['pos', 'POS'], ['age', 'AGE'], ['ht', 'HT', 'hide-sm']]   // OVR right after the name, so phones never scroll for it
      .concat(hasSeason ? [['g', 'G', 'hide-sm'], ['pts', 'PTS'], ['reb', 'REB', 'hide-sm'], ['ast', 'AST', 'hide-sm']] : [])
      .concat([['salary', 'SALARY', 'hide-sm'], ['thru', 'THRU', 'hide-sm']]);
    const ASC = ['name', 'pos'];
    const sort = { key: 'ovr', dir: -1 };
    const rowHtml = ({ p, pg, end }) => `<tr>
        <td class="l"><a class="rt-name" href="#/player/${esc(p.id)}"><span class="rt-hs">${UI.headshot(p)}</span><span>${esc(p.name)} ${UI.injuryBadge(p)}</span></a></td>
        <td class="rt-ovr ${UI.ovrClass(p.ovr)}">${esc(p.ovr)}${UI.mv(p)}</td>
        <td class="rt-pos">${esc(posLabel(p))}</td><td>${esc(p.age)}</td><td class="hide-sm">${UI.fmtHt(p.ht)}</td>
        ${hasSeason ? `<td class="hide-sm">${pg ? pg.g : 0}</td><td>${pg ? UI.fmt1(pg.pts) : '-'}</td><td class="hide-sm">${pg ? UI.fmt1(pg.reb) : '-'}</td><td class="hide-sm">${pg ? UI.fmt1(pg.ast) : '-'}</td>` : ''}
        <td class="hide-sm">${UI.fmtMoney(UI.salaryOf(p))}</td><td class="hide-sm">${end ? UI.fmtSeasonEnd(end) : '-'}</td>
      </tr>`;
    const sorted = () => data.slice().sort((a, b) => {
      const x = a.v[sort.key], y = b.v[sort.key];
      const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
      return c * sort.dir || (b.v.ovr - a.v.ovr) || a.v.name.localeCompare(b.v.name);
    });
    const head = () => COLS.map(([k, l, cls]) => {
      const on = sort.key === k;
      return `<th class="${cls || ''} th-s${on ? ' on' : ''}" aria-sort="${on ? (sort.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" class="th-sort" data-sort="${k}" title="Sort by ${esc(l.toLowerCase())}">${l}<i aria-hidden="true">${on ? (sort.dir < 0 ? '&#9660;' : '&#9650;') : ''}</i></button></th>`;
    }).join('');
    const table = data.length ? `<div class="tscroll"><table class="stats roster-t"><thead><tr id="rtHead">${head()}</tr></thead>
        <tbody id="rtBody">${sorted().map(rowHtml).join('')}</tbody></table></div>` : '<p class="muted">No players.</p>';

    let sched = '';
    if (hasSeason && abbr !== 'FA') {
      const games = UI.games().filter(g => g.home === abbr || g.away === abbr);
      const played = games.filter(g => g.played).slice(-5).reverse();
      const next = games.filter(g => !g.played).slice(0, 5);
      sched = `<div class="two-col">
        <section>${UI.header('LAST 5')}${played.length ? UI.gameList(played, abbr) : '<p class="muted">No games played yet.</p>'}</section>
        <section>${UI.header('NEXT 5')}${next.length ? UI.gameList(next, abbr) : '<p class="muted">No games left.</p>'}</section>
      </div>`;
    }
    const links = isUser ? `<div class="row-btns">${UI.pages.manage ? '<a class="btn" href="#/manage">ROTATION</a>' : ''}${UI.pages.trade ? '<a class="btn" href="#/trade">TRADES</a>' : ''}${UI.pages.fa ? '<a class="btn" href="#/fa">FREE AGENCY</a>' : ''}${UI.rightsLink ? UI.rightsLink(UI.state.game) : ''}${UI.pages.gleague ? '<a class="btn" href="#/gleague">' + (window.GLEAGUE && GLEAGUE.leagueName ? esc(String(GLEAGUE.leagueName(UI.state.game.year)).replace(/^NBA /, '').toUpperCase()) : 'G LEAGUE') + '</a>' : ''}</div>`
      : (UI.state.game && UI.state.game.teams[abbr] && UI.pages.trade ? `<div class="row-btns"><a class="btn btn-gold" href="#/trade/with/${esc(abbr)}">TRADE WITH ${esc(t.name.toUpperCase())}</a></div>` : '');
    let summary = '';
    try { summary = teamSummary(abbr, roster); } catch (e) { console.warn('Team summary failed', e); }

    app.innerHTML = `
      <section class="team-hero" style="--c1:${esc(c1)};--c2:${esc(c2)}">
        ${UI.logo(abbr, 110)}
        <div class="th-info">
          <div class="th-kicker">${esc(t.conf ? t.conf.toUpperCase() : 'UNSIGNED PLAYERS')}${t.div ? ' | ' + esc(t.div.toUpperCase()) : ''}</div>
          <h1 class="th-name"><span>${esc(t.city)}</span> ${esc(t.name)}</h1>
          <div class="th-stats">
            ${rec ? `<div><b>${esc(rec)}</b><small>RECORD${rank ? ' | #' + rank + ' ' + esc(t.conf.toUpperCase()) : ''}</small></div>` : ''}
            ${abbr !== 'FA' ? `<div><b>${UI.teamOvr(abbr) || '-'}</b><small>TEAM OVR</small></div>` : ''}
            <div><b>${roster.length}</b><small>PLAYERS</small></div>
          </div>
        </div>
      </section>
      ${links}
      ${summary}
      ${UI.header('ROSTER', data.length > 1 ? 'Click a column to sort.' : '')}
      ${table}
      ${sched}
      ${UI.pages.franchise && UI.state.game ? `<div class="row-btns"><a class="btn btn-gold" href="#/franchise/${esc(abbr)}">FRANCHISE HISTORY</a></div>` : ''}
      ${rivalBox(abbr)}
      ${coachBox(abbr)}`;
    const headRow = UI.$('#rtHead', app);
    if (headRow) headRow.addEventListener('click', e => {
      const b = e.target.closest('[data-sort]');
      if (!b) return;
      const k = b.getAttribute('data-sort');
      if (sort.key === k) sort.dir = -sort.dir;
      else { sort.key = k; sort.dir = ASC.includes(k) ? 1 : -1; }
      headRow.innerHTML = head();
      UI.$('#rtBody', app).innerHTML = sorted().map(rowHtml).join('');
    });
  };

  // A compact list of games with links to box scores.
  UI.gameList = function (games, focus) {
    return `<ul class="glist">${games.map(g => {
      const dayLbl = esc(UI.gameDay(g));
      const cup = UI.cupTag(g) ? `<small class="gl-cup" title="${esc(UI.cupTag(g))}">CUP</small>` : '';
      if (!g.played) {
        const vs = focus ? (g.home === focus ? 'vs ' + g.away : '@ ' + g.home) : g.away + ' @ ' + g.home;
        const opp = focus ? (g.home === focus ? g.away : g.home) : null;
        return `<li><span class="gl-day">${dayLbl}</span>${opp ? UI.logo(opp, 26) : ''}<span class="gl-vs">${esc(vs)}</span>${cup}</li>`;
      }
      const won = focus ? ((g.home === focus) === (g.hs > g.as)) : null;
      const label = focus
        ? `<span class="gl-wl ${won ? 'w' : 'l'}">${won ? 'W' : 'L'}</span>${UI.logo(g.home === focus ? g.away : g.home, 26)}<span class="gl-vs">${esc(g.home === focus ? 'vs ' + g.away : '@ ' + g.home)}</span>`
        : `${UI.logo(g.away, 26)}<span class="gl-vs">${esc(g.away)} ${g.as} <span class="muted">@</span> ${esc(g.home)} ${g.hs}</span>`;
      const score = focus ? `${g.home === focus ? g.hs : g.as}-${g.home === focus ? g.as : g.hs}` : '';
      return `<li><span class="gl-day">${dayLbl}</span>${label}${cup}<span class="gl-res">${score}</span><a class="gl-box" href="#/game/${encodeURIComponent(g.id)}">BOX</a></li>`;
    }).join('')}</ul>`;
  };

  // ---------- Player card ----------
  const GROUPS = [
    ['SHOOTING', [['close', 'Shot Close'], ['mid', 'Mid-Range'], ['three', 'Three-Point'], ['ft', 'Free Throw']]],
    ['FINISHING', [['layup', 'Layup'], ['dunk', 'Dunk'], ['post', 'Post Moves']]],
    ['PLAYMAKING', [['handle', 'Ball Handling'], ['pass', 'Passing']]],
    ['DEFENSE', [['perD', 'On-Ball Defense'], ['intD', 'Interior Defense'], ['steal', 'Steal'], ['block', 'Block']]],
    ['REBOUNDING', [['oreb', 'Offensive Rebound'], ['dreb', 'Defensive Rebound']]],
    ['ATHLETICISM', [['speed', 'Speed'], ['vert', 'Vertical'], ['strength', 'Strength'], ['stamina', 'Stamina'], ['durability', 'Durability']]],
    ['IQ', [['oiq', 'Offensive IQ'], ['diq', 'Defensive IQ']]]
  ];

  // One career table: real seasons before the save (window.CAREER_PRIOR), seasons played in the
  // save (player.careerStats, totals), the season in progress, then a career average row.
  function careerHtml(p) {
    const rows = [];
    const prior = window.CAREER_PRIOR && Array.isArray(window.CAREER_PRIOR[p.id]) ? window.CAREER_PRIOR[p.id] : [];
    prior.forEach(c => rows.push({ year: c.year, team: c.team === 'TOT' && Array.isArray(c.teams) && c.teams.length ? 'TOT (' + c.teams.join(', ') + ')' : c.team, s: c }));
    const seen = new Set(rows.map(r => r.year));
    (Array.isArray(p.careerStats) ? p.careerStats : []).forEach(c => {
      const pg = UI.perGame(c);
      if (!pg) return;
      rows.push({ year: c.year, team: c.team, s: pg, sim: true });
      seen.add(c.year);
    });
    const s = UI.state.season;
    if (s && UI.state.game && !seen.has(s.year)) {
      const pg = UI.perGame(UI.seasonTotals()[p.id]);
      if (pg) rows.push({ year: s.year, team: p.team, s: pg, sim: true, live: true });
    }
    if (!rows.length) return UI.header('CAREER') + '<p class="muted">No NBA games yet.</p>';
    rows.sort((a, b) => a.year - b.year);
    const G = rows.reduce((t, r) => t + (Number(r.s.g) || 0), 0);
    const avg = k => { let w = 0, v = 0; rows.forEach(r => { const x = r.s[k]; if (x == null || isNaN(x) || !r.s.g) return; const n = Number(x) > 1 && /p$/.test(k) ? Number(x) / 100 : Number(x); v += n * r.s.g; w += r.s.g; }); return w ? v / w : null; };
    const cells = st => `<td>${esc(st.g)}</td><td>${UI.fmt1(st.mpg)}</td><td><b>${UI.fmt1(st.pts)}</b></td><td>${UI.fmt1(st.reb)}</td><td>${UI.fmt1(st.ast)}</td><td>${UI.fmt1(st.stl)}</td><td>${UI.fmt1(st.blk)}</td><td>${UI.fmtPct(st.fgp)}</td><td>${UI.fmtPct(st.tpp)}</td><td>${UI.fmtPct(st.ftp)}</td>`;
    const total = { g: G, mpg: avg('mpg'), pts: avg('pts'), reb: avg('reb'), ast: avg('ast'), stl: avg('stl'), blk: avg('blk'), fgp: avg('fgp'), tpp: avg('tpp'), ftp: avg('ftp') };
    return `${UI.header('CAREER', 'Per game, season by season.')}<div class="tscroll"><table class="stats career"><thead><tr><th class="l">SEASON</th><th class="l">TEAM</th><th>G</th><th>MPG</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG%</th><th>3P%</th><th>FT%</th></tr></thead>
      <tbody>${rows.map(r => `<tr class="${r.sim ? 'sim' : ''}"><td class="l">${esc(UI.seasonLabel(r.year))}${r.live ? ' <small class="muted">so far</small>' : ''}</td><td class="l">${esc(r.team || '')}</td>${cells(r.s)}</tr>`).join('')}</tbody>
      <tfoot><tr><td class="l">CAREER</td><td class="l">${rows.length} season${rows.length > 1 ? 's' : ''}</td>${cells(total)}</tr></tfoot></table></div>`;
  }

  P.player = function (app, id) {
    const p = UI.player(id);
    if (!p) { app.innerHTML = UI.empty('PLAYER NOT FOUND', 'No player with the id ' + esc(id) + '.', '<a class="btn" href="#/teams">ALL ROSTERS</a>'); return; }
    const t = UI.team(p.team);
    const parts = String(p.name).split(' ');
    const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
    const last = parts[parts.length - 1];
    const a = p.attrs || {};
    const groups = GROUPS.map(([title, keys]) => {
      const vals = keys.map(k => Number(a[k[0]]) || 0);
      const avg = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
      return `<div class="agroup"><div class="ag-head"><span>${title}</span><b class="${UI.ovrClass(avg)}">${avg}</b></div>
        ${keys.map(([k, label]) => { const v = Number(a[k]) || 0; return `<div class="abar"><span class="ab-l">${label}</span><span class="ab-track"><i class="${UI.ovrClass(v)}" style="width:${Math.max(0, Math.min(100, v))}%"></i></span><span class="ab-v">${v || '-'}</span></div>`; }).join('')}
      </div>`;
    }).join('');

    const career = careerHtml(p);
    const awards = Array.isArray(p.awards) && p.awards.length
      ? `${UI.header('AWARDS')}<ul class="awards">${p.awards.map(a => `<li><b>${esc(a.year ? UI.seasonLabel(a.year) : '')}</b> ${esc(a.award || a.name || a)}</li>`).join('')}</ul>` : '';
    let seasonHtml = '';
    if (UI.state.season) {
      const log = UI.gameLog(p.id).slice(0, 10);
      seasonHtml = `        ${log.length ? `${UI.header('GAME LOG', 'Last 10 games')}<div class="tscroll"><table class="stats"><thead><tr><th class="l">GAME</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG</th><th>3P</th><th>FT</th><th></th></tr></thead><tbody>${log.map(({ game: g, side, row: r }) => {
          const opp = side === 'home' ? g.away : g.home;
          const won = side === 'home' ? g.hs > g.as : g.as > g.hs;
          return `<tr><td class="l">${esc(UI.gameDay(g))} ${side === 'home' ? 'vs' : '@'} ${esc(opp)} <span class="${won ? 'win' : 'loss'}">${won ? 'W' : 'L'}</span></td><td>${Math.round(r.min || 0)}</td><td><b>${r.pts || 0}</b></td><td>${(r.reb != null ? r.reb : (r.oreb || 0) + (r.dreb || 0))}</td><td>${r.ast || 0}</td><td>${r.stl || 0}</td><td>${r.blk || 0}</td><td>${r.fgm || 0}-${r.fga || 0}</td><td>${r.tpm || 0}-${r.tpa || 0}</td><td>${r.ftm || 0}-${r.fta || 0}</td><td><a href="#/game/${encodeURIComponent(g.id)}">BOX</a></td></tr>`;
        }).join('')}</tbody></table></div>` : ''}`;
    }

    const injury = UI.injuryOf(p);
    const inj = injury
      ? `<span class="inj-text">${esc(injury.type || 'Injured')}${injury.games && injury.games < 900 ? ', out ' + injury.games + ' games' : ''}</span>` : (p.retired ? 'Retired' : 'Healthy');
    const cEnd = UI.contractEndOf(p);
    const note = UI.contractNote(p);
    const draft = p.draft && p.draft.year ? `Drafted ${p.draft.year}${p.draft.round ? ', round ' + p.draft.round : ''}${p.draft.pick ? ', pick ' + p.draft.pick : ''}${p.draft.team ? ' by ' + p.draft.team : ''}` : '';
    app.innerHTML = `
      <section class="pcard" style="--c1:${esc((t.colors && t.colors[0]) || '#333')};--c2:${esc((t.colors && t.colors[1]) || '#777')}">
        <div class="pc-photo">${UI.headshot(p, 'hs-big')}</div>
        <div class="pc-info">
          <a class="pc-team" href="#/team/${esc(p.team)}">${UI.logo(p.team, 28)}<span>${esc(UI.teamName(p.team))}</span></a>
          <h1 class="pc-name">${first ? `<span>${esc(first)}</span>` : ''}${esc(last)}</h1>
          <div class="pc-bio">
            <div><small>POS</small><b>${esc(p.pos)}</b></div>
            <div><small>AGE</small><b>${esc(p.age)}</b></div>
            <div><small>HEIGHT</small><b>${UI.fmtHt(p.ht)}</b></div>
            <div><small>WEIGHT</small><b>${esc(p.wt || '-')}</b></div>
            <div><small>SALARY</small><b>${UI.fmtMoney(UI.salaryOf(p))}</b></div>
            <div><small>CONTRACT THRU</small><b>${cEnd ? UI.fmtSeasonEnd(cEnd) : '-'}</b></div>
          </div>
          <div class="pc-status"><small>STATUS</small> ${inj}${note ? ` <span class="muted">| ${esc(note)}</span>` : ''}${typeof p.mood === 'number' ? ` <span class="muted">| Mood ${Math.round(p.mood)}</span>` : ''}</div>
          ${draft ? `<div class="pc-status muted">${esc(draft)}</div>` : ''}
        </div>
        <div class="pc-ratings">
          <div class="pc-ovr"><b>${esc(p.ovr)}</b><small>OVERALL</small></div>
        </div>
      </section>
      ${UI.header('ATTRIBUTES', '2K13 scale, 25 to 99.')}
      <div class="agroups">${groups}</div>
      ${career}
      ${seasonHtml}
      ${awards}`;
  };

  // ---------- League menu ----------
  P.league = function (app) {
    const has = n => typeof UI.pages[n] === 'function';
    const tiles = [
      has('news') && UI.tile('#/news', 'news', 'NEWS'),
      has('news') && UI.tile('#/news/transactions', 'moves', 'TRANSACTIONS'),
      has('awards') && UI.tile('#/awards', 'awards', 'AWARDS'),
      has('history') && UI.tile('#/history', 'history', 'HISTORY'),
      UI.tile('#/playoffs', 'playoffs', 'PLAYOFFS'),
      has('draft') && UI.tile('#/draft', 'draft', 'DRAFT'),
      UI.tile('#/classes', 'classes', 'DRAFT CLASSES'),
      UI.tile('#/teams', 'teams', 'ALL TEAMS')
    ].filter(Boolean);
    app.innerHTML = UI.header('LEAGUE') + `<div class="tile-grid">${tiles.join('')}</div>`;
  };

  // ---------- Draft classes (hub browser over window.DRAFTS) ----------
  // Sortable columns: tap a header to sort, tap again to flip (draft order by default). The header
  // buttons are full-cell tap targets, at least 44 px tall (css/style.css .classes .th-sort).
  const classSort = { key: 'pick', dir: 1 };
  const CLASS_COLS = [['pick', 'PICK', ''], ['name', 'PLAYER', 'l'], ['pos', 'POS', ''], ['age', 'AGE', ''], ['ht', 'HT', 'hide-sm'], ['ovr', 'OVR', '']];
  const CLASS_ASC = ['pick', 'name', 'pos', 'age'];
  // Drafts before the game's class files (data/draft-results.js): the real board, with each player's rating today.
  function pastDraft(app, year, years) {
    const rows = (window.DRAFT_RESULTS || {})[year] || [];
    const row = r => {
      const p = r[1] ? UI.player(r[1]) : null, live = p && !p.retired;
      return `<tr><td>${esc(r[0])}</td>
        <td class="l">${p ? `<a class="cl-name" href="#/player/${esc(p.id)}"><span class="cl-hs">${UI.headshot(p)}</span><span>${esc(r[2])}</span></a>` : esc(r[2])}</td>
        <td class="l">${r[3] ? UI.logo(r[3], 20) + ' ' + esc(r[3]) : ''}</td><td class="l hide-sm">${esc(r[4] || '')}</td>
        <td class="${live ? UI.ovrClass(p.ovr) : ''}">${live ? '<b>' + esc(p.ovr) + '</b>' + UI.mv(p) : p && p.retired ? '<span class="muted">RET</span>' : '<span class="muted">-</span>'}</td></tr>`;
    };
    app.innerHTML = UI.header('DRAFT CLASSES', 'The real ' + year + ' draft. OVR is the player\'s rating today in this league.') +
      `<div class="tabs year-tabs">${years.map(y => `<a href="#/classes/${y}" class="${y === year ? 'on' : ''}">${y}</a>`).join('')}</div>
      <div class="tscroll"><table class="stats classes"><thead><tr><th>PICK</th><th class="l">PLAYER</th><th class="l">TEAM</th><th class="l hide-sm">FROM</th><th>OVR</th></tr></thead>
      <tbody>${rows.map(row).join('')}</tbody></table></div>`;
  }
  P.classes = function (app, arg) {
    const D = window.DRAFTS;
    if (!D || !Object.keys(D).length) { app.innerHTML = UI.header('DRAFT CLASSES') + UI.empty('DRAFT CLASSES NOT LOADED', 'The draft data file <code>data/drafts.js</code> has not loaded.'); return; }
    const past = Object.keys(window.DRAFT_RESULTS || {}).map(Number).filter(y => !D[y]);
    const years = Object.keys(D).map(Number).concat(past).sort((a, b) => a - b);
    const want = Number(arg), first = Object.keys(D).map(Number).sort((a, b) => a - b)[0];
    const year = years.includes(want) ? want : first;
    if (!D[year]) { pastDraft(app, year, years); return; }
    const pickOf = p => (p.undrafted ? 999 : p.realPick || 998);
    const val = (p, k) => (k === 'pick' ? pickOf(p) : k === 'name' ? String(p.name || '') : k === 'pos' ? String(p.pos || '') : Number(p[k]) || 0);
    const sorted = () => D[year].slice().sort((a, b) => {
      const x = val(a, classSort.key), y = val(b, classSort.key);
      const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
      return c * classSort.dir || pickOf(a) - pickOf(b) || (b.ovr || 0) - (a.ovr || 0);
    });
    const rowHtml = p => {
      const live = UI.player(p.id) || p;
      const stash = p.arrivalYear && p.arrivalYear > year + 1 ? `<span class="badge badge-dim">OVERSEAS</span>` : '';
      return `<tr><td>${p.undrafted ? '<span class="muted">UDFA</span>' : esc(p.realPick || '-')}</td>
        <td class="l"><a class="cl-name" href="#/player/${esc(p.id)}"><span class="cl-hs">${UI.headshot(live)}</span><span>${esc(p.name)} ${stash}</span></a></td>
        <td>${esc(p.pos)}</td><td>${esc(p.age)}</td><td class="hide-sm">${UI.fmtHt(p.ht)}</td>${(() => {
          // a class still to be drafted: the user's scouting view (js/draft.js userView), a range until scouted
          const g = UI.state.game, V = window.DRAFT && window.DRAFT.userView;
          const v = g && V && live && live.team === 'DRAFT' ? V(g, live) : null;
          return v && !v.scouted ? `<td><span class="ftd-range" title="Not scouted yet">${v.lo}-${v.hi}</span></td>` : `<td class="${UI.ovrClass(p.ovr)}"><b>${esc(p.ovr)}</b></td>`;
        })()}</tr>`;
    };
    const head = () => CLASS_COLS.map(([k, l, cls]) => {
      const on = classSort.key === k;
      return `<th class="${cls} th-s${on ? ' on' : ''}" aria-sort="${on ? (classSort.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" class="th-sort" data-csort="${k}" title="Sort by ${esc(l.toLowerCase())}">${l}<i aria-hidden="true">${on ? (classSort.dir < 0 ? '&#9660;' : '&#9650;') : ''}</i></button></th>`;
    }).join('');
    app.innerHTML = UI.header('DRAFT CLASSES', 'Draft-day ratings. Each class enters the league on its draft day. Tap a column to sort.') +
      `<div class="tabs year-tabs">${years.map(y => `<a href="#/classes/${y}" class="${y === year ? 'on' : ''}">${y}</a>`).join('')}</div>
      <div class="tscroll"><table class="stats classes"><thead><tr id="clHead">${head()}</tr></thead><tbody id="clBody">${sorted().map(rowHtml).join('')}</tbody></table></div>`;
    const thead = UI.$('#clHead', app);
    if (thead) thead.addEventListener('click', e => {
      const b = e.target.closest('[data-csort]');
      if (!b) return;
      const k = b.getAttribute('data-csort');
      if (classSort.key === k) classSort.dir = -classSort.dir;
      else { classSort.key = k; classSort.dir = CLASS_ASC.includes(k) ? 1 : -1; }
      thead.innerHTML = head();
      UI.$('#clBody', app).innerHTML = sorted().map(rowHtml).join('');
    });
  };

})();
