# V5.1 — koude en warme native naproef

Deze voorbereide proef draait pas nadat de volledige besloten stagingrepetitie
veilig is afgerond, de bestaande uitzendroute op2D staat en de uitvoerder de
native runtime heeft vrijgegeven. Er wordt niets automatisch ingepland of
gestopt. Een bestaande eigen renderer blokkeert de proef. Andere projecten,
processen, grants, shows en oorspronkelijke bestanden worden niet gewijzigd.

De proef is lokale file-IPC met fictieve geometrie. Hij gebruikt geen platform-,
provider- of gezins-API, officiële uitslag of geluid. Hij is geen OBS-,
uitzendontvangst- of GPT-Live-proef. De echte stagingrepetitie blijft daarvoor
het afzonderlijke bewijs.

## Gepinde gekozen combinatie

| Onderdeel | SHA-256 |
| --- | --- |
| B5-native module | `08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6` |
| Oorspronkelijke A-Content plus zeepbelmateriaal,468 bestanden | `71b2cd54b8a38c27d9bd6574fe7186a7917d2b8d8975664c7afd98831bebefc0` |
| Queue32-plugin | `7e5fa0e603e86656dab4034a26cf4371b145c509f274712a6e56c5df28a58a5b` |
| Private shader32-manifest | `d0f10a9f534701af162978a29248c2137633383806672245b88dc23f6794b3b8` |
| Oorspronkelijk490-bestandenmanifest, werkelijke bestandsbytes | `625654d7d2f1a75fada3850399bb095a7bfd8847b094af8402e9d066d98ae2c4` |
| Postshow-diagnosescript | `1ed2fd93dbb17426901e04491c8b5bf6f31b80098611b7555d9444656444652c` |

Engine: Unreal5.9 Preview2,CL60738873; GPU: de bestaande RTX PRO4000Blackwell.
De renderer heeft dezelfde limiet60fps en beide onafhankelijke captures30fps
als variant C. Er worden geen schaduwgroepen uitgezet en geen waarschuwingen
verborgen. Alleen de eerder beschreven queuefactor2→32 is van toepassing.

De config staat in `scripts/vlampie-v51/video-postshow-native-config.json`.
Op de Pod zijn config, preflight en de afzonderlijke diagnosescriptkopie
voorbereid onder `/tmp/vlampie-v51-native-20261216/tools/postshow/`,
mode0700/0600,UID1000. De bestaande live tools, IPC en runtime zijn niet vervangen.
Het diagnosescript kreeg uitsluitend één extra expliciet toegestaan cachepad
voor deze koude→warme proef; geen willekeurig nieuw pad wordt geaccepteerd.

## Alleen lezen: preflight

```bash
runuser -u ubuntu -- python3 \
  /tmp/vlampie-v51-native-20261216/tools/postshow/video-postshow-native-preflight.py \
  --config /tmp/vlampie-v51-native-20261216/tools/postshow/video-postshow-native-config.json \
  --profile cold
```

Deze preflight start **geen** renderer of ander proces en voert geen GPU-proef
uit. Hij controleert de echte module plus29 bronnen,468 Content-files, de
plugin plus3 bronnen, alle40 private én geïnstalleerde shaders, de exact
toegestane queuewijziging, het engine-CL en alle490 oorspronkelijke bestanden.
Hij weigert symlinks of afwijkende bytes. Hij print het exacte vervolgcommando
en benoemt blokkerende actieve native PID's of een bestaande bewijsmap.

Tijdens de huidige fullshowvoorbereiding is deze read-only preflight werkelijk
uitgevoerd: alle pins en490 oorspronkelijke bestanden kwamen overeen.
`canRunAfterFullShowRelease:false`, actieve nativePID218852, dus niets gestart.
Het uiteindelijke starten vereist óók dat de volledige repetitie is vrijgegeven;
alleen een afwezige renderer is geen aanwijzing om een lopende show te belasten.

## Na vrijgave: koud

```bash
runuser -u ubuntu -- python3 \
  /tmp/vlampie-v51-native-20261216/tools/postshow/video-native-diagnostic.py \
  --runtime /tmp/vlampie-v51-video-B5-original-A-queue32-cold-grand-case82-20261216 \
  --native-project /tmp/vlampie-v51-native-20261216/project \
  --cold --preview --full-grand --case82 \
  --render-fps 60 --shadow-queue --execute-local-only
```

