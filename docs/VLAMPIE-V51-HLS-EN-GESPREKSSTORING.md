# V5.1 · HLS-herhaling en afzonderlijke gespreksstoringen

Deze helpers werken uitsluitend met de twee expliciet vastgelegde besloten
volledige V5.1-shows op `https://milo-staging.dgwebservices.nl`:
`25adab81-caf4-4f25-b6c0-2cc3a30ba93a` met marker
`c5b67543-005d-42cc-9b80-1c0c36305683` en de afzonderlijke R2-show
`ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6` met marker
`b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0`. Ze gebruiken de bestaande fictieve
gezinnen, bestaande regiecontrole en actuele, beperkte rechten. Ze verlengen
geen machtiging, starten geen uitzending en wijzigen geen providerinstelling.
De centrale helper `rehearsal-targets.mjs` toetst daarnaast de werkelijk
uitgegeven generatie en absolute eindtijd. R2 heeft vóór uitgifte geen geldige
runtimepin; de voorbeeldconfiguratie met `null`-waarden kan niet starten.

De lokale tests gebruiken uitdrukkelijk controller-, netwerk- en mediadoubles.
Een groene test hieronder is geen uitgevoerde staging-, LiveKit- of tv-proef.
Werkelijke meetresultaten worden per afzonderlijke poging bewaard.

## HLS: maximaal 90 seconden naast de volledige show

[`rehearsal-hls.mjs`](../scripts/vlampie-v51/rehearsal-hls.mjs) koppelt op de
devhost `codex-worker-01` aan het bestaande fictieve gezinsvenster. Het leest
de huidige gezinsidentiteit en deelname via de gewone app-routes, vraagt één
normale ontvangermachtiging via `/cast` en daarna één kijkerstoken via `/token`
aan. Het deelt geen regiecookies met de ontvanger. De ontvangermachtiging is
overdraagbaar en blijft daarom alleen in het private werkdossier staan.

Maak een afzonderlijke configuratiefile met modus `0600`, in een eigen
canoniek, niet-gesymlinkt dossier met modus `0700`. Neem de huidige waarden
over uit de geverifieerde volledige repetitie; gebruik geen oude R1–R4-sessie.

| Veld | Waarde |
| --- | --- |
| `version` | `1` |
| `origin` | `https://milo-staging.dgwebservices.nl` |
| `gameId` | `25adab81-caf4-4f25-b6c0-2cc3a30ba93a` |
| `marker` | `c5b67543-005d-42cc-9b80-1c0c36305683` |
| `ownerId` | `23258f80-b4b4-490b-84a3-81cf5ae0416e` |
| `generation` | `6`, de voor deze proef geverifieerde producer-generatie |
| `expiresAt` | `1797433053321` (16 december 2026, 14:57:33 UTC); de proef verlengt deze machtiging niet |
| `realParticipants` | `0` |
| `syntheticFamilies` | `true` |
| `familyIndex` | `0` of `1`, passend bij het bestaande gezinsvenster |
| `familyBrowserFile` | Absoluut pad naar diens bestaande private CDP-metadatabestand |
| `workRoot` | Absoluut pad naar een afzonderlijk bestaand `0700`-meetdossier |
| `seconds` | `90` voor de volledige decoderherhaling |

Optioneel mogen `receiverClockFile` en `sourceClockFile` samen verwijzen naar
werkelijk verse, gevalideerde NTP-metingen met dezelfde tijdbron. Zonder deze
meetgegevens blijft de vertraging tussen hosts nadrukkelijk **ongeverifieerd**.
Een zichtbare tijdcode of een oude klokmeting is geen bewijs voor een p95-doel.

Start pas nadat de echte tv-feed actief is, 720p-beeld wordt gepubliceerd en de
gewone programmamix hoorbaar is. De bestaande ontvanger wacht maximaal circa
20 seconden op werkelijk beeld en positief PCM van zowel WebRTC als HLS,
daarna begint de meting. Plan de bestaande showaudio zo dat er ook in de
laatste twintig meetseconden werkelijk geluid is; voeg geen testtoon toe om
ontbrekend spelgeluid te maskeren. De kijkertoken wordt niet tussentijds verlengd.

