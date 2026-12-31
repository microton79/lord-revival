require('./_tmpworld')('fuzz');
// Random-walk test: press random menu keys everywhere (and type into prompts) and watch for crashes and wide screens.
const { Session } = require('../game');
const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
const seeds = +process.argv[2] || 3, steps = +process.argv[3] || 4000;
let crashes = 0, maxw = 0, widest = '', titles = new Set(), total = 0;
const wid = t => Math.max(...t.split('\r\n').map(l => [...l].length));
for (let seed = 0; seed < seeds; seed++) {
  let buf = ''; const s = new Session(t => { buf += t; }, () => {});
  for (const l of ['fuzz' + seed, 'secretpw', 'secretpw']) s.input(l + '\r');
  const P = s.P; P.l = 1 + seed * 4;
  for (let i = 0; i < steps; i++) {
    try {
      if (i % 25 === 0) { P.gold = Math.max(P.gold, 50000); P.ff = Math.max(P.ff, 20); P.pf = 3; if (P.hp < 20) P.hp = 20; P.dr = Math.min(P.dr || 0, 50); P.hp = Math.min(P.hp, 5000); }
      buf = '';
      if (s.mode === 'line') s.input(['', '5', 'hello', '99999999', 'x'][Math.floor(Math.random() * 5)] + '\r');
      else {
        const opts = s.opts.filter(o => !/Leave the realm/.test(o[1]));
        if (!opts.length) { s.town(); continue; }
        s.input(opts[Math.floor(Math.random() * opts.length)][0]);
      }
      const t = strip(buf.slice(buf.lastIndexOf('\x1b[2J'))); total++;
      const tm = /^(.+)\r\n-{3,}/m.exec(t); const title = tm ? tm[1].trim() : ''; if (title) titles.add(title.replace(/\d+/g, '#'));
      const w = wid(t); if (w > maxw) { maxw = w; widest = t.split('\r\n').filter(l => [...l].length === w)[0].trim(); }
      if (!/^\x1b?\[?/.test(t) && t.length === 0) throw new Error('empty screen');
    } catch (e) { crashes++; console.log('CRASH at step', i, 'seed', seed, e.stack.split('\n').slice(0, 3).join(' | ')); s.town(); }
  }
  s.close();
}
console.log(`fuzz: ${seeds} players x ${steps} steps = ${total} screens | crashes ${crashes} | max width ${maxw} | distinct screens ${titles.size}`);
if (maxw > 80) console.log('widest line:', widest);
process.exit(crashes ? 1 : 0);
