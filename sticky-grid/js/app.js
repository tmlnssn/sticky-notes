// Sticky grid: the app. Wires the setup steps, runs the clock and draws the camera view.
// Sketches register themselves with CYD.registerSketch({...}); see sketches/_template.js.
window.CYD = window.CYD || {};
(() => {
const $ = id => document.getElementById(id), V = CYD.vision;
CYD.RATES = [1, 2, 3, 4, 6, 8, 12, 16];   // hits per bar per column, left to right (as in V0.2)
CYD.TICKS = 48;                           // ticks per bar: every rate above fits
CYD.VOL = [1, 1, .95, .9, .8, .7, .6, .5];
CYD.semi = r => V.ROWS - 1 - r;           // 0 = bottom row ... 11 = top row
CYD.bright = r => CYD.semi(r) / (V.ROWS - 1);
CYD.bus = null; CYD.busB = null;          // two sound buses (drums, melody); kick ducks the melody bus

// ---------- sketches ----------
const sketches = []; let active = null;
CYD.registerSketch = s => { sketches.push(s); };
// a sketch calls this when a cell sounds, so the view can flash it
const flash = Array.from({ length: V.ROWS }, () => Array(V.COLS).fill(-9)), events = [];
CYD.pulse = (c, r, t) => events.push({ t, c, r });
function pick(id) {
  active = sketches.find(s => s.id === id) || sketches[0];
  $('sketchSel').value = active.id; $('sketchAbout').textContent = active.about || '';
  try { localStorage.setItem('sticky-sketch', active.id); } catch (e) {}
  if (active.init) active.init();
}

const done = (n, on = true) => $('s' + n).classList.toggle('done', on);
const msg = (n, t) => { $('m' + n).textContent = t; };
const cv = $('cv'), ctx = cv.getContext('2d');
let showHeat = false, heartOn = true, heartHit = -9;

// ---------- clock (same as V0.2) ----------
let tick = 0, nextT = 0;
const tickLen = () => 60 / +$('bpm').value * 4 / CYD.TICKS;
function schedule() {
  while (nextT < ac.currentTime + .12) {
    const t = nextT, notes = V.notes();
    if (tick === 0 && heartOn) { SND.heart(t, notes.length ? .08 : .32); events.push({ t, heart: 1 }, { t: t + .17, heart: 1 }); }
    if (active && active.tick) active.tick(tick, t, notes);
    nextT += tickLen(); tick = (tick + 1) % CYD.TICKS;
  }
}

// ---------- setup steps ----------
async function startCam(id) {
  if (audioInit()) { CYD.bus = makeBus(); CYD.busB = makeBus(); nextT = ac.currentTime + .05; setInterval(schedule, 25); }
  try {
    await V.startCam(id);
    cv.width = V.video.videoWidth; cv.height = V.video.videoHeight;
    done(1); msg(1, `Camera loopt (${V.video.videoWidth} × ${V.video.videoHeight}).`);
    const devs = await V.cameras();
    if (devs.length > 1) {
      const s = $('camSel'); s.hidden = false;
      s.innerHTML = devs.map((d, i) => `<option value="${d.deviceId}">${(d.label || 'Camera ' + (i + 1)).replace(/[<>&"]/g, '')}</option>`).join('');
      s.value = V.stream.getVideoTracks()[0].getSettings().deviceId || '';
    }
    if (V.H) { done(2); msg(2, 'Hoeken van de vorige keer geladen. Klopt het grid niet? Zoek of klik opnieuw.'); msg(3, 'Leg nu het lege bord vast.'); }
  } catch (e) {
    msg(1, 'Geen camera: ' + (e.name === 'NotAllowedError' ? 'toegang geweigerd. Sta de camera toe en probeer opnieuw.' : 'open dit via Live Server (localhost), niet als los bestand of in een preview.'));
  }
}
function cornersSet(text) { done(2); done(3, false); done(4, false); msg(2, text); msg(3, 'Leg nu het lege bord vast.'); }

// ---------- drawing ----------
const toView = ([x, y]) => [x * cv.width / V.PW, y * cv.height / V.PH];
function quad(c0, r0, c1, r1) { const p = [[c0, r0], [c1, r0], [c1, r1], [c0, r1]].map(([c, r]) => toView(V.H(c / V.COLS, r / V.ROWS))); ctx.beginPath(); p.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.closePath(); }
CYD.cellCenter = (c, r) => toView(V.H((c + .5) / V.COLS, (r + .5) / V.ROWS));   // for sketches that draw
function draw() {
  const t = ac ? ac.currentTime : 0, thr = +$('thr').value;
  for (let i = events.length - 1; i >= 0; i--) { const e = events[i]; if (e.t <= t) { if (e.heart) heartHit = e.t; else flash[e.r][e.c] = e.t; events.splice(i, 1); } }
  if (V.stream && V.video.readyState >= 2) ctx.drawImage(V.video, 0, 0, cv.width, cv.height);
  else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height); }
  const lw = cv.width / 640;
  if (V.H) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; quad(0, 0, V.COLS, V.ROWS); ctx.fill();
    for (let r = 0; r < V.ROWS; r++) for (let c = 0; c < V.COLS; c++) {
      const k = Math.max(0, 1 - (t - flash[r][c]) / .3);
      if (V.occ[r][c]) { ctx.fillStyle = `rgba(255,45,70,${.35 + .5 * k})`; quad(c, r, c + 1, r + 1); ctx.fill(); }
      else if (showHeat && V.bg) { ctx.fillStyle = `rgba(255,210,61,${Math.min(1, V.diff[r][c] / (thr * 2)) * .6})`; quad(c, r, c + 1, r + 1); ctx.fill(); }
      if (showHeat && V.bg) {
        const [x, y] = CYD.cellCenter(c, r), col = V.color[r][c], seen = V.occ[r][c] || V.diff[r][c] > thr / 2;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = `600 ${11 * lw}px Inter, sans-serif`;
        ctx.fillText(Math.round(V.diff[r][c]), x, seen ? y - 9 * lw : y);
        if (seen) {   // recognised colour + measured hue, so you can check the colour detection
          ctx.font = `600 ${9 * lw}px Inter, sans-serif`; ctx.lineWidth = 3 * lw; ctx.strokeStyle = 'rgba(0,0,0,.8)';
          const label = col || '?'; ctx.fillStyle = col ? V.COLORS[col] : '#fff';
          ctx.strokeText(label, x, y + 2 * lw); ctx.fillText(label, x, y + 2 * lw);
          if (V.hue[r][c] >= 0) { ctx.fillStyle = '#fff'; ctx.strokeText(V.hue[r][c] + '°', x, y + 12 * lw); ctx.fillText(V.hue[r][c] + '°', x, y + 12 * lw); }
        }
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = lw;
    for (let c = 0; c <= V.COLS; c++) { ctx.beginPath(); ctx.moveTo(...toView(V.H(c / V.COLS, 0))); ctx.lineTo(...toView(V.H(c / V.COLS, 1))); ctx.stroke(); }
    for (let r = 0; r <= V.ROWS; r++) { ctx.beginPath(); ctx.moveTo(...toView(V.H(0, r / V.ROWS))); ctx.lineTo(...toView(V.H(1, r / V.ROWS))); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = `600 ${12 * lw}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    CYD.RATES.forEach((rt, c) => { const [x, y] = toView(V.H((c + .5) / V.COLS, 1)); ctx.fillText(rt + '×', x, y + 6 * lw); });
    const hk = Math.max(0, 1 - (t - heartHit) / .35), [hx, hy] = toView(V.H(.5, .5));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, (4 + 6 * hk) * lw, 0, 7); ctx.fill();
    if (active && active.draw) active.draw(ctx, t, lw);
  }
  for (const p of (V.clicking || (V.H ? V.corners : []) || [])) { const [x, y] = toView(p); ctx.strokeStyle = '#38e07b'; ctx.lineWidth = 2 * lw; ctx.beginPath(); ctx.arc(x, y, 9 * lw, 0, 7); ctx.stroke(); }
  const n = V.notes().length;
  $('status').innerHTML = !V.stream ? 'Camera staat uit' : V.clicking ? `Klik hoek ${V.clicking.length + 1} van 4` : !V.H ? 'Stap 2: hoeken zetten' : V.bgSum ? 'Leeg bord vastleggen…' : !V.bg ? 'Stap 3: leeg bord vastleggen' : V.busy ? '<b>Even wachten</b>: veel beweging of ander licht' : `<b>${n}</b> ${n === 1 ? 'noot' : 'noten'} in het grid · ${active ? active.name : ''}`;
  if (V.read(thr) === 'bg-done') { done(3); msg(3, 'Leeg bord vastgelegd.'); msg(4, 'Plak nu één sticky note in een vak.'); }
  if (n) { done(4); msg(4, `${n} ${n === 1 ? 'noot speelt' : 'noten spelen'}.`); }
  requestAnimationFrame(draw);
}

// ---------- start: called from index.html after all sketches are loaded ----------
CYD.start = () => {
  $('sketchSel').innerHTML = sketches.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
  let saved = null; try { saved = localStorage.getItem('sticky-sketch'); } catch (e) {}
  pick(saved);
  $('sketchSel').onchange = e => pick(e.target.value);
  V.onNoteOn = (c, r) => { if (ac && active && active.noteOn) active.noteOn(c, r, ac.currentTime + .005); };
  V.onNoteOff = (c, r) => { if (active && active.noteOff) active.noteOff(c, r); };
  $('camBtn').onclick = () => startCam();
  $('camSel').onchange = e => startCam(e.target.value);
  $('findBtn').onclick = () => {
    if (!V.stream) return msg(2, 'Start eerst de camera.');
    const { found } = V.findGreen();
    if (found === 4) cornersSet('Vier groene hoeken gevonden. Kijk of het grid over je bord valt.');
    else msg(2, `${found} van de 4 groene stippen gevonden. Meer licht, grotere stippen, of klik de hoeken aan.`);
  };
  $('clickBtn').onclick = () => { if (!V.stream) return msg(2, 'Start eerst de camera.'); V.beginClick(); msg(2, 'Klik de vier hoeken aan in het camerabeeld, in welke volgorde je wilt.'); };
  cv.addEventListener('click', e => {
    if (!V.clicking) return;
    const r = cv.getBoundingClientRect();
    if (V.addClick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) === 4) cornersSet('Hoeken staan. Kijk of het grid over je bord valt.');
  });
  $('bgBtn').onclick = () => { if (!V.H) return msg(3, 'Zet eerst de hoeken (stap 2).'); V.captureBg(); msg(3, 'Even stilstaan… het lege bord wordt vastgelegd.'); };
  $('thr').oninput = e => $('thrV').textContent = e.target.value;
  $('bpm').oninput = e => $('bpmV').textContent = e.target.value + ' BPM';
  $('heatBtn').onclick = () => { showHeat = !showHeat; $('heatBtn').setAttribute('aria-pressed', showHeat); };
  $('heartBtn').onclick = () => { heartOn = !heartOn; $('heartBtn').setAttribute('aria-pressed', heartOn); };
  requestAnimationFrame(draw);
};
})();
