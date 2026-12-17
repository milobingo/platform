# V5.1 — werkelijke R3-uitvoering op besloten staging

Dit is een voortgangsregistratie, geen vrijgave. `approvedGames=[]`, productie,
de 490 originele Unreal-bestanden en oudere proefresultaten blijven behouden.
De volledige show, ontvangen films en storingsproeven worden pas als geslaagd
vermeld nadat hun afzonderlijke daadwerkelijke bewijzen beschikbaar zijn.

## Versies en oorspronkelijke machtiging

- Appcommit `9004aca299109d60c0a6a27adf0bc91600a889ad`;
  [beschermde staginguitrol 49880277507](https://github.com/milobingo/platform/actions/runs/49880277507),
  release `49880277507-1`, configuratie `staging-vlampie-v51-full-r3-2026-12-16`.
- Private R3-helpers zijn één keer gebouwd vanaf
  `00a359f423c6de93b6824679ca8e5b39fd0c4645`; de 177 oorspronkelijke bestanden
  en runtime-manifest zijn daarna niet opnieuw gepind of overschreven.
  Vier ontbrekende CLI-/browserafhankelijkheden zijn afzonderlijk toegevoegd
  uit dezelfde revisie, met eigen hashes en een bewijs dat de bestaande bytes
  gelijk bleven. Latere broncorrecties gelden voor volgende builds.
- Nieuwe besloten show `fe57ac30-6154-4f65-8c5a-59709715438b`, generatie 12.
  Oorspronkelijke machtiging: **16 december 2026, 19:06:36.789 tot
  23:06:36.789 UTC**. Geen verlenging of vervanging van de scope.
- RunPod `4gfnut4nr5l0xr`, Unreal 5.9 Preview 2 CL60738873,
  dezelfde B5-module `08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6`.
  Productie blijft op `d7d1495` / release `45229874387-1`.

## Daadwerkelijk afgeronde voorbereiding

| Controle | Status en feitelijk resultaat |
| --- | --- |
| Beginsituatie en fixture | Geslaagd: 19 bestaande spelstukken en hun revisies gelijk gebleven; één nieuwe besloten show en vier proefboekjes. Geen nieuwe accounts, rollen of bestellingen. |
| Regiehouder | Geslaagd: gewone claim, expliciete overname en herstel naar generatie 12. Oude generaties kunnen niet muteren. |
| Kaartuitgifte | Geslaagd: vier gewone registratieverzoeken en vier echte PDF-downloads. |
| Start en pauze | Geslaagd: gewone start; de eerste pauzeaanroep vanuit verouderde lokale draftcache deed geen HTTP-mutatie en is als onzekere stap bewaard. Eén expliciete gewone herlezing en daarna pauze leverden één HTTP200-pauzeactie op. Server gepauzeerd, nul ballen en uitslagen. |
| Bestaande spraakcache | Geslaagd: 127/127 gereed en hergebruikt; nul nieuwe providerfragmenten. |
| Nieuwe belclipbindingen | Geslaagd: 24 nieuwe imports/bindingen voor twaalf clips per spreker, met opnieuw gecontroleerde oorspronkelijke PCM en uitsluitend aantoonbare buitenstilte verwijderd. Geen oude goedkeuring overgenomen. |
| Nieuwe technische afspeelcontrole | Geslaagd: 24 volledige playbacks, twee private opnames, nieuwe gewone goedkeuringen en cacheherlezing; nul providerverzoeken. Dit is geen menselijke luisteraftekening. |
| Smalle regie | Geslaagd voor de uitgevoerde read-only browsercontrole op 320, 390 en 1920 pixels: geen documentoverloop of showmutatie. Geen fysieke tablet-/aanraakproef. |
| Native voorbereiding | Geslaagd: eerste werkelijke toepassing om 19:33:45.152 UTC, programma 1280×720 en onafhankelijke preview 640×360. Alleen deze voorbereiding bewijst nog geen ontvangen 720p30-uitzending. |

## Bewaarde fouten vóór de uitzending

De VPS-projectopslag kon geen 4KiB-proefbestand schrijven. Daarom staan private
IPC en metadata in een eigen 0700-map in `/dev/shm`; captures, JPEGs en DDC staan
in de bestaande eigen `/tmp`-werkmap. De oorspronkelijke B5-code verwacht dat
IPC en capture lexicaal naast elkaar liggen. De eerste native start na de
opslagaanpassing leverde daardoor geen platform-ACK of capture. Dat proces is
normaal en uitsluitend via zijn geverifieerde pidfd gestopt. Een exact
gecontroleerde symlink naar de eigen IPC-map herstelt het oorspronkelijke
B5-padcontract zonder nieuw native binary of wijzigingen aan het origineel.
Een afzonderlijke broncorrectie en negatieve tests maken dit reproduceerbaar.

De eerste softwarepublisher stopte vóór media bij het verkrijgen van de
bestaande programmamix. Alle 42 gemeten uitvoerverzoeken waren HTTP200 en de
publicatie/producer waren vers. Een afzonderlijke gewone herlezing bevestigde
`routing=false` terwijl de bestaande captureguard `routing=true` vereist.
De geplande volgorde was dus circulair: eerst publisher-ready afwachten,
daarna pas routing toestaan. De gewone routingactie en de volgende sole
publisher hebben vervolgens daadwerkelijk een werkende 720p-uitzending
opgeleverd. Een tussenpoging met een lege compositorjournal is vóór media
terecht geweigerd wegens een oude sequence. De volgende exclusieve werkmap
nam uitsluitend de gehashte bestaande journal over; de sequence bleef
oplopend. Alle eerste logs en configuraties blijven bewaard.

## Ontvangen deelproef en onderbreking, stand 20:33 UTC

De externe ontvanger nam vanaf **19:43:16.466 UTC** dezelfde echte
programmavideo en -audio op. De opening, het welkom, de uitleg en de eerste
nummeruitspraken zijn daadwerkelijk ontvangen. Dit is nog geen complete show
of kwalificerende Plingo-film.

Bij de twaalfde officiële bal, nummer 38, mislukte de audioreservering. De
gewone regie bewaarde precies de servermelding “De uitzendverbinding is
bezig. Probeer opnieuw.” Een onafhankelijk ontvangen interval bevatte 363
beelden en 122 stille audiosamples. Een verse, geserialiseerde read-only
controle bevestigde bovendien dat deze officiële uitspraak nooit duurzaam
was gestart. Na één gewone veiligheidspauze heeft de bestaande
`recover-ball`-route dezelfde officiële bal één keer voltooid: 373 ontvangen
beelden, twintig positieve audiosamples en geen nieuwe trekking. De volgende 48 ballen liepen weer via de normale route, tot en met bal 60. De oorspronkelijke fout blijft in
de proefjournal staan.

De afzonderlijke appcorrectie herhaalt alleen de expliciet getypeerde,
teruggedraaide opslagconflictrespons; nooit een onbekend antwoord, verloren
netwerkantwoord, geweigerde bevoegdheid of reeds gestarte uitspraak. De
achttien gerichte audiocontroles zijn geslaagd. Deze correctie is nog niet
in de lopende browser geïnjecteerd of tijdens een cue uitgerold.

De eerste strenge uurmeting heeft om **19:45:20.621 UTC** een werkelijke
beeldstilstand geregistreerd. Dat venster blijft mislukt; een gemiddelde
frequentie of latere goede beelden wissen deze fout niet. Een tweede,
afzonderlijk geregistreerd venster begon om **19:47:42.909 UTC** op dezelfde
recorder en eindigde eveneens **mislukt**, na 1685,866 seconden met vijftien
afwijzingen. Geen van beide metingen bewijst een ononderbroken uur.

Om **20:03:54.926 UTC** stopte de 3D-adapter op de lokale sidecarrespons
`409 native_request_inflight`. Dit is een afzonderlijke onvoorziene fout,
geen geplande uitvalproef of upstream-timeout. De native executable bleef
leven, maar zijn geldige presentatiepakket verliep en het 3D-beeld bevroor.
De actieve 2D-programmabron met geluid bleef werken. De oorspronkelijke
adapterlog, het pakket, ACK en laatste frame zijn apart gehasht bewaard.
Een begrensde, uitsluitend voor deze lokale afwijzing bedoelde correctie
wordt op een nieuw bronpad getest; de oorspronkelijke 42 bestanden blijven
bytegelijk. De begrensde lokale correctie leverde om **20:13:06.960 UTC** werkelijk
een nieuwe adapter, een neutraal herstelpakket en een bijpassend nieuw
native ACK. Het native proces en de capture-identiteit bleven gelijk; er
werd geen oude bal, spraak of resultaat opnieuw afgespeeld. Dit herstel
bleek niet duurzaam: de nieuwe adapter stopte om **20:14:29.958 UTC** met
upstream `409 conflict` na 5876 ms, een andere fout dan de lokale sidecarafwijzing.

De gelijktijdige 2D-meting van 20:06:55–20:07:03 laat het onderscheid tussen
tellers zien: circa 30,07 gecodeerde beelden/s, 29,93 gedecodeerde beelden/s
en 28,16 browserpresentatiecallbacks/s. Dat bewijst **geen stabiele ontvangst
op 30 fps** en is geen meting van bewegend 3D-programma. Voor de verdere
analyse blijven unieke bronframes, presentatiegaten en de exacte bron
afzonderlijk gerapporteerd.

De gewone SSR-sessies vernieuwden zichzelf omstreeks 20:09:47/48 UTC. De
drie oorspronkelijke fictieve identiteiten en rollen zijn daarna via hun
normale identity-GET gecontroleerd. De proefmachtiging eindigt nog steeds
om 23:06:36.789 UTC; er is geen scope of recht verlengd.

## Tweede media-uitval en gerichte correctie

Om **20:15:34.022 UTC** eindigde ook de softwarepublisher. Zijn laatste
meetpunt meldde `active=false` en `audioReady=false`, terwijl de zichtbare
show-, generatie-, routing-, producer- en outputleases nog geldig waren.
De bron bevatte een herstelwatchdog na vijf seconden bij een nog lopend
verzoek met een bestaande timeout van zeven seconden. Dit gedrag is
lokaal gereproduceerd en gecorrigeerd. De historische meting bewijst niet
dat dit de exacte oorzaak van deze specifieke uitval was.

De show staat veilig gepauzeerd bij officiële **bal 61, nummer 56**. De
60 eerdere uitspraken hebben ontvangen bewijs. Voor bal 61 bevatten 336
werkelijk ontvangen frames en 226 PCM-metingen geen positieve spraak.
Een afzonderlijke geserialiseerde read-only databasecontrole bevestigde
omstreeks 20:23 UTC `officialAudioStarted=false` en `transportReady=false`,
zonder spel-/outputwrite of provideractie. Dit historische bewijs geeft
geen toestemming tot later afspelen: daarvoor zijn opnieuw een verse
controle en hersteld beeld/geluid vereist. Er zijn nog nul officiële
ronde-uitslagen en geen nieuwe volledige Plingo-opname.

De onafhankelijke recorder is om **20:19:50.959 UTC** via zijn exacte
procesidentiteit en normale SIGTERM geflusht. Het 597.319.500 bytes grote
RAW-bestand is gehasht, behouden en bovendien privé/fsync op de doel-VPS
gearchiveerd. SHA-256:
`e0f994b4062d77c56ebb77d5fcb110bf2163ed993352f5a73b62daba2fe4e500`.
Dit is een onderbroken deelopname, geen complete show of geslaagde uurproef.

De PostgreSQL-regressie reproduceerde afzonderlijk snapshotconflicten
bij gelijktijdige studio-/outputupdates. Een expliciete opt-in lockt de
spelrij en bijbehorende outputrij vóór actuele autorisatie en wijzigingen.
Andere transacties behouden SERIALIZABLE; nullable guards en conceptshows
blijven werken. Zie [de beperkte transactiewijziging en metingen](VLAMPIE-V51-OUTPUT-LOCKED-STATE.md).
De gecombineerde nieuwe lokale PostgreSQL-/handler-/audio-/projectietest
slaagde met **70/70, nul skips**; de studio-stressproef met 64 verzoeken
naast losse schrijvers had p95 30,95 ms. Twee echte lokale Chromiumproeven
bevestigden behoud tijdens een verzoek van 5,75 s én afwijzing bij werkelijk
leaseverval. Dit zijn componenttests, geen vervanging van mediabewijs.

[App-PR #31](https://github.com/milobingo/platform/pull/31) is samengevoegd
naar main `43db3e3672c5523e85276dbb513b5b017b30b23a`.
De [exacte main-CI 49901814096](https://github.com/milobingo/platform/actions/runs/49901814096)
is volledig geslaagd. Ook de
[volledige helper-CI 49905134931](https://github.com/milobingo/platform/actions/runs/49905134931)
voor PR #23 op `033d5802c8c02f4b2a7ff1d3fdada054742533f1` is geslaagd,
inclusief de daadwerkelijke media- en heartbeatcomponentproeven. Deze
bron-/CI-bewijzen bevestigen nog geen nieuwe werkelijke uitzending.

## Beschermde hersteluitrol en opslag, stand 21:56 UTC

De eerste twee pogingen van
[beschermde uitrol 49904956465](https://github.com/milobingo/platform/actions/runs/49904956465)
hebben compile-, type- en standalonebouw afgerond, maar zijn vóór activatie
mislukt. De generieke brokerfout benoemt geen exacte afwijzingsregel.
Tijdens deze mislukte pogingen bleef de oorspronkelijke `9004aca` actief.
De derde poging is inmiddels volledig geslaagd; de afzonderlijke healthcheck
bevestigt `43db3e3672c5523e85276dbb513b5b017b30b23a`, release
`49904956465-3` en dezelfde oorspronkelijke R3-configuratie. De bestaande
regiepagina en generatie zijn hiermee niet opnieuw geclaimd of herladen.

Een afzonderlijke passieve meting van poging twee zag de eigen buildmap
verschijnen en verdwijnen. De laagste gemeten vrije ruimte was
4.121.559.040 bytes, onder de ongewijzigde vloer van 4 GiB. De grootste
werkelijk waargenomen standalone-boom was 301.470.893 bytes. De bijbehorende
asynchrone capaciteitssnapshots waren deels onvoldoende. Dat toont
capaciteitsdruk; het bewijst niet de exacte foutregel of een gelijktijdige
finale artifactmeting. De bestaande helper houdt de volledige buildmap en
het bronarchief tot na zijn postbuild-capaciteitscontrole vast.

Vijf uitsluitend eigen verlopen staging-codekopieën zijn afzonderlijk volledig
gearchiveerd met inhoudshashes, metadata en fsync/readback, en daarna via de
expliciet begrensde opruimroute verwijderd. De actuele en vorige release,
alle andere releases, runtimeconfiguraties, shows en opnames bleven behouden.
De extra ruimte is geen garantie dat een volgende capaciteitstoets slaagt.
De derde expliciete poging van dezelfde uitrol is geslaagd, met een nieuw
passief venster voor uitsluitend poging drie. Dat venster eindigde vanzelf
na het verschijnen en verdwijnen van de eigen buildmap: 1087 monsters,
laagste vrije ruimte 4.419.821.568 bytes en grootste geobserveerde
standalone-boom 301.470.810 bytes. Ook deze geslaagde poging bevatte
asynchrone negatieve artifact-/vrije-ruimtevergelijkingen. Zulke metingen
kunnen vóór of na de werkelijke controle vallen, bijvoorbeeld tijdens de
candidatekopie; ze bewijzen geen weigering door de helper. De werkelijke
workflow en healthcontrole zijn hier de uitrolgate. Geen guard of vloer is
verlaagd.

Het afzonderlijk toegestane opslagherstel is inmiddels werkelijk uitgevoerd.
De nieuwe achtrollenlijst is alleen-lezen gecontroleerd op procesidentiteit,
bron- en configuratiehashes. Een nieuwe ontvanger heeft werkelijk 720p-beeld
en positief testgeluid ontvangen. Dat bewijst de nieuwe transportvoorbereiding;
er is op dit meetpunt nog geen volledige Plingo-film of geslaagde nieuwe
uurmeting. Alle oorspronkelijke mislukte uurvensters, de onderbroken RAW
en alle uitrolfouten blijven bewaard.
De oorspronkelijke private runtime-manifesten, scope-eindtijd en opnames
worden niet overschreven. Productie en `approvedGames=[]` blijven onaangeroerd.

Voor een latere afsluiting wordt de werkelijk actieve ontvanger eerst normaal
geflusht en blijft de volledige nieuwe RAW met SHA veilig in de eigen SHM-map.
Na de gewone intrekking van eigen rechten en eigen procesafsluiting volgt
eerst herstel van de normale stagingconfiguratie via de beschermde route.
Pas na geslaagde uitrol, healthcontrole en verdwenen buildwerk wordt een
grote nieuwe RAW naar de VPS gekopieerd, met behoud van de 4 GiB-vloer en
hash/fsync/readback. Een offline archivering na scope-einde verlengt geen
showrechten; de bron blijft behouden totdat de duurzame kopie bewezen is.

## Afzonderlijke hervatfouten vóór de nieuwe baluitspraak

De eerste expliciete hervatpoging stopte bij een ontbrekende lokale
`@playwright/test`-dependency in de private helperoverlay. De bestaande,
gehashte dependency is daarna via een expliciete lokale koppeling bereikbaar
gemaakt; de 177 oorspronkelijke runtimebronbestanden bleven gelijk. De echte
module-import is afzonderlijk getoetst zonder de showfunctie uit te voeren.

De volgende poging stopte tijdens de alleen-lezen controle op de bewaarde
bal: de oude gebundelde transactie gebruikte `SERIALIZABLE` met
`FOR UPDATE` en eindigde na zes conflicten. Er werd geen hervat- of
spraakactie bereikt. De oorspronkelijke fout en journalmetadata blijven
behouden. Een aparte hostobservatie gebruikt nu een begrensde
`SERIALIZABLE READ ONLY DEFERRABLE`-snapshot, zonder rijvergrendelingen.
De bal-, cue- en bevoegdheidsvoorwaarden zijn bytegelijk gebleven.
Zeven gerichte lokale PostgreSQL-controles verifieerden de werkelijke
transactie-instellingen, twaalf consistente spel-/uitvoerparen tijdens
28 gelijktijdige schrijftransacties, de weigering van een schrijfpoging
en het weigeren van een reeds gestarte of gewijzigde bal. Dit bronbewijs
is geen ontvangst- of afspeelbewijs van de bewaarde bal.

## Hervatpogingen en tweede mediaonderbreking, stand 22:22 UTC

De pogingen blijven afzonderlijk in hun oorspronkelijke dossiers staan:

| Poging | Werkelijke uitkomst |
| --- | --- |
| FULL4 | Stopte vóór de showfunctie op een ontbrekende lokale `@playwright/test`-dependency. De expliciete dependencykoppeling en echte inerte import zijn daarna gecontroleerd; geen bal- of spraakactie uit deze poging. |
| FULL5 | Stopte vóór hervatten of spraak op zes `40001`-conflicten in de oude alleen-lezen hostobservatie. Geen herhaling van de bal uitgevoerd. |
| FULL6 | De echte `READ ONLY DEFERRABLE`-observatie slaagde. De bewaarde bal werd één keer normaal uitgesproken; alle 66 bevestigde ballen hebben daadwerkelijk afspeel-/ontvangstbewijs. Het gewone eerste claimverzoek eindigde om 21:57:06.864 UTC op `409/conflict`; de eerdere gewone melding en het gesloten venster blijven behouden. Nul uitslagen. |
| FULL7-v2 | Na nieuw mediabewijs volgde één expliciete gewone hervatting van dezelfde gepauzeerde stand, zonder trekking of spraak. Vanaf het werkelijke ACK werd 15.373 ms alleen-lezen gewacht; dit is een lokale hervatanker, geen serverklokclaim voor Vlampie. Het eerste nieuwe gewone meldverzoek eindigde om 22:18:52.274 UTC op `409/conflict`. De nieuwe intentie en alle eerdere IDs blijven bewaard; geen automatische nieuwe meldpoging. |

Tijdens de tweede ontvangerpoging stopten de programmamediatracks opnieuw,
met de laatste verse frames rond 22:02:33 UTC. De strenge uurmeting bleef
**mislukt**: 1.331,27 werkelijk geobserveerde seconden, met stilstands- en
verdwenen-ontvangerfouten. De opnamecontainer van het onderbroken hoofdstuk
is afgesloten en gehasht: 376.016.222 bytes, SHA-256
`a863777093de4b2c4a3c7510ba1ecf3ce77f482dbcfce2871be5188d9eb02746`.
Dit is behoud van de werkelijk ontvangen media, geen volledige-showclaim.

Een afzonderlijk toegestane programmeherstart met dezelfde app en oorspronkelijke
rechten is werkelijk uitgevoerd. Native en adapter zijn daarbij gelijk gebleven.
De bestaande ontvanger bleef draaien en nam de werkelijk nieuwe tracks op in
een nieuw hoofdstuk vanaf 22:13:55.732 UTC. Om 22:14:48.039 UTC bevestigde een
alleen-lezen controle 138 verse 720p-2D-frames en zes positieve PCM-monsters na
één werkelijk gewoon testgeluid. De nieuwe achtrollenlijst is om 22:16:04.425 UTC
gecontroleerd op kernelidentiteit en bron-/configuratiehashes. Een aanvankelijk
verkeerd beschrijvend schemalabel en de daarop geweigerde controle zijn bewaard;
alleen de expliciet gecorrigeerde lijst is als geldig bewijs gebruikt.
Dit herstel is geen geplande storingsproef en opent geen uur- of filmgate.

De normale afsluitbron voor werkelijk verse 2D en de afzonderlijke gewone
pauzevoorbereiding blijven onveranderd bewaard. Hun zeven respectievelijk
acht lokale controles bewijzen bronwerking, geen uitgevoerde cleanup.

## Derde bronuitval en afsluitvoorbereiding, stand 22:43 UTC

De laatst herstelde publisher verloor om **22:21:59.552 UTC** opnieuw zijn
capturemachtiging: de originele guard meldde `publication-stale` met een
publicatieleeftijd van **8.126 ms**. Het native proces, de adapter en de
read-only telemetry zijn niet herstart. Een afzonderlijke kernelobservatie
om **22:36:06.029 UTC** bevestigde dat exact de bekende publisher niet meer
bestond en de andere zeven bekende kernprocessen nog hun juiste identiteit
hadden. De fouttijd en de latere waargenomen afwezigheid blijven afzonderlijk;
er wordt geen exacte exittijd of pidfd-stop voor dit proces verzonnen.
De oorspronkelijke diagnostiek en laatste HTTP-metingen zijn gehasht bewaard.

Het tweede opnamehoofdstuk heeft zijn laatste frame om 22:22:00.426 UTC
geobserveerd en meldt daarna `recordingActive=false` en
`matchingCurrentTracks=false`. Een doorlopende lokale recorder is daarmee
geen bewijs van actuele ontvangst. De historische positieve 2D-/PCM-controle
van 22:14 blijft behouden en krijgt geen nieuwe media-, uur- of filmcredit.
De eerste volledige Plingo is nog niet uitgevoerd. De beperkte eerste-goalbron
blijft inert, zonder gematerialiseerde claimadmissie; R3 krijgt geen derde
publisher. Het visuele doel wordt in een nieuwe zelfstandige R4-proef hervat,
pas na behoud en normale afsluiting van R3.

Een nieuwe, afzonderlijk benoemde afsluitbron vereist de exacte remote
publisher-afwezigheid, de oorspronkelijke diagnostiek, het daadwerkelijk
beëindigde opnamehoofdstuk en een verse canonieke stand van 66 ballen,
nul uitslagen en geen open spelwerk. Een gewone `pause(true)` kan alleen
bij aantoonbare huidige bevoegdheid en volledig inactieve spraak/runner;
een al gepauzeerde stand geeft uitsluitend een read-only bevestiging.
Daarna zijn echte normale ontvangerflush, hashes van **beide** hoofdstukken
en de vier gewone intrekkingen vereist. Vijftien gerichte Node-controles
slagen, waaronder de echte `StudioEngine.pause`; negatieve gevallen omvatten
actieve spraak, open werk, gewijzigde identiteit, levende publisher en een
verkeerd of nog actief opnamehoofdstuk. De aparte Pythoncompaan behoudt de
process-/expiry-/490-bestanden- en B5-controles en claimt geen actuele 2D.
Alle bronnen zijn op dit meetpunt alleen voorbereid en gereviewd waar vermeld;
er is hierdoor nog geen pauze, intrekking of processtop uitgevoerd.
De oorspronkelijke eindtijd blijft **23:06:36.789 UTC**.

## Werkelijke gewone afsluiting en normale restore, stand 23:37 UTC

De [beschermde uitrol 49924526991](https://github.com/milobingo/platform/actions/runs/49924526991)
is volledig geslaagd. De onafhankelijke healthcheck bevestigde exact
`35fb808bc8a2024b95fe5a007adfd0de20ca1ac8`, release `49924526991-1`
en dezelfde oorspronkelijke R3-configuratie. Er is geen nieuwe claim of
publisher gestart en de eerste-goaladmissie is niet gematerialiseerd.

De bestaande externe ontvanger is normaal via zijn gecontroleerde pidfd en
SIGTERM gestopt. Beide ontvangen RAW-hoofdstukken zijn volledig geflusht en
hergehasht: **376.016.222 bytes** met SHA-256
`a863777093de4b2c4a3c7510ba1ecf3ce77f482dbcfce2871be5188d9eb02746`
en **140.945.998 bytes** met SHA-256
`ef27a72ad48d5112cabc2948baa7b5729cf2fd602065159f1504130d20a7e36f`.
Het echte eindrapport blijft **mislukt**; de latere afsluiting wist de
stilstanden, trackwissels of mislukte uurvensters niet.

Om **22:51:38.165 UTC** was de gewone API-afsluiting bevestigd: precies vier
HTTP200-antwoorden voor broadcast-stop en intrekking van de eigen engine-,
compositor- en OBS-rechten. Eigen regie-/gezinsviews zijn gesloten en de
regie- en producerlease zijn natuurlijk verlopen. De canonieke stand bleef
gepauzeerd op 66 ballen, nul uitslagen en geen open officieel werk. Het
canonieke SHA vóór en na is
`47835e672af452dd6ef837e30cfaee6c14e5aa6521fc2e47c70bb893d8a3e21b`.
Het checkpoint rapporteert uitdrukkelijk `mediaRecovered=false`,
`outputVerifiedNow=false` en geen actuele recorderclaim.

De eerste nativeprocesinspectie weigerde terecht het inmiddels meer dan
30 seconden oude checkpoint; daarbij werd geen signaal verstuurd. De aparte
read-only herlezing bewaart de originele vier actietijden en alle mislukte
mediafeiten. Alleen zes gewone GETs vanuit een inerte tab leveren een nieuw
observatietijdstip; geen appstart, producerboot of API-herhaling. Daarna is de nativeprocesafsluiting werkelijk bevestigd: zes eigen rollen
kregen normale pidfd-gebonden SIGTERM en twee bekende rollen waren al
afwezig. De eigen DEV-helpers zijn om 22:56:42 UTC normaal beëindigd en hun
CDP-metadata is vooraf behouden; ook de bijbehorende remote sampler is
afwezig bevestigd. De afzonderlijke NTP-pulsloop is onder eigen expliciete
stopopdracht beëindigd, met 62 klokparen en de laatste werkelijke puls om
22:56:39.644 UTC bewaard. Dit zijn afsluitbewijzen, geen film- of uuracceptatie.
De oorspronkelijke machtiging is op **23:06:36.789 UTC** zonder verlenging
vervallen. De normale stagingrestore is hieronder afzonderlijk bevestigd.

De eerste normale stagingrestore via
[49925374832](https://github.com/milobingo/platform/actions/runs/49925374832)
is om **22:55:20 UTC** na succesvolle bouw/standalone en vóór activatie
mislukt. De publieke health bleef daarom op `35fb808` met R3-configuratie.
De concrete oorzaak is nog niet bewezen; opslagdruk is een hypothese, geen
vastgestelde foutmelding. Het volledige log blijft bewaard. Het afzonderlijke
bronplan voor twee inmiddels inactieve eigen codekopieën is daarna pas na
expliciete review uitgevoerd, zoals hieronder vastgelegd.

Daarna is uitsluitend voor de twee oude eigen R3-codekopieën `9004aca` en
`43db3e3` een apart gecontroleerd archief uitgevoerd: **6.611 leden**,
**602.936.228 logische bytes**, volledig reconstrueerbaar uit de ongewijzigde
geverifieerde referentie en **195 nieuwe blobs** met 5.226 hergebruikte
bestanden. Het nieuwe archief is **26.365.790 bytes**, SHA-256
`a800636bcdf11adfa7ed730b91e5f41f0b813c6af8a8ebc61401ced91c414d94`.
Na volledige hash-/metadata-/reconstructiecontrole en fsync heeft root precies
deze twee CODE-mappen verwijderd. Actuele `35fb808`, de oude normale baseline,
alle andere releases en alle runtime-, env-, configuratie-, spel- en mediadata
bleven behouden. Dit is geen algemene schijfopruiming.
De [afzonderlijke normale hersteluitrol 49927192004](https://github.com/milobingo/platform/actions/runs/49927192004)
is volledig geslaagd. De onafhankelijke health om **23:06:37.768 UTC** bevestigt
`35fb808bc8a2024b95fe5a007adfd0de20ca1ac8`, release `49927192004-1`,
configuratie `staging-vlampie-v5-2026-12-15` en status `ok`. Eén toegestaan
passief venster eindigde zelfstandig na 153,644 seconden, uitsluitend voor
deze bouw. Het laagste gemeten vrije volume was **4.633.399.296 bytes**;
na verdwenen eigen buildwerk resteerden **7.338.160.128 bytes**. De asynchrone
bestandsmeting is geen bewijs van het exacte guardmoment en verandert de
oorspronkelijke restorefout niet in een bewezen capaciteitsfout.

Beide gehashte RAWs zijn nu ook duurzaam in dezelfde privé-Drive-map
bewaard: samen **516.962.220 bytes**, verdeeld over zes exacte delen met
reconstructiemanifesten. Google-SHA-256, grootte en uitsluitend eigenaarstoegang
zijn per deel daadwerkelijk gecontroleerd; een lokale reconstructiepass
behoudt beide oorspronkelijke hele hashes. De echte geflushte finalisatie is
mee opgeslagen. Het bewijs `74249678…` blijft uitdrukkelijk een archief van twee
mislukte hoofdstukken, geen Plingo-film of geslaagde uurmeting. Oorspronkelijke
SHM-RAWs blijven behouden; er is geen grote hostkopie gemaakt. De extra
verlopen R3-codekopie `35fb808` / `49924526991-1` is daarna afzonderlijk volledig
gearchiveerd en door root verwijderd: **3.306 leden**, **301.480.660 logische
bytes**, 102 nieuwe blobs en 2.614 hergebruikte bestanden. Het reconstrueerbare
archief bevat **13.272.962 bytes**, SHA-256
`b6b73e58be7cd594c2cb22f5a4c7bc0c076a2c1ddcd285c4e7befa8e51440425`.
Actuele normale release, oude baseline, oorspronkelijke release en alle data
blijven behouden.

Twee eerder volledig gecontroleerde eigen CODE-archieven zijn tevens in een
nieuwe privé-Drive-map bewaard: het archief van 1.004.691.352 bytes in tien
exacte delen en de referentie van 251.138.197 bytes in drie delen. Elk deel
en reconstructiemanifest is met de daadwerkelijke Google-SHA-256, grootte en
uitsluitend eigenaarstoegang gecontroleerd; één lokale reconstructiepass
behoudt de oorspronkelijke hele hashes. Na onafhankelijke herhash/review is
alleen het lokale duplicaat van het eerste archief verwijderd. De lokale
referentie voor verdere deduplicatie blijft behouden. Root heeft na
onafhankelijke herhash en remotecontrole uitsluitend de dertien tijdelijke
CODE-SHM-deelduplicaten verwijderd: **1.255.829.549 bytes**. Geen RAW is verwijderd.
Er zijn geen sessies of configuratiegeheimen naar Drive gekopieerd.

Na de werkelijk geslaagde R4-uitrol `0753e2e` / `49930657531-1` is uitsluitend
de inmiddels inactieve eigen normale codekopie `35fb808` / `49927192004-1`
volledig gereconstrueerd en door root verwijderd: **3.306 leden**,
**301.480.623 logische bytes**, archief **13.270.486 bytes**, SHA-256
`5da441327574addbfb6489dc2e6a32fa13a87ab0c399fd24a08e24caa1f6050d`.
Actuele R4-code, oudere baseline, oorspronkelijke release, env en alle andere
data bleven behouden. Dit creëert ruimte voor de begrensde HLS-proef en de
latere normale restore; het is geen R4-media- of showacceptatie.

Ook HLS telt mee in de begroting. De bestaande stagingopslag is ongeveer
1,407 GB; de geïnstalleerde onderhoudstaak bewaart bestanden 48 uur. De exacte
afgesloten eigen R3-namespace bevat 478.464.483 logische bytes; beide playlists
hebben een eindmarkering, de werkelijke provider meldt nul actieve encoders
voor alleen deze room en de bestanden bleven stabiel. Dit is uitsluitend
alleen-lezen vastgesteld: geen HLS-archief of verwijdering is uitgevoerd.
De R4-helper vereist HLS alleen bij de eerste kwalificerende bal en eerste
3D-overgang en meet twee vensters van 90 seconden. Na die werkelijke proef en
2D-retour kan een afzonderlijke gewone stopactie de encoder beëindigen terwijl
WebRTC 7.200 seconden blijft meten. Een feed van 10–15 minuten heeft circa
93,75–140,625 MB nominale payload, vóór overhead en bitratevariatie. Een latere
uitrol blijft aan de gewone capaciteitsguard gebonden; retentie en guards zijn
niet veranderd.

## Afzonderlijke familieclaim-broncorrectie

De twee `409/conflict`-uitkomsten worden niet als ongeldige kaarten of een
verkregen uitslag behandeld. De diagnose vond de bestaande combinatie van
een `SERIALIZABLE`-familieactie met verse compositor-ACKs die ook de spelrij
raken. De nieuwe bronroute vergrendelt uitsluitend voor besloten `begin` en
`claim` de bestaande spelrij en daarna de bestaande familierij, in één
`READ COMMITTED`-transactie. Bevoegdheid, actuele fixturetoegang, annulering,
eigen boekje en claimcontext worden na de locks gecontroleerd vóór duurzame
replay; spel- en familie-CAS blijven atomair. Ontbrekende familierijen en
andere mutaties krijgen deze route niet. De gewone Milo-route blijft gelijk.

Zeven gerichte echte PostgreSQL-regressies slagen, inclusief gelijktijdige
compositorvormige ACKs, rollback van beide rijen, duurzame replay zonder extra
straf, gewijzigde bevoegdheid/context en ontbrekende rijen. Samen met de vier
broadcast-PG-regressies zijn dat **elf werkelijke PostgreSQL-broncases**;
ze zijn geen actuele staging- of media-acceptatie. De oude fouten en normale
vensterduur van 30 seconden blijven ongewijzigd. Deze broncorrecties zijn
nog geen onderdeel van de werkelijke `43db`-uitrol.
[PR #32](https://github.com/milobingo/platform/pull/32) heeft inmiddels de
[volledige CI 49917753439](https://github.com/milobingo/platform/actions/runs/49917753439)
doorlopen op `93900bb920f85b6ab2fd67dff9472904e52220e5` en is om 22:30:20 UTC
samengevoegd naar `35fb808bc8a2024b95fe5a007adfd0de20ca1ac8`.
De [exacte main-CI 49921379938](https://github.com/milobingo/platform/actions/runs/49921379938)
is om 22:46 UTC als volledig geslaagd bevestigd. De daadwerkelijke uitrol
naar de oorspronkelijke R3-configuratie is daarna via `49924526991` volledig
bevestigd. Er volgde uitsluitend de gewone afsluiting, geen nieuwe claim
of filmacceptatie met deze correctie.

De beperkte eerste-prijsstapbron is vóór de derde bronuitval voorbereid en
lokaal tien keer gecontroleerd. Hij wordt nu niet uitgevoerd: de toekomstige
app-/claimadmissie is niet gematerialiseerd. De voltooide FULL7-hervatting en
alle oudere IDs blijven bewaard. Een latere volledige show vereist een
zelfstandige nieuwe R4-proef nadat R3 normaal is afgesloten; de bestaande
machtiging wordt daarvoor niet vernieuwd.

## Afzonderlijke HLS-broncorrectie, nog niet uitgerold

Een doorgaande afspeellijst bewijst niet dat HLS de actuele publishertracks
gebruikt. Een afzonderlijke broncorrectie vergelijkt daarom de echte
`EgressInfo.egress.media`-aanvraag met het huidige, uitsluitend geselecteerde
programmabeeld en -geluid. Een verouderde of onbekende binding geeft geen
beschikbare HLS-status en geen nieuwe casttoegang. De gewone startactie
weigert die binding zonder een encoder automatisch te stoppen of te dupliceren.
De bestaande bewuste route is: tv-uitvoer stoppen, de bevestiging afwachten,
en daarna opnieuw starten. Dat maakt ook een nieuwe segmentnamespace.

Bestaande ontvangerlinks blijven tot die bewuste stop hun oude feed lezen;
statuscontrole alleen repareert geen media. Onzekere providercompletion
houdt de bestaande begrensde lease en mag geen tweede encoder veroorzaken.
De 22 lokale SQLite-/handlercontroles met providerdouble en lint zijn
geslaagd. Daarnaast slagen vier gerichte echte PostgreSQL-controles:
besloten claim/save/revoke gebruiken verse vergrendelde spel-/uitvoerrijen,
blijven werken tijdens gewone heartbeats, en weigeren gewijzigde bevoegdheid
vóór provideracties en bevestiging. De gewone Milo-route zonder uitvoerrij
blijft werken. Ook `encoderActive` en `encoderStopping` onderscheiden een
actieve, stoppende of onbevestigde encoder van beschikbare media.
Deze bronwijziging is geen onderdeel van de werkelijke `43db`-uitrol
en geeft geen actuele HLS-ontvangst- of herstelclaim.

## Nog afzonderlijk te bewijzen

Nieuwe volledige Plingo-film met programmamix; alle zeven ontvangen spellen;
vier rondes/tien prijzen; echte GPT-Live- en gespreksproeven; de ononderbroken
uurmeting én volledige showduur; HLS-ontvangst; afzonderlijke processtoringen,
herstel, finale en definitieve opruiming/preservatie. Fysieke OBS, Chromecast,
AirPlay en twee menselijke generales blijven apart in
[het operatordraaiboek](VLAMPIE-V51-OPERATORREPETITIES.md).
