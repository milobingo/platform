# Vlampie V5: besloten servercontract

De proef gebruikt dezelfde `bingo_games`, `studio_outputs`, spel-API en producerlease als de bestaande regie. Er is geen nieuwe database, alternatieve loting of afzonderlijke spelstatus. De interfaceschakelaar verleent geen rechten.

## Serverconfiguratie

`VLAMPIE_V5_REHEARSAL` is één beschermde JSON-omgevingsvariabele. Zonder deze variabele, bij `enabled:false` of bij een ongeldige waarde is V5 uit.

```json
{
  "version": 1,
  "enabled": false,
  "environment": "https://milo-staging.dgwebservices.nl",
  "ownerId": "00000000-0000-4000-8000-000000000001",
  "gameId": "00000000-0000-4000-8000-000000000002",
  "profile": "duindorp-v22"
}
```

Vervang de voorbeeldidentiteiten door precies één toegelaten regisseur en diens bestaande Vlampie-proefshow. Het profiel is exact `duindorp-v22`. De oorsprong moet overeenkomen met `APP_URL`. Alleen `https://milo-staging.dgwebservices.nl` of loopback met expliciete lokale ontwikkelaanmelding is toegestaan; het productiedomein en `MAIL_ENVIRONMENT=production` worden geweigerd. De vlag staat niet in `NEXT_PUBLIC_*`, het showplan of browseropslag.

Voor de bestaande lokale ontwikkelaanmelding is uitsluitend `ownerId:"local-regie"` toegestaan wanneer de host loopback is, `NODE_ENV` geen `production` is en `MILO_LOCAL_AUTH=true`. Deze uitzondering verleent geen toegang op staging. Gehoste toegang blijft via gecontroleerde Supabase Auth en de bestaande private SQL-rol `regie` lopen.

## Alleen lezen

`GET /api/vlampie-v5?game={gameId}&regieId={clientId}` geeft uitsluitend voor die eigenaar en show:

```json
{
  "version": 1,
  "available": true,
  "profile": "duindorp-v22",
  "brandId": "vlampie",
  "scope": "private-rehearsal",
  "gameId": "…",
  "gameRevision": 1,
  "show": {"title": "…", "status": "running"},
  "control": {"id": "…", "until": 0, "active": false},
  "state": {
    "roundIndex": 0,
    "goalIndex": 0,
    "epoch": "…",
    "phase": "running",
    "paused": false,
    "drawn": [],
    "lastNumber": null,
    "officialBall": null,
    "pending": false,
    "hold": null,
    "pattern": {"id": "…", "title": "…", "variant": "fixed", "cells": [], "freeCenter": true}
  },
  "capabilities": {"draw": true, "studio": true, "sourceTake3D": false, "external": false},
  "studio": {"version": 1, "programme": {"source": "2d"}}
}
```

`studio` is de volledige bestaande, beperkte `studioStatus`-respons: producer, programme, preview, engine, compositor, snapshot, opdrachten, log en vervaltijden. Alleen de expliciet toegelaten Vlampie-projectie krijgt `profile`, `brandId` en `scope`. Milo's bestaande respons blijft ongewijzigd.

De nummerwaarde van een reservering, de nog niet getrokken reeks, gezin/accountgegevens, verborgen uitslagen, sleutelhashes en uitzendtokens staan niet in deze respons. `pending` is alleen een boolean. Een andere show of eigenaar geeft `404` zonder showmetadata. Een speler krijgt `403`; de Node-router weigert een ontbrekende aanmelding met `401`. Het endpoint schrijft geen spel- of uitvoergegevens en start geen audio. Aanvullend bevat het `minigames` met de zeven V22-codes en `resultPresentation` met uitsluitend de voorbereidingsstatus.

De beschermde fixture draagt daarnaast `technicalFixture.tag="vlampie-v5-rehearsal-v1"`, `testOnly:true` en een expliciete lijst fictieve gezinsaccounts. Game-, livefeed-, chat- en bestelroutes controleren die toegang vóór lezen, caches en mutaties. Gewone spelers, andere hosts en alle sessies bij een uitgeschakelde omgevingsvlag krijgen geen toegang. De fixture verschijnt niet in hun lijsten. Publieke spelregels en OBS-links blijven voor deze proef geblokkeerd.

## Trekking en officiële audio

