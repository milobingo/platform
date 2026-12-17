# R2: gecontroleerde Unreal-uitval tijdens het achtste beslisspel

## Begrensde ontvangstmeting bij langdurig herstel

De ontvanger laat maximaal 240 seconden per `observe()`-venster toe. De werkelijk gemeten warme B5-start duurde 245,6 seconden; één ontvangstverzoek vanaf het begin van het onderbroken spel zou na zo'n herstel dus terecht worden geweigerd. De achtste-poort bewaart daarom vóór de native herstart de werkelijk ontvangen 3D-frames, positief PCM, recorder-ID en opnamestarttijd duurzaam als `preFaultReceived`. Na herstel meet hij afzonderlijk maximaal de laatste vijf seconden verse 2D als `postRecoveryReceived`, met dezelfde recorder-ID en opnamestarttijd. Het actuele RAW-prefix moet daarna bij diezelfde opname horen. Dit bewijst de onderbreking en de terugkeer; het claimt geen ononderbroken herstelbeeld en geen volledige achtste animatie. De 240-secondenlimiet blijft intact.

De echte lokale resultaatpoorttest simuleert 245.600 ms native herstel met de oorspronkelijke harde ontvangstlimiet. Negatieve tests weigeren ontbrekend/stil PCM, geschorste audiocontext, verkeerde bron, gewijzigde recorder en niet-actuele opnametracks. Dit zijn protocoltests met fictieve media; de werkelijke stagingstoring blijft afzonderlijk te meten.

Een andere, nog open crashherstelgrens: wanneer de resultaatpoort haar volledige `entry.evidence` al heeft opgeslagen maar het proces stopt vóór de bovenliggende goal-step-save, retourneert een nieuwe poging momenteel die historische `measuredAt`. De bovenliggende `finishMeasuredResult()` verlangt een meting vanaf zijn nieuwe aanroep en weigert die terecht als oud. Start geen cue, audio of uitslag opnieuw om dit te omzeilen. Een eventuele afzonderlijke herstelpoort moet uitsluitend de ongewijzigde officiële uitslag/epoch/winnaar, actuele geverifieerde 2D en het eerder ontvangen byteprefix opnieuw controleren en zowel `originalMeasuredAt` als een afzonderlijke revalidatietijd rapporteren. De huidige versheidseis is niet versoepeld.

## Voorbereide adapterkandidaat voor de afgesloten achtste fallback

Een tweede concrete herstelgrens zat in de adapter: na spel zeven en acht zijn twee geometrieën uit dezelfde ronde opgeslagen. Na de normale achtste 2D-fallback is de officiële uitslag bevestigd en niet meer native-presenterend. De adapter mocht dan terecht geen willekeurige historische geometrie selecteren, maar blokkeerde daardoor ook een gewone bord-/cameraherstelsnapshot na Unreal-uitval.

De afzonderlijke bronkandidaat `native-fallback-board-recovery.mjs` geldt uitsluitend voor de uitgegeven R2-show, generatie9 en oorspronkelijke afloop19:11:50.363UTC: ronde-index2/prijsstap-index1, bevestigde niet-presenterende Plingo, geen actieve tijdlijn of commando, pauze/2D en precies de twee verwachte geladen voorbereidingen (afgeronde midnight plus onderbroken Plingo). Hij herstelt alleen de actuele bordstand, camera en pauze. Hij verwijdert resultaat/winnaar, historische winnaarwand/caption, tijdlijn, onthulling, audio en effecten uit het nieuwe lokale renderpakket. Hij kiest en laadt geen geometrie, wijzigt geen historische voorbereiding en verstuurt geen presentatie-ACK. Ambigue actieve voorbereidingen blijven geweigerd.

De echte lokale adapterstap is met twee historische voorbereidingen, gesimuleerde native-uitval en gewijzigde capture-ID getest;51 adapter-/herstel-/diagnosetests slagen. De oude werkelijk geladen adapter werd offline exact gereproduceerd (99.346bytes,`4a2a311e…`); de afzonderlijke nieuwe kandidaat telt102.010bytes (`086a18df…`). Dit is bron- en protocolbewijs. De lopende adapter is niet vervangen en de werkelijke achtste uitval/herstelproef is hiermee nog niet uitgevoerd. De kandidaat kan alleen bij een later uitdrukkelijk gecontroleerde herstart met nieuwe procesidentiteit/pins worden gebruikt.

