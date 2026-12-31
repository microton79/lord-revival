require('./_tmpworld')('merc');
const { Session, _balance: B } = require('../game');
const ART = require('../art');
const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
let buf = ''; const s = new Session(t => { buf += t; }, () => {});
s.input('hirer\r'); s.input('secretpw\r'); s.input('secretpw\r');
const scr = () => strip(buf.slice(buf.lastIndexOf('\x1b[2J')));
const wid = t => Math.max(...t.split('\r\n').map(l => [...l].length));
const key = k => { buf = ''; s.input(k); return scr(); };
const P = s.P; let maxw = 0; const W = t => { maxw = Math.max(maxw, wid(t)); return t; };
const real = Math.random, rnd = v => { Math.random = () => v; }, un = () => { Math.random = real; };
const day = new Date().toLocaleDateString('sv'); P.day = day; P.l = 5; P.hp = 3000; P.gold = 5000; P.ff = 20;
let t = W(scr()); console.log('town offers the camp:', /\[R\] Mercenary Camp/.test(t));
t = W(key('r')); console.log('--- camp (rows ' + t.split('\r\n').length + ')\n' + t.split('\r\n').slice(3, 18).join('\n'));
t = W(key('h')); console.log('--- hire list\n' + t.split('\r\n').slice(3, 14).join('\n')); console.log('prices at level 5:', B.MERCS.map(m => B.mercPrice(5, m)).join(', '));
// too poor for everything but the cheapest
P.gold = 500; s.camp(); t = key('h'); console.log('with 500 gold only affordable ones are offered:', /Hire Kess/.test(t) && !/Hire Grum/.test(t));
P.gold = 5000; s.campHire(); const g0 = P.gold; t = W(key('1')); console.log('hired Kess: paid', g0 - P.gold, '| merc', JSON.stringify(P.merc));
t = W(key('b')); console.log('camp offers no second hire:', !/Hire a mercenary/.test(t), '| status line shows companion:', /Companion: Kess Ironfist/.test(t));

// fight in the forest: the companion strikes and soaks hits
const dummy = (extra = {}) => ({ n: 'Dummy', hp: 400, atk: 30, g: 0, x: 0, art: ART.mon(1), ...extra });
P.merc.hp = P.merc.max; s.fight(dummy(), 'forest', () => {}, () => {}); t = W(scr());
console.log('companion bar + intro in fight:', /Kess Ironfist\s+[#.]{20}/.test(t), /fights at your side/.test(t));
let strikes = 0, soaked = 0, rounds = 0; P.hp = 100000;
for (let i = 0; i < 3000; i++) { P.merc.hp = P.merc.max; s.combat = null; s.fight(dummy({ hp: 1e9 }), 'forest', () => {}, () => {}); t = key('a'); rounds++; if (/Kess Ironfist strikes for/.test(t)) strikes++; if (/hits Kess Ironfist/.test(t)) soaked++; }
console.log(`over ${rounds} rounds: companion struck ${(strikes / rounds * 100).toFixed(0)}% | monster went for the companion ${(soaked / rounds * 100).toFixed(0)}% (tc 35%)`);
// the companion falls and stops fighting
s.combat = null; P.merc.hp = 1; s.fight(dummy({ hp: 1e9, atk: 500 }), 'forest', () => {}, () => {}); let fell = false; rnd(0.1); for (let i = 0; i < 6 && !fell; i++) { t = key('a'); fell = /Kess Ironfist falls!/.test(t); } un();
console.log('companion falls:', fell, '| hp', P.merc.hp); t = key('a'); console.log('a fallen companion no longer strikes:', !/Kess Ironfist strikes/.test(t));
// heal at the camp
s.combat = null; s.camp(); t = scr(); const cost = (P.merc.max - P.merc.hp) * B.mercHeal(P.l); console.log('camp offers healing:', new RegExp('Heal Kess Ironfist \\(' + cost.toLocaleString('en-US')).test(t)); const g1 = P.gold; key('c'); console.log('healed: paid', g1 - P.gold, '(expected', cost + ') | hp', P.merc.hp + '/' + P.merc.max);
P.merc.hp = 3; P.gold = 1; s.camp(); t = key('c'); console.log('too poor to heal:', /No coin, no stitches/.test(t));

// healer mercenary mends the weakest of you
s.combat = null; P.merc = { i: 3, hp: 5, max: 40, day }; P.hp = 3000; s.fight(dummy({ hp: 1e9, atk: 1 }), 'forest', () => {}, () => {}); rnd(0.9); t = key('a'); un();
console.log('healer acts (companion is weaker, so she heals herself):', /Odalys tends to her own wounds/.test(t), '| hp now', P.merc.hp); P.merc = null;

// companions stay home in master duels, ambushes and the dragon fight
P.merc = { i: 0, hp: 50, max: 50, day }; for (const kind of ['master', 'dragon', 'player']) { s.combat = null; s.fight(dummy({ hp: 1e9 }), kind, () => {}, () => {}); t = key('a'); console.log(kind + ' fight without companion:', !/Kess/.test(t.split('\r\n').filter(l => !/Companion:/.test(l)).join(''))); }
// new day ends the contract
s.combat = null; P.day = '2000-01-01'; s.town(); console.log('new day ends the contract:', P.merc);
console.log('max width:', maxw);
process.exit(0);