Gebruik de bestaande `POST /api/bingo/games/{gameId}/reserve` en `/commit` met `X-Vlampie-Bingo: 1`, actuele `regieId` en één vast `requestId` per handeling. De reservering inclusief token is een privaat spelantwoord; alleen een nummerloze molen mag deze ontvangen. Een netwerkherhaling gebruikt hetzelfde verzoekkenmerk.

Na commit bindt `officialBallBinding` show, ronde, epoch, commit-ID, index, nummer, tijd en uitspraakbeleid. De bestaande `audio-cue` voor `official-ball` accepteert dit Vlampie-profiel alleen binnen de serverallowlist. De tekst komt uit `bingoNumberText(number,'vlampie')`. De bestaande `output-audio-start` legt het eerste afspeelrecht atomair vast; dezelfde bal krijgt na herladen of een tweede uitvoervenster geen tweede recht. Dit bewijst eenmalige servertoelating. Verstaanbaar geluid en echte OBS-uitvoer moeten daarnaast met hun daadwerkelijke componenten worden beproefd.

Pauze, meldvenster, uitslag, minigame, belblokkade en de bedienlease blijven onder het bestaande spelcontract vallen. Een bewuste `control-takeover` is alleen voor deze Vlampie-proef toegelaten. De bestaande vergelijking van regisseur, lease-einde en epoch blijft gelden; overname pauzeert en behoudt reservering en alle onafhankelijke blokkades.

## Studio en programma

Gebruik de bestaande `/api/studio-3d` en `/api/studio-3d/engine`, met de bestaande headers, beperkte machinegrant, sessiegeneratie, oplopende volgnummers en getypeerde opdrachten. Er is geen algemene Vlampie-omzeiling: de server controleert eerst eigenaar, merk, show en omgeving. Een Milo-actorcatalogus wordt geweigerd bij dit profiel.

De engine ontvangt nulgebaseerde `roundIndex`; de Duindorp-adapter vertaalt die op zijn V22-grens. Alleen bevestigde nummers, de laatste bal en de commitidentiteit gaan mee. Herstel gebruikt `replayEffects:false`. De ACK-statussen `accepted` en `applied` zijn onafhankelijk van de OBS-terugmelding. De eerste proef houdt programma op 2D; `source-take` naar 3D geeft `vlampie_v5_programme_2d`. De bestaande audio-eigenaar blijft `existing-output`.

## Beslisspellen en private voorbereiding

Een uitsluitend door de beschermde fixture-installatie geplaatst `game.vlampieV5` bevat `version:1`, `rehearsal:true`, `profile:"duindorp-v22"`, de eigen `gameId` en de eigen `ownerId`. Kopiëren naar een andere show of eigenaar activeert dit profiel niet. De gewone browserroutes kunnen deze marker niet schrijven. De standaard Milo-catalogus met zestien en Vlampie-catalogus met twaalf spellen blijven behouden.

Het profiel heeft zeven native codes: `plingo` en `wheel` voor 2–6 finalisten, `race` voor 2–12, `stack` voor 2–6, `case` voor 2–8, `pusher` voor 2–4 en `midnight` voor 2–128. De officiële venstersluiting filtert op dit profiel, de gekozen codes en het werkelijke aantal finalisten. Er wordt nooit een niet gekozen spel als vervanger gestart. Past geen spel, dan blijven alle finalisten en de officiële winnaar behouden en wordt `minigame:null` met een gewone bekendmaking vastgelegd. De vijf nieuwe codes hebben elk een geteste terugval; een titel of gedeelde naam is geen omzetting naar een ander spel.

`POST /api/studio-3d?game={id}` met `action:"prepare-result"` en `resultId` gebruikt de bestaande producer-, instantie-, generatie- en request-ID-controles. Het legt per definitieve, nog niet gepubliceerde uitslag één private presentatie vast in het bestaande `studio_outputs`-document. De tijdelijke kaart-ID's, canonieke winnaar en vaste animatiestartwaarde worden één keer gekozen en bij herhalen teruggelezen. Twee profielen met dezelfde schermnaam blijven verschillende kaartidentiteiten.

