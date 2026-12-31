/* LORD Revival — procedural audio.
   There are no sound files: a lute, a bowed vielle, a tabor and a church bell are
   synthesised into WebAudio on demand, and one D-dorian tune is played by them at a
   different tempo, register and density per scene, so the town, the road, the tavern
   and a fight sound like the same band playing differently.
   Browsers block sound until a gesture, so play.js calls unlock() from the first key
   press or tap; until then a requested scene is remembered and started on unlock. */
(() => {
  'use strict';

  const KEY = 'lord_audio_v1';
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const store = { on: true, vol: 0.7 };
  try { Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  // deterministic wobble, so a loop repeats the same way (a seeded player, not a dice roll)
  const wob = s => 0.92 + (((Math.abs(Math.imul(s + 1, 2654435761)) % 997) / 997) * 0.18);

  // ---------------------------------------------------------------- instruments
  // Everything is bound to (context, destination) so the same code renders a live bus
  // or an offline buffer for testing.
  const noises = new WeakMap();
  function noiseBuffer(c) {
    let b = noises.get(c);
    if (b) return b;
    b = c.createBuffer(1, Math.floor(c.sampleRate * 1.2), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(c, b);
    return b;
  }

  // A room for everything to sit in. Synthesised instead of loaded: 1.6 s of decaying
  // noise with a 12 ms pre-delay and a soft top end, which is what a stone hall does to
  // a lute. No impulse file to ship, so still nothing to license or to cache-bust.
  const halls = new WeakMap();
  function hallIR(c) {
    let b = halls.get(c);
    if (b) return b;
    const sr = c.sampleRate, secs = 1.6, n = Math.floor(sr * secs), pre = Math.floor(sr * 0.012);
    b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const x = (i - pre) / (n - pre);
        // two decay slopes: a quick slap off the near walls, a long tail off the far ones
        const env = Math.pow(1 - x, 2.6) * 0.75 + Math.pow(1 - x, 1.1) * 0.35;
        // one-pole lowpass on the tail, so the reverb darkens as it dies instead of hissing
        lp += ((Math.random() * 2 - 1) - lp) * (0.32 - 0.18 * x);
        d[i] = lp * env;
      }
    }
    halls.set(c, b);
    return b;
  }

  // Returns the node you feed. Dry goes straight through; a copy goes to the shared
  // convolver, so music and stings are in the same acoustic even though they are mixed
  // separately. Wet is deliberately small — this is a suggestion of stone, not a cathedral.
  function space(c, dest, wet, conv) {
    const dry = c.createGain();
    dry.gain.value = 1;
    dry.connect(dest);
    if (!conv || !c.createConvolver) return dry;
    const send = c.createGain();
    send.gain.value = wet;
    const damp = c.createBiquadFilter();
    damp.type = 'lowpass'; damp.frequency.value = 3400;
    dry.connect(send); send.connect(conv); conv.connect(damp); damp.connect(dest);
    return dry;
  }

  function band(c, out) {
    // a little width: lows stay near the middle, high notes lean right, so a chord
    // spreads across the speakers instead of stacking on one
    function place(node, midi, width) {
      if (!c.createStereoPanner) { node.connect(out); return; }
      const p = c.createStereoPanner();
      const x = Math.max(-1, Math.min(1, (midi - 60) / 30));
      p.pan.value = Math.max(-0.4, Math.min(0.4, x)) * (width == null ? 1 : width);
      node.connect(p); p.connect(out);
    }

    function burst(t, dur, gain, type, freq, Q) {
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = Q || 1;
      const g = c.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(out);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
      return g;
    }

    // plucked gut string: triangle body plus a little sawtooth bite, closing filter
    function lute(midi, t, dur, vel) {
      vel = vel == null ? 1 : vel;
      const f = hz(midi), end = t + Math.max(0.3, dur * 1.9);
      const o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
      const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f * 2.004;
      const g2 = c.createGain(); g2.gain.value = 0.16;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, t);
      lp.frequency.exponentialRampToValueAtTime(1100, end);
      lp.Q.value = 0.9;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.23 * vel, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0005, end);
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); place(g, midi);
      o1.start(t); o2.start(t);
      o1.stop(end + 0.05); o2.stop(end + 0.05);
    }

    // bowed vielle / drone: two detuned saws behind a low pass, slow attack, long tail
    function bow(midi, t, dur, vel) {
      vel = vel == null ? 1 : vel;
      const f = hz(midi), end = t + dur;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1250; lp.Q.value = 0.6;
      const g = c.createGain();
      const peak = 0.17 * vel;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + Math.min(0.18, dur * 0.32));
      g.gain.setValueAtTime(peak, Math.max(t + 0.19, end - 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.32);
      for (const det of [-7, 7]) {
        const o = c.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        o.connect(lp); o.start(t); o.stop(end + 0.4);
      }
      lp.connect(g); place(g, midi, 0.8);
    }

    // tabor: a pitched thump plus a skin slap
    function drum(t, vel, low) {
      vel = vel == null ? 1 : vel;
      const base = low || 150;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * 0.34, t + 0.17);
      const g = c.createGain();
      g.gain.setValueAtTime(0.5 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 0.9 : 0.28));
      o.connect(g); place(g, low ? 34 : 58, 0.22); o.start(t); o.stop(t + (low ? 1 : 0.32));
      burst(t, 0.09, 0.13 * vel, 'lowpass', 1100, 0.7);
    }

    // air: a slow breath of noise, so a room feels outdoors or underground instead of
    // silent between notes. Long attack and release, or it reads as tape hiss.
    function wind(t, dur, gain, freq) {
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c); src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(freq * 0.55, t);
      lp.frequency.linearRampToValueAtTime(freq, t + dur * 0.45);
      lp.frequency.linearRampToValueAtTime(freq * 0.5, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + dur * 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      src.connect(lp); lp.connect(g); g.connect(out);
      src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.05);
    }

    const tamb = (t, vel) => burst(t, 0.07, 0.085 * (vel == null ? 1 : vel), 'highpass', 5200, 0.9);

    // struck bell: inharmonic partials, long decay
    function bell(midi, t, dur, vel) {
      vel = vel == null ? 0.8 : vel;
      const f = hz(midi);
      const life = dur || 3;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09 * vel, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + life);
      g.connect(out);
      for (const [r, a] of [[1, 1], [2.01, 0.46], [2.98, 0.24], [4.19, 0.11]]) {
        const o = c.createOscillator(); o.type = 'sine';
        o.frequency.value = f * r;
        const og = c.createGain(); og.gain.value = a;
        o.connect(og); og.connect(g);
        o.start(t); o.stop(t + life + 0.05);
      }
    }

    return { burst, lute, bow, drum, tamb, bell, wind };
  }

  // ---------------------------------------------------------------- the tune
  // Eight bars of D dorian in 4/4.  [startBeat, durationBeats, midi]
  const MELODY = [
    [0, 0.5, 57], [0.5, 0.5, 62], [1, 0.5, 65], [1.5, 0.5, 64], [2, 1, 62], [3, 1, 57],
    [4, 1, 60], [5, 0.5, 62], [5.5, 0.5, 64], [6, 1, 65], [7, 1, 67],
    [8, 1.5, 69], [9.5, 0.5, 67], [10, 1, 65], [11, 1, 64],
    [12, 3, 62], [15, 0.5, 57], [15.5, 0.5, 60],
    [16, 1, 65], [17, 1, 69], [18, 1, 72], [19, 1, 69],
    [20, 1.5, 71], [21.5, 0.5, 69], [22, 1, 67], [23, 1, 65],
    [24, 1, 64], [25, 1, 65], [26, 1, 67], [27, 1, 69],
    [28, 1, 74], [29, 1, 72], [30, 1, 69], [31, 1, 62],
  ];
  // open fifths and fourths under it, never a full triad — it should sound older than chords
  const BASS = [
    [0, 2, 50], [2, 2, 45], [4, 2, 50], [6, 2, 48],
    [8, 2, 48], [10, 2, 53], [12, 2, 50], [14, 2, 45],
    [16, 2, 53], [18, 2, 57], [20, 2, 55], [22, 2, 48],
    [24, 2, 48], [26, 2, 53], [28, 2, 50], [30, 2, 45],
  ];
  const BELLS = [[0, 74], [16, 69]];

  const LOOP = 64;   // steps in one pass of the tune
  const STEP = 0.5;  // beats per step (an eighth note)

  function byStep(list) {
    const m = new Map();
    for (const ev of list) {
      const s = ((Math.round(ev[0] * 2) % LOOP) + LOOP) % LOOP;
      if (!m.has(s)) m.set(s, []);
      m.get(s).push(ev);
    }
    return m;
  }
  const MEL = byStep(MELODY), BAS = byStep(BASS), BL = byStep(BELLS);

  // each scene is the same band with different orders: tempo, key, and how much of it plays
  // `air` is a bed of filtered noise under the tune, in linear gain on top of a ±1 noise
  // source — 0.03 already reads clearly, so these numbers are smaller than they look.
  // `airf` is where the breath sits: open sky up high, a cavern down low.
  const MOODS = {
    gate:      { bpm: 72,  tr: -2,  mel: 0.55, bow: 0.85, perc: 'none',  bells: 0,    air: 0.026, airf: 900 },
    town:      { bpm: 86,  tr: 0,   mel: 1,    bow: 1,    perc: 'tabor', bells: 0.7,  air: 0.022, airf: 1100 },
    tavern:    { bpm: 104, tr: 3,   mel: 1.1,  bow: 0.6,  perc: 'tabor', bells: 0 },
    forest:    { bpm: 64,  tr: -5,  mel: 0.7,  bow: 1,    perc: 'none',  bells: 0,    air: 0.038, airf: 780 },
    graveyard: { bpm: 56,  tr: -12, mel: 0.45, bow: 1.05, perc: 'none',  bells: 0.55, air: 0.03,  airf: 520 },
    lair:      { bpm: 92,  tr: -12, mel: 0.8,  bow: 1.1,  perc: 'timp',  bells: 0.4,  air: 0.046, airf: 240 },
    combat:    { bpm: 118, tr: -3,  mel: 0.45, bow: 0.75, perc: 'war',   bells: 0 },
  };

  function scheduleStep(bn, mood, step, t, beat) {
    const tr = mood.tr;
    const notes = MEL.get(step);
    if (notes && mood.mel) for (const e of notes) bn.lute(e[2] + tr, t, e[1] * beat, mood.mel * wob(step));
    const bass = BAS.get(step);
    if (bass && mood.bow) for (const e of bass) bn.bow(e[2] + tr, t, e[1] * beat * 1.1, mood.bow * 0.9);
    const bells = BL.get(step);
    // BELLS carry no duration: [step, midi] — a bell rings for its own decay
    if (bells && mood.bells) for (const e of bells) bn.bell(e[1] + tr, t, 3.2, mood.bells);

    if (mood.perc === 'tabor') {
      if (step % 8 === 0) bn.drum(t, 1 * wob(step));
      else if (step % 8 === 4) bn.drum(t, 0.62, 140);
      else if (step % 8 === 6) bn.drum(t, 0.34, 130);
      if (mood === MOODS.tavern && step % 2 === 1) bn.tamb(t, 0.6);
    } else if (mood.perc === 'war') {
      if (step % 4 === 0) bn.drum(t, 1, 128);
      else if (step % 2 === 0) bn.drum(t, 0.42, 120);
      if (step % 2 === 1) bn.tamb(t, 0.35);
      // a bowed ostinato under the fight keeps it moving when the melody drops out
      if (step % 8 === 0) bn.bow(38 + tr, t, beat * 3.2, 0.5);
    } else if (mood.perc === 'timp') {
      if (step % 16 === 0) bn.drum(t, 1, 78);
      else if (step % 16 === 6) bn.drum(t, 0.5, 70);
    }

    // one slow breath per bar-pair, sitting under everything. Loud enough that a mute
    // test is audible, quiet enough that nobody names it as a sound.
    if (mood.air && step % 16 === 0) bn.wind(t, beat * 8.4, mood.air * wob(step), mood.airf || 800);
  }

  // ---------------------------------------------------------------- live graph
  let ac = null, master = null, musicBus = null, sfxBus = null, mband = null, sband = null;
  let curMood = null, wantMood = null, nextStep = 0, nextTime = 0, timer = null, live = false;
  const MUSIC_GAIN = 0.3;

  function build() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return false;
    ac = new C({ latencyHint: 'playback' });
    master = ac.createGain();
    master.gain.value = store.on ? store.vol : 0;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 3.5;
    comp.attack.value = 0.004; comp.release.value = 0.25;
    master.connect(comp); comp.connect(ac.destination);
    const conv = ac.createConvolver(); conv.buffer = hallIR(ac);
    musicBus = ac.createGain(); musicBus.gain.value = 0.0001;
    musicBus.connect(space(ac, master, 0.16, conv));
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.85;
    sfxBus.connect(space(ac, master, 0.3, conv));
    mband = band(ac, musicBus);
    sband = band(ac, sfxBus);
    return true;
  }

  function pump() {
    if (!ac || !curMood || ac.state !== 'running') return;
    const beat = 60 / curMood.bpm, sd = beat * STEP;
    if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.02;
    while (nextTime < ac.currentTime + 0.22) {
      scheduleStep(mband, curMood, nextStep % LOOP, nextTime, beat);
      nextStep++;
      nextTime += sd;
    }
  }

  function startClock() {
    if (timer) return;
    timer = setInterval(pump, 60);
    pump();
  }

  function music(mood) {
    if (!MOODS[mood]) return;
    wantMood = mood;                      // remembered while muted, played on unmute
    if (!live || !store.on) return;       // and until the first gesture, too
    if (curMood && curMood.id === mood) return;
    const t0 = ac.currentTime;
    musicBus.gain.cancelScheduledValues(t0);
    musicBus.gain.setValueAtTime(Math.max(musicBus.gain.value, 0.0001), t0);
    musicBus.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    setTimeout(() => {
      if (!ac || wantMood !== mood || (curMood && curMood.id === mood)) return;
      curMood = Object.assign({ id: mood }, MOODS[mood]);
      nextStep = 0;
      nextTime = ac.currentTime + 0.06;
      musicBus.gain.cancelScheduledValues(ac.currentTime);
      musicBus.gain.setValueAtTime(0.0001, ac.currentTime);
      musicBus.gain.linearRampToValueAtTime(MUSIC_GAIN, ac.currentTime + 1.1);
      startClock();
    }, 340);
  }

  // first audible start of whatever mood is waiting (after the gesture, or after unmute)
  function kick() {
    if (!ac || !wantMood || curMood) return;
    curMood = Object.assign({ id: wantMood }, MOODS[wantMood]);
    nextStep = 0; nextTime = ac.currentTime + 0.08;
    musicBus.gain.cancelScheduledValues(ac.currentTime);
    musicBus.gain.setValueAtTime(0.0001, ac.currentTime);
    musicBus.gain.linearRampToValueAtTime(MUSIC_GAIN, ac.currentTime + 1.6);
    startClock();
  }

  function unlock() {
    if (!ac && !build()) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    if (live) return;
    live = true;
    if (store.on) kick();                 // muted before the first tap: start on unmute instead
  }

  // ---------------------------------------------------------------- effects
  // Each takes (band, when) so it can be aimed at the live bus or at an offline render.
  const SFX = {
    // a click should sound like the same finger every time but not the same sample:
    // ±6 % on the band keeps a long menu walk from turning into a machine gun
    click: (b, t) => b.burst(t, 0.03, 0.38, 'bandpass', 2400 * (0.94 + Math.random() * 0.12), 1.3),
    page:  (b, t) => { b.burst(t, 0.07, 0.05, 'bandpass', 1200, 1.1); b.lute(62, t + 0.01, 0.12, 0.25); },
    chat:  (b, t) => { b.lute(79, t, 0.1, 0.5); b.lute(84, t + 0.07, 0.16, 0.4); },
    coin:  (b, t) => { b.lute(88, t, 0.12, 0.62); b.lute(93, t + 0.07, 0.24, 0.5); },
    hit:   (b, t) => {
      b.burst(t, 0.17, 0.2, 'bandpass', 900, 0.8);
      b.lute(38, t, 0.12, 0.35);
    },
    hurt:  (b, t) => {
      b.burst(t, 0.3, 0.16, 'lowpass', 420, 0.7);
      b.bow(33, t, 0.5, 0.55);
    },
    // a storm bolt: a long low roll, felt more than heard
    thunder: (b, t) => {
      b.burst(t, 1.5, 0.11, 'lowpass', 180, 0.7);
      b.burst(t + 0.22, 1.1, 0.07, 'lowpass', 260, 0.6);
      b.drum(t + 0.05, 1.2, 42);
    },
    // something steps out of the trees: a drum, not a melody, so it reads as threat
    foe:   (b, t) => {
      b.drum(t, 0.6, 55);
      b.bow(45, t + 0.02, 0.9, 0.3);
      b.burst(t, 0.5, 0.35, 'bandpass', 700, 0.5);
    },
    cast:  (b, t) => { b.burst(t, 0.5, 0.09, 'highpass', 3600, 0.8); b.bell(86, t + 0.02, 1.6, 0.5); },
    // a wound closing: warmer and simpler than a spell, so a healer visit does not
    // sound like a wizard's firework
    heal:  (b, t) => { [62, 67, 74].forEach((m, i) => b.lute(m, t + i * 0.07, 0.4, 0.42)); b.bell(86, t + 0.21, 1.2, 0.28); },
    level: (b, t) => {
      [62, 65, 69, 74].forEach((m, i) => b.bell(m, t + i * 0.11, 1.9, 0.5));
      b.burst(t + 0.44, 0.6, 0.06, 'highpass', 5000, 0.9);
    },
    // the fight is over: three rising notes, then a bell left ringing in the hall so the
    // reward screen does not start in silence
    win:   (b, t) => {
      [65, 69, 72].forEach((m, i) => b.lute(m, t + i * 0.08, 0.3, 0.7));
      b.bell(77, t + 0.26, 2.8, 0.19);
      b.tamb(t + 0.26, 0.28);
    },
    death: (b, t) => {
      b.drum(t, 1, 70);
      b.bow(38, t, 2.6, 0.7);
      b.bow(37, t + 0.9, 2.2, 0.5);
      b.bell(50, t + 1.8, 4, 0.7);
      b.burst(t, 1.4, 0.05, 'lowpass', 300, 0.6);
    },
  };

  function sfx(name) {
    if (!ac || !store.on) return;
    const f = SFX[name];
    if (!f) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    try { f(sband, ac.currentTime + 0.012); } catch (e) {}
  }

  function setOn(on) {
    store.on = !!on; save();
    if (master && ac) {
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), ac.currentTime);
      master.gain.linearRampToValueAtTime(store.on ? store.vol : 0.0001, ac.currentTime + 0.25);
    }
    if (ac) {
      if (store.on && live) { ac.resume().catch(() => {}); kick(); }
      // let the fade finish before parking the clock, so muting never clicks
      else if (!store.on) setTimeout(() => {
        if (!store.on && ac && ac.state === 'running') ac.suspend().catch(() => {});
      }, 320);
    }
    window.dispatchEvent(new CustomEvent('lordaudio', { detail: { on: store.on } }));
  }

  function setVol(v) {
    store.vol = Math.min(0.4, Math.max(0, +v || 0)); save();
    if (master && ac && store.on) {
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(store.vol, ac.currentTime, 0.05);
    }
  }

  // hiding the tab parks the clock with the context, so nothing drifts or burns battery
  document.addEventListener('visibilitychange', () => {
    if (!ac || !live) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else if (store.on) ac.resume().catch(() => {});
  });

  // ---------------------------------------------------------------- offline probe
  // Rendering a mood into an OfflineAudioContext proves the graph makes sound without
  // needing a speaker (and lets the tests assert it per scene).
  function render(mood, secs, draw) {
    const sr = 44100, len = Math.floor(sr * secs);
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const c = new C(2, len, sr);
    const bus = c.createGain(); bus.gain.value = 1;
    // measure what a listener gets, reverb and all, not a dry stem
    const conv = c.createConvolver(); conv.buffer = hallIR(c);
    bus.connect(space(c, c.destination, 0.16, conv));
    const bn = band(c, bus);
    if (draw) { draw(bn, 0.02); return c.startRendering().then(stats); }
    const m = MOODS[mood] || MOODS.town;
    const beat = 60 / m.bpm, sd = beat * STEP;
    for (let i = 0; i < Math.ceil(secs / sd) + 1; i++) scheduleStep(bn, m, i % LOOP, i * sd, beat);
    return c.startRendering().then(stats);
  }

  function stats(buf) {
    // panning puts notes in one channel, so a mono reading would understate whatever sits
    // off-centre; take the loudest channel and the averaged energy
    let peak = 0, sum = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const v = Math.abs(d[i]);
        if (v > peak) peak = v;
        sum += d[i] * d[i];
      }
    }
    return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / (buf.length * buf.numberOfChannels)).toFixed(4) };
  }

  window.LORDAudio = {
    unlock, sfx, music, setOn, setVol,
    on: () => store.on,
    toggle: () => setOn(!store.on),
    ready: () => live,
    mood: () => (curMood && curMood.id) || wantMood || null,
    moods: () => Object.keys(MOODS),
    probe: (mood, secs) => render(mood, secs || 6),
    probeSfx: (name, secs) => render(null, secs || 2, (b, t) => SFX[name](b, t)),
    debug: () => ({ state: ac && ac.state, live, on: store.on, vol: store.vol, mood: (curMood && curMood.id) || wantMood, step: nextStep }),
    context: () => ac,
  };
})();