Voor de eerste native animatie wordt de eigen tv-feed al vóór de bingoclaim
warmgestart. Het eerste decodermeetvenster begint bij de eerste werkelijk
gecommitteerde kwalificerende bal, vóór de bestaande eenmalige baluitspraak.
`readV51HlsDecoderStarted` wacht alleen op het echte starten van beide
ontvangstroutes en claimt expliciet geen gemeten geluid. Daarna klinkt precies
de normale voorbereide baltekst; de gewone claims en het meldvenster van
30 seconden volgen. `readV51HlsWarmup` vereist vóór TAKE vervolgens de verse
fase `measuring`, die de bestaande ontvanger pas na werkelijk 720p-beeld en
positieve PCM op beide routes bereikt. Vlampies resultaat-hold heeft geen
achtergrondmuziek: pas na de claimstilte met de decoder beginnen kan daarom
geen geluidsbewijs opleveren. Er wordt geen extra testtoon, herhaalde bal of
voortijdige winnaaruitspraak gebruikt om die gate te vullen.

De beide poorten lezen uitsluitend de private pointer
`hls-first-native-observation.json`, de bijbehorende begrensde configuratie en
de echte decoderprogressie. Ze veranderen geen speltijd, uitslag of
uitzendbron. Bij ontbrekend of verlopen bewijs stopt de nieuwe runner vóór
de betrokken uitspraak/TAKE; de duurzame intentie voorkomt overslaan of
herhalen bij herstel. Het tweede venster krijgt een nieuw normaal kijkrecht
en een verse klokmeting en begint tijdig om met het eerste venster te
overlappen, rond het lopende native spel en de terugkeer naar 2D. Het officiële
resultaat wordt nooit opnieuw onthuld om een meetvenster te herhalen.

De afzonderlijke devhelper `rehearsal-hls-control.mjs` gebruikt uitsluitend het
bestaande regievenster en de gewone `programBroadcastRequest`-routes. `inspect`
doet vier GET-aanvragen; `start-hls` bewaart eerst een duurzaam verzoek-ID en
doet hoogstens één normale POST. De actuele eigenaar, producer, verborgen
V5.1-fixture, generatie 6, vaste eindtijd, 720p30-profiel en afgeschermde
uitzendroute moeten kloppen. De bestaande ontvangermachtiging moet naar de
eigen staging-WSS-host wijzen. Een al beschikbare feed wordt hergebruikt.
Er wordt geen provideraccount, room, publisher, toestemming of verloopdatum
vernieuwd. Start deze helper pas bewust vlak vóór de gemeten Plingo-proef.
Een onbevestigd verzoek krijgt geen automatische mutatieretry.

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-hls-control.mjs /private/v51/owner-hls-config.json inspect
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-hls-control.mjs /private/v51/owner-hls-config.json start-hls
```

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-hls.mjs /private/v51/hls-config.json
```

Elke uitvoering krijgt een nieuw `hls-<tijd>-<uuid>`-dossier. Daarin blijven de
private ontvangermachtiging, `attempt.json`, het gewone ontvanger-`report.json`,
de daadwerkelijk opgenomen WebRTC-/HLS-films en `comparison.json` bewaard.
Een mislukte poging wordt niet vervangen of opnieuw als geslaagd geëtiketteerd.
De helper publiceert niets en gebruikt de bestaande decoder, HTTP-beperkingen,
DNS-controle, HLS-player en ontvanger uit de V5-meetroute.

Controleer decoderframes en echte framerate, framegaten boven 100 ms,
`bufferStalledError`, herstel met een nieuw gedecodeerd beeld én positief PCM,
ongeldige tijdcodes en de status van de klokmeting. Deze ene ontvanger bewijst
geen 200-kijkerscapaciteit. Hij is evenmin een fysieke Chromecast-, AirPlay-
of OBS-proef.

