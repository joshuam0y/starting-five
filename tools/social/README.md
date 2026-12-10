# Daily social clips

Free pack for Instagram Reels and TikTok. A GitHub Action records gameplay, and, when Josh has written the lines and added the voice secrets, layers an ElevenLabs read with burned-in captions. It does not post anywhere.

There is no avatar video. The only voice in a finished clip is ElevenLabs.

## Clips

Each run can make three vertical 1080x1920 files:

- Daily, from the live site.
- The Vault, a localhost demo (`?vaultmock=1&vaultdemo=1`). A small DEMO mark is on screen. No account is created.
- Head to Head, same phone on the live site (scripted seats, also marked DEMO). No second account.

The browser is 1080 by 1920, the same size as the video, so the game fills the frame. Headshots are the NBA photo, then Basketball-Reference, then the clip fails if the face is still the drawing.

## The lines Josh writes

One file per clip. Plain text or JSON.

`tools/social/scripts/2026-12-09-daily.txt`
`tools/social/scripts/2026-12-09-vault.txt`
`tools/social/scripts/2026-12-09-h2h.txt`

```
hook: BEAT THE HOUSE
Today's Daily. The Trail Blazers are the board.
Avdija is up. Bid or pass.
Play free at playstartingfive.com
```

Blank lines and lines that start with `#` are skipped. `hook:` is the bold title for the first 2 seconds. Every other line is spoken, in order, and burned on screen for that slice of the read.

JSON works too: `{ "hook": "BEAT THE HOUSE", "lines": ["...", "Play free at playstartingfive.com"] }`.

If that file is missing, the run writes `2026-12-09-daily.draft.txt` and skips the clip. It does not invent a narration and render it.

Timing uses ElevenLabs `with-timestamps` (character starts and ends). If that alignment is missing, each line takes a share of the audio length.

`sample-daily.txt`, `sample-vault.txt`, and `sample-h2h.txt` are placeholders. They are marked SAMPLE and are not used for a finished clip.

## ElevenLabs

The workflow reads two repository secrets. Nothing in the repo stores them, and the logs do not print the key.

1. GitHub, the repo, Settings, Secrets and variables, Actions.
2. New secret `ELEVENLABS_API_KEY` (the xi API key).
3. New secret `ELEVENLABS_VOICE_ID` (the voice id from ElevenLabs).

Locally:

```bash
export ELEVENLABS_API_KEY=...
export ELEVENLABS_VOICE_ID=...
node tools/social/run.js 2026-12-09
```

Without both variables the clip is skipped after the script check. No other text-to-speech engine is mixed into the file.

## When it runs

`.github/workflows/social-daily.yml` at 12:20 UTC, after the season snapshot. Also Actions, Daily social clips, Run workflow. Optional date is a Pacific `YYYY-MM-DD`.

`SOCIAL_MODES` defaults in the workflow to `daily,vault,h2h`.

## Download (Josh)

Actions, Daily social clips, the run, artifact `social-<run id>`, kept 7 days. `post.md` is the feed caption. The mp4s are the clips. Post them yourself.

## On your machine

```bash
cd tools/social
npm install
npx playwright install chromium
cd ../..
node tools/social/run.js --caption-only
node tools/social/run.js --silent-preview 2026-12-09
node tools/social/run.js 2026-12-09
```

`--silent-preview` records the three modes full frame and burns the SAMPLE lines. It does not call ElevenLabs. Output is `tools/social/out/<date>/`.

Needs Node 20, FFmpeg, and Noto Sans (`fonts-noto-core`).

## Feed caption

`caption.js` still writes the Instagram caption from `data/days`, `data/reach`, and `data/today-2027.js`. That text is not the voiceover. The voiceover is only the script file.

## UI sounds

`node tools/social/run.js --sfx 2026-12-09` records Daily and the Vault demo with no voice. A bold hook sits on screen for the first 2 seconds, inside the safe area. The sounds are synthesized in `tools/social/sfx.js` at render time (ffmpeg). They are original, not ripped from a game or a console.

| Sound | What it is | License |
| --- | --- | --- |
| pick | Short sine tick | Original, generated here |
| flip | Short filtered noise snap | Original, generated here |
| whoosh | Pink-noise sweep | Original, generated here |
| win | Soft C major chord | Original, generated here |

Each effect is loudness-normalized to about -16 LUFS with a true peak of -3 dB, then limited to 0.8 in the mix. The file is mostly quiet between hits, so a trending sound can be added in the app. There is no music.