De normale status geeft alleen `{id,resultId,gameCode,mode,fallbackReason,entrantCount,nativeStatus,preparedAt,receivedAt,appliedAt,error,released}` terug. Een engine met de beperkte showgrant kan uitsluitend via `action:"presentation", resultId` de afzonderlijke `privatePresentation` ophalen. Die staat naast de snapshot en zit nooit in een gewone poll, publieke projectie, URL, log of uitzendpakket. `action:"presentation-ack"` bindt `presentationId` en `resultId`; eerst `accepted`, daarna werkelijk `applied` of `failed`. Een oudere of definitief afgehandelde terugmelding kan de uitkomst niet veranderen.

Zonder verbonden engine die de gekozen code werkelijk als `capabilities.minigames` aanbiedt, krijgt de voorbereiding `mode:"announcement"`. Een ontbrekende native spelruntime wordt niet als geslaagd aangemerkt. `fallback-result` met dezelfde presentatie-ID kiest bewust de gewone 2D-bekendmaking en behoudt winnaar, finalisten en startwaarde.

De bestaande `POST G/finish-result` blijft het officiële onthullingspunt. Voor V5 vereist het dezelfde `v5PresentationId` en `revealConfirmed:true`; een native voorbereiding moet `applied` zijn. De gewone bekendmaking vereist daarnaast `fallbackConfirmed:true`. Deze proef slaat de bestaande mail- en winnaarbeladapters over; er gaan geen echte berichten of gesprekken uit. Dubbele vrijgave maakt één `result-announced`-event. Speler, studio en uitzendprojectie tonen geen voorlopige winnaar; pas de vastgelegde vrijgave maakt de canonieke uitslag zichtbaar.

Per-cue `studio3d`-metadata is uitsluitend met de vertrouwde V5-profieloptie op het eigen showplan toegestaan. De generieke Vlampie-planner behoudt zijn afwijzing. Canonieke rondes, claims en kaarten blijven onder de bestaande validatie vallen.

## Externe gevolgen blijven uit

De Node-router blokkeert voor de toegelaten proefshow externe provider-, mail-, betaal-, bestel-, call- en publieke uitzendacties. Dit geldt ook voor een oudere route met hetzelfde `gameId`, `sourceGameId` of `targetGameId`, zonder V5-header. `raffle` blijft uit. De hierboven beschreven gecontroleerde `finish-result` werkt met uitgeschakelde externe gevolgen. Er worden geen betaalde OpenAI-sessies, echte deelnemersgesprekken of verzendingen gebruikt voor deze proef. De overige shows houden hun bestaande routes.

De private media-adapter bewaart gevalideerde eigen bestanden en een bevestigbare cuewachtrij met hetzelfde showrecht en dezelfde opslag. Lokale voorvertoning en het hieronder beschreven programmamoment zijn afzonderlijke doelen; een afspeelverzoek is geen bewijs van hoorbaar programma. Elke spelmutatie bewaart een mediahold atomair bij pauze, meldvenster, uitslag, minigame, gesprek, herstel of annulering. Hervatten geeft geen toestemming om oude media automatisch te starten.

## Lokale ontwerpversie via de bestaande ontwerproute

`GET /api/show-design?sourceGameId={id}` geeft voor de toegelaten bron een expliciete Vlampie-catalogus, `localOnly:true`, `configured:false` en uitsluitend de bij die bron horende werkversies. `POST` met `action:"create-local"`, `sourceGameId`, `sourceRevision`, `briefing`, creatieve `options` en `requestId` maakt één bestaande kandidaatvorm met `status:"ready"`, revisie 1 en een herkenbare lokale herkomst. Het begint met de bestaande teksten; het is geen AI-generatie.

De catalogus bevat Vlampie en geen Milo-trucs of automatische belmomenten. Alleen bestaande welkom-, verhaal- en slotscènes worden schrijfslots. De bron bepaalt rondes, doelen, prijzen, speluitleg, camera's, timing en overige instellingen; een show met twee rondes krijgt geen Milo-sjabloon met vier rondes opgelegd.

De bestaande versleutelde ontwerpstore, scène-editor, vergelijking, `merge-preview`, `merge`, kandidaatgeschiedenis en `restore-merge` blijven de route. Overname verandert alleen expliciet gekozen presentatietekst en regienotities in het eigen concept en gebruikt de bestaande voorbereidingsrevisie. Een verouderde revisie geeft een conflict; terugzetten bewaart de historie. Het maken van een tweede proefshow, betaald genereren, herschrijven, varianten en automatische herhaling staan uit. De worker slaat V5-reeksen over en de provideradapter weigert ze ook rechtstreeks. GET kan geen betaalde V5-opdracht wekken. De gewone Milo-ontwerpketen blijft afzonderlijk getest.

