'use strict';
// LORD Revival server: one game, two doors.
//   telnet  -> classic BBS feel (any telnet client, PuTTY, nc)
//   http    -> browser terminal (public/index.html, Server-Sent Events + POST)
const net = require('net');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { flush } = require('./db');
const { Session } = require('./game');

const HOST = process.env.HOST || '0.0.0.0';
const TPORT = +process.env.TELNET_PORT || 2323;
const HPORT = +process.env.HTTP_PORT || 8080;

// At most 8 simultaneous connections per IP.
const MAXIP = 8, ips = new Map();
const take = ip => { const n = ips.get(ip) || 0; if (n >= MAXIP) return false; ips.set(ip, n + 1); return true; };
const give = ip => { const n = (ips.get(ip) || 1) - 1; if (n) ips.set(ip, n); else ips.delete(ip); };

// ---- telnet -------------------------------------------------------------------
net.createServer(sock => {
  const ip = sock.remoteAddress;
  if (!take(ip)) { sock.end('Too many connections.\r\n'); return; }
  sock.setNoDelay(true);
  // IAC WILL ECHO, IAC WILL SGA, IAC DO SGA -> client switches to character mode
  sock.write(Buffer.from([255, 251, 1, 255, 251, 3, 255, 253, 3]));
  const s = new Session(t => { if (sock.writable) sock.write(t); }, () => sock.end(), null, { ip: String(ip).replace(/^::ffff:/, '') });
  let st = 0; // 0 data, 1 after IAC, 2 after WILL/WONT/DO/DONT, 3 in subnegotiation, 4 IAC inside subnegotiation
  sock.on('data', d => {
    const bytes = [];
    for (const b of d) {
      if (st === 0) { if (b === 255) st = 1; else bytes.push(b); }
      else if (st === 1) { if (b === 255) { bytes.push(255); st = 0; } else if (b >= 251 && b <= 254) st = 2; else if (b === 250) st = 3; else st = 0; }
      else if (st === 2) st = 0;
      else if (st === 3) { if (b === 255) st = 4; }
      else st = b === 240 ? 0 : 3;
    }
    if (bytes.length) s.input(Buffer.from(bytes).toString('utf8'));
  });
  let done = false;
  const bye = () => { if (done) return; done = true; give(ip); s.close(); };
  sock.on('close', bye);
  sock.on('error', bye);
}).listen(TPORT, HOST, () => console.log(`telnet : port ${TPORT}`));

// ---- web ----------------------------------------------------------------------
// sid -> rec { s, ip, res, timer, closed }.  A dropped stream (phone sleeps, tab
// switched, Wi-Fi change) does NOT end the session: the hero stays online for GRACE
// ms and the client resumes with the same sid.
const web = new Map();
const GRACE = 120000;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const PUB = path.join(__dirname, 'public');

// Hardening headers on every response. The browser door holds a session id, so no
// referrer may leak it to a third party, and no other site may frame the game
// (clickjacking a "Password:" prompt is the classic BBS door trick).
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
// index.html carries its terminal renderer inline; the graphical client loads only files.
const csp = inlineScripts => "default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; "
  + "frame-ancestors 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; "
  + "style-src 'self' 'unsafe-inline'; script-src 'self'" + (inlineScripts ? " 'unsafe-inline'" : '');

function head(res, code, extra = {}) {
  const h = { ...SEC, ...extra };
  const ct = h['Content-Type'] || '';
  if (ct.startsWith('text/html')) h['Content-Security-Policy'] = csp(/index\.html$/.test(h['X-Src'] || ''));
  delete h['X-Src'];
  res.writeHead(code, h);
}

