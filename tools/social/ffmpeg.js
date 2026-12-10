// Turn a Playwright webm into a vertical H.264 MP4 for Reels and TikTok.
// Trim to about 26 seconds (the ending when the take reached a result, otherwise the opening),
// burn the hook for the first 2 seconds, and a short caption along the bottom.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const FONTS = [
  '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
];

function font() {
  for (let i = 0; i < FONTS.length; i++) if (fs.existsSync(FONTS[i])) return FONTS[i];
  throw new Error('No bold font for drawtext. Install fonts-noto-core or fonts-dejavu-core.');
}

function run(bin, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve({ out, err }) : reject(new Error(bin + ' exited ' + code + '\n' + err.slice(-1200))));
  });
}

async function duration(file) {
  const { out } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  const n = parseFloat(String(out).trim());
  return Number.isFinite(n) ? n : 0;
}

function windowFor(seconds, preferEnd) {
  const target = 26;
  if (seconds <= 30) return { ss: 0, t: Math.max(1, seconds) };
  if (preferEnd) return { ss: Math.max(0, seconds - target), t: target };
  return { ss: 0, t: target };
}

function filterPath(file) {
  return file.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

async function finishClip(raw, dest, opts) {
  font();
  const dir = path.dirname(dest);
  fs.mkdirSync(dir, { recursive: true });
  const seconds = await duration(raw);
  const win = (opts.ss != null && opts.seconds) ? { ss: Math.max(0, opts.ss), t: opts.seconds } : windowFor(seconds, !!opts.preferEnd);
  const captions = require('./captions');
  const assFile = dest + '.ass';
  const cues = opts.cues ? opts.cues : (opts.lines && opts.lines.length ? captions.estimate(opts.lines, win.t) : []);
  captions.writeAss(assFile, cues, opts.hook || '', opts.endCard || '', win.t);
  const fonts = '/usr/share/fonts/truetype/noto';
  const vf = [
    'scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos',
    'crop=1080:1920',
    'setsar=1',
    "subtitles='" + filterPath(assFile) + "':fontsdir=" + fonts
  ].join(',');
  const args = ['-y', '-ss', win.ss.toFixed(2), '-i', raw];
  if (opts.audio && fs.existsSync(opts.audio)) args.push('-i', opts.audio);
  args.push('-t', win.t.toFixed(2), '-vf', vf, '-r', '30', '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'veryfast', '-movflags', '+faststart');
  if (opts.audio && fs.existsSync(opts.audio)) args.push('-map', '0:v:0', '-map', '1:a:0', '-af', 'alimiter=limit=0.65:level=false', '-c:a', 'aac', '-b:a', '160k');
  else args.push('-an');
  args.push(dest);
  await run('ffmpeg', args);
  try { fs.unlinkSync(assFile); } catch (e) { /* keep it if the unlink races */ }
  const frame = dest.replace(/\.mp4$/, '.jpg');
  const at = Math.min(Math.max(0.6, win.t * 0.42), Math.max(0.4, win.t - 0.3));
  await run('ffmpeg', ['-y', '-ss', at.toFixed(2), '-i', dest, '-frames:v', '1', '-q:v', '2', frame]);
  return { file: path.basename(dest), frame: path.basename(frame), seconds: win.t, sourceSeconds: seconds, silent: !(opts.audio && fs.existsSync(opts.audio)) };
}

module.exports = { finishClip, duration };
