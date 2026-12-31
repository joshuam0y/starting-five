// Budget Ball (budget-ball/): the React game from github.com/joshuam0y/nba-budget-ball, built in Starting Five's look.
// Run: node tools/build-budget-ball.mjs /path/to/nba-budget-ball   (run npm ci there first)
// The source folder is copied and never changed. Never hand-edit budget-ball/app/: change this file or the source and rebuild.
import { cpSync, readFileSync, writeFileSync, rmSync, mkdtempSync, readdirSync, statSync, symlinkSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { photoIds } from './photo-ids.mjs';
import { draftScreen, screenCss } from './budget-ball/screen.mjs';
const SRC = path.resolve(process.argv[2] || '.'), ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'budget-ball/app');
const W = mkdtempSync(path.join(os.tmpdir(), 'bb-'));
for (const f of ['src', 'public', 'index.html', 'package.json']) cpSync(path.join(SRC, f), path.join(W, f), { recursive: true });
// The old "most picked" database is gone: the counts live in Starting Five's own (supabase/games.sql). Five picks go out as one call.
writeFileSync(path.join(W, 'src/supabase.js'), `import { FACES } from "./faces";
const call = (fn, b) => fetch("https://feozimahsjhnvlqlkwyh.supabase.co/rest/v1/rpc/" + fn, { method: "POST", keepalive: true, headers: { apikey: "sb_publishable_IejaVhDl93-NonWwHdeeIA_zBRDGXv9", "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => { if (!r.ok) throw new Error("HTTP " + r.status); const t = await r.text(); return t ? JSON.parse(t) : null; });
let names = [], sent = null;
export const supabase = {
  rpc: (_, { player_name }) => { names.push(player_name); return sent = sent || new Promise((ok) => setTimeout(() => { const l = names; names = []; sent = null; call("add_budget_picks", { p_names: l }).then(ok, ok); }, 50)); },
  from: () => ({ select: () => ({ order: () => ({ limit: (n) => call("top_budget_picks", { p_limit: 30 }).then((d) => ({ data: (d || []).filter((x) => FACES[x.player_name]).slice(0, n), error: null }), () => ({ data: [], error: null })) }) }) }),
};
`);
symlinkSync(path.join(SRC, 'node_modules'), path.join(W, 'node_modules'));
readdirSync(path.join(W, 'public')).filter(f => !/\.csv$/.test(f)).forEach(f => rmSync(path.join(W, 'public', f)));   // only the data: no music
const C = {};
const to = (hex, list) => list.split(' ').forEach(c => { C['#' + c] = hex; });
to('#16140f', '080f1e 020617 0a1221 030712 0c1222 0d1626'); to('#1a1712', '0b1220 131a2e'); to('#1e1b14', '0f172a 111827'); to('#2c2822', '1e293b 1f2937 1e3a5f 0d2137');
to('#463f35', '334155'); to('#8f887a', '475569'); to('#5a5245', '4b5563 374151'); to('#8a6d1f', '3b82f6 4c1d95 1d4ed8'); to('#a59e8e', '64748b 78716b'); to('#c9c2b0', '94a3b8 9ca3af'); to('#f2ead8', 'e2e8f0 e5e7eb f8fafc f1f5f9 cbd5e1');
to('#e7c75a', '60a5fa 93c5fd 38bdf8 facc15 fde68a'); to('#e0a872', '67e8f9'); to('#9fb4c7', '6366f1 c7d2fe e0f2fe'); to('#d9d1bf', 'a78bfa c084fc c4b5fd 8b5cf6'); to('#c98f5a', 'f472b6 ec4899 f97316');
to('#d4af37', 'fbbf24 f59e0b eab308'); to('#b8962e', 'd97706'); to('#3a3320', '0369a1 3b0764 78350f 92400e 431407');
const rgb = { '15,23,42': '30,27,20', '8,15,30': '16,14,10', '30,41,59': '44,40,34', '96,165,250': '231,199,90', '251,191,36': '212,175,55', '56,189,248': '231,199,90', '59,130,246': '212,175,55', '99,102,241': '212,175,55' };
function brand(s) {
  s = s.replace(/linear-gradient\(135deg, ?#22c55e, ?#16a34a\)/gi, '#d4af37').replace(/linear-gradient\(135deg, ?#(?:475569|334155), ?#(?:334155|1e293b|64748b)\)/gi, '#334155').replace(/linear-gradient\(180deg, ?#(?:0f172a|1e293b)(?: 0%)?, ?#(?:0b1220|0c1222|0f172a)(?: 100%)?\)/gi, '#0f172a');
  s = s.replace(/linear-gradient\(135deg, ?#60a5fa, ?#a78bfa, ?#f472b6\)/gi, 'linear-gradient(#e7c75a,#d4af37)');
  s = s.replace(/linear-gradient\((?:135|90)deg, ?#f59e0b, ?#d97706\)/gi, '#d4af37');
  s = s.replace(/style=\{\{[^\n]*?\}\}/g, m => /#d4af37/.test(m) && /background/.test(m) ? m.replace(/"(?:white|#fff|#ffffff)"/g, '"#16140f"') : m);
  s = s.replace(/\bcolor: ?"#(?:334155|475569)"/g, 'color:"#a59e8e"');   // readable small print
  s = s.replace(/style=\{\{[^\n]*?\}\}/g, m => /rgba\(255,255,255,0\.[23]\d?\)/.test(m) && /color: ?"(?:white|#fff)"/.test(m) ? m.replace(/rgba\(255,255,255,0\.[23]\d?\)/g, '#16140f').replace(/color: ?"(?:white|#fff)"/, 'color:"#f2ead8"') : m);
  s = s.replace(/#[0-9a-fA-F]{6}\b/g, m => C[m.toLowerCase()] || m);
  s = s.replace(/rgba\((\d+), ?(\d+), ?(\d+)/g, (m, a, b, c) => rgb[a + ',' + b + ',' + c] ? 'rgba(' + rgb[a + ',' + b + ',' + c] : m);
  // any blue or purple that is left: dark ones become the dark brown, light ones cream
  const cold = (r, g, b) => b > r + 10 && b >= g, calm = (r, g, b) => { const l = (r + g + b) / 3; return l < 60 ? [26, 23, 18] : l < 130 ? [138, 109, 31] : [217, 209, 191]; };
  s = s.replace(/#([0-9a-fA-F]{6})\b/g, (m, h) => { const v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); return m.toLowerCase() !== '#9fb4c7' && cold(...v) ? '#' + calm(...v).map(x => x.toString(16).padStart(2, '0')).join('') : m; });
  s = s.replace(/rgba\((\d+), ?(\d+), ?(\d+)/g, (m, r, g, b) => cold(+r, +g, +b) ? 'rgba(' + calm(+r, +g, +b).join(',') : m);
  s = s.replace(/'Segoe UI', ?system-ui(?:, ?sans-serif)?/g, "Barlow,system-ui,sans-serif");
  s = s.replace(/fontSize: ?(8|9|10|11|12|13)\b/g, (m, n) => 'fontSize:' + ({ 8: 12, 9: 13, 10: 13, 11: 14, 12: 15, 13: 15 })[n]);   // small print people can read
  s = s.replace(/NBA BUDGET BALL/g, 'BUDGET BALL').replace(/NBA Budget Ball/g, 'Budget Ball');
  s = s.replace(/(?:[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u25B6]\uFE0F?\u200D?)+ ?/gu, '');   // no emoji
  s = s.replace(/letterSpacing: ?[\d.]+/g, 'letterSpacing:0').replace(/borderRadius: ?(1[1-9]|20)\b/g, 'borderRadius:10').replace(/fontWeight: ?(800|900)\b/g, 'fontWeight:700').replace(/boxShadow: ?"[^"]*"/g, 'boxShadow:"none"');
  s = s.replace(/style=\{\{[^\n]*?\}\}/g, m => /fontSize: ?(1[89]|[2-9]\d)\b/.test(m) && !/fontFamily/.test(m) ? m.replace('style={{', "style={{fontFamily:'Oswald, sans-serif',") : m);   // big words and numbers
  s = s.replace(/>(Yes|No) \u2014 /g, '>$1, ');
  return s.replace(/(\}|\d) \u2013 (?=\{|\d)/g, '$1 - ').replace(/ [\u2014\u2013] /g, ' | ').replace(/\u2014/g, '|').replace(/\u2013/g, '-').replace(/ \u00B7 /g, ' | ');
}
const walk = d => readdirSync(d).forEach(f => { const p = path.join(d, f); if (statSync(p).isDirectory()) return walk(p); if (/\.(jsx?|css)$/.test(f)) writeFileSync(p, brand(readFileSync(p, 'utf8'))); });
// photos: nba.com first, basketball-reference when that one is missing
const find = photoIds(ROOT), faces = {}; let faceless = 0; const spans = {};
readFileSync(path.join(SRC, 'public/all_nba_filtered.csv'), 'utf8').split('\n').slice(1).forEach(l => { const c = l.split(','); if (!c[1]) return; const x = spans[c[1]] = spans[c[1]] || [9999, 0]; x[0] = Math.min(x[0], c[3]); x[1] = Math.max(x[1], c[3]); });
Object.entries(spans).forEach(([n, [a, b]]) => { const o = find(n, a, b); if (o) faces[n] = [o.nba, o.id]; else faceless++; });
console.log(Object.keys(faces).length + ' photos, ' + faceless + ' players without one');
writeFileSync(path.join(W, 'src/App.jsx'), draftScreen(readFileSync(path.join(W, 'src/App.jsx'), 'utf8')));
// every browser dropdown becomes the game's own (Drop, in budget-ball/frame.mjs)
for (const f of ['src/App.jsx', 'src/LeagueLeaders.jsx']) { const q = path.join(W, f); let t = readFileSync(q, 'utf8').replace(/<select\b/g, '<Drop').replace(/<\/select>/g, '</Drop>'); t = f === 'src/App.jsx' ? 'import { createPortal } from "react-dom";\n' + t + '\nexport { Drop };\n' : 'import { Drop } from "./App";\n' + t; writeFileSync(q, t); }
walk(path.join(W, 'src'));
writeFileSync(path.join(W, 'src/faces.js'), 'export const FACES = ' + JSON.stringify(faces) + ';\n');
const A = path.join(W, 'src/App.jsx'); let a = readFileSync(A, 'utf8');
const swap = (from, to2, many) => { const n = a.split(from).length - 1; if (!n) throw new Error('not found: ' + from); a = a.split(from).join(to2); };
swap('fetch("/all_nba_filtered.csv")', 'fetch("./all_nba_filtered.csv")'); swap('fetch("/current_nba_filtered.csv")', 'fetch("./current_nba_filtered.csv")');
swap('window.location.origin', '(window.location.origin + "/budget-ball/")');
swap('const SOUNDTRACK_TRACKS = ["/1.mp3", "/2.mp3", "/3.mp3", "/4.mp3"];', 'const SOUNDTRACK_TRACKS = [""];');
swap('new Audio(SOUNDTRACK_TRACKS[0])', '({ addEventListener() {}, removeEventListener() {}, pause() {}, load() {}, play: () => Promise.resolve() })');
// no visitor counters of the old site's host
swap('import { Analytics } from "@vercel/analytics/react";', ''); swap('import { SpeedInsights } from "@vercel/speed-insights/react";', ''); swap('<Analytics />', ''); swap('<SpeedInsights />', '');
// how to play, in plain words
const card = (h, t) => `<div style={{ marginBottom: 10, background: "#2c2822", borderRadius: 8, padding: "12px 14px", fontSize: 16, lineHeight: 1.45, color: "#c9c2b0" }}><strong style={{ color: "#f2ead8" }}>${h}</strong> ${t}</div>`;
a = a.replace(/\{showTutorial && \([\s\S]*?(?=\{showTrophyCase && \()/, `{showTutorial && (
  <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
    <div role="dialog" aria-label="How to play" style={{ background: "#1e1b14", borderRadius: 10, border: "3px solid #d4af37", maxWidth: 460, maxHeight: "94vh", overflow: "auto", padding: 22 }}>
      <h2 style={{ margin: "0 0 14px", fontSize: 30, fontWeight: 600, color: "#f2ead8" }}>HOW TO PLAY</h2>
      ${card('Pick five players.', 'You have \${BUDGET} to spend. Stars cost the most.').replace('\\$', '$')}
      ${card('Play them where they belong.', 'A guard at center loses a lot.')}
      ${card('Build a team.', 'Teammates from the same real team help each other. Mix scoring, passing, defense and size.')}
      ${card('Win the title.', 'Play each game or sim the season, then the playoffs.')}
      <button onClick={dismissTutorial} style={{ width: "100%", marginTop: 6, background: "#d4af37", color: "#16140f", border: "none", borderRadius: 6, padding: 14, fontSize: 20, fontWeight: 600, cursor: "pointer" }}>START</button>
    </div>
  </div>
)}

      `);
if (!a.includes('Play them where they belong.')) throw new Error('help text not replaced');
a = a.replace(/OOP: Adjacent \u00D70\.82 \| Wrong \u00D70\.65/g, 'Next to his own spot he plays at 82%, further away at 65%');
a = a.replace(/color: full && !inSeason \? "white"/, 'color: full && !inSeason ? "#16140f"');
swap("'s lineup | paste the code to try it or build your own!", "'s Budget Ball five. Paste the code to try it, or build your own!");
a = a.replace(/(\{topPicks\.length > 0 && \(\s*<div )/, '$1className="bb-top5" '); if (!a.includes('bb-top5')) throw new Error('most drafted row not found');
// one achievement at a time, gone after four seconds: eight at once covered the page
swap('{newlyUnlockedAchievements.map(', '{newlyUnlockedAchievements.slice(0, 1).map('); a = a.replace(/top: ?12 ?\+ ?idx ?\* ?44/g, 'top: 8').replace(/<div key=\{id\} style=/g, '<div key={id} className="bb-toast" style='); if (/idx ?\* ?44/.test(a)) throw new Error('achievement position not replaced');
// the gold ball in place of the basketball emoji, and no emoji icons beside words
a = a.replace(/<div style=\{\{fontSize:48,marginBottom:12\}\}>\u{1F3C0}<\/div>/u, '<img src="/assets/icon-192.png" alt="" width="96" height="96" style={{borderRadius:18,marginBottom:12}} />');
a = a.replace(/<span style=\{\{ ?fontSize: ?1\d ?\}\}>\p{Extended_Pictographic}\uFE0F?<\/span>/gu, '');
// the sound box in the corner goes with the music: the wrapper of every sound button is hidden
a = a.replace(/(<button onClick=\{ ?\(\) ?=> ?setSoundOn\(\(s\) ?=> ?!s\)\} )style=\{\{/g, '$1data-snd="1" style={{').replace(/(<button onClick=\{skipSong\} )style=\{\{/g, '$1data-snd="1" style={{');
writeFileSync(A, a);
writeFileSync(path.join(W, 'src/index.css'), readFileSync(path.join(W, 'src/index.css'), 'utf8') + `
[data-snd], div:has(> [data-snd]) { display: none !important; }
button, h1, h2, h3 { font-family: Oswald, 'Arial Narrow', sans-serif !important; letter-spacing: .01em; }
h1 { font-weight: 600 !important; }
@media (max-width: 767px) {   /* phones: the side menu is a strip on top, and nothing is wider than the screen */
  div:has(> aside) { flex-direction: column !important; padding: 0 !important; }
  aside { position: static !important; bottom: auto !important; right: 0 !important; width: auto !important; display: flex !important; flex-direction: row !important; align-items: center !important; gap: 6px !important; padding: 5px 8px !important; overflow-x: auto; border-right: 0 !important; border-bottom: 1px solid #463f35; z-index: 60 !important; }
  div:has(> div > table), div:has(> div > div > table) { grid-template-columns: minmax(0, 1fr) !important; }
  .bb-top5 { display: none !important; }
  div:has(> .bb-empty) { display: none !important; }
  aside > * { flex: none !important; width: auto !important; margin: 0 !important; min-height: 38px; }
  aside [title="Hide menu"], aside > div:has(> [title="Hide menu"]) { display: none !important; }
  div:has(> aside) > div:not([style*="fixed"]) { margin-left: 0 !important; margin-right: 0 !important; min-width: 0 !important; width: 100% !important; max-width: 100% !important; box-sizing: border-box !important; padding-left: 12px !important; padding-right: 12px !important; }
}
${screenCss}button:focus-visible, input:focus-visible { outline: 3px solid #e7c75a !important; outline-offset: 2px; }
`);
writeFileSync(path.join(W, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Budget Ball | Starting Five</title>
<link rel="icon" href="/favicon.ico?v=2"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Barlow:wght@400;500;600;700;800&display=swap" rel="stylesheet"></head>
<body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>
`);
writeFileSync(path.join(W, 'vite.config.js'), "import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\nexport default defineConfig({ base: './', plugins: [react()], resolve: { preserveSymlinks: true }, build: { rollupOptions: { output: { entryFileNames: 'app.js', chunkFileNames: '[name].js', assetFileNames: '[name][extname]' } } } })\n");
execFileSync('node', [path.join(SRC, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', path.join(W, 'dist'), '--logLevel', 'warn'], { cwd: W, stdio: 'inherit' });
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); cpSync(path.join(W, 'dist'), OUT, { recursive: true }); rmSync(W, { recursive: true, force: true });
console.log('built', readdirSync(OUT).map(f => f + ' ' + Math.round(statSync(path.join(OUT, f)).size / 1024) + ' KB').join(', '));
