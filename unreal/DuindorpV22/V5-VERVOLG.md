# V22 V5 vervolg: native kwalificatie en besloten bewegend beeld

Deze overlay is een voortzetting naast de behouden module `773d0d76`. Het
originele project en de oorspronkelijke geometriegeneratoren blijven intact.
De bestaande engine is Unreal 5.9 Preview 2 CL60738873. Een module-ACK zegt
uitsluitend dat echte actors de opdracht hebben toegepast. OBS, WHIP, HLS en
televisies hebben afzonderlijke bewijzen nodig.

## Grand-camera's

De drie aanwezige V22-partituren zijn `grand-opening` (30 s), `grand-intro`
(45 s) en `grand-finale` (20 s). De posecurves komen uit `V22Camera.inl`, maar de
geïntegreerde bediening gebruikt geen `bPlaying`, standalone cuebestand, lokale
showklok of spelautoriteit. De server levert de duurzame move-ID en positie.

| Opdracht | Canonieke native payload | Gevolg |
| --- | --- | --- |
| `camera.move.prepare` | `move`, `moveId` | Alleen voorbereidingsmetadata; programma blijft staan |
| `camera.move.take` | `moveId`, `move`, `durationMs` | Exact de voorbereide move bewust op programma nemen |
| `camera.move.pause` | `moveId` | Huidige positie bevriezen |
| `camera.move.resume` | `moveId` | Dezelfde move bewust hervatten |
| `camera.move.cancel` | `moveId` | Stoppen en terugvallen op de bevestigde vaste camera |

`previewMove` en `cameraMove` in het snapshot herstellen metadata en positie.
Een verkeerde move-ID wordt afgewezen. Bij verlies, spelhold of herstel beweegt
het shot niet vanzelf verder. Herstellen start geen oude move opnieuw.
Voorbereiding heeft geen eigen bewegende previewfeed: het programma wordt wel
werkelijk gerenderd, de voorbereide move blijft herkenbare metadata.

## Resultaatbestanden

De native afspeler controleert formaat 13009, exact 30 fps en een exclusief einde:
`frameCount == (durationSeconds + 22) * 30`. Hij controleert ieder object en ieder
frame vóór actorallocatie, plus bestandsgrootte, CRC32 en SHA-256. Winnaar-ID,
unieke winnaarindex, deelnemersvolgorde, seed en speelduur zijn gebonden aan de
canonieke private opdracht. De fingerprint wordt opnieuw berekend met compacte
UTF-8-JSON in dezelfde expliciete veldvolgorde als Node.

Tijdens voorbereiding staan alle meshes al vóór registratie verborgen. Ook
`Advance(0)` mag ze niet zichtbaar maken. Alleen een vrijgegeven canoniek
resultaat én de passende presentatiecue kunnen de geometrie tonen. Een duplicaat
laadt geen nieuwe winnaar, cue, loting of geluid. Herstel gebruikt een eindstill.
De native module kan zeven bestandsformaten afspelen. De app adverteert een spel
pas na een afzonderlijk bron-, exporter- en modulegebonden geïntegreerd bewijs.

Elke native receipt bevat `controlProtocolVersion:3`, `resultProtocolVersion:1`,
de SHA-256 van het werkelijk geladen modulebestand en de feitelijke functie- en
movecatalogus. Een oud modulebestand kan geen nieuwe knoppen of spellen vrijgeven
door alleen een nieuwe Node-configuratie te lezen.

## Besloten 720p30-videobron

`Start-Private-Rehearsal.sh` is apart van de oude diagnostische launcher. Hij
controleert buildreceipt, bronbestanden, engine en private GLVND-bibliotheken.
Een nieuwe runtime heeft `ipc/`, `capture/` en `xdg/`, alle mode 0700.
`-VlampiePlatformProof` wordt hierbij niet gebruikt: screenshotreadbacks zijn
uitsluitend diagnostiek en geen bewegende feed.

De capture gebruikt drie asynchrone GPU-readbacks en maximaal één asynchrone
bestandswriter. Hij doet geen netwerk-, audio- of encoderwerk op de game- of
renderthread. Een achterblijvende afnemer veroorzaakt gemelde drops. Uitsluitend
het bestaande programma wordt geleverd: 1280×720 BGRA8/RGBA8, nominaal 30 fps,
zonder geluid. Vóór een geldige native-ACK en na verlopen binding komt geen
uitzendbaar frame beschikbaar.

`frame.json` beschrijft de laatste voltooide `frame-{0,1,2}.bgra` of `.rgba`.
De afnemer controleert metadata vóór én na lezen en laat verouderde frames vallen.
`capturedAt` is UTC Unix-milliseconden bij de GPU-copyopdracht; `writtenAt` is de
UTC-tijd bij de writer. `monotonicSeconds` is apart voor lokale intervallen.
De per-framebinding bevat show-ID, engine-ID, omgeving, producer-generatie,
epoch, werkelijk toegepaste versie, verloop en modulehash. De metadata wordt
met het specifieke GPU-slot meegenomen. `captureId` is een nieuwe UUID per native proces, met een eigen sequence.
Een bronwissel verandert deze identiteit niet. `sequence` en `droppedFrames` maken
werkelijke meting mogelijk. Deze directory is geen publieke HTTP-feed.

