# V5.1 R2: gecontroleerd procesverlies op het veilige checkpoint

Deze nieuwe DEV-helpers zijn uitsluitend voor de afzonderlijke besloten R2-show `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6`, marker `b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0`, de werkelijk uitgegeven generatie 9 en het bestaande verloopmoment `1797448310363`. Importeren start geen show en stuurt geen signaal. De bron, grants, bestaande processen en ontvangen opnamen worden er niet door gewijzigd.

De daadwerkelijke procesproeven staan bij oplevering van deze helper nog **open**. De zes lokale regressietests gebruiken herkenbare mocks. Die tests zijn geen bewijs van een onderbroken uitzending.

## Bestaande runner expliciet samenstellen

```js
import {runV51FullWithFileFaults} from './scripts/vlampie-v51/rehearsal-file-faults.mjs';
import {authRefreshAtSecondTab} from '/privé/pad/auth-refresh-at-second-tab.mjs';

// config is de bestaande werkelijk uitgegeven, besloten R2-configuratie.
// directory bestaat al, is canoniek, eigendom van deze gebruiker en heeft 0700.
await runV51FullWithFileFaults(config, {
  directory: '/privé/pad/fault-handover',
  extraFaults: {'second-tab': authRefreshAtSecondTab},
  signal,
});
```

De config moet vooraf expliciet `expectedInterruption: 'eighth-unreal-loss'` bevatten en beide incidenten `adapter-restart` en `programme-loss` eenmaal onder `afterGoal` bij `roundIndex: 2, goalIndex: 0` plannen. Er worden geen bestaande plannen of journals aangepast. `extraFaults` kan de drie procespoorten niet vervangen. De gewone `reload`-proef en de bestaande gespreksproeven blijven beschikbaar.

Voor eigen samenstelling geeft `createV51FileFaults({config,directory,extraFaults,...})` `{faults,binding,dispose}` terug. Geef `faults` als bestaande `overrides.faults` door aan `runV51FullRehearsal`. Roep altijd `dispose()` aan. De extra telemetry-observer doet alleen beperkte, geauthenticeerde GET-verzoeken aan de reeds bestaande tijdelijke telemetry-service; hij is geen nieuwe audio-eigenaar of controlserver.

## Voorwaarden vóór een signaal

Beide veilige incidenten vereisen precies zeven officieel bevestigde en geleverde resultaten in de volgorde Plingo, Race, Stack, Wheel, Case, Pusher en Midnight. De echte server toont ronde 3, prijsstap 1 afgerond, pauze, 2D geverifieerd; geen balreservering, meldvenster, uitslag of gesprek staat open. De huidige producer, bestaande enginegrant, verse native-stand en werkelijk ontvangen 720p-beeld worden gecontroleerd. De volledige canonieke spelstand en beperkte grantidentiteiten worden verzegeld.

Vóór de eerste storing moeten de zeven werkelijk ontvangen films duurzaam geëxporteerd en gehasht zijn. De bestaande WebM-prefixbewijzen blijven behouden. Een timer, een native-ACK of een zelf gemelde filmnaam vervangt geen ontvangen MP4.

`adapter-restart-<zevende-resultaat-id>-stop.request.json` en de overeenkomstige `programme-loss-…` zijn exclusief aangemaakte, private eenmalige verzoeken. De operator verwerkt uitsluitend het op dat moment verse verzoek. De stoptermijn is 10 seconden; het naar de Pod overgebrachte checkpoint moet bij de daadwerkelijke procesinspectie hoogstens 5 seconden oud zijn. De helper geeft geen SSH-, provider- of procesrechten en bevat geen secrets.

De operator opent vóór SIGTERM een pidfd voor de opnieuw gecontroleerde eigen procesidentiteit (UID, PID, startticks, volledige commandhash en exacte private configuratie/buildpinnen). Bevestig werkelijk kernelproces-einde met de pidfd. Alleen verdwijnen van een oud argv of een hergebruikt PID is onvoldoende. Geen SIGKILL en geen ander proces stoppen. De oude `92a9…`-procesguard blijft bytegelijk; zijn receipt krijgt pas `kernelExitConfirmed:true` na deze afzonderlijke kernelcontrole.

