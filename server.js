'use strict';
// LORD Revival server: the game, served to two browser clients.
//   /play     -> graphical client (public/play.html, Server-Sent Events + POST)
//   /classic  -> 78-column terminal client (public/index.html)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { flush } = require('./db');
const { Session } = require('./game');

const HOST = process.env.HOST || '0.0.0.0';
const HPORT = +process.env.HTTP_PORT || 8080;

// At most 8 simultaneous connections per IP.
const MAXIP = 8, ips = new Map();
const take = ip => { const n = ips.get(ip) || 0; if (n >= MAXIP) return false; ips.set(ip, n + 1); return true; };
const give = ip => { const n = (ips.get(ip) || 1) - 1; if (n) ips.set(ip, n); else ips.delete(ip); };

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
    const force = u.searchParams.get('force') === '1';
    if (live && !force) { head(res, 409); res.end(); return; } // genuinely open elsewhere
    if (live) {
      // the player asked to take the hero back (typically a proxy still holding a
      // dead socket after a reload): retire the old stream and carry on here
      try {
        rec.res.write('data: ' + JSON.stringify('\nThis hero carried on in another tab.\n') + '\n\n');
        rec.res.end();
      } catch (e) {}
      rec.res = null;
    }
    if (rec) {
      // resuming inside the grace window
      clearTimeout(rec.timer); rec.timer = null;
      if (rec.ip !== ip) { give(rec.ip); if (!take(ip)) { head(res, 429, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Too many connections.\n'); return; } rec.ip = ip; }
    } else if (!take(ip)) { head(res, 429, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Too many connections.\n'); return; }

    // a record with nothing to repaint is a husk (its session died while a proxy held
    // the socket): start over instead of attaching a page to an empty stream
    const husk = rec && !rec.buf && !rec.ui && !rec.chat && (!rec.s || rec.s.closed);
    const newRec = !rec || husk;
    if (husk && rec.s) { try { rec.s.close(); } catch (e) {} }
    if (husk) { rec.closed = false; rec.buf = ''; rec.ui = null; rec.chat = null; }
    const CLS = '\x1b[2J\x1b[H';
    const cur = rec || { s: null, ip, res: null, timer: null, closed: false, buf: '', ui: null };

    // headers first, then attach the stream, and only then start the session:
    // Session writes its opening screen synchronously.
    res.writeHead(200, { ...SEC, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1500\n\n');
    res.write(': hi\n\n');
    cur.res = res;
    // a token so a page that is leaving can release exactly its own stream
    cur.tok = Math.random().toString(36).slice(2) + Date.now().toString(36);
    res.write('event: tok\ndata: ' + JSON.stringify(cur.tok) + '\n\n');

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
          // the chat room is not a repaintable screen: remember it so a reloaded page
          // rejoins the conversation instead of falling back to a bare prompt
          if (o.t === 'chat') cur.chat = o;
          else if (o.t === 'screen') cur.chat = null;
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
      const chatEv = (cur.s && cur.s.chatReplay) ? cur.s.chatReplay() : cur.chat;
      if (chatEv) res.write('event: ui\ndata: ' + JSON.stringify(chatEv) + '\n\n');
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

  // A page that is being closed releases its own stream, so the next visit is not
  // refused as "another tab" by a socket a proxy is still holding open.  sendBeacon
  // cannot set headers, so the session id rides in the query; the token proves the
  // call belongs to the stream that is being given up.
  if (req.method === 'POST' && u.pathname === '/bye') {
    const q = String(u.searchParams.get('sid') || '');
    const sid = /^[a-z0-9]{8,64}$/.test(q) ? q : '';
    const rec = sid && web.get(sid);
    let body = '';
    req.on('data', c => { body += c; if (body.length > 256) req.destroy(); });
    req.on('end', () => {
      head(res, 204); res.end();
      if (!rec || !rec.res) return;
      if (body.trim() && rec.tok && body.trim() !== rec.tok) return; // a late goodbye
      try { rec.res.write('event: bye\ndata: 1\n\n'); rec.res.end(); } catch (e) {}
      rec.res = null;
      if (rec.closed) { give(rec.ip); web.delete(sid); }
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
