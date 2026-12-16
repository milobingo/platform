# V5.1: afzonderlijke R2-native- en brugbundel

De nieuwe volledige repetitie is uitsluitend show `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6`, marker `b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0`, op `https://milo-staging.dgwebservices.nl`. De runtime is `/tmp/vlampie-v51-staging-full-show-r2-20261216`. De bestaande volledige show, Plingo-proef, producer6, grants en geïmporteerde oude brugbestanden blijven behouden.

De gereedstaande bundel staat lokaal in `/home/codex/repos/milobingo/.local/v51-native-r2-bundle-v2-20261216` en op RunPod `4gfnut4nr5l0xr` in **`/tmp/vlampie-v51-native-r2-tools-v2-20261216`**. Hij start niets en bevat geen providergegevens of grants. De echte R2-engine-ID, producer-generatie en onveranderlijke vervaltijd waren bij deze voorbereiding nog niet uitgegeven. Daarom bevatten de sjablonen daarvoor expliciet `null`; ze kunnen niet als startconfiguratie worden gebruikt.

De eerste kandidaat blijft onaangeroerd op `/tmp/vlampie-v51-native-r2-tools-20261216`, manifestSHA `4c62eb6f81107f01c2213ff89ee1b3d6cab1ba29c065f484687860b69ab998cc`. **De definitieve v2** bevat ook de gedeelde `V51_CALL_MAGIC_VISUAL_MS`-import; zijn geometriebron en B5-binary zijn gelijk gebleven. De operator gebruikt uitsluitend de hieronder genoemde v2-paden en hashes.

## Uitgevoerd bewijs

Op 16 december 2026 om 14:14 UTC zijn de 38 bestanden, hashes en private bestandsrechten op de Pod gecontroleerd. De drie gebundelde Node-ingangen slagen afzonderlijk voor `node --check` met de aanwezige Node24.18.0. Poort18058 was vrij; de R2-runtime bestond nog niet. Dit is voorbereiding, geen draaiende R2-uitzending.

| Onderdeel | SHA-256 |
|---|---|
| Bundelmanifest | `5e4f32f1551b1ae06d9b58d644b9ccf68cf3ffdff3b550a78c29714e9c1ed55b` |
| Overgedragen archief, 438090 bytes | `ae39176b38397d73a8b8271d354a903463b718c9c4e39cd9557ee4356a99e6b1` |
| Nieuwe sidecar | `269456e061897e38045d41f9a3c828e2a8dab1f8c2d33a7f1c93d1545be5279a` |
| Nieuwe adapter met R2-herstel | `b000580096a9ca38d55475b3138a10b94d2c839a5863ce31a08d5a370b0323d6` |
| Nieuwe geometriewerker | `909ef573e917268e89ea60b14b94be36e4a0ec96b0ea709a485e52a7ac3f7b20` |
| Ongewijzigde B5-native-module | `08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6` |
| Oorspronkelijke A-renderassets, 468 bestanden | `71b2cd54b8a38c27d9bd6574fe7186a7917d2b8d8975664c7afd98831bebefc0` |
| Queue32-plugin | `7e5fa0e603e86656dab4034a26cf4371b145c509f274712a6e56c5df28a58a5b` |
| Private shadermanifest, 40 bestanden | `d0f10a9f534701af162978a29248c2137633383806672245b88dc23f6794b3b8` |

Om14:00UTC controleerde de afzonderlijke read-only native-preflight daadwerkelijk de B5-module en29bronbestanden,468renderassets,3pluginbronbestanden,40shaders inclusief uitsluitend de queuewijziging2→32, Unreal5.9Preview2 CL60738873 en alle **490 oorspronkelijke V22-projectbestanden**. Alles correspondeerde met de bestaande manifests. De oorspronkelijke fileset heeft compacte manifesthash `5971ccc3a7e0b7a4cd798e17d682994b5dbdbd5bfcc48a24d24a2f99ac530f00`. De bestaande nativePID218852 blokkeerde terecht een tweede renderer; er is geen renderer gestart of gestopt.

De bundel is reproduceerbaar vanaf de betreffende broncommit en actuele `native-heartbeat-recovery.mjs`:

```bash
python3 scripts/vlampie-v51/prepare-native-r2-bundle.py /een/nieuwe/private/bundelmap
python3 tests/vlampie-v51-native-r2-bundle.test.py -v
node --test tests/vlampie-v51-native-heartbeat-recovery.test.mjs tests/vlampie-v5-adapter.test.mjs
```

