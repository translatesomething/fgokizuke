// Checks in a real browser what the unit tests cannot see: focus, dialogs, loading, layout.
// Run with `npm run check-page`. Uses Chrome or Edge, or the browser in CHROME_PATH.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from './serve.mjs';

const sleep = ms => new Promise(done => setTimeout(done, ms));
const browserPath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(p => p && existsSync(p));
if (!browserPath) throw new Error('No Chrome or Edge found. Set CHROME_PATH.');

// The site, with a switch to break or slow down the data file.
let dataMode = 'ok';
const site = createServer(fileURLToPath(new URL('../site/', import.meta.url)));
const server = http.createServer(async (req, res) => {
  if (req.url.includes('data.json')) {
    if (dataMode === 'broken') return res.writeHead(500).end();
    if (dataMode === 'slow') await sleep(800);
  }
  site.emit('request', req, res);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;

const profile = await mkdtemp(join(tmpdir(), 'bond-page-'));
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--lang=en-US', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const address = await new Promise(done => {
  let text = '';
  browser.stderr.on('data', d => {
    text += d;
    const found = text.match(/ws:\/\/\S+/);
    if (found) done(found[0]);
  });
});
const socket = new WebSocket(address);
await new Promise(done => { socket.onopen = done; });
const waiting = new Map();
const pageErrors = [];
let lastId = 0;
let sessionId;
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.id) waiting.get(message.id)(message);
  else if (message.method === 'Runtime.exceptionThrown') pageErrors.push(message.params.exceptionDetails.exception?.description);
};
const send = (method, params = {}) => new Promise((done, fail) => {
  waiting.set(++lastId, m => (m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result)));
  socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
await send('Runtime.enable');
await send('Page.enable');

const js = async expression => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${expression}: ${r.exceptionDetails.exception?.description}`);
  return r.result.value;
};
const until = async expression => {
  for (const start = Date.now(); Date.now() - start < 5000; await sleep(30)) if (await js(expression).catch(() => false)) return;
  throw new Error(`Never happened: ${expression}`);
};
const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
const open = async ready => {
  await js('window.old = true');
  await send('Page.navigate', { url });
  await until(`!window.old && ${ready}`);
};
const mouse = async (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
const clickAt = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(50); };
const click = async selector => {
  const spot = await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await clickAt(...spot);
};
const press = async (key, windowsVirtualKeyCode, text) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode, text });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode });
  await sleep(50);
};
const enterOn = async selector => { await js(`document.querySelector(${JSON.stringify(selector)}).focus()`); await press('Enter', 13, '\r'); };
const add = async (index, no) => { await click(`[data-action=openPicker][data-index="${index}"]`); await click(`[data-action=putServant][data-no="${no}"]`); };
const focused = () => js(`(d => [d.action, d.index ?? d.focus ?? ''].join(' '))(document.activeElement.dataset)`);
const text = selector => js(`document.querySelector(${JSON.stringify(selector)}).innerText`);
const ready = `document.querySelector('.cell')`;
const isOpen = () => js(`document.getElementById('dialog').open`);

const checks = {
  async 'team gives the expected total'() {
    for (const [i, no] of [30, 108, 24, 23, 27].entries()) await add(i, no);
    return (await text('#result')).includes('51,306');
  },
  async 'team survives a language change while loading fails'() {
    dataMode = 'broken';
    await open(`document.querySelector('[data-action=retry]')`);
    await click('[data-action=setLang]');
    const translated = (await text('#result')).includes('再試行');
    dataMode = 'ok';
    await click('[data-action=retry]');
    await until(ready);
    const kept = await js(`document.documentElement.lang + document.querySelectorAll('.who').length`);
    await click('[data-action=setLang]');
    return translated && kept === 'ja5';
  },
  async 'team survives a language change while loading is slow'() {
    dataMode = 'slow';
    await open(`document.querySelector('[data-action=setLang]')`);
    await click('[data-action=setLang]');
    await until(ready);
    dataMode = 'ok';
    const kept = await js(`document.documentElement.lang + document.querySelectorAll('.who').length`);
    await click('[data-action=setLang]');
    return kept === 'ja5';
  },
  async 'reload keeps the team'() {
    await open(ready);
    return await js(`document.querySelectorAll('.who').length`) === 5;
  },
  async 'keyboard: two support CEs in a row'() {
    await click('[data-action=openSupport]');
    const ce = no => `dialog li:nth-child(${no}) button`;
    await enterOn(ce(1));
    const stayed = await js(`document.activeElement === document.querySelector('${ce(1)}')`);
    await enterOn(ce(2));
    const chosen = await js(`document.querySelectorAll('dialog li [aria-pressed=true]').length`);
    await click('dialog [data-ces=auto]');
    await press('Escape', 27);
    return stayed && chosen === 2;
  },
  async 'keyboard: removing a servant focuses the emptied slot'() {
    await enterOn('[data-action=clearSlot][data-index="3"]');
    const where = await focused();
    await add(3, 23);
    return where === 'openPicker 3' && await focused() === 'openPicker 3';
  },
  async 'language button keeps focus'() {
    await enterOn('[data-action=setLang]');
    const kept = (await focused()).startsWith('setLang');
    await enterOn('[data-action=setLang]');
    return kept;
  },
  async 'dialog: blank space inside does not close it, outside does'() {
    await click('[data-action=openPicker][data-index="1"]');
    await send('Input.insertText', { text: 'iskandar' });
    await sleep(50);
    const [x, y, bottom] = await js(`(r => [r.x + r.width / 2, r.y, r.bottom])(document.getElementById('dialog').getBoundingClientRect())`);
    await clickAt(x, bottom - 20);
    const afterInside = await isOpen();
    if (!afterInside) return false;
    await mouse('mousePressed', x, y + 90);
    await mouse('mouseReleased', 5, 5);
    const afterDrag = await isOpen();
    await clickAt(5, 5);
    return afterDrag && !(await isOpen());
  },
  async 'cost field can be emptied while typing'() {
    await click('[data-action=setCostCap]');
    await js(`document.activeElement.select()`);
    await press('Backspace', 8);
    const empty = await js(`document.activeElement.value === ''`);
    await send('Input.insertText', { text: '100' });
    const used = (await text('.sums')).includes('/100');
    await js(`document.activeElement.select()`);
    await send('Input.insertText', { text: 'abc' });
    await click('[data-index="1"][data-key=star]');
    return empty && used && await js(`document.querySelector('[data-action=setCostCap]').value`) === '100';
  },
  async 'phone width: nothing scrolls sideways, buttons are big enough'() {
    await size(360, 740);
    return js(`(() => {
      const small = [...document.querySelectorAll('button, select, input')].filter(e => e.offsetParent && e.offsetHeight < 40);
      const width = document.documentElement.scrollWidth;
      return width === 360 && !small.length || 'page width ' + width + ', small: ' + small.map(e => e.outerHTML.slice(0, 80));
    })()`);
  },
  async 'no errors in the page'() { return !pageErrors.length || pageErrors.join('\n'); },
};

await size(1280, 900);
await open(ready);
for (const [name, check] of Object.entries(checks)) {
  const result = await check().catch(e => e.message);
  console.log(`${result === true ? 'ok  ' : 'FAIL'} ${name}${typeof result === 'string' ? ` (${result})` : ''}`);
  if (result !== true) process.exitCode = 1;
}
const closed = new Promise(done => browser.once('exit', done));
sessionId = undefined;
await send('Browser.close').catch(() => {});
await closed;
socket.close();
server.closeAllConnections();
server.close();
await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
