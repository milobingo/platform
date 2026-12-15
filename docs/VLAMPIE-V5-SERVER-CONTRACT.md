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

De private media-adapter bewaart gevalideerde eigen bestanden en een bevestigbare cuewachtrij met hetzelfde showrecht en dezelfde opslag. Dit is lokale voorvertoning; een afspeelverzoek is geen bewijs van hoorbaar programma. Elke spelmutatie bewaart een mediahold atomair bij pauze, meldvenster, uitslag, minigame, gesprek, herstel of annulering. Hervatten geeft geen toestemming om oude media automatisch te starten.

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
