'use strict';
// ---- ported modules --------------------------------------------------------
// Mechanics taken from modules on the Legend of the Green Dragon module list
// (see NOTICE-LotGD.md): Moons (JT Traub), Weather (Talisman), Cedrik's Lottery,
// Dag Durnick's Bounties, Blood Bank, Riddling Gnome, Waterfall.
// All code and prose here are written for this project: no LotGD source or text.

const DAY = 864e5;
const dayNum = d => Math.floor(Date.parse(d + 'T00:00:00Z') / DAY);

// -- Moons -------------------------------------------------------------------
// Two moons over the vale, each on its own cycle. Their phases are derived from
// the calendar, so every hero in the realm sees the same sky on the same day.
const PHASES = ['new', 'waxing crescent', 'first quarter', 'waxing gibbous',
                'full', 'waning gibbous', 'last quarter', 'waning crescent'];
const MOONS = [
  { k: 'v', n: 'Vordus', cycle: 29, off: 0, tint: 'pale', of: 'the war moon' },
  { k: 'l', n: 'Lurani', cycle: 17, off: 5, tint: 'red', of: 'the hunter moon' },
];

const phaseOf = (n, cycle) => {
  const i = Math.floor((((n % cycle) + cycle) % cycle) / cycle * 8) % 8;
  return { i, n: PHASES[i] };
};

function moons(day) {
  const n = dayNum(day);
  const v = phaseOf(n + MOONS[0].off, MOONS[0].cycle);
  const l = phaseOf(n + MOONS[1].off, MOONS[1].cycle);
  // Vordus rewards the field, Lurani the purse the field leaves behind.
  const atk = v.i === 4 ? 1.10 : v.i === 3 ? 1.05 : v.i === 2 ? 1.03 : 1;
  const gold = l.i === 4 ? 1.20 : l.i === 3 ? 1.10 : l.i === 5 ? 1.08 : 1;
  return { v, l, atk, gold };
}

// -- Weather -----------------------------------------------------------------
// One weather a day, same for everyone. Small, openly stated effects only.
const WEATHER = [
  { k: 'clear', n: 'Clear skies', line: 'Clear skies over the vale.', ev: 0, gold: 1 },
  { k: 'fog', n: 'Fog', line: 'Fog crawls between the houses.', ev: 0.08, gold: 1 },
  { k: 'rain', n: 'Rain', line: 'A steady rain drums on the roofs.', ev: 0, gold: 1.10 },
  { k: 'storm', n: 'Storm', line: 'Thunder rolls out of the forest.', ev: 0, gold: 1.15 },
];

const weather = day => WEATHER[((dayNum(day) % WEATHER.length) + WEATHER.length) % WEATHER.length];

// The whole sky of a day, plus the numbers the game applies.
function sky(day) {
  const m = moons(day), w = weather(day);
  return { ...m, w, atk: m.atk, gold: m.gold * w.gold, ev: w.ev, day };
}

// A one-line sky report for headers, and a short list of what it changes.
function skyLine(s) {
  return `${MOONS[0].n} is ${s.v.n}, ${MOONS[1].n} is ${s.l.n}. ${s.w.line}`;
}

function skyEffect(s) {
  const out = [];
  if (s.atk > 1) out.push(`Vordus is ${s.v.n}: your blows land ${Math.round((s.atk - 1) * 100)}% harder.`);
  if (s.l.i === 4) out.push('Lurani is full: monster purses are 20% fatter.');
  else if (s.l.i === 3) out.push('Lurani is waxing gibbous: monster purses are 10% fatter.');
  else if (s.l.i === 5) out.push('Lurani is waning gibbous: monster purses are 8% fatter.');
  if (s.w.ev > 0) out.push(`${s.w.n} hides things: strange encounters are more likely.`);
  else if (s.w.k === 'rain') out.push('Rain slows the beasts: purses are 10% fatter.');
  else if (s.w.k === 'storm') out.push('Storm scatters loot: purses are 15% fatter.');
  return out;
}

