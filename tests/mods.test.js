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


// ---- daily jobs ------------------------------------------------------------
const day = '2026-05-06';
const p1 = { tk: { d: day, k: 2, f: 3, g: 40, c: 0 } };
const jt = MOD.tasks(p1, day);
ok('the tracker keeps today\'s work', jt.k === 2 && jt.f === 3 && jt.g === 40);
const fresh = MOD.tasks(p1, '2026-05-07');
ok('a new day resets the tracker', fresh.k === 0 && fresh.f === 0 && fresh.c === 0 && p1.tk.d === '2026-05-07');
ok('three jobs are offered', MOD.jobs(1).length === 3 && MOD.jobs(1).every(j => j.need > 0 && j.g > 0 && j.x > 0));
ok('job needs grow with rank', MOD.jobs(6)[0].need > MOD.jobs(1)[0].need && MOD.jobs(6)[2].need > MOD.jobs(1)[2].need);
ok('job pay grows with rank', MOD.jobs(6)[0].g > MOD.jobs(1)[0].g);

// ---- apothecary ------------------------------------------------------------
ok('three wares on the shelf', MOD.POTIONS.length === 3 && MOD.POTIONS.every(p => p.k.length === 1 && p.c >= 20));
ok('wares cost more at higher rank', MOD.potionPrice(MOD.POTIONS[0], 9) > MOD.potionPrice(MOD.POTIONS[0], 1));
ok('a draught never costs less than 20', MOD.potionPrice({ c: 10 }, 1) === 20);

// ---- arm wrestling ---------------------------------------------------------
let n = 0;
const seq = (...v) => () => v[Math.min(n++, v.length - 1)];
n = 0; ok('a lucky grip wins', MOD.wrestle(100, seq(0.99, 0.01)).win === true);
n = 0; ok('a weak grip loses', MOD.wrestle(100, seq(0.01, 0.99)).win === false);
const w1 = MOD.wrestle(100, seq(0.5, 0.5));
ok('both sides roll near the hero\'s own strength', Math.abs(w1.mine - 114.5) < 0.01 && Math.abs(w1.his - 112.5) < 0.01, `${w1.mine.toFixed(1)} vs ${w1.his.toFixed(1)}`);

// ---- in game: board, apothecary, wager -------------------------------------
P.tk = { d: today, k: 0, f: 0, g: 0, c: 0 }; P.ff = 5;
buf = ''; s.hunt(); s.combat = null;
ok('a forest hunt counts toward the jobs', P.tk.f === 1);
const kg = P.tk.g;
buf = ''; s.fwin({ n: 'Test Rat', g: 50, x: 10 });
ok('a kill counts toward the jobs', P.tk.k === 1 && P.tk.g > kg, `kills ${P.tk.k}, ${P.tk.g} gold banked`);
P.tk = { d: today, k: 99, f: 99, g: 9999, c: 0 };
const g0b = P.gold;
buf = ''; s.tasksScr(); t = scr();
ok('the board lists three finished jobs', /Job 1:/.test(t) && /Job 2:/.test(t) && /Job 3:/.test(t) && /\[1\]/.test(t));
buf = ''; s.taskClaim(0);
ok('claiming a job pays out', P.gold === g0b + MOD.jobs(P.l)[0].g, `+${P.gold - g0b}`);
ok('a job is only paid once', (() => { const b = P.gold; s.taskClaim(0); return P.gold === b; })());

P.gold = 5000;
buf = ''; s.apothecary(); t = scr();
ok('the apothecary shows the shelf and prices', /Healing draught/.test(t) && /\[H\]/.test(t));
const price = MOD.potionPrice(MOD.POTIONS[0], P.l);
t = key('h');
ok('buying a draught costs gold and stocks it', P.gold === 5000 - price && P.inv.pot === 1, 'gold ' + P.gold);
P.hp = 10;
t = key('d');
ok('drinking it heals half your max HP', P.hp === 10 + Math.round(B.mhp(P) * 0.5), 'hp ' + P.hp);
ok('the draught is gone once drunk', !P.inv.pot);
const ff0 = P.ff;
t = key('v'); t = key('e');
ok('an elixir of vigour grants a forest fight', P.ff === ff0 + 1);
t = key('w'); t = key('s');
ok('a whetstone hones the weapon', !!P.bf && P.bf.atk === 1.25 && P.bf.r === 8);

// the draught also shows up mid-fight
P.inv.pot = 1;
buf = ''; s.fight({ n: 'Test Rat', hp: 50, max: 50, atk: 3, g: 10, x: 5, def: 0 }, 'forest', () => {}, () => {});
ok('a draught can be drunk in combat', /Drink a healing draught/.test(scr()));
s.combat = null; delete P.inv.pot;

const g1 = P.gold;
buf = ''; s.armGo(100);
ok('a wager moves the purse by exactly the bet', Math.abs(P.gold - g1) === 100, `${g1} -> ${P.gold}`);
ok('the wager screen offers another round', /Wrestle again/.test(scr()));

console.log(fails ? `\n${fails} FAILED` : '\nall mod tests passed');
process.exit(fails ? 1 : 0);