De launcher zet uitsluitend voor dit proces `r.DefaultBackBufferPixelFormat=0`,
`ForceRes` en `Windowed`. De eerste echte Vulkan-proef had wel actor-ACK's, maar
geen bruikbare raw capture. Met deze expliciete 8bit- en resolutieconfiguratie
leverde dezelfde gecontroleerde module werkelijk BGRA8 op 1280×720. Er zijn geen
globale driver-, engine- of projectinstellingen voor andere processen aangepast.

3D-programmaprojecties vereisen bovendien `-VlampiePrivateBroadcastV5` én het
serverenvelope `privateBroadcast`: versie, beperkte grant-ID, show-ID, engine-ID,
producer-generatie, modus `private-rehearsal` en verloop. De gewone V5-proef houdt
haar 2D-afscherming. Ook in de besloten proef blijft de bestaande platformmix de
enige audio-eigenaar. Native start nooit TTS, muziek of een gesprek.

De eerste echte Plingo-proef vond een integratiefout: het serverenvelope had
nog ruim drie uur geldigheid, terwijl de native guard maximaal twee uur
accepteert. De 3D-projectie werd daarom afgewezen en de laatste geldige
capture verliep. De adapter beperkt het doorgestuurde verloop nu tot de
bestaande native pakketduur van hoogstens tien seconden, nooit langer dan
het echte serverenvelope of de grant. De C++-beveiliging is behouden.
De officiële uitslag en het journal zijn behouden; na herstel verscheen
correct de eindstill op frame 2459 van 2460. De oorspronkelijke animatie
was niet door native bevestigd. Die eerste proef bewijst dus geen
animatie of duplicaat van een geaccepteerde startcue. Het afzonderlijke
[feitelijke herstelbewijs](../../verification/vlampie-v5-vervolg/2026-12-15/native/plingo-actual-expiry-recovery.json)
legt deze beperking vast. Een nieuwe, expliciete repetitie is nodig om
de ontbrekende animatieproef af te ronden.

## Herhalen

Bouw eerst de ongewijzigde engine met de nieuwe projectkopie via
`Build-PlatformStudio.sh`. Start daarna met de gecontroleerde module en een
nieuwe runtime:

```sh
bash unreal/DuindorpV22/Start-Private-Rehearsal.sh \
  /privé/V22-platform-proef /tmp/vlampie-nieuwe-besloten-proef \
  /tmp/vlampie-loader/deps/usr/lib/x86_64-linux-gnu --private-broadcast
```

`tests/native-protocol-rehearsal.py` gebruikt herkenbare fictieve gezinnen en
uitsluitend private file-IPC. Hij weigert een andere showbinding. Zijn bewijs
vermeldt `officialServerResult:false`: een echte staging-API-repetitie blijft
nodig. `--full-duration` meet de complete echte tijdlijn. Zonder die optie
controleert hij het verborgen begin, pauze, duplicaten en de herstelde eindstill.
Geef `--render-mode nullrhi` of `--render-mode gpu` mee om de gebruikte runtime
expliciet te registreren. Een GPU-runtime alleen bewijst nog geen ontvangen
uitzendbeeld. De exacte laatste V22-frame laat het podium bewust terugzakken;
de verwachte meshzichtbaarheid komt uit de originele sparse geometry-stream,
terwijl de officiële winnaar in het HUD blijft. Een eis dat er op de eindframe
altijd meshes zichtbaar zijn, zou de bestaande V22-tijdlijn onterecht afkeuren.

De bestaande 2D-uitvoer, spelregels, showstanden en privé-audiogrenzen blijven bij
de platformserver. Een bronwissel of camerabeweging start geen nieuwe ronde en
geen tweede audio-outputclient.

## Uitgevoerd native bewijs

De [buildreceipt](../../verification/vlampie-v5-vervolg/2026-12-15/native/build-receipt.json)
registreert de echte UE 5.9 Preview 2-build van 26 bronbestanden en module
`a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0`.
De [originele 490 bestanden en oude module](../../verification/vlampie-v5-vervolg/2026-12-15/native/originals-preservation-proof.json)
zijn zonder hashverschillen gecontroleerd. De nieuwe bron en binary zijn apart
bewaard in `Codex-V5-Rehearsal-20261215/vervolg-a6dc5105`; sleutels en grants
staan daar niet in.