De V5.1-opdracht noemt een eerdere hapering van **533 ms**. Daarvoor is in de
aanwezige historische meetbestanden nog geen oorspronkelijk bewijs gevonden.
Het wel aanwezige [firewall-hertestrapport](LIVEKIT-FIREWALL-HERTEST-2026-11-22.md)
beschrijft **842 ms** in `mixed-one-second-r4`. `comparison.json` houdt beide
waarden en de ontbrekende referentie expliciet apart. Een enkele herhaling
naast de show heeft bovendien andere belasting dan die eerdere gemengde proef.

## Extra handmatige gespreksstoringen

[`rehearsal-call-failure.mjs`](../scripts/vlampie-v51/rehearsal-call-failure.mjs)
levert `createV51CallFailureRehearsal`. De normale volledige browserrunner kan
de volgende expliciete hooks direct na het tweede bestaande geplande belblok
en negen afgehandelde prijsstappen uitvoeren:

```json
{
  "afterCall": [
    {
      "callIndex": 1,
      "incidents": ["call-live-network-loss", "call-backstage-network-loss"]
    }
  ]
}
```

De twee geplande belmomenten blijven precies twee. Deze extra proeven zijn
handmatige technische calls: live-netwerkverlies en daarna optioneel
privé-netwerkverlies met fictief gezin B. Gezin A blijft beschikbaar voor de
onafhankelijke viewer-tokenvernieuwing. Beide gebruiken voorbereide
spraak; er wordt geen GPT-Live-sessie aangevraagd. De bestaande goedgekeurde
audiobank moeten vooraf gereed zijn. Vóór iedere afzonderlijke extra oproep
doorloopt gezin B opnieuw de normale werkelijke microfoon-/verbindingstest;
de belgeschiedenis blijft behouden. Beide geplande belblokken moeten al
duurzaam voltooid zijn en de onafhankelijke ontvanger moet daadwerkelijk
minstens één uur met positief geluid hebben gemeten. De oudere expliciete
route na alle tien resultaten blijft alleen als veilige compatibiliteitsroute
beschikbaar.

De poort gebruikt dezelfde normale regie- en gezinsbediening: voorbereiden,
uitnodigen, aannemen, privécheck en alleen voor de live-proef expliciet live
zetten. Een onafhankelijke ontvanger meet beeld en PCM. Afzonderlijke bekende
technische microfoonsignalen controleren dat privéregie en het andere gezin
niet in de programmamix belanden en dat de beller zijn eigen stem niet terughoort.

De proef probeert eerst daadwerkelijk 100% pakketverlies via Chromium CDP,
waarbij zij vóór, tijdens en na de ingreep RTP-, ICE- en roomstatistieken meet.
De lokaal uitgevoerde legacy- en ByRule/blockP2P-methoden stopten het echte
WebRTC-verkeer niet; dat negatieve bewijs blijft bewaard. Wanneer die
methoden geen werkelijke RTP-stilstand veroorzaken, mag uitsluitend het
NetworkService-kindproces van de eigen fictieve gezinsbrowser uitvallen.
Deze fallback verifieert PID, UID, starttijd, executablehash en Chrome-ancestry;
de hoofd-Chrome, regie, uitzending en het andere gezin worden niet geraakt.
De lokale proef zag daarmee minstens 2300 ms RTP-stilstand en herstel van
de hoofd-Chrome en HTTP. Dat is nog geen uitgevoerde staginggespreksproef.
Alleen een daadwerkelijk gemeten media-uitval én een normale gespreksfout
met `outcome: failed` en gesloten resources gelden als geslaagde foutafhandeling. Een normale
45-secondenafsluiting telt niet. Trekkingen blijven geblokkeerd en de bestaande
ronde, epoch, getrokken nummers, officiële resultaten en twee belcues blijven gelijk.

