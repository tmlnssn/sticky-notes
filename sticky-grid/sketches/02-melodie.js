// 02 Melodie (voorbeeld): the same grid, but every note is a synth.
// Row = pitch (12 chromatic semitones, A3 at the bottom), column = rhythm. Shows how a new sketch swaps the sound.
CYD.registerSketch({
  id: '02-melodie',
  name: '02 Melodie (voorbeeld)',
  about: 'Elke sticky note is een synth. Rij = toonhoogte (12 halve tonen), kolom = ritme. Voorbeeld van een tweede sketch.',
  noteOn(c, r, t) { SND.synth(t, .8, 57 + CYD.semi(r), CYD.busB); CYD.pulse(c, r, t); },
  tick(tick, t, notes) {
    for (const { c, r } of notes) {
      if (tick % (CYD.TICKS / CYD.RATES[c]) === 0) { SND.synth(t, CYD.VOL[c], 57 + CYD.semi(r), CYD.busB); CYD.pulse(c, r, t); }
    }
  }
});