De echte actor slaagde op NullRHI voor drie Grand-bewegingen en acht
geometriegevallen. Dezelfde actorproeven slaagden vervolgens met de definitieve
module in Vulkan: [Plingo minimum en maximum op volledige tijdlijn](../../verification/vlampie-v5-vervolg/2026-12-15/native/gpu-isolated-plingo-protocol-proof.json)
en [zes andere spellen met verborgen voorbereiding, pauze, duplicaten en eindherstel](../../verification/vlampie-v5-vervolg/2026-12-15/native/gpu-isolated-six-games-protocol-proof.json).
Na een echte procesherstart toonde de [herstelproef](../../verification/vlampie-v5-vervolg/2026-12-15/native/restart-recovery-proof.json)
uitsluitend de correcte laatste frame, hetzelfde bord en een nieuwe capture-ID.
Het [bekeken GPU-beeld](../../verification/vlampie-v5-vervolg/2026-12-15/native/isolated-recovery-view.jpg)
is een geïsoleerd fictief resultaat, geen officiële staginguitslag of ontvangen
uitzending.

De eerste capturepoging leverde geen frames. De procesgebonden 8bit- en
resolutieconfiguratie leverde daarna echte, correct gebonden BGRA8-frames. Een
[kort aflopend meetvenster](../../verification/vlampie-v5-vervolg/2026-12-15/native/capture-isolated-short-window.json)
bewees nog geen stabiele 30 fps. Die kwalificatie vereist een langer venster
met doorlopend geldige stagingmachtiging. Die langere
[native capturemeting](../../verification/vlampie-v5-vervolg/2026-12-15/native/capture-actual-qualification.json)
is inmiddels werkelijk uitgevoerd op de beschermde stagingfixture: 119,975
seconden, 3.597 waargenomen voltooide frames, 29,973 fps als ondergrens, twee
drops, p95-frameafstand 36 ms. Zij bewijst native GPU-capture; officiële
serveruitslagen, programmabevestiging, WHIP, HLS en fysieke OBS/tv-proeven blijven
afzonderlijk. De hoge not-ready-teller in die eerste meting omvat de lange
ongebonden wachttijd en is geen uitvalpercentage van het meetvenster.

## Echte stagingruntime aansluiten

De lege runtime voor deze vervolgproef is
`/tmp/vlampie-v5-staging-broadcast-20261215`; native PID 125818 werd met de
versiebeheerde launcher gestart. `ipc/` en `capture/` bevatten geen fictieve
binding. Start hem pas opnieuw nadat het eigen vorige proces aantoonbaar uit
staat; de launcher weigert een bestaande runtime. De private bronkopie staat in
`/tmp/vlampie-v5-vervolg-20261215/project` en de gecontroleerde geometriebron in
`/tmp/vlampie-v5-vervolg-20261215/source`.

Gebruik Node 24.18.0 uit
`/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node`, als `ubuntu`
(UID 1000). Hetzelfde account bezit de runtime en alle private bestanden. In
`tools/runtime-code-manifest.json` staan de negen werkelijk overgezette
runtimebestanden en hun hashes. Aanmelden/overnemen gebeurt alleen via de gewone
bevoegde stagingregie. De GPU-machine ontvangt uitsluitend de beperkte
enginegrant en de voor deze proef toegelaten media-grants, geen eigenaarcookie
of providersleutel.

Maak `private/` met mode 0700. De echte koppelrespons bepaalt `engineId`,
`generation` en verloop; gebruik geen verzonnen waarden. Alle configuratie- en
tokenbestanden zijn normale, eigen bestanden met mode 0600.

| Configuratie | Velden |
| --- | --- |
| `sidecar.json` | `origin` en `environment`: `https://milo-staging.dgwebservices.nl`; `gameId`: `e3a59cb6-f6f5-4a92-aad8-24561316915c`; `engineId`, `generation` uit de echte koppeling; `port`: 17858; `grantTokenFile`: private enginegrantbestand; `localTokenFile`: nog niet bestaand private lokaal-tokenbestand; `sequenceFile`: eigen private volgordebestand |
| `adapter.json` | Dezelfde `environment`, `gameId`, `engineId`, `generation`; `sidecarUrl`: `http://127.0.0.1:17858/bridge`; hetzelfde `localTokenFile`; eigen `journalFile`; `nativeDirectory`: runtime-`ipc/`; `pollMs`: 250; `nativeTimeoutMs`: 8000; `allowPrivatePreparation`: true; `allowPrivateBroadcast`: true; `resultArtifactDirectory`: runtime-`ipc/results`; `resultSourceDirectory`: bovenstaande gecontroleerde bronmap |
| `geometry.json` | `version`: 1; `profile`: `duindorp-v22`; `nativeDirectory`: runtime-`ipc/`; `sourceDirectory`: bovenstaande gecontroleerde bronmap |
| `receipt.json` | `version`: 1; `origin`, `gameId`, `engineId`, `generation` van dezelfde koppeling; actuele officiële `epoch`; `nativeBuildSha256`: volledige a6dc-modulehash uit de buildreceipt; `expiresAt`: werkelijk beperkt verloop als UTC-ms; `nativeDirectory`: runtime-`ipc/` |