Na netwerkherstel moet het gezin een nieuw programmabeeld en werkelijk geluid
ontvangen. Het normale testgeluid wordt uitsluitend voor die retourcontrole
gebruikt. Zowel gezin als regie bevestigen de retour via afzonderlijke duurzame
request-ID's. Pas daarna vraagt de regie de gewone vrijgave aan; de handmatige
pauze blijft staan. Een timer wordt nooit als retourbewijs geaccepteerd.

Het journaal `manual-call-failure` legt elke intentie vóór verzending vast.
Bij een onderbroken, onzekere storingsfase worden de eigen CDP-pakketverliesregels
en offline-instelling hersteld,
maar de helper vraagt expliciete technische controle en herhaalt de ingreep
niet. Mislukking laat de gespreksblokkade staan; de helper wist geen andere hold.

## Gerichte lokale regressie

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node --test tests/vlampie-v51-hls-rehearsal.test.mjs tests/vlampie-v5-private-receive-probe.test.mjs tests/vlampie-v51-call-failure-rehearsal.test.mjs
```

Leg bij echte uitvoering per poging appcommit, native modulehash, generatie,
begin/eind, netwerksoort, originele meetbestanden en opname-SHA-256 vast.
Menselijke beoordeling van verstaanbaarheid, fysieke tv-apparaten en de twee
generale repetities houden hun eigen aftekening.

## Alleen-lezen telemetrie vanaf de bestaande RunPod-proxy

De volledige repetitie kan `telemetryFile` gebruiken wanneer de devmachine de
loopback-CDP-poort van de bestaande programmabrowser niet kan bereiken.
[`rehearsal-telemetry.mjs`](../scripts/vlampie-v51/rehearsal-telemetry.mjs)
gebruikt uitsluitend de al ingerichte RunPod-HTTP-proxy op poort `19123`.
Er worden geen extra poort, SSH-sleutel, infrastructuurdienst of browserlogin
ingericht. CDP blijft op de GPU-machine aan loopback gebonden.

Root controleert eerst dat deze bestaande poort ongebruikt is en maakt een
willekeurig 256-bits autorisatiegeheim. Het geheim staat uitsluitend in twee
private `0600`-configuratiebestanden: één op dev, één op de GPU-machine.
Beide bevatten `version: 1`, de bovenstaande volledige show/marker/origin,
`generation: 6`, de bestaande vaste eindtijd `1797433053321`,
`proxyOrigin: "https://4gfnut4nr5l0xr-19123.proxy.runpod.net"` en
`secret` als 64 kleine hexadecimale tekens. De serverconfig bevat daarnaast
`nativeConfigFile` en `outputBrowserFile`: bestaande private lokale bestanden.
De native-config moet dezelfde scope/eindtijd en `followEpoch: true` gebruiken.
Deze vaste proefconfiguratie geeft geen recht op een latere of andere generatie.

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/build-telemetry.mjs /private/v51/telemetry.mjs
node /private/v51/telemetry.mjs /private/v51/telemetry-server.json
```

De builder schrijft een nieuw `0600`-bestand en rapporteert alleen de bundlehash
en bronbestanden. Zijn expliciete entry en inerte `import.meta.url` voorkomen
dat een geïmporteerde native inspectie-CLI per ongeluk mee start. Een gerichte
subprocessregressie bouwt en executeert deze echte bundel.

De server biedt alleen `GET /observations` met het juiste `Authorization`-
geheim aan. Queries, POST, RPC, cookies en browser-Origin zijn geblokkeerd;
CORS wordt niet geopend. TLS loopt via de bestaande HTTPS-proxy. Header,
verbindingen, aanvraagtempo en antwoordgrootte zijn begrensd. De response bevat
alleen geselecteerde actuele native frame-/mond-/effectwaarden, publieke
spreekstatus en begrensde daadwerkelijke GPT-invoertranscriptdelta's uit het
lopende fictieve gesprek. Hij bevat geen CDP-adres, authcookie, providersleutel,
gereserveerde bal, winnaarnaam, backstage-audio of bedieningsfunctie.

