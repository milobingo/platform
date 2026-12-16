# V5.1 — tv-feed na herstel van de programmabron

De besloten stagingproef van 16 december 2026 liet zien dat een herstartte
programmaverbinding nieuwe LiveKit-track-ID's krijgt. De al draaiende
HLS-encoder bleef de vorige tracks gebruiken. Een verse playlist alleen
bewijst daarom niet dat de huidige uitzending wordt doorgegeven.

De status vergelijkt nu de werkelijk geselecteerde video- en audiotrack met
de actuele programmamix. Een afwijkende of onbekende koppeling geeft geen
nieuwe Cast-toegang. De regie krijgt **Stop tv-feed**, wacht op bevestiging en
kiest vervolgens bewust **Start tv-feed**. Een nieuwe encoder krijgt een
nieuw segmentpad; de bestaande WebRTC-uitzending en spelstand blijven behouden.
Een ontvangen oude status kan een later bevestigde herstelactie niet terugdraaien.

De besloten uitzendbediening gebruikt daarnaast de bestaande expliciete
transactie voor de actuele spel- en uitvoerrij. Autorisatie wordt na het
wachten opnieuw gecontroleerd. De gewone Milo-route zonder uitvoerrij behoudt
haar bestaande gedrag. Het aanpassen van deelnemers en bestellingen valt
buiten deze transactie.

## Uitgevoerde controle

- 22 handlercontroles geslaagd met geïsoleerde providerantwoorden, inclusief
  werkelijke protobuf-JSON-vorm, gewijzigde tracks, ontbrekende bron,
  encoder die nog stopt en onbekende voltooiing.
- Vier gerichte PostgreSQL-controles geslaagd met echte gelijktijdige
  spel- en uitvoerheartbeats. Een verlopen of overgenomen regie kon geen
  provideractie of ontvangstbevestiging afdwingen.
- Zeven echte Chromium-controles geslaagd, inclusief 320/390/1920 pixels,
  toetsenbordbediening, alleen-meekijken en omgekeerd ontvangen statusaanvragen.

Dit bewijs betreft softwarecontroles. De herstelde HLS-doorvoer moet na
uitrol opnieuw worden gemeten. Fysieke OBS, Chromecast en AirPlay zijn hiermee
niet afgetekend. De lopende besloten WebRTC-duurproef wordt voor deze wijziging
niet onderbroken.

## Uitrol en terugval

Gebruik de bestaande beschermde stagingworkflow met de exacte geslaagde
commit en de passende stagingconfiguratie. Herstel bij een regressie de
voorafgaande release met dezelfde workflow. Deze wijziging autoriseert geen
productie-uitrol, nieuwe openbare uitzending of spelvrijgave.