De runtime moet nog ontbreken; zijn eigen DDC start leeg. Het diagnosescript
controleert opnieuw dat geen eigen native renderer actief is voordat hij iets
aanmaakt. Hij geeft zijn eigen renderer na afloop alleen een normale SIGTERM;
een niet gestopte renderer blijft als open herstelpunt gelogd. Geen forcekill
en geen acties tegen andere processen. Reken op circa9–15minuten, afhankelijk
van koude shader-/PSO-opbouw; het script begrenst zijn eigen levensduur.

### Alleen bij een open eigen postshow-cleanup

De normale diagnose gebruikt zijn eigen `Popen`-kind en verstuurt hoogstens een
normale SIGTERM. Er zijn geen `killall`, procesnaam-, groep- of forcekill-acties.
Voor een achtergebleven **eigen koude of warme naproef** is daarnaast lokaal
`scripts/vlampie-v51/video-postshow-native-cleanup.py` voorbereid. Deze nieuwe
helper is niet naar de actieve Podtools geüpload en niet uitgevoerd. Kopieer en
controleer hem pas bij de afzonderlijke naproef; de huidige runtime blijft
ongemoeid.

De standaardactie inspecteert alleen. De helper accepteert uitsluitend de twee
exacte koude/warme runtimepaden uit dit document, hun eigen private
`intent.json`, UID1000, de B5-build, het werkelijke Unreal-executablepad en exact
dezelfde argv met hun eigen IPC-, Program- en Previewpaden. De live
stagingruntime kan niet worden geselecteerd.

```bash
runuser -u ubuntu -- python3 \
  /tmp/vlampie-v51-native-20261216/tools/postshow/video-postshow-native-cleanup.py \
  --profile cold
```

Een handmatige SIGTERM vereist daarna de zojuist geïnspecteerde
`identitySha256`, die PID, Linux-startticks, commandohash en runtime bindt:

```bash
runuser -u ubuntu -- python3 \
  /tmp/vlampie-v51-native-20261216/tools/postshow/video-postshow-native-cleanup.py \
  --profile cold --sigterm-own <exacte-identitySha256-uit-de-inspectie>
```

Er wordt een Linux-pidfd geopend en de volledige identiteit wordt opnieuw
gecontroleerd vóór signalering. PID-hergebruik of een andere argv weigert de
actie. De helper signaleert uitsluitend deze pidfd met SIGTERM, wacht maximaal
45s en meldt een open herstelpunt als het proces blijft draaien. Er is geen
SIGKILL of PID-only terugval. Voor de warme naproef geldt uitsluitend
`--profile warm`. Dit is geen commando om de actieve stagingrenderer vrij te
maken. Zes gerichte tests toetsen deze grenzen zonder een proces te signaleren.

## Vervolgens warm, uit exact die koude cache

Voer de preflight opnieuw uit met `--profile warm`. Hij accepteert de cache pas
als de precieze koude B5/queue32/Preview-proef daadwerkelijk is voltooid.

```bash
runuser -u ubuntu -- python3 \
  /tmp/vlampie-v51-native-20261216/tools/postshow/video-native-diagnostic.py \
  --runtime /tmp/vlampie-v51-video-B5-original-A-queue32-warm-grand-case82-20261216 \
  --native-project /tmp/vlampie-v51-native-20261216/project \
  --preview --full-grand --case82 --render-fps 60 --shadow-queue \
  --cache-seed /tmp/vlampie-v51-video-B5-original-A-queue32-cold-grand-case82-20261216/ddc \
  --execute-local-only
```

Dit kopieert uitsluitend de zojuist opgebouwde koude DDC naar een nieuwe warme
runtime. De oude C-caches, A2/Nanite-proeven en eerste officiële Plingo blijven
behouden. Voor beide reeksen worden echte source-JSONL, foto's met framemetadata,
native receipts, logs, meetduren, bronsequences en drop-/intervalcounters bewaard.

## Nog te sluiten acceptaties

