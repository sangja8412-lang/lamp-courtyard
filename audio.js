/* ------------------------------------------------------------------------- *
 *  Lamp Courtyard — a small synthesised soundscape.
 *  Nothing is downloaded: the bell, water, footsteps and evening air are all
 *  built from oscillators and filtered noise, so the page stays a single folder.
 * ------------------------------------------------------------------------- */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
    this.lastStep = 0;
    this.ready = false;
  }

  unlock() {
    if (this.ready) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.ready = true;
      this.startAmbience();
    } catch {
      this.ready = false;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.5, this.ctx.currentTime + 0.25);
    }
  }

  noiseBuffer(seconds = 2, colour = 'pink') {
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
    return buffer;
  }

  /** Evening air: a soft moving wind bed, crickets and a low warm drone. */
  startAmbience() {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    out.gain.linearRampToValueAtTime(0.24, ctx.currentTime + 4);

    // wind
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer(5, 'pink');
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.42;
    wind.connect(windFilter).connect(windGain).connect(out);
    // slow movement of the wind filter
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    lfo.start();
    wind.start();

    // a warm drone two octaves below the bells
    const drone = ctx.createGain();
    drone.gain.value = 0.028;
    drone.connect(out);
    for (const [f, det] of [[55, 0], [82.5, 3], [110, -4]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = f > 90 ? 0.5 : 1;
      o.connect(g).connect(drone);
      o.start();
    }

    // crickets — two tiny chirp trains with a slow tremolo
    const cricket = (base, period, offset) => {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = base;
      const g = ctx.createGain();
      g.gain.value = 0;
      const trem = ctx.createOscillator();
      trem.frequency.value = 22;
      const tremGain = ctx.createGain();
      tremGain.gain.value = 0.006;
      trem.connect(tremGain).connect(g.gain);
      o.connect(g).connect(out);
      o.start();
      trem.start();

      const chirp = () => {
        const t = ctx.currentTime;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.012, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0008, t + period * 0.55);
        setTimeout(chirp, (period + Math.random() * 0.7) * 1000);
      };
      setTimeout(chirp, offset * 1000);
    };
    cricket(4200, 0.9, 1.2);
    cricket(3600, 1.3, 2.4);

    this.ambient = out;
  }

  /** Temple bell: inharmonic partials that bloom then ring out for seconds. */
  bell() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;
    const bus = ctx.createGain();
    bus.gain.value = 0.9;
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

    // a second, softer strike as the clapper returns
    setTimeout(() => { if (this.ready) this.softBell(0.45); }, 620);
  }

  softBell(level = 0.35) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.value = level;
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

  /** The conch (shankha): a breath that swells into a warm horn and lets go.
   *  A temple morning and the aarti both open with it — a steady low note with
   *  the air of the shell moving through it, not a melody.
   */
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

    // the body of the note: a soft triangle, its octave and its fifth, settling
    // into pitch as the breath takes hold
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

    // the air of the shell, and the waver of a held breath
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

  /** Footfall on stone: a short, low thump with a little grit. */
  step(strength = 1) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStep < 0.18) return;
    this.lastStep = now;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.12, 'white');
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420 + Math.random() * 120;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.035 * strength, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(f).connect(g).connect(this.master);
    src.start(now);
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
    // two nearly-tuned partials per note give the slow shimmer of a struck bowl
    for (const [ratio, amp, dur, det] of [
      [1, 0.30, 9.0, 0], [1, 0.22, 9.0, 1.6], [2.72, 0.10, 6.0, 0], [5.15, 0.045, 3.4, 2],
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
    // the soft strike of the mallet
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
      const c = this.ctx.createBufferSource();
      c.buffer = this.noiseBuffer(0.06, 'white');
      const cf = this.ctx.createBiquadFilter();
      cf.type = 'highpass';
      cf.frequency.value = 3200;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.02, t);
      cg.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      c.connect(cf).connect(cg).connect(this.master);
      c.start(t);
    }
  }

  /** A small reverb impulse for the bell. */
  impulse(seconds = 3, decay = 2) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c += 1) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < len; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buffer;
  }
}
