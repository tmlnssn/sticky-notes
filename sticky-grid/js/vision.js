// Sticky grid: camera, corners, empty board and reading the cells.
// Everything lives on window.CYD so the app and the sketches can reach it.
window.CYD = window.CYD || {};
(() => {
const V = CYD.vision = {};
V.COLS = 8; V.ROWS = 12;
V.PW = 320; V.PH = 180;                 // detection runs on a small copy of the camera image
V.STABLE = 30;                          // frames a cell must stay changed before it counts (about one second)
V.MAXBLOB = 3;                          // a change touching more than 3 connected cells is a hand or a person, not a note
V.BUSY = .15;                           // more than 15% of all cells changed at once: someone is in front of the board
V.SETTLE = 800;                         // after that, wait this many ms before counting again
V.video = document.createElement('video'); V.video.muted = true; V.video.playsInline = true;
const pc = document.createElement('canvas'), px = pc.getContext('2d', { willReadFrequently: true });
// Detection mode, chosen per sketch via V.configure (01-03 keep the defaults):
//   'gemiddeld' = average colour difference of 5 x 5 points per cell (the original, for small cells)
//   'aandeel'   = share of the sample points that changed; more points per cell, so a small note in a big cell still counts
V.MODE = 'gemiddeld';
V.MINFRAC = .08;                        // 'aandeel': at least 8% of a cell's points changed = something is there
V.BUSYFRAC = .25;                       // 'aandeel': more than 25% of all points on the board changed = someone in front of it
let SAMP = 5, MARGIN = .2;              // points per side, and the edge of each cell that is skipped
const grid = v => Array.from({ length: V.ROWS }, () => Array(V.COLS).fill(v));
let above, below, mix;
function alloc() {
  V.occ = grid(false); V.diff = grid(0); above = grid(0); below = grid(0);
  V.color = grid(null); V.hue = grid(-1);
  mix = Array.from({ length: V.ROWS }, () => Array.from({ length: V.COLS }, () => [1, 1, 1]));
}
alloc();
// called once at start-up with the active sketch's settings, before the camera runs. Without options: 8 x 12, 'gemiddeld'.
V.configure = (o = {}) => {
  V.COLS = (o.grid && o.grid.cols) || 8; V.ROWS = (o.grid && o.grid.rows) || 12;
  V.MODE = o.detect === 'aandeel' ? 'aandeel' : 'gemiddeld';
  if (o.minFrac) V.MINFRAC = o.minFrac;
  if (o.maxBlob) V.MAXBLOB = o.maxBlob;
  // bigger cells get more points: 5 x 5 at 8 x 12, 12 x 12 at 4 x 4 (max 14 x 14)
  SAMP = V.MODE === 'aandeel' ? Math.max(5, Math.min(14, Math.round(5 * Math.sqrt(96 / (V.COLS * V.ROWS))))) : 5;
  MARGIN = V.MODE === 'aandeel' ? .1 : .2;
  alloc();
};
// the value in V.diff above which a cell counts as changed
V.limit = thr => V.MODE === 'aandeel' ? V.MINFRAC * 100 : thr;
V.stream = null; V.corners = null; V.H = null; V.bg = null; V.bgSum = null; V.busy = false; V.clicking = null;
V.onNoteOn = () => {}; V.onNoteOff = () => {};

// ---------- camera ----------
V.startCam = async id => {
  if (V.stream) V.stream.getTracks().forEach(t => t.stop());
  V.stream = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id }, width: 1280, height: 720 } : { width: 1280, height: 720 }, audio: false });
  V.video.srcObject = V.stream; await V.video.play();
  V.PH = Math.round(V.PW * V.video.videoHeight / V.video.videoWidth); pc.width = V.PW; pc.height = V.PH;
  if (V.corners) V.setCorners(V.corners);
};
V.cameras = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');