Gebruik een nieuwe canonieke map. Een bestaande map, gewijzigd bestand, symlink, afwijkende rechten, extra bestand of onveilig manifestpad wordt geweigerd. De geselecteerde Node-ingang is de enige CLI die na bundelen mag starten; de bestaande brugbuilder schakelt geïmporteerde CLI-mainblokken uit. De bundel neemt de gepinde V22-geometriebron mee; hij maakt geen eigen uitslag of audiomix.

## Starten nadat de echte R2-koppeling is uitgegeven

De operator moet eerst de vorige repetitie en opname expliciet vrijgeven. Geen onderstaande startopdracht is tijdens de bestaande opname uitgevoerd. De normale platformflow geeft daarna de nieuwe, showgebonden enginegrant en metadata uit. De engine-ID/generatie/expiry worden overgenomen uit die echte koppeling; de oude gen6-grant wordt niet gebruikt of verlengd.

Plaats als UID1000 private0700 runtime-,`private`-,`ipc`-,`capture`-,`xdg`-mappen en de echte0600 `private/session-metadata.json`. De aparte `private/engine-grant.txt` komt uitsluitend uit de normale enginekoppeling. De metadata moet het exacte R2-show-ID, marker, bestaande owner-ID, stagingorigin en B5-hash bevatten, met een actuele UUID-engine-ID, positieve generatie en nog maximaal vier uur geldigheid.

```bash
runuser -u ubuntu -- python3 /tmp/vlampie-v51-native-r2-tools-v2-20261216/prepare-native-r2-bundle.py /tmp/vlampie-v51-native-r2-tools-v2-20261216 --verify-bundle
runuser -u ubuntu -- python3 /tmp/vlampie-v51-native-r2-tools-v2-20261216/prepare-native-r2-bundle.py /tmp/vlampie-v51-native-r2-tools-v2-20261216 --materialize-issued
```

`--materialize-issued` leest alleen de reeds uitgegeven metadata en schrijft nieuwe `sidecar.json`, `adapter.json` en `geometry.json`. Hij schrijft geen metadata, grant, localtoken, journal of credentials, start geen proces en weigert een bestaande pairing/journal te overschrijven. De sidecar maakt bij zijn normale start zelf de private loopbacktoken. Controleer poort18058 opnieuw vlak voor starten.

De concrete ingangen, elk met een eigen nieuw log en procesidentiteit:

```bash
runuser -u ubuntu -- /tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node /tmp/vlampie-v51-native-r2-tools-v2-20261216/bridge/sidecar.mjs /tmp/vlampie-v51-staging-full-show-r2-20261216/private/sidecar.json
runuser -u ubuntu -- /tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node /tmp/vlampie-v51-native-r2-tools-v2-20261216/bridge/geometry-worker.mjs /tmp/vlampie-v51-staging-full-show-r2-20261216/private/geometry.json
runuser -u ubuntu -- bash /tmp/vlampie-v51-native-r2-tools-v2-20261216/Start-R2-Native.sh
runuser -u ubuntu -- /tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node /tmp/vlampie-v51-native-r2-tools-v2-20261216/bridge/adapter.mjs /tmp/vlampie-v51-staging-full-show-r2-20261216/private/adapter.json
runuser -u ubuntu -- python3 /tmp/vlampie-v51-native-r2-tools-v2-20261216/native/private-jpeg-capture-v51.py --runtime /tmp/vlampie-v51-staging-full-show-r2-20261216
runuser -u ubuntu -- python3 /tmp/vlampie-v51-native-r2-tools-v2-20261216/native/private-preview-jpeg-v51.py --runtime /tmp/vlampie-v51-staging-full-show-r2-20261216 --fps 8
```

Start deze langdurige processen via de bestaande procesbeheerder met aparte PID/startticks/argv-hashregistratie; bovenstaande opdrachten zijn ingangen, geen onbewaakte batch. `Start-R2-Native.sh` accepteert geen argumenten of runtimeoverrides en blijft aan de exacte B5/A/queue32-pins gebonden. Hij weigert een andere actieve platformrenderer. Een warme DDC-kopie mag pas na vrijgave van de oude renderer naar de nieuwe runtime worden gekopieerd; deel geen schrijfbare actieve cache tussen twee instanties. Als geen eigen DDC bestaat, gebruikt de bestaande launcher zijn expliciet gepinde seed en duurt opwarming langer.