Start eerst de sidecar (`tools/scripts/studio-3d/sidecar.mjs sidecar.json`), die
zelf het lokale token maakt, daarna de geometrieworker
(`tools/scripts/vlampie-v5/geometry-worker.mjs geometry.json`). Wacht vóór de
adapter op `V13 ONLINE` en start dan
`tools/scripts/vlampie-v5/adapter.mjs adapter.json`. Gebruik volledige private
configuratiepaden. De loopbackpoort moet vrij zijn; stop geen andere dienst om
haar vrij te maken.

De read-only sampler gebruikt
`tools/scripts/vlampie-v5/private-native-receipt.mjs sample receipt.json`.
Een envelope behoudt de oorspronkelijke ontvangsttijd. Het importeren op
staging mag die tijd niet vernieuwen. De sampler geeft alleen een gebonden,
vrijgegeven resultaat op 3D door en start geen sessie, show of uitspraak. Nieuwe
epochs vereisen de overeenkomstige actuele receiptconfiguratie. WHIP-ontvangst,
programma-TAKE en kijkerbeeld blijven afzonderlijke controles.

Voor Grand-bediening en verborgen voorbereiding gebruikt de generieke read-only
sampler `tests/sample-native-receipt.mjs receipt.json` dezelfde configuratie.
Die controleert tweemaal het actuele projectiebestand, de echte native sessie,
sequence, toegepaste versies, epoch, modulehash en maximaal twee seconden oude
bronbestanden. Het onveranderde receipt krijgt een hash en oorspronkelijke
bron-/projectietijden in het envelope. Anders dan de resultaatsampler vereist
hij geen vrijgegeven uitslag of actieve 3D-programmabron. Ook een Grand-ACK is
geen bewijs dat OBS of een kijker de camera al ontving. Het bestand op de
GPU-machine is `tools/sample-native-receipt.mjs`; uitvoeren als UID 1000 start
geen proces, sessie of spelactie en schrijft niets naar IPC.

De huidige koude UE-start duurt ongeveer zes minuten. De
[startupanalyse](../../verification/vlampie-v5-vervolg/2026-12-15/native/startup-timeline.json)
scheidt shaderinitialisatie, opnieuw gecompileerde engine-materialen, asset-
en distancefieldopbouw. In deze UE 5.9-versie bestaat `NoStores` niet als graph;
de gecontroleerde launcher viel daardoor terug op een geheugencache. Een
afzonderlijke FileSystem-cache kan bij een geplande herstart uitsluitend onder
de private runtime worden beproefd via het nieuwe `[DerivedDataCacheGraphs]`-
contract en `-DDC-NoDefaultGraph`. De bestaande `-DDC-ForceMemoryCache` is in de
enginebron uitsluitend een fallback wanneer alle graphs mislukken. Een cache-
optimalisatie is pas bewezen na een echte herstart, gecontroleerde cachehits
en gemeten starttijd; de warme stagingruntime wordt daarvoor niet tussentijds
onderbroken.

De launcher kan voor een later, bewust gepland herstel `--reuse-runtime`
meekrijgen, samen met `--private-broadcast`. Die optie bewaart IPC, resultaten
en capturegeschiedenis, controleert de bestaande echte stagingbinding en
weigert zolang een proces met precies die native IPC-directory nog actief is.
Hij stopt zelf geen proces. `--private-file-cache` kiest uitsluitend een
mode-0700 `ddc/` onder diezelfde runtime. De twee opties samen maken een
geplande herstart herhaalbaar; `native-start-<tijd>.json` legt de werkelijk
gekozen cacheargumenten vast. Een geheugencache blijft alleen de expliciete
noodfallback wanneer deze private graph niet kan worden aangemaakt.

`tests/restart-private-native.py --runtime <privé-runtime> --expected-pid <pid>`
automatiseert alleen een bewust aangevraagde UE-herstart op het officiële
eindframe, na bevestigde 2D-uitvoer en handmatige pauze. Hij controleert het
exacte eigen proces, de module, show, engine, generatie, epoch, sessie,
spelstand, uitslag en verse capture. De oude drie rawslots en metadata worden
privé bewaard. Alleen dat native proces ontvangt SIGTERM; de adapter,
sidecar, worker, programmabron en spelserver blijven ongemoeid. De launcher
gebruikt de private FileSystem-cache. De supervisor wacht maximaal tien
minuten op dezelfde officiële eindstill met een nieuwe capture-ID en dezelfde
adapter-sessie; een nieuwe startcue of veranderde spelstand telt niet als
herstel. Een gemiste proef wordt als mislukt vastgelegd, zonder winst,
showstatus of autorisatie aan te passen. De bijbehorende gerichte guards zijn
te controleren met `python3 -B -m unittest discover -s unreal/DuindorpV22/tests -p test_restart_private_native.py`.