Een oude native meting krijgt geen nieuwe bewijstijd. Een ontbrekende of te
oude meting blijft onbevestigd. Op de vaste eindtijd stopt de listener zelf;
afsluiten verwijdert alleen de eigen observer en verbreekt de eigen
CDP-observatieverbinding. De programmabrowser, publicatie en audio-eigenaar
worden niet afgesloten. De devclient heeft alleen `readNative`, `readOutput`,
`markInput` en `inputSince`: markeren is een lokale leescursor, geen remoteactie.

## Korte kijkerstokens voor de lange onafhankelijke opname

[`rehearsal-viewer-keeper.mjs`](../scripts/vlampie-v51/rehearsal-viewer-keeper.mjs)
koppelt op dev alleen aan het bestaande fictieve gezin A. Het vraagt iedere
vijftig seconden via de gewone gezinsroute een nieuwe kijkerstoken aan. De
onafhankelijke ontvanger leest die token alleen bij toetreden/herverbinden;
een bestaande opname of verbinding wordt niet opnieuw gestart.

Maak een afzonderlijke `0600`-configuratie met `version: 1`, `origin`, volledige
`gameId`/`marker`, `generation: 6`, `expiresAt: 1797433053321`,
`realParticipants: 0`, `syntheticFamilies: true`, `familyBrowserFile` als het
bestaande private CDP-metadatabestand van gezin A en `workDirectory` als een
canoniek bestaand `0700`-dossier met de naam `full-runtime`. De uitvoer is daar
altijd `viewer-session.json`, atomair vervangen met modus `0600`. De keeper
neemt een eigen exclusieve `viewer-keeper.lock`; een oude lock wordt niet
automatisch gestolen. Bewaar stdout/stderr privé als technisch log.

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-viewer-keeper.mjs /private/v51/keeper-config.json
```

Iedere vernieuwing controleert de normale gezinsidentiteit en uitzendstatus,
vraagt alleen `/api/broadcast/<show>/token` aan en verifieert de ontvangen
JWT-room, kijkidentiteit, geldigheid van 110–125 seconden en uitsluitend
abonnementsrechten. Media-, data- en metadatapublicatie zijn expliciet uit en
de lijst publiceerbare bronnen is leeg. Er wordt geen opslagstatus of cookie
uitgelezen/geëxporteerd en er loopt geen HLS-, provider- of publicatielus.

De oude first-only/gen5-helper wordt niet gebruikt. De keeper stopt op een
stopverzoek of zodra de vaste machtiging geen veilige korte vernieuwing meer
toelaat; hij verlengt of verkort geen JWT op papier. De bestaande korte token
verloopt normaal. Afsluiten koppelt alleen de eigen CDP-observatie los en ruimt
de eigen lock op; het gezinsvenster, de ontvanger, opname en publisher blijven
van hun bestaande eigenaar. Een onbereikbaar gezin, verkeerde scope of
ongeldige JWT stopt de keeper vóór een onveilige bestandsupdate.

## Klokbewijs tijdens de volledige ontvangeropname

De volledige ontvanger bewaart per werkelijk gedecodeerd beeld `at` en de
CRC-gecontroleerde `sourceAt`. Een verschil tussen die tijden is pas een
latencymeting wanneer beide machineklokken voldoende zijn begrensd. De oude
preflight wordt niet als bewijs voor een latere opname gebruikt.

[`rehearsal-full-clock.mjs`](../scripts/vlampie-v51/rehearsal-full-clock.mjs)
gebruikt uitsluitend het bestaande Python-NTP-script met SHA-256
`cadcc6af1d3390104ad748c5e2c33e5fd46619d222952e669181d383e6c481c3`.
Er zijn geen CDP-, app-API-, provider-, klokinstel- of firewallhandelingen.
Elke meting stuurt per machine drie bestaande RFC5905/NTPv4-clientvragen aan
`time.cloudflare.com` op de vastgelegde IP-route. De query's wijzigen geen
systeemklok en zijn geen NTS-geauthenticeerde tijdsynchronisatie.

De private configuratie gebruikt `version: 1`, de vaste fullshow-ID en marker,
`generation: 6`, de bestaande onveranderlijke `expiresAt: 1797433053321`,
staging-origin, `realParticipants: 0`, `syntheticFamilies: true` en het absolute
bestaande `workDirectory` dat eindigt op `full-runtime` en mode `0700` heeft.
De passieve DEV-collector start zo:

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-full-clock.mjs watch /private/full-clock-config.json
```

