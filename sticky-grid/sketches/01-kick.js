// 01 Kick: every sticky note is a kick.
// Column = rhythm (1x to 16x per bar), row = sound (bottom deep and long, top short and punchy).
CYD.registerSketch({
  id: '01-kick',
  name: '01 Kick',
  about: 'Elke sticky note is een kick. Kolom = ritme (1× tot 16×), rij = klank: onder diep, boven punchy.',

  // a note has just appeared: let it sound once straight away
  noteOn(c, r, t) { SND.kick(t, .8, CYD.bright(r), CYD.bus); CYD.pulse(c, r, t); },

  // called 48 times per bar with all notes on the board
  tick(tick, t, notes) {
    for (const { c, r } of notes) {
      if (tick % (CYD.TICKS / CYD.RATES[c]) === 0) { SND.kick(t, CYD.VOL[c], CYD.bright(r), CYD.bus); CYD.pulse(c, r, t); }
    }
  }
});