De eerste echte UE-only herstart is
[uitgevoerd op het officiële Plingo-eindresultaat](../../verification/vlampie-v5-vervolg/2026-12-15/native/plingo-actual-native-restart.json).
Na 394,956 seconden verscheen dezelfde eindstill op frame 2459 van 2460,
met een nieuwe native capture-ID en dezelfde adapter-sessie, resultaat- en
geometriehash, ronde, 24 nummers en laatste nummer 66. Native audio bleef uit;
de herstelde cue was `restore`, zonder nieuwe trekking of startanimatie.
De oude rawslots zijn privé bewaard. Het proces gebruikte aantoonbaar de
beschrijfbare private cache (op dat moment 1.848 bestanden, circa 214 MiB).
Deze eerste start vulde de cache. De daaropvolgende
[warme UE-only herstart](../../verification/vlampie-v5-vervolg/2026-12-15/native/plingo-actual-native-warm-restart.json)
duurde 237,991 seconden, 39,74% korter. Hij behield opnieuw dezelfde eindstand,
adapter-sessie en uitslag zonder herhaalde animatie of audio. De warme log
bevat nul ontbrekende shadermaps en nul opnieuw gebouwde static meshes,
tegenover zeven en 72 bij de koude start. Een exact intern DDC-hitpercentage
wordt op dit logniveau niet vastgelegd. Programmaontvangst blijft afzonderlijk.

Een tweede read-only meting wacht op uitsluitend deze echte stagingbinding,
laat 30 seconden opwarmen en meet vervolgens 120 seconden capturemetadata. Zij
schrijft `capture-actual-qualification.json`; voor die meting wordt geen
fictieve payload geplaatst. Het resultaat hierboven is uitsluitend de native
cadans; mediaontvangst en belasting met de actieve encoder worden apart gemeten.
De herhaalbare read-only meter `tests/measure-private-capture.py` gebruikt
`--runtime <privé-runtime> --seconds 120 --warmup 30 --output <nieuw-bestand.json>`.
Hij telt fouten vóór en tijdens de meting apart, behoudt eerdere bewijzen en
weigert een procesherstart binnen één doorlopend meetvenster.

De ruwe frames blijven het native bewijs. Een eerste browsertransport via CDP
met telkens 3,7 MB rawdata bleek traag ondanks de gemeten native 30fps. Daarom
kan `tests/private-jpeg-capture.py --runtime <privé-runtime> --quality 85 --fps 30`
in dezelfde private omgeving een aparte `capture-jpeg/` leveren. Op de echte
GPU-machine is bestaande Pillow 11.0.0 met libjpeg-turbo gebruikt; er zijn geen
globale pakketten, enginebestanden of C++-modules aangepast. De helper leest
uitsluitend deze gebonden stagingfixture, controleert de echte native receipt,
leest rawmetadata vóór en na de pixels, codeert maximaal één actuele frame en
houdt geen wachtrij. Dezelfde native sequence bepaalt een van drie JPEG-slots.
Alle oorspronkelijke binding en tijden blijven behouden; `encodedAt`, `bytes`,
`encoding:jpeg`, `mediaType:image/jpeg`, `jpegQuality` en de SHA-256 van de
oorspronkelijke metadatabytes zijn aanvullend. Alleen het eigen JPEG-cachepad
wordt beschreven. Er is geen netwerk- of audio-uitvoer. De browser moet ook de
JPEG-metadata tweemaal lezen en mag een verouderde foto niet als nieuwe frame
bevestigen. `metrics.json` scheidt encodeertijd, overslagen en bronproblemen.

De JPEG-helper accepteert uitsluitend kwaliteit 65, 75 of 85 (standaard 85).
Na een echte 2D/manual-pause-check is alleen deze helper op kwaliteit 65
herstart. Het native proces, zijn capture-ID, de sidecar, spelstand en
audiobron bleven gelijk. Op die studiocamera werd de gemiddelde JPEG ongeveer
149 kB tegenover ongeveer 250 kB bij kwaliteit 85. Deze transportoptimalisatie
is geen bewijs voor een ontvangen 30fps-programmabeeld; dat wordt apart aan
de LiveKit-ontvanger gemeten. Het checkpoint staat in
`verification/vlampie-v5-vervolg/2026-12-15/native/actual-tool-lifecycle-checkpoint.json`.

Voor een officiële duplicaatproef moet de adapter vóór de eerste werkelijk
afgespeelde resultcue expliciet `allowDuplicateResultProbe:true` en het exacte
private requestpad hebben. Een gecontroleerde adapterherstart bewaart het
journal, wacht de bestaande sidecarlease van tien seconden af en verandert
geen native proces. De adapter legt de oorspronkelijke geaccepteerde
`mode:start`-cue en canonical/artifact-hashes vast. Een herstelde eindstill
met `mode:restore` telt niet als duplicaatproef.

`tests/duplicate-native-result.mjs inspect <generic-receipt.json>` controleert
de officiële winnaar, complete artifactintegriteit, het feitelijk bereikte
eindframe, exact dezelfde sessie/capture-ID, 2D-programma en handmatige pauze.
`request` schrijft uitsluitend één mode-0600 intentbestand; de adapter blijft
de enige schrijver van native pakketvolgorde en showcues. Een onzeker of
mislukt antwoord wordt nooit automatisch herhaald. `proof` accepteert alleen
het duurzaam toegepaste intent met exact hergebruikte startcue en onveranderd
eindframe. Een vorig request kan alleen na een exact overeenkomend toegepast
antwoord worden gearchiveerd voor de volgende aparte resultaatproef. Deze
hulpmiddelen genereren geen nieuwe uitslag, spelcommando of audio.