Registreer het echte nieuwe nativePID/startticks voor `diagnostics/video-full-resource-sample.py --runtime <exactR2> --pid <actualPID> --start-ticks <actualTicks>`. De sampler gebruikt de nieuwe onveranderlijke metadata en geen gefingeerde generatie. De programma-uitzender, ontvanger, telemetrie en normale showrunner blijven de bestaande aparte eigenaarsroute volgen; deze bundel start geen tweede audio-outputclient en doet geen TAKE.

## Bounded heartbeat502-herstel

Het oude adapterproces was sinds12:58:54UTC gestopt op een HTTP502-heartbeat. Native, sidecar en JPEGhelpers leefden nog. Na afzonderlijke toestemming is alleen de ontbrekende, ongewijzigde oude adapter eenmaal herstart. Alle executable/config/metadata/journalhashes, UID/rechten, PID-afwezigheid en gen6-expiry zijn direct vooraf gecontroleerd. De nieuwe native sessie leverde daarna echte verse ACK's voor dezelfde59ballen, laatste73, result-hold en2D-bron, zonder reveal/audioreplay. Een onafhankelijk ownerGET bevestigde om13:57:04UTC `engine.connected=true` met een164ms oude heartbeat. Er was geen prepare, TAKE, hervatting of bronwissel. Dit was herstel van de oude proef, geen R2-start.

De nieuwe R2-adapter herstelt uitsluitend een **HTTP502 op heartbeat nadat al een geldige enginegrant is bevestigd**. De wachttijd is maximaal30seconden, met1/2/4seconden backoff. Tijdens wachten gebeurt geen nativeapply/commando/ACK/TAKE/reveal/audioreplay. De volgende echte snapshot herstelt de bevestigde stand met `recovery=true`, `reveal=null`, `replayAudio=false`, herstelde commando's en een neutrale eerste mondstand. De grant wordt voor retry en na de awaited netwerk-/nativehandelingen gecontroleerd.401/403, producer-/generatie409, resultaat-/ACK-fouten, onbekende eerste502, overschreden herstelperiode en verlopen grant stoppen onmiddellijk. Andere shows en de oude volledige fixture behouden hun bestaande gedrag.

Gericht6/6, samen met bestaande adaptertests45/45, geslaagd. Dit is protocolbewijs met expliciete simulator; echte R2-502-storing en herstelde uitzendframes blijven een afzonderlijke runtimeproef.

## Incidenten na de eerste zeven beslisspellen

De eerste zeven zijn Plingo, Race, Stack, Wheel, Case, Pusher en Midnight. De bestaande hookplaats `afterGoal: [{roundIndex:2,goalIndex:0,...}]` ligt er direct achter. Vereisten vóór ieder incident: officiële uitslag afgehandeld en bevestigd, geen pendingbal/meldvenster/resultaat/call-hold, bewuste handmatige pauze,2D-programma daadwerkelijk verified, verse ontvangervideobeelden en tijd voor herstel binnen de uitgegeven scope.

| Incident | Beschikbare route en ontbrekend uitvoerbewijs |
|---|---|
| Pauze/hervat | Bestaande gewone API-port; kort hervatten en opnieuw pauzeren vóór15seconden, met hetzelfde bord en geen extra bal. |
| Dubbel commando | Bestaande port verstuurt dezelfde duurzame camera-intent tweemaal; één native toepassing/geen nieuwe trekking aantonen. |
| Tweede tab/herladen | Bestaande read-only monitortab blokkeert alle writes. Dit bewijst geen herladen van de actieve producer. |
| Adapterherstart | Nieuwe eigen PID/startticks/argv-hash vastleggen, alleen die adapter stoppen, journal/sidecarsequence/localtoken behouden,10s oude nativeInstancelease respecteren en één keer dezelfde adapter starten. Verse snapshot/ACK zonder reveal/effect/audio, ongewijzigd bord en daadwerkelijke ontvangervideo vereisen. |
| Unrealverlies/herstart | Alleen het exact geregistreerde R2-nativeproces beëindigen nadat2D is bevestigd. Sidecar/adapter houden officiële holds in stand. Zelfde B5/pins/config herstarten, nieuwe capture-ID en volledig snapshot verifiëren; oude geometrie/effecten worden hersteld zonder opnieuw afspelen. Daarna bewuste nieuwe veilige TAKE en echte ontvangenframes testen. |
| Programmaverlies | Vereist een echte actie op alleen de geregistreerde R2-uitzender van de verantwoordelijke agent; nativeACK is geen uitzendbewijs. Serveroutputstale, onafhankelijke ontvangeruitval en herstel met één audio-eigenaar apart meten. Geen generieke procesnaamkill. |
| Netwerkverlies | Vereist de bestaande gecontroleerde eigen browser-/netwerkfoutpoort en echte uitval/herstel; geen aangenomen succes op basis van een browsercommando. |
| Producer-overname | Nog geen incidentnaam/poort in de huidige showrunner. Een echte tweede bevoegde regisseur moet expliciet via de normale UI overnemen. Oude generatie/enginegrant moet worden geweigerd. Nieuwe normale koppeling, nieuw journal met expliciet overdrachtscheckpoint en opnieuw bewezen2D-uitvoer zijn nodig. Een gen/client/instance die vastligt in een bestaand runnerjournal mag niet worden herschreven. |