| Controle | Uitvoering en bewijs |
| --- | --- |
| Koude lege studio |30s werkelijk voltooide Program- én Previewframes; warningaantal, intervals en zichtbaar premium decor vastleggen. |
| Warme lege studio |Dezelfde30s met alleen de hierboven opgebouwde cache; geen metadataframerate als prestatiebewijs. |
| Volledige Grand-camera's |Natuurlijke opening30s, intro45s en finale20s, plus eindvenster; de eerste en laatste daadwerkelijke camera-/framereceipt bewaren. |
| Onafhankelijke Preview |20s Grand-preview beweegt, terwijl Program-wide/FOV64 en het viewtarget intact blijven; beide capture-ID's, beelden en werkelijke frequenties rapporteren. |
| Dezelfde Gouden Koffer |De bewaarde fictieve82s-geometrie, werkelijke frame2459/2460 en zichtbare spelmeshes controleren; geen nieuwe loting of officiële uitslag. |
| VSM en kwaliteit |0 queueoverflows nastreven in beide complete reeksen. Echte logregels behouden;336 oorspronkelijke zichtbare casters/4 schaduwlichten en ongewijzigde A-assets vergelijken. |
| Prestaties met Preview |Unieke voltooide bronframes/s, werkelijke meetduur, p50/p95/p99/max interval en droppedframes per fase rapporteren. Een30fps-instelling is geen geslaagde30fps-proef. |
| Haperingen/herstel |Nieuwe grootste bronafstand én de reeds gemeten282/307ms herstelafstand eerlijk vermelden; een normaal82s-resultaat met max90ms sluit herstelhaperingen niet uit. |
| Native toepassing versus uitzending |Deze lokale proef blijft `programmeReceived:false`, `audio:false`, `officialServerResult:false`; echte ontvanger-, audio-, OBS- en Cast-acceptaties blijven apart. |

De preparatie is gecontroleerd met5 nieuwe postshow-guardtests, de bestaande
13 native-videotests en4 full-resource-tests. Geen koude of warme naproef wordt
als uitgevoerd gemeld voordat zijn daadwerkelijke eindrapport en beelden bestaan.

## Werkelijk uitgevoerd: 16 december, 14:28–14:48 UTC

Na de normale platformafsluiting van R1 zijn uitsluitend de zes exact
geïdentificeerde eigen oude native-/brughelpers met pidfd/SIGTERM gestopt.
UID, PID, startticks en commandohash zijn onmiddellijk vóór signalering opnieuw
gecontroleerd; alle zes waren daarna daadwerkelijk weg. Er was geen forcekill,
procesgroepsactie of wijziging aan root-owned programma-/telemetrieprocessen.
Het auditbewijs staat in
`verification/vlampie-v51/native/r1-native-runtime-cleanup.json`.

Beide hierboven vastgelegde commando's zijn vervolgens echt uitgevoerd op
dezelfde B5-module, oorspronkelijke A-assets en queue32-plugin. Koud begon
om14:28:04, warm om14:39:41. De warme proef kopieerde uitsluitend de zojuist
afgesloten koude DDC. Beide proeven eindigden normaal; hun nativeprocessen
zijn daadwerkelijk verdwenen. Er is geen R2-show, grant, API, audio of officiële
uitslag gebruikt. De oorspronkelijke490 bestanden én alle native-/content-/
plugin-/shaderpins zijn na afloop opnieuw gecontroleerd en ongewijzigd.

Het volledige samenvattende bewijs staat in
`verification/vlampie-v51/native/08493698-postshow-cold-warm-summary.json`.
Ruwe stages, echte receipts, framemetadata, logboeken, resources en beelden
staan in `postshow-cold/` en `postshow-warm/` daarnaast. De bewaarde
capture-JSONL op RunPod is via SHA-256 aan het rapport gekoppeld.

| Fase | Koud Program / Preview, waargenomen voltooide fps | Warm Program / Preview, waargenomen voltooide fps |
| --- | --- | --- |
| Lege studio30s |26,708 /26,604 |28,524 /29,322 |
| Onafhankelijke Preview20s |11,996 /11,971 |29,912 /29,960 |
| Grand-opening30s plus eindvenster |23,131 /23,142 |29,524 /29,696 |
| Grand-intro45s plus eindvenster |29,838 /29,772 |29,732 /29,903 |
| Grand-finale20s plus eindvenster |29,721 /29,832 |29,909 /29,860 |
| Case82s plus eindvenster |29,788 /29,659 |29,872 /29,805 |

Alle drie Grand-bewegingen bereikten in **beide** reeksen hun natuurlijke
native-eindstatus `finished`, met exact30000,45000 en20000ms. Beide Case-proeven
bereikten werkelijk frame2459/2460 met `finalFrameApplied:true`, één
geometrieopbouw en zichtbare spelmeshes tijdens het middendeel. Het zijn
dezelfde fictieve lokale geometrie en bestaande winnaarindex; er is geen nieuwe
officiële selectie of onthulling uitgevoerd.

De onafhankelijke Preview gebruikte zijn eigen640×360-capture-ID en werkelijk
veranderende camera-/FOV-/positiereceipts. Program behield zijn wide-camera,
FOV64 en viewtarget. De bestaande lichte wide-sway blijft toegestaan; het
Program-beeld is dus niet kunstmatig bevroren om onafhankelijkheid te claimen.
In de warme20s-proef waren de grootste waargenomen captureafstanden62ms
voor Program en61ms voor Preview. Dit is nativebewijs, geen bewijs dat een
browser of OBS deze frames daadwerkelijk heeft getoond.

