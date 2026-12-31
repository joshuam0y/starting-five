// The draft screen of Budget Ball, in Starting Five's layout: money left on top, the five, then player cards with photos.
// Used by tools/build-budget-ball.mjs on the source of App.jsx, before the colors are changed.
import { frames, frameParts, frameCss } from './frame.mjs';
export function draftScreen(s) {
  const cut = (from, to, put) => { const i = s.indexOf(from), j = s.indexOf(to, i + from.length); if (i < 0 || j < 0 || s.indexOf(from, i + 1) >= 0) throw new Error('screen: ' + from.slice(0, 60)); s = s.slice(0, i) + put + s.slice(j); };
  const one = (from, to) => { const n = s.split(from).length - 1; if (n !== 1) throw new Error('screen (' + n + '): ' + from.slice(0, 70)); s = s.replace(from, () => to); };
  s = `import { FACES } from "./faces.js";\n` + s;
  s = s.replace(/\nexport default function App|\nfunction App\(|\nconst App ?=/, m => `
const Face = ({ p, cls }) => { const f = p && FACES[p.fullName]; const br = f && f[1] ? "https://www.basketball-reference.com/req/202106291/images/headshots/" + f[1] + ".jpg" : "";
  return f ? <img key={p.id} className={cls} src={f[0] ? "https://cdn.nba.com/headshots/nba/latest/260x190/" + f[0] + ".png" : br} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { const t = e.currentTarget; if (br && t.src !== br) t.src = br; else t.style.visibility = "hidden"; }} /> : <span className={cls + " none"} aria-hidden="true">{p ? p.name.replace(/ '.*/, "").split(" ").pop()[0] : ""}</span>; };
${frameParts}const PLUS = (n) => (n > 0 ? "+" + n : n < 0 ? String(n) : "0");
` + m);
  if (!s.includes('const Face = ')) throw new Error('screen: App not found');
  one('<span style={{ fontSize: 10, color: "#475569", fontWeight: 600 }}>v1.0</span>', '');
  one(`<span style={{ fontSize: 10, color: "#475569" }}>
              {playerPool.length} players · \${BUDGET} · {SEASON_LENGTH} games
            </span>`, '');
  one('<div style={{ display: "flex", gap: 4, alignItems: "center", padding: "4px 6px", background: "#0f172a", borderRadius: 8, border: "1px solid #334155" }}>', '<div style={{ display: filled === 5 ? "flex" : "none", gap: 4, alignItems: "center" }}>');
  one('<div style={{ display: "flex", gap: 3, alignItems: "center" }}>\n              {[\n                ["casual", "Casual"],', '<div className="bb-diff"><span>DIFFICULTY</span>\n              {[\n                ["casual", "Casual"],');
  cut('{/* Budget row */}', '{/* Main grid: lineup + player pool */}', `<div className="bb-money">
          <div className="bb-left"><small>MONEY LEFT</small><b className={rem < 0 ? "bad" : ""}>\${rem}</b></div>
          <div className="bb-mid"><div className="bb-bar"><i style={{ width: Math.min((spent / BUDGET) * 100, 100) + "%" }} /></div>
            <div className="bb-chips">{POSITIONS.map((pos) => <button key={pos} type="button" disabled={inSeason} className={(roster[pos] ? "on" : "") + (posF === pos ? " cur" : "")} onClick={() => { if (roster[pos] && posF === pos) return drop(pos); setPosF(pos); setSlotSel(null); }}>{pos}{roster[pos] && <small>{posF === pos ? "REMOVE" : roster[pos].name.replace(/ '.*/, "").split(" ").slice(1).join(" ") || roster[pos].name}</small>}</button>)}</div></div>
          {filled === 5
            ? <button type="button" className="bb-go" onClick={startSeason} disabled={inSeason}>START SEASON</button>
            : <div className="bb-rest"><p className="bb-avg">\${remainingPerOpenSlot} each for {5 - filled} more</p><button type="button" onClick={fillRest} disabled={inSeason}>{filled ? "FILL THE REST" : "PICK FIVE FOR ME"}</button></div>}
        </div>
        {filled > 0 && (() => { const bal = myLineup ? getTeamBalance(myLineup) : null; return (
          <div className="bb-fit"><span>REAL TEAMMATES <b>{PLUS(myCh || 0)}</b></span><span>MIX OF ROLES <b className={(bal?.archetypeBonus ?? 0) < 0 ? "bad" : ""}>{PLUS(bal?.archetypeBonus ?? 0)}</b></span>{bal?.missing?.length > 0 && <span>STILL NEED <b>{bal.missing.join(", ").toUpperCase()}</b></span>}</div>); })()}
        `);
  cut('{/* Needs strip */}', '{/* Slots */}', '');
  one('!inSeason && setSlotSel(slotSel === pos ? null : pos)', '{ if (inSeason) return; const off = slotSel === pos; setSlotSel(off ? null : pos); setPosF(off ? "ALL" : pos); }');
  one('? `Picking for ${pos} →`', '? `Now tap a player`'); one(': `Click to set ${pos} →`}', ': `Pick a ${pos}`}');
  one(`<div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 11,`, `<Face p={p} cls="bb-slotface" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 16,`);
  one('setRoster(r=>({...r,[targetSlot]:player}));setSlotSel(null);\n  },[', 'setRoster(r=>({...r,[targetSlot]:player}));setSlotSel(null);\n    setPosF(["PG","SG","SF","PF","C"].find(x=>x!==targetSlot&&!roster[x])||"ALL");\n  },[');
  one(`<div
                        style={{
                          fontSize: 10,
                          color: isActive ? "#84cc16" : "#334155",`, `<div className="bb-empty"
                        style={{
                          fontSize: 15,
                          color: isActive ? "#84cc16" : "#94a3b8",`);
  one(`<button
                onClick={startSeason}
                disabled={!full || inSeason}`, `<button className="bb-start"
                onClick={startSeason}
                disabled={!full || inSeason}`);
  one('onClick={() => {\n                        if (sortBy === k) {', 'className="bb-sort"\n                      onClick={() => {\n                        if (sortBy === k) {');
  // roles: one list instead of nine buttons
  cut('{["ALL", ...allArchetypes].map((f) => {', '</div>', '');
  one(`<select
                  value={yearF}`, `<button type="button" className="bb-filt" onClick={(e) => e.currentTarget.parentElement.classList.toggle("bb-open")}>FILTERS{[archF, yearF, teamF].filter((x) => x !== "ALL").length ? " ON" : ""}</button>
                <select aria-label="Role" value={archF} onChange={(e) => setArchF(e.target.value)}>
                  <option value="ALL">All Roles</option>{allArchetypes.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                <select
                  value={yearF}`);
  one('onClick={() => setPosF(f)}', 'className={"bb-pos" + (posF === f ? " on" : "")} onClick={() => { setPosF(f); setSlotSel(null); }}');
  one('{display.length} players', '<span className="bb-count">{display.length} players | stats per 100 plays</span>');
  // the card
  cut(`style={{
                      background: bg,
                      border: \`1px solid \${border}\`,`, `{((playerAwards[p.name] || playerAwards[p.fullName] || []).length > 0) && (`, `className={"bb-card" + (inR ? " in" : "") + (disabled ? " off" : "")}
                    role="button" tabIndex={disabled ? -1 : 0} aria-pressed={inR}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                  >
                    <div className="bb-pic"><Face p={p} cls="bb-face" /><b className="bb-cost">\${p.cost}</b><span className="bb-p">{p.pos}</span></div>
                    <h3>{p.name}</h3>
                    <p className="bb-meta">{[p.tm, p.season].filter(Boolean).join(" ")}</p>
                    <p className="bb-role">{getArchetype(p).label}{wouldOop && afford ? " \u00D7" + mult : ""}</p>
                    `);
  one('Click to remove', 'Tap to remove'); one('{"+$" + (delta - rem) + " over"}', '{"$" + (delta - rem) + " too much"}');
  // the draft fits one screen: the cards are pages, your five is a column on a computer and the chips on a phone
  one('<div style={{ marginLeft: isMobile && sidebarHidden ? 0 : 120, flex: 1, maxWidth: 1200, marginRight: "auto", paddingLeft: 16, paddingRight: 16, paddingBottom: 80 }}>', '<div style={{ marginLeft: 120, flex: 1 }}><div className="bb-page bb-draft">');
  one(`style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : "270px minmax(0,1fr)",
            gap: 12,
          }}`, 'className="bb-grid"');
  one('<div style={{ display: "flex", flexDirection: "column", gap: 10 }}>\n            <div\n              style={{\n                background: "#0f172a",\n                borderRadius: 12,', '<div className="bb-five">\n            <div\n              style={{\n                background: "#0f172a",\n                borderRadius: 12,');
  one('{/* Player cards */}', '<Paged k={[posF, archF, yearF, teamF, search, sortBy, sortDir].join()} onEnd={() => { if (visibleCount < display.length) setVisibleCount((c) => c + POOL_PAGE_SIZE); }}>');
  one(`style={{
                display: "grid",
                gridTemplateColumns: isMobile
                  ? "repeat(2,1fr)"`, `className="bb-cards" style={{
                display: "grid",
                gridTemplateColumns: isMobile
                  ? "repeat(2,1fr)"`);
  one('const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState([]);', 'const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState([]);\n  useEffect(() => { if (!newlyUnlockedAchievements.length) return; const t = setTimeout(() => setNewlyUnlockedAchievements([]), 4000); return () => clearTimeout(t); }, [newlyUnlockedAchievements]);');
  one('visibleDisplay = display.slice(0, visibleCount);', `canPay = (p) => myIds.has(p.id) || p.cost <= rem + ((posF !== "ALL" && roster[posF]?.cost) || 0);
  // yours first, then everyone you can still pay for
  const visibleDisplay = display.slice().sort((a, b) => myIds.has(b.id) - myIds.has(a.id) || canPay(b) - canPay(a)).slice(0, visibleCount);
  // the open spots at once: near what is left for each, no name twice
  const fillRest = () => {
    const next = { ...roster }, open = POSITIONS.filter((x) => !next[x]), used = new Set(Object.values(next).filter(Boolean).map((p) => p.fullName)); let left = rem;
    open.forEach((pos, i) => {
      const more = open.length - 1 - i, each = left / (more + 1), near = playerPool.filter((p) => p.pos === pos && !used.has(p.fullName) && p.cost <= left - more * 5).sort((a, b) => Math.abs(a.cost - each) - Math.abs(b.cost - each)).slice(0, 14); if (!near.length) return;
      const p = near[Math.floor(Math.random() * near.length)]; next[pos] = p; used.add(p.fullName); left -= p.cost;
    });
    setRoster(next); setSlotSel(null); setPosF(POSITIONS.find((x) => !next[x]) || "ALL");
  };`);
  cut('{visibleCount < display.length && (', '      <p style={{ textAlign: "center", fontSize: 13, color: "#94a3b8", padding: "22px 12px 18px", margin: 0 }}>', '</Paged>\n          </div>\n        </div>\n      </div></div>\n      </div>\n');
  cut('<p style={{ textAlign: "center", fontSize: 13, color: "#94a3b8", padding: "22px 12px 18px", margin: 0 }}>', '</p>', '<p hidden>');
  return frames(s);
}
export const screenCss = frameCss + `
.bb-diff { display: flex; align-items: center; gap: 6px; } .bb-diff span { font-size: 13px; font-weight: 600; color: #c9c2b0; margin-right: 4px; } .bb-diff button { min-height: 40px; border-radius: 6px !important; padding: 0 14px !important; font-size: 15px !important; }
.bb-money { flex: none; display: flex; align-items: center; gap: 20px; margin: 0 0 12px; padding: 12px 18px; border: 3px solid #d4af37; border-radius: 10px; background: #1e1b14; }
.bb-left { flex: none; } .bb-left small { display: block; font-size: 13px; font-weight: 600; color: #c9c2b0; } .bb-left b { display: block; font: 600 46px/1 Oswald, sans-serif; color: #e7c75a; font-variant-numeric: tabular-nums; } .bad { color: #f87171 !important; }
.bb-mid { flex: 1; min-width: 0; } .bb-bar { height: 12px; border-radius: 6px; background: #2c2822; overflow: hidden; } .bb-bar i { display: block; height: 100%; background: #d4af37; transition: width .35s cubic-bezier(.2, 1, .3, 1); }
.bb-chips { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 9px; } .bb-chips button { min-height: 40px; border: 2px solid #463f35; border-radius: 6px; background: #16140f; color: #c9c2b0; font-size: 17px; font-weight: 600; cursor: pointer; } .bb-chips .cur { border-color: #e7c75a; color: #f2ead8; } .bb-chips .on { background: #d4af37; border-color: #d4af37; color: #16140f; } .bb-chips .on.cur { box-shadow: 0 0 0 2px #f2ead8; }
.bb-avg { flex: none; margin: 0; font: 600 18px Oswald, sans-serif; color: #f2ead8; } .bb-go { flex: none; min-height: 60px; padding: 0 26px; border: 0; border-radius: 6px; background: #d4af37; color: #16140f; font-size: 22px; font-weight: 600; cursor: pointer; }
.bb-filt { display: none; } .bb-rest { flex: none; text-align: right; } .bb-rest button { margin-top: 6px; min-height: 36px; padding: 0 14px; border: 0; border-radius: 6px; background: #3a342b; color: #f2ead8; font-size: 15px; font-weight: 600; cursor: pointer; }
.bb-start { display: none; }
@media (min-width: 768px) and (max-height: 820px) { .bb-pic { height: 88px !important; background: #fff; } .bb-face { object-fit: contain !important; object-position: center bottom !important; } .bb-pic:has(.none) { background: #2c2822; } .bb-card { padding-bottom: 6px !important; } .bb-fit { margin-bottom: 8px !important; } }
.bb-fit { display: flex; flex-wrap: wrap; gap: 6px 24px; margin: 0 2px 14px; font-size: 14px; font-weight: 600; color: #c9c2b0; } .bb-fit b { margin-left: 5px; font: 600 17px Oswald, sans-serif; color: #e7c75a; }
.bb-pos { min-height: 44px; min-width: 50px; font-size: 17px !important; background: #2c2822 !important; color: #f2ead8 !important; } .bb-pos.on { background: #d4af37 !important; color: #16140f !important; }
select, input { min-height: 44px; font-size: 16px !important; background: #16140f !important; border: 2px solid #463f35 !important; border-radius: 6px !important; color: #f2ead8 !important; padding: 0 12px !important; } select { font-family: Barlow, sans-serif; }
.bb-slotface { width: 52px; height: 44px; object-fit: cover; object-position: top; border-radius: 6px; background: #3a342b; flex: none; }
.bb-card { position: relative; display: flex; flex-direction: column; padding-bottom: 10px; border: 2px solid #2c2822; border-radius: 10px; background: #1e1b14; cursor: pointer; overflow: hidden; text-align: center; transition: border-color .15s, transform .15s; } .bb-card:hover { border-color: #d4af37; } .bb-card:active { transform: scale(.97); } .bb-card:focus-visible { outline: 3px solid #e7c75a; outline-offset: 2px; }
.bb-card.in { border-color: #d4af37; background: #2e2816; } .bb-card.off { opacity: .42; cursor: not-allowed; } .bb-card.off:hover { border-color: #2c2822; }
.bb-pic { position: relative; height: 116px; background: #2c2822; } .bb-face { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; } .bb-face.none, .bb-slotface.none { display: grid; place-items: center; font: 600 44px Oswald, sans-serif; color: #6b6354; } .bb-slotface.none { font-size: 22px; }
.bb-cost { position: absolute; top: 8px; right: 8px; padding: 3px 9px; border-radius: 6px; background: #d4af37; color: #16140f; font: 600 21px/1.2 Oswald, sans-serif; } .bb-p { position: absolute; top: 8px; left: 8px; padding: 3px 8px; border-radius: 6px; background: #16140f; color: #f2ead8; font: 600 15px/1.3 Oswald, sans-serif; }
.bb-card h3 { margin: 9px 8px 0; font-size: 18px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #f2ead8; } .bb-meta { margin: 2px 0 0; font-size: 14px; color: #c9c2b0; } .bb-role { margin: 2px 0 0; font-size: 14px; font-weight: 600; color: #e7c75a; }
.bb-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: 280px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 14px; } .bb-five { min-height: 0; overflow: hidden; } .bb-grid > div:last-child { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.bb-chips small { display: block; font: 500 13px/1.1 Barlow, sans-serif; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .bb-chips button { min-width: 0; min-height: 46px !important; padding: 2px 4px; line-height: 1.15; }
@media (max-width: 767px) {
  .bb-grid { display: flex; flex-direction: column; } .bb-five { display: none; } .bb-grid > div:last-child { flex: 1; } .bb-draft .bb-fit { display: none; } .bb-draft h1 { display: none; } .bb-diff button { min-height: 34px; } .bb-draft .bb-bar1 { margin: 0; }
  .bb-draft > div:first-child { margin: 0 0 8px !important; padding: 0 !important; } .bb-draft > div:first-child > div:first-child, .bb-draft > div:first-child > div:last-child > div:nth-child(2) { display: none !important; } .bb-draft:has(.bb-chips .on) > div:first-child { display: none !important; } .bb-money { margin-bottom: 8px; }
  .bb-draft [style*="100 plays"], .bb-count { display: none; }
  .bb-cards { grid-template-columns: 1fr !important; } .bb-card { display: grid; grid-template-columns: 74px minmax(0, 1fr) auto; grid-template-rows: auto auto; column-gap: 11px; align-items: center; height: 68px; padding: 0 10px 0 0; text-align: left; box-sizing: border-box; } .bb-card .bb-pic { grid-row: 1 / 3; height: 64px; position: static; } .bb-card h3 { grid-area: 1 / 2; margin: 6px 0 0; font-size: 18px; align-self: end; } .bb-card .bb-meta { grid-area: 2 / 2; align-self: start; margin: 0 0 6px; } .bb-card .bb-role { display: none; } .bb-card .bb-p { display: none; } .bb-card .bb-cost { top: 8px; right: 10px; font-size: 20px; } .bb-card > div:not(.bb-pic) { display: none !important; } .bb-card.in::after { content: 'TAP TO REMOVE'; position: absolute; right: 10px; bottom: 7px; font: 600 13px Oswald, sans-serif; color: #e7c75a; }
  .bb-filt { display: block; flex: none; min-height: 40px; padding: 0 12px; border: 0; border-radius: 6px; background: #3a342b; color: #f2ead8; font-size: 15px; font-weight: 600; } div:has(> .bb-filt):not(.bb-open) > .bb-drop { display: none; } div:has(> div > .bb-filt) { flex-direction: row !important; flex-wrap: wrap; gap: 6px !important; align-items: center; margin-bottom: 8px !important; } div:has(> div > .bb-filt) > div { margin: 0 !important; padding: 0 !important; } div:has(> div > .bb-filt) > div:has(input) { flex: 1 1 200px !important; } div:has(> .bb-filt).bb-open { flex: 1 1 100%; } .bb-left small { display: none !important; } .bb-left b::after { content: ' LEFT'; font-size: 16px; color: #c9c2b0; } .bb-avg { font-size: 14px !important; }
  .bb-rest { display: flex; align-items: center; gap: 10px; margin-left: auto; } .bb-rest button { margin: 0; padding: 0 10px; font-size: 14px; }
  .bb-pos, .bb-sort { display: none; } .bb-drop { flex: 1 1 28%; min-width: 0; min-height: 42px; padding: 0 10px; gap: 6px; font-size: 15px; overflow: hidden; } .bb-drop i { flex: none; } .bb-open > .bb-filt { order: 5; } .bb-open > button:not(.bb-filt):not(.bb-drop) { order: 6; min-height: 40px; font-size: 15px !important; } .bb-menu li { min-height: 39px; } .bb-draft input { flex: 1; width: auto !important; min-height: 40px; }
  .bb-money { flex-wrap: wrap; gap: 8px 14px; padding: 10px 12px; } .bb-left { display: flex; align-items: center; gap: 8px; } .bb-left b { font-size: 34px; } .bb-mid { order: 3; flex: 1 1 100%; } .bb-avg { margin-left: auto; font-size: 16px; } .bb-go { margin-left: auto; min-height: 48px; padding: 0 18px; font-size: 19px; } .bb-chips { margin-top: 7px; } .bb-pic { height: 104px; }
}
@media (prefers-reduced-motion: reduce) { .bb-card, .bb-bar i { transition: none; } }
`;
