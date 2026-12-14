// Dub techno sounds and effects for sketch 04 (and later 05). Plain Web Audio, built on engine.js (ac, master, noise, hz, fade).
// engine.js itself is not changed: 01-03 keep their own sounds.
//
// Signal flow:  layer (drums / perc / bass / stab) -> duck (sidechain) -> mix -> limiter -> master (engine.js)
//               every sound can also send to ECHO (dub delay with filters in the loop) and REVERB; both run on,
//               so tails die out by themselves when a note is taken away.
window.DUB = (() => {
const D = {};
let ready = false;

// ---------- euclidean rhythm: k hits spread as evenly as possible over n steps, rotated by rot ----------
D.euclid = (k, n = 16, rot = 0) => Array.from({ length: n }, (_, i) => { const j = ((i - rot) % n + n) % n; return k > 0 && (j * k) % n < k; });

// ---------- set up the effects once (after audioInit) ----------
D.init = cfg => {
  if (ready || !ac) return; ready = true; D.cfg = cfg;
  const fx = cfg.fx;
  // end stage, so many notes never clip: limiter -> soft clipper (never above .95) -> output.
  // Goes straight to the speakers, past engine.js's master compressor (that one adds make-up gain and lets fast hat peaks through).
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .12;
  const clip = ac.createWaveShaper(), cn = 2048, cc = new Float32Array(cn);
  for (let i = 0; i < cn; i++) { const x = i * 2 / (cn - 1) - 1, a = Math.abs(x); cc[i] = Math.sign(x) * (a < .8 ? a : .8 + .15 * Math.tanh((a - .8) / .15)); }
  clip.curve = cc; clip.oversample = '2x';
  const outG = ac.createGain(); outG.gain.value = fx.out;
  D.mix = ac.createGain(); D.mix.gain.value = fx.mix; D.mix.connect(lim); lim.connect(clip); clip.connect(outG); outG.connect(ac.destination);
  // layers: own volume + a duck stage (the kick pushes bass and stabs down for a moment)
  D.layer = {};
  for (const [name, vol] of Object.entries(cfg.layers)) {
    const g = ac.createGain(), duck = ac.createGain(); g.gain.value = vol;
    let first = g;
    if (name === 'perc' || name === 'stab') {   // keep the low end free for kick and sub
      const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = fx.hpOthers; hp.connect(g); first = hp;
    }
    g.connect(duck); duck.connect(D.mix);
    D.layer[name] = { inp: first, duck };
  }
  // dub echo: delay -> highpass -> lowpass -> feedback, with a slow wobble on the time (tape feel)
  D.echoIn = ac.createGain();
  D.dly = ac.createDelay(4); const fb = ac.createGain(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), out = ac.createGain();
  hp.type = 'highpass'; hp.frequency.value = fx.echoHP; lp.type = 'lowpass'; lp.frequency.value = fx.echoLP;
  fb.gain.value = fx.echoFeedback; out.gain.value = fx.echoLevel;
  D.echoIn.connect(D.dly); D.dly.connect(hp); hp.connect(lp); lp.connect(fb); fb.connect(D.dly); lp.connect(out); out.connect(D.mix);
  const wob = ac.createOscillator(), wobG = ac.createGain(); wob.frequency.value = .23; wobG.gain.value = fx.echoWobble; wob.connect(wobG); wobG.connect(D.dly.delayTime); wob.start();
  // reverb: long, dark noise tail
  D.revIn = ac.createGain();
  const conv = ac.createConvolver(), len = ac.sampleRate * fx.reverbSeconds, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let s = 0; for (let i = 0; i < len; i++) { s += ((Math.random() * 2 - 1) - s) * .35; d[i] = s * (1 - i / len) ** 2.5; } }
  conv.buffer = ir; const revOut = ac.createGain(); revOut.gain.value = fx.reverbLevel;
  D.revIn.connect(conv); conv.connect(revOut); revOut.connect(D.mix);
  out.connect(D.revIn);   // the echoes wash into the reverb a little: dub
  // bitcrush: a staircase curve (fewer amplitude levels = more grit)
  D.crush = ac.createWaveShaper(); const n = 2048, c = new Float32Array(n), lv = fx.crushLevels;
  for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = Math.round(x * lv) / lv; }
  D.crush.curve = c; D.crushOut = ac.createGain(); D.crushOut.gain.value = .8; D.crush.connect(D.crushOut); D.crushOut.connect(D.layer.perc.inp);
  D.setTempo(cfg.bpm);
};
// echo time follows the tempo (default 3/16 of a bar = dotted eighth)
D.setTempo = bpm => { if (D.dly) D.dly.delayTime.setTargetAtTime(60 / bpm * 4 * D.cfg.fx.echoTime, ac.currentTime, .05); };

// ---------- helpers ----------
function sends(node, echo = 0, rev = 0) {
  if (echo) { const g = ac.createGain(); g.gain.value = echo; node.connect(g); g.connect(D.echoIn); }
  if (rev) { const g = ac.createGain(); g.gain.value = rev; node.connect(g); g.connect(D.revIn); }
}
function duck(t) {
  for (const name of ['bass', 'stab']) { const g = D.layer[name].duck.gain; g.cancelScheduledValues(t); g.setValueAtTime(D.cfg.fx.duckDepth, t); g.setTargetAtTime(1, t + .01, .09); }
}
const noiseAt = (t, dur, into) => { const s = ac.createBufferSource(); s.buffer = noise; s.connect(into); s.start(t, Math.random() * .5); s.stop(t + dur); };

