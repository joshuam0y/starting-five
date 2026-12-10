// Headless Chromium on a phone-sized 9:16 page. Daily and Head to Head load the live site.
// The Vault on the live site asks for an account, so that clip uses the same checkout
// through the built-in mock (?vaultmock=1), which only answers on localhost.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const VIEW = { width: 540, height: 960 };
const VIDEO = { width: 1080, height: 1920 };
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function visible(page, sel) {
  const loc = page.locator(sel).first();
  if (!(await loc.count().catch(() => 0))) return false;
  return loc.isVisible().catch(() => false);
}

async function clickSel(page, sel) {
  const loc = page.locator(sel).first();
  if (!(await loc.count().catch(() => 0))) return false;
  if (!(await loc.isVisible().catch(() => false))) return false;
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  await loc.click({ timeout: 2500 }).catch(() => {});
  return true;
}

async function dismiss(page) {
  const sels = ['#icSecondary', '#onetrust-accept-btn-handler', 'button:has-text("Accept all")', 'button:has-text("I agree")', 'button:has-text("Agree")'];
  for (let i = 0; i < sels.length; i++) {
    if (await visible(page, sels[i])) await clickSel(page, sels[i]);
  }
}

async function prepare(context, date) {
  await context.addInitScript((day) => {
    try {
      const kill = [];
      for (let i = 0; i < localStorage.length; i++) kill.push(localStorage.key(i));
      kill.forEach(k => {
        if (!k) return;
        if (k.indexOf('a13-rk-d-' + day) === 0) localStorage.removeItem(k);
        if (k === 'a13-ch-vs' || k === 'a13-vault-mock') localStorage.removeItem(k);
      });
      localStorage.setItem('a13-dy-tour', '1');
      localStorage.setItem('sf-intro-the-vault', '1');
      localStorage.setItem('sf-intro-light-mode', '1');
      localStorage.setItem('sf-theme', 'dark');
    } catch (e) { /* private mode */ }
    const paint = () => {
      let s = document.getElementById('sf-social-hide');
      if (!s) { s = document.createElement('style'); s.id = 'sf-social-hide'; (document.head || document.documentElement).appendChild(s); }
      s.textContent = 'ins.adsbygoogle,iframe[src*="googlesyndication"],iframe[src*="doubleclick"],iframe[src*="fundingchoices"],.fc-consent-root,#onetrust-banner-sdk,#onetrust-consent-sdk,#introCard,#banner,.seo-links,#appVer{display:none!important}';
    };
    if (document.head) paint(); else document.addEventListener('DOMContentLoaded', paint);
    if (navigator.serviceWorker) navigator.serviceWorker.register = function () { return Promise.reject(new Error('sw off')); };
  }, date);
  await context.route('**/*', route => {
    const u = route.request().url();
    if (/googlesyndication|doubleclick|googleadservices|fundingchoices|googletagmanager|google-analytics|pagead2/.test(u)) return route.abort();
    return route.continue();
  });
}

async function openBrowser() {
  const { chromium } = require('playwright');
  return chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--mute-audio']
  });
}

async function newTape(browser, date) {
  const context = await browser.newContext({
    viewport: VIEW,
    isMobile: true,
    hasTouch: true,
    userAgent: PHONE,
    locale: 'en-US',
    timezoneId: 'America/Los_Angeles',
    recordVideo: { dir: path.join(__dirname, 'out', 'raw'), size: VIDEO },
    reducedMotion: 'no-preference'
  });
  await prepare(context, date);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('dialog', d => d.dismiss().catch(() => {}));
  return { context, page };
}

async function saveTape(context, page, dest) {
  const video = page.video();
  await context.close();
  const raw = video ? await video.path() : '';
  if (!raw) throw new Error('Playwright did not write a video');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(raw, dest);
  return dest;
}

async function gotoApp(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.UI && window.UI.ranked && window.UI.ranked.themeInfo, { timeout: 60000 });
  await dismiss(page);
}

async function readTheme(page, date) {
  return page.evaluate(d => {
    const info = window.UI.ranked.themeInfo(d);
    const site = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
    return {
      info: info ? { title: info.title, tag: info.tag || '', kind: info.kind || '', key: info.key || '' } : null,
      site
    };
  }, date);
}