// -- Cedrik's Lottery (after the module of the same name in the inn) ----------
const LOT = { price: 100, max: 10, seed: 500 };

// World-level record, created on first use so old worlds keep loading.
function lottery(w) {
  if (!w.lot || typeof w.lot.pot !== 'number') w.lot = { pot: LOT.seed, day: '', tickets: {}, last: null };
  if (!w.lot.tickets || typeof w.lot.tickets !== 'object') w.lot.tickets = {};
  return w.lot;
}

const lotTickets = (w, h) => lottery(w).tickets[h] || 0;

function lotBuy(w, day, h, n = 1) {
  const L = lottery(w);
  const have = L.tickets[h] || 0;
  const k = Math.max(0, Math.min(n, LOT.max - have));
  if (!k) return { ok: false, reason: have >= LOT.max ? 'limit' : 'none', cost: 0, k: 0 };
  L.tickets[h] = have + k;
  L.pot += k * LOT.price;
  L.day = day;
  return { ok: true, k, cost: k * LOT.price, pot: L.pot };
}

// Draw for the day that just ended. Returns { h, amount } or null (no tickets).
// Only a ticket-holding hero who still exists in the world can win; otherwise the
// pot rolls over, which is what a small realm needs to build a jackpot.
function lotDraw(w, day) {
  const L = lottery(w);
  if (L.drawn === day) return null;
  L.drawn = day;
  const holders = Object.keys(L.tickets).filter(h => L.tickets[h] > 0);
  const total = holders.reduce((s, h) => s + L.tickets[h], 0);
  if (!total) { L.day = day; return null; }
  let roll = Math.floor(Math.random() * total), win = holders[holders.length - 1];
  for (const h of holders) { roll -= L.tickets[h]; if (roll < 0) { win = h; break; } }
  const amount = L.pot;
  const p = w.players && w.players[win];
  L.tickets = {};
  L.last = { h: p ? p.h : win, amount, day };
  L.pot = LOT.seed;
  L.day = day;
  if (!p) { L.pot = LOT.seed + amount; L.last.paid = false; } else p.gold += amount;
  return { h: p ? p.h : win, amount, paid: !!p };
}

// -- Dag Durnick's bounties (after the module of the same name in the inn) ----
// One creature is posted per day, realm-wide. The first hero to bring back its
// head that day gets paid; the poster's purse does not stretch to seconds.
function bounty(day, mob) {
  const l = Math.max(1, Math.min(12, mob.l | 0));
  return {
    d: day, n: mob.n, l,
    g: Math.round(12 * Math.pow(1.75, l - 1) * 4),   // about four purses of that level
    x: Math.round(8 * Math.pow(2.2, l - 1) * 1.2),
    by: null,
  };
}

// -- Blood Bank --------------------------------------------------------------
// Sell a little of yourself for gold. The hut keeps you above a fifth of your
// blood: past that it will not take another drop.
const bloodPrice = l => 2 * l;
const bloodFloor = max => Math.max(1, Math.ceil(max * 0.2));
const bloodOffer = (hp, max) => Math.max(0, hp - bloodFloor(max));

