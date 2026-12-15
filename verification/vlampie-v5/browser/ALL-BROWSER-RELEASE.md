# Browsercontrole op de definitieve standalonebuild

Gebruikte Next-build: `lZt5phbdMIjyElbOGD4gn`, de bevroren PR9-werkbron boven checkpoint `3ecc64de5b95e89b20ab36cdc3d203275b2134f2`. De standaard Playwright-webserver startte `.next/standalone`; er was geen externe ontwikkelserver ingesteld. Twee workers, echte headless Chromium, lokale fictieve fixtures en providerstubs; geen echte gezinnen, betaalde API-aanvragen of publieke uitzending.

De volledige run begon op 15 december 2026 om 02:20:56 UTC en duurde 304,6 seconden: **103 geslaagd, 2 gefaald, 0 overgeslagen, 0 flaky**. De twee programma-mediacases bereikten hun media-, decoder-, opname- en herstelasserties, maar faalden bij de afsluitende controle op onverwachte netwerkpaden: het testharnas kende de nieuw gemounte `/api/vlampie-v5/bank` nog niet. Dit is bewaard in `all-browser-release-initial.json` en `all-browser-release-initial.log`.

Na het toevoegen van de echte `handleVlampieV5Bank` aan uitsluitend dat testharnas zijn de twee betrokken cases opnieuw uitgevoerd, vanaf 02:26:42 UTC. Resultaat: **2 geslaagd in 10,2 seconden, 0 overgeslagen, 0 flaky**. Bewijs: `program-media-corrective.json` en `program-media-corrective.log`. Alle 105 unieke browsercases hebben daarmee een geslaagde uitslag; dit zijn één volledige run en één gerichte correctieve run, geen afzonderlijke volledige 105/105-run.

De volledige run omvatte de vijftien V5-workspacecases inclusief beide autocueformaten en de echte mediabank. De twee aanvullende programma-mediacases controleren daadwerkelijke WAV-decodering, bewuste TAKE, één bestaande AudioContext, hoorbare meetactiviteit en een opgenomen WebM, plus geen replay bij outputverlies en bewust herstel met een nieuwe playback-ID. De opname en schermbewijzen staan onder `program-media/`. Dit bewijst de browser-/serverkoppeling; fysieke OBS, WHIP, Chromecast en AirPlay zijn hiermee niet getest.

```sh
env -u BROWSER_BASE_URL pnpm test:browser
env -u BROWSER_BASE_URL pnpm test:browser tests/browser/vlampie-v5-program-media.spec.mjs
```
