// Offline play: the first visit online saves every game file on the device, so the site still
// opens with no connection (on a plane). Network first, so updates show up whenever online.
// Saves live in IndexedDB and never go through here. Player photos still need a connection.
var CACHE = '2k13-v798';
var FILES = [ "./", "index.html", "manifest.webmanifest", "assets/icon-192.png", "assets/icon-512.png", "assets/favicon-96.png", "favicon.ico", "assets/apple-touch-icon.png", "css/style.css", "css/theme.css", "css/ui-challenge.css", "css/ui-fa.css", "css/ui-features.css", "css/ui-live.css", "css/ui-player.css", "css/ui-rookies.css", "css/ui-team.css", "css/ui-records.css", "data/alltime-prior.js", "data/awards-prior.js", "data/awards-recent.js", "data/retired.js", "data/cap-history.js", "data/career-prior.js", "data/career-extra.js", "data/coach-history.js", "data/coach-old.js", "data/coaches.js", "data/drafts.js", "data/draft-prior.js", "data/draft-results.js", "data/prospects-2027.js", "data/pos-history.js", "data/real-games.js", "data/stat-leaders.js", "data/gleague.js", "data/history.js", "data/jersey-years.js", "data/historic-moves.js", "data/league2012.js", "data/logos.js", "data/personalities.js", "data/picks-2012.js", "data/schedules.js", "data/targets.js", "data/injury-history.js", "data/team-logos.js", "data/tendencies.js", "data/tendency-history.js", "data/defense-history.js", "data/world-events.js", "js/allstar.js", "js/awards.js", "js/challenge.js", "js/ui-profile.js", "js/ui-top20.js", "js/ui-challenge.js", "js/ui-versus.js", "js/ui-catan.js", "css/ui-catan.css", "js/share-sheet.js", "css/ui-share-sheet.css", "js/ui-ranked.js", "js/ui-share.js", "js/cba.js", "data/numbers.js", "js/jersey.js", "js/coaches.js", "js/dev-stub.js", "js/draft-gen.js", "js/draft.js", "js/engine.js", "js/cup.js", "js/stories.js", "js/ui-cup.js", "js/ui-calendar.js", "js/ui-expansion.js", "js/ui-franchise.js", "js/fantasy.js", "js/future.js", "js/expansion.js", "js/reallife.js", "js/freeagency.js", "js/gleague.js", "js/league.js", "js/mood.js", "js/news.js", "js/positions.js", "js/progression.js", "js/records.js", "js/rookies.js", "js/sfx.js", "js/trade.js", "js/ui-allstar.js", "js/ui-awards.js", "js/ui-commish.js", "js/ui-core.js", "js/ui-select.js", "js/ui-draft.js", "js/ui-fa.js", "js/ui-gleague.js", "js/ui-guide.js", "js/ui-info.js", "js/ui-tournament.js", "js/ui-tournament-online.js", "css/ui-tournament.css", "js/relay.js", "js/hotshot-rules.js", "js/ui-hotshot.js", "css/ui-hotshot.css", "js/ui-history.js", "js/whats-new.js", "js/holidays.js", "css/holiday.css","js/intro-card.js", "js/social.js", "js/ui-hub.js", "js/ui-live.js", "js/court3d.js", "js/ui-court.js", "css/ui-court.css", "js/ui-player.js", "js/ui-progress.js", "js/ui-retire.js", "js/ui-rookies.js", "js/ui-saves.js", "js/ui-season.js", "js/ui-settings.js", "js/ui-sim.js", "js/ui-bignews.js", "js/ui-stats.js", "js/ui-team.js", "js/ui-finances.js", "js/ui-trade.js", "js/ui.js", "js/ui-motion.js", "css/ui-motion.css", "assets/logos/ATL-2008.png", "assets/logos/ATL-2016.png", "assets/logos/ATL-2021.svg", "assets/logos/BKN-2013.png", "assets/logos/BKN-2025.svg", "assets/logos/BOS-1997.svg", "assets/logos/CHA-2013.png", "assets/logos/CHA-2015.svg", "assets/logos/CHI-1967.svg", "assets/logos/CLE-2011.png", "assets/logos/CLE-2018.png", "assets/logos/CLE-2023.svg", "assets/logos/DAL-2002.png", "assets/logos/DAL-2018.svg", "assets/logos/DEN-2009.png", "assets/logos/DEN-2019.svg", "assets/logos/DET-2006.png", "assets/logos/DET-2018.svg", "assets/logos/GSW-2011.png", "assets/logos/GSW-2020.svg", "assets/logos/HOU-2004.png", "assets/logos/HOU-2020.png", "assets/logos/HOU-2027.svg", "assets/logos/IND-2006.png", "assets/logos/IND-2018.svg", "assets/logos/LAC-2011.png", "assets/logos/LAC-2016.png", "assets/logos/LAC-2025.svg", "assets/logos/LAL-2002.svg", "assets/logos/MEM-2005.png", "assets/logos/MEM-2019.svg", "assets/logos/MIA-2000.svg", "assets/logos/MIL-2007.png", "assets/logos/MIL-2016.svg", "assets/logos/MIN-2009.png", "assets/logos/MIN-2018.png", "assets/logos/MIN-2027.svg", "assets/logos/NOH-2009.png", "assets/logos/NOH-2014.png", "assets/logos/NOH-2024.svg", "assets/logos/NYK-2012.svg", "assets/logos/OKC-2009.svg", "assets/logos/ORL-2011.png", "assets/logos/ORL-2026.svg", "assets/logos/PHI-2010.png", "assets/logos/PHI-2016.svg", "assets/logos/PHX-2001.png", "assets/logos/PHX-2014.svg", "assets/logos/POR-2005.png", "assets/logos/POR-2018.svg", "assets/logos/SAC-1995.png", "assets/logos/SAC-2017.svg", "assets/logos/SAS-2003.png", "assets/logos/SAS-2018.svg", "assets/logos/TOR-2009.png", "assets/logos/TOR-2016.png", "assets/logos/TOR-2021.svg", "assets/logos/UTA-2011.png", "assets/logos/UTA-2017.png", "assets/logos/UTA-2023.png", "assets/logos/UTA-2026.svg", "assets/logos/WAS-2012.png", "assets/logos/WAS-2016.svg" ];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(FILES.map(function (f) { return c.add(f).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined) || Response.error();
    });
  }));
});