// -- Riddling Gnome ----------------------------------------------------------
// Original riddles in the old folk style: the gnome asks, three answers, one right.
const RIDDLES = [
  { q: ['I have a bed but never sleep,', 'a mouth but never speak.'],
    a: ['A river', 'A cave', 'A widow'], right: 0,
    ok: 'The gnome stamps his little boot. "A river! Yes!"',
    no: '"A river, dullard! It has a bed and a mouth!"' },
  { q: ['The more you take of them,', 'the more you leave behind.'],
    a: ['Breaths', 'Footsteps', 'Coins'], right: 1,
    ok: '"Footsteps," says the gnome, almost proud.',
    no: '"Footsteps!" he crows. "Every one you take, one is left behind."' },
  { q: ['It has cities but no houses,', 'forests but no trees, rivers but no water.'],
    a: ['A dream', 'A map', 'A song'], right: 1,
    ok: '"A map," you say. The gnome nods and steps aside.',
    no: '"A map, you lout. Look at one sometime."' },
  { q: ['Feed it and it lives,', 'give it drink and it dies.'],
    a: ['A fire', 'A horse', 'A secret'], right: 0,
    ok: '"Fire," you say. The gnome sighs, pleased.',
    no: '"Fire!" he snaps. "You would drown a campfire?"' },
  { q: ['It flies without wings and weeps', 'without eyes, and where it goes, shade follows.'],
    a: ['A ghost', 'A cloud', 'A bat'], right: 1,
    ok: '"A cloud," you say. The gnome beams up at the sky.',
    no: '"A cloud, and no ghost ever rained on me."' },
  { q: ['What can fill a room entirely', 'and still take up no space at all?'],
    a: ['Light', 'Water', 'Smoke'], right: 0,
    ok: '"Light." The gnome shields his eyes, delighted.',
    no: '"Light! Light fills a room and weighs nothing."' },
];

const riddle = () => RIDDLES[Math.floor(Math.random() * RIDDLES.length)];

// What the client should draw: the sky's own shorthand. Weather key plus both phase
// indices, so the rain, the fog and the two moons match the prose on screen.
const skyTag = day => {
  const s = sky(day), v = moons(day).v, l = moons(day).l;
  return { w: s.w.k, v: v.i, l: l.i };
};

// -- daily jobs (the board by the shrine) -------------------------------------
// Three chores a day, paid per rank. The tracker rides on the player and resets with
// the date, so a hero who logs in at noon still sees what they did this morning.
const tasks = (p, day) => (p.tk && p.tk.d === day) ? p.tk : (p.tk = { d: day, k: 0, f: 0, g: 0, c: 0 });

const jobs = l => [
  { text: `Bring down ${4 + l} beasts in the Dark Forest.`, need: 4 + l, val: t => t.k,
    g: Math.round(12 * Math.pow(1.75, l - 1) * 3), x: Math.round(8 * Math.pow(2.2, l - 1) * 1.5) },
  { text: `Take ${6 + l} forest fights before dark.`, need: 6 + l, val: t => t.f,
    g: Math.round(12 * Math.pow(1.75, l - 1) * 1.5), x: Math.round(8 * Math.pow(2.2, l - 1) * 2) },
  { text: `Carry ${25 * l} gold out of the forest.`, need: 25 * l, val: t => t.g,
    g: Math.round(12 * Math.pow(1.75, l - 1) * 2), x: Math.round(8 * Math.pow(2.2, l - 1)) },
];

// -- the apothecary's shelf ---------------------------------------------------
const POTIONS = [
  { k: 'H', id: 'pot', n: 'Healing draught', c: 100, d: 'Half your max HP, here or mid-fight.' },
  { k: 'V', id: 'vig', n: 'Elixir of vigour', c: 200, d: 'One more forest fight today.' },
  { k: 'W', id: 'whet', n: 'Whetstone', c: 90, d: '+25% attack for eight rounds.' },
];
// He charges more as you climb: the same draught is worth more to a hero at rank 9.
const potionPrice = (it, l) => Math.max(20, Math.round(it.c * (1 + (Math.max(1, l) - 1) * 0.12)));

// -- arm wrestling in the tavern ---------------------------------------------
// He is a village regular, not a monster: his strength tracks yours, with a thin edge
// to the player so a night of wagers drifts slowly upward instead of draining a purse.
const wrestle = (atk, rnd = Math.random) => {
  const mine = atk * (0.87 + rnd() * 0.55), his = atk * (0.85 + rnd() * 0.55);
  return { win: mine > his, mine, his };
};

module.exports = {
  MOONS, PHASES, WEATHER, LOT, RIDDLES, POTIONS,
  dayNum, phaseOf, moons, weather, sky, skyLine, skyEffect, skyTag,
  lottery, lotTickets, lotBuy, lotDraw,
  bounty, bloodPrice, bloodFloor, bloodOffer,
  riddle, tasks, jobs, potionPrice, wrestle,
};
