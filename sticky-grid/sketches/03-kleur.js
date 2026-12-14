// 03 Kleur: the colour of a sticky note picks the instrument.
// Pink = kick, yellow = snare (V0.2 clap), light blue = bass. Green is for the corners only and stays silent.
// Column = rhythm. Kick and snare: row = timbre (bottom dull, top punchy). Bass: row = pitch (12 semitones from A2).
(() => {
const V = CYD.vision;
const BASS_ROOT = 45;   // A2 on the bottom row, up to G#3 on the top row
function play(color, c, r, t, v) {
  if (color === 'roze') SND.kick(t, v, CYD.bright(r), CYD.bus, 1, CYD.busB);   // the kick ducks the bass a little, like V0.2
  else if (color === 'geel') SND.clap(t, v * .8, CYD.bright(r), CYD.bus);
  else if (color === 'blauw') SND.bass(t, v, BASS_ROOT + CYD.semi(r), CYD.busB);
  else return;            // green or unclear colour: no sound
  CYD.pulse(c, r, t);
}

CYD.registerSketch({
  id: '03-kleur',
  name: '03 Kleur = instrument',
  about: 'De kleur van de note kiest het instrument: roze = kick, geel = snare, lichtblauw = bass. Kolom = ritme. Kick en snare: rij = klank (onder dof, boven punchy). Bass: rij = toonhoogte.',

  noteOn(c, r, t) { play(V.color[r][c], c, r, t, .8); },

  tick(tick, t, notes) {
    for (const { c, r, color } of notes) if (tick % (CYD.TICKS / CYD.RATES[c]) === 0) play(color, c, r, t, CYD.VOL[c]);
  },

  // a ring in the instrument's colour around each note, so you see what the camera thinks it is
  draw(ctx, t, lw) {
    for (const { c, r, color } of V.notes()) {
      if (!color) continue;
      const [x, y] = CYD.cellCenter(c, r);
      ctx.strokeStyle = V.COLORS[color]; ctx.lineWidth = 3 * lw;
      ctx.beginPath(); ctx.arc(x, y, 14 * lw, 0, 7); ctx.stroke();
    }
  }
});
})();
