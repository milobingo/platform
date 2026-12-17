# Vlampie Studio V5.1 · besloten show, opnames en generale repetities

Dit draaiboek hoort bij de nieuwe besloten V5.1-dossiers. Productie, de
oorspronkelijke V22-installatie en de afgesloten R1–R4-proeven blijven bewaard.
Een technische softwareproef is geen menselijke generale repetitie. De status
`approvedGames=[]` verandert door deze gereedschappen niet.

De [lokale validatie van 16 december](../verification/vlampie-v51/rehearsal/local-validation-2026-12-16.json)
bevat 21 geslaagde gerichte tests, inclusief echte Chromium-AV-opname en lokale
WebM → H.264/AAC-MP4-conversie. Native-/gesprekspoorten en de uurklok in de
handlerproef zijn uitdrukkelijk lokale doubles; dit bewijs is geen opgenomen
staginguitzending of uitgevoerde uurproef.

## Dossiers en gegevens

| Doel | Show | Marker | Beginpunt |
| --- | --- | --- | --- |
| Eerste volledige Plingo-opname | `d4d434d0-1339-475c-b207-36c41fbbb735` | `1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2` | Eén vollekaartronde; optionele expliciete initialisatie met 24 synthetische testballen |
| Complete show | `25adab81-caf4-4f25-b6c0-2cc3a30ba93a` | `c5b67543-005d-42cc-9b80-1c0c36305683` | Vier rondes, tien prijsstappen, lege borden en echte trekkingen |
| Complete show R2 | `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6` | `b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0` | Afzonderlijk dossier; dezelfde vier rondes en tien prijsstappen; nieuwe lege borden |

De dossiers hergebruiken alleen de bestaande fictieve `.invalid`-gezinnen,
met hun vastgelegde kindprofielen. Er worden vier nieuwe boekjes aangemaakt,
geen bestellingen, betaalacties, mails of echte deelnemers. Voor een
reproduceerbare gelijke bingo zijn de vier kaarten binnen iedere ronde gelijk.
De spelserver bepaalt steeds de definitieve winnaar uit de werkelijk ingediende
boekjes. De operator kiest geen winnaar of presentatieseed.

De complete show gebruikt de bestaande patronen: ronde 1–3 vier hoekjes,
**bovenste én onderste rij**, volle kaart; finale alleen volle kaart. Een enkele
volle rij voldoet niet aan de tweede stap. Getrokken nummers blijven tussen
prijsstappen staan; een volgende ronde begint met de volgende rondekaart en een
leeg bord. De voorbereide beslisspelvolgorde is Plingo, race, stack, wheel,
case, pusher, midnight, Plingo, race, midnight. Dit beperkt alleen de
presentatiekeuze van de nieuwe besloten fixture. De oude V5- en gewone shows
houden hun bestaande selectie.

### Werkelijk onderbroken R2-proef op 16 december

De eerste R2-run op appcommit `4ed8653` voltooide de kaartuitgifte en drie
gewone openings-/uitlegblokken. De eerste bal, 38, werd eenmaal officieel
bevestigd. Publicatie van zijn voorbereide uitspraak mislukte door gelijktijdige
spel-/uitvoerupdates. De show is vervolgens via de gewone bediening gepauzeerd;
de bal, kaarten en oorspronkelijke request-ID's blijven behouden. De
[mislukte audio-publicatie](../verification/vlampie-v51/rehearsal/r2-first-ball-publication-failure-2026-12-16.json)
en de [transactiecorrectie](VLAMPIE-V51-OUTPUT-GUARD-TRANSACTIE.md) worden apart
gerapporteerd van daadwerkelijke herstelmetingen.

Later stopte de eigen programmeclient doordat zijn gecapturede audiotrack
eindigde. De onafhankelijke ontvanger verloor beide mediatracks, terwijl de
room verbonden bleef. De eerste duurmeting eindigde na **1518,409 seconden**
als **mislukt**; latere containertijd van de opname is geen voortgezet bewegend
beeld. Zie het [werkelijke duurproefbewijs](../verification/vlampie-v51/rehearsal/r2-first-soak-failure-2026-12-16.json)
en de [trackdiagnose](VLAMPIE-V51-UITZENDMIX-TRACKDIAGNOSE.md).

