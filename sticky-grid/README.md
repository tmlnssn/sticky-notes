# Sticky grid

Het V0.2-grid (8 kolommen x 12 rijen) op een bord. Een webcam leest de sticky notes; de gekozen sketch bepaalt wat ze doen.

## Mappen
```
index.html          de pagina: camerabeeld, setup-stappen en het keuzemenu voor sketches
css/style.css       vormgeving
js/engine.js        geluid (de V0.2-klanken) en effecten
js/vision.js        camera, groene hoeken zoeken, leeg bord, vakken uitlezen
js/app.js           de stappen, de klok (48 tikken per maat) en het tekenen
sketches/           één bestand per iteratie
  01-kick.js        elke note is een kick (kolom = ritme, rij = klank)
  02-melodie.js     voorbeeld: elke note is een synth (rij = toonhoogte)
  03-kleur.js       kleur = instrument: roze = kick, geel = snare, lichtblauw = bass
  04-building-blocks.js  4 x 4, dub techno: roze = drums, geel = percussie, blauw = bas + akkoord (CONFIG bovenaan)
  99-test-4x4.js    tijdelijk: test voor het 4 x 4-grid
  _template.js      kopieer dit voor een nieuwe sketch (wordt zelf niet geladen)
js/dub.js           dub-techno-klanken en effecten (voor 04)
```
Wisselen van sketch herlaadt de pagina; start daarna de camera en leg het lege bord opnieuw vast.
Muistest (knop): klik een vak om een note te zetten, kleur met toets 1 / 2 / 3. Handig om klank te maken zonder bord.

## Een nieuwe sketch toevoegen
1. Kopieer `sketches/_template.js` naar bijvoorbeeld `sketches/04-mijn-idee.js`.
2. Geef hem een eigen `id`, `name` en `about`, en schrijf wat er moet klinken in `tick` (en eventueel `noteOn`, `draw`).
3. Zet in `index.html`, onder de andere sketches: `<script src="sketches/04-mijn-idee.js"></script>`.
4. Herlaad de pagina en kies hem in het keuzemenu bovenaan. De laatst gekozen sketch wordt onthouden.

## Starten
De camera werkt alleen via Live Server (localhost), niet als los bestand en niet in een preview op claude.ai.
1. Start camera. Kies je Logitech in het keuzemenu als hij niet vanzelf gekozen wordt.
2. Zoek groene hoeken (of klik de vier hoeken aan). Controleer of het witte grid over je bord valt. De hoeken worden onthouden.
3. Haal alle notes weg, ga uit beeld, en klik Leeg bord vastleggen.
4. Plak één sticky note en stap uit beeld. Na ongeveer een seconde stil hangen wordt het vak rood en speelt hij mee. Weghalen = stil.

Een persoon of arm voor het bord telt niet als noot: verandert een groep van meer dan 3 aangrenzende vakken tegelijk,
dan negeert de code die. Twee of drie notes naast elkaar mag; vier of meer aaneengesloten in één klap wordt als arm gezien.
Deze grenzen staan bovenaan `js/vision.js` (STABLE, MAXBLOB, BUSY, SETTLE) en kun je daar aanpassen.

## Opstelling
- Vier felgroene stippen van 4-5 cm, met het midden precies op de vier hoeken van het grid. Groen alleen voor de hoeken.
- Sticky notes in een sterke kleur (roze, oranje, blauw).
- Webcam recht voor het bord, ongeveer op halve hoogte, en stil. Het hele bord met de vier stippen in beeld.
- Gelijkmatig licht, geen glans op het bord, geen raam vlak ernaast.
- Het grid tekenen is voor bezoekers; de code verdeelt de ruimte tussen de hoeken zelf in 8 x 12.

## Als het niet goed gaat
- Toon meetwaarden: per vak een getal. Een note moet ruim boven de gevoeligheid zitten, lege vakken ruim eronder.
- Lege vakken worden rood: gevoeligheid omhoog, of leg het lege bord opnieuw vast (ander licht?).
- Een note wordt niet gezien: gevoeligheid omlaag, sterkere kleur of de camera dichterbij.
- Groene stippen niet gevonden: meer licht, grotere stippen, belichting lager in Logi Tune, of klik de hoeken aan.
- Camera gestoten of bord verschoven: hoeken opnieuw zoeken en het lege bord opnieuw vastleggen.
- "Even wachten": er beweegt veel tegelijk (een hand, een persoon, ander licht). Het telt pas weer als het rustig is.
