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

async function finishKept(raw, dest, opts) {
  const fontfile = font();
  const lead = Math.max(0, opts.ss || 0);
  if (opts.tail) {
    const fileDur = await duration(raw);
    const end = Math.max(opts.tail, fileDur - lead - 0.4);
    const start = Math.max(0, end - opts.tail);
    const cut = opts.cut && opts.cut > 1 && opts.cut < start - 0.4 ? opts.cut : Math.min(8, start - 0.5);
    opts.keeps = [{ start: 0, end: cut }, { start, end }];
    if (opts.captionLine) opts.cues = [{ line: opts.captionLine, start: cut, end: cut + opts.tail - 0.1 }];
  }
  const keeps = opts.keeps.filter(k => k.end - k.start > 0.2);
  const captions = require('./captions');
  const assFile = dest + '.ass';
  const playDur = keeps.reduce((s, k) => s + (k.end - k.start), 0);
  const endDur = opts.endDur || 0;
  const fade = opts.fade || 0;
  captions.writeAss(assFile, opts.cues || [], opts.hook || '', '', playDur + endDur);
  const fonts = '/usr/share/fonts/truetype/noto';
  const vLabels = [];
  const aLabels = [];
  const fc = [];
  keeps.forEach((k, i) => {
    fc.push('[0:v]trim=start=' + (lead + k.start).toFixed(3) + ':end=' + (lead + k.end).toFixed(3) + ',setpts=PTS-STARTPTS,fps=30,format=yuv420p[v' + i + ']');
    vLabels.push('[v' + i + ']');
    if (opts.audio) {
      fc.push('[1:a]atrim=start=' + k.start.toFixed(3) + ':end=' + k.end.toFixed(3) + ',asetpts=PTS-STARTPTS[a' + i + ']');
      aLabels.push('[a' + i + ']');
    }
  });
  fc.push(vLabels.join('') + 'concat=n=' + vLabels.length + ':v=1:a=0[vcat]');
  if (opts.audio) fc.push(aLabels.join('') + 'concat=n=' + aLabels.length + ':v=0:a=1[acat]');
  const card = dest + '.end.txt';
  fs.writeFileSync(card, opts.endText || '');
  const endIndex = opts.audio ? 2 : 1;
  const draw = 'drawtext=fontfile=' + fontfile + ':textfile=' + filterPath(card) + ':fontsize=62:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2';
  let vmap = '[vcat]';
  if (endDur > 0) {
    fc.push('[' + endIndex + ':v]fps=30,format=yuv420p,' + draw + '[vend]');
    if (fade > 0.05) {
      const offset = Math.max(0, playDur - fade);
      fc.push('[vcat]fps=30,settb=1/30[vc1];[vend]fps=30,settb=1/30[vc2];[vc1][vc2]xfade=transition=fade:duration=' + fade.toFixed(2) + ':offset=' + offset.toFixed(3) + '[vx]');
      vmap = '[vx]';
    } else {
      fc.push('[vcat][vend]concat=n=2:v=1:a=0[vx]');
      vmap = '[vx]';
    }
  }
  fc.push(vmap + 'subtitles=\'' + filterPath(assFile) + '\':fontsdir=' + fonts + '[vout]');
  const args = ['-y', '-i', raw];
  if (opts.audio) args.push('-i', opts.audio);
  if (endDur > 0) args.push('-f', 'lavfi', '-t', (endDur + fade).toFixed(3), '-i', 'color=c=0x100e0b:s=1080x1920:r=30');
  let amap = '';
  if (opts.audio) {
    if (endDur > 0) {
      const sil = endIndex + 1;
      args.push('-f', 'lavfi', '-t', (endDur + (fade > 0.05 ? 0 : 0)).toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
      if (fade > 0.05) fc.push('[acat][' + sil + ':a]acrossfade=d=' + fade.toFixed(2) + ',alimiter=limit=0.65:level=false[aout]');
      else fc.push('[acat][' + sil + ':a]concat=n=2:v=0:a=1,alimiter=limit=0.65:level=false[aout]');
    } else fc.push('[acat]alimiter=limit=0.65:level=false[aout]');
    amap = '[aout]';
  }
  args.push('-filter_complex', fc.join(';'), '-map', '[vout]');
  if (amap) args.push('-map', amap, '-c:a', 'aac', '-b:a', '160k');
  args.push('-r', '30', '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'veryfast', '-movflags', '+faststart', dest);
  await run('ffmpeg', args);
  try { fs.unlinkSync(assFile); fs.unlinkSync(card); } catch (e) { /* temp */ }
  const frame = dest.replace(/\.mp4$/, '.jpg');
  const at = Math.max(0.8, playDur * 0.72);
  await run('ffmpeg', ['-y', '-ss', at.toFixed(2), '-i', dest, '-frames:v', '1', '-q:v', '2', frame]);
  return { file: path.basename(dest), frame: path.basename(frame), seconds: playDur + Math.max(0, endDur - (fade > 0.05 ? fade : 0)), silent: !opts.audio };
}

async function finishClip(raw, dest, opts) {
  if ((opts.keeps && opts.keeps.length) || opts.tail) return finishKept(raw, dest, opts);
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
