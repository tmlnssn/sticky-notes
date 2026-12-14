# Sticky grid

Een fysieke versie van het Compose Your Design-grid: sticky notes op een bord, een webcam leest ze uit,
en een sketch bepaalt wat ze laten klinken. Onderdeel van Tim's Night of the Nerds-project "Sync"
(Fontys ICT Media Design, semester 4). Doelgroep: jongeren van 14 tot 16 jaar.

## Waarom
Docent (en stakeholder) Pieter wil een installatie die je in een doos kunt opbergen en op een open dag snel weer
opzet: bord ophangen, webcam richten, `index.html` openen, klaar. Het grid gaat van het scherm af en wordt sociaal:
bezoekers plakken sticky notes in plaats van te klikken en slepen.

## Planning
- 19 januari 2027: showcase op Innovations Insight PRO en eindoplevering portfolio.
- Zo'n twee weken daarvoor moet het staan; daarna finetunen.

## Opstelling (zoals Tim nu test)
- Bord rechtop, ongeveer 84 x 120 cm; het grid is voor de test iets kleiner gemaakt zodat de camera alles ziet.
- Vier felgroene stippen (4-5 cm, uitgeknipt uit sticky notes) met hun midden op de hoeken van het grid.
  Groen alleen voor de hoeken. Notes in roze, geel of blauw.
- Een externe Logitech-webcam op ongeveer halve hoogte, recht voor het bord. Logi Tune kan belichting en focus vastzetten.
- Het grid lichtjes op het bord tekenen helpt: anders plakken mensen notes over de grens van twee vakken.

## Bestanden
```
index.html          pagina: camerabeeld, setup-stappen 1-4, keuzemenu voor sketches; laadt alle scripts
css/style.css       vormgeving (donker, wit, rood = speelt, groen = hoeken)
js/engine.js        geluid (V0.2-klanken: SND.kick, clap, hat, bass, synth, heart), audioInit, makeBus, readPads
js/dub.js           dub-techno-klanken en effecten voor 04 (DUB.kick, rim, clap, hat, blip, sub, stab, echo, galm, limiter, DUB.euclid)
js/vision.js        CYD.vision: camera, groene hoeken zoeken (adaptief), perspectief (homografie), leeg bord, vakken uitlezen
js/app.js           setup-stappen, klok (48 tikken per maat), tekenen, sketch-registratie (CYD.registerSketch)
sketches/01-kick.js        elke note is een kick: kolom = ritme, rij = klank (onder dof, boven punchy)
sketches/02-melodie.js     voorbeeld: elke note is een synth, rij = toonhoogte (12 chromatische halve tonen vanaf A3)
sketches/03-kleur.js       kleur = instrument: roze = kick, geel = snare (SND.clap), lichtblauw = bass (rij = toonhoogte vanaf A2)
sketches/04-building-blocks.js  4 x 4, dub techno: roze = drums, geel = percussie, blauw = sub-bas + akkoordstoot.
                           Kolom = drukte (euclidisch), rij = karakter / grondtoon. Alles instelbaar in CONFIG bovenaan.
sketches/99-test-4x4.js    TIJDELIJK: testsketch voor het 4 x 4-grid (stap 5a). Weghalen als 04 goed werkt.
sketches/_template.js      sjabloon voor een nieuwe sketch (wordt zelf niet geladen)
```
Gridmaat, herkenning, tempo en hartslag zijn per sketch in te stellen (zie `_template.js`); 01-03 gebruiken de standaard (8 x 12).
Wisselen van sketch herlaadt de pagina: camera opnieuw starten en het lege bord opnieuw vastleggen (hoeken en camera worden onthouden).
Knop **Muistest**: notes zetten door op een vak te klikken, kleur met toets 1 (roze), 2 (geel), 3 (blauw). Geen bord of webcam nodig.
Alles is gewone HTML/JavaScript in losse `<script>`-tags, zonder libraries of build-stap. Alles hangt aan `window.CYD`.

## Het grid
- 8 kolommen x 12 rijen, zoals V0.2. Kolom = ritme: 1, 2, 3, 4, 6, 8, 12, 16 tikken per maat (`CYD.RATES`).
- Rij 0 is boven. `CYD.semi(r)` geeft 0 (onderste rij) t/m 11 (bovenste), `CYD.bright(r)` 0 t/m 1.
- Klok: 48 tikken per maat, look-ahead scheduler in app.js. Hartslag "dub-dub" op tel 1, luider bij een leeg bord.

