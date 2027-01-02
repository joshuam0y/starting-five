// The frame every readable page shares: head, nav, footer, social links and structured data. Used by build-info-pages.js,
// build-player-pages.js, build-daily-pages.js and build-guides.js, so a link added here shows on all of them after a rebuild.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..') + '/', SITE = 'https://playstartingfive.com', YEAR = new Date().getFullYear();
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NAV = [['/daily/', 'Auction Daily'], ['/mantle/', 'Mantle'], ['/budget-ball/how-to-play/', 'Budget Ball'], ['/guides/', 'Guides'], ['/players/', 'Players'], ['/top/', 'Top 100'], ['/teams/', 'Teams'], ['/seasons/', 'Seasons'], ['/how-to-play/', 'How to Play']];
const FOOT = [['daily', 'Auction Daily'], ['daily/archive', 'Daily Archive'], ['daily-guide', 'Daily Guide'], ['mantle', 'Mantle'], ['budget-ball/how-to-play', 'Budget Ball'], ['how-to-play', 'How to Play'], ['guides', 'Guides'], ['patch-notes', 'Patch Notes'],
  ['players', 'Players'], ['top', 'Top 100'], ['teams', 'Teams'], ['seasons', 'Seasons'],
  ['about', 'About'], ['faq', 'FAQ'], ['contact', 'Contact'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['disclaimer', 'Disclaimer']];
// the official profiles and their icons live in js/social.js, which the game's own footer reads too
const W = {}; new Function('window', fs.readFileSync(ROOT + 'js/social.js', 'utf8'))(W);
const SOCIAL = W.SOCIAL;
const socialHtml = W.socialHtml;

const json = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const ORG = { '@type': 'Organization', '@id': SITE + '/#org', name: 'Starting Five', alternateName: 'PlayStartingFive', url: SITE + '/', logo: SITE + '/assets/icon-512.png',
  founder: { '@type': 'Person', name: 'Joshua Moy', url: 'https://joshuamoy.com/' }, sameAs: SOCIAL.map(s => s.url) };
const WEBSITE = { '@type': 'WebSite', '@id': SITE + '/#website', name: 'Starting Five', alternateName: 'PlayStartingFive', url: SITE + '/', publisher: { '@id': SITE + '/#org' } };
const siteLd = () => json({ '@context': 'https://schema.org', '@graph': [ORG, WEBSITE] });
// crumbs: [[label, url], ...] from the top of the section down to this page
const crumbLd = crumbs => json({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [['Starting Five', '/']].concat(crumbs).map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + url })) });

// The big link preview (1200x630). The pictures are drawn by tools/arena-pictures.html.
const SHARE = { src: '/assets/share.jpg', alt: 'Starting Five. $20. Ten players. Build your five.' };
// image: { src, alt } for a page with its own preview, same size
const preview = im => `<meta property="og:image" content="${SITE}${im.src}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(im.alt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${SITE}${im.src}"><meta name="twitter:image:alt" content="${esc(im.alt)}">`;

// opts: head (more tags for <head>), image, canonical, robots, crumbs, ld (more JSON-LD objects), hero (html above main), wide, foot (html before </body>)
function shell(url, title, desc, body, on, opts) {
  opts = opts || {};
  const canon = opts.canonical || (SITE + url);
  const robots = opts.robots ? `<meta name="robots" content="${esc(opts.robots)}">\n` : '';
  const ld = (opts.crumbs ? crumbLd(opts.crumbs) + '\n' : '') + (opts.ld || []).map(o => json(o) + '\n').join('');
  // exactTitle: the caller already fitted the SERP title, so do not add the brand suffix.
  const fullTitle = opts.exactTitle ? String(title) : (String(title) + ' | Starting Five');
  return `<!doctype html>
<html lang="en"><head>
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-H3LHFYK6VT"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('consent', 'default', { analytics_storage: 'denied', wait_for_update: 500, region: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'] });
  gtag('js', new Date());
  gtag('config', 'G-H3LHFYK6VT');
</script>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}">
${robots}<meta property="og:title" content="${esc(fullTitle)}"><meta property="og:description" content="${esc(desc)}">
${preview(opts.image || SHARE)}
<meta property="og:url" content="${SITE}${url}">
<link rel="icon" href="/favicon.ico?v=2" sizes="48x48"><meta name="theme-color" content="#16140f">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/pages.css">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8351957055640154" crossorigin="anonymous"></script>
${ld}${opts.head || ''}</head>
<body>
<header class="pg-top"><div class="pg-in"><a class="pg-wm" href="/">STARTING <b>FIVE</b></a><nav class="pg-nav">${NAV.map(([h, l]) => `<a href="${h}"${h === on ? ' class="on"' : ''}>${esc(l)}</a>`).join('')}</nav><a class="pg-play" href="/">PLAY</a></div></header>
${opts.hero || ''}
<main class="pg-in pg-main${opts.wide ? ' wide' : ''}">
${body}
</main>
<footer class="pg-foot"><div class="pg-in"><div class="pg-fl">${FOOT.map(([r, l]) => `<a href="/${r}/">${esc(l)}</a>`).join('')}</div>
${socialHtml('pg-soc')}
<p>Made by <a href="https://joshuamoy.com/" target="_blank" rel="noopener">Joshua Moy</a></p>
<p>&copy; ${YEAR} Starting Five. A free, fan-made basketball game. Not affiliated with the NBA, its teams or players. Ratings are our own estimates.</p></div></footer>
${opts.foot || ''}</body></html>
`;
}
const write = (rel, html) => { fs.mkdirSync(ROOT + rel, { recursive: true }); fs.writeFileSync(ROOT + rel + 'index.html', html); };
// words a reader sees in the main column, for the length checks
const words = html => ((/<main[^>]*>([\s\S]*)<\/main>/.exec(html) || ['', html])[1]).replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

// sitemap.xml from what is really on disk: every page folder except the ones marked noindex or pointing at another canonical
function writeSitemap() {
  const out = [];
  const add = rel => {
    const f = ROOT + rel + 'index.html'; if (!fs.existsSync(f)) return;
    const h = fs.readFileSync(f, 'utf8').slice(0, 6000);
    if (/name="robots" content="[^"]*noindex/.test(h) || h.indexOf('<link rel="canonical" href="' + SITE + '/' + rel + '">') < 0) return;
    out.push(rel);
  };
  const kids = rel => fs.readdirSync(ROOT + rel, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => rel + e.name + '/').sort();
  ['', 'daily/', 'daily/archive/', 'guides/', 'mantle/', 'budget-ball/', 'budget-ball/how-to-play/', 'how-to-play/', 'install/', 'daily-guide/', 'patch-notes/', 'about/', 'faq/', 'contact/', 'privacy/', 'terms/', 'disclaimer/', 'top/', 'teams/', 'seasons/', 'players/'].forEach(add);
  ['guides/', 'daily/archive/', 'teams/', 'seasons/', 'players/'].forEach(d => { if (fs.existsSync(ROOT + d)) kids(d).forEach(add); });
  fs.writeFileSync(ROOT + 'sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    out.map(u => '  <url><loc>' + SITE + '/' + u + '</loc></url>').join('\n') + '\n</urlset>\n');
  return out.length;
}
module.exports = { ROOT, SITE, esc, shell, write, words, siteLd, socialHtml, writeSitemap };
