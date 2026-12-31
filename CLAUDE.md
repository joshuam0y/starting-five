# Starting Five

Vanilla JS basketball draft and sim site (no build step). GitHub Pages deploys on every push to `main`.

## Rules
- Push straight to `main`; keep changes small and fast.
- On every push that changes something players see, add one plain, player-facing line at the top of `js/whats-new.js` (`v` = the new cache number). The version's WHAT'S NEW panel shows the latest 5.
- Bump the service worker cache in `sw.js` (`var CACHE = '2k13-vNNN'`) on EVERY push, or phones keep the old copy. The version shown on the menu is that number / 100.
- No em dashes or en dashes anywhere: code, UI text, commit messages, replies. Use "|", commas or periods.
- Less words, more meaningful words in the UI.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Quick syntax check before pushing: `node -e "new Function(require('fs').readFileSync('js/FILE.js','utf8'))"`.

## Map
- `js/ui-ranked.js`: ranked, tiers, daily auction, themes, profiles, share (text + link copied, no picture).
- `js/ui-versus.js`: Head to Head, ranked lobby, rejoin, forfeit.
- `js/ui-hub.js`: main menu tiles. `js/ui.js`: top bar and MENU dropdown.
- `js/challenge.js`: auction engine. `css/ui-challenge.css`: most UI CSS.
- `data/today-2027.js`: the 2026-27 season so far (scores, totals, injuries, NBA Cup), rebuilt every morning by `tools/update-today.js` (`.github/workflows/today-daily.yml`). The bot pushes only that file, with no cache bump (the service worker is network first).
- `supabase/community.sql`: whole backend (safe to run twice). A push that changes `supabase/*.sql` deploys itself (`.github/workflows/supabase-sql.yml`, secret `SUPABASE_DB_URL`); never ask the owner to paste it.

## Readable pages (what search engines and AdSense see)
- `tools/page-shell.js` is the shared frame (nav, footer, JSON-LD) and writes `sitemap.xml` from what is on disk. Social links live in `js/social.js`.
- `tools/build-info-pages.js`: about, faq, daily-guide and the rest. `tools/build-player-pages.js`: players, teams, seasons, top, home guide. `tools/build-guides.js`: guides. `tools/build-daily-pages.js`: `daily/` and `daily/archive/`.
- Never hand-edit the generated HTML. After changing the frame, run all four.
- The archive only ever holds days that are over in Pacific time. `today-daily.yml` publishes the new one each night. `tools/daily-lines.json` caches the solved best line of each finished day.

## Daily
- The daily day turns over at midnight Pacific. Daily #1 is 2026-11-12 (`DAILY_START`).
- Today's theme stays hidden in the practice archive until tomorrow.

## Mantle answers
- `tools/mantle-key.js` sets the order in `data/mantle.js` (Daily and Hard). Do not run it again during the season: it moves days people already played. If `tools/build-mantle-data.mjs` is run, the lists must be put back from the old file.
- `tools/mantle-live.js` (`.github/workflows/mantle-live.yml`, nightly before midnight Pacific) writes `data/mantle-live.js`: tomorrow's player from the news, and new teams of traded players after their first game. `SHOW=1` prints the names. Never put the names in a commit, log or issue.

## Daily answer key
- `data/reach/<day>.json` holds the day's ten players and every score the auction can reach (makes the rank stamp instant; no file means a live search). `supabase/daily_key.sql` holds the same ten and best score for the server check in `submit_daily`.
- Both are generated for 60 days from 2026-11-13 (last day 2027-01-11). Regenerate before then, and whenever ratings or the theme list change: serve the repo on port 8123, then run the generator that loops `UI.ranked.reachFor(day)` over the days, write the files, and re-run `daily_key.sql` in Supabase.
- Weekly ratings: `ratings-weekly.yml` only builds a `ratings/<date>` branch. `ratings-apply.yml` puts the newest one live with `tools/apply-ratings.js` (only boards after today) and then sends the key of the boards on `main`. Never merge a ratings branch by hand or send a key before its boards are live: `submit_daily` refuses scores that do not match.