De aanvullende `tests/observe-native-rehearsal.py --runtime <privé-runtime>`
leest alleen de bestaande echte projectie, native receipt en capturemetadata.
Een eigen mode-0700 `native-observer/` bewaart mode-0600 JSONL-events bij een
overgang en eenmaal per seconde tijdens een resultaat. De controle bindt
show, engine, generatie, epoch, sessie, volgnummer, toegepaste versie en de
vastgezette modulehash; de native bron is maximaal twee seconden oud en de
bijbehorende GPU-capture maximaal 250 ms. Hidden load, echte pauze en een
nieuwe capture-ID na herstart blijven daardoor afzonderlijk controleerbaar.
`receiptFileSha256` betreft de exacte ontvangen bestandsbytes. Deze observer
is geen generieke ACK-pomp en de hash heet bewust anders dan de JavaScript-
canonieke `receiptSha256`. Het log bevat geen deelnemernamen, tickets,
providerkeys of tokens en claimt nooit programmaontvangst. Hij maakt geen
netwerkverbinding en schrijft geen native IPC of officiële spelstatus.

`Import-Private-Staging-Grants.mjs` verwerkt het afzonderlijke tijdelijke
RSA-3072/OAEP-SHA256 + AES-256-GCM-transport. Het envelope heeft uitsluitend
`version`, `alg`, `keyId`, `aad`, `wrappedKey`, `iv`, `tag` en `ciphertext`.
De AAD is exact `vlampie-v5-staging-private-broadcast:v1:<gameId>`;
de SPKI-SHA256 van deze tijdelijke sleutel is
`1cca41d1765683f44a4d78a042e4a0703bd3bb8d2bc4f740e407de35c0f3c738`.
Gebruik 32 willekeurige AES-bytes, een IV van 12 bytes en tag van 16 bytes;
alle vier binaire envelopevelden zijn standaard-base64. De plaintext bevat
dezelfde beperkte origin/show/engine/generatie/modulebinding, `createdAt`,
`expiresAt`, `purpose:vlampie-v5-staging-private-broadcast`, `version:1` en
uitsluitend `sessions.engine.token`, `sessions.publisher`, `sessions.output`,
`sessions.viewer` en `sessions.compositor`. De vier mediawaarden zijn de
oorspronkelijke beperkte API-responses. Er is geen eigenaarcookie of
providersleutel toegestaan.

Voer als UID 1000 uit:
`node Import-Private-Staging-Grants.mjs /private/envelope.json /private/key.pem`.
`--validate-only` controleert dezelfde authenticiteit, binding, actualiteit en
rolbeperking zonder bestanden of sessies te maken. De normale import schrijft
alleen de vijf beperkte sessiebestanden plus lokale configuratie in de
stagingruntime-`private/` en weigert bestaande doelen. Hij toont geen
inloggegevens en start geen proces. De privésleutel blijft in de private
overlaymap en wordt na intrekken van de proefmachtigingen verwijderd. Een
nieuwe sleutel vereist een nieuwe expliciete key-ID; hergebruik deze tijdelijke
sleutel niet voor een volgende productie-inrichting.

De native operators zijn beperkt tot de drie vaste records uit
`scripts/vlampie-v5/private-fixture-targets.mjs`: de oorspronkelijke proef
`e3a59cb6-f6f5-4a92-aad8-24561316915c`, de onafhankelijke proef
`c71bcd73-bc2b-4e05-b98a-34fc8b844a40` en de afzonderlijke Plingo-herhaalproef
`02704d1c-297c-473c-8765-0315e8a56f3d`. Hun runtimes zijn respectievelijk
`/tmp/vlampie-v5-staging-broadcast-20261215` en diezelfde naam met `-r2` of `-r3`.
De nieuwe proef hergebruikt geen oude kaarten, uitslagen, native binding,
adapterjournal of machtiging. De oorspronkelijke runtime en alle bewijzen
blijven behouden. De JSON- en Python-companion binden iedere show aan zijn
eigen runtime en hostmap; onbekende en gekruiste bindings worden geweigerd.
Deze allowlist verleent zelf geen toegang: alle routes vereisen nieuwe,
beperkte en geldige servermachtigingen. De modulehash blijft `a6dc5105…`.
De derde route is uitsluitend bedoeld voor één nieuwe officiële Plingo-uitslag
en een echte pauzeproef na de appcorrectie. Zij reset geen eerder resultaat.
Een sourcewijziging van de allowlist wijzigt geen database, stagingconfiguratie,
machtiging of actieve runtime. De lopende R2-proef houdt haar bestaande bundle.

