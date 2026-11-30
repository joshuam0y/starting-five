// The About, FAQ, Privacy, Terms, Disclaimer and Contact pages as real pages (about/index.html and so on), so search engines
// and the AdSense review can read them without running the app (its #/privacy is the home page to a crawler). Same text as
// js/ui-info.js. Also writes sitemap.xml. Run after changing js/ui-info.js:  node tools/build-info-pages.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SITE = 'https://playstartingfive.com';
global.window = { UI: { pages: {} } };
new Function('window', fs.readFileSync(path.join(ROOT, 'js/ui-info.js'), 'utf8'))(global.window);
const PAGES = global.window.UI.INFO_PAGES;
if (!PAGES) throw new Error('js/ui-info.js did not expose UI.INFO_PAGES');
const ORDER = ['about', 'faq', 'contact', 'privacy', 'terms', 'disclaimer'];
const TITLE = { about: 'About', faq: 'FAQ', contact: 'Contact', privacy: 'Privacy Policy', terms: 'Terms of Use', disclaimer: 'Disclaimer' };
const DESC = { about: 'Starting Five is a free basketball sim: a daily auction draft, head to head, ranked, tournaments and a full franchise mode.',
  faq: 'Answers to common questions about Starting Five: the Daily, ratings, accounts, ranked play and the franchise sim.',
  contact: 'Contact the maker of Starting Five: bugs, ideas and questions.', privacy: 'How Starting Five handles your data, cookies and Google AdSense ads.',
  terms: 'The terms of use for Starting Five.', disclaimer: 'Starting Five is a fan project, not affiliated with the NBA or any team or player.' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// app links (#/daily) point into the app from a page in a folder
const fix = html => html.replace(/href="#\/(about|faq|contact|privacy|terms|disclaimer)"/g, 'href="/$1/"').replace(/href="#\//g, 'href="/#/');
const nav = ORDER.map(k => `<a href="/${k}/">${esc(TITLE[k])}</a>`).join(' | ');
ORDER.forEach(k => {
  const body = fix(PAGES[k][1].replace('__FORM__', '<p>Write to <a href="mailto:hello@playstartingfive.com">hello@playstartingfive.com</a>, or use the form inside the app (Menu, then Contact).</p>'));
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(TITLE[k])} | Starting Five</title>
<meta name="description" content="${esc(DESC[k])}">
<link rel="canonical" href="${SITE}/${k}/">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<meta name="theme-color" content="#16140f">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8351957055640154" crossorigin="anonymous"></script>
<style>
:root { color-scheme: dark; }
body { margin: 0; background: #16140f; color: #e8e2d2; font: 16px/1.6 Barlow, Arial, sans-serif; }
header, main, footer { max-width: 760px; margin: 0 auto; padding: 0 16px; }
header { display: flex; align-items: center; justify-content: space-between; padding-top: 18px; padding-bottom: 14px; border-bottom: 2px solid #d4af37; }
.wm { font: 700 22px/1 Oswald, Arial Narrow, sans-serif; letter-spacing: .08em; color: #f2ead8; text-decoration: none; }
.wm b { color: #d4af37; }
.play { background: #d4af37; color: #16140f; font: 700 14px Oswald, Arial Narrow, sans-serif; letter-spacing: .1em; padding: 9px 16px; text-decoration: none; }
h1 { font: 700 34px/1.1 Oswald, Arial Narrow, sans-serif; letter-spacing: .06em; margin: 28px 0 12px; }
h3 { font: 600 19px Oswald, Arial Narrow, sans-serif; letter-spacing: .05em; color: #d4af37; margin: 26px 0 6px; }
a { color: #e7c75a; } .btn { display: inline-block; border: 1px solid #d4af37; padding: 6px 12px; text-decoration: none; }
.muted { color: #9a9486; } ul { padding-left: 22px; }
footer { margin-top: 40px; padding-top: 14px; padding-bottom: 40px; border-top: 1px solid #3a352a; font-size: 14px; color: #9a9486; }
footer a { color: #c9c2b0; }
</style></head>
<body>
<header><a class="wm" href="/">STARTING <b>FIVE</b></a><a class="play" href="/">PLAY</a></header>
<main><h1>${esc(TITLE[k]).toUpperCase()}</h1>
${body}
</main>
<footer>${nav}<br>&copy; ${new Date().getFullYear()} Starting Five. A fan-made game, not affiliated with the NBA.</footer>
</body></html>
`;
  fs.mkdirSync(path.join(ROOT, k), { recursive: true });
  fs.writeFileSync(path.join(ROOT, k, 'index.html'), html);
});
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + SITE + '/</loc></url>\n' +
  ORDER.map(k => '  <url><loc>' + SITE + '/' + k + '/</loc></url>').join('\n') + '\n</urlset>\n');
console.log('wrote ' + ORDER.map(k => k + '/').join(' ') + 'and sitemap.xml');