Dit is een afzonderlijke, expliciete storingsvariant voor de besloten R2-show `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6` (marker `b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0`). **De werkelijke storingsproef staat nog open.** De gerichte tests gebruiken herkenbare lokale fixtures, gemockte processen en lokale bestanden. Zij bewijzen geen uitgevoerde Unreal-uitval of ontvangen uitzending.

De normale route vereist tien volledige animaties. Alleen met `expectedInterruption: "eighth-unreal-loss"` in de nieuwe R2-configuratie kan het achtste spel bewust onvolledig zijn. De rapportage noemt dan negen ononderbroken animaties en één onderbroken spel; de clip-export levert nooit een verzonnen volledige achtste clip. Het eerste zevental blijft verplicht volledig, officieel bevestigd en met de SHA-256 van echte ontvangen, duurzaam opgeslagen WebM-prefixen. De volgorde is Plingo, race, stack, wheel, case, pusher, midnight; het achtste spel is uitsluitend Plingo, ronde-index 2, prijsstap-index 1. Spel 9 (race) en de finale (midnight) blijven volledige animaties vereisen.

## Gewone route en de begrensde callback

`createV51ShowPorts()` bereidt en neemt het achtste spel via de bestaande regiehandelingen. De officiële winnaar en de bestaande presentatieklok blijven servereigendom. Pas na minimaal twintig seconden werkelijk toegepaste native animatie en zelfstandig ontvangen 3D-beeld met positief gemeten geluid maakt de poort een checkpoint. Dit vereist een actuele regisseur/generatie, dezelfde show/epoch/resultaat/presentatie/geometrie, B5, 720p, zeven opnieuw gehashte historische videoprefixen en geen andere hold of open meldvenster.

De poort roept uitsluitend de door de operator aangeleverde callback aan:

```js
faults['eighth-unreal-loss']({
  phase: 'stop', // later afzonderlijk: 'recover'
  binding, checkpoint, resultId, presentationId, signal
})
```

De stopcallback heeft maximaal **10 seconden**, met de onveranderde show-expiry als extra grens. De Python-admissie accepteert alleen een checkpoint van maximaal **5 seconden** oud. De operator moet dus het nieuwe verzoek onmiddellijk volgen en de verse upload, inspectie en het gerichte pidfd-signaal in één RunPod-toolaanroep uitvoeren. Hetzelfde checkpoint later opnieuw gebruiken of de timestamp aanpassen is verboden. Een gemiste grens stopt de proef veilig; er wordt geen succes verondersteld.

`video-r2-eighth-process-control.py` is een afzonderlijke, native-only poort. De bestaande, gepinde `video-r2-process-control.py` voor het gepauzeerde 2D-checkpoint blijft ongewijzigd. De nieuwe poort controleert óók het actuele lokale snapshot/ACK en PID, UID, startticks, volledige commandoregel-SHA, v2-bundelmanifest, B5 en private machtigingsmetadata. Standaard inspecteert hij alleen. Alleen `--sigterm-own <verse-identitySHA>` mag precies die native PID via pidfd één SIGTERM sturen; de receipt vereist daadwerkelijke beëindiging binnen acht seconden. Geen SIGKILL, geen ander proces, geen API-aanroep, geen gewijzigde grant en geen automatische herstart.

Een geaccepteerd commando of verstuurd signaal telt niet als exitbewijs. De stopreceipt bindt ten minste `phase`, show, generatie, resultaat, presentatie, `checkpointSha256`, `identity`, `identitySha256`, `at`, `actualFault:true`, `signalled:true`, `processExited:true`, `forced:false` en `oldCueReplayed:false`.

## Private bestands-overdracht zonder control-RPC