De bestaande `faults[name]`-poort voor Unreal-, adapter- en programmaverlies moet echte strikt eigen proceshandelingen leveren; zonder zo'n poort blijft de proef geblokkeerd. `incident()` controleert ongewijzigde epoch/ronde/prijsstap/ballen/resultaten/boekjes en blijvende pauze. Maximaal vijf incidenten passen in één hook; een aparte veilige hook of expliciet checkpoint is nodig voor overige incidenten. Deze incidenten zijn bij het voorbereiden van deze bundel **niet uitgevoerd**.

De koude/warme lege-studio→volledigeGrand→Case82-proeven en de browser A–B–B–A-pixelreadbackvergelijking blijven aparte naproeven na vrijgave van de huidige opname. De reeds voorbereide commando's staan in `VLAMPIE-V51-NATIVE-NAPROEF.md` en `VLAMPIE-V51-PIXEL-READBACK-KANDIDAAT.md`. De actieve v4-programmabundel blijft tot die tijd ongewijzigd; CPU-componentwinst is geen bewijs voor30fps in de echte keten.

## Werkelijke R2-start, 16 december15:27–15:32UTC

Na de normale adoptie is uitsluitend de beperkte enginegrant en de exacte430bytes metadata via een eenmalige X25519/SHA256/AES256GCM-overdracht geplaatst. Plaintext is niet in toolargumenten of uitvoer terechtgekomen; de private transfersleutel is na succesvolle decryptie verwijderd. De werkelijke koppeling is engine `2753fe86-2f79-486c-9c9c-27622348528f`, generatie9, onveranderde expiry `1797448310363`. MetadataSHA is `0bfb9827fec322562d8fba4920c691a06f5b8025631ab94d56aa20d1075347df`.

De afgesloten warme naproef-DDC is daadwerkelijk naar het nieuwe R2-pad gekopieerd:1867bestanden/225192159bytes. Het bronmanifest `4740dc4e8c3dc61ee66ed4557309bbe2f58b50f7ca06127682bbbb7d77f4c107` is vóór en ná kopiëren volledig geverifieerd; de nieuwe kopie heeft dezelfde bestanden en hashes. De broncache is ongewijzigd. De read-only preflight bevestigde opnieuw490originele bestanden,29nativebronbestanden,468A-assets,3pluginbronbestanden en40private shaders.

Om15:27:33UTC startten uitsluitend de nieuwe sidecar227576, geometriewerker227588 en native227599 (startticks254795632; werkelijke native-commandSHA `9aa87c95b32c4da9aef484709e031ce956bd3788608c7c9ba5e9e633e3580020`). De launcher bleef ongewijzigd. De nieuwe programma-JPEGhelper227794 gebruikt de bestaande kwaliteit85 en cap30; de onafhankelijke preview-JPEGhelper227795 kwaliteit75/cap8. Deze caps zijn configuratie, geen bewijs van werkelijk ontvangen fps. Resourcesampler227796 schrijft elke vijf seconden proces-CPU/RSS en expliciet gedeeldeGPU-counters.

