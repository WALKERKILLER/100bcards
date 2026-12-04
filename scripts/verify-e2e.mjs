#!/usr/bin/env node
// verify-e2e.mjs — zero-dependency headless Chromium E2E & behavioral parity suite against built dist/.
// Serves dist/ on an ephemeral local port and drives Chromium/Chrome via native CDP (Node >= 22 WebSocket).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`No Chromium/Chrome binary found. Checked: ${candidates.join(', ')}`);
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const full = path.resolve(DIST, rel);
      if (!full.startsWith(DIST)) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404).end('Not Found');
          return;
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function launchChrome(chromeBin) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), '100bcards-e2e-'));
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const stderrChunks = [];
  const proc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--lang=zh-CN',
      '--remote-debugging-address=127.0.0.1',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, LANG: 'zh_CN.UTF-8', LANGUAGE: 'zh_CN:zh' },
    },
  );
  proc.stderr?.on('data', (chunk) => {
    if (stderrChunks.length < 40) stderrChunks.push(chunk.toString());
  });

  for (let i = 0; i < 75; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page');
        if (page) return { proc, wsUrl: page.webSocketDebuggerUrl, userDataDir };
      }
    } catch {}
    await sleep(200);
  }
  proc.kill();
  throw new Error(`Timed out waiting for headless Chrome (${chromeBin}) DevTools port ${debugPort}.\nStderr:\n${stderrChunks.join('')}`);
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.errors = [];
    this.failedRequests = [];
    this.loadedAssets = [];
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = rej;
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push('EXCEPTION: ' + JSON.stringify(msg.params.exceptionDetails));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.errors.push('CONSOLE.ERROR: ' + JSON.stringify(msg.params.args));
      } else if (msg.method === 'Network.responseReceived') {
        const { url, status } = msg.params.response;
        if (url.includes('/assets/')) this.loadedAssets.push(`${status} ${path.basename(url)}`);
        if (status >= 400 && !url.includes('favicon.ico')) {
          this.failedRequests.push(`${status} ${url}`);
        }
      } else if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) {
        this.failedRequests.push(`FAILED ${msg.params.errorText}`);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('Eval failed: ' + JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  async waitFor(expr, timeoutMs = 6000, intervalMs = 100) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await this.eval(expr)) return true;
      await sleep(intervalMs);
    }
    return false;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error('E2E ASSERT FAILED: ' + msg);
  console.log(`ok - ${msg}`);
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  throw new Error('dist/index.html missing — run `pnpm build` before `scripts/verify-e2e.mjs`');
}

const chromeBin = findChrome();
const { server, url } = await startStaticServer();
const { proc, wsUrl, userDataDir } = await launchChrome(chromeBin);
const cdp = new CDP(wsUrl);