// ---------- corners + perspective ----------
// maps (u,v) in the unit square onto the quad TL, TR, BR, BL (projective mapping)
function homography(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g = 0, h = 0;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x3 - x0; c = x0; d = y1 - y0; e = y3 - y0; f = y0; }
  else {
    const det = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / det; h = (dx1 * dy3 - dx3 * dy1) / det;
    a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0; d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
  }
  return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + c) / w, (d * u + e * v + f) / w]; };
}
function order(pts) {   // -> TL, TR, BR, BL
  const s = p => p[0] + p[1], df = p => p[0] - p[1];
  return [pts.reduce((m, p) => s(p) < s(m) ? p : m), pts.reduce((m, p) => df(p) > df(m) ? p : m),
          pts.reduce((m, p) => s(p) > s(m) ? p : m), pts.reduce((m, p) => df(p) < df(m) ? p : m)];
}
V.setCorners = q => {
  V.corners = q; V.H = homography(q); V.bg = null;
  try { localStorage.setItem('sticky-corners', JSON.stringify(q)); } catch (e) {}
};
try { const s = JSON.parse(localStorage.getItem('sticky-corners')); if (Array.isArray(s) && s.length === 4) V.corners = s; } catch (e) {}

// finds the four greenest blobs. Tries a strict green first, then looser ones, so pale or dim dots still work.
V.findGreen = () => {
  px.drawImage(V.video, 0, 0, V.PW, V.PH);
  const im = px.getImageData(0, 0, V.PW, V.PH).data;
  let best = [];
  for (const lead of [35, 25, 17, 11]) {
    const B = 4, bw = Math.ceil(V.PW / B), bh = Math.ceil(V.PH / B), cnt = new Uint16Array(bw * bh);
    for (let y = 0; y < V.PH; y++) for (let x = 0; x < V.PW; x++) {
      const i = (y * V.PW + x) * 4, r = im[i], g = im[i + 1], b = im[i + 2];
      if (g > 60 && g - Math.max(r, b) > lead) cnt[(y / B | 0) * bw + (x / B | 0)]++;
    }
    const seen = new Uint8Array(bw * bh), blobs = [];
    for (let k = 0; k < cnt.length; k++) {
      if (cnt[k] < 3 || seen[k]) continue;
      let n = 0, sx = 0, sy = 0; const st = [k]; seen[k] = 1;
      while (st.length) {
        const j = st.pop(), x = j % bw, y = j / bw | 0; n += cnt[j]; sx += (x + .5) * B * cnt[j]; sy += (y + .5) * B * cnt[j];
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ox, ny = y + oy, nj = ny * bw + nx; if (nx >= 0 && ny >= 0 && nx < bw && ny < bh && !seen[nj] && cnt[nj] >= 3) { seen[nj] = 1; st.push(nj); } }
      }
      blobs.push({ n, x: sx / n, y: sy / n });
    }
    blobs.sort((a, b) => b.n - a.n);
    const four = blobs.slice(0, 4).filter(b => b.n > 10);
    if (four.length > best.length) best = four;
    if (four.length === 4) { V.setCorners(order(four.map(b => [b.x, b.y]))); return { found: 4 }; }
  }
  return { found: best.length };
};
V.beginClick = () => { V.clicking = []; };
V.addClick = (fx, fy) => {   // fx, fy: 0..1 of the camera image
  if (!V.clicking) return -1;
  V.clicking.push([fx * V.PW, fy * V.PH]);
  if (V.clicking.length === 4) { V.setCorners(order(V.clicking)); V.clicking = null; return 4; }
  return V.clicking.length;
};

// ---------- empty board ----------
let bgFrames = 0;
V.captureBg = () => { V.bgSum = new Float32Array(V.PW * V.PH * 4); bgFrames = 0; };

