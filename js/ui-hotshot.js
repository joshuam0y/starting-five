// Hot Shot (#/hotshot, #/hotshot/CODE to join; old #/puffer links redirect): pass the ball with basketball categories, each player on their own
// phone in a room with a code, over the same encrypted relay as Head to Head and Online Tournament (js/relay.js).
// The host's phone runs the game (js/hotshot-rules.js) and keeps the hidden clock to itself; the other phones send answers
// and get the game back. Room codes start with P, so the main menu's HAVE A CODE box sends them here.
(function () {
  'use strict';
  const P = UI.pages, esc = UI.esc, R = window.HOTSHOT;
  if (!R || !UI.relay) return;
  const NS = 'sfhs';
  const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const newCode = () => 'H' + Array.from({ length: 4 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join('');
  const newTok = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
  const CPU = ['CPU Shaq', 'CPU Curry', 'CPU Duncan', 'CPU Giannis', 'CPU Magic', 'CPU Bird', 'CPU Hakeem'];
  const MAXP = 8;
  // role: '' (no room), 'host', 'guest' or 'solo' (you and the CPU on this phone, no relay)
  const ST = { role: '', code: '', net: null, g: null, h: {}, seat: -1, tok: '', toks: [], name: '', beat: 0, err: '', timer: 0, bots: {}, popSeen: 0, idxErr: '' };
  let APP = null;
  // the player list: every phone needs it for the name suggestions; the host checks the answers with it
  let idxP = null;
  const loadIndex = () => window.PLAYER_INDEX ? Promise.resolve() : (idxP = idxP || new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'data/player-index.js';
    s.onload = () => (window.PLAYER_INDEX ? ok() : no(new Error('The player list did not load.')));
    s.onerror = () => { idxP = null; no(new Error('The player list did not load. Check the connection and try again.')); };
    document.head.appendChild(s);
  }));
  const IDX = () => window.PLAYER_INDEX || {};
  const myName = () => (UI.profile && UI.profile.name && UI.profile.name()) || ls.get('hs-name') || '';
  const onPage = () => /^#\/hotshot/.test(location.hash);

  // ---------- the relay ----------
  function send(obj) { if (ST.net) ST.net.send(obj); }
  function broadcast() { if (ST.role === 'host' && ST.g) send({ t: 'state', g: ST.g }); }
  function commit() {
    if (ST.role === 'host') { ls.set('hs-host', { code: ST.code, g: ST.g, toks: ST.toks, at: Date.now() }); broadcast(); }
    draw();
  }
  function connect(role, code) {
    closeNet();
    ST.role = role; ST.code = code; ST.err = ''; ST.beat = Date.now();
    if (UI.onlineClaim) UI.onlineClaim('hs', leave);
    ST.net = UI.relay.open({ ns: NS, code, onMsg, onUp: () => { if (role === 'guest') hello(); else broadcast(); draw(); }, onErr: e => { ST.err = e.message || 'The connection failed.'; draw(); } });
  }
  function closeNet() { if (ST.net) ST.net.end(); ST.net = null; if (UI.onlineDrop) UI.onlineDrop('hs'); }
  const hello = () => send({ t: 'hello', name: ST.name, tok: ST.tok, v: ST.g ? ST.g.v : 0 });
  function onMsg(m) {
    if (ST.role === 'host') {
      const g = ST.g; if (!g) return;
      if (m.t === 'hello' && typeof m.tok === 'string' && m.tok) {
        let i = ST.toks.indexOf(m.tok);
        if (i < 0 && g.phase === 'lobby' && g.pl.length < MAXP) {   // a new player takes the next seat
          let nm = String(m.name || 'Player').trim().slice(0, 16) || 'Player';
          if (g.pl.some(p => p.name.toLowerCase() === nm.toLowerCase())) nm = nm.slice(0, 14) + ' 2';
          ST.toks.push(m.tok); g.pl.push({ name: nm }); g.v++; i = g.pl.length - 1;
          send({ t: 'seat', tok: m.tok, seat: i }); commit(); return;
        }
        send({ t: 'seat', tok: m.tok, seat: i });   // -1: the game is on or the room is full, so watch
        if (m.v !== g.v) broadcast();
      } else if (m.t === 'act' && m.a && typeof m.a === 'object') {
        const i = ST.toks.indexOf(m.tok); if (i < 0) return;
        if (m.a.a === 'answer') { const err = hostAnswer(i, String(m.a.text || '').slice(0, 40)); if (err) send({ t: 'err', tok: m.tok, m: err }); }
        else if (m.a.a === 'leave' && g.phase === 'lobby' && i > 0) drop(i);
      }
    } else if (ST.role === 'guest') {
      if (m.t === 'state' && m.g) { if (ST.g && (m.g.ep || 0) < (ST.g.ep || 0)) return; ST.beat = Date.now(); ST.g = m.g; ST.err = ''; draw(); }
      else if (m.t === 'beat') { ST.beat = Date.now(); if (ST.err && ST.g) { ST.err = ''; draw(); } if (!ST.g || m.v !== ST.g.v) hello(); }
      else if (m.t === 'seat' && m.tok === ST.tok) { ST.seat = m.seat; ls.set('hs-guest', { code: ST.code, tok: ST.tok, at: Date.now() }); draw(); }
      else if (m.t === 'err' && m.tok === ST.tok) UI.toast(m.m, 'error');
      else if (m.t === 'bye') { ST.err = 'The host closed the room.'; draw(); }
    }
  }

  // ---------- the host runs the game ----------
  function hostAnswer(seat, text) {
    const err = R.answer(ST.g, ST.h, seat, text, Date.now(), IDX());
    if (!err) { if (window.SFX) window.SFX.play('swish'); commit(); }
    else if (ST.g.v) commit();   // a miss is in the log for everyone
    return err;
  }
  function hostTick() {
    const g = ST.g; if (!g || (ST.role !== 'host' && ST.role !== 'solo')) return;
    const now = Date.now();
    if (R.tick(g, ST.h, now, Math.random, IDX())) { ST.bots = {}; commit(); return; }
    // a CPU holding the ball answers after a think (sometimes too long: the clock can run out on them too)
    if (g.phase === 'play' && g.pl[g.turn] && g.pl[g.turn].bot) {
      const b = ST.bots, key = g.turn + ':' + g.round + ':' + g.used.length;
      if (b.key !== key) { b.key = key; b.at = now + 2200 + Math.random() * 7000; }
      else if (now >= b.at) { b.at = Infinity; const a = R.botAnswer(g, IDX(), Math.random); if (a) hostAnswer(g.turn, a); }
    }
    if (ST.role === 'host' && now - ST.beat > 3000) { ST.beat = now; send({ t: 'beat', v: g.v }); }
  }
  function startTimer() {
    clearInterval(ST.timer);
    ST.timer = setInterval(() => {
      if (!document.getElementById('hsRoot')) { if (!onPage()) { clearInterval(ST.timer); ST.timer = 0; } return; }
      if (ST.role === 'host' || ST.role === 'solo') hostTick();
      else if (ST.role === 'guest' && Date.now() - ST.beat > 15000 && !ST.err) { ST.err = ST.g ? 'Lost the host. Still trying...' : 'No answer from room ' + ST.code + ' yet. Check the code, and that the host still has the room open. Still trying...'; draw(); hello(); }
    }, 200);
  }
  function hostNew(role) {
    ST.name = (myName() || 'HOST').slice(0, 16); ST.tok = newTok(); ST.toks = [ST.tok]; ST.seat = 0; ST.h = {}; ST.bots = {};
    ST.g = R.newGame(ST.name);
    if (role === 'solo') { ST.role = 'solo'; ST.code = ''; closeNet(); [0, 1, 2].forEach(k => addCpu(k)); }
    else connect('host', newCode());
    ST.popSeen = 0; ST.bonusSeen = null; commit();
  }
  function addCpu() {
    const g = ST.g; if (!g || g.pl.length >= MAXP) return;
    const nm = CPU.find(n => !g.pl.some(p => p.name === n)) || 'CPU ' + g.pl.length;
    g.pl.push({ name: nm, bot: 1 }); ST.toks.push('cpu' + g.pl.length); g.v++;
  }
  // a seat empties in the lobby: everyone after it moves up one, so each phone hears its new seat
  function drop(i) {
    const g = ST.g; g.pl.splice(i, 1); ST.toks.splice(i, 1); g.v++;
    ST.toks.forEach((t, k) => { if (k > 0 && !/^cpu/.test(t)) send({ t: 'seat', tok: t, seat: k }); });
    commit();
  }
  function startGame() {
    const err = R.start(ST.g, ST.h, Date.now(), Math.random, IDX());
    if (err) { UI.toast(err, 'error'); return; }
    ST.bots = {}; commit(); toLive();
  }
  function act(a) {
    if (ST.role === 'host' || ST.role === 'solo') {
      if (a.a === 'answer') { const err = hostAnswer(ST.seat, a.text); if (err) UI.toast(err, 'error'); }
    } else send({ t: 'act', tok: ST.tok, a });
  }
  function leave() {
    if (ST.role === 'host') { send({ t: 'bye' }); ls.set('hs-host', null); }
    if (ST.role === 'guest') { if (ST.g && ST.g.phase === 'lobby') send({ t: 'act', tok: ST.tok, a: { a: 'leave' } }); ls.set('hs-guest', null); }
    const net = ST.net; ST.net = null; setTimeout(() => { if (net) net.end(); if (UI.onlineDrop) UI.onlineDrop('hs'); }, 400);
    Object.assign(ST, { role: '', code: '', g: null, h: {}, seat: -1, err: '', bots: {} });
  }
  function join(code) {
    const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 5 || c[0] !== 'H') { UI.toast('A Hot Shot code has 5 letters and starts with H.', 'error'); return; }
    const nm = (UI.$('#hsName', APP) && UI.$('#hsName', APP).value.trim()) || myName();
    if (!nm) { UI.toast('Type your name first.', 'error'); return; }
    ls.set('hs-name', nm.slice(0, 16));
    const old = ls.get('hs-guest');
    ST.name = nm.slice(0, 16); ST.tok = old && old.code === c ? old.tok : newTok(); ST.g = null; ST.seat = -1; ST.popSeen = 0; ST.bonusSeen = null;
    connect('guest', c); draw();
  }

  // ---------- the screens ----------
  const RULES = 'Pass the ball before the clock runs out. The ball has a hidden clock, 15 to 35 seconds, that the whole room shares. Name a real player who fits the category and it passes on, with the time that is left (never under 10 seconds). A name already used for this category does not count. Last names, nicknames and small typos are fine. Everyone has 2 lives: if the clock runs out while you hold the ball, you lose one. Rarer players score more (Star +1, Regular +2, Deep cut +3, Way deep cut +5). The last one standing wins.';
  function toLive() { if (UI.toLive && APP) UI.toLive(APP, ['.hs-stage', '.hs-ans']); }
  function draw() {
    if (!APP || !onPage() || !document.getElementById('hsRoot')) return;
    const box = UI.$('#hsMain', APP);
    const inp = UI.$('#hsIn', APP), had = inp && document.activeElement === inp ? { v: inp.value, s: inp.selectionStart } : inp ? { v: inp.value } : null;
    const g = ST.g;
    const wasTurn = box.dataset.turn, wasRound = box.dataset.round;
    box.innerHTML = !ST.role ? entryHtml() : !g ? waitHtml() : g.phase === 'lobby' ? lobbyHtml(g) : playHtml(g);
    box.dataset.turn = g ? g.turn + ':' + g.used.length : ''; box.dataset.round = g ? g.round : '';
    bind();
    const ni = UI.$('#hsIn', APP);
    const keep = had && ni && wasTurn === box.dataset.turn && wasRound === box.dataset.round;   // still your turn on the same answer: keep what you typed
    if (ni && keep) { ni.value = had.v; if (had.s != null) { ni.focus(); try { ni.setSelectionRange(had.s, had.s); } catch (e) { /* fine */ } } suggest(); }
    else if (ni && g && g.phase === 'play' && wasTurn !== box.dataset.turn) { ni.focus({ preventScroll: true }); toLive(); }
    if (g && g.pop && g.pop.n > ST.popSeen) { ST.popSeen = g.pop.n; popFx(g.pop); }
    if (g && g.bonus && g.bonus.n > (ST.bonusSeen || 0)) { const fresh = ST.bonusSeen != null; ST.bonusSeen = g.bonus.n; if (fresh) bonusFx(g.bonus); }
  }
  // a good answer: its rarity shows for a moment over the stage ("Deep cut +3")
  function bonusFx(b) {
    document.querySelectorAll('.hs-bonus').forEach(x => x.remove());
    const el = document.createElement('div'); el.className = 'hs-bonus r' + b.pts;
    el.innerHTML = `<b>${esc(b.label)} +${b.pts}</b><span>${esc(b.name)}</span>`;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1700);
  }
  function popFx(pop) {
    if (window.SFX) window.SFX.play('buzzer');
    const el = document.createElement('div'); el.className = 'hs-pop';
    el.innerHTML = `<div><b>POP!</b><span>${esc(pop.name)}${pop.seat === mySeat() ? ' (you)' : ''} ${pop.lives ? 'loses a life' : 'is out'}</span></div>`;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1800);
  }
  const mySeat = () => (ST.role === 'host' || ST.role === 'solo' ? 0 : ST.seat);
  function netLine() {
    if (ST.role === 'solo') return '<p class="muted hs-net">You and the CPU, on this phone.</p>';
    const up = ST.net && ST.net.up;
    return `<p class="hs-net ${ST.err ? 'bad' : up ? 'ok' : ''}">${ST.err ? esc(ST.err) : up ? (ST.role === 'host' ? 'Room <b>' + esc(ST.code) + '</b> is open.' : 'In room <b>' + esc(ST.code) + '</b>.') : 'Connecting to room ' + esc(ST.code) + '...'}</p>`;
  }
  function entryHtml() {
    const saved = ls.get('hs-host'), back = saved && saved.g && Date.now() - (saved.at || 0) < 3 * 3600 * 1000;
    return `<section class="ch-hero"><div class="ch-hero-k">PARTY MODE | 2 TO 8 PLAYERS</div><h1 class="ch-hero-t">HOT SHOT.</h1>
        <p class="ch-hero-p">${esc(RULES)}</p></section>
      <div class="hs-card">
        <label class="field"><span>YOUR NAME</span><input id="hsName" maxlength="16" autocomplete="off" value="${esc(myName())}" placeholder="Name"></label>
        <div class="ch-go"><button type="button" class="btn btn-gold btn-big" id="hsHost">HOST A ROOM</button><button type="button" class="btn" id="hsSolo">PLAY VS CPU</button></div>
        <label class="field"><span>HAVE A CODE?</span><input id="hsCode" maxlength="5" autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="H....">
        </label><div class="ch-go"><button type="button" class="btn" id="hsJoin">JOIN</button>${back ? `<button type="button" class="btn" id="hsResume">REOPEN ROOM ${esc(saved.code)}</button>` : ''}</div>
      </div>
      <div class="ch-go"><a class="btn" href="#/home">HOME</a></div>`;
  }
  const waitHtml = () => `<section class="ch-hero"><div class="ch-hero-k">HOT SHOT</div><h1 class="ch-hero-t">JOINING ${esc(ST.code)}...</h1></section>${netLine()}<div class="ch-go"><button type="button" class="btn" id="hsLeave">LEAVE</button></div>`;
  const hearts = p => (p.lives == null ? '' : `<span class="hs-hearts" aria-label="${p.lives} ${p.lives === 1 ? 'life' : 'lives'} left">${Array.from({ length: R.LIVES }, (_, k) => `<i class="${k < p.lives ? 'on' : ''}">&#x2665;</i>`).join('')}</span>`);
  const plList = g => {
    const order = g.phase === 'over' ? g.pl.map((p, i) => i).sort((a, b) => (b === g.winner) - (a === g.winner) || (g.pl[b].pts || 0) - (g.pl[a].pts || 0)) : g.pl.map((p, i) => i);
    return `<ol class="hs-pl">${order.map(i => { const p = g.pl[i]; return `<li class="${p.out ? 'out' : ''}${g.phase === 'play' && i === g.turn ? ' hot' : ''}${g.phase === 'over' && i === g.winner ? ' won' : ''}"><b>${esc(p.name)}</b>${i === mySeat() ? '<small>YOU</small>' : ''}${g.phase !== 'lobby' ? hearts(p) + `<em class="hs-pts">${p.pts || 0} PTS</em>` : ''}${(ST.role === 'host' || ST.role === 'solo') && g.phase === 'lobby' && i > 0 ? `<button type="button" class="btn btn-small" data-kick="${i}">REMOVE</button>` : ''}</li>`; }).join('')}</ol>`;
  };
  function lobbyHtml(g) {
    const boss = ST.role === 'host' || ST.role === 'solo';
    const link = location.origin + location.pathname + '#/hotshot/' + ST.code;
    return `<section class="ch-hero"><div class="ch-hero-k">HOT SHOT${ST.code ? ' | ROOM ' + esc(ST.code) : ''}</div><h1 class="ch-hero-t">THE LOBBY.</h1>
        <p class="ch-hero-p">${boss ? (ST.role === 'solo' ? 'Add or remove CPU players, then start.' : 'Send the code or the link. Everyone plays on their own phone. Start when everyone is in.') : 'You are in. The host starts the game.'}</p></section>
      ${netLine()}
      ${ST.code ? `<div class="hs-code"><span>ROOM CODE</span><b>${esc(ST.code)}</b><button type="button" class="btn btn-small" id="hsCopy" data-link="${esc(link)}">COPY LINK</button></div>` : ''}
      <div class="hs-card"><div class="ts-start-k">PLAYERS ${g.pl.length} OF ${MAXP}</div>${plList(g)}
        ${boss ? `<div class="ch-go"><button type="button" class="btn" id="hsCpu"${g.pl.length >= MAXP ? ' disabled' : ''}>ADD CPU</button><button type="button" class="btn btn-gold btn-big" id="hsStart"${g.pl.length < 2 ? ' disabled' : ''}>START</button></div>` : ''}</div>
      <details class="hs-how"><summary>HOW TO PLAY</summary><p>${esc(RULES)}</p></details>
      <div class="ch-go"><button type="button" class="btn" id="hsLeave">LEAVE</button></div>`;
  }
  function playHtml(g) {
    const me = mySeat(), mine = g.phase === 'play' && g.turn === me, holder = g.pl[g.turn] || {};
    const used = g.used.map(id => (IDX()[id] ? IDX()[id][0] : id));
    const boss = ST.role === 'host' || ST.role === 'solo';
    const stage = g.phase === 'over'
      ? `<section class="hs-stage over"><div class="hs-ball won" aria-hidden="true">&#x1F3C0;</div><div class="hs-cat-k">THE LAST ONE STANDING</div><h2 class="hs-cat">${esc((g.pl[g.winner] || {}).name || '')}${g.winner === me ? ' (YOU)' : ''}</h2></section>
        <div class="ch-go">${boss ? '<button type="button" class="btn btn-gold btn-big" id="hsAgain">PLAY AGAIN</button>' : '<p class="muted">The host can start another round.</p>'}<button type="button" class="btn" id="hsLeave">LEAVE</button></div>`
      : `<section class="hs-stage${mine ? ' mine' : ''}">
          <div class="hs-cat-k">ROUND ${g.round} | NAME A PLAYER</div><h2 class="hs-cat">${esc(g.cat ? g.cat.t : '')}</h2>
          <div class="hs-ball" aria-hidden="true">&#x1F3C0;</div>
          <div class="hs-who">${mine ? 'YOU HAVE THE BALL' : esc(holder.name || '') + ' HAS THE BALL'}</div>
        </section>
        ${mine ? `<form class="hs-ans" id="hsAns" autocomplete="off"><input id="hsIn" maxlength="40" placeholder="A player's name" autocapitalize="words" spellcheck="false" enterkeyhint="send"><button type="submit" class="btn btn-gold">PASS IT</button><div class="hs-sug" id="hsSug"></div></form>`
          : me < 0 ? '<p class="muted hs-ans">You are watching. Join the next game from the lobby.</p>' : (g.pl[me] && g.pl[me].out ? '<p class="muted hs-ans">You are out. Watch the rest.</p>' : '<p class="muted hs-ans">Get a name ready. It could come to you next.</p>')}`;
    return `<div class="ch-top"><div><div class="ch-top-k">HOT SHOT${ST.code ? ' | ROOM ' + esc(ST.code) : ''} | ${R.alive(g).length} LEFT</div><div class="ch-top-t">${g.phase === 'over' ? 'GAME OVER' : 'PASS THE BALL'}</div></div></div>
      ${netLine()}${stage}
      ${g.phase === 'play' && used.length ? `<div class="hs-used"><small>ALREADY NAMED</small>${used.map(n => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
      <div class="hs-card">${plList(g)}</div>
      ${g.log.length ? `<ol class="hs-log">${g.log.slice(-8).reverse().map(l => `<li>${esc(l)}</li>`).join('')}</ol>` : ''}
      ${g.phase === 'play' ? '<div class="ch-go"><button type="button" class="btn btn-small" id="hsLeave">LEAVE</button></div>' : ''}`;
  }
  function suggest() {
    const inp = UI.$('#hsIn', APP), box = UI.$('#hsSug', APP); if (!inp || !box) return;
    const list = window.PLAYER_INDEX ? R.suggest(IDX(), inp.value, 4) : [];
    box.innerHTML = list.map(n => `<button type="button" class="ch-chip" data-sug="${esc(n)}">${esc(n)}</button>`).join('');
  }
  function bind() {
    const $ = id => UI.$(id, APP), on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
    on('#hsHost', () => { const n = ($('#hsName').value || '').trim(); if (!n) { UI.toast('Type your name first.', 'error'); return; } ls.set('hs-name', n.slice(0, 16)); loadIndex().catch(e => UI.toast(e.message, 'error')); hostNew('host'); });
    on('#hsSolo', () => { const n = ($('#hsName').value || '').trim(); if (n) ls.set('hs-name', n.slice(0, 16)); loadIndex().then(() => hostNew('solo')).catch(e => UI.toast(e.message, 'error')); });
    on('#hsJoin', () => join($('#hsCode').value));
    const ci = $('#hsCode'); if (ci) ci.addEventListener('keydown', e => { if (e.key === 'Enter') join(ci.value); });
    on('#hsResume', () => { const s = ls.get('hs-host'); if (!s) return; ST.g = s.g; ST.toks = s.toks || []; ST.tok = ST.toks[0]; ST.seat = 0; ST.h = {}; ST.name = s.g.pl[0].name; ST.popSeen = s.g.pops || 0; if (ST.g.phase === 'play') { ST.g.phase = 'lobby'; ST.g.v++; } ST.g.ep = (ST.g.ep || 0) + 1; loadIndex().catch(() => {}); connect('host', s.code); commit(); });
    on('#hsLeave', () => { leave(); draw(); });
    on('#hsCpu', () => { addCpu(); commit(); });
    on('#hsStart', () => loadIndex().then(startGame).catch(e => UI.toast(e.message, 'error')));
    on('#hsAgain', () => { const g = ST.g; g.phase = 'lobby'; g.pl.forEach(p => { p.out = false; }); g.v++; commit(); loadIndex().then(startGame).catch(e => UI.toast(e.message, 'error')); });
    on('#hsCopy', () => { const u = $('#hsCopy').dataset.link; try { navigator.clipboard.writeText(u); UI.toast('Link copied'); } catch (e) { UI.toast(u); } });
    APP.querySelectorAll('[data-kick]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.kick; if (ST.g && ST.g.phase === 'lobby' && i > 0) { const t = ST.toks[i]; drop(i); send({ t: 'seat', tok: t, seat: -1 }); } }));
    const f = $('#hsAns');
    if (f) {
      const inp = $('#hsIn');
      f.addEventListener('submit', e => { e.preventDefault(); const v = inp.value.trim(); if (!v) return; act({ a: 'answer', text: v }); });
      inp.addEventListener('input', suggest);
      $('#hsSug').addEventListener('click', e => { const b = e.target.closest('[data-sug]'); if (!b) return; inp.value = b.dataset.sug; act({ a: 'answer', text: b.dataset.sug }); });
    }
  }

  P.hotshot = function (app, arg) {
    APP = app;
    app.innerHTML = '<div id="hsRoot" class="hs"><div id="hsMain"></div></div>';
    loadIndex().then(() => { if (ST.role) draw(); }).catch(e => { ST.idxErr = e.message; });
    startTimer();
    const code = String(arg || '').toUpperCase();
    draw();
    if (/^H[A-Z0-9]{4}$/.test(code) && ST.code !== code) {   // a shared link: fill the code in, and join when the name is known
      const ci = UI.$('#hsCode', app); if (ci) ci.value = code;
      if (!ST.role && myName()) join(code);
    }
  };
  // old links (#/puffer, #/puffer/CODE) go to the same place
  P.puffer = function (app, arg) { location.replace('#/hotshot' + (arg ? '/' + arg : '')); };
  P.puffer.hidden = true;
  P.hotshot.navLabel = 'Hot Shot';
  P.hotshot.hidden = !UI.SHOW_HOTSHOT;   // js/ui-hub.js turns it on
  P.hotshot.navDesc = 'Name a player and pass the ball before the hidden clock runs out';
})();
