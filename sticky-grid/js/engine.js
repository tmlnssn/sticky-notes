// ---------- shared sound engine (V0.2 sounds) + effect buses + gamepad helper ----------
let ac = null, master, dly, dlyFb, noise, CURVE_K, REV;
const hz = m => 440 * 2 ** ((m - 69) / 12);
function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return false; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = .6; master.connect(comp);
  dly = ac.createDelay(2); dlyFb = ac.createGain(); dlyFb.gain.value = .42; dly.connect(dlyFb); dlyFb.connect(dly); dly.connect(master);
  const conv = ac.createConvolver(), ir = ac.createBuffer(2, ac.sampleRate * 1.6, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
  conv.buffer = ir; REV = ac.createGain(); REV.gain.value = .2; REV.connect(conv); conv.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const n = 1024; CURVE_K = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; CURVE_K[i] = Math.tanh(2.5 * x) / Math.tanh(2.5); }
  return true;
}
// a bus: input -> duck (sidechain) -> lowpass -> master, plus an echo send from after the filter
function makeBus() {
  const inp = ac.createGain(), duck = ac.createGain(), lp = ac.createBiquadFilter(), send = ac.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 1; send.gain.value = 0;
  inp.connect(duck); duck.connect(lp); lp.connect(master); lp.connect(send); send.connect(dly);
  return { inp, duck, lp, send };
}
function fade(t, a, d, p, out) { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(out); return g; }
function hold(t, d, p, out) { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p, t + .005); g.gain.exponentialRampToValueAtTime(p * .6, t + d); g.gain.exponentialRampToValueAtTime(.0001, t + d + .07); g.connect(out); return g; }
function noiseSrc(t, dur, into) { const s = ac.createBufferSource(); s.buffer = noise; s.connect(into); s.start(t); s.stop(t + dur); }
function pump(bus, t) { if (!bus) return; bus.duck.gain.cancelScheduledValues(t); bus.duck.gain.setValueAtTime(.3, t); bus.duck.gain.setTargetAtTime(1, t + .02, .07); }
// b = 0 (dark/dull) .. 1 (bright/punchy) for drums; m = midi note (may be fractional) for bass/synth; len = length multiplier
const SND = {
  kick(t, v, b, out, len = 1, duckBus) {
    const o = ac.createOscillator(), sh = ac.createWaveShaper(); sh.curve = CURVE_K;
    o.frequency.setValueAtTime(110 + b * 130, t); o.frequency.exponentialRampToValueAtTime(42 + b * 8, t + .09 - b * .04);
    o.connect(sh); sh.connect(fade(t, .002, (.5 - b * .28) * len, v, out.inp)); o.start(t); o.stop(t + .6 * len + .05);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500 + b * 3000;
    hp.connect(fade(t, .001, .015, (.08 + b * .25) * v, out.inp)); noiseSrc(t, .03, hp); pump(duckBus, t);
  },
  clap(t, v, b, out, len = 1) {
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + b * 1900; bp.Q.value = 1.1;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t);
    [0, .011, .022].forEach(o => { g.gain.setValueAtTime(v * .9, t + o); g.gain.exponentialRampToValueAtTime(v * .15, t + o + .009); });
    g.gain.setValueAtTime(v * .7, t + .031); g.gain.exponentialRampToValueAtTime(.0001, t + (.15 + (1 - b) * .15) * len);
    bp.connect(g); g.connect(out.inp); g.connect(REV); noiseSrc(t, .35 * len + .05, bp);
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 170 + b * 70;
    o.connect(fade(t, .003, .07, (.45 * (1 - b) + .05) * v, out.inp)); o.start(t); o.stop(t + .12);
  },
  hat(t, v, b, out, len = 1) {
    const d = Math.min(.6, (.035 + b * .14) * len), bp = ac.createBiquadFilter(), hp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 9000 + b * 2000; hp.type = 'highpass'; hp.frequency.value = 5500 + b * 3500;
    bp.connect(hp); hp.connect(fade(t, .001, d, .35 * v, out.inp));
    for (const f of [205.3, 304.4, 369.6, 522.7, 540, 800]) { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(bp); o.start(t); o.stop(t + d + .05); }
  },
  bass(t, v, m, out, len = 1) {
    const f = hz(m), d = .22 * len, lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(Math.min(4000, f * 10), t); lp.frequency.exponentialRampToValueAtTime(f * 3, t + .16);
    lp.connect(hold(t, d, .3 * v, out.inp));
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + d + .1);
    const s = ac.createOscillator(); s.frequency.value = f; s.connect(hold(t, d, .3 * v, out.inp)); s.start(t); s.stop(t + d + .1);
  },
  synth(t, v, m, out, len = 1) {
    const f = hz(m), d = .24 * len, lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(Math.min(8000, f * 6), t); lp.frequency.exponentialRampToValueAtTime(Math.min(5000, f * 2.5), t + d);
    const g = hold(t, d, .11 * v, out.inp); lp.connect(g); g.connect(REV);
    const tri = ac.createOscillator(); tri.type = 'triangle'; tri.frequency.value = f; tri.connect(lp); tri.start(t); tri.stop(t + d + .1);
    for (const [dt, pan] of [[-8, -.4], [8, .4]]) {
      const o = ac.createOscillator(), a = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; a.gain.value = .35; o.connect(a);
      if (p) { p.pan.value = pan; a.connect(p); p.connect(lp); } else a.connect(lp);
      o.start(t); o.stop(t + d + .1);
    }
  },
  heart(t, lvl) {
    [[0, 1], [.17, .65]].forEach(([o, k]) => { const os = ac.createOscillator(); os.frequency.setValueAtTime(75, t + o); os.frequency.exponentialRampToValueAtTime(40, t + o + .15); os.connect(fade(t + o, .004, .28, lvl * k, master)); os.start(t + o); os.stop(t + o + .35); });
  }
};
// gamepads: returns one entry per connected controller, sticks with a dead zone, and button edges
const PAD_DZ = .15, padPrev = {};
function readPads() {
  const out = [], list = navigator.getGamepads ? [...navigator.getGamepads()] : [];
  for (const gp of list) {
    if (!gp || !gp.connected) continue;
    const dz = v => Math.abs(v) < PAD_DZ ? 0 : (v - Math.sign(v) * PAD_DZ) / (1 - PAD_DZ);
    const prev = padPrev[gp.index] || [], now = gp.buttons.map(b => !!b.pressed);
    out.push({ index: gp.index, lx: dz(gp.axes[0] || 0), ly: dz(gp.axes[1] || 0), rx: dz(gp.axes[2] || 0), ry: dz(gp.axes[3] || 0), down: i => now[i] && !prev[i], held: i => !!now[i] });
    padPrev[gp.index] = now;
  }
  return out;
}
