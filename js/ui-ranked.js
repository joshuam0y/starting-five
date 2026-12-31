// Ranked play and the profile (#/ranked, #/me): era leaderboards for the Head to Head ladder and the daily auction, open games to join,
// and your own record, rivalries and best lineup. Results are reported by both players after a series (UI.ranked.report) and counted by
// the database only when the two reports agree (supabase/community.sql). Everything here needs an account; without the tables in
// Supabase the pages say so instead of breaking.
(function () {
  'use strict';
  const P = UI.pages = UI.pages || {}, esc = UI.esc, C = window.CHALLENGE;
  if (!C) return;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  const DECADES = [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
  // ranked era buckets: every match spins one, both players get the same ten-from-forty draw from it. One matchmaking rating ('ALL') plus a rating for each bucket ('B:key').
  const BUCKETS = [
    { key: 'classic', label: 'CLASSIC', sub: '1947-79', from: 1947, to: 1979, color: '#c98a2b' },
    { key: 'golden', label: '80S AND 90S', sub: '1980-99', from: 1980, to: 1999, color: '#d1503f' },
    { key: 'noughts', label: '2000S', sub: '2000-09', from: 2000, to: 2009, color: '#3d78d6' },
    { key: 'tens', label: '2010S', sub: '2010-19', from: 2010, to: 2019, color: '#9b4fd6' },
    { key: 'now', label: '2020S', sub: '2020-27', from: 2020, to: 2027, color: '#3f9d57' },
    { key: 'all', label: 'ALL-TIME', sub: 'EVERY ERA', from: 1947, to: 2027, color: '#d4af37' }
  ];
  const bucketByKey = k => BUCKETS.find(b => b.key === k) || null;
  const bucketFor = seed => BUCKETS[Math.abs(Math.imul((seed | 0) ^ 0x2545F491, 2654435761)) % BUCKETS.length];   // the same answer on both phones
  // an era you are 100+ points better at than your overall rating (after 5 games there) gets a badge
  const specialist = rows => {
    const all = (rows || []).find(r => r.era === 'ALL'); if (!all) return '';
    const chips = (rows || []).filter(r => /^B:/.test(r.era) && ((r.games != null ? r.games : (r.wins || 0) + (r.losses || 0)) >= 5) && r.rating - all.rating >= 100).sort((x, y) => y.rating - x.rating)
      .map(r => `<span class="rk-spec-i">${esc(eraName(r.era))} SPECIALIST</span>`);
    return chips.length ? `<div class="rk-spec">${chips.join('')}</div>` : '';
  };
  // "favorite era" is one of the six era buckets, never Overall: old results (all-time, or a decade) are mapped onto the nearest bucket
  const favKey = e => {
    if (!e) return e;
    if (/^B:/.test(e)) return e;
    if (e === 'ALL') return 'B:all';
    const m = /^(\d{4})s$/.exec(e); if (!m) return e;
    const y = +m[1]; return y < 1980 ? 'B:classic' : y < 2000 ? 'B:golden' : y < 2010 ? 'B:noughts' : y < 2020 ? 'B:tens' : 'B:now';
  };
  const ladderOf = e => (/^B:/.test(e) ? 'ALL' : e);   // the rating a result moves for matchmaking: always the overall one
  const ERAS = ['ALL'].concat(BUCKETS.map(b => 'B:' + b.key));
  const eraName = e => (e === 'ALL' ? 'OVERALL' : /^B:/.test(e) ? (bucketByKey(e.slice(2)) || { label: e }).label : e);
  const decKey = y => ((y - 1) - (y - 1) % 10) + 's';
  // the era a game belongs to: its decade when every season in it is from one decade, else all-time
  function eraOf(cfg) {
    if (cfg.bucket && bucketByKey(cfg.bucket)) return 'B:' + cfg.bucket;
    const ys = cfg.year ? [cfg.year] : (cfg.seasons && cfg.seasons.length ? cfg.seasons : null);
    if (!ys) return 'ALL';
    const ks = [...new Set(ys.map(decKey))];
    return ks.length === 1 ? ks[0] : 'ALL';
  }
  // the score of a lineup: its average rating plus what the fit adds (the same bump the series gives them)
  function lineupScore(five) {
    five = five.filter(Boolean).slice(0, 5);
    if (five.length < 5) return null;
    const f = C.lineupFit(five), avg = five.reduce((s, p) => s + (p.baseOvr != null ? p.baseOvr : (p.ovr || 0)), 0) / five.length;
    return Math.round((avg + (f.team || 0) * 0.6) * 10) / 10;
  }
  // the daily turns over at midnight Pacific for everyone
  const PT = { timeZone: 'America/Los_Angeles' };
  const today = () => new Date().toLocaleDateString('en-CA', PT);
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) || 1; };
  const REGIONS = [['', 'NOT SET'], ['US', 'United States']].concat(
    [['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'Washington DC'], ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming']].map(([c, n]) => ['US-' + c, '   ' + n]),
    [['CA', 'Canada'], ['MX', 'Mexico'], ['GB', 'United Kingdom'], ['IE', 'Ireland'], ['FR', 'France'], ['DE', 'Germany'], ['ES', 'Spain'], ['IT', 'Italy'], ['PT', 'Portugal'], ['NL', 'Netherlands'], ['BE', 'Belgium'], ['CH', 'Switzerland'], ['SE', 'Sweden'], ['NO', 'Norway'], ['DK', 'Denmark'], ['FI', 'Finland'], ['PL', 'Poland'], ['GR', 'Greece'], ['TR', 'Turkey'], ['RS', 'Serbia'], ['HR', 'Croatia'], ['SI', 'Slovenia'], ['LT', 'Lithuania'], ['NG', 'Nigeria'], ['GH', 'Ghana'], ['ZA', 'South Africa'], ['EG', 'Egypt'], ['IL', 'Israel'], ['AE', 'United Arab Emirates'], ['IN', 'India'], ['PH', 'Philippines'], ['CN', 'China'], ['JP', 'Japan'], ['KR', 'South Korea'], ['AU', 'Australia'], ['NZ', 'New Zealand'], ['BR', 'Brazil'], ['AR', 'Argentina'], ['DO', 'Dominican Republic'], ['PR', 'Puerto Rico'], ['JM', 'Jamaica'], ['OTHER', 'Somewhere else']]);
  const seasonTag = se => (se ? "'" + String(se - 1).slice(2) + "-'" + String(se).slice(2) : '');

  // ---------- rank tiers: Bronze to Legend, three divisions each up to Diamond (III is the lowest, I the highest). Everyone starts at 1200. ----------
  // 100 points a division: a win against an even player is about +16, so each division is a real climb (Silver to Gold about 19 net wins, Legend about 100)
  const TIER_DEF = [['BRONZE', '#cd7f32', [0, 1000, 1100]], ['SILVER', '#c4ccd6', [1200, 1300, 1400]], ['GOLD', '#f2c230', [1500, 1600, 1700]], ['PLATINUM', '#4fd6c7', [1800, 1900, 2000]], ['DIAMOND', '#5eb8ff', [2100, 2200, 2300]]];
  const TIER_TOP = [['MASTER', '#c47bff', 2400], ['GRANDMASTER', '#ff5d5d', 2600], ['LEGEND', '#ffb347', 2800]];
  const ROMAN = ['III', 'II', 'I'];
  const TIERS = [];
  TIER_DEF.forEach(t => t[2].forEach((f, i) => TIERS.push({ name: t[0] + ' ' + ROMAN[i], base: t[0], color: t[1], floor: f })));
  TIER_TOP.forEach(t => TIERS.push({ name: t[0], base: t[0], color: t[1], floor: t[2] }));
  function tierOf(r) {
    r = +r || 0;
    let k = 0; for (let i = 0; i < TIERS.length; i++) if (r >= TIERS[i].floor) k = i;
    const cur = TIERS[k], nxt = TIERS[k + 1] || null;
    return Object.assign({}, cur, { idx: k, next: nxt, pct: nxt ? Math.round(100 * (r - cur.floor) / (nxt.floor - cur.floor)) : 100 });
  }

  // ---------- rank icons: a shield for Bronze to Gold, a gem for Platinum and Diamond, a star for Master, a ringed star for Grandmaster and a crown for Legend; pips show the division ----------
  let ICN = 0;
  const mix = (hex, to, k) => { const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = n(hex), b = n(to); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  function iconSvg(t, size) {
    const id = 'ti' + (++ICN), c = t.color, hi = mix(c, '#ffffff', 0.45), lo = mix(c, '#000000', 0.45);
    const shape = t.base === 'BRONZE' || t.base === 'SILVER' || t.base === 'GOLD' ? '<path d="M32 4 L56 12 V32 C56 46 46 56 32 61 C18 56 8 46 8 32 V12 Z"/><path d="M32 12 L49 18 V32 C49 42 42 49 32 53 C22 49 15 42 15 32 V18 Z" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="2"/>'
      : t.base === 'PLATINUM' || t.base === 'DIAMOND' ? '<path d="M32 4 L58 24 L32 60 L6 24 Z"/><path d="M6 24 H58 M32 4 L22 24 L32 60 L42 24 Z" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="2"/>'
      : t.base === 'MASTER' ? '<path d="M32 3 L40 24 L62 25 L45 39 L51 61 L32 49 L13 61 L19 39 L2 25 L24 24 Z"/>'
      : t.base === 'GRANDMASTER' ? '<circle cx="32" cy="32" r="29" fill="none" stroke="url(#' + id + ')" stroke-width="4"/><path d="M32 9 L38 26 L56 27 L42 38 L47 55 L32 45 L17 55 L22 38 L8 27 L26 26 Z"/>'
      : '<path d="M5 50 L9 18 L23 33 L32 10 L41 33 L55 18 L59 50 Z"/><rect x="5" y="52" width="54" height="6"/>';
    const div = t.name.endsWith(' III') ? 1 : t.name.endsWith(' II') ? 2 : t.name.endsWith(' I') ? 3 : 0;
    const pips = div ? Array.from({ length: div }, (_, i) => '<circle cx="' + (32 + (i - (div - 1) / 2) * 9) + '" cy="36" r="3.2" fill="#fff" stroke="#000" stroke-opacity=".35"/>').join('') : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' + size + '" height="' + size + '" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + hi + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + lo + '"/></linearGradient></defs><g fill="url(#' + id + ')" stroke="' + lo + '" stroke-width="1.5" stroke-linejoin="round">' + shape + '</g>' + pips + '</svg>';
  }
  const tierIcon = (r, size) => '<span class="tier-ic">' + iconSvg(tierOf(r), size || 20) + '</span>';
  const tierBadge = r => { const t = tierOf(r); return `<span class="tier" style="--tc:${t.color}">${iconSvg(t, 16)}${esc(t.name)}</span>`; };

  // Head to Head tab summary: current rank, highest rank and the record; an era table only when an era differs from Overall
  function h2hSummary(rows, allRow, cur, peak) {
    const ct = tierOf(cur), pt = tierOf(peak), w = allRow ? allRow.wins : rows.reduce((t, r) => t + (r.wins || 0), 0), l = allRow ? allRow.losses : rows.reduce((t, r) => t + (r.losses || 0), 0), g = w + l;
    const tile = (k, r, t) => `<div class="rk-card pf-rank" style="--tc:${t.color}"><small>${k}</small>${iconSvg(t, 40)}<b>${esc(t.name)}</b><span>${r}</span></div>`;
    const others = rows.filter(r => r.era !== 'ALL' && (r.rating !== (allRow ? allRow.rating : cur) || (r.wins || 0) + (r.losses || 0) > 0 && (r.wins !== (allRow ? allRow.wins : -1))));
    const eraTable = others.length ? `<details class="rk-det pf-eras"><summary>BY ERA</summary>${specialist(rows)}${table(['ERA', 'RATING', 'W-L'], others.slice().sort((x, y) => y.rating - x.rating).map(r => [esc(eraName(r.era)), '<b>' + r.rating + '</b> ' + tierBadge(r.rating), wl(r.wins, r.losses)]), true)}</details>` : '';
    return `<div class="ch-step"><div class="rk-cards pf-h2h">${tile('CURRENT RANK', cur, ct)}${tile('HIGHEST RANK', peak, pt)}<div class="rk-card"><small>RECORD</small><b>${wl(w, l)}</b><span>${g ? Math.round(100 * w / g) + '% WINS' : 'NO GAMES'}</span></div></div>${eraTable}</div>`;
  }
  // a profile picture is a team logo the player picked, or the first letter of the name
  // a profile picture is a rank icon (your current rank by default, or any rank you have reached) or a team logo
  // profile pictures: the thirty current teams, always the same ones (not whatever league is loaded)
  const AVT = [['ATL', 'Atlanta', 'Hawks', '#e03a3e', '#c1d32f'], ['BOS', 'Boston', 'Celtics', '#007a33', '#ba9653'], ['BKN', 'Brooklyn', 'Nets', '#1d1d1d', '#9a9a9a'], ['CHA', 'Charlotte', 'Hornets', '#1d1160', '#00788c'], ['CHI', 'Chicago', 'Bulls', '#ce1141', '#000000'], ['CLE', 'Cleveland', 'Cavaliers', '#860038', '#fdbb30'], ['DAL', 'Dallas', 'Mavericks', '#00538c', '#b8c4ca'], ['DEN', 'Denver', 'Nuggets', '#0e2240', '#fec524'], ['DET', 'Detroit', 'Pistons', '#c8102e', '#1d42ba'], ['GSW', 'Golden State', 'Warriors', '#1d428a', '#ffc72c'], ['HOU', 'Houston', 'Rockets', '#ce1141', '#c4ced4'], ['IND', 'Indiana', 'Pacers', '#002d62', '#fdbb30'], ['LAC', 'Los Angeles', 'Clippers', '#c8102e', '#1d428a'], ['LAL', 'Los Angeles', 'Lakers', '#552583', '#fdb927'], ['MEM', 'Memphis', 'Grizzlies', '#5d76a9', '#12173f'], ['MIA', 'Miami', 'Heat', '#98002e', '#f9a01b'], ['MIL', 'Milwaukee', 'Bucks', '#00471b', '#eee1c6'], ['MIN', 'Minnesota', 'Timberwolves', '#0c2340', '#236192'], ['NOH', 'New Orleans', 'Pelicans', '#0c2340', '#c8102e'], ['NYK', 'New York', 'Knicks', '#006bb6', '#f58426'], ['OKC', 'Oklahoma City', 'Thunder', '#007ac1', '#ef3b24'], ['ORL', 'Orlando', 'Magic', '#0077c0', '#c4ced4'], ['PHI', 'Philadelphia', '76ers', '#006bb6', '#ed174c'], ['PHX', 'Phoenix', 'Suns', '#1d1160', '#e56020'], ['POR', 'Portland', 'Trail Blazers', '#e03a3e', '#000000'], ['SAC', 'Sacramento', 'Kings', '#5a2d81', '#63727a'], ['SAS', 'San Antonio', 'Spurs', '#c4ced4', '#000000'], ['TOR', 'Toronto', 'Raptors', '#ce1141', '#000000'], ['UTA', 'Utah', 'Jazz', '#002b5c', '#f9a01b'], ['WAS', 'Washington', 'Wizards', '#002b5c', '#e31837']].map(r => ({ abbr: r[0], city: r[1], name: r[2], colors: [r[3], r[4]] }));
  const avatarHtml = (val, name, size, rating) => {
    const at = val && val.indexOf('rank:') !== 0 ? AVT.find(x => x.abbr === val) : null;
    if (at) return `<span class="pf-av logo" style="--sz:${size}px">${UI.logoFor(at, size)}</span>`;
    if (val && val.indexOf('rank:') !== 0) return `<span class="pf-av logo" style="--sz:${size}px">${UI.logo(val, size)}</span>`;
    const k = val ? val.slice(5) : 'auto', t = k === 'auto' ? tierOf(rating || 1200) : (TIERS.find(x => x.name === k) || tierOf(1200));
    return `<span class="pf-av rank" style="width:${size}px;height:${size}px" title="${esc(t.name)}">${iconSvg(t, Math.round(size * 0.82))}</span>`;
  };

  // ---------- seasons: no end date yet (the game has not launched), so the ladder just keeps going. When a season ends, supabase/community.sql has reset_season() to pull ratings back toward 1200. ----------
  const SEASON = { n: 1, name: 'SEASON 1', ends: null };
  const seasonLine = () => SEASON.ends ? SEASON.name + ' ENDS ' + SEASON.ends : SEASON.name;

  // ---------- sharing: the text and a link. The Auction Daily's picture, send button and past days live in js/share-sheet.js ----------
  const SH = UI.shareSheet;
  // your place on today's board, kept when the page learns it, so the share text can say "#4 of 120" (copying must not wait on the network: phones only allow it right on the tap)
  const RANK = {};
  const keepRank = (day, t) => { if (t && t.rank && t.played) RANK[day] = { rank: t.rank, played: t.played }; };
  const dailyShareText = (day, title, ovrs, pct) => {
    const r = RANK[day];
    return 'Starting Five Auction Daily #' + dayNo(day) + ' ' + (window.HOLIDAY && window.HOLIDAY.now() ? window.HOLIDAY.now().icon : '\u{1F3C0}') + '\n' + (title ? title + '\n' : '')   // the theme on its own line, so the first line always fits a phone
      + (ovrs && ovrs.length ? ovrs.map(sqEmoji).join('') + '\n' : '')
      + pct.toFixed(1) + '% of a perfect five' + (r && r.played >= 25 ? ' | #' + r.rank + ' of ' + r.played : '');   // a rank only once it means something
  };
  // "beat my score": shares now link to plain playstartingfive.com/daily, but older shared links to
  // #/daily/beat/<daily #>/<name>/<percent> still open the challenge for that day (shown over the Play button).
  const BEATKEY = 'a13-dy-beat';
  const beatNow = day => { const c = ls.get(BEATKEY, null); return c && c.n === dayNo(day) && c.name && c.pct != null ? c : null; };
  const beatLine = (day, pct) => {
    const c = beatNow(day); if (!c || pct == null) return '';
    const mine = Math.round(pct * 10) / 10, theirs = Number(c.pct);
    return mine > theirs ? 'YOU BEAT ' + c.name.toUpperCase() + "'S " + theirs.toFixed(1) + '%' : mine < theirs ? c.name.toUpperCase() + ' WINS WITH ' + theirs.toFixed(1) + '%' : 'A TIE WITH ' + c.name.toUpperCase();
  };
  // menu: on a phone open its share menu (this must run straight from the tap); without one, or on a computer, copy. Answers 'sent', true (copied), null (you closed the menu) or false
  async function shareCard(o, text, hash, menu) {
    const phone = window.matchMedia && matchMedia('(pointer: coarse)').matches;   // phones: a bare link (iMessage links it); computers: https:// so Discord and Slack do
    const all = text + '\n' + (phone ? '' : location.protocol + '//') + (/^#\/[a-z]/.test(hash || '') ? location.host + '/' + hash.slice(2) : (location.host + location.pathname + (hash || '')).replace(/index\.html$/, ''));   // a plain path (/daily): some apps break the # in a link
    if (menu && phone && navigator.share) {
      try { await navigator.share({ text: all }); return 'sent'; }
      catch (e) { if (e && e.name === 'AbortError') return null; }   // no menu after all: copy it
    }
    try { await navigator.clipboard.writeText(all); UI.toast('Copied. Paste it anywhere.'); }
    catch (e) {
      const t = document.createElement('textarea'); t.value = all; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* no copy */ } t.remove();
      UI.toast(ok ? 'Copied. Paste it anywhere.' : all);
      return ok;
    }
    return true;
  }

  UI.shareCard = shareCard;   // Mantle shares the same way
  const shareDaily = (day, text) => shareCard({}, text, '#/daily', true).then(r => { if (r) SH.shared(day); return r; });

  // ---------- the daily streak: counted from the daily auctions you finished on this device (so earlier plays count too) ----------
  const dayBefore = d => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
  // a daily save belongs to the account that played it (guests share one), so a second account on the same device plays its own
  const acctSfx = () => (UI.profile.signedIn() && UI.profile.account() ? '-' + String(UI.profile.account()).toLowerCase() : '');
  const DSUF = 'T5';   // bump it to clear every saved daily on every device at once
  const dKey = day => 'a13-rk-d-' + day + '-' + DSUF + acctSfx();
  function dailyDays() {
    const days = new Set();
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), m = new RegExp('^a13-rk-d-(\\d{4}-\\d\\d-\\d\\d)-' + DSUF + '(-.+)?$').exec(k || ''); if (m && (m[2] || '') === acctSfx()) { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v && (v.fin || v.sent)) days.add(m[1]); } } } catch (e) { /* private mode */ }
    return days;
  }
  const streakBump = () => {};   // nothing to store: the finished auctions are the record
  function streakNow() {
    const days = dailyDays(), d = today(), done = days.has(d);
    let n = 0, x = done ? d : dayBefore(d);
    while (days.has(x)) { n++; x = dayBefore(x); }
    let best = 0, run = 0, prev = '';
    [...days].sort().forEach(k => { run = prev && dayBefore(k) === prev ? run + 1 : 1; best = Math.max(best, run); prev = k; });
    return { n, done, best: Math.max(best, n) };
  }
  // the daily record on a profile: how many played, the average and best percentage of a perfect five, and the streaks
  // under the share button: your five squares, each over his rating, and what the colors mean
  const sqKey = ovrs => (ovrs && ovrs.length ? `<div class="dy-sq"><div class="dy-sq-k">YOUR SHARE SQUARES</div><div class="dy-sq-row">${ovrs.map(o => `<span><i>${sqEmoji(o)}</i><b>${o}</b></span>`).join('')}</div><small>One square per player: \u{1F7EA} 90+ | \u{1F7E6} 80s | \u{1F7E9} 70s | \u{1F7E8} 60s | \u{1F7E5} under 60</small></div>` : '');
  const sqEmoji = o => o >= 90 ? '\u{1F7EA}' : o >= 80 ? '\u{1F7E6}' : o >= 70 ? '\u{1F7E9}' : o >= 60 ? '\u{1F7E8}' : '\u{1F7E5}';   // the share squares, by player rating
  const ovrOf = p => (p.baseOvr != null ? p.baseOvr : (p.ovr || 0));
  const f1 = v => Number(v).toFixed(1);   // percentages and scores always show one decimal
  const MILES = [3, 7, 30, 100];   // streak milestones
  const sqB = pc => pc == null ? 'bp' : pc >= 95 ? 'b5' : pc >= 85 ? 'b4' : pc >= 70 ? 'b3' : pc >= 50 ? 'b2' : 'b1';
  const dailyBlock = dd => !dd || !dd.played ? '' : `<div class="ch-step"><div class="ch-step-k">AUCTION DAILY</div>
      <div class="rk-cards"><div class="rk-card"><small>PLAYED</small><b>${dd.played}</b></div><div class="rk-card"><small>AVERAGE</small><b>${dd.avg_pct != null ? f1(dd.avg_pct) + '%' : '-'}</b></div><div class="rk-card"><small>BEST</small><b>${dd.best_pct != null ? f1(dd.best_pct) + '%' : '-'}</b></div></div>
      <div class="rk-cards two"><div class="rk-card"><small>STREAK</small><b>${dd.streak || 0}</b></div><div class="rk-card"><small>BEST STREAK</small><b>${dd.best_streak || 0}</b></div></div>
      <div class="dh-miles">${MILES.map(m => `<span class="dh-m${(dd.best_streak || 0) >= m ? ' on' : ''}">${m} DAY</span>`).join('')}</div><div class="dh" data-dh></div></div>`;
  // the last 30 days as squares, colored by the percentage of a perfect five
  async function fillHist(app, name) {
    const tab = app.querySelector('.pf-tab[data-p="daily"]');
    if (tab && name && UI.mantle) { const el = document.createElement('div'); tab.appendChild(el); UI.mantle.profile(el, name); }
    const box = app.querySelector('[data-dh]'); if (!box || !name) return;
    let rows = []; try { rows = (await UI.profile.rpc('daily_history', { p_name: name })) || []; } catch (e) { return; }
    const by = {}; let top = -1; rows.forEach(r => { by[String(r.day).slice(0, 10)] = r; if (r.pct != null && Number(r.pct) > top) top = Number(r.pct); });
    const days = []; for (let d = today(), i = 0; i < 30 && d >= DAILY_START; i++, d = dayBefore(d)) days.unshift(d);
    box.innerHTML = '<div class="ch-step-k">LAST 30 DAYS</div><div class="dh-grid">' + days.map(k => { const r = by[k], pc = r && r.pct != null ? Number(r.pct) : null;
      return `<i class="dh-s ${r ? sqB(pc) : ''}${pc != null && pc === top ? ' best' : ''}" title="${k}${r ? ': ' + (pc != null ? pc.toFixed(1) + '%' : Number(r.score).toFixed(1)) : ''}">${pc != null ? Math.round(pc) : ''}</i>`; }).join('') + '</div><div class="dh-key"><span>LOWER</span><i class="dh-s b1"></i><i class="dh-s b2"></i><i class="dh-s b3"></i><i class="dh-s b4"></i><i class="dh-s b5"></i><span>HIGHER</span><em>Each square is a day, with its percent of a perfect five. The outlined one is your best.</em></div>';
  }
  const regionName = r => { const x = REGIONS.find(y => y[0] === r); return x ? x[1].trim() : (r || ''); };
  const NOT_SET_UP = 'The ranked boards are not switched on yet. The site owner needs to run supabase/community.sql once in the Supabase SQL editor.';
  const failMsg = e => { const m = String((e && e.message) || e); return /does not exist|schema cache|Could not find|relation .* does not exist|PGRST20/i.test(m) ? NOT_SET_UP : m; };

  // ---------- reporting a finished series (called by Head to Head) ----------
  const REPORTED = {};
  async function report(info) {
    if (!UI.profile.signedIn() || REPORTED[info.key]) return;
    REPORTED[info.key] = 1;
    try {
      await UI.profile.rpc('report_series', { p_key: info.key, p_opp: info.opp, p_my_wins: info.myWins, p_opp_wins: info.oppWins, p_era: info.era, p_style: info.style, p_ranked: !!info.ranked, p_best_of: info.bestOf, p_lineup: info.lineup || null, p_score: info.score == null ? null : info.score });
    } catch (e) { REPORTED[info.key] = 0; console.warn('[ranked] could not report the series:', failMsg(e)); }
  }

  // a ranked series that both phones started: if one player then leaves without reporting, the other player's result still counts after a while
  const STARTED = {};
  async function started(info) {
    if (!UI.profile.signedIn() || STARTED[info.key]) return;
    STARTED[info.key] = 1;
    rememberBefore(info); faced(info.opp);
    try { await UI.profile.rpc('start_series', { p_key: info.key, p_opp: info.opp, p_era: info.era, p_style: info.style, p_ranked: !!info.ranked, p_best_of: info.bestOf }); }
    catch (e) { STARTED[info.key] = 0; console.warn('[ranked] could not log the start:', failMsg(e)); }
  }


  // ---------- the rating change screen (#/ranked/result) ----------
  const LASTKEY = 'a13-rk-last';
  const lastGet = () => { try { return JSON.parse(sessionStorage.getItem(LASTKEY) || 'null'); } catch (e) { return null; } };
  const lastSet = o => { try { sessionStorage.setItem(LASTKEY, JSON.stringify(o)); } catch (e) { /* private mode */ } };
  async function ratingNow(era) {
    const c = await UI.profile.client(), id = UI.profile.userId();
    if (!c || !id) return null;
    const r = await c.from('ratings').select('rating,games,wins,losses').eq('user_id', id).eq('era', era).maybeSingle();
    if (r.error) throw r.error;
    const row = r.data || { rating: 1200, games: 0, wins: 0, losses: 0 };
    const above = await c.from('ratings').select('user_id', { count: 'exact', head: true }).eq('era', era).gt('games', 0).gt('rating', row.rating);
    const all = await c.from('ratings').select('user_id', { count: 'exact', head: true }).eq('era', era).gt('games', 0);
    return Object.assign({}, row, { rank: (above.count || 0) + 1, of: Math.max(all.count || 0, row.games ? 1 : 0) });
  }
  async function rememberBefore(info) {
    const cur = lastGet();
    if (cur && cur.key === info.key) return;
    let before = { rating: 1200, games: 0, rank: 0, of: 0 };
    try { before = (await ratingNow(ladderOf(info.era))) || before; } catch (e) { /* the result screen copes without it */ }
    const again = lastGet();
    if (again && again.key === info.key) return;
    lastSet({ key: info.key, era: info.era, opp: info.opp, bestOf: info.bestOf, before: { rating: before.rating, games: before.games, rank: before.rank, of: before.of }, at: Date.now() });
  }
  // the other player stayed gone: the series is recorded as a forfeit win for this phone
  async function forfeit(info) {
    if (!UI.profile.signedIn()) return false;
    try {
      const ok = await UI.profile.rpc('forfeit_series', { p_key: info.key });
      if (ok) { const cur = lastGet() || { key: info.key, era: info.era, opp: info.opp, bestOf: info.bestOf, before: { rating: 1200, games: 0 }, at: Date.now() }; cur.forfeit = 'win'; lastSet(cur); }
      return !!ok;
    } catch (e) { console.warn('[ranked] could not record the forfeit:', failMsg(e)); return false; }
  }
  function resultPage(app) {
    stopRefresh();
    const last = lastGet();
    if (!last) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">RANKED</div><h1 class="ch-hero-t">NO RANKED RESULT YET</h1></section><div class="ch-go"><a class="btn btn-gold" href="#/ranked">RANKED</a></div>`; return; }
    const back = UI.vsQuick && /^#\/challenge\/vs/.test(UI.vsQuick.target()) && UI.vsQuick.status().role ? `<a class="btn" href="${UI.vsQuick.target()}">BACK TO THE SERIES</a>` : '';
    const acts = `<div class="ch-go">${back}<a class="btn btn-gold" href="#/ranked">RANKED</a><a class="btn" href="#/me">MY PROFILE</a></div>`;
    const wait = () => `<section class="ch-hero"><div class="ch-hero-k">RANKED | ${esc(eraName(last.era))} | VS ${esc(last.opp || '')}</div><h1 class="ch-hero-t">${last.forfeit === 'win' ? 'WIN BY FORFEIT.' : last.forfeit === 'loss' ? 'YOU FORFEITED.' : 'COUNTING THE RESULT.'}</h1>
      <p class="ch-hero-p">${last.forfeit === 'win' ? 'They did not return in time. Recording it...' : 'Waiting for both scores...'}</p></section>
      <div class="ch-load"><div class="ch-spin-ring"></div></div>${acts}`;
    app.innerHTML = wait();
    let tries = 0, stopped = false;
    const stop = () => { stopped = true; };
    window.addEventListener('hashchange', stop, { once: true });
    const tick = async () => {
      if (stopped || !/^#\/ranked\/result/.test(location.hash)) return;
      tries++;
      let now = null;
      try { now = await ratingNow(ladderOf(last.era)); } catch (e) { /* retry */ }
      if (stopped) return;
      if (now && now.games > (last.before ? last.before.games : 0)) return show(now);
      if (tries > 60) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">RANKED | ${esc(eraName(last.era))}</div><h1 class="ch-hero-t">STILL WAITING</h1><p class="ch-hero-p">${esc(last.opp || 'The other player')} has not reported the score yet. It counts as soon as they do, or about fifteen minutes after the series if they never do. Check your profile later.</p></section>${acts}`; return; }
      setTimeout(tick, 2500);
    };
    const show = now => {
      const b = last.before || { rating: 1200 }, d = now.rating - b.rating, won = d > 0 || (d === 0 && now.wins > (b.wins || 0));
      const tb = tierOf(b.rating), ta = tierOf(now.rating);
      const rk = now.of ? `#${now.rank} of ${now.of} overall` : '';
      app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">RANKED | ${esc(eraName(last.era))} | VS ${esc(last.opp || '')}</div><h1 class="ch-hero-t">${last.forfeit === 'win' ? 'WIN BY FORFEIT.' : last.forfeit === 'loss' ? 'YOU FORFEITED.' : won ? 'YOU WON.' : 'YOU LOST.'}</h1></section>
        <section class="rk-elo ${won ? 'up' : 'down'}"><small>RATING</small>
          <div class="rk-elo-n"><span class="rk-elo-from">${b.rating}</span><span class="rk-elo-arrow">${won ? '&#9650;' : '&#9660;'}</span><b id="rkEloNow">${b.rating}</b></div>
          <div class="rk-elo-d">${d > 0 ? '+' : ''}${d}</div>
          <div class="rk-tier">${tierIcon(now.rating, 96)}${tierBadge(now.rating)}${ta.next ? `<div class="rk-bar"><i style="--w:${ta.pct}%"></i></div><small class="muted">${ta.next.floor - now.rating} POINTS TO ${esc(ta.next.name)}</small>` : '<small class="muted">THE TOP RANK</small>'}</div>
          ${ta.idx !== tb.idx ? `<div class="rk-promo ${ta.idx > tb.idx ? 'up' : 'down'}">${ta.idx > tb.idx ? 'RANK UNLOCKED: ' : 'DROPPED TO '}${esc(ta.name)}</div>` : ''}
          <button type="button" class="btn btn-small${ta.idx > tb.idx ? ' btn-gold' : ''}" id="rkShare">${ta.idx > tb.idx ? 'SHARE YOUR NEW RANK' : 'SHARE THIS RESULT'}</button>
          <div class="rk-elo-meta"><span>${now.wins}-${now.losses} ranked</span>${rk ? `<span>${rk}</span>` : ''}${b.rank && now.rank !== b.rank ? `<span>${now.rank < b.rank ? 'UP' : 'DOWN'} ${Math.abs(b.rank - now.rank)} PLACE${Math.abs(b.rank - now.rank) > 1 ? 'S' : ''}</span>` : ''}</div></section>${acts}`;
      if (ta.idx > tb.idx && window.SFX) setTimeout(() => window.SFX.play('crowd'), 500);
      const shareBtn = UI.$('#rkShare', app);
      if (shareBtn) shareBtn.addEventListener('click', async () => {
        const up = ta.idx > tb.idx, me0 = UI.profile.account() || '';
        const o = up ? { tier: ta, k: 'RANK UNLOCKED', title: ta.name, color: ta.color, big: String(now.rating), sub: 'RATING | ' + eraName(last.era).toUpperCase(), name: me0 }
          : { tier: ta, k: (won ? 'RANKED WIN' : 'RANKED RESULT') + ' | VS ' + String(last.opp || '').toUpperCase(), title: ta.name, color: ta.color, big: (d > 0 ? '+' : '') + d, sub: 'NOW ' + now.rating + ' RATING', name: me0 };
        shareBtn.disabled = true;
        const r = await shareCard(o, 'Starting Five Ranked \u{1F3C0}\n' + (up ? 'Reached ' + ta.name + ' | ' + now.rating : ta.name + ' | ' + now.rating + ' (' + (d > 0 ? '+' : '') + d + ')'), '#/ranked');
        shareBtn.disabled = false; 
      });
      const el = UI.$('#rkEloNow', app), t0 = Date.now(), from = b.rating, to = now.rating;
      const step = () => { if (!el.isConnected) return; const k = Math.min(1, (Date.now() - t0) / 1400); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
      if (window.SFX) window.SFX.play(won ? 'chime' : 'buzzer');
    };
    tick();
  }


  // ---------- players you already met in ranked: each matchup counts once unless you both agree to a rematch ----------
  const PB = {}, FACED = 'a13-rk-faced';
  const facedGet = () => { try { return JSON.parse(localStorage.getItem(FACED) || '[]'); } catch (e) { return []; } };
  function faced(name) { const k = String(name).toLowerCase(), l = facedGet(); if (l.indexOf(k) < 0) { l.push(k); try { localStorage.setItem(FACED, JSON.stringify(l.slice(-200))); } catch (e) { /* private mode */ } } PB[k] = true; }
  async function playedBefore(name) {
    const k = String(name || '').toLowerCase();
    if (!k) return false;
    if (facedGet().indexOf(k) >= 0 || PB[k]) return true;
    try {
      const c = await UI.profile.client(), id = UI.profile.userId();
      if (!c || !id) return false;
      const f = await c.from('profiles').select('id').ilike('username', k.replace(/[_%\\]/g, '\\$&')).maybeSingle();
      if (!f.data) return false;
      const r = await c.from('series').select('id').eq('ranked', true).or(`and(p1.eq.${id},p2.eq.${f.data.id}),and(p1.eq.${f.data.id},p2.eq.${id})`).limit(1);
      if (r.data && r.data.length) { PB[k] = true; return true; }
    } catch (e) { /* cannot check: let them play */ }
    return false;
  }
  // you give up a ranked series: it counts as a loss for you and a win for the other player
  async function concede(info) {
    if (!UI.profile.signedIn()) return false;
    try {
      UI.ranked.lastErr = '';
      const ok = await UI.profile.rpc('concede_series', { p_key: info.key });
      if (!ok) UI.ranked.lastErr = 'both phones need to have logged the game start (it starts when the auction opens)';
      if (ok) { const cur = lastGet() || { key: info.key, era: info.era, opp: info.opp, bestOf: info.bestOf, before: { rating: 1200, games: 0 }, at: Date.now() }; cur.forfeit = 'loss'; lastSet(cur); }
      return !!ok;
    } catch (e) { UI.ranked.lastErr = failMsg(e); console.warn('[ranked] could not record the forfeit:', failMsg(e)); return false; }
  }
  function noteForfeit(v) { const cur = lastGet(); if (cur) { cur.forfeit = v; lastSet(cur); } }
  // the lobby card of one player: rating and place on this era's ladder, records, friends, most used player, your record against them
  // a profile is fetched once and kept for a minute, and it is started early (while searching, or the moment an opponent connects) so the lobby cards are already there
  const CARDS = {};
  function cardData(name) {
    const k = String(name).toLowerCase(), c = CARDS[k];
    if (c && Date.now() - c.at < 60000) return c.p;
    const p = Promise.resolve(UI.profile.rpc('public_profile', { p_name: name })).catch(() => null);
    CARDS[k] = { at: Date.now(), p };
    return p;
  }
  const prefetch = name => { if (name && UI.profile.signedIn()) cardData(name); };
  const RATINGS = {};
  async function lobbyCard(name, era, mine) {
    let d = null;
    let slow = false;
    try { d = await Promise.race([cardData(name), new Promise(r => setTimeout(() => { slow = true; r(null); }, 6000))]); } catch (e) { /* shown without the numbers */ }
    if (slow) delete CARDS[String(name).toLowerCase()];   // gave up waiting: the retry button asks again
    if (!d) return `<div class="lb-card${mine ? ' me' : ''}"><div class="lb-av">${esc(String(name).slice(0, 1).toUpperCase())}</div><b class="lb-n">${esc(name)}</b><small class="lb-sub">${mine ? 'YOU' : 'OPPONENT'}</small><small class="muted">${slow ? 'COULD NOT LOAD THE STATS.' : 'NO PROFILE NUMBERS YET'}</small>${slow ? '<button type="button" class="btn btn-small" data-lbretry="1">TRY AGAIN</button>' : ''}</div>`;
    const r = (d.ratings || []).find(x => x.era === era), m = d.most && d.most[0];
    RATINGS[String(name).toLowerCase()] = r ? r.rating : 1200;
    return `<div class="lb-card${mine ? ' me' : ''}">${avatarHtml(d.avatar, d.username || name, 56, r ? r.rating : 1200)}<b class="lb-n">${esc(d.username || name)}</b>
      <small class="lb-sub">${mine ? 'YOU' : 'OPPONENT'}${d.region ? ' | ' + esc(regionName(d.region)) : ''}</small>
      <div class="lb-elo"><small>${esc(eraName(era))} RATING</small>${tierIcon(r ? r.rating : 1200, 44)}<b>${r ? r.rating : 1200}</b>${tierBadge(r ? r.rating : 1200)}<small>${r && r.of ? '#' + r.rank + ' of ' + r.of : 'NOT RANKED YET'}</small></div>
      <div class="lb-st"><span><b>${r ? r.wins + '-' + r.losses : '0-0'}</b><small>RANKED</small></span><span><b>${(d.wins || 0) + '-' + (d.losses || 0)}</b><small>ALL SERIES</small></span><span><b>${d.friends || 0}</b><small>FRIENDS</small></span></div>
      ${m ? `<div class="lb-most"><small>MOST USED PLAYER</small><b>${esc(m.name)}</b><small>${esc(seasonTag(m.season))}</small></div>` : ''}
      ${!mine && d.vs ? `<div class="lb-h2h">YOU ${d.vs.me} - ${d.vs.them} THEM</div>` : ''}</div>`;
  }

  // ---------- an open game: listed while the room waits ----------
  let LOB = null;
  function lobbyStop() {
    if (!LOB) return;
    clearInterval(LOB.t); const c = LOB.code; LOB = null;
    UI.profile.rpc('lobby_down', { p_code: c }).catch(() => {});
  }
  function lobbyStart(info) {
    lobbyStop();
    if (!UI.profile.signedIn()) return;
    const up = () => UI.profile.rpc('lobby_up', { p_code: info.code, p_era: info.era, p_style: info.style, p_ranked: !!info.ranked }).catch(() => {});
    up();
    LOB = { code: info.code, t: setInterval(up, 30000) };
  }

  // ---------- the bidding stage: the trading card, the money chip and the round slots, shared by the Auction Daily and Head to Head ----------
  const AFX = { st: null, i: -1, price: -1, w: [] };   // what the last drawing showed, so only a change moves
  UI.auc = {
    // his team's colour, whatever season he is from
    col(p) {
      if (!p) return '#b9b2a2';
      if (p.colors && p.colors[0]) return p.colors[0];
      const ab = p.from || p.team, t = ab && ((p.season && C.eraTeam(p.season, ab)) || C.eraTeam(2013, ab)), c = t && t.colors && t.colors[0];
      return c || '#b9b2a2';
    },
    last(n) { const w = String(n || '?').trim().split(/\s+/); while (w.length > 1 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(w[w.length - 1])) w.pop(); return w.length > 1 ? w.slice(1).join(' ') : w[0]; },
    yr(y) { return y ? "'" + String(y - 1).slice(2) + "-'" + String(y).slice(2) : ''; },
    // which parts are new since the last drawing: the player, the price, a filled slot
    fx(st) {
      const same = AFX.st === st, f = { fresh: !same || AFX.i !== st.i, bump: same && AFX.i === st.i && AFX.price !== st.price, won: st.won.map((l, k) => same && l.length > (AFX.w[k] || 0)) };
      AFX.st = st; AFX.i = st.i; AFX.price = st.price; AFX.w = st.won.map(l => l.length);
      return f;
    },
    // o: { p, col, ovr (null: hidden), year, team, holdK, hold, price, timer, idle, fx }
    card(o) {
      const p = o.p, long = String(p.name || '').length > 16;
      return `<section class="auc-card" style="--c1:${esc(o.col)}">
        <div class="ax-tc${o.fx.fresh ? ' ax-in' : ''}"><div class="ax-ph">${UI.faceImg(p, o.col)}</div>
          ${o.ovr == null ? '' : `<span class="ax-rt ${UI.ovrClass(o.ovr)}"><b>${esc(o.ovr)}</b><small>RATING</small></span>`}<small class="ax-up">UP FOR BID</small>
          <div class="ax-plate"><h2${long ? ' class="long"' : ''}>${esc(p.name)}</h2><p>${[C.posLabel(p), UI.auc.yr(o.year), o.team].filter(Boolean).map(esc).join(' | ')}</p></div></div>
        <div class="ax-deal">${o.timer ? `<div class="ax-clock${o.idle ? ' idle' : ''}">${o.timer}</div>` : ''}
          <div class="ax-price h${o.hold}"><small>${esc(o.holdK)}</small><b${o.fx.bump ? ' class="ax-bump"' : ''}>$${esc(o.price)}</b></div></div></section>`;
    },
    // o: { i, cls, name, main, turn, holds, cash, per, note, won: [{ p, price, ovr, col, year }], fx }
    side(o) {
      const n = o.won.length, li = Array.from({ length: o.per }, (_, k) => {
        const w = o.won[k], p = w && w.p;
        if (!w) return `<li class="empty"><span class="ax-f">${k + 1}</span><span class="ax-n">OPEN</span></li>`;
        const nm = p ? p.name : '?';
        return `<li class="on${o.fx.won[o.i] && k === n - 1 ? ' new' : ''}" data-pid="${esc(p ? p.id : '')}" title="${esc(nm)}"><span class="ax-f" style="--c1:${esc(w.col)}">${UI.faceImg(p, w.col)}</span>${w.ovr == null ? '' : `<i class="ax-r ${UI.ovrClass(w.ovr)}">${esc(w.ovr)}</i>`}<span class="ax-n"><b class="ax-full">${esc(nm)}</b><b class="ax-last" aria-hidden="true">${esc(UI.auc.last(nm))}</b><small>${[p ? C.posLabel(p) : '', UI.auc.yr(w.year)].filter(Boolean).map(esc).join(' | ')}</small></span><em>$${esc(w.price || 0)}</em></li>`;
      }).join('');
      return `<aside class="auc-side ${o.cls}${o.main ? ' main' : ''}${o.turn ? ' turn' : ''}${o.holds ? ' holds' : ''}" data-s="${o.i}"><div class="ax-who"><b class="ax-chip"><span>$${esc(o.cash)}</span></b><div><b class="ax-name">${esc(o.name)}</b><small>${n} OF ${o.per} SPOTS</small>${o.note ? `<small class="ax-note">${esc(o.note)}</small>` : ''}</div>${o.holds ? '<span class="ax-holds">HOLDS THE BID</span>' : ''}</div><ol class="ax-slots${o.per > 5 ? ' many' : ''}">${li}</ol></aside>`;
    },
    calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); },
    // the sold player's face leaves the SOLD card and lands in the winner's slot
    fly(el, side, id, col) {
      const box = el.querySelector('.auc-face'), im = box && box.querySelector('img'), s = document.querySelector('.ax .auc-side[data-s="' + side + '"]');
      if (!im || !s || !box.animate || UI.auc.calm()) return;
      const li = [...s.querySelectorAll('li.on')].find(x => x.dataset.pid === String(id)) || s.querySelector('li.empty'), to = li && li.querySelector('.ax-f');
      if (!to) return;
      const a = box.getBoundingClientRect(), b = to.getBoundingClientRect(), f = document.createElement('div');
      f.className = 'ax-fly'; f.setAttribute('aria-hidden', 'true');
      f.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;--c1:${col}`;
      const c = im.cloneNode(); c.loading = 'eager'; f.appendChild(c); document.body.appendChild(f);
      const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, k = b.width / a.width, end = () => f.remove();
      f.animate([{ transform: 'none' }, { transform: `translate(${dx * .45}px, ${dy * .45 - 40}px) scale(${(1 + k) / 2})`, offset: .45 }, { transform: `translate(${dx}px, ${dy}px) scale(${k})` }], { duration: 460, easing: 'ease-in-out', fill: 'forwards' }).onfinish = end;
      setTimeout(() => { if (!document.querySelector('.ax')) end(); }, 170);   // the last sale: the page is already the result
      setTimeout(end, 700);
    }
  };

  // the SOLD card: after a sale, the player comes in big, the stamp lands on him with who got him and the price (tap or wait to go on)
  // a card still showing makes the next one wait its turn (two sales at once both get seen); leaving the page drops the line
  const SOLDQ = [];
  UI.aucSold = function (o) {
    if (document.querySelector('.auc-sold:not(.out)') || SOLDQ.busy) { SOLDQ.push(o); return; }
    SOLDQ.busy = true;
    const p = o.p || {}, me = o.me != null ? o.me : o.e.side === 0, col = o.color || UI.auc.col(p), ov = o.ovr ? o.ovr(p) : p.ovr;
    const nm = String(o.name != null ? o.name : (o.who ? o.who(o.e.side) : '')).toUpperCase();
    const el = document.createElement('div'); el.className = 'auc-sold' + (me ? ' me' : ''); el.setAttribute('role', 'status');
    const kick = o.e.auto ? (o.e.price ? 'NO ONE LEFT TO BID' : 'AUTO-DRAFTED') : 'SOLD';
    const bits = me && !UI.auc.calm() ? '<div class="ax-conf" aria-hidden="true">' + Array.from({ length: 26 }, (_, k) => `<i style="--a:${Math.round(k * 360 / 26 + Math.random() * 12)}deg;--d:${Math.round(120 + Math.random() * 130)}px;--r:${Math.round(Math.random() * 540)}deg;--k:${['var(--c1)', '#d4af37', 'var(--c1)', '#f2ead8'][k % 4]}"></i>`).join('') + '</div>' : '';
    el.innerHTML = `<div class="auc-sold-b" style="--c1:${esc(col)}">${bits}<div class="ax-sf"><div class="auc-face">${UI.faceImg(p, col)}</div>${o.blind || ov == null ? '' : `<b class="ax-srt ${UI.ovrClass(ov)}">${esc(ov)}</b>`}<small class="auc-sold-k${kick === 'SOLD' ? '' : ' long'}">${kick}</small></div>
      <h2>${esc(p.name || '')}</h2>
      <p class="auc-sold-to">${me ? 'YOU GOT HIM' : esc(nm) + ' GOT HIM'}</p><b class="auc-sold-p">${o.e.price ? '$' + esc(o.e.price) : 'FREE'}</b></div>`;
    let done = false;
    const close = ev => {
      if (done) return; done = true; clearTimeout(t); window.removeEventListener('hashchange', close); el.classList.add('out');
      if (ev && ev.type === 'hashchange') SOLDQ.length = 0; else UI.auc.fly(el, o.e.side, o.e.id, col);
      setTimeout(() => { el.remove(); SOLDQ.busy = false; o.onDone && o.onDone(); if (!SOLDQ.busy && SOLDQ.length) UI.aucSold(SOLDQ.shift()); }, 140);
    };
    const t = setTimeout(close, o.ms || (SOLDQ.length ? 1200 : 1500));
    const t0 = Date.now();
    el.addEventListener('click', () => { if (Date.now() - t0 > 450) close(); });   // a quick double tap cannot skip the next card
    window.addEventListener('hashchange', close);
    document.body.appendChild(el);
    if (window.SFX && o.sound !== false) requestAnimationFrame(() => setTimeout(() => { try { window.SFX.play(me ? 'land' : 'chime'); } catch (e) { /* no sound */ } }, 0));   // after the card has painted, so starting the sound never holds it up
  };

  // the auto-draft reveal: when a side has its five (or no money left), the rest of the pool goes to the other side as face-down cards that flip one by one
  UI.aucReveal = function (app, o) {
    const es = o.entries.slice(), mine = o.me != null ? o.me : 0;
    const next = () => {
      const e = es.shift(); if (!e) { if (o.onDone) o.onDone(); return; }
      const p = o.byId[e.id] || {};
      UI.aucSold({ e, p, name: o.name(e.side), me: mine >= 0 && e.side === mine, blind: o.blind, color: (o.color && o.color(p)) || null, ovr: o.ovr, ms: 1100, onDone: next });
    };
    next();
  };

  // a wheel that decides who opens the bidding: it always lands on o.winner (the result is already set, so everyone sees the same spin)
  UI.spinWheel = function (app, o) {
    const names = o.names, n = names.length, segs = n * Math.ceil(8 / n), seg = 360 / segs, cols = o.colors || ['#d4af37', '#3d78d6', '#3f9d57', '#9b4fd6', '#d1503f', '#2fa6a0', '#e0802d', '#c9568f'];
    const pool = []; for (let k = 0; k < segs; k++) if (k % n === o.winner) pool.push(k);
    const k0 = pool[Math.floor(Math.random() * pool.length)], center = (k0 + 0.5) * seg, jitter = (Math.random() - 0.5) * seg * 0.6;
    const rot = 360 * 5 + (360 - center) + jitter;
    const grad = Array.from({ length: segs }, (_, k) => cols[(k % n) % cols.length] + ' ' + k * seg + 'deg ' + (k + 1) * seg + 'deg').join(', ');
    app.innerHTML = `<section class="wh"><small class="wh-k">${esc(o.title || 'WHO GOES FIRST?')}</small>
      <div class="wh-box"><i class="wh-pin"></i><div class="wh-wheel" id="whW" style="background: conic-gradient(${grad})">${Array.from({ length: segs }, (_, k) => `<span style="--a:${(k + 0.5) * seg}deg">${esc(String(names[k % n]).slice(0, 9).toUpperCase())}</span>`).join('')}<b class="wh-hub"></b></div></div>
      <h2 class="wh-r" id="whR">SPINNING...</h2><p class="muted wh-o" id="whO"></p>
      <div class="ch-go"><button type="button" class="btn" id="whSkip">SKIP</button></div></section>`;
    let done = false, timers = [];
    const finish = () => { if (done) return; done = true; timers.forEach(clearTimeout); o.onDone && o.onDone(); };
    const wEl = UI.$('#whW', app);
    requestAnimationFrame(() => requestAnimationFrame(() => { wEl.style.transition = 'transform 4.4s cubic-bezier(.12,.62,.12,1)'; wEl.style.transform = 'rotate(' + rot + 'deg)'; tickLoop(); }));
    // the sound of it (as the team wheel): a click for every slice that passes the pin, slowing with the wheel, and a thump when it stops
    let lastA = 0, turned = 0, lastSeg = 0, t0 = 0;
    const angle = () => { const m = getComputedStyle(wEl).transform; if (!m || m === 'none') return 0; const v = m.match(/matrix\(([^)]+)\)/); if (!v) return 0; const a = v[1].split(',').map(Number); return Math.atan2(a[1], a[0]) * 180 / Math.PI; };
    function tickLoop() {
      if (done || !wEl.isConnected) return;
      if (!t0) t0 = performance.now();
      const a = angle(); let d = a - lastA; if (d < -180) d += 360; if (d > 180) d -= 360; lastA = a; turned += Math.max(0, d);
      const sg = Math.floor(turned / seg);
      if (sg !== lastSeg) { lastSeg = sg; if (window.SFX && window.SFX.on) window.SFX.play('tick'); }
      if (performance.now() - t0 < 4400) requestAnimationFrame(tickLoop); else if (window.SFX) window.SFX.play('land');   // the spin is 4.4 s
    }
    timers.push(setTimeout(() => { const r = UI.$('#whR', app); if (r) { r.textContent = String(names[o.winner]).toUpperCase() + ' OPENS FIRST'; r.classList.add('on'); } const q = UI.$('#whO', app); if (q && o.after) q.textContent = o.after; if (window.SFX) window.SFX.play('chime'); }, 4500));
    timers.push(setTimeout(finish, 6000));
    UI.$('#whSkip', app).addEventListener('click', finish);
  };

  UI.userLink = (name, tab) => `<a class="u-link" href="#/u/${encodeURIComponent(name)}"${tab ? ' target="_blank" rel="noopener"' : ''}>${esc(name)}</a>`;   // a name you can click to see that player's profile
  UI.ranked = { houseMove: (st, byId, rng) => houseMove(st, byId, rng), BUCKETS, bucketFor, bucketByKey, tierIcon, ratingOf: n => RATINGS[String(n).toLowerCase()], streak: streakNow, tierOf, tierBadge, avatarHtml, eraOf, lineupScore, report, started, forfeit, concede, noteForfeit, playedBefore, lobbyCard, prefetch, lobbyStart, lobbyStop, ERAS, eraName, regionName, REGIONS };

  // ---------- helpers for the pages ----------
  const eraOpts = cur => ERAS.map(e => `<option value="${e}"${e === cur ? ' selected' : ''}>${esc(eraName(e))}</option>`).join('');
  const favOpts = cur => ERAS.filter(e => e !== 'ALL').map(e => `<option value="${e}"${e === cur ? ' selected' : ''}>${esc(eraName(e))}</option>`).join('');   // the six eras, no Overall
  const regionOpts = cur => REGIONS.map(([v, n]) => `<option value="${esc(v)}"${v === (cur || '') ? ' selected' : ''}>${esc(n.replace(/^ +/, '    '))}</option>`).join('');
  async function myRow() {
    const c = await UI.profile.client(), id = UI.profile.userId();
    if (!c || !id) return null;
    const r = await c.from('profiles').select('username,region,fav_era,best_lineup,best_score').eq('id', id).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  }
  const signInBox = what => `<div class="rkn"><b>SIGN IN TO ${what}.</b><span class="muted"> Your account keeps your ranked results, rivalries and profile.</span><button type="button" class="btn btn-gold" data-pf="open">SIGN IN OR CREATE ACCOUNT</button></div>`;

  // ---------- #/ranked ----------
  const RK = { open: ls.get('a13-rk-open', 'all'), era: ls.get('a13-rk-era', 'ALL'), mine: !!ls.get('a13-rk-mine', false) };
  function liveLine(el) {
    const set = (t, busy) => { if (!el || !el.isConnected) return; el.classList.toggle('busy', !!busy); el.querySelector('span').textContent = t; };
    set('LIVE | CHECKS EVERY 10 SECONDS');
    let t0 = 0;
    return { busy: () => { t0 = Date.now(); set('LOOKING FOR NEW SCORES...', true); },
      done: n => setTimeout(() => set(n == null ? 'LIVE | TRYING AGAIN SOON' : n > 0 ? n + ' NEW ' + (n === 1 ? 'SCORE' : 'SCORES') + ' | LIVE' : 'UP TO DATE | LIVE'), Math.max(0, 1300 - (Date.now() - t0))) };   // long enough to read
  }
  let REFRESH = null;
  let CNT = null;
  function stopRefresh() { if (REFRESH) { clearInterval(REFRESH); REFRESH = null; } if (CNT) { clearInterval(CNT); CNT = null; } }
  function rankedPage(app) {
    stopRefresh();
    const signed = UI.profile.signedIn();
    app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">${esc(seasonLine())}</div><h1 class="ch-hero-t">RANKED</h1>
        <p class="ch-hero-p">Win your auction and best of 7 to move up.</p><p class="muted rk-legal"><a href="#/terms">Fair play and Terms</a> | <a href="#/privacy">Privacy</a></p></section>
      ${signed ? '<section class="rk-mine" id="rkMine"></section>' : ''}
      <section class="rk-how"><div class="rk-how-t"><b>PLAY A RANKED MATCH</b><span class="rk-cnt" id="rkCnt"></span></div>
        <div class="rk-find">${signed ? '<button type="button" class="btn btn-gold btn-big" id="rkFind">FIND A MATCH</button>' : '<button type="button" class="btn btn-gold btn-big" data-pf="open">SIGN IN TO PLAY<small>Free account</small></button>'}<button type="button" class="btn btn-big" id="rkPractice">PRACTICE VS CPU<small>Doesn't count</small></button></div>
        <div class="rk-mini"><div class="rk-notify" id="rkNotify"></div><button type="button" class="btn btn-small" id="rkTourBtn">HOW IT WORKS</button></div></section>
      <div class="rk-ctl"><label class="field"><span>ERA</span><select id="rkEra">${eraOpts(RK.era)}</select></label>
        <div class="ch-chips rk-scope"><button type="button" class="ch-chip${!RK.mine ? ' on' : ''}" data-scope="0">GLOBAL</button><button type="button" class="ch-chip${RK.mine ? ' on' : ''}" data-scope="1">MY REGION</button></div></div>
      <details class="rk-det rk-ranks"><summary>THE RANKS</summary>
        <p class="muted">Everyone starts at 1200, the bottom of Silver. Divisions run III (lowest) to I. ${esc(seasonLine())}.</p>
        <div class="rk-rk">${TIERS.map((t, i) => `<span class="rk-rk-i"><span class="tier" style="--tc:${t.color}">${iconSvg(t, 16)}${esc(t.name)}</span><small>${t.floor ? t.floor + (TIERS[i + 1] ? ' TO ' + (TIERS[i + 1].floor - 1) : ' AND UP') : 'UNDER ' + TIERS[i + 1].floor}</small></span>`).join('')}</div></details>
      <div id="rkBody" class="rk-body"><p class="muted">Loading...</p></div>
      <div class="ch-go"><a class="btn" href="#/me">MY PROFILE</a><a class="btn" href="#/challenge/vs">HEAD TO HEAD</a></div>`;
    UI.profile.wire(app, () => rankedPage(app));
    const fb = UI.$('#rkFind', app); if (fb) fb.addEventListener('click', () => { location.hash = '#/ranked/find/' + 'ALL'; });
    // practice: pick the era first (each ranked era, or one at random like a ranked match), then the CPU
    const pb = UI.$('#rkPractice', app); if (pb) pb.addEventListener('click', async () => {
      const opts = [{ value: 'random', label: 'RANDOM ERA (LIKE RANKED)', gold: true }].concat(BUCKETS.map(b => ({ value: b.key, label: b.label + ' | ' + b.sub }))).concat([{ value: '', label: 'CANCEL' }]);
      const r = UI.choose ? await UI.choose({ title: 'PRACTICE WHICH ERA?', html: '<p class="muted">Ranked rules against the CPU. Nothing counts.</p>', buttons: opts }) : { value: 'random' };
      const v = r && r.value;   // UI.choose answers { value, checked }
      if (!v) return;
      if (UI.vsPractice) UI.vsPractice(v); else location.hash = '#/challenge/vs';
    });
    const era = UI.$('#rkEra', app); era.addEventListener('change', () => { RK.era = era.value; ls.set('a13-rk-era', RK.era); rankedPage(app); });
    app.querySelectorAll('[data-scope]').forEach(b => b.addEventListener('click', () => { RK.mine = b.dataset.scope === '1'; ls.set('a13-rk-mine', RK.mine); rankedPage(app); }));
    fill(app);
    const counts = async () => {   // how many are online in each mode
      const el = UI.$('#rkCnt', app);
      if (!el || !/^#\/ranked$/.test(location.hash)) { if (CNT) { clearInterval(CNT); CNT = null; } return; }
      try { const d = await UI.profile.rpc('online_counts'); el.textContent = d && typeof d.searching === 'number' ? d.searching + ' SEARCHING | ' + d.ranked + ' PLAYING | ' + d.casual + ' CASUAL ROOMS' : ''; } catch (e) { /* the SQL is not run yet */ }
    };
    counts(); CNT = setInterval(counts, 10000);
    const tb = UI.$('#rkTourBtn', app); if (tb) tb.addEventListener('click', () => openTour());
    if (signed) { let seen = false; try { seen = localStorage.getItem(TOURKEY) === '1'; } catch (e) { seen = true; } if (!seen) setTimeout(() => { if (/^#\/ranked$/.test(location.hash)) openTour(); }, 700); }
    const nt = UI.$('#rkNotify', app);
    if (nt && 'Notification' in window) {
      const paintN = () => {
        const on = UI.ranked.notify.enabled();
        nt.innerHTML = `<button type="button" class="btn btn-small${on ? ' btn-gold' : ''}" id="rkNote">${on ? 'NOTIFICATIONS ON' : 'NOTIFY ME'}</button>`;
        UI.$('#rkNote', nt).addEventListener('click', async () => {
          if (UI.ranked.notify.enabled()) UI.ranked.notify.disable(); else { const r = await UI.ranked.notify.enable(); if (r !== 'granted') UI.toast('Allow notifications in your browser to turn this on.', 'error'); }
          paintN();
        });
      };
      paintN();
    }
    const mine = UI.$('#rkMine', app);
    if (mine) ratingNow('ALL').then(r => {   // your rank, how far to the next one, and your streak
      const t = tierOf(r.rating), sk = streakNow();
      mine.innerHTML = `<div class="rk-mine-t">${tierIcon(r.rating, 56)}${tierBadge(r.rating)}<b>${r.rating}</b><small>${r.games ? r.wins + '-' + r.losses + ' RANKED' : 'NO RANKED GAMES YET'}${r.of ? ' | #' + r.rank + ' OF ' + r.of : ''}</small></div>
        ${t.next ? `<div class="rk-bar wide"><i style="--w:${t.pct}%"></i></div><small class="muted">${t.next.floor - r.rating} POINTS TO ${esc(t.next.name)}</small>` : '<small class="muted">THE TOP RANK</small>'}`;
    }).catch(() => { mine.remove(); });
  }
  const wl = (w, l) => w + '-' + l;
  async function fill(app) {
    const body = UI.$('#rkBody', app);
    if (!body) return;
    try {
      let region = '';
      if (RK.mine) {
        const me = UI.profile.signedIn() ? await myRow() : null;
        region = (me && me.region) || '';
        if (!region) { body.innerHTML = '<div class="rkn"><b>NO REGION SET.</b><span class="muted"> Pick your country (or US state) on your profile to see your region.</span><a class="btn btn-gold" href="#/me">MY PROFILE</a></div>'; return; }
      }
      const scope = RK.mine ? ' in ' + regionName(region) : '';
      {
        const rows = await UI.profile.rpc('lb_ratings', { p_era: RK.era, p_region: region || null, p_limit: 100 }), meName = UI.profile.account();
        const tbl = f => { const l = rows.map((r, i) => [i + 1, r]).filter(x => !f || x[1].username.toLowerCase().indexOf(f) >= 0); return l.length ? table(['#', 'PLAYER', 'RANK', 'RATING', 'W-L'], l.map(([i, r]) => [i, nameCell(r, meName), tierBadge(r.rating), '<b>' + r.rating + '</b>', wl(r.wins, r.losses)])) : '<p class="muted">Nobody by that name on this ladder.</p>'; };
        body.innerHTML = `<p class="muted rk-sub">${esc(eraName(RK.era))} ladder${esc(scope)}. Everyone starts at 1200.</p>` + (rows.length ? `<div class="rk-search"><input id="rkSearch" maxlength="16" placeholder="FIND A PLAYER" autocomplete="off" autocapitalize="off" spellcheck="false">${meName && rows.some(r => r.username === meName) ? '<button type="button" class="btn btn-small" id="rkFindMe">FIND ME</button>' : ''}</div><div id="rkLadder">${tbl('')}</div>` : '<p class="muted">Nobody is on this ladder yet. Win a ranked auction to be the first.</p>');
        const se = UI.$('#rkSearch', body), lad = UI.$('#rkLadder', body);
        if (se) se.addEventListener('input', () => { lad.innerHTML = tbl(se.value.trim().toLowerCase()); });
        const fm = UI.$('#rkFindMe', body); if (fm) fm.addEventListener('click', () => { se.value = ''; lad.innerHTML = tbl(''); const row = [...lad.querySelectorAll('tr')].find(t => t.innerText.indexOf('YOU') >= 0); if (row) { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); row.classList.add('rk-me'); } });
      }
    } catch (e) { body.innerHTML = '<p class="rk-err">' + esc(failMsg(e)) + '</p>'; }
  }
  const nameCell = (r, me) => `<b>${UI.userLink(r.username)}</b>${me && r.username === me ? ' <span class="rk-tag">YOU</span>' : ''}${r.region ? ` <small class="muted">${esc(regionName(r.region))}</small>` : ''}`;
  function table(head, rows, raw) {
    // boards ('#' first): gold, silver and bronze circles for the top three, and your own row marked
    const medal = (c, i) => head[0] === '#' && i === 0 && /^[123]$/.test(String(c)) ? `<span class="rk-md rk-md${c}">${c}</span>` : c;
    return `<div class="rk-tbl-w"><table class="rk-tbl"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.some(c => String(c).indexOf('rk-tag">YOU') >= 0) ? ' class="me"' : ''}>${r.map((c, i) => `<td${i === 0 && !raw ? ' class="n"' : ''}>${medal(c, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // ---------- #/ranked/daily/ERA: today's auction against the house ----------
  const mulberry = seed => { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const DAILY = { budget: 20, start: 1, raise: 1, pool: 10, quality: 'stars', show: 0 };
  // the best lineup score from any five of the day's ten players (every player free): the 100% mark of the daily
  function perfectOf(ten, per) {
    let best = -1;
    const pick = (from, chosen) => {
      if (chosen.length === per) { const sc = UI.ranked.lineupScore(chosen); if (sc != null && sc > best) best = sc; return; }
      for (let k = from; k <= ten.length - (per - chosen.length); k++) { chosen.push(ten[k]); pick(k + 1, chosen); chosen.pop(); }
    };
    pick(0, []);
    return best;
  }
  const PERF = {};

  // ---------- daily themes: every day is one theme, strictly (all ten players come from it): a current team, a famous season, a franchise's best ever, a decade, or a type of player ----------
  const FAMOUS = [
    ['CHI', 1996, 'The 72 win team'], ['GSW', 2016, '73 wins and a Finals heartbreak'], ['BOS', 1986, 'Bird, McHale and Parish'], ['LAL', 2001, 'Shaq, Kobe and a 15-1 playoff run'],
    ['SAS', 2014, 'Beautiful basketball'], ['MIA', 2013, '27 wins in a row'], ['CLE', 2016, 'Down 3-1 and back'], ['ATL', 2015, '60 wins and no superstar'],
    ['DET', 2004, 'Five starters, one ring'], ['PHI', 2001, 'Iverson carries a city'], ['DAL', 2011, "Dirk's ring"], ['BOS', 2008, 'The Big Three'],
    ['MIL', 2021, 'Giannis closes it out'], ['DEN', 2023, 'Jokic wins it all'], ['TOR', 2019, 'Kawhi and the shot'], ['SAC', 2002, 'So close'],
    ['PHX', 2005, 'Seven seconds or less'], ['UTA', 1998, 'Stockton to Malone'], ['HOU', 1995, 'Clutch City'], ['IND', 2000, 'Reggie reaches the Finals'],
    ['SEA', 1996, 'The Glove and the Reign Man'], ['ORL', 1995, 'Shaq and Penny'], ['OKC', 2012, 'Durant, Westbrook and Harden'], ['POR', 2000, 'Almost'], ['NYK', 1999, 'The eighth seed in the Finals']
  ];
  const FRANCH = { BOS: 'Boston Celtics', LAL: 'Los Angeles Lakers', CHI: 'Chicago Bulls', GSW: 'Golden State Warriors', NYK: 'New York Knicks', PHI: 'Philadelphia 76ers', DET: 'Detroit Pistons', SAS: 'San Antonio Spurs', HOU: 'Houston Rockets', MIA: 'Miami Heat', DAL: 'Dallas Mavericks', DEN: 'Denver Nuggets', MIL: 'Milwaukee Bucks', POR: 'Portland Trail Blazers', UTA: 'Utah Jazz', ATL: 'Atlanta Hawks', IND: 'Indiana Pacers', CLE: 'Cleveland Cavaliers', PHX: 'Phoenix Suns', SEA: 'Seattle SuperSonics' };
  const MODERN = ['ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NOH', 'NYK', 'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS'];
  const STYLES = [
    ['PG', 'POINT GUARDS', 'Run the show', e => String(e.pos).split('-')[0] === 'PG', e => e.ovr],
    ['SG', 'SHOOTING GUARDS', 'Buckets', e => String(e.pos).split('-')[0] === 'SG', e => e.ovr],
    ['SF', 'WINGS', 'Do it all', e => String(e.pos).split('-')[0] === 'SF', e => e.ovr],
    ['PF', 'POWER FORWARDS', 'Bruisers and stretch bigs', e => String(e.pos).split('-')[0] === 'PF', e => e.ovr],
    ['C', 'CENTERS', 'Own the paint', e => String(e.pos).split('-')[0] === 'C', e => e.ovr],
    ['SNIPE', 'SNIPERS', 'The best pure shooters ever', e => e.ovr >= 85 && e.attrs, e => (e.attrs.three || 0) * 2 + (e.attrs.ft || 0) + e.ovr * 0.2],
    ['BLOCK', 'RIM PROTECTORS', 'Nothing comes through', e => e.ovr >= 85 && e.attrs, e => (e.attrs.block || 0) * 2 + (e.attrs.intD || 0) + e.ovr * 0.2],
    ['SMALL', 'SMALL BALL', 'Six foot four and under', e => e.ht && e.ht <= 76 && e.ovr >= 80, e => e.ovr],
    ['TALL', 'THE TALL ONES', 'Seven feet and up', e => e.ht && e.ht >= 84 && e.ovr >= 80, e => e.ovr]
  ];
  const DRAFTYRS = [[1996, 'Kobe, Iverson and Nash'], [1999, 'Brand, Francis, Odom and Marion'], [2003, 'LeBron, Melo, Bosh and Wade'], [2008, 'Rose, Westbrook and Love'], [2009, 'Harden, Curry and DeRozan'], [2011, 'Kyrie, Kawhi and Klay'], [2016, 'Simmons, Ingram, Murray and Siakam'], [2017, 'Tatum, Mitchell, Fox and Adebayo']];
  const ROOKIES = [[1985, 'Jordan, Olajuwon and Barkley arrive'], [1997, "Iverson's first year"], [2000, 'Brand and Francis share the award'], [2004, "LeBron's first year"], [2010, 'Curry and Tyreke Evans'], [2011, 'Griffin and Wall'], [2013, 'Lillard and Anthony Davis'], [2018, 'Simmons, Mitchell and Tatum'], [2019, 'Luka and Trae'], [2020, 'Ja and Zion']];
  const RINGLESS = ['Charles Barkley', 'Karl Malone', 'John Stockton', 'Patrick Ewing', 'Steve Nash', 'Allen Iverson', 'Reggie Miller', 'Chris Paul', 'Carmelo Anthony', 'Tracy McGrady', 'Vince Carter', 'Dominique Wilkins', 'Elgin Baylor', 'George Gervin', 'Alex English', 'Chris Webber', 'Anfernee Hardaway', 'Tim Hardaway', 'Mitch Richmond', 'Bob Lanier', 'Pete Maravich', 'Dikembe Mutombo', 'Sidney Moncrief', 'Bernard King', 'Damian Lillard', 'Paul George', 'Elvin Hayes', 'Nate Thurmond'];
  const DECS = ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'];
  const labelOf = y => (y - 1) + '-' + String(y).slice(2);
  // every theme as plain data, so a day, the archive and the casual picker all name them the same way
  const mk = (kind, title, tag, spec) => ({ kind, title, tag, spec, key: Object.keys(spec).map(k => spec[k]).join(':') });
  // a season theme is the year and the nickname that season had (one line on a phone): 2026-27 PELICANS, 2015-16 WARRIORS
  const ERA_NICK = { NOH: y => (y >= 2014 ? 'Pelicans' : 'Hornets'), NOP: () => 'Pelicans', CHA: y => (y >= 2005 && y <= 2014 ? 'Bobcats' : 'Hornets') };
  const nickIn = (a, y) => (ERA_NICK[a] ? ERA_NICK[a](y) : nick(FRANCH[a] || UI.teamName(a) || a));
  const T_CURRENT = a => mk('CURRENT TEAM', labelOf(2027) + ' ' + nickIn(a, 2027).toUpperCase(), 'The roster right now', { t: 'season', abbr: a, year: 2027 });
  const T_FAMOUS = f => mk('FAMOUS SEASON', labelOf(f[1]) + ' ' + nickIn(f[0], f[1]).toUpperCase(), f[2], { t: 'season', abbr: f[0], year: f[1] });
  const nick = full => /Trail Blazers$/.test(full) ? 'Trail Blazers' : full.split(' ').slice(-1)[0];   // short enough for one line on a phone
  const T_FRANCH = a => mk('ALL-TIME FRANCHISE', 'ALL-TIME ' + nick(FRANCH[a]).toUpperCase(), 'The best ' + FRANCH[a] + ' ever', { t: 'franchise', abbr: a });
  const T_DECADE = d => mk('ERA', 'THE ' + d.toUpperCase(), 'The best of one decade', { t: 'decade', d });
  const T_STYLE = st => mk('STYLE', st[1], st[2], { t: 'style', k: st[0] });
  const T_DRAFT = d => mk('DRAFT CLASS', 'THE CLASS OF ' + d[0], d[1], { t: 'draft', y: d[0] });
  const T_ROOKIE = r => mk('ROOKIE YEAR', 'THE ' + labelOf(r[0]) + ' ROOKIES', r[1], { t: 'rookie', year: r[0] });
  const T_U25 = () => mk('UNDER 25', 'THE YOUNG GUNS', 'Current players under 25', { t: 'u25' });
  const T_RING = () => mk('RINGLESS', 'NO RING', 'The best never to win it all', { t: 'ringless' });
  const themeCatalog = () => [].concat(MODERN.map(T_CURRENT), FAMOUS.map(T_FAMOUS), Object.keys(FRANCH).map(T_FRANCH), DECS.map(T_DECADE), STYLES.map(T_STYLE), DRAFTYRS.map(T_DRAFT), ROOKIES.map(T_ROOKIE), [T_U25(), T_RING()]);
  // newer themes: both Finals teams of one season, and the best players from one part of the world. They sit outside
  // themeCatalog so the base cycle (and every day already keyed or frozen) never moves; they join the daily from EXTRA_FROM.
  const FINALS = [[2026, 'NYK', 'SAS', 'Brunson ends 53 years'], [2025, 'OKC', 'IND', 'Shai vs Haliburton'], [2024, 'BOS', 'DAL', 'Tatum vs Luka'], [2023, 'DEN', 'MIA', 'Jokic vs Jimmy'],
    [2022, 'GSW', 'BOS', 'Curry gets his Finals MVP'], [2021, 'MIL', 'PHX', 'Giannis drops 50'], [2020, 'LAL', 'MIA', 'The bubble'], [2019, 'TOR', 'GSW', 'Kawhi vs the dynasty'],
    [2016, 'CLE', 'GSW', 'The block'], [2014, 'SAS', 'MIA', 'The Spurs get revenge'], [2013, 'MIA', 'SAS', 'Ray Allen from the corner'], [2012, 'MIA', 'OKC', 'LeBron vs KD'],
    [2011, 'DAL', 'MIA', "Dirk's revenge"], [2010, 'LAL', 'BOS', 'Kobe vs the Celtics'], [2008, 'BOS', 'LAL', 'Pierce in the wheelchair'], [2006, 'MIA', 'DAL', 'Wade takes over'],
    [2004, 'DET', 'LAL', 'Five starters beat four stars'], [2001, 'LAL', 'PHI', 'AI steps over Lue'], [1998, 'CHI', 'UTA', 'The last shot'], [1996, 'CHI', 'SEA', '72 wins vs the Sonics'],
    [1995, 'HOU', 'ORL', 'Dream vs Shaq'], [1993, 'CHI', 'PHX', 'MJ vs Barkley'], [1991, 'CHI', 'LAL', 'Jordan vs Magic'], [1987, 'LAL', 'BOS', 'Showtime vs Bird'], [1984, 'BOS', 'LAL', 'Bird vs Magic']];
  // all-time pool players only (the best of each season), so a theme has to reach well past ten of them
  const EUROPE = ['Tony Parker', 'Rudy Gobert', 'Victor Wembanyama', 'Nicolas Batum', 'Boris Diaw', 'Evan Fournier', 'Joakim Noah', 'Bilal Coulibaly', 'Alex Sarr', 'Zaccharie Risacher', 'Pau Gasol', 'Marc Gasol', 'Ricky Rubio', 'Jose Calderon', 'Serge Ibaka', 'Santi Aldama', 'Rudy Fernandez', 'Nikola Mirotic', 'Nikola Jokic', 'Luka Doncic', 'Drazen Petrovic', 'Toni Kukoc', 'Vlade Divac', 'Peja Stojakovic', 'Dino Radja', 'Nikola Vucevic', 'Bogdan Bogdanovic', 'Bojan Bogdanovic', 'Goran Dragic', 'Dario Saric', 'Jusuf Nurkic', 'Ivica Zubac', 'Nikola Pekovic', 'Mehmet Okur', 'Hedo Turkoglu', 'Alperen Sengun', 'Dirk Nowitzki', 'Detlef Schrempf', 'Dennis Schroder', 'Franz Wagner', 'Giannis Antetokounmpo', 'Arvydas Sabonis', 'Domantas Sabonis', 'Zydrunas Ilgauskas', 'Jonas Valanciunas', 'Sarunas Marciulionis', 'Danilo Gallinari', 'Andrea Bargnani', 'Kristaps Porzingis', 'Lauri Markkanen', 'Clint Capela', 'Jakob Poeltl', 'Andrei Kirilenko', 'Rik Smits'];
  const COUNTRIES = [
    ['BAL', 'THE BALKANS', 'Jokic, Luka and their neighbors', ['Nikola Jokic', 'Luka Doncic', 'Drazen Petrovic', 'Toni Kukoc', 'Vlade Divac', 'Peja Stojakovic', 'Dino Radja', 'Nikola Vucevic', 'Bogdan Bogdanovic', 'Bojan Bogdanovic', 'Goran Dragic', 'Dario Saric', 'Jusuf Nurkic', 'Ivica Zubac', 'Nikola Pekovic', 'Mehmet Okur', 'Hedo Turkoglu', 'Alperen Sengun']],
    ['EUR', 'MADE IN EUROPE', 'Dirk, Giannis, Jokic and Luka', EUROPE],
    ['AME', 'THE AMERICAS', 'Canada and Latin America', ['Steve Nash', 'Shai Gilgeous-Alexander', 'Jamal Murray', 'Andrew Wiggins', 'RJ Barrett', 'Tristan Thompson', 'Kelly Olynyk', 'Dillon Brooks', 'Luguentz Dort', 'Rick Fox', 'Bennedict Mathurin', 'Manu Ginobili', 'Nene', 'Al Horford', 'Luis Scola', 'Andres Nocioni', 'Leandro Barbosa', 'Anderson Varejao', 'Karl-Anthony Towns', 'Tiago Splitter', 'Rolando Blackman']],
    ['WLD', 'BORN ABROAD', 'The best born outside the US', EUROPE.concat(['Steve Nash', 'Shai Gilgeous-Alexander', 'Jamal Murray', 'Andrew Wiggins', 'RJ Barrett', 'Tristan Thompson', 'Kelly Olynyk', 'Dillon Brooks', 'Luguentz Dort', 'Rick Fox', 'Bennedict Mathurin', 'Manu Ginobili', 'Nene', 'Al Horford', 'Luis Scola', 'Andres Nocioni', 'Leandro Barbosa', 'Anderson Varejao', 'Karl-Anthony Towns', 'Tiago Splitter', 'Rolando Blackman', 'Hakeem Olajuwon', 'Dikembe Mutombo', 'Joel Embiid', 'Pascal Siakam', 'Manute Bol', 'Luol Deng', 'Gorgui Dieng', 'Bismack Biyombo', 'Andrew Bogut', 'Ben Simmons', 'Patty Mills', 'Joe Ingles', 'Josh Giddey', 'Luc Longley', 'Steven Adams', 'Yao Ming', 'Rui Hachimura', 'Deni Avdija', 'Patrick Ewing', 'Kyrie Irving'])]
  ];
  const plainName = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/gi, '').toLowerCase();
  const T_FINALS = f => mk('THE FINALS', 'THE ' + f[0] + ' FINALS', nickIn(f[1], f[0]) + ' vs ' + nickIn(f[2], f[0]) + '. ' + f[3], { t: 'finals', year: f[0], a: f[1], b: f[2] });
  const T_COUNTRY = c => mk('AROUND THE WORLD', c[1], c[2], { t: 'country', k: c[0] });
  const extraCatalog = () => [].concat(FINALS.map(T_FINALS), COUNTRIES.map(T_COUNTRY));
  const allThemes = () => themeCatalog().concat(extraCatalog());
  // from EXTRA_FROM (the day after the last frozen board), every third day is one of these, walked in a shuffled order
  const EXTRA_FROM = '2027-01-24', EXC = {};
  function extraOrder(c) {
    if (EXC[c]) return EXC[c];
    const list = extraCatalog().sort((a, b) => (a.key < b.key ? -1 : 1));
    let s = hash('extra|' + c); const rnd = () => (s = hash('r' + s)) / 4294967296;
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = list[i]; list[i] = list[j]; list[j] = t; }
    return (EXC[c] = list);
  }
  // what today is, from the date alone (no data needed): the kind rotates daily, the pick inside it comes from the date
  // From CYCLE_FROM on, the days walk a shuffled order of the whole catalog, so no theme repeats until every one has
  // been played (about four months), and two themes of the same kind never fall on back-to-back days. Days before it
  // keep the old rotation (Daily #1 to #6 were played on it). The first cycle also keeps the themes of the last 40
  // old-rotation days out of its first 40 days.
  const CYCLE_FROM = '2026-11-18', CYC = {};
  const dayPlus = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
  function cycleOrder(c) {
    if (CYC[c]) return CYC[c];
    const list = themeCatalog().slice().sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    let s = hash('cycle|' + c);
    const rnd = () => (s = hash('r' + s)) / 4294967296;
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = list[i]; list[i] = list[j]; list[j] = t; }
    // across the seam between cycles: the last GAP themes of the cycle before stay out of the first GAP days of this one
    const GAP = 40, prev = c > 0 ? cycleOrder(c - 1) : Array.from({ length: GAP }, (_, k) => oldRotation(dayPlus(CYCLE_FROM, k - GAP)));
    const tail = new Set(prev ? prev.slice(-GAP).map(t => t.key) : []);
    const head = list.filter(t => !tail.has(t.key)).slice(0, GAP), inHead = new Set(head.map(t => t.key));
    const order = head.concat(list.filter(t => !inHead.has(t.key)));
    const prevLast = prev ? prev[prev.length - 1] : null;
    for (let i = 0; i < order.length; i++) {
      const before = i ? order[i - 1] : prevLast;
      if (!before || order[i].kind !== before.kind) continue;
      for (let j = i + 1; j < order.length; j++) if (order[j].kind !== before.kind && (i >= GAP || !tail.has(order[j].key))) { const t = order[i]; order[i] = order[j]; order[j] = t; break; }
    }
    return (CYC[c] = order);
  }
  function dailyThemeInfo(day) {
    if (day >= CYCLE_FROM) {
      const span = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000), L = themeCatalog().length;
      let n = span(CYCLE_FROM, day);
      if (day >= EXTRA_FROM) {
        const m = span(EXTRA_FROM, day);
        if (m % 3 === 2) { const k = Math.floor(m / 3), E = extraCatalog().length; return extraOrder(Math.floor(k / E))[k % E]; }
        n = span(CYCLE_FROM, EXTRA_FROM) + m - Math.floor(m / 3);   // the base cycle carries on where it was, skipping the extra days
      }
      return cycleOrder(Math.floor(n / L))[n % L];
    }
    return oldRotation(day);
  }
  function oldRotation(day) {
    const idx = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000), kind = ((idx % 9) + 9) % 9, h = hash(day);
    if (kind === 0) return T_CURRENT(MODERN[h % MODERN.length]);
    if (kind === 1) return T_FAMOUS(FAMOUS[h % FAMOUS.length]);
    if (kind === 2) { const ks = Object.keys(FRANCH); return T_FRANCH(ks[h % ks.length]); }
    if (kind === 3) return T_DECADE(DECS[h % DECS.length]);
    if (kind === 4) return T_STYLE(STYLES[h % STYLES.length]);
    if (kind === 5) return T_DRAFT(DRAFTYRS[h % DRAFTYRS.length]);
    if (kind === 6) return T_ROOKIE(ROOKIES[h % ROOKIES.length]);
    if (kind === 7) return T_U25();
    return T_RING();
  }
  // the first day of the daily: the archive and the casual picker only ever show themes from days that are over
  const DAILY_START = '2026-11-12';
  const dayNo = d => Math.max(1, Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(DAILY_START + 'T00:00:00Z')) / 86400000) + 1);
  function themePast() {
    const out = [], seen = new Set(), t0 = Date.parse(DAILY_START + 'T00:00:00Z'), t1 = Date.parse(today() + 'T00:00:00Z');
    for (let t = t1 - 86400000; t >= t0; t -= 86400000) { const day = new Date(t).toISOString().slice(0, 10), info = dailyThemeInfo(day); if (!seen.has(info.key)) { seen.add(info.key); out.push(Object.assign({}, info, { day })); } }
    return out;   // newest first
  }
  const themeLocked = key => dailyThemeInfo(today()).key === key;   // today's theme stays out of practice and the casual picker until tomorrow
  const THEME = {};
  const SEEDDAY = {};   // a practice game of a past daily plays that day's exact order: its seed comes from the real day
  const sd = d => SEEDDAY[d] || d;
  // a past day's board frozen as it was played: the ten players in their order with that day's ratings (data/days/<day>.json), so a practice replay is the real board even after ratings move
  const FROZEN = {};
  async function loadFrozen(day) {
    if (!day || FROZEN[day] !== undefined) return FROZEN[day] || null;
    try { const r = await fetch('data/days/' + day + '.json', { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.ids) && Array.isArray(j.players) && j.players.length >= 5) return (FROZEN[day] = j); } } catch (e) { /* no snapshot: play it with today's ratings */ }
    return (FROZEN[day] = null);
  }
  const prTag = day => { const d = SEEDDAY[day]; if (!d) return 'PRACTICE'; return FROZEN[d] ? 'PRACTICE | AS PLAYED ' + new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase() : 'PRACTICE | TODAY\'S RATINGS'; };   // says whether the replay is the day's exact board
  const startFor = (day, cfg, pool) => { const st = C.auctionStart(cfg, pool), f = window.__A13_LIVE ? null : FROZEN[sd(day)]; if (f) st.ids = f.ids.slice(); return st; };   // a frozen day (the daily or its practice): the exact order it was played in
  const BUILT = {};
  async function buildTheme(info) {
    if (BUILT[info.key]) return BUILT[info.key];
    const sp = info.spec, top = l => l.sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1)).slice(0, 12);
    let pool = [];
    const allTime = () => { const best = {}; C.allTimePool().forEach(e => { if (!best[e.base] || e.ovr > best[e.base].ovr) best[e.base] = e; }); return Object.keys(best).map(k => Object.assign({}, best[k], { id: best[k].key, team: best[k].from })); };
    if (sp.t === 'rookie') {
      await C.load(sp.year);
      // a rookie's season rating comes from his per-minute stats, which undersells a rookie with a big role (2018-19 Luka 78, Mo Bamba 79):
      // where his real 2K rating that year is known (data/targets.js, 2012-13 on), it is used, on the game's scale
      const T = window.TARGETS, PR = window.PROG;
      pool = C.seasonData(sp.year).players.filter(x => x.rookie).map(x => {
        const r = T && T[x.id] && T[x.id][sp.year], v = r != null && PR && PR.scaleRating ? Math.round(PR.scaleRating(sp.year, +r)) : null;
        return Object.assign({}, x, { season: sp.year }, v ? { ovr: v } : {});
      });
    }
    else if (sp.t === 'u25') { await C.load(2027); pool = C.seasonData(2027).players.filter(x => x.age < 25).map(x => Object.assign({}, x, { season: 2027 })); }
    else if (sp.t === 'season') { await C.load(sp.year); pool = C.seasonData(sp.year).players.filter(x => x.team === sp.abbr).map(x => Object.assign({}, x, { season: sp.year })); }
    else if (sp.t === 'finals') { await C.load(sp.year); pool = C.seasonData(sp.year).players.filter(x => x.team === sp.a || x.team === sp.b).map(x => Object.assign({}, x, { season: sp.year })); }
    else {
      await C.load('pool');
      if (sp.t === 'franchise') { const best = {}; C.allTimePool().filter(e => e.from === sp.abbr).forEach(e => { if (!best[e.base] || e.ovr > best[e.base].ovr) best[e.base] = e; }); pool = Object.keys(best).map(k => Object.assign({}, best[k], { id: best[k].key, team: best[k].from })); }
      else if (sp.t === 'decade') { const best = {}; C.allTimePool().filter(e => decKey(e.season) === sp.d).forEach(e => { if (!best[e.base] || e.ovr > best[e.base].ovr) best[e.base] = e; }); pool = Object.keys(best).map(k => Object.assign({}, best[k], { id: best[k].key, team: best[k].from })); }   // each player's best season inside the decade (his career best can fall outside it: Jordan's 1980s)
      else if (sp.t === 'draft') { const R = (window.DRAFT_RESULTS || {})[sp.y], D = (window.DRAFTS || {})[sp.y], ids = new Set(R ? R.map(r => r[1]) : (D || []).map(r => r.id)); pool = allTime().filter(e => ids.has(e.base)); }
      else if (sp.t === 'ringless') { const names = new Set(RINGLESS); pool = allTime().filter(e => names.has(e.name)); }
      else if (sp.t === 'country') { const c = COUNTRIES.find(x => x[0] === sp.k), names = new Set((c ? c[3] : []).map(plainName)); pool = allTime().filter(e => names.has(plainName(e.name))); }
      else { const def = STYLES.find(x => x[0] === sp.k); pool = allTime().filter(def[3]).sort((a, b) => def[4](b) - def[4](a)).slice(0, 30); }
    }
    pool = sp.t === 'style' ? pool.slice(0, 12) : top(pool);
    const years = sp.t === 'season' || sp.t === 'rookie' || sp.t === 'finals' ? [sp.year] : sp.t === 'u25' ? [2027] : [];
    return (BUILT[info.key] = { info, pool, years });
  }
  async function dailyTheme(day) {
    if (THEME[day]) return THEME[day];
    // a day with a snapshot (data/days, written with its answer key) always plays that board, so a ratings change never moves a day
    const fz = window.__A13_LIVE ? null : await loadFrozen(day);   // tools/gen-reach.js builds boards fresh, with the new ratings
    if (fz) return (THEME[day] = { info: dailyThemeInfo(day), pool: fz.players, years: [] });
    let t = await buildTheme(dailyThemeInfo(day));
    if (t.pool.length < 10) { await C.load('pool'); const best = {}; C.allTimePool().forEach(e => { if (!best[e.base] || e.ovr > best[e.base].ovr) best[e.base] = e; }); t = { info: Object.assign({}, t.info, { title: 'THE ALL-TIME GREATS', tag: 'Today\'s theme had too few players' }), pool: Object.keys(best).map(k => Object.assign({}, best[k], { id: best[k].key, team: best[k].from })).sort((a, b) => b.ovr - a.ovr).slice(0, 12), years: [] }; }
    return (THEME[day] = t);
  }
  function dailyPerfect(era, day) {   // the same ten players for everyone, so one number per day
    const k = day;
    if (PERF[k] != null) return PERF[k];
    const T = THEME[day];
    if (!T) return 0;
    const st = startFor(day, { bench: 0, seed: hash(sd(day) + '|ALL'), auction: DAILY }, T.pool), byId = {};
    T.pool.forEach(p => { byId[p.id] = p; });
    return (PERF[k] = perfectOf(st.ids.map(id => byId[id]).filter(Boolean), st.per));
  }
  function poolFor(era) {
    const inEra = s => era === 'ALL' || decKey(s) === era;
    const best = {};   // one season of each player: his best in the era
    C.allTimePool().filter(e => inEra(e.season)).forEach(e => { if (!best[e.base] || e.ovr > best[e.base].ovr) best[e.base] = e; });
    return Object.keys(best).map(k => Object.assign({}, best[k], { id: best[k].key, team: best[k].from }));
  }
  // the house bids for what it thinks a player is worth: more for the best of the pool, a little different every time
  function houseMove(st, byId, rng) {
    const ids = st.ids.map(id => byId[id].ovr), hi = Math.max.apply(null, ids), lo = Math.min.apply(null, ids);
    const p = byId[st.ids[st.i]], w = Math.pow(Math.max(0, p.ovr - lo) / Math.max(1, hi - lo), 1.5);
    const avg = (st.o.budget - st.spent[1]) / Math.max(1, st.per - st.won[1].length);   // what he has to spend on each spot still open
    const target = st.o.start + Math.round(avg * (0.4 + 1.6 * w) - st.o.start + (rng() - 0.5) * 1.5);
    return st.price + st.o.raise <= target && C.aucCanRaise(st, 1) ? 'raise' : 'pass';
  }
  // every result this day's auction can end in (same ten, same order, same house): the search tries each bid you could make and follows the house's answer
  const REACH = {};
  function reachDist(era, day, byId) {
    const rk = day + '|' + era;
    if (REACH[rk]) return REACH[rk];
    return (REACH[rk] = (async () => {
      const T = THEME[day]; if (!T) return null;
      const cfg = { bench: 0, seed: hash(sd(day) + '|' + era), auction: DAILY }, cl = o => JSON.parse(JSON.stringify(o));
      let rs = 0;
      const rng = () => { const a = (rs + 0x6D2B79F5) | 0; rs = a; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const house = (st, s0) => { rs = s0; let n = 0; while (!st.done && st.turn === 1 && n++ < 50) C.auctionAct(st, 1, houseMove(st, byId, rng)); return rs; };
      const st0 = startFor(day, cfg, T.pool);
      let beam = [{ st: st0, rs: house(st0, hash(sd(day) + era + 'house') >>> 0) }], tick = Date.now();
      for (let lvl = 0; lvl < 16 && beam.some(n => !n.st.done); lvl++) {
        const next = new Map();
        for (const node of beam) {
          if (Date.now() - tick > 30) { await new Promise(r => setTimeout(r, 0)); tick = Date.now(); }   // keep the page smooth
          const a = node.st;
          if (a.done) { const k = JSON.stringify([a.won[0].slice().sort(), a.spent]); if (!next.has(k)) next.set(k, node); continue; }
          const i0 = a.i, seen = new Set();
          const rec = (st, r, depth) => {
            if (st.done || st.i !== i0) { const k = JSON.stringify([st.won[0].slice().sort(), st.spent, st.won[1].slice().sort(), st.i, r]); if (!next.has(k)) next.set(k, { st, rs: r }); return; }
            const vk = JSON.stringify([st.price, st.holder, st.turn, st.spent, st.won[0].length, st.won[1].length, r]);
            if (seen.has(vk) || depth > 60) return; seen.add(vk);
            if (st.turn === 1) { const s2 = cl(st); rec(s2, house(s2, r), depth + 1); return; }
            { const s2 = cl(st); C.auctionAct(s2, 0, 'pass'); rec(s2, r, depth + 1); }
            const mx = C.aucMax(st, 0);
            for (let t = st.price + st.o.raise; t <= mx; t++) { const s2 = cl(st); if (C.auctionAct(s2, 0, 'raise', t)) rec(s2, r, depth + 1); }
          };
          rec(cl(a), node.rs, 0);
        }
        beam = Array.from(next.values());
      }
      const out = beam.filter(n => n.st.done).map(n => UI.ranked.lineupScore(n.st.won[0].map(id => byId[id]))).filter(x => x != null).sort((x, y) => x - y);
      return out.length ? out : null;
    })().catch(() => null));
  }
  // the day's key as a ready-made file (data/reach/<day>.json: the ten players and every reachable score), so the rank is instant; no file for the day, or one that does not match today's ten: search live
  const dayKey = async (day, era) => {
    const T = THEME[day] || await dailyTheme(day), byId = {}; T.pool.forEach(p => { byId[p.id] = p; });
    const st = startFor(day, { bench: 0, seed: hash(sd(day) + '|' + era), auction: DAILY }, T.pool);
    return { byId, ids: st.ids.slice(), names: st.ids.map(id => byId[id] && byId[id].name) };
  };
  function reachLoad(era, day, byId) {
    const rk = 'L' + day + '|' + era;
    if (REACH[rk]) return REACH[rk];
    return (REACH[rk] = (async () => {
      try {
        const r = await fetch('data/reach/' + sd(day) + '.json', { cache: 'no-cache' });
        if (r.ok) {
          const j = await r.json(), k = await dayKey(day, era);
          if (j && Array.isArray(j.s) && j.s.length && Array.isArray(j.names) && j.names.slice().sort().join('|') === k.names.slice().sort().join('|')) return j.s.map(x => x / 100);
        }
      } catch (e) { /* no file: search below */ }
      return reachDist(era, day, byId);
    })());
  }
  UI.ranked.reachFor = async day => { const k = await dayKey(day, 'ALL'), D = await reachDist('ALL', day, k.byId); return D ? { names: k.names, best: D[D.length - 1], s: D.map(x => Math.round(x * 100)), ids: k.ids, players: k.ids.map(id => k.byId[id]).filter(Boolean) } : null; };
  // guests: the score is only sent as a nameless tally (counts in the day's numbers, never on a board)
  const guestId = () => { try { let g = localStorage.getItem('a13-gid'); if (!g) { g = Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); localStorage.setItem('a13-gid', g); } return g; } catch (e) { return null; } };
  UI.guestId = guestId;
  async function sendGuest(day, score, pct, lineup) {
    const g = guestId(), k = 'a13-gsent-' + day;
    try { if (!g || localStorage.getItem(k)) return; await UI.profile.rpc('submit_daily_guest', { p_day: day, p_gid: g, p_score: score, p_pct: pct == null ? null : Math.round(pct * 100) / 100, p_lineup: lineup || null }); localStorage.setItem(k, '1'); } catch (e) { /* before the latest SQL */ }
  }
  function claimGuest(day) {   // signed in now: the nameless tally entry goes, the named score replaces it
    try { const k = 'a13-gsent-' + day; if (localStorage.getItem(k)) { UI.profile.rpc('claim_guest_daily', { p_day: day, p_gid: guestId() }).catch(() => {}); localStorage.removeItem(k); } } catch (e) { /* private mode */ }
  }
  // signed in on another device: the dailies already on the server count here too (no second try, and the streak carries over)
  let TRIED = '';
  async function syncRemote() {
    if (!UI.profile.signedIn()) return;
    const me = UI.profile.account(), tk = me + '|' + today(); if (!me || TRIED === tk) return;
    TRIED = tk;
    let rows = null; try { rows = await UI.profile.rpc('daily_history', { p_name: me }); } catch (e) { return; }
    (rows || []).forEach(r => {
      const d = String(r.day).slice(0, 10), k = dKey(d), l = ls.get(k, null);
      if (!l || !l.fin || (l.score != null && Math.abs(Number(l.score) - Number(r.score)) > 0.05)) ls.set(k, { fin: true, sent: true, remote: true, score: Number(r.score), pct: r.pct == null ? null : Number(r.pct), names: r.lineup && Array.isArray(r.lineup.names) ? r.lineup.names : null, ovrs: r.lineup && Array.isArray(r.lineup.ovrs) ? r.lineup.ovrs : null });
    });
  }
  const TIERKEY = { 'THE BEST POSSIBLE': 'best', 'LEGENDARY': 'legend', 'ELITE': 'elite', 'ALL STAR': 'allstar', 'STARTER LEVEL': 'starter', 'ROLE PLAYERS': 'role' };   // each tier has its own colour
  // the five player cards (face, last name, position, team chip, season, overall): in the reveal they flip in and count up, on the result pages they just sit there
  const lastName = n => { const w = String(n).split(' '); return w.slice(w.length > 2 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(w[w.length - 1]) ? -2 : -1).join(' ').replace(/[^\s-]{12,}/g, x => x.slice(0, Math.ceil(x.length / 2)) + '\u00AD' + x.slice(Math.ceil(x.length / 2))); };   // a very long name can break in the middle
  const fiveCards = (five, still) => `<div class="rk-fcards${still ? ' rk-fstat' : ''}">${five.map(p => `<div class="rk-fc${still ? ' in' : ''}" style="--c1:${esc((p.colors || ['#d4af37'])[0])};--nl:${Math.max(6, ...lastName(p.name).split(/[\s\u00AD-]/).map(w => w.length))}"><div class="rk-ff">${UI.faceImg(p, (p.colors || ['#d4af37'])[0])}</div><b>${esc(lastName(p.name))}</b><em>${esc(C.posLabel(p))}</em><u>${esc(p.team || '')}</u><s>${p.season ? esc("'" + String(p.season - 1).slice(2) + '-' + String(p.season).slice(2)) : ''}</s><i class="ch-ovr ${UI.ovrClass(ovrOf(p))}" style="--rc:${SH.color(ovrOf(p))}" data-o="${esc(ovrOf(p))}">${still ? esc(ovrOf(p)) : 0}</i></div>`).join('')}</div>`;
  // the result page's share button: it says COPIED for a moment, and the toast sits clear of the button row
  async function sharePage(btn, run) {
    const t = document.getElementById('toast'), bar = btn.closest('.ch-go').getBoundingClientRect();
    if (t) { const room = bar.top - 130 > 0; t.style.bottom = room ? (window.innerHeight - bar.top + 10) + 'px' : 'auto'; t.style.top = room ? '' : (bar.bottom + 10) + 'px'; setTimeout(() => { t.style.bottom = t.style.top = ''; }, 3200); }
    const going = run();   // first, straight from the tap
    btn.disabled = true;
    const ok = await going;
    btn.disabled = false;
    if (ok) { btn.textContent = ok === 'sent' ? 'SHARED' : 'COPIED'; setTimeout(() => { btn.textContent = 'SEND TO FRIENDS'; }, 2500); }
  }
  // the result reveal popup: five cards, score, percent, rank stamp, share. Used by the finished game and by the 'already played' screen
  function resultPop(o) {
    const { app, era, day, TH, five, score, pct, byId, doShare } = o;
    const isP = day.indexOf('practice:') === 0, prKey = isP ? day.slice(9, day.lastIndexOf(':')) : '';
      const nx = isP ? SH.afterPast(prKey) : null;
      const ov = document.createElement('div'); ov.className = 'rk-tour dsh dsh-fin';
      ov.innerHTML = `<div class="dsh-panel dsh-res" role="dialog" aria-modal="true" aria-label="Your result"><button type="button" class="dsh-x" id="popClose" aria-label="Close">${SH.icons.x}</button>
        <p class="dsh-k">${isP ? 'PAST DAY #' + dayNo(sd(day)) : 'AUCTION DAILY #' + dayNo(day)}<span>${esc(TH.title)}</span></p>
        <div class="dsh-pc"><h2 class="dsh-pct" id="fpN">0.0%</h2><p class="dsh-of">OF A PERFECT FIVE</p><div class="dsh-tier" id="fTier"></div><p class="dsh-rank" id="fRank"></p></div>
        ${fiveCards(five)}
        <p class="dsh-sc">LINEUP SCORE <b id="fsN">0.0</b></p>
        <div class="dsh-end"><div class="dsh-acts"><p class="dsh-mile" id="popMile"></p><p class="dsh-std" id="popStd"></p>${isP
          ? `<a class="dsh-btn dsh-gold" id="popShare" href="${esc(nx.href)}">${SH.icons.play}<span>${esc(nx.label)}<small>${esc(nx.title)}</small></span></a><div class="dsh-row"><a class="dsh-btn dsh-quiet" href="${esc(nx.again)}">PLAY AGAIN</a><a class="dsh-btn dsh-quiet" href="#/daily/practice">ARCHIVE</a></div>`
          : `<button type="button" class="dsh-btn dsh-gold" id="popShare">${SH.icons.send}<span>SEND TO FRIENDS</span></button><p class="dsh-hint" id="popHint" role="status"></p>${UI.mantle.next('dsh-btn dsh-next')}<button type="button" class="dsh-btn dsh-quiet" id="popPic">${SH.icons.pic}<span>SAVE PICTURE</span></button>`}</div><button type="button" class="dsh-skip" id="fSkip">TAP TO SKIP</button></div></div>`;
      ov.querySelectorAll('.rk-fc b').forEach(b => { b.textContent = b.textContent.replace(/[^\s\u00AD-]{10,}/g, x => x.slice(0, Math.ceil(x.length / 2)) + '\u00AD' + x.slice(Math.ceil(x.length / 2))); });   // the cards here are narrow: a 10 letter name may break in the middle
      document.body.appendChild(ov);
      if (!isP) { const n = streakNow().n; if (MILES.includes(n)) ov.querySelector('#popMile').textContent = n + ' DAY STREAK!'; }
      else ov.querySelector('#popMile').textContent = nx.left;
      let skip = null, doneAt = 0;   // while it is still counting, a tap or Escape only skips to the end
      const canClose = () => { if (skip) { skip(); return false; } return Date.now() - doneAt > 500; };   // a double tap to skip does not close it too
      const shut = SH.modal(ov, ov.querySelector('.dsh-res'), user => { if (user && !isP) SH.keepPlaying({ day, pct, send: doShare, back: () => UI.$('#dlShare', app) }); }, canClose);
      ov.querySelector('#popClose').addEventListener('click', () => shut(true));
      const pic = isP ? null : SH.picture({ n: dayNo(day), title: TH.title, pct, tier: '', ovrs: five.map(ovrOf) });
      { // the reveal: five cards flip in with their overalls, the lineup score and then the percentage count up, a rank stamp lands; played in full once a day, instant after that
        const q = x => ov.querySelector(x), cards = [].slice.call(ov.querySelectorAll('.rk-fc')), isDone = () => ov.classList.contains('done'), seenK = dKey(day) + '-rv', first = !ls.get(seenK, false), T = [];
        let R = null, stamped = false, upd = false, FAST = false;   // R: where this score sits among every result today's auction can end in
        const dist = reachLoad(era, day, byId);
        const tierOf = () => R ? (R.top ? 'THE BEST POSSIBLE' : R.gap >= 99 ? 'LEGENDARY' : R.gap >= 98 ? 'ELITE' : R.gap >= 97 ? 'ALL STAR' : R.gap >= 96 ? 'STARTER LEVEL' : 'ROLE PLAYERS') : (pct >= 97 ? 'LEGENDARY' : pct >= 94 ? 'ELITE' : pct >= 90 ? 'ALL STAR' : pct >= 80 ? 'STARTER LEVEL' : 'ROLE PLAYERS');
        const rankLine = () => R ? (R.top ? 'NO RESULT TODAY BEATS THIS ONE' : 'BETTER THAN ' + Math.floor(R.p) + '% OF ALL RESULTS') : '';
        const paintRank = () => { const t = q('#fTier'), r = q('#fRank'); const tk = TIERKEY[tierOf()] || ''; q('.dsh-res').dataset.t = tk; if (t) { t.textContent = tierOf(); t.dataset.t = tk; } if (r) r.textContent = rankLine(); const pg = UI.$('#rkReach', app); if (pg) pg.textContent = rankLine(); const tp = UI.$('#rkTierPg', app); if (tp) { tp.textContent = tierOf(); tp.dataset.t = tk; const sc = tp.closest('.rk-score'); if (sc) sc.dataset.t = tk; } };
        const sfx = n => { if (window.SFX) try { window.SFX.play(n); } catch (e) { /* silent */ } };
        const count = (el, to, ms, dec, suf, tick) => { const t0 = performance.now(); const step = now => { if (FAST) return; const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec) + suf; if (tick && k < 1 && Math.floor(k * 14) !== step.l) { step.l = Math.floor(k * 14); sfx('tick'); } if (k < 1 && ov.isConnected) requestAnimationFrame(step); }; requestAnimationFrame(step); };
        const burst = () => { const box = document.createElement('div'); box.className = 'rk-conf'; for (let n = 0; n < 46; n++) { const c = document.createElement('i'); c.style.cssText = '--x:' + (Math.random() * 100 - 50) + 'vw;--y:' + (-(30 + Math.random() * 55)) + 'vh;--r:' + Math.round(Math.random() * 720 - 360) + 'deg;--d:' + (0.9 + Math.random() * 0.9) + 's;background:' + ['#d4af37', '#d0605c', '#e7c75a', '#b9b2a2', '#f2ead8'][n % 5]; box.appendChild(c); } ov.appendChild(box); setTimeout(() => box.remove(), 2200); };
        const end = () => { skip = null; doneAt = Date.now(); ov.classList.add('done'); };
        const finish = () => { T.forEach(clearTimeout); FAST = true; cards.forEach(c => { c.classList.add('in'); const o = c.querySelector('[data-o]'); o.textContent = o.dataset.o; }); q('#fsN').textContent = score.toFixed(1); q('#fpN').textContent = pct.toFixed(1) + '%'; if (R) paintRank(); else q('#fTier').textContent = 'RANKING...'; stamped = true; end(); };
        // the rank on the page itself does not wait for the popup: it shows as soon as it is worked out, even if the popup was closed early
        const pagePaint = () => { const tk = TIERKEY[tierOf()] || '', rg = UI.$('#rkReach', app); if (rg) rg.textContent = rankLine(); const tp = UI.$('#rkTierPg', app); if (tp) { tp.textContent = tierOf(); tp.dataset.t = tk; const sc = tp.closest('.rk-score'); if (sc) sc.dataset.t = tk; } };
        dist.then(D => { if (D) { const below = D.filter(x => x < score - 0.0001).length; R = { n: D.length, p: 100 * below / D.length, top: score >= D[D.length - 1] - 0.0001, gap: 100 * score / D[D.length - 1] }; } dist.__fin = true; if (ov.isConnected && (stamped || isDone())) paintRank(); pagePaint(); if (pic && ov.isConnected) pic.draw({ tier: tierOf() }); });
        if (pic) pic.draw();
        if (!first || window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
        else {
          ls.set(seenK, true); skip = finish;
          const at = (ms, fn) => T.push(setTimeout(() => { if (ov.isConnected) fn(); }, ms));
          cards.forEach((c, k) => at(300 + k * 380, () => { c.classList.add('in'); sfx('chime'); count(c.querySelector('[data-o]'), +c.querySelector('[data-o]').dataset.o, 300, 0, '', false); }));
          const t1 = 300 + cards.length * 380 + 150;
          at(t1, () => { q('.dsh-sc').classList.add('in'); count(q('#fsN'), score, 900, 1, '', true); });
          at(t1 + 1000, () => { q('.dsh-pc').classList.add('in'); count(q('#fpN'), pct, 1200, 1, '%', true); });
          const stamp = () => { if (stamped || !ov.isConnected) return; stamped = true; paintRank(); q('.dsh-pc').classList.add('stamp'); sfx('crowd'); if (R ? (R.top || R.gap >= 98) : pct >= 94) burst(); T.push(setTimeout(end, 600)); };
          at(t1 + 2250, () => { upd = true; if (R || dist.__fin) stamp(); else q('#fTier').textContent = 'RANKING...'; });
          dist.then(() => { if (upd && !stamped) stamp(); });
          ov.addEventListener('click', e => { if (skip && !e.target.closest('#popClose')) finish(); });
        }
      }
      if (!isP) {
        const hint = ov.querySelector('#popHint'), pb = ov.querySelector('#popPic');
        SH.wireSend(ov.querySelector('#popShare'), doShare, hint);
        pb.addEventListener('click', async () => { const r = await pic.save(); if (r) { if (r === 'sent') SH.shared(day); hint.textContent = r === 'sent' ? 'Thanks for sharing!' : 'Picture saved. Send it to a friend.'; } else if (r === false) hint.textContent = 'The picture did not work. Try SEND TO FRIENDS.'; });
      }
  }

  function remoteDone(app, day, sv) {
    const TH = THEME[day].info, pct = sv.pct;
    const pool = (THEME[day] && THEME[day].pool) || [], byId = {}; pool.forEach(p => { byId[p.id] = p; });
    const five = (sv.names || []).map(n => pool.find(p => p.name === n)).filter(Boolean);   // the five players are looked up in the day's ten
    app.innerHTML = `<div class="ch-top dl-top"><div><div class="ch-top-k">AUCTION DAILY #${dayNo(day)}<span class="dl-date"> | ${esc(day)}</span> | ${esc(TH.title)}</div><div class="ch-top-t">YOU ALREADY PLAYED TODAY</div></div><a class="btn btn-small" href="#/daily">BACK</a></div>
      <section class="rk-score">${five.length === 5 ? fiveCards(five, true) : ''}<small>YOUR LINEUP SCORE</small><b>${Number(sv.score).toFixed(1)}</b>${pct == null ? '' : `<div class="rk-pct"><b>${pct.toFixed(1)}%</b> OF A PERFECT FIVE</div>`}<div class="rk-streak" id="rkStreak"></div><div class="rk-tier on rk-tier-pg" id="rkTierPg"></div><div class="rk-std" id="rkReach"></div><div class="rk-std" id="rkStd"></div>${five.length === 5 ? '' : '<span class="muted">' + (sv.names ? esc(sv.names.join(', ')) : 'Played on another device.') + '</span>'}</section>
      <div class="ch-go dl-go">${pct == null ? '' : '<button type="button" class="btn btn-gold btn-big" id="dlShare">SEND TO FRIENDS</button>'}${UI.mantle.next('btn btn-nx')}<a class="btn" href="#/daily">SEE THE BOARD</a></div>${pct == null ? '' : sqKey(sv.ovrs)}`; oneScreen(app);
    const sk = streakNow(), el = UI.$('#rkStreak', app); if (el && sk.n) el.innerHTML = '<b>' + sk.n + '</b> DAY DAILY STREAK';
    const doShare = () => shareDaily(day, dailyShareText(day, TH.title, sv.ovrs, pct));
    const sh = UI.$('#dlShare', app); if (sh) sh.addEventListener('click', () => sharePage(sh, doShare));
    // the same reveal as right after a game, rebuilt from the saved names: the five players are looked up in the day's ten
    if (pct != null && five.length === 5 && sv.score != null) resultPop({ app, era: 'ALL', day, TH, five, score: Number(sv.score), pct, byId, doShare });
    UI.profile.rpc('daily_stats', { p_day: day }).then(t => {
      keepRank(day, t);
      if (!t || !t.rank) return;
      const beat = t.played > 1 ? Math.round(100 * t.below / (t.played - 1)) : null, a = UI.$('#rkStd', app);
      if (a) a.textContent = '#' + t.rank + ' OF ' + t.played + (beat != null ? ' | YOU BEAT ' + beat + '% OF PLAYERS' : '') + ' | AVERAGE ' + (t.avg_pct != null ? f1(t.avg_pct) + '%' : f1(t.avg_score));
    }).catch(() => {});
  }
  function dailyPage(app, era, pr) {   // pr: a practice round of any theme {info, n}: no board, no streak
    stopRefresh();
    era = ERAS.indexOf(era) >= 0 ? era : 'ALL';
    era = 'ALL';   // the daily is one theme a day, whatever era is picked above
    const day = pr ? 'practice:' + pr.info.key + ':' + pr.n : today(), key = dKey(day);
    if (pr && pr.info.day) SEEDDAY[day] = pr.info.day;
    if (!pr && UI.profile.signedIn() && TRIED !== UI.profile.account() + '|' + today()) {
      app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>CHECKING YOUR SCORES...</div></section>';
      syncRemote().then(() => { if (/^#\/daily/.test(location.hash)) dailyPage(app, era, pr); });
      return;
    }
    if (!THEME[day]) {
      app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING THE THEME...</div></section>';
      (pr ? (FROZEN[pr.info.day] ? Promise.resolve().then(() => { THEME[day] = { info: pr.info, pool: FROZEN[pr.info.day].players, years: [] }; }) : buildTheme(pr.info).then(t => { THEME[day] = t; })) : dailyTheme(day)).then(() => { if (/^#\/daily/.test(location.hash)) dailyPage(app, era, pr); }).catch(e => { app.innerHTML = '<p class="rk-err">' + esc(e.message || e) + '</p>'; });
      return;
    }
    const pool = THEME[day].pool, byId = {};
    pool.forEach(p => { byId[p.id] = p; });
    const cfg = { bench: 0, seed: hash(sd(day) + '|' + era), auction: DAILY };
    let saved = ls.get(key, null), st;
    if (!saved && !pr && acctSfx()) {   // a game played as a guest today moves to the account that signs in first
      const gk = 'a13-rk-d-' + day + '-' + DSUF, g = ls.get(gk, null);
      if (g && g.st && g.g) { saved = Object.assign({}, g, { sent: false }); ls.set(key, saved); try { localStorage.removeItem(gk); } catch (e) { /* private mode */ } }
    }
    if (saved && saved.remote && !pr) { remoteDone(app, day, saved); return; }
    if (saved && saved.st) st = saved.st;
    else { st = startFor(day, cfg, pool); }   // the same ten in the same order for everyone: a shuffled order made the top of the board a matter of luck
    const rng = mulberry(hash(sd(day) + era + 'house'));
    const house = () => { if (!st.done && st.turn === 1) C.auctionAct(st, 1, houseMove(st, byId, rng)); };   // one move at a time, from the bidding screen (see draw)
    const save = fin => ls.set(key, { st, fin: !!fin, score: saved && saved.score, g: !acctSfx() });
    save(st.done);
    if (!st.done) st.ids.slice(st.i).forEach(id => warmFace(byId[id]));   // every photo starts loading now, so nobody is sold before his face shows
    if (st.until) st.until = Math.max(st.until, Date.now() + 10000);   // back on this screen: time to look before the clock can pass for you
    draw(app, era, day, st, byId, key, house, save);
  }
  const WARM = {};
  function warmFace(p) {
    const box = document.createElement('div'); box.innerHTML = p && !WARM[p.id] ? UI.faceImg(p, '#555') : '';
    const im = box.firstElementChild; if (im) { im.loading = 'eager'; WARM[p.id] = im; }
  }
  // resolves when the photo on screen has loaded (or its stand-in has), at the latest after ms
  function faceReady(im, ms) {
    return new Promise(res => {
      const t0 = Date.now(), look = () => { if (!im || !im.isConnected || (im.complete && im.naturalWidth) || Date.now() - t0 > ms) res(); else setTimeout(look, 80); };
      look();
    });
  }
  // a SOLD card for each sale, in order, then go on: every one of the ten is shown, none skipped
  let SOLDRUN = null;
  function soldChain(st, list, byId, done) {
    const run = SOLDRUN = {};   // a newer chain (the page opened again) replaces this one
    const next = () => {
      if (run !== SOLDRUN || !/^#\/daily/.test(location.hash)) return;
      const e = list.shift();
      if (!e) { SOLDRUN = null; st.until = Date.now() + DAILY_CLOCK * 1000; return done(); }
      UI.aucSold({ e, p: byId[e.id], who: i => (i === 0 ? 'YOU' : 'THE HOUSE'), ovr: ovrOf, ms: e.auto ? 1200 : 1500, onDone: next });
    };
    next();
  }
  // the owner's play counter (theme_plays in Supabase): one tick per finished game, daily or archive, never shown on the site
  function countPlay(key, kind, theme, title) {
    if (!theme) return;
    const ck = 'a13-ct-' + key;
    try { if (localStorage.getItem(ck)) return; localStorage.setItem(ck, '1'); } catch (e) { return; }
    try { Promise.resolve(UI.profile.rpc('count_play', { p_theme: String(theme), p_kind: kind, p_title: String(title || '') })).catch(() => {}); } catch (e) { /* before the latest SQL */ }
  }
  const LOOK_MS = 3000;   // a new player stays up at least this long before the house may answer
  let DRAWN = 0, LOT = { st: null, i: -1, at: 0 };
  function draw(app, era, day, st, byId, key, house, save) {
    const drawn = ++DRAWN;
    const A = st.o, per = st.per, money = n => '$' + n;
    const sideBox = (i, name) => {
      const won = st.won[i].map(id => ({ p: byId[id], price: (st.log.filter(x => x.id === id)[0] || {}).price }));
      return `<div class="vs-side${st.turn === i ? ' on' : ''}"><div class="vs-side-h"><div><small>${name}</small><b>${money(A.budget - st.spent[i])} left</b><small class="vs-pay">${st.won[i].length} of ${per} spots</small></div></div>
        <ol class="vs-auc-won">${won.map(w => `<li>${w.p ? '<b class="ch-ovr ' + UI.ovrClass(ovrOf(w.p)) + '">' + esc(ovrOf(w.p)) + '</b> ' : ''}${esc(w.p ? w.p.name : '?')}${w.p ? ' <small class="muted">' + esc(C.posLabel(w.p)) + (w.p.team ? ' | ' + esc(w.p.team) : '') + (w.p.season ? " '" + String(w.p.season - 1).slice(2) + '-' + String(w.p.season).slice(2) : '') + '</small>' : ''} <small class="muted">${money(w.price || 0)}</small></li>`).join('') || '<li class="muted">Nobody yet</li>'}</ol></div>`;
    };
    const TH = (THEME[day] || {}).info || { title: era === 'ALL' ? 'ALL-TIME' : eraName(era), kind: '' }, isPr = day.indexOf('practice:') === 0, prKey = isPr ? day.slice(9, day.lastIndexOf(':')) : '';
    const hdr = `<div class="ch-top dl-top"><div><div class="ch-top-k">${isPr ? prTag(day) : 'AUCTION DAILY #' + dayNo(day) + '<span class="dl-date"> | ' + esc(day) + '</span>'} | ${esc(TH.title)}</div><div class="ch-top-t">${st.done ? 'YOUR FIVE IS SET' : 'PLAYER ' + (st.i + 1) + ' OF ' + st.ids.length}</div></div><span class="ch-top-acts">${st.done ? '' : '<button type="button" class="btn btn-small" id="aucHelp" aria-label="How to play">RULES</button>'}<a class="btn btn-small" href="${isPr ? '#/daily/practice' : '#/daily'}">BACK</a></span></div>`;
    if (st.done) {
      stopClock();
      countPlay(key, isPr ? 'practice' : 'daily', TH.key || prKey, TH.title);
      const five = st.won[0].map(id => byId[id]), score = UI.ranked.lineupScore(five), houseFive = st.won[1].map(id => byId[id]), hs = UI.ranked.lineupScore(houseFive);
      const perfectScore = dailyPerfect(era, day);
      const pct = score != null && perfectScore > 0 ? Math.min(100, 100 * score / perfectScore) : null;
      let nx = null; if (isPr) { SH.markPast(sd(day), pct); nx = SH.afterPast(prKey); }   // this past day is done: the next one leads
      app.innerHTML = `${hdr}
        <section class="rk-score">${fiveCards(five, true)}<small>YOUR LINEUP SCORE</small><b>${score == null ? '-' : score.toFixed(1)}</b>${pct == null ? '' : `<div class="rk-pct"><b>${pct.toFixed(1)}%</b> OF A PERFECT FIVE</div>`}${!isPr && beatLine(day, pct) ? '<div class="dy-beat-res">' + esc(beatLine(day, pct)) + '</div>' : ''}<div class="rk-streak" id="rkStreak"></div><div class="rk-tier on rk-tier-pg" id="rkTierPg"></div><div class="rk-std" id="rkReach"></div><div class="rk-std" id="rkStd"></div><span class="muted">The house scored ${hs == null ? '-' : hs.toFixed(1)}. ${score != null && hs != null ? (score > hs ? 'You beat the house.' : score < hs ? 'The house won this one.' : 'A tie.') : ''}</span></section>
        <div class="ch-go dl-go">${isPr ? `<a class="btn btn-gold btn-big" href="${esc(nx.href)}">${esc(nx.label)}</a><a class="btn" href="${esc(nx.again)}">PLAY AGAIN</a><a class="btn" href="#/daily/practice">ARCHIVE</a>` : `${pct == null ? '' : '<button type="button" class="btn btn-gold btn-big" id="dlShare">SEND TO FRIENDS</button>'}${UI.mantle.next('btn btn-nx')}<a class="btn" href="#/daily">SEE THE BOARD</a>`}</div>
        <details class="rk-det rk-house dv-b"><summary>WHAT EACH PLAYER COST, AND THE HOUSE'S FIVE</summary><div class="vs-sides vs-compact">${sideBox(0, 'YOU')}${sideBox(1, 'THE HOUSE')}</div></details>
        <div id="rkSub" class="rkn"><span class="muted">Sending your score...</span></div>
        <div id="rkFr" class="dv-c"></div>
        ${!isPr && pct != null ? sqKey(five.map(ovrOf)) : ''}${phoneTabs([['a', 'RESULT'], ['b', 'PRICES']].concat(!isPr && UI.profile.signedIn() ? [['c', 'FRIENDS']] : []))}`; oneScreen(app);
      const dsh = UI.$('#dlShare', app);
      const doShare = () => shareDaily(day, dailyShareText(day, TH.title, five.map(ovrOf), pct));
      if (dsh) dsh.addEventListener('click', () => sharePage(dsh, doShare));
        if (pct != null) resultPop({ app, era, day, TH, five, score, pct, byId, doShare });   // the result pops up with the share button every time this screen opens
      const paintStreak = () => { const sk = UI.$('#rkStreak', app), n = streakNow(); if (sk && n.n) sk.innerHTML = '<b>' + n.n + '</b> DAY DAILY STREAK' + (n.best > n.n ? ' | BEST ' + n.best : ''); };
      paintStreak();
      const showStd = async () => {   // where you finished and the average, once the score is on the board
        if (isPr || !UI.profile.signedIn()) return;
        let t = null; try { t = await UI.profile.rpc('daily_stats', { p_day: day }); } catch (e) { return; }
        keepRank(day, t);
        if (!t || !t.rank) return;
        const beat = t.played > 1 ? Math.round(100 * t.below / (t.played - 1)) : null, avg = t.avg_pct != null ? f1(t.avg_pct) + '%' : f1(t.avg_score);
        const line = '#' + t.rank + ' OF ' + t.played + (beat != null ? ' | YOU BEAT ' + beat + '% OF PLAYERS' : '') + ' | AVERAGE ' + avg;
        const a = UI.$('#rkStd', app), b = document.getElementById('popStd'); if (a) a.textContent = line; if (b) b.textContent = line;
      };
      const showFives = async () => {
        const el = UI.$('#rkFr', app); if (!el) return;
        const r = await friendFives(day, perfectScore);
        if (!el.isConnected || !r) return;
        const others = r.list.filter(x => x.username !== r.me);
        el.innerHTML = `<h2 class="dy-h">FRIENDS' FIVES</h2>` + (others.length ? fivesHtml(r.list, perfectScore, r.me) : `<p class="muted">${r.friends ? 'None of your friends have played today yet. Check back later.' : 'Add friends from their profiles to compare fives.'}</p>`);
      };
      const sub = UI.$('#rkSub', app);
      if (isPr) { sub.innerHTML = '<b>PRACTICE.</b> <span class="muted">Not on the board, no streak.</span>'; return; }
      const lineupNow = () => ({ names: five.map(p => p.name), seasons: five.map(p => p.season || null), ovrs: five.map(ovrOf), prices: st.won[0].map(id => (st.log.filter(x => x.id === id && x.side === 0)[0] || {}).price || 0), score, era });
      if (!UI.profile.signedIn()) {   // anyone can play; an account only puts the score on the board
        sub.innerHTML = '<b>YOUR SCORE IS SAVED ON THIS DEVICE.</b> <span class="muted">Sign in to put it on the board.</span><button type="button" class="btn btn-gold" data-pf="open">SIGN IN</button>';
        UI.profile.wire(app, () => dailyPage(app, era));
        sendGuest(day, score, pct, lineupNow()).then(async () => {
          let t = null; try { t = await UI.profile.rpc('daily_stats', { p_day: day }); } catch (e) { return; }
          if (!t || !t.played) return;
          const line = t.played + ' PLAYED TODAY | AVERAGE ' + (t.avg_pct != null ? f1(t.avg_pct) + '%' : f1(t.avg_score)), a = UI.$('#rkStd', app), b2 = document.getElementById('popStd');
          if (a) a.textContent = line; if (b2) b2.textContent = line;
        });
        return;
      }
      const cur = ls.get(key, {});
      if (cur.sent) { sub.innerHTML = `<b>SCORE SENT.</b> <span class="muted">One try a day for each era.</span>`; showStd(); showFives(); return; }
      UI.profile.rpc('submit_daily', { p_day: day, p_era: era, p_score: score, p_lineup: lineupNow(), p_pct: pct == null ? null : Math.round(pct * 100) / 100 })
        .then(ok => { claimGuest(day); streakBump(day); paintStreak(); ls.set(key, Object.assign(cur, { st, fin: true, sent: true, score })); sub.innerHTML = ok ? '<b>SCORE SENT.</b> <span class="muted">You are on today\'s board.</span>' : '<b>ALREADY ON THE BOARD.</b> <span class="muted">One score a day for each era.</span>'; showStd(); showFives(); })
        .catch(e => { sub.innerHTML = '<span class="rk-err">' + esc(failMsg(e)) + '</span>'; });
      return;
    }
    const cur = byId[st.ids[st.i]], mine = st.turn === 0, canRaise = C.aucCanRaise(st, 0), left = st.ids.length - st.i - 1;
    const min = st.price + A.raise, max = C.aucMax(st, 0);
    if (DB.i !== st.i || DB.price !== st.price || DB.amt < min || DB.amt > max) { DB.i = st.i; DB.price = st.price; DB.amt = min; }
    const fx = UI.auc.fx(st);
    const side = (i, cls, name) => UI.auc.side({ i, cls, name, main: i === 0, turn: st.turn === i, holds: st.holder === i, cash: A.budget - st.spent[i], per, fx, note: i === 0 && per - st.won[0].length > 1 ? 'Keep $1 for each open spot' : '',
      won: st.won[i].map(id => { const p = byId[id], x = st.log.filter(l => l.id === id)[0]; return { p, price: x ? x.price : 0, ovr: p ? ovrOf(p) : null, col: UI.auc.col(p), year: p && p.season }; }) });
    if (!st.until) st.until = Date.now() + DAILY_CLOCK * 1000;
    const quick = [A.raise, 2, 5].filter((v, k, a2) => a2.indexOf(v) === k && v >= A.raise).map(v => ({ to: v, label: '+' + money(v) })).filter(x => st.price + x.to <= max);
    app.innerHTML = `${hdr}
      <div class="auc ax t${st.turn}">${side(0, 'l', 'YOU')}
        <main class="auc-stage">
          ${mine ? '<div class="auc-turn s0 me">YOUR TURN: BID OR PASS</div>' : `<div class="auc-turn s1 auc-think${st.holder === 0 && st.price === A.start ? ' long' : ''}">${st.holder === 0 && st.price === A.start ? 'YOU OPEN AT ' + money(st.price) + '. ' : ''}THE HOUSE IS THINKING...</div>`}
          ${UI.auc.card({ p: cur, col: UI.auc.col(cur), ovr: cur.ovr, year: cur.season, team: C.teamNick(cur.season, cur.from || cur.team), hold: st.holder, holdK: st.holder === 0 ? 'YOU HOLD' : 'THE HOUSE HOLDS', price: st.price, timer: UI.timerBar(st.until, DAILY_CLOCK), idle: !mine, fx })}
          ${mine && !canRaise ? `<div class="auc-bid"><div class="auc-broke"><b>YOU CAN'T TOP ${money(st.price)}</b><span>You have ${money(A.budget - st.spent[0])}${per - st.won[0].length > 1 ? ' and must keep ' + money((per - st.won[0].length - 1) * A.start) + ' for your other open spots' : ''}, so the most you can bid is ${money(Math.max(0, max))}.</span></div><div class="auc-go"><button type="button" class="btn btn-big" disabled>BID<small>can't top ${money(st.price)}</small></button><button type="button" class="btn btn-gold btn-big" id="aucPass">PASS<small>${st.holder === 0 ? 'You get him' : 'The house gets him'} for ${money(st.price)}</small></button></div></div>` : `
          <div class="auc-bid"><div class="auc-step"><button type="button" class="btn" id="aucDown"${!mine || DB.amt - A.raise < min ? ' disabled' : ''}>&minus;</button><div class="auc-amt"><small>YOUR BID</small><b>${money(DB.amt)}</b></div><button type="button" class="btn" id="aucUp"${!mine || DB.amt + A.raise > max ? ' disabled' : ''}>+</button></div>
            <div class="auc-chips">${quick.map(x => `<button type="button" class="ch-chip" data-add="${x.to}"${mine ? '' : ' disabled'}>${x.label}</button>`).join('')}<button type="button" class="ch-chip" data-to="${max}"${mine && canRaise ? '' : ' disabled'}>ALL IN ${money(max)}</button></div>
            <div class="auc-go"><button type="button" class="btn btn-gold btn-big" id="aucRaise"${mine && canRaise ? '' : ' disabled'}>BID ${money(DB.amt)}</button><button type="button" class="btn btn-big" id="aucPass"${mine ? '' : ' disabled'}>PASS<small>${st.holder === 0 ? 'You get him' : 'The house gets him'} for ${money(st.price)}</small></button></div></div>`}
          <div class="auc-dots">${st.ids.map((id, k) => `<i class="${k < st.i ? 'sold' : k === st.i ? 'now' : ''}"></i>`).join('')}</div>
        </main>${side(1, 'r', 'THE HOUSE')}</div>`; oneScreen(app);
    const go = (a, to) => {
      const before = st.log.length;
      if (!C.auctionAct(st, 0, a, to)) return;
      st.until = Date.now() + DAILY_CLOCK * 1000; save(st.done); stopClock();
      soldChain(st, st.log.slice(before), byId, () => draw(app, era, day, st, byId, key, house, save));
    };
    const setAmt = v => { DB.amt = Math.max(min, Math.min(max, Math.round(v))); draw(app, era, day, st, byId, key, house, save); };
    const dn = UI.$('#aucDown', app); if (dn) dn.addEventListener('click', () => setAmt(DB.amt - A.raise));
    const up = UI.$('#aucUp', app); if (up) up.addEventListener('click', () => setAmt(DB.amt + A.raise));
    app.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => setAmt(+b.dataset.to)));
    app.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => setAmt(DB.amt + +b.dataset.add)));
    const r = UI.$('#aucRaise', app); if (r) r.addEventListener('click', () => go('raise', DB.amt));
    const p = UI.$('#aucPass', app); if (p) p.addEventListener('click', () => go('pass'));
    const hp = UI.$('#aucHelp', app); if (hp) hp.addEventListener('click', () => { stopClock(); const left = st.until - Date.now(); DRAWN++; UI.ranked.dailyTour(() => { st.until = Date.now() + Math.max(3000, left); draw(app, era, day, st, byId, key, house, save); }); });
    stopClock();
    const here = () => drawn === DRAWN && app.contains(stage) && /^#\/daily/.test(location.hash), stage = UI.$('.auc-stage', app), face = UI.$('.auc-card img', app);
    if (face) face.loading = 'eager';
    const fresh = LOT.st !== st || LOT.i !== st.i;
    if (fresh) LOT = { st, i: st.i, at: 0 };
    const lot = LOT;
    if (!mine) {   // the house answers from this screen, once the player has been up long enough to see
      faceReady(face, 4000).then(() => {
        if (!here()) return;
        if (!lot.at) lot.at = Date.now();
        setTimeout(() => {
          if (!here()) return;
          const before = st.log.length;
          house(); st.until = Date.now() + DAILY_CLOCK * 1000; save(st.done);
          soldChain(st, st.log.slice(before), byId, () => draw(app, era, day, st, byId, key, house, save));
        }, Math.max(700 + Math.random() * 800, lot.at + LOOK_MS - Date.now()));
      });
      return;
    }
    if (fresh) { const left = st.until - Date.now(); faceReady(face, 4000).then(() => { lot.at = Date.now(); if (here()) st.until = Date.now() + left; }); }   // your clock starts when his photo is up
    // the shot clock: out of time means you pass
    CLOCK = setInterval(() => {
      const el = UI.$('#vsTimer', app);
      if (!el || !/^#\/daily/.test(location.hash)) { stopClock(); return; }
      const lf = st.until - Date.now();
      el.querySelector('span').textContent = Math.max(0, Math.ceil(lf / 1000));
      el.querySelector('i').style.setProperty('--w', Math.max(0, Math.min(100, 100 * lf / (DAILY_CLOCK * 1000))) + '%');
      el.classList.toggle('low', lf < 8000); el.classList.toggle('last', lf < 5000);
      if (lf <= 0 && mine) { stopClock(); UI.toast('Time. You pass.'); go('pass'); }
    }, 250);
  }
  const DB = { i: -1, price: -1, amt: 0 };
  const DAILY_CLOCK = 24;
  let CLOCK = null;
  function stopClock() { if (CLOCK) { clearInterval(CLOCK); CLOCK = null; } }

  // ---------- #/me ----------
  async function mePage(app) {
    stopRefresh();
    if (!UI.profile.signedIn()) { app.innerHTML = `<section class="ch-hero"><h1 class="ch-hero-t">YOUR PROFILE</h1></section>${signInBox('SEE YOUR PROFILE')}<div class="me-why"><div><h3>YOUR STREAKS</h3><p>The Auction Daily and Mantle, the same on every device.</p></div><div><h3>YOUR GAMES</h3><p>Budget Ball seasons and Vault cards, saved for you.</p></div><div><h3>YOUR RANK</h3><p>Ranked results, rivals and the leaderboard.</p></div><div><h3>YOUR FRIENDS</h3><p>See who is online and send an invite.</p></div></div>`; UI.profile.wire(app, () => mePage(app)); return; }
    app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING YOUR PROFILE...</div></section>';
    try {
      const c = await UI.profile.client(), id = UI.profile.userId();
      if (!c || !id) throw new Error('Could not reach the account service.');
      const row = await myRow();
      let ser = await c.from('series').select('key,p1,p2,w1,w2,d1,d2,era,style,ranked,created_at').order('created_at', { ascending: false }).limit(300);
      if (ser.error) ser = await c.from('series').select('p1,p2,w1,w2,era,style,ranked,created_at').order('created_at', { ascending: false }).limit(300);   // before the rating change columns exist
      let rat = await c.from('ratings').select('era,rating,peak,games,wins,losses').eq('user_id', id);
      if (rat.error) rat = await c.from('ratings').select('era,rating,games,wins,losses').eq('user_id', id);   // before the peak column exists
      const riv = await c.from('rivalries').select('a,b,a_wins,b_wins,last_at');
      const rep = await c.from('series_reports').select('key,lineup').order('created_at', { ascending: false }).limit(500);   // your own reports: the lineups you drafted
      const missing = [ser, rat, riv].find(x => x.error);
      if (missing) throw missing.error;
      const games = (ser.data || []).map(s => ({ won: (s.p1 === id ? s.w1 > s.w2 : s.w2 > s.w1), era: s.era, at: s.created_at, ranked: s.ranked }));
      const W = games.filter(g => g.won).length, L = games.length - W;
      let streak = 0; for (const g of games) { if (g.won === games[0].won) streak++; else break; }
      const count = {}; games.forEach(g => { const k = favKey(g.era); count[k] = (count[k] || 0) + 1; });
      const auto = Object.keys(count).sort((a, b) => count[b] - count[a])[0] || null;
      const fav = favKey(row.fav_era) || auto;
      const oppIds = [...new Set((riv.data || []).map(r => (r.a === id ? r.b : r.a)).concat((ser.data || []).map(x => (x.p1 === id ? x.p2 : x.p1))))];
      const names = {};
      if (oppIds.length) { const p = await c.from('profiles').select('id,username').in('id', oppIds); (p.data || []).forEach(x => { names[x.id] = x.username; }); }
      const rivals = (riv.data || []).map(r => ({ name: names[r.a === id ? r.b : r.a] || '?', me: r.a === id ? r.a_wins : r.b_wins, them: r.a === id ? r.b_wins : r.a_wins, at: r.last_at })).sort((x, y) => (y.me + y.them) - (x.me + x.them));
      const allRow = (rat.data || []).find(r => r.era === 'ALL'), curRating = allRow ? allRow.rating : 1200, peakRating = Math.max(curRating, ...(rat.data || []).map(r => r.peak || 0));
      let myDaily = null;
      try { const pp = await UI.profile.rpc('public_profile', { p_name: row.username || UI.profile.account() }); myDaily = pp && pp.daily; } catch (e) { /* before the latest SQL */ }
      let avatar = null;
      try { const av = await c.from('profiles').select('avatar').eq('id', id).maybeSingle(); avatar = av.data && av.data.avatar || null; } catch (e) { /* the column arrives with the SQL */ }
      const bl = row.best_lineup, tally = {};
      (rep.data || []).forEach(x => { const l = x.lineup; if (!l || !Array.isArray(l.names)) return; l.names.forEach((n, k) => { const se = l.seasons && l.seasons[k] || 0, key = n + '|' + se; tally[key] = (tally[key] || 0) + 1; }); });
      const most = Object.keys(tally).map(k => { const [n, se] = k.split('|'); return { n, se: +se, c: tally[k] }; }).sort((x, y) => y.c - x.c || x.n.localeCompare(y.n)).slice(0, 5);
      const yr = se => (se ? "'" + String(se - 1).slice(2) + "-'" + String(se).slice(2) : '');
      const vaultHtml = await vaultBlock(row.username || UI.profile.account());
      app.innerHTML = `<div class="pf-head"><button type="button" class="pf-avbtn" id="avOpen" aria-label="Change profile picture">${avatarHtml(avatar, row.username || UI.profile.account(), 72, curRating)}<span class="pf-avhov"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><small>CHANGE</small></span></button><section class="ch-hero"><div class="ch-hero-k">PROFILE</div><h1 class="ch-hero-t">${esc(row.username || UI.profile.account()).toUpperCase()}</h1>
          <p class="ch-hero-p">${games.length ? W + '-' + L + ' in Head to Head series' + (streak > 1 ? ', ' + streak + ' ' + (games[0].won ? 'wins' : 'losses') + ' in a row' : '') + '.' : 'No series on your account yet. Play a friend in Head to Head while you are both signed in.'}</p></section></div>
        <div class="rk-avpanel" id="avPanel" hidden><div class="rk-avbox"><div class="rk-avtop"><b>PROFILE PICTURE</b><button type="button" class="btn btn-small" id="avClose">CLOSE</button></div>
          <div class="ch-step-k">RANK ICONS</div>
          <div class="pf-picks"><button type="button" class="pf-pick wide${!avatar || avatar === 'rank:auto' ? ' on' : ''}" data-av="rank:auto">${iconSvg(tierOf(curRating), 38)}<small>MY RANK</small></button>${TIERS.map(t => { const lock = t.floor > peakRating; return `<button type="button" class="pf-pick${avatar === 'rank:' + t.name ? ' on' : ''}${lock ? ' lock' : ''}" data-av="rank:${esc(t.name)}"${lock ? ' disabled' : ''} title="${esc(t.name)}${lock ? ' (reach ' + t.floor + ' to unlock)' : ''}">${iconSvg(t, 38)}</button>`; }).join('')}</div>
          <div class="ch-step-k">TEAM LOGOS</div>
          <div class="pf-picks">${AVT.map(t => `<button type="button" class="pf-pick${avatar === t.abbr ? ' on' : ''}" data-av="${esc(t.abbr)}" title="${esc(t.city + ' ' + t.name)}">${UI.logoFor(t, 38)}</button>`).join('')}</div>
          <span class="pf-msg" id="avMsg"></span></div></div>
        <nav class="pf-tabs" id="pfTabs"><button type="button" data-t="daily" class="on">DAILY</button><button type="button" data-t="vault">VAULT</button><button type="button" data-t="h2h">HEAD TO HEAD</button><button type="button" data-t="set">SETTINGS</button></nav>
        <div class="pf-tab" data-p="daily">${dailyBlock(myDaily)}</div>
        <div class="pf-tab" data-p="vault" hidden>${vaultHtml || '<p class="muted">No Vault yet.</p>'}</div>
        <div class="pf-tab" data-p="h2h" hidden>
        ${rat.data && rat.data.length ? h2hSummary(rat.data, allRow, curRating, peakRating) : ''}
        ${(ser.data || []).length ? `<div class="ch-step"><div class="ch-step-k">MATCH HISTORY</div><div class="hist-l">${(ser.data || []).slice(0, 15).map((x, hi) => {
          const mine = x.p1 === id, mw = mine ? x.w1 : x.w2, tw = mine ? x.w2 : x.w1, won = mw > tw, dd = mine ? x.d1 : x.d2, who = names[mine ? x.p2 : x.p1] || '?';
          const lu = ((rep.data || []).find(r => r.key && r.key === x.key) || {}).lineup;
          return `<details class="hist${hi >= 5 ? ' more' : ''}"><summary><span class="hist-r ${won ? 'w' : 'l'}">${won ? 'W' : 'L'}</span><b>${mw}-${tw}</b><span class="hist-v">${UI.userLink(who)}</span>${x.ranked ? '' : '<span class="rk-tag dim">CASUAL</span>'}${dd != null ? `<span class="hist-d ${dd >= 0 ? 'w' : 'l'}">${dd > 0 ? '+' : ''}${dd}</span>` : ''}<small>${esc(String(x.created_at || '').slice(0, 10))}</small></summary>${lu && Array.isArray(lu.names) ? `<p class="muted">${esc(lu.names.join(', '))}</p>` : '<p class="muted">No lineup saved for this one.</p>'}</details>`;
        }).join('')}</div>${(ser.data || []).length > 5 ? '<button type="button" class="btn btn-small pf-more" data-more="hist-l">SHOW MORE</button>' : ''}</div>` : ''}
        <div class="ch-step"><div class="ch-step-k">RIVALRIES</div>${rivals.length ? `<div class="pf-riv">${rivals.map((r, ri) => `<div class="pf-riv-r${ri >= 3 ? ' more' : ''}"><span>${UI.userLink(r.name)}</span><b>${r.me}-${r.them}</b><small>${r.me > r.them ? 'YOU LEAD' : r.me < r.them ? 'THEY LEAD' : 'TIED'}</small></div>`).join('')}</div>${rivals.length > 3 ? '<button type="button" class="btn btn-small pf-more" data-more="pf-riv">SHOW MORE</button>' : ''}` : '<p class="muted">Your rivalries show up here: one record for each friend you play, and one series counts for each draft.</p>'}</div>
        </div>
        <div class="pf-tab" data-p="set" hidden>
        <details class="rk-det" open><summary>ABOUT YOU</summary><div class="ch-step">
          <label class="field"><span>REGION (FOR THE REGION BOARDS)</span><select id="meRegion">${regionOpts(row.region)}</select></label>
          <label class="field"><span>FAVORITE ERA</span><select id="meFav"><option value="">${auto ? 'THE ERA I PLAY MOST (' + esc(eraName(auto)) + ')' : 'THE ERA I PLAY MOST'}</option>${favOpts(favKey(row.fav_era) || '___')}</select></label>
          <small class="muted">Region is only what you pick. Nothing reads your location.</small>
          <div class="ch-go"><button type="button" class="btn btn-gold" id="meSave">SAVE</button><span class="pf-msg" id="meMsg"></span></div></div></details>
        </div>
        <div class="ch-go"><a class="btn btn-gold" href="#/ranked">RANKED</a><a class="btn" href="#/challenge/vs">HEAD TO HEAD</a></div>`;
      const tabs = app.querySelectorAll('#pfTabs button');
      const showTab = t => { tabs.forEach(x => x.classList.toggle('on', x.dataset.t === t)); app.querySelectorAll('.pf-tab').forEach(x => { x.hidden = x.dataset.p !== t; }); try { sessionStorage.pfTab = t; } catch (e) { /* private mode */ } };
      tabs.forEach(x => x.addEventListener('click', () => showTab(x.dataset.t)));
      try { if (sessionStorage.pfTab) showTab(sessionStorage.pfTab); } catch (e) { /* private mode */ }
      fillHist(app, row.username || UI.profile.account());
      app.querySelectorAll('.pf-more').forEach(b => b.addEventListener('click', () => { const st = b.closest('.ch-step'); const o = st.classList.toggle('open'); b.textContent = o ? 'SHOW LESS' : 'SHOW MORE'; }));
      const setAv = async v => {
        const m = UI.$('#avMsg', app); if (m) m.textContent = 'Saving...';
        const u = await c.from('profiles').update({ avatar: v }).eq('id', id);
        if (u.error) { if (m) { m.textContent = /avatar|schema cache|column/i.test(u.error.message || '') ? 'Run the latest SQL first, then this works.' : failMsg(u.error); m.className = 'pf-msg bad'; } return; }
        mePage(app);
      };
      app.querySelectorAll('[data-av]').forEach(b => b.addEventListener('click', () => setAv(b.dataset.av)));
      const avP = UI.$('#avPanel', app), avShut = () => { avP.hidden = true; };
      UI.$('#avOpen', app).addEventListener('click', () => { avP.hidden = false; });
      UI.$('#avClose', app).addEventListener('click', avShut);
      avP.addEventListener('click', e => { if (e.target === avP) avShut(); });
      const save = UI.$('#meSave', app), msg = UI.$('#meMsg', app);
      save.addEventListener('click', async () => {
        save.disabled = true; msg.textContent = 'Saving...';
        const u = await c.from('profiles').update({ region: UI.$('#meRegion', app).value || null, fav_era: UI.$('#meFav', app).value || null }).eq('id', id);
        msg.textContent = u.error ? failMsg(u.error) : 'Saved.'; msg.className = 'pf-msg' + (u.error ? ' bad' : ''); save.disabled = false;
      });
    } catch (e) { app.innerHTML = `<section class="ch-hero"><h1 class="ch-hero-t">YOUR PROFILE</h1></section><p class="rk-err">${esc(failMsg(e))}</p>`; }
  }

  // ---------- #/ranked/find/ERA: a ranked match with no code ----------
  let FIND = null;
  function stopFind() { if (FIND) { clearInterval(FIND.t); clearInterval(FIND.t2); FIND = null; } }
  function findPage(app, era) {
    stopFind(); stopRefresh();
    era = ERAS.indexOf(era) >= 0 ? era : 'ALL';
    if (!UI.profile.signedIn()) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">RANKED MATCH | ${esc(eraName(era))}</div><h1 class="ch-hero-t">SIGN IN FIRST</h1></section>${signInBox('PLAY RANKED')}<div class="ch-go"><a class="btn" href="#/ranked">BACK</a></div>`; UI.profile.wire(app, () => findPage(app, era)); return; }
    if (!UI.vsQuick) { app.innerHTML = '<p class="rk-err">Head to Head did not load.</p>'; return; }
    app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">RANKED MATCH | ${esc(eraName(era))}</div><h1 class="ch-hero-t" id="fgT">LOOKING FOR AN OPPONENT</h1>
        <p class="ch-hero-p" id="fgP">Stay here. You are paired as soon as someone searches.</p></section>
      <div class="ch-load"><div class="ch-spin-ring"></div></div>
      <p class="center rk-wait" id="fgInfo"></p>
      <div class="ch-go"><button type="button" class="btn" id="fgCancel">CANCEL</button></div>`;
    const me = UI.profile.account(), st0 = UI.vsQuick.status();
    if (st0.role) UI.vsQuick.leave();
    const F = FIND = { era, joinedAt: 0, t: null, t2: null, busy: false, rating: null, start: Date.now(), others: null, countAt: 0 };
    const WAITS = 'a13-rk-waits', waits = () => { try { return JSON.parse(localStorage.getItem(WAITS) || '[]'); } catch (e) { return []; } };
    const mmss = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
    const paint = () => {   // how long you have been looking, how many others are, and how long it usually takes
      const el = UI.$('#fgInfo', app); if (!el || FIND !== F) return;
      const w = waits(), avg = w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length / 1000) : 0;
      el.innerHTML = 'WAITING <b>' + mmss(Date.now() - F.start) + '</b>' + (F.others == null ? '' : ' | <b>' + F.others + '</b> OTHER' + (F.others === 1 ? '' : 'S') + ' SEARCHING NOW') + (F.win == null ? '' : F.win === Infinity ? ' | <b>ANY RATING</b>' : ' | WITHIN <b>' + F.win + '</b> RATING POINTS') + (avg ? ' | USUALLY ABOUT <b>' + (avg < 60 ? avg + ' SEC' : Math.round(avg / 60) + ' MIN') + '</b>' : ' | NO ESTIMATE YET');
    };
    F.t2 = setInterval(paint, 1000); paint();
    const say = (t, p) => { const a = UI.$('#fgT', app), b = UI.$('#fgP', app); if (a) a.textContent = t; if (b && p) b.textContent = p; };
    UI.$('#fgCancel', app).addEventListener('click', () => { stopFind(); UI.vsQuick.leave(); location.hash = '#/ranked'; });
    const tick = async () => {
      if (FIND !== F || F.busy) return;
      if (!/^#\/ranked\/find/.test(location.hash)) { stopFind(); return; }
      F.busy = true;
      try {
        const st = UI.vsQuick.status();
        if (st.status === 'connected') { try { const w = waits(); w.push(Date.now() - F.start); localStorage.setItem(WAITS, JSON.stringify(w.slice(-8))); } catch (e) { /* private mode */ } stopFind(); location.hash = UI.vsQuick.target(); return; }
        UI.profile.rpc('queue_ping').catch(() => {});   // counts you as searching
        if (!F.warm) { F.warm = 1; prefetch(me); }
        if (Date.now() - F.countAt > 6000) { F.countAt = Date.now(); UI.profile.rpc('online_counts').then(d => { if (d) F.others = Math.max(0, (d.searching || 0) - 1); }).catch(() => {}); }
        const rows = await UI.profile.rpc('lobby_list');
        const cand = [];
        const all = (rows || []).filter(r => r.ranked && r.era === era && r.host_name !== me);
        for (const r of all) { if (!(await playedBefore(r.host_name))) cand.push(r); }   // new opponents first
        if (!cand.length) all.forEach(r => cand.push(r));   // nobody new is searching: you both searched, so a rematch is fine
        if (F.rating == null) { try { F.rating = (await ratingNow(era)).rating; } catch (e) { F.rating = 1200; } }
        all.slice(0, 4).forEach(r => prefetch(r.host_name));   // their cards are ready before the match
        const waited = Date.now() - F.start, win = waited > 60000 ? Infinity : 150 + 100 * Math.floor(waited / 10000);   // starts within 150 rating points and widens every ten seconds; after a minute anyone will do
        F.win = win;
        cand.sort((a, b) => Math.abs((a.rating || 1200) - F.rating) - Math.abs((b.rating || 1200) - F.rating));   // whoever is online, the closest rating first
        for (let i = cand.length - 1; i >= 0; i--) if (Math.abs((cand[i].rating || 1200) - F.rating) > win) cand.splice(i, 1);   // outside the window for now
        if (!st.role) {
          if (cand[0]) { UI.vsQuick.join(cand[0].code, era); F.joinedAt = Date.now(); say('OPPONENT FOUND.', 'Connecting to ' + cand[0].host_name + '...'); }
          else { UI.vsQuick.host(era); say('WAITING FOR AN OPPONENT.', 'Stay here. You are paired as soon as someone searches.'); }
        } else if (st.role === 'host' && st.status === 'waiting') {
          const other = cand.filter(r => r.code < st.code)[0];   // two people searching at once: the lower room code is the one that stays
          if (other) { UI.vsQuick.leave(); UI.vsQuick.join(other.code, era); F.joinedAt = Date.now(); say('OPPONENT FOUND.', 'Connecting to ' + other.host_name + '...'); }
        } else if (st.role === 'guest' && F.joinedAt && Date.now() - F.joinedAt > 25000) {
          UI.vsQuick.leave(); F.joinedAt = 0; say('LOOKING FOR AN OPPONENT.', 'That room did not answer. Looking again...');
        }
      } catch (e) { say('COULD NOT SEARCH.', failMsg(e)); stopFind(); }
      F.busy = false;
    };
    F.t = setInterval(tick, 2000);
    tick();
  }

  // ---------- The Vault on a profile: the saved five, board rank, cards, sets and badges ----------
  async function vaultBlock(name) {
    try {
      const v = await UI.profile.rpc('vault_profile', { p_name: name });
      if (!v) return '';
      if ((v.five || []).length && UI.vaultLoad) { try { await UI.vaultLoad(); } catch (e) { /* chips below */ } }
      const VT = ['BRONZE', 'SILVER', 'GOLD', 'EMERALD', 'SAPPHIRE', 'RUBY', 'AMETHYST', 'DIAMOND', 'PINK DIAMOND', 'GALAXY'];
      const rank = VT[Math.floor((v.step || 0) / 3)] + ' ' + ['I', 'II', 'III'][(v.step || 0) % 3];
      const five = UI.vaultCard && window.VAULT_CARDS && (v.five || []).length ? `<div class="pf-five">${v.five.map(c => UI.vaultCard(c, { small: true })).join('')}</div>` : (v.five || []).map(c => `<span>${esc(c.name)} <small>${esc(VT[c.tier] || '')}</small></span>`).join('');
      return `<div class="ch-step"><div class="ch-step-k">THE VAULT</div>
        <div class="rk-cards"><div class="rk-card rk-rank vt${Math.floor((v.step || 0) / 3)}"><small>BOARD RANK</small><span class="vx-shield pf-shield"><svg viewBox="0 0 64 74"><defs><linearGradient id="pfSg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--t1)"/><stop offset="1" stop-color="var(--t2)"/></linearGradient></defs><path d="M32 3 59 13v26c0 18-12 28-27 32C17 67 5 57 5 39V13z" fill="url(#pfSg)" stroke="var(--t1)" stroke-width="3"/><path d="M32 10 52 18v21c0 13-8 21-20 25-12-4-20-12-20-25V18z" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/></svg><b>${['I', 'II', 'III'][(v.step || 0) % 3]}</b></span><em class="pf-tier">${esc(VT[Math.floor((v.step || 0) / 3)])}</em></div><div class="rk-card"><small>CARDS</small><b>${v.cards || 0}</b></div><div class="rk-card"><small>SETS</small><b>${(v.sets || []).length}</b></div><div class="rk-card"><small>BADGES</small><b>${(v.sets || []).length + (v.badges || []).length}</b></div></div>
        ${five ? (UI.vaultCard && window.VAULT_CARDS ? five : `<p class="rk-lineup">${five}</p>`) + `<small class="muted">Best five | ${v.strength || 0} power</small>` : ''}</div>`;
    } catch (e) { return ''; }
  }

  // ---------- #/u/NAME: another player's profile ----------
  async function userPage(app, name) {
    stopRefresh(); stopFind();
    if (!name) { location.hash = '#/ranked'; return; }
    app.innerHTML = '<section class="ch-load"><div class="ch-spin-ring"></div><div>LOADING ' + esc(name.toUpperCase()) + '...</div></section>';
    try {
      const d = await UI.profile.rpc('public_profile', { p_name: name });
      if (!d) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">PROFILE</div><h1 class="ch-hero-t">${esc(name.toUpperCase())}</h1></section><div class="rkn"><b>${esc(name.toUpperCase())} IS A GUEST.</b><span class="muted">Guests play with a room code and a name, so they have no profile, no ladder rating and no friends list. They can make an account any time.</span></div><div class="ch-go"><a class="btn" href="#/ranked">RANKED</a><a class="btn" href="#/me">MY PROFILE</a></div>`; return; }
      if (d.self) { location.replace('#/me'); return; }
      const fav = favKey(d.fav_era || d.auto_era), bl = d.best_lineup, yr = se => (se ? "'" + String(se - 1).slice(2) + "-'" + String(se).slice(2) : '');
      const total = d.wins + d.losses, signed = UI.profile.signedIn();
      const fr = !signed ? '' : d.friend === 'friends' ? '<span class="vs-fr ok">&#10003; YOU ARE FRIENDS</span><button type="button" class="btn btn-small" id="uRm">UNFRIEND</button>' : d.friend === 'sent' ? '<span class="muted">REQUEST SENT</span><button type="button" class="btn btn-small" id="uRm">CANCEL REQUEST</button>' : `<button type="button" class="btn btn-gold" id="uAdd">${d.friend === 'incoming' ? 'ACCEPT FRIEND REQUEST' : 'ADD AS FRIEND'}</button>`;
      const vaultHtml = await vaultBlock(d.username);
      app.innerHTML = `<div class="pf-head">${avatarHtml(d.avatar, d.username, 72, ((d.ratings || []).find(r => r.era === 'ALL') || { rating: 1200 }).rating)}<section class="ch-hero"><div class="ch-hero-k">PROFILE${d.region ? ' | ' + esc(regionName(d.region).toUpperCase()) : ''}</div><h1 class="ch-hero-t">${esc(d.username).toUpperCase()}</h1>
          <p class="ch-hero-p">${total ? d.wins + '-' + d.losses + ' in Head to Head series.' : 'No series on this account yet.'}</p></section></div>
        ${fr ? `<div class="ch-go u-act">${fr}</div>` : ''}
        ${signed && !d.self ? `<details class="rk-det rk-report"><summary>REPORT THIS PLAYER</summary><div class="rk-report-b"><select id="rpWhy"><option>OFFENSIVE NAME OR PICTURE</option><option>CHEATING OR WIN TRADING</option><option>HARASSMENT</option><option>OTHER</option></select><button type="button" class="btn btn-small" id="rpSend">SEND REPORT</button><span class="pf-msg" id="rpMsg"></span></div></details>` : ''}
        <div class="rk-cards two"><div class="rk-card"><small>FRIENDS</small><b>${d.friends || 0}</b></div><div class="rk-card"><small>MUTUAL FRIENDS</small><b>${signed ? d.mutual_count || 0 : '-'}</b></div></div>
        ${d.mutual && d.mutual.length ? `<div class="ch-step"><div class="ch-step-k">FRIENDS YOU SHARE</div><p class="rk-lineup">${d.mutual.map(n => `<span>${UI.userLink(n)}</span>`).join('')}</p></div>` : ''}
        ${d.vs ? `<div class="ch-step"><div class="ch-step-k">YOU VS ${esc(d.username.toUpperCase())}</div><p class="rk-vs"><b>${d.vs.me}</b><span>-</span><b>${d.vs.them}</b></p><small class="muted">${d.vs.me > d.vs.them ? 'You lead the rivalry.' : d.vs.me < d.vs.them ? 'They lead the rivalry.' : 'Tied.'} One series counts for each draft.</small></div>` : ''}
        <nav class="pf-tabs" id="pfTabs"><button type="button" data-t="daily" class="on">DAILY</button><button type="button" data-t="vault">VAULT</button><button type="button" data-t="h2h">HEAD TO HEAD</button></nav>
        <div class="pf-tab" data-p="daily">${dailyBlock(d.daily)}</div>
        <div class="pf-tab" data-p="vault" hidden>${vaultHtml || '<p class="muted">No Vault yet.</p>'}</div>
        <div class="pf-tab" data-p="h2h" hidden>
        <div class="rk-cards two"><div class="rk-card"><small>RECORD</small><b>${d.wins}-${d.losses}</b></div></div>
        ${d.ratings && d.ratings.length ? `<div class="ch-step"><div class="ch-step-k">LADDER RATINGS</div>${specialist(d.ratings)}${table(['ERA', 'RATING', 'RANK', 'W-L'], d.ratings.map(r => [esc(eraName(r.era)), '<b>' + r.rating + '</b> ' + tierBadge(r.rating), '#' + r.rank + (r.of ? ' of ' + r.of : ''), wl(r.wins, r.losses)]), true)}</div>` : ''}
        </div>
        <div class="ch-go"><a class="btn" href="#/ranked">RANKED</a><a class="btn" href="#/me">MY PROFILE</a></div>`;
      fillHist(app, d.username);
      const tabs = app.querySelectorAll('#pfTabs button');
      tabs.forEach(x => x.addEventListener('click', () => { tabs.forEach(y => y.classList.toggle('on', y === x)); app.querySelectorAll('.pf-tab').forEach(y => { y.hidden = y.dataset.p !== x.dataset.t; }); }));
      const urm = UI.$('#uRm', app);
      if (urm) urm.addEventListener('click', async () => {   // two taps to unfriend (one to cancel a request)
        const unf = d.friend === 'friends';
        if (unf && !urm.dataset.sure) { urm.dataset.sure = '1'; urm.textContent = 'TAP AGAIN TO UNFRIEND'; setTimeout(() => { if (urm.isConnected) { delete urm.dataset.sure; urm.textContent = 'UNFRIEND'; } }, 4000); return; }
        urm.disabled = true;
        const ok = await UI.profile.removeFriend(d.username);
        UI.toast(ok ? (unf ? 'Unfriended ' + d.username + '.' : 'Request cancelled.') : 'Could not do that. Try again.', ok ? undefined : 'error');
        userPage(app, name);
      });
      const rps = UI.$('#rpSend', app);
      if (rps) rps.addEventListener('click', async () => {
        const m = UI.$('#rpMsg', app); rps.disabled = true; m.textContent = 'Sending...';
        try { const ok = await UI.profile.rpc('report_user', { p_name: d.username, p_reason: UI.$('#rpWhy', app).value }); m.textContent = ok ? 'Thanks. The report was sent.' : 'You already reported this player today.'; }
        catch (e) { m.textContent = failMsg(e); m.className = 'pf-msg bad'; }
      });
      const add = UI.$('#uAdd', app);
      if (add) add.addEventListener('click', () => { add.disabled = true; UI.profile.addFriend(d.username).then(st => { UI.toast(st === 'friends' ? 'You are now friends with ' + d.username + '.' : 'Friend request sent to ' + d.username + '.'); userPage(app, name); }).catch(() => { add.disabled = false; UI.toast('Could not send the request.', 'error'); }); });
    } catch (e) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">PROFILE</div><h1 class="ch-hero-t">${esc(name.toUpperCase())}</h1></section><p class="rk-err">${esc(failMsg(e))}</p>`; }
  }

  // the casual rooms list, shown on the Head to Head page: open games waiting for a second player (ranked searches are never listed)
  UI.ranked.casualRooms = function (box) {
    let t = null;
    const draw = async () => {
      if (!box.isConnected) { clearInterval(t); return; }
      try {
        const rows = ((await UI.profile.rpc('lobby_list')) || []).filter(r => !r.ranked), mine = UI.profile.account();
        box.innerHTML = '<div class="ts-start-k">CASUAL ROOMS</div><small class="muted">Casual: no rating, guests welcome.</small>' +
          (rows.length ? table(['HOST', 'ERA', 'STYLE', 'OPEN', ''], rows.map(r => [UI.userLink(r.host_name), esc(eraName(r.era)), esc(String(r.style).toUpperCase()), r.age == null ? '' : Math.floor(r.age / 60) + ':' + String(r.age % 60).padStart(2, '0'), r.host_name === mine ? '<span class="muted">YOU</span>' : `<a class="btn btn-small btn-gold" href="#/challenge/vs/join/${esc(r.code)}">JOIN</a>`]), true) : '<p class="muted">No open rooms. Host one and tick Open game.</p>');
      } catch (e) { box.innerHTML = ''; }
    };
    draw(); t = setInterval(draw, 10000);
  };

  // a ranked game you dropped out of: a banner on every page counts down the time left to get back in
  setInterval(() => {
    let el = document.getElementById('rkRejoin');
    const i = UI.vsQuick && UI.vsQuick.rejoinInfo ? UI.vsQuick.rejoinInfo() : null;
    if (!i || !UI.profile.signedIn()) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'rkRejoin'; el.className = 'rk-rejoin'; document.body.appendChild(el); }
    const sec = Math.ceil(i.left / 1000);
    el.innerHTML = '<span>' + (i.lobby ? 'RANKED MATCH FOUND. GET BACK IN <b>' : 'RANKED GAME IN PROGRESS. GET BACK IN <b>') + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + (i.lobby ? '</b> OR YOU LOSE YOUR SPOT.</span>' : '</b> OR YOU FORFEIT.</span>') + '<button type="button" class="btn btn-small btn-gold" id="rkRejoinBtn">REJOIN NOW</button>';
    const b = el.querySelector('#rkRejoinBtn'); if (b) b.addEventListener('click', () => { UI.vsQuick.rejoin(); el.remove(); });
  }, 1000);




  // ---------- offline notice: a red banner on every page while the connection is down ----------
  (function () {
    const set = on => {
      let el = document.getElementById('rkOffline');
      document.body.classList.toggle('is-offline', on);
      if (on && !el) { el = document.createElement('div'); el.id = 'rkOffline'; el.className = 'rk-offline'; el.innerHTML = '<b>OFFLINE.</b> Reconnecting when you are back.'; document.body.appendChild(el); }
      else if (!on && el) { el.remove(); if (UI.toast) UI.toast('Back online.'); }
    };
    window.addEventListener('offline', () => set(true));
    window.addEventListener('online', () => set(false));
    if (navigator.onLine === false) set(true);
  })();

  // ---------- the first-time tour of ranked ----------
  const TOURKEY = 'a13-rk-tour';
  const TOUR = [
    ['FIND A MATCH', 'Tap Find a match. You play someone near your rank.'],
    ['THE LOBBY', 'Both press Ready to start. Leaving now is free.'],
    ['THE AUCTION', '$20 each, 10 players, 5 spots. Pass and they get him.'],
    ['THE SERIES', 'Best of 7. Watch or sim each game.'],
    ['RANKS', 'Win to climb from Bronze to Legend. Lose and you drop.'],
    ['IF YOU DROP', 'You get 90 seconds to rejoin, or you forfeit.']
  ];
  // the daily's first-time tour: the goal, the bidding, the budget and clock, the score
  const DTOURKEY = 'a13-dy-tour';
  // three slides, a picture each, a line you read in five seconds
  const DTOUR = [
    ['GET THE BEST 5', 'You vs the house (the computer). 10 players come up. Grab the 5 highest numbers.',
      () => `<div class="tour-ten">${[94, 71, 88, 66, 90, 79, 97, 62, 84, 75].map(o => `<b class="ch-ovr ${UI.ovrClass(o)}${o >= 84 ? ' pick' : ''}">${o}</b>`).join('')}</div>`],
    ['BID OR PASS', 'The number is his rating. 99 is the best. Pass, and the house gets him.',
      () => `<div class="tour-ex"><b class="ch-ovr ${UI.ovrClass(88)}">88</b><span><b>PAUL GEORGE</b><small>SF | '13-'14 PACERS</small></span><em><small>PRICE</small>$4</em></div><div class="tour-scale">${[[70, 'OK'], [80, 'GOOD'], [90, 'STAR']].map(([o, w]) => `<span><b class="ch-ovr ${UI.ovrClass(o)}">${o}${o === 90 ? '+' : ''}</b>${w}</span>`).join('')}</div><div class="tour-btns"><i class="g">BID $5</i><i>PASS</i></div>`],
    ['$20. BEAT THE HOUSE.', 'Save $1 for each open spot. One try a day.',
      () => `<div class="tour-score"><span><small>BUDGET</small><b>$20</b></span><span><small>YOUR SCORE</small><b class="g">96%</b></span></div>`]
  ];
  // set: which tour to run (slides, label, the localStorage flag it sets); the default is the Ranked tour
  function openTour(done, set) {
    const S = set || { slides: TOUR, label: 'RANKED TOUR', key: TOURKEY, icons: true };
    let i = 0, el = document.getElementById('rkTour');
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'rkTour'; el.className = 'rk-tour'; document.body.appendChild(el);
    const close = () => { try { localStorage.setItem(S.key, '1'); } catch (e) { /* private mode */ } el.remove(); if (done) done(); };
    const draw = () => {
      const [t, p] = S.slides[i], last = i === S.slides.length - 1;
      el.innerHTML = `<div class="rk-tour-b"><small>${S.label} | ${i + 1} OF ${S.slides.length}</small>
        ${S.icons && i === 4 ? `<div class="rk-tour-ic">${[0, 3, 6, 9, 12, 13, 14, 15, 16, 17].map(k => iconSvg(TIERS[k] || TIERS[TIERS.length - 1], 36)).join('')}</div>` : ''}
        <h2>${esc(t)}</h2>${typeof S.slides[i][2] === 'function' ? S.slides[i][2]() : ''}<p>${esc(p)}</p>
        <div class="rk-tour-dots">${S.slides.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="rk-tour-go">${i ? '<button type="button" class="btn" id="tBack">BACK</button>' : '<button type="button" class="btn" id="tSkip">SKIP</button>'}<button type="button" class="btn btn-gold btn-big" id="tNext">${last ? 'GOT IT' : 'NEXT'}</button></div></div>`;
      const nx = el.querySelector('#tNext'), bk = el.querySelector('#tBack'), sk = el.querySelector('#tSkip');
      nx.addEventListener('click', () => { if (last) close(); else { i++; draw(); } });
      if (bk) bk.addEventListener('click', () => { i--; draw(); });
      if (sk) sk.addEventListener('click', close);
    };
    draw();
  }
  UI.ranked.tour = openTour;
  const DSET = { slides: DTOUR, label: 'HOW TO PLAY', key: DTOURKEY };
  const dailyTourSeen = () => { try { return localStorage.getItem(DTOURKEY) === '1'; } catch (e) { return true; } };   // no storage: never nag
  UI.ranked.dailyTour = done => openTour(done, DSET);
  UI.ranked.theme = dailyTheme; UI.ranked.themeInfo = dailyThemeInfo;
  UI.ranked.dailyToday = () => Object.assign({ info: dailyThemeInfo(today()) }, streakNow());
  UI.ranked.dayKit = { dayNo, dailyDays };   // for js/share-sheet.js
  UI.ranked.themePast = themePast; UI.ranked.themeCatalog = allThemes; UI.ranked.themeLocked = themeLocked; UI.ranked.themeExtra = () => extraCatalog().filter(t => !themeLocked(t.key)); UI.ranked.themeBuild = key => buildTheme(allThemes().find(t => t.key === key));   // for the theme list and checks

  // ---------- nudges: a friend or other players searching for a ranked match ----------
  const NOTE = 'a13-rk-notify';
  UI.ranked.notify = {
    enabled() { try { return localStorage.getItem(NOTE) === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch (e) { return false; } },
    async enable() { if (!('Notification' in window)) return 'unsupported'; const p = await Notification.requestPermission(); try { localStorage.setItem(NOTE, p === 'granted' ? '1' : '0'); } catch (e) { /* private mode */ } return p; },
    disable() { try { localStorage.setItem(NOTE, '0'); } catch (e) { /* private mode */ } }
  };
  let LASTNUDGE = { key: '', at: 0 };
  setInterval(async () => {
    if (!UI.profile.signedIn() || FIND) return;
    if (document.hidden && !UI.ranked.notify.enabled()) return;
    let fr = [], d = null;
    try { fr = (await UI.profile.rpc('friends_searching')) || []; d = await UI.profile.rpc('online_counts'); } catch (e) { return; }
    const names = fr.map(x => x.username), others = d ? (d.searching || 0) : 0;
    const key = names.length ? 'f:' + names.join(',') : others ? 'o' : '';
    if (!key || (LASTNUDGE.key === key && Date.now() - LASTNUDGE.at < 10 * 60000)) return;
    LASTNUDGE = { key, at: Date.now() };
    const msg = names.length ? names.join(', ') + (names.length > 1 ? ' are' : ' is') + ' searching for a ranked match.' : others + (others > 1 ? ' players are' : ' player is') + ' searching for a ranked match.';
    if (document.hidden && UI.ranked.notify.enabled()) {
      try { const n = new Notification('Starting Five', { body: msg + ' Tap to join.' }); n.onclick = () => { window.focus(); location.hash = '#/ranked/find/ALL'; n.close(); }; } catch (e) { /* the browser refused */ }
    } else if (!document.hidden && names.length) UI.toast(msg + ' Open Ranked to join.');
  }, 20000);

  // ---------- the practice archive: any theme, no board, no streak. Today's theme stays locked until tomorrow. ----------
  function practicePage(app) {
    stopRefresh();
    app.innerHTML = SH.archive();
  }
  async function practicePlay(app, key, n) {
    const info = themePast().find(t => t.key === key) || (themeLocked(key) ? allThemes().find(t => t.key === key) : null);
    if (!info) { location.hash = '#/daily/practice'; return; }
    if (themeLocked(key)) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">PRACTICE</div><h1 class="ch-hero-t">OPENS TOMORROW</h1><p class="ch-hero-p">This is today's daily. Play it there, then practice it tomorrow.</p></section><div class="ch-go"><a class="btn btn-gold" href="#/daily/play">PLAY THE AUCTION DAILY</a><a class="btn" href="#/daily/practice">ARCHIVE</a></div>`; return; }
    if (!n) { location.hash = '#/daily/practice/' + key + '/' + Date.now(); return; }
    if (info.day) await loadFrozen(info.day);
    return dailyPage(app, 'ALL', { info, n });
  }

  // ---------- #/daily: today's theme, the board and the practice archive. No account needed to play; an account puts the score on the board. ----------
  // friends' fives: the five each friend built today, with the rating and what each one cost. Only shown once you have played, so nothing is spoiled.
  function fivesHtml(list, perf, me) {
    const pctOf = x => x.lineup && x.lineup.pct != null ? f1(x.lineup.pct) + '%' : perf > 0 ? Math.min(100, 100 * Number(x.score) / perf).toFixed(1) + '%' : f1(x.score);
    return `<div class="fr-fives">${list.map(x => {
      const L = x.lineup || {}, names = Array.isArray(L.names) ? L.names : [], ovrs = Array.isArray(L.ovrs) ? L.ovrs : [], prices = Array.isArray(L.prices) ? L.prices : [];
      return `<div class="fr-five${x.username === me ? ' me' : ''}"><div class="fr-h"><b>${esc(x.username)}${x.username === me ? ' (YOU)' : ''}</b><span>${pctOf(x)}</span></div>
        <ol>${names.map((n, i) => `<li>${ovrs[i] != null ? `<b class="ch-ovr ${UI.ovrClass(ovrs[i])}">${esc(ovrs[i])}</b>` : ''}<span>${esc(n)}</span>${prices[i] != null ? `<small>$${esc(prices[i])}</small>` : ''}</li>`).join('')}</ol></div>`;
    }).join('')}</div>`;
  }
  async function friendFives(day, perf) {   // null: not signed in or no friends feature yet; [] : no friend has played
    if (!UI.profile.signedIn()) return null;
    let fr = null, rows = null;
    try { fr = ((await UI.profile.rpc('my_friends')) || []).map(x => x.username); } catch (e) { return null; }
    try { rows = (await UI.profile.rpc('lb_daily', { p_day: day, p_era: 'ALL', p_region: null, p_limit: 100 })) || []; } catch (e) { return null; }
    const me = UI.profile.account(), set = new Set(fr.concat(me || []));
    return { list: rows.filter(r => set.has(r.username)), friends: fr.length, me };
  }

  // phones: every Auction Daily screen fits without scrolling. What does not fit is behind tabs at the bottom
  const phoneTabs = l => `<nav class="dy-nav" aria-label="Auction Daily">${l.map(([k, t], i) => `<button type="button" data-dv="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</nav>`;
  function oneScreen(app) {
    const bar = document.querySelector('.topbar'), b = document.body; b.classList.add('dy-on'); b.dataset.dy = location.hash; app.dataset.v = 'a';
    b.style.setProperty('--dy-top', Math.round(bar ? bar.getBoundingClientRect().height : 60) + 'px');
    const nav = UI.$('.dy-nav', app); if (!nav) return;
    nav.addEventListener('click', e => { const k = e.target.closest('[data-dv]'); if (!k) return; app.dataset.v = k.dataset.dv; UI.$$('[data-dv]', nav).forEach(x => x.setAttribute('aria-pressed', x === k)); const d = UI.$('.rk-house', app); if (d) d.open = k.dataset.dv === 'b'; });
  }
  window.addEventListener('hashchange', () => { if (document.body.dataset.dy !== location.hash) { document.body.classList.remove('dy-on'); delete document.body.dataset.dy; const a = document.getElementById('app'); if (a) delete a.dataset.v; } });
  window.addEventListener('resize', () => { const bar = document.querySelector('.topbar'); if (bar && document.body.classList.contains('dy-on')) document.body.style.setProperty('--dy-top', Math.round(bar.getBoundingClientRect().height) + 'px'); });
  async function dailyHub(app) {
    stopRefresh();
    const day = today(), signed = UI.profile.signedIn();
    const dateLbl = new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase();
    const left = (() => { const t = new Date().toLocaleTimeString('en-GB', Object.assign({ hour12: false }, PT)).split(':'), ms = 86400000 - ((+t[0]) * 3600 + (+t[1]) * 60 + (+t[2])) * 1000; return Math.floor(ms / 3600000) + 'H ' + (Math.floor(ms / 60000) % 60) + 'M'; })();
    // the top of the page is today's theme and one button; it draws at once from local data, the boards load under it
    let TH = null, perf = 0;
    const hero = () => {
      const info = TH || (() => { try { return dailyThemeInfo(day); } catch (e) { return null; } })();
      const done = ls.get(dKey(day), null), played = done && done.fin, sk = streakNow();
      const pct = played ? (done.pct != null ? f1(done.pct) + '%' : perf > 0 && done.score != null ? Math.min(100, 100 * Number(done.score) / perf).toFixed(1) + '%' : '') : '';
      return `<section class="dy-hero">
        <div class="dy-k">AUCTION DAILY #${dayNo(day)} | ${esc(dateLbl)}</div>
        ${window.HOLIDAY && window.HOLIDAY.now() ? '<div class="dy-hol">' + window.HOLIDAY.now().icon + ' ' + window.HOLIDAY.now().name + ' DAILY</div>' : ''}
        <small class="dy-tk">TODAY'S THEME</small>
        <h1 class="dy-t">${esc(info ? info.title : "TODAY'S AUCTION")}</h1>
        ${info && info.tag ? `<p class="dy-tag">${esc(info.tag)}</p>` : ''}
        ${played && pct ? `<div class="dy-mine"><small>YOUR SCORE</small><b>${pct}</b><span>of a perfect five</span></div>`
          : `<div class="dy-rules"><span><b>$${DAILY.budget}</b> BUDGET</span><span><b>${DAILY.pool}</b> PLAYERS</span><span><b>5</b> TO PICK</span></div>`}
        ${(() => { const c = beatNow(day); if (!c) return ''; const r = played && pct ? beatLine(day, parseFloat(pct)) : ''; return `<div class="dy-beat">${r ? esc(r) : `BEAT <b>${esc(c.name.toUpperCase())}</b>'S <b>${esc(Number(c.pct).toFixed(1))}%</b>`}</div>`; })()}
        <a class="btn btn-gold btn-big dy-play" href="#/daily/play">${played ? "SEE TODAY'S RESULT" : done ? "FINISH TODAY'S AUCTION" : "PLAY TODAY'S AUCTION"}</a>
        <button type="button" class="dy-how" id="dyHow">HOW TO PLAY</button>
        <p class="dy-meta">${sk.n ? '<b>' + sk.n + '</b> DAY STREAK' + (sk.done ? '' : ' | PLAY TO KEEP IT') + ' | ' : ''}NEW THEME IN ${left}</p>
      </section>`;
    };
    const wire = () => {
      const how = UI.$('#dyHow', app); if (how) how.addEventListener('click', () => UI.ranked.dailyTour());
      const done = ls.get(dKey(day), null), playBtn = app.querySelector('a.dy-play');
      if (playBtn && !done && !dailyTourSeen()) playBtn.addEventListener('click', e => { e.preventDefault(); UI.ranked.dailyTour(() => { location.hash = '#/daily/play'; }); });
    };
    app.innerHTML = `<div id="dyHero">${hero()}</div><div id="dyBody" class="dv-b dv-c"><p class="muted">Loading the board...</p></div>${UI.mantle.strip()}${phoneTabs([['a', 'TODAY'], ['b', 'BOARD'], ['c', 'PAST DAYS']])}`;
    wire(); oneScreen(app);
    const body = UI.$('#dyBody', app);
    try {
      try { await dailyTheme(day); TH = THEME[day].info; } catch (e) { /* the theme from the day number stays */ }
      await syncRemote();
      let rows = []; try { rows = (await UI.profile.rpc('lb_daily', { p_day: day, p_era: 'ALL', p_region: null, p_limit: 100 })) || []; } catch (e) { rows = null; }
      let st = null; try { st = await UI.profile.rpc('daily_stats', { p_day: day }); } catch (e) { /* before the latest SQL */ }
      perf = TH ? dailyPerfect('ALL', day) : 0;
      const pctOf = sc => (perf > 0 ? Math.min(100, 100 * Number(sc) / perf).toFixed(1) + '%' : '');
      if (!body.isConnected) return;   // you left while the boards were loading
      UI.$('#dyHero', app).innerHTML = hero(); wire();   // the synced result, the real theme and the score can change the top
      const me = UI.profile.account();
      const avgOf = x => x.avg_pct != null ? f1(x.avg_pct) + '%' : x.avg_score != null ? f1(x.avg_score) : '';
      const statHtml = x => (x && x.played ? `<p class="rk-stat"><b>${x.played}</b> PLAYED TODAY${avgOf(x) ? ' | AVERAGE <b>' + avgOf(x) + '</b>' : ''}${x.best_pct != null ? ' | BEST <b>' + f1(x.best_pct) + '%</b>' : ''}</p>` : '');
      const mineNow = ls.get(dKey(day), null), over = !!(mineNow && mineNow.fin), pastRow = SH.hubBlock();   // played today: a past day is the next thing to do, so it goes above the board
      const past = `<div class="dyb-c">${pastRow || '<p class="muted">You have played every day so far.</p><a class="btn" href="#/daily/practice">SEE ALL PAST DAYS</a>'}</div>`;
      body.innerHTML = `${over ? past : ''}<div class="dyb-b"><h2 class="dy-h">TODAY'S BOARD</h2>
        ${statHtml(st)}
        <div class="rk-bt" id="dyTabs"><button type="button" class="btn btn-small btn-gold" data-bt="today">TODAY</button><button type="button" class="btn btn-small" data-bt="friends">FRIENDS</button><button type="button" class="btn btn-small" data-bt="week">THIS WEEK</button></div>
        <p class="dy-live" id="dyLive"><i></i><span>LIVE</span></p><div id="dyBoard"></div>
        ${signed ? '' : '<p class="muted rk-sub">No account needed to play. Sign in to put your score on the board.</p>'}
        <div class="ch-go dl-go dy-more"><a class="btn" href="#/ranked">RANKED</a></div></div>${over ? '' : past}`;
      const board = UI.$('#dyBoard', app), msg = t => '<p class="muted">' + t + '</p>';
      const todayTbl = list => list && list.length ? table(perf > 0 ? ['#', 'PLAYER', 'SCORE', 'OF PERFECT FIVE'] : ['#', 'PLAYER', 'SCORE'], list.map((x, i) => [i + 1, nameCell(x, me), '<b>' + Number(x.score).toFixed(1) + '</b>'].concat(perf > 0 ? [pctOf(x.score)] : []))) : '';
      let curTab = 'today';
      const put = h => { if (board.innerHTML !== h) board.innerHTML = h; };   // a refresh with nothing new leaves the board alone
      const show = async (kind, quiet) => {
        curTab = kind;
        app.querySelectorAll('#dyTabs [data-bt]').forEach(b => b.classList.toggle('btn-gold', b.dataset.bt === kind));
        if (kind === 'today') { put(todayTbl(rows) || msg(!rows ? 'The board did not load. Try again in a moment.' : st && st.played ? st.played + ' played today. ' + (signed ? 'Finish your Auction Daily to appear on the board.' : 'Sign in to appear on the board.') : 'No scores yet today.')); return; }
        if (kind === 'friends') {
          if (!signed) { board.innerHTML = msg('Sign in to see how your friends did.'); return; }
          if (!quiet) board.innerHTML = msg('Loading...');
          let fr = null; try { fr = ((await UI.profile.rpc('my_friends')) || []).map(x => x.username); } catch (e) { fr = null; }
          if (!board.isConnected) return;
          if (!fr) { board.innerHTML = msg('Friends boards arrive with the latest SQL.'); return; }
          const set = new Set(fr.concat(me || [])), list = (rows || []).filter(r => set.has(r.username)), mine = ls.get(dKey(day), null);
          // the friends league: this week's points for you and your friends (resets Monday), then today's fives
          let wk = null;
          try { wk = (await UI.profile.rpc('lb_daily_week_friends')) || []; }
          catch (e) { try { wk = ((await UI.profile.rpc('lb_daily_week', { p_limit: 100 })) || []).filter(r => set.has(r.username)); } catch (x) { wk = null; } }
          if (!board.isConnected) return;
          const league = wk && wk.length && fr.length ? '<h3 class="dy-h3">FRIENDS LEAGUE | THIS WEEK</h3>' + table(['#', 'PLAYER', 'DAYS', 'AVERAGE', 'POINTS'], wk.map((x, i) => [i + 1, nameCell(x, me), x.days, f1(x.avg_pct) + '%', '<b>' + f1(x.total) + '</b>'])) + '<p class="muted rk-sub">Every daily percentage added up, Monday to Sunday. Resets Monday.</p>' : '';
          if (!list.length) { put(league + msg(fr.length ? 'None of your friends have played today.' : 'No friends yet. Add some from their profiles.')); return; }
          put(league + '<h3 class="dy-h3">TODAY</h3>' + (mine && mine.fin ? fivesHtml(list, perf, me) : todayTbl(list) + msg("Play today's auction to see the fives your friends built.")));
          return;
        }
        if (!quiet) board.innerHTML = msg('Loading...');
        let wk = null; try { wk = (await UI.profile.rpc('lb_daily_week', { p_limit: 50 })) || []; } catch (e) { wk = null; }
        if (!board.isConnected) return;
        put(!wk ? msg('The weekly board arrives with the latest SQL.') : wk.length ? table(['#', 'PLAYER', 'DAYS', 'AVERAGE', 'TOTAL POINTS'], wk.map((x, i) => [i + 1, nameCell(x, me), x.days, f1(x.avg_pct) + '%', '<b>' + f1(x.total) + '</b>'])) + '<p class="muted rk-sub">Monday to Sunday, Pacific. Ranked by total points: every daily percentage added up, so playing every day climbs the board.</p>' : msg('No scores this week yet.'));
      };
      app.querySelectorAll('#dyTabs [data-bt]').forEach(b => b.addEventListener('click', () => show(b.dataset.bt)));
      show('today');
      // the numbers stay current while the page is open: every 10 seconds the played count, average and best, and whichever board tab is open
      stopRefresh();
      const live = liveLine(UI.$('#dyLive', app));
      REFRESH = setInterval(async () => {
        if (!body.isConnected || location.hash !== '#/daily') { stopRefresh(); return; }
        if (document.hidden) return;   // no checking while the phone is in a pocket
        live.busy();
        let n = null, r = null;
        try { n = await UI.profile.rpc('daily_stats', { p_day: day }); } catch (e) { /* try again next time */ }
        try { r = await UI.profile.rpc('lb_daily', { p_day: day, p_era: 'ALL', p_region: null, p_limit: 100 }); } catch (e) { /* try again next time */ }
        if (!body.isConnected) return;
        if (n && n.played) { st = n; const el = body.querySelector('.rk-stat'); if (el) el.outerHTML = statHtml(n); }
        const fresh = r ? Math.max(0, r.length - (rows || []).length) : 0;
        if (r) rows = r;
        await show(curTab, true);
        live.done(r ? fresh : null);
      }, 10000);
    } catch (e) { body.innerHTML = '<p class="rk-err">' + esc(failMsg(e)) + '</p>'; }
  }
  P.daily = function (app, arg) {
    const part = String(arg || '').split('/');
    if (part[0] === 'beat') {   // a friend's challenge link: keep it for that day, then show the hub
      const n = parseInt(part[1], 10), name = decodeURIComponent(part[2] || '').replace(/[^A-Za-z0-9_ -]/g, '').slice(0, 16), pct = parseFloat(part[3]);
      if (n > 0 && name && pct >= 0 && pct <= 100) ls.set(BEATKEY, { n, name, pct });
      history.replaceState(null, '', location.pathname + location.search + '#/daily');
      return dailyHub(app);
    }
    if (part[0] === 'play') return dailyPage(app, 'ALL');
    if (part[0] === 'practice') return part[1] ? practicePlay(app, decodeURIComponent(part[1]), part[2] || '') : practicePage(app);
    return dailyHub(app);
  };
  P.u = function (app, arg) { return userPage(app, decodeURIComponent(String(arg || '').split('/')[0])); };

  P.ranked = function (app, arg) {
    const part = String(arg || '').split('/');
    if (part[0] === 'find') return findPage(app, part[1] ? decodeURIComponent(part[1]) : RK.era);
    if (part[0] === 'result') return resultPage(app);
    if (part[0] === 'practice') { location.hash = '#/daily/' + part.join('/'); return; }
    if (part[0] === 'daily') { location.hash = '#/daily/play'; return; }
    return rankedPage(app);
  };
  P.me = function (app) { return mePage(app); };

  // ---------- #/squad and #/squad/CODE: a private Daily board for a group, joined by a link ----------
  // No account needed: a guest joins with a name, and this device is their place in the squad. Signing in later moves it to the account.
  const squadMsg = t => '<p class="muted">' + t + '</p>';
  // the LIVE line over a board that refreshes itself: LOOKING FOR NEW SCORES while it checks, then what it found
  let squadOn = null;
  const sqArgs = o => Object.assign({ p_gid: guestId() }, o);   // signed in too: this device's guest spot counts until it moves to the account
  let sqGen = 0;   // each squad screen draw; a slower older one stops instead of drawing over it
  window.addEventListener('hashchange', () => { sqGen++; });   // leaving (the logo, the MENU) also stops a squad screen still loading
  const sqWho = () => UI.profile.signedIn() ? {} : { p_guest: UI.profile.name() };
  const sqNameField = () => UI.profile.signedIn() || UI.profile.name() ? '' : `<label class="field"><span>YOUR NAME</span><input id="sqMe" maxlength="16" placeholder="Name your squad sees" autocomplete="off"></label>`;
  const sqTakeName = app => {   // a guest with no name yet types one; '' when it is fine
    const f = UI.$('#sqMe', app); if (!f) return '';
    if (squadOn) { window.removeEventListener('a13-profile', squadOn); squadOn = null; }   // saving the name must not redraw the form mid-submit
    const bad = UI.profile.setGuest(f.value); if (bad) { UI.toast(bad, 'error'); return bad; } return '';
  };
  const sqMark = () => { try { if (!UI.profile.signedIn()) localStorage.setItem('a13-gsq', '1'); } catch (e) { /* private mode */ } };
  let sqClaimed = '';   // the account this page already moved this device's guest squads to
  async function sqClaim() {   // signed in now: squads joined as a guest on this device move to the account (its name, any device)
    try {
      if (!UI.profile.signedIn() || sqClaimed === UI.profile.account()) return;
      const n = await UI.profile.rpc('claim_guest_squads', { p_gid: guestId() });
      if (n !== null && n !== undefined) sqClaimed = UI.profile.account();   // null: the sign in was not ready, try again next time
    } catch (e) { /* try again next time */ }
  }
  window.addEventListener('a13-profile', () => { sqClaim(); });   // signing in on any screen hands the squads over
  // after a daily: the squad button says where to look (one squad: straight to its board)
  async function squadBtns(root) {
    const bs = [].slice.call(root.querySelectorAll('[data-sqbtn]')); if (!bs.length) return;
    let mine = null; try { await sqClaim(); mine = (await UI.profile.rpc('my_squads', sqArgs({}))) || []; } catch (e) { return; }
    bs.forEach(b => {
      if (!mine.length) { b.textContent = 'MAKE A SQUAD'; return; }
      b.textContent = mine.length === 1 ? 'SEE HOW YOUR SQUAD DID' : 'SEE HOW YOUR SQUADS DID';
      if (mine.length === 1) b.setAttribute('href', '#/squad/' + mine[0].code);
      b.classList.add('btn-gold');
    });
  }
  const sqName = (x, me) => x.guest ? `<b>${esc(x.username)}</b>${me && x.username === me && !UI.profile.signedIn() ? ' <span class="rk-tag">YOU</span>' : ' <small class="muted">GUEST</small>'}` : nameCell(x, UI.profile.account());
  function squadWire(app, again) {
    const b = app.querySelector('[data-sq="in"]'); if (b) b.addEventListener('click', () => UI.profile.open());
    if (squadOn) window.removeEventListener('a13-profile', squadOn);
    squadOn = () => { window.removeEventListener('a13-profile', squadOn); squadOn = null; const m = location.hash.match(/^#\/squad(?:\/([^/?]*))?/); if (m) P.squad(app, m[1] || ''); };   // redraw whatever squad screen is open now
    window.addEventListener('a13-profile', squadOn);   // signing in redraws the page (only while it is still open)
  }
  const sqSignIn = () => UI.profile.signedIn() ? '' : `<p class="muted rk-sub">Playing as a guest on this device. <button type="button" class="btn btn-small" data-sq="in">SIGN IN</button> to keep your squads on any phone.</p>`;
  async function squadList(app) {
    const gen = ++sqGen;
    app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">SQUADS</div><h1 class="ch-hero-t">PLAY THE AUCTION DAILY WITH YOUR GROUP CHAT</h1>
      <p class="ch-hero-p">Make a squad, drop the link in the chat, and see who builds the best five each day.</p></section><div id="sqBody">${squadMsg('Loading...')}</div>`;
    await sqClaim();
    const body = UI.$('#sqBody', app);
    let mine = null; try { mine = (await UI.profile.rpc('my_squads', sqArgs({}))) || []; } catch (e) { mine = null; }
    if (!body.isConnected || gen !== sqGen) return;
    if (!mine) { body.innerHTML = squadMsg('Could not load squads. Try again in a minute.'); return; }
    body.innerHTML = `${mine.length ? `<h2 class="dy-h">YOUR SQUADS</h2><div class="pr-list">${mine.map(s => `<a class="pr-i" href="#/squad/${esc(s.code)}"><b>${esc(s.name)}</b><small>${s.members} ${s.members === 1 ? 'MEMBER' : 'MEMBERS'}</small></a>`).join('')}</div>` : ''}
      <h2 class="dy-h">MAKE A SQUAD</h2>
      <form class="sq-new" id="sqNew">${sqNameField()}<label class="field"><span>SQUAD NAME</span><input id="sqName" maxlength="24" placeholder="Certified Chuckers" autocomplete="off"></label><button type="submit" class="btn btn-gold">MAKE IT</button></form><p class="muted rk-sub">A squad closes after 7 days with no Daily played.</p>${sqSignIn()}`;
    squadWire(app, () => squadList(app));
    UI.$('#sqNew', app).addEventListener('submit', async e => {
      e.preventDefault();
      if (sqTakeName(app)) return;
      const name = UI.$('#sqName', app).value.trim();
      if (name.length < 2) { UI.toast('Give it a name, 2 to 24 letters.', 'error'); return; }
      let code = ''; try { code = await UI.profile.rpc('create_squad', sqArgs(Object.assign({ p_name: name }, sqWho()))); } catch (x) { code = ''; }
      if (!code) { UI.toast('Could not make it. You can make up to 10.', 'error'); return; }
      sqMark(); if (location.hash !== '#/squad') return;   // left while it was being made
      history.pushState(null, '', location.pathname + location.search + '#/squad/' + code); squadPage(app, code);   // straight to the new squad
    });
  }
  async function squadPage(app, code) {
    code = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const gen = ++sqGen;
    if (squadOn) { window.removeEventListener('a13-profile', squadOn); squadOn = null; }
    app.innerHTML = squadMsg('Loading...');
    await sqClaim();
    let info = null; try { info = ((await UI.profile.rpc('squad_info', sqArgs({ p_code: code }))) || [])[0] || null; } catch (e) { info = undefined; }
    if (!app.isConnected || gen !== sqGen) return;
    if (info === undefined) { app.innerHTML = squadMsg('Could not load the squad. Try again in a minute.'); return; }
    if (!info) { app.innerHTML = `<section class="ch-hero"><div class="ch-hero-k">SQUADS</div><h1 class="ch-hero-t">THAT LINK DOESN'T WORK</h1><p class="ch-hero-p">The squad may have closed (squads close after 7 days with no Daily played). Ask for a new link, or make your own.</p></section><div class="ch-go"><a class="btn btn-gold" href="#/squad">SQUADS</a></div>`; return; }
    const head = sub => `<section class="ch-hero"><div class="ch-hero-k">SQUAD | ${info.members} ${info.members === 1 ? 'MEMBER' : 'MEMBERS'}</div><h1 class="ch-hero-t">${esc(info.name)}</h1>${sub}</section>`;
    if (!info.joined) {
      app.innerHTML = head(`<p class="ch-hero-p">You're invited. Join to see this squad's Daily board.</p>`) + `<form class="sq-new" id="sqJoinF">${sqNameField()}<button type="submit" class="btn btn-gold btn-big" id="sqJoin">JOIN SQUAD</button></form>${sqSignIn()}`;
      squadWire(app, () => squadPage(app, code));
      UI.$('#sqJoinF', app).addEventListener('submit', async e => {
        e.preventDefault();
        if (sqTakeName(app)) return;
        const j = UI.$('#sqJoin', app); j.disabled = true;
        let ok = false; try { ok = await UI.profile.rpc('join_squad', sqArgs(Object.assign({ p_code: code }, sqWho()))); } catch (x) { ok = false; }
        if (!ok) { j.disabled = false; UI.toast('Could not join. The squad may be full.', 'error'); return; }
        sqMark(); if (/^#\/squad\//.test(location.hash)) squadPage(app, code);
      });
      return;
    }
    const me = UI.profile.name();
    app.innerHTML = head(`<div class="ch-go"><button type="button" class="btn btn-gold" id="sqInv">INVITE FRIENDS</button></div>`) + `
      <div class="rk-bt" id="sqTabs"><button type="button" class="btn btn-small btn-gold" data-bt="today">TODAY</button><button type="button" class="btn btn-small" data-bt="week">THIS WEEK</button></div>
      <p class="dy-live" id="sqLive"><i></i><span>LIVE</span></p><div id="sqBoard">${squadMsg('Loading...')}</div>
      <div class="ch-go dl-go dy-more"><a class="btn" href="#/squad">ALL SQUADS</a><button type="button" class="btn btn-small" id="sqLeave">LEAVE</button></div>${sqSignIn()}`;
    squadWire(app, () => squadPage(app, code));
    UI.$('#sqInv', app).addEventListener('click', () => shareCard({}, 'Join my Starting Five squad: ' + info.name, '#/squad/' + code));
    UI.$('#sqLeave', app).addEventListener('click', async () => {
      if (!confirm('Leave ' + info.name + '?')) return;
      try { await UI.profile.rpc('leave_squad', sqArgs({ p_code: code })); } catch (e) { /* try again later */ }
      location.hash = '#/squad';
    });
    const board = UI.$('#sqBoard', app);
    let sqTab = 'today';
    const put = h => { if (board.innerHTML !== h) board.innerHTML = h; };
    const show = async (kind, quiet) => {
      sqTab = kind;
      app.querySelectorAll('#sqTabs [data-bt]').forEach(b => b.classList.toggle('btn-gold', b.dataset.bt === kind));
      if (!quiet) board.innerHTML = squadMsg('Loading...');
      if (kind === 'week') {
        let wk = null; try { wk = (await UI.profile.rpc('squad_week', sqArgs({ p_code: code }))) || []; } catch (e) { wk = null; }
        if (!board.isConnected) return;
        put(!wk ? squadMsg('Could not load the board.') : wk.length ? table(['#', 'PLAYER', 'DAYS', 'AVERAGE', 'POINTS'], wk.map((x, i) => [i + 1, sqName(x, me), x.days, f1(x.avg_pct) + '%', '<b>' + f1(x.total) + '</b>'])) + '<p class="muted rk-sub">Every daily percentage added up, Monday to Sunday. Resets Monday.</p>' : squadMsg('Nobody has played this week yet.'));
        return;
      }
      let rows = null; try { rows = (await UI.profile.rpc('squad_today', sqArgs({ p_code: code }))) || []; } catch (e) { rows = null; }
      if (!board.isConnected) return;
      if (!rows) { if (!quiet) board.innerHTML = squadMsg('Could not load the board.'); return; }
      const hidden = rows.length && rows.every(r => r.pct == null && r.score == null);
      const play = `<div class="ch-go"><a class="btn btn-gold" href="#/daily">PLAY TODAY'S AUCTION DAILY</a></div>`;
      if (!rows.length) { put(squadMsg('Nobody in the squad has played today. Be the first.') + play); return; }
      if (hidden) { put(squadMsg(`<b>${rows.length}</b> played today: ${rows.map(r => esc(r.username)).join(', ')}. Play to see their scores.`) + play); return; }
      put(table(['#', 'PLAYER', 'OF PERFECT FIVE'], rows.map((x, i) => [i + 1, sqName(x, me), '<b>' + (x.pct != null ? f1(x.pct) + '%' : f1(x.score)) + '</b>']))
        + '<h3 class="dy-h3">THEIR FIVES</h3>' + fivesHtml(rows.filter(x => x.lineup).map(x => Object.assign({}, x, { lineup: Object.assign({}, x.lineup, x.pct != null ? { pct: x.pct } : {}) })), 0, me));
    };
    app.querySelectorAll('#sqTabs [data-bt]').forEach(b => b.addEventListener('click', () => show(b.dataset.bt)));
    show('today');
    const live = liveLine(UI.$('#sqLive', app));
    const tick = setInterval(async () => {
      if (!board.isConnected) { clearInterval(tick); return; }
      if (document.hidden) return;
      live.busy(); await show(sqTab, true); live.done(0);
    }, 10000);
  }
  P.squad = function () { location.replace('#/daily'); };   // Squads were removed from the Auction Daily

  window.addEventListener('hashchange', () => { if (!/^#\/(ranked|daily)/.test(location.hash)) { stopRefresh(); stopFind(); } });
})();
