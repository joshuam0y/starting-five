# Daily social clips

Free pack for Instagram Reels and TikTok. A GitHub Action records two short gameplay clips from the live site, writes a caption, and uploads the files. It does not post anywhere, and it stores no social tokens.

## What you get

- `daily-YYYY-MM-DD.mp4`: today's Daily auction (theme, a few real bids, the score reveal when the auction finishes in time).
- One rotating clip. Even Pacific dates are The Vault. Odd Pacific dates are Head to Head (same phone, 2026-27, best of 3).
- `post.json`: date, modes, clip filenames, caption, hashtags, hook text.
- `post.md`: the same pack in plain text.
- A `.jpg` frame from each clip.

Videos stay out of the git repo. The Action keeps the artifact for 7 days.

## When it runs

`.github/workflows/social-daily.yml` runs at 12:20 UTC every day, after the season snapshot (`today-daily.yml`, whose last backup is 11:40 UTC). You can also run it by hand: Actions, Daily social clips, Run workflow. The optional date is a Pacific `YYYY-MM-DD`. Blank means today in Pacific time.

The Daily day turns over at midnight Pacific, same as the game.

## Download (Josh)

1. Open the repo on GitHub, then Actions, then Daily social clips.
2. Open the day's run.
3. At the bottom, download the artifact named `social-<run id>`.
4. Unzip it. `post.md` is the caption to paste. The mp4s are the clips.
5. Post them yourself. The Action never logs into Instagram or TikTok.

Artifacts expire after 7 days. Download the ones you want to keep.

## Run it on your machine

From the repo root:

```bash
cd tools/social
npm install
npx playwright install chromium
cd ../..
node tools/social/run.js              # Pacific today
node tools/social/run.js 2026-12-09   # one date
node tools/social/run.js --caption-only
```

Needs Node 20, FFmpeg, and a bold font (`fonts-noto-core` or DejaVu). Output lands in `tools/social/out/<date>/`.

`SOCIAL_BASE` overrides the site (default `https://playstartingfive.com`). `SOCIAL_DATE` overrides the date.

## How the clips are played

The browser is a 540 by 960 phone (9:16, so the site uses its phone layout). FFmpeg scales that to 1080 by 1920 H.264, keeps about 26 seconds, burns the hook for the first 2 seconds, and burns a short line along the bottom. Ad and consent frames are hidden. No account is signed in.

Head to Head is the same-phone auction: two names, the open wheel, bids, then sim to the series result when the draft finishes in time.

The Vault on the live site asks you to sign in, and this pack has no account and no secrets. When that wall shows, the recorder serves this checkout on `127.0.0.1` and plays `?vaultmock=1` (the mock already in `js/vault-mock.js`, localhost only). Same rules, same cards, this browser only. The note is written into `post.md`.

## Caption

`caption.js` reads `data/days/<date>.json`, `data/reach/<date>.json`, `data/today-2027.js`, and `data/start-2027.js`. Templates in that file pick the caption and the hook from the date. No paid API. If the recorder reaches the live page, the official Daily theme title replaces the one guessed from the roster.
