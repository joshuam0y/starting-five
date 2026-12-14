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

**Court Builder.** A board game for 2 to 4 players online. The host's phone checks every move and sends the board back.

**Season Mode.** Pick five players from one real season, or from all of NBA history, and sim that season with playoffs.

**The Association.** A franchise. Start from any real season back to 1946-47, or from today's standings. Set the rotation, trade, sign free agents, and draft. The calendar follows the real schedule, the NBA Cup, the All-Star break, the play-in, and the playoffs. After the published results end, the league keeps going. Saves live in this browser (five slots).

## Next features

Notes for a later coding pass. Nothing in this list is built yet.

- **Online rooms default to the 2020s and to Auction.** Online Tournament (`#/challenge/tournament/online`, lobby in `js/ui-tournament-online.js`) and online Head to Head (`#/challenge/vs`, `js/ui-versus.js`), and any other online or multiplayer room that offers the choice, should open with the 2020s selected and Auction as the draft style. Keep the Wheel as a choice. Keep the Open Board too. A new online tournament currently starts on the Wheel (`opts.auction` is 0 and `opts.board` is 0 in `fresh()`) with every season on (`skip: []`). Head to Head already defaults to Auction once (`VS.aucDefault`) but also starts with every season on. The 2020s control is the decade button under THE SEASON (`data-dec`). GAME RULES is a different control and still defaults to 2013, labeled MODERN (`ERAS` in both files). Ranked (`js/ui-ranked.js`) is already auction-only and spins an era, including the 2020S bucket, so leave that spin alone.

- **The guide under the game should get out of the way.** The article under the screen (`.home-guide` in `index.html`, between `#app` and `#appVer`, markers `seo-start` and `seo-end`) is the crawlable copy added for AdSense. `tools/build-player-pages.js` rewrites it, and `css/style.css` styles it. It sits under `#app` on every page, and on a phone it crowds play. Keep the copy. Collapse it behind a Learn more toggle, and/or leave it below the game, and never let it push the play area around.

- **Scroll back to the live screen.** After a pick, a bid, a spin, or a sim, bring the player back to the active draft, auction, or game view, and land in the right place, especially on a phone. Head to Head (`js/ui-versus.js`), the one-phone Tournament (`js/ui-tournament.js`), and Online Tournament (`js/ui-tournament-online.js`) mostly call `window.scrollTo(0, 0)`, which jumps to the top of the page. Watching a game already calls `scrollIntoView` on `#vsCourt`. The router in `js/ui.js` also scrolls to the top when the hash changes. Aim the scroll at the wheel, the bid, or the court, not the top of the document and not the guide under the game.

- **Puffer Party.** A new mode, modeled on [Krillion's Puffer Party](https://krillion.io/party). That page calls it a multiplayer category game: name an answer and pass the puffer before it pops, with friends or in a public room, and the last one floating wins. The [Krillion FAQ](https://krillion.io/faq) says the fuse is hidden and random, 10 to 30 seconds at the default, and the whole room shares it. Time left passes with the puffer. If fewer than 8 seconds are left, it goes back to 8. A pop starts a new fuse. The maker describes it as hot potato, also drawing on JKLM's BombParty. Here, a room would work like the online rooms already do (each person on their own phone, a room code, the same relay as Head to Head and Online Tournament). The prompt is a basketball category, the answer is a real player, and an answer already used for that prompt does not count. The fuse passes with the turn. If it pops on you, you are out. The last player in wins.

- **Court Builder off the main menu.** Remove the COURT BUILDER tile from the main menu (`js/ui-hub.js`, `P.home`, the `#/catan` link). Keep the mode (`js/ui-catan.js`, route `#/catan`). It should stay available from Drafts. There is no menu group with that name. The top-bar Menu in `js/ui.js` puts pages that are not listed in `MENU` on the GAME tab, and this page has no `navLabel`, so it already shows there as "Catan". Keep that Menu link and label it Court Builder.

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
