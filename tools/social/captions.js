// Turn script lines into on-screen times. ElevenLabs character alignment when we have it.
// Otherwise each line takes a share of the clip, by length.
'use strict';
const fs = require('fs');

function stamp(t) {
  const s = Math.max(0, t);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h + ':' + String(m).padStart(2, '0') + ':' + sec.toFixed(2).padStart(5, '0');
}

function estimate(lines, seconds) {
  const weights = lines.map(l => Math.max(8, l.length));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const dur = Math.max(1, seconds || 26);
  let t = 0.35;
  return lines.map((line, i) => {
    const w = Math.max(0.8, (dur - 0.5) * weights[i] / sum);
    const cue = { line, start: t, end: Math.min(dur - 0.05, t + w) };
    t = cue.end;
    return cue;
  });
}

function fromAlignment(lines, alignment, seconds) {
  if (!alignment || !alignment.characters || !alignment.characters.length) return estimate(lines, seconds);
  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds || [];
  const ends = alignment.character_end_times_seconds || [];
  const full = chars.join('');
  let at = 0;
  return lines.map((line, i) => {
    const slice = full.slice(at);
    let pos = slice.indexOf(line);
    if (pos < 0) pos = 0;
    const a = at + pos;
    const b = Math.min(chars.length - 1, a + line.length - 1);
    at = Math.min(chars.length, b + 1);
    if (at < chars.length && chars[at] === ' ') at++;
    const start = starts[a] != null ? starts[a] : 0;
    const end = ends[b] != null ? ends[b] : start + 0.6;
    return { line, start, end: Math.max(end, start + 0.35) };
  });
}

function assEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}').replace(/\r?\n/g, '\\N');
}

function ass(cues, hook) {
  let events = '';
  if (hook) events += 'Dialogue: 0,' + stamp(0) + ',' + stamp(2.2) + ',Hook,,0,0,0,,' + assEscape(hook) + '\n';
  (cues || []).forEach(c => {
    events += 'Dialogue: 1,' + stamp(c.start) + ',' + stamp(c.end) + ',Cap,,0,0,0,,' + assEscape(c.line) + '\n';
  });
  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Hook,Noto Sans,58,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,7,0,8,70,180,276,1',
    'Style: Cap,Noto Sans,62,&H00FFFFFF,&H000000FF,&H00000000,&HC0000000,-1,0,0,0,100,100,0,0,1,5,0,2,80,80,260,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    events
  ].join('\n');
}

function writeAss(file, cues, hook, endCard, dur) {
  let body = ass(cues, hook);
  if (endCard && dur > 2) {
    const start = Math.max(0, dur - 2.2);
    body += 'Dialogue: 2,' + stamp(start) + ',' + stamp(dur) + ',Cap,,0,0,0,,{\\an8\\pos(540,1460)}' + assEscape(endCard) + '\n';
  }
  fs.writeFileSync(file, body);
  return file;
}

module.exports = { estimate, fromAlignment, writeAss, ass };