Er is geen nieuwe publieke besturingsroute en er gaan geen provider- of SSH-sleutels naar de showrunner. De operator kan vanuit een eigen private DEV-map de callback leveren:

```js
import {createV51EighthFileHandover} from './rehearsal-eighth-file-handover.mjs';
const nativeFault = await createV51EighthFileHandover({config, directory});
await runV51FullRehearsal(config, {
  action: 'run',
  overrides: {faults: {'eighth-unreal-loss': nativeFault}}
});
```

De map moet al bestaan, volledig privaat zijn, dezelfde lokale UID hebben en een canoniek pad zonder symlink zijn. De helper maakt één bestand met mode 0600 en exclusieve creatie:

`stop-<resultId>.request.json` of `recover-<resultId>.request.json`.

Het verzoek bevat `version:1`, een unieke `requestId`, `profile:'eighth-unreal-loss'`, `phase`, de actuele beperkte `binding`, `createdAt`, `deadlineAt`, resultaat/presentatie en het echte checkpoint. `credentialsIncluded:false`; geen tokens, endpoints met geheimen of cookies.

De operator leest dit verzoek, voert uitsluitend de afzonderlijk toegestane eigen proceshandeling uit en schrijft atomair een privaat, nooit eerder bestaand `stop-<resultId>.receipt.json` (respectievelijk recover):

```js
{
  version: 1,
  requestId: request.requestId,
  requestSha256: rehearsalHash(request),
  phase: request.phase,
  gameId: request.binding.gameId,
  generation: request.binding.generation,
  at: Date.now(),
  receipt: actualReceipt
}
```

De callback pollt lokaal elke 100 ms en controleert de binding en deadline. De afzonderlijke resultaatpoort valideert de werkelijke receipt opnieuw. De bestanden blijven auditbewijs. Bij timeout of een onzeker stop-/herstelverzoek weigert de duurzame journal een tweede automatische poging. De operator onderzoekt eerst de echte toestand; hij wist geen verzoek om een nieuwe poging te forceren. De helper opent zelf geen RunPod-verbinding en voert geen signaal uit.

## Pauze, 2D, dezelfde winnaar en herstel

Na bewezen native-exit pauzeert de resultaatpoort de bestaande show via de gewone regieactie. Dezelfde onafgehandelde uitslag blokkeert intussen reeds alle trekkingen. De poort neemt bewust 2D en controleert onafhankelijk ontvangen 2D-beeld plus bestaande audio-eigenaar. Daarna volgen uitsluitend de bestaande `fallback-result` en de normale, expliciet bevestigde `engine.resultNext({revealConfirmed:true,fallbackConfirmed:true})`. Er komt geen nieuwe uitslag, andere winnaar of gewijzigde tijdlijn. De officiële aankondiging moet hoorbaar ontvangen worden. Bord, boekjes, eerdere uitslagen en resultaatidentiteit blijven gelijk.

Pas daarna krijgt dezelfde callback `phase:'recover'`, maximaal **450 seconden** en nooit voorbij de oorspronkelijke expiry. De operator herstart uitsluitend de daadwerkelijk afwezige eigen native runtime en zo nodig de gestopte eigen adapter met dezelfde gepinde bron, grant, journal en configuratie. De sidecar en programma-uitvoer worden niet vervangen. De eerste nieuwe adaptertoepassing moet `recovery:true`, `replayAudio:false`, `reveal:null` en herstelde commando's tonen. Wacht niet blind op een timer: controleer daadwerkelijk nieuwe native capture, verse ACK en actuele serverheartbeat. Start de adapter pas wanneer native werkelijk IPC kan behandelen; de normale ACK-timeout blijft gelden.

De herstelde studio blijft gepauzeerd op 2D. De nieuwe capture-ID moet verschillen en het native resultaat `released:false` melden. Een onafhankelijke verse native-observatie moet dit bevestigen. Het achtste spel wordt nooit opnieuw gestart of onthuld. Spel 9 gebruikt later zijn normale eigen prepare/TAKE/resultaatroute; de finale evenzo. Een herstelde native verbinding alleen is geen uitzendbeeldbevestiging.

## Afzonderlijke incidenten na het eerste zevental