Pas na de echte EngineInit-/PRIVATE_VIDEO-logmarkers is adapter228058 eenmaal gestart (startticks254821655). Werkelijke IPC-ACK en beide afzonderlijke captureringen bevestigen dezelfde engine/generatie,2D-programma, lege voorbereidingsstand, `hold:'pause'`, `reveal:null`, `replayAudio:false` en uitsluitend de bestaande audio-eigenaar. De onafhankelijke preview heeft een andere capture-ID en meldt `programmeViewTargetUnchanged:true`. De programma-JPEGbron is `<R2>/capture-jpeg/frame.json`; de previewbron `<R2>/preview-jpeg/frame.json`. De startobserver stond bij inspectie nog terecht in de lege lobby: algemene native-observatie en preview-upload blijven UUID-epoch-strict tot de eerste normale ronde. Dit is geen bewijs van een reeds ontvangen 3D-uitzending of een zichtbare browserpreview.

Alleen eigen, automatisch gemaakte Pythonbytecode is naar de private audit verplaatst zodat de gepinde38bundelbestanden intact blijven; verdere Pythonhelpers gebruiken `-B`. Voor een toekomstige eigen nativeherstart moet `PYTHONDONTWRITEBYTECODE=1` al op de shelllauncher worden gezet (de uiteindelijke Unreal-omgeving/argv en de bron blijven gelijk). Een lege log van een voorbereidingsfout vóór spawn is apart bewaard. Er is geen dubbele renderer/adapter gestart en er is geen bestaand proces gestopt.

Gesanitiseerd werkelijk startbewijs: `verification/vlampie-v51/native/r2-native-start.json`. Het vermeldt0VSM-overflowwaarschuwingen op het meetmoment. De volledige repetitie, eind-tot-eindfps, audio, browserpreview en storingsproeven blijven eigen echte metingen; het startbewijs zet die niet op geslaagd. De koude/warme naproeven zijn inmiddels daadwerkelijk uitgevoerd en afzonderlijk gerapporteerd in `VLAMPIE-V51-NATIVE-NAPROEF.md`.

## Werkelijke read-only VPS-resourceobserver

Op16december15:42UTC is aanvullend één eigen SSH-observer gestart voor dezelfde R2-generatie9 en vaste expiry `1797448310363` (19:11:50.363UTC). Hij draait vanaf DEV met de bestaande SSH-config en alias `dg-nxttrack-01-admin`; er is geen remote bestand of dienstconfiguratie geplaatst. De remote stdin-code leest iedere10seconden alleen `/proc/stat`, `/proc/meminfo`, `/proc/net/dev` en `sudo -n docker stats --no-stream` voor exact `milo-media-staging-livekit-1`, `milo-media-staging-ingress-1` en `milo-media-staging-egress-1`. De PID-identiteit gebruikt aanvullend het eigen procself-register. De eerdere R1-berekeningen voor CPU/geheugen/netdev zijn hergebruikt; diens aanvullende Prometheus/nft/pressure/diskmetingen zijn bewust geen deel van deze proef.

De echte JSONL staat privé op DEV in `full-runtime-r2/host-samples.jsonl`, naast `host-samples-process.json` met PID,UID,startticks en commandoregelSHA van de lokale observer en diens eigen SSH-child. De eerste sample is gefsynct; daarna iedere3samples en bij afsluiten. De stream stopt uiterlijk op de vaste expiry en verlengt geen machtiging. Afsluiten kan uitsluitend via de exact geregistreerde eigen observer/SSH-processen; het helperproces handelt SIGTERM af en beëindigt alleen zijn eigen directe SSH-child, zonder geforceerde escalatie of procesnaamkill. Native, publisher en Podsampler worden niet geraakt.

De eerste echte sample bevestigde host `dg-nxttrack-01`,4CPU,8.122GB RAM waarvan4.272GB beschikbaar, en alle3containerstatistieken. CPU/RAM/netdev zijn echter **hele gedeeldeVPS-metingen**, inclusief andere projecten. DockerCPUpercentages gebruiken één-core-eenheden; nulNetIO in host-network containers bewijst geen afwezig media-verkeer. Afzonderlijke show- of TURN-attributie is hiermee niet gemeten.

Bron: `scripts/vlampie-v51/video-r2-host-observe.py` (2gerichte tests geslaagd). Gesanitiseerd startbewijs: `verification/vlampie-v51/rehearsal/r2-vps-resource-observer-start.json`. Er zijn geen providergegevens, service-, firewall- of systeemklokwijzigingen gebruikt.
