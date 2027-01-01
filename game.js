'use strict';
// LORD Revival - multiplayer game engine.
// A Session is one connected client (a browser stream). It only needs
// send(text) and end(); all game logic lives here and talks ANSI.
const crypto = require('crypto');
const { W, save } = require('./db');
const ART = require('./art');
const BEST = require('./bestiary');
const MOD = require('./mods'); // modules ported from the LotGD module list, see NOTICE-LotGD.md
const TONE_ALL = process.env.LORD_TONE === 'all'; // default: only the serious creatures

const A = { x: '\x1b[0m', r: '\x1b[91m', g: '\x1b[92m', y: '\x1b[93m', c: '\x1b[96m', d: '\x1b[90m', cls: '\x1b[2J\x1b[H' };
const col = (c, t) => A[c] + t + A.x;

// ---- game data (balance comes later) ---------------------------------------
const WEAP = [['Bare Fists', 0, 0], ['Rusty Dagger', 6, 200], ['Short Sword', 14, 900], ['Broadsword', 30, 3500], ['Battle Axe', 60, 14000], ['Runed Blade', 120, 60000], ['Dragonfang', 250, 250000]];
const ARM = [['Tattered Rags', 0, 0], ['Leather Jerkin', 4, 200], ['Chain Shirt', 10, 900], ['Scale Mail', 22, 3500], ['Plate Armor', 45, 14000], ['Mithril Coat', 90, 60000], ['Dragonscale', 160, 250000]];
const NEED = [230, 690, 1840, 4600, 11500, 27600, 69000, 172500, 391000, 920000, 2070000];
// Balance (tuned with bot simulations, see sim/): flatter monster growth, healer price, dragon strength
const DRAGON = { hp: 2979, atk: 185 };
const healPrice = l => Math.max(1, l);
const MASTERS = ['Old Brannoch', 'Sister Vesper', 'Kelgar the Lame', 'Mirelle Ashfoot', 'Tobias Ironbark', 'Grey Ondrak', 'Lady Sevanna', 'Hakon Stormhand', 'Yuri the Silent', 'Archmage Pell', 'Warden Thessaly'];
const MON = ['Forest Rat', 'Giant Spider', 'Goblin Scout', 'Wolf Alpha', 'Orc Raider', 'Bog Troll', 'Wraith', 'Ogre Chieftain', 'Stone Giant', 'Wyvern', 'Shadow Knight', 'Dread Drake'];
const VIOLET = ['Violet laughs and flicks a dishrag at you. "Buy a drink first, hero."', 'Violet leans on the bar. "Slay a dragon and we will talk."', 'Violet blushes, then polishes a mug that is already clean.', '"You smell like forest," says Violet. She does not seem to mind.'];

// ---- helpers ----------------------------------------------------------------
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const rf = () => 0.7 + Math.random() * 0.6;
const fmt = n => Math.round(n).toLocaleString('en-US');
const today = () => new Date().toLocaleDateString('sv');
// Forest fights come back on a timer; screens carry the remaining ms so both
// clients can run a live countdown instead of making the player guess.
const msToMidnight = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 5, 0) - n; };
// TURNAROUND: how the forest turn pool comes back. One knob, so the old
// once-a-day rhythm is a one-line revert (set FF_RESET_MS = 0 and drop ffTick).
const FF_MAX = 20, FF_RESET_MS = 5 * 60e3;
const ffLeft = P => Math.max(0, FF_RESET_MS - (Date.now() - (P.ffAt || 0)));
const left = ms => {
  const m = Math.max(0, Math.ceil(ms / 60000)), t = Math.max(0, Math.ceil(ms / 1000));
  if (ms < 600000) return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;  // a five-minute wait needs seconds
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
};
const mhp = p => 15 * p.l + 5 * p.l * p.l + 10 * p.dk + (p.hpb || 0);
const att = p => Math.round(4 + 3 * p.l + 0.15 * p.l * p.l + WEAP[p.w][1] + 4 * p.dk + (p.ab || 0));
const def = p => ARM[p.a][1];
const bar = (v, m, c, w = 20) => { const f = Math.max(0, Math.min(w, Math.round(w * v / m))); return A[c] + '#'.repeat(f) + A.d + '.'.repeat(w - f) + A.x; };
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32);
const checkPw = (p, pw) => crypto.timingSafeEqual(hashPw(pw, p.salt), Buffer.from(p.hash, 'hex'));

const nm = s => (s.length > 18 ? s.slice(0, 17) + '.' : s).padEnd(18);
const plain = s => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');   // for the graphical client's structured feed

// ---- login throttling -------------------------------------------------------
// The door is open to the internet: without this, a wrong-password oracle is a free
// brute-force rig (three tries per connection, reconnect, repeat). Counters live in
// memory only — a restart clears them, which is fine; they exist to slow an attacker
// down, not to survive one.
const FAIL = new Map(), IPFAIL = new Map();   // handle / address -> { n, t, until }
const FMAX = 8, FWIN = 15 * 60e3, FLOCK = 10 * 60e3;    // per hero
const IMAX = 30, IWIN = 15 * 60e3, ILOCK = 15 * 60e3;   // per address, all heroes
const lockLeft = (map, k) => {
  const r = k && map.get(k);
  if (!r) return 0;
  const left = r.until - Date.now();
  if (left > 0) return Math.ceil(left / 60e3);
  if (Date.now() - r.t > FWIN) map.delete(k);
  return 0;
};
const bump = (map, k, max, win, lock) => {
  if (!k) return;
  const r = map.get(k) || { n: 0, t: Date.now(), until: 0 };
  if (Date.now() - r.t > win) { r.n = 0; r.t = Date.now(); }
  if (++r.n >= max) { r.until = Date.now() + lock; r.n = 0; r.t = Date.now(); }
  map.set(k, r);
  if (map.size > 5000) for (const [key, v] of map) if (v.until < Date.now() && Date.now() - v.t > win) map.delete(key);
};

function mon(L, m = 1) {
  return {
    n: MON[L - 1],
    art: ART.mon(L),
    hp: Math.round(10 * Math.pow(1.45, L - 1) * (0.9 + Math.random() * 0.2) * m),
    atk: 3.5 * Math.pow(1.32, L - 1) * m,
    g: Math.round(12 * Math.pow(1.75, L - 1) * (0.5 + Math.random())),
    x: Math.round(8 * Math.pow(2.2, L - 1) * (0.8 + Math.random() * 0.4)),
  };
}

function addNews(s) {
  W.news.unshift({ t: Date.now(), s });
  W.news.length = Math.min(W.news.length, 40);
  save();
}

function applyDeath(P, killer) {
  const lost = P.gold;
  P.gold = 0;
  P.x = Math.floor(P.x * 0.9);
  P.hp = Math.max(1, Math.ceil(mhp(P) * 0.25));
  addNews(`${P.h} was slain by ${killer}.`);
  return lost;
}

const WHO = { healer: 'the Healer', smith: 'the Weaponsmith', armorer: 'the Armorer', banker: 'the Banker', violet: 'Violet', master: 'your old master', rival: 'a wandering hero' };

// Put a sprite to the left of a block of text lines.
function side(art, lines) {
  const w = art.w || 16, n = Math.max(art.length, lines.length), out = [];
  for (let i = 0; i < n; i++) out.push((art[i] || ' '.repeat(w)) + '  ' + (lines[i] || ''));
  return out;
}

// Menu entries, in two columns when there are many.
function optRows(opts) {
  const cell = o => `  ${col('y', '[' + o[0] + ']')} ${o[1]}`;
  if (opts.length <= 6) return opts.map(cell);
  const h = Math.ceil(opts.length / 2), rows = [];
  for (let i = 0; i < h; i++) {
    const l = opts[i], r = opts[i + h];
    rows.push(cell(l) + (r ? ' '.repeat(Math.max(2, 36 - (6 + l[1].length))) + cell(r) : ''));
  }
  return rows;
}

const DRINKS = [
  { k: 'A', n: 'Ale', c: 10, dr: 33,
    msg: ['Cedrik pours a foamy ale from a tapped barrel behind him', 'and slides it down the bar. You catch it with warrior-like', 'reflexes and take a big chug of the hearty draught.'],
    buff: { n: 'Buzz', r: 10, atk: 1.25, def: 1, dmg: 1, on: "You've got a nice buzz going.", off: 'Your buzz fades.' },
    fx: (heal, fights) => { if (R(1, 2) === 1) heal(10); if (R(1, 3) === 1) fights(1); } },
  { k: 'M', n: 'Habanero Martini', c: 15, dr: 50,
    msg: ['Cedrik pulls out a bottle labeled with 3 X\'s and a chile', 'pepper and pours a miniscule shot into your glass. You', 'toss it back and grimace as smoke floods out of your ears.'],
    buff: { n: 'Hot Hands', r: 12, atk: 1.1, def: 0.9, dmg: 1.5, on: 'Your hands feel about to burn off.', off: 'Finally, your hands are no longer burning.' },
    fx: (heal, fights) => { heal(R(-5, 15)); fights(R(-1, 1)); } },
  { k: 'U', n: 'Mule Daniels', c: 25, dr: 50,
    msg: ['Cedrik drags a large pony-keg out from behind the bar', 'and pours a slug into a cast iron cup. The thick liquid', 'rattles as you force it down.'],
    buff: { n: 'Mule Kick', r: 15, atk: 1.3, def: 0.85, dmg: 1, on: 'Your fists feel like cast iron.', off: 'The iron fades from your fists.' },
    fx: (heal, fights) => { if (R(1, 2) === 1) heal(-R(1, 10)); if (R(1, 3) === 1) fights(R(1, 3)); } },
];