Herstel gebruikt een afzonderlijke programmabundel, ontvanger en meting. De
oude opname en mislukte rapporten blijven behouden. Een hervatting moet eerst
dezelfde reeds bevestigde bal afhandelen en een nieuwe wachttijd van vijftien
seconden toepassen; opnieuw trekken of de onuitgesproken bal overslaan levert
geen geldige voortzetting op. De oorspronkelijke R2-machtiging verloopt op
16 december om **19:11:50.363 UTC** en wordt niet verlengd. De uiteindelijke
herstel-, spel-, gespreks- en duurresultaten moeten uit de nieuwe werkelijke
ontvangst blijken. Een bronwijziging, geslaagde CI of lokale test telt daarvoor
niet als geslaagde repetitie.

## De eerste opname van 82 seconden

1. Noteer appcommit, stagingrelease, configuratie-ID, de echte native modulehash,
   producer-generatie, show/marker en absolute vervaltijd. Start alleen met een
   nieuwe geldige, kortlopende koppeling. Oude R1–R4-rechten zijn niet bruikbaar.
2. Controleer het bevestigde 2D-programma en de bestaande hoorbare programmamix
   op een afzonderlijke ontvanger. Houd dezelfde regiebrowser en audio-eigenaar
   tijdens de gehele proef aan. Er is geen tweede programmamix.
3. Dien namens beide fictieve gezinnen één geldig boekje in. Wacht het echte
   meldvenster van 30 seconden af. Controleer de opgeslagen officiële uitslag;
   onthul de winnaar nog niet in programma of logs.
4. Start de **ontvangende** opname vóór de 2D-aanloop. Bereid dezelfde officiële
   uitslag privé voor, wacht op native toepassing en bevestig bewust de TAKE
   naar 3D met werkelijk ontvangen programmabeeld.
5. Geef diezelfde uitslag één keer vrij. Laat de gehele Plingo-geometrie lopen:
   2460 frames bij 30 bronframes/s, totaal 82 seconden. Pauze- en uitvalproeven
   horen in een afzonderlijk proefmoment. Gebruik geen tweede onthulling om een
   ontbrekende opname aan te vullen.
6. Wacht op het echte laatste native frame én de onafhankelijke ontvanger.
   Schakel daarna bewust terug naar bevestigd 2D en houd een korte 2D-uitloop
   met geluid in de opname. Stop vervolgens de recorder.
7. Bewaar de originele WebM, de lokaal geconverteerde H.264/AAC-MP4, SHA-256,
   werkelijk gemeten duur, tijdcodes van de bronwissels, framegaten en audio-PCM.
   Bekijk de officiële winnaar en beluister de programmamix. Een volledig
   filmpje bewijst afzonderlijk nog geen stabiele 30 unieke bronframes/s.

De CLI [rehearsal-result-cli.mjs](../scripts/vlampie-v51/rehearsal-result-cli.mjs)
gebruikt afzonderlijke, hervatbare normale API-acties:

```sh
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 inspect
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 claims
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 prepare
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 source3d
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 release
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 observe
node /private/rehearsal-result.mjs d4d434d0-1339-475c-b207-36c41fbbb735 return2d
```

Root bouwt de bundels met de vastgelegde esbuild/Node-versies en de bestaande
`createRequire`-banner. De legacy-libraryguard moet vóór de gebundelde
dependencies staan, zodat er geen tweede provisioning-CLI start. De acties
vernieuwen geen machtiging en nemen geen regie over. Een onzeker antwoord
hergebruikt de vóór verzending opgeslagen request-ID. Een achtergebleven lock
wordt pas na controle van het eigen geregistreerde proces handmatig behandeld.