## Uitvoerbare controles

```bash
node tests/vlampie-v5-server.mjs
node tests/vlampie-v5-results.mjs
node tests/vlampie-v5-design.mjs
node tests/studio-3d-server.mjs
node tests/check-official-audio.mjs
node tests/check-studio-3d-control.mjs
node tests/check-node-runtime.mjs
```

De V5-proef zaait de vaste reeks `1,15,16,31` uitsluitend in een eigen SQLite-testfixture. Geen HTTP-endpoint accepteert zo'n reeks. De tests controleren vier unieke commits, vier eenmalige officiële afspeelrechten, N31 als laatste bal, privéreserveringen, dubbele en vertraagde antwoorden, verlies na reserveren, herladen, oude ronde, twee regievensters, overname, studio-ACK's, geblokkeerde 3D-bronkeuze, merkgrenzen en weigering van externe acties. Een vertraagde nummeropdracht kan niet tijdens een nieuw meldvenster, uitslag of minigame gaan spreken.

De resultaattests gebruiken de officiële `begin`, `claim`, venstersluiting en vrijgave. Ze bewijzen 16 als te laat, twee verschillende Sam-profielen als finalisten op 17, één troostprijs op 18/19 voor hetzelfde kind, een onvolledige kaart, herladen zonder nieuwe loting, private voorbereiding zonder lek en alle vijf nieuwe fallbackcodes. De ontwerptests bewijzen lokale creatie, handmatige beoordeling, selectieve overname, revisieconflict en herstel zonder één providerrequest. De Node-proef gebruikt een gecontroleerde Auth-testadapter met de echte private SQL-rolcontrole; deze lokale tests voeren geen echte Supabase-aanmelding, Unreal-animatie, uitzending of provideractie uit.

## Voorbereide handmatige Vlampie-beladapter

Voor precies de besloten fixture is de bestaande `POST /api/live-calls`-route uitgebreid met een servergeplaatst `callProfile:"vlampie-v5-prepared-v1"`, `mode:"prepared"` en uitsluitend presentator `vlampie`. Andere Vlampie-shows behouden de bestaande legacyroute. Dit profiel opent geen AI- of fluistersessie: `mode:"ai"`, `/realtime`, `/whisper` en providergebaseerde winnaarspraak worden geweigerd. De Node-router blokkeert voor de stagingfixture alle echte call-POST's vóór deze adapter; de hieronder genoemde proeven roepen de handler alleen geïsoleerd met providerstubs aan.

De bestaande controlekaart levert `entryId`, gecontroleerde `context`, `maxSeconds` en een vast `requestId`. De server bindt dat kenmerk aan de volledige kaart; herhalen leest dezelfde oproep terug, een andere kaart met hetzelfde kenmerk wordt geweigerd. Voorbereiden valideert actuele kindtoestemming, boekjesrecht, recente appaanwezigheid, apparaatcheck, eigen regielease en het geactiveerde bestaande uitzendvenster. Oproep en trekkingsblokkade worden samen bewaard via de bestaande SQL-CAS. Er is geen tweede belstatus of spelstaat.

De publieke oproep toont `callProfile`, zodat de bestaande Vlampie-bediening weet dat zij voorbereide spraak gebruikt. Opnemen controleert het laatste nummer en de gedempte video. Eerst blijft het gezin privé; `agree-live` vereist afzonderlijk gezinsakkoord vóór `go-live`. De bestaande rolgebonden LiveKit-tokens houden backstage, live, beller en stille regie gescheiden. Voorbereide keuze, één effectclaim en `thank` gebruiken de bestaande vaste audioketen. Het showaudiomanifest neemt voor dit profiel de vaste belteksten van Vlampie op; teksten met kindnamen of backstage-inhoud worden niet aan die bank toegevoegd.

De Vlampie-retourcontrole blijft strenger dan een vaste timer: gespreksbronnen moeten aantoonbaar gesloten zijn en daarna volgt actuele afspeelinformatie/gezinsbevestiging of een concrete gelogde controle door regie. Een mislukte cleanup houdt de blokkade vast. Alleen `resume-draw` na bevestigde terugkeer ruimt de eigen belblokkade op, bewaart de getrokken reeks en start geen nieuwe bal.