// ---------- drums ----------
// p = preset from the sketch's CONFIG (per row): tone (start pitch), drop (end pitch), decay, click, ...
D.kick = (t, v, p) => {
  const o = ac.createOscillator(), sh = ac.createWaveShaper(); sh.curve = CURVE_K;
  o.frequency.setValueAtTime(p.tone, t); o.frequency.exponentialRampToValueAtTime(p.drop, t + p.sweep);
  o.connect(sh); sh.connect(fade(t, .002, p.decay, v, D.layer.drums.inp)); o.start(t); o.stop(t + p.decay + .1);
  const hpf = ac.createBiquadFilter(); hpf.type = 'highpass'; hpf.frequency.value = 2500;
  hpf.connect(fade(t, .001, .012, p.click * v, D.layer.drums.inp)); noiseAt(t, .02, hpf);
  duck(t);
};
D.rim = (t, v, p) => {   // short knock, a bit of echo: the dub rim
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = p.rim; bp.Q.value = 6;
  const g = fade(t, .001, p.rimDecay, v * .5, p.crush ? D.crush : D.layer.drums.inp);
  bp.connect(g); sends(g, p.rimEcho, .1);
  const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = p.rim * .52; o.connect(bp); o.start(t); o.stop(t + .06);
  noiseAt(t, .03, bp);
};
D.clap = (t, v, p) => {
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = p.clap; bp.Q.value = 1.3;
  const g = ac.createGain(); g.gain.setValueAtTime(0, t);
  [0, .01, .021].forEach(o => { g.gain.setValueAtTime(v * .5, t + o); g.gain.exponentialRampToValueAtTime(v * .1, t + o + .008); });
  g.gain.setValueAtTime(v * .4, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
  bp.connect(g); g.connect(D.layer.drums.inp); sends(g, .15, .45); noiseAt(t, .25, bp);
};

// ---------- percussion ----------
D.hat = (t, v, p, open) => {
  const d = open ? p.hatOpen : p.hatDecay, hpf = ac.createBiquadFilter(), bp = ac.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = p.hat; bp.Q.value = .8; hpf.type = 'highpass'; hpf.frequency.value = p.hat * .7;
  bp.connect(hpf);
  const g = fade(t, .001, d, v * .9, p.crush ? D.crush : D.layer.perc.inp); hpf.connect(g); sends(g, open ? .12 : .04, 0);
  noiseAt(t, d + .05, bp);
};
D.blip = (t, v, p, midi) => {   // FM: a sine whose pitch is wobbled by a second sine; the wobble dies fast = a "bliep"
  const f = hz(midi), car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain();
  mod.frequency.value = f * p.fmRatio; mg.gain.setValueAtTime(f * p.fmIndex, t); mg.gain.exponentialRampToValueAtTime(f * .05, t + .08);
  mod.connect(mg); mg.connect(car.frequency); car.frequency.value = f;
  const g = fade(t, .002, p.blipDecay, v * .35, p.crush ? D.crush : D.layer.perc.inp); car.connect(g); sends(g, .45, .2);
  car.start(t); mod.start(t); car.stop(t + p.blipDecay + .1); mod.stop(t + p.blipDecay + .1);
};

// ---------- bass: one voice only (mono), so bass lines never pile up ----------
let subVoice = null;
D.sub = (t, v, midi, dur, cut) => {
  if (subVoice) { subVoice.gain.cancelScheduledValues(t); subVoice.gain.setTargetAtTime(.0001, t, .012); }
  const f = hz(midi), g = ac.createGain(), lp = ac.createBiquadFilter();
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .008);
  g.gain.setValueAtTime(v, t + dur); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .09);
  g.connect(D.layer.bass.inp); subVoice = g;
  const s = ac.createOscillator(); s.frequency.value = f; s.connect(g);                                   // the pure sub
  const saw = ac.createOscillator(), sg = ac.createGain(); saw.type = 'sawtooth'; saw.frequency.value = f; sg.gain.value = .35;
  lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.setValueAtTime(cut * 1.8, t); lp.frequency.exponentialRampToValueAtTime(cut, t + .12);
  saw.connect(lp); lp.connect(sg); sg.connect(g);                                                          // the moving filter on top
  for (const o of [s, saw]) { o.start(t); o.stop(t + dur + .15); }
};
// ---------- the dub chord stab ----------
D.stab = (t, v, chord, cut, echo) => {
  const lp = ac.createBiquadFilter(), g = ac.createGain();
  lp.type = 'lowpass'; lp.Q.value = 4; lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(cut * .3, t + .25);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v * .12, t + .004);   // 8 saws together, so each one is quiet g.gain.exponentialRampToValueAtTime(.0001, t + .3);
  lp.connect(g); g.connect(D.layer.stab.inp); sends(g, echo, .35);
  for (const m of chord) for (const dt of [-7, 7]) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + .35);
  }
};
return D;
})();
