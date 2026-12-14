// 04 Musical Building Blocks: every sticky note starts a whole pattern, in a dub techno / live-coding style.
// 4 x 4 grid. Colour = layer, column = how busy (euclidean rhythms, left few hits, right many), row = character.
//   roze  = drums:      kick four-on-the-floor + euclidean rims, clap from column 3. Row = kick/rim sound (bottom deep, top punchy + crush).
//   geel  = percussion: hi-hats with swing, FM blips, bitcrush ticks. Row = bottom soft and closed ... top bright, open, crushed.
//   blauw = sub bass + dub chord stab on the same root. Row = root (bottom C, Es, F, top G). More blue notes = a chord progression.
// A note gives a short preview when it is recognised; its full pattern starts on the first beat of the next bar.
// Sounds and effects: js/dub.js. Everything you may want to tune is in CONFIG below.
(() => {
const V = CYD.vision;

// ======================= CONFIG: tune here =======================
const CONFIG = {
  bpm: 120,
  swing: .14,            // odd 16ths come this much (of a 16th) late. 0 = straight
  drop: .1,              // chance that a hat, blip or rim is left out (never the kick, never beat 1)
  barsPerChord: 2,       // with more blue notes: bars per chord before the next one
  // rows from BOTTOM to TOP (index 0 = bottom row)
  scale: [0, 2, 3, 5, 7, 8, 10],                 // C minor (natural), for the blips
  roots: [0, 3, 5, 7],                           // blue rows: C, Es, F, G
  chords: [                                      // the stab chord per blue row (midi notes), all diatonic in C minor
    [51, 55, 58, 62],                            // Cm9   (Es G Bes D)
    [51, 55, 58, 65],                            // Es add9 (Es G Bes F)
    [56, 60, 63, 67],                            // Fm9   (As C Es G)
    [53, 55, 58, 62],                            // Gm7   (F G Bes D)
  ],
  subBase: 36,           // C2: midi of the lowest bass note
  // patterns per column (left to right). [hits, rotation] = euclidean rhythm on 16 steps
  drums: [
    { rim: [2, 3] },
    { rim: [3, 2] },
    { rim: [5, 1], clap: true },
    { rim: [7, 1], clap: true, ghost: [3, 7] },
  ],
  perc: [
    { hat: [4, 2] },                             // the classic offbeat hat
    { hat: [7, 1] },
    { hat: [9, 0], blip: [3, 3] },
    { hat: [11, 0], blip: [5, 2], crush: [3, 5] },
  ],
  blue: [
    { bass: 'long', stab: [2] },                 // one long sub per bar, one stab
    { bass: [3, 0], stab: [2, 10] },
    { bass: [5, 0], stab: [2, 7, 10] },
    { bass: [7, 0], stab: [2, 6, 10] },
  ],
  // sound per row (bottom -> top)
  drumRows: [
    { tone: 120, drop: 42, sweep: .12, decay: .55, click: .05, rim: 900, rimDecay: .05, rimEcho: .4, clap: 1000 },
    { tone: 150, drop: 46, sweep: .09, decay: .42, click: .12, rim: 1300, rimDecay: .04, rimEcho: .3, clap: 1300 },
    { tone: 190, drop: 50, sweep: .06, decay: .32, click: .25, rim: 1800, rimDecay: .03, rimEcho: .25, clap: 1700 },
    { tone: 240, drop: 54, sweep: .045, decay: .24, click: .4, rim: 2600, rimDecay: .025, rimEcho: .2, clap: 2200, crush: true },
  ],
  percRows: [
    { hat: 6500, hatDecay: .03, hatOpen: .12, blipOct: 72, fmRatio: 1.5, fmIndex: 1, blipDecay: .12 },
    { hat: 8000, hatDecay: .04, hatOpen: .18, blipOct: 72, fmRatio: 2.01, fmIndex: 2, blipDecay: .1 },
    { hat: 9500, hatDecay: .05, hatOpen: .26, blipOct: 84, fmRatio: 3.5, fmIndex: 3, blipDecay: .08 },
    { hat: 11000, hatDecay: .06, hatOpen: .34, blipOct: 84, fmRatio: 7.13, fmIndex: 5, blipDecay: .06, crush: true },
  ],
  // slowly moving filters (in bars per full cycle)
  subCut: [140, 520], subCycle: 8,
  stabCut: [700, 3200], stabCycle: 4,
  stabEcho: .65,
  fx: {
    mix: .85, out: .85, hpOthers: 170,
    echoTime: 3 / 16, echoFeedback: .55, echoLevel: .55, echoHP: 350, echoLP: 2600, echoWobble: .0015,
    reverbSeconds: 4, reverbLevel: .35, crushLevels: 6, duckDepth: .35,
  },
  layers: { drums: 1, perc: 1.3, bass: .45, stab: .55 },   // volume per colour: more notes of one colour never make it louder
};
// ==================================================================

const STEPS = 16, TPS = CYD.TICKS / STEPS;          // 3 ticks per 16th
const E = DUB.euclid, ROWS = 4;
const rowUp = r => ROWS - 1 - r;                     // 0 = bottom row
const bpm = () => CYD.bpm ? CYD.bpm() : CONFIG.bpm;
const stepDur = () => 60 / bpm() / 4;

// notes in the order they were placed: key "c,r" -> { c, r, color, since, startBar }
const placed = new Map();
let bar = -1, lastBpm = 0;
const stepTimes = [];                               // for drawing: when each 16th sounds

// ---------- which steps a note plays ----------
function drumSteps(n, rot) {
  const p = CONFIG.drums[n.c];
  return { rim: E(p.rim[0], STEPS, p.rim[1] + rot), ghost: p.ghost ? E(p.ghost[0], STEPS, p.ghost[1] + rot) : null, clap: !!p.clap };
}
function percSteps(n, rot) {
  const p = CONFIG.perc[n.c];
  return { hat: E(p.hat[0], STEPS, p.hat[1] + rot), blip: p.blip ? E(p.blip[0], STEPS, p.blip[1] + rot) : null, crush: p.crush ? E(p.crush[0], STEPS, p.crush[1] + rot) : null };
}
function bassSteps(n) {
  const p = CONFIG.blue[n.c];
  return p.bass === 'long' ? Array.from({ length: STEPS }, (_, i) => i === 0) : E(p.bass[0], STEPS, p.bass[1]);
}
// a second (third ...) note of the same colour is rotated so its hits fall in the gaps of the ones before (interlocking)
function bestRotation(make, used) {
  let best = 0, bestOver = 99;
  for (let rot = 0; rot < STEPS; rot++) {
    const s = make(rot), main = s.rim || s.hat;
    const over = main.reduce((a, on, i) => a + (on && used[i] ? 1 : 0), 0);
    if (over < bestOver) { bestOver = over; best = rot; }
  }
  return best;
}
// for every note: the steps it plays this bar (worked out once per bar)
let plan = [];
function makePlan() {
  const order = [...placed.values()].filter(n => n.startBar <= bar && n.color).sort((a, b) => a.since - b.since);
  plan = [];
  const usedD = Array(STEPS).fill(false), usedP = Array(STEPS).fill(false);
  for (const n of order) {
    if (n.color === 'roze') { const rot = plan.some(p => p.n.color === 'roze') ? bestRotation(r => drumSteps(n, r), usedD) : 0; const s = drumSteps(n, rot); s.rim.forEach((on, i) => on && (usedD[i] = true)); plan.push({ n, s }); }
    if (n.color === 'geel') { const rot = plan.some(p => p.n.color === 'geel') ? bestRotation(r => percSteps(n, r), usedP) : 0; const s = percSteps(n, rot); s.hat.forEach((on, i) => on && (usedP[i] = true)); plan.push({ n, s }); }
  }
  // blue: one at a time, in placement order, each for barsPerChord bars -> a progression
  const blues = order.filter(n => n.color === 'blauw');
  if (blues.length) { const n = blues[Math.floor(bar / CONFIG.barsPerChord) % blues.length]; plan.push({ n, s: { bass: bassSteps(n) } }); }
}

// ---------- the moving filters ----------
const lfo = (range, cycle, t) => { const ph = (bar + t / (stepDur() * STEPS)) / cycle; return range[0] + (range[1] - range[0]) * (.5 - .5 * Math.cos(ph * 2 * Math.PI)); };

// ---------- play one 16th step ----------
const lucky = () => Math.random() >= CONFIG.drop;
function playStep(step, t) {
  const swingT = t + (step % 2 ? CONFIG.swing * stepDur() : 0);
  const hit = { kick: null, rim: null, ghost: null, clap: null, hat: null, blip: null, crush: null };   // each sound at most once per step
  for (const { n, s } of plan) {
    if (n.color === 'roze') {
      if (step % 4 === 0 && !hit.kick) hit.kick = n;
      if (s.rim[step] && !hit.rim) hit.rim = n;
      if (s.ghost && s.ghost[step] && step % 4 && !hit.ghost) hit.ghost = n;
      if (s.clap && (step === 4 || step === 12) && !hit.clap) hit.clap = n;
    } else if (n.color === 'geel') {
      if (s.hat[step] && !hit.hat) hit.hat = n;
      if (s.blip && s.blip[step] && !hit.blip) hit.blip = n;
      if (s.crush && s.crush[step] && !hit.crush) hit.crush = n;
    } else if (n.color === 'blauw') playBlue(n, s, step, t);
  }
  const dr = n => CONFIG.drumRows[rowUp(n.r)], pr = n => CONFIG.percRows[rowUp(n.r)];
  if (hit.kick) { DUB.kick(t, .95, dr(hit.kick)); CYD.pulse(hit.kick.c, hit.kick.r, t); }
  if (hit.ghost && lucky()) DUB.kick(swingT, .3, dr(hit.ghost));
  if (hit.rim && (step === 0 || lucky())) { DUB.rim(swingT, .8, dr(hit.rim)); CYD.pulse(hit.rim.c, hit.rim.r, swingT); }
  if (hit.clap) DUB.clap(t, .7, dr(hit.clap));
  if (hit.hat && (step === 0 || lucky())) { DUB.hat(swingT, .8, pr(hit.hat), step % 4 === 2 && rowUp(hit.hat.r) >= 2); CYD.pulse(hit.hat.c, hit.hat.r, swingT); }
  if (hit.blip && lucky()) { const p = pr(hit.blip), sc = CONFIG.scale; DUB.blip(swingT, .8, p, p.blipOct + sc[(step * 3 + hit.blip.c) % sc.length]); }
  if (hit.crush && lucky()) DUB.rim(swingT, .5, { ...CONFIG.drumRows[3], rim: 3500 });
}
function playBlue(n, s, step, t) {
  const row = rowUp(n.r), p = CONFIG.blue[n.c], root = CONFIG.roots[row];
  if (s.bass[step]) {
    let len = 14;                                   // 'long': most of the bar
    if (p.bass !== 'long') { len = 1; while (len < 4 && !s.bass[(step + len) % STEPS]) len++; len -= .3; }
    DUB.sub(t, .9, CONFIG.subBase + root, len * stepDur(), lfo(CONFIG.subCut, CONFIG.subCycle, 0));
    CYD.pulse(n.c, n.r, t);
  }
  if (p.stab.includes(step)) DUB.stab(t, .9, CONFIG.chords[row], lfo(CONFIG.stabCut, CONFIG.stabCycle, step * stepDur()), CONFIG.stabEcho);
}

// ---------- short preview the moment a note is recognised ----------
function preview(color, c, r, t) {
  const row = rowUp(r);
  if (color === 'roze') DUB.kick(t, .6, CONFIG.drumRows[row]);
  else if (color === 'geel') { DUB.hat(t, .6, CONFIG.percRows[row], true); DUB.blip(t + .06, .6, CONFIG.percRows[row], CONFIG.percRows[row].blipOct); }
  else if (color === 'blauw') DUB.stab(t, .6, CONFIG.chords[row], 1600, CONFIG.stabEcho);
  else return;
  CYD.pulse(c, r, t);
}

CYD.registerSketch({
  id: '04-building-blocks',
  name: '04 Musical Building Blocks',
  about: 'Dub techno in blokken. Roze = drums, geel = percussie, blauw = bas + akkoord. Kolom = drukte (links rustig, rechts vol), rij = karakter (bij blauw de grondtoon). Een note start op de volgende maat.',
  grid: { cols: 4, rows: 4 },
  detect: 'aandeel',
  bpm: CONFIG.bpm,
  heart: 'leeg',
  colLabels: ['rustig', '', '', 'vol'],

  init() { placed.clear(); bar = -1; },
  noteOn(c, r, t) {
    if (!DUB.mix) DUB.init(CONFIG);
    const color = V.color[r][c];
    placed.set(c + ',' + r, { c, r, color, since: performance.now(), startBar: bar + 1 });
    preview(color, c, r, t);
  },
  noteOff(c, r) { placed.delete(c + ',' + r); },   // stops at once; echo and reverb die out by themselves

  tick(tick, t, notes) {
    if (!DUB.mix) DUB.init(CONFIG);
    if (tick === 0) {
      bar++;
      if (bpm() !== lastBpm) { lastBpm = bpm(); DUB.setTempo(lastBpm); }
      // keep colours up to date (the camera can refine a colour after the note appeared), and pick up notes we missed
      for (const { c, r, color } of notes) {
        const k = c + ',' + r, n = placed.get(k);
        if (n) n.color = color; else placed.set(k, { c, r, color, since: performance.now(), startBar: bar });
      }
      for (const k of [...placed.keys()]) if (!notes.some(n => n.c + ',' + n.r === k)) placed.delete(k);
      makePlan();
    } else if (tick % TPS === 0) {
      // notes that were removed mid-bar stop now
      plan = plan.filter(p => placed.has(p.n.c + ',' + p.n.r));
    }
    if (tick % TPS === 0) { const step = tick / TPS; stepTimes.push({ t, step }); if (stepTimes.length > 40) stepTimes.shift(); playStep(step, t); }
  },

  // a ring in the layer colour; 16 dots around it show the pattern and the running step.
  // A note that waits for the next bar gets a dashed ring.
  draw(ctx, t, lw) {
    let step = -1; for (const s of stepTimes) if (s.t <= t) step = s.step;
    for (const n of placed.values()) {
      if (!n.color || !V.COLORS[n.color] || n.color === 'groen') continue;
      const [x, y] = CYD.cellCenter(n.c, n.r), R = 34 * lw, col = V.COLORS[n.color];
      const waiting = n.startBar > bar;
      ctx.strokeStyle = col; ctx.lineWidth = 4 * lw; ctx.setLineDash(waiting ? [6 * lw, 6 * lw] : []);
      ctx.beginPath(); ctx.arc(x, y, R * .7, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      const p = plan.find(q => q.n === n), pat = p ? (p.s.rim || p.s.hat || p.s.bass) : null;
      for (let i = 0; i < STEPS; i++) {
        const a = -Math.PI / 2 + i / STEPS * 2 * Math.PI, on = pat && pat[i], now = i === step && !waiting && p;
        ctx.fillStyle = now ? '#fff' : on ? col : 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * R, y + Math.sin(a) * R, (now ? 5 : on ? 4 : 2) * lw, 0, 7); ctx.fill();
      }
    }
  }
});
})();