`tests/vlampie-v5-calls.mjs` bevat zes handler-/SQL-proeven met fictieve gezinnen: idempotentie/herladen, tweede regietab, gescheiden private/live-tokens, live-akkoord, geen AI, één effectclaim, cleanupfout, retour en hervatting, en de echte bestaande production-route voor toestemming → apparaatcheck → aanwezigheid → intrekking. Met de bestaande bel-, herstel-, voorbereide-audio- en audiomanifestregressies zijn 92 proeven geslaagd. Dit is geen fysieke LiveKit-/OBS-/gezinsrepetitie.

De V5-status vermeldt afzonderlijk `manualPreparedCallAdapter:true`, `broadcastAdapter:true` en de reden per integratie. Beide adapters zijn aanwezig; `externalEnabled:false` en `distributionEnabled:false` houden hun technische bewijs gescheiden van een echte feed. De verborgen fixture krijgt geen publieke HLS-toegang.


## Besloten televisieadapter via de bestaande uitzendroutes

De bestaande `/api/broadcast/{gameId}/status|control|token|cast`-handlers herkennen naast Milo uitsluitend het exact toegelaten, door de rootfixture gebonden `duindorp-v22`-profiel. Gewone Vlampie-shows worden hierdoor niet vrijgegeven. Toegang controleert de private fixture vóór providerinstellingen of uitvoermutaties: eigenaar of expliciet fictief gezin, met hetzelfde geldige boekjesrecht en blokkadebeleid als de bestaande speler. Productie, uitgeschakelde vlag, afwijkende show/eigenaar en beschadigde markers blijven geweigerd.

De adapter gebruikt dezelfde `programme-{gameId}`-room, alleen de gereserveerde programma-audio en -video, hetzelfde 720p/30fps-profiel van 1,25 Mbit/s, dezelfde controllease, WHIP-ingress en HLS-generatienamespace. De V5-ingress heet `vlampie-programme-{gameId}`. Voorbereiden, opnieuw proberen en herladen hergebruiken één bestaande bron of encoder. Onzekere providerantwoorden bewaren de lease en worden bij bewuste herhaling via de bestaande ListIngress/ListEgress-route vergeleken. Begrensde V5-requestreceipts voorkomen dat een eerdere aanvraag een inmiddels gestopte of opnieuw ingestelde feed herstart. Een veranderde fixturegate tijdens een providerantwoord verhindert de bevestigende opslag.

Kijktokens geven 120 seconden toegang tot uitsluitend de eigen programmroom, met abonneren aan en media-, data- en metadatapublicatie uit. Ze geven geen backstage- of belroomrechten. Het castantwoord behoudt het bestaande kortgeldige HMAC-linkcontract en is in geïsoleerde adapterproeven herkenbaar `restricted:true`, `distributionEnabled:false`. De normale status meldt HLS voor V5 altijd niet beschikbaar voor distributie. Een intern gereed playlistbestand is alleen `hls.prepared`; dat is geen werkende tv-ontvanger.

De bestaande Node-provider-POST-gate blijft voor de stagingfixture dicht. De V5-status-GET doet geen providerprobe. De openbare bearer-HLS-route draait vóór platformauthenticatie en weigert daarom iedere private fixture expliciet met `404`, zowel playlist als segment en GET als HEAD, ook bij een correct ondertekende link. Deze wijziging start geen echte feed en maakt geen verborgen proefshow publiek.

`tests/vlampie-v5-broadcast.mjs` bevat zes geïsoleerde proeven met echte SQL-CAS, tijdelijke eigen mediabestanden en een fakeprovider: exacte gates, fictieve kijkrechten en subscribe-only grants, twee regietabs/idempotentie, één WHIP/HLS-route met programma-AV, timeout/herstel, intrekken tijdens bevestiging en behoud van gewone Milo/Vlampie. Samen met de twaalf bestaande broadcastproeven zijn achttien proeven geslaagd. De codeadapter is daarmee getest; echte LiveKit/WHIP/OBS, HLS-decodering met een programmabron en fysieke Chromecast/AirPlay blijven afzonderlijke open runtimeproeven.

## Eigen programmamedia en server-showklok

