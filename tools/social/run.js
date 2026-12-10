// Daily social pack. Nothing here posts to a network.
//   node tools/social/run.js --silent-preview 2026-12-09
//       Full-frame capture with SAMPLE captions. No ElevenLabs audio.
//   node tools/social/run.js 2026-12-09
//       Needs tools/social/scripts/<date>-<mode>.txt plus ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID.
//       A missing script writes a .draft.txt and skips that clip. It does not invent a final read.
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT, pacificToday } = require('./lib');
const caption = require('./caption');
const scripts = require('./script');
const caps = require('./captions');

function argDate() {
  const hit = process.argv.slice(2).find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));
  return process.env.SOCIAL_DATE || hit || pacificToday();
}

function modesFromEnv(facts) {
  const raw = process.env.SOCIAL_MODES || '';
  if (!raw) return facts.modes;
  return raw.split(',').map(s => s.trim()).filter(s => scripts.MODES.indexOf(s) >= 0);
}

async function main() {
  const date = argDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Bad date ' + date);
  const silent = process.argv.includes('--silent-preview');
  const sfxRun = process.argv.includes('--sfx');
  const captionOnly = process.argv.includes('--caption-only') || process.env.SOCIAL_CAPTION_ONLY === '1';
  const base = process.env.SOCIAL_BASE || 'https://playstartingfive.com';
  const dir = path.join(__dirname, 'out', date);
  const rawDir = path.join(dir, 'raw');
  fs.mkdirSync(dir, { recursive: true });

  const facts = caption.gather(ROOT, date);
  const modes = sfxRun ? ['daily', 'vault'] : silent ? scripts.MODES.slice() : modesFromEnv(facts);
  facts.modes = modes;
  facts.notes = facts.notes || [];
  if (sfxRun) facts.notes.push('UI sound effects only. No voice. Hook title for the first 2 seconds.');
  else if (silent) facts.notes.push('Silent preview. Captions are the SAMPLE scripts. No ElevenLabs audio.');

  const jobs = [];
  if (sfxRun) {
    jobs.push({ mode: 'daily', script: { hook: caption.buildHook(facts), lines: [] } });
    jobs.push({ mode: 'vault', script: { hook: 'THE VAULT', lines: [] } });
  } else if (!captionOnly) {
    for (let i = 0; i < modes.length; i++) {
      const mode = modes[i];
      const script = silent ? scripts.loadSample(mode) : scripts.load(date, mode);
      if (!script || !script.lines.length) {
        const draft = scripts.writeDraft(facts, mode);
        facts.notes.push(mode + ': no script at tools/social/scripts/' + date + '-' + mode + '.txt. Wrote ' + path.basename(draft) + '. Skipped the render.');
        process.stdout.write(mode + ' skipped, draft written\n');
        continue;
      }
      if (script.sample && !silent) {
        facts.notes.push(mode + ': script is marked SAMPLE. Refusing a final render. Replace it with Josh\'s lines.');
        continue;
      }
      jobs.push({ mode, script });
    }
  } else {
    facts.notes.push('Caption only. No clip was recorded.');
  }

  let recorded = [];
  if (jobs.length) {
    const { recordAll } = require('./record');
    recorded = await recordAll({ root: ROOT, date, base, modes: jobs.map(j => j.mode), rawDir });
  }

  recorded.forEach(r => { if (r.theme && r.theme.title) facts.theme = Object.assign({}, r.theme, { fallback: false }); });
  const { finishClip } = require('./ffmpeg');
  const voice = require('./voice');
  const clips = [];

  for (let i = 0; i < recorded.length; i++) {
    const r = recorded[i];
    const job = jobs.filter(j => j.mode === r.mode)[0];
    if (!r.ok || !r.raw || !fs.existsSync(r.raw)) {
      if (r.note) clips.push({ mode: r.mode, note: r.note, theme: r.theme, base: r.base, sawResult: r.sawResult, score: r.score });
      continue;
    }
    let audio = null;
    let cues = null;
    if (sfxRun) {
      audio = r.audio && fs.existsSync(r.audio) ? r.audio : null;
      cues = r.caption ? [r.caption] : [];
      if (!audio) facts.notes.push(r.mode + ': page audio was not captured.');
    } else if (!silent) {
      try {
        const audioPath = path.join(rawDir, r.mode + '.mp3');
        const alignment = await voice.synthesize(scripts.narration(job.script), audioPath);
        const { duration } = require('./ffmpeg');
        const len = await duration(audioPath);
        cues = caps.fromAlignment(job.script.lines, alignment, len || 26);
        audio = audioPath;
      } catch (e) {
        const msg = r.mode + ': ' + (e && e.message ? e.message : e);
        facts.notes.push(msg);
        process.stderr.write(msg + '\n');
        try { fs.unlinkSync(r.raw); } catch (x) { /* raw stays */ }
        continue;
      }
    } else {
      cues = caps.estimate(job.script.lines, 26);
    }
    const dest = path.join(dir, caption.clipName(r.mode, date));
    try {
      const done = await finishClip(r.raw, dest, {
        hook: job.script.hook || '',
        cues,
        lines: job.script.lines,
        audio,
        preferEnd: !!r.sawResult && !sfxRun,
        ss: sfxRun ? r.lead : undefined,
        seconds: sfxRun ? r.span : undefined,
        keeps: sfxRun ? r.keeps : undefined,
        cut: sfxRun ? r.cut : undefined,
        tail: sfxRun ? r.tail : undefined,
        captionLine: sfxRun && r.caption ? r.caption.line : '',
        endText: sfxRun ? 'Play free at playstartingfive.com' : '',
        endDur: sfxRun ? 3.2 : 0,
        fade: sfxRun ? 0.45 : 0
      });
      clips.push({ mode: r.mode, file: done.file, sawResult: r.sawResult, score: r.score, theme: r.theme, base: r.base, note: (r.note || '') + (done.silent ? ' Silent preview.' : ' Voiced.') });
      try { fs.unlinkSync(r.raw); } catch (e) { /* raw already gone */ }
      process.stdout.write((done.silent ? 'silent ' : 'voiced ') + done.file + ' ' + done.seconds.toFixed(1) + 's\n');
    } catch (e) {
      clips.push({ mode: r.mode, note: (r.note ? r.note + ' ' : '') + 'FFmpeg failed: ' + e.message, theme: r.theme, base: r.base });
      process.stderr.write(e.message + '\n');
    }
  }

  caption.applyRecording(facts, clips);
  const withFiles = clips.filter(c => c.file);
  const post = caption.compose(facts, withFiles);
  post.silentPreview = silent;
  caption.writePost(dir, post);

  const mirror = process.env.SOCIAL_MIRROR || '/opt/cursor/artifacts';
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

  process.stdout.write('\n' + post.caption + '\n' + post.hashtags.join(' ') + '\nHOOK ' + post.hook + '\nMODES ' + post.modes.join(', ') + '\n');
}

main().catch(e => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exit(1); });