const wrap = (t, n) => { const out = []; let cur = ''; for (const w of String(t).split(' ')) { if ((cur + ' ' + w).trim().length > n) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out; };
// Mounts (an original design for this game): a fed mount adds damage, the better ones also add a forest fight a day.
const MOUNTS = [
  { n: 'Marsh Pony', short: 'Pony', c: 600, atk: 1.05, ff: 0, feed: 8, say: 'Sure-footed and stubborn, it plods through any bog without complaint.' },
  { n: 'Hill Courser', short: 'Courser', c: 9000, atk: 1.10, ff: 1, feed: 15, say: 'Lean and tireless, it eats the miles of the old roads.' },
  { n: 'Black Destrier', short: 'Destrier', c: 45000, atk: 1.15, ff: 1, feed: 25, say: 'A battle-bred giant that does not flinch at fire or steel.' },
];
// Mercenaries (an original design for this game): hired for one day, they fight at your side in the forest only.
// share = their damage as a fraction of your attack, hp = their hitpoints as a fraction of yours,
// tc = chance a monster goes for them instead of you, def = how much of your armor they enjoy, price = multiple of the gold of one fight.
const MERCS = [
  { n: 'Kess Ironfist', role: 'Fighter', blurb: 'hits hard, draws a third of the blows', price: 4, share: 0.25, hp: 0.5, tc: 0.35, def: 0.5, join: '"Your coin, my axe. Let\'s go crack something."', down: 'Kess slumps against a tree, swearing.' },
  { n: 'Lyra Swiftbow', role: 'Archer', blurb: 'best damage, rarely targeted, fragile', price: 6, share: 0.35, hp: 0.3, tc: 0.2, def: 0.3, join: '"Stay in front of me and I\'ll stay out of trouble."', down: 'Lyra drops her bow and crumples behind a rock.' },
  { n: 'Grum Stonefist', role: 'Bruiser', blurb: 'soaks half the blows, hits lightly', price: 8, share: 0.15, hp: 1.2, tc: 0.55, def: 1, join: '"Grum hit things. Grum get paid. Good deal."', down: 'Grum roars once more and topples like an oak.' },
  { n: 'Sister Odalys', role: 'Healer', blurb: 'mends the weakest of you every round', price: 6, share: 0.05, hp: 0.4, tc: 0.2, def: 0.3, heal: 0.06, join: '"I will keep you standing, friend. Keep me standing too."', down: 'Odalys whispers a prayer and sinks to her knees.' },
];
const mercPrice = (l, m) => Math.round(12 * Math.pow(1.75, l - 1) * m.price);
const mercHeal = l => Math.max(1, Math.round(l * 0.5));

const mountMul = p => (p.mt && p.mf === today() ? MOUNTS[p.mt - 1].atk : 1);

const online = new Map(); // lowercase handle -> Session
const chatLogs = { tavern: [], gardens: [], shades: [] };

// ---- session ----------------------------------------------------------------
class Session {
  constructor(send, end, ui, env) {
    this.send = send;
    this.end = end;
    this.ui = ui || null;      // optional structured screen feed for the graphical client
    this.ip = (env && env.ip) || '';   // for login throttling
    this.P = null;
    this.key = null;
    this.mode = 'key';
    this.opts = [];
    this.line = null;
    this.lineCb = null;
    this.cr = false;
    this.combat = null;
    this.chatOn = false;
    this.closed = false;
    this.touch();
    this.out(A.cls + col('r', '=== LEGEND OF THE RED DRAGON : REVIVAL ===') + '\n' + col('d', 'An unofficial fan remake. See Credits in town.') + '\n\n' +
      ART.dragon().map(l => '    ' + l).join('\n') + '\n\n' +
      'The Red Dragon still sleeps in the forest. Heroes come and go,\n' +
      'and the sleeping ones are not as safe as they think.\n\n');
    this.askHandle();
  }

  // -- io plumbing
  out(s) {
    this.send(s.replace(/\r?\n/g, '\r\n'));
    if (this.ui && !this.uiQuiet) {
      const t = plain(s);
      if (t.trim()) this.ui({ t: 'text', s: t });
    }
  }

  touch() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.quit('\n\nIdle for too long. Farewell!\n'), 15 * 60 * 1000);
  }

  input(str) {
    this.touch();
    // A menu answer can arrive together with the Enter that followed it ("C\r").
    // The key handler may open a line prompt, and that leftover CR would then be
    // read as an empty line by the *new* prompt — in a chat room that means the
    // player is bounced straight back out.  Swallow it.
    let justOpened = false;
    for (const ch of str) {
      if (this.cr && (ch === '\n' || ch === '\0')) { this.cr = false; continue; }
      this.cr = ch === '\r';
      if (this.mode === 'line') { justOpened = false; this.lineKey(ch); continue; }
      if (justOpened && (ch === '\r' || ch === '\n')) { justOpened = false; continue; }
      justOpened = false;
      this.onKey(ch);
      if (this.mode === 'line') justOpened = true;
    }
  }

  onKey(ch) {
    if (ch === '\x03') return this.quit('\nFarewell.\n');
    const o = this.opts.find(o => o[0].toLowerCase() === ch.toLowerCase());
    if (o) o[2]();
  }

  ask(prompt, { secret = false, max = 60, fresh = false } = {}, cb) {
    if (this.ui) this.ui({ t: 'ask', prompt: plain(prompt).trim(), secret, max });
    this.uiQuiet = true; this.out(prompt); this.uiQuiet = false;
    this.mode = 'line';
    // `fresh` marks a prompt that a menu key just opened: an Enter arriving on its
    // heels belongs to the menu, so the empty line it would produce is ignored.
    this.line = { text: '', secret, max, prompt, at: fresh ? Date.now() : 0 };
    this.lineCb = cb;
  }

  lineKey(ch) {
    const L = this.line;
    if (ch === '\r' || ch === '\n') {
      // An Enter that arrives in its own request right after the prompt opened is
      // the menu answer's Enter, not an answer to this prompt.  Without this a
      // "C" then Enter would open the tavern and leave it again in one breath.
      if (!L.text && Date.now() - (L.at || 0) < 400) return;
      const t = L.text, cb = this.lineCb;
      this.mode = 'key';
      this.out('\n');
      return cb(t);
    }
    if (ch === '\x7f' || ch === '\b') {
      if (L.text.length) { L.text = L.text.slice(0, -1); this.send('\b \b'); }
      return;
    }
    if (ch === '\x03') return this.quit('\nFarewell.\n');
    if (ch >= ' ' && ch !== '\x7f' && L.text.length < L.max) {
      L.text += ch;
      this.send(L.secret ? '*' : ch);
    }
  }

  // Print a line while the player may be typing (chat).
  interrupt(text) {
    if (this.mode === 'line') {
      const L = this.line;
      this.send('\r\x1b[K' + text + '\r\n' + L.prompt + (L.secret ? '*'.repeat(L.text.length) : L.text));
    } else {
      this.out(text + '\n');
    }
  }

  // A chat line for someone who may be typing.  The terminal gets it spliced into
  // the prompt; the graphical client gets an event so the message lands in the log
  // it is painting instead of in a toast that fades after seven seconds.
  chatLine(line) {
    if (this.ui) this.ui({ t: 'chatline', room: this.chatOn, line: plain(String(line)) });
    else this.interrupt(line);
  }

  chatShow(room, title, head) {
    this.chatView = { room, title, head };          // head only, the log is read fresh
    const log = (chatLogs[room] || []).slice(-10);
    if (this.ui) this.ui({ t: 'chat', room, title, lines: [...head, ...log].map(l => plain(String(l))) });
  }

  // what a page that reconnects should paint for the room it was sitting in: the
  // header again plus whatever has been said since it joined
  chatReplay() {
    if (!this.chatOn || !this.chatView) return null;
    const log = chatLogs[this.chatOn] || [];
    return {
      t: 'chat', room: this.chatOn, title: this.chatView.title,
      lines: [...this.chatView.head, ...log.slice(-10)].map(l => plain(String(l))),
    };
  }

  announce(text, room) {
    for (const s of online.values()) if (s.chatOn && s !== this && (!room || s.chatOn === room)) s.chatLine(col('d', '* ' + text));
  }

  quit(msg) { if (msg) this.out(msg); this.end(); }
  kick(msg) { this.out('\n' + msg + '\n'); this.end(); }

  // Forest turns come back on the FF_RESET_MS clock, so the pool is topped up on
  // whichever screen reads or spends it instead of only at the day boundary.
  ffTick() {
    const P = this.P, now = Date.now();
    if (!P) return 0;
    if (P.ff >= FF_MAX) { P.ffAt = now; return 0; }   // full pool: the clock rides along, so the wait starts when you spend
    if (now - (P.ffAt || 0) < FF_RESET_MS) return 0;
    const back = FF_MAX - Math.max(0, P.ff);
    P.ff = FF_MAX; P.ffAt = now;
    save();
    return back;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.idle);
    const P = this.P;
    if (!P) return;
    if (this.combat) { applyDeath(P, this.combat.n); this.combat = null; } // no escaping a lost fight by disconnecting
    P.seen = Date.now();
    if (online.get(this.key) === this) {
      online.delete(this.key);
      this.chatOn = false;
      this.announce(`${P.h} has left the realm.`);
    }
    save();
  }

  screen(title, lines, opts = [], art = null, artKey = null) {
    if (this.ui) {
      const P0 = this.P, C = this.combat;
      this.ui({
        t: 'screen', title, lines: lines.map(l => plain(String(l))),
        opts: opts.map(o => [o[0], o[1]]),
        art: artKey || (art && art.key) || null,
        stats: P0 ? { l: P0.l, h: P0.h, hp: P0.hp, mhp: mhp(P0), x: P0.x, gold: P0.gold, bank: P0.bank, ff: P0.ff, pf: P0.pf, w: P0.w, a: P0.a, dk: P0.dk || 0, rst: P0.ff >= FF_MAX ? 0 : ffLeft(P0), merc: P0.merc ? { n: MERCS[P0.merc.i].n, hp: P0.merc.hp, max: P0.merc.max } : null } : null,
        online: online.size,
        sky: (this.skyTag ? this.skyTag() : null),
        bars: C ? [
          { k: 'foe', n: C.n, v: Math.max(0, C.hp), m: C.max, c: 'r' },
          { k: 'me', n: P0.h, v: P0.hp, m: mhp(P0), c: 'g' },
          ...(P0.merc ? [{ k: 'merc', n: MERCS[P0.merc.i].n, v: P0.merc.hp, m: P0.merc.max, c: 'c' }] : []),
        ] : null,
      });
    }
    if (art) lines = side(art, lines);
    this.opts = opts;
    const P = this.P;
    let s = A.cls + col('r', '=== LORD : REVIVAL ===') + col('d', `   ${online.size} online`) + '\n';
    if (P) s += col('d', `Lv ${P.l}  HP ${P.hp}/${mhp(P)}  Gold ${fmt(P.gold)}  Bank ${fmt(P.bank)}  Forest ${P.ff}  PvP ${P.pf}`) + '\n' + (P.merc ? col('d', `Companion: ${MERCS[P.merc.i].n} ${P.merc.hp}/${P.merc.max} HP`) + '\n' : '');
    s += '\n' + col('y', title) + '\n' + col('d', '-'.repeat(Math.max(title.length, 8))) + '\n';
    s += lines.join('\n') + '\n\n';
    s += optRows(opts).join('\n') + '\n\n> ';
    this.out(s);
  }

  // -- login / registration
  askHandle() {
    this.ask('Handle: ', { max: 16 }, h => {
      h = h.trim();
      if (!/^[A-Za-z0-9_]{2,16}$/.test(h)) { this.out('2-16 letters, digits or underscores.\n'); return this.askHandle(); }
      const p = W.players[h.toLowerCase()];
      if (p) this.askPw(p, 0); else this.register(h);
    });
  }

  askPw(p, n) {
    const ip = this.ip, hk = p.h.toLowerCase();
    const wait = lockLeft(FAIL, hk) || lockLeft(IPFAIL, ip);
    if (wait) return this.quit(`Too many wrong passwords. Try again in ${wait} minute${wait > 1 ? 's' : ''}.\n`);
    this.ask('Password: ', { secret: true }, pw => {
      if (checkPw(p, pw)) { FAIL.delete(hk); return this.enter(p); }
      bump(FAIL, hk, FMAX, FWIN, FLOCK);
      bump(IPFAIL, ip, IMAX, IWIN, ILOCK);
      if (n >= 2) return this.quit('Too many tries.\n');
      this.out('Wrong password.\n');
      this.askPw(p, n + 1);
    });
  }

  register(h) {
    this.out(col('g', 'New hero! Choose a password.') + '\n');
    this.ask('Password: ', { secret: true }, pw => {
      if (pw.length < 8) { this.out('At least 8 characters.\n'); return this.register(h); }
      if (pw.toLowerCase() === h.toLowerCase()) { this.out('Not your own handle.\n'); return this.register(h); }
      this.ask('Repeat:   ', { secret: true }, pw2 => {
        if (pw2 !== pw) { this.out('Passwords differ.\n'); return this.register(h); }
        const key = h.toLowerCase();
        if (W.players[key]) { this.out('That handle was just taken.\n'); return this.askHandle(); }
        const salt = crypto.randomBytes(8).toString('hex');
        const p = { h, salt, hash: hashPw(pw, salt).toString('hex'), l: 1, x: 0, hp: 20, gold: 100, bank: 0, w: 0, a: 0, dk: 0, ff: 0, pf: 0, day: '', al: [], pv: {}, rob: '', created: Date.now(), seen: Date.now() };
        W.players[key] = p;
        addNews(`${h} arrives in town.`);
        this.enter(p);
      });
    });
  }

  enter(p) {
    const key = p.h.toLowerCase();
    const old = online.get(key);
    if (old && old !== this) old.kick('You logged in from somewhere else.');
    this.P = p;
    this.key = key;
    online.set(key, this);
    p.seen = Date.now();
    save();
    this.announce(`${p.h} enters the realm.`);
    this.town();
  }

  newDay() {
    const P = this.P;
    P.day = today(); P.ff = 20; P.ffAt = Date.now(); P.pf = 3; P.hp = mhp(P); P.dr = 0; P.sg = 0; P.st = 0; P.fd = 0; P.fate = null; P.bf = null; P.merc = null;
    if (P.bank > 0) {
      const i = Math.floor(P.bank * 0.03);
      if (i) { P.bank += i; P.al.push(`The bank pays you ${col('y', fmt(i))} gold in interest.`); }
    }
    save();
  }

  // -- screens
  town() {
    const P = this.P;
    this.dayRoll();
    if (P.day !== today()) this.newDay();
    const ffBack = this.ffTick();
    if (ffBack) P.al.push(col('y', `The forest calls again — ${ffBack} fight${ffBack > 1 ? 's' : ''} restored.`));
    const al = P.al.splice(0);
    save();
    const sky = MOD.sky(today()), eff = MOD.skyEffect(sky);
    const rd = P.l < 12 && P.x >= NEED[P.l - 1];
    const who = ART.folk[R(0, ART.folk.length - 1)];
    this.screen('Town Square', [
      ...al, ...(al.length ? [''] : []),
      ...side(ART.npc(who), [
      `${col('y', P.h)}, level ${P.l}${P.dk ? `, dragon slain ${P.dk}x` : ''}`,
      `Exp ${fmt(P.x)}${P.l < 12 ? ' / ' + fmt(NEED[P.l - 1]) : ''}   Attack ${att(P)}   Defense ${def(P)}`,
      `${WEAP[P.w][0]}, ${ARM[P.a][0]}`, '',
      P.l >= 12 ? col('r', 'The Red Dragon waits in the forest.') : rd ? col('y', 'Your master is waiting in the Training Hall.') : col('d', 'Woodsmoke, wet cobblestones, a distant roar.'),
      col('d', `You pass ${WHO[who]}.`),
      '',
      col('c', `${MOD.MOONS[0].n} is ${sky.v.n}; ${MOD.MOONS[1].n} is ${sky.l.n}.`),
      col('d', sky.w.line),
      ...(eff.length ? wrap(eff[0], 52).map(l => col('d', l)) : []),
      ]),
    ], [
      ['F', 'Dark Forest', () => this.forest()], ['H', "Healer's Hut", () => this.healer()], ['M', 'Training Hall', () => this.hall()],
      ['W', 'Weapon Shop', () => this.shop(0)], ['A', 'Armor Smith', () => this.shop(1)], ['B', 'Bank', () => this.bank()],
      ['I', 'Inn (sleeping heroes)', () => this.inn()], ['C', 'Tavern chat', () => this.chat()], ['G', 'The Gardens', () => this.gardens()], ['Z', 'Gypsy Seer', () => this.gypsy()], ['J', 'The Job Board', () => this.tasksScr()], ['P', 'Apothecary', () => this.apothecary()], ['S', 'The Stables', () => this.stables()], ['K', 'Credits', () => this.credits()], ['R', 'Mercenary Camp', () => this.camp()], ['N', 'Daily news', () => this.newsScr()],
      ['L', 'Hall of legends', () => this.fame()], ['O', 'Who is online', () => this.who()], ['Q', 'Leave the realm', () => this.quit('\nFarewell, ' + P.h + '.\n')],
    ], null, 'npc:' + who);
  }

  forest() {
    const P = this.P, o = [], eff = MOD.skyEffect(MOD.sky(today()));
    this.ffTick();
    if (P.ff > 0) o.push(['L', 'Look for something to kill', () => this.hunt()]);
    if (P.l >= 12) o.push(['D', 'Seek the Red Dragon', () => this.fight({ n: 'The Red Dragon', hp: DRAGON.hp, atk: DRAGON.atk, g: 0, x: 0, art: ART.dragon() }, 'dragon', () => this.dragonWin(), M => this.die(M))]);
    o.push(['V', 'The Dark Horse Tavern', () => this.tavern()]);
    o.push(['T', 'Back to town', () => this.town()]);
    const back = P.ff >= FF_MAX ? 'full' : `refills in ${left(ffLeft(P))}`;
    this.screen('The Dark Forest', ['The trees close in around you.', `Forest fights left: ${col('g', P.ff)} — ${back}`, P.ff < 1 ? col('d', `You are too tired to hunt. Your strength returns in ${left(ffLeft(P))}.`) : '', ...eff.flatMap(l => wrap(l, 54)).map(l => col('d', l))], o, ART.evt('forest'));
  }

  hunt() {
    const P = this.P;
    this.ffTick();
    if (P.ff < 1) return this.forest();
    if (P.ff >= FF_MAX) P.ffAt = Date.now();   // the wait starts on the first turn spent, not the first screen seen
    P.ff--;
    MOD.tasks(P, today()).f++;
    if (Math.random() < 0.12 + MOD.sky(today()).ev) return this.event();
    const fate = P.fate; P.fate = null; // a fortune from the gypsy decides this fight
    const L = fate ? fate.L : Math.max(1, Math.min(12, P.l + R(-1, 1)));
    const pool = TONE_ALL ? BEST[L] : BEST[L].filter(x => !x.c);
    const c = fate ? { n: fate.n, w: fate.w, l: fate.l } : (pool.length ? pool : BEST[L])[R(0, (pool.length || BEST[L].length) - 1)];
    this.fight({ ...mon(L), n: c.n, weapon: c.w, loseText: c.l, art: ART.forName(c.n, L), fate: !!fate }, 'forest', M => this.fwin(M), M => this.die(M));
  }

  event() {
    const P = this.P, m = mon(P.l), e = R(1, 16);
    if (e === 5) return this.fairyEvent();
    if (e === 6) return this.tavernEvent();
    if (e === 7) return this.wellEvent();
    if (e === 8) return this.peddlerEvent();
    if (e === 9) return this.gamblerEvent();
    if (e === 10) return this.knightEvent();
    if (e === 11) return this.shrineEvent();
    if (e === 12) return this.audreyEvent();
    if (e === 13) return this.foilwenchEvent();
    if (e === 14) return this.streamEvent();
    if (e === 15) return this.gnomeEvent();
    if (e === 16) return this.waterfallEvent();
    let k, t;
    if (e === 1) { k = 'purse'; P.gold += m.g * 2; t = ["You find a dead adventurer's purse", `with ${col('y', fmt(m.g * 2))} gold inside.`]; }
    else if (e === 2) { k = 'fairy'; P.hp = mhp(P); t = ['A fairy dances out of the mist', 'and mends every wound.']; }
    else if (e === 3) { k = 'hermit'; P.x += m.x; t = ['A hermit shares an old fighting', `trick. ${col('c', '+' + fmt(m.x))} experience.`]; }
    else { k = 'snare'; const d = Math.ceil(P.hp * 0.15); P.hp = Math.max(1, P.hp - d); t = ['You step into a hidden snare', `and lose ${col('r', d)} HP.`]; }
    save();
    this.screen('A Strange Encounter', t, [['F', 'Back to the forest', () => this.forest()]], ART.evt(k));
  }

  // Forest Fairy, adapted from Legend of the Green Dragon (c) Eric Stevens, CC BY-NC-SA 2.0 (see NOTICE-LotGD.md).
  fairyEvent() {
    const P = this.P, price = Math.max(10, P.l * 25), back = [['F', 'Back to the forest', () => this.forest()]], art = ART.evt('fairy');
    this.screen('The Forest Fairy', ['You encounter a fairy in the forest.', `"${col('y', 'Give me gold!')}" she demands.`, `(${fmt(price)} gold)`, 'What do you do?'], [
      ['G', `Give her ${fmt(price)} gold`, () => this.fairyGive(price)],
      ['D', "Don't give her anything", () => this.screen('The Forest Fairy', ['Not wanting to part with your precious gold,', 'you swat the tiny creature to the ground', 'and walk away.'], back, art)],
    ], art);
  }

  fairyGive(price) {
    const P = this.P, back = [['F', 'Back to the forest', () => this.forest()]], art = ART.evt('fairy');
    if (P.gold < price) {
      P.ff = Math.max(0, P.ff - 1); save();
      return this.screen('The Forest Fairy', ['You promise the fairy gold, but when you open', 'your purse, you discover you cannot pay.', 'She sprinkles angry red fairy dust on you.', 'Your vision blacks out, and you lose so much', 'time finding your way back that you lose', 'a forest fight.'], back, art);
    }
    P.gold -= price;
    const m = mon(P.l), r = R(1, 7);
    let t;
    if (r === 1) { P.ff++; t = 'You receive an extra forest fight!'; }
    else if (r <= 3) { P.gold += price * 3; t = `You notice a heavy purse nearby: ${fmt(price * 3)} gold!`; }
    else if (r <= 5) { P.hpb = (P.hpb || 0) + 1; P.hp += 1; t = 'Your maximum hitpoints are permanently increased by 1!'; }
    else { P.x += m.x; t = `Fairy dust fills your head with lore: +${fmt(m.x)} experience.`; }
    save();
    this.screen('The Forest Fairy', ['You give the fairy some gold. She looks at it,', 'squeals with delight, sprinkles golden fairy', 'dust over you and flits away.', 'You discover that...', '', col('y', t)], back, art);
  }

  // Dark Horse Tavern, adapted from Legend of the Green Dragon (c) Eric Stevens, CC BY-NC-SA 2.0.
  // The bartender sells information about the other heroes of the realm.
  tavernEvent() {
    this.screen('A Strange Grove', [
      'A cluster of trees nearby looks familiar...', "You're sure you've seen this place before.",
      'As you approach the grove, a strange mist creeps in', "around you; your mind begins to buzz, and you're no", 'longer sure exactly how you got here.', '',
      'The mist clears. Before you is a log building with', 'smoke trailing from its chimney. A sign over the door', 'says "The Dark Horse Tavern."',
    ], [['E', 'Enter the tavern', () => this.tavern()], ['L', 'Leave this place', () => this.screen('The Dark Horse Tavern', ['You decide that the tavern holds no appeal for', 'you today.'], [['F', 'Back to the forest', () => this.forest()]])]]);
  }

  tavern() {
    this.screen('The Dark Horse Tavern', [
      'You stand near the entrance and survey the scene.', 'Whereas most taverns are noisy and raucous, this one', 'is quiet and nearly empty. In the corner, an old man', 'plays with some dice. Behind the bar, a stick of an old', 'man hobbles around, polishing glasses, as though there', 'were anyone here to use them.',
    ], [
      ['B', 'Talk to the bartender', () => this.bartender()],
      ['O', 'Talk to the old man', () => this.oldMan()],
      ['W', 'Arm wrestling', () => this.armWrestle()],
      ['X', 'Exit the tavern', () => this.screen('The Dark Horse Tavern', ['You duck out of the tavern and wander into the thick', 'foliage. That strange mist revisits you, making your', 'mind buzz. The mist clears, and you find yourself again', 'where you were before. How exactly you got to the', 'tavern is not exactly clear.'], [['F', 'Back to the forest', () => this.forest()]])],
    ], ART.evt('horse'));
  }

  bartender() {
    const P = this.P;
    this.screen('The Bartender', [
      'The grizzled old man behind the bar reminds you very', 'much of a strip of beef jerky.', '',
      `"${col('y', 'Shay, what can I do for you ' + P.h + '?')}"`, `"Don't shee the likesh of your short too offen 'round`, `theshe partsh."`,
    ], [['E', 'Learn about my enemies (100 gold)', () => this.enemies()], ['T', 'Back to the main room', () => this.tavern()]], ART.evt('bartender'));
  }

  enemies() {
    const P = this.P, back = ['T', 'Back to the bartender', () => this.bartender()];
    if (P.gold < 100) {
      return this.screen('The Bartender', ['"Well... letsh shee what I know about cheapshkates', 'like you," he says...', '',
        `${col('r', 'Name:')} Get some money`, `${col('r', 'Level:')} You're too broke`, `${col('r', 'Hitpoints:')} Probably more than you`, `${col('r', 'Gold:')} Definately richer than you`,
        `${col('r', 'Weapon:')} Something good enough to lay the smackdown on you`, `${col('r', 'Attack:')} Eleventy billion   ${col('r', 'Defense:')} Super Duper`], [back]);
    }
    const others = Object.values(W.players).filter(q => q !== P).sort((a, b) => Math.abs(a.l - P.l) - Math.abs(b.l - P.l)).slice(0, 6);
    if (!others.length) return this.screen('The Bartender', ['"Eh..? I don\'t know anyone."'], [back]);
    this.screen('The Bartender', ['"Sho, you want to learn about your enemiesh, do you?', 'Who do you want to know about? It only costs ' + col('y', '100') + ' gold', 'per person for information."'],
      [...others.map((q, i) => [String(i + 1), `${q.h} (Lv ${q.l})`, () => this.enemyInfo(q)]), back]);
  }

  enemyInfo(q) {
    const P = this.P;
    P.gold -= 100; save();
    const row = (k, v) => `${col('r', (k + ':').padEnd(11))} ${v}`;
    this.screen('The Bartender', [`"Well... letsh shee what I know about ${q.h},"`, 'he says...', '',
      row('Name', q.h), row('Level', q.l + (q.dk ? `  (dragon slain ${q.dk}x)` : '')), row('Hitpoints', mhp(q)), row('Gold', fmt(q.gold) + ' in the purse'),
      row('Weapon', WEAP[q.w][0]), row('Armor', ARM[q.a][0]), row('Attack', att(q)), row('Defense', def(q)),
      online.has(q.h.toLowerCase()) ? col('g', 'Awake right now.') : col('d', 'Sleeping at the inn.')],
      [['E', 'Ask about someone else', () => this.enemies()], ['T', 'Back to the bartender', () => this.bartender()]]);
  }

  // ---- more forest events (original text written for this project) ----------------------
  wellEvent() {
    const P = this.P, price = Math.max(10, P.l * 10), o = [['F', 'Back to the forest', () => this.forest()]];
    if (P.gold >= price) o.unshift(['T', `Throw in a coin (${fmt(price)} gold)`, () => this.wellThrow(price)]);
    this.screen('The Wishing Well', ['Between two oaks stands a moss-covered well.', 'A rusty plate reads: "One coin, one wish."', '', P.gold >= price ? col('d', 'The water is very still.') : col('d', 'Your purse is too light for wishing.')], o, ART.evt('well'));
  }

  wellThrow(price) {
    const P = this.P, m = mon(P.l), r = R(1, 10);
    P.gold -= price;
    let t;
    if (r <= 4) t = 'The coin vanishes with a quiet plop. Nothing happens.';
    else if (r <= 6) { P.x += m.x; t = `A whisper fills your head: +${fmt(m.x)} experience.`; }
    else if (r <= 8) { P.gold += price * 3; t = `The well coughs up ${fmt(price * 3)} gold!`; }
    else if (r === 9) { P.hp = mhp(P); t = 'A cool mist closes every wound.'; }
    else { P.ff++; t = 'You feel rested and ready: one extra forest fight!'; }
    save();
    this.screen('The Wishing Well', ['You throw the coin into the dark water...', '', col('y', t)], [['F', 'Back to the forest', () => this.forest()]], ART.evt('well'));
  }

  peddlerEvent() {
    const P = this.P, pot = P.l * 40, charm = P.l * 60, o = [];
    if (P.hp < mhp(P) && P.gold >= pot) o.push(['D', `Healing draught (${fmt(pot)} gold)`, () => this.peddlerBuy('potion', pot)]);
    if (P.gold >= charm) o.push(['C', `Lucky charm (${fmt(charm)} gold)`, () => this.peddlerBuy('charm', charm)]);
    const any = o.length > 0;
    o.push(['F', 'Wave him off', () => this.forest()]);
    this.screen('The Peddler', ['A peddler waves at you from behind a cart', 'piled with jars, bones and bundles of herbs.', '"Everything a hero needs, friend!"', '', any ? 'He eyes your purse.' : col('d', 'You cannot afford anything he sells.')], o, ART.evt('peddler'));
  }

  peddlerBuy(kind, cost) {
    const P = this.P;
    P.gold -= cost;
    let t;
    if (kind === 'potion') { P.hp = mhp(P); t = 'The draught tastes of mud and mint. You feel whole.'; }
    else { P.ff++; t = 'The charm hums in your pocket: one extra forest fight!'; }
    save();
    this.screen('The Peddler', ['"A pleasure doing business!"', '', col('y', t)], [['F', 'Back to the forest', () => this.forest()]], ART.evt('peddler'));
  }

  gamblerEvent(msg) {
    const P = this.P, o = [];
    const small = Math.max(10, Math.floor(P.gold * 0.1)), big = Math.max(25, Math.floor(P.gold * 0.25));
    if (P.gold >= small) o.push(['S', `Small bet (${fmt(small)} gold)`, () => this.gamble(small)]);
    if (P.gold >= big && big > small) o.push(['B', `Big bet (${fmt(big)} gold)`, () => this.gamble(big)]);
    const any = o.length > 0;
    o.push(['F', 'Walk away', () => this.forest()]);
    this.screen('The Dice Man', ['A stranger sits on a stump, rattling dice.', '"Two dice each, high roll wins. Ties go to me!"', '', ...(msg ? [...msg, ''] : []), any ? 'Care to wager?' : col('d', 'He laughs at your empty purse.')], o, ART.evt('gambler'));
  }

  gamble(bet) {
    const P = this.P, d = () => R(1, 6), a = d(), b = d(), c = d(), e = d();
    const me = a + b, him = c + e, line = `You rolled ${a}+${b}=${me}, he rolled ${c}+${e}=${him}.`;
    let t;
    if (me > him) { P.gold += bet; t = col('g', 'You win ' + fmt(bet) + ' gold!'); }
    else { P.gold -= bet; t = col('r', (me === him ? 'Ties go to him. ' : '') + 'You lose ' + fmt(bet) + ' gold.'); }
    save();
    this.gamblerEvent([line, t]);
  }

  knightEvent() {
    this.screen('A Fallen Knight', ['A knight lies against a tree, his armor split.', 'His breath rattles. His purse looks full.', '"Please... water... or just leave me."'], [
      ['H', 'Tend his wounds (costs some of your HP)', () => this.knightHelp()],
      ['R', 'Take his purse', () => this.knightRob()],
      ['L', 'Leave him', () => this.forest()],
    ], ART.evt('knight'));
  }

  knightHelp() {
    const P = this.P, m = mon(P.l), cost = Math.max(1, Math.ceil(P.hp * 0.15)), back = [['F', 'Back to the forest', () => this.forest()]];
    P.hp = Math.max(1, P.hp - cost);
    P.x += m.x * 3;
    let t = `He teaches you a trick of the blade: +${fmt(m.x * 3)} experience.`;
    let extra = '';
    if (Math.random() < 0.25) { P.gold += m.g * 2; extra = `He presses ${fmt(m.g * 2)} gold into your hand.`; }
    save();
    this.screen('A Fallen Knight', [`You bind his wounds and lose ${col('r', cost)} HP.`, '"Bless you, stranger," he whispers.', '', col('y', t), ...(extra ? [col('y', extra)] : [])], back, ART.evt('knight'));
  }

  knightRob() {
    const P = this.P, m = mon(P.l);
    P.gold += m.g * 3;
    addNews(`${P.h} was seen robbing a dying knight in the forest.`);
    save();
    this.screen('A Fallen Knight', ['You loosen the purse from his belt. His eyes', 'follow you, but he cannot speak.', '', col('y', `You take ${fmt(m.g * 3)} gold.`), col('d', 'Somebody is bound to talk about this.')], [['F', 'Back to the forest', () => this.forest()]], ART.evt('knight'));
  }

  shrineEvent() {
    this.screen('The Hidden Shrine', ['Behind a curtain of ivy you find a shrine.', 'A pale crystal glows on a cracked altar.', 'Candles burn here, though nobody tends them.'], [
      ['P', 'Kneel and pray', () => this.shrinePray()], ['L', 'Leave quietly', () => this.forest()],
    ], ART.evt('shrine'));
  }

  shrinePray() {
    const P = this.P, m = mon(P.l), r = R(1, 6);
    let t;
    if (r === 1) { P.ff = Math.max(0, P.ff - 1); t = col('r', 'The crystal flares cold. Dizzy, you lose a forest fight.'); }
    else if (r <= 3) t = col('d', 'The crystal stays dark. Nothing answers.');
    else if (r <= 5) { P.x += m.x * 2; t = col('c', `Warm light fills you: +${fmt(m.x * 2)} experience.`); }
    else { P.hp = mhp(P); P.hpb = (P.hpb || 0) + 1; t = col('g', 'Light heals every wound and makes you hardier: +1 max HP!'); }
    save();
    this.screen('The Hidden Shrine', ['You kneel before the altar and close your eyes...', '', t], [['F', 'Back to the forest', () => this.forest()]], ART.evt('shrine'));
  }

  // ---- three more forest events and the Dark Horse games ------------------------------------
  // Adapted from Legend of the Green Dragon (c) Eric Stevens, CC BY-NC-SA 2.0 (see NOTICE-LotGD.md):
  // the modules crazyaudrey, foilwench, glowingstream, game_dice and game_stones.
  audreyEvent() {
    this.screen('Crazy Audrey', ['You stumble across a clearing that is oddly quiet.', 'To one side are three baskets, tightly lidded. You hear', 'the faint mew of a kitten. You reach for the first lid', 'when out of nowhere Crazy Audrey appears, ranting', 'feverishly about colored kittens, and pulls the baskets', 'to her.'], [
      ['T', 'Question her about the kittens', () => this.audreyTalk()], ['R', 'Run away from Crazy Audrey', () => this.forest()],
    ], ART.evt('audrey'));
  }

  audreyTalk() {
    this.screen('Crazy Audrey', ['"Tell me, good woman," you begin...', '"GOOD GOOD good good goodgoodgood..." Audrey repeats.', 'Unflustered, you ask: "What are these kittens?"', 'She grows quiet and speaks in a regal accent:', '',
      '"Of these baskets, have I three,', 'Four kittens inside each there do be.', 'Minds of their own, do they have,', "Should two alike emerge, you'll get this salve.", 'Energy it gives, to fight your foes,', "Merely rub it 'tween your toes.", 'Should no two alike show their head,', "Earlier today, you'll see your bed.", 'That then is my proposition,', 'Shall thou take it, or from me run?"'], [
      ['P', 'Play her game', () => this.audreyPlay()], ['R', 'Run away', () => this.forest()],
    ], ART.evt('audrey'));
  }

  audreyPlay() {
    const P = this.P, names = ['Calico', 'Tiger', 'Ginger', 'White', 'Hedgehog'];
    let a = R(0, 3), b = R(0, 3), c = R(0, 3);
    if (R(1, 20) === 1) a = b = c = 4;
    const what = i => (i === 4 ? 'a HEDGEHOG' : `a ${names[i]} kitten`);
    const lines = [`She thumps the first basket: ${what(a)} peeks out.`, `The second basket: ${what(b)} peeks out.`, `The third: ${what(c)} hops onto her shoulder.`, ''];
    if (a === b && b === c && a === 4) { P.ff += 5; lines.push('"HEDGEHOGS?? Hahahaha, HEDGEHOGS!!!" she shrieks,', 'snatches them up and runs off cheering.', 'She dropped a full BAG of those wonderful salves.', col('y', 'You gain FIVE forest fights!')); }
    else if (a === b && b === c) { P.ff += 2; lines.push('"Argh, you are ALL very bad kittens!" shouts Audrey.', '"Because my kittens all were alike, I grant you', 'TWO salves." You rub them on your toes.', col('y', 'You gain TWO forest fights!')); }
    else if (a === b || b === c || a === c) { P.ff++; lines.push('"Garr, you crazy kittens, what do you know? Why I', 'ought to paint you all different colors!"', 'Despite her words, she pets the kitten on her shoulder,', 'hands you your salve, and you rub it on your toes.', col('y', 'You gain a forest fight!')); }
    else {
      lines.push('"Well done my pretties!" shouts Crazy Audrey.', 'Her shoulder kitten leaps at you.');
      if (P.ff > 0) { P.ff--; lines.push('In fending it off, you lose some energy.', col('r', 'You lose a forest fight!')); }
      else { const d = Math.max(1, Math.ceil(P.hp * 0.1)); P.hp = Math.max(1, P.hp - d); lines.push('It scratches you badly before it hops back.', col('r', `You lose ${d} HP!`)); }
    }
    save();
    this.screen('Crazy Audrey', lines, [['F', 'Back to the forest', () => this.forest()]], ART.evt('audrey'));
  }

  streamEvent() {
    this.screen('The Glowing Stream', ['You discover a small stream of faintly glowing water', 'that babbles over round pure white stones.', 'You can sense a magical power in the water.', 'Drinking it may yield untold powers, or it may', 'result in crippling disability.', '', 'Do you wish to take a drink?'], [
      ['D', 'Drink', () => this.streamDrink()], ['N', "Don't drink", () => this.screen('The Glowing Stream', ['Fearing the dreadful power in the water, you decide to', 'let it be, and return to the forest.'], [['F', 'Back to the forest', () => this.forest()]], ART.evt('stream'))],
    ], ART.evt('stream'));
  }

  streamDrink() {
    const P = this.P, m = mon(P.l), r = R(1, 10);
    const lines = ['Knowing the water could be deadly, you take your', 'chances and drink deeply. A warmth grows in your chest...', ''];
    if (r === 1) {
      lines.push('It is followed by a dreadful clammy cold. You collapse', 'by the stream, only now noticing that the white stones', 'are really the bleached skulls of other adventurers.', 'Darkness creeps in. Hours later you wake up with barely', 'a breath left.', col('r', 'Your day is over: no more forest fights, 1 HP left.'));
      P.ff = 0; P.hp = 1; addNews(`${P.h} encountered strange powers in the forest, and was not seen again.`);
    } else if (r === 2) {
      lines.push('The same dreadful cold... As you breathe your last, you', 'hear a tiny giggle. A fairy sprinkles dust all over you,', 'and you crawl to your feet again.', col('r', 'You narrowly avoid death: you lose a forest fight'), col('r', 'and most of your HP.'));
      if (P.ff > 0) P.ff--;
      P.hp = Math.max(1, Math.min(P.hp, Math.round(mhp(P) * 0.1)));
    } else if (r === 3) { lines.push('You feel INVIGORATED!', col('y', 'Your hitpoints are restored to full, and you feel'), col('y', 'the energy for another forest fight.')); P.hp = mhp(P); P.ff++; }
    else if (r === 4) { P.gold += m.g * 3; lines.push('You feel PERCEPTIVE!', 'Something glitters under one of the pebbles.', col('y', `You find a gem and sell it for ${fmt(m.g * 3)} gold!`)); }
    else if (r <= 7) { P.ff++; lines.push('You feel ENERGETIC!', col('y', 'You receive an extra forest fight!')); }
    else { P.hp = mhp(P); lines.push('You feel HEALTHY!', col('y', 'Your hitpoints are restored to full.')); }
    save();
    this.screen('The Glowing Stream', lines, [['F', 'Back to the forest', () => this.forest()]], ART.evt('stream'));
  }

  // ---- modules ported from the LotGD module list ------------------------------------------
  // The Riddling Gnome, the Waterfall, Cedrik's Lottery, Dag Durnick's Bounties and the Blood
  // Bank: mechanics from modules listed on lotgd.net, with the code and prose written for this
  // project. Attribution in NOTICE-LotGD.md.

  // Realm-wide chores for a fresh day: pay out the lottery, post Durnick's bounty.
  dayRoll() {
    const t = today();
    if (W.roll === t) return;
    W.roll = t;
    const win = MOD.lotDraw(W, t);
    if (win && win.paid) addNews(`${win.h} wins ${fmt(win.amount)} gold in Cedrik's lottery.`);
    else if (win) addNews(`Nobody held a winning ticket: ${fmt(win.amount)} gold stays in the pot.`);
    const n = MOD.dayNum(t);
    if (W.bday !== t || !W.bclaim) { W.bday = t; W.bclaim = {}; }
    save();
  }

  // Durnick posts one head per day, per level: the purse scaled to the hero's own rank, so a
  // level 1 hero is not asked for a bat prince's skull.
  want(lv) {
    const t = today(), n = MOD.dayNum(t), l = Math.max(1, Math.min(12, lv));
    const pool0 = TONE_ALL ? BEST[l] : BEST[l].filter(x => !x.c), pool = pool0.length ? pool0 : BEST[l];
    return MOD.bounty(t, { n: pool[n % pool.length].n, l });
  }

  lotScr(note) {
    const P = this.P, L = MOD.lottery(W), have = MOD.lotTickets(W, P.h), last = L.last, o = [];
    if (have < MOD.LOT.max && P.gold >= MOD.LOT.price) o.push(['1', `Buy a ticket (${fmt(MOD.LOT.price)} gold)`, () => this.lotBuy(1)]);
    if (have + 5 <= MOD.LOT.max && P.gold >= MOD.LOT.price * 5) o.push(['5', `Buy five tickets (${fmt(MOD.LOT.price * 5)} gold)`, () => this.lotBuy(5)]);
    o.push(['I', 'Back to the inn', () => this.inn()], ['T', 'Back to town', () => this.town()]);
    this.screen("Cedrik's Lottery", [
      'A slate board leans against the bar, half scribbled over.',
      `A ticket costs ${col('y', fmt(MOD.LOT.price))} gold; a hero may hold ${MOD.LOT.max}.`,
      `The pot holds ${col('y', fmt(L.pot))} gold. Your tickets: ${col('c', have)}`,
      last ? `Last draw: ${last.h} took ${fmt(last.amount)} gold.` : col('d', 'The pot is still unclaimed.'),
      note || '',
    ], o, ART.npc('cedrik'), 'evt:ticket');
  }

  lotBuy(n) {
    const P = this.P, r = MOD.lotBuy(W, today(), P.h, n);
    if (!r.ok) return this.lotScr(r.reason === 'limit' ? 'Cedrik taps the board: no more tickets for you today.' : 'Cedrik shakes his head: not enough gold.');
    P.gold -= r.cost; save();
    this.lotScr(`You buy ${r.k} ticket${r.k > 1 ? 's' : ''} for ${fmt(r.cost)} gold.`);
  }

  bountyScr() {
    const B = this.want(this.P.l), by = W.bclaim ? W.bclaim[B.l] : null;
    const lines = [
      'Dag Durnick keeps the bounty board by the fire.',
      '',
      `Wanted: ${col('r', B.n)} (level ${B.l})`,
      `Price: ${col('y', fmt(B.g))} gold`,
      by ? col('d', `Paid out today to ${by}. Come back at dawn.`) : col('g', 'The head has not been brought in yet.'),
    ];
    this.screen("Durnick's Bounties", lines, [['I', 'Back to the inn', () => this.inn()], ['T', 'Back to town', () => this.town()]], ART.evt('peddler'), 'evt:wanted');
  }

  bloodScr(note) {
    const P = this.P, max = mhp(P), price = MOD.bloodPrice(P.l), off = MOD.bloodOffer(P.hp, max), o = [];
    [[1, 10], [2, 25], [5, 50]].forEach(([k, pc]) => {
      const n = Math.min(Math.floor(max * pc / 100), off);
      if (n > 0) o.push([String(k), `Sell ${pc}% of your blood: ${n} HP for ${fmt(n * price)} gold`, () => this.bloodSell(n)]);
    });
    o.push(['H', 'Back to the healer', () => this.healer()], ['T', 'Back to town', () => this.town()]);
    this.screen("The Healer's Blood Trade", [
      'A woman with a lancet and a purse buys a pint of blood.',
      `She pays ${col('y', fmt(price))} gold a point, and never below ${col('r', MOD.bloodFloor(max))} HP.`,
      `You can spare ${col('c', off)} HP.`,
      note || '',
    ], o, ART.npc('healer'));
  }

  bloodSell(n) {
    const P = this.P, amt = Math.max(0, Math.min(n, MOD.bloodOffer(P.hp, mhp(P))));
    if (!amt) return this.bloodScr('She waves you off: you have nothing to spare.');
    const price = MOD.bloodPrice(P.l);
    P.gold += amt * price; P.hp -= amt;
    let note = `You sell ${amt} HP of blood for ${fmt(amt * price)} gold.`;
    if (P.hp <= Math.round(mhp(P) * 0.25) && Math.random() < 0.5) {
      P.hp = 1;
      if (P.ff > 0) P.ff--;
      note = 'The room tilts. You wake on the floor, weak as a kitten: 1 HP, and a fight lost.';
      addNews(`${P.h} fainted at the blood bank.`);
    }
    save();
    this.bloodScr(note);
  }

  gnomeEvent() {
    const q = MOD.riddle();
    const o = q.a.map((a, i) => [String(i + 1), a, () => this.gnomeAnswer(q, i)]);
    o.push(['W', 'Walk away', () => this.screen('The Riddling Gnome', ['You step around the gnome and leave him muttering', 'into his beard.'], [['F', 'Back to the forest', () => this.forest()]], ART.evt('gnome'))]);
    this.screen('The Riddling Gnome', [
      'A gnome blocks the path with a stick the size of your thumb.',
      '',
      '"You shall not pass," he says, "until you answer me."',
      ...wrap(`"${q.q.join(' ')}"`, 58).map(l => col('c', l)),
    ], o, ART.evt('gnome'));
  }

  gnomeAnswer(q, i) {
    const P = this.P, right = i === q.right, m = mon(P.l);
    const lines = [right ? col('g', q.ok) : col('r', q.no), ''];
    if (right) {
      const g = m.g * 2, x = m.x;
      P.gold += g; P.x += x;
      lines.push(`He rummages in his sack and hands you ${col('y', fmt(g))} gold.`, col('c', `You gain ${fmt(x)} experience.`));
    } else {
      const dmg = Math.max(1, Math.round(mhp(P) * 0.08));
      P.hp = Math.max(1, P.hp - dmg);
      lines.push(`"For the wrong answer," he says, and cracks you across`, `the shins for ${col('r', dmg)} damage.`);
    }
    save();
    this.screen('The Riddling Gnome', lines, [['F', 'Back to the forest', () => this.forest()]], ART.evt('gnome'));
  }

  waterfallEvent() {
    const P = this.P, t = today(), fresh = P.wf !== t;
    const lines = ['Falling water, wet black stone, a pool clear to the bottom.'];
    if (fresh) {
      P.wf = t; P.hp = mhp(P);
      lines.push('You drink until your belly aches. ' + col('g', 'You are fully healed.'));
      if (Math.random() < 0.34) { P.ff++; lines.push(col('y', 'The cold water wakes you: +1 forest fight.')); }
      save();
    } else lines.push('You have drunk your fill here today. The day is wasting.');
    this.screen('The Waterfall', lines, [['F', 'Back to the forest', () => this.forest()]], ART.evt('waterfall'));
  }

  skyTag() {
    return MOD.skyTag(today());   // { w: weather key, v: Verdus phase, l: Lurani phase }
  }

  // Three chores a day, nailed to a plank board by the shrine.
  tasksScr() {
    const P = this.P, t = MOD.tasks(P, today()), jobs = MOD.jobs(P.l), o = [], lines = [];
    jobs.forEach((j, i) => {
      const v = j.val(t), done = v >= j.need, paid = (t.c & (1 << i)) !== 0;
      lines.push(`${col('y', 'Job ' + (i + 1) + ':')} ${j.text} ${col(done ? 'g' : 'd', Math.min(v, j.need) + '/' + j.need)} ${col('d', paid ? 'paid' : fmt(j.g) + 'g, ' + fmt(j.x) + 'xp')}`);
      if (!paid && done) o.push([String(i + 1), `Claim the pay for job ${i + 1}`, () => this.taskClaim(i)]);
    });
    if ((t.c & 7) === 7) lines.push('', col('g', 'All three jobs done and paid. Well worked.'));
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen('The Job Board', lines, o, ART.evt('scroll'), 'evt:wanted');
  }

  taskClaim(i) {
    const P = this.P, t = MOD.tasks(P, today()), j = MOD.jobs(P.l)[i];
    if (!j || (t.c & (1 << i)) || j.val(t) < j.need) return this.tasksScr();
    t.c |= 1 << i;
    P.gold += j.g; P.x += j.x;
    const all = (t.c & 7) === 7;
    if (all) P.ff++;
    save();
    this.screen('The Job Board', [
      'The keeper marks the job off with a stub of chalk',
      'and counts out your pay.', '',
      `You receive ${col('y', fmt(j.g))} gold and ${col('c', fmt(j.x))} experience.`,
      all ? col('g', 'All three done: he slips you an extra forest fight.') : '',
    ], [['T', 'Back to the board', () => this.tasksScr()], ['F', 'Back to town', () => this.town()]], ART.evt('scroll'), 'evt:wanted');
  }

  // The apothecary: three wares, all of them useful mid-fight.
  apothecary(note) {
    const P = this.P, inv = (P.inv = P.inv || {}), o = [];
    MOD.POTIONS.forEach(it => {
      const c = MOD.potionPrice(it, P.l);
      o.push([it.k, `Buy ${it.n} (${fmt(c)} gold, have ${inv[it.id] || 0})`, () => {
        if (P.gold < c) return this.apothecary('He wants gold, not promises.');
        P.gold -= c; inv[it.id] = (inv[it.id] || 0) + 1; save();
        this.apothecary(`${it.n} bought.`);
      }]);
    });
    if (inv.pot) o.push(['D', `Drink a healing draught (${inv.pot})`, () => {
      const n = Math.min(mhp(P) - P.hp, Math.round(mhp(P) * 0.5));
      if (n <= 0) return this.apothecary('You are already whole.');
      inv.pot--; if (!inv.pot) delete inv.pot;
      P.hp += n; save();
      this.apothecary(`You feel ${n} HP better.`);
    }]);
    if (inv.vig) o.push(['E', `Drink an elixir of vigour (${inv.vig})`, () => {
      inv.vig--; if (!inv.vig) delete inv.vig;
      P.ff++; save();
      this.apothecary('You roll your shoulders. One more fight in you today.');
    }]);
    if (inv.whet) o.push(['S', `Hone your weapon with a whetstone (${inv.whet})`, () => {
      inv.whet--; if (!inv.whet) delete inv.whet;
      P.bf = { n: 'Honed edge', r: 8, atk: 1.25, def: 1, dmg: 1, on: 'Your blade is razor sharp.', off: 'Your edge dulls.' };
      save();
      this.apothecary('You draw the stone down the edge. It sings.');
    }]);
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen('The Apothecary', [
      ...MOD.POTIONS.map(it => `${col('y', it.n)}: ${it.d}`),
      note || '',
    ], o, ART.npc('healer'));
  }

  // Arm wrestling: a wager, a table, and a regular who does not lose kindly.
  armWrestle() {
    const P = this.P, back = [['T', 'Back to the bar', () => this.tavern()]];
    if (P.gold < 10) return this.screen('Arm Wrestling', [
      'A scarred regular looks at your purse and grins.',
      '"Come back when you can cover a wager," he says.',
    ], back, ART.evt('merc3'));
    this.screen('Arm Wrestling', [
      'The scarred regular plants his elbow on the table.',
      '"Any wager from 10 gold up," he says. "Winner takes it."', '',
      `Your purse: ${col('y', fmt(P.gold))} gold. Type your bet and`,
      'press Enter (0 to walk away).',
    ], [], ART.evt('merc3'));
    this.ask('Your bet (0 to walk away): ', { max: 9 }, s => {
      const bet = parseInt(String(s).replace(/\D/g, ''), 10) || 0;
      if (bet <= 0) return this.tavern();
      if (bet < 10) return this.armWrestle();
      if (bet > P.gold) return this.screen('Arm Wrestling', [
        '"That is more gold than you are carrying," he says,',
        'and turns back to his cup.',
      ], back, ART.evt('merc3'));
      this.armGo(bet);
    });
  }

  armGo(bet) {
    const P = this.P, r = MOD.wrestle(att(P)), back = [['T', 'Back to the bar', () => this.tavern()]];
    let lines;
    if (r.win) {
      P.gold += bet;
      lines = ['You lock hands. The table creaks, the regular grunts,',
        'and slowly his knuckles meet the wood.',
        `He slides ${col('y', fmt(bet))} gold across the table and calls for a drink.`];
    } else {
      P.gold -= bet;
      lines = ['You lock hands. He barely shifts his weight.',
        'Your arm goes down with a thud that rattles the glasses.',
        `You push ${col('y', fmt(bet))} gold across the table.`];
    }
    save();
    this.screen('Arm Wrestling', lines, [['A', 'Wrestle again', () => this.armWrestle()], ...back], ART.evt('merc3'));
  }

  foilwenchEvent() {
    const P = this.P, price = P.l * 150, gold = fmt(price);
    this.screen('Foilwench', ['You are seeking prey in the forest when you stumble', 'across a strange hut. Ducking inside, you are met by the', 'grizzled face of a battle-hardened old woman.', '',
      `"Greetings ${P.h}, I am Foilwench, master of all."`, '"Master of all?" you inquire.', '"Yes, master of all. All the skills are mine to control,', 'and to teach."', '"Yours to teach?" you query.',
      'She sighs. "Yes, mine to teach. I will teach you to hit', 'harder on two conditions."', '"Two conditions?" you repeat inquisitively.',
      `"Yes. First, you must give me ${gold} gold, and second you`, 'must stop repeating what I say in the form of a question!"', `"${gold} gold!" you state definitively.`, '"Well... I guess that was not a question. So how about', 'the gold?"'], [
      ['G', `Give her ${gold} gold`, () => this.foilwenchGive(price)],
      ['D', "Don't give her any gold", () => this.screen('Foilwench', ['You inform Foilwench that if she would like to get rich,', 'she will have to do so on her own efforts, and stomp away.'], [['F', 'Back to the forest', () => this.forest()]], ART.evt('foilwench'))],
    ], ART.evt('foilwench'));
  }

  foilwenchGive(price) {
    const P = this.P, back = [['F', 'Back to the forest', () => this.forest()]];
    if (P.gold < price) {
      return this.screen('Foilwench', ['You hand over your imaginary gold. Foilwench stares', 'blankly back at you.', '"Come back when you have REAL gold, you simpleton."', '"Simpleton?" you ask.', 'With that, Foilwench throws you out.'], back, ART.evt('foilwench'));
    }
    const bonus = Math.max(1, Math.ceil(P.l / 4));
    P.gold -= price; P.ab = (P.ab || 0) + bonus; save();
    this.screen('Foilwench', ['You give Foilwench the gold and she hands you a slip of', 'parchment with instructions on how to hit harder.', 'You study it intensely, shred it up, and eat it lest', 'infidels get ahold of the information.', 'Foilwench sighs... "You did not have to eat it... Oh well,', 'now be gone from here!"', '', col('y', `Your attack is permanently increased by ${bonus}!`)], back, ART.evt('foilwench'));
  }

  oldMan() {
    this.screen('The Old Man', ['The old man looks up at you, his eyes sunken and hollow.', 'You ask what is bothering him.', '', '"Aah, I met an adventurer in the woods, and figured I\'d', 'play a little game with them, but they won and took', 'almost all of my money." He rattles his dice.', '"Care to try your luck against me, stranger?"'], [
      ['D', 'Play the dice game', () => this.diceIntro()], ['S', 'Play the stones game', () => this.stonesIntro()], ['T', 'Back to the main room', () => this.tavern()],
    ], ART.evt('oldman'));
  }

  // Asks for a bet and calls back with a whole number (0 = never mind).
  askBet(title, lines, cb) {
    const P = this.P;
    if (P.gold < 1) {
      return this.screen(title, ['The old man pokes your purse with his stick.', '"Empty?!? How can you bet with no money??" he shouts.', 'Then he turns back to his dice, forgetting his anger.'], [['T', 'Back to the main room', () => this.tavern()]], ART.evt('oldman'));
    }
    this.screen(title, [...lines, '', `Your purse: ${col('y', fmt(P.gold))} gold. Type your bet and press`, 'Enter (0 for never mind).'], [], ART.evt('oldman'));
    this.ask('', { max: 9 }, t => cb(parseInt(t.replace(/\D/g, ''), 10) || 0));
  }

  diceIntro() {
    this.askBet('A Game of Dice', ['"You get to roll a die and keep or pass on the roll.', 'If you pass, you get up to two more rolls, three in all.', 'Once you keep (or on your third roll), I do the same.', 'If my roll beats yours, I win; if yours beats mine, you', 'win; if we tie, nobody wins. How much would you bet?"'], bet => {
      const P = this.P;
      if (bet <= 0) return this.oldMan();
      if (bet > P.gold) return this.screen('A Game of Dice', ['The old man pokes your coin purse with his stick.', `"I don't believe you have ${fmt(bet)} gold!"`, `Desperate, you spill out your purse: ${fmt(P.gold)} gold.`, 'Embarrassed, you head back to the main room.'], [['T', 'Back to the main room', () => this.tavern()]], ART.evt('oldman'));
      this.diceRoll(bet, 1);
    });
  }

  diceRoll(bet, n) {
    const my = R(1, 6), o = [['K', 'Keep this roll', () => this.diceKeep(bet, my)]];
    if (n < 3) o.push(['P', 'Pass and roll again', () => this.diceRoll(bet, n + 1)]);
    this.screen('A Game of Dice', [`You roll your ${['first', 'second', 'third'][n - 1]} die, and it comes up ${col('y', my)}.`, '', `You have bet ${col('y', fmt(bet))} gold. What do you do?`], o, ART.evt('oldman'));
  }

  diceKeep(bet, my) {
    const P = this.P, lines = [`Your final roll was ${col('y', my)}. The old man tries to beat it:`, ''];
    let r = R(1, 6);
    lines.push(`He rolls a ${r}...`);
    if (!(r > my || r === 6)) {
      r = R(1, 6); lines.push(`He rolls again and gets a ${r}...`);
      if (!(r >= my)) { r = R(1, 6); lines.push(`His final roll is a ${r}...`); }
    } else lines.push('"I think I\'ll stick with that roll!" he says.');
    lines.push('');
    if (r > my) { P.gold -= bet; lines.push('"Yeehaw, I knew the likes of you would never stand up', `to the likes of me!" He takes your ${col('r', fmt(bet))} gold.`); }
    else if (r === my) lines.push('"Yah... well, looks as though we tied," he says.');
    else { P.gold += bet; lines.push('"Aaarrgh!!! How could the likes of you beat me?!"', `He gives you the ${col('g', fmt(bet))} gold he owes.`); }
    save();
    this.screen('A Game of Dice', lines, [['A', 'Play again', () => this.diceIntro()], ['O', 'Other games', () => this.oldMan()], ['T', 'Back to the main room', () => this.tavern()]], ART.evt('oldman'));
  }

  stonesIntro() {
    this.screen('A Game of Stones', ['The old man explains: "I have a bag with 6 red stones', "and 10 blue stones. You choose 'like pair' or 'unlike", "pair.' I draw two stones at a time. A pair of the same", 'color goes to the like pair\'s pile, a mixed pair to the', "unlike pair's. When the bag is empty or a pile grows past", '8, the bigger pile wins your bet."'], [
      ['L', 'Like pair', () => this.stonesBet('like')], ['U', 'Unlike pair', () => this.stonesBet('unlike')], ['N', 'Never mind', () => this.oldMan()],
    ], ART.evt('oldman'));
  }

  stonesBet(side) {
    const P = this.P;
    this.askBet('A Game of Stones', [`"${side === 'like' ? 'Like' : 'Unlike'} pair for you, and ${side === 'like' ? 'unlike' : 'like'} pair for me, then!`, 'How much do you bet?"'], b => {
      const bet = Math.min(P.gold, b);
      if (bet <= 0) return this.oldMan();
      this.stonesDraw({ side, bet, red: 6, blue: 10, p: 0, o: 0 });
    });
  }

  stonesDraw(st) {
    const P = this.P;
    if (!(st.red + st.blue > 0 && st.o <= 8 && st.p <= 8)) {
      const t = st.p > st.o ? 1 : st.p < st.o ? -1 : 0, bet = Math.min(st.bet, P.gold);
      P.gold += t * bet; save();
      return this.screen('A Game of Stones', [t > 0 ? 'You defeated the old man at his game!' : t < 0 ? 'The old man defeated you at his game.' : 'You tied the old man and call it a draw.', t > 0 ? `You claim your ${col('g', fmt(bet))} gold.` : t < 0 ? `He claims your ${col('r', fmt(bet))} gold.` : '', '', `Final piles: yours ${st.p}, his ${st.o}.`],
        [['A', 'Play again', () => this.stonesIntro()], ['O', 'Other games', () => this.oldMan()], ['T', 'Back to the main room', () => this.tavern()]], ART.evt('oldman'));
    }
    const draw = () => { const n = R(1, st.red + st.blue); if (n <= st.red) { st.red--; return 'red'; } st.blue--; return 'blue'; };
    const a = draw(), b = draw(), mine = (st.side === 'like') === (a === b);
    if (mine) st.p += 2; else st.o += 2;
    const cl = s => col(s === 'red' ? 'r' : 'c', s);
    this.screen('A Game of Stones', [`The old man draws two stones: ${cl(a)} and ${cl(b)}.`, `Your bet is ${col('y', fmt(st.bet))}.`, `Since you are ${st.side} pairs, the stones go to ${mine ? 'your' : 'his'} pile.`, '', `Your pile: ${col('y', st.p)}    His pile: ${col('y', st.o)}`, `Still in the bag: ${st.red} red, ${st.blue} blue.`], [['C', 'Continue', () => this.stonesDraw(st)]], ART.evt('oldman'));
  }

  // ---- Cedrik's drinks and Seth's songs --------------------------------------------------
  // Adapted from the LotGD modules drinks, cedrikspotions-era inn scenes and sethsong
  // (c) Eric Stevens / JT Traub, CC BY-NC-SA 2.0 (see NOTICE-LotGD.md).
  cedrik() {
    const P = this.P, back = ['I', 'Back to the inn', () => this.inn()], art = ART.evt('cedrik'), dr = P.dr || 0;
    const lines = ['Cedrik polishes a mug and nods at you.', `"What'll it be, ${P.h}?"`, '', `Drunkenness: ${dr >= 66 ? col('r', dr + '%') : col('y', dr + '%')}`];
    if (dr >= 100) return this.screen('Cedrik the Barkeep', [...lines, '', '"I think you\'ve had enough for today, friend."'], [back], art);
    const o = DRINKS.filter(d => P.gold >= d.c * P.l).map(d => [d.k, `${d.n} (${fmt(d.c * P.l)} gold)`, () => this.drink(d)]);
    if (!o.length) lines.push('', col('d', 'You cannot afford a single drink.'));
    this.screen('Cedrik the Barkeep', lines, [...o, back], art);
  }

  drink(d) {
    const P = this.P, m = mon(P.l), maxhp = mhp(P), out = [...d.msg, ''];
    P.gold -= d.c * P.l; P.dr = (P.dr || 0) + d.dr;
    const heal = pct => { const n = Math.round(maxhp * pct / 100); P.hp = Math.max(1, Math.min(maxhp, P.hp + n)); out.push(n >= 0 ? col('g', `You regain ${n} HP.`) : col('r', `You lose ${-n} HP.`)); };
    const fights = n => { if (!n) return; P.ff = Math.max(0, P.ff + n); out.push(n > 0 ? col('y', `You gain ${n} forest fight${n > 1 ? 's' : ''}!`) : col('r', 'You lose a forest fight.')); };
    d.fx(heal, fights);
    P.bf = { ...d.buff };
    out.push(col('c', `${d.buff.n}: ${d.buff.on} (${d.buff.r} rounds)`));
    save();
    this.screen('Cedrik the Barkeep', out, [['D', 'Another drink', () => this.cedrik()], ['I', 'Back to the inn', () => this.inn()]], ART.evt('cedrik'));
  }

  seth() {
    const P = this.P, back = [['I', 'Back to the inn', () => this.inn()]], art = ART.evt('seth');
    if ((P.sg || 0) >= 3) return this.screen('Seth the Bard', ['Seth clears his throat and drinks some water.', '"I\'m sorry, my throat is just too dry."'], back, art);
    P.sg = (P.sg || 0) + 1;
    const m = mon(P.l), hurt = () => { const d = Math.max(1, Math.round(mhp(P) * 0.1)); P.hp = Math.max(1, P.hp - d); return d; };
    const lose = () => { if (P.ff > 0) P.ff--; };
    const songs = [
      () => { P.ff += 2; return ['"The dragon is red, the dragon is old,', 'sitting on a pile of gold.', 'Sharpen your blade and keep your nerve:', 'it only gets what it deserves!"', col('y', 'You gain TWO forest fights for today!')]; },
      () => { P.ff++; return [`"${MASTERS[R(0, MASTERS.length - 1)]} wears socks of a dreadful hue,`, 'and when he takes his boots off, so do you!"', col('y', 'You laugh until it hurts, and gain a forest fight.')]; },
      () => { P.ff++; return ['"The miller\'s mule can\'t read a sign,', 'but she kicks the door right off the line.', 'Hey-ho, hey-ho, the mule goes through!"', 'You have no idea what this means, yet it is strangely', col('y', 'energizing. You gain a forest fight.')]; },
      () => { const g = Math.max(5, Math.round(m.g * 0.4)); P.gold += g; return ['Seth croons a dark ballad about Cedrik and his', 'watered-down beer. It is slander, and it is accurate.', col('y', `On your way out you find ${fmt(g)} gold on the floor!`)]; },
      () => { P.hp = mhp(P); return ['"Why did the knight bring a ladder to the tavern?', 'He heard the drinks were on the house!"', col('y', 'You laugh so hard your wounds forget to hurt: HP restored.')]; },
      () => { lose(); return ['"Every step we take is a step toward the grave,', 'so enjoy your soup." *wink*', col('r', 'Gloomy, you head home early and lose a forest fight.')]; },
      () => { P.ff++; return ['"Oh sharpen, sharpen, sharpen your steel,', 'there\'s a monster out there with a hearty meal!"', 'Suddenly you want to go out and fight something.', col('y', 'You gain a forest fight!')]; },
      () => { const d = hurt(); return ['Seth sits up as if preparing for something grand.', 'Then he burps loudly in your face. "Was that', 'entertaining enough?" The smell is overwhelming.', col('r', `You feel ill and lose ${d} HP.`)]; },
      () => { const g = Math.min(P.gold, Math.max(5, P.l * 15)); P.gold -= g; return ['"Applaud, friends, applaud!" cries Seth, and passes', 'his hat around. Yours comes back lighter.', g ? col('r', `You lose ${fmt(g)} gold!`) : col('d', 'Your purse was empty, so the hat skips you.')]; },
      () => { const g = Math.max(10, Math.round(m.g * 0.5)); P.gold += g; return ['"What do you call a sleeping bull? A bulldozer."', 'You groan as Seth laughs heartily.', col('y', `Shaking your head, you notice ${fmt(g)} gold in the dust.`)]; },
      () => { P.hp = mhp(P); return ['Seth plays a slow, warm melody on his lute.', col('y', 'Your shoulders loosen and your wounds seem to fade.')]; },
      () => { lose(); return ['Seth plays a long, melancholy dirge just for you.', col('r', 'You feel lower in spirits and lose a forest fight.')]; },
      () => { P.hp = mhp(P); return ['"Ninety-nine bottles of ale on the wall..."', 'Seth sings on, but not wishing to learn how low he', 'can count, you quietly slip away to rest a while.', col('y', 'You feel refreshed: HP restored.')]; },
      () => { P.ff++; return ['Seth plays a rousing call to battle that wakes the', 'warrior spirit inside of you.', col('y', 'You gain a forest fight!')]; },
      () => { const d = hurt(); return ['Seth begins to play, but a lute string snaps and', 'whips across your cheek. "Careful, you\'ll lose an', 'eye, friend!"', col('r', `You lose ${d} HP!`)]; },
      () => ['Seth begins to play, but a rowdy patron stumbles past,', 'spilling beer on you. You miss the performance as you', 'wipe the swill from your armor.'],
    ];
    const lines = ['Seth clears his throat and begins:', '', ...songs[R(0, songs.length - 1)]()];
    save();
    this.screen('Seth the Bard', lines, back, art);
  }

  fight(m, kind, win, lose) {
    const P = this.P, M = { ...m, max: m.hp, def: m.def || 0 };
    this.combat = M;
    const bm = () => (P.bf && P.bf.r > 0 ? P.bf : null);
    const comp = () => (kind === 'forest' && P.merc && P.merc.hp > 0 ? P.merc : null);
    const log = [kind === 'forest' ? `A ${col('r', M.n)} bars your path!` : `${col('r', M.n)} stands before you.`];
    if (M.weapon) log.push(col('d', 'It fights with: ' + (M.weapon.length > 42 ? M.weapon.slice(0, 40) + '...' : M.weapon)));
    if (comp()) log.push(col('d', `${MERCS[P.merc.i].n} fights at your side.`));
    if (P.mt) log.push(col('d', P.mf === today() ? `You ride your ${MOUNTS[P.mt - 1].n}.` : `Your ${MOUNTS[P.mt - 1].n} is hungry and sluggish.`));
    const end = w => { this.combat = null; if (w) win(M); else lose(M); };
    const hit = () => {
      const c = comp();
      if (c && Math.random() < MERCS[c.i].tc) { // the monster goes for the mercenary
        const mm = MERCS[c.i], e = Math.max(1, Math.round(M.atk * 100 / (100 + def(P) * mm.def) * rf()));
        c.hp -= e; log.push(`${M.n} hits ${mm.n} for ${col('r', e)}.`);
        if (c.hp <= 0) { c.hp = 0; log.push(col('r', `${mm.n} falls!`) + ' ' + col('d', mm.down)); }
        return draw();
      }
      const e = Math.max(1, Math.round(M.atk * 100 / (100 + def(P)) * rf() / ((bm() || {}).def || 1)));
      P.hp -= e;
      log.push(`${M.n} hits you for ${col('r', e)}.`);
      if (P.hp <= 0) { P.hp = 0; return end(false); }
      draw();
    };
    const strike = p => {
      const k = 100 / (100 + M.def), b = bm(), bmul = (b ? b.atk * b.dmg : 1) * mountMul(P);
      const vord = MOD.moons(today()).atk; // the war moon's favour
      let d = 0;
      if (p === 2) {
        if (Math.random() < 0.6) { d = Math.round(att(P) * 1.8 * rf() * k * bmul * vord); log.push(`You land a ${col('y', 'power strike')} for ${d}!`); }
        else log.push('Your power strike whistles through empty air.');
      } else { d = Math.round(att(P) * rf() * k * bmul * vord); log.push(`You hit for ${col('g', d)}.`); }
      M.hp -= d;
      if (b) { b.r--; if (b.r <= 0) log.push(col('d', b.off)); }
      if (M.hp <= 0) return end(true);
      const c = comp();
      if (c) { // the mercenary acts after you
        const mm = MERCS[c.i];
        if (mm.heal) {
          const n = Math.round(mhp(P) * mm.heal), you = P.hp / mhp(P) <= c.hp / c.max;
          if (you) P.hp = Math.min(mhp(P), P.hp + n); else c.hp = Math.min(c.max, c.hp + n);
          log.push(`${mm.n} tends to ${you ? 'your' : 'her own'} wounds (+${n} HP).`);
        }
        const cd = Math.round(att(P) * mm.share * rf() * k);
        if (cd > 0) { M.hp -= cd; log.push(`${mm.n} strikes for ${col('g', cd)}.`); if (M.hp <= 0) return end(true); }
      }
      hit();
    };
    const draw = () => {
      const o = [['A', 'Attack', () => strike(1)], ['P', 'Power strike (60% hit)', () => strike(2)]];
      if (P.inv && P.inv.pot) o.push(['D', `Drink a healing draught (${P.inv.pot})`, () => {
        const n = Math.min(mhp(P) - P.hp, Math.round(mhp(P) * 0.5));
        if (n <= 0) { log.push(col('d', 'You are already at full health.')); return draw(); }
        P.inv.pot--; if (!P.inv.pot) delete P.inv.pot;
        P.hp += n;
        log.push(col('g', `You drain the draught: +${n} HP.`));
        save();
        hit(); // and the monster gets its swing while you swallow
      }]);
      if (kind === 'forest') o.push(['R', 'Run away', () => {
        if (Math.random() < 0.6) { this.combat = null; return this.forest(); }
        log.push('You cannot get away!');
        hit();
      }]);
      this.screen(M.n, [
        `${col('r', nm(M.n))} ${bar(M.hp, M.max, 'r')} ${Math.max(0, M.hp)}`,
        `${col('g', nm(P.h))} ${bar(P.hp, mhp(P), 'g')} ${P.hp}`, ...(comp() ? [`${col('c', nm(MERCS[P.merc.i].n))} ${bar(P.merc.hp, P.merc.max, 'c')} ${P.merc.hp}`] : []), '', ...log.slice(-4),
      ], o, M.art);
    };
    draw();
  }

  fwin(M) {
    const P = this.P;
    const sky = MOD.sky(today());
    const k = M.fate ? 1.5 : 1, g = Math.round(M.g * k * sky.gold), x = Math.round(M.x * k);
    P.gold += g; P.x += x;
    const tk = MOD.tasks(P, today()); tk.k++; tk.g += g;
    // Dag Durnick pays for one head a day, first come first served.
    const cl = W.bclaim || (W.bclaim = {}), B = this.want(P.l), mine = B.n === M.n && !cl[P.l];
    let bg = 0;
    if (mine) { bg = B.g; cl[P.l] = P.h; P.gold += bg; }
    save();
    const rd = P.l < 12 && P.x >= NEED[P.l - 1];
    this.screen('Victory!', [
      `The ${col('r', M.n)} falls.`,
      `You loot ${col('y', fmt(g))} gold and gain ${col('c', fmt(x))} experience.`,
      M.fate ? col('y', "The gypsy's prophecy comes true: half again as much!") : '',
      mine ? col('y', `Durnick's bounty paid: ${fmt(bg)} gold.`) : '',
      ...(M.loseText ? wrap(M.loseText, 54).map(l => col('d', l)) : ['']),
      rd ? col('y', 'You feel ready to challenge your master in the Training Hall!') : '',
    ], [...(P.ff > 0 ? [['L', 'Keep hunting', () => this.hunt()]] : []), ['F', 'Forest menu', () => this.forest()], ['T', 'Back to town', () => this.town()]], ART.evt('chest'));
  }

  die(M) {
    const lost = applyDeath(this.P, M.n);
    save();
    this.screen('You have died', [
      col('r', 'Darkness takes you...'),
      `You wake in the Healer's hut, ${lost ? `robbed of ${col('y', fmt(lost))} gold` : 'penniless as ever'},`,
      'and 10% poorer in experience.',
    ], [['T', 'Back to town', () => this.town()]], ART.evt('grave'));
  }

  healer() {
    const P = this.P, cph = healPrice(P.l), miss = mhp(P) - P.hp, full = miss * cph, o = [];
    if (miss > 0 && P.gold >= full) o.push(['H', `Heal fully (${fmt(full)} gold)`, () => { P.gold -= full; P.hp = mhp(P); save(); this.healer(); }]);
    else if (miss > 0 && P.gold >= cph) { const n = Math.floor(P.gold / cph); o.push(['H', `Heal ${n} HP (${fmt(n * cph)} gold)`, () => { P.gold -= n * cph; P.hp += n; save(); this.healer(); }]); }
    o.push(['B', 'Ask about the blood bank', () => this.bloodScr()]);
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen("Healer's Hut", ['Herbs hang from the rafters.', `Cost: ${col('y', cph)} gold per hit point.`, miss < 1 ? col('g', 'You are in perfect health.') : `You are missing ${col('r', miss)} HP.`], o, ART.npc('healer'));
  }

  hall() {
    const P = this.P, back = ['T', 'Back to town', () => this.town()];
    if (P.l >= 12) return this.screen('Training Hall', ['The masters bow. They have nothing left to teach you.', col('r', 'Only the Red Dragon remains.')], [back]);
    const need = NEED[P.l - 1], rd = P.x >= need, mn = MASTERS[P.l - 1], o = [];
    if (rd) o.push(['C', `Challenge ${mn}`, () => this.fight({ ...mon(P.l + 1, 1.25), n: mn, art: ART.npc('master') }, 'master', M => this.mwin(M), () => {
      P.hp = 1; save();
      this.screen('Beaten', [`${mn} helps you up. "Come back when you are stronger."`], [back]);
    })]);
    o.push(back);
    this.screen('Training Hall', [`Your master: ${col('y', mn)}`, `Experience ${fmt(P.x)} / ${fmt(need)}`, rd ? col('g', 'You are ready. Heal up first if you are hurt.') : col('d', 'Hunt more in the forest to earn the right to a duel.')], o, ART.npc('master'));
  }

  mwin(M) {
    const P = this.P;
    P.l++; P.hp = mhp(P);
    addNews(`${P.h} defeated ${M.n} and reached level ${P.l}.`);
    this.screen('You rise a level!', [`${M.n} salutes you. You are now ${col('y', 'level ' + P.l)}.`, `Max HP ${mhp(P)}   Attack ${att(P)}`, P.l >= 12 ? col('r', 'You are ready to seek the Red Dragon.') : ''], [['T', 'Back to town', () => this.town()]], ART.npc('master'));
  }

  dragonWin() {
    const P = this.P;
    P.dk++;
    addNews(`*** ${P.h} SLEW THE RED DRAGON! (${P.dk}x) ***`);
    for (const s of online.values()) if (s !== this) s.P && s.P.al.push(col('y', `Bells ring across the realm: ${P.h} has slain the Red Dragon!`));
    P.l = 1; P.x = 0; P.w = 0; P.a = 0; P.gold = 500; P.hp = mhp(P);
    save();
    this.screen('The Dragon is dead!', [
      col('y', 'With a final shriek the Red Dragon collapses.'),
      'The realm celebrates your name. Then the forest',
      'grows quiet, and a new young hero walks into town.',
      '',
      `You start again at level 1, stronger than before:`,
      `dragon slain ${col('g', P.dk + 'x')}, +10 max HP, +4 attack per kill.`,
    ], [['T', 'Begin anew', () => this.town()]], ART.dragonDead());
  }

  shop(t) {
    const P = this.P, L = t ? ARM : WEAP, cur = t ? P.a : P.w, o = [];
    const lines = L.map((it, i) => `${i === cur ? col('g', '>') : ' '} ${it[0].padEnd(15)} ${col('c', ('+' + it[1]).padEnd(5))} ${i > cur ? fmt(it[2]) + ' gold' : i === cur ? '(equipped)' : ''}`);
    for (let i = cur + 1; i < L.length; i++) {
      const cost = L[i][2] - Math.floor(L[cur][2] * 0.5);
      if (P.gold >= cost) o.push([String(i), `${L[i][0]} (${fmt(cost)} after trade-in)`, () => { P.gold -= cost; if (t) P.a = i; else P.w = i; save(); this.shop(t); }]);
    }
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen(t ? 'Armor Smith' : 'Weapon Shop', ['Your old gear is taken in trade for half its price.', '', ...lines], o, ART.npc(t ? 'armorer' : 'smith'));
  }

  bank() {
    const P = this.P, o = [];
    if (P.gold > 0) o.push(['D', `Deposit ${fmt(P.gold)} gold`, () => { P.bank += P.gold; P.gold = 0; save(); this.bank(); }]);
    if (P.bank > 0) o.push(['W', `Withdraw ${fmt(P.bank)} gold`, () => { P.gold += P.bank; P.bank = 0; save(); this.bank(); }]);
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen('The Bank', [`In your purse: ${col('y', fmt(P.gold))}`, `In the vault:  ${col('y', fmt(P.bank))}`, col('d', 'Vault pays 3% interest daily.'), col('d', 'Only gold in your purse can be robbed.')], o, ART.npc('banker'));
  }

  // -- multiplayer: sleeping (= offline) heroes can be ambushed
  inn() {
    const P = this.P, t = today();
    this.dayRoll();
    const cands = Object.values(W.players)
      .filter(q => q !== P && !online.has(q.h.toLowerCase()) && Math.abs(q.l - P.l) <= 3 && q.rob !== t && P.pv[q.h.toLowerCase()] !== t)
      .sort((a, b) => Math.abs(a.l - P.l) - Math.abs(b.l - P.l)).slice(0, 6);
    const o = [];
    if (P.pf > 0) cands.forEach((q, i) => o.push([String(i + 1), `Ambush ${q.h} (Lv ${q.l}, ${fmt(q.gold)} gold in purse)`, () => this.duel(q)]));
    o.push(['V', 'Flirt with Violet', () => this.screen('Violet', [...ART.npc('violet'), '', VIOLET[R(0, VIOLET.length - 1)]], [['I', 'Back to the inn', () => this.inn()]])]);
    o.push(['C', 'Order a drink from Cedrik', () => this.cedrik()], ['B', 'Listen to Seth the bard', () => this.seth()]);
    o.push(['L', "Cedrik's lottery", () => this.lotScr()], ['D', "Durnick's bounties", () => this.bountyScr()]);
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen('The Inn', [
      'Smoke, laughter, Cedrik at the bar, Seth tuning his lute.',
      cands.length ? 'Heroes snoring upstairs (within three levels of you):' : 'Nobody within three levels is sleeping here right now.',
      `Ambushes left today: ${col('g', P.pf)}`,
    ], o, ART.npc('violet'));
  }

  duel(q) {
    const P = this.P, k = q.h.toLowerCase();
    P.pf--; P.pv[k] = today();
    this.fight({ n: q.h, hp: mhp(q), atk: att(q), def: def(q), g: 0, x: 0, art: ART.npc('rival') }, 'player', () => {
      const stolen = Math.floor(q.gold * 0.25), x = Math.round(8 * Math.pow(2.2, q.l - 1) * 1.5);
      P.gold += stolen; q.gold -= stolen; P.x += x; q.rob = today();
      q.al.push(col('r', `${P.h} ambushed you in your sleep and stole ${fmt(stolen)} gold!`));
      addNews(`${P.h} ambushed ${q.h} in their sleep.`);
      this.screen('Victory!', [`${q.h} never saw it coming. You take ${col('y', fmt(stolen))} gold and ${col('c', fmt(x))} experience.`], [['I', 'Back to the inn', () => this.inn()], ['T', 'Back to town', () => this.town()]]);
    }, M => {
      q.al.push(col('g', `${P.h} tried to ambush you in your sleep, but you woke up and put them down.`));
      this.die(M);
    });
  }

  newsScr() {
    const lines = [];
    for (const n of W.news.slice(0, 8)) lines.push(...wrap(`${new Date(n.t).toLocaleDateString('en-GB')} ${n.s}`, 56).map((l, i) => (i === 0 ? col('d', l.slice(0, 10)) + l.slice(10) : '  ' + l)));
    this.screen('Daily News', lines.length ? lines : ['Nothing has happened yet.'], [['T', 'Back to town', () => this.town()]], ART.evt('scroll'));
  }

  fame() {
    const ps = Object.values(W.players).sort((a, b) => b.dk - a.dk || b.l - a.l || b.x - a.x).slice(0, 10);
    const lines = ps.map((p, i) => `${String(i + 1).padStart(2)}. ${p.h.padEnd(16)} Lv ${String(p.l).padStart(2)}  dragon ${p.dk}x${online.has(p.h.toLowerCase()) ? ' ' + col('g', '(online)') : ''}`);
    this.screen('Hall of Legends', lines, [['T', 'Back to town', () => this.town()]], ART.evt('trophy'));
  }

  who() {
    const lines = [...online.values()].filter(s => s.P).map(s => `  ${s.P.h.padEnd(16)} Lv ${s.P.l}${s.chatOn ? col('d', s.chatOn === 'gardens' ? '  (in the gardens)' : s.chatOn === 'shades' ? '  (in a trance)' : '  (in the tavern)') : ''}`);
    this.screen('Who is online', lines, [['T', 'Back to town', () => this.town()]]);
  }

  chat(room = 'tavern') {
    const P = this.P, log = chatLogs[room], gardens = room === 'gardens', shades = room === 'shades', noun = gardens ? 'whispers' : shades ? 'seance' : 'chat';
    this.chatOn = room;
    this.opts = [];
    const title = gardens ? 'The Gardens: whispers' : shades ? 'A seance' : 'Tavern chat';
    const head = gardens
      ? [col('y', 'The Gardens: whispers') + col('d', '   (empty line to leave)'), col('d', 'A fairy reminds you: this is a place for roleplay and'), col('d', 'peaceful conversation. Keep out-of-character talk to the tavern.')]
      : shades ? [col('y', 'In a deep trance, you talk with the shades') + col('d', '  (empty line: snap out)'), col('d', 'Only those who pay the gypsy can hear the dead.')]
      : [col('y', 'Tavern chat') + col('d', '   (empty line to leave)')];
    const rule = col('d', '-'.repeat(40));
    // the terminal repaint is mirrored quietly: the graphical client paints the same
    // room from the structured event below, and a mirror would only flash as toasts
    this.uiQuiet = true;
    this.out(A.cls + head.join('\n') + '\n' + rule + '\n' + log.slice(-10).join('\n') + (log.length ? '\n' : ''));
    this.uiQuiet = false;
    this.chatShow(room, title, [...head, rule]);
    this.announce(`${P.h} joins the ${noun}.`, room);
    let first = true;
    const loop = () => {
      const fresh = first; first = false;
      this.ask('> ', { max: 200, fresh }, t => {
        t = t.trim();
        if (!t) { this.chatOn = false; this.announce(`${P.h} leaves the ${noun}.`, room); return gardens ? this.gardens() : shades ? this.gypsy() : this.town(); }
        const line = `${col('c', P.h)}: ${t}`;
        log.push(line);
        if (log.length > 50) log.shift();
        for (const s of online.values()) {
          if (s.chatOn !== room) continue;
          s.chatLine(s === this ? col('g', 'You: ') + t : line);
        }
        loop();
      });
    };
    loop();
  }

  credits() {
    this.screen('Credits', [
      'LORD Revival is an unofficial fan project, made with love.', 'It is not affiliated with or endorsed by the makers of the originals.', '',
      `${col('y', 'Legend of the Red Dragon')} (LORD), first released in 1989`, '  by Seth Able Robinson: the idea of a daily forest, the', '  masters, the folk of the town and the Red Dragon.', '',
      `${col('y', 'Legend of the Green Dragon')} (LotGD)`, '  (c) Eric Stevens & JT Traub, DragonPrime Development Team,', '  CC BY-NC-SA 2.0: creatures, events, scenes and inn modules', '  adapted here (see NOTICE-LotGD.md).', '',
      col('d', 'Pixel art, stables, strolls, fortunes, balance and code: this project.'),
    ], [['T', 'Back to town', () => this.town()]]);
  }

  // ---- The Mercenary Camp (original design) -------------------------------------------------
  camp() {
    const P = this.P, mc = P.merc ? MERCS[P.merc.i] : null, o = [];
    if (!mc) o.push(['H', 'Hire a mercenary for the day', () => this.campHire()]);
    if (mc && P.merc.hp < P.merc.max) { const cost = (P.merc.max - P.merc.hp) * mercHeal(P.l); o.push(['C', `Heal ${mc.n} (${fmt(cost)} gold)`, () => this.healMerc()]); }
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen('The Mercenary Camp', ['Outside the town gate, a camp of patched tents and', 'smoking fires squats in the mud. Sellswords sharpen', 'blades, trade rumors and watch you with the polite', 'interest of people who know what a full purse sounds', 'like.', '"Steel for hire, by the day," calls a scarred woman by', 'the fire. "We bleed for coin, not for glory."', '',
      mc ? `Your companion: ${col('y', mc.n)} (${P.merc.hp}/${P.merc.max} HP)` : col('d', 'Hired steel follows you for one day, in the forest only.')], o, ART.evt('camp'));
  }

  campHire() {
    const P = this.P, lines = [], o = [];
    MERCS.forEach((m, i) => { const pr = mercPrice(P.l, m); lines.push(`${i + 1}. ${m.n.padEnd(15)} ${fmt(pr).padStart(8)} gold`, col('d', `   ${m.role}: ${m.blurb}`)); if (P.gold >= pr) o.push([String(i + 1), `Hire ${m.n} (${fmt(pr)} gold)`, () => this.hireMerc(i)]); });
    o.push(['B', 'Back to the camp', () => this.camp()]);
    this.screen('Mercenaries for Hire', lines, o, ART.evt('camp'));
  }

  hireMerc(i) {
    const P = this.P, m = MERCS[i];
    if (P.merc) return this.camp();
    P.gold -= mercPrice(P.l, m);
    const max = Math.max(5, Math.round(mhp(P) * m.hp));
    P.merc = { i, hp: max, max, day: today() }; save();
    this.screen('The Mercenary Camp', [`${col('y', m.n)} picks up their gear and falls in beside you.`, '', m.join, '', col('d', 'They fight at your side in forest fights until tomorrow.')], [['T', 'Back to town', () => this.town()], ['B', 'Back to the camp', () => this.camp()]], ART.evt('merc' + (i + 1)));
  }

  healMerc() {
    const P = this.P, mc = MERCS[P.merc.i], cost = (P.merc.max - P.merc.hp) * mercHeal(P.l), back = [['B', 'Back to the camp', () => this.camp()]];
    if (P.gold < cost) return this.screen('The Mercenary Camp', ['The camp surgeon looks at the wounds, names his price,', 'and shrugs when he sees your purse. No coin, no stitches.'], back, ART.evt('camp'));
    P.gold -= cost; P.merc.hp = P.merc.max; save();
    this.screen('The Mercenary Camp', [`The surgeon patches up ${mc.n} with practiced hands.`, col('g', 'Fully healed.')], back, ART.evt('merc' + (P.merc.i + 1)));
  }

  // ---- The Stables (original design) ----------------------------------------------------
  stables() {
    const P = this.P, mt = P.mt ? MOUNTS[P.mt - 1] : null, fed = P.mf === today();
    const o = [['B', 'Look at the animals for sale', () => this.stableBuy()]];
    if (mt && !fed) o.push(['F', `Feed your ${mt.n} (${fmt(mt.feed * P.l)} gold)`, () => this.feedMount()]);
    if (mt) o.push(['S', `Sell your ${mt.n} (${fmt(Math.round(mt.c * 0.75))} gold)`, () => this.sellMount()]);
    o.push(['T', 'Back to town', () => this.town()]);
    this.screen('The Stables', ['The smell of hay and warm horses fills the yard.', 'Old Tamsin the hostler leans on a gate and nods.', '"Fine animals, all of them. They ride better than', 'they walk, and they all like to be fed."', '',
      mt ? `Your mount: ${col('y', mt.n)} ${fed ? col('g', '(fed today)') : col('r', '(hungry)')}` : col('d', 'You have no mount yet.')], o, ART.evt('hostler'));
  }

  stableBuy() {
    const P = this.P, cur = P.mt ? MOUNTS[P.mt - 1] : null, credit = cur ? Math.round(cur.c * 0.75) : 0, o = [];
    const lines = MOUNTS.map((m, i) => `${i + 1}. ${m.n.padEnd(15)} ${fmt(m.c).padStart(7)} gold`);
    lines.push('', ...MOUNTS.map(m => col('d', `${m.short}: +${Math.round((m.atk - 1) * 100)}% dmg${m.ff ? ', +1 fight a day' : ''}, feed ${m.feed}/lvl`)));
    if (credit) lines.push('', `Trade-in for your ${cur.short}: ${col('y', fmt(credit))} gold`);
    MOUNTS.forEach((m, i) => { if (i + 1 !== P.mt && P.gold + credit >= m.c) o.push([String(i + 1), `Buy the ${m.n} (${fmt(Math.max(0, m.c - credit))} gold)`, () => this.buyMount(i + 1)]); });
    o.push(['B', 'Back to the yard', () => this.stables()]);
    this.screen('Animals for Sale', lines, o, ART.evt('horse'));
  }

  buyMount(i) {
    const P = this.P, m = MOUNTS[i - 1], credit = P.mt ? Math.round(MOUNTS[P.mt - 1].c * 0.75) : 0;
    P.gold -= Math.max(0, m.c - credit); P.mt = i; P.mf = ''; save();
    this.screen('The Stables', [`Tamsin leads out your new ${col('y', m.n)}.`, ...wrap(m.say, 52), '', col('d', 'Feed it every day, or it will not carry you well.')], [['B', 'Back to the yard', () => this.stables()]], ART.evt('horse'));
  }

  feedMount() {
    const P = this.P, m = MOUNTS[P.mt - 1], cost = m.feed * P.l, back = [['B', 'Back to the yard', () => this.stables()]];
    if (P.gold < cost) return this.screen('The Stables', [`Feeding your ${m.n} costs ${fmt(cost)} gold.`, 'Tamsin shakes his head at your light purse.'], back, ART.evt('hostler'));
    P.gold -= cost; P.mf = today();
    const lines = [`Your ${m.n} munches its oats happily.`, 'It is ready to carry you today.'];
    if (m.ff && P.fedDay !== today()) { P.ff += m.ff; P.fedDay = today(); lines.push(col('y', 'Well rested, it takes you farther: +1 forest fight!')); }
    save();
    this.screen('The Stables', lines, back, ART.evt('horse'));
  }

  sellMount() {
    const P = this.P, m = MOUNTS[P.mt - 1], g = Math.round(m.c * 0.75);
    P.gold += g; P.mt = 0; P.mf = ''; save();
    this.screen('The Stables', [`Tamsin pays you ${col('y', fmt(g))} gold for your ${m.n}.`, 'It looks back once, then follows him into the stall.'], [['B', 'Back to the yard', () => this.stables()]], ART.evt('hostler'));
  }

  // ---- The Gypsy Seer -----------------------------------------------------------------------
  // The tent, the price (20 gold per level) and the seance with the shades follow gypsy.php of Legend of the
  // Green Dragon (c) Eric Stevens & JT Traub, CC BY-NC-SA 2.0 (see NOTICE-LotGD.md). In this game the shades
  // are the heroes who were slain recently, and the crystal ball tells your fortune (new).
  gypsy() {
    const P = this.P, cost = P.l * 20, fee = P.l * 20;
    this.screen("Gypsy Seer's Tent", [
      'You duck into a gypsy tent like many you have seen', 'throughout the realm. All of them promise to let you', 'talk with the deceased, and most of them surprisingly', 'seem to work.',
      'There are also rumors that the gypsy have the power to', 'speak over distances other than just those of the', 'afterlife.',
      'In typical gypsy style, the old woman behind a', 'somewhat smudgy crystal ball informs you that the dead', 'only speak with the paying.',
      `"For you, my dear, the price is a trifling ${col('y', fmt(cost))} gold,"`, 'she rasps.',
    ], [
      ['S', `Pay to talk to the dead (${fmt(cost)} gold)`, () => this.seance()],
      ['F', `Have your fortune told (${fmt(fee)} gold, once a day)`, () => this.fortune()],
      ['T', 'Forget it', () => this.town()],
    ], ART.evt('gypsy'));
  }

  seance() {
    const P = this.P, cost = P.l * 20, art = ART.evt('gypsy'), back = [['G', 'Back to the tent', () => this.gypsy()]];
    if (P.gold < cost) return this.screen("Gypsy Seer's Tent", wrap(`You offer the old gypsy woman your ${fmt(P.gold)} gold for your gen-u-wine say-ance, however she informs you that the dead may be dead, but they ain't cheap.`, 54), back, art);
    P.gold -= cost; save();
    const dead = W.news.map(n => /^(.+) was slain by (.+)\.$/.exec(n.s)).filter(Boolean).slice(0, 4);
    const lines = ['You pay the old woman. She waves her hands over the', 'crystal ball, and the smoke thickens around you.', ''];
    if (dead.length) for (const d of dead) lines.push(...wrap(`The shade of ${d[1]} moans: "${d[2]}... beware the ${d[2]}..."`, 54));
    else lines.push('No shades have crossed over lately. The tent is quiet.');
    this.screen('In a Deep Trance', lines, [['T', 'Talk with the shades (live chat)', () => this.chat('shades')], ['S', 'Snap out of your trance', () => this.gypsy()]], art);
  }

  fortune() {
    const P = this.P, fee = P.l * 20, art = ART.evt('gypsy'), back = [['G', 'Back to the tent', () => this.gypsy()]];
    if (P.fd) return this.screen('The Crystal Ball', ['The crystal ball is cloudy and tired.', '"One glimpse a day," the old woman says. "Come back', 'tomorrow, my dear."'], back, art);
    if (P.gold < fee) return this.screen('The Crystal Ball', ['"Fortune is not free," says the old woman, eyeing your', 'purse. "Come back with ' + fmt(fee) + ' gold."'], back, art);
    P.gold -= fee; P.fd = 1;
    const L = Math.max(1, Math.min(12, P.l + R(-1, 1))), pool = TONE_ALL ? BEST[L] : BEST[L].filter(x => !x.c), c = (pool.length ? pool : BEST[L])[R(0, (pool.length || BEST[L].length) - 1)];
    P.fate = { L, n: c.n, w: c.w, l: c.l }; save();
    this.screen('The Crystal Ball', ['You cross her palm with gold. The old woman peers into', 'the smudgy crystal ball, mutters, and spits on the floor.', '',
      '"I see it," she rasps.', ...wrap(`"In the forest: ${c.n}."`, 54).map(l => col('y', l)), ...wrap(`"It wields: ${c.w || 'its bare claws'}."`, 54), '"Slay it, and fate pays you half again as much."', '', col('d', 'Your next forest fight will be against it.')], back, art);
  }

  // ---- The Gardens ----------------------------------------------------------------------
  // Scene text and the whispers room follow gardens.php of Legend of the Green Dragon; the gossip with
  // Violet and Seth is adapted from its lovers module (c) Eric Stevens, CC BY-NC-SA 2.0 (see NOTICE-LotGD.md).
  // The strolls are new.
  gardens() {
    const P = this.P, there = [...online.values()].filter(s => s.chatOn === 'gardens').length;
    this.screen('The Gardens', ['You walk through a gate and on to one of the many', 'winding paths of the well-tended gardens.', 'From flowerbeds that bloom even in the darkest winter', 'to hedges whose shadows promise forbidden secrets,', 'these gardens are a refuge for those seeking the Red', 'Dragon: a place to forget their troubles for a while', 'and just relax.', '',
      col('d', there ? `${there} ${there === 1 ? 'person is' : 'people are'} whispering on the benches.` : 'The benches are quiet.')], [
      ['W', 'Whisper with the other visitors (live chat)', () => this.chat('gardens')],
      ['S', `Take a quiet stroll (${Math.max(0, 3 - (P.st || 0))} left today)`, () => this.stroll()],
      ['V', 'Gossip with Violet', () => this.violetGarden()], ['E', 'Talk with Seth', () => this.sethGarden()],
      ['T', 'Back to town', () => this.town()],
    ], ART.evt('garden'));
  }

  stroll() {
    const P = this.P, back = [['G', 'Back to the gardens', () => this.gardens()]], art = ART.evt('garden');
    if ((P.st || 0) >= 3) return this.screen('A Quiet Stroll', ['You have walked every path today.', 'Your feet could use a rest.'], back, art);
    P.st = (P.st || 0) + 1;
    const m = mon(P.l), maxhp = mhp(P), r = R(1, 7);
    let lines;
    if (r === 1) { const n = Math.round(maxhp * 0.2); P.hp = Math.min(maxhp, P.hp + n); lines = ['You rest on a sun-warmed bench and watch the bees.', col('g', `You regain up to ${n} HP.`)]; }
    else if (r === 2) { const g = Math.max(5, Math.round(m.g * 0.3)); P.gold += g; lines = ['Something glints under a rose bush: a coin dropped', 'by some careless noble.', col('y', `You find ${fmt(g)} gold.`)]; }
    else if (r === 3) { const x = Math.round(m.x * 0.5); P.x += x; lines = ['Walking the quiet paths, you replay your last fights', 'and spot a few mistakes.', col('c', `You gain ${fmt(x)} experience.`)]; }
    else if (r === 4) { const pool = W.news.slice(0, 8), item = pool.length ? pool[R(0, pool.length - 1)].s : 'nothing ever happens around here'; lines = ['A gardener leans on his rake and lowers his voice:', ...wrap(`"Did you hear? ${item}"`, 54)]; }
    else if (r === 5) { const d = Math.max(1, Math.round(maxhp * 0.05)); P.hp = Math.max(1, P.hp - d); lines = ['You cut through a hedge, and the thorns have other', 'ideas about that.', col('r', `You lose ${d} HP.`)]; }
    else if (r === 6) lines = ['A fairy buzzes up to remind you that the gardens are', 'for peaceful conversation, and that your sword is', 'making the roses nervous.'];
    else lines = ['You turn a corner and find a couple holding hands', 'behind the hedge. You both pretend nothing happened.'];
    save();
    this.screen('A Quiet Stroll', lines, back, art);
  }

  violetGarden(act) {
    const P = this.P, art = ART.npc('violet'), back = ['B', 'Back to the gardens', () => this.gardens()];
    if (!act) return this.screen('Violet', ['You find Violet on a bench, taking a break from the inn', 'and fanning herself with her apron.', '"Sit down for a minute," she says.'], [['G', 'Gossip', () => this.violetGarden('gossip')], ['A', 'Ask what she thinks of your armor', () => this.violetGarden('armor')], back], art);
    if (act === 'gossip') return this.screen('Violet', ['You and Violet gossip quietly for a few minutes about', 'not much at all. She offers you a pickle.', 'You accept, knowing that it is in her nature to do so', 'as a former pickle wench.', 'After a few minutes you remember that Cedrik will be', 'casting burning looks her way, and decide you had best', 'let her get back to work.'], [back], art);
    const verdicts = ['Your outfit leaves little to the imagination, but some things are best not thought about! Buy some armor as a public service!', "I've seen worse, my friend, but only trailing a horse.", "You're of fairly average appearance, my friend.", "You certainly are something to look at, just don't get too big a head about it, eh?", "You're quite a bit better than average!", 'Few could count themselves to be in competition with you!', 'I hate you. Why, you are simply the most magnificent hero ever!'];
    this.screen('Violet', [`Violet looks your ${ARM[P.a][0]} up and down very seriously.`, 'Only a friend can be truly honest, and that is why', 'you asked her.', '', ...wrap(`"${verdicts[P.a]}"`, 52)], [back], art);
  }

  sethGarden(act) {
    const art = ART.evt('seth'), back = ['B', 'Back to the gardens', () => this.gardens()];
    if (!act) return this.screen('Seth', ['You make your way over to where Seth is sitting, ale in', 'hand. Sitting down and waiting for him to finish a song,', 'you light your pipe.'], [['D', 'Discuss sports', () => this.sethGarden('sports')], back], art);
    this.screen('Seth', ['You and Seth spend some time talking about the recent', 'dwarf tossing competition. Not wanting to linger, you', 'decide you should find something else to do.'], [back], art);
  }
}

module.exports = { Session, online, _balance: { mhp, att, def, mon, healPrice, WEAP, ARM, NEED, DRAGON, MOUNTS, MERCS, mercPrice, mercHeal } };
