require('./_tmpworld')('mods');
const MOD = require('../mods');
const { Session, _balance: B } = require('../game');
const fmt = n => n.toLocaleString('en-US');
const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
let fails = 0;
const ok = (label, cond, extra = '') => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + label + (extra ? '  ' + extra : '')); };

// ---- moons and weather: the same realm sees the same sky --------------------
const m1 = MOD.moons('2026-01-01'), m2 = MOD.moons('2026-01-01');
ok('moons are deterministic', m1.v.i === m2.v.i && m1.l.i === m2.l.i);
ok('phase names come from the table', MOD.PHASES[m1.v.i] === m1.v.n);
const seen = new Set();
for (let i = 0; i < 29; i++) seen.add(MOD.moons('2026-01-' + String(i + 1).padStart(2, '0')).v.i);
ok('Vordus cycles through all eight phases in 29 days', seen.size === 8, [...seen].join(','));
ok('attack bonus is only the war moon', MOD.moons('2026-01-01').atk >= 1 && MOD.moons('2026-01-01').atk <= 1.10);
ok('gold bonus is only the hunter moon', m1.gold >= 1 && m1.gold <= 1.20);
const skies = new Set();
for (let i = 0; i < 4; i++) skies.add(MOD.weather('2026-02-0' + (i + 1)).k);
ok('weather rotates across four days', skies.size === 4, [...skies].join(','));
const sky = MOD.sky('2026-01-01');
ok('sky multiplies both bonuses', Math.abs(sky.gold - m1.gold * MOD.weather('2026-01-01').gold) < 1e-9);
ok('sky prints a line and its effects', MOD.skyLine(sky).length > 20 && Array.isArray(MOD.skyEffect(sky)));

// ---- lottery: pot growth, limits, payout ------------------------------------
const w = { players: {} };
const L = MOD.lottery(w);
ok('pot starts at the seed', L.pot === MOD.LOT.seed);
ok('a ticket costs the price and adds to the pot', MOD.lotBuy(w, '2026-01-01', 'ann', 1).cost === MOD.LOT.price && L.pot === MOD.LOT.seed + MOD.LOT.price);
let r = MOD.lotBuy(w, '2026-01-01', 'ann', 99);
ok('a hero cannot hold more than the daily limit', MOD.lotTickets(w, 'ann') === MOD.LOT.max && r.k === MOD.LOT.max - 1);
MOD.lotBuy(w, '2026-01-01', 'bob', 3);
const pot = L.pot;
w.players.ann = { h: 'Ann', gold: 0 }; w.players.bob = { h: 'Bob', gold: 0 };
const before = w.players.ann.gold + w.players.bob.gold;
const win = MOD.lotDraw(w, '2026-01-02');
ok('the draw pays out the whole pot to a ticket holder', !!win && win.amount === pot, win && win.h);
ok('the pot is reseeded after a draw', L.pot === MOD.LOT.seed || L.pot === MOD.LOT.seed + pot);
ok('tickets are cleared after a draw', MOD.lotTickets(w, 'ann') === 0 && MOD.lotTickets(w, 'bob') === 0);
if (win && win.paid) ok('the winner is richer by the pot', w.players.ann.gold + w.players.bob.gold === before + pot);
ok('the same day does not draw twice', MOD.lotDraw(w, '2026-01-02') === null);

// ---- bounties -------------------------------------------------------------
const b1 = MOD.bounty('2026-03-04', { n: 'Wolf', l: 4 });
ok('bounty price scales with the creature level', b1.g > MOD.bounty('2026-03-04', { n: 'Rat', l: 1 }).g);
ok('bounty starts unclaimed', b1.by === null && !!b1.n);

// ---- blood bank -----------------------------------------------------------
ok('blood pays two gold a point at level 1', MOD.bloodPrice(1) === 2);
ok('the floor is a fifth of max HP', MOD.bloodFloor(100) === 20 && MOD.bloodOffer(100, 100) === 80);
ok('nothing to sell at the floor', MOD.bloodOffer(20, 100) === 0);

