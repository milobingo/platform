# Onafhankelijke Preview in Vlampie V5.1

Deze wijziging betreft uitsluitend de twee nieuwe, verborgen V5.1-stagingfixtures die zijn vastgelegd in `server/vlampie-v51-policy.js`. De beschermde, aflopende V5-uitzendbinding blijft verplicht. De oorspronkelijke technische shows, R1–R4, normale Milo-shows en productie krijgen deze monitor niet.

## Bediening

Open in de bestaande Vlampie-regie de 3D-voorbereiding. Preview toont het onafhankelijke voorbereide cameraspoor; Programma blijft de bestaande videomonitor van de werkelijke uitzendroom. Een voorbereid shot neemt de programmabron niet over. Gebruik de bestaande TAKE met afzonderlijke native toepassing en uitvoerbevestiging.

De Preview-monitor ontvangt 640 × 360 JPEG-beelden, maximaal vier per seconde, zonder audiotrack. Dit is een bewegende monitor met een lagere beeldfrequentie dan de 720p30-programma-uitzending. Twee werkelijk door de browser gedecodeerde, oplopende frames zijn nodig voor de melding ‘Bewegende preview’. Ontvangst op de server is geen scherm-, camera- of uitzendbevestiging.

Een beeld ouder dan 500 ms, een veranderd voorbereid shot, een gewijzigd epoch of een achterhaalde toegepaste versie wordt niet als actueel getoond. Bij onderbreking blijft het laatst gedecodeerde beeld zichtbaar met ‘Preview stilgezet’. ‘Preview opnieuw verbinden’ vernieuwt uitsluitend de geautoriseerde GET-verbinding van dezelfde show. Het neemt geen producercontrole of audio over, wijzigt geen programma en geeft geen spelblokkade vrij.

## Transport en grenzen

1. De bestaande native adapter/sidecar gebruikt dezelfde seriële upstream en dezelfde oplopende aanvraagvolgorde als poll, heartbeat en ACK. De optionele `previewDirectory` wijst naar de private JPEG-export naast de native IPC-map. Er komt geen nieuwe openbare RunPod-poort of eigenaarssessie bij.
2. `POST /api/studio-3d/engine?preview=1` gebruikt het bestaande showgebonden engine-Bearertoken. De server controleert omgeving, grant, verloop, generatie, producer, echte spelcontroller, machine en recente engine-heartbeat vóór het lezen van de body en opnieuw na het lezen. Een compositor-grant voldoet niet.
3. Het bericht is beperkt tot 350 KiB JSON en 250 KiB JPEG. De echte JPEG-SOF-afmetingen moeten 640 × 360 kleurenpixels zijn. Frame-identiteit, native module-SHA256, epoch, toegepaste spel-/studioversie, camera, capture-ID en framevolgorde zijn expliciet. De native capturetijd mag maximaal 500 ms oud en 100 ms in de toekomst zijn. De server accepteert maximaal acht uploads per seconde; de huidige adapter/UI gebruiken maximaal vier.
4. Eén beeld per show/grant/generatie/machine blijft tijdelijk in RAM, maximaal vier scopes en maximaal vijf seconden. Een captureherstart kan een recent gepensioneerde capture niet terughalen. De route schrijft geen game, producerlease, engine-heartbeat, camerastand, ACK, audio-eigenaar of outputrevisie. Een procesherstart begint met ‘Wachten op onafhankelijke preview’.
5. `GET /api/studio-3d?game=<uuid>&preview=1` vereist de bestaande beheerrol én eigendom van die show. Spelers, vreemde organisatoren, openbare outputpagina’s en engine-/outputcredentials krijgen daarmee geen leesrecht. Antwoorden zijn `private, no-store`; tokens, hashes van grants, gastcontext en gereserveerde nummers ontbreken.
6. De browser gebruikt uitsluitend dezelfde origin en GET. Hij maakt geen WebRTC-verbinding, audiocontext of microfoontoegang. Een `<img>`-load met gecontroleerde natuurlijke afmetingen bevestigt decode. Slechte JPEG-bytes kunnen nooit een positieve weergavemelding opleveren.

## Herhaalbare controles

Gebruik de projectversie van Node (24.18.0):

```sh
node --test tests/vlampie-v51-preview.test.mjs tests/studio-3d-server.mjs
BROWSER_BASE_URL=http://127.0.0.1:4199 node node_modules/@playwright/test/cli.js test tests/browser/vlampie-v51-preview.spec.mjs --reporter=line
```

De browserproef onderschept de volledige lokale testpagina en API met expliciet synthetische JPEG-fixtures; er is geen dienst op poort 4199 of externe verbinding nodig. De Node-proef gebruikt de echte handlers, SQLite, bestaande grantverificatie en geldige JPEG-bytes. Hij vergelijkt de volledige game-/outputrijen vóór en na uploads/GETs, controleert intrekken tijdens de body, oude generaties, vreemde rollen/omgeving, herhaling, grenzen, leeftijd en normale pollvolgorde.

Lokaal zijn 42/42 Node-controles en 10/10 Chromium-controles geslaagd. Browserbewijs en screenshots staan in `verification/vlampie-v51/preview-browser/`. De getoonde beelden zijn synthetisch en bewijzen geen Unreal-rendering of uitzending. De onafhankelijke native SceneCapture, werkelijke GPU-belasting, Preview/Program-camera-isolatie, geautoriseerde staging-upload en fysieke OBS-uitvoer worden afzonderlijk in de V5.1-runtimeproef gemeten. Een lokale test meldt die proeven niet als uitgevoerd.