Een adapter-herstart of programma-uitval gebeurt op het bestaande veilige checkpoint: exact zeven officieel bevestigde spellen, gepauzeerd, 2D onafhankelijk ontvangen, geen open uitslag, pending bal, call, meldvenster of hold. De oude procespoort blijft voor native/adapter beperkt tot dat checkpoint. Een herstart gebruikt dezelfde machtiging en journal, een vers autoritatief snapshot en geen onthulling/audio/effect-replay. Een programma-uitval en het normale herstel blijven eigendom van de bestaande programma-operator; deze helper doodt of herstart geen publisher, OBS, ontvanger of telemetrie. Voor producentovername geldt de bestaande expliciete overnameprocedure. Geen van deze losse proeven telt automatisch als geslaagd door alleen een commandoreceipt.

## Gerichte verificatie

Uitgevoerd op DEV: de echte browseractiepoort en resultaatpoort met lokale, duidelijk gemockte engine/ontvanger, exclusieve private-bestands-I/O, herhashen van veranderende videoprefixen, idempotentie, vereiste werkelijke exit, PID-hergebruik, eenmalig pidfd-signaal (gemockt), foute binding/expiry en de gewone duurzame show-orchestrator. Deze accepteert uitsluitend de bedoelde onvolledige achtste, weigert een onvolledige negende en vereist een volledige negende/finale met normale aflevering. De eerste zeven bewijzen blijven ongewijzigd.

```sh
node --test tests/vlampie-v51-eighth-interruption.test.mjs tests/vlampie-v51-eighth-file-handover.test.mjs tests/vlampie-v51-rehearsal.test.mjs tests/vlampie-v51-rehearsal-targets.test.mjs tests/vlampie-v51-result-timeline.test.mjs
python3 tests/vlampie-v51-eighth-process-control.test.py -v
```

Nog uit te voeren: alle werkelijke stop-/herstelhandelingen, de onafhankelijke ontvangen storingsfilm en de hervatte spellen 9/10. Geen native binary, v2-bundel, app/servergate of bestaande show is door deze bronvoorbereiding gewijzigd.

### Eerste toegepaste recoverypacket werkelijk vastleggen

De gewone adapter kan na nativeverlies blijven wachten en herstellen; beëindig hem dan niet. Zijn eerste recoverypacket kan na ongeveer250–500ms alweer door een normale packet zijn vervangen. Alleen later `recoveryRequired:true` uit een journal lezen bewijst geen werkelijk toegepaste eerste herstelpacket.

De afzonderlijke read-only helper `video-r2-recovery-observe.py` kan daarom vóór de eigen nativeherstart worden gestart met het vers uit het recoververzoek overgenomen checkpoint:

```sh
python3 -B /tmp/vlampie-v51-r2-eighth-incident-tools-20261216/video-r2-recovery-observe.py --checkpoint /een/werkelijk/privaat/recover-checkpoint.json --observe
```

Voer hem als UID1000 uit; de bestaande92a9companion staat in dezelfde map. Zonder `--observe` valideert hij alleen. Met de vlag leest hij maximaal420seconden uitsluitend de bestaande private snapshot-,ACK- en capturering, iedere20ms. Hij schrijft eenmaal `R2/private/native-recovery-<presentationId>.json` wanneer de nieuwe capture-ID, dezelfde epoch/stand, pauze/2D, verse bijpassende toepassing, niet-vrijgegeven uitslag en `recovery:true/reveal:null/replayAudio:false` plus herstelde commando's echt tegelijk zijn waargenomen. De helper kan geen proces starten of signaleren, geen API aanroepen en geen grant of spelstaat wijzigen. De receipt blijft nadrukkelijk `programmeReceived:false`; de normale resultaatpoort controleert daarna zelfstandig nieuwe native-observatie en ontvangen2D-uitvoer.

Drie gerichte lokale tests controleren de binding en afwijzing van oude, onjuiste of replayende samples. De helper is voorbereid; een werkelijke recovery-observatie staat nog open. Hij wijzigt de B5-binary en de v2-bundel niet.
