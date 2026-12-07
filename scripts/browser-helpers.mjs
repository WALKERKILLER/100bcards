#!/usr/bin/env node
// Shared static-server and native CDP helpers for standalone/cloud browser verification.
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
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--mute-audio',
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
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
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
    this.ws.onclose=()=>{
      for(const {reject,timer} of this.pending.values()){clearTimeout(timer);reject(new Error('Browser connection closed'));}
      this.pending.clear();
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error(`Browser command timed out: ${method}`));},120_000);
      this.pending.set(id, { resolve, reject, timer });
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
    let attempts = 0;
    while (attempts === 0 || Date.now() < deadline) {
      attempts++;
      try {
        if (await this.eval(`(async()=>!!(await (${expr})))()`)) return true;
      } catch (error) {
        if (!/Execution context was destroyed|Cannot find context with specified id|Inspected target navigated or closed/.test(error.message)) throw error;
      }
      if (Date.now() >= deadline) break;
      await sleep(intervalMs);
    }
    try {
      return !!(await this.eval(`(async()=>!!(await (${expr})))()`));
    } catch {
      return false;
    }
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}


export {findChrome,startStaticServer,launchChrome,CDP,sleep};
