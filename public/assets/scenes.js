/* ============================================================================
   LORD Revival — scene painter
   Every scene is a pure function returning inner SVG markup for a 1600x900
   stage. All gradient / filter / clip ids are prefixed per scene, because two
   cross-fading layers live in the same document and would otherwise resolve
   each other's paint servers.

   House style: night palette, one strong warm light source per scene, cold
   moonlight rim, textured surfaces (ashlar, planks, cobbles), foreground
   silhouettes for depth, and a light fog band to separate planes.
   ========================================================================== */
(function () {
  'use strict';

  const N = v => Math.round(v * 10) / 10;
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let s = (seed % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const R = (r, a, b) => a + r() * (b - a);

  const COOL = 'rgba(198,216,255,';
  const MOONCOL = '#f7f0da';
  const INK = '#0e0c14';

  // ------------------------------------------------------------------ defs
  function defs(P, o = {}) {
    const moon = o.moon || MOONCOL;
    return `<defs>
  <linearGradient id="${P}sky" x1="0" y1="0" x2=".07" y2="1">
    <stop offset="0" stop-color="#04050d"/><stop offset=".34" stop-color="#0b0b20"/>
    <stop offset=".68" stop-color="#1b1530"/><stop offset="1" stop-color="#3b2130"/></linearGradient>
  <radialGradient id="${P}hglow" cx=".33" cy="1" r=".92">
    <stop offset="0" stop-color="#e08a4a" stop-opacity=".30"/>
    <stop offset=".42" stop-color="#8d3f57" stop-opacity=".11"/>
    <stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <radialGradient id="${P}halo">
    <stop offset="0" stop-color="${moon}" stop-opacity=".60"/>
    <stop offset=".36" stop-color="#d6dfff" stop-opacity=".16"/>
    <stop offset="1" stop-color="#cfd9ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="${P}mglow">
    <stop offset="0" stop-color="#fff6de" stop-opacity=".17"/>
    <stop offset=".44" stop-color="#dfe4ff" stop-opacity=".07"/>
    <stop offset="1" stop-color="#cfd9ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="${P}warm">
    <stop offset="0" stop-color="#ffe0ab" stop-opacity=".90"/>
    <stop offset=".30" stop-color="#ffa74f" stop-opacity=".34"/>
    <stop offset="1" stop-color="#ff7a1f" stop-opacity="0"/></radialGradient>
  <radialGradient id="${P}cool">
    <stop offset="0" stop-color="#d3e2ff" stop-opacity=".55"/>
    <stop offset="1" stop-color="#d3e2ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="${P}fire">
    <stop offset="0" stop-color="#fff6d8" stop-opacity="1"/>
    <stop offset=".22" stop-color="#ffd166" stop-opacity=".95"/>
    <stop offset=".55" stop-color="#ff7a1f" stop-opacity=".55"/>
    <stop offset="1" stop-color="#b02a06" stop-opacity="0"/></radialGradient>
  <linearGradient id="${P}soot" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#08060b"/><stop offset=".34" stop-color="#0d0a0d"/>
    <stop offset=".68" stop-color="#22140f"/><stop offset="1" stop-color="#4a2311"/></linearGradient>
  <linearGradient id="${P}tvsweep" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#ff8a2e" stop-opacity=".16"/>
    <stop offset=".26" stop-color="#ff8a2e" stop-opacity=".05"/>
    <stop offset=".46" stop-color="#000000" stop-opacity="0"/>
    <stop offset=".74" stop-color="#7f9bd8" stop-opacity=".07"/>
    <stop offset="1" stop-color="#8aa6e0" stop-opacity=".14"/></linearGradient>
  <radialGradient id="${P}embers" cx=".5" cy="1" r=".7">
    <stop offset="0" stop-color="#ffd9a0" stop-opacity=".85"/>
    <stop offset=".38" stop-color="#ff7f2a" stop-opacity=".45"/>
    <stop offset="1" stop-color="#b02a06" stop-opacity="0"/></radialGradient>
  <linearGradient id="${P}ground" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2a2138"/><stop offset=".28" stop-color="#151020"/>
    <stop offset="1" stop-color="#0d0b14"/></linearGradient>
  <linearGradient id="${P}floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1d1722"/><stop offset=".55" stop-color="#120e18"/>
    <stop offset="1" stop-color="#070609"/></linearGradient>
  <linearGradient id="${P}stone" x1="0" y1="0" x2=".1" y2="1">
    <stop offset="0" stop-color="#33313d"/><stop offset=".42" stop-color="#1e1c28"/>
    <stop offset="1" stop-color="#16141f"/></linearGradient>
  <linearGradient id="${P}wood" x1="0" y1="0" x2=".9" y2="1">
    <stop offset="0" stop-color="#4a3119"/><stop offset=".55" stop-color="#2b1a0b"/>
    <stop offset="1" stop-color="#150d05"/></linearGradient>
  <linearGradient id="${P}steel" x1="0" y1="0" x2=".25" y2="1">
    <stop offset="0" stop-color="#9aa3b4"/><stop offset=".42" stop-color="#535b6b"/>
    <stop offset="1" stop-color="#1d2028"/></linearGradient>
  <linearGradient id="${P}gold" x1="0" y1="0" x2=".4" y2="1">
    <stop offset="0" stop-color="#ffe9a8"/><stop offset=".45" stop-color="#d8a63a"/>
    <stop offset="1" stop-color="#7a5312"/></linearGradient>
  <linearGradient id="${P}beam" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity=".16"/>
    <stop offset=".55" stop-color="#ffffff" stop-opacity=".05"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
  <linearGradient id="${P}street" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffab55" stop-opacity="0"/>
    <stop offset=".5" stop-color="#ffa64d" stop-opacity=".20"/>
    <stop offset="1" stop-color="#ff7a1f" stop-opacity=".07"/></linearGradient>
  <linearGradient id="${P}water" x1="0" y1="0" x2=".12" y2="1">
    <stop offset="0" stop-color="#93a8d8" stop-opacity=".36"/><stop offset=".42" stop-color="#4a5680" stop-opacity=".20"/>
    <stop offset="1" stop-color="#101018" stop-opacity="0"/></linearGradient>
  <linearGradient id="${P}vgL" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#000" stop-opacity=".62"/><stop offset=".38" stop-color="#000" stop-opacity=".30"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="${P}vgR" x1="1" y1="0" x2="0" y2="0">
    <stop offset="0" stop-color="#000" stop-opacity=".60"/><stop offset=".38" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="${P}vgT" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity=".58"/><stop offset=".42" stop-color="#000" stop-opacity=".24"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <filter id="${P}blur" x="-45%" y="-140%" width="190%" height="380%"><feGaussianBlur stdDeviation="26"/></filter>
  <filter id="${P}blur2" x="-45%" y="-140%" width="190%" height="380%"><feGaussianBlur stdDeviation="8"/></filter>
  <filter id="${P}beamsoft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="52"/></filter>
  <filter id="${P}soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2.4"/></filter>
</defs>`;
  }

  // ------------------------------------------------------------------ primitives
  const rct = (x, y, w, h, fill, extra = '') =>
    `<rect x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
  const ovl = (x, y, w, h, fill, op) => rct(x, y, w, h, fill, `opacity="${op.toFixed(3)}"`);
  // continuous edge falloff: no banding, no visible seam where the darkening starts
  const vedge = (P, lw = 230, rw = 210, th = 180, op = 1) =>
    `<g opacity="${op}">${rct(-20, 0, lw, 920, `url(#${P}vgL)`)}${rct(1620 - rw, 0, rw + 20, 920, `url(#${P}vgR)`)}${rct(-20, -20, 1640, th, `url(#${P}vgT)`)}</g>`;
  const ln = (x1, y1, x2, y2, stroke, w = 1.6, op = 1) =>
    `<path d="M${N(x1)} ${N(y1)} L${N(x2)} ${N(y2)}" stroke="${stroke}" stroke-width="${N(w)}" opacity="${op}" fill="none" stroke-linecap="round"/>`;
  const circ = (x, y, r, fill, extra = '') =>
    `<circle cx="${N(x)}" cy="${N(y)}" r="${N(r)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
  const ell = (x, y, rx, ry, fill, extra = '') =>
    `<ellipse cx="${N(x)}" cy="${N(y)}" rx="${N(rx)}" ry="${N(ry)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;

  // A rain puddle: dark basin, sky reflection, two specular glints, optional lantern warm-up.
  function puddle(P, cx, cy, rx, ry, warm = 0) {
    return `<g>${ell(cx, cy + ry * .3, rx * 1.04, ry * .9, '#050409', 'opacity=".5"')}` +
      ell(cx, cy, rx, ry, '#0a0912', 'opacity=".82"') +
      ell(cx, cy + ry * .1, rx * .92, ry * .8, `url(#${P}water)`) +
      (warm ? ell(cx, cy - ry * .12, rx * .58, ry * .68, `url(#${P}warm)`, `opacity="${warm}"`) : '') +
      `<path d="M${N(cx - rx * .72)} ${N(cy - ry * .32)} q${N(rx * .3)} ${N(-ry * .24)} ${N(rx * .6)} ${N(-ry * .05)}" stroke="${COOL}.24)" stroke-width="1.4" fill="none"/>` +
      `<path d="M${N(cx - rx * .18)} ${N(cy + ry * .40)} q${N(rx * .22)} ${N(ry * .14)} ${N(rx * .46)} ${N(ry * .02)}" stroke="rgba(255,255,255,.10)" stroke-width="1.1" fill="none"/>` +
      `</g>`;
  }

  // ---------------------------------------------------------------- surfaces
  // Coursed ashlar masonry: block tone jitter, mortar joints, top rim / base AO.
  function ashlar(x, y, w, h, seed, o = {}) {
    const r = rng(seed), rowH = o.rowH || 34, base = o.base || '#272534', line = o.line || '#12101a';
    let s = rct(x, y, w, h, base);
    for (let row = 0, yy = y; yy < y + h - 1; yy += rowH, row++) {
      let xx = x - (row % 2 ? rowH * 1.05 : 0) - R(r, 0, rowH * 0.8);
      while (xx < x + w) {
        const bw = R(r, rowH * 2.2, rowH * 4.4);
        const x0 = Math.max(x, xx), x1 = Math.min(x + w, xx + bw - 2);
        if (x1 - x0 > 5) {
          const k = R(r, -0.14, 0.13);
          s += ovl(x0, yy + 1, x1 - x0, Math.min(rowH - 3, y + h - yy - 2), k > 0 ? '#ffffff' : '#000000', Math.abs(k));
          s += ln(x0, yy + rowH - 1.4, x1, yy + rowH - 1.4, line, 1.5, 0.6);
          s += ln(x1 + 1, yy + 1, x1 + 1, yy + rowH - 1, line, 1.4, 0.45);
        }
        xx += bw;
      }
    }
    s += rct(x, y, w, 2.5, COOL + '.13)');                       // moonlight on the coping
    s += ovl(x, y + h - Math.min(70, h * 0.3), w, Math.min(70, h * 0.3), '#000', 0.28);
    return s;
  }

  // Vertical plank boarding with grain and gap shadows.
  function planks(x, y, w, h, seed, o = {}) {
    const r = rng(seed), pw = o.pw || 46, base = o.base || '#241609';
    let s = rct(x, y, w, h, base);
    for (let xx = x; xx < x + w; xx += pw) {
      const pw2 = Math.min(pw, x + w - xx);
      const k = R(r, -0.10, 0.10);
      s += ovl(xx + 1, y, pw2 - 3, h, k > 0 ? '#ffffff' : '#000000', Math.abs(k) + 0.03);
      s += ln(xx + pw2 - 1, y, xx + pw2 - 1, y + h, '#0a0603', 2, 0.8);
      if (pw2 > 22) {                                            // one grain stroke per board
        const gx = xx + R(r, 4, pw2 - 6);
        s += `<path d="M${N(gx)} ${N(y + R(r, 0, 20))} q${N(R(r, -5, 5))} ${N(h * 0.3)} ${N(R(r, -4, 4))} ${N(h * R(r, 0.4, 0.95))}" stroke="rgba(0,0,0,.28)" stroke-width="1.1" fill="none"/>`;
      }
    }
    s += ovl(x, y, w, Math.min(46, h * .18), '#000', .22);
    return s;
  }

  // Half-timbered wall: plaster field, dark posts and rails, wattle mottle.
  function timber(x, y, w, h, seed, o = {}) {
    const r = rng(seed), post = o.post || 26, field = o.field || '#2a2230';
    let s = rct(x, y, w, h, field);
    for (let i = 0, ml = o.mottle === undefined ? 80 : o.mottle; i < ml; i++) {   // plaster mottling
      const px = R(r, x, x + w), py = R(r, y, y + h), pr = R(r, 3, 15);
      s += ell(px, py, pr, pr * R(r, .5, 1.2), r() > .5 ? '#3a3145' : '#1c1724', `opacity="${R(r, .06, .18).toFixed(2)}"`);
    }
    s += ln(x, y + h * .5, x + w, y + h * .5, '#120e18', post * .5, .9);   // mid rail
    const sr = rng(seed + 991); let xx = x + post * 1.6;
    while (xx < x + w - post * 2) {
      s += ln(xx, y, xx, y + h, '#120e18', post * .55, .95);
      s += ln(xx + 2, y, xx + 2, y + h, COOL + '.06)', 1.4);
      if (sr() > .62) {                                                  // diagonal brace
        const bx = xx + R(sr, 60, 150);
        s += ln(xx, y + h, bx, y + h * .5, '#120e18', post * .42, .85);
        s += ln(xx, y + h * .5, bx, y, '#120e18', post * .42, .7);
      }
      xx += R(sr, post * 5.2, post * 8.4);
    }
    s += rct(x, y, w, post * .7, '#15101c');                     // top plate
    s += rct(x, y + h - post * .5, w, post * .5, '#0f0b14');     // sill
    s += ovl(x, y, w, h * .2, '#000', .3);
    return s;
  }

  // Cobbled ground with perspective rows converging on (cx, horizon).
  function pave(cx, yTop, yBot, halfTop, halfBot, seed, o = {}) {
    const r = rng(seed), rows = o.rows || 15, tone = o.tone || '#4a4657';
    let s = '';
    for (let i = 0; i < rows; i++) {
      const t0 = Math.pow(i / rows, 1.55), t1 = Math.pow((i + 1) / rows, 1.55);
      const y0 = yTop + (yBot - yTop) * t0, y1 = yTop + (yBot - yTop) * t1, hh = y1 - y0;
      const h0 = halfTop + (halfBot - halfTop) * Math.pow(i / rows, 1.35);
      const h1 = halfTop + (halfBot - halfTop) * Math.pow((i + 1) / rows, 1.35);
      let xx = cx - h1 - R(r, 0, hh);
      while (xx < cx + h1) {
        const sw = R(r, hh * 1.9, hh * 3.4), x0 = Math.max(cx - h1, xx), x1 = Math.min(cx + h1, xx + sw);
        if (x1 - x0 > 4) {
          const k = R(r, -0.30, 0.12), sk = Math.max(.02, Math.abs(k));
          s += ovl(x0 + 1, y0 + 1, x1 - x0 - 2, Math.max(1, hh - 2), k > 0 ? tone : '#100e18', sk * 0.55 + 0.14);
          s += `<path d="M${N(x0 + 2)} ${N(y0 + 1.6)} H${N(x1 - 2)}" stroke="${COOL}${(0.06 + 0.14 * (1 - i / rows)).toFixed(3)})" stroke-width="${N(Math.max(.7, hh * .09))}"/>`;
          s += `<path d="M${N(x0 + 3)} ${N(y1 - 1.4)} H${N(x1 - 3)}" stroke="#08060c" stroke-opacity="${(0.34 + 0.30 * (i / rows)).toFixed(2)}" stroke-width="${N(Math.max(.7, hh * .10))}"/>`;
        }
        xx += sw;
      }
    }
    return s;
  }

  // ---------------------------------------------------------------- floors
  function boardFloor(yTop, yBot, seed, base = '#1a1320') {
    const r = rng(seed); let s = rct(-20, yTop, 1640, yBot - yTop + 20, base);
    for (let y = yTop, i = 0; y < yBot; y += 16 + i * 1.6, i++) {
      const hh = 16 + i * 1.6;
      s += ovl(-20, y, 1640, hh, '#000', .10);
      s += ln(-20, y, 1620, y, '#08060c', 1.5, .75);
      for (let k = 0; k < 24; k++) {
        const xx = R(r, 0, 1600), len = R(r, 20, 120);
        s += `<path d="M${N(xx)} ${N(y + hh * .35)} q${N(len / 2)} ${N(R(r, -2, 2))} ${N(len)} ${N(R(r, -1, 1))}" stroke="rgba(255,255,255,.05)" stroke-width="1.1" fill="none"/>`;
      }
    }
    for (let x = -400; x < 2000; x += 168) s += ln(800 + (x - 800) * .82, yTop, x, yBot, '#08060c', 1.6, .55);
    s += ovl(-20, yTop, 1640, Math.min(60, (yBot - yTop) * .35), '#000', .28);
    return s;
  }

  function tileFloor(yTop, yBot, cx, cols, seed) {
    let s = rct(-20, yTop, 1640, yBot - yTop + 20, '#151219');
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const t0 = Math.pow(i / rows, 1.7), t1 = Math.pow((i + 1) / rows, 1.7);
      const y0 = yTop + (yBot - yTop) * t0, y1 = yTop + (yBot - yTop) * t1;
      const h0 = 700 * Math.pow(i / rows, 1.5) + 60, h1 = 700 * Math.pow((i + 1) / rows, 1.5) + 60;
      for (let c = 0; c < cols; c++) {
        const a0 = -1 + 2 * c / cols, a1 = -1 + 2 * (c + 1) / cols;
        const dark = (c + i) % 2 === 0;
        s += `<path d="M${N(cx + a0 * h0)} ${N(y0)} L${N(cx + a1 * h0)} ${N(y0)} L${N(cx + a1 * h1)} ${N(y1)} L${N(cx + a0 * h1)} ${N(y1)} Z" fill="${dark ? '#26222f' : '#332e3d'}" opacity="${(0.5 + 0.45 * (i / rows)).toFixed(2)}"/>`;
      }
    }
    s += ovl(-20, yTop, 1640, 60, '#000', .3);
    return s;
  }

  // ---------------------------------------------------------------- vegetation
  function pines(x0, x1, count, baseY, hMin, hMax, seed, fill, rim = '.05') {
    const r = rng(seed); let s = '';
    for (let i = 0; i < count; i++) {
      const x = R(r, x0, x1), h = R(r, hMin, hMax), base = baseY + R(r, -6, 10);
      const half = h * R(r, .17, .23), tiers = 7;
      s += rct(x - h * .012, base - h * .34, Math.max(2, h * .026), h * .34, fill);
      for (let t = 0; t < tiers; t++) {
        const f = t / tiers, apex = base - h * (.24 + .74 * f), skirt = base - h * (.44 + .74 * f) + h * .1;
        const hw = half * (1 - f * .82);
        let d = `M${N(x)} ${N(apex)} L${N(x + hw)} ${N(skirt)}`;
        for (let k = 1; k <= 6; k++) {
          const fx = hw - (2 * hw) * (k / 6), fy = skirt + (k % 2 ? -hw * .16 : hw * .07);
          d += ` L${N(x + fx)} ${N(fy)}`;
        }
        s += `<path d="${d} Z" fill="${fill}"/>`;
      }
      s += `<path d="M${N(x)} ${N(base - h * .96)} L${N(x + half * .55)} ${N(base - h * .5)}" stroke="${COOL}${rim})" stroke-width="1.5" fill="none"/>`;
    }
    return s;
  }

  function grassTufts(x0, x1, y, count, seed, fill = '#050509') {
    const r = rng(seed); let s = '';
    for (let i = 0; i < count; i++) {
      const x = R(r, x0, x1), h = R(r, 12, 34), w = R(r, 3, 7), lean = R(r, -10, 10);
      s += `<path d="M${N(x)} ${N(y)} q${N(lean * .4)} ${N(-h * .6)} ${N(lean)} ${N(-h)} q${N(w * .3)} ${N(h * .35)} ${N(-lean * .2 + w)} ${N(h * .75)} Z" fill="${fill}"/>`;
    }
    return s;
  }

  // ---------------------------------------------------------------- weather
  function fog(P, y, op = .1, w = 1500) {
    return `<g filter="url(#${P}blur)" opacity="${op}">
      <ellipse cx="800" cy="${N(y)}" rx="${N(w / 2)}" ry="52" fill="#7a86a4"/>
      <ellipse cx="${N(520)}" cy="${N(y + 18)}" rx="${N(w / 2.2)}" ry="34" fill="#93a0bd"/></g>`;
  }

  function moonG(P, x, y, rad) {
    const r = rng(hash('moon' + x + y)); let craters = '', maria = '';
    for (let i = 0; i < 3; i++) {
      maria += circ(x + R(r, -rad * .30, rad * .30), y + R(r, -rad * .30, rad * .30), R(r, rad * .22, rad * .34), '#cdbe97', `opacity="${R(r, .14, .24).toFixed(2)}"`);
    }
    for (let i = 0; i < 7; i++) {
      const cx = x + R(r, -rad * .62, rad * .62), cy = y + R(r, -rad * .62, rad * .62), cr = R(r, rad * .06, rad * .17);
      craters += circ(cx, cy, cr, '#b2a47c', `opacity="${R(r, .20, .34).toFixed(2)}"`);
      craters += circ(cx - cr * .18, cy - cr * .18, cr * .72, '#fffdf0', `opacity="${R(r, .12, .24).toFixed(2)}"`);
    }
    // The moon keeps its phase: unlit disc first, then the lit shape clipped to the limb
    // and an elliptical terminator, so a crescent night looks like a crescent night.
    const sky = (typeof window !== 'undefined' && window.LORD_SKY) || { v: 4 };
    const ph = (((sky.v | 0) % 8) + 8) % 8;
    const f = (1 - Math.cos(2 * Math.PI * ph / 8)) / 2, waxing = ph < 4;
    const rx = Math.max(0.01, rad * Math.abs(1 - 2 * f));
    const limbS = waxing ? 1 : 0, termS = f > 0.5 ? (waxing ? 1 : 0) : (waxing ? 0 : 1);
    const lit = `M ${N(x)} ${N(y - rad)} A ${N(rad)} ${N(rad)} 0 0 ${limbS} ${N(x)} ${N(y + rad)}`
      + ` A ${N(rx)} ${N(rad)} 0 0 ${termS} ${N(x)} ${N(y - rad)} Z`;
    return `<g>
      <defs><radialGradient id="${P}moong" cx="36%" cy="32%" r="78%">
        <stop offset="0%" stop-color="#fffdf4"/><stop offset="52%" stop-color="#f6efdb"/>
        <stop offset="100%" stop-color="#e2d5b2"/></radialGradient>
        <clipPath id="${P}mlit"><path d="${lit}"/></clipPath></defs>
      ${circ(x, y, rad * 7.2, `url(#${P}halo)`)}
      ${circ(x, y, rad * 2.7, `url(#${P}mglow)`)}
      ${circ(x, y, rad, '#151928')}
      <g clip-path="url(#${P}mlit)">
      ${circ(x, y, rad, `url(#${P}moong)`)}
      ${maria}${craters}
      ${circ(x, y, rad - .7, 'none', `stroke="#fffdf0" stroke-opacity=".42" stroke-width="1.5"`)}
      </g>
      ${circ(x - rad * .27, y - rad * .26, rad * .7, '#fffef9', 'opacity=".20"')}
    </g>`;
  }

  function ridge(y, amp, seed, fill, rim = .1) {
    const r = rng(seed); let d = `M-40 ${N(y + 120)}`; let x = -40;
    while (x < 1640) { const w = R(r, 90, 220); d += ` Q${N(x + w / 2)} ${N(y - R(r, 0, amp))} ${N(x + w)} ${N(y + R(r, -8, 12))}`; x += w; }
    d += ` L1640 940 L-40 940 Z`;
    return `<path d="${d}" fill="${fill}"/>`;
  }

  function motes(seed, x0, x1, y0, y1, count = 26, col = '#ffe6b8') {
    const r = rng(seed); let s = '';
    for (let i = 0; i < count; i++) {
      s += circ(R(r, x0, x1), R(r, y0, y1), R(r, .8, 2.2), col, `class="tw" style="--a:${R(r, .25, .8).toFixed(2)};animation-delay:${N(r() * 7)}s"`);
    }
    return s;
  }

  // ---------------------------------------------------------------- props
  function barrel(x, baseY, s = 1, P = 'x') {
    const w = 52 * s, h = 74 * s;
    return `<g>
      <path d="M${N(x - w / 2)} ${N(baseY - h)} q${N(-w * .12)} ${N(h / 2)} 0 ${N(h)} h${N(w)} q${N(w * .12)} ${N(-h / 2)} 0 ${N(-h)} Z" fill="url(#${P}wood)"/>
      ${ln(x - w / 2, baseY - h * .74, x + w / 2, baseY - h * .74, '#0d0a06', 4 * s, .9)}
      ${ln(x - w / 2, baseY - h * .3, x + w / 2, baseY - h * .3, '#0d0a06', 4 * s, .9)}
      ${ln(x - w * .12, baseY - h + 2, x - w * .1, baseY - 2, 'rgba(255,220,170,.13)', 2 * s)}
    </g>`;
  }

  function mug(x, baseY, s = 1, P = 'x') {
    const w = 18 * s, h = 22 * s;
    return `<g>
      <path d="M${N(x)} ${N(baseY - h)} h${N(w)} v${N(h * .82)} q0 ${N(h * .18)} ${N(-h * .18)} ${N(h * .18)} h${N(-w + h * .18)} q${N(-h * .18)} 0 ${N(-h * .18)} ${N(-h * .18)} Z" fill="url(#${P}wood)"/>
      <path d="M${N(x + w)} ${N(baseY - h * .78)} q${N(w * .5)} ${N(h * .1)} ${N(w * .44)} ${N(h * .34)} q${N(-w * .02)} ${N(h * .22)} ${N(-w * .44)} ${N(h * .24)}" stroke="#2a1a0b" stroke-width="${N(3.4 * s)}" fill="none"/>
      ${ell(x + w / 2, baseY - h, w / 2, 4 * s, '#e8d6b0', `opacity=".85"`)}
      ${ell(x + w / 2, baseY - h + 1, w / 2.4, 2.6 * s, '#f7ecd2', `opacity=".55"`)}
    </g>`;
  }

  function candle(x, baseY, h = 26, s = 1, P = 'x') {
    return `<g>
      ${ell(x, baseY, 9 * s, 25 * s, `url(#${P}warm)`, 'opacity=".5"')}
      ${rct(x - 3 * s, baseY - h, 6 * s, h, '#efe2c6')}
      ${rct(x - 3 * s, baseY - h, 3 * s, h, '#cbb894', 'opacity=".7"')}
      <path class="flame" d="M${N(x)} ${N(baseY - h - 16 * s)} q${N(6 * s)} ${N(9 * s)} ${N(4 * s)} ${N(12 * s)} q${N(-1 * s)} ${N(3 * s)} ${N(-4 * s)} ${N(3 * s)} q${N(-3 * s)} 0 ${N(-4 * s)} ${N(-3 * s)} q${N(-2 * s)} ${N(-3 * s)} ${N(4 * s)} ${N(-12 * s)} Z" fill="#ffe9b0"/>
      <path class="flame" d="M${N(x)} ${N(baseY - h - 10 * s)} q${N(3 * s)} ${N(5 * s)} ${N(2 * s)} ${N(7 * s)} q${N(-1 * s)} ${N(2 * s)} ${N(-2 * s)} ${N(1.6 * s)} q${N(-1.6 * s)} 0 ${N(-2 * s)} ${N(-1.6 * s)} q${N(-1 * s)} ${N(-2 * s)} ${N(2 * s)} ${N(-7 * s)} Z" fill="#fff8e2"/>
    </g>`;
  }

  function torch(P, x, y, s = 1) {
    return `<g>
      ${circ(x, y - 26 * s, 96 * s, `url(#${P}warm)`, 'opacity=".55"')}
      ${rct(x - 3 * s, y - 18 * s, 6 * s, 30 * s, '#241a12')}
      <path d="M${N(x - 12 * s)} ${N(y - 20 * s)} h${N(24 * s)} l${N(-4 * s)} ${N(-12 * s)} h${N(-16 * s)} Z" fill="#31241a"/>
      <g class="flame" style="transform-origin:50% 100%">
        <path d="M${N(x)} ${N(y - 74 * s)} q${N(16 * s)} ${N(20 * s)} ${N(11 * s)} ${N(30 * s)} q${N(-2 * s)} ${N(12 * s)} ${N(-11 * s)} ${N(12 * s)} q${N(-9 * s)} 0 ${N(-11 * s)} ${N(-12 * s)} q${N(-5 * s)} ${N(-10 * s)} ${N(11 * s)} ${N(-30 * s)} Z" fill="#ff9b3d"/>
        <path d="M${N(x)} ${N(y - 66 * s)} q${N(9 * s)} ${N(14 * s)} ${N(6 * s)} ${N(21 * s)} q${N(-1 * s)} ${N(7 * s)} ${N(-6 * s)} ${N(7 * s)} q${N(-5 * s)} 0 ${N(-6 * s)} ${N(-7 * s)} q${N(-3 * s)} ${N(-7 * s)} ${N(6 * s)} ${N(-21 * s)} Z" fill="#ffd98a"/>
      </g>
      ${circ(x, y - 44 * s, 3.2 * s, '#fff6dc', 'opacity=".9"')}
    </g>`;
  }

  function litWindow(P, x, y, w, h, op = .9, glow = 1, panes = 2) {
    let bars = '';
    for (let i = 1; i < panes; i++) bars += ln(x + w * i / panes, y, x + w * i / panes, y + h, '#4a3016', 2, .8);
    bars += ln(x, y + h * .5, x + w, y + h * .5, '#4a3016', 2, .8);
    return `<g>
      ${ell(x + w / 2, y + h / 2, w * 1.45 * glow, h * 1.38 * glow, `url(#${P}warm)`, `opacity="${(.30 * glow).toFixed(2)}"`)}
      ${rct(x - 3, y - 3, w + 6, h + 6, '#20150b')}
      ${rct(x, y, w, h, '#ffcf87', `opacity="${op}"`)}
      ${ovl(x, y, w, h * .45, '#fff', .12)}
      ${rct(x, y, w, h * .24, '#5f3610', 'opacity=".30"')}
      ${rct(x + w * .10, y, w * .26, h, '#2a1a0c', 'opacity=".16"')}
      ${(() => {
        // light falling from the window onto the wall and the street below
        let sp = '';
        for (let i = 1; i <= 4; i++) {
          const k = i / 4;
          sp += ell(x + w / 2, y + h + i * h * .82, w * (.46 + i * .26), h * (.30 + i * .26),
                    `url(#${P}warm)`, `opacity="${(.22 * (1 - k) * glow).toFixed(3)}"`);
        }
        return sp;
      })()}
      ${ln(x - 2, y + h + 1, x + w + 2, y + h + 1, '#ffd9a0', 1.6, .45)}
      ${ln(x - 1, y - 1, x + w + 1, y - 1, '#efe0bd', 1.2, .22)}
      ${bars}
    </g>`;
  }

  function chain(x, y0, y1, seed, step = 13) {
    const r = rng(seed); let s = '';
    for (let y = y0; y < y1; y += step) {
      const k = 1 + r() * .15;
      s += `<ellipse cx="${N(x)}" cy="${N(y)}" rx="${N(3.6 * k)}" ry="${N(step * .42)}" fill="none" stroke="#4a4656" stroke-width="1.8" opacity=".9"/>`;
    }
    return s;
  }

  // ---------------------------------------------------------------- trees
  function branch(x, y, ang, len, w, depth, r, fill) {
    if (depth <= 0 || len < 4) return '';
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    let s = `<path d="M${N(x)} ${N(y)} Q${N((x + x2) / 2 + R(r, -len * .18, len * .18))} ${N((y + y2) / 2 + R(r, -len * .18, len * .18))} ${N(x2)} ${N(y2)}" stroke="${fill}" stroke-width="${N(w)}" fill="none" stroke-linecap="round"/>`;
    const n = depth > 2 ? 2 : (r() > .45 ? 2 : 1);
    for (let i = 0; i < n; i++) s += branch(x2, y2, ang + R(r, -.62, .62), len * R(r, .58, .76), w * .64, depth - 1, r, fill);
    return s;
  }

  function deadTree(x, baseY, h, seed, fill = '#050509') {
    const r = rng(seed);
    let s = `<path d="M${N(x - 16)} ${N(baseY)} q${N(h * .03)} ${N(-h * .4)} ${N(h * .012)} ${N(-h * .92)} l${N(h * .026)} 0 q${N(h * .035)} ${N(h * .55)} ${N(h * .045)} ${N(h * .92)} Z" fill="${fill}"/>`;
    s += branch(x, baseY - h * .92, -Math.PI / 2, h * .3, h * .022, 4, r, fill);
    return s;
  }

  function pineAt(x, baseY, h, fill, rim, lit = 0, moonX = 528) {
    const w = h * .52, tiers = 10;
    const sd = x < moonX ? 1 : -1;          // side facing the moon
    // per-tree jitter: without it every fir in the row carries the same bough
    // silhouette and the treeline reads as one repeating texture
    const jr = rng(Math.round(x * 13 + baseY * 7 + h));
    let s = rct(x - h * .014, baseY - h * .30, Math.max(2, h * .028), h * .30, fill)
      + `<path d="M${N(x)} ${N(baseY - h * .94)} Q${N(x + w * .14)} ${N(baseY - h * .55)} ${N(x + w * .22)} ${N(baseY - h * .28)}"
          stroke="${rim}" stroke-width="1.6" fill="none" opacity=".55"/>`;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const yTop = baseY - h * (.16 + .80 * f) - R(jr, -.012, .012) * h;
      const hh = h * (.26 - .12 * f);
      const hw = (w * (.26 + .74 * (1 - f)) * .5 + 5) * R(jr, .88, 1.14);
      const d = `M${N(x)} ${N(yTop)} Q${N(x + hw * .55)} ${N(yTop + hh * .45)} ${N(x + hw)} ${N(yTop + hh)}
        q${N(-hw * .38)} ${N(-hh * .16)} ${N(-hw * .72)} ${N(-hh * .02)}
        q${N(-hw * .06)} ${N(hh * .16)} ${N(-hw * .28)} ${N(hh * .02)}
        Q${N(x - hw * .55)} ${N(yTop + hh * .45)} ${N(x)} ${N(yTop)} Z`;
      if (lit && f > .54) {
        // Rim light: a translucent copy of the bough sits underneath and the dark
        // bough is redrawn a couple of px toward the moon, so only a sliver of the
        // moon-facing edge stays lit. Contained in the shape — never a floating line.
        s += `<path d="${d}" fill="${rim}" opacity="${N(.42 + .40 * ((f - .54) / .46))}"/>`;
        s += `<path d="${d}" fill="${fill}" transform="translate(${N(-sd * (2.2 + lit * .9))} 0)"/>`;
      } else {
        s += `<path d="${d}" fill="${fill}"/>`;
      }
    }
    return s;
  }

  // fan of curved fern fronds
  function fern(x, y, sc, seed, fill) {
    const r = rng(seed);
    let s = '';
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = -1.55 + (i / (n - 1)) * 1.45 + R(r, -.1, .1);   // spread from upright to the right
      const len = sc * R(r, 26, 40);
      const dx = Math.cos(a) * len * .82, dy = Math.sin(a) * len;
      const bx = x + Math.cos(a) * 3, by = y + 2;
      s += `<path d="M${N(bx)} ${N(by)} Q${N(bx + dx * .35)} ${N(by + dy * .78)} ${N(bx + dx)} ${N(by + dy)}"
        fill="none" stroke="${fill}" stroke-width="${N(1.7 * sc)}" stroke-linecap="round" opacity=".9"/>`;
      // leaflets
      s += `<path d="M${N(bx + dx * .55)} ${N(by + dy * .72)} l${N(3.4 * sc)} ${N(1.6 * sc)}
        M${N(bx + dx * .8)} ${N(by + dy * .9)} l${N(2.6 * sc)} ${N(2.2 * sc)}"
        stroke="${fill}" stroke-width="${N(1.2 * sc)}" stroke-linecap="round" fill="none" opacity=".75"/>`;
    }
    return `<g>${s}</g>`;
  }

  // ================================================================== GATE
  function gate() {
    const P = 'gt', groundY = 828, cx = 800;
    let merlons = '';
    for (let x = -10; x < 1620; x += 54) {
      if (x > 360 && x < 1240) continue;
      merlons += rct(x, 542, 36, 40, '#1b1a28');
      merlons += rct(x, 542, 36, 4.5, COOL + '.20)');
      merlons += rct(x + 30, 546, 6, 36, '#0a0912', 'opacity=".55"');   // shadow side of each merlon
    }
    const tower = (x0, w, top, flag, slit) => {
      let s = ashlar(x0, top, w, groundY - top, hash('t' + x0), { rowH: 34, base: '#2a2836' });
      s += rct(x0 - 10, top - 18, w + 20, 20, '#3a3848');
      s += ln(x0 - 10, top - 17, x0 + w + 10, top - 17, COOL + '.26)', 2.2);
      for (let x = x0 - 8; x < x0 + w + 8; x += 44) {
        s += rct(x, top - 60, 28, 44, '#201e2c');
        s += rct(x, top - 60, 28, 4.5, COOL + '.22)');
        s += ovl(x + 21, top - 56, 7, 40, '#000', .45);
      }
      s += ovl(x0 + w * .1, top + 40, w * .28, 150, '#000', .22);
      for (let i = 0; i < 3; i++) {
        const sy = top + 120 + i * 108, sx = x0 + w * .62;
        s += rct(sx - 3, sy - 4, 18, 52, '#151320', 'opacity=".92"');
        s += rct(sx + 1, sy + 4, 10, 36, '#ff8a3d', 'opacity=".26"');
        s += rct(sx + 4, sy + 6, 4, 32, '#ffd9a0', 'opacity=".62"');
        s += ell(sx + 6, sy + 26, 30, 46, `url(#${P}warm)`, 'opacity=".15"');
      }
      s += `<path d="M${x0 + w * .16} ${top + 76} h${w * .3} v${150} l${-w * .15} ${-22} l${-w * .15} ${22} Z" fill="${flag}" stroke="rgba(233,200,119,.32)" stroke-width="1.6"/>`;
      const bx = x0 + w * .31, by = top + 112, sw = w * .15;
      s += `<path d="M${N(bx)} ${N(by - 4)} L${N(bx + sw * .62)} ${N(by + 20)} L${N(bx)} ${N(by + 44)} L${N(bx - sw * .62)} ${N(by + 20)} Z" fill="none" stroke="#e9c877" stroke-opacity=".65" stroke-width="3"/>`;
      s += `<path d="M${N(bx)} ${N(by + 9)} L${N(bx + sw * .3)} ${N(by + 20)} L${N(bx)} ${N(by + 31)} L${N(bx - sw * .3)} ${N(by + 20)} Z" fill="#e9c877" opacity=".5"/>`;
      s += ln(x0 + w * .16, top + 70, x0 + w * .16, top + 226, '#0b0a12', 4);
      s += ln(x0, top, x0, groundY, '#0e0c16', 3, .8);
      s += ln(x0 + w, top, x0 + w, groundY, '#0e0c16', 3, .8);
      return s;
    };
    // gatehouse block + arch
    const archR = 96, archY = 560;
    let gh = ashlar(634, 300, 332, groundY - 300, 77, { rowH: 34, base: '#2b2937' });
    gh += rct(624, 286, 352, 20, '#343240');
    gh += rct(624, 286, 352, 4, COOL + '.16)');
    for (let x = 620; x < 976; x += 46) gh += rct(x, 240, 30, 46, '#1d1b29') + rct(x, 240, 30, 3, COOL + '.14)');
    gh += `<path d="M${cx - archR} ${groundY} V${archY} A${archR} ${archR} 0 0 1 ${cx + archR} ${archY} V${groundY} Z" fill="#07060d"/>`;
    gh += ovl(cx - archR, archY - 40, archR * 2, groundY - archY + 40, '#ff8a3d', .14);
    for (let x = cx - archR + 10; x < cx + archR - 6; x += 17) {
      gh += ln(x, archY + 26, x, groundY - 6, '#0a0812', 5.5, .95);
      gh += ln(x + 1.6, archY + 26, x + 1.6, groundY - 6, '#565064', 1.4, .45);
    }
    for (let y = archY + 44; y < groundY - 10; y += 40) gh += ln(cx - archR + 8, y, cx + archR - 8, y, '#0a0812', 5, .95);
    gh += `<path d="M${cx - archR + 10} ${archY + 28} a${archR - 10} ${archR - 10} 0 0 1 ${archR * 2 - 20} 0" fill="none" stroke="#0a0812" stroke-width="6" opacity=".95"/>`;
    // arch surround stones
    gh += `<path d="M${cx - archR - 16} ${archY + 6} a${archR + 16} ${archR + 16} 0 0 1 ${(archR + 16) * 2} 0" fill="none" stroke="#3a3846" stroke-width="22"/>`;
    gh += `<path d="M${cx - archR - 16} ${archY + 6} a${archR + 16} ${archR + 16} 0 0 1 ${(archR + 16) * 2} 0" fill="none" stroke="${COOL}.16)" stroke-width="3"/>`;
    return `${defs(P)}<rect width="1600" height="900" fill="url(#${P}sky)"/>
      ${(() => { const rr = rng(17); let s = ''; for (let i = 0; i < 130; i++) s += circ(R(rr, -20, 1620), R(rr, -10, 640), R(rr, .5, 2), '#e8eeff', `class="tw" style="--a:${R(rr, .2, .95).toFixed(2)};animation-delay:${N(rr() * 8)}s"`); return s; })()}
      <rect width="1600" height="900" fill="url(#${P}hglow)" opacity=".62"/>
      ${ell(1000, 640, 780, 260, `url(#${P}warm)`, 'opacity=".10"')}
      ${moonG(P, 1270, 150, 62)}
      ${ridge(650, 44, 31, '#1d2033', .14)}
      ${pines(-60, 1740, 26, 780, 60, 150, 12, '#12131f', .05)}
      ${fog(P, 746, .1)}
      <!-- curtain walls -->
      ${ashlar(-20, 582, 1640, groundY - 582 + 20, 91, { rowH: 32, base: '#262432' })}
      ${merlons}
      ${tower(360, 274, 232, '#6a2530', true)}
      ${tower(966, 274, 232, '#22394a', true)}
      ${gh}
      <!-- ground + road -->
      ${rct(-20, groundY - 90, 1640, 200, `url(#${P}ground)`)}
      ${pave(cx, groundY - 70, 900, 300, 940, 23, { rows: 10, tone: '#4f4a5c' })}
      <path d="M${cx - archR} ${groundY - 60} h${archR * 2} L${cx + 380} 900 H${cx - 380} Z" fill="#3a3446" opacity=".45"/>
      ${pave(cx, groundY - 58, 900, 96, 380, 61, { rows: 8, tone: '#6d6480' })}
      <path d="M${cx - archR} ${groundY - 60} L${cx - 380} 900 M${cx + archR} ${groundY - 60} L${cx + 380} 900" stroke="${COOL}.12)" stroke-width="5" fill="none"/>
      ${torch(P, cx - archR - 74, groundY - 60, 1.25)}
      ${torch(P, cx + archR + 74, groundY - 60, 1.25)}
      ${ell(cx, groundY + 26, 330, 66, `url(#${P}warm)`, 'opacity=".40"')}
      ${ell(cx, archY + 200, 150, 190, `url(#${P}warm)`, 'opacity=".26"')}
      <!-- torchlight lying on the wet cobbles -->
      ${ell(cx - archR - 74, groundY + 46, 46, 104, `url(#${P}warm)`, 'opacity=".28"')}
      ${ell(cx + archR + 74, groundY + 46, 46, 104, `url(#${P}warm)`, 'opacity=".28"')}
      ${ln(cx - archR - 74, groundY + 8, cx - archR - 66, 900, '#ffb464', 3, .10)}
      ${ln(cx + archR + 74, groundY + 8, cx + archR + 66, 900, '#ffb464', 3, .10)}
      ${ln(cx - 120, archY + 150, cx - 210, 900, '#ffc07a', 2.2, .07)}
      ${ln(cx + 120, archY + 150, cx + 210, 900, '#ffc07a', 2.2, .07)}
      <!-- torch wash on the gatehouse face -->
      ${ell(cx - archR - 74, groundY - 130, 150, 210, `url(#${P}warm)`, 'opacity=".16"')}
      ${ell(cx + archR + 74, groundY - 130, 150, 210, `url(#${P}warm)`, 'opacity=".16"')}
      ${motes(9, 470, 1130, 470, 830, 18)}
      ${grassTufts(-20, 1620, 898, 50, 5)}
      <!-- rolling ground mist at the wall base -->
      <g class="drift" opacity=".7"><g filter="url(#${P}blur)">
        <path d="M-40 812 q420 -46 900 -18 q420 24 780 -22 L1640 862 q-420 40 -900 14 q-400 -22 -780 16 Z" fill="#b9c6dd" opacity=".12"/>
        <path d="M120 858 q380 -30 820 -10 q340 16 700 -14 L1640 892 q-400 26 -860 6 q-360 -14 -660 14 Z" fill="#d6e2f2" opacity=".09"/>
      </g></g>
      ${fog(P, 850, .06, 1700)}
    `;
  }

  // ================================================================== TOWN
  function town() {
    const P = 'tn', r = rng(51);
    // one house: planks + timber + gable roof + door + lit windows
    const house = (x, baseY, w, h, seed, dim) => {
      const q = rng(seed), y = baseY - h, roof = h * R(q, .26, .36);
      const field = ['#332c46', '#2e2b40', '#38303f'][seed % 3];
      let s = `<g opacity="${dim}">
        ${timber(x, y, w, h, seed + 7, { field, post: 14, mottle: dim < 1 ? 0 : 40 })}
        <path d="M${N(x - 10)} ${N(y + 6)} L${N(x + w / 2)} ${N(y - roof)} L${N(x + w + 10)} ${N(y + 6)} Z" fill="#3a2f42"/>
        <path d="M${N(x - 10)} ${N(y + 6)} L${N(x + w / 2)} ${N(y - roof)} L${N(x + w + 10)} ${N(y + 6)} Z" fill="#0e0b16" opacity=".45"/>
        <path d="M${N(x + w / 2)} ${N(y - roof)} L${N(x + w + 10)} ${N(y + 6)}" stroke="#000" stroke-width="10" opacity=".3"/>
        <path d="M${N(x - 10)} ${N(y + 6)} L${N(x + w / 2)} ${N(y - roof)}" fill="none" stroke="${COOL}.30)" stroke-width="4"/>
        <path d="M${N(x - 10)} ${N(y + 6)} L${N(x + w / 2)} ${N(y - roof)}" fill="none" stroke="rgba(226,234,255,.55)" stroke-width="1.5"/>
        <path d="M${N(x + w / 2)} ${N(y - roof)} L${N(x + w + 10)} ${N(y + 6)}" fill="none" stroke="rgba(226,234,255,.13)" stroke-width="1.5"/>
        <path d="M${N(x - 10)} ${N(y + 6)} L${N(x + w + 10)} ${N(y + 6)}" stroke="#0d0a14" stroke-width="6"/>
        ${(() => { let g = ''; for (let k = 1; k <= 7; k++) { const t = k / 8, yy = y + 4 - roof * t, ww = (w / 2 + 8) * t; g += `<path d="M${N(x + w / 2 - ww)} ${N(yy)} Q${N(x + w / 2)} ${N(yy + roof * .11)} ${N(x + w / 2 + ww)} ${N(yy)}" stroke="rgba(0,0,0,.32)" stroke-width="2.2" fill="none"/>`; } return g; })()}
        <path d="M${N(x + w * .12)} ${N(y + 10)} h${N(w * .76)}" stroke="rgba(255,220,170,.12)" stroke-width="3"/>
      </g>`;
      // chimney + smoke
      const chx = x + w * R(q, .2, .74);
      s += rct(chx, y - roof * .92, 20, 54, '#1a1424', `stroke="${COOL}.12)" stroke-width="1.6"`);
      s += rct(chx - 4, y - roof * .92 - 8, 28, 9, '#241c30');
      s += `<g class="drift" opacity=".22" filter="url(#${P}blur2)"><ellipse cx="${N(chx + 10)}" cy="${N(y - roof * 1.12)}" rx="26" ry="20" fill="#9c98b8"/><ellipse cx="${N(chx + 34)}" cy="${N(y - roof * 1.45)}" rx="40" ry="26" fill="#8a86a8" opacity=".7"/></g>`;
      // windows
      const cols = w > 170 ? 2 : 1;
      for (let c = 0; c < cols; c++) {
        const wx = x + w * (cols === 1 ? .44 : .16 + c * .46) + R(q, -4, 4);
        s += litWindow(P, wx, y + h * .12, 23, 33, .8, 1.15, 2);
        if (h > 250) s += litWindow(P, wx, y + h * .12 + 86, 23, 33, .58, .75, 2);
      }
      // door + step + sign
      const dx = x + w * .44;
      s += `<path d="M${N(dx)} ${N(baseY)} V${N(baseY - 56)} A${N(16)} ${N(16)} 0 0 1 ${N(dx + 32)} ${N(baseY - 56)} V${N(baseY)} Z" fill="#0d0a16"/>
        ${rct(dx - 6, baseY - 7, 44, 7, '#241c30')}
        ${circ(dx + 25, baseY - 28, 2.6, '#e9c877', 'opacity=".9"')}
        ${ell(dx, baseY - 46, 58, 62, `url(#${P}warm)`, 'opacity=".20"')}
        ${ell(dx, baseY - 6, 40, 13, '#ffcf8e', 'opacity=".16"')}`;
      s += ovl(x - 6, y, 12, h, '#000', .38) + ovl(x + w - 6, y, 12, h, '#000', .30);
      if (seed % 2 === 0) {
        const sx = x + w * .86, sy = y + 74, em = seed % 4;
        const emblem =
          em === 0 ? `${rct(sx - 7, sy + 15, 13, 13, '#d9b46a', 'opacity=".5"')}${rct(sx + 7, sy + 18, 4, 6, '#d9b46a', 'opacity=".5"')}`
          : em === 1 ? `${circ(sx, sy + 17, 5, 'none', 'stroke="#d9b46a" stroke-width="2" opacity=".55"')}${ln(sx, sy + 22, sx, sy + 30, '#d9b46a', 2)}`
          : em === 2 ? `<path d="M${N(sx - 10)} ${N(sy + 27)} h20 l-3.5 -10 h-13 Z" fill="#d9b46a" opacity=".45"/>`
          : `${circ(sx, sy + 19, 8, 'none', 'stroke="#d9b46a" stroke-width="2.2" opacity=".5"')}${circ(sx + 4.5, sy + 17, 7.5, '#3a2510')}`;
        s += `${ln(sx, y + 30, sx, sy + 2, '#241a12', 3)}
          <path d="M${N(sx - 27)} ${N(sy + 5)} L${N(sx)} ${N(sy - 3)} L${N(sx + 27)} ${N(sy + 5)} L${N(sx + 27)} ${N(sy + 42)} L${N(sx - 27)} ${N(sy + 42)} Z"
            fill="#2b1a09" stroke="rgba(233,200,119,.30)" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M${N(sx - 27)} ${N(sy + 5.6)} L${N(sx)} ${N(sy - 2.4)} L${N(sx + 27)} ${N(sy + 5.6)} L${N(sx + 24)} ${N(sy + 10)} L${N(sx)} ${N(sy + 2)} L${N(sx - 24)} ${N(sy + 10)} Z"
            fill="rgba(233,200,119,.16)"/>
          ${emblem}
          ${ell(sx, sy + 42, 30, 8, '#e9c877', 'opacity=".09"')}`;
      }
      return s;
    };
    // back row (far, dim) then front row (near, lit)
    let back = '', front = '';
    let x = -80, i = 0;
    while (x < 1680) { const w = R(r, 120, 168); back += house(x, 676, w, R(r, 150, 214), i * 3 + 1, .55); x += w + R(r, 6, 22); i++; }
    x = -120; i = 0;
    while (x < 1700) {
      const w = R(r, 172, 226);
      if (x > 1180 && x < 1400) { x += 210; i++; continue; }          // leave room for the tower
      front += house(x, 806, w, R(r, 250, 330), i * 5 + 2, 1);
      x += w + R(r, 14, 40); i++;
    }
    // church tower
    let tower = ashlar(1206, 384, 176, 422, 5, { rowH: 28, base: '#2c2a3a' });
    tower += `<path d="M1196 384 L1294 236 L1392 384 Z" fill="#1b1728"/>
      <path d="M1196 384 L1294 236 L1392 384" fill="none" stroke="${COOL}.24)" stroke-width="3.4"/>
      ${ln(1294, 236, 1294, 176, '#241c30', 5)}
      <path d="M1294 176 v-30 M1280 162 h28" stroke="#e9c877" stroke-width="5" opacity=".7"/>`;
    tower += litWindow(P, 1272, 470, 22, 40, .8, 1.2, 2);
    tower += litWindow(P, 1272, 560, 22, 40, .65, .8, 2);
    tower += `<path d="M1276 806 V742 A20 20 0 0 1 1316 742 V806 Z" fill="#0b0814"/>`;
    // hanging street lanterns
    let lamps = '';
    for (let k = 0; k < 3; k++) {
      const lx = 320 + k * 470, ly = 560;
      lamps += `${ln(lx, 462, lx, ly - 34, '#1e1626', 2.2)}
        ${circ(lx, ly, 44, `url(#${P}warm)`, 'opacity=".42"')}
        <path d="M${lx - 12} ${ly - 32} h24 l-3 8 h-18 Z" fill="#2a2130" stroke="rgba(233,200,119,.30)" stroke-width="1.4"/>
        <path d="M${lx - 15} ${ly - 24} h30 l-5 44 h-20 Z" fill="#1d1728" stroke="rgba(233,200,119,.38)" stroke-width="1.6"/>
        <path d="M${lx - 12} ${ly - 20} h24 l-4 34 h-16 Z" fill="#ffb85e" opacity=".55"/>
        <path d="M${lx - 12} ${ly - 20} h24 l-4 34 h-16 Z" fill="url(#${P}warm)" opacity=".75"/>
        ${circ(lx, ly + 2, 7.2, '#ffe3b0', 'class="flame"')}
        <path d="M${lx - 16} ${ly + 20} h32" stroke="rgba(233,200,119,.5)" stroke-width="2"/>
        ${ell(lx, 856, 66, 15, `url(#${P}warm)`, 'opacity=".26"')}
        ${ell(lx, 872, 96, 10, `url(#${P}warm)`, 'opacity=".12"')}`;
    }
    return `${defs(P)}<rect width="1600" height="900" fill="url(#${P}sky)"/>
      ${(() => { const rr = rng(3); let s = ''; for (let k = 0; k < 140; k++) s += circ(R(rr, -20, 1620), R(rr, -10, 560), R(rr, .5, 1.8), '#e8eeff', `class="tw" style="--a:${R(rr, .2, .9).toFixed(2)};animation-delay:${N(rr() * 8)}s"`); return s; })()}
      <rect width="1600" height="900" fill="url(#${P}hglow)" opacity=".62"/>
      <!-- moonlight falls across the valley -->
      <g class="beamset">
      <path d="M790 176 L900 184 L560 900 L150 900 Z" fill="url(#${P}beam)" opacity=".42" filter="url(#${P}beamsoft)"/>
      <path d="M742 150 L860 164 L300 780 L10 800 Z" fill="url(#${P}beam)" opacity=".26" filter="url(#${P}beamsoft)"/>
      </g>
      <!-- the galaxy: a pale band across the empty sky -->
      <g opacity=".5" filter="url(#${P}blur)">
        <path d="M-60 420 Q420 250 900 300 Q1180 330 1420 250" fill="none" stroke="#4c4a7a" stroke-width="120" stroke-opacity=".30"/>
        <path d="M-60 420 Q420 250 900 300 Q1180 330 1420 250" fill="none" stroke="#7d7ab0" stroke-width="46" stroke-opacity=".26"/>
      </g>
      <g class="moonwrap">${moonG(P, 812, 118, 58)}</g>
      <!-- thin cloud crossing the moon -->
      <g class="drift" filter="url(#${P}blur2)" opacity=".34">
        <ellipse cx="720" cy="164" rx="190" ry="22" fill="#8e8fb0"/>
        <ellipse cx="880" cy="186" rx="150" ry="16" fill="#7d7e9e"/>
      </g>
      <!-- bats over the rooftops -->
      ${(() => { const b = rng(77); let s = '';
        for (let k = 0; k < 5; k++) { const bx = R(b, 640, 1240), by = R(b, 240, 420), w = R(b, 9, 16), o = R(b, .28, .6).toFixed(2);
          s += `<path d="M${N(bx - w)} ${N(by)} q${N(w * .5)} ${N(-w * .55)} ${N(w)} 0 q${N(w * .5)} ${N(-w * .55)} ${N(w)} 0" fill="none" stroke="#0a080f" stroke-width="${N(w * .26)}" stroke-opacity="${o}"/>`; }
        return s; })()}
      ${ridge(660, 40, 9, '#1e2134', .12)}
      ${pines(-40, 320, 8, 720, 70, 130, 4, '#121320', .05)}
      <!-- far hill + ruined keep: a horizon, and a landmark to walk toward -->
      ${(() => {
        let s = `<path d="M-40 588 Q150 508 330 526 Q470 540 560 566 Q660 592 700 604 L700 940 L-40 940 Z" fill="#1e1940"/>
          <path d="M-40 588 Q150 508 330 526 Q470 540 560 566 Q660 592 700 604" fill="none" stroke="rgba(214,224,255,.34)" stroke-width="2.4"/>
          <path d="M96 552 Q150 516 210 530 L214 580 L96 580 Z" fill="#191436"/>`;
        // curtain wall
        s += rct(236, 470, 196, 112, '#241d46');
        s += `<path d="M236 470 h196" stroke="rgba(210,220,255,.2)" stroke-width="2"/>`;
        for (let c = 0; c < 8; c++) s += rct(240 + c * 24, 456, 13, 16, '#2a2352');       // merlons
        // towers + spires
        const tw = [[224, 44, 414, 352], [404, 54, 398, 330], [462, 38, 430, 386]];
        for (const [tx, tW, top, spire] of tw) {
          s += rct(tx, top, tW, 588 - top, '#2b2356');
          s += `<path d="M${tx - 8} ${top + 2} L${N(tx + tW / 2)} ${spire} L${tx + tW + 8} ${top + 2} Z" fill="#1b1638"/>`;
          s += `<path d="M${tx - 8} ${top + 2} L${N(tx + tW / 2)} ${spire}" fill="none" stroke="rgba(226,234,255,.62)" stroke-width="2"/>
            <path d="M${N(tx + tW / 2)} ${spire} L${tx + tW + 8} ${top + 2}" fill="none" stroke="rgba(226,234,255,.18)" stroke-width="1.6"/>`;
          s += `<path d="M${tx} ${top} v${588 - top}" stroke="rgba(226,234,255,.26)" stroke-width="2"/>`;
        }
        // the tallest keeps a banner and a lit slit
        s += `${ln(431, 330, 431, 300, '#0b0916', 2.4)}
          <path d="M431 300 l30 8 l-30 10 Z" fill="#3d1f2b"/>
          ${circ(431, 330, 3.4, '#e9c877', 'opacity=".85"')}
          ${rct(246, 500, 6, 13, '#ffc27a', 'opacity=".5"')}
          ${rct(414, 470, 6, 13, '#ffc27a', 'opacity=".4"')}
          ${ovl(200, 430, 300, 160, '#0a0814', .22)}
          ${circ(431, 330, 40, '#cfd9ff', 'opacity=".07"')}`;
        // lift the whole keep clear of the roofline, so it reads as the far horizon
        return `<g transform="translate(0,-104)">${s}</g>`; })()}
      ${back}
      ${fog(P, 660, .12)}
      ${tower}
      ${front}
      ${lamps}
      ${rct(-20, 800, 1640, 120, `url(#${P}ground)`)}
      ${pave(800, 806, 900, 820, 980, 71, { rows: 7, tone: '#463d3a' })}
      ${puddle(P, 336, 856, 118, 15, .10)}${puddle(P, 812, 866, 156, 18, .13)}${puddle(P, 1258, 850, 96, 13, .07)}
      ${ln(-20, 806, 1620, 806, '#191422', 7, .6)}
      <!-- rain-wet cobbles: warm pools under the lanterns, a cold streak from the moon -->
      ${(() => {
        let s = '';
        const pool = [[320, 150], [790, 210], [1250, 130]];
        for (const [px, pw] of pool) {
          s += ell(px, 866, pw / 2, 15, `url(#${P}warm)`, 'opacity=".26"');
          s += ell(px, 860, pw / 3.4, 5.5, '#ffcf8e', 'opacity=".13"');
          for (let k = 0; k < 4; k++) s += ln(px - pw / 6 + k * pw / 9, 858, px - pw / 6 + k * pw / 9, 872, 'rgba(255,214,150,.10)', 1.6);
        }
        s += ell(1180, 884, 150, 10, '#cfd9ff', 'opacity=".10"');
        s += ell(1180, 882, 44, 4, '#eef3ff', 'opacity=".16"');
        return s; })()}
      ${(() => { const m = rng(91); let s = ''; for (let k = 0; k < 30; k++) s += circ(R(m, 20, 1580), R(m, 828, 898), R(m, .6, 1.5), '#dfe6ff', `opacity="${R(m, .05, .16).toFixed(2)}"`); return s; })()}
      <!-- well -->
      <g>
        ${ell(432, 878, 92, 26, '#100c19')}
        <path d="M352 870 q0 -52 80 -52 q80 0 80 52 Z" fill="#403a4e"/>
        ${ln(352, 846, 512, 846, '#332d40', 2.2, .9)}${ln(352, 826, 512, 826, '#372f45', 2, .7)}
        <path d="M352 870 q0 -52 80 -52 q80 0 80 52" fill="none" stroke="#2a2436" stroke-width="3"/>
        ${ell(432, 818, 82, 24, '#4a4352')}
        ${ell(432, 819, 72, 19, '#0a0814')}
        ${ell(432, 819, 30, 6, '#9db2de', 'opacity=".22"')}
        ${ell(432, 815, 44, 9, '#a9bfe8', 'opacity=".10"')}
        ${ln(380, 818, 378, 716, '#2f2639', 8)}${ln(484, 818, 486, 716, '#2f2639', 8)}
        ${ln(376, 736, 488, 728, '#3a2f46', 4)}
        ${ln(370, 714, 496, 706, '#241b2e', 4)}
        <path d="M356 718 h148 l-26 -40 h-96 Z" fill="#2a1e13"/>
        <path d="M356 718 h148" stroke="rgba(255,220,170,.20)" stroke-width="2.4"/>
        ${ln(424, 800, 424, 716, '#2c2134', 2.2)}${circ(424, 806, 5.5, '#2c2134')}
        ${circ(424, 796, 3.4, '#c8d6f2', 'opacity=".30"')}
      </g>
      ${barrel(1092, 878, 1.05, P)}
      ${ell(760, 840, 320, 60, `url(#${P}warm)`, 'opacity=".18"')}
      <!-- lantern light lying along the street -->
      ${rct(0, 786, 1600, 120, `url(#${P}street)`, 'opacity=".62"')}
      <!-- townsfolk: cloaked figures standing in the square -->
      ${(() => {
        const figure = (x, baseY, h, seed, op, bob, kind) => {
          const y = baseY - h, k = h * .014;
          const hemW = h * .205, ww = h * .118, shW = h * .145, nkW = h * .048;
          const hdR = h * .072, hdY = y + h * .105, lx = x - h * .006;
          const hemY = baseY - h * .012, wY = y + h * .52, shY = y + h * .245;
          let s = `<g opacity="${op}"${bob ? ` class="breathe" style="animation-delay:${(seed % 4) * .8}s"` : ''}>
            ${ell(x, baseY + 2, hemW * .92, h * .045, '#000', 'opacity=".5"')}
            ${ell(x - hemW * .30, hemY - h * .006, hemW * .24, h * .018, '#0b0914')}
            ${ell(x + hemW * .32, hemY - h * .006, hemW * .24, h * .018, '#0b0914')}
            <path d="M${N(x - hemW)} ${N(hemY)}
              C${N(x - hemW * 1.06)} ${N(hemY - h * .20)} ${N(x - ww * 1.16)} ${N(wY + h * .07)} ${N(x - ww)} ${N(wY)}
              C${N(x - ww * 1.18)} ${N(wY - h * .12)} ${N(x - shW * .92)} ${N(shY + h * .06)} ${N(x - shW)} ${N(shY)}
              Q${N(x - shW * .62)} ${N(shY - h * .03)} ${N(x - nkW * 1.30)} ${N(shY - h * .05)}
              L${N(x - nkW * 1.05)} ${N(y + h * .170)}
              L${N(x + nkW * 1.05)} ${N(y + h * .170)}
              Q${N(x + shW * .62)} ${N(shY - h * .03)} ${N(x + shW)} ${N(shY)}
              C${N(x + shW * .92)} ${N(shY + h * .06)} ${N(x + ww * 1.18)} ${N(wY - h * .12)} ${N(x + ww)} ${N(wY)}
              C${N(x + ww * 1.16)} ${N(wY + h * .18)} ${N(x + hemW * 1.06)} ${N(hemY - h * .22)} ${N(x + hemW * .97)} ${N(hemY - h * .01)}
              L${N(x + hemW * .62)} ${N(hemY - h * .004)}
              L${N(x + hemW * .19)} ${N(hemY - h * .030)}
              L${N(x - hemW * .21)} ${N(hemY - h * .006)}
              L${N(x - hemW * .60)} ${N(hemY - h * .026)} Z" fill="#120d1e"/>
            <path d="M${N(x - shW * .98)} ${N(shY + h * .04)} Q${N(x - shW * 1.12)} ${N(y + h * .215)} ${N(lx - hdR * 1.62)} ${N(y + h * .112)}
              Q${N(lx)} ${N(y + h * .004)} ${N(lx + hdR * 1.62)} ${N(y + h * .112)}
              Q${N(x + shW * 1.12)} ${N(y + h * .215)} ${N(x + shW * .98)} ${N(shY + h * .04)} Z" fill="#0d0a16"/>
            <path d="M${N(lx - hdR * 1.50)} ${N(y + h * .118)} Q${N(lx)} ${N(y + h * .020)} ${N(lx + hdR * 1.50)} ${N(y + h * .118)}"
              fill="none" stroke="rgba(226,236,255,.30)" stroke-width="${N(k * .7)}" stroke-linecap="round"/>
            <circle cx="${N(lx)}" cy="${N(hdY + h * .012)}" r="${N(hdR * .90)}" fill="#171029"/>
            <ellipse cx="${N(lx)}" cy="${N(hdY + h * .032)}" rx="${N(hdR * .62)}" ry="${N(hdR * .40)}" fill="#241a3a" opacity=".8"/>
            <path d="M${N(lx - hdR * .82)} ${N(hdY - hdR * .10)} A${N(hdR * .94)} ${N(hdR * .94)} 0 0 1 ${N(lx + hdR * .10)} ${N(hdY - hdR * .88)}"
              fill="none" stroke="rgba(232,240,255,.5)" stroke-width="${N(k * .85)}" stroke-linecap="round"/>
            <path d="M${N(x - hemW)} ${N(hemY)} C${N(x - hemW * 1.06)} ${N(hemY - h * .20)} ${N(x - ww * 1.16)} ${N(wY + h * .07)} ${N(x - ww)} ${N(wY)} C${N(x - ww * 1.18)} ${N(wY - h * .12)} ${N(x - shW * .92)} ${N(shY + h * .06)} ${N(x - shW)} ${N(shY)} Q${N(x - shW * .62)} ${N(shY - h * .03)} ${N(x - nkW * 1.30)} ${N(shY - h * .05)}"
              fill="none" stroke="rgba(212,228,255,.46)" stroke-width="${N(k * 1.15)}" stroke-linejoin="round"/>
            <path d="M${N(x - shW * .96)} ${N(shY + h * .02)} Q${N(x - shW * 1.30)} ${N(wY - h * .06)} ${N(x - ww * 1.12)} ${N(wY + h * .10)}
              Q${N(x - ww * .92)} ${N(wY - h * .02)} ${N(x - shW * .68)} ${N(shY + h * .05)} Z" fill="#100c1c"/>
            <path d="M${N(x + shW * .96)} ${N(shY + h * .02)} Q${N(x + shW * 1.30)} ${N(wY - h * .06)} ${N(x + ww * 1.10)} ${N(wY + h * .10)}
              Q${N(x + ww * .90)} ${N(wY - h * .02)} ${N(x + shW * .68)} ${N(shY + h * .05)} Z" fill="#0d0a17"/>
            ${circ(x - ww * 1.10, wY + h * .11, N(h * .022), '#171129')}
            ${circ(x + ww * 1.08, wY + h * .11, N(h * .022), '#141022')}
            <path d="M${N(x - shW * .80)} ${N(shY + h * .04)} Q${N(x - ww * 1.02)} ${N(wY - h * .04)} ${N(x - ww * 1.06)} ${N(wY + h * .07)}"
              fill="none" stroke="rgba(0,0,0,.55)" stroke-width="${N(k * 1.2)}" stroke-linecap="round"/>
            <path d="M${N(x + shW)} ${N(shY)} C${N(x + shW * .92)} ${N(shY + h * .07)} ${N(x + ww * 1.18)} ${N(wY - h * .10)} ${N(x + ww)} ${N(wY)} C${N(x + ww * 1.16)} ${N(wY + h * .19)} ${N(x + hemW * 1.06)} ${N(hemY - h * .20)} ${N(x + hemW * .97)} ${N(hemY - h * .01)}"
              fill="none" stroke="rgba(126,86,44,.48)" stroke-width="${N(k * .8)}" stroke-linecap="round"/>`;
          if (kind === 'staff') s += `${ln(x + hemW * .74, baseY - 2, x + hemW * 1.16, y - h * .02, '#0d0a12', N(k * 1.9))}
            ${circ(x + hemW * 1.16, y - h * .02, N(k * 2.6), `url(#${P}cool)`, 'opacity=".5"')}
            ${circ(x + hemW * 1.16, y - h * .02, N(k * .9), '#c9f0ff', 'class="tw" style="--a:.9"')}`;
          if (kind === 'lamp') s += `${ln(x + shW * 1.30, shY + h * .02, x + hemW * .96, shY + h * .30, '#0d0a12', N(k * .9))}
            ${circ(x + hemW * .96, shY + h * .34, N(h * .075), `url(#${P}warm)`, 'opacity=".55"')}
            ${ln(x + hemW * .96, shY + h * .30, x + hemW * .96, shY + h * .345, '#2a2130', N(k * 1.1))}
            ${circ(x + hemW * .96, shY + h * .355, N(k * 1.5), '#ffd9a0', 'class="flame"')}`;
          return s;
        };
        return figure(560, 868, 132, 3, .96, true, 'lamp')
             + figure(668, 848, 104, 6, .84, true, '')
             + figure(806, 832, 84, 9, .68, false, 'staff');
      })()}
      ${motes(19, 240, 900, 620, 890, 18, '#ffdca8')}
      ${grassTufts(-20, 1620, 898, 30, 8)}
      ${fog(P, 884, .03, 1700)}
    `;
  }

  // ================================================================== FOREST
  function forest() {
    const P = 'fr', r = rng(61);
    let back = '', front = '';
    for (let i = 0; i < 26; i++) {
      const x = -40 + i * 66 + R(r, -22, 22), h = R(r, 180, 330);
      back += pineAt(x, 700, h, '#101a22', COOL + '.18)', 1.1);
    }
    for (let i = 0; i < 9; i++) {
      const x = -60 + i * 210 + R(r, -40, 40), h = R(r, 380, 560);
      front += pineAt(x, 792, h, '#0a1319', COOL + '.26)', 1.5);
    }
    let fungi = '';
    for (let k = 0; k < 5; k++) {
      const fx = 300 + k * 44 + R(r, -10, 10), fy = 846 + R(r, -6, 6), sc = R(r, .7, 1.1);
      fungi += `<g transform="translate(${N(fx)} ${N(fy)}) scale(${sc.toFixed(2)})">
        ${rct(-2, -10, 4, 12, '#c9bda0')}
        <path d="M-11 -10 q11 -14 22 0 Z" fill="#8d3a2a"/>
        <path d="M-11 -10 q11 -14 22 0" fill="none" stroke="#c26a4a" stroke-width="1.6"/></g>`;
    }
    // fallen log
    const log = `<g>
      <path d="M120 872 q120 -34 250 -10 q60 12 96 34 l-30 22 q-140 -30 -300 -8 Z" fill="#1b1409"/>
      <path d="M120 872 q120 -34 250 -10" fill="none" stroke="${COOL}.12)" stroke-width="4"/>
      ${(() => { let s = ''; const q = rng(7); for (let k = 0; k < 12; k++) s += `<path d="M${N(150 + k * 24)} ${N(862 - k * 1.2)} q12 6 26 2" stroke="rgba(0,0,0,.4)" stroke-width="2" fill="none"/>`; return s; })()}
      ${ell(466, 890, 30, 20, '#241a0c')}
      ${ell(466, 890, 18, 12, '#3a2a16')}
    </g>`;
    return `${defs(P, { moon: '#e9f2ff' })}<rect width="1600" height="900" fill="url(#${P}sky)"/>
      ${(() => { const rr = rng(61); let s = ''; for (let k = 0; k < 210; k++) s += circ(R(rr, -20, 1620), R(rr, -10, 620), R(rr, .5, 1.9), '#e8eeff', `class="tw" style="--a:${R(rr, .2, .95).toFixed(2)};animation-delay:${N(rr() * 8)}s"`); return s; })()}
      <rect width="1600" height="900" fill="url(#${P}hglow)" opacity=".20"/>
      ${moonG(P, 528, 150, 60)}
      ${ridge(620, 60, 14, '#0d1a22', .1)}
      ${back}
      ${fog(P, 646, .06, 1760)}
      ${front}
      <!-- ground -->
      <path d="M-20 700 H1620 V920 H-20 Z" fill="#0d1519"/>
      ${(() => { const q = rng(21); let s = ''; for (let k = 0; k < 40; k++) s += ell(R(q, -20, 1620), R(q, 706, 900), R(q, 60, 200), R(q, 8, 26), q() > .5 ? '#16232a' : '#080f14', `opacity="${R(q, .2, .5).toFixed(2)}"`); return s; })()}
      <!-- trodden path -->
      <path d="M700 900 C 740 830 790 776 806 726 L 900 726 C 930 790 990 846 1050 900 Z" fill="#3b3348" opacity=".72"/>
      <path d="M700 900 C 740 830 790 776 806 726 M1050 900 C 990 846 930 790 900 726" stroke="${COOL}.07)" stroke-width="9" fill="none"/>
      ${(() => { const q = rng(9); let s = ''; for (let k = 0; k < 22; k++) { const t = q(); const yy = 900 - t * 168, xx = 860 + R(q, -.9, .9) * (40 + t * 165); s += ell(xx, yy, R(q, 9, 26), R(q, 2.5, 5), q() > .5 ? '#4b4160' : '#2e2839', `opacity="${R(q, .2, .5).toFixed(2)}"`); } return s; })()}
      ${(() => { const q = rng(5); let s = ''; for (let k = 0; k < 30; k++) { const t = q(); const yy = 900 - t * 170, xx = 860 + R(q, -1, 1) * (50 + t * 180); s += ell(xx, yy, R(q, 12, 34), R(q, 3, 7), '#3f3852', `opacity="${R(q, .15, .35).toFixed(2)}"`); } return s; })()}
      ${log}${fungi}
      <!-- undergrowth: ferns along both shoulders of the path, moonlit on the rim -->
      <g>
        ${(() => {
          const q = rng(4242); let s = '';
          for (let k = 0; k < 9; k++) {   // left shoulder
            const t = k / 8, fx = 690 - t * 250 + R(q, -18, 18), fy = 900 - t * 96 + R(q, -6, 6);
            const sc = .78 + t * .5;
            s += fern(fx, fy, sc, 900 + k, '#0c1a1d');
            s += fern(fx, fy - 1.4, sc * .58, 900 + k, COOL + '.30)');
          }
          for (let k = 0; k < 9; k++) {   // right shoulder
            const t = k / 8, fx = 1040 + t * 250 + R(q, -18, 18), fy = 900 - t * 92 + R(q, -6, 6);
            const sc = .75 + t * .5;
            s += fern(fx, fy, sc, 1300 + k, '#0c1a1d');
            s += fern(fx, fy - 1.4, sc * .56, 1300 + k, COOL + '.26)');
          }
          for (let k = 0; k < 6; k++) {   // a few in the deep shade, left of the moon pool
            const fx = R(q, 120, 620), fy = R(q, 806, 898);
            s += fern(fx, fy, R(q, .6, .9), 1700 + k, '#071114');
          }
          return s;
        })()}
      </g>
      ${grassTufts(60, 1560, 904, 70, 33)}
      <!-- foxfire under the caps of the mushroom cluster -->
      <g filter="url(#${P}blur)" opacity=".8">
        ${ell(410, 840, 88, 26, '#e0703a', 'opacity=".16"')}
        ${ell(410, 836, 46, 14, '#ff9c58', 'opacity=".18"')}
      </g>
      ${deadTree(120, 900, 660, 12, '#050a0d')}
      ${deadTree(1520, 916, 560, 18, '#050a0d')}
      <!-- moonlight through the canopy: silhouette dissolved, no straight seam -->
      <g filter="url(#${P}beamsoft)" opacity=".70">
        <path d="M500 240 L580 240 L900 900 L560 900 Z" fill="#dfe9ff" opacity=".20"/>
      </g>
      <g filter="url(#${P}blur)" opacity=".55">
        <path d="M516 260 L566 260 L840 900 L620 900 Z" fill="#93a9c6" opacity=".16"/>
      </g>
      ${(() => { const rr = rng(88); let s = ''; for (let k = 0; k < 20; k++) { const x = R(rr, 200, 1200), y = R(rr, 520, 880); s += circ(x, y, R(rr, 1.8, 3.2), '#dcff9e', `class="tw" style="--a:${R(rr, .35, .95).toFixed(2)};animation-delay:${N(rr() * 6)}s"`); } return s; })()}
      ${fog(P, 780, .1, 1760)}
      ${fog(P, 862, .07, 1760)}
      <!-- mist lying on the forest floor, drifting -->
      <g class="drift" opacity=".85">
        <g filter="url(#${P}blur)">
          <path d="M60 726 q340 -48 760 -16 q300 22 620 -14 L1600 760 q-360 40 -800 12 q-320 -20 -700 14 Z" fill="#7f95b5" opacity=".22"/>
          <path d="M180 792 q300 -40 660 -12 q280 18 560 -10 L1600 822 q-330 36 -760 10 q-290 -16 -620 16 Z" fill="#8fa6c4" opacity=".16"/>
          <path d="M300 858 q260 -26 560 -8 q240 12 500 -8 L1600 882 q-320 26 -700 6 q-260 -14 -560 12 Z" fill="#93a9c6" opacity=".12"/>
        </g>
      </g>
      <!-- moon pool where the shaft lands -->
      <g filter="url(#${P}blur)" opacity=".9">
        ${ell(706, 866, 260, 52, `url(#${P}cool)`, 'opacity=".34"')}
        ${ell(704, 870, 150, 32, '#eaf2ff', 'opacity=".16"')}
      </g>
      ${(() => { const q = rng(303); let s = ''; for (let k = 0; k < 14; k++) { const t = q(); s += ell(860 + R(q, -1, 1) * (40 + t * 200), 900 - t * 190, R(q, 20, 46), R(q, 5, 11), '#cfdcf0', `opacity="${R(q, .04, .11).toFixed(3)}"`); } return s; })()}

    `;
  }

  // ================================================================== GRAVEYARD
  function graveyard() {
    const P = 'gy', r = rng(707);
    const stone = (x, y, s, kind, op) => {
      const w = 62 * s, h = 104 * s, tilt = R(r, -8, 8);
      let g = `<g transform="translate(${N(x)} ${N(y)}) rotate(${N(tilt)})" opacity="${op}">`;
      g += `<ellipse cx="0" cy="${N(4 * s)}" rx="${N(w * .78)}" ry="${N(10 * s)}" fill="#050509" opacity=".55"/>`;
      const face = '#34313f', edge = '#0c0a12';
      if (kind === 0) {
        g += `<path d="M${N(-w / 2)} 0 V${N(-h + w / 2)} A${N(w / 2)} ${N(w / 2)} 0 0 1 ${N(w / 2)} ${N(-h + w / 2)} V0 Z" fill="${face}" stroke="${edge}" stroke-width="3"/>`;
        g += `<path d="M${N(-w / 2 + 5)} ${N(-h * .1)} V${N(-h + w / 2)} A${N(w / 2 - 5)} ${N(w / 2 - 5)} 0 0 1 ${N(w / 2 - 5)} ${N(-h + w / 2)}" fill="none" stroke="${COOL}.40)" stroke-width="3.4"/>`;
        g += `<path d="M${N(-w * .24)} ${N(-h * .48)} h${N(w * .48)} M${N(-w * .18)} ${N(-h * .32)} h${N(w * .36)} M${N(-w * .12)} ${N(-h * .2)} h${N(w * .24)}" stroke="#141220" stroke-width="${N(4 * s)}"/>`;
        g += `<path d="M${N(-w * .16)} ${N(-h * .64)} q${N(w * .32)} ${N(-w * .14)} ${N(w * .32)} 0" stroke="${COOL}.30)" stroke-width="2.4" fill="none"/>`;
      } else if (kind === 1) {
        g += `<path d="M${N(-w * .14)} 0 V${N(-h)} h${N(w * .28)} V0 Z" fill="${face}" stroke="${edge}" stroke-width="3"/>`;
        g += `<path d="M${N(-w * .5)} ${N(-h * .72)} h${N(w)} v${N(h * .19)} h${N(-w)} Z" fill="${face}" stroke="${edge}" stroke-width="3"/>`;
        g += `<path d="M${N(-w * .5)} ${N(-h * .72)} h${N(w)}" stroke="${COOL}.34)" stroke-width="2.8"/>`;
        g += `<path d="M${N(-w * .06)} 0 V${N(-h)}" stroke="${COOL}.20)" stroke-width="2"/>`;
      } else {
        g += `<path d="M${N(-w * .4)} 0 V${N(-h * .76)} L0 ${N(-h)} L${N(w * .4)} ${N(-h * .76)} V0 Z" fill="${face}" stroke="${edge}" stroke-width="3"/>`;
        g += `<path d="M0 ${N(-h)} L${N(-w * .4)} ${N(-h * .76)} V0" fill="none" stroke="${COOL}.32)" stroke-width="3"/>`;
        g += `<path d="M${N(-w * .18)} ${N(-h * .5)} h${N(w * .36)} M${N(-w * .14)} ${N(-h * .34)} h${N(w * .28)}" stroke="#141220" stroke-width="${N(3.6 * s)}"/>`;
      }
      g += `<path d="M${N(-w * .58)} 2 q${N(w * .58)} ${N(12 * s)} ${N(w * 1.16)} 0" fill="none" stroke="#0a0912" stroke-width="${N(8 * s)}" opacity=".65"/>`;
      g += `</g>`;
      return g;
    };
    let stones = '';
    [[706, .82, .82], [846, 1.22, 1]].forEach(([yy, sc, op]) => {
      for (let k = 0; k < 6; k++) stones += stone(160 + k * 250 + R(r, -30, 30), yy + R(r, -8, 8), sc * R(r, .92, 1.14), Math.floor(r() * 3), op);
    });
    let fence = rct(-20, 560, 1640, 7, '#1e1b2b') + rct(-20, 616, 1640, 6, '#1e1b2b');
    for (let x = -10; x < 1620; x += 32) {
      fence += ln(x, 496, x, 638, '#171423', 5, .96);
      fence += ln(x + 1.6, 496, x + 1.6, 638, COOL + '.16)', 1.8);
      fence += `<path d="M${x - 5} 496 L${x} 476 L${x + 5} 496 Z" fill="#1e1b2b"/>`;
    }
    return `${defs(P)}<rect width="1600" height="900" fill="url(#${P}sky)"/>
      ${(() => { const rr = rng(707); let s = ''; for (let k = 0; k < 220; k++) s += circ(R(rr, -20, 1620), R(rr, -10, 600), R(rr, .5, 1.9), '#e8eeff', `class="tw" style="--a:${R(rr, .2, .95).toFixed(2)};animation-delay:${N(rr() * 8)}s"`); return s; })()}
      <rect width="1600" height="900" fill="url(#${P}hglow)" opacity=".46"/>
      ${moonG(P, 1210, 150, 66)}
      ${ridge(596, 34, 3, '#1e2234', .14)}
      ${pines(-60, 1700, 24, 626, 90, 210, 21, '#161c2c', .08)}
      <!-- ground: grass, mounds, a trodden path -->
      <path d="M-20 620 H1620 V920 H-20 Z" fill="#1e2430"/>
      ${(() => { const q = rng(88); let s = ''; for (let k = 0; k < 60; k++) { const x = R(q, -40, 1640), y = R(q, 626, 900), rx = R(q, 40, 150), ry = R(q, 8, 26); s += ell(x, y, rx, ry, q() > .5 ? '#2a3040' : '#141a24', `opacity="${R(q, .18, .5).toFixed(2)}"`); } return s; })()}
      <path d="M640 640 q60 90 120 130 q60 40 40 130 l-260 0 q40 -110 100 -150 q30 -20 0 -110 Z" fill="#3a3a46" opacity=".22"/>
      ${fog(P, 612, .14, 1760)}
      ${fence}
      ${deadTree(1420, 704, 680, 9, '#0f0d18')}
      ${deadTree(66, 690, 500, 13, '#0f0d18')}
      <g>
        ${ashlar(150, 466, 274, 194, 3, { rowH: 26, base: '#302d3c' })}
        <path d="M150 466 L287 382 L424 466 Z" fill="#262233"/>
        <path d="M150 466 L287 382 L424 466" fill="none" stroke="${COOL}.20)" stroke-width="3"/>
        ${rct(280, 344, 14, 54, '#34313f')}
        <path d="M257 296 h60 v14 h-60 Z M279 282 h26 v60 h-26 Z" fill="#34313f" stroke="#0c0a12" stroke-width="2"/>
        ${rct(256, 540, 62, 120, '#0a0812')}
        <path d="M256 540 h62 M256 660 h62" stroke="${COOL}.16)" stroke-width="2.4"/>
      </g>
      ${stones}
      ${candle(690, 826, 26, 1.4, P)}
      ${ell(690, 840, 190, 44, `url(#${P}warm)`, 'opacity=".24"')}
      ${grassTufts(-20, 1600, 892, 90, 44)}
      ${fog(P, 706, .18, 1760)}
      ${fog(P, 820, .16, 1760)}
      ${fog(P, 880, .12, 1760)}
    `;
  }

  // ================================================================== TAVERN
  function tavern() {
    const P = 'tv', floorY = 700;
    // back wall: plaster between timbers, plank wainscot along the floor
    let wall = timber(-20, 60, 1640, floorY - 60, 5, { field: '#382c3c', post: 34 });
    // one full-wall sweep: hearth amber on the left, moonwash on the right
    wall += `<rect x="-20" y="60" width="1640" height="${floorY - 60}" fill="url(#${P}tvsweep)"/>`;
    wall += planks(-20, floorY - 150, 1640, 150, 8, { pw: 62, base: '#221407' });
    wall += rct(-20, floorY - 156, 1640, 8, '#3a2410');
    wall += rct(-20, floorY - 156, 1640, 3, 'rgba(255,220,170,.18)');
    // mantel shelf with tankards, pot and a hanging ham
    wall += rct(96, 292, 372, 22, '#3d2712');
    wall += rct(96, 292, 372, 4, 'rgba(255,220,170,.2)');
    wall += rct(96, 292, 372, 26, '#1a1008', 'opacity=".35"');
    for (let k = 0; k < 4; k++) wall += mug(140 + k * 62, 292, 1.5, P);
    wall += `<g>
      <path d="M400 292 q0 -34 22 -34 q22 0 22 34 Z" fill="#2b2a36"/>
      <path d="M400 292 q0 -34 22 -34 q22 0 22 34" fill="none" stroke="${COOL}.2)" stroke-width="2"/>
      ${ln(422, 258, 422, 244, '#2b2a36', 4)}
      ${ln(430, 292, 452, 288, '#221a12', 2.4)}
    </g>`;
    // window to the night
    wall += rct(1176, 226, 176, 168, '#05040a');
    wall += `<rect x="1176" y="226" width="176" height="168" fill="url(#${P}sky)"/>`;
    // the same detailed moon the outdoor scenes use, clipped to the window so its
    // halo reads as light behind the glass instead of spilling across the wall
    wall += `<defs><clipPath id="${P}winclip"><rect x="1176" y="226" width="176" height="168"/></clipPath></defs>`;
    wall += `<g clip-path="url(#${P}winclip)">${moonG(P, 1292, 276, 21)}</g>`;
    wall += circ(1212, 336, 1.6, '#fffdf0', 'opacity=".55"') + circ(1330, 250, 1.3, '#fffdf0', 'opacity=".45"')
      + circ(1250, 372, 1.2, '#fffdf0', 'opacity=".4"');
    wall += ln(1264, 226, 1264, 394, '#241708', 7) + ln(1176, 312, 1352, 312, '#241708', 7);
    wall += rct(1162, 212, 204, 16, '#241708') + rct(1162, 394, 204, 18, '#241708');
    wall += `<path d="M1162 212 q56 92 24 196 l-46 6 Z" fill="#4a1c26" opacity=".92"/>
      <path d="M1366 212 q-56 96 -22 196 l44 6 Z" fill="#4a1c26" opacity=".92"/>
      <path d="M1188 222 q16 96 2 176" stroke="#2b1018" stroke-width="5" opacity=".45" fill="none"/>
      <path d="M1212 236 q10 84 0 152" stroke="#2b1018" stroke-width="4" opacity=".30" fill="none"/>
      <path d="M1342 222 q-16 96 -2 176" stroke="#2b1018" stroke-width="5" opacity=".45" fill="none"/>
      <path d="M1318 236 q-10 84 0 152" stroke="#2b1018" stroke-width="4" opacity=".30" fill="none"/>`;
    // shelf of tankards + shield + antlers
    wall += rct(596, 376, 300, 12, '#3d2712') + rct(596, 388, 300, 8, '#150d05');
    for (let k = 0; k < 5; k++) wall += mug(624 + k * 58, 376, 1.3, P);
    wall += `<path d="M1010 292 q74 -46 148 0 l-20 104 q-54 28 -108 0 Z" transform="translate(10,12)" fill="#000" opacity=".38"/>
      <path d="M1010 292 q74 -46 148 0 l-20 104 q-54 28 -108 0 Z" fill="#3d1c22" stroke="rgba(233,200,119,.45)" stroke-width="2.6"/>
      ${circ(1084, 348, 28, '#e9c877', 'opacity=".2"')}
      <path d="M1084 334 l9 22 h-18 Z" fill="#e9c877" opacity=".55"/>
      <path d="M1084 300 l10 16 h-20 Z" fill="#e9c877" opacity=".35"/>`;
    wall += `<g opacity=".95">${ln(1012, 272, 992, 238, '#5c462c', 6)}${ln(1156, 272, 1176, 238, '#5c462c', 6)}
      ${circ(992, 236, 5, '#6b5334')}${circ(1176, 236, 5, '#6b5334')}</g>`;
    // fireplace
    let hearth = ashlar(70, 300, 400, floorY - 300, 31, { rowH: 32, base: '#2c2836' });
    // firebox: arched opening 164 wide, springing at y636 — a hearth, not a doorway
    const archD = `M210 ${floorY} V636 a82 70 0 0 1 164 0 V${floorY} Z`;
    hearth += `<path d="${archD}" fill="#08060c"/>`;
    hearth += `<path d="${archD}" fill="url(#${P}soot)"/>`;
    // firelight licking up the sooty back wall
    hearth += `<ellipse cx="292" cy="634" rx="92" ry="74" fill="url(#${P}warm)" opacity=".30"/>`;
    hearth += `<ellipse cx="292" cy="580" rx="74" ry="52" fill="url(#${P}warm)" opacity=".16"/>`;
    // sooty brick courses fading up the back of the firebox
    hearth += `<g opacity=".40" stroke="#1b1218" stroke-width="2.4">${
      [0, 1, 2].map(k => `<path d="M${214 + k * 5} ${660 - k * 30} h${160 - k * 10}"/>`).join('')
    }</g>`;
    // inner arch shadow: the opening recedes
    hearth += `<path d="M210 ${floorY} V636 a82 70 0 0 1 164 0 V${floorY}" fill="none" stroke="#05030a" stroke-width="9" opacity=".7"/>`;
    hearth += rct(56, 286, 428, 30, '#3a3038');
    hearth += rct(56, 286, 428, 5, COOL + '.2)');
    hearth += rct(66, 316, 408, 12, '#241d28');
    hearth += `<g>
      ${ell(292, 700, 128, 34, `url(#${P}embers)`, 'opacity=".95"')}
      ${ell(292, 688, 132, 104, `url(#${P}fire)`, 'opacity=".85"')}
      <path class="flame" d="M292 700 q44 -66 26 -108 q40 30 34 84 q20 -18 14 -52 q34 46 24 88 q0 30 -46 30 h-62 q-40 0 -40 -30 q-8 -34 50 -12 Z" fill="#ff7f2a"/>
      <path class="flame" d="M292 702 q28 -50 18 -82 q30 24 24 66 q16 -12 10 -38 q24 36 16 66 q0 22 -34 22 h-40 q-30 0 -30 -22 q-6 -24 36 -12 Z" fill="#ffc061"/>
      <path class="flame" d="M292 706 q16 -30 10 -52 q18 16 14 40 q10 -6 8 -22 q14 22 8 42 q0 14 -22 14 h-24 q-18 0 -18 -14 q-2 -14 24 -8 Z" fill="#fff2cc"/>
      <!-- charred logs with glowing cracks, drawn over the base of the flames -->
      <g>
        <rect x="214" y="664" width="152" height="24" rx="12" fill="#3a2413"/>
        <rect x="214" y="664" width="152" height="9" rx="4.5" fill="#54331a" opacity=".9"/>
        <ellipse cx="366" cy="676" rx="10" ry="12" fill="#2a1a0d"/>
        <path d="M234 672 q22 -6 44 0 M300 684 q26 -8 50 2" stroke="#120a05" stroke-width="2.2" fill="none" opacity=".8"/>
        <path d="M252 670 q10 4 20 0 M312 678 q12 4 24 -2" stroke="#ff8a3a" stroke-width="1.8" fill="none" opacity=".5"/>
        <g transform="rotate(-5 308 694)">
          <rect x="242" y="684" width="134" height="19" rx="9.5" fill="#2a1a0d"/>
          <path d="M262 690 q18 4 36 0 M324 694 q16 4 30 -2" stroke="#ff7a2a" stroke-width="1.6" fill="none" opacity=".45"/>
        </g>
        <ellipse cx="250" cy="688" rx="9" ry="6" fill="#ffb066" opacity=".32"/>
        <ellipse cx="340" cy="700" rx="11" ry="5" fill="#ff8a3a" opacity=".28"/>
        <path d="M206 706 h172" stroke="#0d0805" stroke-width="4" opacity=".55"/>
      </g>
      ${(() => { const rr = rng(4); let s = ''; for (let k = 0; k < 18; k++) s += circ(R(rr, 240, 348), R(rr, 560, 694), R(rr, .8, 2.4), '#ffd08a', `class="tw" style="--a:${R(rr, .3, 1).toFixed(2)};animation-delay:${N(rr() * 3)}s"`); return s; })()}
    </g>`;
    hearth += rct(150, 694, 290, 16, '#3a3440');
    hearth += rct(150, 694, 290, 3, COOL + '.16)');
    // chandelier: iron ring, six candles, chains
    const chX = 830, chY = 178;
    let chand = `${ln(chX, 0, chX, chY - 60, '#1d1622', 3)}${chain(chX, 0, chY - 58, 3, 13)}`;
    chand += `<ellipse cx="${chX}" cy="${chY + 26}" rx="152" ry="42" fill="none" stroke="#33241a" stroke-width="14"/>`;
    chand += `<ellipse cx="${chX}" cy="${chY + 26}" rx="152" ry="42" fill="none" stroke="#4a3524" stroke-width="6"/>`;
    chand += `<ellipse cx="${chX}" cy="${chY + 26}" rx="152" ry="42" fill="none" stroke="rgba(255,226,180,.22)" stroke-width="2.4"/>`;
    chand += `<g stroke="#2a1e16" stroke-width="3" opacity=".8">
      <path d="M${chX - 152} ${chY + 26} L${chX - 60} ${chY - 40}"/><path d="M${chX + 152} ${chY + 26} L${chX + 60} ${chY - 40}"/>
      <path d="M${chX} ${chY + 68} L${chX} ${chY - 46}"/></g>`;
    for (let k = 0; k < 6; k++) {
      const a = Math.PI * (0.12 + 0.76 * (k / 5));
      const cx2 = chX - Math.cos(a) * 152, cy2 = chY + 26 + Math.sin(a) * 42;
      chand += candle(cx2, cy2 - 6, 24 + (k % 2) * 8, 1.15, P);
    }
    chand += ell(chX, chY + 30, 230, 90, `url(#${P}warm)`, 'opacity=".3"');
    // foreground table
    let fg = `<g>
      <path d="M120 764 h1360 l-52 -66 h-1256 Z" fill="#3a2412"/>
      <path d="M120 764 h1360 l4 22 h-1368 Z" fill="#1d1106"/>
      <path d="M120 764 h1360" stroke="rgba(255,220,170,.26)" stroke-width="3"/>
      ${ln(170, 786, 158, 900, '#150d04', 16)}${ln(1430, 786, 1442, 900, '#150d04', 16)}
      ${ln(560, 788, 556, 900, '#150d04', 12)}${ln(1044, 788, 1048, 900, '#150d04', 12)}
      ${(() => { const q = rng(19); let s = ''; for (let k = 0; k < 22; k++) s += `<path d="M${N(R(q, 130, 1460))} ${N(R(q, 700, 760))} q${N(R(q, 20, 70))} ${N(R(q, -3, 3))} ${N(R(q, 50, 120))} ${N(R(q, -2, 2))}" stroke="rgba(0,0,0,.3)" stroke-width="2" fill="none"/>`; return s; })()}
    </g>`;
    fg += mug(300, 712, 2.1, P) + mug(370, 716, 1.9, P) + mug(1130, 714, 2.1, P);
    fg += `<g><ellipse cx="760" cy="720" rx="60" ry="16" fill="#c9bc9c"/><ellipse cx="760" cy="716" rx="46" ry="11" fill="#8e7d58"/><ellipse cx="744" cy="713" rx="16" ry="6" fill="#b8a476"/><ellipse cx="782" cy="715" rx="13" ry="5" fill="#b8a476"/></g>`;
    fg += `<ellipse cx="902" cy="728" rx="126" ry="32" fill="url(#${P}warm)" opacity=".30"/>`;
    fg += candle(902, 712, 40, 1.7, P);
    // a spill soaking into the boards, with a wet glint
    fg += `<ellipse cx="1078" cy="744" rx="38" ry="9" fill="#4a2c0e" opacity=".6"/>
      <ellipse cx="1078" cy="743" rx="26" ry="5" fill="#7a4d16" opacity=".45"/>
      <ellipse cx="1068" cy="741" rx="9" ry="2.2" fill="#ffd9a0" opacity=".30"/>`;
    fg += `<g><path d="M980 716 q34 -20 68 0 q-8 14 -34 14 q-26 0 -34 -14 Z" fill="#3d2712"/><path d="M1000 704 q14 -12 28 0" stroke="#2a1a0a" stroke-width="5" fill="none"/></g>`;
    fg += barrel(1470, 820, 1.7, P);
    return `${defs(P)}${rct(0, 0, 1600, 900, '#100b12')}
      ${wall}
      ${boardFloor(floorY, 900, 7)}
      ${hearth}
      ${chand}
      ${fg}
      ${vedge(P, 235, 215, 190)}
      ${ell(292, 720, 470, 150, `url(#${P}warm)`, 'opacity=".34"')}
      ${ell(830, 250, 360, 200, `url(#${P}warm)`, 'opacity=".18"')}
      ${motes(12, 200, 1380, 240, 680, 30)}
      ${fog(P, 866, .04, 1700)}
    `;
  }

  // ================================================================== FORGE
  function forge() {
    const P = 'fg', r = rng(313), floorY = 700;
    let wall = ashlar(-20, 90, 1640, floorY - 90, 88, { rowH: 40, base: '#15131d' });
    // forge body + hood
    let st = ashlar(430, 392, 420, 300, 21, { rowH: 34, base: '#282531' });
    st += `<path d="M470 470 h340 l-46 -186 h-248 Z" fill="#0c0a11"/>`;          // hood
    st += `<path d="M470 470 h340" stroke="${COOL}.14)" stroke-width="3"/>`;
    st += `<path d="M452 470 q178 -70 356 0" fill="none" stroke="#2a2632" stroke-width="10"/>`;
    st += `<path d="M492 700 V498 h296 v202 Z" fill="#131020"/>`;                   // firebox mouth
    st += `<g>${ell(640, 636, 210, 96, `url(#${P}fire)`, 'opacity=".9"')}
      <path class="flame" d="M512 700 q40 -46 44 -84 q24 26 26 52 q22 -30 28 -6 q16 -22 26 10 q14 -6 18 28 h-142 Z" fill="#ff7f2a"/>
      <path class="flame" d="M548 700 q26 -34 30 -60 q16 20 18 36 q14 -18 18 0 q12 -10 16 24 Z" fill="#ffc061"/>
      <path class="flame" d="M588 700 q18 -26 20 -42 q10 14 12 26 q10 -8 12 16 Z" fill="#fff2cc"/>
      ${(() => { const rr = rng(9); let s = ''; for (let k = 0; k < 40; k++) s += `<rect x="${N(R(rr, 500, 790))}" y="${N(R(rr, 560, 700))}" width="${N(R(rr, 1.2, 2.6))}" height="${N(R(rr, 1.2, 3))}" fill="${rr() > .5 ? '#ffd08a' : '#ff9b3d'}" class="rise" style="animation-delay:${N(rr() * 3)}s" opacity="${R(rr, .4, .95).toFixed(2)}"/>`; return s; })()}
    </g>`;
    st += rct(470, 690, 340, 16, '#2a242f');
    // anvil on stump
    let anvil = `<g transform="translate(1120 660)">
      <path d="M-56 0 h112 l-10 30 h-92 Z" fill="url(#${P}wood)"/>
      ${ln(-46, 18, 46, 18, '#120c06', 4, .8)}
      ${ln(0, 10, 4, 40, '#3a2610', 2, .5)}
      <path d="M-70 -34 h140 l-14 -22 h-40 l-8 -18 h-16 l-8 18 h-40 Z" fill="url(#${P}steel)"/>
      <path d="M-70 -34 h140 v10 h-140 Z" fill="#2a2d36"/>
      <path d="M-70 -34 q-34 -6 -44 -26 q26 6 44 16 Z" fill="url(#${P}steel)"/>
      <path d="M-14 -54 h28 v6 h-28 Z" fill="#8f98a8" opacity=".5"/>
      <path d="M-60 -76 l44 -12 l6 14 l-44 12 Z" fill="#3a2610"/>            <!-- hammer -->
      <path d="M-58 -74 l-16 40" stroke="#3a2610" stroke-width="7" stroke-linecap="round"/>
      ${ell(20, -18, 90, 16, '#ffb060', 'opacity=".18"')}
    </g>`;
    anvil += `${ell(1120, 690, 230, 60, `url(#${P}warm)`, 'opacity=".22"')}`;
    // quench barrel with steam, tool rack, sword blanks
    let props = barrel(300, 780, 1.5, P);
    props += `<g filter="url(#${P}blur2)" opacity=".28"><ellipse cx="300" cy="600" rx="40" ry="30" fill="#c9d6ea" class="drift"/><ellipse cx="330" cy="540" rx="52" ry="34" fill="#c9d6ea" opacity=".7" class="drift"/></g>`;
    props += rct(1010, 250, 14, 190, '#241a12');
    for (let k = 0; k < 5; k++) {
      const hx = 1000 + k * 34;
      props += `<path d="M${hx} 300 l10 60 l-6 4 l-10 -58 Z" fill="#3a3e4a"/><path d="M${hx - 8} 290 h26 v10 h-26 Z" fill="#4a4f5c"/>`;
    }
    props += `<path d="M1250 320 l0 -120 q14 -12 28 0 l0 120 Z" fill="url(#${P}steel)" opacity=".85"/>`;
    props += `<path d="M1250 320 h28 v10 h-28 Z" fill="#241a12"/>`;
    // floor
    return `${defs(P)}${rct(0, 0, 1600, 900, '#110f18')}
      ${wall}
      ${boardFloor(floorY, 900, 21, '#140e12')}
      ${st}${anvil}${props}
      ${ell(640, 760, 460, 130, `url(#${P}warm)`, 'opacity=".4"')}
      ${ell(640, 500, 300, 200, `url(#${P}fire)`, 'opacity=".22"')}
      ${motes(31, 460, 900, 400, 700, 34, '#ffd8a0')}
      ${vedge(P, 275, 285, 155)}
      ${fog(P, 840, .04, 1700)}
    `;
  }

  // ================================================================== TEMPLE
  function temple() {
    const P = 'tm', floorY = 700;
    const gx = 800, gw = 268, gTop = 120, gBot = 560, gR = gw / 2;
    const winPath = `M${gx - gw / 2} ${gBot} V${gTop + gR} A${gR} ${gR} 0 0 1 ${gx + gw / 2} ${gTop + gR} V${gBot} Z`;
    const r = rng(1201);
    const jewel = ['#2f4f9e', '#7b2f3c', '#b8862e', '#2c6350', '#4b3480', '#8e3b52', '#3d6fa8', '#a8722a'];
    // leaded glass grid, plus a haloed figure in the centre panels
    let glass = rct(gx - gR, gTop, gw, gBot - gTop, '#1b2338');
    const cols = 7, rows = 13, cw = gw / cols, rh = (gBot - gTop) / rows;
    for (let c = 0; c < cols; c++) {
      for (let k = 0; k < rows; k++) {
        const x = gx - gR + c * cw, y = gTop + k * rh;
        const mid = Math.abs(c - 3) <= 1 && k > 3 && k < 10;
        const col = mid ? (k % 2 ? '#e0b44e' : '#c98a3a') : jewel[(c * 3 + k * 5) % jewel.length];
        glass += rct(x + 2, y + 2, cw - 4, rh - 4, col, `opacity="${(mid ? .95 : R(r, .55, .92)).toFixed(2)}"`);
        if (!mid) glass += ovl(x + 2, y + 2, cw - 4, (rh - 4) * .45, '#fff', .08);
      }
    }
    glass += `<g opacity=".9">
      ${circ(gx, gTop + rh * 6.6, 34, '#ffe6a8', 'opacity=".55"')}
      <path d="M${gx - 26} ${gTop + rh * 9.2} q26 -66 52 0 Z" fill="#f3e3bb" opacity=".8"/>
      ${circ(gx, gTop + rh * 8.1, 15, '#f7ead0', 'opacity=".9"')}
    </g>`;
    glass += `<g stroke="#120f18" stroke-width="3.2" opacity=".9">`;
    for (let c = 1; c < cols; c++) glass += `<path d="M${N(gx - gR + c * cw)} ${gTop} V${gBot}"/>`;
    for (let k = 1; k < rows; k++) glass += `<path d="M${gx - gR} ${N(gTop + k * rh)} H${gx + gR}"/>`;
    glass += `</g>`;
    const win = `<g>
      ${ell(gx, gTop + 150, gw * 1.5, 240, `url(#${P}cool)`, 'opacity=".26"')}
      <path d="${winPath}" fill="#141220"/>
      <g clip-path="url(#${P}gc)">${glass}${ovl(gx - gR, gTop, gw, gBot - gTop, '#dce7ff', .10)}</g>
      <path d="${winPath}" fill="none" stroke="#302c3c" stroke-width="30"/>
      <path d="${winPath}" fill="none" stroke="#151220" stroke-width="14"/>
      <path d="${winPath}" fill="none" stroke="${COOL}.26)" stroke-width="3"/>
      ${rct(gx - gR - 40, gBot, gw + 80, 20, '#332f3f')}
      ${rct(gx - gR - 40, gBot, gw + 80, 4, COOL + '.18)')}
      ${rct(gx - gR - 40, gBot + 20, 22, 26, '#282434')}${rct(gx + gR + 18, gBot + 20, 22, 26, '#282434')}
    </g>`;
    // altar
    const altar = `<g>
      ${rct(500, 678, 600, 24, '#332f3f')}
      ${rct(524, 566, 552, 116, '#2b2836')}
      ${ovl(524, 566, 552, 116, '#000', .18)}
      <path d="M556 590 h488 v66 h-488 Z" fill="#232030" stroke="#100e18" stroke-width="4"/>
      <path d="M${gx} 604 v40 M${gx - 18} 618 h36" stroke="#4a4458" stroke-width="5"/>
      <path d="M540 566 h520 v14 h-520 Z" fill="#38343f"/>
      <path d="M540 566 h520 v4 h-520 Z" fill="${COOL}.22)"/>
      <path d="M566 566 h468 l-8 18 h-452 Z" fill="#efe4c8"/>
      <path d="M700 566 h200 l-10 96 q-90 16 -180 0 Z" fill="#f6ecd6"/>
      ${(() => { const q = rng(6); let s = ''; for (let k = 0; k < 9; k++) s += `<path d="M${N(710 + k * 22)} 584 q${N(R(q, -5, 5))} 36 ${N(R(q, -4, 4))} 70" stroke="rgba(140,118,84,.3)" stroke-width="2" fill="none"/>`; return s; })()}
      <path d="M700 566 h200" stroke="#c9b78e" stroke-width="2"/>
      ${candle(586, 566, 44, 1.7, P)}${candle(636, 566, 30, 1.4, P)}
      ${candle(964, 566, 30, 1.4, P)}${candle(1014, 566, 44, 1.7, P)}
      <path d="M756 520 h88 v8 h-88 Z" fill="#e8dcc0"/><path d="M762 528 h76 v6 h-76 Z" fill="#d9cba9"/>
      <path d="M${gx + 60} 566 q0 -44 26 -44 q26 0 26 44 Z" fill="url(#${P}gold)"/>
      <path d="M${gx + 60} 556 h52" stroke="#7a5312" stroke-width="3"/>
      <path d="M${gx + 112} 566 q26 -8 30 12 q-26 6 -30 -6 Z" fill="url(#${P}gold)"/>
      <path d="M${gx + 60} 540 h52" stroke="#fff3c4" stroke-width="2" opacity=".6"/>
    </g>`;
    const col = x => `<g>
      ${ashlar(x - 56, 20, 112, floorY - 20, hash('c' + x), { rowH: 32, base: '#2c2938' })}
      ${rct(x - 76, 4, 152, 34, '#37333f')}${rct(x - 76, 4, 152, 5, COOL + '.16)')}
      ${rct(x - 78, floorY - 44, 156, 44, '#37333f')}${rct(x - 78, floorY - 44, 156, 4, COOL + '.12)')}
      ${ln(x - 54, 40, x - 54, floorY - 44, COOL + '.14)', 4)}
      ${ovl(x + 14, 40, 42, floorY - 90, '#000', .32)}
    </g>`;
    let pews = '';
    for (let i = 0; i < 3; i++) {
      const y = 748 + i * 52, inset = i * 24, w = 1420 - inset * 2;
      pews += `<g opacity="${(.96 - i * .08).toFixed(2)}">
        <path d="M${70 + inset} ${y} h${w} v46 h-${w} Z" fill="#171326"/>
        <path d="M${70 + inset} ${y} h${w} v7 h-${w} Z" fill="${COOL}.18)"/>
        <path d="M${70 + inset} ${y + 46} h${w} v10 h-${w} Z" fill="#0e0b18"/>
        <path d="M${70 + inset} ${y + 56} h${w}" stroke="rgba(255,255,255,.05)" stroke-width="2"/>
        ${(() => { let s = ''; for (let k = 0; k < 8; k++) s += `<path d="M${110 + inset + k * 176} ${y + 56} v${26 + i * 6}" stroke="#0b0913" stroke-width="10"/>`; return s; })()}
      </g>`;
    }
    return `${defs(P, { moon: '#dfe8ff' })}${rct(0, 0, 1600, 900, '#0c0a12')}
      <defs><clipPath id="${P}gc"><path d="${winPath}"/></clipPath></defs>
      ${ashlar(-20, -20, 1640, floorY + 20, 66, { rowH: 44, base: '#26232f' })}
      ${ovl(-20, -20, 1640, 340, '#000', .28)}
      ${col(176)}${col(1424)}
      ${win}
      ${tileFloor(floorY, 900, 800, 9, 5)}
      <path d="M${gx - 62} ${gBot + 4} L${gx + 62} ${gBot + 4} L${gx + 320} 900 L${gx - 320} 900 Z" fill="#dfe8ff" opacity=".09"/>
      <path d="M${gx - 34} ${gBot + 4} L${gx + 34} ${gBot + 4} L${gx + 170} 900 L${gx - 170} 900 Z" fill="#ffffff" opacity=".06"/>
      ${altar}
      ${ell(800, 600, 440, 130, `url(#${P}warm)`, 'opacity=".18"')}
      ${pews}
      ${vedge(P, 250, 250, 165)}
      ${motes(77, 640, 980, 280, 660, 20, '#e8f0ff')}
      ${fog(P, 818, .05, 1700)}
    `;
  }

  // ================================================================== VAULT
  function vault() {
    const P = 'vt', cx = 760, cy = 470, R0 = 232;
    let door = `
      ${circ(cx, cy, R0 + 62, '#151420')}
      ${circ(cx, cy, R0 + 46, 'url(#vtsteel)')}
      ${circ(cx, cy, R0 + 30, '#101019')}
      ${circ(cx, cy, R0 + 18, 'url(#vtsteel)')}
      ${circ(cx, cy, R0, '#1d1c26')}
      ${circ(cx, cy, R0 - 8, '#24232f')}
      ${circ(cx, cy, R0 - 14, 'none', 'stroke="#131120" stroke-width="6"')}`;
    // rivets on both rims
    for (let a = 0; a < 360; a += 12) {
      const rad = a * Math.PI / 180;
      door += circ(cx + Math.cos(rad) * (R0 + 32), cy + Math.sin(rad) * (R0 + 32), 4.4, '#3d4150', 'opacity=".9"');
      door += circ(cx + Math.cos(rad) * (R0 + 32) - 1, cy + Math.sin(rad) * (R0 + 32) - 1, 1.6, '#9aa3b4', 'opacity=".5"');
    }
    // spokes + wheel
    door += `<g stroke="url(#${P}steel)" stroke-width="17" stroke-linecap="round">`;
    for (let a = 0; a < 360; a += 45) {
      const rad = a * Math.PI / 180;
      door += `<path d="M${N(cx + Math.cos(rad) * 44)} ${N(cy + Math.sin(rad) * 44)} L${N(cx + Math.cos(rad) * 148)} ${N(cy + Math.sin(rad) * 148)}"/>`;
    }
    door += `</g>`;
    door += circ(cx, cy, 44, '#2a2e3a') + circ(cx, cy, 44, 'none', 'stroke="#131120" stroke-width="4"');
    door += circ(cx, cy, 20, 'url(#vtsteel)') + circ(cx, cy, 8, '#131120');
    door += `<circle cx="${cx}" cy="${cy}" r="152" fill="none" stroke="#131120" stroke-width="5" opacity=".8"/>`;
    door += `<circle cx="${cx}" cy="${cy}" r="152" fill="none" stroke="${COOL}.10)" stroke-width="2"/>`;
    // hinges
    door += rct(cx - R0 - 96, cy - R0 + 24, 96, 44, '#2a2e3a', 'rx="8"') + rct(cx - R0 - 96, cy + R0 - 68, 96, 44, '#2a2e3a', 'rx="8"');
    door += circ(cx - R0 - 54, cy - R0 + 46, 7, '#131120') + circ(cx - R0 - 54, cy + R0 - 46, 7, '#131120');
    // rim lights: cold from upper left, warm spill from lantern at the floor
    door += `<path d="M${cx - R0 - 40} ${cy - R0 * .55} A${N(R0 + 40)} ${N(R0 + 40)} 0 0 1 ${cx + R0 * .3} ${cy - R0 - 30}" fill="none" stroke="${COOL}.30)" stroke-width="6"/>`;
    door += `<path d="M${cx - R0 * .5} ${cy + R0 + 26} A${N(R0 + 26)} ${N(R0 + 26)} 0 0 0 ${cx + R0 * .8} ${cy + R0 + 6}" fill="none" stroke="#ffb060" stroke-width="5" opacity=".22"/>`;
    door += rct(cx + R0 - 6, cy - 46, 40, 92, '#171620', 'rx="6"');
    door += rct(cx + R0 + 4, cy - 22, 20, 44, '#2a2e3a', 'rx="4"');

    // treasure spill, lower left
    let loot = '';
    const rr = rng(808);
    for (let i = 0; i < 64; i++) {
      const x = R(rr, 120, 520), y = R(rr, 700, 860), rr2 = R(rr, 7, 15);
      loot += ell(x, y, rr2, rr2 * .62, `url(#${P}gold)`, `opacity="${R(rr, .55, .95).toFixed(2)}"`);
      loot += `<path d="M${N(x - rr2 * .6)} ${N(y - rr2 * .3)} q${N(rr2 * .6)} ${N(-rr2 * .4)} ${N(rr2 * 1.2)} 0" stroke="#fff3c4" stroke-width="1.4" fill="none" opacity=".45"/>`;
    }
    loot += `<g>
      ${rct(300, 690, 210, 96, '#2a1c0c')}
      ${rct(300, 690, 210, 8, '#553a18')}
      ${ln(300, 738, 510, 738, '#150e05', 5)}
      <path d="M356 690 q0 -34 26 -34 q26 0 26 34 Z" fill="url(#${P}gold)"/>
      <path d="M356 682 h52" stroke="#7a5312" stroke-width="3"/>
      <path d="M404 690 q26 -6 30 14 q-24 4 -30 -6 Z" fill="url(#${P}gold)"/>
    </g>`;
    return `${defs(P)}${rct(0, 0, 1600, 900, '#100e16')}
      ${ashlar(-20, -20, 1640, 940, 41, { rowH: 46, base: '#222030' })}
      <!-- door frame -->
      ${ashlar(cx - R0 - 130, cy - R0 - 130, (R0 + 130) * 2, (R0 + 130) * 2, 55, { rowH: 44, base: '#292735' })}
      ${door}
      ${boardFloor(842, 900, 11, '#120e14')}
      ${loot}
      ${candle(1150, 852, 40, 1.7, P)}
      ${ell(1150, 860, 260, 60, `url(#${P}warm)`, 'opacity=".24"')}
      ${ell(330, 800, 300, 80, `url(#${P}warm)`, 'opacity=".16"')}
      ${vedge(P, 235, 235, 185)}
      ${ovl(0, 0, 1600, 900, '#000', .12)}
      ${motes(23, 200, 1400, 300, 800, 14, '#ffe0b0')}
    `;
  }

  // ================================================================== INN
  function inn() {
    const P = 'in', floorY = 690;
    // wall: plaster + timber, tapestry, window with curtains and moonlight
    let wall = timber(-20, 40, 1640, floorY - 40, 71, { field: '#3a3145', post: 38 });
    wall += planks(-20, floorY - 120, 1640, 120, 44, { pw: 74, base: '#241708' });
    wall += rct(-20, floorY - 126, 1640, 8, '#3a2410');
    // tapestry
    wall += `<g>
      <path d="M590 76 h224 v248 l-112 34 l-112 -34 Z" fill="#3d1c26"/>
      <path d="M590 76 h224 v248 l-112 34 l-112 -34 Z" fill="none" stroke="rgba(233,200,119,.34)" stroke-width="3"/>
      <path d="M610 96 h184 v212 l-92 28 l-92 -28 Z" fill="none" stroke="rgba(233,200,119,.16)" stroke-width="2"/>
      ${circ(702, 180, 40, 'rgba(233,200,119,.13)')}
      <path d="M702 144 l20 40 h-40 Z" fill="rgba(233,200,119,.3)"/>
      <path d="M676 238 q26 -30 52 0 q-26 26 -52 0 Z" fill="rgba(233,200,119,.2)"/>
      ${ln(590, 68, 590, 0, '#2a1a12', 4)}${ln(814, 68, 814, 0, '#2a1a12', 4)}
    </g>`;
    // window
    wall += rct(1180, 196, 220, 200, '#05040a');
    wall += `<rect x="1180" y="196" width="220" height="200" fill="url(#${P}sky)"/>`;
    // the real moon, kept behind the glass so its halo never washes the plaster
    wall += `<defs><clipPath id="${P}inwin"><rect x="1180" y="196" width="220" height="200"/></clipPath></defs>
      <g clip-path="url(#${P}inwin)">${moonG(P, 1332, 252, 23)}
      ${circ(1226, 358, 1.6, '#fffdf0', 'opacity=".55"')}${circ(1258, 226, 1.3, '#fffdf0', 'opacity=".45"')}
      ${circ(1372, 340, 1.2, '#fffdf0', 'opacity=".4"')}</g>`;
    wall += ln(1290, 196, 1290, 396, '#2a1a0c', 8) + ln(1180, 296, 1400, 296, '#2a1a0c', 8);
    wall += rct(1164, 180, 252, 18, '#2a1a0c') + rct(1164, 396, 252, 20, '#2a1a0c');
    wall += `<path d="M1164 180 q66 106 28 216 l-52 8 Z" fill="#4a1c26"/>
      <path d="M1416 180 q-66 110 -26 216 l50 8 Z" fill="#4a1c26"/>`;
    // bed: headboard, frame, mattress, quilt, pillow, foot post
    const bed = `<g>
      <path d="M226 690 V470 q0 -78 68 -78 q68 0 68 78 V690 Z" fill="url(#${P}wood)"/>
      <path d="M226 470 q0 -78 68 -78 q68 0 68 78" fill="none" stroke="rgba(255,220,170,.22)" stroke-width="4"/>
      <path d="M240 690 V476 q0 -62 54 -62 q54 0 54 62 V690" fill="none" stroke="#1b1008" stroke-width="4" opacity=".7"/>
      ${rct(232, 392, 124, 22, '#3a2412')}
      ${rct(232, 392, 124, 4, 'rgba(255,220,170,.24)')}
      ${rct(268, 414, 52, 40, '#2a1a0c')}
      ${circ(294, 500, 16, 'rgba(233,200,119,.18)')}
      ${circ(294, 500, 7, 'rgba(233,200,119,.3)')}
      ${rct(320, 556, 720, 44, '#3a2412')}                      <!-- side rail -->
      ${rct(320, 600, 720, 26, '#241608')}
      <path d="M330 556 q350 -30 700 0 v18 q-350 30 -700 0 Z" fill="#d9d0b6"/>   <!-- mattress -->
      <path d="M330 574 q350 -30 700 0 v10 q-350 30 -700 0 Z" fill="#b9ae92"/>
      ${(() => { const q = rng(3); let s = ''; for (let k = 0; k < 14; k++) { const x = 356 + k * 50; s += `<path d="M${N(x)} ${N(570)} q${N(R(q, -18, 18))} 22 ${N(R(q, -6, 6))} 46" stroke="rgba(0,0,0,.14)" stroke-width="2.4" fill="none"/>`; } return s; })()}
      <!-- turned-down sheet + quilt -->
      <path d="M470 556 q120 -22 240 -6 q-6 26 -110 30 q-104 4 -130 -24 Z" fill="#f1ead6"/>
      <path d="M600 546 q240 -18 440 6 q14 6 12 22 q-230 26 -452 6 q-10 -18 0 -34 Z" fill="#7d3242"/>
      <path d="M600 546 q240 -18 440 6" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3.4"/>
      ${(() => { const q = rng(8); let s = ''; for (let k = 0; k < 9; k++) { const x = 640 + k * 44; s += `<path d="M${N(x)} ${N(552)} q${N(R(q, -14, 14))} 20 ${N(R(q, -4, 4))} 30" stroke="rgba(255,255,255,.12)" stroke-width="2.2" fill="none"/>`; } return s; })()}
      <path d="M1040 548 q30 -4 30 24 q-2 40 -30 34 Z" fill="#6b2a38"/>
      <!-- pillow -->
      <path d="M330 528 q90 -44 188 -6 q-6 34 -96 38 q-84 4 -92 -32 Z" fill="#efe6cf"/>
      <path d="M330 528 q90 -44 188 -6" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="3"/>
      ${ln(330, 626, 322, 830, '#1a1008', 26)}${ln(1040, 626, 1048, 830, '#1a1008', 26)}
      ${ln(1040, 520, 1040, 626, '#2f1e10', 30)}
      <path d="M1026 508 h28 v18 h-28 Z" fill="#3a2412"/>
    </g>`;
    // nightstand, mug, candle, boots
    let props = `<g>
      ${rct(1070, 600, 120, 170, 'url(#${P}wood)')}
      ${rct(1054, 586, 152, 20, '#3a2412')}
      ${rct(1054, 586, 152, 4, 'rgba(255,220,170,.18)')}
      ${rct(1082, 646, 96, 8, '#22150a')}
      ${candle(1130, 586, 34, 1.4, P)}
      ${mug(1092, 586, 1.5, P)}
    </g>`;
    props += `<g transform="translate(1180 900) scale(1.1)">
      <path d="M-30 -40 q6 -34 28 -34 q22 0 26 34 l-6 40 h-42 Z" fill="#20160e"/>
      <path d="M-30 -40 q6 -34 28 -34 q22 0 26 34" fill="none" stroke="rgba(255,220,170,.16)" stroke-width="2.4"/>
    </g>`;
    return `${defs(P)}${rct(0, 0, 1600, 900, '#120d16')}
      ${wall}
      ${boardFloor(floorY, 900, 44, '#1d141c')}
      ${bed}${props}
      <!-- rug -->
      <g opacity=".9">
        <path d="M300 900 q120 -84 420 -84 q300 0 420 84 Z" fill="#3a2a52"/>
        <path d="M330 900 q120 -68 390 -68 q270 0 390 68" fill="none" stroke="rgba(233,200,119,.26)" stroke-width="6"/>
        <path d="M400 900 q100 -48 330 -48 q230 0 330 48" fill="none" stroke="rgba(233,200,119,.14)" stroke-width="3.4"/>
      </g>
      <!-- moonlight pool from the window -->
      <g filter="url(#${P}blur2)" opacity=".5"><path d="M1206 400 L1374 400 L1300 880 L960 880 Z" fill="#cfdcff" opacity=".16"/></g>
      ${ell(1290, 500, 300, 220, `url(#${P}cool)`, 'opacity=".12"')}
      ${ell(1130, 620, 320, 150, `url(#${P}warm)`, 'opacity=".26"')}
      ${vedge(P, 225, 215, 175)}
      ${motes(55, 900, 1300, 220, 660, 18)}
    `;
  }

  // ================================================================== LAIR
  function lair() {
    const P = 'lr', D = '#191527', BELLY = '#241d34', DARK = '#0f0c18';
    let cave = rct(-40, -40, 1680, 940, '#151119');
    cave += `<path d="M1170 -40 q320 210 340 520 q16 300 -190 460 l-300 0 q180 -250 154 -480 q-26 -230 -214 -440 Z" fill="#26303f"/>`;
    cave += `<path d="M1214 40 q250 190 268 460 q14 250 -150 380" fill="none" stroke="#3e4a60" stroke-width="4" opacity=".5"/>`;
    cave += ell(1340, 430, 470, 520, `url(#${P}cool)`, 'opacity=".34"');
    cave += ell(1350, 420, 300, 380, `url(#${P}cool)`, 'opacity=".22"');
    cave += ell(1350, 420, 190, 250, `url(#${P}halo)`, 'opacity=".20"');
    const rr = rng(31);
    for (let i = 0; i < 24; i++) {
      const x = -30 + i * 74 + R(rr, -18, 18), h = R(rr, 50, 190), w = R(rr, 24, 58);
      if (x > 1120) continue;
      cave += `<path d="M${N(x - w / 2)} -20 h${N(w)} L${N(x + R(rr, -10, 10))} ${N(h)} Z" fill="#100d18"/>`;
      cave += `<path d="M${N(x - w / 2)} -20 L${N(x)} ${N(h)}" stroke="${COOL}.12)" stroke-width="2.4"/>`;
    }
    for (let i = 0; i < 12; i++) {
      const x = R(rr, -40, 1600), h = R(rr, 70, 210), w = R(rr, 46, 110);
      cave += `<path d="M${N(x - w / 2)} 840 h${N(w)} L${N(x + R(rr, -12, 12))} ${N(840 - h)} Z" fill="#1b1526" opacity=".92"/>`;
    }
    cave += `<path d="M-40 790 q240 -50 460 -10 q280 52 540 -14 q320 -64 700 14 V940 H-40 Z" fill="#1d1728"/>`;

    let dr = '<g>';
    // ---- tail (behind body)
    dr += `<path d="M1300 760 C1400 812 1490 828 1560 800 C1500 780 1446 752 1414 712 Z" fill="${D}"/>`;
    dr += `<path d="M1414 712 C1446 752 1500 780 1560 800" fill="none" stroke="${COOL}.20)" stroke-width="4"/>`;
    dr += `<path d="M1520 792 l52 -40 l6 34 l38 -6 l-32 34 Z" fill="${D}"/>`;
    // ---- wing: arm, fingers, membrane
    dr += `<path d="M1010 552 C1074 424 1170 306 1310 236 C1350 300 1340 396 1300 470 C1250 560 1120 620 1010 552 Z" fill="#1e1830"/>`;
    dr += `<path d="M1010 552 C1074 424 1170 306 1310 236" fill="none" stroke="#241d34" stroke-width="18" stroke-linecap="round"/>`;
    dr += `<path d="M1010 552 C1074 424 1170 306 1310 236" fill="none" stroke="${COOL}.34)" stroke-width="5"/>`;
    dr += `<g fill="none" stroke="#241d34" stroke-width="9" stroke-linecap="round">
      <path d="M1062 500 C1120 470 1210 440 1304 404"/>
      <path d="M1092 560 C1150 552 1230 540 1296 520"/>
      <path d="M1086 596 C1140 600 1210 606 1268 596"/></g>`;
    dr += `<g fill="none" stroke="${COOL}.16)" stroke-width="2.6">
      <path d="M1062 500 C1120 470 1210 440 1304 404"/><path d="M1092 560 C1150 552 1230 540 1296 520"/></g>`;
    // ---- body: hip + chest masses, back contour
    dr += `<path d="M900 700 C900 604 968 540 1074 528 C1200 514 1326 578 1360 686 C1390 782 1290 856 1130 860 C966 864 900 796 900 700 Z" fill="${D}"/>`;
    dr += `<path d="M1240 700 C1290 690 1330 646 1344 596 C1356 656 1340 740 1272 776 C1230 796 1190 796 1160 786 C1210 764 1234 736 1240 700 Z" fill="#211a31"/>`;
    // hind leg
    dr += `<path d="M1236 720 C1226 784 1222 824 1224 852 L1292 852 C1300 808 1302 758 1294 720 Z" fill="${D}"/>`;
    dr += `<path d="M1224 852 q14 16 34 12 q20 -4 34 -12" fill="none" stroke="#2a2340" stroke-width="8"/>`;
    // ---- neck: thick tapering band from head to chest
    dr += `<path d="M600 468 C670 494 758 544 838 612 C886 652 908 690 908 726 C856 706 810 674 766 628 C706 566 636 518 572 502 Z" fill="${D}"/>`;
    dr += `<path d="M600 396 C692 392 786 432 870 498 C922 540 952 584 966 626 C906 598 856 556 800 508 C738 454 668 418 596 412 Z" fill="${D}"/>`;
    dr += `${ell(916, 656, 116, 104, D)}`;
    // belly plates on the neck
    for (let k = 0; k < 6; k++) {
      const t = k / 5;
      dr += `<path d="M${N(640 + t * 150)} ${N(480 + t * 62)} q${N(60)} ${N(30)} ${N(96)} ${N(58)}" fill="none" stroke="#2c2440" stroke-width="7" opacity=".8"/>`;
    }
    // ---- head: skull + snout + jaw
    dr += `<path d="M700 356 C740 330 792 336 812 374 C830 410 806 446 764 458 C726 470 680 468 646 460 L646 460 Z" fill="${D}"/>`;
    dr += `<path d="M646 380 C600 372 540 384 480 400 C440 410 404 418 386 432 C368 448 388 462 420 466 C470 470 540 468 600 462 C640 458 656 444 656 414 Z" fill="${D}"/>`;
    dr += `<path d="M392 440 C450 452 520 456 580 452 C610 450 620 462 596 470 C540 484 470 480 424 466 C400 458 384 448 392 440 Z" fill="${BELLY}"/>`;
    // mouth line + teeth
    dr += `<path d="M396 442 C470 454 540 458 596 452" fill="none" stroke="#0b0812" stroke-width="7"/>`;
    for (let k = 0; k < 9; k++) {
      const x = 410 + k * 21;
      dr += `<path d="M${x} 448 l7 15 l7 -13 Z" fill="#efe8d4" opacity=".92"/>`;
      if (k % 2) dr += `<path d="M${x + 4} 456 l6 -14 l6 12 Z" fill="#e2d9c2" opacity=".7"/>`;
    }
    // brow ridge, eye
    dr += `<path d="M624 366 C654 348 696 344 722 358 C696 376 656 382 624 366 Z" fill="#221b33"/>`;
    dr += `${ell(668, 382, 20, 13, '#ffc247')}${ell(668, 382, 5.4, 13, '#2a0f03')}${circ(662, 377, 3.4, '#fff6d8', 'opacity=".9"')}`;
    dr += `${circ(668, 382, 44, `url(#${P}warm)`, 'opacity=".35"')}`;
    // horns (thick, tapering, swept back)
    dr += `<path d="M726 350 C782 322 838 286 880 246 C892 292 872 344 838 386 C804 428 758 448 720 442 C744 414 748 384 726 350 Z" fill="${D}"/>`;
    dr += `<path d="M726 350 C782 322 838 286 880 246" fill="none" stroke="${COOL}.40)" stroke-width="5"/>`;
    dr += `<path d="M712 404 C760 396 812 384 856 362 C842 396 806 424 766 438 C738 448 716 436 712 404 Z" fill="#221b33"/>`;
    // cheek spikes
    for (let k = 0; k < 3; k++) dr += `<path d="M${700 + k * 18} ${426 + k * 6} l34 10 l-28 20 Z" fill="#221b33"/>`;
    // back spikes
    for (let k = 0; k < 7; k++) {
      const t = k / 6, x = 980 + t * 372, y = 522 + t * 108 - Math.sin(t * 3.1) * 40;
      dr += `<path d="M${N(x)} ${N(y + 20)} l${N(30 - k * 2)} ${N(-42 + k * 4)} l${N(30)} ${N(34)} Z" fill="#221b33"/>`;
    }
    // foreleg with claws
    dr += `<path d="M918 668 C896 730 878 792 872 830 L936 842 C954 794 970 730 976 690 Z" fill="${D}"/>`;
    for (let k = 0; k < 4; k++) dr += `<path d="M${N(872 + k * 17)} ${N(832)} q4 30 16 34 q13 2 11 -22 Z" fill="#efe8d4" opacity=".82"/>`;
    // rim lights
    dr += `<g fill="none" stroke-linecap="round">
      <path d="M388 430 C440 408 512 392 566 384 C620 376 662 366 700 352" stroke="#ffb060" stroke-width="4" opacity=".28"/>
      <path d="M726 350 C782 322 838 286 880 246" stroke="${COOL}.40)" stroke-width="5"/>
      <path d="M760 300 C900 420 1010 552 1074 528" stroke="${COOL}.24)" stroke-width="5"/>
      <path d="M1074 528 C1200 514 1326 578 1360 686" stroke="${COOL}.34)" stroke-width="6"/>
      <path d="M900 700 C900 796 966 864 1130 860" stroke="#ffb060" stroke-width="5" opacity=".20"/>
      <path d="M872 830 C878 792 896 730 918 668" stroke="#ffb060" stroke-width="4" opacity=".24"/>
      <path d="M1310 236 C1350 300 1340 396 1300 470" stroke="${COOL}.26)" stroke-width="5"/>
    </g>`;
    dr += `<g filter="url(#${P}blur2)" opacity=".20" class="drift"><ellipse cx="352" cy="452" rx="54" ry="22" fill="#a9b6d6"/><ellipse cx="296" cy="474" rx="70" ry="28" fill="#93a1c4" opacity=".7"/></g>`;
    dr += '</g>';

    let hoard = `<path d="M320 858 q200 -152 470 -142 q280 10 440 106 q-306 82 -910 36 Z" fill="#2e220b"/>`;
    const hr = rng(777);
    for (let i = 0; i < 340; i++) {
      const t = hr(), x = 330 + t * 780 + R(hr, -80, 80), y = 748 + Math.pow(t, .5) * 46 + R(hr, 0, 78);
      const rad = R(hr, 5, 14) * (0.6 + t * .7);
      hoard += ell(x, y, rad, rad * .58, `url(#${P}gold)`, `opacity="${R(hr, .45, .95).toFixed(2)}"`);
      hoard += `<path d="M${N(x - rad * .5)} ${N(y - rad * .3)} q${N(rad * .5)} ${N(-rad * .3)} ${N(rad)} 0" stroke="#fff3c4" stroke-width="1.2" fill="none" opacity=".35"/>`;
    }
    hoard += `<g>
      ${rct(462, 754, 150, 22, `url(#${P}gold)`)}${rct(468, 730, 150, 20, `url(#${P}gold)`)}${rct(476, 708, 132, 18, `url(#${P}gold)`)}
      ${ln(462, 754, 612, 754, '#7a5312', 2.4, .8)}${ln(468, 730, 618, 730, '#7a5312', 2.2, .7)}${ln(476, 708, 608, 708, '#7a5312', 2, .6)}
      <path d="M700 740 q0 -54 34 -54 q34 0 34 54 Z" fill="url(#${P}gold)"/>
      <path d="M700 730 h68" stroke="#7a5312" stroke-width="3"/>
      <path d="M768 740 q30 -10 36 14 q-30 8 -36 -8 Z" fill="url(#${P}gold)"/>
      <path d="M634 768 l12 -46 l16 20 l14 -32 l14 32 l16 -20 l12 46 Z" fill="url(#${P}gold)"/>
      <path d="M556 812 l-34 -142 q34 -30 68 0 l-18 142 Z" fill="#4a5262" opacity=".5"/>
      <path d="M556 812 l-34 -142 q34 -30 68 0" fill="none" stroke="rgba(233,200,119,.4)" stroke-width="3"/>
      <g>
        ${ell(1006, 790, 58, 50, '#0d0a14', 'opacity=".55"')}
        ${circ(1006, 780, 54, '#2b3446')}
        ${circ(1002, 776, 48, '#3f4b62')}
        ${ell(990, 764, 34, 28, '#56637e', 'opacity=".55"')}
        <circle cx="1006" cy="780" r="54" fill="none" stroke="#e9c877" stroke-width="3.4" opacity=".55"/>
        <circle cx="1006" cy="780" r="46" fill="none" stroke="#0b0913" stroke-width="2.4" opacity=".5"/>
        ${ln(1006, 742, 1006, 818, '#0b0913', 3, .35)}
        ${circ(1006, 780, 17, `url(#${P}gold)`)}
        ${circ(1004, 777, 7, '#fff3c4', 'opacity=".55"')}
        <path d="M966 748 a54 54 0 0 1 34 -20" fill="none" stroke="#cdd8ee" stroke-width="3.4" opacity=".45" stroke-linecap="round"/>
      </g>
    </g>`;
    return `${defs(P)}${cave}
      ${dr}
      ${hoard}
      ${ell(740, 800, 480, 150, `url(#${P}warm)`, 'opacity=".32"')}
      ${ell(1350, 420, 320, 380, `url(#${P}cool)`, 'opacity=".13"')}
      ${vedge(P, 240, 230, 185)}
      ${motes(19, 360, 1300, 320, 800, 18, '#ffdca8')}
      ${fog(P, 830, .05, 1700)}
    `;
  }

  // ================================================================== BOARD
  function board() {
    const P = 'bd';
    let notes = '';
    const nr = rng(414);
    const pins = ['#c0392b', '#e9c877', '#7fa8d8', '#8fd39a', '#d8845b'];
    for (let i = 0; i < 7; i++) {
      const x = 470 + (i % 4) * 168 + R(nr, -12, 12), y = 300 + Math.floor(i / 4) * 196 + R(nr, -14, 14);
      const w = R(nr, 116, 148), h = R(nr, 128, 158), rot = R(nr, -6, 6);
      notes += `<g transform="translate(${N(x)} ${N(y)}) rotate(${N(rot)})">
        <rect x="-6" y="4" width="${N(w)}" height="${N(h)}" fill="#000" opacity=".35"/>
        <rect width="${N(w)}" height="${N(h)}" fill="#d9cbaa"/>
        <rect width="${N(w)}" height="${N(h)}" fill="url(#${P}paper)"/>
        ${circ(w / 2, 12, 5.4, pins[i % pins.length])}
        ${circ(w / 2 - 1.4, 10.6, 1.8, '#fff', 'opacity=".6"')}
        ${(() => { let s = ''; for (let k = 0; k < 5; k++) s += `<path d="M14 ${34 + k * 17} h${N(w - 28 - (k === 4 ? w * .4 : 0))}" stroke="rgba(60,40,20,.45)" stroke-width="2.2" stroke-linecap="round"/>`; return s; })()}
      </g>`;
    }
    return `${defs(P)}${rct(0, 0, 1600, 900, '#12101a')}
      <defs><linearGradient id="${P}paper" x1="0" y1="0" x2=".6" y2="1">
        <stop offset="0" stop-color="#efe4c8"/><stop offset="1" stop-color="#c3b090"/></linearGradient></defs>
      ${ashlar(-20, -20, 1640, 940, 63, { rowH: 48, base: '#232131' })}
      <!-- board -->
      ${rct(392, 196, 816, 560, '#000', 'opacity=".4"')}
      ${planks(376, 180, 816, 560, 17, { pw: 58, base: '#2a1a0c' })}
      ${rct(376, 180, 816, 14, '#40260f')}${rct(376, 726, 816, 14, '#40260f')}
      ${rct(376, 180, 14, 560, '#40260f')}${rct(1178, 180, 14, 560, '#40260f')}
      ${rct(376, 180, 816, 4, 'rgba(255,220,170,.14)')}
      ${notes}
      <!-- rope + lantern -->
      ${ln(1260, 0, 1260, 236, '#211710', 5)}
      <path d="M1226 236 h68 l-10 62 h-48 Z" fill="#141020" stroke="rgba(233,200,119,.25)" stroke-width="2"/>
      ${circ(1260, 268, 96, `url(#${P}warm)`, 'opacity=".45"')}
      ${circ(1260, 268, 12, '#ffd08a', 'class="flame"')}
      ${rct(1220, 296, 80, 8, '#1b1310')}
      <!-- bench under the board -->
      ${planks(-20, 786, 1640, 26, 5, { pw: 96, base: '#2a1a0c' })}
      ${rct(-20, 812, 1640, 120, '#120c08')}
      ${ln(180, 812, 170, 900, '#0d0805', 12)}${ln(1420, 812, 1430, 900, '#0d0805', 12)}
      ${ell(800, 760, 460, 120, `url(#${P}warm)`, 'opacity=".18"')}
      ${vedge(P, 295, 295, 185)}
      ${motes(29, 400, 1200, 200, 700, 20)}
    `;
  }

  // ================================================================== ARENA
  function arena() {
    const P = 'ar';
    // Two forearms as converging wedges with compact fists at the apex: the V
    // shape and the wrist straps carry the read, no anatomy needed.
    const arm = (mirror, tone, light, fy) => `<g${mirror ? ' transform="translate(1600 0) scale(-1 1)"' : ''}>
      <path d="M60 930 L640 520" stroke="#241c33" stroke-width="150" stroke-linecap="round" fill="none"/>
      <path d="M60 930 L640 520" stroke="${tone}" stroke-width="132" stroke-linecap="round" fill="none"/>
      <path d="M60 930 L640 520" stroke="${light}" stroke-width="126" stroke-linecap="round" fill="none" transform="translate(-16 -22)"/>
      <path d="M96 892 L600 556" stroke="rgba(255,224,190,.22)" stroke-width="14" stroke-linecap="round" fill="none" transform="translate(-30 -28)"/>
      <path d="M560 560 l96 -70" stroke="#4c3d6a" stroke-width="40" stroke-linecap="round" fill="none" transform="translate(-6 -14)" opacity=".55"/>
      <path d="M470 660 l86 22 l-30 74 l-86 -22 Z" fill="#5e2530"/>
      <path d="M470 660 l86 22" stroke="rgba(255,255,255,.26)" stroke-width="3"/>
      <path d="M470 660 l86 22 l-6 16 l-86 -22 Z" fill="#3d1620"/>
      <!-- fist -->
      <path d="M600 ${fy + 54} C588 ${fy - 6} 616 ${fy - 46} 664 ${fy - 56} C714 ${fy - 66} 750 ${fy - 40} 752 ${fy + 2} C754 ${fy + 46} 722 ${fy + 70} 682 ${fy + 68} C636 ${fy + 66} 608 ${fy + 62} 600 ${fy + 54} Z" fill="#4b3d6b"/>
      ${ell(690, fy - 14, 52, 40, `url(#${P}warm)`, 'opacity=".55"')}
      <g fill="#564776">
        <circle cx="626" cy="${fy - 30}" r="16"/><circle cx="648" cy="${fy - 48}" r="15"/><circle cx="672" cy="${fy - 54}" r="14"/>
      </g>
      <path d="M602 ${fy + 46} C592 ${fy - 2} 618 ${fy - 42} 662 ${fy - 52}" fill="none" stroke="rgba(255,240,212,.62)" stroke-width="4.6"/>
      <path d="M668 ${fy - 56} C712 ${fy - 64} 746 ${fy - 38} 748 ${fy + 2}" fill="none" stroke="rgba(255,240,212,.36)" stroke-width="4"/>
      <g fill="none" stroke="#241a30" stroke-width="3.8" opacity=".8">
        <path d="M618 ${fy + 8} q34 16 70 8"/><path d="M626 ${fy + 30} q30 12 62 4"/>
      </g>
      <path d="M628 ${fy - 50} C672 ${fy - 62} 712 ${fy - 46} 724 ${fy - 12} C704 ${fy - 38} 668 ${fy - 48} 628 ${fy - 42} Z" fill="#564776" opacity=".9"/>
      <ellipse cx="676" cy="${fy + 40}" rx="70" ry="14" fill="#1b1428" opacity=".35"/>
    </g>`;
    const table = `<g>
      <path d="M-40 700 h1680 l-46 46 H-40 Z" fill="#63441f"/>
      <path d="M-40 746 h1680 v154 H-40 Z" fill="#2a1a0c"/>
      <path d="M-40 700 h1680" stroke="rgba(255,220,170,.4)" stroke-width="4"/>
      <path d="M-40 746 h1680" stroke="#140c05" stroke-width="7"/>
      ${(() => { const q = rng(12); let s = ''; for (let k = 0; k < 30; k++) s += `<path d="M${N(R(q, -20, 1600))} ${N(R(q, 706, 738))} q${N(R(q, 30, 90))} ${N(R(q, -4, 4))} ${N(R(q, 60, 150))} ${N(R(q, -3, 3))}" stroke="rgba(0,0,0,.32)" stroke-width="2" fill="none"/>`; return s; })()}
      ${(() => { const q = rng(13); let s = ''; for (let k = 0; k < 14; k++) s += `<path d="M${N(k * 130 - 40)} 750 v150" stroke="rgba(0,0,0,.45)" stroke-width="3"/>`; return s; })()}
      ${mug(120, 700, 2.6, P)}${mug(1480, 700, 2.4, P)}
      ${ell(400, 706, 13, 7, '#e9c877')}${ell(434, 700, 11, 5.5, '#e9c877')}${ell(372, 698, 8, 4, '#e9c877')}
      ${ell(1180, 702, 96, 20, '#8a5b1e', 'opacity=".5"')}
      <!-- elbow pads -->
      <path d="M470 706 q60 -16 120 0 q-8 26 -60 26 q-52 0 -60 -26 Z" fill="#191324"/>
      <path d="M1010 706 q60 -16 120 0 q-8 26 -60 26 q-52 0 -60 -26 Z" fill="#191324"/>
    </g>`;
    let crowd = '';
    const cr = rng(99);
    for (let i = 0; i < 14; i++) {
      const x = -20 + i * 120 + R(cr, -18, 18), h = R(cr, 130, 180), y = 210 + R(cr, -10, 10);
      crowd += `<g opacity="${R(cr, .4, .7).toFixed(2)}">
        <path d="M${N(x - 38)} ${N(y + h)} q8 -${N(h * .7)} 38 -${N(h * .7)} q30 0 38 ${N(h * .7)} Z" fill="#171128"/>
        <circle cx="${N(x)}" cy="${N(y + h * .1)}" r="25" fill="#171128"/></g>`;
    }
    return `${defs(P)}${rct(0, 0, 1600, 900, '#150f1f')}
      ${timber(-20, 0, 1640, 300, 13, { field: '#2f2438', post: 46 })}
      ${crowd}
      ${fog(P, 280, .16, 1700)}
      ${planks(-20, 300, 1640, 40, 9, { pw: 170, base: '#2f1e0d' })}
      ${rct(-20, 340, 1640, 560, '#1d1529')}
      ${ln(800, 0, 800, 130, '#221a26', 4)}
      <path d="M752 130 h96 l-16 56 h-64 Z" fill="#1e1630" stroke="rgba(233,200,119,.38)" stroke-width="2.6"/>
      ${circ(800, 186, 360, `url(#${P}warm)`, 'opacity=".5"')}
      ${circ(800, 158, 20, '#ffd08a', 'class="flame"')}
      ${circ(800, 158, 9, '#fff8e2')}
      ${ell(800, 640, 460, 230, `url(#${P}warm)`, 'opacity=".22"')}
      ${arm(false, '#3a3057', '#463a68', 508).replace('<g>', '<g transform="translate(62 0)">')}
      ${arm(true, '#332f4e', '#403a60', 552).replace('<g transform="translate(1600 0) scale(-1 1)">', '<g transform="translate(1538 0) scale(-1 1)">')}
      <!-- the clasp: shadow under the upper hand and a thumb hooked over it -->
      ${ell(800, 512, 96, 46, '#0f0a17', 'opacity=".55"')}
      <path d="M742 470 C790 452 850 462 872 496 C846 486 792 480 742 496 Z" fill="#564776"/>
      <path d="M742 470 C790 452 850 462 872 496" fill="none" stroke="rgba(255,240,212,.5)" stroke-width="4"/>
      <path d="M760 566 q44 26 92 4" stroke="#231a30" stroke-width="7" fill="none" opacity=".6"/>
      ${table}
      ${ell(800, 620, 330, 110, `url(#${P}warm)`, 'opacity=".24"')}
      ${vedge(P, 205, 205, 145)}
      ${motes(41, 520, 1080, 260, 640, 20)}
    `;
  }

  const SCENES = { gate, town, forest, tavern, forge, temple, vault, inn, graveyard, lair, board, arena };
  const cache = {};
  Object.keys(SCENES).forEach(k => {
    const paint = SCENES[k];
    SCENES[k] = () => (cache[k] || (cache[k] = paint()));   // static markup: paint once
  });
  window.LORD_SCENES = SCENES;
  if (typeof module !== 'undefined' && module.exports) module.exports = window.LORD_SCENES;
})();