De bestaande `POST /api/vlampie-v5/media?game=ID` accepteert naast lokale preview een opgeslagen `queue` met `target:"program"`. `prepare` met `cueId` maakt één mediaslot in het actuele geactiveerde uitzendvenster. Nieuwe voorbereiding maakt eerdere niet-actieve voorbereidingen `stale` en ontwapent hun planning met `replaced-by-preview`. Voorbereiden tijdens een actief programmamoment wordt geweigerd. `take` en `schedule` vereisen hetzelfde huidige `preparationId`, actuele regie-/producer-/outputbinding en een echte gereedmelding. Er wordt bij TAKE geen andere opname stilzwijgend geladen.

Het bestaande uitzendvenster gebruikt `POST /api/vlampie-v5/media/program?game=ID` met `action:"program-poll"`, `outputId`, `generation` en `requestId`. Het antwoord bevat `clock`, `hold`, `preview` en `program`. Een stabiele poll schrijft niets naar de database en verhoogt geen spelrevisie, ook niet tijdens spelen. De klok is een serverberekening van verstreken actieve showtijd. Alleen een echte overgang, bijvoorbeeld een verschuldigde planning of uitvoerwissel, loopt via game/output-CAS.

`program-ack` meldt de gereedheid van dezelfde `preparationId`: een geladen beeld vereist breedte/hoogte, audio werkelijk gedecodeerd geluid en duur, video een gedecodeerd frame met afmetingen en duur. Programmaclips zijn maximaal 30 minuten. Na TAKE bevestigt dezelfde uitvoer `playing`, `paused`, `ended` of `failed` met het toegekende `playbackId`. Beeld vereist een werkelijk geschilderd element; een eindmelding zonder eerst bevestigd afspelen wordt geweigerd. Gevraagde of actieve programmamedia blokkeert alle bestaande serverpaden voor een nieuwe bal. De bestaande showmix/context blijft de enige audio-eigenaar.

`schedule` gebruikt `atMs` op de server-showklok. Er wordt hoogstens één veilig verschuldigd moment genomen; een te laat of onveilig moment wordt met reden ontwapend. Pauze, meldvenster, uitslag, minigame, gesprek, bron-/leaseverlies en annulering bewaren de mediahold en stoppen automatische herhaling. Hervatten of herladen start oude media niet opnieuw. Uitvoervervanging tussen autorisatie en opslag kan geen verouderde ACK bevestigen; de game en huidige uitvoerrevisie worden atomair getoetst.

Alleen een goedgekeurde presentatorcue krijgt `playbackRate` en een beperkte `presenter:{characterId:"vlampie",text,expression,sceneId}`. Tekst, stem, tempo, emotie, scène, revisie en onveranderlijke audiohash worden opnieuw gecontroleerd bij voorbereiden, plannen, TAKE, speel-ACK en automatische poll. Een gewijzigde goedkeuring maakt voorbereiding ongeldig en ontwapent planning. Een automatische cue heeft een servergebonden `autoIntent`: huidige scène/epoch/producer-generatie, eerst voorbereiden, dan werkelijke ready-ACK, daarna één TAKE. Geen geldige goedkeuring betekent geen automatische opname. Muziek krijgt geen presentator- of mondanimatiegegevens.

De beperkte bestaande OBS-capability kan uitsluitend de programmepoll/ACK en de SHA-assetroute van dezelfde show/outputlease gebruiken. Deze wordt niet doorgegeven aan upload, regiebediening of willekeurige API's. Assetbytes worden na opslag-I/O opnieuw aan de actuele show/lease getoetst. De private fixture kan nog steeds geen echte OBS-link uitgeven; dit adapterpad opent geen publieke proefuitzending.

`tests/vlampie-v5-program-media.mjs` controleert elf scenario's, waaronder één mediaslot, echte readiness, geen voortijdig einde, pauze/herstel, serverplanning, oude approvals, automatische voorbereiding/vrijgave, beperkte OBS-scope en write-free polling. De lokale PostgreSQL-proef voert de game/output-CAS daadwerkelijk uit en vervangt de uitvoer vlak voor de bevestigende batch. Dat is afzonderlijk van een fysieke OBS-uitzending.

