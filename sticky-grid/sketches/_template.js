// TEMPLATE for a new sketch. Copy this file, rename it (e.g. 03-mijn-idee.js),
// change id/name/about, and add <script src="sketches/03-mijn-idee.js"></script> to index.html.
// This file itself is not loaded.
//
// What you can use:
//   SND.kick / clap / hat (t, volume, brightness 0-1, bus)    SND.bass / synth (t, volume, midiNote, bus)
//   CYD.bus (drums) and CYD.busB (melody)                     CYD.RATES, CYD.TICKS (48 per bar), CYD.VOL
//   CYD.semi(r) -> 0 (bottom row) .. 11 (top row)              CYD.bright(r) -> 0 .. 1
//   CYD.pulse(c, r, t)  flashes a cell at time t               CYD.cellCenter(c, r) -> [x, y] on screen
//   CYD.vision.occ[r][c]  true where a note sits               CYD.vision.COLS (8), CYD.vision.ROWS (12)
//   DUB.kick / rim / clap / hat / blip / sub / stab, DUB.euclid(k, n, rot)   dub techno sounds (js/dub.js, see sketch 04)
//   CYD.bpm() -> current tempo
CYD.registerSketch({
  id: '03-mijn-idee',
  name: '03 Mijn idee',
  about: 'Wat deze sketch doet, in één zin.',

  // all optional. Without them: 8 x 12, the original detection, heartbeat always, labels 1× ... 16×.
  // Switching sketches reloads the page: start the camera again and capture the empty board again (corners are kept).
  // grid: { cols: 4, rows: 4 },     // grid size for this sketch
  // detect: 'aandeel',              // detection for big cells: share of changed points (see "Toon meetwaarden": a percentage)
  // minFrac: .08,                   // 'aandeel': this share of a cell must change to count as a note
  // maxBlob: 3,                     // more connected changed cells than this = an arm, ignored
  // bpm: 120,                       // sets the tempo slider at start
  // heart: 'leeg',                  // 'altijd' | 'leeg' (only on an empty board) | 'uit'
  // colLabels: ['1×', '2×'],        // text under the columns

  init() {},                       // optional: runs when this sketch is chosen
  noteOn(c, r, t) {},              // optional: a note just appeared in column c, row r
  noteOff(c, r) {},                // optional: a note was taken away

  // called 48 times per bar. notes = [{ c, r }, ...] for every note on the board
  tick(tick, t, notes) {
    for (const { c, r } of notes) {
      if (tick % (CYD.TICKS / CYD.RATES[c]) === 0) { /* play something */ CYD.pulse(c, r, t); }
    }
  },

  draw(ctx, t, lineWidth) {}       // optional: draw extra things over the camera image
});
