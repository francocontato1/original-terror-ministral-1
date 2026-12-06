const FILES = {
  door_springlock: 'audio/door_cellar_springlock.ogg',
  door_clasp:      'audio/door_metal_clasp.ogg',
  door_squeak:     'audio/door_squeak.ogg',
  door_handle:     'audio/door_handle_creak.ogg',
  floor_creaks:    'audio/floor_creaks_loop.ogg',
  footstep:        'audio/footstep_gravel.mp3',
  thunder:         'audio/thunder_clap.wav',
  wind:            'audio/wind_howling.ogg',
  rain:            'audio/rain_window.ogg',
  knock:           'audio/knock_door.wav',
  baby_cry:        'audio/baby_crying.ogg',
  radio_static:    'audio/radio_static.wav',
  dull_thud:       'audio/dull_thud.ogg',
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.loops = {};
    this.ready = false;
    this.heart = { next: 0, intensity: 0 };
  }

  async init(progressCb) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    const names = Object.keys(FILES);
    let done = 0;
    await Promise.all(names.map(async (n) => {
      const res = await fetch(FILES[n]);
      const arr = await res.arrayBuffer();
      this.buffers[n] = await this.ctx.decodeAudioData(arr);
      done++;
      if (progressCb) progressCb(done / names.length);
    }));
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.ratio.value = 6;
    this.master.connect(this.comp).connect(this.ctx.destination);

    this.ambBus = this.ctx.createGain(); this.ambBus.gain.value = 1; this.ambBus.connect(this.master);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 1; this.sfxBus.connect(this.master);

    this._makeRoomTone();
    this._makeDrone();
    this.ready = true;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  _makeRoomTone() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    const g = ctx.createGain(); g.gain.value = 0.045;
    src.connect(lp).connect(g).connect(this.ambBus);
    src.start();
    this.roomToneGain = g;
  }

  _makeDrone() {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 4;
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 47;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 47.6;
    const o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 94.3;
    const g3 = ctx.createGain(); g3.gain.value = 0.25;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 3;
    lfo.connect(lfoG).connect(o2.frequency);
    o1.connect(lp); o2.connect(lp); o3.connect(g3).connect(lp);
    lp.connect(g).connect(this.ambBus);
    o1.start(); o2.start(); o3.start(); lfo.start();
    this.droneGain = g;
  }

  playBuffer(name, { loop = false, rate = 1, gain = 1, pos = null, filterFreq = 0, when = 0 } = {}) {
    if (!this.ready || !this.buffers[name]) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.buffers[name];
    src.loop = loop;
    src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain;
    let node = src;
    if (filterFreq > 0) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
      node.connect(f); node = f;
    }
    node.connect(g);
    let out = g;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 1;
      p.rolloffFactor = 1.1;
      p.maxDistance = 60;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
      else p.setPosition(pos.x, pos.y, pos.z);
      g.connect(p); out = p;
    }
    out.connect(this.sfxBus);
    const t = ctx.currentTime + when;
    src.start(t);
    return { src, gain: g, panner: out };
  }

  startAmbience() {
    this.loops.wind = this.playBuffer('wind', { loop: true, gain: 0.16 });
    this.loops.rain = this.playBuffer('rain', { loop: true, gain: 0.06, filterFreq: 4000 });
    this.loops.creaks = this.playBuffer('floor_creaks', { loop: true, gain: 0.0 });
  }

  setListener(pos, fwd, up) {
    if (!this.ready) return;
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02);
      l.positionY.setTargetAtTime(pos.y, t, 0.02);
      l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.02);
      l.forwardY.setTargetAtTime(fwd.y, t, 0.02);
      l.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
      l.upX.setTargetAtTime(up.x, t, 0.02);
      l.upY.setTargetAtTime(up.y, t, 0.02);
      l.upZ.setTargetAtTime(up.z, t, 0.02);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  moveLoop(name, pos) {
    const l = this.loops[name];
    if (!l || !l.panner || !l.panner.positionX) return;
    const t = this.ctx.currentTime;
    l.panner.positionX.setTargetAtTime(pos.x, t, 0.05);
    l.panner.positionY.setTargetAtTime(pos.y, t, 0.05);
    l.panner.positionZ.setTargetAtTime(pos.z, t, 0.05);
  }

  footstep(running, onWood) {
    if (!this.ready) return;
    const rate = (onWood ? 0.85 : 1.0) * (0.92 + Math.random() * 0.16);
    const freq = onWood ? 750 : 1250;
    const gain = (running ? 0.5 : 0.26) * (0.85 + Math.random() * 0.3);
    this.playBuffer('footstep', { rate, gain, filterFreq: freq });
    if (onWood && Math.random() < 0.22) {
      this.playBuffer('dull_thud', { rate: 0.7 + Math.random() * 0.2, gain: gain * 0.7 });
    }
  }

  heartbeat(intensity) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const thump = (t0, f, g) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 0.55, t0 + 0.14);
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0, t0);
      gg.gain.linearRampToValueAtTime(g, t0 + 0.012);
      gg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      o.connect(gg).connect(this.sfxBus);
      o.start(t0); o.stop(t0 + 0.2);
    };
    const g = 0.16 + intensity * 0.5;
    thump(t, 58, g);
    thump(t + 0.30, 46, g * 0.7);
  }

  whisper() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const dur = 1.6 + Math.random() * 1.4;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 1400 + Math.random() * 900; bp.Q.value = 2.2;
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass';
    bp2.frequency.value = 2600 + Math.random() * 800; bp2.Q.value = 4;
    const g = ctx.createGain(); g.gain.value = 0;
    const base = 0.05 + Math.random() * 0.05;
    const flut = 5 + Math.random() * 6;
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(0, t0);
    for (let t = 0; t < dur; t += 1 / flut) {
      g.gain.linearRampToValueAtTime(base * (0.3 + Math.random()), t0 + t);
    }
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    src.connect(bp).connect(bp2).connect(g).connect(pan).connect(this.sfxBus);
    src.start(t0);
  }

  growl(pos) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const dur = 1.8;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const t0 = ctx.currentTime;
    o.frequency.setValueAtTime(42 + Math.random() * 18, t0);
    o.frequency.linearRampToValueAtTime(30 + Math.random() * 10, t0 + dur);
    const ws = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1;
      curve[i] = Math.tanh(x * 3.5);
    }
    ws.curve = curve;
    const am = ctx.createOscillator(); am.frequency.value = 7 + Math.random() * 5;
    const amG = ctx.createGain(); amG.gain.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.8, t0 + 0.25);
    g.gain.setValueAtTime(0.8, t0 + dur - 0.4);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    const amOut = ctx.createGain(); amOut.gain.value = 0.5;
    am.connect(amG).connect(amOut.gain);
    o.connect(ws).connect(amOut).connect(g);
    let out = g;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF'; p.rolloffFactor = 1.1;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
      else p.setPosition(pos.x, pos.y, pos.z);
      g.connect(p); out = p;
    }
    out.connect(this.sfxBus);
    o.start(t0); o.stop(t0 + dur);
    am.start(t0); am.stop(t0 + dur);
  }

  staticBurst(gain = 0.4) {
    this.playBuffer('radio_static', { gain, rate: 1 });
  }

  thunder(distance) {
    const g = Math.max(0.12, 0.9 - distance * 0.12);
    this.playBuffer('thunder', { gain: g, rate: 0.9 + Math.random() * 0.2 });
  }

  babyCry(pos) {
    this.playBuffer('baby_cry', { gain: 0.5, rate: 0.82, pos });
  }

  knock(pos) {
    this.playBuffer('knock', { gain: 0.7, rate: 0.9, pos });
  }

  setFear(fear) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.droneGain.gain.setTargetAtTime(0.05 + fear * 0.16, t, 0.5);
    this.roomToneGain.gain.setTargetAtTime(0.045 + fear * 0.05, t, 0.5);
  }

  killAllLoops() {
    for (const k of Object.keys(this.loops)) {
      try { this.loops[k].src.stop(); } catch (e) {}
      delete this.loops[k];
    }
  }
}
