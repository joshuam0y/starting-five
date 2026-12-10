// Original UI effects, built with ffmpeg. Not taken from a game or a console.
// pick: a short sine tick. flip: a bright noise snap. whoosh: a pink-noise sweep. win: a soft major chord.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const DIR = path.join(__dirname, 'sfx');

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => code === 0 ? resolve() : reject(new Error('ffmpeg sfx failed\n' + err.slice(-700))));
  });
}

async function ensure() {
  fs.mkdirSync(DIR, { recursive: true });
  const pick = path.join(DIR, 'pick.wav');
  const flip = path.join(DIR, 'flip.wav');
  const whoosh = path.join(DIR, 'whoosh.wav');
  const win = path.join(DIR, 'win.wav');
  const norm = 'loudnorm=I=-16:TP=-3';
  if (!fs.existsSync(pick)) {
    await run(['-y', '-f', 'lavfi', '-i', 'sine=frequency=540:duration=0.08:sample_rate=48000', '-af', 'afade=t=out:st=0.015:d=0.06,volume=0.9,' + norm, pick]);
  }
  if (!fs.existsSync(flip)) {
    await run(['-y', '-f', 'lavfi', '-i', 'anoisesrc=color=white:duration=0.11:sample_rate=48000', '-af', 'highpass=f=1400,lowpass=f=5400,afade=t=out:st=0.03:d=0.08,volume=0.85,' + norm, flip]);
  }
  if (!fs.existsSync(whoosh)) {
    await run(['-y', '-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=0.42:sample_rate=48000', '-af', 'lowpass=f=1600,afade=t=in:d=0.04,afade=t=out:st=0.16:d=0.26,volume=0.9,' + norm, whoosh]);
  }
  if (!fs.existsSync(win)) {
    await run(['-y',
      '-f', 'lavfi', '-i', 'sine=frequency=523:duration=0.65:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=659:duration=0.65:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=784:duration=0.65:sample_rate=48000',
      '-filter_complex', '[0][1][2]amix=inputs=3:normalize=0,afade=t=in:d=0.02,afade=t=out:st=0.32:d=0.33,volume=0.55,' + norm,
      win]);
  }
  return { pick, flip, whoosh, win };
}

async function mix(beats, seconds, dest) {
  const files = await ensure();
  const dur = Math.max(1, Number(seconds) || 1);
  const hits = (beats || []).filter(b => files[b.kind] && b.t >= 0 && b.t < dur - 0.05);
  const args = ['-y', '-f', 'lavfi', '-t', dur.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo'];
  hits.forEach(h => args.push('-i', files[h.kind]));
  if (!hits.length) {
    args.push('-c:a', 'aac', '-b:a', '128k', dest);
    await run(args);
    return dest;
  }
  const parts = [];
  const labels = [];
  hits.forEach((h, i) => {
    const ms = Math.max(0, Math.round(h.t * 1000));
    const lab = '[h' + i + ']';
    parts.push('[' + (i + 1) + ']aformat=channel_layouts=stereo,adelay=' + ms + '|' + ms + lab);
    labels.push(lab);
  });
  parts.push('[0]volume=0[base]');
  parts.push(['[base]'].concat(labels).join('') + 'amix=inputs=' + (labels.length + 1) + ':normalize=0:duration=first,alimiter=limit=0.8:level=false,aformat=sample_rates=48000[a]');
  args.push('-filter_complex', parts.join(';'), '-map', '[a]', '-c:a', 'aac', '-b:a', '160k', dest);
  await run(args);
  return dest;
}

module.exports = { mix, ensure };
