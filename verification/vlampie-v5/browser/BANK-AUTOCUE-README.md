# Vaste V22-bank en autocue

Drie gerichte browserproeven geslaagd in 14,8 seconden: autocue op 1024 en 390 pixels plus de echte vaste bank. Zie `bank-autocue-playwright.log`.

De autocueproeven bedienen de echte tekstgrootte, spiegeling en schuifsnelheid, meten een bewegende browser-scrollpositie en injecteren daarna een expliciete lokale HTTP503 op de profielverbinding. Schuiven stopt, de knop vergrendelt en herladen herstelt alleen de leesvoorkeuren. De volledige speladministratie blijft bytegelijk en er zijn geen schrijfverzoeken. Screenshots en verzoeklijsten staan in `autocue-tools-1024.*` en `autocue-tools-390.*`.

De bankproef zoekt en filtert in de servercatalogus van 155 echte meegeleverde assets, bewaart een favoriet en importeert het Welkom-MP3-fragment via de bestaande beveiligde media-PUT. De browser decodeert daadwerkelijk het originele MP3-bestand en de afspeelklok loopt; er wordt geen audiobestand gegenereerd. Na herladen zijn favoriet en dezelfde immutable asset nog aanwezig. Er ontstaat geen showcueswachtrij, programmawissel of automatische playback. `fixed-v22-bank.json/png` bevat bewijs zonder geheimen. De browser was gedempt: fysieke hoorbaarheid is niet getest.

De afzonderlijke servergroep `tests/check-vlampie-v5-bank.mjs` bevat drie geslaagde proeven. Alle 155 bestanden zijn op lengte, SHA256 en daadwerkelijke ondersteunde mediaheader gecontroleerd. De catalogus bestaat uit 108 stemmen, 14 muziekbestanden, 14 effecten, 18 beelden en één video, totaal 6.753.294 bytes. De reproduceerbare importgenerator heeft op het meegeleverde bronpakket bovendien bytegelijkheid bevestigd. De normale beschermde media-upload is met echte MP3-, WebP- en WebM-bytes en herhaalde import uitgevoerd. De 50-bestandenlimiet blijft gelden; GET geeft geen speel- of schrijfbevoegdheid.

```sh
node tests/check-vlampie-v5-bank.mjs
BROWSER_BASE_URL=http://127.0.0.1:4175 node_modules/.bin/playwright test tests/browser/vlampie-v5.spec.mjs --grep 'autocue .*px|actual 155-file' --workers=1 --output=.local/vlampie-v5-bank-autocue-browser --reporter=line
```
