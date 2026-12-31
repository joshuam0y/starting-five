// Budget Ball's season, All-Star, season-end and playoff screens: one screen each, tabs on top, action buttons at the bottom.
// A tab that is taller than the screen becomes pages with arrows (Paged), so nothing scrolls.
// Used by tools/build-budget-ball.mjs on the source of App.jsx, before the colors are changed.
export function frames(s) {
  const phase = (from, to, make) => { const i = s.indexOf(from), j = s.indexOf(to, i + 1); if (i < 0 || j < 0) throw new Error('frame: ' + from); s = s.slice(0, i) + make(s.slice(i, j)) + s.slice(j); };
  // cuts one piece out of a screen and returns it
  const tool = t => ({
    get t() { return t; },
    take(from, to) { const i = t.indexOf(from), j = t.indexOf(to, i + from.length); if (i < 0 || j < 0) throw new Error('frame piece: ' + from.slice(0, 70) + ' ... ' + to.slice(0, 50)); const p = t.slice(i, j); t = t.slice(0, i) + t.slice(j); return p; },
    put(at, x) { const i = t.indexOf(at); if (i < 0) throw new Error('frame place: ' + at.slice(0, 70)); t = t.slice(0, i) + x + t.slice(i); },
    sub(a, b) { if (!t.includes(a)) throw new Error('frame text: ' + a.slice(0, 80)); t = t.replace(a, () => b); }
  });
  const screen = (tabs, foot, extra) => `<Screen ${extra || ''} tabs={[${tabs.map(([n, b]) => `["${n}", <>${b}</>]`).join(',')}]} foot={<>${foot}</>} />\n`;
  const share = `<ShareRow copy={handleCopyTeamCode} link={handleShareLineup} image={handleCopyLineupImage} />`;

  // ---------- the season ----------
  phase('  if(phase==="game"&&inSeason){', '\n  const allTeams = ', t0 => {
    const k = tool(t0);
    k.take('<div style={{background:"#0f172a",borderRadius:10,padding:"10px 14px",marginBottom:10,border:"1px solid #1e293b",display:"flex",alignItems:"center",gap:10,flexWrap:', '{showTrophyCase&&(');
    const simRow = k.take('<div style={{display:"flex",flexWrap:"wrap",gap:8,justifyContent:"center"}}>\n                <button\n                  onClick={playGame}', '            </div>\n          ):(');
    const nextRow = k.take('<div style={{display:"flex",gap:8,justifyContent:"center",paddingBottom:16,marginBottom:16}}>', '            </>\n          )}\n          <div style={{marginTop:20');
    k.take('{!hintsDismissed.simBreak && ', '            </div>\n          ):(');
    k.sub('<div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"center"}}>\n      {opp.lineup.map', '<div className="bb-opp" style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"center"}}>\n      {opp.lineup.map');
    const game = k.take('{/* Game card at top', '<div style={{marginTop:20,paddingTop:16');
    k.take('<div style={{marginTop:20,paddingTop:16', '{opp && oppTopPlayer && (');
    k.take('{opp && oppTopPlayer && (', '{showAllStarTab && ');
    const awards = k.take('{showAllStarTab && ', '{showStandings&&('), stand = k.take('{showStandings&&(', '{showLeaders&&('), lead = k.take('{showLeaders&&(', '<div style={{marginBottom:10}}>\n            <TeamStatsPanel');
    const mine = k.take('<div style={{marginBottom:10}}>\n            <TeamStatsPanel', '<SeasonHighs '), highs = k.take('<SeasonHighs ', '</div>\n        </div>\n        </div>');
    k.sub('</div>\n        </div>\n        </div>', '</div>\n        </div>');   // the wrapper of the league part is gone
    k.sub('<div style={{maxWidth:1040,margin:"0 auto"}}>', `<div className="bb-page"><header className="bb-bar1"><h2>GAME {gameNum}<small> OF {SEASON_LENGTH}</small></h2><b className={season.w >= season.l ? "up" : "bad"}>{season.w} WINS, {season.l} LOSSES</b><span className="bb-sp" /><button type="button" onClick={() => setShowScheduleModal(true)}>SCHEDULE</button><button type="button" onClick={() => setShowHistoryModal(true)}>LAST GAMES</button></header><div className="bb-prog"><i style={{ width: ((result ? gameNum : gameNum - 1) / SEASON_LENGTH) * 100 + "%" }} /></div>
          ` + screen([['GAME', game], ['STANDINGS', stand], ['LEADERS', lead + highs], ['AWARDS', awards], ['MY TEAM', '{!Object.keys(playerSeasonRows || {}).length && <p className="bb-none">Play a game to see how your five are doing.</p>}' + mine]], '{!result ? (' + simRow + ') : (' + nextRow + ')}', 'go={"g" + gameNum + (result ? "r" : "")} to="GAME"'));
    return k.t;
  });

  // ---------- the All-Star break ----------
  phase('  if (phase === "allStarBreak" && inSeason) {', '  if(phase==="game"&&inSeason){', t0 => {
    const k = tool(t0);
    k.take('<div style={{position:"fixed",top:12,right:12,zIndex:50,display:"flex",alignItems:"center",gap:8}}>', '{showTrophyCase&&(');
    k.take('<div style={{textAlign:"center",marginBottom:20}}>', '<div style={{background:"#0f172a",borderRadius:16,border:"2px solid #334155",padding:20,marginBottom:24');
    k.take('<div style={{fontSize:12,color:"#fbbf24",fontWeight:800,letterSpacing:2,marginBottom:16}}>', '{!hasSelections ? (');
    const picks = k.take('<div style={{background:"#0f172a",borderRadius:16,border:"2px solid #334155",padding:20,marginBottom:24', '<div style={{textAlign:"center"}}>\n            <button onClick={resumeSeason}'), go = k.take('<div style={{textAlign:"center"}}>\n            <button onClick={resumeSeason}', '        </div>\n        </div>\n        <div style={{position:"fixed",bottom:16');
    k.sub('<div style={{maxWidth:900,margin:"0 auto"}}>', `<div className="bb-page"><header className="bb-bar1"><h2>ALL-STAR BREAK</h2><b>{simThroughActive ? "BACK IN 2 SECONDS" : "PICKED FROM THE FIRST " + ALL_STAR_GAME_AT + " GAMES"}</b></header>` + screen([['ALL-STARS', picks]], go));
    return k.t;
  });

  // ---------- the season is over ----------
  phase('  if(phase==="seasonEnd"){', '  if (phase === "allStarBreak" && inSeason) {', t0 => {
    const k = tool(t0);
    k.take('<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12,flexWrap:"wrap",gap:8}}>', '{showTrophyCase&&(');
    k.take('{!playoff && <button onClick={runItBack} style={{width:"100%"', '        </aside>');
    const top = '<div style={{textAlign:"center",padding:"16px",background:"#0f172a",borderRadius:16,border:`2px solid ${mySeed<=6', mvp = '{mvp && (\n', st = '<div style={{marginBottom:14}}>\n            <StandingsTable', lm = '{leagueMVP && (', row = '<div style={{display:"flex",justifyContent:"flex-end",gap:6,marginBottom:8,flexWrap:"wrap"}}>';
    const seasonTab = k.take(top, mvp), mvpP = k.take(mvp, st), stand = k.take(st, lm), awards = k.take(lm, row); k.take(row, '{showLeaders&&(');
    const mt = '<div style={{marginBottom:14}}>\n            <TeamStatsPanel', hi = '<div style={{marginBottom:14}}>\n            <SeasonHighs', bt = '<div style={{display:"flex",gap:10,justifyContent:"center",flexWrap:"wrap"}}>\n            {playoff&&<button';
    const lead = k.take('{showLeaders&&(', mt), mine = k.take(mt, hi), highs = k.take(hi, bt), foot = k.take(bt, '        </div>\n        </div>\n      </div>');
    k.sub('<div style={{maxWidth:800,margin:"0 auto"}}>', '<div className="bb-page"><header className="bb-bar1"><h2>SEASON {seasonNumber}<small> IS OVER</small></h2><b className="up">{userW} WINS, {userL} LOSSES</b><span className="bb-sp" />' + share + '</header>' + screen([['SEASON', seasonTab], ['AWARDS', mvpP + awards], ['STANDINGS', stand], ['LEADERS', lead + highs], ['MY TEAM', mine]], foot));
    return k.t;
  });

  // ---------- the playoffs ----------
  phase('  if(phase==="playoffs"&&bracket){', '  if(phase==="seasonEnd"){', t0 => {
    const k = tool(t0);
    k.take('<div style={{display:"flex",gap:4,alignItems:"center",padding:"4px 6px",background:"#0f172a",borderRadius:8,border:"1px solid #334155"}}>', '{nextPlayerMatchId && (activeMatchId === null');
    const next = k.take('{nextPlayerMatchId && (activeMatchId === null', '<button onClick={()=>setShowStandings(s=>!s)}'); k.take('<button onClick={()=>setShowStandings(s=>!s)}', '{(() => {\n                const nextAI');
    const sims = k.take('{(() => {\n                const nextAI', '<button onClick={()=>setBracketDensity('); k.take('<button onClick={()=>setBracketDensity(', '{(champion || (elimInPlayoffs');
    const again = k.take('{(champion || (elimInPlayoffs', '            </div>\n          </div>\n          {saveToast&&(');
    k.take('<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom: isMobile ? 14 : 16', '{saveToast&&(');
    const champ = k.take('{champion&&(\n', '<Suspense fallback={<div style={{fontSize:11,color:"#64748b",padding:"8px 0"}}>Loading bracket');
    const bracket = k.take('<Suspense fallback={<div style={{fontSize:11,color:"#64748b",padding:"8px 0"}}>Loading bracket', '{activeMatchId&&(()=>{');
    let series = k.take('{activeMatchId&&(()=>{', '{isMobile && activeMatchId && (() => {'), bar = k.take('{isMobile && activeMatchId && (() => {', '{showStandings&&<div');
    series = series.replace('{!done&&matchup.top&&matchup.bot&&(', '{false&&('); bar = bar.replace('{isMobile && activeMatchId', '{activeMatchId').replace(/<div style=\{\{ position:"fixed", left:12[^\n]*\}\}>/, '<div className="bb-now">'); if (!bar.includes('bb-now')) throw new Error('frame: playoff bar');
    const stand = k.take('{showStandings&&<div', '{(() => {'), awards = k.take('{(() => {', '{showPlayoffLeaders&&('), lead = k.take('{showPlayoffLeaders&&(', '<div style={{marginTop: isMobile ? 14 : 16,marginBottom:12}}>\n            <TeamStatsPanel').replace('{showPlayoffLeaders&&(', '{true&&(');
    const mine = k.take('<div style={{marginTop: isMobile ? 14 : 16,marginBottom:12}}>\n            <TeamStatsPanel', '<div style={{marginTop: isMobile ? 14 : 16,marginBottom:12}}>\n            <div style={{display:"flex"'), highs = k.take('<div style={{marginTop: isMobile ? 14 : 16,marginBottom:12}}>\n            <div style={{display:"flex"', '        </div>\n        </div>\n        <div style={{position:"fixed",bottom:16');
    k.sub('<div style={{maxWidth:1100,margin:"0 auto",minWidth:0,overflow:"hidden"}}>', '<div className="bb-page"><header className="bb-bar1"><h2>PLAYOFFS<small> SEASON {seasonNumber}</small></h2><span className="bb-sp" />' + share + '</header>' +
      screen([['BRACKET', bracket], ['SERIES', champ + series + '{!activeMatchId && !champion && !elimInPlayoffs && <p className="bb-none">Pick a series in the bracket, or tap the button below.</p>}'], ['STANDINGS', stand + awards], ['LEADERS', lead + highs], ['MY TEAM', mine]], bar + '<div className="bb-acts">' + next + sims + again + '</div>',
        'go={champion ? "champ" : activeMatchId ? activeMatchId + (playoffResult ? "r" + (playoffResult.myScore || "") : "") : ""} to={champion || (activeMatchId && (() => { const m = getPlayoffMatchup(bracket, activeMatchId)?.matchup; return m && m.top && m.bot; })()) ? "SERIES" : "BRACKET"}'));
    return k.t;
  });
  // nothing jumps the page around any more
  s = s.replace(/setTimeout\(\(\)=>\{ ?const el=document\.getElementById\([^)]*\); ?if\(el\) ?el\.scrollIntoView\([^)]*\); ?\},\d+\);/g, '');
  return s;
}
export const frameParts = `
const ShareRow = ({ copy, link, image }) => <div className="bb-share"><button type="button" onClick={link}>SHARE</button><button type="button" onClick={image}>PICTURE</button></div>;
const Paged = ({ children, k, onEnd }) => {
  const box = useRef(null), body = useRef(null); const [cuts, setCuts] = useState([0]); const [at, setAt] = useState(0); const [full, setFull] = useState(0); const down = useRef(null), wheel = useRef(0);
  useEffect(() => { setAt(0); }, [k]);
  useEffect(() => {
    const o = box.current, n = body.current; if (!o || !n) return; let raf = 0;
    const measure = () => {
      const room = o.clientHeight, all = n.scrollHeight; if (room < 40) return; setFull(all);
      if (all <= room + 2) { setCuts((c) => (c.length === 1 ? c : [0])); return; }
      const H = room - 58, top = n.getBoundingClientRect().top, bits = [];
      n.querySelectorAll(".bb-card,.atom,tr,button,img,select,input,div,p,span,h2,h3").forEach((e) => {
        const p = e.parentElement.closest(".bb-card,.atom,tr,button"); if (p && n.contains(p)) return;
        const own = e.matches(".bb-card,.atom,tr,button,img,select,input") || [...e.childNodes].some((x) => x.nodeType === 3 && x.nodeValue.trim()); if (!own) return;
        const r = e.getBoundingClientRect(); if (r.height > 0 && r.height < H * 0.9) bits.push([r.top - top, r.bottom - top]);
      });
      const out = [0]; let s = 0;
      while (all - s > H + 2 && out.length < 80) { let e = s + H, moved = true; while (moved) { moved = false; for (const [a, b] of bits) if (a < e - 0.5 && b > e + 0.5 && a > s + 30) { e = a; moved = true; } } if (e <= s + 30) e = s + H; e = Math.floor(e); out.push(e); s = e; }
      setCuts((c) => (c.length === out.length && c.every((v, i) => v === out[i]) ? c : out));
    };
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); }; const ro = new ResizeObserver(soon); ro.observe(o); ro.observe(n); soon(); return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  const last = cuts.length - 1, pg = Math.min(at, last), end = pg < last ? cuts[pg + 1] : full, go = (d) => { const x = Math.max(0, Math.min(last, pg + d)); setAt(x); if (x >= last - 1 && onEnd) onEnd(); };
  return <div className="bb-paged" ref={box}
    onTouchStart={(e) => { down.current = [e.touches[0].clientX, e.touches[0].clientY]; }} onTouchEnd={(e) => { if (!down.current || !last) return; const dx = e.changedTouches[0].clientX - down.current[0], dy = e.changedTouches[0].clientY - down.current[1]; down.current = null; const d = Math.abs(dx) > Math.abs(dy) ? dx : dy; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1); }}
    onWheel={(e) => { if (!last || Math.abs(e.deltaY) < 8 || Date.now() - wheel.current < 420) return; wheel.current = Date.now(); go(e.deltaY > 0 ? 1 : -1); }}>
    <div className="bb-win" style={last ? { height: Math.max(0, end - cuts[pg]) } : undefined}><div ref={body} className="bb-body" style={last ? { transform: "translateY(" + -cuts[pg] + "px)" } : undefined}>{children}</div></div>
    {last > 0 && <nav className="bb-pager" aria-label="Pages"><button type="button" onClick={() => go(-1)} disabled={pg === 0} aria-label="Page before">BACK</button><span>{pg + 1} OF {last + 1}</span><button type="button" onClick={() => go(1)} disabled={pg === last} aria-label="Next page">MORE</button></nav>}
  </div>;
};
const Screen = ({ tabs, foot, go, to }) => {
  const [on, setOn] = useState(tabs[0][0]); useEffect(() => { if (to) setOn(to); }, [go, to]);
  const cur = tabs.find((t) => t[0] === on) || tabs[0];
  return <>{tabs.length > 1 && <div className="bb-tabs" role="tablist">{tabs.map(([n]) => <button key={n} type="button" role="tab" aria-selected={n === cur[0]} className={n === cur[0] ? "on" : ""} onClick={() => setOn(n)}>{n}</button>)}</div>}
    <Paged key={cur[0]} k={go}>{cur[1]}</Paged><footer className="bb-foot">{foot}</footer></>;
};
`;
export const frameCss = `
html, body, #root { height: 100%; margin: 0; overflow: hidden; }
#root > div:has(aside) { height: 100dvh; min-height: 0 !important; overflow: hidden; box-sizing: border-box; padding: 0 !important; }
#root div:has(> aside) { height: 100%; min-height: 0 !important; box-sizing: border-box; }
#root div:has(> aside) > div:has(> .bb-page) { height: 100%; min-height: 0; min-width: 0; box-sizing: border-box; padding: 14px 20px !important; }
.bb-page { display: flex; flex-direction: column; height: 100%; min-height: 0; max-width: 1100px; margin: 0 auto; }
.bb-bar1 { flex: none; display: flex; align-items: center; gap: 8px 16px; margin-bottom: 10px; } .bb-bar1 h2 { margin: 0; font-size: 30px; font-weight: 600; line-height: 1.1; color: #f2ead8; } .bb-bar1 small { font-size: 18px; color: #c9c2b0; } .bb-bar1 b { font: 600 18px Oswald, sans-serif; color: #e7c75a; } .bb-bar1 .up { color: #e7c75a; } .bb-sp { flex: 1; }
.bb-bar1 button, .bb-pager button { min-height: 42px; padding: 0 16px; border: 0; border-radius: 6px; background: #3a342b; color: #f2ead8; font-size: 16px; font-weight: 600; cursor: pointer; } .bb-share { display: flex; gap: 8px; }
.bb-prog { flex: none; height: 6px; margin-bottom: 12px; border-radius: 3px; background: #2c2822; overflow: hidden; } .bb-prog i { display: block; height: 100%; background: #d4af37; }
.bb-tabs { flex: none; display: flex; gap: 6px; margin-bottom: 12px; } .bb-tabs button { flex: 1; min-height: 46px; padding: 0 6px; border: 2px solid #463f35; border-radius: 6px; background: #1e1b14; color: #c9c2b0; font-size: 18px; font-weight: 600; cursor: pointer; } .bb-tabs .on { background: #d4af37; border-color: #d4af37; color: #16140f; }
.bb-paged { position: relative; flex: 1; min-height: 0; overflow: hidden; } .bb-win { overflow: hidden; } .bb-body { will-change: transform; }
.bb-pager { position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 16px; height: 50px; background: #16140f; } .bb-pager span { min-width: 76px; text-align: center; font: 600 17px Oswald, sans-serif; color: #c9c2b0; } .bb-pager button { min-width: 110px; } .bb-pager button:disabled { opacity: .35; cursor: default; }
.bb-foot { flex: none; padding-top: 10px; } .bb-foot button { min-height: 52px !important; border: 0 !important; border-radius: 6px !important; background: #3a342b !important; color: #f2ead8 !important; font-size: 19px !important; font-weight: 600 !important; padding: 0 22px !important; box-shadow: none !important; } .bb-foot > div > button:first-child, .bb-now > div > div:last-child > button:first-child { background: #d4af37 !important; color: #16140f !important; } .bb-foot button:disabled { opacity: .5; }
.bb-foot > div { display: flex !important; flex-wrap: wrap; gap: 8px !important; justify-content: center !important; margin: 0 !important; padding: 0 !important; } .bb-now + .bb-acts > button { background: #3a342b !important; color: #f2ead8 !important; } .bb-acts:empty { display: none !important; } .bb-foot > .bb-now { display: block !important; margin-bottom: 8px !important; padding: 10px 14px !important; border: 3px solid #d4af37; border-radius: 10px; background: #1e1b14; }
.bb-none { margin: 60px 0; text-align: center; font-size: 18px; color: #c9c2b0; }
@media (max-width: 767px) {
  #root > div:has(> aside) { display: flex !important; } #root div:has(> aside) > div:has(> .bb-page) { flex: 1 1 0 !important; padding: 10px 12px !important; }
  .bb-bar1 { margin-bottom: 8px; flex-wrap: wrap; } .bb-bar1 h2 { font-size: 24px; } .bb-bar1 small { font-size: 15px; } .bb-bar1 b { font-size: 16px; } .bb-bar1 button { min-height: 36px; padding: 0 10px; font-size: 14px; } .bb-prog { margin-bottom: 8px; }
  .bb-bar1 b + .bb-sp ~ button, .bb-bar1 .bb-share { display: none; } .bb-foot > div:has(> button:nth-child(4)) { display: grid !important; grid-template-columns: 1fr 1fr; }
  table { min-width: 0 !important; } tr > :nth-child(n+8) { display: none; } tr:has(> :nth-child(9)) > :nth-child(2) { display: none; } td, th { padding: 6px 4px !important; }
  div:has(> div > table), div:has(> table + table) { display: block !important; } .bb-toast { width: max-content; } .bb-toast button:nth-of-type(-n+2) { display: none; }
  .bb-opp { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px !important; } .bb-opp > div { min-width: 0 !important; padding: 6px 2px !important; } .bb-opp > div > div:nth-child(2) { white-space: normal !important; overflow-wrap: anywhere; font-size: 12px !important; } .bb-opp > div > div:nth-child(n+3) { display: none !important; }
  .bb-tabs { gap: 4px; margin-bottom: 8px; } .bb-tabs button { min-height: 42px; font-size: 14px; padding: 0 2px; } .bb-foot { padding-top: 8px; } .bb-foot button { min-height: 46px !important; padding: 0 13px !important; font-size: 16px !important; } .bb-foot > div { gap: 6px !important; }
}
`;
