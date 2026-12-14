// TIJDELIJK (stap 5a): test voor het 4 x 4-grid en de herkenning 'aandeel'. Geen onderdeel van de installatie.
// Weghalen (dit bestand + de regel in index.html) zodra 04 Musical Building Blocks werkt.
// Elke note is een kick: kolom = 1, 2, 4 of 8 tikken per maat, rij = klank (onder dof, boven punchy).
(() => {
const V = CYD.vision, RATES = [1, 2, 4, 8];
CYD.registerSketch({
  id: '99-test-4x4',
  name: '99 Test 4 × 4 (tijdelijk)',
  about: 'Testsketch voor het 4 × 4-grid: elke note is een kick. Kolom = 1, 2, 4 of 8 tikken per maat, rij = klank. De ring toont de herkende kleur.',
  grid: { cols: 4, rows: 4 },
  detect: 'aandeel',
  colLabels: RATES.map(r => r + '×'),

  noteOn(c, r, t) { SND.kick(t, .7, CYD.bright(r), CYD.bus); CYD.pulse(c, r, t); },
  tick(tick, t, notes) {
    for (const { c, r } of notes) if (tick % (CYD.TICKS / RATES[c]) === 0) { SND.kick(t, .8, CYD.bright(r), CYD.bus); CYD.pulse(c, r, t); }
  },
  draw(ctx, t, lw) {
    for (const { c, r, color } of V.notes()) {
      if (!color) continue;
      const [x, y] = CYD.cellCenter(c, r);
      ctx.strokeStyle = V.COLORS[color]; ctx.lineWidth = 4 * lw;
      ctx.beginPath(); ctx.arc(x, y, 24 * lw, 0, 7); ctx.stroke();
    }
  }
});
})();
