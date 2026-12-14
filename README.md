# Starting Five

A free multiplayer NBA draft-auction game in the browser. Play it at [playstartingfive.com](https://playstartingfive.com).

## The game

You draft a five-man lineup from real NBA seasons, 1946-47 through 2026-27, and the site simulates the games. Ratings are estimates built from real box scores and placed on one scale, so a 1965 center and a 2025 guard can share a floor. 99 is a peak season. This is a fan project. It is not affiliated with the NBA, its teams, its players, or NBA 2K.

Nothing to install. You can play without an account. An account is email and password, and it is used for ranked play, friends, and your profile. Franchise saves stay in the browser.

## Modes

**Daily.** One auction a day, the same ten players in the same order for everyone. The day turns over at midnight Pacific. You and the house each have $20 and each need five players. Bid or pass. A pass sells the player to whoever holds the bid, and $1 stays back for every open spot so a bid cannot leave you short of a full lineup. The score is your five's ratings, adjusted for how they fit, as a percent of the best five that auction can produce. The theme is one team's season, an era, or a position.

**Ranked.** An online auction against a player near your rating, then a best of 7. Everyone starts at 1200. The ladder runs from Bronze through Silver, Gold, Platinum, and Diamond, then Master, Grandmaster, and Legend. Both players report the series. It counts when the two reports agree. If the connection drops, you have 90 seconds to rejoin. After that the game is a forfeit.

**Head to Head.** Draft a friend on one phone, online with a room code, or against the CPU. The draft can be an auction, an open board, or a wheel that picks the team you choose from. Then the two fives play a best of 5 or 7, with box scores. A game can be watched on a 3D court.

**Tournament.** Four or eight players in one bracket. Everyone drafts on one device, or each person plays on their own phone. AI teams can fill empty seats.

**Hot Shot.** A party game for 2 to 8 phones in a room with a code, or against the CPU. Each round shows a basketball category, and the ball has a hidden clock (15 to 35 seconds) the whole room shares. Name a real player who fits and it passes on, with the time that is left (never under 10 seconds). A name already used for that category does not count. Last names, nicknames, and small typos are fine. Each player has 2 lives, and running out of time costs the holder one. Rarer players score more, from the player's peak rating: a star +1, a regular +2, a deep cut +3, a way deep cut +5. The last player in wins.

**Court Builder.** A board game for 2 to 4 players online. The host's phone checks every move and sends the board back.

**Season Mode.** Pick five players from one real season, or from all of NBA history, and sim that season with playoffs.

**The Association.** A franchise. Start from any real season back to 1946-47, or from today's standings. Set the rotation, trade, sign free agents, and draft. The calendar follows the real schedule, the NBA Cup, the All-Star break, the play-in, and the playoffs. After the published results end, the league keeps going. Saves live in this browser (five slots).

## Next features

Notes for a later coding pass. Nothing is queued right now.

## Tech stack

- Vanilla JavaScript and CSS, loaded with script tags in `index.html`. There is no framework and no build step.
- Hash routes (`#/daily`, `#/ranked`, `#/new`) on one page.
- Possession-level simulation in `js/engine.js`. The season object is plain JSON.
- IndexedDB for franchise saves. `localStorage` for settings and smaller state.
- A network-first service worker (`sw.js`) caches the app so a visited copy still opens offline. It registers on HTTPS only.
- [Supabase](https://supabase.com) Postgres and Auth for accounts, the ranked ladder, daily scores, profiles, friends, and open lobbies. Table rules are in `supabase/community.sql`.
- Online rooms use public MQTT relays over secure WebSockets. Each message is AES-GCM, with a key made from the room code.
- three.js draws the watched-game court, and loads only when someone watches.
- GitHub Pages serves the site at `playstartingfive.com`. A scheduled workflow rebuilds today's real scores, totals, and injuries into `data/today-2027.js`.

## How it works

`index.html` loads roster and schedule data, then the engine, then the UI files. Each UI file registers a page on `UI.pages`. `js/ui.js` reads the URL hash and draws that page.

Draft modes build two lineups, and `js/engine.js` sims the games. The Association keeps one league object in `js/league.js`: the calendar, games, trades, free agency, the draft, and the offseason. A module that did not load is skipped.

Ranked search is a queue in Supabase. Both phones run the same auction and the same sim from a shared seed, then each submits a result. The database stores the series when the reports match.

The Daily is fixed for the Pacific date, so every phone auctions the same ten players. `data/reach/<day>.json` lists the scores that auction can reach, which makes the rank stamp instant. `submit_daily` on the server checks the submitted score.

Phones in a room publish on an MQTT topic named from the room code. The relays forward the encrypted payload. The sim runs on the device.

## Run locally

From the repo root, serve the files. There is nothing to install.

```bash
python3 -m http.server 8123
```

Open [http://localhost:8123](http://localhost:8123). On plain HTTP the service worker stays off, so the browser loads the files on disk.

Add `?stub=1` to load a small fake league from `js/dev-stub.js` when you want the UI without the full data files.

Season Mode, The Association, and the auction sim run in the browser. Ranked results, daily score submission, and accounts call the hosted Supabase project. An online room needs a path to a public MQTT broker.

`node tools/engine-test.js` runs the sim against the 2012-13 league file. The other scripts in `tools/` rebuild data files. Playing the game only needs the static server above.

## Project structure

```
index.html                 app shell and script load order
sw.js                      offline cache
js/engine.js               possession sim
js/league.js               franchise calendar and offseason
js/challenge.js            draft, auction, and lineup scoring
js/ui.js                   hash router and top bar
js/ui-hub.js               main menu
js/ui-ranked.js            Daily, ranked ladder, matchmaking
js/ui-versus.js            Head to Head rooms
js/ui-challenge.js         Season Mode
js/ui-catan.js             Court Builder
js/ui-tournament.js        local bracket
js/ui-tournament-online.js online bracket
js/relay.js                online room relay (MQTT, AES-GCM) for Hot Shot
js/hotshot-rules.js        Hot Shot rules (tested by tools/test-hotshot.js)
js/ui-hotshot.js           Hot Shot rooms and screens
js/ui-profile.js           accounts
css/                       styles
data/                      rosters, ratings, schedules, one file per historical season
players/                   static player pages
teams/                     static team pages
seasons/                   static season pages
supabase/community.sql     accounts, ranked, daily, lobbies
tools/                     Node scripts that rebuild data
.github/workflows/         daily snapshot, ratings jobs, SQL deploy
```
