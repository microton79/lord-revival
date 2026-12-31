// Executes the real /classic inline script in a stub DOM where requestAnimationFrame
// never fires (backgrounded tab) and checks that feed() still paints #t synchronously.
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync('/opt/data/lord/public/index.html', 'utf8');
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
console.log('inline scripts bytes:', code.length);

const els = new Map();
function el(tag) {
  const style = { setProperty() {}, getPropertyValue() { return ''; }, removeProperty() {} };
  const o = {
    tagName: (tag || 'div').toUpperCase(), innerHTML: '', textContent: '', value: '',
    style, dataset: {}, scrollTop: 0, scrollLeft: 0,
    scrollHeight: 900, clientWidth: 400, clientHeight: 400, offsetHeight: 0,
    children: [], hidden: false,
    getBoundingClientRect: () => ({ width: 400, height: 400, top: 0, left: 0, bottom: 400, right: 400 }),
    addEventListener() {}, removeEventListener() {}, focus() {}, blur() {}, click() {},
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    appendChild(c) { o.children.push(c); return c; }, removeChild() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    getContext: () => ({ measureText: s => ({ width: String(s).length * 7 }), fillText() {}, font: '' }),
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    scrollIntoView() {},
  };
  return o;
}
function byId(id) { if (!els.has(id)) els.set(id, el(id)); return els.get(id); }

const sandbox = {
  console,
  document: {
    getElementById: byId, querySelector: () => null, querySelectorAll: () => [],
    createElement: el, addEventListener() {}, removeEventListener() {},
    body: el('body'), documentElement: el('html'),
    activeElement: null, selection: null,
  },
  window: null,
  navigator: { sendBeacon() { return true; }, userAgent: 'probe' },
  location: { href: 'http://127.0.0.1:8080/classic', search: '?paintcheck=1', hash: '', reload() {} },
  sessionStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
  localStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
  requestAnimationFrame: () => 1,          // never invoked: the rAF-paused case
  cancelAnimationFrame() {},
  setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
  fetch: () => new Promise(() => {}),      // stream never resolves
  AbortController: class { constructor() { this.signal = {}; } abort() {} },
  addEventListener() {}, removeEventListener() {},
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  visualViewport: { height: 600, width: 800, addEventListener() {}, removeEventListener() {} },
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  Event: class { constructor(t) { this.type = t; } }, TouchEvent: class {}, KeyboardEvent: class {},
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
sandbox.crypto = require('crypto').webcrypto;
sandbox.performance = { now: () => Date.now() };

const ctx = vm.createContext(sandbox);
let loadErr = '';
try { vm.runInContext(code, ctx, { filename: 'classic-inline.js' }); }
catch (e) { loadErr = e.message; }
console.log('load error:', loadErr || '(none)');

const out = vm.runInContext(`
  (() => {
    const r = { steps: [] };
    feed('HELLO WORLD\\n');
    r.afterFeed = { lines: (typeof T === 'object' && T && T.lines) ? T.lines.length : -1,
                    html: document.getElementById('t').innerHTML.length };
    feed('=== LEGEND OF THE RED DRAGON : REVIVAL ===\\nHandle:');
    r.afterScreen = { lines: T.lines.length, html: document.getElementById('t').innerHTML.length };
    r.row0 = T.lines[0].map(x => x[0]).join('');
    r.row1 = T.lines[1].map(x => x[0]).join('');
    r.html0 = document.getElementById('t').innerHTML.slice(0, 80);
    // CLS must reset the buffer the way the real stream does
    feed('\\u001b[2J\\u001b[H');
    feed('ONLY THIS\\n');
    r.afterCls = { lines: T.lines.length, row0: T.lines[0].map(x => x[0]).join('') };
    return JSON.stringify(r, null, 1);
  })()
`, ctx);
console.log(out);

// flush any queued rAF callback to prove the scroll path does not throw
const flushed = vm.runInContext(`(() => { try { if (typeof raf === 'function') raf(); return 'scroll-ok'; } catch (e) { return 'scroll-err: ' + e.message; } })()`, ctx);
console.log('raf flush:', flushed);