De nieuwe [native sampler](../scripts/vlampie-v51/rehearsal-native-receipt.mjs)
leest de echte atomic `platform-v5.json` en `response-v5.json` met dubbelgelezen
projectie, actuele bestandstijden en exacte show, generatie, epoch en buildhash.
Import op staging schrijft alleen de observatie voor de nieuwe fixture. Een ACK
is geen videobewijs; de opname en de ontvangstmeting blijven afzonderlijk nodig.

## Complete automatische softwareproef

[rehearsal-show.mjs](../scripts/vlampie-v51/rehearsal-show.mjs) orkestreert de
bestaande API-routes voor uitgifte, start, blokken, reserve/commit, geldige en
ongeldige claims, prijzen en finale. Het schrijft geen database, deck, winnaar
of klok. De 15 seconden worden vanaf de vorige officiële commit gerekend. Een
laat antwoord levert geen inhaalballen op. Een open meldvenster, resultaat,
pending bal, pauze of belhold stopt een volgende trekking.

De normale serverscope en exclusieve producer blijven verplicht. De
daadwerkelijke poorten `pdf`, `ball`, `rundown`, `result`, `call` en `incident`
moeten met de bestaande browserbediening en ontvangen media worden verbonden.
Een ontbrekende echte poort geeft **geblokkeerd**, nooit een geslaagde show.
De lokale handlerproeven gebruiken expliciet gesimuleerde media-/nativepoorten
en een testklok; die zijn geen staging-, audio- of operatorbewijs.

De eerste ongeldige claim gebeurt bij het lege eerste bord via normale
gezinsaanmelding en boekcontrole. Het echte venster loopt af zonder winnaar.
Daarna volgen de gewone 15-secondenballen. Twee werkelijk geldige claims maken
een gelijkspel; de officiële serveruitkomst voedt de presentatie. Per prijsstap
worden resultaat-ID, kaart- en resultaatsamenhang, opnamehash en eenmalige
prijsafhandeling bewaard. Oudere resultaten veranderen niet.

Ieder beslisspel krijgt zijn eigen volledige ontvangen AV-opname, met dezelfde
officiële uitslag, verborgen voorbereiding, zichtbaar eindbeeld en bevestigde
retour naar 2D. Het totaalprogramma blijft daarnaast als één lange opname
beschikbaar. Voor een publisherherstart wordt de opname eerst normaal
afgesloten; daarna volgt een nieuwe recorder op de werkelijk nieuwe tracks.
Een doorlopende recorder met gekloonde oude tracks is geen continuïteitsbewijs.

## Storing en herstel

Doe dit buiten de eerste ononderbroken Plingo-opname. Noteer vóór en na elke
ingreep show/epoch, ronde, doel, getrokken nummers, uitslagen, audio-eigenaar,
producer-generatie, programmabron en actieve holds.

| Proef | Ingreep | Verwachte herstelactie |
| --- | --- | --- |
| Echt netwerkverlies gezin | Verbreek de verbinding van uitsluitend de fictieve browsercontext | Dempen/veilige retour; gezin bevestigt opnieuw ontvangen programma; regie hervat bewust |
| Unreal uitval | Stop alleen de geregistreerde eigen renderer | Blijf gepauzeerd; bevestig 2D; herstart eigen renderer; snapshot zonder oude bal/audio/winnaar opnieuw af te spelen |
| Adapterherstart | Stop alleen de eigen adapter | Nieuwe geldige projectie met dezelfde officiële stand; geen nieuwe uitslag of effect |
| Programmabron verloren | Onderbreek alleen de eigen bron | Herkenbare fout; 2D-terugval pas na echte ontvangstbevestiging; één audio-eigenaar |
| Dubbele opdracht | Herhaal exact dezelfde opgeslagen aanvraag | Hoogstens één commando, winnaar, effect of prijsactie |
| Tweede regietab/overname | Eerst meekijken, daarna expliciet overnemen | Oude generatie kan niet muteren; nieuw journal en bewuste herstelroute, geen automatische overname |
| Pauze in beslisspel | Gewone Pauze, daarna gewone Hervat | Animatieklok bevriest en hervat; officiële uitslag en bord blijven gelijk |

