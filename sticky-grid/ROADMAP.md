# Sticky Grid — Roadmap sprint 4

SYNC / Night of the Nerds · Fontys ICT Media Design · 14 december 2026

## Doel en status
Een betrouwbare, overdraagbare fysieke muzikale speeltuin voor jongeren van 14–16 jaar. Met sticky notes op een bord ontstaat muziek; samenwerking mag spontaan ontstaan. Showcase en portfolio-eindoplevering: 19 januari 2027. Richt op een werkende installatie circa twee weken eerder, daarna finetunen. Dit document is een plan, geen toestemming om te bouwen.

## Werkafspraken voor Claude Code
- Lees eerst `CLAUDE.md`, `README.md` en de actuele broncode. Behoud bestaande afspraken; bespreek eventuele conflicten met Tim.
- Communiceer in het Nederlands. Geef eerst een begrijpelijk voorstel met betrokken bestanden, risico's en testplan. Wacht op expliciete toestemming per stap; stop na die stap voor evaluatie.
- Eén project, gedeelde infrastructuur, afzonderlijke sketches via het bestaande dropdownmenu. Plain HTML/JS en Web Audio API behouden; geen nieuwe libraries zonder overleg.
- Veiligstellen via Git in VS Code (Source Control) of een aparte backup. Geen bestaande experimenten overschrijven. Documenteer wijzigingen en testresultaten; claim geen webcamtest die niet is uitgevoerd.
- Houd gridformaat, kleuren, BPM, toonladder en klankkeuze open. Voorbeelden zijn geen definitieve specificaties. Behoud de chromatische werking van de oude sketches; een beperkte toonladder voor nieuwe sketches is een bespreekbare ontwerpkeuze.

## Baseline (ZIP sticky-project 2)
- `index.html` laadt scripts en bevat de setup en sketchselectie; `css/style.css` verzorgt de interface.
- `js/vision.js`: camera, automatische groene hoekdetectie, handmatige kalibratie, homografie, leeg-bordreferentie, kleur- en bezettingsdetectie.
- `js/app.js`: registratie (`CYD.registerSketch`), setup, klok (48 ticks per maat), rendering en dispatch naar actieve sketch.
- `js/engine.js`: Web Audio-klanken en effecten.
- `sketches/01-kick.js`, `02-melodie.js`, `03-kleur.js`: 8 kolommen × 12 rijen. In 03: roze kick, geel snare via clap, lichtblauw bas; groen gereserveerd voor hoeken.
- `sketches/_template.js`: voorbeeldcontract met init, noteOn, noteOff, tick en draw; nieuwe scripts worden in index.html geladen.
- Bekende beperking: vision gebruikt vaste afmetingen en drempels voor hand/armdetectie (BUSY, MAXBLOB, STABLE, SETTLE). Aangrenzende notes en veranderend licht kunnen problemen geven.

## Fase 1 — Technische basis (eerst, één stap tegelijk)
- [ ] 1. Baseline veiligstellen en bestaande drie sketches als referentie testen.
- [ ] 2. Ontwerp configureerbare gridafmetingen per sketch, met 8×12 als compatibele default. Inventariseer alle vaste aannames in vision, app, helpers, timing en rendering. Bij het wisselen van sketch herlaadt de pagina, zodat arrays, meetpunten, timers, schedulers en audio vanzelf schoon beginnen (geen handmatig opruimen). Hoeken blijven onthouden; leg daarna het lege bord opnieuw vast (zonder notes). Herkenning bij grote vakken: tel per vak het aandeel veranderde meetpunten (meer meetpunten bij grotere vakken) in plaats van het gemiddelde verschil; arm/persoon-beveiliging op basis van het deel van het bord dat verandert, niet op basis van een aantal vakken. Behoud automatische én handmatige herkalibratie voor andere oppervlakken.
- [ ] 3. Maak relevante muzikale instellingen per sketch configureerbaar (BPM, ritmische mapping, toonladder, instrument/kleurmapping waar nodig). Houd 48 ticks per maat en bestaande mappings intact tenzij een wijziging expliciet wordt afgesproken. Maak uitbreiding van kleurdetectie mogelijk zonder nu een vierde kleur te activeren. Groen blijft voor kalibratie.
- [ ] 4. Breid sketchselectie en template/documentatie uit; toon actief gridformaat en instructie voor herkalibratie indien nodig. Test wisselen tussen oude en verschillende tijdelijke testformaten; verwijder tijdelijke testcode of houd die duidelijk apart na overleg.

### Acceptatie fase 1
- 01–03 behouden 8×12, oorspronkelijke klanken, ritmes en gedrag.
- Ander gridformaat werkt zonder indexfouten; terugwisselen werkt ook. Geen oude noten, timers of audio blijven hangen.
- Hoeken blijven bruikbaar bij formaatwissel; automatische en handmatige kalibratie werken ook na verplaatsing.
- Test lege-bordreferentie, enkele en aangrenzende notes, grensgevallen, hand/arm, veranderend licht en verschillende camera-afstanden. Grotere vakken kunnen de detectiedrempels beïnvloeden; evalueer die expliciet.
- Test via Live Server/localhost op de echte webcam. Rapporteer wat werkelijk is getest en wat Tim nog moet testen. Pas README en template aan na goedkeuring.

