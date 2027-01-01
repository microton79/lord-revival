require('./_tmpworld')('ffreset');
const { Session } = require('../game');
const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
const ok = (cond, what) => { if (!cond) { console.log('FAIL ' + what); process.exit(1); } console.log('ok   ' + what); };
let buf = ''; const s = new Session(t => { buf += t; }, () => {});
s.input('clocky\r'); s.input('tstpw123\r'); s.input('tstpw123\r');
const scr = () => strip(buf.slice(buf.lastIndexOf('\x1b[2J')));
buf = '';
const P = s.P, MIN = 60e3;
P.day = new Date().toLocaleDateString('sv'); P.l = 5; P.hp = 5000; P.gold = 500;

// forest turns come back on a five-minute clock instead of at midnight
P.ff = 20; P.ffAt = Date.now() - 9 * MIN;
ok(s.ffTick() === 0 && Date.now() - P.ffAt < 1000, 'a full pool refills nothing and lets the clock ride');

P.ff = 0; P.ffAt = Date.now() - 1000;
buf = ''; s.forest();
let t = scr();
ok(/Forest fights left: 0 — refills in 4:5\d/.test(t), 'an empty pool counts the refill down in m:ss');
ok(/too tired to hunt\. Your strength returns in 4:5\d/.test(t), 'an empty pool explains the wait');
ok(!/\[L\] Look for something to kill/.test(t), 'no hunt offered while the pool is empty');

P.ff = 3; P.ffAt = Date.now() - 4 * MIN - 50e3;
ok(s.ffTick() === 0 && P.ff === 3, 'four minutes in, nothing has come back yet');

P.ffAt = Date.now() - 5 * MIN - 1;
const back = s.ffTick();
ok(back === 17 && P.ff === 20 && Date.now() - P.ffAt < 1000, `five minutes on, the pool is back (${back} fights)`);

P.ff = 2; P.ffAt = Date.now() - 6 * MIN;
buf = ''; s.town(); t = scr();
ok(/The forest calls again — 18 fights restored\./.test(t), 'town announces the refill instead of sneaking it in');

P.ff = 20; P.ffAt = Date.now();
s.hunt();
ok(P.ff === 19 && Date.now() - P.ffAt < 1000, 'a hunt spends one turn and starts the clock');

P.ff = 0; P.ffAt = 0; s.newDay();
ok(P.ff === 20 && Date.now() - P.ffAt < 1000, 'a new day still hands out the full pool');
console.log('all forest-turn tests passed');
process.exit(0);