Een afgesloten tab is geen echte netwerkonderbreking. Een terugkeertimer is
geen bewijs dat beeld en geluid terug zijn. Bij onzekerheid blijven onafhankelijke
holds staan; de software wist ze niet om de proef verder te laten lopen.

## Duurproef

[rehearsal-soak.mjs](../scripts/vlampie-v51/rehearsal-soak.mjs) meet minimaal
3600 echte wall-clockseconden, of de langere geplande showduur. Laat de
werkelijke externe ontvanger en recorder actief. Leg aan begin, tussendoor en
eind CPU/GPU, geheugen, netwerk, decoderframes, unieke bronframes, framegaten,
vertraging en bekende AV-synchronisatieprikkels vast. De decoder/PCM-sampler
houdt ontbrekende hardware- en synchronisatiemetingen expliciet open.

Een stop na enkele minuten blijft **mislukt/onvolledig**, ook wanneer die
minuten goed afspelen. Een lokale test met versnelde testklok telt niet als
uurproef. De absolute machtiging wordt voor een duurproef niet verlengd; begin
alleen wanneer het nieuwe recht de hele proef plus veilige afsluiting toelaat.

## Fysieke OBS-, Cast- en AirPlay-checklist

Vul per werkelijk gebruikt apparaat de concrete versie, tijden en bewijsfile
in. Zonder apparaat blijft de rij **niet uitgevoerd** of **geblokkeerd**.

| Onderdeel | Vast te leggen | Geslaagd wanneer |
| --- | --- | --- |
| Uitzendcomputer | OS, GPU, OBS-versie, bronroute, netwerk | 720p30, hoorbaar testgeluid, één mix, geen privé-/regieaudio |
| OBS → WHIP → LiveKit | Start/eind, ontvangen opname, bitrate/frames | Volledige 2D → 3D → 2D en onderbreking herstellen met dezelfde show |
| Browserbron | OBS → Bronnen → rechtsklik → Interactie → Beeld & geluid activeren, indien browser dat vraagt | Echte programma-audio op OBS-mixer én korte proefopname |
| Vensteropname | Gekozen uitzendvenster plus geconfigureerde applicatie-audio | Geen tweede browser-/desktopmix of echo |
| Chromecast/Google TV | Model, firmware, ontvangerversie, wifi/ethernet, afspeelduur | Beveiligde tv-feed, geluid, livepunt, één mix en herstel na onderbreking |
| AirPlay | iPhone/iPad/OS, ontvanger/OS, netwerk, duur | Beveiligde feed speelt met geluid en herstelt na stoppen/onderbreken |
| HLS-regressie | Zelfde 720p-condities, segmentduur, tijdcode, echte decoderlog | Haperingen met aantal/duur/herstel vastgelegd; vergelijk expliciet met eerdere 533 ms |
| Mobiel | 320 en 390 px, werkelijke browser, viewportopname | Preview/programma/achterstallig beeld/fout duidelijk en noodbediening bereikbaar |
| Desktop | 1920 px, beide bewegende feeds actief | Voorbereiden verandert Program niet; TAKE heeft eigen native-/ontvangstbevestiging |

Cast/AirPlay gebruiken de bestaande beveiligde tv-feed. Een private ontvangerlink
is kort geldig en overdraagbaar; controleer werkelijke vernieuwing tijdens een
lange fysieke proef. Zet geen streamkey, regiecookies of providerkey in de
ontvanger, screenshots of het rapport.

## Twee menselijke generale repetities

| Repetitie | Bezetting | Verplicht bewijs |
| --- | --- | --- |
| Generale 1 | Operator, presentator, twee fictieve gezinsrollen; ontwikkelaar mag ondersteunen | Complete showopname, tien prijsstappen, gesprekken, alle zeven spellen, incidenten en veilige afsluiting |
| Generale 2 | Operator zonder ontwikkelaar aan de bediening | Zelfde route; operator voert herstelacties uit met alleen dit draaiboek en de regie-UI |

