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
const grid = v => Array.from({ length: V.ROWS }, () => Array(V.COLS).fill(v));
V.occ = grid(false); V.diff = grid(0);
const above = grid(0), below = grid(0);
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
V.color = grid(null); V.hue = grid(-1);
const mix = Array.from({ length: V.ROWS }, () => Array.from({ length: V.COLS }, () => [1, 1, 1]));
function classify([R, G, B]) {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  if (mx <= 0 || d / mx < V.MINSAT) return [null, -1];
  let h = mx === R ? 60 * (((G - B) / d) % 6) : mx === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4);
  if (h < 0) h += 360;
  // hue borders: yellow 25-75, green 75-160, (light) blue 160-260, everything else (magenta, red, pink) = pink
  return [h >= 25 && h < 75 ? 'geel' : h >= 75 && h < 160 ? 'groen' : h >= 160 && h < 260 ? 'blauw' : 'roze', Math.round(h)];
}

// ---------- reading the cells ----------
const SAMP = 5;   // 5 x 5 points in the middle 60% of each cell, so grid lines and edges don't count
const PT = 18;    // a sample point only counts towards the colour if it really changed (so a half-covered cell still reads right)
function sampleCell(c, r, cur) {
  let s = 0, n = 0, R = 0, G = 0, B = 0;
  for (let j = 0; j < SAMP; j++) for (let i = 0; i < SAMP; i++) {
    const [x, y] = V.H((c + .2 + .6 * i / (SAMP - 1)) / V.COLS, (r + .2 + .6 * j / (SAMP - 1)) / V.ROWS);
    const xi = Math.max(0, Math.min(V.PW - 1, x | 0)), yi = Math.max(0, Math.min(V.PH - 1, y | 0)), k = (yi * V.PW + xi) * 4;
    const d = (Math.abs(cur[k] - V.bg[k]) + Math.abs(cur[k + 1] - V.bg[k + 1]) + Math.abs(cur[k + 2] - V.bg[k + 2])) / 3;
    s += d;
    if (d > PT) { R += cur[k] / Math.max(20, V.bg[k]); G += cur[k + 1] / Math.max(20, V.bg[k + 1]); B += cur[k + 2] / Math.max(20, V.bg[k + 2]); n++; }
  }
  // colour: smoothed over frames so it doesn't flicker; reset when (almost) nothing in the cell changed
  const m = mix[r][c];
  if (n >= 4) { m[0] += (R / n - m[0]) * .2; m[1] += (G / n - m[1]) * .2; m[2] += (B / n - m[2]) * .2; [V.color[r][c], V.hue[r][c]] = classify(m); }
  else { m[0] = m[1] = m[2] = 1; V.color[r][c] = null; V.hue[r][c] = -1; }
  return s / (SAMP * SAMP);
}
// call once per frame. Returns 'bg-done' the moment the empty board is captured.
V.read = thr => {
  if (!V.stream || V.video.readyState < 2) return;
  px.drawImage(V.video, 0, 0, V.PW, V.PH);
  const cur = px.getImageData(0, 0, V.PW, V.PH).data;
  if (V.bgSum) {
    for (let i = 0; i < cur.length; i++) V.bgSum[i] += cur[i];
    if (++bgFrames >= 15) { V.bg = new Uint8ClampedArray(V.bgSum.length); for (let i = 0; i < V.bg.length; i++) V.bg[i] = V.bgSum[i] / bgFrames; V.bgSum = null; return 'bg-done'; }
    return;
  }
  if (!V.bg || !V.H) return;
  let over = 0;
  const hot = grid(false);
  for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) { V.diff[r][c] = sampleCell(c, r, cur); if (V.diff[r][c] > thr) { hot[r][c] = true; over++; } }
  // a lot changing at once (a person, the light): pause counting, and keep pausing until it has been calm for a moment
  const now = performance.now();
  if (over > V.COLS * V.ROWS * V.BUSY) V.busyUntil = now + V.SETTLE;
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
V.notes = () => { const out = []; for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) if (V.occ[r][c]) out.push({ c, r, color: V.color[r][c] }); return out; };
})();