## Fase 2 — Creatieve ontwikkeling (na akkoord op fase 1)
- [ ] 5. Sketch 04 — Musical Building Blocks (brainstorm 01): kleuren activeren complete ritmische of melodische patronen in plaats van alleen losse noten. Positie verandert patroon, toonhoogte of karakter. Verken bijvoorbeeld 4×4, 3×3 of 5×5; geen definitieve maat. Begin met een beperkte set samenhangende klanken, bijvoorbeeld techno/dub. Bespreek loop-synchronisatie, starten/stoppen en muzikale variatie voordat je bouwt.
  - [x] 5a (14 december) Minimale infrastructuur, opt-in per sketch zodat 01–03 ongewijzigd blijven: gridmaat per sketch, herladen bij sketchwissel, herkenning 'aandeel' (meetpunten tellen, bordaandeel voor persoon-beveiliging), tempo/hartslag/kolomlabels per sketch, camera onthouden. Tijdelijke testsketch 99. Simulatie: 8×12 oud = nieuw (identieke meetwaarden); kleine note in 4×4-vak wordt met 'aandeel' wel, met 'gemiddeld' niet herkend. **Tim op het bord: 4×4 werkt.** Nog niet expliciet gemeld: 01–03 na de wijziging, meetwaarden voor `minFrac`.
  - [ ] 5b (14 december, gebouwd, wacht op test) Sketch 04 + `js/dub.js` + Muistest. Keuzes Tim: drie kleuren (blauw = sub-bas + akkoordstoot), hartslag alleen bij leeg bord (knop zet hem uit), muistest standaard uit. Offline gerenderd en gemeten (node-web-audio-api, buiten het project): geen clipping (max piek 0,88), luidheid 3 → 16 notes gelijk (−10,6 → −12,1 dB), echo sterft na weghalen in ±3 s uit, voorproef klinkt direct. Nog niet beluisterd door Tim.
  - Fase 1 stap 2 blijft open voor de rest: herkenning en armbeveiliging van 01–03, licht-aanpassing.
- [ ] 6. Sketch 05 — Musical Playground (brainstorm 03): onderzoek positie als energie, sfeer, intensiteit of complexiteit, met grotere vakken en weinig uitleg. Bijvoorbeeld 5×5, maar vergelijk formaten. Onderzoek of bestaande patronen uit 04 herbruikbaar zijn. Houd 04 en 05 afzonderlijk totdat Tim besluit ze te combineren.
- [ ] 7. Vergelijk speelplezier, begrijpelijkheid, directe feedback, muzikale samenhang, betrouwbaarheid en spontane samenwerking (brainstorm 04). Test bij voorkeur met duo's en doelgroep; noteer observaties, geen onbewezen claims. Kies daarna één richting voor de eindinstallatie. Eventuele aanpassingen aan 01–03 als aparte versie of na expliciet akkoord.

## Creative Backlog — niet automatisch implementeren
- 06 Growing Notes: een note rijpt na enkele maten of seconden; filter opent, echo of octaaf komt erbij. Per vak bijhouden sinds wanneer het bezet is, is voldoende; verplaatsen betekent dat het nieuwe vak vanaf nul begint. Unieke briefjes volgen is niet nodig. Onderzoek tijdsduur, maximum en stabiele herkenning.
- 07 Magic Notes: bijvoorbeeld oranje als vierde kleur, zonder eigen geluid, beïnvloedt rij/kolom (echo, octaaf, filter). Onderzoek herkenbaarheid naast geel/roze, conflicten tussen modifiers en herstel bij verwijderen. Geen definitieve kleur. Mogelijke uitbreiding van 05 na akkoord.
- 08 Golden Cells: vooraf geconfigureerde vakken met fysieke sterstickers; activeren sample, glitch, fill of drop. Geen sterdetectie nodig als fysieke markering en grid overeenkomen. Let op leeg-bordreferentie, sample-rechten en wisselende gridformaten.
- 09 Collective Artwork: periodieke snapshots van de compositie, timelapse en eventueel posters. Bij voorkeur digitale reconstructie van kleur/positie/tijd in plaats van herkenbare webcamfoto's; voor audio is aanvullende registratie nodig. Later onderzoeken.

## Geparkeerd voor nu
- 02 Generatieve visuals op apart scherm en projection mapping op het bord: gekleurde ripples rondom fysieke notes; aparte projectorkalibratie, lichtinterferentie en schaduwen testen. Later als gedeelde outputlaag, niet verplicht als aparte sketch.
- 05 Persoonlijke audiovisuele opname en QR-code: later haalbaarheid, opslag, privacy en overdracht onderzoeken.
- Geen van deze uitbreidingen mag de betrouwbare kerninstallatie vertragen.

## Eerste opdracht aan Claude
Lees ROADMAP.md, CLAUDE.md, README.md en de broncode. Geef uitsluitend een voorstel voor fase 1, stap 1 (baseline veiligstellen en referentietest), met concrete VS Code-stappen. Wijzig nog geen bestanden. Wacht op mijn akkoord. Houd na elke stap de checklist en testbevindingen bij na overleg.

## Aanvulling 14 december (na review)
- Sketchwissel: de pagina herlaadt bij het wisselen van sketch. Dit vervangt het handmatig opruimen van
  arrays, timers, schedulers en audio uit stap 2. Hoeken blijven onthouden; leeg bord opnieuw vastleggen.
- Herkenning bij grote vakken: tel per vak het aandeel veranderde meetpunten (meer meetpunten bij grotere
  vakken) in plaats van het gemiddelde verschil. Arm/persoon-beveiliging op basis van het deel van het bord
  dat verandert, niet op basis van een aantal vakken. Hoort bij stap 2.
- Growing Notes (06): per vak bijhouden sinds wanneer het bezet is is voldoende; verplaatsen = nieuw vak
  begint vanaf nul. Unieke briefjes volgen is niet nodig.
- Testen: Claude Code levert per stap een testlijst; Tim test op het echte bord en koppelt terug.
