// Josh's narration. One file per clip. The same lines are spoken and burned on screen.
//   tools/social/scripts/2026-12-09-daily.txt
//   tools/social/scripts/2026-12-09-vault.txt
//   tools/social/scripts/2026-12-09-h2h.txt
// A .json file with { "hook": "...", "lines": ["..."] } is accepted too.
// If the dated file is missing, a .draft.txt is written and that clip is not rendered.
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'scripts');
const MODES = ['daily', 'vault', 'h2h'];

function dated(date, mode, ext) {
  return path.join(DIR, date + '-' + mode + ext);
}

function parseText(raw) {
  const lines = [];
  let hook = '';
  let sample = false;
  String(raw || '').split(/\r?\n/).forEach(row => {
    const s = row.trim();
    if (!s || s.charAt(0) === '#') return;
    if (/^sample$/i.test(s)) { sample = true; return; }
    const h = s.match(/^hook:\s*(.+)$/i);
    if (h) { hook = h[1].trim(); return; }
    lines.push(s);
  });
  return { hook, lines, sample };
}

function readFile(file) {
  if (!fs.existsSync(file)) return null;
  if (/\.json$/i.test(file)) {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    const lines = (j.lines || []).map(s => String(s).trim()).filter(Boolean);
    return { hook: String(j.hook || '').trim(), lines, sample: !!j.sample, file };
  }
  const parsed = parseText(fs.readFileSync(file, 'utf8'));
  parsed.file = file;
  if (/^sample-/i.test(path.basename(file))) parsed.sample = true;
  return parsed;
}

function load(date, mode) {
  return readFile(dated(date, mode, '.txt')) || readFile(dated(date, mode, '.json'));
}

function loadSample(mode) {
  return readFile(path.join(DIR, 'sample-' + mode + '.txt'));
}

function narration(script) {
  return (script.lines || []).join(' ');
}

function draftText(facts, mode) {
  const theme = (facts.theme && facts.theme.title) || "today's auction";
  const star = (facts.players || [])[0];
  const lines = [];
  if (mode === 'vault') {
    lines.push('The Vault. Collect the cards. Build your five.');
    lines.push('Lock the quarter. Chase the win.');
  } else if (mode === 'h2h') {
    lines.push('Head to head. Same phone. You against me.');
    lines.push('Draft your five, then play the series.');
  } else {
    lines.push('Daily number ' + facts.dayNo + '. ' + theme + '.');
    if (star) lines.push(star.name + ' is in the pool. Bid or pass.');
    lines.push('One try. Beat the house.');
  }
  lines.push('Play free at playstartingfive.com');
  const hook = mode === 'vault' ? 'THE VAULT' : mode === 'h2h' ? 'YOU VS ME' : 'BEAT THE HOUSE';
  return [
    '# DRAFT. This file is not rendered. Edit it, then save as ' + facts.date + '-' + mode + '.txt',
    'hook: ' + hook,
    ''
  ].concat(lines).join('\n') + '\n';
}

function writeDraft(facts, mode) {
  fs.mkdirSync(DIR, { recursive: true });
  const file = dated(facts.date, mode, '.draft.txt');
  fs.writeFileSync(file, draftText(facts, mode));
  return file;
}

module.exports = { DIR, MODES, load, loadSample, narration, writeDraft, parseText };
