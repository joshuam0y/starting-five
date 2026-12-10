// Daily social pack: caption from the repo data, optional gameplay clips, post.json and post.md.
//   node tools/social/run.js                  Pacific today, record if Playwright is installed
//   node tools/social/run.js 2026-12-09       that Daily date
//   node tools/social/run.js --caption-only   caption and post files, no browser
// Nothing here posts to a social network.
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT, pacificToday } = require('./lib');
const caption = require('./caption');

function argDate() {
  const hit = process.argv.slice(2).find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
  return process.env.SOCIAL_DATE || hit || pacificToday();
}

async function main() {
  const date = argDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Bad date ' + date);
  const captionOnly = process.argv.includes('--caption-only') || process.env.SOCIAL_CAPTION_ONLY === '1';
  const base = process.env.SOCIAL_BASE || 'https://playstartingfive.com';
  const dir = path.join(__dirname, 'out', date);
  const rawDir = path.join(dir, 'raw');
  fs.mkdirSync(dir, { recursive: true });

  const facts = caption.gather(ROOT, date);
  let recorded = [];
  if (!captionOnly) {
    try {
      const { recordAll } = require('./record');
      recorded = await recordAll({ root: ROOT, date, base, modes: facts.modes, rawDir });
    } catch (e) {
      facts.notes = (facts.notes || []).concat(['Recorder did not run: ' + e.message]);
      process.stderr.write(e.stack + '\n');
    }
  } else {
    facts.notes = ['Caption only. No clip was recorded in this run.'];
  }

  recorded.forEach(r => { if (r.theme && r.theme.title) facts.theme = Object.assign({}, r.theme, { fallback: false }); });
  const draft = caption.compose(facts, []);
  const { finishClip } = require('./ffmpeg');
  const clips = [];
  for (let i = 0; i < recorded.length; i++) {
    const r = recorded[i];
    if (!r.ok || !r.raw || !fs.existsSync(r.raw)) {
      if (r.note) clips.push({ mode: r.mode, note: r.note, theme: r.theme, base: r.base, sawResult: r.sawResult, score: r.score });
      continue;
    }
    const dest = path.join(dir, caption.clipName(r.mode, date));
    try {
      const done = await finishClip(r.raw, dest, {
        hook: draft.hooks[r.mode] || draft.hook,
        caption: draft.burned[r.mode] || caption.modeLabel(r.mode),
        preferEnd: !!r.sawResult
      });
      clips.push({ mode: r.mode, file: done.file, sawResult: r.sawResult, score: r.score, theme: r.theme, base: r.base, note: r.note });
      try { fs.unlinkSync(r.raw); } catch (e) { /* keep the webm if it is still open */ }
      process.stdout.write('mp4 ' + done.file + ' ' + done.seconds.toFixed(1) + 's\n');
    } catch (e) {
      clips.push({ mode: r.mode, note: (r.note ? r.note + ' ' : '') + 'FFmpeg failed: ' + e.message, theme: r.theme, base: r.base });
      process.stderr.write(e.message + '\n');
    }
  }

  caption.applyRecording(facts, clips);
  const withFiles = clips.filter(c => c.file);
  const post = caption.compose(facts, withFiles);
  caption.writePost(dir, post);

  const mirror = process.env.SOCIAL_MIRROR || '/opt/cursor/artifacts';
  if (fs.existsSync(path.dirname(mirror)) || mirror.startsWith('/opt/cursor')) {
    try {
      fs.mkdirSync(mirror, { recursive: true });
      fs.copyFileSync(path.join(dir, 'post.json'), path.join(mirror, 'post.json'));
      fs.copyFileSync(path.join(dir, 'post.md'), path.join(mirror, 'post.md'));
      withFiles.forEach(c => {
        const src = path.join(dir, c.file);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(mirror, c.file));
        const jpg = src.replace(/\.mp4$/, '.jpg');
        if (fs.existsSync(jpg)) fs.copyFileSync(jpg, path.join(mirror, path.basename(jpg)));
      });
    } catch (e) { process.stderr.write('mirror skipped: ' + e.message + '\n'); }
  }

  process.stdout.write('\n' + post.caption + '\n' + post.hashtags.join(' ') + '\nHOOK ' + post.hook + '\nMODES ' + post.modes.join(', ') + '\n');
  if (!withFiles.length && !captionOnly) process.exitCode = 0;
}

main().catch(e => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exit(1); });