Start hem vóór de ontvangstopname. `v51ClockSourceArgv()` levert de vaste
RunPod-MCP-opdracht voor `/tmp/vlampie-v51-browser-20261216/ntp-clock-v51.py`;
de opdracht controleert diezelfde SHA vóór uitvoering. Er worden geen nieuwe
RunPod-credentials of externe listeners aangemaakt. Lever de werkelijke
MCP-uitvoer via `publishV51ClockSource(config, result, {reason})` aan. Gebruik
`reason: 'start'` vóór het begin, iedere circa vier minuten `periodic`, en
`end` na het laatste ontvangen beeld vóór het verlopen van de bestaande scope.
`hls` mag worden gebruikt voor een extra verse HLS-paarmeting.

Na ieder nieuw bronbewijs meet de DEV-collector onmiddellijk zijn eigen drie
pakketten. Alleen een bronmeting van maximaal twintig seconden oud, een
lokale meting van maximaal tien seconden oud en onderling hoogstens vijftien
seconden verschil kunnen een archiefpaar vormen. De bestaande
`commonNtpClockBounds` controleert alle zes request-/replypakketten opnieuw.
Volledige paren komen exclusief en duurzaam in
`full-runtime/clock-samples/<timestamp>.json` met mode `0600`. Mislukte of
ontbrekende metingen worden als onbewezen gemeld. De collector stopt op
SIGINT/SIGTERM of de vaste expiry en verwijdert alleen zijn eigen lock.

De pure functie `analyseV51ReceivedLatency({config, frames, pairs})` controleert
ook bij analyse elk opgeslagen pakketpaar opnieuw. Zij verdeelt de echte
ontvangerframes over de omringende klokparen, maximaal vijf minuten uiteen.
Begin- en eindgrenzen moeten na vijftien ppm drift per machine verenigbaar
blijven. Een klokstap, ontbrekend eindpaar, te grote pauze of gewijzigde
pakketten levert expliciet onbewezen frames op. De rapportage bewaart de ruwe
onbewezen verschillen apart en toont voor bewezen segmenten p50/p95/p99,
onder-/bovengrenzen en maximale onzekerheid. Een geslaagde softwaremeting
blijft afzonderlijk van fysieke OBS-, Chromecast- en AirPlay-proeven.

Lokaal zijn de zeven gerichte regressies uitgevoerd met gesimuleerde,
onafhankelijk door de bestaande Python-parser gecontroleerde NTP-pakketten.
Dat test collector-, privacy-, timing- en analysegedrag; het claimt geen echte
netwerkmeting of volledige showlatency.

## Eenmalige sleutelrotatie van de nog niet gepubliceerde fullfixture

De voorbereiding van deze besloten proef bevatte een ongebruikte eigen
WHIP-ingress. Een normale `stop` schakelt die ingress uit; een volgende
`prepare` kan dezelfde sleutel hergebruiken. Voor een noodzakelijke rotatie is
uitsluitend voor de vaste fullfixture een hosthulpmiddel toegevoegd:
[`rehearsal-ingress-delete.mjs`](../scripts/vlampie-v51/rehearsal-ingress-delete.mjs).
Het is geen nieuwe app-API en wijzigt geen database rechtstreeks.