## Herkenning (js/vision.js)
- Werkt op een verkleinde kopie van het camerabeeld (320 px breed).
- Per vak 5 x 5 meetpunten in het midden (60%), vergeleken met de foto van het lege bord: gemiddeld kleurverschil.
  Sketches met `detect: 'aandeel'` (04): meer meetpunten (12 x 12 bij 4 x 4, middelste 80%), en een vak telt als minstens
  `minFrac` (8%) van de punten meer dan de gevoeligheid veranderd is. "Toon meetwaarden" toont dan dat percentage.
  Een punt telt ook als alleen het blauwkanaal meer dan de gevoeligheid daalt: zo wordt geel (dat vooral blauw donkerder maakt)
  net zo goed gezien als roze en blauw. Toegevoegd 14 december na test van Tim (vaal geel scoorde 1%).
  Persoon-beveiliging daar: meer dan `BUSYFRAC` (25%) van alle punten op het bord veranderd = even wachten.
- Een vak wordt een note als het verschil boven de gevoeligheid (slider, standaard 28) blijft gedurende `STABLE` frames.
- Bescherming tegen mensen: meer dan `BUSY` (15%) van de vakken tegelijk veranderd = pauze tot het `SETTLE` ms rustig is;
  een aaneengesloten groep van meer dan `MAXBLOB` (3) veranderde vakken = arm of lichaam, wordt genegeerd.
- Bekende beperking: 4+ notes tegelijk naast elkaar plakken ziet hij als een arm. Licht dat verandert kan vakken laten triggeren;
  dan het lege bord opnieuw vastleggen. Er is nog geen automatische aanpassing aan langzaam veranderend licht.
- Hoeken worden in localStorage onthouden.
- Kleur per vak (`V.color[r][c]`: 'roze', 'geel', 'blauw', 'groen' of null): huidig beeld gedeeld door het lege bord per kanaal
  (heft witbalans en schaduw op), alleen meetpunten die echt veranderd zijn, over frames afgevlakt, dan op tint ingedeeld.
  Tintgrenzen: geel 25-75°, groen 75-160°, blauw 160-260°, de rest roze. `V.MINSAT` = minimale verzadiging.
  "Toon meetwaarden" laat per vak de herkende kleur en de tint in graden zien.

## Een sketch maken
Kopieer `sketches/_template.js`, geef een nieuwe `id`, `name` en `about`, en voeg een `<script>`-regel toe in index.html
onder de andere sketches. Een sketch kan hebben: `init()`, `noteOn(c, r, t)`, `noteOff(c, r)`,
`tick(tick, t, notes)` (48x per maat, notes = [{c, r, color}]) en `draw(ctx, t, lw)`. Roep `CYD.pulse(c, r, t)` aan om een vak te laten oplichten.

## Ideeën voor volgende iteraties (nog niet gebouwd)
- Rijbanden met eigen instrumenten, zoals in V0.2 (drums onder, melodie boven).
- Sync-lijnen of ringen in de weergave, of later een beamer die het beeld op het bord projecteert.
- Licht langzaam meenemen in de foto van het lege bord, zodat daglicht minder stoort.

## Ontwerpprincipes
- Faciliteren, niet corrigeren: chromatisch, bezoekers bepalen zelf wat mooi klinkt.
- Feedback geven, niet beoordelen. Samenwerking stimuleren zonder af te dwingen.
- Intuïtief: zonder uitleg te snappen. Hoe eenvoudiger, hoe meer impact.

## Werkafspraken
- Communiceer in het Nederlands.
- Bouw pas als Tim daarom vraagt; brainstormen en voorstellen mag altijd.
- Nieuwe ideeën als nieuwe sketch in `sketches/`, zodat oude iteraties blijven werken.
- Houd het eenvoudig: plain HTML/JS, geen libraries tenzij afgesproken.
- Testen gaat via Live Server (localhost): de camera werkt niet als los bestand.
- Tim werkt op een MacBook met VS Code en doet Git via Source Control, niet via de terminal.
