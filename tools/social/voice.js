// ElevenLabs only. The key and voice id come from the environment. They are never written to disk or logs.
// POST /v1/text-to-speech/{voice_id}/with-timestamps
'use strict';
const fs = require('fs');

function required() {
  const key = process.env.ELEVENLABS_API_KEY || '';
  const voice = process.env.ELEVENLABS_VOICE_ID || '';
  if (!key || !voice) {
    const err = new Error('ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID are not both set. No voiced render.');
    err.code = 'NO_VOICE';
    return { err };
  }
  return { key, voice };
}

function scrub(text, key) {
  let s = String(text || '');
  if (key) s = s.split(key).join('[key]');
  return s.slice(0, 240);
}

async function synthesize(text, outFile) {
  const got = required();
  if (got.err) throw got.err;
  const url = 'https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(got.voice) + '/with-timestamps';
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'xi-api-key': got.key,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ text: String(text || ''), model_id: 'eleven_multilingual_v2' })
    });
  } catch (e) {
    throw new Error('ElevenLabs request failed: ' + scrub(e.message, got.key));
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error('ElevenLabs HTTP ' + res.status + ' ' + scrub(body, got.key));
  }
  const data = await res.json();
  if (!data.audio_base64) throw new Error('ElevenLabs returned no audio.');
  fs.writeFileSync(outFile, Buffer.from(data.audio_base64, 'base64'));
  return data.alignment || data.normalized_alignment || null;
}

module.exports = { synthesize, required };