Bouw de afzonderlijke native operators reproduceerbaar met
`node unreal/DuindorpV22/Build-Private-Native-Tools.mjs /private/output`.
De vier Node-CLI's worden inclusief de beperkte catalogus gebundeld. Kopieer
de Python-companion en `private-native-targets.json` naast de Pythonhelpers,
en behoud de relatieve `runtime-deps/dependency-manifest.json` voor de
launcher. `native-tools-build.json` legt alle gegenereerde hashes vast.
Deze build start geen proces of sessie en gebruikt geen netwerk. Nieuwe
runtimeprocessen worden pas gestart na ontvangst van hun eigen beperkte
showmachtigingen. De expliciete optie `--prepared-runtime` aanvaardt de
vooraf klaargezette eigen private mappen, tools en cache, maar vereist lege
IPC/capturemappen en verse beperkte sessiemetadata voor exact die show en
module. Deze optie kan niet samen met `--reuse-runtime` worden gebruikt;
herstel van een bestaande binding blijft een afzonderlijke gecontroleerde
route. Alleen de eerder opgebouwde eigen private DDC mag naar
de nieuwe private cache worden gekopieerd; globale caches blijven intact.

De aanvullende read-only meter
`python3 -B tests/observe-native-media.py --runtime <privé-runtime> --seconds 5400`
vergelijkt iedere seconde de ruwe GPU-frameklok met de JPEG-frameklok en
compressiemetingen. Hij accepteert uitsluitend de drie vaste runtimes,
UID 1000, private metadata en de juiste show/engine/generatie/module.
Verlopen of tijdens herstart achtergebleven frames worden niet doorgestuurd.
De looptijd eindigt uiterlijk bij het verlopen van de bestaande machtiging;
het log heeft een bovengrens van 8 MiB en blijft als 0600 in de eigen
`native-media-observer/`. De meter opent geen netwerk, schrijft geen IPC en
geeft geen bewijs dat beeld of geluid door de programmaontvanger aankomt.
Bereken voor een bewegingsproef de frameverschillen binnen hetzelfde
capture-ID en hetzelfde werkelijke animatievenster. Een totaalgemiddelde
inclusief koude start of een stilstaande eindfase is daarvoor niet geschikt.

Voor de afzonderlijke R3-herhaling kan de read-only bronmeter gedurende
maximaal vijf minuten echte voltooide native- en JPEG-metadata verzamelen:

```bash
python3 -B /tmp/vlampie-v5-r3-origin-observer-20261215-74f1e6e6/tools/observe-programme-origin.py \
  --runtime /tmp/vlampie-v5-staging-broadcast-20261215-r3 --seconds 240
```

Start deze meter pas bij de echte R3-binding en vóór het officiële
Plingo-moment. Hij leest uitsluitend eigen private metadata en de actuele
native projectie; hij encodeert geen beelden en schrijft geen IPC of API.
De genoemde afzonderlijke map bevat de werkelijk geteste R3-lezer
`74f1e6e6…`. De eerste lezer in de bewaarde oorspronkelijke R3-bundel
stopte op een tijdens atomic replace losgekoppelde inode; die bron en het
foutlog zijn behouden. De gecorrigeerde lezer gebruikt `O_NOFOLLOW`, een
geopende descriptor en inodevergelijking. Alleen vervanging, unlink en
`ENOENT` worden als ongecount leesmoment overgeslagen. Verkeerde eigenaar,
rechten, symlinks, hardlinks, payloadbinding en frameversheid blijven
weigeringen. De oorspronkelijke 500ms-framegrens is niet verruimd.
Een teller uit het ingestelde 30fps-profiel geldt niet als meting. De
verzameling telt alleen daadwerkelijk waargenomen unieke voltooide frames
van maximaal 500 ms oud. JPEG-herkomst wordt verbonden aan de hash van
het werkelijk geobserveerde ruwe metadata-bestand. Geconfigureerde fps,
enqueue-volgnummers, de programma-publicatie en externe ontvangst blijven
afzonderlijke signalen.

Leg de echte UTC-start en -eindtijd van het externe AV-meetvenster vast,
inclusief de onafhankelijk gemeten klokoffset naar de Pod. Analyseer daarna
hetzelfde bron-UTC-venster van minimaal zestig seconden:

```bash
python3 -B /tmp/vlampie-v5-r3-origin-observer-20261215-74f1e6e6/tools/observe-programme-origin.py \
  --analyse-events /private/events.jsonl \
  --window-start-ms <begin-in-bron-UTC-ms> --window-end-ms <einde-in-bron-UTC-ms>
```

`completed:true` betekent alleen dat de begrensde verzameling is geëindigd.
Het analyserapport moet daarnaast voldoende dekking aan beide uiteinden,
de werkelijke unieke framecadans en afzonderlijke aaneengesloten
`moving`, `paused` en `end-still`-segmenten tonen. `unclassified` blijft
onbekend; fase of ontbrekende frames worden niet ingevuld. Het rapport
claimt nooit dat een ontvanger het programma heeft afgespeeld. Herstart,
capture-/epochwissel, een andere showbinding of teruglopende broncounters
maken een gecombineerd meetvenster ongeldig.