Beide volledige reeksen hebben **nul gelogde VSM-queueoverflows**. De originele
inventory bleef336 zichtbare static-shadowcasters en vier schaduwgevende
RectLights, met dezelfde flagshash en nul door de diagnose gewijzigde componenten.
De premium A-materialen en aanwezige schaduwen zijn visueel gecontroleerd.
Er zijn geen waarschuwingen onderdrukt en geen schaduwgroepen uitgezet.

De koude start is nadrukkelijk **geen directe kwaliteits-/30fps-pass**. Het
eerste daadwerkelijk waargenomen voltooide bronframe kwam na426,707s en de
eerste foto's bevatten `Preparing Shaders`, onvolledige materialen en duidelijke
PSO-/shaderhaperingen. Die negatieve foto's zijn bewaard. De warme kopie gaf
zijn eerste waargenomen voltooide bronframe na245,634s zonder ontbrekende
cached shadermaps. Ook warm vond bij het eerste viewportbeeld PSO-opbouw plaats:
de initiële30s bevatten een896ms Program-gap. De latere warme Case82 had een
maximale waargenomen afstand104ms; koud was dat299ms. Het eerdere282/307ms
restoreprobleem wordt hiermee niet als opgelost gemeld: deze twee naproeven
bevatten geen restore-incident.

De startmetingen tellen vanaf de werkelijke native-intent tot de capturetijd
van het eerste daadwerkelijk door de observer gelezen voltooide bronframe,
niet tot een verzonnen engine-readinesssignaal. Een read-only controle zag
tijdens warme module-initialisatie een mainthread in `request_wait_answer`
en een UE-installatie op `/workspace` via `fuse/mfs`. Dat ondersteunt
I/O-wachttijd als verklaring; het bewijst geen exclusieve bottleneck en is geen
gemeten startupversnelling door een gewijzigde engine-installatie.

`capture.sequence` wordt al bij GPU-readback-enqueue toegekend. Een latere
writerBusy-drop kan dus een sequence overslaan. **Sequenceverschil/tijd is een
readbackrequest-rate en geen telling voltooide pixels.** De tabel gebruikt
werkelijk gelezen unieke gepubliceerde frame-JSON's; een observer kan daarbij
frames missen. De raw sequence-, native-drop- en observerwaarden blijven los
beschikbaar. Geen van deze getallen bewijst30fps aan een RTC/HLS-ontvanger.

De resourcecurves meten alle threads van het nativeparentproces; aparte
ShaderCompileWorkers vallen buiten zijn CPU-telling. GPUwaarden gelden voor de
hele gedeelde GPU. De eerste111,619s koud en14,688s warm zijn niet door de
nieuwe resourceobserver bemonsterd; de precieze gaten staan in het rapport.

## Warme cache voor de nog uit te geven R2-koppeling

De afgesloten warme DDC telt1867 reguliere bestanden,225192159 bytes.
Zijn private volledige bestandmanifest staat op de Pod in
`/tmp/vlampie-v51-postshow-native-release-20261216/warm-ddc-manifest.json`,
SHA-256`4740dc4e8c3dc61ee66ed4557309bbe2f58b50f7ca06127682bbbb7d77f4c107`.
De bron is uitsluitend
`/tmp/vlampie-v51-video-B5-original-A-queue32-warm-grand-case82-20261216/ddc`.

Na de **werkelijke** nieuwe R2-metadata kan deze gesloten bron naar een nog
ontbrekende R2-`ddc` worden gekopieerd. Controleer het volledige manifest vóór
en na kopiëren, alle pins, eigen0700/0600-rechten, voldoende vrije ruimte,
afwezigheid van symlinks/hardlinks en van een actieve eigen renderer. Wijzig of
deel de broncache niet. Maak geen nieuwe generatie of expiry om de kopie mogelijk
te maken. De bestaande ongewijzigde v2-launcher gebruikt een reeds aanwezige
private DDC en hoeft hiervoor niet te worden aangepast.

Bij deze rapportage is de R2-DDC **niet** aangemaakt of gekopieerd. De cache
verkort aantoonbaar deze gemeten startup, maar is geen belofte van een directe
ready-status of een haperingsvrije eerste nieuwe PSO. De nieuwe integratieproef
moet de werkelijke start, nativeweergave en uitzendontvangst opnieuw controleren.
