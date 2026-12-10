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

async function finishClip(raw, dest, opts) {
  const fontfile = font();
  const dir = path.dirname(dest);
  fs.mkdirSync(dir, { recursive: true });
  const hookFile = dest + '.hook.txt';
  const capFile = dest + '.cap.txt';
  fs.writeFileSync(hookFile, opts.hook || '');
  fs.writeFileSync(capFile, opts.caption || '');
  const seconds = await duration(raw);
  const win = windowFor(seconds, !!opts.preferEnd);
  const vf = [
    'scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos',
    'crop=1080:1920',
    'setsar=1',
    'drawtext=fontfile=' + fontfile + ':textfile=' + hookFile + ':reload=0:fontsize=54:fontcolor=white:borderw=4:bordercolor=black:x=(w-text_w)/2:y=h*0.18:enable=\'lt(t,2)\'',
    'drawtext=fontfile=' + fontfile + ':textfile=' + capFile + ':reload=0:fontsize=34:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=14:x=(w-text_w)/2:y=h-text_h-64'
  ].join(',');
  await run('ffmpeg', [
    '-y', '-ss', win.ss.toFixed(2), '-i', raw, '-t', win.t.toFixed(2),
    '-vf', vf,
    '-r', '30', '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1',
    '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'veryfast',
    '-movflags', '+faststart', '-an', dest
  ]);
  fs.unlinkSync(hookFile);
  fs.unlinkSync(capFile);
  const frame = dest.replace(/\.mp4$/, '.jpg');
  const at = Math.min(2.2, Math.max(0.4, win.t * 0.45));
  await run('ffmpeg', ['-y', '-ss', at.toFixed(2), '-i', dest, '-frames:v', '1', '-q:v', '3', frame]);
  return { file: path.basename(dest), frame: path.basename(frame), seconds: win.t, sourceSeconds: seconds };
}

module.exports = { finishClip, duration };