Operatorstappen: controleer voorbereiding/vaste clips → verbind studio → test
uitzending → bevestig 2D en geluid → opening/uitleg → ronde 1–3 met correcte
prijsstappen → belmomenten privé/live/keuze/bedanken/retour → finale volle kaart
→ officiële winnaar en prijs → afsluiting → bevestigd 2D/pauze → eigen uitzending
en rechten normaal sluiten. Introduceer de afgesproken storingen alleen op de
gemarkeerde veilige momenten. Bij een blokkade leest de operator de reden,
herstelt de betreffende bron en hervat bewust.

Aftekensheet per generale: operatornaam/rol, build/release, begin/eind,
show-ID, opnamepad/SHA-256, audio-eigenaar, waargenomen storingen, herstel,
resterende open punten en expliciete menselijke beoordeling. Automatisering
vult geen menselijke goedkeuring in.

## Bewaren, afsluiten en hervatten

Bewaar WebM en MP4 buiten Git in een 0700-map met 0600-bestanden. De
[offline converter](../scripts/vlampie-v51/rehearsal-mp4.mjs) bewaart de originele
WebM, snijdt niets af, forceert geen nieuwe framerate en controleert met ffprobe
één H.264-beeldtrack, één AAC-audiotrack, 1280×720 en de werkelijke duur.
Een encoderinstelling of getranscodeerde 30fps-header bewijst geen 30 unieke
ontvangen bronframes/s.

Sluit af met bevestigd 2D, handmatige pauze en afgeronde gezinsretour. Stop via
de normale serverroute alleen de eigen uitzending, ingress/egress en beperkte
rechten; verifieer de providerstatus. Stop vervolgens uitsluitend de eigen
geregistreerde processen. Herstel de gewone stagingconfiguratie via de bestaande
beschermde deployroute en controleer originele shows/kaarten/uitslagen en alle
490 oorspronkelijke Unreal-bestanden opnieuw. Een ontbrekend runtime- of
hardwarebewijs blijft met concrete reden open; er volgt geen productiedeploy.

## Werkelijk ontvangen eerste opname, 16 december

De besloten eerste Plingo-proef leverde een echte externe Chromium-opname op:
354,924 seconden H.264/AAC op 1280×720. De hele 82-secondenanimatie staat tussen
de ontvangen 2D–3D–2D-bronwissels. Het controleerbare rapport staat in
[`first-received-plingo-2026-12-16.json`](../verification/vlampie-v51/rehearsal/first-received-plingo-2026-12-16.json).
De 3D-sectie bevatte 26,84 unieke bronframes/s. De testgeluiden zijn ontvangen;
de minigame zelf had nog geen spelspraak of muziek. De VSM-waarschuwing was
zichtbaar. Deze opname bewijst dus de doorvoer en het volledige bewegende spel;
zij sluit de eisen voor 30 fps, spelgeluid en een waarschuwingvrije render niet af.

Bij het stoppen sloot Playwrights standaard signaalafhandeling Chromium vóór
de MediaRecorder zijn eindrapport kon bewaren. De reeds geschreven WebM is
ongewijzigd behouden en offline succesvol omgezet en gedecodeerd. De runner
schakelt die automatische signaalafhandeling nu expliciet uit. Een regressie
met een werkelijk kindproces, Chromium, ontvangen synthetisch beeld/geluid en
SIGTERM controleert dat de MediaRecorder eerst duurzaam wordt afgesloten.
De korte duurproef van 356 seconden is onderbroken en telt niet als uurproef.

## Volledige normale browserroute

[`rehearsal-full.mjs`](../scripts/vlampie-v51/rehearsal-full.mjs) koppelt aan de
bestaande fictieve regie- en gezinsvensters en de onafhankelijke ontvanger.
De private configuratie bindt de volledige show-ID, marker, regiesessie,
generatie, vaste eindtijd en afzonderlijke bestaande CDP-metadatabestanden.
De acties zijn `inspect`, `prepare-audio`, `prepare-families`, `cards`, `start`
en `run`. Alleen de twee expliciete voorbereidingsacties genereren audio of
leggen synthetische oudertoestemming vast. Er worden geen bestellingen,
betalingen, nieuwe accounts of extra uitgevers aangemaakt.

