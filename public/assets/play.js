/* LORD Revival - graphical web client.
   Talks the same protocol as the terminal: SSE on /out, POST on /in.
   The server also emits structured 'ui' events so we never have to parse ANSI. */
(() => {
  'use strict';
  window.addEventListener('error', e => (window.__err = window.__err || []).push(e.message + ' @' + e.filename + ':' + e.lineno));

  const $ = s => document.querySelector(s);
  const E = {
    stage: $('#stage'), kicker: $('#kicker'), title: $('#title'), prose: $('#prose'),
    opts: $('#opts'), askWrap: $('#askWrap'), askInput: $('#askInput'), askPrompt: $('#askPrompt'),
    askForm: $('#askWrap'), askGo: $('#askGo'), askNote: $('#askNote'), subtitle: $('#subtitle'),
    hud: $('#hudStats'), hint: $('#hint'), toasts: $('#toasts'), badge: $('#badge'), panel: $('#panel'),
    face: $('#face'), pinner: $('.pinner'), snd: $('#snd'),
  };

  const S = {
    mode: 'boot', screen: null, art: null, stats: null, opts: [],
    boot: [], ask: null, scene: null, mon: null, online: 0, connected: false, queue: [],
    rstAt: 0, rstDone: false, prevTitle: null,
  };

  // ---------------------------------------------------------------- sound
  // The score is synthesised at runtime (assets/audio.js), so nothing is fetched and the
  // CSP never sees a media host.  One tune, seven rooms: each mood is the same melody at
  // its own tempo and register — a tavern is a brisk lute, the graveyard a slow bell.
  const AU = window.LORDAudio || null;
  const MOOD_OF = {
    gate: 'gate', town: 'town', board: 'town', forge: 'town', temple: 'town', vault: 'town',
    forest: 'forest', tavern: 'tavern', inn: 'tavern', arena: 'tavern',
    graveyard: 'graveyard', lair: 'lair',
  };
  const moodFor = id => MOOD_OF[id] || 'town';

  function sfx(name) { if (AU && AU.on()) AU.sfx(name); }
  function mood(id) { if (AU) AU.music(id); }

  // Autoplay policy: the first gesture anywhere is the unlock — which is exactly the
  // "press a key, or click an option" the hint already asks for.
  function audioKick() { if (AU) AU.unlock(); paintSnd(); }

  function paintSnd() {
    const b = E.snd;
    if (!b) return;
    const on = AU ? AU.on() : false;
    b.classList.toggle('off', !on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? 'Music on' : 'Music muted');
    b.title = AU ? (on ? 'Music on — click to mute' : 'Music muted — click to play')
                 : 'This browser cannot play the score';
    b.hidden = !AU;
  }

  function toggleSnd() {
    if (!AU) return;
    AU.unlock();
    // Muting swallows its own confirmation, so click first on the way out; coming back
    // in, the click lands a beat later, once the master gain is up.
    if (AU.on()) { sfx('click'); AU.toggle(); }
    else { AU.toggle(); setTimeout(() => sfx('click'), 260); }
    paintSnd();
    toast(AU.on() ? 'Music on' : 'Music muted');
  }

  // Gold, a new level, the last hit point leaving, a wound closing: the numbers worth a sting.
  function audioStats(prev, next) {
    if (!prev || !next) return;
    if (Number(next.hp) <= 0 && Number(prev.hp) > 0) { sfx('death'); return; }
    if (Number(next.l) > Number(prev.l)) sfx('level');
    const dGold = Number(next.gold) - Number(prev.gold);
    const dHp = Number(next.hp) - Number(prev.hp);
    if (dGold) sfx('coin');                       // loot, a sale, or a purchase
    if (dHp > 0 && dGold <= 0 && Number(prev.hp) > 0) sfx('heal');

  }

  // ---------------------------------------------------------------- utilities
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let s = (seed % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n = (v, d = 0) => Number(v).toFixed(d);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- art parts
  function stars(count, seed, ymax = 560, color = '#e6ecff') {
    const r = rng(seed); let s = '';
    for (let i = 0; i < count; i++) {
      const x = r() * 1600, y = r() * ymax, rad = (0.5 + r() * 1.7).toFixed(1), o = (0.2 + r() * 0.75).toFixed(2);
      s += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${rad}" fill="${color}" opacity="${o}" class="tw" style="animation-delay:${(r() * 7).toFixed(1)}s"/>`;
    }
    return s;
  }

  function ridge(baseY, amp, seed, fill, op = 1) {
    const r = rng(seed); let d = `M -120 940 L -120 ${(baseY + (r() - 0.5) * amp).toFixed(0)}`;
    let px = -120, py = baseY;
    for (let x = -40; x <= 1720; x += 130) {
      const y = baseY + (r() - 0.5) * 2 * amp;
      d += ` Q ${((px + x) / 2).toFixed(0)} ${py.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)}`;
      px = x; py = y;
    }
    d += ` L 1720 940 Z`;
    return `<path d="${d}" fill="${fill}" opacity="${op}"/>`;
  }

  function pines(count, baseY, hMin, hMax, seed, fill, op = 1, x0 = -60, x1 = 1660) {
    const r = rng(seed); let s = '';
    for (let i = 0; i < count; i++) {
      const x = x0 + (x1 - x0) * (i + r() * 0.7) / count;
      const h = hMin + r() * (hMax - hMin), w = h * (0.36 + r() * 0.12);
      s += `<path d="M${n(x)} ${n(baseY)} L${n(x - w / 2)} ${n(baseY)} L${n(x - w * 0.12)} ${n(baseY - h * 0.45)} L${n(x - w * 0.3)} ${n(baseY - h * 0.42)} L${n(x)} ${n(baseY - h)} L${n(x + w * 0.3)} ${n(baseY - h * 0.42)} L${n(x + w * 0.12)} ${n(baseY - h * 0.45)} L${n(x + w / 2)} ${n(baseY)} Z" fill="${fill}" opacity="${op}"/>`;
      s += `<rect x="${n(x - 2)}" y="${n(baseY - 12)}" width="4" height="14" fill="${fill}" opacity="${op}"/>`;
    }
    return s;
  }

  // Moons are drawn in their real phase: unlit disc, then a lit shape bounded by the limb
  // and an elliptical terminator. Two arcs, exact at new, quarter and full.
  let moonSeq = 0;
  function moon(x, y, rad, tint = '#f3ecd6') {
    const sky = S.sky || { v: 4, l: 4 };
    const ph = (/cfe6ff|e8f2ff|dfe8ff/.test(tint) ? sky.l : sky.v) | 0;
    const f = (1 - Math.cos(2 * Math.PI * ph / 8)) / 2, waxing = ph < 4;
    const rx = Math.max(0.01, rad * Math.abs(1 - 2 * f));
    const limb = waxing ? 1 : 0, term = f > 0.5 ? (waxing ? 1 : 0) : (waxing ? 0 : 1);
    const lit = `M ${x} ${y - rad} A ${rad} ${rad} 0 0 ${limb} ${x} ${y + rad}`
      + ` A ${rx} ${rad} 0 0 ${term} ${x} ${y - rad} Z`;
    const cid = 'mp' + (++moonSeq);
    return `<circle cx="${x}" cy="${y}" r="${rad * 2.6}" fill="url(#moonglow)"/>
      <circle cx="${x}" cy="${y}" r="${rad}" fill="#161a2b"/>
      <path d="${lit}" fill="${tint}"/>
      <clipPath id="${cid}"><path d="${lit}"/></clipPath>
      <g clip-path="url(#${cid})">
        <circle cx="${x - rad * 0.3}" cy="${y - rad * 0.25}" r="${rad * 0.16}" fill="#d9d0b6" opacity=".55"/>
        <circle cx="${x + rad * 0.35}" cy="${y + rad * 0.2}" r="${rad * 0.11}" fill="#d9d0b6" opacity=".45"/>
        <circle cx="${x + rad * 0.05}" cy="${y + rad * 0.45}" r="${rad * 0.08}" fill="#d9d0b6" opacity=".4"/>
      </g>`;
  }

  function fog(y, color = '#aab6d8', op = 0.1) {
    return `<g class="drift"><ellipse cx="500" cy="${y}" rx="620" ry="46" fill="${color}" opacity="${op}"/>
      <ellipse cx="1100" cy="${y + 26}" rx="700" ry="52" fill="${color}" opacity="${op * 0.8}"/>
      <ellipse cx="820" cy="${y - 18}" rx="420" ry="30" fill="${color}" opacity="${op * 0.7}"/></g>`;
  }

  function torch(x, y, scale = 1) {
    return `<g transform="translate(${x} ${y}) scale(${scale})">
      <ellipse cx="0" cy="-6" rx="26" ry="30" fill="url(#torchglow)"/>
      <rect x="-2.5" y="-18" width="5" height="30" rx="2" fill="#2b1d12"/>
      <path d="M0 -46 C 9 -34 10 -26 0 -18 C -10 -26 -9 -34 0 -46 Z" fill="#ff9a3c" class="flame"/>
      <path d="M0 -38 C 5 -30 5 -25 0 -21 C -5 -25 -5 -30 0 -38 Z" fill="#ffe8a3" class="flame"/></g>`;
  }

  // ---------------------------------------------------------------- interiors
  function wall(colors) {
    return `<rect width="1600" height="900" fill="url(#wall)"/>`;
  }

  function sceneGate() {
    return `<defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080b1c"/><stop offset=".55" stop-color="#161231"/><stop offset="1" stop-color="#2a1b33"/></linearGradient>
      <radialGradient id="moonglow"><stop offset="0" stop-color="#f5eed8" stop-opacity=".5"/><stop offset="1" stop-color="#f5eed8" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
      <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1526"/><stop offset="1" stop-color="#0a0810"/></linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    ${stars(150, 7, 620)}
    ${moon(1210, 165, 62)}
    ${ridge(700, 90, 21, '#100e20', 1)}
    ${ridge(760, 55, 33, '#171129', 1)}
    ${pines(26, 790, 90, 190, 12, '#0c0a18', .95, -80, 1700)}
    <rect y="770" width="1600" height="130" fill="url(#ground)"/>
    ${fog(806, '#9aa8d0', .07)}
    <!-- gate towers -->
    <g fill="#0d0b16">
      <rect x="560" y="300" width="120" height="470" rx="6"/>
      <rect x="920" y="300" width="120" height="470" rx="6"/>
      <path d="M540 300 L600 232 L660 300 Z"/><path d="M940 300 L1000 232 L1060 300 Z"/>
      <path d="M640 770 L640 500 A160 160 0 0 1 960 500 L960 770 L900 770 L900 520 A100 100 0 0 0 700 520 L700 770 Z"/>
      <rect x="556" y="286" width="128" height="16"/><rect x="916" y="286" width="128" height="16"/>
    </g>
    <g opacity=".85">
      <circle cx="600" cy="420" r="9" fill="#ffd489" opacity=".9"/>
      <circle cx="1000" cy="420" r="9" fill="#ffd489" opacity=".9"/>
    </g>
    ${torch(690, 640, 1.1)}${torch(910, 640, 1.1)}
    <!-- road -->
    <path d="M740 900 L800 770 L880 770 L900 900 Z" fill="#221b30" opacity=".8"/>
    ${fog(880, '#8f9cc4', .05)}
  `;

  }

  function sceneTown() {
    const r = rng(5); let houses = '';
    let x = -40;
    while (x < 1650) {
      const w = 90 + r() * 110, h = 140 + r() * 190, y = 660 - h;
      houses += `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h + 160)}" fill="#0e0c19"/>`;
      houses += `<path d="M${n(x - 8)} ${n(y)} L${n(x + w / 2)} ${n(y - 46 - r() * 30)} L${n(x + w + 8)} ${n(y)} Z" fill="#08060f"/>`;
      if (r() > .45) houses += `<rect x="${n(x + w * .6)}" y="${n(y - 60)}" width="10" height="34" fill="#08060f"/>`;
      // lit window
      const wx = x + w * (.2 + r() * .5), wy = y + 34 + r() * (h * .5);
      houses += `<rect x="${n(wx)}" y="${n(wy)}" width="13" height="17" fill="#ffcc7a" opacity="${(.35 + r() * .5).toFixed(2)}" class="tw"/>`;
      x += w + 6 + r() * 26;
    }
    return `<defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0a1e"/><stop offset=".5" stop-color="#20162f"/><stop offset="1" stop-color="#40243a"/></linearGradient>
      <radialGradient id="moonglow"><stop offset="0" stop-color="#f5eed8" stop-opacity=".45"/><stop offset="1" stop-color="#f5eed8" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
      <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1424"/><stop offset="1" stop-color="#07060d"/></linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    ${stars(110, 3, 520)}
    ${moon(1330, 140, 54)}
    ${ridge(700, 70, 9, '#130f22', 1)}
    ${houses}
    <rect y="820" width="1600" height="80" fill="url(#ground)"/>
    ${torch(330, 760, 1)}${torch(1270, 760, 1)}
    <ellipse cx="800" cy="880" rx="520" ry="60" fill="#3a2c46" opacity=".35"/>
    ${fog(830, '#a6b0d6', .06)}
  `;
  }

  function sceneForest(withMonster) {
    return `<defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a14"/><stop offset=".5" stop-color="#0b1b26"/><stop offset="1" stop-color="#0d2129"/></linearGradient>
      <radialGradient id="moonglow"><stop offset="0" stop-color="#cfe6ff" stop-opacity=".55"/><stop offset="1" stop-color="#cfe6ff" stop-opacity="0"/></radialGradient>
      <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1a1d"/><stop offset="1" stop-color="#04070a"/></linearGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    ${stars(190, 11, 640, '#dbe9ff')}
    ${moon(330, 150, 70, '#e8f2ff')}
    ${ridge(690, 100, 4, '#08131a', 1)}
    ${pines(22, 800, 120, 250, 17, '#0a171c', .9, -80, 1700)}
    ${fog(760, '#9fc0cf', .12)}
    ${pines(14, 860, 220, 420, 29, '#060f13', 1, -100, 1700)}
    ${pines(9, 900, 300, 520, 41, '#03080b', 1, -120, 1700)}
    <rect y="840" width="1600" height="60" fill="url(#ground)"/>
    ${fog(880, '#b7d2dd', .07)}
    <g class="flies">
      <circle cx="240" cy="700" r="2.4" fill="#d9ff9c" class="tw"/><circle cx="1180" cy="640" r="2" fill="#d9ff9c" class="tw" style="animation-delay:1.2s"/>
      <circle cx="1430" cy="760" r="2.6" fill="#d9ff9c" class="tw" style="animation-delay:2.4s"/><circle cx="620" cy="780" r="1.8" fill="#d9ff9c" class="tw" style="animation-delay:3.1s"/>
      <circle cx="960" cy="720" r="2.2" fill="#d9ff9c" class="tw" style="animation-delay:4.3s"/>
    </g>
  `;
  }

  function sceneTavern() {
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a12"/><stop offset=".6" stop-color="#1b1109"/><stop offset="1" stop-color="#0d0805"/></linearGradient>
      <radialGradient id="hearth" cx=".5" cy=".7"><stop offset="0" stop-color="#ffb347" stop-opacity=".75"/><stop offset=".45" stop-color="#ff6b1f" stop-opacity=".3"/><stop offset="1" stop-color="#ff6b1f" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241508"/><stop offset="1" stop-color="#0a0603"/></linearGradient>
    </defs>
    ${wall()}
    <!-- beams -->
    <g fill="#150d06">
      <rect x="0" y="120" width="1600" height="26"/><rect x="0" y="300" width="1600" height="14" opacity=".7"/>
      <rect x="300" y="0" width="26" height="300"/><rect x="900" y="0" width="26" height="300"/><rect x="1320" y="0" width="26" height="300"/>
    </g>
    <!-- hearth -->
    <g>
      <ellipse cx="430" cy="640" rx="330" ry="260" fill="url(#hearth)"/>
      <path d="M300 700 L300 470 Q430 400 560 470 L560 700 Z" fill="#0b0703"/>
      <path d="M330 700 L330 500 Q430 445 530 500 L530 700 Z" fill="#1a0f06"/>
      <path d="M380 700 Q430 560 480 700 Z" fill="#ff8a2b" class="flame"/>
      <path d="M405 700 Q432 610 462 700 Z" fill="#ffd98a" class="flame"/>
      <rect x="286" y="690" width="288" height="26" rx="6" fill="#120b05"/>
    </g>
    <!-- tables -->
    <g fill="#0e0804">
      <rect x="700" y="700" width="300" height="22" rx="6"/><rect x="720" y="722" width="18" height="110"/><rect x="960" y="722" width="18" height="110"/>
      <rect x="1140" y="660" width="240" height="20" rx="6"/><rect x="1160" y="680" width="16" height="90"/><rect x="1340" y="680" width="16" height="90"/>
    </g>
    <!-- mugs -->
    <g fill="#3a2412">
      <rect x="760" y="672" width="26" height="28" rx="4"/><rect x="800" y="678" width="22" height="22" rx="4"/>
      <path d="M770 672 q10 -14 20 0" stroke="#d8b57a" stroke-width="3" fill="none" opacity=".5"/>
    </g>
    <!-- hanging lamps -->
    <g>
      <line x1="1180" y1="120" x2="1180" y2="230" stroke="#241708" stroke-width="3"/>
      <path d="M1150 230 L1210 230 L1198 286 L1162 286 Z" fill="#2b1b0c"/>
      <circle cx="1180" cy="258" r="14" fill="#ffce7c" class="flame"/>
      <circle cx="1180" cy="258" r="40" fill="#ffb347" opacity=".16"/>
    </g>
    <g>
      <line x1="700" y1="120" x2="700" y2="210" stroke="#241708" stroke-width="3"/>
      <path d="M676 210 L724 210 L716 256 L684 256 Z" fill="#2b1b0c"/>
      <circle cx="700" cy="233" r="11" fill="#ffce7c" class="flame"/>
    </g>
    <rect y="830" width="1600" height="70" fill="url(#floor)"/>
    ${fog(700, '#c88a44', .06)}
  `;
  }

  function sceneForge() {
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#231a16"/><stop offset="1" stop-color="#0b0806"/></linearGradient>
      <radialGradient id="forge" cx=".5" cy=".5"><stop offset="0" stop-color="#ffd08a" stop-opacity=".95"/><stop offset=".3" stop-color="#ff8434" stop-opacity=".55"/><stop offset="1" stop-color="#ff6b1f" stop-opacity="0"/></radialGradient>
      <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b7280"/><stop offset="1" stop-color="#2b3038"/></linearGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
    </defs>
    ${wall()}
    <g fill="#0e0a08"><rect x="0" y="80" width="1600" height="18"/><rect x="200" y="0" width="20" height="300"/></g>
    <!-- forge fire -->
    <ellipse cx="1080" cy="470" rx="420" ry="330" fill="url(#forge)"/>
    <g>
      <rect x="880" y="470" width="400" height="230" rx="10" fill="#100b08"/>
      <path d="M920 470 Q1080 380 1240 470 Z" fill="#1b1109"/>
      <ellipse cx="1080" cy="500" rx="150" ry="60" fill="#ff8a2b" class="flame" opacity=".9"/>
      <ellipse cx="1080" cy="505" rx="86" ry="34" fill="#ffe0a0" class="flame"/>
      <g class="sparks" fill="#ffd08a">
        <circle cx="1010" cy="430" r="2.4"/><circle cx="1130" cy="404" r="2"/><circle cx="1070" cy="380" r="2.8"/>
        <circle cx="1160" cy="450" r="1.8"/><circle cx="990" cy="392" r="1.6"/>
      </g>
    </g>
    <!-- anvil -->
    <g transform="translate(420 640)">
      <path d="M0 0 L150 0 L160 -26 L190 -26 L196 -52 L-6 -52 L0 -26 L26 -26 Z" fill="url(#steel)"/>
      <rect x="66" y="0" width="26" height="90" fill="#2b3038"/>
      <rect x="24" y="90" width="110" height="34" rx="6" fill="#1b1f24"/>
      <circle cx="80" cy="-40" r="3" fill="#0b0d10" opacity=".6"/>
    </g>
    <!-- tool rack -->
    <g stroke="#3a3f47" stroke-width="6" fill="none" opacity=".9">
      <line x1="660" y1="230" x2="660" y2="420"/><line x1="720" y1="230" x2="720" y2="380"/><line x1="780" y1="230" x2="780" y2="440"/>
    </g>
    <rect y="820" width="1600" height="80" fill="#08060a"/>
  `;
  }

  function sceneTemple() {
    let jars = '';
    const cols = ['#7ad1a0', '#e0b25c', '#b98ce0', '#e08c8c', '#8cc4e0'];
    for (let i = 0; i < 12; i++) {
      const x = 120 + (i % 6) * 90, y = 260 + Math.floor(i / 6) * 120;
      jars += `<g><rect x="${x}" y="${y}" width="46" height="60" rx="9" fill="#1a2130" stroke="rgba(255,255,255,.08)"/>
        <rect x="${x + 6}" y="${y + 24}" width="34" height="30" rx="6" fill="${cols[i % cols.length]}" opacity=".55"/>
        <rect x="${x + 12}" y="${y - 8}" width="22" height="10" rx="3" fill="#2a3548"/></g>`;
    }
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16202b"/><stop offset="1" stop-color="#080c11"/></linearGradient>
      <radialGradient id="window" cx=".5" cy=".4"><stop offset="0" stop-color="#cfe3ff" stop-opacity=".65"/><stop offset="1" stop-color="#cfe3ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ffd08a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
      <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3ff" stop-opacity=".14"/><stop offset="1" stop-color="#cfe3ff" stop-opacity="0"/></linearGradient>
    </defs>
    ${wall()}
    <!-- arched window -->
    <g transform="translate(1120 90)">
      <ellipse cx="140" cy="140" rx="300" ry="260" fill="url(#window)" opacity=".5"/>
      <path d="M20 420 L20 190 A120 120 0 0 1 260 190 L260 420 Z" fill="#0a1220" stroke="rgba(207,227,255,.25)" stroke-width="3"/>
      <path d="M20 420 L20 190 A120 120 0 0 1 260 190 L260 420 Z" fill="#16283c" opacity=".6"/>
      <line x1="140" y1="70" x2="140" y2="420" stroke="rgba(207,227,255,.2)" stroke-width="3"/>
      <line x1="20" y1="250" x2="260" y2="250" stroke="rgba(207,227,255,.2)" stroke-width="3"/>
      <path d="M20 190 A120 120 0 0 1 260 190 L260 250 L20 250 Z" fill="#0f1c2b" opacity=".5"/>
    </g>
    <path d="M1160 300 L1500 760 L1120 760 Z" fill="url(#beam)" opacity=".5"/>
    ${jars}
    <!-- counter -->
    <g>
      <rect x="60" y="620" width="880" height="26" rx="6" fill="#131a22"/>
      <rect x="60" y="646" width="880" height="14" fill="#0c1116"/>
      <rect x="120" y="540" width="90" height="80" rx="8" fill="#0f1620" stroke="rgba(255,255,255,.07)"/>
      <rect x="240" y="560" width="60" height="60" rx="6" fill="#0f1620" stroke="rgba(255,255,255,.07)"/>
      <circle cx="300" cy="540" r="26" fill="#2a2118"/><path d="M282 540 q18 -34 36 0 z" fill="#7ad1a0" opacity=".7"/>
    </g>
    ${torch(560, 560, .9)}
    <rect y="820" width="1600" height="80" fill="#060a0e"/>
    ${fog(760, '#9fc4d8', .05)}
  `;
  }

  function sceneVault() {
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1b22"/><stop offset="1" stop-color="#08080c"/></linearGradient>
      <radialGradient id="goldglow"><stop offset="0" stop-color="#ffd479" stop-opacity=".55"/><stop offset="1" stop-color="#ffd479" stop-opacity="0"/></radialGradient>
      <linearGradient id="door" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2c2d35"/><stop offset=".5" stop-color="#1a1b21"/><stop offset="1" stop-color="#3a3c46"/></linearGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".4"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
    </defs>
    ${wall()}
    <g fill="#101016" opacity=".9"><rect x="60" y="0" width="52" height="900"/><rect x="1490" y="0" width="52" height="900"/></g>
    <g transform="translate(800 430)">
      <circle r="300" fill="#0d0d12"/>
      <circle r="285" fill="url(#door)" stroke="#4a4c58" stroke-width="6"/>
      <circle r="215" fill="none" stroke="#4a4c58" stroke-width="3" opacity=".7"/>
      <circle r="120" fill="#23252c" stroke="#50535f" stroke-width="4"/>
      <g stroke="#4a4c58" stroke-width="10" stroke-linecap="round">
        <line x1="-200" y1="0" x2="-120" y2="0"/><line x1="200" y1="0" x2="120" y2="0"/>
        <line x1="0" y1="-200" x2="0" y2="-120"/><line x1="0" y1="200" x2="0" y2="120"/>
        <line x1="-142" y1="-142" x2="-86" y2="-86"/><line x1="142" y1="142" x2="86" y2="86"/>
        <line x1="-142" y1="142" x2="-86" y2="86"/><line x1="142" y1="-142" x2="86" y2="-86"/>
      </g>
      <circle r="34" fill="#d8b46a" opacity=".85"/><circle r="16" fill="#1a1a20"/>
    </g>
    <ellipse cx="800" cy="790" rx="420" ry="110" fill="url(#goldglow)"/>
    <g>
      <rect x="470" y="760" width="660" height="26" rx="6" fill="#12131a"/>
      <g fill="#e8c47a">
        <circle cx="560" cy="748" r="13"/><circle cx="596" cy="742" r="11"/><circle cx="632" cy="750" r="14"/>
        <circle cx="980" cy="746" r="12"/><circle cx="1020" cy="752" r="14"/><circle cx="1058" cy="744" r="11"/>
      </g>
    </g>
    <rect y="820" width="1600" height="80" fill="#07070b"/>
  `;
  }

  function sceneInn() {
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241a14"/><stop offset="1" stop-color="#0b0806"/></linearGradient>
      <radialGradient id="candle"><stop offset="0" stop-color="#ffd08a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ffd08a" stop-opacity=".4"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
    </defs>
    ${wall()}
    <g fill="#0f0a07"><rect x="0" y="140" width="1600" height="24"/><rect x="180" y="0" width="22" height="300"/><rect x="1380" y="0" width="22" height="300"/></g>
    <!-- beds -->
    <g>
      <rect x="140" y="540" width="360" height="70" rx="10" fill="#1a120c"/>
      <rect x="140" y="500" width="360" height="48" rx="10" fill="#2a1c12"/>
      <path d="M170 500 q60 -40 130 0 q60 -30 120 4 l0 44 l-250 0 z" fill="#3b2a1c"/>
      <rect x="140" y="610" width="16" height="150" fill="#150e09"/><rect x="484" y="610" width="16" height="150" fill="#150e09"/>
      <rect x="1100" y="540" width="360" height="70" rx="10" fill="#1a120c"/>
      <rect x="1100" y="500" width="360" height="48" rx="10" fill="#2a1c12"/>
      <path d="M1130 500 q60 -40 130 0 q60 -30 120 4 l0 44 l-250 0 z" fill="#3b2a1c"/>
      <rect x="1100" y="610" width="16" height="150" fill="#150e09"/><rect x="1444" y="610" width="16" height="150" fill="#150e09"/>
    </g>
    <!-- window -->
    <g transform="translate(700 120)">
      <rect width="200" height="240" fill="#0b1524" stroke="rgba(207,227,255,.18)" stroke-width="4"/>
      <line x1="100" y1="0" x2="100" y2="240" stroke="rgba(207,227,255,.18)" stroke-width="4"/>
      <line x1="0" y1="120" x2="200" y2="120" stroke="rgba(207,227,255,.18)" stroke-width="4"/>
      <circle cx="146" cy="60" r="18" fill="#e8eefc" opacity=".85"/>
      <circle cx="60" cy="170" r="1.6" fill="#fff" opacity=".8"/><circle cx="80" cy="80" r="1.2" fill="#fff" opacity=".7"/>
    </g>
    <!-- candle on table -->
    <g transform="translate(800 560)">
      <rect x="-70" y="70" width="150" height="14" rx="5" fill="#1a120c"/>
      <rect x="-6" y="20" width="12" height="50" fill="#e7dcc4"/>
      <ellipse cx="0" cy="8" rx="46" ry="60" fill="url(#candle)"/>
      <path d="M0 -2 q6 10 0 16 q-6 -6 0 -16" fill="#ffce7c" class="flame"/>
    </g>
    <rect y="820" width="1600" height="80" fill="#080503"/>
  `;
  }

  function sceneGraveyard() {
    const r = rng(88); let stones = '';
    for (let i = 0; i < 9; i++) {
      const x = 120 + i * 170 + r() * 60, h = 90 + r() * 70, w = 54 + r() * 30, y = 720 - h;
      const lean = (r() - 0.5) * 10;
      stones += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(lean, 1)})">
        <path d="M0 ${n(h)} L0 ${n(h * 0.35)} A ${n(w / 2)} ${n(w / 2.6)} 0 0 1 ${n(w)} ${n(h * 0.35)} L${n(w)} ${n(h)} Z" fill="#0d0f14" stroke="rgba(255,255,255,.06)"/>
        <rect x="${n(w * 0.3)}" y="${n(h * 0.42)}" width="${n(w * 0.4)}" height="3" fill="rgba(255,255,255,.1)"/>
      </g>`;
    }
    return `<defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070a12"/><stop offset=".6" stop-color="#101623"/><stop offset="1" stop-color="#1a2130"/></linearGradient>
      <radialGradient id="moonglow"><stop offset="0" stop-color="#dfe8ff" stop-opacity=".5"/><stop offset="1" stop-color="#dfe8ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".45"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    ${stars(120, 55, 560, '#cdd8f0')}
    ${moon(1180, 200, 66, '#dfe8ff')}
    ${ridge(720, 60, 61, '#0b0f18', 1)}
    <!-- dead tree -->
    <g stroke="#080a0e" fill="none" stroke-linecap="round">
      <path d="M300 760 L300 420" stroke-width="26"/>
      <path d="M300 520 q-80 -40 -130 -110" stroke-width="14"/>
      <path d="M300 480 q70 -50 120 -130" stroke-width="12"/>
      <path d="M300 420 q-24 -60 -70 -90" stroke-width="9"/>
      <path d="M300 420 q30 -60 24 -120" stroke-width="8"/>
      <path d="M170 410 q-40 -20 -60 -60" stroke-width="6"/>
      <path d="M420 350 q46 -26 60 -70" stroke-width="6"/>
    </g>
    ${stones}
    ${fog(800, '#9fb0d0', .12)}
    <!-- crow -->
    <g transform="translate(330 330)" fill="#05060a">
      <ellipse rx="16" ry="9"/><circle cx="13" cy="-6" r="6"/><path d="M19 -6 l12 4 l-12 3 z"/>
      <path d="M-4 -2 q-18 -6 -26 8 q14 2 26 -2" opacity=".9"/>
    </g>
    <rect y="820" width="1600" height="80" fill="#06070a"/>
    ${fog(870, '#8fa0c4', .08)}
  `;
  }

  function sceneLair() {
    return `<defs>
      <radialGradient id="lava" cx=".5" cy=".5"><stop offset="0" stop-color="#ff7a2b" stop-opacity=".55"/><stop offset="1" stop-color="#ff4a10" stop-opacity="0"/></radialGradient>
      <linearGradient id="cave" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0e12"/><stop offset="1" stop-color="#070406"/></linearGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
      <linearGradient id="dragon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a1418"/><stop offset=".6" stop-color="#260a0d"/><stop offset="1" stop-color="#100406"/></linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#cave)"/>
    <ellipse cx="800" cy="860" rx="900" ry="320" fill="url(#lava)"/>
    <!-- stalactites -->
    <g fill="#120a0c">
      <path d="M0 0 L1700 0 L1700 90 L1560 40 L1470 130 L1380 30 L1260 110 L1180 20 L1050 100 L940 10 L820 90 L700 20 L600 110 L480 30 L380 120 L260 20 L150 90 L0 30 Z"/>
    </g>
    <!-- dragon silhouette -->
    <g transform="translate(700 300) scale(1.15)" opacity=".96">
      <path d="M0 320 C -40 240 -30 150 30 110 C 90 70 200 70 260 110 C 320 150 330 240 290 320 Z" fill="url(#dragon)"/>
      <path d="M40 120 C 20 60 -10 20 -40 -10 C 10 20 40 40 60 90 Z" fill="#2b0c10"/>
      <path d="M250 120 C 270 60 300 20 330 -10 C 280 20 250 40 230 90 Z" fill="#2b0c10"/>
      <path d="M120 90 C 130 30 150 -10 170 -30 C 165 20 160 50 150 92 Z" fill="#330d12"/>
      <path d="M180 90 C 190 40 200 0 215 -25 C 212 25 205 55 198 92 Z" fill="#2b0c10"/>
      <ellipse cx="105" cy="130" rx="9" ry="6" fill="#ff8a2b" class="flame"/>
      <ellipse cx="205" cy="130" rx="9" ry="6" fill="#ff8a2b" class="flame"/>
      <ellipse cx="105" cy="130" rx="26" ry="18" fill="#ff6b1f" opacity=".18"/>
      <ellipse cx="205" cy="130" rx="26" ry="18" fill="#ff6b1f" opacity=".18"/>
      <path d="M60 250 q90 40 200 0" stroke="#3a0f14" stroke-width="6" fill="none" opacity=".8"/>
    </g>
    <!-- hoard -->
    <g>
      <ellipse cx="430" cy="820" rx="320" ry="70" fill="#ffb347" opacity=".12"/>
      <g fill="#e8c47a">
        <circle cx="300" cy="800" r="16"/><circle cx="350" cy="812" r="12"/><circle cx="400" cy="796" r="18"/>
        <circle cx="560" cy="806" r="14"/><circle cx="610" cy="794" r="17"/><circle cx="660" cy="812" r="12"/>
      </g>
      <path d="M330 800 l14 -22 l14 22 z" fill="#f0d69a"/><path d="M590 796 l12 -20 l12 20 z" fill="#f0d69a"/>
    </g>
    <g class="sparks" fill="#ffb347" opacity=".7">
      <circle cx="700" cy="500" r="2"/><circle cx="920" cy="470" r="2.4"/><circle cx="1080" cy="560" r="1.8"/>
    </g>
  `;
  }

  function sceneBoard() {
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d150f"/><stop offset="1" stop-color="#080605"/></linearGradient>
      <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2617"/><stop offset="1" stop-color="#241608"/></linearGradient>
      <radialGradient id="lamp"><stop offset="0" stop-color="#ffd08a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ffd08a" stop-opacity=".4"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
    </defs>
    ${wall()}
    <g fill="#0e0906"><rect x="0" y="60" width="1600" height="20"/><rect x="150" y="0" width="18" height="900"/></g>
    <!-- board -->
    <g transform="translate(360 140)">
      <rect width="880" height="580" rx="14" fill="url(#wood)" stroke="#0a0705" stroke-width="8"/>
      <g fill="#1e1409" opacity=".5"><rect x="20" y="120" width="840" height="3"/><rect x="20" y="260" width="840" height="3"/><rect x="20" y="400" width="840" height="3"/></g>
      <!-- papers -->
      <g>
        <g transform="translate(60 50) rotate(-3)">
          <rect width="200" height="230" rx="4" fill="#e8dcc0"/><rect x="16" y="20" width="160" height="8" fill="#6b5c40" opacity=".5"/>
          <rect x="16" y="40" width="120" height="6" fill="#6b5c40" opacity=".35"/><rect x="16" y="60" width="150" height="6" fill="#6b5c40" opacity=".35"/>
          <rect x="16" y="80" width="100" height="6" fill="#6b5c40" opacity=".35"/><circle cx="100" cy="190" r="26" fill="#a3322b" opacity=".7"/>
        </g>
        <g transform="translate(300 70) rotate(2)">
          <rect width="190" height="210" rx="4" fill="#efe5cd"/><rect x="14" y="16" width="150" height="7" fill="#6b5c40" opacity=".45"/>
          <rect x="14" y="34" width="120" height="6" fill="#6b5c40" opacity=".3"/><rect x="14" y="52" width="140" height="6" fill="#6b5c40" opacity=".3"/>
          <rect x="14" y="70" width="90" height="6" fill="#6b5c40" opacity=".3"/>
        </g>
        <g transform="translate(530 40) rotate(-1.5)">
          <rect width="180" height="240" rx="4" fill="#e2d3b2"/><rect x="14" y="18" width="140" height="7" fill="#6b5c40" opacity=".45"/>
          <rect x="14" y="36" width="110" height="6" fill="#6b5c40" opacity=".3"/>
          <circle cx="90" cy="150" r="34" fill="#8a6a2a" opacity=".35"/>
        </g>
        <g transform="translate(70 330) rotate(1.5)">
          <rect width="210" height="180" rx="4" fill="#e6d8b8"/><rect x="16" y="16" width="150" height="7" fill="#6b5c40" opacity=".4"/>
          <rect x="16" y="34" width="120" height="6" fill="#6b5c40" opacity=".3"/>
        </g>
        <g transform="translate(340 350) rotate(-2)">
          <rect width="170" height="150" rx="4" fill="#efe6d0"/><rect x="14" y="14" width="120" height="6" fill="#6b5c40" opacity=".4"/>
          <rect x="14" y="30" width="100" height="6" fill="#6b5c40" opacity=".28"/>
        </g>
        <g transform="translate(560 330) rotate(2.5)">
          <rect width="230" height="190" rx="4" fill="#e9dcc2"/><rect x="16" y="16" width="170" height="8" fill="#6b5c40" opacity=".45"/>
          <rect x="16" y="36" width="130" height="6" fill="#6b5c40" opacity=".3"/><rect x="16" y="54" width="160" height="6" fill="#6b5c40" opacity=".3"/>
        </g>
        <!-- pins -->
        <g fill="#a3322b"><circle cx="160" cy="58" r="5"/><circle cx="395" cy="78" r="5"/><circle cx="620" cy="48" r="5"/><circle cx="175" cy="338" r="5"/><circle cx="780" cy="340" r="5"/></g>
      </g>
      <!-- ink pot -->
      <g transform="translate(760 470)"><rect width="54" height="44" rx="6" fill="#120c07"/><ellipse cx="27" cy="8" rx="26" ry="8" fill="#1d140c"/><rect x="20" y="-40" width="4" height="46" fill="#c9b48a" transform="rotate(14 22 -20)"/></g>
    </g>
    <ellipse cx="300" cy="120" rx="320" ry="240" fill="url(#lamp)"/>
    <rect y="820" width="1600" height="80" fill="#070403"/>
  `;
  }

  function sceneArena() {
    return `<defs>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241710"/><stop offset="1" stop-color="#0a0604"/></linearGradient>
      <radialGradient id="lamp"><stop offset="0" stop-color="#ffcf86" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf86" stop-opacity="0"/></radialGradient>
      <radialGradient id="torchglow"><stop offset="0" stop-color="#ffd08a" stop-opacity=".4"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
    </defs>
    ${wall()}
    <g fill="#120b07"><rect x="0" y="100" width="1600" height="22"/></g>
    <ellipse cx="800" cy="520" rx="560" ry="380" fill="url(#lamp)"/>
    <!-- table top -->
    <g>
      <path d="M180 700 L1420 700 L1260 860 L340 860 Z" fill="#3a2414"/>
      <path d="M180 700 L1420 700 L1412 716 L188 716 Z" fill="#4d321c"/>
      <g stroke="#2a1a0e" stroke-width="2" opacity=".6">
        <line x1="300" y1="716" x2="360" y2="856"/><line x1="620" y1="716" x2="640" y2="856"/><line x1="980" y1="716" x2="960" y2="856"/>
      </g>
    </g>
    <!-- arms -->
    <g>
      <path d="M470 700 q90 -70 250 -30 q30 10 46 30 l-60 26 q-120 -24 -200 6 Z" fill="#8a5f3c"/>
      <path d="M1130 700 q-90 -70 -250 -30 q-30 10 -46 30 l60 26 q120 -24 200 6 Z" fill="#9c6f49"/>
      <g fill="#a87a52"><circle cx="700" cy="686" r="18"/><circle cx="742" cy="678" r="18"/><circle cx="784" cy="676" r="17"/></g>
    </g>
    <!-- mug + coins -->
    <g><rect x="250" y="620" width="60" height="76" rx="8" fill="#3a2412"/><path d="M310 636 q26 4 26 24 q0 20 -26 22" stroke="#3a2412" stroke-width="10" fill="none"/><rect x="250" y="612" width="60" height="14" rx="6" fill="#d8b57a" opacity=".5"/></g>
    <g fill="#e8c47a"><circle cx="1180" cy="676" r="12"/><circle cx="1210" cy="684" r="9"/><circle cx="1150" cy="688" r="10"/></g>
    <g><line x1="800" y1="100" x2="800" y2="240" stroke="#241708" stroke-width="3"/><path d="M760 240 L840 240 L828 316 L772 316 Z" fill="#2b1b0c"/><circle cx="800" cy="278" r="16" fill="#ffce7c" class="flame"/><circle cx="800" cy="278" r="60" fill="#ffb347" opacity=".14"/></g>
  `;
  }

  // ---------------------------------------------------------------- monster maker
  // The server ships every sprite it owns as raw pixel rows (/art.json: the same 16-row
  // half-art the ANSI renderer draws), palette included.  We mirror it, apply art.js's
  // own light model, and paint it big.  Every creature therefore has its own silhouette
  // instead of one parametric blob.
  let ATLAS = null, PAL = null;
  function loadAtlas() {
    return fetch('art.json').then(r => r.json()).then(j => { PAL = j.pal; ATLAS = j.atlas; }).catch(() => {});
  }

  const clamp255 = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
  const rgbStr = (c, a) => a === undefined ? `rgb(${clamp255(c[0])},${clamp255(c[1])},${clamp255(c[2])})`
                                          : `rgba(${clamp255(c[0])},${clamp255(c[1])},${clamp255(c[2])},${a})`;

  // identical light model to art.js lit(): bright top-left rim, deep contour on the
  // shadow side, slight top-to-bottom falloff.
  function litAt(ch, at, x, y, H) {
    const up = at(x, y - 1) === '.', lf = at(x - 1, y) === '.';
    const dn = at(x, y + 1) === '.', rt = at(x + 1, y) === '.';
    let f;
    if (up && lf) f = 1.44; else if (up || lf) f = 1.24;
    else if (dn && rt) f = 0.50; else if (dn || rt) f = 0.70; else f = 1;
    if (f === 1) f -= 0.07 * (y / H);
    const c = PAL[ch] || [255, 0, 255];
    return [c[0] * f, c[1] * f, c[2] * f];
  }

  function spriteGrid(rec) {
    const rows = rec.rows.slice();
    return rec.full ? rows : rows.map(r => r + [...r].reverse().join(''));
  }

  // The eye colour tells you the threat at a glance, same ladder the terminal used.
  const eyeFor = lv => lv >= 9 ? '#ff5a3c' : lv >= 6 ? '#ffb347' : lv >= 3 ? '#a8f0c8' : '#93d4ff';

  // Flood-fill the dark cells; anything that is a small blob (not a stripe, not an
  // outline running around the body) counts as an eye and gets the glow treatment.
  function eyeClusters(g) {
    const H = g.length, W = g[0].length, seen = new Set(), out = [];
    const dark = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y][x] === 'k';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const id = x + ',' + y;
      if (!dark(x, y) || seen.has(id)) continue;
      const blob = [], q = [[x, y]];
      seen.add(id);
      while (q.length && blob.length < 40) {
        const [cx, cy] = q.pop();
        blob.push([cx, cy]);
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = cx + dx, ny = cy + dy, nid = nx + ',' + ny;
          if (dark(nx, ny) && !seen.has(nid)) { seen.add(nid); q.push([nx, ny]); }
        }
      }
      // eyes only: near the top of the body, and touching a lit cell.  A 'k' cluster
      // down at the paws is a shadow, not an eye socket.
      if (blob.length >= 1 && blob.length <= 5) {
        const cy = blob.reduce((a, p) => a + p[1], 0) / blob.length;
        const lit = blob.some(([bx, by]) => [[0,-1],[0,1],[-1,0],[1,0]].some(([dx, dy]) => {
          const nx = bx + dx, ny = by + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) return false;
          return 'wWyYsSlLoO'.includes(g[ny][nx]);
        }));
        if (cy < H * 0.58 && lit) out.push(...blob);
      }
    }
    return out;
  }

  function paintSprite(canvas, rec, level, box, crisp) {
    box = box || 320;
    if (canvas && canvas.classList && canvas.classList.contains('msprite')) window.__painted = rec;
    const g = spriteGrid(rec);
    const H = g.length, W = g[0].length;
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '.' : g[y][x]);

    // Every pixel is authored in a 16-colour palette at 1px per cell.  Painting those
    // cells straight onto a big canvas gives Minecraft, so: build the true 1:1 sprite on
    // an offscreen canvas, then upscale it *smoothed* into the visible one and lay a
    // faint voxel grid and a lighting ramp over the result.  Same pixels, far better read.
    const small = document.createElement('canvas');
    small.width = W; small.height = H;
    const sctx = small.getContext('2d');
    // 'k' is the palette's black: outlines and stripes as often as eye sockets, so only
    // small isolated dark clusters are allowed to bloom -- otherwise a striped beast
    // lights up like a christmas tree.
    const eyes = eyeClusters(g);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = g[y][x];
      if (ch === '.') continue;
      sctx.fillStyle = rgbStr(litAt(ch, at, x, y, H));
      sctx.fillRect(x, y, 1, 1);
    }

    // medallion-sized portraits: no aura, no lighting ramp, just true pixels
    if (box <= 96) {
      const px = Math.max(1, Math.floor(box / Math.max(W, H)));
      const dpr2 = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = W * px; canvas.height = H * px;
      canvas.style.width = canvas.width + 'px'; canvas.style.height = canvas.height + 'px';
      const c2 = canvas.getContext('2d');
      c2.imageSmoothingEnabled = false;
      c2.drawImage(small, 0, 0, W * px, H * px);
      return canvas;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = Math.max(2, Math.floor((box - 20) / Math.max(W, H)));
    const w = W * scale, h = H * scale;
    canvas.width = Math.round(box * dpr); canvas.height = Math.round(box * dpr);
    canvas.style.width = box + 'px'; canvas.style.height = box + 'px';
    const c = canvas.getContext('2d');
    c.scale(dpr, dpr);
    c.clearRect(0, 0, box, box);
    const ox = (box - w) / 2, oy = (box - h) / 2;

    // dominant colour drives the aura and the floor shadow
    const tally = {};
    for (const row of g) for (const ch of row) if (ch !== '.' && ch !== 'k') tally[ch] = (tally[ch] || 0) + 1;
    let dom = 'w', best = 0;
    for (const k in tally) if (tally[k] > best) { best = tally[k]; dom = k; }
    const domRGB = PAL[dom] || [200, 200, 200];
    const eye = eyeFor(level || 1);

    // aura: a soft pool of the creature's own colour behind it
    c.save();
    const aura = c.createRadialGradient(box / 2, oy + h * 0.55, 8, box / 2, oy + h * 0.55, w * 0.78);
    aura.addColorStop(0, rgbStr(domRGB, 0.30));
    aura.addColorStop(0.55, rgbStr(domRGB, 0.10));
    aura.addColorStop(1, rgbStr(domRGB, 0));
    c.fillStyle = aura; c.fillRect(0, 0, box, box);
    c.restore();

    // contact shadow
    c.save();
    const sh = c.createRadialGradient(box / 2, oy + h - 2, 3, box / 2, oy + h - 2, w * 0.55);
    sh.addColorStop(0, 'rgba(0,0,0,.62)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sh; c.beginPath();
    c.ellipse(box / 2, oy + h - 4, w * 0.46, scale * 1.8, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    // The authored art is 16x16; anything past ~200px turns into mush, so it is drawn at
    // an exact integer scale with a dark silhouette blur behind it and nothing else.
    c.save();
    c.imageSmoothingEnabled = false;
    c.shadowColor = 'rgba(0,0,0,.85)';
    c.shadowBlur = scale * 2.2;
    c.shadowOffsetY = scale * 0.5;
    c.globalAlpha = 0.9;
    c.drawImage(small, ox, oy, w, h);
    c.restore();

    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(small, ox, oy, w, h);
    c.restore();

    // key light from the upper left / shade to the lower right, painted only on the figure
    c.save();
    c.globalCompositeOperation = 'source-atop';
    const ramp = c.createLinearGradient(ox, oy, ox + w, oy + h);
    ramp.addColorStop(0, 'rgba(255,255,255,.20)');
    ramp.addColorStop(0.5, 'rgba(255,255,255,0)');
    ramp.addColorStop(1, 'rgba(0,0,0,.30)');
    c.fillStyle = ramp; c.fillRect(ox, oy, w, h);
    c.restore();

    // eye bloom
    if (eyes.length) {
      for (const [x, y] of eyes) {
        const cx = ox + (x + 0.5) * scale, cy = oy + (y + 0.5) * scale;
        const rr = scale * 1.7;
        const gr = c.createRadialGradient(cx, cy, 0, cx, cy, rr);
        gr.addColorStop(0, hexA(eye, .95)); gr.addColorStop(0.30, hexA(eye, .40));
        gr.addColorStop(1, hexA(eye, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.fill();
        c.fillStyle = eye; c.beginPath(); c.arc(cx, cy, scale * 0.34, 0, Math.PI * 2); c.fill();
      }
    }
    return canvas;
  }

  function mixRGB(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // A townsfolk face belongs in the header, not blown up over the rooftops.
  function setFace(art) {
    const box = E.face;
    if (!box) return;
    if (!art || !/^npc:/.test(art) || !ATLAS || !ATLAS[art]) {
      box.hidden = true; box.innerHTML = ''; return;
    }
    const tag = 'npc:' + art;
    if (box.dataset.k === tag && box.firstChild) { box.hidden = false; return; }
    box.dataset.k = tag;
    box.innerHTML = '';
    const cv = document.createElement('canvas');
    cv.className = 'msprite';
    paintSprite(cv, ATLAS[art], 1, 58, true);
    box.appendChild(cv);
    box.hidden = false;
  }

  function setMonster(key, name, level) {
    const old = document.querySelector('.monlayer');
    if (!key || !ATLAS || !ATLAS[key]) {
      if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 900); S.mon = null; }
      return;
    }
    const tag = key + ':' + level;
    if (S.mon === tag) return;
    S.mon = tag;
    if (old) old.remove();
    const npc = false;
    const d = document.createElement('div');
    d.className = 'monlayer' + (npc ? ' portrait' : '');
    const cv = document.createElement('canvas');
    cv.className = 'msprite';
    paintSprite(cv, ATLAS[key], level, 256, true);
    d.appendChild(cv);
    const cap = document.createElement('div');
    cap.className = 'monname';
    cap.textContent = npc ? key.slice(4).replace(/_/g, ' ') : (name || '');
    d.appendChild(cap);
    document.body.appendChild(d);
    requestAnimationFrame(() => d.classList.add('on'));
  }
  // ---------------------------------------------------------------- atmosphere
  // Fog, fireflies, film grain and a touch of parallax.  None of it is authored art:
  // it sits over whatever scene is up, so every room gets depth for free.
  let atmos = null;
  let sampleLights = null;   // filled in by buildAtmos(); re-run whenever the scene changes
  // ---------------------------------------------------------------- sky: weather and moons
  // The server tells us what the sky is doing (weather key plus both phase indices) and the
  // client draws it: rain and stars on their own sharp layer above the panel, the odd bolt of
  // lightning, and both moons in their real phases (the scene moon in scenes.js too).
  S.sky = { w: 'clear', v: 4, l: 4 };
  const OUTDOOR = new Set(['town', 'gate', 'forest', 'graveyard', 'board', 'arena']);
  const PHASE_NAME = ['new', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full', 'waning gibbous', 'last quarter', 'waning crescent'];
  window.LORD_SKY = S.sky;   // scenes.js reads the phase from here when it paints its moon
  const moonCache = new Map();
  const calmMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Row-scan terminator: for each scanline the lit span runs from the limb to the terminator.
  // No arc/ellipse sweep guesswork, and it is exactly right at new, quarter and full.
  function moonSprite(phase, col) {
    const key = phase + col;
    if (moonCache.has(key)) return moonCache.get(key);
    const R = 29, SZ = 64, cv = document.createElement('canvas');
    cv.width = cv.height = SZ;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgba(16,20,34,.92)';
    g.beginPath(); g.arc(SZ / 2, SZ / 2, R, 0, 7); g.fill();
    const f = (1 - Math.cos(2 * Math.PI * phase / 8)) / 2, k = 2 * f - 1, waxing = phase < 4;
    g.fillStyle = col;
    for (let y = -R; y <= R; y++) {
      const half = Math.sqrt(Math.max(0, R * R - y * y));
      const x0 = waxing ? -k * half : -half, x1 = waxing ? half : k * half;
      if (x1 - x0 < 0.4) continue;
      g.fillRect(SZ / 2 + x0, SZ / 2 + y, x1 - x0, 1);
    }
    moonCache.set(key, cv);
    return cv;
  }

  window.__sky = tag => setSky(tag);   // debug: __sky({w:'storm',v:4,l:1})

  function setSky(tag) {
    if (!tag || !tag.w) return;
    const was = S.sky && S.sky.w;
    S.sky = { w: tag.w, v: tag.v | 0, l: tag.l | 0 };
    window.LORD_SKY = S.sky;
    for (const k of ['clear', 'fog', 'rain', 'storm']) document.body.classList.toggle('sky-' + k, S.sky.w === k);
    if (was !== S.sky.w) { const wl = document.getElementById('wx'); if (wl) wl.classList.remove('bolt'); }
  }

  function buildAtmos() {
    if (atmos) return atmos;
    const host = document.createElement('div');
    host.id = 'atmos';
    host.innerHTML = '<canvas id="fogc" width="480" height="270"></canvas><div class="flies"></div><div class="grain"></div>';
    E.stage.parentNode.insertBefore(host, E.stage.nextSibling);

    const cv = host.querySelector('#fogc');
    const fx = cv.getContext('2d');
    // The fog canvas is blurred 14px by CSS, which turns a raindrop into a smear, and it
    // sits behind the panel. Weather gets its own sharp layer above the panel so a storm
    // actually reads as weather instead of a texture in the margins.
    let wxLayer = document.getElementById('wx');
    if (!wxLayer) {
      wxLayer = document.createElement('div');
      wxLayer.id = 'wx';
      document.body.appendChild(wxLayer);
    }
    wxLayer.innerHTML = '<canvas id="wxc"></canvas>';
    const wcv = wxLayer.querySelector('#wxc');
    const wx2 = wcv.getContext('2d');
    const sizeWx = () => {
      const w = Math.max(320, Math.round(window.innerWidth)), h = Math.max(200, Math.round(window.innerHeight));
      // no seeding here: the frame loop reseeds against the new size on its next tick
      if (wcv.width !== w || wcv.height !== h) { wcv.width = w; wcv.height = h; }
    };
    sizeWx();
    window.addEventListener('resize', sizeWx);
    const puffs = [];
    for (let i = 0; i < 34; i++) {
      puffs.push({ x: Math.random() * 1.8 - 0.4, y: 0.46 + Math.random() * 0.62,
        r: 62 + Math.random() * 120, v: 0.0018 + Math.random() * 0.0075, a: 0.018 + Math.random() * 0.032 });
    }

    // One soft dot sprite, drawn scaled. Building 34 radial gradients per frame
    // was 8% of the main thread for fog you can barely see move; blitting a
    // pre-rendered sprite costs almost nothing.
    function dot(rgb) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, `rgba(${rgb},1)`); rg.addColorStop(0.45, `rgba(${rgb},.5)`); rg.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
      return c;
    }
    const puffDot = dot('196,212,240'), coolDot = dot('208,226,255'), warmDot = dot('255,196,120');

    // rain: streaks that fall and drift, count and slant set by the weather
    const drops = [];
    const WX = { rain: { n: 90, sp: 0.55, slant: 0.22 }, storm: { n: 150, sp: 0.85, slant: 0.42 } };
    function seedRain(outdoors) {
      const wx = outdoors ? WX[S.sky && S.sky.w] : null;
      const want = wx ? wx.n : 0;
      while (drops.length > want) drops.pop();
      while (drops.length < want) drops.push({
        x: Math.random() * wcv.width, y: Math.random() * wcv.height,
        l: 6 + Math.random() * 12, v: 0.6 + Math.random() * 0.9, a: 0.14 + Math.random() * 0.26,
      });
    }
    let nextBolt = 0;
    // meteors: a single streak at a time, on the sharp canvas above the scene
    let meteor = null, nextMeteor = 0;
    const calm = calmMotion;

    // Twinkles and flame glows are drawn here, not CSS-animated in the SVG: any
    // animation inside the scene SVG invalidates the whole fixed, filtered stage
    // (one opacity change repaints it, one transform re-lays-out the entire SVG),
    // and those full-stage re-rasters are exactly the "background flicker". The
    // scene art is now completely static while it is on screen.
    let lights = [];
    sampleLights = function () {
      lights = [];
      const layer = document.querySelector('#stage .layer.on');
      if (!layer) return;
      const cr = cv.getBoundingClientRect();
      if (!cr.width || !cr.height) return;
      for (const el of layer.querySelectorAll('.tw,.flame')) {
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        const warm = el.classList.contains('flame');
        const a = parseFloat(getComputedStyle(el).getPropertyValue('--a')) || 0.55;
        lights.push({
          x: (r.left + r.width / 2 - cr.left) / cr.width * cv.width,
          y: (r.top + r.height / 2 - cr.top) / cr.height * cv.height,
          r: Math.max(2.5, Math.min(30, Math.max(r.width, r.height) / cr.width * cv.width * (warm ? 2.2 : 1.3))),
          a: warm ? 0.55 : a,
          warm, sp: warm ? 1.6 + Math.random() * 2.4 : 0.35 + Math.random() * 0.85,
          ph: Math.random() * Math.PI * 2,
        });
      }
      if (lights.length > 300) lights.length = 300;
    };

    let last = 0;
    (function frame(t) {
      requestAnimationFrame(frame);
      // 12 fps is plenty for drifting fog, but rain needs a smoother stride to read as falling
      const wet = S.sky && WX[S.sky.w];
      const every = wet ? 33 : 80;
      if (document.hidden || t - last < every) return;
      const dt = Math.min(120, t - last), step = dt / 16.7;
      last = t;
      fx.clearRect(0, 0, cv.width, cv.height);
      wx2.clearRect(0, 0, wcv.width, wcv.height);
      const outdoors = OUTDOOR.has(S.scene);

      for (const p of puffs) {
        p.x += p.v;
        if (p.x > 1.45) p.x = -0.4;
        // fog thickens when the sky says fog, and thins to nothing under a storm
        fx.globalAlpha = p.a * (S.sky && S.sky.w === 'fog' ? 2.1 : S.sky && S.sky.w === 'storm' ? 0.55 : 1);
        fx.drawImage(puffDot, p.x * cv.width - p.r, p.y * cv.height - p.r, p.r * 2, p.r * 2);
      }

      // --- rain, on the sharp layer
      seedRain(outdoors);
      if (drops.length) {
        const wx = WX[S.sky.w];
        wx2.strokeStyle = '#d3e2ff';
        wx2.lineWidth = 1;
        wx2.beginPath();
        for (const d of drops) {
          d.y += d.v * wx.sp * 10 * step;
          d.x += wx.slant * wx.sp * 3.4 * step;
          if (d.y > wcv.height + 14) { d.y = -14; d.x = Math.random() * wcv.width; }
          if (d.x > wcv.width + 14) d.x = -14;
          wx2.globalAlpha = d.a;
          wx2.moveTo(d.x, d.y);
          wx2.lineTo(d.x - wx.slant * d.l, d.y - d.l);
        }
        wx2.stroke();
        wx2.globalAlpha = 1;
      }

      // --- stars thicken behind a clear sky, thin out under cloud
      // (drawn on the sharp layer so they twinkle instead of smearing)
      if (outdoors && S.sky) {
        const clear = S.sky.w === 'clear' ? 0.9 : S.sky.w === 'rain' ? 0.35 : 0.12;
        const seed = 7;
        for (let i = 0; i < 46; i++) {
          const r = rng(seed + i)();
          const x = ((r * 1729) % 1) * wcv.width;
          const y = (((r * 977) % 1) * 0.42) * wcv.height;
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.0009 + i));
          wx2.globalAlpha = clear * tw * 0.5;
          wx2.fillStyle = '#e8eeff';
          wx2.fillRect(x, y, 1.4, 1.4);
        }
        wx2.globalAlpha = 1;
      }

      // --- a meteor now and then, only under an open sky
      if (outdoors && !calm && S.sky && S.sky.w !== 'fog') {
        if (!nextMeteor) nextMeteor = t + 5000 + Math.random() * 9000;
        if (!meteor && t > nextMeteor) {
          const ang = 0.28 + Math.random() * 0.30;          // radians below the horizon line
          meteor = {
            x: wcv.width * (0.10 + Math.random() * 0.70),
            y: wcv.height * (0.02 + Math.random() * 0.20),
            vx: Math.cos(ang) * 0.46, vy: Math.sin(ang) * 0.46,
            len: 26 + Math.random() * 30, life: 0, ttl: 620 + Math.random() * 420,
            a: (S.sky.w === 'clear' ? 0.85 : 0.35) * (0.6 + Math.random() * 0.4),
          };
        }
        if (meteor) {
          meteor.life += dt;
          meteor.x += meteor.vx * dt * 0.9;
          meteor.y += meteor.vy * dt * 0.9;
          const k = meteor.life / meteor.ttl;
          if (k >= 1) {
            meteor = null;
            nextMeteor = t + 9000 + Math.random() * 16000;
          } else {
            // taper: brightest at the head, gone by the tail
            const fade = Math.sin(Math.PI * Math.min(1, k * 1.15));
            const tx = meteor.x - meteor.vx * meteor.len, ty = meteor.y - meteor.vy * meteor.len;
            const g = wx2.createLinearGradient(tx, ty, meteor.x, meteor.y);
            g.addColorStop(0, 'rgba(190,214,255,0)');
            g.addColorStop(.72, `rgba(206,224,255,${(meteor.a * fade * .45).toFixed(3)})`);
            g.addColorStop(1, `rgba(255,255,255,${(meteor.a * fade).toFixed(3)})`);
            wx2.strokeStyle = g;
            wx2.lineWidth = 1.7;
            wx2.lineCap = 'round';
            wx2.beginPath();
            wx2.moveTo(tx, ty);
            wx2.lineTo(meteor.x, meteor.y);
            wx2.stroke();
            wx2.fillStyle = `rgba(255,255,255,${(meteor.a * fade).toFixed(3)})`;
            wx2.beginPath();
            wx2.arc(meteor.x, meteor.y, 1.5, 0, 6.2832);
            wx2.fill();
          }
        }
      }

      // --- lightning: a flash, then the thunder a moment after (sound is opt-in)
      if (outdoors && S.sky && S.sky.w === 'storm' && !calm) {
        if (!nextBolt) nextBolt = t + 4000 + Math.random() * 9000;
        if (t > nextBolt) {
          nextBolt = t + 6000 + Math.random() * 12000;
          if (wxLayer) {
            wxLayer.classList.remove('bolt');
            void wxLayer.offsetWidth;
            wxLayer.classList.add('bolt');
            setTimeout(() => wxLayer.classList.remove('bolt'), 700);
            setTimeout(() => sfx('thunder'), 260 + Math.random() * 500);
          }
        }
      }
      for (const L of lights) {
        const s = calm ? 0.8 : L.warm ? 0.70 + 0.30 * Math.sin(t * 0.004 * L.sp + L.ph)
                                      : 0.35 + 0.65 * Math.sin(t * 0.001 * L.sp + L.ph);
        fx.globalAlpha = L.a * Math.max(0, s);
        const d = L.warm ? warmDot : coolDot;
        fx.drawImage(d, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
      }
      fx.globalAlpha = 1;
    })(0);

    const flies = host.querySelector('.flies');
    for (let i = 0; i < 16; i++) {
      const f = document.createElement('i');
      f.style.left = (Math.random() * 100).toFixed(2) + '%';
      f.style.top = (38 + Math.random() * 58).toFixed(2) + '%';
      f.style.animationDelay = (-Math.random() * 14).toFixed(2) + 's';
      f.style.animationDuration = (9 + Math.random() * 9).toFixed(2) + 's';
      f.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px');
      f.style.setProperty('--dy', (-40 - Math.random() * 70).toFixed(0) + 'px');
      flies.appendChild(f);
    }

    // pointer parallax: the scene drifts a few pixels against the panel.
    // The offset rides on CSS vars and only lands when it actually moves —
    // writing a transform 60x/s re-rastered the filtered full-screen art, which
    // showed up as a shimmering/flickering background even with no pointer input.
    let px = 0, py = 0, tx = 0, ty = 0, wdx = 1e9, wdy = 1e9, movedAt = 0;
    window.addEventListener('pointermove', e => {
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      movedAt = performance.now();
    }, { passive: true });
    (function drift(now) {
      requestAnimationFrame(drift);
      const settled = Math.abs(tx - px) < 0.002 && Math.abs(ty - py) < 0.002;
      if (settled && now - movedAt > 1200) return;      // at rest: touch nothing
      px += (tx - px) * 0.06; py += (ty - py) * 0.06;
      const dx = Math.round(-px * 12 * 10) / 10, dy = Math.round(-py * 8 * 10) / 10;
      if (dx === wdx && dy === wdy) return;
      wdx = dx; wdy = dy;
      if (!S.scene) return;
      for (const l of E.stage.children) {
        if (!l.classList.contains('on')) continue;
        l.style.setProperty('--dx', dx + 'px');
        l.style.setProperty('--dy', dy + 'px');
      }
      const mon = document.querySelector('.monlayer');
      if (mon) mon.style.setProperty('--mx', (px * 4).toFixed(2) + 'px');
    })(performance.now());

    atmos = host;
    return host;
  }

  // ---------------------------------------------------------------- scene picking
  // Art lives in assets/scenes.js (its own module, previewable at /scenes).
  const SCENES = window.LORD_SCENES || {
    gate: sceneGate, town: sceneTown, forest: sceneForest, tavern: sceneTavern, forge: sceneForge,
    temple: sceneTemple, vault: sceneVault, inn: sceneInn, graveyard: sceneGraveyard, lair: sceneLair,
    board: sceneBoard, arena: sceneArena,
  };

  function pickScene(title, art) {
    const t = (title || '').toLowerCase();
    if (art && art.startsWith('evt:')) {
      const m = { tavern: 'tavern', anvil: 'forge', board: 'board', pit: 'forest', wagon: 'forest', fortune: 'forest',
        trees: 'forest', stones: 'graveyard', grave: 'graveyard', crown: 'graveyard', dragon: 'lair', sword: 'forge',
        fairy: 'forest', letter: 'board', wanted: 'board', ticket: 'board', banner: 'town',
        gnome: 'forest', waterfall: 'forest' };
      if (m[art.slice(4)]) return m[art.slice(4)];
    }
    if (art === 'dragon' || art === 'dragonDead') return 'lair';
    if (art && art.startsWith('mon:')) return 'forest';
    if (art && art.startsWith('npc:')) {
      const m = { herbalist: 'temple', postmaster: 'board', bookmaker: 'board', herald: 'board', champion: 'graveyard', bartender: 'tavern' };
      if (m[art.slice(4)]) return m[art.slice(4)];
    }
    if (/dragon|lair|hoard|cave/.test(t)) return 'lair';
    if (/forest|hunt|wood|glade|thicket|trail|wild/.test(t)) return 'forest';
    // 'ale' is word-bounded so "Healer's hut" does not land in the tavern.
    if (/tavern|bard|\bale\b|drink|arm wrestl|wager/.test(t)) return /arm wrestl|wager/.test(t) ? 'arena' : 'tavern';
    if (/weapon|armor|smith|forge|sharpen|reinforc/.test(t)) return 'forge';
    if (/healer|apothec|herb|potion|temple|shrine|mend/.test(t)) return 'temple';
    if (/bank|vault|deposit|withdraw/.test(t)) return 'vault';
    if (/inn|sleep|rest|dream/.test(t)) return 'inn';
    if (/legend|hall of|grave|tomb|dead|fallen|who is online|memorial/.test(t)) return 'graveyard';
    if (/board|job|bounty|wanted|news|mail|letter|post/.test(t)) return 'board';
    if (/town|square|street|market|square|gate|village/.test(t)) return 'town';
    return 'town';
  }

  function setScene(id, title, art) {
    if (id) mood(moodFor(id));               // the room sets the tune; a fight overrides it
    if (S.scene === id) return;
    S.scene = id;
    const build = SCENES[id] || SCENES.town;
    const layer = document.createElement('div');
    layer.className = 'layer';
    layer.innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${build(true)}</svg>`;
    E.stage.appendChild(layer);
    layer.getBoundingClientRect();  // force a style flush so the fade actually runs
    layer.classList.add('on');
    // if the tab throttles transitions the scene would stay near-black; pin it
    setTimeout(() => { if (!layer.classList.contains('on')) return; layer.style.transition = 'none'; layer.style.opacity = '1'; }, 1100);
    const kids = [...E.stage.children];
    kids.slice(0, -1).forEach(k => { k.classList.remove('on'); setTimeout(() => k.remove(), 1000); });
  }

  // ---------------------------------------------------------------- rendering
  function chip(label, value, extra = '') {
    return `<div class="chip"><span class="lbl">${label}</span><b>${value}</b>${extra}</div>`;
  }

  // --- forest-fight refill countdown -------------------------------------------
  // Each screen carries the milliseconds left on the forest refill, and the anchor is
  // taken from the moment the message arrived — a device clock that is minutes off
  // still counts down to the right moment.
  function rstText() {
    if (!S.rstAt) return '';
    const ms = S.rstAt - Date.now();
    if (ms <= 0) return 'ready';
    // A five-minute pool needs seconds on the clock; the old h/m form read as stuck.
    if (ms < 600000) {
      const s = Math.ceil(ms / 1000), short = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      return window.matchMedia('(max-width: 520px)').matches ? '·' + short : `in ${short}`;
    }
    const m = Math.ceil(ms / 60000);
    const long = m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
    // phones get the short form: the chip row has no room for the word "in"
    return window.matchMedia('(max-width: 520px)').matches
      ? '·' + long.replace(' ', '') : `in ${long}`;
  }

  function paintRst() {
    const el = document.getElementById('ffrst');
    const over = S.rstAt > 0 && S.rstAt <= Date.now();
    if (el) { el.textContent = rstText(); el.classList.toggle('ready', over); }
    if (over && !S.rstDone) { S.rstDone = true; toast('Forest fights are back.'); }
  }

  // The sky is part of the game now: weather moves the forest, the moons move the fights.
  // A chip in the corner shows both phases so the prose is never the only clue.
  function skyChip() {
    if (!S.sky) return '';
    const { w, v, l } = S.sky;
    return `<div class="chip sky" title="Vordus is ${PHASE_NAME[v]}, Lurani is ${PHASE_NAME[l]}; the sky is ${w}">`
      + `<i class="mo"><canvas width="22" height="22" data-p="${v}"></canvas></i>`
      + `<i class="mo l"><canvas width="22" height="22" data-p="${l}"></canvas></i>`
      + `<b>${w}</b></div>`;
  }

  function paintSky() {
    document.querySelectorAll('.chip.sky canvas').forEach(el => {
      const g = el.getContext('2d');
      g.clearRect(0, 0, el.width, el.height);
      g.drawImage(moonSprite(+el.dataset.p, el.parentNode.classList.contains('l') ? '#cfe0ff' : '#f3ecd6'),
        0, 0, el.width, el.height);
    });
  }

  // Coins fly off the purse when it grows — the only place the game pays you in public.
  window.__coin = el => coinBurst(el || (E.hud && E.hud.children[2]));   // debug

  function coinBurst(el) {
    if (!el || calmMotion) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('i');
      d.className = 'coinfly';
      d.style.left = (r.left + 10 + Math.random() * (r.width - 20)) + 'px';
      d.style.top = (r.top + r.height / 2) + 'px';
      d.style.setProperty('--dx', (Math.random() * 46 - 23).toFixed(0) + 'px');
      d.style.animationDelay = (i * 45) + 'ms';
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 1300);
    }
  }

  function renderHUD() {
    const s = S.stats;
    if (!s) { E.hud.innerHTML = S.online ? chip('online', S.online) : ''; return; }
    const pct = clamp(s.hp / Math.max(1, s.mhp) * 100, 0, 100);
    const cls = pct < 28 ? 'low' : pct < 60 ? 'mid' : '';
    E.hud.innerHTML =
      chip('lvl', s.l) +
      `<div class="chip"><span class="lbl">hp</span><b>${s.hp}<span style="color:#7e7796">/${s.mhp}</span></b>
        <span class="hpbar ${cls}"><i style="width:${pct}%"></i></span></div>` +
      chip('gold', Number(s.gold).toLocaleString('en-US')) +
      (s.bank ? chip('bank', Number(s.bank).toLocaleString('en-US')) : '') +
      chip('forest', s.ff, `<span class="rst" id="ffrst">${rstText()}</span>`) + chip('pvp', s.pf) +
      skyChip() + (S.online ? chip('online', S.online) : '');
    paintRst();
    paintSky();
    const gold = Number(s.gold);
    if (S.goldPrev != null && gold > S.goldPrev) coinBurst(E.hud.children[2]);
    S.goldPrev = gold;
  }

  // Screens that pair a sprite with text on the left (the character sheet, NPC
  // counters) arrive with the ASCII art baked into the lines.  The canvas draws the
  // art properly, so cut the block-character columns off the left of each line.
  function stripInlineArt(lines) {
    let cut = 0, seen = false;
    for (const l of lines.slice(0, 14)) {
      const m = /^[ \u2580\u2584\u2588]+/.exec(l);
      if (m && /[\u2580\u2584\u2588]/.test(m[0])) { seen = true; cut = Math.max(cut, m[0].length); }
    }
    if (!seen || cut < 4 || cut > 44) return lines;
    return lines.map(l => l.length <= cut ? '' : l.slice(cut).replace(/^\s+/, ''));
  }

  function paintProse(lines, bars) {
    lines = stripInlineArt(lines);
    let n = 0;
    const out = lines
      // the terminal still mirrors HP as "#........." rows and rules as "====" lines
      .filter(l => l.trim() !== '' && !/#{3,}/.test(l) && !/^\s*\S.{0,18}#{2,}[\.\-]{2,}/.test(l))
      .map(l => {
      let h = esc(l);
      h = h.replace(/(hits you for)\s*(\d+)/g, '<span class="r">$1 $2</span>');
      h = h.replace(/(You (?:hit|land|slip|cleave|CLEAVE) [^.]*?for)\s*(\d+)/gi, '<span class="g">$1 $2</span>');
      h = h.replace(/(\+\d+ HP)/g, '<span class="g">$1</span>');
      const raw = l.toLowerCase();
      let cls = '';
      if (/(hits you for|you hit|you land|miss|dodg|cleave)/.test(raw)) cls = ' act';
      else if (/(level|exp |attack|defense|fights left|gold|hp\b|damage|wins|losses)/.test(raw)) cls = ' stat';
      else if (!/\d/.test(l) && l.trim().length > 6) cls = ' flav';
      return `<div class="pl${cls}" style="--i:${n++}">${h}</div>`;
    }).join('');
    E.prose.innerHTML = (bars && bars.length ? paintBars(bars) : '') + out;
    E.prose.scrollTop = 0;
    proseMore();
  }

  function paintBars(bars) {
    return '<div class="bars">' + bars.map(b => {
      const p = clamp(b.v / Math.max(1, b.m) * 100, 0, 100);
      return `<div class="barrow ${b.k}">
        <span class="bname">${esc(b.n)}</span>
        <span class="btrack"><i style="width:${p.toFixed(1)}%"></i></span>
        <span class="bval">${b.v}<span class="bmax">/${b.m}</span></span>
      </div>`;
    }).join('') + '</div>';
  }

  function paintOptions(opts) {
    E.opts.innerHTML = '';
    const danger = /(quit|run away|die|surrender|leave the game|retire)/i;
    opts.forEach(([k, label]) => {
      const b = document.createElement('button');
      b.className = 'opt' + (danger.test(label) ? ' danger' : '');
      b.dataset.key = k;
      b.innerHTML = `<span class="key">${esc(k)}</span><span class="txt">${esc(label)}</span>`;
      b.addEventListener('click', () => sendKey(k));
      E.opts.appendChild(b);
    });
    E.opts.classList.toggle('one', opts.length === 1);
    // busy screens (the town square) get a denser prose block so the menu has room
    const many = opts.length >= 8;
    E.pinner.classList.toggle('manymenu', many);
    E.panel.classList.toggle('manymenu', many);
  }

  // The pinner scrolls when a screen is taller than the panel (the town square's 17
  // options are the usual case), so fade the bottom edge while there is more below.
  function moreBelow() {
    const el = E.pinner;
    if (!el) return;
    const room = el.scrollHeight - el.clientHeight;
    const more = room > 4 && el.scrollTop + el.clientHeight < el.scrollHeight - 6;
    el.classList.toggle('more', more);
  }

  // Same idea one level in: the prose box is its own scroller, so it decides for
  // itself whether anything is cut off at its bottom edge.
  function proseMore() {
    const el = E.prose;
    if (!el) return;
    const room = el.scrollHeight - el.clientHeight;
    const more = room > 4 && el.scrollTop + el.clientHeight < el.scrollHeight - 6;
    el.classList.toggle('more', more);
  }

  // The town square lists 17 options and also carries the hero's numbers at the top of
  // the prose, so at shorter viewports it used to need two separate scrolls. Measure the
  // panel after paint and tighten the menu a tier at a time until everything is on screen.
  function fitPanel() {
    const pin = E.pinner, panel = E.panel;
    if (!pin || !panel) return;
    pin.classList.remove('dense', 'denser', 'nohint');
    const over = () => pin.scrollHeight - pin.clientHeight > 2;
    if (!over()) return;                       // fits as is
    pin.classList.add('dense');
    if (!over()) return;
    pin.classList.add('denser');
    if (!over()) return;
    // last resort: the "press a key" footer is decoration, the menu itself isn't
    pin.classList.add('nohint');
  }

  function setKicker(txt) { E.kicker.textContent = txt; }

  function renderScreen(scr) {
    window.__scr = scr;
    window.__show = renderScreen;           // debug hook: drive a screen by hand
    S.chat = null;                          // a painted screen replaces the chat log
    const prevStats = S.stats;
    const prevArt = S.art;
    S.screen = scr; S.art = scr.art; S.stats = scr.stats || S.stats;
    setSky(scr.sky);
    S.online = scr.online || S.online;
    S.opts = scr.opts || [];
    if (scr.stats && typeof scr.stats.rst === 'number') {
      // rst 0 means the pool is full — there is no countdown to run, and treating
      // the zero as "just expired" toasted a refill on every single screen.
      S.rstAt = scr.stats.rst > 0 ? Date.now() + scr.stats.rst : 0;
      S.rstDone = !S.rstAt;
    }
    S.mode = S.ask ? 'line' : 'key';
    if (scr.stats) document.body.classList.remove('guest');
    // In a fight the room stays behind: pickScene only knows rooms, and a monster key
    // would otherwise snap the backdrop back to town mid-forest.  Victory and defeat are
    // still standing in that room, so they keep its tune instead of falling back to town.
    const inFight = !!(scr.art && (/^(mon|cr):/.test(scr.art) || scr.art === 'dragon' || scr.art === 'dragonDead'));
    if (inFight) S.fightRoom = S.scene || S.fightRoom || 'forest';
    const outcome = !inFight && /^(victory|defeat|slain|felled|the dragon)/i.test(String(scr.title || '').trim());
    const kind = inFight ? (S.scene || 'forest')
      : outcome ? (S.fightRoom || S.scene || 'forest')
      : pickScene(scr.title, scr.art);
    setScene(kind, scr.title, scr.art);
    mood(inFight ? 'combat' : moodFor(kind || S.scene));
    audioStats(prevStats, scr.stats);
    // A new room is a page turn; a fight won is a short fanfare.  Combat rounds keep the
    // monster's title, so the page sound never machine-guns through a battle.
    const wasFight = !!(prevArt && (/^(mon|cr):/.test(prevArt) || prevArt === 'dragon'));
    const newRoom = !!scr.title && scr.title !== S.prevTitle;
    S.prevTitle = scr.title;
    const dead = !!(S.stats && Number(S.stats.hp) <= 0);
    if (inFight && !wasFight) sfx('foe');
    else if (!inFight && !outcome && newRoom) sfx('page');
    else if (wasFight && !inFight && outcome && !dead) sfx('win');
    setFace(scr.art);
    const mk = scr.art && (/^(mon|cr):/.test(scr.art) || scr.art === 'dragon' || scr.art === 'dragonDead') ? scr.art : null;
    setMonster(mk, scr.title, (S.stats && S.stats.l) || 1);

    setKicker(sceneKicker(kind, scr));
    E.title.textContent = scr.title;
    combatFeedback(scr.bars || [], inFight);
    paintProse(scr.lines || [], scr.bars);
    paintOptions(S.opts);
    E.pinner.scrollTop = 0;                 // a new screen starts at its top
    fitPanel();
    moreBelow(); proseMore();
    if (window.requestAnimationFrame) requestAnimationFrame(() => { fitPanel(); moreBelow(); proseMore(); });
    if (S.ask && !scr.stats) {
      // a login repaint must never swallow the prompt being typed into
      E.askWrap.classList.remove('hidden');
      if (document.activeElement !== E.askInput) E.askInput.focus({ preventScroll: true });
    } else {
      S.ask = null;
      E.askWrap.classList.add('hidden');
      E.askInput.blur();
      E.hint.textContent = 'Press a key, or click an option.';
    }
    renderHUD();
    // the frame itself should tell you you're nearly dead, without reading a number
    const st = S.stats || {};
    const frac = st.mhp ? st.hp / st.mhp : 1;
    document.body.classList.toggle('lowhp', frac > 0 && frac <= 0.32);
    document.body.classList.toggle('dying', st.hp <= 0);
    document.body.classList.toggle('combat', inFight);
    E.panel.style.animation = 'none';
    void E.panel.offsetWidth;
    E.panel.style.animation = '';
  }

  // --- combat feel -------------------------------------------------------------
  // The server sends HP as plain numbers; the difference between this frame and the
  // last one is what tells us who just got hit.
  function combatFeedback(bars, inFight) {
    const now = {};
    for (const b of bars) now[b.k] = b.v;
    const prev = S.bars || {};
    S.bars = now;
    if (!inFight) return;
    if (prev.foe != null && now.foe != null && now.foe < prev.foe) {
      strike(Math.max(1, prev.foe - now.foe));
    }
    if (prev.me != null && now.me != null && now.me < prev.me) hurt();
  }

  function monLayer() { return document.querySelector('.monlayer'); }

  function strike(dmg) {
    sfx('hit');
    const d = monLayer();
    if (!d) return;
    const sp = d.querySelector('.msprite');
    if (sp) {
      sp.style.animation = 'none';
      void sp.offsetWidth;
      sp.style.animation = '';
      d.classList.remove('struck');
      void d.offsetWidth;
      d.classList.add('struck');
      setTimeout(() => d.classList.remove('struck'), 440);
    }
    const f = document.createElement('div');
    f.className = 'dmg';
    f.textContent = '-' + dmg;
    d.appendChild(f);
    setTimeout(() => f.remove(), 1000);
  }

  function hurt() {
    sfx('hurt');
    const v = document.createElement('div');
    v.className = 'hurtveil';
    document.body.appendChild(v);
    document.querySelector('#stage').classList.add('hurt');
    setTimeout(() => { v.remove(); document.querySelector('#stage').classList.remove('hurt'); }, 620);
  }

  function lunge() {
    const d = monLayer();
    if (!d) return;
    d.classList.add('lunge');
    setTimeout(() => d.classList.remove('lunge'), 360);
  }

  function sceneKicker(kind, scr) {
    if (scr.art && /^(mon|cr):/.test(scr.art)) return 'Combat';
    if (scr.art === 'dragon' || scr.art === 'dragonDead') return 'Combat';
    return ({
      gate: 'The road begins', town: 'The village', forest: 'The dark forest', tavern: 'The tavern',
      forge: 'The smithy', temple: 'The apothecary', vault: 'The vault', inn: 'The inn',
      graveyard: 'The hall of the fallen', lair: 'The lair', board: 'Notices', arena: 'The back room',
    })[kind] || 'LORD';
  }

  function renderBoot() {
    S.mode = 'boot';
    setScene('gate');
    setMonster(null);
    setFace(null);
    setKicker('Legend of the Red Dragon');
    E.title.textContent = 'LORD';
    if (E.subtitle) E.subtitle.textContent = 'Revival';
    buildAtmos();
    const lines = S.boot.join('\n').split(/\r?\n/)
      .map(l => l.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim())
      .filter(l => l && !/^=+\s.*=+$/.test(l))
      // the terminal draws its logo out of block characters; the graphical boot
      // already has the title set large, so drop those rows
      .filter(l => !/[\u2580\u2584\u2588]/.test(l));
    E.prose.innerHTML = lines.length
      ? lines.map(l => `<div>${esc(l)}</div>`).join('')
      : NAME_INVITE;
    E.opts.innerHTML = '';
    E.hint.textContent = 'Type a name, then press Enter.';
    renderHUD();
  }

  const NAME_INVITE = '<div class="invite">Name your hero, or speak a name you have carried before.' +
    '<br><span>Two to sixteen letters, digits or underscores.</span></div>';

  // ---- the chat rooms ---------------------------------------------------------
  // The terminal splices chat lines into the prompt, which does not translate to a
  // painted panel: your own line was never echoed and everyone else's flashed past as
  // a toast.  The server now sends the room as a log, so the client keeps it on screen.
  function renderChat(m) {
    S.mode = 'line';
    S.chat = { room: m.room, lines: [] };
    E.title.textContent = m.title || 'Chat';
    setKicker(m.room === 'gardens' ? 'The gardens' : m.room === 'shades' ? 'A seance' : 'The tavern');
    setScene(m.room === 'tavern' ? 'tavern' : null);
    mood(m.room === 'tavern' ? 'tavern' : 'graveyard');   // gardens and seances are quiet rooms
    setMonster(null); setFace(null);
    E.prose.innerHTML = '<div class="chatlog"></div>';
    E.opts.innerHTML = '';
    (m.lines || []).forEach(chatLine);
    paintChatLeave();
    E.hint.textContent = 'Say something. The button leaves.';
    renderHUD();
  }

  // A chat room asks for a line, not for a choice, so the button row used to be empty —
  // and an empty line was the only way out. On a phone there is no "press Enter on
  // nothing", so the way out gets a button of its own.
  function paintChatLeave() {
    if (!S.chat) return;
    E.opts.innerHTML = '';
    const b = document.createElement('button');
    b.className = 'opt leave';
    b.innerHTML = '<span class="key">L</span><span class="txt">Leave the chat</span>';
    b.addEventListener('click', leaveChat);
    E.opts.appendChild(b);
    E.opts.classList.add('one');
    E.pinner.classList.remove('manymenu');
    E.panel.classList.remove('manymenu');
  }

  function leaveChat() {
    if (!S.chat) return;
    sfx('click');
    E.askInput.value = '';
    sendLine('');
  }

  let lastChatPing = 0;
  function chatLine(text) {
    if (!S.chat) { toast(text); return; }
    const log = E.prose.querySelector('.chatlog');
    if (!log) return;
    const d = document.createElement('div');
    const t = String(text || '');
    d.textContent = t;
    if (/^\*/.test(t)) d.className = 'quiet';
    else if (/^You:/.test(t)) d.className = 'mine';
    else {
      // somebody spoke: a soft two-note ping, but never more than one per breath
      const now = Date.now();
      if (now - lastChatPing > 1200) { lastChatPing = now; sfx('chat'); }
    }
    log.appendChild(d);
    S.chat.lines.push(t);
    if (S.chat.lines.length > 160) { S.chat.lines.shift(); log.firstChild && log.firstChild.remove(); }
    E.prose.scrollTop = E.prose.scrollHeight;
    proseMore();
  }

  function applyAsk(a) {
    S.mode = 'line';
    const prompt = (a.prompt || '').replace(/:\s*$/, '').trim() || 'Enter';
    const isPass = !!a.secret || /pass/i.test(prompt);
    S.ask = { prompt, secret: isPass };
    E.askWrap.classList.remove('hidden');
    E.askPrompt.textContent = prompt;
    E.askInput.type = isPass ? 'password' : 'text';
    E.askInput.value = '';
    E.askInput.maxLength = a.max || 60;
    E.askInput.setAttribute('autocomplete', isPass ? 'current-password' : 'off');
    E.askInput.setAttribute('enterkeyhint', 'go');
    E.askInput.placeholder = isPass ? '••••••' : S.chat ? 'your message'
      : (/name|handle/i.test(prompt) ? 'your name' : 'type your answer');
    const isConfirm = /repeat|confirm|again/i.test(prompt);
    E.askGo.querySelector('span').textContent = isConfirm ? 'Create hero'
      : isPass ? 'Sign in'
      : (/name|handle/i.test(prompt) ? 'Continue' : 'Send');
    E.askGo.disabled = false;
    // the engine re-asks the same question right after rejecting an answer, so a
    // note about that answer has to survive the re-ask; it only dies with the question
    if (S.noteFor !== prompt) E.askNote.hidden = true;
    // keep the card's body copy in step with the question being asked
    if (isConfirm) {
      E.prose.innerHTML = '<div class="invite">Once more, to be sure.<br>' +
        '<span>The same word you just chose.</span></div>';
    } else if (isPass) {
      const who = (S.lastName || '').trim();
      E.prose.innerHTML = who
        ? `<div class="invite">Signing in as <b>${esc(who)}</b>.<br><span>Speak the word that opens the gate.</span></div>`
        : '<div class="invite">Speak the word that opens the gate.<br><span>Four characters or more.</span></div>';
    } else if (E.prose.querySelector('.invite')) {
      E.prose.innerHTML = NAME_INVITE;
    }
    document.body.classList.toggle('guest', !S.stats);
    E.opts.innerHTML = '';
    paintChatLeave();   // chats ask for text, so the leave button has to outlive the repaint
    E.hint.textContent = isConfirm ? 'Press Enter to create the hero.'
      : isPass ? 'Press Enter to sign in.'
      : S.chat ? 'Say something. The button leaves.' : 'Press Enter to continue.';
    // a keyboard that never shows up on a phone is a dead end: focus and reveal
    requestAnimationFrame(() => {
      E.askInput.focus({ preventScroll: true });
      E.askWrap.scrollIntoView({ block: 'nearest' });
    });
  }

  // one submit path for the button, the form's Enter and the document handler
  function submitAsk() {
    const v = E.askInput.value;
    // in a chat room the empty line is the way out, so let it through
    if (!v.trim() && !S.chat) { askNote('Type something first.'); E.askInput.focus(); return; }
    sfx('click');
    if (S.ask && !S.ask.secret) S.lastName = v.trim();
    E.askInput.value = '';
    E.askNote.hidden = true; S.noteFor = null;
    sendLine(v);
  }

  function askNote(text) {
    E.askNote.textContent = text;
    E.askNote.hidden = false;
    S.noteFor = S.ask ? S.ask.prompt : null;
  }

  let toastTimer = [];
  function toast(text) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text.trim();
    if (!d.textContent) return;
    E.toasts.appendChild(d);
    const t = setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 400); }, 7000);
    toastTimer.push(t);
    if (E.toasts.children.length > 4) E.toasts.firstChild.remove();
  }

  // ---------------------------------------------------------------- network
  // The sid is a bearer token: it lives in sessionStorage and travels in a header,
  // never in a URL (that would leak it into history, logs and pasted links).
  let sid = sessionStorage.getItem('lord_sid') || '';
  if (!/^[a-z0-9]{8,64}$/.test(sid)) sid = newSid();
  function newSid() {
    const s = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('lord_sid', s);
    return s;
  }

  function post(body) {
    return fetch('in', { method: 'POST', headers: { 'X-Lord-Sid': sid }, body, keepalive: true })
      .catch(() => { toast('Network hiccup — try that again.'); });
  }
  function sendKey(k) { if (!S.connected) { S.queue.push(k); setBadge('connecting…', ''); return; } sfx('click'); lunge(); post(k); }
  function sendLine(text) {
    if (!S.connected) {
      // typed before the stream opened: hold it instead of silently dropping it
      S.queue.push(text + '\r');
      setBadge('connecting…', '');
      E.askGo.disabled = true;
      return;
    }
    post(text + '\r');
  }
  function flushQueue() {
    if (!S.connected || !S.queue.length) return;
    const q = S.queue.splice(0);
    post(q.join(''));
    E.askGo.disabled = false;
    if (E.askInput) E.askInput.focus({ preventScroll: true });
  }

  function onUi(m) {
    (window.__ui = window.__ui || []).push(m.t + (m.title ? ':' + m.title : ''));
    if (m.t === 'screen') renderScreen(m);
    else if (m.t === 'chat') renderChat(m);
    else if (m.t === 'chatline') chatLine(m.line);
    else if (m.t === 'text') {
      // The server still mirrors every screen to the terminal as ANSI text.  The
      // screen itself already arrived as a structured event, so only keep the short
      // narrative lines (hits, loot, gossip) and drop the repainted screens.
      const body = m.s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
      const isRepaint = /[\u2550\u2551\u2552\u2500\u2502\u250c\u2510\u2514\u2518]/.test(body)
        || body.split('\n').length > 5 || body.length > 220;
      if (S.mode === 'boot') { if (!isRepaint) { S.boot.push(m.s); renderBoot(); } }
      else {
        // a rejected name or password must say so where the player is looking
        const bad = body.match(/(Wrong password[^\n]*|At least \d+ characters[^\n]*|Not your own handle[^\n]*|Passwords differ[^\n]*|2-16 letters[^\n]*|not a valid[^\n]*|taken[^\n]*)/i);
        const inline = !!(bad && S.mode === 'line');
        if (inline) {
          askNote(bad[1].trim());
          if (E.askInput) E.askInput.focus({ preventScroll: true });
        } else if (!isRepaint) {
          body.split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(-3).forEach(x => toast(x));
        }
      }
    } else if (m.t === 'ask') {
      if (S.mode === 'boot') renderBoot();
      applyAsk(m);
    }
  }

  // EventSource cannot send a header, so the stream is read straight from fetch().
  async function stream(onEvent, onOpen, signal) {
    const r = await fetch('out' + (forceNext ? '?force=1' : ''), { headers: { 'X-Lord-Sid': sid }, cache: 'no-store', signal });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    onOpen();
    const rd = r.body.getReader(), dec = new TextDecoder();
    let b = '';
    for (;;) {
      const { value, done } = await rd.read();
      if (done) return;
      b += dec.decode(value, { stream: true });
      let i;
      while ((i = b.indexOf('\n\n')) >= 0) {
        const frame = b.slice(0, i); b = b.slice(i + 2);
        let ev = 'message', data = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('data:')) data += line.slice(5).replace(/^ /, '');
          else if (line.startsWith('event:')) ev = line.slice(6).trim();
        }
        if (data !== '' || ev !== 'message') onEvent(ev, data);
      }
    }
  }

  let running = false, tries = 0, ended = false, conflicts = 0, ac = null, tok = '', stolen = false, forceNext = false;
  // a reload or a navigation closes the old stream; drop the socket immediately so the
  // server does not think this hero is still open in another tab, and say goodbye out of
  // band as well — a proxy can keep the half-closed socket alive for minutes
  window.addEventListener('pagehide', () => {
    if (ac) ac.abort();
    if (tok && sid && navigator.sendBeacon) {
      try { navigator.sendBeacon('bye?sid=' + encodeURIComponent(sid), tok); } catch (e) {}
    }
  });
  function connect() {
    if (running || ended) return;
    running = true;
    ac = new AbortController();
    stream((ev, data) => {
      if (ev === 'tok') { try { tok = JSON.parse(data); } catch (e) { tok = ''; } return; }
      if (ev === 'bye') {
        ended = true; S.connected = false; setBadge('disconnected', 'bad');
        sessionStorage.removeItem('lord_sid');
        toast('The session ended. Reload to begin again.');
        return;
      }
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;   // raw terminal frames are for /classic
      onUi(m);
    }, () => { tries = 0; conflicts = 0; S.connected = true; setBadge('connected', 'ok'); flushQueue(); }, ac.signal)
      .catch(err => {
        S.connected = false;
        if (err.status === 409 && conflicts < 2) {
          // usually a reload whose previous connection the server has not reaped yet
          conflicts++; setBadge('reconnecting…', '');
          setTimeout(connect, 600);
          return;
        }
        if (err.status === 409 && !stolen) {
          // still held: take the hero back once rather than stranding this page.
          // stolen guards against two tabs kicking each other in a loop
          stolen = true; forceNext = true; setBadge('taking over…', '');
          setTimeout(connect, 400);
          return;
        }
        if (err.status === 409) { ended = true; setBadge('open in another tab', 'bad'); toast('That hero is already open in another tab.'); }
        else if (err.status === 429) { ended = true; setBadge('realm full', 'bad'); toast('The realm is full right now — try again in a minute.'); }
        else if (err.status === 400) { sid = newSid(); setBadge('new session', ''); }
        else { tries++; setBadge('reconnecting…', 'bad'); }
      })
      .finally(() => {
        running = false;
        if (!ended && tries <= 6) {
          if (!tries) setBadge('connecting…', '');
          setTimeout(connect, tries ? Math.min(1000 * tries, 6000) : 300);
        } else if (!ended) {
          setBadge('disconnected', 'bad'); toast('Connection lost. Reload to continue.');
        }
      });
  }

  function setBadge(txt, cls) {
    E.badge.className = 'badge ' + (cls || '');
    E.badge.textContent = txt;
  }

  // the form is the submit path: covers Enter, the button, and a phone's Go key
  E.askForm.addEventListener('submit', e => { e.preventDefault(); submitAsk(); });
  E.pinner.addEventListener('scroll', moreBelow, { passive: true });
  window.addEventListener('resize', moreBelow);
  let fitT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(fitT);
    fitT = setTimeout(() => { fitPanel(); moreBelow(); proseMore(); }, 90);
  });
  window.addEventListener('orientationchange', () => setTimeout(() => { fitPanel(); moreBelow(); proseMore(); }, 240));
  if (E.prose) E.prose.addEventListener('scroll', proseMore, { passive: true });
  window.addEventListener('resize', proseMore);
  if (window.ResizeObserver) new ResizeObserver(moreBelow).observe(E.pinner);

  // a complaint belongs to the value that caused it: drop it as soon as the player retypes
  E.askInput.addEventListener('input', () => { E.askNote.hidden = true; S.noteFor = null; });

  // Every control clicks: options route their own key (sendKey plays it), so this catches the
  // rest of the chrome — links in prose, the chat box, the speaker — instead of leaving them
  // the only silent buttons on the page.
  document.addEventListener('click', e => {
    const t = e.target.closest('a[href],button');
    if (!t || t.classList.contains('opt') || t === E.snd || t.closest('#askWrap')) return;
    sfx('click');
  });

  // clicking anywhere outside a control puts the caret back, so a stray tap can
  // never strand the player at a prompt with no focused field
  document.addEventListener('click', e => {
    if (S.mode !== 'line' || E.askWrap.classList.contains('hidden')) return;
    if (e.target.closest('a,button,input,label')) return;
    E.askInput.focus({ preventScroll: true });
  });

  document.addEventListener('keydown', e => {
    if (e.target === E.askInput) {
      if (e.key === 'Enter') { e.preventDefault(); submitAsk(); }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // typing with the field unfocused still lands in the field during a prompt
    if (S.mode === 'line' && !E.askWrap.classList.contains('hidden')) {
      if (e.key.length === 1 && !/^(Tab|Escape)$/.test(e.key)) {
        e.preventDefault();
        E.askInput.focus({ preventScroll: true });
        if (E.askInput.value.length < E.askInput.maxLength) E.askInput.value += e.key;
        E.askInput.setSelectionRange(E.askInput.value.length, E.askInput.value.length);
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); submitAsk(); return; }
    }
    if (e.key === 'Enter') {
      const first = S.opts && S.opts[0];
      if (first) { e.preventDefault(); sendKey(first[0]); }
      return;
    }
    if (e.key.length !== 1) return;
    const k = e.key.toUpperCase();
    const hit = (S.opts || []).find(o => o[0].toUpperCase() === k);
    if (hit) { e.preventDefault(); sendKey(hit[0]); }
  });

  // ---- sound wiring ----------------------------------------------------------
  // Mobile only allows audio after a gesture: the first tap or key anywhere starts the
  // score.  The speaker button mutes everything and remembers the choice.
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev =>
    window.addEventListener(ev, audioKick, { once: true, capture: true, passive: true }));
  if (E.snd) {
    E.snd.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggleSnd(); E.snd.blur(); });
    E.snd.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggleSnd(); }
    });
    paintSnd();
  }

  renderBoot();
  renderHUD();
  // the countdown keeps ticking between screens; a screen only re-anchors it
  setInterval(paintRst, 1000);
  loadAtlas().then(connect);
})();