De stopreceipt bevat `version`, `gameId`, `generation`, `incident`, `phase:'stop'`, `actualFault:true`, `signalled:true`, `processExited:true`, `kernelExitConfirmed:true`, `forced:false`, `scopeExtended:false`, `credentialsChanged:false`, actuele `at`, `checkpointSha256`, `identity:{role,pid,startTicks,cmdSha256}` en `identitySha256`. De bijbehorende response-envelope bindt `requestId`, `requestSha256`, `incident`, `phase`, show, generatie en tijd aan het verzoek. Schrijf iedere receipt eerst als nieuwe private tijdelijke file, fsync, en publiceer zonder een bestaande auditfile te vervangen.

De helper wacht daarna onafhankelijk op werkelijk verlies: de serverengine wordt offline terwijl de 2D-ontvanger blijft spelen, of de compositor wordt offline en de echte ontvangen programmavideo valt weg. Alleen daarna verschijnt het herstelverzoek. Een signaalreceipt alleen laat de proef niet slagen.

## Herstellen met dezelfde bestaande sessie

Adapter: maximaal 90 seconden, dezelfde beperkte grant, engine-ID, bestaande native/sidecar, configuratie, sequence-journal en vaste expiry. Start alleen het werkelijk ontbrekende eigen adapterproces. Bewaar nieuwe logs en procesidentiteit apart. De eerste nieuwe native-packet moet daadwerkelijk `recovery:true`, `reveal:null`, `replayAudio:false` en uitsluitend herstelde commando’s bevatten. Het native capture-ID blijft hetzelfde; er wordt geen onthulling, oud effect, oude audio of bronwissel aangeroepen.

Programme: maximaal 180 seconden. Het echte huidige PID is de Node-launcher die de programme-entry in hetzelfde proces importeert. Bewaar de oude runmap, browsermetadata en configuratie. Maak een **nieuwe** herstelrunmap en een nieuwe configuratie met uitsluitend het noodzakelijke nieuwe `workDirectory`; de vastgepinde show-, producer-, sessie-, ingest-, grant- en expiryvelden blijven dezelfde. Geef geen nieuw token uit en overschrijf geen oude `run/browser.json`. Start maximaal één echte programmeclient. Herstel de gewone bestaande outputroutering pas wanneer de nieuwe bridge en audio werkelijk zijn geactiveerd. Neem de bestaande telemetry-service op de nieuwe beperkte CDP-client over, met dezelfde bearer en expiry; het oude CDP-endpoint is niet meer geldig. Vraag één gewoon testgeluid aan nadat de mix weer beschikbaar is.

De herstelreceipt bevestigt scope en dezelfde sessieconfiguratie, het nieuwe eigen proces en `oldCueReplayed:false`. Adapter: ook het echte recoverypacket. Programme: `telemetryReattached:true`, `testAudioRequested:true` en het werkelijke `testAudioRequestedAt`. De helper vereist daarna verse native- en serverstatus, dezelfde canonieke stand en grants, een stabiele geverifieerde 2D-ontvanger en bij de programmeproef werkelijk ontvangen positieve PCM **ná** die testaanvraag. Een vinkje dat het testgeluid is aangevraagd telt niet als gehoorde audio.

De resultaten bevatten de werkelijk waargenomen uitval en herstelmetingen. Er wordt niet automatisch hervat, geen bal getrokken en geen nieuwe ronde gestart. De bestaande runner kiest pas na bewezen herstel zijn gewone vervolghandeling. Bij timeout of onzekere uitkomst blijven alle verzoekfiles bestaan; automatisch opnieuw signaleren of herstellen is uitgesloten.

De aparte achtste-spelproef blijft beschreven in [VLAMPIE-V51-ACHTSTE-SPEL-STORING.md](./VLAMPIE-V51-ACHTSTE-SPEL-STORING.md). Daar vindt native-uitval tijdens de echte achtste Plingo plaats, gevolgd door gewone pauze → geverifieerde 2D → officiële fallback/ACK → herstel, zonder de onthulling te herhalen.

## Lokale controle

```sh
node --test tests/vlampie-v51-safe-fault-handover.test.mjs
npx eslint scripts/vlampie-v51/rehearsal-safe-fault-handover.mjs scripts/vlampie-v51/rehearsal-file-faults.mjs tests/vlampie-v51-safe-fault-handover.test.mjs
```

Resultaat bij het schrijven: 6 tests geslaagd; syntax- en lintcontrole geslaagd. Negatieve gevallen: verkeerd checkpoint, pending/hold, andere producer, verkeerde bron, ontbrekende echte kernelbevestiging, replayende herstelpacket, stil ontvangen geluid, gewijzigde spelstand of grant en verboden vervanging van de kritieke callbacks.

