// Regression checks for problems found by playing: node tools/test-regressions.js
// Each block names the bug it guards. Fast (well under a minute); the browser ones (phone layouts, the Daily SOLD cards,
// sim-to stopping before tip-off, the Cup going back to the schedule) are in the puppeteer check the maintainer runs.
const fs = require("fs");
global.window = global;
console.warn = () => {};
["data/league2012.js", "data/drafts.js", "data/draft-prior.js", "data/targets.js", "data/cap-history.js", "data/coaches.js", "data/history.js", "data/personalities.js",
  "data/career-prior.js", "data/picks-2012.js", "data/awards-prior.js", "data/schedules.js", "data/tendencies.js", "data/tendency-history.js", "data/defense-history.js",
  "js/engine.js", "js/cba.js", "js/future.js", "js/trade.js", "js/freeagency.js", "js/mood.js", "js/draft.js", "js/draft-gen.js", "js/rookies.js", "js/progression.js",
  "js/coaches.js", "js/awards.js", "js/news.js", "js/stories.js", "js/league.js", "js/positions.js"].forEach(f => { if (fs.existsSync(f)) require("../" + f); });
const F = window.FUTURE, E = window.ENGINE, L = window.LEAGUE, G = window.DRAFTGEN, S = window.STORIES, PROG = window.PROG;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok  ", m); } else { fail++; console.log("  FAIL", m); } };

// --- robot refs and the AI replay center change the game (they were only headlines) ---
{
  const s = L.newLeague("SAS", { seed: 5 });
  F.eraFor(s, 2031);
  s.future.changes.push({ id: "robotRefs", year: 2031, announced: 2030 });
  const r = F.eraFor(s, 2031);
  ok(Math.abs(r.foul - 0.9) < 1e-9 && Math.abs(r.home - 0.5) < 1e-9, "robot refs: 10% fewer fouls, half the home edge (" + r.foul + ", " + r.home + ")");
  ok(F.eraFor(s, 2030).foul === 1, "robot refs start the season they were approved for");
  const s2 = L.newLeague("SAS", { seed: 5 });
  F.eraFor(s2, 2031); s2.future.hl = { aiRef: 2031 };
  ok(Math.abs(F.eraFor(s2, 2031).foul - 0.95) < 1e-9 && Math.abs(F.eraFor(s2, 2031).home - 0.75) < 1e-9, "the AI replay headline also changes the calls");
  s2.settings = { futureRules: false };
  ok(F.eraFor(s2, 2031).foul === 1, "with future rules switched off, headlines change nothing");
  // in the engine: free throws drop with robot refs (same teams, same seed)
  const fta = era => { const st = L.newLeague("SAS", { seed: 21 }); st.season.era = era; L.advance(st, { days: 12 }); let a = 0, n = 0;
    Object.values(st.season.boxScores).forEach(bx => { if (!bx.home || !bx.home.box) return; n++; [bx.home, bx.away].forEach(sd => sd.box.forEach(rw => { a += rw.fta || 0; })); }); return a / Math.max(1, n); };
  const base = Object.assign({}, E.eraFor(2026)), robo = Object.assign({}, base, { foul: 0.9, home: 0.5 });
  const f0 = fta(base), f1 = fta(robo);
  ok(f1 < f0 * 0.97, "robot refs mean fewer free throws per game (" + f0.toFixed(1) + " -> " + f1.toFixed(1) + ")");
}

// --- rule changes are the GM's call: no answer or NO CHANGE keeps things as they are; an alternative is what you get ---
{
  const s = L.newLeague("SAS", { seed: 9 });
  s.year = 2030; F.eraFor(s, 2031);
  s.future.vote = { id: "shotClock20", year: 2031, announced: 2030 };
  F.castVote(s, "none");
  ok(!s.future.changes.some(c => /shotClock/.test(c.id)), "NO CHANGE keeps the 24-second clock");
  s.future.vote = { id: "shotClock20", year: 2031, announced: 2030 };
  F.castVote(s, "shotClock28");
  ok(s.future.changes.some(c => c.id === "shotClock28") && !s.future.changes.some(c => c.id === "shotClock20"), "picking 28 seconds gives 28, not 20");
  ok(F.eraFor(s, 2031).pace < F.eraFor(s, 2030).pace, "a 28-second clock slows the game down");
  s.future.vote = { id: "robotRefs", year: 2032, announced: 2031 };
  F.castVote(s, "replayAll");
  ok(Math.abs(F.eraFor(s, 2032).home - 0.8) < 1e-9, "AI REPLAY ONLY: a smaller step than robot refs");
}

// --- locker-room choices say what they did (mood moves the rating about 1 per 13, and team chemistry) ---
{
  const s = L.newLeague("SAS", { seed: 3 });
  const r = Object.keys(s.players).map(k => s.players[k]).filter(p => p.team === "SAS").sort((a, b) => b.ovr - a.ovr);
  const A = r[0], B = r[1];
  A.mood = 50; B.mood = 50;
  s.stories = s.stories || {};
  const res = S.answer(s, { type: "storyFeud", story: true, ids: [A.id, B.id], a: A.id, b: B.id }, "a");
  ok(res && /Effect:/.test(res.text) && res.text.indexOf(A.name) >= 0 && res.text.indexOf(B.name) >= 0, "siding in a feud shows both players' mood change (" + (res && res.text) + ")");
  ok(A.mood > 50 && B.mood < 50, "and the moods really moved");
  ok(!/no longer wants a trade/.test(res.text), "only real trade-request changes are listed");
}

// --- draft classes: no duplicate prospects, no "Son of" tags anywhere ---
{
  let dupes = 0, sonTags = 0;
  for (let y = 2027; y <= 2034; y++) {
    const c = G.generate(y, PROG.mulberry32(y * 7));
    const seen = {};
    c.forEach(p => { if (seen[p.name]) dupes++; seen[p.name] = 1; if (/son of/i.test(JSON.stringify(p.tags || p.note || ""))) sonTags++; });
  }
  ok(dupes === 0, "no prospect twice in one class (" + dupes + ")");
  ok(sonTags === 0, "no Son of tags");
  const ui = fs.readFileSync("js/ui-draft.js", "utf8");
  ok(!/Son of/.test(ui), "the draft screen never prints Son of");
}

// --- healed players come back: a healed injury is cleared so the rotation can use him again ---
{
  const s = L.newLeague("SAS", { seed: 4 });
  const p = Object.keys(s.players).map(k => s.players[k]).find(q => q.team === "SAS");
  p.injury = { type: "Ankle", games: 3 };   // left on the player with no live injury behind it (the old TODAY copy)
  L.advance(s, { days: 1 });
  ok(!p.injury, "a stale injury on a healthy player is cleared");
  let played = 0;
  L.advance(s, { days: 6 });
  Object.values(s.season.boxScores).forEach(bx => [bx.home, bx.away].forEach(sd => (sd && sd.box || []).forEach(rw => { if (rw.id === p.id && rw.min > 0) played++; })));
  ok(played > 0, "and he plays again (" + played + " games)");
}

// --- the rule pop-up and world news: one pop-up each, never a second gold banner ---
{
  const bn = fs.readFileSync("js/ui-bignews.js", "utf8");
  ok(/popped\[/.test(bn), "the gold banner skips news that has its own pop-up");
}

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