De uitgevoerde R3-herhaling op app `b20c23a785c144cc70b06c87796078d62de621ab`
en native module `a6dc5105…` heeft afzonderlijke bewijzen voor
[verborgen voorbereiding, beweging en bevriezen](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-freeze.json),
[de oorspronkelijke start-ACK](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-start.json),
[de exacte dubbele startcue](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-duplicate.json)
en [herstel na alleen Unreal herstarten](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-restart.json).
Tijdens de echte UI-pauze bleef frame 386 gedurende 56,157 seconden staan,
terwijl GPU-capture doorliep. De normale 3D–2D–3D-bronwissel veranderde de
officiële uitslag, 24 nummers, laatste bal 62 en bestaande audio-eigenaar niet.
Na hervatten eindigde dezelfde presentatie op frame 2459 van 2460. De warme
herstart herstelde die eindstand zonder tweede startcue of lokaal geluid;
de adapter bleef draaien en behield zijn sessie. De gemeten tijd van de
nieuwe Unreal-processtart tot gecontroleerd eindherstel was 241,927 seconden.

Het [bewegende bronvenster van zestig seconden](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-moving-source60.json)
bevat 1798 werkelijk waargenomen voltooide GPU-frames (29,969 fps) en 1791
JPEG-frames (29,852 fps). Er is geen uitgevoerde externe bewegende
Plingo-proef aan dit venster gekoppeld. De afzonderlijke externe AV-proef
van het eindbeeld heeft [een passend bronvenster](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-endstill-av-source-windows.json).
Die metingen bewijzen geen 30 fps bij de ontvanger. Ongeclassificeerde
meetmomenten blijven in de rapporten zichtbaar. De native VSM-waarschuwing
is nog open; geen kandidaatinstelling of spelcapability is hiermee vrijgegeven.

De latere R3-Grand-introproef kreeg een upstream 409 vóór de TAKE en is
[als afzonderlijk transportincident bewaard](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-grand-transport-incident.json).
De adapter stopte, waarna de native capture bij de bestaande pakketexpiry
veilig ophield. De voorbereide beweging is niet gestart. De oorspronkelijke
upstreamfoutcode was toen niet bewaard en kan niet achteraf worden vastgesteld.
Een [bewuste, beperkte reconnect](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-grand-transport-reconnect.json)
van alleen de eigen sidecar en adapter herstelde dezelfde eindstand in 2D.
Unreal, regie, programma-audio, machtiging en journal bleven behouden.

Nieuwe sidecar-/adapterdiagnose geeft uitsluitend een vaste, statusgebonden
foutcode door, bijvoorbeeld `conflict`, `engine_sequence`, `grant_expired`
of `producer_control_changed`. Berichtteksten, providerwaarden en ruwe bodies
worden niet doorgestuurd. Deze wijziging voegt geen automatische retry toe;
na een geweigerde heartbeat of ACK stopt dezelfde adapter nog steeds en
herhaalt hij geen opdracht. De verworpen Grand-TAKE is niet opnieuw uitgevoerd.

De diagnoseversie registreerde later daadwerkelijk `409/code=conflict` op
een heartbeat. Hiervoor is [afzonderlijk beperkt herstel gebouwd en getest](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-cas-conflict-reconnect.json):
alleen heartbeat/poll mag drie actuele aanvragen doen met nieuwe monotone
volgnummers en wachttijden van 100, 200 en 400 ms. Alle pogingen samen
behouden de oorspronkelijke zes seconden aanvraagdeadline. Een verlopen
deadline of reeds waargenomen machtiging stopt vóór een nieuwe aanvraag.
ACK, presentatie, ingetrokken rechten, andere 409-codes en onbekende codes
blijven fataal en worden niet herhaald. Na een blijvend conflict stopt de
adapter. Dit verandert geen game-, cue-, machtigings- of uitzendstatus.
De uitgevoerde tweede reconnect gebruikte bron `9300178c…`; de latere extra
deadlinecontrole aan het begin van de retryloop is afzonderlijk lokaal getest.
Die twee bronversies blijven in het bewijs onderscheiden.

De definitieve versie `a63ad46f…` is later
[bewust geactiveerd met dezelfde bestaande koppeling](../../verification/vlampie-v5-vervolg/2026-12-15/native/r3-final-adapter-activation.json).
Na een adapterstop bewaart de sidecar de eerdere `nativeInstance` nog tien
seconden. Wacht bij een geplande adapterwissel minimaal elf seconden na
bevestigde processtop vóór de vervanger wordt gestart. Een eerdere start
wordt veilig geweigerd met `native_instance_busy`; die code heeft geen
automatische retry. Het bewaarde activatiebewijs onderscheidt zo'n eerste
weigering van de volgende bewuste start na de werkelijke leasewachttijd.
