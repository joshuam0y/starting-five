// Budget Ball on your Starting Five account (budget-ball/index.html): the seasons and trophies you have on this device and the
// ones on your account come together before the game opens, and changes go up while you play. Guests keep theirs on the device.
(function () {
  'use strict';
  const PRE = 'nba_budget_ball_', LAST = PRE + 'last_key', META = 'a13-bb-acct', OLD = 'a13-bb-other';
  const KEYS = { 'bb-state': 'nba-budget-ball-state', 'bb-save_1': PRE + 'save_1', 'bb-save_2': PRE + 'save_2', 'bb-save_3': PRE + 'save_3', 'bb-save_4': PRE + 'save_4', 'bb-save_5': PRE + 'save_5', 'bb-trophies': PRE + 'achievements' };
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  const sum = s => { if (s == null) return ''; let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) | 0; return s.length + ':' + h; };
  const P = window.UI && UI.profile, frame = document.getElementById('game');
  let open = false, id = '', busy = null;
  const start = () => { if (!open) { open = true; frame.src = 'app/index.html' + location.search; } };
  const user = async () => { if (!P || !P.account()) return ''; const c = await P.client(); if (!c) return ''; const s = await c.auth.getSession(); return s.data && s.data.session ? s.data.session.user.id : ''; };
  const meta = () => { const m = parse(get(META)); return m && m.id === id ? m : { id, sums: {} }; };
  // further along wins when both sides moved on
  const far = s => { const x = parse(s) || {}; return (x.seasonNumber || 0) * 1000 + (x.phase === 'draft' ? 0 : (x.gameNum || 0)) + (x.phase === 'playoffs' ? 500 : 0); };
  // two different games in the same place: no player loses one, so this device's game moves to an empty save
  const same = (a, b) => { const x = parse(a) || {}, y = parse(b) || {}; return x.runId && y.runId ? x.runId === y.runId : x.teamName === y.teamName && JSON.stringify(x.roster) === JSON.stringify(y.roster); };
  const up = (k, s) => P.rpc('save_game', { p_game: k, p_data: { s } });

  async function join() {
    id = await user(); if (!id) return;
    const rows = await P.rpc('load_games', { p_game: 'bb-' }), cloud = {}; let newest = null;
    (rows || []).forEach(r => { if (KEYS[r.game] && r.data && typeof r.data.s === 'string') { cloud[r.game] = r.data.s; if (r.game !== 'bb-trophies' && (!newest || r.updated_at > newest.updated_at)) newest = r; } });
    if (open) return;   // too slow: the game is already running, so leave this device alone until next time
    const before = parse(get(META));
    if (before && before.id !== id) {   // someone else's seasons: set them aside, they are on that account too
      const kept = {}; Object.values(KEYS).forEach(k => { if (get(k) != null) kept[k] = get(k); });
      Object.values(KEYS).concat(LAST).forEach(k => put(k, null)); put(OLD, JSON.stringify({ id: before.id, kept }));
    }
    const m = meta(), send = [];
    const saves = Object.keys(KEYS).filter(k => /save_/.test(k));
    saves.forEach(k => { const L = get(KEYS[k]), C = cloud[k], was = m.sums[k]; if (L == null || C == null || L === C || sum(L) === was || sum(C) === was || same(L, C)) return;
      const to = saves.find(x => get(KEYS[x]) == null && cloud[x] == null); if (!to || !put(KEYS[to], L)) return; put(KEYS[k], C); delete m.sums[to]; if (get(LAST) === KEYS[k]) put(LAST, KEYS[to]); });
    Object.keys(KEYS).forEach(k => {
      const L = get(KEYS[k]), C = cloud[k], was = m.sums[k]; let v = L;
      if (k === 'bb-trophies') { const a = parse(L) || [], b = parse(C) || []; const all = [...new Set([].concat(b, a))]; v = all.length ? JSON.stringify(all) : null; if (all.length === b.length) v = C == null ? null : C; }
      else if (C == null) v = L != null && was && was === sum(L) ? null : L;   // deleted on another device
      else if (L == null) v = was && was === sum(C) ? null : C;   // deleted here
      else if (L !== C) v = sum(L) === was ? C : sum(C) === was ? L : far(L) > far(C) ? L : C;
      if (v !== L && !put(KEYS[k], v)) return;
      if (v !== (C == null ? null : C)) send.push(v == null ? P.rpc('delete_game', { p_game: k }) : up(k, v)); m.sums[k] = sum(v);
    });
    if (newest && !get(get(LAST) || 'nba-budget-ball-state')) put(LAST, KEYS[newest.game]);
    start();
    await Promise.all(send); put(META, JSON.stringify(m));
  }
  // what changed since the last time goes up
  function push() {
    if (!id || busy) return busy || Promise.resolve();
    const m = meta(), ch = Object.keys(KEYS).filter(k => sum(get(KEYS[k])) !== (m.sums[k] || ''));
    if (!ch.length) return Promise.resolve();
    return busy = (async () => {
      if (await user() !== id) { id = ''; return; }
      for (const k of ch) { const v = get(KEYS[k]); if (v == null) await P.rpc('delete_game', { p_game: k }); else if (!(await up(k, v))) continue; m.sums[k] = sum(v); }
      put(META, JSON.stringify(m));
    })().catch(() => { /* offline: next time */ }).then(() => { busy = null; });
  }
  const label = () => { const n = P && P.account(), a = document.getElementById('bbWho'), s = document.getElementById('bbIn'); if (a) a.textContent = 'Budget Ball' + (n ? ' | Saved to ' + n : ''); if (s) s.hidden = !!n; };
  label(); window.addEventListener('a13-profile', label);
  setTimeout(start, 5000);
  join().catch(() => { /* offline: play what is on this device */ }).then(() => { start(); setInterval(push, 15000); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  document.querySelectorAll('header a').forEach(a => a.addEventListener('click', e => { if (!id || e.metaKey || e.ctrlKey) return; e.preventDefault(); Promise.race([push(), new Promise(r => setTimeout(r, 1500))]).then(() => { location.href = a.href; }); }));
})();