// ---------- colour of a note ----------
// The colour is measured relative to the empty board (current / empty, per channel). That cancels the camera's
// white balance and most shadow, so a pink note stays pink in dim light. Result per cell in V.color[r][c]:
// 'roze', 'geel', 'blauw', 'groen' or null (no clear colour). V.hue[r][c] holds the measured hue (0-360) for the debug view.
V.MINSAT = .12;                         // below this saturation the cell has no clear colour
V.COLORS = { roze: '#ff5fa2', geel: '#ffd23d', blauw: '#5ec8ff', groen: '#38e07b' };   // display colours
function classify([R, G, B]) {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  if (mx <= 0 || d / mx < V.MINSAT) return [null, -1];
  let h = mx === R ? 60 * (((G - B) / d) % 6) : mx === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4);
  if (h < 0) h += 360;
  // hue borders: yellow 25-75, green 75-160, (light) blue 160-260, everything else (magenta, red, pink) = pink
  return [h >= 25 && h < 75 ? 'geel' : h >= 75 && h < 160 ? 'groen' : h >= 160 && h < 260 ? 'blauw' : 'roze', Math.round(h)];
}

// ---------- reading the cells ----------
// SAMP x SAMP points in the middle of each cell (60% in 'gemiddeld', 80% in 'aandeel'), so grid lines and edges don't count
const PT = 18;    // a sample point only counts towards the colour if it really changed (so a half-covered cell still reads right)
let boardHit = 0, boardN = 0;   // changed points on the whole board this frame ('aandeel')
function sampleCell(c, r, cur, thr) {
  let s = 0, n = 0, R = 0, G = 0, B = 0, hit = 0;
  const span = 1 - 2 * MARGIN;
  for (let j = 0; j < SAMP; j++) for (let i = 0; i < SAMP; i++) {
    const [x, y] = V.H((c + MARGIN + span * i / (SAMP - 1)) / V.COLS, (r + MARGIN + span * j / (SAMP - 1)) / V.ROWS);
    const xi = Math.max(0, Math.min(V.PW - 1, x | 0)), yi = Math.max(0, Math.min(V.PH - 1, y | 0)), k = (yi * V.PW + xi) * 4;
    const d = (Math.abs(cur[k] - V.bg[k]) + Math.abs(cur[k + 1] - V.bg[k + 1]) + Math.abs(cur[k + 2] - V.bg[k + 2])) / 3;
    // 'aandeel': yellow mostly darkens only the blue channel, so the average over R, G and B stays low.
    // A point also counts when blue alone dropped by more than the limit. (Pink and blue are unaffected: they already pass on d.)
    const bDrop = V.MODE === 'aandeel' ? V.bg[k + 2] - cur[k + 2] : 0;
    s += d; if (d > thr || bDrop > thr) hit++;
    if (d > PT || bDrop > PT) { R += cur[k] / Math.max(20, V.bg[k]); G += cur[k + 1] / Math.max(20, V.bg[k + 1]); B += cur[k + 2] / Math.max(20, V.bg[k + 2]); n++; }
  }
  // colour: smoothed over frames so it doesn't flicker; reset when (almost) nothing in the cell changed
  const m = mix[r][c];
  if (n >= 4) { m[0] += (R / n - m[0]) * .2; m[1] += (G / n - m[1]) * .2; m[2] += (B / n - m[2]) * .2; [V.color[r][c], V.hue[r][c]] = classify(m); }
  else { m[0] = m[1] = m[2] = 1; V.color[r][c] = null; V.hue[r][c] = -1; }
  boardHit += hit; boardN += SAMP * SAMP;
  // 'gemiddeld': average difference. 'aandeel': percentage of points that changed more than the sensitivity
  return V.MODE === 'aandeel' ? 100 * hit / (SAMP * SAMP) : s / (SAMP * SAMP);
}
// call once per frame. Returns 'bg-done' the moment the empty board is captured.
V.read = thr => {
  if (V.test || !V.stream || V.video.readyState < 2) return;
  px.drawImage(V.video, 0, 0, V.PW, V.PH);
  const cur = px.getImageData(0, 0, V.PW, V.PH).data;
  if (V.bgSum) {
    for (let i = 0; i < cur.length; i++) V.bgSum[i] += cur[i];
    if (++bgFrames >= 15) { V.bg = new Uint8ClampedArray(V.bgSum.length); for (let i = 0; i < V.bg.length; i++) V.bg[i] = V.bgSum[i] / bgFrames; V.bgSum = null; return 'bg-done'; }
    return;
  }
  if (!V.bg || !V.H) return;
  let over = 0; boardHit = boardN = 0;
  const hot = grid(false), lim = V.limit(thr);
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) { V.diff[r][c] = sampleCell(c, r, cur, thr); if (V.diff[r][c] > lim) { hot[r][c] = true; over++; } }
  // a lot changing at once (a person, the light): pause counting, and keep pausing until it has been calm for a moment.
  // 'gemiddeld' counts cells; 'aandeel' looks at the share of the whole board that changed
  const now = performance.now();
  if (V.MODE === 'aandeel' ? boardHit > boardN * V.BUSYFRAC : over > V.COLS * V.ROWS * V.BUSY) V.busyUntil = now + V.SETTLE;
  V.busy = now < (V.busyUntil || 0);
  if (V.busy) { for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) above[r][c] = below[r][c] = 0; return; }
  // group neighbouring changed cells; a group bigger than MAXBLOB is an arm or a body, so its cells don't count either way
  const big = grid(false), seen = grid(false);
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) {
    if (!hot[r][c] || seen[r][c]) continue;
    const blob = [], st = [[r, c]]; seen[r][c] = true;
    while (st.length) {
      const [y, x] = st.pop(); blob.push([y, x]);
      for (const [oy, ox] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ny = y + oy, nx = x + ox; if (ny >= 0 && nx >= 0 && ny < V.ROWS && nx < V.COLS && hot[ny][nx] && !seen[ny][nx]) { seen[ny][nx] = true; st.push([ny, nx]); } }
    }
    if (blob.length > V.MAXBLOB) for (const [y, x] of blob) big[y][x] = true;
  }
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) {
    if (big[r][c]) { above[r][c] = below[r][c] = 0; continue; }
    if (hot[r][c]) { above[r][c]++; below[r][c] = 0; } else { below[r][c]++; above[r][c] = 0; }
    if (!V.occ[r][c] && above[r][c] >= V.STABLE) { V.occ[r][c] = true; V.onNoteOn(c, r); }
    if (V.occ[r][c] && below[r][c] >= V.STABLE) { V.occ[r][c] = false; V.onNoteOff(c, r); }
  }
};
// ---------- mouse test (no board or webcam needed) ----------
// V.test = true: the camera is not read; clicking a cell puts a note there in V.testColor (click again = away).
// Without corners the grid fills the whole view. Meant for tuning sounds, not for the installation.
V.test = false; V.testColor = 'roze';
let viewBefore = null;
V.setTest = on => {
  if (on === V.test) return;
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) if (V.occ[r][c]) { V.occ[r][c] = false; V.color[r][c] = null; V.onNoteOff(c, r); }
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) above[r][c] = below[r][c] = 0;
  V.test = on;
  if (on && !V.H) { viewBefore = 'none'; V.H = homography([[0, 0], [V.PW, 0], [V.PW, V.PH], [0, V.PH]]); }   // not saved as corners
  if (!on && viewBefore) { V.H = V.corners && V.stream ? homography(V.corners) : null; viewBefore = null; }
};
const inQuad = (x, y, q) => q.every((p, i) => { const n = q[(i + 1) % 4]; return (n[0] - p[0]) * (y - p[1]) - (n[1] - p[1]) * (x - p[0]) >= 0; });
V.testClick = (fx, fy) => {   // fx, fy: 0..1 of the view
  if (!V.test || !V.H) return;
  const x = fx * V.PW, y = fy * V.PH;
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) {
    const q = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]].map(([u, v]) => V.H(u / V.COLS, v / V.ROWS));
    if (!inQuad(x, y, q) && !inQuad(x, y, q.slice().reverse())) continue;
    const same = V.occ[r][c] && V.color[r][c] === V.testColor;
    if (V.occ[r][c]) { V.occ[r][c] = false; V.onNoteOff(c, r); }
    if (!same) { V.occ[r][c] = true; V.color[r][c] = V.testColor; V.onNoteOn(c, r); } else V.color[r][c] = null;
    return;
  }
};
V.notes = () => { const out = []; for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) if (V.occ[r][c]) out.push({ c, r, color: V.color[r][c] }); return out; };
})();
