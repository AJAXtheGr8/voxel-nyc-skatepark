/**
 * Procedural WebAudio: rolling rumble, grind sparks, ollie pop, landing thud, bail
 * scrape, car dent clang, and a low city-hum ambience. No audio files — everything is
 * synthesized. The context is created lazily on the first user gesture.
 * @exports createAudio() — () => AudioSystem
 * AudioSystem = { init(), update(dt, state), ollie(), land(impact), bail(), dent(), crash(), setMuted(bool), muted }
 */

function noiseBuffer(ctx) {
  const len = ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02; // brown-ish
    data[i] = last * 3.5;
  }
  return buf;
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let rollGain = null;
  let rollFilter = null;
  let grindGain = null;
  let ambGain = null;
  const api = {
    muted: false,
    init() {
      if (ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      noise = noiseBuffer(ctx);

      // rolling rumble: brown noise -> bandpass -> gain (speed-driven)
      const rollSrc = ctx.createBufferSource();
      rollSrc.buffer = noise;
      rollSrc.loop = true;
      rollFilter = ctx.createBiquadFilter();
      rollFilter.type = 'bandpass';
      rollFilter.frequency.value = 300;
      rollFilter.Q.value = 0.8;
      rollGain = ctx.createGain();
      rollGain.gain.value = 0;
      rollSrc.connect(rollFilter).connect(rollGain).connect(master);
      rollSrc.start();

      // grind: bright noise -> highpass -> gain (engaged while grinding)
      const grindSrc = ctx.createBufferSource();
      grindSrc.buffer = noise;
      grindSrc.loop = true;
      const grindFilter = ctx.createBiquadFilter();
      grindFilter.type = 'highpass';
      grindFilter.frequency.value = 2400;
      grindGain = ctx.createGain();
      grindGain.gain.value = 0;
      grindSrc.connect(grindFilter).connect(grindGain).connect(master);
      grindSrc.start();

      // city hum ambience
      const ambSrc = ctx.createBufferSource();
      ambSrc.buffer = noise;
      ambSrc.loop = true;
      const ambFilter = ctx.createBiquadFilter();
      ambFilter.type = 'lowpass';
      ambFilter.frequency.value = 220;
      ambGain = ctx.createGain();
      ambGain.gain.value = 0.05;
      ambSrc.connect(ambFilter).connect(ambGain).connect(master);
      ambSrc.start();
    },

    update(dt, state) {
      if (!ctx) return;
      const speed = state.speed;
      const target = state.grounded && !state.grinding ? Math.min(0.22, speed * 0.028) : 0;
      rollGain.gain.setTargetAtTime(api.muted ? 0 : target, ctx.currentTime, 0.08);
      rollFilter.frequency.setTargetAtTime(220 + speed * 70, ctx.currentTime, 0.1);
      grindGain.gain.setTargetAtTime(api.muted ? 0 : state.grinding ? 0.16 : 0, ctx.currentTime, 0.05);
    },

    blip(freqA, freqB, dur, type, vol) {
      if (!ctx || api.muted) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqA, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },

    burst(dur, vol, filterFreq, type = 'highpass') {
      if (!ctx || api.muted) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = filterFreq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f).connect(g).connect(master);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
    },

    ollie() {
      this.blip(190, 95, 0.09, 'square', 0.25);
      this.burst(0.05, 0.18, 1800);
    },
    land(impact) {
      const v = Math.min(0.5, 0.12 + impact * 0.04);
      this.blip(75, 40, 0.16, 'sine', v);
      this.burst(0.08, v * 0.5, 900, 'lowpass');
    },
    bail() {
      this.blip(320, 55, 0.45, 'sawtooth', 0.22);
      this.burst(0.35, 0.2, 1200);
    },
    dent() {
      this.blip(420, 380, 0.12, 'square', 0.16);
      this.blip(560, 505, 0.1, 'square', 0.1);
      this.burst(0.06, 0.12, 3000);
    },
    crash() {
      this.blip(140, 45, 0.3, 'sawtooth', 0.3);
      this.burst(0.25, 0.28, 700, 'lowpass');
    },
    setMuted(m) {
      api.muted = m;
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.5, ctx?.currentTime ?? 0, 0.05);
    },
  };
  return api;
}