function file(res, p, cache = 'no-store') {
  try {
    const body = fs.readFileSync(p);
    head(res, 200, { 'X-Src': p, 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(body);
  } catch (e) { head(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found'); }
}

// The sprite atlas for the graphical client: every shipped sprite in source form.
let ATLAS = null;
function atlas() {
  if (!ATLAS) { const ART = require('./art'); ATLAS = { pal: ART.pal, atlas: ART.atlas() }; }
  return ATLAS;
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const ip = req.socket.remoteAddress;
  // The session id is a bearer token, so it never travels in a URL: no browser
  // history, no proxy log, no accidental paste into a chat window. It arrives in a
  // request header the client sets from sessionStorage.
  const sidOf = () => {
    const h = req.headers['x-lord-sid'];
    return typeof h === 'string' && /^[a-z0-9]{8,64}$/.test(h) ? h : '';
  };

  if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/play')) { return file(res, path.join(PUB, 'play.html')); }
  if (req.method === 'GET' && u.pathname === '/classic') { return file(res, path.join(PUB, 'index.html')); }
  if (req.method === 'GET' && u.pathname === '/art.json') {
    head(res, 200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'public, max-age=600' });
    return res.end(JSON.stringify(atlas()));
  }
  if (req.method === 'GET' && u.pathname.startsWith('/assets/')) {
    const rel = u.pathname.slice(8).replace(/\.\.+/g, '');
    if (!/^[\w.-]+$/.test(rel)) { head(res, 400); return res.end(); }
    return file(res, path.join(PUB, 'assets', rel), 'no-cache');
  }

  if (req.method === 'GET' && u.pathname === '/out') {
    const sid = sidOf();
    if (!sid) { head(res, 400); res.end(); return; }
    const rec = web.get(sid);
    // a socket the browser has already dropped is not "another tab" — a reload or a
    // navigation closes the old stream fractions of a second before the new request
    const live = rec && !rec.closed && rec.res && !rec.res.destroyed && !rec.res.writableEnded;
    if (live) { head(res, 409); res.end(); return; } // genuinely open elsewhere
    if (rec) {
      // resuming inside the grace window
      clearTimeout(rec.timer); rec.timer = null;
      if (rec.ip !== ip) { give(rec.ip); if (!take(ip)) { head(res, 429, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Too many connections.\n'); return; } rec.ip = ip; }
    } else if (!take(ip)) { head(res, 429, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Too many connections.\n'); return; }

    const newRec = !rec;
    const CLS = '\x1b[2J\x1b[H';
    const cur = rec || { s: null, ip, res: null, timer: null, closed: false, buf: '', ui: null };

    // headers first, then attach the stream, and only then start the session:
    // Session writes its opening screen synchronously.
    res.writeHead(200, { ...SEC, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1500\n\n');
    res.write(': hi\n\n');
    cur.res = res;

    if (newRec) {
      cur.s = new Session(
        t => {
          // remember the current screen so a reloaded / reconnected client can repaint
          cur.buf = t.includes(CLS) ? t.slice(t.lastIndexOf(CLS)) : (cur.buf + t).slice(-20000);
          const r = cur.res;
          if (r && !r.writableEnded) r.write('data: ' + JSON.stringify(t) + '\n\n');
        },
        () => {
          cur.closed = true;
          const r = cur.res;
          if (r && !r.writableEnded) { r.write('event: bye\ndata: 1\n\n'); r.end(); }
        },
        // structured feed for the graphical client (public/play.html)
        o => {
          if (o.t === 'screen' || o.t === 'ask') cur.ui = o;
          const r = cur.res;
          if (r && !r.writableEnded) r.write('event: ui\ndata: ' + JSON.stringify(o) + '\n\n');
        },
        { ip: String(ip).replace(/^::ffff:/, '') }
      );
      web.set(sid, cur);
    } else {
      // repaint what we left: raw terminal bytes for the 78-column client, the
      // structured screen for the graphical one (each ignores the other)
      if (cur.buf) res.write('data: ' + JSON.stringify(CLS + cur.buf) + '\n\n');
      if (cur.ui) res.write('event: ui\ndata: ' + JSON.stringify(cur.ui) + '\n\n');
    }
    const ping = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 15000);
    req.on('close', () => {
      clearInterval(ping);
      if (cur.res !== res) return;
      cur.res = null;
      if (cur.closed) { give(cur.ip); web.delete(sid); return; }
      cur.timer = setTimeout(() => { give(cur.ip); try { cur.s.close(); } catch (e) {} web.delete(sid); }, GRACE);
    });
    return;
  }

  if (req.method === 'POST' && u.pathname === '/in') {
    const rec = web.get(sidOf());
    if (!rec || rec.closed) { head(res, 410); res.end(); return; }
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1024) req.destroy(); });
    req.on('end', () => { rec.s.input(body); head(res, 204); res.end(); });
    return;
  }

  head(res, 404);
  res.end();
}).listen(HPORT, HOST, () => console.log(`web    : http://localhost:${HPORT}`));

// ---- housekeeping ---------------------------------------------------------------
process.on('uncaughtException', e => console.error('error:', e));
process.on('SIGINT', () => { flush(); process.exit(0); });
process.on('SIGTERM', () => { flush(); process.exit(0); });