async function ovrOf(page) {
  const txt = await page.locator('.auc-info .ch-ovr, .auc-nm .ch-ovr, .auc-ovr').first().innerText().catch(() => '');
  const n = parseInt(String(txt).replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

async function playAuction(page, deadline) {
  let saw = '';
  while (Date.now() < deadline) {
    await dismiss(page);
    if (await visible(page, '.rk-fin')) { saw = 'daily'; break; }
    if (await visible(page, '.vs-win')) { saw = 'series'; break; }
    if (await visible(page, '#vsSim')) { await clickSel(page, '#vsSim'); await sleep(500); continue; }
    if (await visible(page, '#vsAll')) { await clickSel(page, '#vsAll'); await sleep(800); continue; }
    if (await visible(page, '#whSkip')) { await sleep(2400); await clickSel(page, '#whSkip'); await sleep(400); continue; }
    if (await visible(page, '#tSkip')) { await clickSel(page, '#tSkip'); continue; }
    if (await visible(page, '.auc-sold')) { await sleep(700); await clickSel(page, '.auc-sold'); continue; }
    const raise = page.locator('#aucRaise');
    if (await raise.count() && await raise.isEnabled().catch(() => false)) {
      const ovr = await ovrOf(page);
      if (ovr >= 84) await raise.click().catch(() => {});
      else if (await page.locator('#aucPass').isEnabled().catch(() => false)) await page.locator('#aucPass').click().catch(() => {});
      else await raise.click().catch(() => {});
      await sleep(180);
      continue;
    }
    const pass = page.locator('#aucPass');
    if (await pass.count() && await pass.isEnabled().catch(() => false)) {
      await pass.click().catch(() => {});
      await sleep(180);
      continue;
    }
    await sleep(220);
  }
  if (saw === 'daily') {
    await page.waitForSelector('.rk-fin.done', { timeout: 8000 }).catch(() => {});
    await sleep(1600);
  } else if (saw === 'series') await sleep(2200);
  let score = '';
  if (saw === 'daily') score = await page.locator('#fpN').innerText().catch(() => '');
  if (saw === 'series') score = cleanScore(await page.locator('.vs-win h1').innerText().catch(() => ''));
  return { saw: !!saw, score: String(score || '').trim() };
}

function cleanScore(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

async function recordDaily(browser, base, date, rawPath) {
  const tape = await newTape(browser, date);
  const page = tape.page;
  try {
    await gotoApp(page, base.replace(/\/$/, '') + '/#/home');
    const meta = await readTheme(page, date);
    const info = meta.info || { title: '', tag: '', kind: '', key: '' };
    if (meta.site === date) {
      await page.goto(base.replace(/\/$/, '') + '/#/daily', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('.dy-t, a.dy-play', { timeout: 20000 });
      await sleep(1400);
      await clickSel(page, 'a.dy-play');
    } else if (info.key) {
      await page.goto(base.replace(/\/$/, '') + '/#/daily/practice/' + encodeURIComponent(info.key) + '/' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 });
    } else {
      await page.goto(base.replace(/\/$/, '') + '/#/daily/play', { waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    await page.waitForSelector('#aucRaise, #aucPass, .auc-card, #tSkip, .rk-fin', { timeout: 25000 });
    const played = await playAuction(page, Date.now() + 48000);
    return { theme: info, sawResult: played.saw, score: played.score, base };
  } finally {
    await saveTape(tape.context, page, rawPath).catch(e => { tape.context.close().catch(() => {}); throw e; });
  }
}

async function recordH2H(browser, base, date, rawPath) {
  const tape = await newTape(browser, date);
  const page = tape.page;
  try {
    await gotoApp(page, base.replace(/\/$/, '') + '/#/challenge/vs');
    await page.waitForSelector('#vsStart', { timeout: 25000 });
    await sleep(600);
    const season = page.locator('details[data-det="s2"] > summary');
    if (await season.count()) {
      await season.click().catch(() => {});
      await clickSel(page, '[data-seas="none"]');
      await sleep(300);
      if (!(await visible(page, '[data-yr="2027"]'))) await page.locator('details[data-det="s2"] > summary').click().catch(() => {});
      if (await visible(page, '[data-yr="2027"]')) await clickSel(page, '[data-yr="2027"]');
      await sleep(300);
    }
    const rules = page.locator('details[data-det="s3"] > summary');
    if (await rules.count()) {
      await rules.click().catch(() => {});
      await clickSel(page, '[data-bo="3"]');
      await sleep(200);
    }
    await page.locator('[data-name="0"]').fill('Josh');
    await page.locator('[data-name="1"]').fill('Alex');
    await clickSel(page, '#vsStart');
    await page.waitForSelector('#whSkip, #aucRaise, #aucPass, .auc-card', { timeout: 30000 });
    const played = await playAuction(page, Date.now() + 50000);
    return { sawResult: played.saw, score: played.score, base };
  } finally {
    await saveTape(tape.context, page, rawPath).catch(e => { tape.context.close().catch(() => {}); throw e; });
  }
}

async function playVault(page, deadline) {
  let saw = false;
  while (Date.now() < deadline) {
    const app = await page.locator('#app').innerText().catch(() => '');
    if (/SIGN IN FOR THE VAULT/.test(app)) return { saw: false, blocked: true };
    if (await visible(page, '.vx-end h2')) { saw = true; break; }
    if (await visible(page, '[data-act="tournext"], [data-act="tourdone"]')) {
      if (await visible(page, '[data-act="tourdemo"]')) await clickSel(page, '[data-act="tourdemo"]');
      await sleep(200);
      if (await visible(page, '[data-act="tourdone"]')) await clickSel(page, '[data-act="tourdone"]');
      else await clickSel(page, '[data-act="tournext"]');
      await sleep(250);
      continue;
    }
    if (await visible(page, '[data-act="revskip"]')) {
      await sleep(600);
      await clickSel(page, '[data-act="revtap"]');
      await sleep(500);
      await clickSel(page, '[data-act="revskip"]');
      continue;
    }
    if (await visible(page, '[data-act="revdone"]')) { await clickSel(page, '[data-act="revdone"]'); continue; }
    if (await visible(page, '[data-act="ptdone"]')) { await clickSel(page, '[data-act="ptdone"]'); continue; }
    if (await visible(page, '[data-act="fxnext"]')) { await clickSel(page, '[data-act="fxnext"]'); continue; }
    if (await visible(page, '.vx-po')) { await sleep(1100); await clickSel(page, '.vx-po'); continue; }
    if (await visible(page, '[data-act="lock"]')) {
      const lock = page.locator('[data-act="lock"]').first();
      if (await lock.isEnabled().catch(() => false)) await lock.click().catch(() => {});
      else await clickSel(page, '[data-qpick]');
      await sleep(200);
      continue;
    }
    if (await visible(page, '[data-act="play"]')) { await clickSel(page, '[data-act="play"]'); await sleep(400); continue; }
    if (await visible(page, '.vx-team')) {
      if (await visible(page, '[data-team="BOS"]')) await clickSel(page, '[data-team="BOS"]');
      else await clickSel(page, '.vx-team');
      await sleep(300);
      await clickSel(page, '[data-act="start"]');
      await sleep(400);
      continue;
    }
    // After the opener, the cards tab is up. Home is where a game starts.
    if (await visible(page, 'a[href="#/vault/home"]')) {
      await sleep(700);
      await clickSel(page, 'a[href="#/vault/home"]');
      await sleep(300);
      continue;
    }
    await sleep(250);
  }
  if (saw) await sleep(1800);
  const score = saw ? cleanScore(await page.locator('.vx-end h2').innerText().catch(() => '')) : '';
  return { saw, blocked: false, score };
}

function serve(root) {
  const proc = spawn('python3', ['-m', 'http.server', '8123', '--bind', '127.0.0.1'], {
    cwd: root, stdio: 'ignore', detached: false
  });
  return proc;
}

async function waitUp(url) {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(url);
      if (r.ok || r.status === 200) return;
    } catch (e) { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Local server did not start');
}

async function recordVault(browser, live, root, date, rawPath) {
  let base = live.replace(/\/$/, '') + '/#/vault';
  let note = '';
  const probe = await browser.newContext({ viewport: VIEW, timezoneId: 'America/Los_Angeles' });
  const p = await probe.newPage();
  try {
    await p.goto(live.replace(/\/$/, '') + '/#/vault', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(2500);
    const text = await p.locator('#app').innerText().catch(() => '');
    if (/SIGN IN FOR THE VAULT/.test(text)) {
      note = 'Vault on the live site needs a signed-in account, so this clip uses the local mock of the same build (?vaultmock=1).';
      base = '';
    }
  } catch (e) {
    note = 'Live Vault check failed (' + e.message + '). Using the local mock.';
    base = '';
  }
  await probe.close();

  let server = null;
  if (!base) {
    server = serve(root);
    await waitUp('http://127.0.0.1:8123/');
    base = 'http://127.0.0.1:8123/?vaultmock=1#/vault';
  }
  const tape = await newTape(browser, date);
  try {
    await gotoApp(tape.page, base);
    await tape.page.waitForSelector('.vx-team, [data-act="play"], .vx-end, #app', { timeout: 20000 });
    const played = await playVault(tape.page, Date.now() + 52000);
    if (played.blocked) throw new Error('Vault still asked for a sign-in');
    return { sawResult: played.saw, score: played.score || '', base: base.split('#')[0], note };
  } finally {
    await saveTape(tape.context, tape.page, rawPath).catch(e => { tape.context.close().catch(() => {}); throw e; });
    if (server) server.kill();
  }
}

async function shootFail(page, dest) {
  try { await page.screenshot({ path: dest, fullPage: false }); } catch (e) { /* page already closed */ }
}

async function recordAll(opts) {
  const browser = await openBrowser();
  const out = [];
  try {
    for (let i = 0; i < opts.modes.length; i++) {
      const mode = opts.modes[i];
      const raw = path.join(opts.rawDir, mode + '.webm');
      fs.mkdirSync(opts.rawDir, { recursive: true });
      try {
        let result;
        if (mode === 'daily') result = await recordDaily(browser, opts.base, opts.date, raw);
        else if (mode === 'h2h') result = await recordH2H(browser, opts.base, opts.date, raw);
        else if (mode === 'vault') result = await recordVault(browser, opts.base, opts.root, opts.date, raw);
        else throw new Error('Unknown mode ' + mode);
        out.push(Object.assign({ mode, raw, ok: true }, result));
        process.stdout.write('recorded ' + mode + (result.sawResult ? ' with result' : '') + '\n');
      } catch (e) {
        process.stderr.write(mode + ' failed: ' + e.message + '\n');
        out.push({ mode, ok: false, note: mode + ' recording failed: ' + e.message });
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }
  return out;
}

module.exports = { recordAll };