## Voorbereide echte R2-procesidentiteiten

Read-only gecontroleerd op 16 december om 16:01 UTC; vóór een signaal opnieuw inspecteren. Alle drie draaien als UID 1000. Deze inventarisatie is geen uitgevoerde storingsproef.

| Rol | PID | Startticks | Command-SHA-256 |
| --- | --- | --- | --- |
| Adapter | 228058 | 254821655 | `9122483ec3ca5186b18e8aecc7d1cf8ba8cfbc18cea726670a87ebcd925ff281` |
| Programme | 228293 | 254852888 | `044b0466654010d4aedc17423469ef6a0c0fe222573571af787a88d6e6bbbeb9` |
| Telemetry | 228512 | 254862747 | `2f211125fe32cf765b698bcfed9247bd16ac084e3f98e2a38bb00f40ac4c2130` |

Native blijft tot de aparte achtste-spelproef PID 227599, startticks 254795632, command-SHA `9aa87c95b32c4da9aef484709e031ce956bd3788608c7c9ba5e9e633e3580020`. De volledige bron-/configinventaris staat in `verification/vlampie-v51/native/r2-process-fault-preparation.json`. Native programma- en previewmetadata waren respectievelijk 32 en 36 ms oud; beide native-logbestanden bevatten toen nul VSM-queuewaarschuwingen. Dat is geen frameratemeting of uitzendgoedkeuring.

Nieuwe losse tools zijn uitsluitend klaargezet in `/tmp/vlampie-v51-r2-after-seven-tools-20261216` (0700, bestanden 0600, UID 1000):

| Bestand | SHA-256 |
| --- | --- |
| Ongewijzigde veiligheidscompanion `video-r2-process-control.py` | `92a9a254287a3d2fd17d61cf3feca5bf82e8b489a6b9c211e710abccc5cccfe9` |
| `video-r2-after-seven-process.py` | `a29c0b87f7409df99ceb6cd216531675d60785f7f0023027f8479a56a32f5d33` |
| `video-r2-adapter-recovery-observe.py` | `6ef421d2c5e96a2456bf5bf68f279960ba7b3d366514d137df3f58988751f30c` |

Er is geen tool of procesproef gestart. De nieuwe procesguard pinnt de exacte drie processen, Node, metadata en bestaande programme-/telemetrybronnen. Default is alleen inspectie. Voer de uiteindelijke inspectie en SIGTERM uitsluitend op het verse checkpoint uit, in één operator-MCP-call, als UID 1000. De expliciet goedgekeurde SHA komt uit de onmiddellijk voorafgaande inspectie; de guard inspecteert opnieuw nadat de pidfd is geopend en verlangt echt kernelproces-einde. Een ontbrekende kernelbevestiging geeft `processExited:false`; nooit forceren of alvast opnieuw starten.

## Exacte operatorvolgorde na de eerste zeven films

