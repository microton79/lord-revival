require('./_tmpworld')('stables');
const { Session, _balance: B } = require('../game');
const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
let buf = ''; const s = new Session(t => { buf += t; }, () => {});
s.input('rider\r'); s.input('secretpw\r'); s.input('secretpw\r');
const scr = () => strip(buf.slice(buf.lastIndexOf('\x1b[2J')));
const wid = t => Math.max(...t.split('\r\n').map(l => [...l].length));
const key = k => { buf = ''; s.input(k); return scr(); };
const P = s.P; let maxw = 0; const W = t => { maxw = Math.max(maxw, wid(t)); return t; };
const today = new Date().toLocaleDateString('sv'); P.day = today; P.l = 5; P.ff = 10; P.hp = 5000; P.gold = 700;
let t = W(scr()); console.log('town has the Stables:', /\[S\] The Stables/.test(t));
t = W(key('s')); console.log('--- stables (rows ' + t.split('\r\n').length + ')\n' + t.split('\r\n').slice(3).join('\n'));
t = W(key('b')); console.log('--- for sale\n' + t.split('\r\n').slice(3, 20).join('\n'));
console.log('only the affordable mount is offered:', /Buy the Marsh Pony/.test(t) && !/Buy the Hill Courser/.test(t));
t = W(key('1')); console.log('bought pony: gold', P.gold, 'mt', P.mt, 'fed?', P.mf === today);
// hungry mount: no bonus, a hint in the fight log
const real = Math.random; Math.random = () => 0.5;
const dmg = () => { s.combat = null; s.P.hp = 5000; s.fight({ n: 'Dummy', hp: 999999, atk: 1, g: 0, x: 0, art: require('../art').mon(1) }, 'forest', () => {}, () => {}); const x = key('a'); s.combat = null; return +(x.match(/You hit for (\d+)/) || [])[1]; };
const base = Math.round(B.att(P)); const hungry = dmg(); const hungryMsg = /hungry and sluggish/.test(scr());
// feeding
P.gold = 1000; s.stables(); t = W(key('f')); console.log('fed pony: gold', P.gold, '| fed today', P.mf === today, '| ff', P.ff, '(pony gives no extra fight)');
const fed = dmg(); console.log(`damage per hit: base ${base}, hungry ${hungry}, fed ${fed} (expected ~x1.05 = ${Math.round(base * 1.05)}) | hungry hint ${hungryMsg}`);
Math.random = real;
// upgrade with trade-in, extra fight only once per day
P.gold = 20000; s.stableBuy(); t = key('2'); console.log('courser bought with trade-in: gold', P.gold, '(9000 - 450 = 8550 paid) mt', P.mt);
P.ff = 10; s.stables(); t = key('f'); console.log('feed courser: ff', P.ff, '(+1 on the first feeding today)', '| message', /\+1 forest fight/.test(t));
s.stableBuy(); key('3'); P.gold = 100000; s.stableBuy(); key('3'); P.gold = 100000; s.stables(); P.ff = 10; t = key('f'); console.log('destrier fed the same day: ff', P.ff, '(no second bonus after switching mounts)');
// next day: hungry again, extra fight again
P.mf = ''; P.fedDay = '2000-01-01'; P.gold = 100000; P.ff = 10; s.stables(); key('f'); console.log('next day feed: ff', P.ff);
// sell
P.gold = 0; s.stables(); t = W(key('s')); console.log('sold destrier for', P.gold, '(75% of 45000 = 33750) | mount cleared', P.mt === 0);
// too poor to feed
P.mt = 1; P.mf = ''; P.gold = 3; s.stables(); t = W(key('f')); console.log('too poor to feed:', /light purse/.test(t));
console.log('max width:', maxw);
process.exit(0);
