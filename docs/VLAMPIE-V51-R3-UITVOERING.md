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

## Ontvangen deelproef en onderbreking, stand 20:37 UTC

De externe ontvanger schrijft sinds **19:43:16.466 UTC** dezelfde echte
programmavideo en -audio. De opening, het welkom, de uitleg en de eerste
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

[App-PR #31](https://github.com/milobingo/platform/pull/31) bundelt deze
correcties voor de bestaande beschermde stagingroute. De volledige CI,
exact-main-CI en nieuwe werkelijke uitzending blijven afzonderlijke gates.
De oorspronkelijke private runtime-manifesten, fouten, scope-eindtijd en
opnames worden niet overschreven. Productie en `approvedGames=[]` blijven
onaangeroerd.

## Nog afzonderlijk te bewijzen

Nieuwe volledige Plingo-film met programmamix; alle zeven ontvangen spellen;
vier rondes/tien prijzen; echte GPT-Live- en gespreksproeven; de ononderbroken
uurmeting én volledige showduur; HLS-ontvangst; afzonderlijke processtoringen,
herstel, finale en definitieve opruiming/preservatie. Fysieke OBS, Chromecast,
AirPlay en twee menselijke generales blijven apart in
[het operatordraaiboek](VLAMPIE-V51-OPERATORREPETITIES.md).