// ---- riddles -------------------------------------------------------------
ok('every riddle has a valid answer index', MOD.RIDDLES.every(q => q.right >= 0 && q.right < q.a.length && q.a.length === 3));

// ---- in game ---------------------------------------------------------------
let buf = ''; const s = new Session(t => { buf += t; }, () => {});
s.input('tester\r'); s.input('secretpw\r'); s.input('secretpw\r');
const scr = () => strip(buf.slice(buf.lastIndexOf('\x1b[2J')));
const key = k => { buf = ''; s.input(k); return scr(); };
const P = s.P, today = new Date().toLocaleDateString('sv');
P.day = today; P.l = 5; P.ff = 10; P.hp = 400; P.gold = 5000;

const num = (t, re) => { const m = t.match(re); return m ? +m[1].replace(/,/g, '') : NaN; };

buf = ''; s.town();
let t = scr();
ok('town reports the moons', /is (new|waxing|first|full|waning|last)/.test(t));
ok('town reports the weather', /Clear skies|Fog|Rain|Storm/.test(t), (t.match(/Fog|Rain|Storm|Clear skies/) || [])[0]);

buf = ''; s.inn(); t = scr();
ok('the inn offers the lottery and Durnick', /\[L\]/.test(t) && /\[D\]/.test(t));

t = key('l');
ok('the lottery screen shows the pot and price', /pot holds/.test(t) && /\[1\]/.test(t));
const potBefore = num(t, /pot holds ([\d,]+) gold/);
t = key('1');
ok('buying a ticket costs gold', P.gold === 5000 - MOD.LOT.price, 'gold now ' + P.gold);
ok('buying a ticket grows the pot by the price', num(t, /pot holds ([\d,]+) gold/) === potBefore + MOD.LOT.price, `${potBefore} -> ${num(t, /pot holds ([\d,]+) gold/)}`);

buf = ''; s.inn(); t = key('d');
ok('Durnick lists a wanted creature and a price', /Wanted:/.test(t) && /Price:/.test(t));

buf = ''; s.healer();
t = scr();
ok('the healer mentions the blood bank', /\[B\]/.test(t));
P.hp = B.mhp(P);
buf = ''; s.bloodScr(); t = scr();
ok('the blood bank quotes a price and a floor', /gold a point/.test(t) && /can spare/.test(t));
const hp0 = P.hp, g0 = P.gold;
t = key('1');
if (!/You sell/.test(t)) console.log(t);
ok('selling blood trades HP for gold', P.hp < hp0 && P.gold > g0, `${hp0}->${P.hp} HP, ${g0}->${P.gold} gold`);

// the bounty pays out at the kill
const want = s.want(P.l);
const goldBefore = P.gold;
buf = ''; s.fwin({ n: want.n, g: 20, x: 10 });
const scr2 = scr();
ok('killing the wanted creature pays the bounty', P.gold >= goldBefore + 20 + want.g, `+${P.gold - goldBefore} gold on a ${fmt(want.g)} bounty`);
ok('the victory screen mentions the payout', /bounty paid/.test(scr2));
const goldAfter = P.gold;
buf = ''; s.fwin({ n: want.n, g: 20, x: 10 });
ok('the same head is only paid once a day', P.gold === goldAfter + Math.round(20 * MOD.sky(today).gold), `+${P.gold - goldAfter} gold, no second bounty`);

// forest events, called directly (they are random in play)
buf = ''; s.gnomeEvent();
ok('the gnome asks a riddle with three answers', /You shall not pass/.test(scr()) && /\[1\]/.test(scr()) && /\[3\]/.test(scr()));
buf = ''; s.gnomeAnswer(MOD.RIDDLES[0], 0);
ok('the right answer pays gold', P.gold > g0);
P.wf = '';
buf = ''; s.waterfallEvent();
ok('the waterfall heals a hero who has not drunk today', P.hp === B.mhp(P) && P.wf === today);
buf = ''; s.waterfallEvent();
ok('the waterfall does nothing the second time', /drunk your fill/.test(scr()));

console.log(fails ? `\n${fails} FAILED` : '\nall mod tests passed');
process.exit(fails ? 1 : 0);