1. De `beforeProcessFault(input)`-poort laat `rehearsal-first-seven-films.mjs` eerst alle zeven films exporteren. Dat gebeurt vóór de verse statuslezing en de 10-seconden-stoptermijn. Het private instapbestand is `full-runtime-r2/first-seven-export-before-fault.mjs`; het is inert tot de runner het bij het exacte checkpoint aanroept. De hoofdontvanger blijft opnemen. Beide journals, de werkelijk geflushte recorder, de eerdere ontvangen byteprefixen en de uiteindelijke H.264/AAC-bestanden worden gehasht. Eén onveranderlijke RAW-prefix wordt gebruikt. FFmpeg draait met één CPU, nice 10, één decoder-/encoderthread en bestaande VFR-tijden; er wordt geen `-r`, padding of kunstmatig geluid toegevoegd. Bestaande films, inclusief de aparte eerste Plingo-export, blijven staan. Een expliciete vrije-ruimtecheck stopt veilig vóór kopiëren bij tekort. Vier lokale regressietests geslaagd; echte zeven-filmexport staat tot dat checkpoint open.
2. Verwerk alleen het werkelijk verschenen stopverzoek, met exact dezelfde binding en `requestSha256`. Zet het compacte checkpoint zonder extra newline als nieuwe 0600-file onder de bestaande R2-private map. Bewaar vóór programmeverlies de oude `run/browser.json` apart als private auditkopie: de bestaande normale finally-cleanup verwijdert deze oude CDP-metadata bij het sluiten.
3. Adapterverlies: inspecteer uitsluitend `role='adapter'` met `video-r2-after-seven-process.py`, neem de echte inspectie-SHA en stuur één pidfd-SIGTERM. Programmeverlies: stop eerst uitsluitend de gepinde oude telemetryrol, daarna uitsluitend de gepinde programmerol, binnen hetzelfde verse checkpoint en één operatorcall. Bevestig beide kerneluitgangen. De hoofdstopreceipt betreft de programmerol; bewaar de telemetry-exit als apart aanvullend bewijs. Geen nieuwe renderer, native- of sidecarstop.
4. Publiceer de matching private stopreceipt. Wacht vervolgens op het echte herstelverzoek: de DEV-helper moet eerst serververlies én de relevante echte ontvangerstand waarnemen. De adapterproef laat de programmebron doorlopen; de programmeproef moet aantoonbaar echte ontvangervideo verliezen.
5. Adapterherstel: zet het verse recovercheckpoint als nieuwe private file op de Pod. Start **eerst** `video-r2-adapter-recovery-observe.py --checkpoint <file> --observe` als UID 1000, in een eigen log/processreceipt. Dit leest maximaal 75 seconden iedere 20 ms de gewone atomische native-IPC. Start dan één ontbrekende adapter met dezelfde drie argv-elementen: bestaande Node, `/tmp/vlampie-v51-native-r2-tools-v2-20261216/bridge/adapter.mjs`, bestaande `R2/private/adapter.json`. Gebruik dezelfde bestaande `adapter-journal.json` én `engine-sequence.json`; reset of kopieer nooit een verouderde sequentie. Nieuwe stdout/stderr en PID-receipt krijgen nieuwe namen. Laat de bestaande native, sidecar, geometriewerker, JPEG-converters en preview bestaan. De observer publiceert eenmalig `R2/private/adapter-recovery-after-seven.json` met het werkelijk toegepaste eerste herstelpacket, ongewijzigd capture-ID en neutrale mond. Voeg de echte nieuwe adapterprocesidentiteit aan de matching DEV-recoveryreceipt toe.
6. Programmeherstel: neem **na** bevestigd kernelproces-einde de definitieve oude `run/compositor.json` als onveranderlijke, gehashte kopie over naar een nieuwe `run-recovery-after-seven/`-map. Behoud engine-ID, generatie, bron `2d`, de gehele commandohistorie en de monotone sequence. Beginnen op sequence nul wordt terecht door de server geweigerd. Om 16:06 UTC was de nog levende journal-sequence 1599; deze observatie mag nooit als herstelwaarde worden vastgezet.
7. De bestaande interne viewer-JWT bleek werkelijk slechts 120 seconden geldig en was al om 15:38:53 UTC verlopen. Gebruik bij daadwerkelijk herstel één verse **subscribe-only** token uit de bestaande gewone R2-viewerkeeper (`viewer-session.json`); laat die via de bestaande versleutelde private transfer lopen. Toon de token nooit in argv/stdout. Deze gewone korte ontvangervernieuwing verlengt de bestaande scope niet en verandert geen producer-, compositor-, provider- of WHIP-grant. Root heeft dit specifiek geautoriseerd. Leg `viewerTokenRefreshed:true`, `viewerTokenOnly:true`, `viewerTokenExpiresAt` en `controlGrantUnchanged:true` expliciet vast; `credentialsChanged:false` betekent hier de ongewijzigde control-/provider-/WHIP-grants, niet dat de verlopen korte viewer-JWT nog werkt.
8. Maak een **nieuwe** programmeconfig en launcher, zonder oude files te vervangen. Alleen `workDirectory` en die korte interne `viewer.token` veranderen; houd alle overige velden bytegelijk via een canonieke vergelijking waarin precies die twee velden worden uitgesloten. Import de ongewijzigde, gepinde `run.mjs`; behoud de al bewezen `fullPixelReadbackCandidate:true`. Start één nieuwe programmeclient, archiveer de echte nieuwe PID/startticks/commandhash. Wacht op zijn werkelijke nieuwe `browser.json`, NVIDIA-renderer, verbonden interne ontvangst en verse 2D-framebewijzen.
9. Maak een nieuwe telemetryconfig die alleen `outputBrowserFile` naar de nieuwe programme-browsermetadata laat wijzen; dezelfde beperkte bearer, nativeconfig, show, generatie en vaste expiry blijven gelijk. Start één telemetryservice nadat de oude daadwerkelijk beëindigd is. De bestaande DEV-observer kan deze via hetzelfde read-only proxyadres blijven lezen. Herstel pas daarna de bestaande gewone outputroutering wanneer de nieuwe bridge en audio werkelijk actief zijn, en vraag één gewoon testgeluid aan. Bewaar aanvraag-ID/tijd. De DEV-gate controleert een echte verse outputobservatie én ontvangen positieve PCM ná `testAudioRequestedAt`.
10. Publiceer de matching herstelreceipt. De DEV-gate leest opnieuw de gewone serverstatus, verse native-stand, dezelfde capture, dezelfde canonieke spelstand en grants en de onafhankelijke ontvanger. Geen automatische hervatting of bal. De gewone runner gaat daarna verder.