De echte herstelhandeling van 16 december is in deze volgorde uitgevoerd:
normale bevoegde regie-`stop`, doelhostcontrole van de gestopte privéshow,
serverzijde `ListIngress` voor uitsluitend zijn programmaroom, verwijdering van
de ene exact aan die show gebonden ingress, opnieuw `ListIngress` met nul
resultaten, en normale regie-`prepare`. De nieuwe sleutel is via SHA-256 met de
oude vergeleken en verschilt. Providerkeys en streamkeys blijven in bestaande
beschermde hostconfiguratie en private overdrachtsbestanden; geen WHIP-pad of
plaintextsleutel wordt als diagnostiek teruggegeven.

De deleteguard vereist de vaste fullshow-ID, eigenaar, marker, versie51,
actieve gen6 en oorspronkelijke expiry, handmatige pauze vóór ronde1, nul
ballen/resultaten en geen pending bal, call of hold. De ingress moet exact
bijbehorend ID, room, participant, Vlampie-sourcenaam en WHIP-type hebben.
Dubbele of afwijkende bronnen weigeren vóór verwijderen. De gewone app en
andere rooms/shows blijven intact. Het bestaande systemd-media-drop-in gebruikt
`/etc/milobingo-broadcast/staging.json`; dit pad wordt met dezelfde beschermde
configuratievalidatie gelezen en de beheer-API moet de staging-origin behouden.

Een aparte contractregressie bevestigt dat de hosthelper voortaan de gekozen
show in `/uitzending?show=…#obs=…` bewaart. De OBS-token blijft alleen in het
URL-fragment. Drie gerichte protocoltests en lint zijn lokaal geslaagd; de
werkelijke rotatie is afzonderlijk vastgelegd in de private
`full-runtime/ingress-delete-host-response.json` en de normale stop-/prepare-
responses. Dit bewijst een technische rotatie, geen OBS- of tv-repetitie.

De nieuwe R2-coördinator `rehearsal-hls-watch.mjs` start uitsluitend twee
ontvangermeetvensters. Start eerst de gewone eigen HLS-feed via de bestaande
ownerroute. De coördinator wacht daarna op de duurzaam opgeslagen werkelijke
kwalificerende commit in `show-journal/rehearsal.json`; hij voorspelt geen
nummer en voert geen spelhandeling uit. Na het ophalen van de normale korte
kijkrechten schrijft `onPrepared` de private pointer naar de werkelijke
receiverprogressie. De bestaande voor-spraakpoort wacht op decoderbootstrap,
waarna alleen de normale nummeruitspraak klinkt. De vóór-TAKE-poort blijft
werkelijk 720p-beeld en positieve PCM vereisen.

Het tweede venster volgt de echte `source3DAt` uit
`show-journal/full-show-ports.json`. Het begint uiterlijk 10 seconden na TAKE,
of eerder wanneer dat nodig is om met het eerste meetvenster te overlappen.
Elk venster gebruikt afzonderlijke normale kijkrechten en gevalideerde
NTP-pakketten uit `clock-samples`, maximaal vier minuten oud bij starten.
Ontbrekende of verouderde klokgegevens stoppen de meting; zij worden nooit
als verse gegevens aangemerkt. Een meetfout herhaalt geen onthulling.

Alle R2-templates in `full-runtime-r2` hebben aanvankelijk `generation:null`.
Vul die uitsluitend uit de werkelijk opgeslagen definitieve
`bootstrap-authority-attempt1/final-binding.json`, nadat die binding ook exact
in `rehearsal-targets.mjs` is vastgelegd. De uitgegeven R2-eindtijd blijft
ongewijzigd. De telemetrysecret wordt apart door de rootagent in private
bestanden geplaatst. Start geen template met placeholders.

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-hls-watch.mjs /private/full-runtime-r2/hls-watch-config.json
```
