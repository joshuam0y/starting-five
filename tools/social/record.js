// Headless Chromium on a phone-sized 9:16 page. Daily and Head to Head load the live site.
// The Vault on the live site asks for an account, so that clip uses the same checkout
// through the built-in mock (?vaultmock=1), which only answers on localhost.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const VIEW = { width: 1080, height: 1920 };
const VIDEO = { width: 1080, height: 1920 };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const REEL_CSS = fs.readFileSync(path.join(__dirname, 'reel.css'), 'utf8');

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
  await context.addInitScript((day, CSS) => {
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
    const boot = () => {
      const root = document.documentElement;
      if (!root) return false;
      root.classList.add('sf-reel');
      const parent = document.head || root;
      let s = document.getElementById('sf-social-hide');
      if (!s) { s = document.createElement('style'); s.id = 'sf-social-hide'; parent.appendChild(s); }
      s.textContent = CSS + '\n.topbar,.seo-links,#appVer,.app-ver,#banner{display:none!important}';
      return true;
    };
    if (!boot()) {
      const wait = setInterval(() => { if (boot()) clearInterval(wait); }, 20);
    }
    const OrigAC = window.AudioContext || window.webkitAudioContext;
    if (OrigAC && !OrigAC.__sf) {
      let shared = null;
      const chunks = [];
      window.__sfChunks = chunks;
      function WrappedAC() { if (!shared) shared = new OrigAC(); return shared; }
      WrappedAC.__sf = 1;
      window.AudioContext = WrappedAC;
      if (window.webkitAudioContext) window.webkitAudioContext = WrappedAC;
      const origConnect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dest) {
        const out = origConnect.apply(this, arguments);
        try {
          if (dest && this.context && dest === this.context.destination) {
            const ctx = this.context;
            if (!ctx.__sfTap) {
              ctx.__sfTap = ctx.createMediaStreamDestination();
              const rec = new MediaRecorder(ctx.__sfTap.stream);
              window.__sfRec = rec;
              rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
              if (window.__sfWant && rec.state === 'inactive') rec.start(100);
            }
            origConnect.call(this, ctx.__sfTap);
          }
        } catch (e) { /* tap is optional */ }
        return out;
      };
      window.__sfAudioGo = () => {
        window.__sfWant = true;
        const ctx = new WrappedAC();
        if (ctx.resume) ctx.resume();
        if (!ctx.__sfKeep) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          g.gain.value = 0.0001; o.frequency.value = 40; o.connect(g); g.connect(ctx.destination); o.start();
          ctx.__sfKeep = o;
        }
        if (window.__sfRec && window.__sfRec.state === 'inactive') window.__sfRec.start(100);
      };
    }
    if (navigator.serviceWorker) navigator.serviceWorker.register = function () { return Promise.reject(new Error('sw off')); };
    const arm = () => {
      const UI = window.UI;
      if (!UI || !UI.faceImg || UI.faceImg.__sf) return;
      const orig = UI.faceImg;
      const wrapped = function (p, color, cls) {
        let html = orig.call(UI, p, color, cls);
        const nba = p && p.nbaId ? 'https://cdn.nba.com/headshots/nba/latest/260x190/' + p.nbaId + '.png' : '';
        html = html.replace('loading="lazy"', 'loading="eager"');
        if (nba) html = html.replace('<img ', '<img data-nba="' + nba + '" ');
        return html;
      };
      wrapped.__sf = 1;
      UI.faceImg = wrapped;
    };
    setInterval(arm, 200);
  }, date, REEL_CSS);
  await context.route('**/*', async route => {
    const req = route.request();
    const u = req.url();
    if (/googlesyndication|doubleclick|googleadservices|fundingchoices|googletagmanager|google-analytics|pagead2/.test(u)) return route.abort();
    if (/cdn\.nba\.com\/headshots|basketball-reference\.com\/.*headshots/.test(u)) {
      try {
        const r = await fetch(u, { headers: { 'User-Agent': UA, Referer: 'https://playstartingfive.com/', Accept: 'image/avif,image/webp,image/*,*/*' } });
        const body = Buffer.from(await r.arrayBuffer());
        if (!r.ok || body.length < 400) return route.abort();
        return route.fulfill({ status: 200, contentType: r.headers.get('content-type') || 'image/jpeg', body });
      } catch (e) {
        return route.abort();
      }
    }
    return route.continue();
  });
}

async function openBrowser() {
  const { chromium } = require('playwright');
  return chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-blink-features=AutomationControlled', '--autoplay-policy=no-user-gesture-required']
  });
}