Alle private bestanden worden exclusief aangemaakt, geflusht en bewaard. Geen nieuwe scope, ownerlogin, sourcegrant, providerkey of streamkey is hiervoor nodig.

## Achtste echte Plingo: apart onderbreken en herstellen

De eerste zeven received MP4’s moeten al met SHA op schijf staan. De bestaande achtste-poort wacht vervolgens op werkelijke minstens 20 seconden spelstand en ontvangen 3D-beeld. Alleen de aparte native-only guard in `/tmp/vlampie-v51-r2-eighth-incident-tools-20261216` mag dan de opnieuw gecontroleerde eigen B5-native stoppen. Houd adapter, sidecar, geometriewerker, programma en audio-eigenaar intact. Het gewone serverpad doet pauze → geverifieerde 2D → fallback → officiële ACK, met exact dezelfde winnaar. Een stilstaand nativebeeld of een timer vervangt deze controles niet.

Start bij het latere expliciete recoververzoek **eerst** de bestaande `video-r2-recovery-observe.py --checkpoint <fresh-recovercheckpoint> --observe`. De observer moet vóór de native starten; het eenmalige eerste recoverypacket kan maar 250–500 ms zichtbaar blijven. Archiveer na bevestigd oud-nativeproces-einde het oude `native-vulkan.log` met zijn SHA vóór de vaste launcher dit logpad opnieuw opent. Bewaar ook het huidige native-stdoutlog. Herstart uitsluitend de ontbrekende native via de ongewijzigde `/tmp/vlampie-v51-native-r2-tools-v2-20261216/Start-R2-Native.sh`, als UID 1000, met de bestaande werkende GLVND/Vulkan-libraryomgeving en `PYTHONDONTWRITEBYTECODE=1`. Die laatste variabele voorkomt een nieuw extra `__pycache__`-bestand in de strikt gepinde toolmap. B5, originele A-assets, vroege queue32-plugin, shaderoverlay, cache, lokale koppeling, servergrant en expiry blijven dezelfde.

De werkelijk eerder gemeten warme startup was ongeveer 246 seconden. De bestaande recovery-poort is maximaal 450 seconden; verleng geen grant wanneer de machine niet op tijd terugkomt. De adapter blijft normaal leven tijdens native-uitval en herstelt na zijn beperkte `waitForNative`-backoff. Herstart hem alleen als daadwerkelijk vastgesteld is dat uitsluitend dat eigen proces ontbreekt; nooit een tweede exemplaar.

De observer verlangt een **nieuw** native capture-ID, dezelfde bevestigde bordstand en epoch, pauze/2D, oude uitslag niet opnieuw vrijgegeven, `recovery:true`, `reveal:null`, `replayAudio:false` en uitsluitend herstelde commando’s. Daarna moet ook de gewone onafhankelijke uitzendontvanger verse 2D blijven bevestigen. Maak voor native-resourcevervolg een nieuwe procesgebonden sampler met de werkelijke nieuwe PID/startticks en een apart bestand; een oude PID-bound sampler is geen bewijs voor het herstartproces. De gewone negende en tiende uitslagen blijven volledige, ononderbroken scènes. Markeer de achtste expliciet als de opzettelijk onderbroken proef, nooit als volledig afgespeelde film.

Aanvullende lokale controle: `python3 -B tests/vlampie-v51-after-seven-process.test.py` gaf 5 geslaagde pure/mock-tests. Er zijn daarbij geen echte proces-signalen verstuurd.
