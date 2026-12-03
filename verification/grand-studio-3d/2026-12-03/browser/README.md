Browsercontrole van de echte React-werkruimte, met afgeschermde API-fixtures en een expliciet gesimuleerd 2D-renderoppervlak. Geen echte gezinnen, Unreal-runtime, OBS, LiveKit, externe media of providerverzoeken. Het getoonde Blender-referentiebeeld is een echte aangeleverde decorreferentie; het is geen Unreal-livebeeld.

Commando:

```sh
BROWSER_BASE_URL=http://127.0.0.1:4175 npx playwright test tests/browser/studio-3d.spec.mjs --workers=2
node tests/check-studio-3d-client.mjs
node tests/check-output-producer-takeover.mjs
node scripts/check-studio-engine.mjs
node scripts/check-workspace-navigation.mjs
node scripts/check-broadcast-shell.mjs
```

Vier browsertests geslaagd: desktop 1920px, tablet 1024px, smal 390px en een tweede regietab zonder bedienrecht. De JSON-bestanden bewaren browserbuild, viewport, normale UI-opdrachten en eventuele fouten. `actualUnreal:false` en `actualOBS:false` zijn expliciet.

Gecontroleerd: openen veroorzaakt geen schrijfaanvraag; camera voorbereiden verandert het programma niet; native toepassing zonder OBS-bevestiging houdt de vorige bron; een afzonderlijke OBS-bevestiging schakelt het programma; een actuele OBS-bronmismatch blijft zichtbaar na historische TAKE-bevestiging; terugval naar 2D; licht/acteuracties uit de capabilitycatalogus; bestaande engine voor trekken en pauze; sneltoetsen buiten tekstvelden; leesstatus in een tweede tab; geen horizontale overflow.

De afzonderlijke enginecheck bevat 73 geslaagde gevallen, inclusief rechtstreeks herstel van dezelfde show via 2D- en 3D-dossierlinks zonder regieclaim, serverpauze of bronwissel. De navigatiecontrole bereikt 14 Milo-werkruimtes en behoudt de bestaande 13 Vlampie-werkruimtes, met 34 bestaande subtabs.

Fysieke Unreal/OBS/WHIP/Chromecast/AirPlay en de HLS-meting worden door deze UI-fixtures niet aangetoond. Zie het hoofdrapport voor de status van deze proeven.

Aanvullende integratiecontrole van de echte applicatie: `tests/browser/studio-3d-app.spec.mjs` bevat twee geslaagde proeven op 1920px en 390px. Deze openen de echte Next-entry met StudioGate, de volledige App-navigatie, StudioEngine, de bestaande gedeelde stylesheets en de echte 2D-renderer. Bingo-leesaanvragen gebruiken de bestaande handler met een afzonderlijke SQLite-database. Studioverbindingen blijven expliciet synthetische leesstatus; er is geen Unreal- of OBS-verbinding.

```sh
BROWSER_BASE_URL=http://127.0.0.1:4175 npx playwright test tests/browser/studio-3d-app.spec.mjs --workers=1 --output=.local/grand-studio-app-results --reporter=line
```

De echte-app-proef doorloopt 2D → 3D → herladen → tweede echte browsertab → 2D voor dezelfde show. Alle bediening blijft terecht vergrendeld voor een meekijkend venster. Een andere opgeslagen lopende show wordt niet geopend. Beide opgeslagen showdocumenten blijven ongewijzigd en er gaat geen POST-aanvraag uit. De proeven controleren ook gedeelde knopstyling, 16:9-monitors en het ontbreken van horizontale overflow. `production-app-1920/390.png` tonen de volledige applicatieshell; de bijbehorende JSON-bestanden bewaren netwerk-, stijl- en geometriebewijs. `production-app-check.log` bevat de geïsoleerde geslaagde herhaling. De benaming production App betekent de gebouwde applicatiecode, niet een proef op het productiedomein.
