/* ------------------------------------------------------------------------- *
 *  Lamp Courtyard — a small synthesised soundscape.
 *  Nothing is downloaded: the tanpura, the flute, the bell, the water, the
 *  footsteps and the evening air are all built from oscillators and filtered
 *  noise, so the page stays a single folder (0 KB of audio assets).
 *
 *  b36 — the sound now knows where the visitor stands:
 *    · the courtyard carries a warm tanpura-ish bed (A2/D3 plus their octaves,
 *      so it survives a phone speaker);
 *    · the lotus pool adds water at its rim and lets it go further out
 *      (hysteresis, so stopping by the water is rewarded);
 *    · the roof terrace and the watchtower raise the wind and hush the court;
 *    · the hall muffles the outside and lets the room breathe;
 *    · footsteps change with the ground (stone, wood deck, grass or earth);
 *    · ringing the temple bell brings a short phrase in the reel's own voice —
 *      tanpura plucks under a bansuri line — quietly, over the bell, never as a
 *      background loop;
 *    · the square-wave crickets are gone;
 *    · the bell sits 6 dB lower and the ambience ducks under a rite;
 *    · after the app comes back from the background (iOS WKWebView turns the
 *      context `interrupted` or `suspended`) the graph is resumed — or rebuilt
 *      if the clock will not move again.
 * ------------------------------------------------------------------------- */

