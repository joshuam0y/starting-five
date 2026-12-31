// #/vault: The Vault, the private card-collecting mode. Every action goes to the server (supabase/vault.sql) through
// UI.profile.rpc; with ?vaultmock=1 it goes to js/vault-mock.js instead (this browser only, no allowlist).
// Screens: team pick, home (lineup, missions), store, cards, sets, game, board, ladder. Not linked from any menu.
(function () {
  'use strict';
  const UI = window.UI, R = window.VAULT_RULES;
  if (!UI || !R) return;
  const P = UI.pages = UI.pages || {}, esc = UI.esc;
  // the practice copy: only on this computer (localhost), never on the live site
  const MOCK = /[?&]vaultmock=1\b/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const rpc = (n, a) => (MOCK ? window.VAULT_MOCK.rpc(n, a) : UI.profile.rpc(n, a));
  const S = { st: null, view: 'home', sel: [], selMode: false, feedFor: null, sort: 'power', setKind: 'mine', setQ: '', openSet: null, reveal: null, busy: false, ladder: null, pickTeam: null, slot: null };
  const TIER_CLS = t => 'vt' + t;
  const fmt = n => Number(n || 0).toLocaleString('en-US');
  const short = y => (y - 1) + '-' + String(y).slice(2);
  const err = e => UI.toast((e && e.message) || String(e), 'error');

  // ---------- data ----------
  let dataP = null;
  const loadData = () => dataP || (dataP = window.VAULT_CARDS ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'data/vault-cards.js'; s.onload = res; s.onerror = () => { dataP = null; rej(new Error('The cards did not load.')); };
    document.head.appendChild(s);
  }));
  let CATI = null;
  const catById = id => {
    if (!CATI) { CATI = {}; const f = window.VAULT_CARDS.fields; window.VAULT_CARDS.rows.forEach(r => { const o = {}; f.forEach((k, i) => { o[k] = r[i]; }); CATI[o.id] = o; }); }
    return CATI[id];
  };
  const catSnap = id => { const c = catById(id); return c && Object.assign({}, c, { base: c.id.split('@')[0], level: 1, stars: 0, pro: false, pro_pct: 0, off: R.power(c.off, c.tier, 1, 0, 0), def: R.power(c.def, c.tier, 1, 0, 0), reb: R.power(c.reb, c.tier, 1, 0, 0), pm: R.power(c.pm, c.tier, 1, 0, 0) }); };
  async function refresh() { S.st = await rpc('vault_state'); return S.st; }
  // a sound for each thing that went through
  const ACT_SND = { vault_claim_login: 'coin', vault_claim_weekly: 'coin', vault_claim_mission: 'coin', vault_quick_sell: 'coin', vault_trade_up: 'chime', vault_set_chase: 'tick', vault_buy_cards: 'lock',
    vault_feed: 'chime', vault_combine: 'land', vault_claim_set: 'land', vault_start: 'chime', vault_refill_energy: 'chime', vault_start_match: 'whistle', vault_buy_boost: 'lock' };
  async function act(name, args, after) {
    if (S.busy) return null;
    S.busy = true;
    try { const r = await rpc(name, args); await refresh(); if (ACT_SND[name]) snd(ACT_SND[name]); if (after) after(r); return r; } catch (e) { err(e); return null; } finally { S.busy = false; draw(); }
  }

  // ---------- a card ----------
  const snd = n => { try { if (window.SFX) window.SFX.play(n); } catch (e) { /* no sound */ } };
  const baseOf = c => c.base || String(c.card_id || c.id).split('@')[0];
  function face(c) { return UI.faceGen(baseOf(c) + '|' + c.name, c.c1, '#e9e9e9'); }
  // the real headshot (NBA, then Basketball-Reference), the drawn face if neither loads or the no-art switch is on
  function pic(c, cls) {
    const b = baseOf(c), id = (window.VAULT_CARDS.nba || {})[b], nba = UI.realPhoto ? UI.realPhoto(id) : id, br = UI.brHeadshot({ id: b }), gen = UI.faceGen(b + '|' + c.name, c.c1 || '#444', '#e9e9e9');
    if (!(nba || br) || UI.noArt()) return `<img class="hs hs-gen ${cls || ''}" src="${gen}" alt="">`;
    return `<img class="hs${nba ? '' : ' hs-br'} ${cls || ''}" src="${nba ? `https://cdn.nba.com/headshots/nba/latest/260x190/${nba}.png` : br}" alt="" loading="lazy" referrerpolicy="no-referrer" data-br="${nba ? br : ''}" data-g="${esc(gen)}" onerror="var b=this.dataset.br;if(b){this.dataset.br='';this.src=b;this.classList.add('hs-br');return}this.onerror=null;this.src=this.dataset.g;this.classList.remove('hs-br');this.classList.add('hs-gen')">`;
  }
  // boost art: a flame, a lock, a ticket, a clock
  const BOOST_ICON = {
    hot: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"/></svg>',
    clamp: '<svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>',
    pass: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z"/></svg>',
    clutch: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 4v5l4 2-1 2-5-3V7z"/></svg>'
  };
  const bIcon = k => `<span class="vx-bi b-${k}">${BOOST_ICON[k]}</span>`;
  // the score as shown: an overtime win counts as a fifth quarter, 3-2
  function shownWins(m) {
    let a = m.my_wins, b = m.opp_wins;
    if (m.status !== 'live' && m.log && m.log.length === 5) { const w = m.log[4].w; if (w === 'me' || (w === 'tie' && m.status === 'won')) a++; else b++; }
    return [a, b];
  }
  function cardHtml(c, o) {
    o = o || {};
    const lvl = c.level || 1, need = R.xpNeed(lvl, c.tier), xp = lvl >= R.maxLevel(c.tier) ? 100 : Math.min(100, Math.round(100 * (c.xp || 0) / need));
    const stars = c.pro ? '<span class="vc-crown" title="Pro">&#9819;</span>' + '<span class="vc-star">&#9733;</span>'.repeat(c.stars || 0) : '';
    const season = /s$/.test(String(c.card_id || '')) ? '2026-27' : short(c.season);
    const pr = c.prestige || 0, prs = pr ? `<span class="vc-pres" title="Prestige ${pr}">${'<i></i>'.repeat(pr)}</span>` : '';
    return `<div class="vc ${TIER_CLS(c.tier)}${pr ? ' pr' + pr : ''}${o.small ? ' sm' : ''}${o.sel ? ' sel' : ''}${o.used ? ' used' : ''}${o.lineup ? ' inl' : ''}" style="--c1:${esc(c.c1 || '#333')};--c2:${esc(c.c2 || '#999')}"${o.attr || ''}>
      <div class="vc-in"><span class="vc-num">${esc(c.num || '')}</span><span class="vc-shine"></span>
      <span class="vc-tier">${esc(R.TIERS[c.tier])}</span><span class="vc-kind k-${esc(String(c.kind).toLowerCase())}">${esc(c.kind)}</span>
      ${pic(c, 'vc-face')}
      <span class="vc-pro">${stars}</span>${prs}
      <b class="vc-name">${esc(c.name)}</b><small class="vc-sub">${esc(season)} ${esc(c.team)} | ${esc(String(c.pos).split('-')[0])}</small>
      <span class="vc-stats">${R.STATS.map(s => `<i class="${o.hi && o.hi.indexOf(s) >= 0 ? 'hi' : ''}" title="${R.STAT_NAME[s]}"><u>${R.STAT_LABEL[s]}</u>${R.disp(c[s])}</i>`).join('')}</span>
      <span class="vc-xp"><i style="width:${xp}%"></i><em>LV ${lvl}</em></span>${o.lineup ? '<span class="vc-tag">LINEUP</span>' : ''}${o.pv != null ? `<span class="vc-pv">+${fmt(R.pts(o.pv))}<small>THIS QUARTER</small></span>` : ''}</div></div>`;
  }
  UI.vaultCard = cardHtml; UI.vaultLoad = loadData;   // the profile page draws a saved five with it
  const silhouette = c => `<div class="vc sm ghost ${TIER_CLS(c.tier)}"><div class="vc-in"><span class="vc-tier">${esc(R.TIERS[c.tier])}</span><span class="vc-ghost"></span><b class="vc-name">${esc(c.name)}</b><small class="vc-sub">${esc(short(c.season))} ${esc(c.team)}</small></div></div>`;

  // ---------- shell ----------
  let APP = null;
  const TABS = [['home', 'HOME'], ['board', 'BOARD'], ['store', 'STORE'], ['cards', 'CARDS'], ['sets', 'SETS'], ['quests', 'QUESTS']];
  // your five's power and how far along the board rank it is (a bar, no numbers)
  function rankInfo() {
    const st = S.st, by = {}; st.cards.forEach(c => { by[c.uid] = c; });
    const five = (st.lineup || []).map(id => by[id]).filter(Boolean), pw = five.length ? Math.floor(five.reduce((t, c) => t + R.strength(c), 0) / five.length) : 0;
    const step = st.board ? st.board.step : 0, bt = Math.floor(step / 3), sub = step % 3, [f, n] = R.rankBand(bt);
    const a = R.RANK_AT[bt] + (n - f) * sub / 3, z = sub < 2 ? R.RANK_AT[bt] + (n - f) * (sub + 1) / 3 : n;
    return { five, pw, step, bt, sub, pct: step >= R.MAX_STEP ? 100 : Math.max(0, Math.min(100, Math.round(100 * (pw - a) / (z - a)))) };
  }
  function topBar() {
    const w = S.st.wallet, m = Math.floor(w.next_in / 60), s = w.next_in % 60, ri = rankInfo();
    return `<div class="vx-top"><div class="vx-picks-big${w.picks ? ' has' : ''}"><b>${w.picks}</b><small>PICK${w.picks === 1 ? '' : 'S'}</small></div>
      <a class="vx-rankmini ${TIER_CLS(ri.bt)}" href="#/vault/board"><span class="vx-shield sm"><svg viewBox="0 0 64 74"><path d="M32 3 59 13v26c0 18-12 28-27 32C17 67 5 57 5 39V13z" fill="var(--t1)" stroke="var(--t2)" stroke-width="3"/></svg><b>${['I', 'II', 'III'][ri.sub]}</b></span>
        <span class="vx-rm-t"><small>${R.TIERS[ri.bt]}</small><span class="vx-rm-bar"><i style="width:${ri.pct}%"></i></span></span></a>
      <span class="vx-pill coin">${fmt(w.coins)}</span><span class="vx-pill nrg">${w.energy}/${R.ENERGY_MAX}${w.energy < R.ENERGY_MAX ? ' <small>+1 ' + m + ':' + String(s).padStart(2, '0') + '</small>' : ''}</span>
      ${window.SFX ? `<button type="button" class="vx-chip" data-act="sound" title="Sound">${window.SFX.on ? '&#9835;' : '&#9835; OFF'}</button>` : ''}${MOCK || S.st.tester ? '<button type="button" class="vx-chip" data-act="mockreset" title="Start over">RESET</button>' : ''}</div>
      <nav class="vx-tabs">${TABS.map(([k, l]) => `<a href="#/vault/${k}" class="${S.view === k ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
  }
  function draw() {
    if (!APP || !APP.isConnected || !S.st) return;
    if (!S.fx && S.fxq && S.fxq.length && !S.anim && !S.reveal) S.fx = S.fxq.shift();
    if (S.st.needs_team) { APP.innerHTML = `<div class="vx">${teamPicker()}</div>`; return; }
    const live = S.st.match;
    const v = S.view === 'game' || (live && S.view === 'home' && S.resume) ? 'game' : S.view;
    const body = { home, board, store, cards, sets, quests, ladder, game, upgrade }[v] || home;
    APP.innerHTML = `<div class="vx${v === 'game' ? ' vx-g' : ''}">${v === 'game' ? topBar().split('<nav')[0] : topBar()}<div class="vx-body">${body()}</div>${S.anim ? animHtml() : ''}${S.ask ? askHtml() : ''}${S.tour != null ? tourHtml() : ''}${S.pt != null ? ptHtml() : ''}${S.reveal ? revealHtml() : ''}${S.slot != null ? slotPicker() : ''}${S.detail ? detailHtml() : ''}${S.fx ? fxHtml() : ''}</div>`;
    if (S.fx && !S.fx.started) startFx();
  }

  // ---------- team pick ----------
  function teamPicker() {
    const V = window.VAULT_CARDS, teams = (V.teams || []).filter(t => V.starters[t.abbr]).sort((a, b) => (a.city + a.name < b.city + b.name ? -1 : 1));
    const t = S.pickTeam && teams.find(x => x.abbr === S.pickTeam);
    return `<div class="vx-hero"><h2>PICK YOUR TEAM</h2><p>Your first five come from their roster. Meet them after the tour.</p></div>
      <div class="vx-teams">${teams.map(x => `<button type="button" class="vx-team${S.pickTeam === x.abbr ? ' on' : ''}" data-team="${esc(x.abbr)}" style="--c1:${esc(x.colors[0])};--c2:${esc(x.colors[1] || '#fff')}">
        ${x.logo && !UI.noArt() ? `<img src="${esc(x.logo)}" alt="" loading="lazy" onerror="this.remove()">` : `<b class="vx-tl">${esc(x.abbr)}</b>`}<small>${esc(x.name.toUpperCase())}</small></button>`).join('')}</div>
      ${t ? `<div class="vx-five"><h3>${esc((t.city + ' ' + t.name).toUpperCase())}</h3>
        <button type="button" class="vx-btn gold big" data-act="start">START WITH THE ${esc(t.name.toUpperCase())}</button></div>` : ''}`;
  }

  // ---------- first-time tour: four short screens you play with, using your own cards ----------
  const TOUR = [
    ['YOUR FIVE', 'Five cards play every game. Tap a stat to see what it does.'],
    ['FOUR QUARTERS', 'Each quarter picks a stat. Tap your card to play it. The bigger number wins.'],
    ['THE BOARD', 'After every game you flip tiles on the board. Tap a few.'],
    ['GET BETTER', 'Feed spare cards to level one up. Tap FEED.']
  ];
  const STAT_HELP = { off: 'OFFENSE: scoring. Shooters and finishers have it.', def: 'DEFENSE: stopping the other side. Big for stoppers.', reb: 'REBOUNDING: the boards. Bigs live here.', pm: 'PLAYMAKING: passing and handle. Guards shine.' };
  // the tour shows five of the best cards in the game (not your team), so you see what is possible
  let SHOW = null;
  const tourFive = () => {
    if (!SHOW) {
      const V = window.VAULT_CARDS, f = V.fields, seen = {}, rows = V.rows.map(r => { const o = {}; f.forEach((k, i) => { o[k] = r[i]; }); return o; })
        .filter(o => !o.starter && !o.reward_of && o.tier >= 7).sort((a, b) => b.tier - a.tier || b.ovr - a.ovr);
      SHOW = rows.filter(o => { const b = o.id.split('@')[0]; if (seen[b]) return false; seen[b] = 1; return true; }).slice(0, 21).map(o => Object.assign(catSnap(o.id), { card_id: o.id }));
    }
    return SHOW.slice(0, 5);
  };
  const tourAll = () => { tourFive(); return SHOW; };
  function tourBody(i, d) {
    const five = tourFive();
    if (i === 0) {
      return `<div class="vx-t-cards">${five.map(c => cardHtml(c, { small: true, hi: d.stat ? [d.stat] : [] })).join('')}</div>
        <div class="vx-t-stats">${R.STATS.map(k => `<button type="button" class="vx-t-stat${d.stat === k ? ' on' : ''}" data-act="tourdemo" data-k="stat" data-v="${k}"><b>${R.STAT_LABEL[k]}</b></button>`).join('')}</div>
        <p class="vx-t-help">${d.stat ? STAT_HELP[d.stat] : 'TAP OFF, DEF, REB OR PM'}</p>`;
    }
    if (i === 1) {
      const me = five[0], V = window.VAULT_CARDS, ids = Object.keys(V.starters).map(k => V.starters[k][3]).filter(Boolean), opp = Object.assign(catSnap(ids[3] || ids[0]), { card_id: ids[3] || ids[0] });
      const st = 'off', mine = me[st] * (d.hot ? 1.2 : 1), theirs = opp[st];
      const won = mine >= theirs;
      return `<div class="vx-t-q"><small>QUARTER 1</small><b>OFFENSE</b></div>
        <div class="vx-t-vs"><div class="vx-t-side"><small>THEM</small>${cardHtml(opp, { small: true, hi: [st] })}${d.played ? `<strong class="vx-t-n">${fmt(R.pts(theirs))}</strong>` : ''}</div>
          <i>VS</i><div class="vx-t-side"><small>YOU</small><div class="vx-t-tap${d.played ? '' : ' pulse'}" data-act="tourdemo" data-k="play">${cardHtml(me, { small: true, hi: [st] })}</div>${d.played ? `<strong class="vx-t-n">${fmt(R.pts(Math.round(mine)))}</strong>` : ''}</div></div>
        ${d.played ? `<div class="vx-t-res ${won ? 'win' : 'lose'}">${won ? 'YOU WIN THE QUARTER' : 'THEY WIN THE QUARTER'}</div><p class="vx-t-help">Win 3 of 4 quarters to win the game. A card plays one quarter only.</p>`
          : `<p class="vx-t-help">TAP YOUR CARD</p>`}
        <button type="button" class="vx-t-boost${d.hot ? ' on' : ''}" data-act="tourdemo" data-k="hot">${bIcon('hot')}<span><b>HOT HAND</b><small>${d.hot ? 'ON: your cards score 20% more' : 'Tap to try a boost'}</small></span></button>`;
    }
    if (i === 2) {
      const all = tourAll(), top = all[0], pl = all.slice(1), T = [];
      for (let j = 0, q = 0; j < 25; j++) T.push(j === 12 ? { k: 'top', card: top } : j === 3 || j === 19 ? { k: 'coins', coins: 250 } : j === 8 ? { k: 'boost', boost: 'hot' } : { k: 'card', card: pl[q++ % pl.length] });
      const b = d.b || {}, n = Object.keys(b).length;
      return `<div class="vx-t-count"><b>${n}</b> / 25 FLIPPED</div>
        <div class="vx-bd vx-bd-t">${T.map((t, j) => `<div class="vx-tile${b[j] ? ' open' : ''}${d.last === j ? ' just' : ''}" data-act="tourdemo" data-k="tile" data-v="${j}"><div class="vx-tile-in"><div class="vx-tb vt0"><span class="vc-shine"></span></div><div class="vx-tf">${b[j] ? tileFace(t) : ''}</div></div></div>`).join('')}</div>
        <p class="vx-t-help">${b[12] ? 'THE TOP CARD: a better player and a fresh board.' : n >= 8 ? 'One tile hides the TOP CARD. Find it.' : n ? 'Players, coins and boosts hide on the board.' : 'TAP A TILE'}</p>`;
    }
    const c = five[four(five)] || five[0], lv = d.fed ? 2 : 1, a = (k, l) => R.power(rawOf(c.card_id)[k], c.tier, l, 0, 0, 0);
    return `<div class="vx-t-up"><div class="vx-t-card${d.fed ? ' pop' : ''}">${cardHtml(Object.assign({}, c, d.fed ? { level: 2, off: a('off', 2), def: a('def', 2), reb: a('reb', 2), pm: a('pm', 2) } : {}), {})}</div>
      <div class="vx-t-lv"><div class="vx-xpbar"><i style="width:${d.fed ? 100 : 18}%"></i><span>${d.fed ? 'LV 1 &#8594; LV 2' : 'LV 1'}</span></div>
        <button type="button" class="vx-btn gold big" data-act="tourdemo" data-k="feed"${d.fed ? ' disabled' : ''}>${d.fed ? 'LEVELED UP' : 'FEED A SPARE CARD'}</button></div></div>
      <div class="vx-t-pro"><span class="vx-t-crown">&#9819;</span><span><b>TWO COPIES MAKE A PRO</b><small>Then two Pros add stars. Finish collections for coins and packs.</small></span></div>`;
  }
  const four = f => f.length - 1;
  function tourHtml() {
    const i = S.tour, last = i >= TOUR.length - 1, t = TOUR[i], d = S.tourD = S.tourD || {};
    return `<div class="vx-ov reveal"><div class="vx-rev vx-tour vx-tour2"><div class="vx-tdots">${TOUR.map((x, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('')}</div>
      <h3>${esc(t[0])}</h3><p>${esc(t[1])}</p><div class="vx-t-body" key="${i}">${tourBody(i, d)}</div>
      <div class="vx-tnav">${i ? '<button type="button" class="vx-btn" data-act="tourback">BACK</button>' : '<span></span>'}<button type="button" class="vx-btn gold big" data-act="${last ? 'tourdone' : 'tournext'}">${last ? 'OPEN YOUR TEAM' : 'NEXT'}</button></div></div></div>`;
  }

  // first ever game: coach marks per quarter, then a tour after the win
  const TIPS = ['FIRST GAME: TAP A CARD, THEN LOCK IN. THE HIGHER NUMBER WINS THE QUARTER.', 'EACH CARD PLAYS ONCE. BOOSTS ARE OPTIONAL: TAP ONE TO ADD A BONUS.', 'SAVE YOUR BEST CARD FOR THE HARD QUARTERS.', 'WIN 3 OF 4 QUARTERS TO WIN THE GAME.'];
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  function firstTip(m) {
    if (((S.st.life || []).find(x => x.id === 'l_game25') || {}).val !== 0 || lsGet('a13-vault-tour')) return '';
    lsSet('a13-vault-first', '1');
    return `<em class="vx-first">${TIPS[Math.min(m.q, TIPS.length - 1)]}</em>`;
  }
  const PT = [
    ['NICE WIN', 'That is how every game works. Now a quick look around.', 'Win games to earn board picks and coins.'],
    ['THE BOARD', 'Each win gives you picks. Flip tiles for cards, coins and boosts.', 'One tile hides the TOP CARD. Find it for a fresh board.'],
    ['THE STORE', 'Spend coins on packs and boosts.', 'Bronze is cheap. Higher packs give better cards.'],
    ['YOUR CARDS', 'Swap who plays, or feed spares to level a card up.', 'Two copies make a Pro. Tap a card for details.'],
    ['SETS', 'Collect a full set for coins and packs. Chase one to aim your packs at it.', 'Tap CHASE on a set you like.'],
    ['QUESTS', 'Daily and weekly goals pay coins. Claim them from Home.', 'Easy coins, check back each day.'],
    ['RANKED', 'Climb the ladder as you win. Your rank shows on your profile.', 'Higher ranks, bigger rewards.']
  ];
  function ptHtml() {
    const i = S.pt, last = i >= PT.length - 1, t = PT[i];
    return `<div class="vx-ov reveal"><div class="vx-rev vx-tour vx-tour2"><div class="vx-tdots">${PT.map((x, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('')}</div>
      <h3>${esc(t[0])}</h3><p>${esc(t[1])}</p><p class="vx-t-help">${esc(t[2])}</p>
      <div class="vx-tnav">${i ? '<button type="button" class="vx-btn" data-act="ptback">BACK</button>' : '<span></span>'}<button type="button" class="vx-btn gold big" data-act="${last ? 'ptdone' : 'ptnext'}">${last ? 'ALL SET, READY TO PLAY' : 'NEXT'}</button></div></div></div>`;
  }

  // ---------- home ----------
  function home() {
    const st = S.st, w = st.wallet, ri = rankInfo(), five = ri.five, chem = five.map(c => R.chemPct(c, five));
    const live = st.match, firstGame = ((st.life || []).find(q => q.id === 'l_game25') || {}).val === 0;
    return `${st.prize ? `<div class="vx-note gold">LAST WEEK: #${st.prize.rank} | ${fmt(st.prize.coins)} COINS <button type="button" class="vx-btn gold" data-act="weekly">CLAIM</button></div>` : ''}
      ${(() => { const n = ((st.weekly || {}).quests || []).filter(q => !q.claimed && q.prog >= q.goal).length + (st.life || []).filter(q => !q.claimed && q.val >= q.goal).length; return n ? `<a class="vx-note gold" href="#/vault/quests">${n} QUEST${n === 1 ? '' : 'S'} READY TO CLAIM <span class="vx-btn gold">VIEW</span></a>` : ''; })()}
      ${w.login_ready ? `<div class="vx-note">DAILY REWARD | DAY ${w.streak + 1 > 7 ? 7 : w.streak + 1} <button type="button" class="vx-btn gold" data-act="login">CLAIM</button></div>` : ''}
      <section class="vx-card"><div class="vx-h"><h3>YOUR FIVE</h3><small>${R.disp1(ri.pw)} POWER</small></div>
        <div class="vx-row lineup">${five.map((c, i) => `<div class="vx-slot">${cardHtml(c, { small: true, attr: ` data-slot="${i}"` })}${chem[i] ? `<em class="vx-chem">+${chem[i]}% TEAM</em>` : ''}</div>`).join('')}</div>
        <p class="vx-tip">Tap a card to swap it. ${chem.some(x => x) ? '' : 'Cards from the same team give each other +3%.'}</p></section>
      <section class="vx-play">${firstGame && !live ? '<div class="vx-note gold">YOUR FIRST GAME. TAP PLAY.</div>' : ''}${live ? `<button type="button" class="vx-btn gold big" data-act="resume">BACK TO THE GAME</button>` : `
        <button type="button" class="vx-btn gold big vx-playbig${firstGame ? ' pulse' : ''}" data-act="play" data-kind="ranked"${w.energy < 1 ? ' disabled' : ''}>PLAY</button>`}
        ${w.energy < R.ENERGY_MAX ? `<div class="vx-refill"><button type="button" class="vx-btn" data-act="refill" data-how="coins">REFILL ${R.REFILL_COINS} COINS</button>${R.ADS_ON ? `<button type="button" class="vx-btn" data-act="refill" data-how="ad"${w.ads_left ? '' : ' disabled'}>WATCH AD (${w.ads_left})</button>` : ''}</div>` : ''}
        <div class="vx-play-links">${w.picks ? `<a class="vx-btn" href="#/vault/board">${w.picks} BOARD PICK${w.picks === 1 ? '' : 'S'}</a>` : ''}<a href="#/vault/ladder">SEE STANDINGS</a></div></section>
      <div class="vx-cols"><section class="vx-card"><div class="vx-h"><h3>TODAY</h3><a href="#/vault/quests" class="vx-more">ALL QUESTS</a></div>
        ${(st.missions || []).map(m => questRow(m.label || R.MISSIONS.find(x => x.id === m.id).label, m.coins + (m.boost ? '' : ''), m.prog, m.goal, m.claimed, 'mission', m.id, m.boost ? ' + ' + R.BOOSTS[m.boost].name : '')).join('')}</section>
      <section class="vx-card"><div class="vx-h"><h3>BOOSTS</h3><small>ONE PER QUARTER</small></div><div class="vx-boosts">${R.BOOST_KEYS.map(k => `<span class="vx-boost b-${k}">${bIcon(k)}<span><b>${R.BOOSTS[k].name} x${(w.boosts || {})[k] || 0}</b><small>${R.BOOSTS[k].text}</small></span></span>`).join('')}</div></section></div>`;
  }
  // one quest row: label, bar, claim
  function questRow(label, coins, prog, goal, claimed, act, id, extra) {
    const done = prog >= goal;
    if (act !== 'life') coins = Math.floor(coins * R.incomeMult(Math.floor(((S.st.board || {}).step || 0) / 3)) / 100);   // quest coins grow with your board tier
    return `<div class="vx-mis"><span><b>${esc(label)}</b><small>${fmt(coins)} COINS${extra || ''}</small></span>
      <span class="vx-bar"><i style="width:${Math.min(100, Math.round(100 * prog / goal))}%"></i><em>${Math.min(prog, goal)}/${goal}</em></span>
      ${claimed ? '<span class="vx-done">DONE</span>' : `<button type="button" class="vx-btn${done ? ' gold' : ''}" data-act="${act}" data-id="${esc(id)}"${done ? '' : ' disabled'}>${done ? 'CLAIM' : LOCK}</button>`}</div>`;
  }
  // ---------- quests ----------
  function quests() {
    const st = S.st, wk = st.weekly, tm = st.timed, bt = Math.floor(st.board.step / 3), ch = {};
    (st.chal || []).forEach(c => { ch[c.tier + ':' + c.idx] = c; });
    const allDone = wk.quests.every(q => q.claimed);
    const timed = tm.picked ? (() => { const q = R.TIMED.find(x => x.id === tm.picked), h = Math.floor((tm.left || 0) / 3600), m = Math.floor(((tm.left || 0) % 3600) / 60);
        return `<div class="vx-h"><h3>24 HOUR QUEST</h3><small>${h}H ${m}M LEFT</small></div>${questRow(q.label, q.coins, tm.prog, q.goal, false, 'timedclaim', q.id)}`; })()
      : `<div class="vx-h"><h3>PICK A 24 HOUR QUEST</h3><small>ONE OF THREE</small></div><div class="vx-offers">${tm.offers.map(id => { const q = R.TIMED.find(x => x.id === id);
        return `<button type="button" class="vx-offer" data-act="timedpick" data-id="${id}"><b>${esc(q.label)}</b><small>${fmt(Math.floor(q.coins * R.incomeMult(Math.floor(((S.st.board || {}).step || 0) / 3)) / 100))} COINS</small></button>`; }).join('')}</div><p class="vx-tip">Start the clock when you pick. Miss it and it expires.</p>`;
    const tiers = []; for (let t = 0; t <= Math.min(9, bt); t++) tiers.push(t);
    return `<section class="vx-card"><div class="vx-h"><h3>WEEKLY</h3><small>RESETS MONDAY</small></div>
        ${wk.quests.map(q => questRow(q.label || R.WEEKLY.find(x => x.id === q.id).label, q.coins, q.prog, q.goal, q.claimed, 'wq', q.id)).join('')}
        <div class="vx-mis"><span><b>WEEKLY PACK</b><small>5 CARDS AT YOUR BOARD TIER | ALL THREE DONE</small></span><span></span>
          ${wk.pack ? '<span class="vx-done">DONE</span>' : `<button type="button" class="vx-btn${allDone ? ' gold' : ''}" data-act="wpack"${allDone ? '' : ' disabled'}>${allDone ? 'OPEN' : LOCK}</button>`}</div></section>
      <section class="vx-card">${timed}</section>
      <section class="vx-card"><div class="vx-h"><h3>BOT CHALLENGES</h3><small>WIN ${R.CHAL_WINS} FOR A PACK | 1 ENERGY</small></div>
        ${tiers.slice().reverse().map(t => `<div class="vx-chal-t ${TIER_CLS(t)}"><b>${R.TIERS[t]}</b><div class="vx-chals">${R.CHAL_RULES.map((nm, i) => { const c = ch[t + ':' + i] || { wins: 0 }, done = c.wins >= R.CHAL_WINS;
          return `<div class="vx-chal${c.claimed ? ' claimed' : ''}"><b>${nm}</b><small>${R.CHAL_NOTE[i]}</small><span class="vx-bar"><i style="width:${Math.min(100, Math.round(100 * c.wins / R.CHAL_WINS))}%"></i><em>${Math.min(c.wins, R.CHAL_WINS)}/${R.CHAL_WINS}</em></span>
            ${c.claimed ? '<span class="vx-done">DONE</span>' : done ? `<button type="button" class="vx-btn gold" data-act="chalclaim" data-tier="${t}" data-idx="${i}">OPEN PACK</button>` : `<button type="button" class="vx-btn" data-act="chalplay" data-tier="${t}" data-idx="${i}"${st.wallet.energy < 1 || st.match ? ' disabled' : ''}>PLAY</button>`}</div>`; }).join('')}</div></div>`).join('')}
        ${bt < 9 ? `<div class="vx-chal-t locked"><b>${LOCK} ${R.TIERS[bt + 1]}</b><small>Reach a ${R.TIERS[bt + 1]} board to unlock 5 harder challenges.</small></div>` : ''}
        <p class="vx-tip">Harder tiers unlock as your board rank climbs.</p></section>
      ${(() => { const rdy = (st.life || []).filter(q => !q.claimed && q.val >= q.goal).length; return `<details class="vx-card vx-fold"${rdy || window.__vxMs ? ' open' : ''} ontoggle="window.__vxMs=this.open"><summary class="vx-h"><h3>MILESTONES</h3><small>PAID ONCE | BADGE${rdy ? ' | ' + rdy + ' READY' : ''}</small></summary>${lifeGroups(st.life)}</details>`; })()}`;
  }
  const LIFE_G = [['wins', 'WINS'], ['games', 'GAMES'], ['sweeps', 'SWEEPS'], ['picks', 'TILES'], ['packs', 'PACKS'], ['fed', 'UPGRADES'], ['cards', 'CARDS'], ['pros', 'PROS'], ['sets', 'SETS'], ['rank', 'BOARD RANK']];
  function lifeGroups(life) {
    return LIFE_G.map(([k, name]) => {
      const rows = life.filter(q => q.key === k).sort((a, b) => a.goal - b.goal), open = rows.filter(q => !q.claimed), got = rows.length - open.length;
      if (!rows.length) return '';
      const show = open.slice(0, 3);
      return `<div class="vx-lg"><div class="vx-lg-h"><b>${name}</b><small>${got}/${rows.length}</small></div>${show.length ? show.map(q => questRow(q.label || R.LIFE.find(x => x.id === q.id).label, q.coins, q.val, q.goal, q.claimed, 'life', q.id)).join('') : '<div class="vx-lg-done">ALL DONE</div>'}${open.length > 3 ? `<small class="vx-lg-more">+${open.length - 3} more after these</small>` : ''}</div>`;
    }).join('');
  }
  function badges() {
    const sets = window.VAULT_CARDS.sets || [], got = (S.st.sets_claimed || []).map(id => sets.find(s => s.id === id)).filter(Boolean);
    return got.length ? `<section class="vx-card"><div class="vx-h"><h3>BADGES</h3><small>${got.length}</small></div><div class="vx-badges">${got.map(s => `<span class="vx-badge k-${s.kind}">${esc(s.name)}</span>`).join('')}</div></section>` : '';
  }
  // the swap sheet: every card that can go in this slot, with filters for everything
  const SF0 = () => ({ q: '', pos: '', tier: '', team: '', kind: '', era: '', sort: 'power' });
  const SF_SORT = { power: c => R.strength(c), off: c => c.off, def: c => c.def, reb: c => c.reb, pm: c => c.pm, level: c => (c.pro ? 100 : 0) + (c.stars || 0) * 10 + (c.level || 1), newest: c => c.uid };
  const ERAS = [['now', '2026-27'], ['recent', '2020 ON'], ['2010', '2010S'], ['2000', '2000S'], ['90', '90S'], ['80', '80S'], ['old', 'BEFORE 1980']];
  const eraOf = y => (y >= 2027 ? 'now' : y > 2020 ? 'recent' : y > 2010 ? '2010' : y > 2000 ? '2000' : y > 1990 ? '90' : y > 1980 ? '80' : 'old');
  function swapPool() {
    const st = S.st, by = {}; st.cards.forEach(c => { by[c.uid] = c; });
    const others = st.lineup.filter((id, i) => i !== S.slot).map(id => by[id]).filter(Boolean), bases = others.map(c => c.base);
    return st.cards.filter(c => st.lineup.indexOf(c.uid) < 0 && bases.indexOf(c.base) < 0);
  }
  function swapList() {
    const f = S.sf, q = f.q.trim().toLowerCase();
    const list = swapPool().filter(c => (!q || c.name.toLowerCase().indexOf(q) >= 0) && (!f.pos || R.posGroup(c.pos) === f.pos) && (f.tier === '' || c.tier === +f.tier) &&
      (!f.team || c.team === f.team) && (!f.kind || c.kind === f.kind) && (!f.era || eraOf(c.season) === f.era));
    const k = SF_SORT[f.sort] || SF_SORT.power;
    return list.sort((a, b) => k(b) - k(a) || R.strength(b) - R.strength(a));
  }
  function swapGrid() {
    const st = S.st, cur = st.cards.find(c => c.uid === st.lineup[S.slot]), cp = cur ? R.strength(cur) : 0, list = swapList();
    return `<p class="vx-sf-n">${list.length} CARD${list.length === 1 ? '' : 'S'}</p><div class="vx-grid">${list.length ? list.map(c => { const d = R.strength(c) - cp;
      return `<div class="vx-sw">${cardHtml(c, { small: true, attr: ` data-swap="${c.uid}"` })}<span class="vx-delta ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '+' : ''}${R.dispD(d, cp)}</span></div>`; }).join('')
      : `<p class="vx-tip">${swapPool().length ? 'Nothing matches. <a href="#" data-act="sfclear">Clear filters</a>' : 'No other players. Buy a pack in the store.'}</p>`}</div>`;
  }
  function slotPicker() {
    S.sf = S.sf || SF0();
    const st = S.st, f = S.sf, pool = swapPool(), cur = st.cards.find(c => c.uid === st.lineup[S.slot]);
    const uniq = k => Array.from(new Set(pool.map(c => c[k]))).sort();
    const sel = (k, label, opts) => `<label class="vx-sel"><small>${label}</small><select data-sf="${k}"><option value="">ALL</option>${opts.map(([v, l]) => `<option value="${esc(v)}"${String(f[k]) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    return `<div class="vx-ov" data-act="close"><div class="vx-sheet swap" data-stop="1">
      <div class="vx-h"><h3>SWAP OUT ${esc(cur ? cur.name.toUpperCase() : '')}</h3><button type="button" class="vx-btn" data-act="close">CLOSE</button></div>
      <div class="vx-sf">
        <input type="search" class="vx-sf-q" data-sfq="1" placeholder="Search a name" value="${esc(f.q)}" autocomplete="off">
        <div class="vx-chips">${[['', 'ALL'], ['G', 'GUARDS'], ['F', 'FORWARDS'], ['C', 'CENTERS']].map(([v, l]) => `<button type="button" class="vx-chip${f.pos === v ? ' on' : ''}" data-sfpos="${v}">${l}</button>`).join('')}</div>
        <div class="vx-sels">
          ${sel('tier', 'TIER', uniq('tier').map(t => [t, R.TIERS[t]]).reverse())}
          ${sel('team', 'TEAM', uniq('team').map(t => [t, t]))}
          ${sel('kind', 'TYPE', uniq('kind').map(k => [k, k]))}
          ${sel('era', 'ERA', ERAS.filter(([v]) => pool.some(c => eraOf(c.season) === v)))}
          <label class="vx-sel"><small>SORT</small><select data-sf="sort">${[['power', 'POWER'], ['off', 'OFF'], ['def', 'DEF'], ['reb', 'REB'], ['pm', 'PM'], ['level', 'LEVEL'], ['newest', 'NEWEST']].map(([v, l]) => `<option value="${v}"${f.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
      </div>
      <div id="vxSwap">${swapGrid()}</div></div></div>`;
  }
  const paintSwap = () => { const g = document.getElementById('vxSwap'); if (g) g.innerHTML = swapGrid(); };
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('.vx [data-sfq]')) { S.sf.q = e.target.value; paintSwap(); } });
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('.vx [data-sf]')) { S.sf[e.target.dataset.sf] = e.target.value; paintSwap(); } });

  // ---------- store ----------
  function store() {
    const w = S.st.wallet, bt = Math.floor(S.st.board.step / 3), by = {}; S.st.cards.forEach(c => { by[c.uid] = c; });
    const five = (S.st.lineup || []).map(id => by[id]).filter(Boolean), lad = R.ladderTier(five.length ? Math.floor(five.reduce((t, c) => t + R.strength(c), 0) / five.length) : 0);
    const base = R.storeBase(lad, bt), odds = R.storeOddsFor(lad, bt), room = R.CARD_LIMIT - S.st.cards.length;
    return `<div class="vx-store ${TIER_CLS(base)}"><div class="vx-pack-art big"><span class="vc-shine"></span><b>${R.TIERS[base]} PACK</b><small>MATCHES YOUR BOARD | ${esc(R.stepName(S.st.board.step))}</small></div>
      <ul class="vx-odds">${odds.map(([t, pc]) => `<li><span class="dot ${TIER_CLS(t)}"></span>${R.TIERS[t]}<b>${pc}%</b></li>`).join('')}</ul>
      <div class="vx-bundles">${R.BUNDLES.map((bu, i) => { const pr = R.bundlePrice(base, i), save = Math.round(100 * (1 - bu.pay / bu.n)); return `<button type="button" class="vx-bundle${w.coins < pr || room < bu.n ? ' used' : ''}" data-act="packinfo" data-pack="${i}">
        <b>${bu.n}</b><small>CARDS</small><span class="vx-price">${fmt(pr)}</span><span class="vx-each">${fmt(Math.round(pr / bu.n))} a card</span>${save ? `<em>SAVE ${save}%</em>` : ''}</button>`; }).join('')}</div>
      ${specialHtml(base, w, room)}
      <div class="vx-store-boosts">${R.BOOST_KEYS.map(k => `<button type="button" class="vx-btn" data-act="boostinfo" data-boost-k="${k}">${bIcon(k)}<span>${R.BOOSTS[k].name}<br><small>${fmt(R.BOOST_PRICE)} COINS | OWN ${(w.boosts || {})[k] || 0}</small></span></button>`).join('')}</div>
      <p class="vx-tip">The pack moves up as your board does. Odds are per card. Chase a set in SETS and about a third of the cards lean toward it. ${room < 25 ? `Room for ${room} more cards. <a href="#/vault/cards">Make room</a>` : ''}</p></div>`;
  }
  // team and position packs, two a week each: 5 cards, 40% over the normal per card price
  const specialPrice = base => Math.floor(R.CARD_PRICE[base] * 700 / 100);
  const elitePrice = base => R.CARD_PRICE[Math.min(9, base + 1)] * 12;
  const POSN = { G: 'GUARDS', F: 'FORWARDS', C: 'CENTERS' };
  const holTile = (sp, pr) => {
    const h = window.HOLIDAY && window.HOLIDAY.now(); if (!h) return '';
    const left = !(sp.holiday_used || 0);
    return `<button type="button" class="vx-sp hol" data-act="specialinfo" data-kind="holiday"${left ? '' : ' disabled'}><b>${h.icon} ${esc(h.name)} PACK</b><small>5 CARDS | ${left ? 'ONCE THIS HOLIDAY' : 'ALREADY BOUGHT'}</small><span class="vx-price">${fmt(pr)}</span></button>`;
  };
  function specialHtml(base, w, room) {
    const sp = S.st.special || { team_used: 0, pos_used: 0 }, pr = specialPrice(base), tm = (window.VAULT_CARDS.teams || []).find(x => x.abbr === w.fav_team);
    const teamLeft = sp.team_used < 1, teamN = Math.max(0, 1 - (sp.team_used || 0)), posLeft = Math.max(0, 2 - (sp.pos_used || 0));
    return `<h4 class="vx-sp-h">SPECIAL PACKS</h4><div class="vx-special">${holTile(sp, pr)}
      <button type="button" class="vx-sp${teamLeft ? '' : ' used'}" data-act="specialinfo" data-kind="team"><b>CURRENT PACK</b><small>5 CARDS | ${teamLeft ? '1 A WEEK' : 'BACK NEXT WEEK'} | TAP FOR ODDS</small><span class="vx-price">${fmt(pr)}</span></button>
      <div class="vx-sp pos"><b>POSITION PACK</b><small>5 CARDS | ${posLeft} LEFT THIS WEEK | TAP TO SEE ODDS</small><span class="vx-sp-pos">${['G', 'F', 'C'].map(k => `<button type="button" class="vx-btn" data-act="specialinfo" data-kind="pos" data-pos="${k}">${POSN[k]}</button>`).join('')}</span><span class="vx-price">${fmt(pr)}</span></div>
      ${base >= R.ELITE_MIN ? `<button type="button" class="vx-sp elite${w.coins < elitePrice(base) ? ' used' : ''}" data-act="specialinfo" data-kind="elite"><b>ELITE PACK</b><small>5 CARDS | HIGH RISK | NO LIMIT | TAP FOR ODDS</small><span class="vx-price">${fmt(elitePrice(base))}</span></button>` : ''}</div>`;
  }
  // ---------- big moments: level up, Pro, stars, prestige ----------
  // o: { kind: 'level'|'pro'|'star'|'prestige', before, after, title, sub }. Queued, shown one after another, tap to go on.
  function queueFx(o) { (S.fxq = S.fxq || []).push(o); }
  function fxHtml() {
    const o = S.fx, c = o.after, bits = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 360 + (i % 3) * 7, d = 120 + (i * 37) % 130; return `<i style="--a:${a.toFixed(0)}deg;--d:${d}px;--t:${(0.5 + (i % 5) * 0.12).toFixed(2)}s"></i>`; }).join('');
    const rows = R.STATS.map(k => { const d = (o.after[k] || 0) - (o.before[k] || 0); return `<span><u>${R.STAT_LABEL[k]}</u><b class="vx-fx-n" data-from="${R.disp(o.before[k] || 0)}" data-to="${R.disp(o.after[k] || 0)}">${R.disp(o.before[k] || 0)}</b>${d > 0 ? `<em>+${R.dispD(d, o.before[k] || 0)}</em>` : ''}</span>`; }).join('');
    const stars = o.kind === 'star' || (o.kind === 'pro' && c.stars) ? `<div class="vx-fx-stars">${Array.from({ length: c.stars || 0 }, (_, i) => `<i style="--i:${i}">&#9733;</i>`).join('')}</div>` : '';
    return `<div class="vx-ov reveal vx-fx k-${o.kind} ${TIER_CLS(c.tier)}" data-act="fxnext">
      <span class="vx-fx-flash"></span><span class="vx-fx-rays"></span><div class="vx-fx-bits">${bits}</div>
      <div class="vx-fx-in"><small>${esc(o.kicker || '')}</small><h2 class="vx-fx-t">${esc(o.title)}</h2>${o.sub ? `<p class="vx-fx-sub">${esc(o.sub)}</p>` : ''}
        <div class="vx-fx-card">${cardHtml(c)}</div>${stars}<div class="vx-fx-stats">${rows}</div><span class="vx-fx-tap">TAP TO CONTINUE</span></div></div>`;
  }
  function startFx() {
    const o = S.fx; o.started = true;
    snd(o.kind === 'level' ? 'land' : 'dunk');
    setTimeout(() => snd('sparkle'), 280);
    setTimeout(() => snd(o.kind === 'level' ? 'chime' : 'win'), 620);
    const t0 = Date.now() + 500;
    const step = () => {
      const els = document.querySelectorAll('.vx-fx-n'); if (!els.length || !S.fx) return;
      const p = Math.max(0, Math.min(1, (Date.now() - t0) / 900)), e = 1 - Math.pow(1 - p, 3);
      els.forEach(el => { const a = +el.dataset.from, b = +el.dataset.to; el.textContent = fmt(Math.round(a + (b - a) * e)); });
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const fxNext = () => { S.fx = null; draw(); };
  // what changed on a card between two copies of it
  const fxFor = (before, after) => {
    if (!before || !after) return null;
    if (!before.pro && after.pro) return { kind: 'pro', kicker: 'TWO BECOME ONE', title: 'PRO', sub: '+' + after.pro_pct + '% on every stat', before, after };
    if ((after.stars || 0) > (before.stars || 0)) return { kind: 'star', kicker: 'PRO', title: after.stars + (after.stars === 1 ? ' STAR' : ' STARS'), sub: '+' + R.STAR_PCT + '% more on every stat', before, after };
    if ((after.level || 1) > (before.level || 1)) return { kind: 'level', kicker: after.level >= R.maxLevel(after.tier) ? 'MAXED OUT' : 'LEVEL UP', title: 'LV ' + before.level + ' > ' + after.level, sub: (after.level || 1) >= R.maxLevel(after.tier) ? 'Combine two copies to make a Pro' : '', before, after };
    return null;
  };
  // reveals: one card at a time, worst to best, each face down and glowing in its tier's color until you tap it
  function revealHtml() {
    const r = S.reveal, n = r.cards.length;
    if (!r.ordered) { r.cards = r.cards.slice().sort((x, y) => x.tier - y.tier || R.strength(x) - R.strength(y)); r.ordered = true; r.i = 0; r.up = false; }
    if (r.sum) {
      const best = r.cards[n - 1];
      const line = r.end || r.sub;
      return `<div class="vx-ov reveal vx-rv sum ${TIER_CLS(best.tier)}"><div class="vx-rev"><h3>${esc(r.title)}</h3>${line ? `<p>${esc(line)}</p>` : ''}
        <div class="vx-rv-grid">${r.cards.slice().reverse().map(c => cardHtml(c, { small: true })).join('')}</div>
        <button type="button" class="vx-btn gold big" data-act="revdone">DONE</button></div></div>`;
    }
    const c = r.cards[r.i], fx = c.tier >= 6 ? 'hi' : c.tier >= 3 ? 'mid' : 'lo', last = r.i === n - 1;
    return `<div class="vx-ov reveal vx-rv ${TIER_CLS(c.tier)} fx-${fx}${r.up ? ' up' : ''}" data-act="revtap">
      <div class="vx-rv-top"><b>${esc(r.title)}</b><small>${r.i + 1} / ${n}</small>${n > 1 ? '<button type="button" class="vx-chip" data-act="revskip">SKIP</button>' : ''}</div>
      <div class="vx-rv-stage" data-k="${r.i}"><span class="vx-rays"></span>
        <div class="vx-flip big${r.up ? ' open' : ''}"><div class="vx-flip-in"><div class="vx-back ${TIER_CLS(c.tier)}"><span class="vc-shine"></span><b>?</b></div><div class="vx-front">${cardHtml(c)}</div></div></div></div>
      <div class="vx-rv-name">${r.up ? `<b>${esc(R.TIERS[c.tier])}</b> ${esc(c.kind)}${c.tier >= 3 ? ' | <em>RARE PULL</em>' : ''}` : (r.i === 0 && r.sub ? esc(r.sub) : 'TAP TO FLIP')}</div>
      <div class="vx-rv-hint">${r.up ? (last ? (n > 1 ? 'TAP TO SEE THEM ALL' : 'TAP TO FINISH') : 'TAP FOR THE NEXT CARD') : ''}</div>
      <div class="vx-rv-dots">${n > 1 ? r.cards.map((x, i) => `<i class="${i < r.i || (i === r.i && r.up) ? 'on ' + TIER_CLS(x.tier) : ''}${i === r.i ? ' now' : ''}"></i>`).join('') : ''}</div>
    </div>`;
  }
  function revTap() {
    const r = S.reveal, n = r.cards.length;
    if (!r || r.sum) return;
    if (!r.up) {
      const c = r.cards[r.i]; r.up = true; snd('flip');
      if (c.tier >= 2) setTimeout(() => snd('sparkle'), 320);
      if (c.tier >= 4) setTimeout(() => snd('land'), 520);
      draw(); return;
    }
    r.i++; r.up = false;
    if (r.i >= n) { if (n === 1) { revDone(); return; } r.sum = true; }
    snd('tick'); draw();
  }
  function revDone() { S.reveal = null; if (S.afterReveal) { const v = S.afterReveal; S.afterReveal = null; S.view = v; location.hash = '#/vault/' + v; } draw(); }

  // ---------- cards ----------
  const SORTS = { power: (a, b) => R.strength(b) - R.strength(a), low: (a, b) => a.tier - b.tier || R.strength(a) - R.strength(b), newest: (a, b) => b.uid - a.uid, name: (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) };
  function dupes() {
    const st = S.st, keep = {}, out = [];
    const score = c => (c.pro ? 1000 : 0) + (c.stars || 0) * 100 + (c.level || 1) * 10 + (st.lineup.indexOf(c.uid) >= 0 ? 5000 : 0);
    st.cards.forEach(c => { const k = c.card_id; if (!keep[k] || score(c) > score(keep[k])) keep[k] = c; });
    st.cards.forEach(c => { if (keep[c.card_id] !== c && st.lineup.indexOf(c.uid) < 0 && !c.pro) out.push(c); });
    return out;
  }
  // trade-in: the right number of one tier (Bronze to Emerald) for one random card a tier up
  function tradeBtn(cs) {
    const t = cs.length ? cs[0].tier : -1, ok = cs.length && t <= 3 && cs.every(c => c.tier === t), need = ok ? R.TRADE_UP[t] : 0;
    if (!ok) return `<button type="button" class="vx-btn" data-act="tradeup" disabled>TRADE-IN</button>`;
    return `<button type="button" class="vx-btn" data-act="tradeup"${cs.length === need ? '' : ' disabled'}>TRADE-IN ${cs.length}/${need} | ${R.TIERS[t + 1]}</button>`;
  }
  function cards() {
    const st = S.st, n = st.cards.length, list = st.cards.slice().sort(SORTS[S.sort]), sel = S.sel;
    const selCards = st.cards.filter(c => sel.indexOf(c.uid) >= 0), dup = dupes();
    const sellSum = selCards.reduce((t, c) => t + R.sellValue(c), 0);
    const tgt = S.feedFor && st.cards.find(c => c.uid === S.feedFor);
    const gain = tgt ? selCards.reduce((t, c) => t + R.feedXp(c, tgt), 0) : 0;
    return `<div class="vx-h"><h3>CARDS <span class="vx-count${n >= R.LIMIT_WARN ? ' warn' : ''}">${n}/${R.CARD_LIMIT}</span></h3>
        <select data-sort="1">${[['power', 'STRONGEST'], ['low', 'LOWEST TIER'], ['newest', 'NEWEST'], ['name', 'NAME']].map(([k, l]) => `<option value="${k}"${S.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      ${n >= R.LIMIT_WARN ? `<div class="vx-note warn">${n >= R.CARD_LIMIT ? 'Full.' : 'Almost full.'} Packs need room for ${R.PACK_CARDS}. Board cards over ${R.CARD_LIMIT} turn into coins.</div>` : ''}
      <div class="vx-tools">${tgt ? `<span class="vx-note gold">FEED INTO ${esc(tgt.name.toUpperCase())} | ${fmt(R.feeFor(tgt.tier, sel.length))} COINS</span>
          <button type="button" class="vx-btn gold" data-act="feed"${sel.length ? '' : ' disabled'}>FEED ${sel.length}</button><button type="button" class="vx-btn" data-act="selcancel">CANCEL</button>`
        : S.selMode ? `<button type="button" class="vx-btn gold" data-act="sell"${sel.length ? '' : ' disabled'}>SELL ${sel.length} | ${fmt(sellSum)}</button>${tradeBtn(selCards)}<button type="button" class="vx-btn" data-act="selcancel">CANCEL</button>`
        : `<button type="button" class="vx-btn" data-act="selmode">SELECT</button><button type="button" class="vx-btn" data-act="selldupes"${dup.length ? '' : ' disabled'}>SELL DUPLICATES (${dup.length})</button>`}</div>
      <div class="vx-grid">${list.map(c => cardHtml(c, { small: true, sel: sel.indexOf(c.uid) >= 0, lineup: st.lineup.indexOf(c.uid) >= 0, attr: ` data-card="${c.uid}"` })).join('')}</div>`;
  }
  // level, Pro and prestige status for a card (bars without numbers; locks where a thing is not open)
  const LOCK = '<svg class="vx-lock" viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>';
  function statusHtml(c) {
    const lvl = c.level || 1, maxed = lvl >= R.maxLevel(c.tier), need = R.xpNeed(lvl, c.tier), xp = maxed ? 100 : Math.min(100, Math.round(100 * (c.xp || 0) / need));
    const pm = R.prestigeMax(c.tier), pr = c.prestige || 0, g = c.games || 0;
    let pHtml;
    if (!pm) pHtml = `<div class="vx-st locked">${LOCK}<span><b>PRESTIGE</b><small>Bronze cards cannot prestige</small></span></div>`;
    else {
      const nxt = pr < pm ? R.PRESTIGE_AT[pr] : null, prev = pr ? R.PRESTIGE_AT[pr - 1] : 0, pct = nxt ? Math.round(100 * (g - prev) / (nxt - prev)) : 100;
      pHtml = `<div class="vx-st"><span><b>PRESTIGE ${pr}/${pm}</b><small>${nxt ? 'Play games with this card. +' + R.PRESTIGE_PCT + '% stats each tier.' : 'Maxed out. +' + (pm * R.PRESTIGE_PCT) + '% stats.'}</small></span><span class="vx-bar"><i style="width:${pct}%"></i></span></div>`;
    }
    return `<div class="vx-st"><span><b>LEVEL ${lvl}${maxed ? ' | MAX' : ''}</b><small>${maxed ? 'Combine two copies to make a Pro.' : 'Feed cards to level up.'}</small></span><span class="vx-bar"><i style="width:${xp}%"></i></span></div>
      <div class="vx-st${c.pro ? '' : ' locked'}">${c.pro ? '' : LOCK}<span><b>${c.pro ? 'PRO +' + c.pro_pct + '%' + (c.stars ? ' | ' + c.stars + ' STAR' + (c.stars > 1 ? 'S' : '') : '') : 'PRO'}</b><small>${c.pro ? (c.stars >= R.MAX_STARS ? 'Maxed out.' : 'Combine two Pros for a star.') : 'Combine two copies to unlock.'}</small></span></div>${pHtml}`;
  }
  function detailHtml() {
    const st = S.st, c = st.cards.find(x => x.uid === S.detail);
    if (!c) { S.detail = null; return ''; }
    const mates = st.cards.filter(x => x.uid !== c.uid && x.card_id === c.card_id && x.pro === c.pro && (x.stars || 0) === (c.stars || 0));
    const canCombine = mates.length && !(c.pro && c.stars >= R.MAX_STARS), inl = st.lineup.indexOf(c.uid) >= 0;
    const what = !c.pro ? 'MAKE PRO' : 'ADD A STAR';
    return `<div class="vx-ov" data-act="close"><div class="vx-sheet detail" data-stop="1">${cardHtml(c)}
      <div class="vx-dt">${statusHtml(c)}
      <button type="button" class="vx-btn gold big" data-act="upopen" data-tab="${c.level >= R.maxLevel(c.tier) && canCombine ? 'pro' : 'level'}">UPGRADE${canCombine ? ' | ' + what + ' READY' : ''}</button>
      <button type="button" class="vx-btn" data-act="sellone"${inl ? ' disabled' : ''}>SELL ${fmt(R.sellValue(c))}</button>
      <button type="button" class="vx-btn" data-act="close">CLOSE</button>
      ${!c.pro && mates.length ? '<p class="vx-tip">Two max level copies make the strongest Pro.</p>' : ''}</div></div></div>`;
  }

  // ---------- upgrade: feed for levels, combine copies for Pro and stars, with a before and after ----------
  let RAW = null;
  const rawOf = id => {
    if (!RAW) { RAW = {}; const V = window.VAULT_CARDS, f = V.fields, ix = k => f.indexOf(k); V.rows.forEach(r => { RAW[r[0]] = { off: r[ix('off')], def: r[ix('def')], reb: r[ix('reb')], pm: r[ix('pm')] }; }); }
    return RAW[id];
  };
  function previewCard(c, level, pro, proPct, stars) {
    const raw = rawOf(c.card_id), o = Object.assign({}, c, { level, pro, pro_pct: proPct, stars, xp: 0 });
    if (raw) R.STATS.forEach(k => { o[k] = R.power(raw[k], c.tier, level, proPct, stars); });
    return o;
  }
  const upMates = c => S.st.cards.filter(x => x.uid !== c.uid && x.card_id === c.card_id && !!x.pro === !!c.pro && (x.stars || 0) === (c.stars || 0));
  const upFood = c => S.st.cards.filter(x => x.uid !== c.uid && S.st.lineup.indexOf(x.uid) < 0)
    .sort((a, b) => (b.base === c.base) - (a.base === c.base) || a.tier - b.tier || (a.level || 1) - (b.level || 1) || a.uid - b.uid);
  const xpOf = (f, c) => R.feedXp({ tier: f.tier, level: f.level, base: f.base }, { base: c.base });
  function upgrade() {
    const st = S.st, c = st.cards.find(x => x.uid === S.up);
    if (!c) { S.view = 'cards'; return cards(); }
    const tab = S.upTab || 'level', maxed = c.level >= R.maxLevel(c.tier), mates = upMates(c), topStar = c.pro && (c.stars || 0) >= R.MAX_STARS;
    let after = c, body = '', btn = '';
    if (tab === 'level') {
      const food = upFood(c), pick = (S.upSel || []).filter(id => food.some(f => f.uid === id)), gain = pick.reduce((t, id) => t + xpOf(food.find(f => f.uid === id), c), 0);
      const r = R.addXp(c.level, c.xp || 0, c.tier, gain), fee = R.feeFor(c.tier, pick.length), need = R.xpNeed(c.level, c.tier);
      after = previewCard(c, r.level, c.pro, c.pro_pct || 0, c.stars || 0);
      const nowPct = maxed ? 100 : Math.round(100 * (c.xp || 0) / need), gainPct = maxed ? 0 : r.level > c.level ? 100 - nowPct : Math.round(100 * gain / need);
      body = `<div class="vx-xpbar"><i style="width:${nowPct}%"></i><b style="left:${nowPct}%;width:${gainPct}%"></b><span>${maxed ? 'MAX LEVEL' : 'LV ' + c.level + (r.level > c.level ? ' &#8594; LV ' + r.level : '')}</span></div>
        ${maxed ? `<p class="vx-tip">Max level. Combine two copies to make a Pro.</p>` : `<div class="vx-up-tools"><button type="button" class="vx-chip" data-act="upauto">NEXT LEVEL</button><button type="button" class="vx-chip" data-act="upmax">TO MAX</button><button type="button" class="vx-chip" data-act="upclear">CLEAR</button><small>Same player gives double XP. Lineup cards are kept out.</small></div>
        <div class="vx-grid up">${food.length ? food.map(f => `<div class="vx-sw${pick.indexOf(f.uid) >= 0 ? ' on' : ''}">${cardHtml(f, { small: true, sel: pick.indexOf(f.uid) >= 0, attr: ` data-upf="${f.uid}"` })}<span class="vx-delta up">${f.base === c.base ? 'SAME PLAYER 2X' : ''}</span></div>`).join('') : '<p class="vx-tip">No spare cards. Buy a pack or flip the board.</p>'}</div>`}`;
      btn = maxed ? '' : `<button type="button" class="vx-btn gold big" data-act="upfeed"${pick.length && st.wallet.coins >= fee ? '' : ' disabled'}>${pick.length ? 'FEED ' + pick.length + ' | ' + fmt(fee) + ' COINS' : 'PICK CARDS TO FEED'}</button>`;
    } else {
      const m = mates.find(x => x.uid === S.upMate) || null;
      if (m) after = c.pro ? previewCard(c, Math.max(c.level, m.level), true, Math.max(c.pro_pct || 0, m.pro_pct || 0), (c.stars || 0) + 1) : previewCard(c, Math.max(c.level, m.level), true, R.proPct(c.level, m.level), 0);
      body = topStar ? '<p class="vx-tip">3 stars. This card is maxed out.</p>' : `<p class="vx-tip">${c.pro ? 'Two Pros with the same stars make one with a star more (+' + R.STAR_PCT + '% each).' : 'Two copies make a Pro: +' + R.proPct(1, 1) + '% with two level 1s, up to +' + R.proPct(10, 10) + '% with two level 10s. Waiting pays.'}</p>
        <div class="vx-grid up">${mates.length ? mates.map(x => `<div class="vx-sw${S.upMate === x.uid ? ' on' : ''}">${cardHtml(x, { small: true, sel: S.upMate === x.uid, attr: ` data-upm="${x.uid}"` })}<span class="vx-delta up">${c.pro ? '+1 STAR' : 'PRO +' + R.proPct(c.level, x.level) + '%'}</span></div>`).join('')
          : `<p class="vx-tip">You need another ${esc(c.name)} ${esc(short(c.season))} ${c.pro ? 'Pro with ' + (c.stars || 0) + ' stars' : 'card'}. Look for him on the board or in packs.</p>`}</div>`;
      btn = topStar || !mates.length ? '' : `<button type="button" class="vx-btn gold big" data-act="upcombine"${m ? '' : ' disabled'}>${m ? (c.pro ? 'ADD A STAR' : 'MAKE PRO') : 'PICK A COPY'}</button>`;
    }
    const d = k => after[k] - c[k], pw = R.strength(after) - R.strength(c);
    return `<div class="vx-h"><h3><a href="#/vault/cards" class="vx-backlink">&#8592;</a> UPGRADE</h3><small>${fmt(st.wallet.coins)} COINS</small></div>
      <div class="vx-up">
        <div class="vx-cmp"><div>${cardHtml(c)}<small>NOW</small></div><i class="vx-arrow${pw > 0 ? ' on' : ''}">&#8594;</i><div>${cardHtml(after)}<small>AFTER</small></div></div>
        <div class="vx-dl">${R.STATS.map(k => `<span><u>${R.STAT_LABEL[k]}</u>${R.disp(c[k])}${d(k) ? ` <em>+${R.dispD(d(k), c[k])}</em>` : ''}</span>`).join('')}<span class="pw"><u>POWER</u>${R.disp(R.strength(c))}${pw ? ` <em>+${R.dispD(pw, R.strength(c))}</em>` : ''}</span></div>
      </div>
      <div class="vx-chips vx-up-tabs"><button type="button" class="vx-chip${tab === 'level' ? ' on' : ''}" data-act="uptab" data-tab="level">LEVEL UP</button><button type="button" class="vx-chip${tab === 'pro' ? ' on' : ''}" data-act="uptab" data-tab="pro">${c.pro ? 'STARS' : 'PRO'}${mates.length ? ' (' + mates.length + ')' : ''}</button></div>
      ${body}<div class="vx-up-go">${btn}</div>`;
  }
  // feed the fewest, cheapest cards that reach the goal level
  function upAuto(toMax) {
    const c = S.st.cards.find(x => x.uid === S.up), food = upFood(c).slice().sort((a, b) => a.tier - b.tier || (a.base === c.base) - (b.base === c.base) || a.level - b.level), sel = [];
    const goal = toMax ? R.maxLevel(c.tier) : c.level + 1;
    let gain = 0;
    for (const f of food) { if (R.addXp(c.level, c.xp || 0, c.tier, gain).level >= goal) break; sel.push(f.uid); gain += xpOf(f, c); }
    S.upSel = sel;
  }

  // ---------- sets ----------
  function sets() {
    const all = window.VAULT_CARDS.sets || [], have = {}, claimed = S.st.sets_claimed || [];
    S.st.cards.forEach(c => { have[c.card_id] = true; have['K:' + c.card_id.replace(/t\d+$/, '')] = true; });
    const kinds = [['mine', 'MY SETS'], ['current', 'CURRENT'], ['team', 'TEAM SEASONS'], ['franchise', 'FRANCHISES'], ['theme', 'THEMES'], ['tier', 'TIERS']], q = (S.setQ || '').trim().toLowerCase();
    const list = all.filter(s => q ? s.name.toLowerCase().indexOf(q) >= 0 : S.setKind === 'mine' ? s.cards.some(id => owns(have, s, id)) : s.kind === S.setKind).map(s => ({ s, got: s.cards.filter(id => owns(have, s, id)).length }))
      .sort((a, b) => (claimed.indexOf(a.s.id) >= 0) - (claimed.indexOf(b.s.id) >= 0) || b.got / b.s.cards.length - a.got / a.s.cards.length || (a.s.name < b.s.name ? -1 : 1));
    return `<input type="search" class="vx-sf-q vx-setq" data-setq="1" placeholder="Search sets, like CURRENT CELTICS" value="${esc(S.setQ || '')}" autocomplete="off">
      <div class="vx-chips">${kinds.map(([k, l]) => `<button type="button" class="vx-chip${!q && S.setKind === k ? ' on' : ''}" data-kind-set="${k}">${l}</button>`).join('')}</div>
      <div id="vxSets">${setList(list, have, claimed)}</div>`;
  }
  // a current roster set takes any version of a player (his Gold starter version fills his slot)
  const owns = (have, s, id) => have[id] || (s.kind === 'current' && have['K:' + id]);
  const paintSets = () => { const d = document.getElementById('vxSets'); if (d) { const all = window.VAULT_CARDS.sets || [], have = {}, claimed = S.st.sets_claimed || []; S.st.cards.forEach(c => { have[c.card_id] = true; have['K:' + c.card_id.replace(/t\d+$/, '')] = true; }); const q = (S.setQ || '').trim().toLowerCase(); const list = all.filter(s => q ? s.name.toLowerCase().indexOf(q) >= 0 : S.setKind === 'mine' ? s.cards.some(id => owns(have, s, id)) : s.kind === S.setKind).map(s => ({ s, got: s.cards.filter(id => owns(have, s, id)).length })).sort((a, b) => (claimed.indexOf(a.s.id) >= 0) - (claimed.indexOf(b.s.id) >= 0) || b.got / b.s.cards.length - a.got / a.s.cards.length || (a.s.name < b.s.name ? -1 : 1)); d.innerHTML = setList(list, have, claimed); document.querySelectorAll('.vx-chips [data-kind-set]').forEach(b => b.classList.toggle('on', !q && b.dataset.kindSet === S.setKind)); } };
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('.vx [data-setq]')) { S.setQ = e.target.value; paintSets(); } });
  function setList(list, have, claimed) {
    if (!list.length) return '<p class="vx-tip">' + (S.setQ ? 'No set matches.' : S.setKind === 'mine' ? 'Own a card from a set and it shows up here. Try CURRENT for your team.' : 'Nothing here.') + '</p>';
    return `      ${list.map(({ s, got }) => {
        const done = got === s.cards.length, cl = claimed.indexOf(s.id) >= 0, open = S.openSet === s.id;
        return `<section class="vx-set${cl ? ' claimed' : ''}"><div class="vx-set-h" data-set="${esc(s.id)}"><b>${esc(s.name)}</b>
          <span class="vx-bar"><i style="width:${Math.round(100 * got / s.cards.length)}%"></i><em>${got}/${s.cards.length}</em></span>
          <small>${fmt(s.coins)} COINS | ${R.PACKS[s.pack].name} PACK | COLLECTOR CARD | BADGE</small>
          <button type="button" class="vx-btn vx-setview" data-set="${esc(s.id)}">${open ? 'HIDE SET' : 'VIEW SET'}</button>
          ${cl ? '' : `<button type="button" class="vx-btn${S.st.wallet.chase === s.id ? ' gold' : ''}" data-act="chase" data-id="${esc(s.id)}">${S.st.wallet.chase === s.id ? 'CHASING' : 'CHASE'}</button>`}
          ${cl ? '<span class="vx-done">CLAIMED</span>' : done ? `<button type="button" class="vx-btn gold" data-act="claimset" data-id="${esc(s.id)}">CLAIM</button>` : `<span class="vx-lockb" title="Own every card to claim">${LOCK}</span>`}</div>
          ${open ? `<div class="vx-grid">${s.cards.slice(0, 120).map(id => { const c = catSnap(id); if (!owns(have, s, id)) return silhouette(c);
          // show the version you actually own (his Gold starter, not the Amethyst the slot is named for)
          const mine = S.st.cards.filter(x => x.card_id === id || (s.kind === 'current' && x.card_id.replace(/t\d+$/, '') === id)).sort((x, y) => y.tier - x.tier)[0];
          return cardHtml(mine || c, { small: true }); }).join('')}${s.cards.length > 120 ? `<p class="vx-tip">+${s.cards.length - 120} more</p>` : ''}
            <div class="vx-reward"><small>REWARD</small>${cardHtml(catSnap(s.reward), { small: true })}</div></div>` : ''}</section>`;
      }).join('')}`;
  }

  // ---------- game ----------
  function quarterLabel(q) { return q.stats.map(s => R.STAT_LABEL[s]).join(' + '); }
  function ruleLabel(r) { return !r ? '' : r.t === 'bonus' ? R.POS_NAME[r.pos] + ' +' + R.POS_BONUS + '%' : R.POS_NAME[r.pos] + ' ONLY (others -' + R.POS_LOCK + '%)'; }
  function game() {
    const m = S.st.match || S.lastMatch;
    if (!m) { S.view = 'home'; return home(); }
    const ot = m.status === 'live' && m.q === 4, q = m.status === 'live' ? (ot ? m.ot : m.quarters[m.q]) : null;
    const board = [0, 1, 2, 3].map(i => { const l = m.log[i]; const qq = m.quarters[i]; return `<span class="vx-q${l ? ' ' + l.w : ''}${m.status === 'live' && m.q === i ? ' now' : ''}"${qq ? ` title="Q${i + 1}: ${quarterLabel(qq)}${l ? ' | ' + fmt(R.pts(l.ms)) + ' to ' + fmt(R.pts(l.os)) : ''}"` : ''}>Q${i + 1}${l ? '<small>' + fmt(R.pts(l.ms)) + '-' + fmt(R.pts(l.os)) + '</small>' : ''}</span>`; }).join('') +
      (m.log.length === 5 || ot ? `<span class="vx-q${m.log[4] ? ' ' + m.log[4].w : ''}${ot ? ' now' : ''}">OT${m.log[4] ? '<small>' + fmt(R.pts(m.log[4].ms)) + '-' + fmt(R.pts(m.log[4].os)) + '</small>' : ''}</span>` : '');
    const gp = q ? gameParts(m, q, ot) : null;
    if (q && !S.anim) { const key = m.id + ':' + m.q; if (S.dlKey !== key) { S.dlKey = key; S.deadline = Date.now() + (m.q_left != null ? m.q_left : R.PICK_SECS) * 1000; } }
    const left = q && S.deadline ? Math.max(0, Math.ceil((S.deadline - Date.now()) / 1000)) : 0;
    return `<div class="vx-score"><span><b>YOU</b><big>${shownWins(m)[0]}</big></span><span class="vx-mid"><span class="vx-qs">${board}</span>${q ? `<span class="vx-clock${left <= 5 ? ' low' : ''}"><i id="vxBar" style="width:${S.deadline ? Math.max(0, Math.min(100, 100 * (S.deadline - Date.now()) / (R.PICK_SECS * 1000))).toFixed(1) : 0}%"></i><b id="vxClk">0:${String(left).padStart(2, '0')}</b></span>` : ''}</span><span><b>${esc(m.opp_name.toUpperCase())}</b><big>${shownWins(m)[1]}</big></span></div>
      ${q ? `<div class="vx-arena">
        <div class="a-opp"><small class="vx-lbl">${esc(m.opp_name.toUpperCase())}</small><div class="vx-gr" id="vxOpp">${gp.opp}</div></div>
        <div class="a-q vx-qcard${q.n === 2 ? ' dbl' : ''}"><small>${ot ? 'OVERTIME' : 'QUARTER ' + (m.q + 1)}</small><b>${quarterLabel(q)}</b>
          <span>${q.n === 2 ? 'PICK TWO CARDS, ADDED UP' : ot ? 'ANY ONE CARD' : 'PICK ONE CARD'}${q.rule ? ' | ' + ruleLabel(q.rule) : ''}</span>${firstTip(m)}</div>
        <div class="a-mine"><small class="vx-lbl">YOUR FIVE | TAP ${q.n === 2 ? 'TWO' : 'ONE'}</small><div class="vx-gr mine" id="vxMine">${gp.mine}</div></div>
        <div class="a-boost" id="vxBoost">${gp.boost}</div>
        <div class="a-play vx-play g" id="vxPlay">${gp.play}</div>
      </div>`
      : (m.status === 'won' && lsGet('a13-vault-first') === '1' && !lsGet('a13-vault-tour') && S.pt == null && !S.ptSeen && (S.pt = 0, S.ptSeen = 1), `<div class="vx-end ${m.status}"><h2>${m.status === 'won' ? 'WIN' : 'LOSS'}</h2><p>${shownWins(m).join('-')}${m.log.length === 5 ? ' | OT' : ''}</p>
          ${m.reward ? `<p>${m.reward.coins ? '+' + fmt(m.reward.coins) + ' COINS | ' : ''}${m.reward.picks} BOARD PICK${m.reward.picks === 1 ? '' : 'S'}${m.reward.rating != null ? ' | ' + (m.reward.rating >= 0 ? '+' : '') + m.reward.rating + ' RATING' : ''}</p>` : ''}
          <a class="vx-btn gold big" href="#/vault/board">TO THE BOARD</a><a class="vx-btn" href="#/vault/home">HOME</a></div>`)}`;
  }
  // the parts of the game screen that change when you tap a card or a boost (painted alone, so the clock bar never jumps)
  function gameParts(m, q, ot) {
    const used = m.my_used || [], oppUsed = m.opp_used || [], sel = S.sel, boosts = S.st.wallet.boosts || {};
    const usable = R.BOOST_KEYS.filter(k => (boosts[k] || 0) > 0 && (ot ? R.BOOSTS[k].ot : R.BOOSTS[k].q) && (k !== 'pass' || (q.rule && q.rule.t === 'lock')));
    if (S.boost && usable.indexOf(S.boost) < 0) S.boost = null;
    return {
      opp: m.opp.map((c, i) => gameCard(c, q, { used: oppUsed.indexOf(i) >= 0 && !ot, clamp: S.boost === 'clamp' })).join(''),
      mine: m.mine.map(c => { const u = !ot && used.indexOf(c.uid) >= 0;
        return gameCard(c, q, { used: u, sel: sel.indexOf(c.uid) >= 0, pass: S.boost === 'pass', boost: S.boost, attr: u ? '' : ` data-qpick="${c.uid}"` }); }).join(''),
      boost: usable.length ? `<div class="vx-bh">BOOST <small>${S.boost ? R.BOOSTS[S.boost].name + ' ON | used up when you lock' : 'optional | used up when you lock'}</small></div><div class="vx-boosts pick">${usable.map(k => `<button type="button" class="vx-bchip b-${k}${S.boost === k ? ' on' : ''}" data-boost="${k}">${bIcon(k)}<span><b>${R.BOOSTS[k].name} <i>x${boosts[k]}</i></b><small>${R.BOOSTS[k].text}</small></span></button>`).join('')}</div>` : '',
      play: `<button type="button" class="vx-btn" data-act="forfeit">FORFEIT</button><button type="button" class="vx-btn gold big" data-act="lock"${sel.length === q.n ? '' : ' disabled'}>${sel.length === q.n ? 'LOCK IN' : 'PICK ' + (q.n - sel.length) + ' MORE'}</button>`
    };
  }
  function paintGame() {
    const m = S.st && S.st.match; if (!m || m.status !== 'live') { draw(); return; }
    const ot = m.q === 4, q = ot ? m.ot : m.quarters[m.q], gp = gameParts(m, q, ot);
    [['vxOpp', 'opp'], ['vxMine', 'mine'], ['vxBoost', 'boost'], ['vxPlay', 'play']].forEach(([id, k]) => { const el = document.getElementById(id); if (el) el.innerHTML = gp[k]; });
  }
  // a card in a game: the face, the last name and one big number, the points it scores this quarter
  function gameCard(c, q, o) {
    o = o || {};
    let pts = R.cardQ(c, q, !!o.pass), tag = '';
    const base = R.cardQ(c, q, true);   // the plain number, to color boosts green and drops red
    if (o.boost === 'hot') pts = Math.floor(pts * (100 + R.BOOSTS.hot.pct) / 100);
    if (o.clamp) { pts = Math.floor(pts * (100 - R.BOOSTS.clamp.pct) / 100); tag = '<em class="gc-tag dn">-' + R.BOOSTS.clamp.pct + '%</em>'; }
    if (q.rule && !o.pass) {
      const hit = R.posGroup(c.pos) === q.rule.pos;
      if (o.clamp) { /* clamp tag stays */ } else if (q.rule.t === 'bonus' && hit) tag = '<em class="gc-tag up">+' + R.POS_BONUS + '%</em>';
      if (q.rule.t === 'lock' && !hit) tag = '<em class="gc-tag dn">-' + R.POS_LOCK + '%</em>';
    }
    const last = c.name.split(' ').slice(1).join(' ') || c.name;
    return `<div class="gc ${TIER_CLS(c.tier)}${o.used ? ' used' : ''}${o.sel ? ' sel' : ''}" style="--c1:${esc(c.c1 || '#333')};--c2:${esc(c.c2 || '#999')}"${o.attr || ''} title="${esc(c.name)} | ${esc(R.TIERS[c.tier])} | OFF ${R.disp(c.off)} DEF ${R.disp(c.def)} REB ${R.disp(c.reb)} PM ${R.disp(c.pm)}">
      <span class="gc-top"><i>${esc(R.TIERS[c.tier])}</i><i>${esc(String(c.pos).split('-')[0])}</i></span>
      ${pic(c, 'gc-face')}${tag}
      <b class="gc-name">${esc(last)}</b>
      <span class="gc-pts${!o.used && pts > base ? ' up' : !o.used && pts < base ? ' dn' : ''}">${o.used ? 'PLAYED' : fmt(R.pts(pts))}</span>
      <span class="gc-st">${R.STATS.map(s => `<i class="${q.stats.indexOf(s) >= 0 ? 'hi' : ''}"><u>${R.STAT_LABEL[s]}</u>${c[s]}</i>`).join('')}</span>
    </div>`;
  }
  // the quarter plays out: a game clock runs down while both scores climb
  function animHtml() {
    const a = S.anim, m = a.m, l = a.l, q = l.q === 4 ? m.ot : m.quarters[l.q];
    const mine = l.my.map(id => m.mine.find(c => c.uid === id)), opp = l.opp.map(i => m.opp[i]);
    return `<div class="vx-ov reveal vx-po" data-act="animskip"><div class="vx-po-in">
      <small>${l.q === 4 ? 'OVERTIME' : 'QUARTER ' + (l.q + 1)} | ${quarterLabel(q)}${l.boost ? ' | ' + R.BOOSTS[l.boost].name : ''}</small>
      ${l.auto ? '<em class="vx-po-auto">TIME RAN OUT. BEST CARD PICKED FOR YOU.</em>' : ''}
      <b class="vx-gclk" id="vxG">${l.q === 4 ? '5:00' : '12:00'}</b>
      <div class="vx-vs"><div class="vx-side"><small>YOU</small><div class="vx-row">${mine.map(c => cardHtml(c, { small: true, hi: q.stats })).join('')}</div><b class="vx-pts" id="vxMs">0</b></div><i>VS</i>
        <div class="vx-side"><small>${esc(m.opp_name.toUpperCase())}</small><div class="vx-row">${opp.map(c => cardHtml(c, { small: true, hi: q.stats })).join('')}</div><b class="vx-pts" id="vxOs">0</b></div></div>
      <strong class="vx-po-w ${l.w}">${l.w === 'me' ? 'YOUR QUARTER' : l.w === 'opp' ? 'THEIR QUARTER' : 'TIED'}</strong><span class="vx-po-tap">TAP TO SKIP</span></div></div>`;
  }
  const PLAY_MS = 3000;
  function runAnim() {
    const a = S.anim; if (!a) return;
    const t = Math.min(1, (Date.now() - a.t0) / PLAY_MS), e = 1 - Math.pow(1 - t, 2), full = a.l.q === 4 ? 300 : 720, sec = Math.round(full * (1 - t));
    const g = document.getElementById('vxG'), ms = document.getElementById('vxMs'), os = document.getElementById('vxOs');
    if (g) g.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    // the two sides trade leads on the way up, then land on the real score
    const wob = t < 1 ? Math.sin(t * 9) * 0.06 : 0;
    if (ms) ms.textContent = fmt(R.pts(Math.round(a.l.ms * Math.min(1, e * (1 + wob)))));
    if (os) os.textContent = fmt(R.pts(Math.round(a.l.os * Math.min(1, e * (1 - wob)))));
    if (t < 1) {
      if (window.SFX) { window.SFX.ambient(0.8); if (Math.random() < 0.06) snd(Math.random() < 0.6 ? 'dribble' : 'squeak'); }
      requestAnimationFrame(runAnim); return;
    }
    const po = document.querySelector('.vx-po');
    if (po && !po.classList.contains('done')) {
      po.classList.add('done');
      if (window.SFX) window.SFX.ambient(0);
      const over = a.m.status !== 'live';
      snd(a.l.w === 'me' ? (a.l.ms - a.l.os > a.l.os * 0.15 ? 'dunk' : 'swish') : a.l.w === 'opp' ? 'rim' : 'whistle');
      if (over) setTimeout(() => { snd('buzzer'); setTimeout(() => snd(a.m.status === 'won' ? 'win' : 'lose'), 700); }, 450);
    }
    if (!a.end) a.end = setTimeout(endAnim, 1400);
  }
  function endAnim() {
    const a = S.anim; if (!a) return;
    clearTimeout(a.end); S.anim = null; S.dlKey = null; if (window.SFX) window.SFX.ambient(0); draw();
  }
  function lockNow(ids, boost) {
    const m = S.st.match; if (!m || S.busy) return;
    S.deadline = null; snd('lock');
    act('vault_play_quarter', { p_match: m.id, p_cards: ids, p_boost: boost || null }, r => {
      S.lastMatch = r; S.sel = []; S.boost = null;
      S.anim = { m: r, l: r.log[r.log.length - 1], t0: Date.now() };
      if (r.status !== 'live') (r.mine || []).forEach(b => { const a = S.st.cards.find(x => x.uid === b.uid); if (a && (a.prestige || 0) > (b.prestige || 0)) queueFx({ kind: 'prestige', kicker: 'PRESTIGE', title: 'RANK ' + a.prestige + ' OF ' + R.prestigeMax(a.tier), sub: a.name + ' | +' + R.PRESTIGE_PCT + '% on every stat', before: b, after: a }); });
    }).then(r => { if (r) requestAnimationFrame(runAnim); });
  }
  // the pick clock: at 0 your picks lock, or the best fit is picked for you
  function autoPick() {
    const m = S.st.match, ot = m.q === 4, q = ot ? m.ot : m.quarters[m.q];
    if (S.sel.length === q.n) return lockNow(S.sel.slice(), S.boost);
    const usedi = m.mine.map((c, i) => ((m.my_used || []).indexOf(c.uid) >= 0 ? i : -1)).filter(i => i >= 0);
    lockNow((ot ? R.botOtPick(m.mine, q) : R.botPick(m.mine, usedi, q)).map(i => m.mine[i].uid), null);
  }
  setInterval(() => {
    if (!S.st || !S.st.match || S.st.match.status !== 'live' || S.view !== 'game' || S.anim || S.busy || !S.deadline || !APP || !APP.isConnected) return;
    const ms = S.deadline - Date.now(), left = Math.max(0, Math.ceil(ms / 1000));
    const c = document.getElementById('vxClk'), b = document.getElementById('vxBar');
    if (c) { c.textContent = '0:' + String(left).padStart(2, '0'); c.parentNode.classList.toggle('low', left <= 5); }
    if (left !== S.lastSec) { S.lastSec = left; if (left > 0 && left <= 5) snd('tick'); else if (left === 0) snd('buzzer'); }
    if (b) b.style.width = Math.max(0, Math.min(100, 100 * ms / (R.PICK_SECS * 1000))) + '%';
    if (ms <= 0) autoPick();
  }, 200);

  // ---------- board ----------
  function board() {
    const b = S.st.board, picks = S.st.wallet.picks, bt = Math.floor(b.step / 3);
    const sub = b.step % 3, nxt = Math.min(R.MAX_STEP, b.step + 1), found = b.tiles.filter(t => t.open).length, maxed = b.step >= R.MAX_STEP;
    const by = {}; S.st.cards.forEach(c => { by[c.uid] = c; });
    const five = (S.st.lineup || []).map(id => by[id]).filter(Boolean), pw = five.length ? Math.floor(five.reduce((t, c) => t + R.strength(c), 0) / five.length) : 0;
    const need = R.rankNext(b.step), tc = R.topCard(b.step), [f0] = R.rankBand(bt), [, n0] = R.rankBand(bt), pct = Math.max(0, Math.min(100, Math.round(100 * (pw - f0) / (n0 - f0))));
    return `<section class="vx-rank ${TIER_CLS(bt)}">
        <div class="vx-shield"><svg viewBox="0 0 64 74"><defs><linearGradient id="vxSg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--t1)"/><stop offset="1" stop-color="var(--t2)"/></linearGradient></defs><path d="M32 3 59 13v26c0 18-12 28-27 32C17 67 5 57 5 39V13z" fill="url(#vxSg)" stroke="var(--t1)" stroke-width="3"/><path d="M32 10 52 18v21c0 13-8 21-20 25-12-4-20-12-20-25V18z" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/></svg><b>${['I', 'II', 'III'][sub]}</b></div>
        <div class="vx-rank-mid"><small>BOARD RANK</small><h3>${R.TIERS[bt]} ${sub + 1}</h3>
          <div class="vx-pips">${[0, 1, 2].map(i => `<i class="${i < sub ? 'done' : i === sub ? 'now' : ''}"></i>`).join('')}<span>${maxed ? 'TOP RANK' : R.stepName(nxt)}</span></div>
          <div class="vx-pw"><i style="width:${pct}%"></i></div><small class="vx-pw-l">YOUR FIVE: <b>${R.disp1(pw)}</b> POWER${maxed ? '' : ' | NEXT: ' + R.stepName(nxt)}</small></div>
        <div class="vx-picks${picks ? ' has' : ''}"><b>${picks}</b><small>PICK${picks === 1 ? '' : 'S'}</small></div>
      </section>
      <div class="vx-ladder">${R.TIERS.map((n, i) => `<span class="vx-lt ${TIER_CLS(i)}${i < bt ? ' done' : i === bt ? ' now' : ''}" title="${n}"><svg viewBox="0 0 64 74"><path d="M32 4 58 14v25c0 17-11 27-26 31C17 66 6 56 6 39V14z"/></svg><small>${esc(n)}</small></span>`).join('')}</div>
      <div class="vx-hunt ${TIER_CLS(bt)}"><span class="vx-hunt-card"><span class="vc-shine"></span>&#9733;</span>
        <span><b>FIND THE TOP CARD</b><small>A ${R.TIERS[tc[0]]} player is hiding. Find it for a new board.</small></span>
        <em>${found}/25</em></div>
      ${picks ? '' : `<div class="vx-nopick"><span>No picks. A win gives 2, a loss 1.</span><a class="vx-btn gold" href="#/vault/home">PLAY</a></div>`}
      <div class="vx-bd">${b.tiles.map(t => `<div class="vx-tile${t.open ? ' open' : ''}${S.flipped === t.i ? ' just' : ''}" data-tile="${t.i}"><div class="vx-tile-in"><div class="vx-tb ${TIER_CLS(bt)}"><span class="vc-shine"></span></div><div class="vx-tf">${t.open ? tileFace(t) : ''}</div></div></div>`).join('')}</div>`;
  }
  function tileFace(t) {
    if (t.k === 'card' || t.k === 'top') return `<span class="vx-tc ${TIER_CLS(t.card.tier)}${t.k === 'top' ? ' top' : ''}">${pic(t.card, 'vx-tc-pic')}<b>${esc(t.card.name.split(' ').pop())}</b><small>${esc(R.TIERS[t.card.tier])}</small></span>`;
    if (t.k === 'coins') return `<span class="vx-tx coin"><b>${fmt(t.coins)}</b><small>COINS</small></span>`;
    if (t.k === 'energy') return '<span class="vx-tx nrg"><b>FULL</b><small>ENERGY</small></span>';
    return `<span class="vx-tx bst">${bIcon(t.boost)}<b>1x ${esc(R.BOOSTS[t.boost].name)}</b><small>BOOST</small></span>`;
  }

  // ---------- ladder ----------
  function ladder() {
    const l = S.st.ladder, rows = S.ladder;
    if (!rows) rpc('vault_ladder_top').then(r => { S.ladder = r || []; draw(); }, e => { S.ladder = []; err(e); });
    return `<section class="vx-card"><div class="vx-h"><h3>RANKED</h3><small>RATING ${l.rating} | ${l.wins}-${l.losses} | ${l.week_points} PTS THIS WEEK</small></div>
      <p class="vx-tip">You play other players' saved fives. Win 3 points, loss 1. Top 100 each week win coins: #1 ${fmt(R.WEEKLY_PAY[0][1])}, top 3 ${fmt(R.WEEKLY_PAY[1][1])}, top 10 ${fmt(R.WEEKLY_PAY[2][1])}, top 50 ${fmt(R.WEEKLY_PAY[3][1])}, top 100 ${fmt(R.WEEKLY_PAY[4][1])}.</p>
      <div class="vx-play"><button type="button" class="vx-btn gold big" data-act="play" data-kind="ranked"${S.st.wallet.energy < 1 || S.st.match ? ' disabled' : ''}>PLAY RANKED</button></div></section>
      <table class="vx-tab"><thead><tr><th>#</th><th>PLAYER</th><th>PTS</th><th>W</th><th>RATING</th></tr></thead><tbody>
      ${(rows || []).map(r => `<tr class="${r.me ? 'me' : ''}"><td>${r.rank}</td><td>${esc(r.name)}</td><td>${r.points}</td><td>${r.wins}</td><td>${r.rating}</td></tr>`).join('') || `<tr><td colspan="5">${rows ? 'No games this week yet.' : 'Loading'}</td></tr>`}</tbody></table>`;
  }

  // an on-screen yes or no, never the browser's box
  function ask(title, text, yes, fn, danger, cards, html) { S.ask = { title, text, html, yes, fn, danger, cards: (cards || []).slice(0, 12), more: Math.max(0, (cards || []).length - 12) }; snd('tick'); draw(); }
  function askHtml() {
    const a = S.ask;
    return `<div class="vx-ov reveal vx-ask-ov" data-act="askno"><div class="vx-ask" data-stop="1"><h3>${esc(a.title)}</h3>${a.text ? `<p>${esc(a.text)}</p>` : ''}${a.html || ''}
      ${a.cards.length ? `<div class="vx-ask-cards">${a.cards.map(c => `<span class="vx-ask-c ${TIER_CLS(c.tier)}">${pic(c, 'vx-ask-pic')}<b>${esc(c.name.split(' ').slice(-1)[0])}</b><small>+${fmt(R.sellValue(c))}</small></span>`).join('')}${a.more ? `<span class="vx-ask-more">+${a.more}</span>` : ''}</div>` : ''}
      <div class="vx-ask-btns"><button type="button" class="vx-btn" data-act="askno">CANCEL</button><button type="button" class="vx-btn gold big${a.danger ? ' danger' : ''}" data-act="askyes">${esc(a.yes)}</button></div></div></div>`;
  }

  async function buyPack(p) {
    const r = await act('vault_buy_cards', { p_bundle: p });
    if (r) { S.reveal = { title: r.cards.length + ' CARDS', cards: r.cards, open: r.cards.map(() => false) }; draw(); }
  }

  // ---------- clicks ----------
  async function onClick(e) {
    const el = e.target.closest('[data-act],[data-sfpos],[data-upf],[data-upm],[data-team],[data-slot],[data-swap],[data-card],[data-set],[data-kind-set],[data-qpick],[data-boost],[data-tile],[data-flip],[data-stop]');
    if (!el || !APP.contains(el)) return;
    if (el.hasAttribute('data-stop')) return;   // a tap inside a sheet that is not a button
    const a = el.getAttribute('data-act');
    if (el.dataset.team) { S.pickTeam = el.dataset.team; draw(); return; }
    if (el.dataset.upf) { const id = +el.dataset.upf, sel = S.upSel = S.upSel || [], i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); snd('tick'); draw(); return; }
    if (el.dataset.upm) { const id = +el.dataset.upm; S.upMate = S.upMate === id ? null : id; snd('tick'); draw(); return; }
    if (el.dataset.sfpos != null) { S.sf.pos = el.dataset.sfpos; el.parentNode.querySelectorAll('.vx-chip').forEach(b => b.classList.toggle('on', b === el)); paintSwap(); return; }
    if (el.dataset.slot != null && S.view === 'home') { S.slot = +el.dataset.slot; draw(); setTimeout(() => { const i = document.querySelector('.vx-sf-q'); if (i && matchMedia('(hover: hover)').matches) i.focus(); }, 30); return; }
    if (el.dataset.swap) { const ids = S.st.lineup.slice(); ids[S.slot] = +el.dataset.swap; S.slot = null; act('vault_set_lineup', { p_cards: ids }); return; }
    if (el.dataset.card) {
      const id = +el.dataset.card;
      if (S.selMode || S.feedFor) {
        if (S.st.lineup.indexOf(id) >= 0 || id === S.feedFor) { UI.toast('Lineup cards stay. Swap them out first.'); return; }
        const i = S.sel.indexOf(id); if (i >= 0) S.sel.splice(i, 1); else S.sel.push(id);
      } else S.detail = id;
      draw(); return;
    }
    if (el.dataset.kindSet) { S.setKind = el.dataset.kindSet; S.setQ = ''; S.openSet = null; draw(); return; }
    if (el.dataset.set && !a) { S.openSet = S.openSet === el.dataset.set ? null : el.dataset.set; draw(); return; }
    if (el.dataset.qpick) {
      const m = S.st.match, q = m.q === 4 ? m.ot : m.quarters[m.q], id = +el.dataset.qpick, i = S.sel.indexOf(id);
      if (i >= 0) S.sel.splice(i, 1); else { if (S.sel.length >= q.n) S.sel.shift(); S.sel.push(id); }
      snd('tick'); paintGame(); return;
    }
    if (el.dataset.boost) { S.boost = S.boost === el.dataset.boost ? null : el.dataset.boost; if (S.boost) snd('chime'); paintGame(); return; }
    if (el.dataset.flip != null) { const k = +el.dataset.flip; if (!S.reveal.open[k]) { S.reveal.open[k] = true; snd('flip'); if (S.reveal.cards[k].tier >= 2) setTimeout(() => snd('sparkle'), 250); } draw(); return; }
    if (el.dataset.tile != null) {
      const t = S.st.board.tiles[+el.dataset.tile];
      if (t.open) return;
      if (S.st.wallet.picks < 1) { UI.toast('No picks. Play a game.'); return; }
      const r = await act('vault_pick_board', { p_idx: t.i });
      if (!r) return;
      snd('flip'); if (r.leveled) setTimeout(() => snd('land'), 200);
      if (r.leveled) { S.reveal = { title: 'TOP CARD!', sub: 'A new board. Put him in your five to rank up.', cards: r.card ? [r.card] : [r.tile.card], open: [false] }; }
      else {
        S.flipped = t.i;
        const tl = S.st.board.tiles[t.i]; if (tl) Object.assign(tl, r.tile);
      }
      if (r.sold != null) UI.toast('Collection full: sold for ' + fmt(r.sold) + ' coins.');
      draw(); return;
    }
    switch (a) {
      case 'start': act('vault_start', { p_team: S.pickTeam }, () => { S.tour = 0; S.tourD = {}; }); break;
      case 'buyboost': act('vault_buy_boost', { p_boost: el.dataset.boostK }, () => UI.toast(R.BOOSTS[el.dataset.boostK].name + ' added.')); break;
      case 'wq': act('vault_claim_wq', { p_id: el.dataset.id }, r => UI.toast('+' + fmt(r.coins) + ' coins')); break;
      case 'life': act('vault_claim_life', { p_id: el.dataset.id }, r => UI.toast('+' + fmt(r.coins) + ' coins | badge')); break;
      case 'timedpick': act('vault_timed_pick', { p_id: el.dataset.id }, () => UI.toast('24 hours. Go.')); break;
      case 'timedclaim': act('vault_claim_timed', {}, r => UI.toast('+' + fmt(r.coins) + ' coins')); break;
      case 'wpack': act('vault_claim_wpack', {}, r => { S.reveal = { title: 'WEEKLY PACK', sub: r.pack + ' tier', cards: r.cards, open: r.cards.map(() => false) }; }); break;
      case 'chalclaim': act('vault_claim_chal', { p_tier: +el.dataset.tier, p_idx: +el.dataset.idx }, r => { S.reveal = { title: 'CHALLENGE PACK', sub: r.pack + ' tier', cards: r.cards, open: r.cards.map(() => false) }; }); break;
      case 'chalplay': { const r = await act('vault_start_match', { p_kind: 'chal', p_tier: +el.dataset.tier, p_idx: +el.dataset.idx }); if (r) { S.sel = []; S.boost = null; S.lastLog = null; S.view = 'game'; location.hash = '#/vault/game'; draw(); } break; }
      case 'ptnext': S.pt++; snd('tick'); draw(); break;
      case 'ptback': S.pt = Math.max(0, S.pt - 1); snd('tick'); draw(); break;
      case 'ptdone': S.pt = null; lsSet('a13-vault-tour', '1'); lsSet('a13-vault-first', null); snd('chime'); location.hash = '#/vault/home'; draw(); break;
      case 'tournext': S.tour++; snd('tick'); draw(); break;
      case 'tourback': S.tour = Math.max(0, S.tour - 1); snd('tick'); draw(); break;
      case 'tourdemo': {
        const d = S.tourD = S.tourD || {}, k = el.dataset.k, v = el.dataset.v;
        if (k === 'stat') { d.stat = v; snd('tick'); }
        else if (k === 'play') { if (!d.played) { d.played = true; snd('lock'); setTimeout(() => snd('swish'), 250); } }
        else if (k === 'hot') { d.last = null; d.hot = !d.hot; snd('chime'); }
        else if (k === 'tile') { d.b = d.b || {}; if (!d.b[+v]) { d.b[+v] = true; d.last = +v; snd('flip'); if (+v === 12) setTimeout(() => snd('land'), 200); } }
        else if (k === 'feed') { if (!d.fed) { d.fed = true; snd('land'); setTimeout(() => snd('chime'), 300); } }
        draw(); break;
      }
      case 'tourdone': {
        const st = S.st, by = {}; st.cards.forEach(c => { by[c.uid] = c; });
        const five = st.cards.slice(), tm = (window.VAULT_CARDS.teams || []).find(x => x.abbr === S.pickTeam);
        S.tour = null; S.afterReveal = 'cards';
        S.reveal = { title: tm ? '2026-27 ' + (tm.city + ' ' + tm.name).toUpperCase() : 'YOUR TEAM', end: 'Your first five play. The other three are on the bench, ready to swap in.', cards: five, open: five.map(() => false) };
        draw(); break;
      }
      case 'close': S.slot = null; S.detail = null; draw(); break;
      case 'login': act('vault_claim_login', {}, r => UI.toast('+' + fmt(r.coins) + ' coins | day ' + r.streak)); break;
      case 'weekly': act('vault_claim_weekly', {}, r => UI.toast('#' + r.rank + ': +' + fmt(r.coins) + ' coins')); break;
      case 'mission': act('vault_claim_mission', { p_id: el.dataset.id }, r => UI.toast('+' + fmt(r.coins) + ' coins')); break;
      case 'refill': act('vault_refill_energy', { p_how: el.dataset.how }, () => UI.toast('Energy full.')); break;
      case 'resume': S.view = 'game'; S.sel = []; S.lastLog = null; location.hash = '#/vault/game'; break;
      case 'play': {
        const r = await act('vault_start_match', { p_kind: el.dataset.kind });
        if (r) { S.sel = []; S.boost = null; S.lastLog = null; S.view = 'game'; location.hash = '#/vault/game'; draw(); }
        break;
      }
      case 'lock': lockNow(S.sel.slice(), S.boost); break;
      case 'animskip': endAnim(); break;
      case 'sfclear': e.preventDefault(); S.sf = SF0(); draw(); break;
      case 'sound': window.SFX.set(!window.SFX.on); draw(); break;
      case 'mockreset': ask('START OVER?', 'Your cards, coins and progress are wiped. You pick a team again.', 'WIPE IT', async () => { if (MOCK) window.VAULT_MOCK.reset(); else { try { await rpc('vault_reset_me'); } catch (e) { err(e); return; } } lsSet('a13-vault-tour', null); lsSet('a13-vault-first', null); S.pt = null; S.ptSeen = 0; S.st = null; S.lastMatch = null; S.tour = null; S.pickTeam = null; location.hash = '#/vault'; location.reload(); }, true); break;
      case 'forfeit': ask('FORFEIT?', 'It counts as a loss with no rewards.', 'FORFEIT', async () => { const r = await act('vault_forfeit', { p_match: S.st.match.id }); if (r) { S.lastMatch = r; S.lastLog = null; S.deadline = null; draw(); } }, true); break;
      case 'pack': await buyPack(+el.dataset.pack); break;
      case 'specialinfo': {
        const kind = el.dataset.kind, pos = el.dataset.pos || null, w = S.st.wallet, bt = Math.floor(S.st.board.step / 3), by = {}; S.st.cards.forEach(c => { by[c.uid] = c; });
        const five = (S.st.lineup || []).map(id => by[id]).filter(Boolean), lad = R.ladderTier(five.length ? Math.floor(five.reduce((t, c) => t + R.strength(c), 0) / five.length) : 0);
        const base = R.storeBase(lad, bt), pr = kind === 'elite' ? elitePrice(base) : specialPrice(base), room = R.CARD_LIMIT - S.st.cards.length, spx = S.st.special || {}, lf = kind === 'elite' ? true : kind === 'holiday' ? !(spx.holiday_used || 0) : kind === 'team' ? (spx.team_used || 0) < 1 : (spx.pos_used || 0) < 2, can = lf && w.coins >= pr && room >= 5;
        const tm = (window.VAULT_CARDS.teams || []).find(x => x.abbr === w.fav_team), hol = window.HOLIDAY && window.HOLIDAY.now(), name = kind === 'holiday' ? (hol ? hol.icon + ' ' + hol.name : 'HOLIDAY') + ' PACK' : kind === 'team' ? 'CURRENT PACK' : kind === 'elite' ? 'ELITE PACK' : POSN[pos] + ' PACK';
        const odds = R.storeOddsFor(lad, bt), left = kind === 'elite' ? true : kind === 'holiday' ? !((S.st.special || {}).holiday_used || 0) : kind === 'team' ? ((S.st.special || {}).team_used || 0) < 1 : ((S.st.special || {}).pos_used || 0) < 2;
        const what = kind === 'elite' ? 'Any team, any position. A gamble, no sure top card' : kind === 'holiday' ? 'Any team, any position' : kind === 'team' ? '2026-27 season, any team' : POSN[pos] + ' only';
        const html = `<div class="vx-info"><p><b>5 cards</b> | ${what}</p>
          ${kind === 'elite' ? `<p class="vx-tip">EVERY CARD</p><ul class="vx-odds">${R.eliteOdds(base).map(([t, pc]) => `<li><span class="dot ${TIER_CLS(t)}"></span>${R.TIERS[t]}<b>${pc}%</b></li>`).join('')}</ul>` : `<p class="vx-tip">CARD 1</p><ul class="vx-odds"><li><span class="dot ${TIER_CLS(Math.min(9, base + 1))}"></span>${R.TIERS[Math.min(9, base + 1)]}<b>100%</b></li></ul>
          <p class="vx-tip">CARDS 2 TO 5</p><ul class="vx-odds">${odds.map(([t, pc]) => `<li><span class="dot ${TIER_CLS(t)}"></span>${R.TIERS[t]}<b>${pc}%</b></li>`).join('')}</ul>`}
          <p class="vx-tip">No repeats in the pack.${left ? '' : ' <b>Used up for now.</b>'}${room < 5 && left ? ' <b>Make room first.</b>' : ''}</p>
          <p class="vx-bal">BALANCE <b>${fmt(w.coins)}</b>${w.coins < pr && left ? ' | <b>need ' + fmt(pr - w.coins) + ' more</b>' : ''}</p></div>`;
        ask(name, '', can ? 'BUY | ' + fmt(pr) : 'CLOSE', async () => { if (!can) return; const r = await act('vault_buy_special', { p_kind: kind, p_pos: pos }); if (r) { S.reveal = { title: name, cards: r.cards, open: r.cards.map(() => false) }; draw(); } }, false, [], html); break;
      }
      case 'packinfo': {
        const p = +el.dataset.pack, bu = R.BUNDLES[p], w = S.st.wallet, bt = Math.floor(S.st.board.step / 3), by = {}; S.st.cards.forEach(c => { by[c.uid] = c; });
        const five = (S.st.lineup || []).map(id => by[id]).filter(Boolean), lad = R.ladderTier(five.length ? Math.floor(five.reduce((t, c) => t + R.strength(c), 0) / five.length) : 0);
        const base = R.storeBase(lad, bt), odds = R.storeOddsFor(lad, bt), pr = R.bundlePrice(base, p), room = R.CARD_LIMIT - S.st.cards.length, can = w.coins >= pr && room >= bu.n;
        const html = `<div class="vx-info"><p><b>${bu.n} cards</b> from the ${R.TIERS[base]} pack. ${fmt(Math.round(pr / bu.n))} coins a card${bu.pay < bu.n ? ' | you pay for ' + bu.pay : ''}.</p>
          <ul class="vx-odds">${odds.map(([t, pc]) => `<li><span class="dot ${TIER_CLS(t)}"></span>${R.TIERS[t]}<b>${pc}%</b></li>`).join('')}</ul>
          <p class="vx-tip">Odds are per card. Recent players show up more often at low tiers. The pack moves up as your board rank does. Every card you pull can be played, fed, combined or sold.</p>
          ${room < bu.n ? '<p class="vx-tip"><b>Make room first.</b></p>' : ''}<p class="vx-bal">BALANCE <b>${fmt(w.coins)}</b>${w.coins < pr ? ' | <b>need ' + fmt(pr - w.coins) + ' more</b>' : ''}</p></div>`;
        ask(bu.n + ' CARD PACK', '', can ? 'BUY | ' + fmt(pr) : 'CLOSE', () => { if (can) buyPack(p); }, false, [], html); break;
      }
      case 'boostinfo': {
        const k = el.dataset.boostK, b = R.BOOSTS[k], own = (S.st.wallet.boosts || {})[k] || 0, can = S.st.wallet.coins >= R.BOOST_PRICE;
        const html = `<div class="vx-info"><div class="vx-info-i">${bIcon(k)}</div><p><b>${esc(b.text)}.</b></p>
          <p class="vx-tip">Pick it before you lock a quarter in a game. It is used up when you lock.${b.q ? (b.ot ? ' It also works in overtime.' : '') : ' Only works in overtime.'}</p>
          <p class="vx-tip">You own <b>${own}</b>. You have ${fmt(S.st.wallet.coins)} coins.${can ? '' : ' <b>Not enough coins.</b>'}</p></div>`;
        ask(b.name, '', can ? 'BUY | ' + fmt(R.BOOST_PRICE) : 'CLOSE', () => { if (can) act('vault_buy_boost', { p_boost: k }, () => UI.toast(b.name + ' added.')); }, false, [], html); break;
      }
      case 'revall': S.reveal.cards.forEach((c, k) => { if (!S.reveal.open[k]) setTimeout(() => snd('flip'), k * 90); }); if (S.reveal.cards.some((c, k) => !S.reveal.open[k] && c.tier >= 2)) setTimeout(() => snd('sparkle'), 500); S.reveal.open = S.reveal.open.map(() => true); draw(); break;
      case 'revdone': revDone(); break;
      case 'revtap': revTap(); break;
      case 'revskip': if (S.reveal) { S.reveal.sum = true; snd('tick'); draw(); } break;
      case 'selmode': S.selMode = true; S.sel = []; draw(); break;
      case 'selcancel': S.selMode = false; S.feedFor = null; S.sel = []; draw(); break;
      case 'selldupes': { const d = dupes(); if (d.length) ask('SELL ' + d.length + (d.length === 1 ? ' DUPLICATE?' : ' DUPLICATES?'), 'You get ' + fmt(d.reduce((t, c) => t + R.sellValue(c), 0)) + ' coins. Your best copy of each player stays.', 'SELL', () => act('vault_quick_sell', { p_cards: d.map(c => c.uid) }, r => UI.toast('Sold ' + r.sold + ' | +' + fmt(r.coins))), false, d); break; }
      case 'sell': { const ids = S.sel.slice(), cs = S.st.cards.filter(c => ids.indexOf(c.uid) >= 0); ask('SELL ' + ids.length + ' CARD' + (ids.length === 1 ? '' : 'S') + '?', 'You get ' + fmt(cs.reduce((t, c) => t + R.sellValue(c), 0)) + ' coins.', 'SELL', () => act('vault_quick_sell', { p_cards: ids }, r => { S.sel = []; S.selMode = false; UI.toast('Sold ' + r.sold + ' | +' + fmt(r.coins)); }), false, cs); break; }
      case 'tradeup': { const ids = S.sel.slice(), cs = S.st.cards.filter(c => ids.indexOf(c.uid) >= 0), t = cs[0] ? cs[0].tier : 0, risk = cs.some(c => (c.level || 1) > 1 || c.pro || c.stars);
        ask('TRADE-IN?', cs.length + ' ' + R.TIERS[t] + ' cards for one random ' + R.TIERS[t + 1] + ' card.' + (risk ? ' Some are leveled or Pro. They are lost.' : ''), 'TRADE-IN', () => act('vault_trade_up', { p_cards: ids }, r => { S.sel = []; S.selMode = false; S.reveal = { title: 'TRADED IN', sub: R.TIERS[t + 1] + ' card', cards: [r.card], open: [false] }; }), risk, cs); break; }
      case 'chase': { const on = S.st.wallet.chase === el.dataset.id; act('vault_set_chase', { p_set: on ? null : el.dataset.id }, () => UI.toast(on ? 'Stopped chasing.' : 'Chasing. Packs lean toward this set.')); break; }
      case 'askno': S.ask = null; draw(); break;
      case 'upopen': S.up = S.detail; S.detail = null; S.upTab = el.dataset.tab || 'level'; S.upSel = []; S.upMate = null; location.hash = '#/vault/upgrade'; break;
      case 'uptab': S.upTab = el.dataset.tab; S.upSel = []; S.upMate = null; draw(); break;
      case 'upauto': upAuto(false); draw(); break;
      case 'upmax': upAuto(true); draw(); break;
      case 'upclear': S.upSel = []; draw(); break;
      case 'upfeed': { const c = S.st.cards.find(x => x.uid === S.up), ids = (S.upSel || []).slice(), rare = S.st.cards.filter(x => ids.indexOf(x.uid) >= 0 && x.tier > c.tier);
        const go = () => act('vault_feed', { p_target: S.up, p_food: ids }, r => { S.upSel = []; const fx = fxFor(c, r.card); if (fx) queueFx(fx);  });
        if (rare.length) ask('FEED ' + rare.length + ' BETTER CARD' + (rare.length === 1 ? '' : 'S') + '?', 'They are a higher tier than ' + c.name + '. They are gone for good.', 'FEED', go, true, rare); else go(); break; }
      case 'upcombine': { const c = S.st.cards.find(x => x.uid === S.up), m = S.st.cards.find(x => x.uid === S.upMate); if (!m) break;
        ask(c.pro ? 'ADD A STAR?' : 'MAKE PRO?', 'The two ' + c.name + ' cards become one. The other copy is gone.', c.pro ? 'ADD A STAR' : 'MAKE PRO', () => act('vault_combine', { p_a: c.uid, p_b: m.uid }, r => { S.up = r.card.uid; S.upMate = null; const fx = fxFor(c, r.card); if (fx) queueFx(fx); }), false, [m]); break; }
      case 'askyes': { const f = S.ask && S.ask.fn; S.ask = null; draw(); if (f) f(); break; }
      case 'sellone': { const id = S.detail; S.detail = null; act('vault_quick_sell', { p_cards: [id] }, r => UI.toast('+' + fmt(r.coins) + ' coins')); break; }
      case 'feedfor': S.feedFor = S.detail; S.detail = null; S.sel = []; S.selMode = false; S.view = 'cards'; S.sort = 'low'; if (!/\/cards/.test(location.hash)) location.hash = '#/vault/cards'; else draw(); break;
      case 'feed': { const b0 = S.st.cards.find(x => x.uid === S.feedFor); act('vault_feed', { p_target: S.feedFor, p_food: S.sel.slice() }, r => { const fx = fxFor(b0, r.card); if (fx) queueFx(fx);  S.detail = S.feedFor; S.feedFor = null; S.sel = []; }); break; }
      case 'combine': { const b0 = S.st.cards.find(x => x.uid === S.detail); act('vault_combine', { p_a: S.detail, p_b: +el.dataset.b }, r => { S.detail = r.card.uid; const fx = fxFor(b0, r.card); if (fx) queueFx(fx); }); break; }
      case 'fxnext': fxNext(); break;
      case 'claimset': act('vault_claim_set', { p_set: el.dataset.id }, r => { S.reveal = { title: 'SET COMPLETE', sub: '+' + fmt(r.coins) + ' coins | badge | ' + r.pack_name + ' pack', cards: [r.card].concat(r.pack), open: [false, false, false, false] }; }); break;
    }
  }

  if (window.matchMedia && matchMedia('(hover: hover)').matches) {
    document.addEventListener('mousemove', e => {
      const c = e.target.closest && e.target.closest('.vx .vc');
      if (!c) return;
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.setProperty('--ry', (x * 14).toFixed(1) + 'deg'); c.style.setProperty('--rx', (-y * 14).toFixed(1) + 'deg');
      c.style.setProperty('--gx', Math.round((x + 0.5) * 100) + '%'); c.style.setProperty('--gy', Math.round((y + 0.5) * 100) + '%');
    });
    document.addEventListener('mouseout', e => { const c = e.target.closest && e.target.closest('.vx .vc'); if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); } });
  }

  // signed out: what the Vault is, with real cards to look at, before you make an account
  function front(app) {
    const step = (n, t, x) => `<li><b>${n}</b><div><h3>${t}</h3><p>${x}</p></div></li>`;
    app.innerHTML = `<section class="vf"><div class="vf-top"><div><small>THE VAULT</small><h1>COLLECT CARDS. BUILD YOUR FIVE.</h1><p>Real players from every era, as cards. Open packs, make your best five and take on other teams. It is free, with no real money anywhere.</p>
        <a class="btn btn-gold btn-big" href="#/me">MAKE A FREE ACCOUNT</a><p class="vf-in">Have one? <a href="#/me">Sign in</a>. The account keeps your cards safe on every device.</p></div><div class="vx vf-cards" aria-hidden="true"></div></div>
      <h2>HOW IT WORKS</h2><ol class="vf-steps">${step(1, 'START WITH A TEAM', 'You get eight cards on your first visit, so you can play right away.') + step(2, 'PLAY FOUR QUARTERS', 'Each quarter picks a skill, like defense or rebounding. Play the right card. Win three quarters and you win the game.') + step(3, 'FLIP THE BOARD', 'A win lets you flip tiles. Players, coins and boosts hide behind them.') + step(4, 'MAKE THEM STRONGER', 'Feed cards you do not need to the ones you love. Two of the same card make a Pro.')}</ol>
      <h2>TEN LEVELS OF CARDS</h2><p class="vf-tiers">${R.TIERS.map((t, i) => `<span class="${TIER_CLS(i)}">${esc(t)}</span>`).join('')}</p>
      <div class="vf-end"><a class="btn btn-gold btn-big" href="#/me">MAKE A FREE ACCOUNT</a><a class="btn btn-big" href="#/home">OTHER GAMES</a></div></section>`;
    loadData().then(() => {
      const box = app.querySelector('.vf-cards'), V = window.VAULT_CARDS; if (!box || !V) return;
      // the best Emerald, Ruby and Galaxy card that has a photo
      const F = V.fields, at = k => F.indexOf(k);
      box.innerHTML = [3, 5, 9].map(t => V.rows.filter(r => r[at('tier')] === t && !r[at('starter')] && !r[at('reward_of')] && (V.nba || {})[String(r[0]).split('@')[0]]).sort((a, b) => b[at('ovr')] - a[at('ovr')])[0]).filter(Boolean).map(r => cardHtml(catSnap(r[0]))).join('');
    }, () => { /* the words are enough */ });
  }

  P.vault = function (app, arg) {
    APP = app;
    document.body.classList.add('no-assoc-nav');
    const v = String(arg || 'home').split('/')[0];
    S.view = TABS.some(t => t[0] === v) || v === 'game' || v === 'upgrade' || v === 'ladder' ? v : 'home';
    if (S.shownView !== S.view) { S.shownView = S.view; try { window.scrollTo(0, 0); } catch (e) { /* no scroll */ } }   // a new screen opens at the top, not under the site bar
    if (S.view !== 'cards') { S.selMode = false; S.feedFor = null; S.sel = S.view === 'game' ? S.sel : []; }
    if (S.view === 'ladder') S.ladder = null;
    if (S.view === 'board') S.flipped = null;
    if (!P.vault.wired) { P.vault.wired = true; document.addEventListener('click', e => { if (APP && APP.isConnected && APP.querySelector('.vx')) onClick(e); }); document.addEventListener('change', e => { if (e.target.matches && e.target.matches('.vx [data-sort]')) { S.sort = e.target.value; draw(); } }); }
    const no = () => { app.innerHTML = UI.empty('NOT AVAILABLE', '', '<a class="btn" href="#/home">HOME</a>'); };
    if (!MOCK && !(UI.profile && UI.profile.signedIn())) { front(app); return; }
    if (!S.st) app.innerHTML = '<div class="loading">Opening the vault...</div>';
    else draw();
    loadData().then(refresh).then(st => {
      if (!st || !st.allowed) { S.st = null; no(); return; }
      if (st.match && S.view === 'home' && !S.lastMatch) S.resume = false;
      draw();
    }, () => no());
  };
  P.vault.hidden = true;   // never in the menu
  // the energy clock ticks on the top bar
  setInterval(() => { if (S.st && S.st.wallet && S.st.wallet.next_in > 0 && APP && APP.isConnected && APP.querySelector('.vx-top') && !S.busy) { S.st.wallet.next_in--; if (S.st.wallet.next_in <= 0) refresh().then(draw, () => {}); else { const t = APP.querySelector('.vx-top'); if (t) t.outerHTML = topBar().split('<nav')[0]; } } }, 1000);
})();