De normale ports downloaden echte boekjes-PDFs, spreken bevestigde ballen via
de bestaande regiecontroller uit en vragen de native presentatie via de
bestaande studio-API aan. De uitslag loopt door dezelfde bediening als de UI.
Native toepassing, echt ontvangen beeld, positief PCM en terugkeer naar 2D
worden afzonderlijk gecontroleerd. De uurrecorder blijft onafgebroken lopen.
Een tussentijds duurzaam gehashte WebM-prefix is herkenbaar als prefix; de
zeven losse MP4-spellen worden pas uit de definitieve opname opgeleverd.
Een ontbrekende echte observer of storingsactie blokkeert die controle en
wordt nooit vervangen door een verzonnen ACK, afspeelstatus of timerbewijs.

De bootstrapvolgorde is `cards` → `start` in hetzelfde private werkdossier,
voordat de host de besloten uitzending overneemt. `run` hergebruikt de duurzaam
voltooide stappen. De voorbereiding leest of verbindt de ontvanger nog niet;
die ontstaat pas nadat de echte uitzending beschikbaar is.

De ontvangerrunner kan met `seconds: 3600, continueAfterSoak: true` de echte
uurmeting afronden en dezelfde opname daarna laten doorlopen. Stop hem expliciet
na de finale. De oorspronkelijke eindtijd blijft hard gelden; dit verlengt geen
recht, sessie of proef. Bij onderbreking blijft het onvolledige uurresultaat bewaard.

Storingen worden alleen op uitdrukkelijk ingestelde veilige momenten ingevoegd:

```json
{
  "afterGoal": [
    {"roundIndex": 0, "goalIndex": 0, "incidents": ["duplicate-command", "pause-resume"]}
  ],
  "afterRound": [
    {"roundIndex": 1, "incidents": ["second-tab", "reload"]}
  ],
  "afterCall": [
    {"callIndex": 1, "incidents": ["call-live-network-loss", "call-backstage-network-loss"]}
  ]
}
```

Deze configuratie geldt uitsluitend voor de nieuwe volledige fictieve show.
Standaard zijn alle hooks leeg; iedere incidentnaam kan hoogstens eenmaal
voorkomen. Elke hook vereist de officiële afgehandelde uitslag, handmatige
pauze en geverifieerde 2D-uitvoer. De twee extra handmatige netwerkproeven volgen
het tweede voltooide geplande belblok, na precies negen erkende prijsstappen en
vóór de finale. Beide geplande gesprekken moeten duurzaam voltooid zijn en de
onafhankelijke ontvanger moet zijn eerste echte uurmeting geslaagd hebben
afgerond. De oudere expliciete positie na tien prijsstappen blijft ondersteund.
Vóór iedere extra oproep doet fictief gezin B opnieuw de gewone echte
microfoon-/LiveKit-preflight; een eigen duurzaam verzoek bewaart de eerdere
belgeschiedenis en wacht op de normale beschikbare regiequeue. Dit verandert de
twee geplande belmomenten niet. Ze gebruiken werkelijk browsernetwerkverlies en eisen normale
serverfoutafhandeling, gesloten resources, hersteld beeld/geluid en gecontroleerde
gezinsretour. Een timer of veronderstelde UDP-uitval telt niet als netwerkbewijs.

`second-tab` en `reload` openen een apart meekijkscherm dat alle schrijfacties
blokkeert. `reload` herlaadt dit meekijkscherm; een herladen producer is hiermee
nog niet getest. De actieve regie-identiteit en generatie moeten gelijk blijven.
`unreal-loss`, `adapter-restart`, `programme-loss` en `network-loss` vereisen
bovendien een afzonderlijke, gecontroleerde actie op de betreffende echte
proefprocessen. Zonder zo'n actie blijft de port geblokkeerd. Geen hook heft
andere spelblokkades op of trekt tijdens herstel een bal.