async function newTape(browser, date) {
  const context = await browser.newContext({
    viewport: VIEW,
    isMobile: false,
    hasTouch: true,
    userAgent: UA,
    locale: 'en-US',
    timezoneId: 'America/Los_Angeles',
    deviceScaleFactor: 2,
    recordVideo: { dir: path.join(__dirname, 'out', 'raw'), size: VIDEO },
    reducedMotion: 'no-preference'
  });
  await prepare(context, date);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('dialog', d => d.dismiss().catch(() => {}));
  return { context, page, t0: Date.now() };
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

async function dress(page) {
  await page.evaluate((css) => {
    document.documentElement.classList.add('sf-reel');
    const parent = document.head || document.documentElement;
    let s = document.getElementById('sf-social-hide');
    if (!s) { s = document.createElement('style'); s.id = 'sf-social-hide'; parent.appendChild(s); }
    s.textContent = css;
    const sweep = () => {
      if (!document.body) return;
      [...document.body.children].forEach(el => {
        if (el.id === 'app' || el.id === 'sf-social-hide') return;
        if (el.classList.contains('rk-fin') || el.classList.contains('rk-tour') || el.classList.contains('auc-sold')) return;
        el.style.setProperty('display', 'none', 'important');
      });
    };
    sweep();
    if (!window.__sfSweep) window.__sfSweep = setInterval(sweep, 300);
  }, REEL_CSS + '\n.topbar,.seo-links,#appVer,.app-ver,#banner,header.topbar{display:none!important}').catch(() => {});
}

async function gotoApp(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.UI && window.UI.ranked && window.UI.ranked.themeInfo, { timeout: 60000 });
  await dress(page);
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

async function audioGo(page) {
  await page.evaluate(() => { if (window.__sfAudioGo) window.__sfAudioGo(); }).catch(() => {});
}

async function pullAudio(page, dest) {
  const b64 = await page.evaluate(async () => {
    const rec = window.__sfRec;
    if (rec && rec.state === 'recording') {
      const stopped = new Promise(res => { rec.onstop = () => res(); });
      rec.requestData();
      rec.stop();
      await stopped;
    }
    const parts = window.__sfChunks || [];
    if (!parts.length) return '';
    const blob = new Blob(parts, { type: 'audio/webm' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  }).catch(() => '');
  if (!b64) return '';
  fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
  return dest;
}

async function markDemo(page) {
  await page.evaluate(() => document.documentElement.classList.add('sf-demo')).catch(() => {});
}

// The hero headshot has to be a real photo. A drawn face (class hs-gen, or a data-uri svg) fails the clip.
async function settleFaces(page) {
  const report = await page.evaluate(async () => {
    const all = [...document.querySelectorAll('img.hs')].filter(img => {
      const r = img.getBoundingClientRect();
      return r.width >= 40 && r.height >= 40 && r.bottom > 0 && r.top < window.innerHeight;
    });
    all.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width);
    const img = all[0];
    if (!img) return { n: 0, ok: true, why: 'no face on screen' };
    const tryUrl = (url) => new Promise(resolve => {
      if (!url || url.indexOf('data:') === 0) { resolve(false); return; }
      const im = new Image();
      let done = false;
      const fin = (ok) => { if (done) return; done = true; resolve(!!ok); };
      im.onload = () => fin(im.naturalWidth > 8);
      im.onerror = () => fin(false);
      im.src = url;
      setTimeout(() => fin(im.naturalWidth > 8), 7000);
    });
    img.loading = 'eager';
    const nba = img.getAttribute('data-nba') || '';
    const br = img.getAttribute('data-br') || '';
    const src = img.currentSrc || img.src || '';
    const already = img.complete && img.naturalWidth > 8 && !img.classList.contains('hs-gen') && src.indexOf('data:') !== 0;
    if (already) return { n: all.length, ok: true, src: src.slice(0, 80) };
    let next = '';
    if (nba && await tryUrl(nba)) next = nba;
    else if (br && await tryUrl(br)) next = br;
    else if (src.indexOf('data:') !== 0 && await tryUrl(src)) next = src;
    if (next) {
      img.onerror = null;
      img.classList.remove('hs-gen');
      if (next === br) img.classList.add('hs-br');
      img.src = next;
      await new Promise(r => {
        if (img.complete && img.naturalWidth > 8) r();
        else { img.onload = () => r(); img.onerror = () => r(); setTimeout(r, 2500); }
      });
    }
    const now = img.currentSrc || img.src || '';
    const ok = img.naturalWidth > 8 && !img.classList.contains('hs-gen') && now.indexOf('data:') !== 0;
    return { n: all.length, ok, src: now.slice(0, 120), gen: img.classList.contains('hs-gen') };
  });
  if (report && report.n && !report.ok) {
    throw new Error('Real headshot did not load (' + (report.gen ? 'drawn face' : 'failed') + ', src ' + (report.src || 'none') + ').');
  }
  return report;
}

async function playAuction(page, deadline, onBeat) {
  let saw = '';
  let seen = '';
  let checkedFace = false;
  let soldKey = '';
  let shown = 0;
  let cutAt = 0;
  const beat = kind => { if (onBeat) onBeat(kind); };
  const markCut = () => { if (!cutAt && onBeat) { cutAt = 1; onBeat('cut'); } };
  while (Date.now() < deadline) {
    await dismiss(page);
    if (await visible(page, '.rk-fin')) { saw = 'daily'; break; }
    if (await visible(page, '.vs-win')) { saw = 'series'; break; }
    if (await visible(page, '#vsSim')) { await clickSel(page, '#vsSim'); await sleep(500); continue; }
    if (await visible(page, '#vsAll')) { await clickSel(page, '#vsAll'); await sleep(800); continue; }
    if (await visible(page, '#whSkip')) { await sleep(2400); await clickSel(page, '#whSkip'); await sleep(400); continue; }
    if (await visible(page, '#tSkip')) { await clickSel(page, '#tSkip'); continue; }
    if (await visible(page, '.auc-sold')) {
      const key = await page.locator('.auc-sold').innerText().catch(() => '');
      if (key && key !== soldKey) {
        soldKey = key;
        beat('flip');
        if (shown <= 4) await sleep(1600);
        else markCut();
      }
      await clickSel(page, '.auc-sold');
      continue;
    }
    const whoUp = await page.locator('.auc-info h2, .auc-nm h2').first().innerText().catch(() => '');
    if (whoUp && whoUp !== seen && await visible(page, '.auc-face img')) {
      seen = whoUp;
      shown++;
      if (!checkedFace) { checkedFace = true; await settleFaces(page).catch(() => {}); }
      if (shown <= 4) await sleep(1600);
      else markCut();
    }
    const raise = page.locator('#aucRaise');
    if (await raise.count() && await raise.isEnabled().catch(() => false)) {
      const ovr = await ovrOf(page);
      if (ovr >= 84) { await raise.click().catch(() => {}); beat('pick'); }
      else if (await page.locator('#aucPass').isEnabled().catch(() => false)) { await page.locator('#aucPass').click().catch(() => {}); beat('pick'); }
      else { await raise.click().catch(() => {}); beat('pick'); }
      await sleep(90);
      continue;
    }
    const pass = page.locator('#aucPass');
    if (await pass.count() && await pass.isEnabled().catch(() => false)) {
      await pass.click().catch(() => {});
      beat('pick');
      await sleep(90);
      continue;
    }
    await sleep(160);
  }
  if (saw === 'daily') {
    beat('whoosh');
    await page.evaluate(() => {
      if (!window.__sfKillSold) window.__sfKillSold = setInterval(() => {
        if (document.querySelector('.rk-fin')) document.querySelectorAll('.auc-sold').forEach(n => n.remove());
      }, 80);
    });
    await sleep(250);
    await page.locator('.rk-fin').click({ position: { x: 40, y: 120 } }).catch(() => {});
    const settled = await page.waitForFunction(() => {
      const t = document.querySelector('#fTier'), p = document.querySelector('#fpN'), s = document.querySelector('#fsN');
      const cards = [...document.querySelectorAll('.rk-fin .rk-fc')];
      if (!t || !p || !s || cards.length < 5) return false;
      const tier = (t.textContent || '').trim();
      const known = ['THE BEST POSSIBLE', 'LEGENDARY', 'ELITE', 'ALL STAR', 'STARTER LEVEL', 'ROLE PLAYERS'];
      const nums = cards.map(c => ((c.querySelector('[data-o]') || {}).textContent || '').trim());
      const pct = (p.textContent || '').trim();
      const n = parseFloat(pct);
      if (!(known.indexOf(tier) >= 0 && n > 0 && cards.every(c => c.classList.contains('in')) && nums.every(x => x && x !== '0'))) {
        window.__sfPct = null; return false;
      }
      if (!window.__sfPct || window.__sfPct.v !== pct) { window.__sfPct = { v: pct, t: Date.now() }; return false; }
      return Date.now() - window.__sfPct.t > 600;
    }, { timeout: 10000 }).then(() => true).catch(() => false);
    if (!settled) throw new Error('Daily reveal did not settle');
    await page.evaluate(() => { const ov = document.querySelector('.rk-fin'); if (ov) ov.click(); });
    await sleep(300);
    await page.evaluate(() => {
      const ov = document.querySelector('.rk-fin'); if (ov) ov.click();
      const cards = [...document.querySelectorAll('.rk-fin .rk-fc')].map(c => ({
        name: (c.querySelector('b') || {}).textContent || '',
        o: ((c.querySelector('[data-o]') || {}).dataset || {}).o || ''
      }));
      const pct = (document.querySelector('#fpN') || {}).textContent || '';
      const score = (document.querySelector('#fsN') || {}).textContent || '';
      const tier = (document.querySelector('#fTier') || {}).textContent || '';
      const board = document.createElement('div');
      board.id = 'sf-board';
      board.style.cssText = 'position:fixed;z-index:99999;left:40px;top:300px;width:1000px;color:#fff;background:#100e0b;text-align:center;font-family:sans-serif;padding:20px 10px;';
      board.innerHTML = '<div style="display:flex;gap:8px;justify-content:center">' + cards.map(c => '<div style="flex:1;border:2px solid #d4af37;padding:14px 4px"><div style="font-size:28px;font-weight:700">' + c.name + '</div><div style="font-size:64px;color:#e8b923;font-weight:800">' + c.o + '</div></div>').join('') + '</div><div style="margin-top:28px;letter-spacing:.2em;font-size:28px">' + tier + '</div><div style="font-size:92px;font-weight:800;margin-top:8px">' + score + '</div><div style="font-size:120px;font-weight:800;color:#e8b923;line-height:1">' + pct + '</div><div style="letter-spacing:.16em;font-size:28px;margin-top:8px">OF A PERFECT FIVE</div>';
      document.body.appendChild(board);
      const hide = () => { const a = document.querySelector('.app'); if (a) a.style.visibility = 'hidden'; };
      hide();
      setInterval(hide, 100);
    });
    await settleFaces(page).catch(e => { throw e; });
    beat('win');
    await sleep(3200);
  } else if (saw === 'series') {
    await settleFaces(page).catch(() => {});
    await sleep(2200);
  }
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
      await dress(page);
      await page.waitForSelector('.dy-t, a.dy-play', { timeout: 20000 });
      await sleep(1400);
      await clickSel(page, 'a.dy-play');
    } else if (info.key) {
      await page.goto(base.replace(/\/$/, '') + '/#/daily/practice/' + encodeURIComponent(info.key) + '/' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 });
      await dress(page);
    } else {
      await page.goto(base.replace(/\/$/, '') + '/#/daily/play', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await dress(page);
    }
    await page.waitForSelector('#aucRaise, #aucPass, .auc-card, .rk-fin', { timeout: 25000 });
    const house = await page.locator('.auc-side.r').innerText().catch(() => '');
    const kicker = await page.locator('.ch-top-k').innerText().catch(() => '');
    if (!/HOUSE/.test(house)) throw new Error('Daily recording is not the house auction');
    if (kicker && !/DAILY|PRACTICE/.test(kicker)) throw new Error('Daily recording left the Daily page');
    await page.waitForFunction(() => {
      const img = document.querySelector('.auc-face img');
      return img && img.naturalWidth > 8 && document.querySelector('.auc-side');
    }, { timeout: 12000 }).catch(() => {});
    const opened = Date.now();
    await audioGo(page);
    const beats = [];
    const played = await playAuction(page, opened + 55000, kind => beats.push({ t: (Date.now() - opened) / 1000, kind }));
    if (!played.saw) throw new Error('Daily clip missed the result');
    const span = (Date.now() - opened) / 1000;
    const cutBeat = beats.filter(b => b.kind === 'cut')[0];
    const audio = await pullAudio(page, rawPath + '.audio.webm');
    return { theme: info, sawResult: true, score: played.score, base, lead: (opened - tape.t0) / 1000, span, cut: cutBeat ? cutBeat.t : 0, tail: 3.2, audio };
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
    await markDemo(page);
    await clickSel(page, '#vsStart');
    await page.waitForSelector('#whSkip, #aucRaise, #aucPass, .auc-card', { timeout: 30000 });
    const played = await playAuction(page, Date.now() + 50000);
    return { sawResult: played.saw, score: played.score, base };
  } finally {
    await saveTape(tape.context, page, rawPath).catch(e => { tape.context.close().catch(() => {}); throw e; });
  }
}