try {
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setExtraHTTPHeaders', { headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' } });
  await cdp.send('Emulation.setLocaleOverride', { locale: 'zh-CN' }).catch(() => {});

  // 1. Desktop 1280x860 boot, fonts, WebGL pack, dialog attribute
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url });
  await sleep(1600);

  const boot = await cdp.eval(`(async () => {
    await document.fonts.ready;
    const loadedFonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ':' + f.weight);
    return {
      loadedFonts,
      dialogClosedBy: document.getElementById('dialog')?.getAttribute('closedby'),
      frameHeight: Math.round(document.querySelector('.frame')?.getBoundingClientRect().height || 0),
      pack3dWidth: document.getElementById('pack3d')?.width || 0,
      hasSingle: !!document.getElementById('drawSingle'),
      hasMany: !!document.getElementById('drawMany'),
      title: document.title,
    };
  })()`);
  assert(boot.loadedFonts.includes('Archive:400') && boot.loadedFonts.includes('Archive:750'), 'external Archive 400 & 750 WOFF fonts loaded');
  assert(boot.dialogClosedBy === 'any', '<dialog id="dialog" closedby="any"> mounted');
  assert(boot.frameHeight >= 800, `desktop frame fills viewport (${boot.frameHeight}px)`);
  assert(boot.pack3dWidth > 0, `WebGL #pack3d initialized (${boot.pack3dWidth}px)`);
  assert(boot.hasSingle && boot.hasMany, 'single (#drawSingle) and 10-pull (#drawMany) buttons mounted');

  // 2. Single draw -> card result -> favorite -> return home
  await cdp.eval(`document.getElementById('drawSingle').click()`);
  await cdp.waitFor(`!document.getElementById('resultView').hidden`, 6000);
  await sleep(250);
  const singleRes = await cdp.eval(`(() => {
    const view = document.getElementById('resultView');
    const card = document.getElementById('personCard');
    const fav = document.getElementById('favoriteButton');
    fav?.click();
    return {
      visible: !view.hidden,
      hasCardText: (card?.textContent || '').trim().length > 10,
      favPressed: fav?.getAttribute('aria-pressed'),
    };
  })()`);
  assert(singleRes.visible && singleRes.hasCardText && singleRes.favPressed === 'true', 'single draw reveals card and toggles favorite');
  await cdp.eval(`document.getElementById('resultBack').click()`);
  await sleep(300);

  // 3. Multi-draw (remaining 9 packs -> 9-pull ceremony & grid)
  await cdp.eval(`document.getElementById('drawMany').click()`);
  await sleep(450);
  assert(await cdp.eval(`!document.getElementById('multiCeremony').hidden`), 'multi-pull ceremony overlay activates');
  await cdp.eval(`document.getElementById('mcSkip')?.click()`);
  await sleep(500);
  await cdp.eval(`document.getElementById('multiSkip')?.click()`);
  await sleep(350);
  const multiCount = await cdp.eval(`document.querySelectorAll('#multiList > *').length`);
  assert(multiCount === 9, `multi-pull grid renders all remaining packs (${multiCount} cards)`);
  await cdp.eval(`document.getElementById('multiHome').click()`);
  await sleep(300);
  // Dismiss level-up modal if triggered
  await cdp.eval(`document.querySelector('#levelDialogBody button')?.click()`);
  await sleep(250);

  // 4. Binder & fuzzy search + favorites tab
  await cdp.eval(`document.getElementById('binderButton').click()`);
  await sleep(400);
  const binderBefore = await cdp.eval(`document.querySelectorAll('#binderList > *').length`);
  assert(binderBefore === 10, `binder displays all 10 drawn cards (${binderBefore})`);
  await cdp.eval(`document.getElementById('favoritesTab').click()`);
  await sleep(250);
  const favCount = await cdp.eval(`document.querySelectorAll('#binderList > *').length`);
  assert(favCount === 1, `favorites tab filters to 1 favorited card (${favCount})`);
  await cdp.eval(`document.getElementById('allTab').click()`);
  await sleep(200);
  await cdp.eval(`(() => {
    const inp = document.getElementById('binderSearch');
    inp.value = 'N';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(250);
  assert(await cdp.eval(`!document.getElementById('binderSearchStat').hidden`), 'fuzzy binder search updates live result counter');

  // 5. Trophy view & Data dialog
  await cdp.eval(`document.getElementById('trophyButton').click()`);
  await sleep(350);
  assert(await cdp.eval(`!document.getElementById('trophyView').hidden && document.querySelectorAll('#trophyList > *').length > 0`), 'trophy view renders achievement list');

  await cdp.eval(`document.getElementById('dataButton').click()`);
  await sleep(250);
  assert(await cdp.eval(`document.getElementById('dialog').open`), 'data management dialog opens');
  await cdp.eval(`document.getElementById('dialog').close()`);
  await sleep(200);

  // 6. Language switch parity (zh -> en -> ja -> zh-Hant -> zh)
  for (const lang of ['en', 'ja', 'zh-Hant', 'zh']) {
    await cdp.eval(`document.getElementById('langButton').click()`);
    await sleep(180);
    const clicked = await cdp.eval(`(() => {
      const btn = [...document.querySelectorAll('#dialogBody button')].find(b => b.dataset.lang === '${lang}');
      if (btn) { btn.click(); return true; }
      return false;
    })()`);
    assert(clicked, `locale button [data-lang="${lang}"] found and applied`);
    await sleep(220);
  }
  assert(await cdp.eval(`document.title.includes('1000亿')`), 'multi-language switching restores Simplified Chinese cleanly');

  // 7. Market 3-min rotating shelf, base pack claim, & Group Limited Pack banner
  await cdp.eval(`document.getElementById('marketButton').click()`);
  await sleep(450);
  const market = await cdp.eval(`(() => {
    const view = document.getElementById('marketView');
    const visible = !view.hidden;
    const txt = view?.textContent || '';
    const slots = document.querySelectorAll('#marketGrid > *').length;
    const baseBtn = document.querySelector('#baseOffer [data-base]:not([disabled])');
    const claimed = !!baseBtn;
    baseBtn?.click();
    return {
      visible,
      slots,
      hasGroup: txt.includes('群友限定包'),
      hasCount: /包内\\s*\\d+\\s*张/.test(txt),
      claimed,
    };
  })()`);
  assert(market.visible && market.slots >= 3 && market.hasGroup && market.hasCount && market.claimed, `market shows rotating shelf, Group Limited Pack live count, and claims free base pack (${JSON.stringify(market)})`);

  // 8. Group Limited Pack: normal user view -> 20-question survey -> summon ceremony -> 3D card -> admin gate
  await cdp.eval(`document.getElementById('groupEntryButton').click()`);
  await sleep(400);
  const normalUser = await cdp.eval(`({
    title: document.getElementById('groupViewTitle')?.textContent,
    hasAdminActions: !!document.querySelector('[data-grp-action="export"], [data-grp-action="clear-all"], [data-grp-del]'),
  })`);
  assert(normalUser.title === '群友限定档案问卷' && !normalUser.hasAdminActions, 'normal user sees survey entry with zero admin controls');

  await cdp.eval(`(() => {
    const chk = document.getElementById('grpConsentCheck');
    chk.checked = true;
    chk.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('grpStartBtn').click();
  })()`);
  await sleep(220);
  const qText = await cdp.eval(`document.getElementById('groupBody')?.textContent || ''`);
  assert(!qText.includes('维度') && !qText.includes('加分') && !qText.includes('L量表'), 'survey UI exposes zero hidden psychometric cues');

  for (let i = 0; i < 20; i++) {
    await cdp.eval(`(() => {
      const opts = [...document.querySelectorAll('[data-grp-opt]')];
      if (opts.length) opts[opts.length - 1].click();
    })()`);
    await sleep(240);
  }
  await sleep(200);
  await cdp.eval(`document.querySelector('[data-grp-mode="custom"]')?.click()`);
  await sleep(180);
  await cdp.eval(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
    set('grpNameInput', '星辰小柚');
    set('grpRoleInput', '群内摄影师');
    set('grpWishInput', '今晚十连必出UR');
    set('grpBirthInput', '05月20日');
    document.querySelector('[data-grp-mbti="ENFP"]')?.click();
    document.getElementById('grpSubmitBtn')?.click();
  })()`);
  await sleep(750);
  assert(await cdp.eval(`!document.getElementById('groupSummon').hidden`), 'fullscreen Group Summon Ceremony triggers on submit');
  await cdp.eval(`document.getElementById('gsSkip')?.click()`);
  await sleep(350);
  const cardOk = await cdp.eval(`(() => {
    const card = document.getElementById('grpShowcaseCard');
    const txt = card?.textContent || '';
    return !!card && !!card.querySelector('.portrait canvas') && !!card.querySelector('.radar svg')
      && txt.includes('星辰小柚') && txt.includes('05月20日') && txt.includes('ENFP')
      && !txt.includes('还能活') && !txt.includes('一生寿命');
  })()`);
  assert(cardOk, 'summoned 3D group card renders portrait, radar, birthday, MBTI, and hides lifespan');

  // Admin passphrase gate (reject wrong -> accept default)
  await cdp.eval(`document.getElementById('groupAdminBtn').click()`);
  await sleep(200);
  await cdp.eval(`(() => {
    document.getElementById('grpAdminPassInput').value = 'wrong-pass';
    document.getElementById('grpAdminForm').requestSubmit();
  })()`);
  await sleep(180);
  assert(await cdp.eval(`(document.getElementById('grpAdminPassErr')?.textContent || '').includes('口令不正确')`), 'wrong admin passphrase is rejected');
  await cdp.eval(`(() => {
    document.getElementById('grpAdminPassInput').value = '100b-admin';
    document.getElementById('grpAdminForm').requestSubmit();
  })()`);
  await sleep(400);
  assert(await cdp.eval(`document.getElementById('groupViewTitle')?.textContent === '群友卡池管理台' && document.querySelectorAll('.grp-roster-item').length === 1`), 'admin console unlocks with valid passphrase and lists member');

  // 9. Legacy localStorage reload persistence & Mobile 430x900 sticky bottom bar
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
  await cdp.eval(`(() => {
    const raw = JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}');
    raw.packs = raw.packs || {};
    raw.packs['base:1'] = 10;
    localStorage.setItem('human-archive-pixel-2', JSON.stringify(raw));
  })()`);
  await cdp.send('Page.reload');
  await sleep(1500);
  const persistedRoster = await cdp.eval(`JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}').groupRoster?.length || 0`);
  assert(persistedRoster === 1, 'localStorage save (human-archive-pixel-2) persists cleanly across reload');

  await cdp.eval(`document.getElementById('drawMany').click()`);
  await sleep(450);
  await cdp.eval(`document.getElementById('mcSkip')?.click()`);
  await sleep(450);
  await cdp.eval(`document.getElementById('multiSkip')?.click()`);
  await sleep(350);
  const sticky = await cdp.eval(`(() => {
    const el = document.getElementById('multiActions');
    const r = el.getBoundingClientRect();
    return { position: getComputedStyle(el).position, bottom: Math.round(r.bottom), vh: window.innerHeight };
  })()`);
  assert(sticky.position === 'sticky' && sticky.bottom >= sticky.vh - 2 && sticky.bottom <= sticky.vh + 2, `mobile 10-pull .multi-actions sticky flush at viewport bottom (${sticky.bottom}/${sticky.vh}px)`);

  // 10. Zero runtime/network errors
  assert(cdp.errors.length === 0, `zero console/runtime errors (${cdp.errors.length})`);
  assert(cdp.failedRequests.length === 0, `zero failed network requests (${cdp.failedRequests.length})`);
  console.log('\nverify-e2e: all behavioral parity checks passed');
} finally {
  if (cdp.errors.length) console.error('CDP ERRORS:', cdp.errors);
  if (cdp.failedRequests.length) console.error('FAILED REQUESTS:', cdp.failedRequests);
  cdp.close();
  proc.kill();
  server.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