Wanneer de uitzendbrowser uitsluitend op de GPU-machine bereikbaar is, kan het
private dossier `telemetryFile` aanwijzen. De beperkte GET-waarnemer controleert
exact dezelfde show, generatie en eindtijd als de regierunner. Hij geeft alleen
de verse native-toepassing, bestaande outputmeter en werkelijke GPT-inputdelta's
door. Cookies, CDP, serverkeys en bedienings-RPC's worden niet geëxporteerd.
Regie- en gezinsacties blijven op hun bestaande aangemelde browserpagina's.

De 24 technische voorbereidingsreviews (tien vaste teksten en twee reacties
voor ieder van Vlampie en Milo) krijgen een fingerprint van tekst, stemrevisie, snelheid,
clip, SHA-256, duur en omvang. Een hervatte voorbereiding behoudt reeds volledig
afgespeelde en goedgekeurde karakterreviews. Een afgeronde onveranderde bank
wordt niet opnieuw gegenereerd, afgespeeld of goedgekeurd; een gewijzigde bank
vereist een nieuwe bewuste beoordeling. Technische afspeelcontrole vervangt
de menselijke beoordeling van verstaanbaarheid en presentatiestijl niet.

De netwerkproef bewaart eerst de werkelijke RTP-metingen bij zowel de oude
CDP-pakketverliesmethode als `ByRule/blockP2P`. Een geaccepteerd CDP-commando
is geen geslaagde storing. De lokale Chromium-proef liet bij beide methoden
gewoon oplopende ontvangen RTP-tellers zien. De begrensde terugval crasht
uitsluitend het eigen fictieve gezinsvenster zijn `NetworkService`-child;
PID, UID, starttijd, commandohash, synthetische microfoon en afstamming worden
vooraf en direct vóór het signaal gecontroleerd. De hoofd-Chromium blijft
actief. Dit heet een netwerkservicecrash, geen losgetrokken netwerkkabel.
Ontvangen RTP moet daadwerkelijk stilstaan of ICE moet daadwerkelijk
onderbroken zijn voordat HTTP offline en de normale foutafhandeling volgen.
Beide aanvullende handmatige gesprekstests gebruiken fictief gezin B, zodat
de onafhankelijke kijkersessie van gezin A online blijft. De lokale negatieve
en positieve metingen staan in
[het netwerkproefrapport](../verification/vlampie-v51/rehearsal/network-loss-local-validation-2026-12-16.json);
ze bewijzen nog geen geslaagde storing of retour van een staginggesprek.


## Werkelijke R1-uurproef en bewaarde incidenten, 16 december

De eerste complete-showfixture leverde een onafgebroken externe opname van
3705,018 seconden op. De eerste 3600,019 seconden voldeden aan de meetpoort voor
ontvangstcontinuïteit; de video is daarna met echte SIGTERM duurzaam afgesloten.
Het [uurverslag](../verification/vlampie-v51/rehearsal/r1-actual-hour-receiver-2026-12-16.json)
vermeldt de echte beperkingen: 27,929 unieke bronframes/s waargenomen via
`requestVideoFrameCallback`, 72 SDK-decoderfreezes met samen21,415 seconden en
een maximaal callbackgat van1383,2ms. De callbackmeting is geen volledige
presentatie- of decodertelling. De [volledige offline RAW-decode](../verification/vlampie-v51/r1-offline-decoder-frames-2026-12-16.json)
vond109378 echte frames met109378 unieke geldige brontijdcodes:29,522fps,
geen duplicaten,109 PTS-gaten boven100ms en een grootste gat van2026ms. De
rVFC-waarnemer miste5787 callbacks. Deze metingen blijven afzonderlijk;
**stabiele720p30 is niet aangetoond**. De grootste RAW-hapering viel in dezelfde
periode als de gewone HLS-start; die tijdsoverlap bewijst geen oorzaak.
De volledige H.264/AAC-MP4 duurt3704,998seconden. De conversie forceerde geen
framerate en voegde geen frames toe. Fysieke schermweergave is hiermee niet gemeten.