De regie neemt een bevestigde mediarespons onmiddellijk als afgeleide projectie aan via `acceptProgramMediaView({version,gameId,revision,queue})`. Oudere of andere shows worden geweigerd; een volledige spelstand op dezelfde of hogere revisie wordt weer de bron. Deze projectie overschrijft geen ronde, bord of andere spelstatus. `programMediaHeld()` blokkeert handmatig trekken, de director en beide automatische runnerpaden totdat het programmamoment wordt beëindigd of gepauzeerd. Na vrijgave begint de bestaande Vlampie-interval opnieuw; de Milo-klok gebruikt zijn bestaande verse hervattimer. Gemiste ballen worden niet ingehaald en een onafhankelijke pauze, call, meldvenster of uitslag blijft blokkeren. Zes gerichte regressies in `tests/check-vlampie-v5-media-hold-client.mjs` toetsen dit zonder serverrequests tijdens de mediahold.

De bank-, remote-/meekijk- en presenterroute vereisen naast de omgevingsallowlist ook de volledige beschermde `technicalFixture` én de show/eigenaargebonden `vlampieV5`-profielmarker. De gedeelde `assertVlampieV5ProfileAccess` voert deze controle ook opnieuw uit vóór iedere schrijf-CAS. Een gewone Vlampie-show, ontbrekende marker, gekopieerde identiteit of beschadigde fixture levert `404` op. Meekijkende meldingen lezen maximaal veertig niet-verwijderde berichten uit de bestaande `ChatStore`-historie; account-, profiel-, member- en boekjescodes worden niet doorgegeven. Deze GET opent geen chatroom en schrijft geen status.

Een mobiele overdrachtscode wordt maar één keer getoond. Bij een herhaling van dezelfde `grant`-aanvraag antwoordt de server met `409 remote_grant_replay`, zonder een nieuwe ongeldige code terug te geven of de bestaande grant te veranderen. De regie krijgt de actie **Geef bediening** om bewust een nieuwe overdracht met een nieuwe aanvraag-ID uit te geven. Een onzekere of verloren respons mag de oude code niet stilzwijgend vervangen.

## Besloten prijsbewijs en afhaalscan

De bestaande `delivery`-route en de scanner gebruiken dezelfde `setPrizeDelivery`-overgang. Alleen een canonieke aangekondigde uitslag (`acknowledged:true`) kan worden uitgegeven. `awardId` selecteert uitsluitend een bestaande troostprijs binnen precies die uitslag; de hoofdprijs blijft apart. Een tweede identieke bevestiging bewaart de eerste uitgiftetijd en maakt geen tweede auditgebeurtenis. Bewust ongedaan maken blijft via de bestaande regieadministratie beschikbaar en verhoogt de afleverrevisie.

`GET /api/vlampie-v5/prizes?game=ID` toont alleen aangekondigde prijzen: de eigenaar ziet alle prijzen, een expliciet fictief gezin uitsluitend de eigen hoofd-/troostprijzen. `POST` met `action:"issue"`, `resultId`, optioneel `awardId` en een UUID-`requestId` geeft één stabiel opaak `VP1.…`-bewijs. Het bevat geen leesbare naam, kaartcode of uitslag. De geheime server-HMAC bindt het aan omgeving, show, eigenaar en de canonieke prijs/ontvanger; in de spelstaat staan alleen de willekeurige locator en binding, niet het bewijs of zijn MAC.

Alleen de aangemelde eigenaar kan `scan` met het bewijs gebruiken. Dit is een read-only controlekaart met naam, lotnummer, prijs, hoofd-/troostprijs, leverstatus en `deliveryRevision`. Daarna vereist `confirm` afzonderlijk `confirm:true` en de gecontroleerde revisie. Twee regietabs bevestigen hoogstens één uitgifte. Opnieuw scannen toont de bestaande aflevering; na ongedaan maken moet een oude controlekaart eerst opnieuw worden gescand. Het bewijs reist uitsluitend als POST-body of QR-inhoud, nooit in een URL. Er is geen anonieme persoonsgegevensroute, mail of publieke prijslink.

`tests/vlampie-v5-prizes.mjs` bevat zes proeven met twee fictieve kinderen met dezelfde naam: eigen prijzen, hoofd-/troostprijs, uitgifte na officiële bekendmaking, ongeldig bewijs, veranderde canonieke ontvanger, herstart/herhaling, stale scan na herstel, twee gelijktijdige bevestigingen en echte Node-authenticatie zonder providerrequest. Productie, gewone Vlampie/Milo, uitgeschakelde vlag en beschadigde fixture krijgen geen toegang tot deze nieuwe route.
