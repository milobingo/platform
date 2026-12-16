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