De normale show trok 59 echte ballen met het ingestelde interval. Beide fictieve
gezinnen claimden binnen het echte meldvenster. De officiële serveruitslag en
prijs bleven behouden. Native voorbereiding schakelde naar gewone bekendmaking
omdat de adapter na een upstreamfout geen heartbeat meer leverde. Er is in deze
proef geen native spel gestart, geen complete show afgerond en geen gezin live
gebeld. De [voorbereidingsfout](../verification/vlampie-v51/rehearsal/first-full-native-prepare-failure-2026-12-16.json)
en de twee afzonderlijke CAS-conflicten zijn bewaard. Een geslaagde technische
uurpoort vervangt deze ontbrekende functionele proeven niet.

Na de echte uurmeting is dezelfde officiële uitslag één keer via de gewone
2D-route erkend. De daaropvolgende winnaarspraak stuitte op de bestaande
AI-blokkade. Er is geen gespeelde felicitatie geclaimd of opnieuw gegenereerd;
de [afsluiting en fout](../verification/vlampie-v51/rehearsal/r1-official-result-safe-closure-2026-12-16.json)
blijven apart controleerbaar. De show is gewoon gepauzeerd met dezelfde 59 ballen,
ronde en erkende uitslag.

De eerste tweede-tabproef stopte op een werkelijk verlopen login. Na gewone
sessievernieuwing van hetzelfde fictieve account kwam de tweede expliciete
UI-overname door een leaseverlenging op `control_stale` uit. Er vond **geen
overname** plaats; de [mislukte UI-proef](../verification/vlampie-v51/rehearsal/r1-actual-authority-attempt2-2026-12-16.json)
blijft bewaard. De bronfix vergelijkt nog steeds dezelfde controller en epoch,
maar accepteert een monotone heartbeatverlenging zolang ook de oorspronkelijk
bevestigde lease op uitvoertijd geldig is. Producer-generatie, oude autoriteit,
concurrente overnames en verlopen leases behouden hun afzonderlijke guards.
Deze lokale regressietests zijn geen geslaagde stagingovername.

De [normale gen6-cleanup](../verification/vlampie-v51/rehearsal/r1-normal-cleanup-2026-12-16.json)
stopte alleen de eigen uitzending en trok de exact vastgelegde engine-,
compositor- en OBS-machtigingen in. Daarna zijn uitsluitend de eigen show- en
gezinsvensters gesloten en de echte leases verlopen. De volledige canonieke
bord-/kaart-/draaiboek-/uitslaghash was vóór en na gelijk. De oude host-CLI en
zijn leeftijdsbeveiliging zijn niet omzeild.

## Nieuwe zelfstandige R2-repetitie

Het afzonderlijke concept `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6` met marker
`b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0` krijgt zijn **eigen** beperkte stagingmachtiging,
werkmap, journal en ontvangeropname. De R1-resultaten, films en vervaltijd worden
niet gewijzigd. Tot de host de nieuwe generatie en absolute eindtijd werkelijk
uitgeeft, blijven de R2-runtimepinnen leeg en weigeren de helpers uitvoering.

Gebruik voor een lange repetitie tijdig de gewone sessievernieuwing van dezelfde
fictieve accounts. Controleer de echte `/api/auth/session`-identiteit en SQL-rol
voordat cookies in de bestaande browsercontext worden vernieuwd. Herlaad het
actieve regievenster niet: dat zou zijn client veranderen. Sessieherstel verlengt
geen show-, engine-, publisher- of ontvangerscope. Bewaar iedere mislukte poging.

Bij een niet gestarte native uitslag biedt de bevoegde regie na echt adapterherstel
**Herstel 3D-voorbereiding**. Deze expliciete handeling behoudt de oorspronkelijke
presentatie-ID, officiële uitslag, seed en deelnemers. Zij bereidt alleen dezelfde
presentatie opnieuw voor; er is nog geen TAKE, onthulling, audio of winnaaractie.
Een verse native toepassing en werkelijk ontvangen beeld blijven noodzakelijk.
Een al gestarte of erkende presentatie kan via deze herstelactie niet herhalen.
