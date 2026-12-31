'use strict';
// Balance simulation: bots play with the REAL formulas exported by ../game.js.
// Usage: node sim/balance-sim.js [bots] [days]
const { _balance: B } = require('../game');
const { mhp, att, def, mon, healPrice, WEAP, ARM, NEED, DRAGON, MOUNTS, MERCS, mercPrice } = B;
const USE_MERC = process.env.MERC === '1'; // bots that hire Kess Ironfist (fighter) every morning for forest fights
const USE_MOUNTS = process.env.MOUNTS === '1'; // bots that buy and feed the best mount they can afford
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), rf = () => 0.7 + Math.random() * 0.6;
const fight = (p, m, forest) => {
  while (true) {
    m.hp -= Math.round(att(p) * rf() * (p.fed ? MOUNTS[p.mt - 1].atk : 1));
    if (m.hp <= 0) return true;
    const c = forest && p.merc && p.merc.hp > 0 ? p.merc : null;
    if (c) { m.hp -= Math.round(att(p) * MERCS[c.i].share * rf()); if (m.hp <= 0) return true; }
    if (c && Math.random() < MERCS[c.i].tc) { c.hp = Math.max(0, c.hp - Math.max(1, Math.round(m.atk * 100 / (100 + def(p) * MERCS[c.i].def) * rf()))); continue; }
    p.hp -= Math.max(1, Math.round(m.atk * 100 / (100 + def(p)) * rf()));
    if (p.hp <= 0) { p.hp = 0; return false; }
  }
};
const winProb = p => { let w = 0; for (let i = 0; i < 40; i++) if (fight({ ...p, hp: mhp(p) }, { ...DRAGON })) w++; return w / 40; };
const die = p => { p.gold = 0; p.x = Math.floor(p.x * 0.9); p.hp = Math.max(1, Math.ceil(mhp(p) * 0.25)); };

function play(days, healBelow) {
  const p = { l: 1, x: 0, hp: 20, gold: 100, bank: 0, w: 0, a: 0, dk: 0, hpb: 0 }, st = { reach: {}, deaths: 0, firstKill: null, days };
  for (let day = 1; day <= days; day++) {
    p.hp = mhp(p); p.gold += p.bank + Math.floor(p.bank * 0.03); p.bank = 0; p.fed = false; let extraFights = 0;
    if (USE_MOUNTS) { // buy the next mount when the bank holds 1.5x its price, then feed every morning
      const next = MOUNTS[(p.mt || 0)]; if (next && p.gold >= next.c * 1.5) { p.gold -= next.c - (p.mt ? Math.round(MOUNTS[p.mt - 1].c * 0.75) : 0); p.mt = (p.mt || 0) + 1; }
      if (p.mt) { const m = MOUNTS[p.mt - 1], cost = m.feed * p.l; if (p.gold >= cost) { p.gold -= cost; p.fed = true; extraFights = m.ff; } }
    }
    for (let k = 0; k < 4; k++) { // shopping: best attack/defense per gold, keep a healing reserve
      const reserve = healPrice(p.l) * mhp(p) * 0.5;
      const wc = p.w < 6 ? WEAP[p.w + 1][2] - WEAP[p.w][2] / 2 : Infinity, ac = p.a < 6 ? ARM[p.a + 1][2] - ARM[p.a][2] / 2 : Infinity;
      const pickW = ac === Infinity ? true : wc === Infinity ? false : wc / (WEAP[p.w + 1][1] - WEAP[p.w][1]) <= ac / (ARM[p.a + 1][1] - ARM[p.a][1]), c = pickW ? wc : ac;
      if (c !== Infinity && p.gold - c >= reserve) { p.gold -= c; if (pickW) p.w++; else p.a++; }
    }
    { const keep = healPrice(p.l) * mhp(p); if (p.gold > keep) { p.bank += p.gold - keep; p.gold = keep; } } // bank the rest
    p.merc = null;
    if (USE_MERC) { const mm = MERCS[0], pr = mercPrice(p.l, mm); if (p.gold >= pr * 2) { p.gold -= pr; const max = Math.max(5, Math.round(mhp(p) * mm.hp)); p.merc = { i: 0, hp: max, max }; } }
    if (p.l < 12 && p.x >= NEED[p.l - 1]) { if (fight(p, mon(p.l + 1, 1.25))) { p.l++; p.hp = mhp(p); st.reach[p.l] = st.reach[p.l] || day; } else p.hp = 1; }
    for (let i = 0; i < 20 + extraFights; i++) {
      if (p.hp < mhp(p) * healBelow) { const cost = (mhp(p) - p.hp) * healPrice(p.l); if (p.gold < cost) { const t = Math.min(p.bank, cost - p.gold); p.gold += t; p.bank -= t; } if (p.gold >= cost) { p.gold -= cost; p.hp = mhp(p); } else if (healBelow > 0.3) break; }
      if (p.l >= 12 && p.hp >= mhp(p) * 0.9 && winProb(p) >= 0.8) { if (fight(p, { ...DRAGON })) { st.firstKill = day; return st; } st.deaths++; die(p); continue; }
      const m = mon(Math.max(1, Math.min(12, p.l + R(-1, 1))));
      if (fight(p, m, true)) { p.gold += m.g; p.x += m.x; } else { st.deaths++; die(p); }
    }
    p.bank += p.gold; p.gold = 0;
  }
  return st;
}
const q = (a, f) => { a = a.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * f))] : '-'; };
const N = +process.argv[2] || 300, DAYS = +process.argv[3] || 100;
for (const [label, hb] of [['careful bot (heals below 45% HP)', 0.45], ['reckless bot (heals below 20% HP)', 0.2]]) {
  const res = Array.from({ length: N }, () => play(DAYS, hb)), k = res.map(r => r.firstKill);
  const row = L => `L${L}: day ${q(res.map(r => r.reach[L]), .1)}/${q(res.map(r => r.reach[L]), .5)}/${q(res.map(r => r.reach[L]), .9)}`;
  const within = d => (k.filter(x => x && x <= d).length / N * 100).toFixed(0) + '%';
  const dpd = res.reduce((s, r) => s + r.deaths / (r.firstKill || DAYS) * 30, 0) / N;
  console.log(`${label}, ${N} bots`);
  console.log(`  ${[3, 5, 7, 10, 12].map(row).join(' | ')}   (day p10/p50/p90)`);
  console.log(`  dragon kill day p10/p50/p90 = ${q(k, .1)}/${q(k, .5)}/${q(k, .9)} | within 21d ${within(21)}, 28d ${within(28)}, 42d ${within(42)} | deaths per 30 days: ${dpd.toFixed(1)}`);
}