async function playVault(page, deadline, onBeat) {
  let saw = false;
  let faced = '';
  const beat = kind => { if (onBeat) onBeat(kind); };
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
    if (await visible(page, '.vx-po')) { beat('whoosh'); await sleep(2600); await clickSel(page, '.vx-po'); continue; }
    if (await visible(page, '[data-act="lock"]')) {
      const lock = page.locator('[data-act="lock"]').first();
      if (await lock.isEnabled().catch(() => false)) await lock.click().catch(() => {});
      else await clickSel(page, '[data-qpick]:not(.sel)');
      await sleep(200);
      continue;
    }
    const qLabel = await page.locator('.vx-qcard b, .vx-qcard small').first().innerText().catch(() => '');
    if (qLabel && qLabel !== faced && await visible(page, '.gc-face')) {
      faced = qLabel;
      await settleFaces(page);
    }
    if (await visible(page, '[data-act="play"]')) { await clickSel(page, '[data-act="play"]'); await sleep(400); continue; }
    if (await visible(page, '.vx-team')) {
      await sleep(1200);
      beat('pick');
      if (await visible(page, '[data-team="BOS"]')) await clickSel(page, '[data-team="BOS"]');
      else await clickSel(page, '.vx-team');
      await sleep(1100);
      beat('flip');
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
  const note = 'Vault promo is the local demo (?vaultmock=1&vaultdemo=1). No account is created. ' + (live || '');
  const server = serve(root);
  await waitUp('http://127.0.0.1:8123/');
  const base = 'http://127.0.0.1:8123/?vaultmock=1&vaultdemo=1#/vault';
  const tape = await newTape(browser, date);
  try {
    await gotoApp(tape.page, base);
    await markDemo(tape.page);
    const page = tape.page;
    await page.waitForSelector('[data-team="BOS"]', { timeout: 20000 });
    const opened = Date.now();
    const clock = () => (Date.now() - opened) / 1000;
    await audioGo(page);
    await sleep(1500);
    await clickSel(page, '[data-team="BOS"]');
    await sleep(1400);
    await clickSel(page, '[data-act="start"]');
    await page.waitForSelector('[data-act="play"]', { timeout: 12000 });
    await sleep(400);
    await clickSel(page, '[data-act="play"]');
    let slowed = false;
    let cutAt = 0;
    const stop = opened + 40000;
    while (Date.now() < stop) {
      if (await visible(page, '.vx-end h2')) break;
      if (await visible(page, '[data-act="fxnext"]')) { await clickSel(page, '[data-act="fxnext"]'); continue; }
      if (await visible(page, '.vx-po')) {
        if (!slowed) { await sleep(1500); slowed = true; cutAt = clock(); }
        await clickSel(page, '.vx-po');
        continue;
      }
      const lock = page.locator('[data-act="lock"]').first();
      if (await lock.count() && await lock.isEnabled().catch(() => false)) {
        if (!slowed) await sleep(1400);
        await lock.click().catch(() => {});
        continue;
      }
      if (await visible(page, '[data-qpick]')) { await clickSel(page, '[data-qpick]:not(.sel)'); await sleep(slowed ? 40 : 200); continue; }
      await sleep(80);
    }
    if (!(await visible(page, '.vx-end h2'))) throw new Error('Vault did not reach the final result');
    for (let n = 0; n < 12; n++) {
      if (!(await visible(page, '.vx-tour'))) break;
      if (await visible(page, '[data-act="ptdone"]')) { await clickSel(page, '[data-act="ptdone"]'); await sleep(200); break; }
      await clickSel(page, '[data-act="ptnext"]');
      await sleep(80);
    }
    await page.evaluate(() => { document.querySelectorAll('.vx-tour').forEach(n => n.remove()); });
    await page.evaluate(() => { location.hash = '#/vault/board'; });
    await page.waitForSelector('[data-tile="0"]', { timeout: 8000, state: 'attached' });
    await sleep(300);
    await page.evaluate(() => {
      const el = document.querySelector('[data-tile="0"]');
      if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await page.waitForSelector('.vx-rv', { timeout: 8000 });
    await sleep(250);
    await page.evaluate(() => {
      const el = document.querySelector('[data-act="revtap"]');
      if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await sleep(400);
    await page.waitForFunction(() => {
      const tour = document.querySelector('.vx-tour');
      const el = document.querySelector('.vx-rv');
      return !tour && el && /RARE PULL/.test(el.innerText) && el.getBoundingClientRect().height > 200;
    }, { timeout: 8000 });
    await settleFaces(page);
    await sleep(3200);
    const audio = await pullAudio(page, rawPath + '.audio.webm');
    return {
      sawResult: true, score: 'rare', base: base.split('#')[0], note: note.trim(),
      lead: (opened - tape.t0) / 1000, span: clock(), cut: cutAt || 8, tail: 3.2, audio,
      caption: { line: 'See what you can unlock!', start: 0, end: 3 }
    };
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