const PLACE_TARGETS = {
  //            wind   tanpura  pad    water  roofWind  highAir
  Courtyard: [0.15, 0.055, 0.030, 0.0, 0.0, 0.012],
  'Temple Steps': [0.14, 0.050, 0.030, 0.0, 0.0, 0.010],
  'Temple Walk': [0.125, 0.055, 0.032, 0.012, 0.0, 0.010],
  'Lamp Hall': [0.055, 0.050, 0.045, 0.0, 0.0, 0.0],
  'Flower Garden': [0.16, 0.050, 0.028, 0.02, 0.0, 0.022],
  'Lotus Pool': [0.12, 0.050, 0.026, 0.115, 0.0, 0.012],
  'Hill Terrace': [0.135, 0.045, 0.026, 0.0, 0.035, 0.014],
  'Roof Terrace': [0.10, 0.042, 0.024, 0.0, 0.075, 0.014],
  'Sunset Tower': [0.075, 0.036, 0.020, 0.0, 0.105, 0.012],
  'Meadow Walk': [0.17, 0.040, 0.024, 0.0, 0.0, 0.026],
  'Pipal Rest': [0.15, 0.040, 0.022, 0.0, 0.0, 0.020],
  'Field Shrine': [0.15, 0.040, 0.022, 0.0, 0.0, 0.020],
  'Brook Crossing': [0.13, 0.040, 0.022, 0.055, 0.0, 0.020],
  'Far Field': [0.18, 0.036, 0.020, 0.0, 0.0, 0.028],
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
    this.lastStep = 0;
    this.ready = false;
    this.place = 'Courtyard';
    this.layers = null;
    this.irCache = new Map();
    this.noiseCache = new Map();
    this.recoveryBound = false;
    this.lastResume = 0;
    this.lastMusic = 0;
    this.pluckTimer = null;
    this.pluckIndex = 0;
    this.clockProbe = null;
    this.poolNear = false;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  unlock() {
    if (!this.ready) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try {
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
        this.ready = true;
        this.startAmbience();
        this.setPlace(this.place, true);
      } catch {
        this.ready = false;
        return;
      }
    }
    this.resumeNow();
    this.bindRecovery();
  }

  // A context that is not running makes no sound, whatever its state is called:
  // iOS reports `interrupted` where the spec says `suspended`, and a WKWebView
  // that comes back from the background can keep saying `running` while its
  // clock stands still. So: resume whenever the state is not `running`, and if
  // the clock has not moved a moment later, build a fresh graph.
  resumeNow() {
    const ctx = this.ctx;
    if (!this.ready || !ctx) return;
    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* the next gesture will try again */ }
    }
  }

  recover() {
    const ctx = this.ctx;
    if (!this.ready || !ctx) return;
    const before = ctx.currentTime;
    this.resumeNow();
    clearTimeout(this.clockProbe);
    this.clockProbe = setTimeout(() => {
      if (!this.ready || !this.ctx) return;
      const moved = this.ctx.currentTime > before + 0.001;
      if (this.ctx.state === 'running' && moved) return;
      this.rebuild();
    }, 900);
  }

  // One function for every way back: the tab becoming visible, the page being
  // restored from the back/forward cache, the app returning to focus, and any
  // touch at all. Throttled so a drag does not hammer resume().
  bindRecovery() {
    if (this.recoveryBound) return;
    this.recoveryBound = true;
    const wake = (event) => {
      if (event && event.type === 'pointerdown' && this.ctx && this.ctx.state === 'running') {
        const now = performance.now();
        if (now - this.lastResume < 400) return;
        this.lastResume = now;
      }
      this.recover();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') wake();
    });
    window.addEventListener('pageshow', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pointerdown', wake, { capture: true, passive: true });
    window.addEventListener('touchend', wake, { capture: true, passive: true });
    if (this.ctx) {
      this.ctx.addEventListener?.('statechange', () => {
        if (this.ctx.state === 'running') this.resumeNow();
      });
    }
  }

  rebuild() {
    if (!this.ready) return;
    const muted = this.muted;
    const place = this.place;
    try { clearTimeout(this.pluckTimer); } catch { /* ignore */ }
    try { this.ctx.close?.(); } catch { /* ignore */ }
    this.ctx = null;
    this.master = null;
    this.ambient = null;
    this.layers = null;
    this.ready = false;
    this.noiseCache.clear();
    this.irCache.clear();
    this.muted = muted;
    this.place = place;
    this.unlock();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.5, t + 0.25);
    }
  }

  /* -------------------------------- buffers ------------------------------ */

  noiseBuffer(seconds = 2, colour = 'pink') {
    const key = `${seconds}|${colour}`;
    const hit = this.noiseCache.get(key);
    if (hit) return hit;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      if (colour === 'pink') {
        b0 = 0.997 * b0 + 0.029 * white;
        b1 = 0.985 * b1 + 0.032 * white;
        b2 = 0.95 * b2 + 0.048 * white;
        data[i] = (b0 + b1 + b2) * 0.32;
      } else {
        data[i] = white;
      }
    }
    this.noiseCache.set(key, buffer);
    return buffer;
  }

  /** A small reverb impulse, cached per (seconds, decay, sample rate). */
  impulse(seconds = 3, decay = 2) {
    const key = `${seconds}|${decay}|${this.ctx.sampleRate}`;
    const hit = this.irCache.get(key);
    if (hit) return hit;
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c += 1) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < len; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    this.irCache.set(key, buffer);
    return buffer;
  }

  /* ------------------------------- ambience ------------------------------ */

  startAmbience() {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(this.master);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 4);

    // the ritual duck sits between the beds and the master
    const duck = ctx.createGain();
    duck.gain.value = 1;
    out.disconnect();
    out.connect(duck).connect(this.master);

    const layer = (gainValue) => {
      const g = ctx.createGain();
      g.gain.value = gainValue;
      g.connect(out);
      return g;
    };

    // ---- the evening air: a soft moving wind bed ----
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer(5, 'pink');
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    const windGain = layer(0.15);
    wind.connect(windFilter).connect(windGain);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    lfo.start();
    wind.start();

    // ---- high air: leaves at the garden edge and the field, a thin hiss that
    //      opens up away from the stone and closes inside the hall ----
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer(4, 'pink');
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 2100;
    airFilter.Q.value = 0.5;
    const airGain = layer(0.012);
    air.connect(airFilter).connect(airGain);
    air.start();

    // ---- the tanpura-ish bed: A2, D3 and their octaves. The low partials give
    //      the courtyard its depth; the 220–440 Hz ones are what a phone
    //      speaker can actually carry ----
    const tanpura = layer(0.055);
    const drone = ctx.createGain();
    drone.gain.value = 1;
    const droneVerb = ctx.createConvolver();
    droneVerb.buffer = this.impulse(2.6, 2.2);
    const droneWet = ctx.createGain();
    droneWet.gain.value = 0.35;
    drone.connect(tanpura);
    drone.connect(droneVerb).connect(droneWet).connect(tanpura);
    const droneVoices = [];
    for (const [f, det, amp] of [[110, 0, 0.5], [146.83, 3, 0.55], [220, -2, 0.42], [293.66, 4, 0.22], [440, -4, 0.1]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(drone);
      o.start();
      droneVoices.push(o);
    }
    // a slow breath over the bed, so it never sits perfectly still
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.045;
    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.16;
    swell.connect(swellGain).connect(drone.gain);
    swell.start();

    // ---- the pad: a warm fifth above, very low, for the hall ----
    const pad = layer(0.03);
    for (const [f, det] of [[73.42, 0], [146.83, 2.5], [220, -3]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = det;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.value = f > 100 ? 0.4 : 0.7;
      o.connect(lp).connect(g).connect(pad);
      o.start();
    }

    // ---- water: the lotus pool, heard only near its rim ----
    const water = layer(0.0);
    const wsrc = ctx.createBufferSource();
    wsrc.buffer = this.noiseBuffer(6, 'pink');
    wsrc.loop = true;
    const wbp = ctx.createBiquadFilter();
    wbp.type = 'bandpass';
    wbp.frequency.value = 780;
    wbp.Q.value = 0.7;
    const wlp = ctx.createBiquadFilter();
    wlp.type = 'lowpass';
    wlp.frequency.value = 1900;
    const wsh = ctx.createGain();
    wsh.gain.value = 1;
    const wlfo = ctx.createOscillator();
    wlfo.frequency.value = 0.17;
    const wlfoGain = ctx.createGain();
    wlfoGain.gain.value = 0.45;
    wlfo.connect(wlfoGain).connect(wsh.gain);
    wlfo.start();
    wsrc.connect(wbp).connect(wlp).connect(wsh).connect(water);
    wsrc.start();

    // ---- the wind that lives on the roof and the tower ----
    const roofWind = layer(0.0);
    const rsrc = ctx.createBufferSource();
    rsrc.buffer = this.noiseBuffer(6, 'pink');
    rsrc.loop = true;
    const rbp = ctx.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.value = 1150;
    rbp.Q.value = 0.45;
    const rlp = ctx.createBiquadFilter();
    rlp.type = 'lowpass';
    rlp.frequency.value = 3200;
    const rlfo = ctx.createOscillator();
    rlfo.frequency.value = 0.09;
    const rlfoGain = ctx.createGain();
    rlfoGain.gain.value = 420;
    rlfo.connect(rlfoGain).connect(rbp.frequency);
    rlfo.start();
    rsrc.connect(rbp).connect(rlp).connect(roofWind);
    rsrc.start();

    this.layers = { wind: windGain, air: airGain, tanpura, pad, water, roofWind, duck, out, drone, droneVoices };
    this.ambient = out;

    // the tanpura cycle (Pa–sa–sa–Sa like the reel): a pluck every 1.75 s
    this.pluckIndex = 0;
    const cycle = [110, 146.83, 146.83, 73.42];
    const tick = () => {
      if (!this.ready || !this.ctx) return;
      this.pluck(cycle[this.pluckIndex % cycle.length], 0.5, 6.2, this.layers?.tanpura);
      this.pluckIndex += 1;
      this.pluckTimer = setTimeout(tick, 1750);
    };
    this.pluckTimer = setTimeout(tick, 1800);
  }

  /** One tanpura string: a stack of harmonics whose upper partials die first. */
  pluck(f0, amp = 0.06, dur = 6.2, destination = null, when = 0) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + when + 0.01;
    const dest = destination || this.master;
    for (let k = 1; k <= 9; k += 1) {
      const fk = f0 * k * (1 + 0.0007 * (k - 1));
      if (fk > 7000) break;
      const life = Math.min(dur, 2.4 / (1 + (k - 1) * 0.55));
      const a = amp / (k ** 1.25);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = fk;
      o.detune.value = (Math.random() - 0.5) * 5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(a, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + life);
      o.connect(g).connect(dest);
      o.start(now);
      o.stop(now + life + 0.05);
    }
  }

  /**
   * The place the visitor stands sets the mix: the courtyard hears the tanpura,
   * the pool its water, the roof its wind, the hall a muffled outside. The
   * water keeps its own hysteresis — it comes up a step inside the pool's ring
   * and only lets go well outside it, so stopping at the rim is rewarded.
   */
  setPlace(name, immediate = false) {
    this.place = name || 'Courtyard';
    if (!this.ready || !this.layers) return;
    const ctx = this.ctx;
    const target = PLACE_TARGETS[this.place] || PLACE_TARGETS.Courtyard;
    const [wind, tan, pad, water, roof, air] = target;
    const t = ctx.currentTime;
    const ramp = (node, value, seconds = immediate ? 0.05 : 1.6) => {
      if (!node) return;
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(value, t, seconds / 3);
    };
    ramp(this.layers.wind, wind);
    ramp(this.layers.tanpura, tan);
    ramp(this.layers.pad, pad);
    ramp(this.layers.roofWind, roof, immediate ? 0.05 : 2.4);
    ramp(this.layers.air, air);
    // the pool is close, but not only on its own zone label: its rim is the cue
    const wet = this.poolNear ? Math.max(water, 0.06) : water;
    ramp(this.layers.water, wet, immediate ? 0.05 : 2.2);
  }

  /** The pool's water follows the distance to the rim with hysteresis.
   *  `distance` is normalised: 1 is the rim itself, so the water comes up a
   *  third of a pool-width away and only lets go near twice the rim.
   */
  updatePool(distance) {
    if (!this.ready || !this.layers) return;
    const inside = this.poolNear ? distance < 1.9 : distance < 1.35;
    if (inside === this.poolNear) return;
    this.poolNear = inside;
    const base = (PLACE_TARGETS[this.place] || PLACE_TARGETS.Courtyard)[3];
    const target = inside ? Math.max(base, 0.1) : base;
    const t = this.ctx.currentTime;
    this.layers.water.gain.cancelScheduledValues(t);
    this.layers.water.gain.setTargetAtTime(target, t, 0.7);
  }

  /** Lower the beds for a moment of rite — the bell, a lamp, an offering. */
  duck(seconds = 2.4, depth = 0.5) {
    if (!this.ready || !this.layers) return;
    const g = this.layers.duck.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(depth, t + 0.25);
    g.setValueAtTime(depth, t + 0.25 + seconds * 0.55);
    g.linearRampToValueAtTime(1, t + 0.25 + seconds);
  }

  /* -------------------------------- the bell ----------------------------- */

  /** Temple bell: inharmonic partials that bloom then ring out for seconds.
   *  b36: struck 6 dB lower than it was (the bus was 0.9), and it brings the
   *  reel's own phrase with it — tanpura plucks under three bansuri notes. */
  bell() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;
    const bus = ctx.createGain();
    bus.gain.value = 0.45;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(3.2, 2.4);
    bus.connect(this.master);
    bus.connect(verb).connect(this.master);
    const f0 = 208;
    const partials = [
      [1, 0.34, 7.0], [2.01, 0.2, 5.6], [2.79, 0.13, 4.6], [4.06, 0.09, 3.4],
      [5.42, 0.06, 2.6], [6.8, 0.035, 2.0], [8.2, 0.02, 1.4],
    ];
    for (const [ratio, amp, dur] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f0 * ratio;
      o.detune.value = (Math.random() - 0.5) * 8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(bus);
      o.start(now);
      o.stop(now + dur + 0.1);
    }
    // the wooden strike
    const knock = ctx.createBufferSource();
    knock.buffer = this.noiseBuffer(0.12, 'white');
    const kf = ctx.createBiquadFilter();
    kf.type = 'bandpass';
    kf.frequency.value = 1200;
    const kg = ctx.createGain();
    kg.gain.setValueAtTime(0.22, now);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    knock.connect(kf).connect(kg).connect(bus);
    knock.start(now);

    // the rite: the beds step back and the reel's phrase walks in under the
    this.duck(4.6, 0.42);
    this.templeMusic(0.9);
    // a second, softer strike as the clapper returns
    setTimeout(() => { if (this.ready) this.softBell(0.45); }, 620);
  }

  /**
   * A short piece in the reel's voice, only for the moment of a bell: the
   * tanpura cycle D2–A2–D3 under a bansuri line in D major pentatonic. It is
   * mixed well under the bell and stops on its own after ~9 s.
   */
  templeMusic(level = 1) {
    if (!this.ready) return;
    const now = performance.now();
    if (now - this.lastMusic < 6000) return;   // never two phrases at once
    this.lastMusic = now;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0.32 * level;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(3.4, 2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    bus.connect(this.master);
    bus.connect(verb).connect(wet).connect(this.master);

    const t0 = 0.15;
    const D2 = 73.42, D3 = 146.83, A2 = 110.0;
    const plucks = [[t0, A2], [t0 + 1.75, D3], [t0 + 3.5, D3], [t0 + 5.25, D2]];
    for (const [at, f0] of plucks) this.pluck(f0, 0.11, 6.0, bus, at);

    const phrase = [
      [1.05, 293.66, 1.9, null],     // D4
      [3.05, 329.63, 1.3, 293.66],   // E4 from D4
      [4.35, 369.99, 2.3, 329.63],   // F#4 from E4
      [6.75, 440.0, 2.6, 369.99],    // A4 from F#4
    ];
    for (const [at, f0, dur, from] of phrase) this.flute(f0, dur, bus, at, from);
  }

  /** A bansuri note: a breathy swell with a late vibrato and a soft glissando. */
  flute(f0, dur = 2, destination = null, when = 0, from = null) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + when + 0.02;
    const dest = destination || this.master;
    const o = ctx.createOscillator();
    o.type = 'sine';
    if (from) {
      o.frequency.setValueAtTime(from, now);
      o.frequency.exponentialRampToValueAtTime(f0, now + 0.28);
    } else {
      o.frequency.setValueAtTime(f0, now);
    }
    // the 2nd/3rd/4th harmonics are what make it read as a flute, not a sine
    const h2 = ctx.createOscillator(); h2.type = 'sine'; h2.frequency.value = f0 * 2;
    const h3 = ctx.createOscillator(); h3.type = 'sine'; h3.frequency.value = f0 * 3;
    const h2g = ctx.createGain(); h2g.gain.value = 0.22;
    const h3g = ctx.createGain(); h3g.gain.value = 0.06;
    // vibrato, fading in after the attack
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.1 + Math.random() * 0.8;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, now);
    vibG.gain.linearRampToValueAtTime(f0 * 0.006, now + dur * 0.45);
    vib.connect(vibG);
    vibG.connect(o.frequency);
    const g = ctx.createGain();
    const peak = 0.16;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.3);
    g.gain.setValueAtTime(peak * 0.92, now + 0.34);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    h2.connect(h2g).connect(g);
    h3.connect(h3g).connect(g);
    g.connect(dest);
    // breath
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer(2.2, 'pink');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2900;
    bp.Q.value = 0.8;
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0.0001, now);
    ag.gain.linearRampToValueAtTime(0.05, now + 0.34);
    ag.gain.setValueAtTime(0.035, now + 0.5);
    ag.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    air.connect(bp).connect(ag).connect(dest);
    for (const node of [o, h2, h3, vib]) { node.start(now); node.stop(now + dur + 0.1); }
    air.start(now);
    air.stop(now + dur + 0.1);
  }

  softBell(level = 0.35) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.value = level * 0.55;
    g.connect(this.master);
    for (const [ratio, amp, dur] of [[1, 0.3, 5.2], [2.01, 0.16, 3.8], [2.79, 0.1, 3.0]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 208 * ratio;
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, now);
      e.gain.exponentialRampToValueAtTime(amp, now + 0.02);
      e.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(e).connect(g);
      o.start(now);
      o.stop(now + dur + 0.1);
    }
  }

  /** The conch (shankha) — a temple morning and the aarti open with it. */
  shankha(level = 0.5) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;
    const bus = ctx.createGain();
    bus.gain.value = level;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(3.6, 2.0);
    bus.connect(this.master);
    bus.connect(verb).connect(this.master);
    this.duck(3.6, 0.55);

    const f0 = 207;
    for (const [ratio, amp, det] of [[1, 0.17, 0], [2, 0.05, 3], [3, 0.02, -4]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f0 * ratio * 0.94, now);
      o.frequency.linearRampToValueAtTime(f0 * ratio, now + 0.34);
      o.frequency.setValueAtTime(f0 * ratio, now + 1.55);
      o.frequency.linearRampToValueAtTime(f0 * ratio * 0.985, now + 2.6);
      o.detune.value = det;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      lp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.42);
      g.gain.setValueAtTime(amp, now + 1.6);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);
      o.connect(lp).connect(g).connect(bus);
      o.start(now);
      o.stop(now + 3.0);
    }

    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer(2.2, 'pink');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, now);
    bp.frequency.linearRampToValueAtTime(1060, now + 0.5);
    bp.frequency.linearRampToValueAtTime(820, now + 2.2);
    bp.Q.value = 1.6;
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0.0001, now);
    ag.gain.linearRampToValueAtTime(0.055, now + 0.3);
    ag.gain.setValueAtTime(0.055, now + 1.5);
    ag.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    air.connect(bp).connect(ag).connect(bus);
    air.start(now);
    air.stop(now + 2.5);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.2;
    const lg = ctx.createGain();
    lg.gain.value = 7;
    lfo.connect(lg).connect(bp.detune);
    lfo.start(now);
    lfo.stop(now + 2.5);
  }

  /** A small chime for offerings and lamp light. */
  chime(base = 660) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [1, 1.5, 2.02, 3.01].forEach((r, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * r;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.05 / (i + 1), now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      o.connect(g).connect(this.master);
      o.start(now);
      o.stop(now + 2.7);
    });
  }

  /** Water: a short splash with a sweep of droplets. */
  splash() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(1.4, 'white');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.18);
    bp.frequency.exponentialRampToValueAtTime(600, now + 0.9);
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now);
    for (let i = 0; i < 5; i += 1) {
      const t = now + 0.12 + Math.random() * 0.55;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(700 + Math.random() * 900, t);
      o.frequency.exponentialRampToValueAtTime(1600 + Math.random() * 600, t + 0.08);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(0.03, t + 0.01);
      e.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(e).connect(this.master);
      o.start(t);
      o.stop(t + 0.16);
    }
  }

  /** The soft whoosh when a wick catches, then a quiet crackle. */
  flame() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.8, 'pink');
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, now);
    f.frequency.exponentialRampToValueAtTime(1400, now + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.09, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    src.connect(f).connect(g).connect(this.master);
    src.start(now);
  }

  /**
   * Footfall: stone rings a little, wood deck knocks hollow, grass and earth
   * swallow the top and leave a soft scuff. Called from the walk loop with the
   * surface the visitor is standing on.
   */
  step(strength = 1, surface = 'stone') {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStep < 0.18) return;
    this.lastStep = now;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    if (surface === 'wood') {
      src.buffer = this.noiseBuffer(0.12, 'white');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 880 + Math.random() * 160;
      bp.Q.value = 1.1;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.03 * strength, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      src.connect(bp).connect(g).connect(this.master);
      const thock = ctx.createOscillator();
      thock.type = 'sine';
      thock.frequency.setValueAtTime(132, now);
      thock.frequency.exponentialRampToValueAtTime(96, now + 0.08);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.exponentialRampToValueAtTime(0.028 * strength, now + 0.008);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      thock.connect(tg).connect(this.master);
      thock.start(now);
      thock.stop(now + 0.12);
    } else if (surface === 'grass' || surface === 'earth') {
      src.buffer = this.noiseBuffer(0.14, 'pink');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = surface === 'grass' ? 700 : 420;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 140;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.024 * strength, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      src.connect(lp).connect(hp).connect(g).connect(this.master);
    } else {
      src.buffer = this.noiseBuffer(0.12, 'white');
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420 + Math.random() * 120;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.035 * strength, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      src.connect(f).connect(g).connect(this.master);
    }
    src.start(now);
    // a soft pebble tick on stone only
    if (surface === 'stone' && Math.random() < 0.3) {
      const t = now + 0.035;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(1500 + Math.random() * 900, t);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(0.006 * strength, t + 0.004);
      e.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(e).connect(this.master);
      o.start(t);
      o.stop(t + 0.06);
    }
  }

  /** A cluster of small brass bells: bright, staggered tinkles. */
  tinkle(level = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = 0.5 * level;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(1.6, 2.6);
    bus.connect(this.master);
    bus.connect(verb).connect(this.master);
    const notes = [1180, 1470, 1760, 2093, 1310, 1660, 2340];
    notes.forEach((f, i) => {
      const t = now + 0.02 + i * 0.055 + Math.random() * 0.05;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * (0.98 + Math.random() * 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055 / (1 + i * 0.25), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4 + Math.random() * 0.7);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + 2.2);
    });
  }

  /** A singing bowl: a low, beating tone that hangs in the air for a long time. */
  bowl(f0 = 196, level = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = 0.55 * level;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(5.0, 1.6);
    bus.connect(this.master);
    bus.connect(verb).connect(this.master);
    for (const [ratio, amp, dur, det] of [
      [1, 0.30, 9.0, 0], [1, 0.22, 9.0, 1.6], [2.02, 0.10, 6.0, 0], [2.72, 0.10, 6.0, 0], [5.15, 0.045, 3.4, 2],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f0 * ratio;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp, now + (ratio > 2 ? 0.02 : 0.08));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(bus);
      o.start(now);
      o.stop(now + dur + 0.1);
    }
    const knock = ctx.createBufferSource();
    knock.buffer = this.noiseBuffer(0.1, 'white');
    const kf = ctx.createBiquadFilter();
    kf.type = 'bandpass';
    kf.frequency.value = 900;
    const kg = ctx.createGain();
    kg.gain.setValueAtTime(0.12, now);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    knock.connect(kf).connect(kg).connect(bus);
    knock.start(now);
  }

  /** Cloth in the wind — a ribbon tied on a branch. */
  rustle(level = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(1.2, 'pink');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.5);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.03 * level, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now);
  }

  /** A small clay lamp set on the water: a low plop and a whisper of flame. */
  floatLamp() {
    if (!this.ready) return;
    this.splash();
    setTimeout(() => { if (this.ready) this.flame(); }, 220);
    setTimeout(() => { if (this.ready) this.chime(660); }, 460);
  }

  /** Incense catching: a soft rush of air and a dry crackle. */
  incense() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(1.6, 'pink');
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(2400, now);
    f.frequency.exponentialRampToValueAtTime(700, now + 0.9);
    f.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
    src.connect(f).connect(g).connect(this.master);
    src.start(now);
    for (let i = 0; i < 4; i += 1) {
      const t = now + 0.3 + i * 0.22;
      const c = ctx.createBufferSource();
      c.buffer = this.noiseBuffer(0.06, 'white');
      const cf = ctx.createBiquadFilter();
      cf.type = 'highpass';
      cf.frequency.value = 3200;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.02, t);
      cg.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      c.connect(cf).connect(cg).connect(this.master);
      c.start(t);
    }
  }
}
