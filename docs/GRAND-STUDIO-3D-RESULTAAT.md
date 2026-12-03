# Grand Studio V2 — regressie en overdracht, 3 december 2026

## Stand van oplevering

De platformwerkruimte, showgebonden visualisatiebrug, OBS-compositor en
native bronoverlay zijn geïmplementeerd. De native bron is **niet gecompileerd**
en er is **geen volledige Unreal-/OBS-/tv-repetitie uitgevoerd**. De beschikbare
ontwikkelmachine en bevestigde staging-VPS hebben geen bruikbare Windows
Unreal 5.8/GPU-runtime. De gevraagde toegang tot zo'n machine is nog niet
beschikbaar. Dat blokkeert de native proeven; de onafhankelijke implementatie
en tests zijn wel uitgevoerd.

De release-identiteit en openbare stagingcontrole worden vastgelegd in
`verification/grand-studio-3d/2026-12-03/deployment.json`. De hieronder genoemde
gesimuleerde studio- en OBS-gebeurtenissen zijn geen fysieke beeldbewijzen.

## Stagingoplevering

Platformcommit **`498ab1411bf582980fe8128f9dc557734a3c1da4`** staat op
[staging](https://milo-staging.dgwebservices.nl/#/live3d), release
**`47035686929-1`**, configuratie `staging-2026-11-11-v2`.
De branch is `codex/grand-studio-3d`; de platformwijzigingen staan ook op `main`.
Een afsluitende commit met alleen documentatie/testbewijs kan later op die
branches staan; de hierboven genoemde commit is de werkelijk geteste en
uitgerolde platformbron.

[CI op deze exacte commit](https://github.com/milobingo/platform/actions/runs/47034058733)
is geslaagd: **146 contracttestgroepen en 83 browserproeven**, plus lint,
typecontrole, productiebuild en de bestaande deploymentbeveiligingschecks.
[De stagingdeploy](https://github.com/milobingo/platform/actions/runs/47035686929)
en de openbare releasecontrole zijn geslaagd.

Om `2026-12-03T04:34:08.986Z` slaagden acht aanvullende HTTP-controles:
release/configuratie, loginplicht op de 3D-API, afwijzing van vervalste
rolheaders, verplichte enginemachtiging, afwijzing van een vreemde origin,
exacte referentieafbeelding en bereikbare app-/uitzendingpagina. Dit zijn
API-/assetcontroles; de aangemelde bediening is lokaal met fixtures getest.
Het is geen volledige stagingrepetitie met Unreal.

De read-only controles voor en na uitrol bevestigden dezelfde elf staging-
en één productieshow, zonder recente actieve uitzending of gesprek.
Productie bleef op `d7d14958afe1b000d6da4f4310c0aab02c88da36`, release
`45229874387-1`. De gebruikte controles wijzigden geen spelrecords.
Zie `ci.json`, `ci-checks.log`, `staging-deploy.json`, `staging-smoke.json`
en `activity.json` in de bewijsmap.

Gerichte reproduceerbare commando's, vanuit de repositoryroot:

```sh
node --test tests/studio-3d-server.mjs
node --test tests/check-studio-3d-obs.mjs
node --test tests/studio-3d-sidecar.test.mjs tests/studio-3d-native-source.test.mjs
node scripts/studio-3d/prepare-project.mjs --verify-target .local/grand-studio-integrated-final
node verification/grand-studio-3d/2026-12-03/staging-smoke.mjs
```

De laatste HTTP-proef controleert bewust deze specifieke release en de toen
ongewijzigde productie-identiteit. Een latere release vereist het bijwerken
van die verwachte identiteiten. De `.local/`-bronkopie is machinegebonden;
op een nieuwe machine maak je die eerst volgens de native bouwhandleiding.

## Inventarisatie

| Onderdeel | Vastgesteld |
|---|---|
| Startbranch | `main`, `ce862db6e5b2607f600585cb35021d67fc6330c8`; identiek aan `origin/main` bij start |
| Staging bij start | `d7d14958afe1b000d6da4f4310c0aab02c88da36`, release `45056211553-1`, configuratie `staging-2026-11-11-v2` |
| Bevestigde host | `dg-nxttrack-01`, bestaande SSH-beheertoegang; Linux x86_64, geen gevonden UnrealEditor/GPU |
| Productie | Bestaande LiveKit/WHIP/tv-route blijft bestaan; deze taak voert geen productie-uitrol uit |
| Bestaande route | React-showdossier binnen Next 16; 2D `/#/live`, uitvoer `/uitzending`, spelers `/spelen` |
| Nieuwe route | `/#/live3d/<show-ID>`; `/#/live/<show-ID>` voor dezelfde 2D-show |
| Rechten | Bestaande platformlogin en private regierol; één gamecontroller en bestaande producer-instance/generatie |
| Programmebron | Per show 2D/3D in bestaand `studio_outputs`, onafhankelijk van bekeken werkruimte |
| Audio-eigenaar | Bestaande OutputBridge/outputlease; Unreal start met `-NoSound` |
| Native basis | Origineel vierdelig V2.0-pakket: 283 bestanden, 373.360.966 bytes, alle SHA-256-controles geslaagd |
| Basismanifest | `e2affb9d4bc7ed51355082e645c811eeee2ad06e9843d34579be404f9fc0bfea` |
| Bronoverlaymanifest | `98ff0507fe6157789b21f63ccb2d4a66652f1389aaf00d7e2886836f6caf552a`; 13 bron-/bouwbestanden |
| Geteste Unreal-build | Geen. Vereist UE **5.8**, echt pad te controleren via `Engine/Build/Build.version` |

De oorspronkelijke V1-webregie is gelezen als referentie voor de
loopback/game-threadbenadering; er is geen tweede operationele webregie
toegevoegd. De oorspronkelijke bronnen, een voorbereide geïntegreerde kopie
en de buildreceipt met `compiled:false` zijn lokaal hervatbaar onder `.local/`.
De bronoverlay, originele manifestidentiteit en buildinstructies staan in Git.

De read-only hostcontrole om `2026-12-03T03:40:43.651Z` vond geen recente
lopende show, producer/output of gesprek. Staging had elf showrecords,
waarvan twee oude `running`-statussen; productie één showrecord en geen
lopende status. Deze observatie was geen toestemming om spelstanden te
wijzigen. Er zijn voor de proeven geen echte gezinnen gebeld.

## Uitgevoerd bewijs

De gerichte serverproeven gebruiken echte SQLite-transacties, bestaande
bingo-/outputhandlers en de Node-router. Ze testen alle vier rondes en tien
prijsstappen, verborgen reservering, officiële commit, 15 seconden interval,
holds, machtigingen, verkeerde sessies, herladen, dubbele opdrachten,
regieovername en afzonderlijke native-/OBS-bevestiging.

De sidecartests starten werkelijk een loopback-HTTP-server en een afgeschermde
lokale upstreamfixture. De OBS-RPC-test start werkelijk een WebSocket-server
met OBS5-challengeauthenticatie; het OBS-programma zelf is gesimuleerd.
Er worden geen OpenAI-/LiveKit-provideroproepen of echte deelnemers gebruikt.

De browserproeven gebruiken de bestaande componenten met herkenbare
fictieve data op desktop 1920 px, tablet 1024 px en telefoon 390 px. Ze
controleren bediening, read-only tweede tab, fout-/bevestigingsstatus,
toetsenbordisolatie en afwezigheid van horizontale overloop. Het bewijs
staat onder `verification/grand-studio-3d/2026-12-03/browser/` en vermeldt
de gebruikte browser en grenzen van de fixtures.

Lokaal zijn alle **146 testgroepen** geslaagd. De gerichte serverbrug heeft
32 geslaagde scenario's, de native/sidecarcontrole 12 en de OBS-adapter 18.
De native beleidsfuncties zijn afzonderlijk met een gewone C++-compiler
gebouwd en uitgevoerd; dit is geen UE5.8-actorbuild. De OBS-proeven gebruiken
een protocolsimulator en echte lokale WebSocket-/procesgrenzen, zonder
een fysieke OBS-installatie.
De vier componentbrowserproeven en twee volledige App-proeven zijn geslaagd.
De volledige eerste browserrun had 77 geslaagde proeven; twee verouderde
navigatieaantallen zijn aangepast aan de nieuwe Milo-werkruimte, en lokale
schijf-/gedeelde testartifactfouten zijn opgelost. De negen betrokken
browserregressies zijn daarna in een geïsoleerde run allemaal geslaagd.
De CI-run op de uiteindelijke release herhaalt de volledige browser- en
contractsuite; de definitieve uitkomst staat in het releasebewijs.

De normale kwaliteitscontroles zijn `pnpm check:config --phase=build`,
`pnpm lint`, `pnpm build`, `pnpm typecheck`, `pnpm test` en
`pnpm test:browser`. De uiteindelijke checkuitkomsten worden in dezelfde
bewijsmap vastgelegd. De lokale Node-versie is 24.22.1; CI en de doel-VPS
gebruiken de gepinde 24.18.0. Het lockfile en providers zijn niet gewijzigd.

## Acceptatiescenario's

**Geslaagd** hieronder betekent uitsluitend de beschreven uitgevoerde proef.
Een scenario dat een echte Unreal-/uitzendmachine vereist blijft **open**,
ook als de betreffende contract- of UI-test slaagt.

| Scenario | Status | Bewijs en grens |
|---|---|---|
| Alleen 2D | Geslaagd | Bestaande 2D-, speler-, claim-, output- en audiocontracten blijven in de regressiesuite; geen Unreal vereist |
| Twee regietabs | Geslaagd | Serverlease/CAS, kijkende UI, expliciete vergelijking/overname, oude controller geweigerd, dubbele reserve één bal |
| Officiële trekking | Open | Canonieke reserve/commit en privacy/15 sec geslaagd; machine/desk en hoorbare echte uitspraak op GPU nog te beproeven |
| Pauze, bingo en gesprek | Geslaagd | Bestaande serverpaden blokkeren reserve; bronwissel/overname behoudt alle onafhankelijke holds; nieuwe native audio wordt niet gestart |
| Gelijke bingo/minigame | Open | Bestaande serverregels en uitsluitend bekendgemaakte uitslagprojectie getest; echte native scène/minigame niet gerepeteerd |
| Herstel na commit vóór beeld-ACK | Open | Snapshot, deduplicatie en sidecarvolgorde geslaagd; echte UE-kill/herstart tussen commit en native ACK ontbreekt |
| Foute sessie | Geslaagd | Verkeerde show/omgeving, verlopen of ingetrokken grant, oude generatie/epoch, oude volgorde en controleovername afgewezen |
| Preview/TAKE | Open | Voorbereiden verandert programmebron niet; native ACK bewijst OBS niet; echte camera-/OBS-proef en webpreviewfeed ontbreken |
| 2D → 3D → 2D | Open | Simulatie behoudt gamebytes/holds en één mix; echte compositor/Unreal-/WHIP-bronwissel moet op uitzendcomputer |
| Studioaansturing | Open | Echte V2-bronbindings en schrijfguards geaudit; machine/desk/light/Milo/door nog niet in UE uitgevoerd |
| Telefoon/tablet | Geslaagd | Responsive browserproeven, read-only bediening, knoppen/shortcuts en overloopcontrole op drie breedtes |
| Fysieke OBS/WHIP | Open | Geen OBS-installatie of Unreal-uitzendmachine beschikbaar; geen proefopname gemaakt |
| Chromecast/Google TV | Open | Geen fysieke ontvanger beschikbaar; beveiligde bestaande tv-feed is niet op hardware beproefd |
| AirPlay | Open | Geen fysieke Apple-zender/ontvanger beschikbaar; geen hardwarebewijs |
| HLS-regressie 2D–3D–2D | Open | Oorspronkelijke condities/rapport gevonden; geen echte Unreal-feed voor vergelijkbare decodermeting |
| Volledige stagingrepetitie | Open | Vereist werkelijke UE5.8/GPU en OBS, daarna alle rondes/claim/gelijkspel/belmoment en geverifieerde 2D-terugval |

## Hervatten op de uitzendmachine

1. Noteer de platformrelease uit `deployment.json` en maak een afgeschermde
   stagingtestshow met fictieve gezinnen. Behoud de echte shows en Vlampie.
2. Gebruik de vier bron-ZIP's en voer de oorspronkelijke import-/bouwprocedure
   uit. Maak daarna een aparte geïntegreerde kopie met `prepare-project.mjs`.
3. Compileer de overlay met de echte UE5.8-installatie; bewaar
   `Platform-Native-Build.json`, de engineversie en logs. Tot die tijd is de
   native buildstatus onbewezen.
4. Koppel Unreal en compositor vanuit precies die show. Start de sidecar,
   Unreal zonder audio en de bestaande 2D-outputclient. De webmonitor heeft
   standaard geen native videofeed; de optionele lokale SceneCapture-preview
   moet op GPU-belasting en isolation worden getest.
5. Bereid OBS met de twee gedeelde-audioscènes voor. Controleer het echte
   capturevenster, schermvulling, alleen één hoorbare mix, mute van Unreal,
   privétracks, 2D-fallback en toegang tot de juiste show. Maak een korte
   opname en beluister die voordat uitzending wordt bevestigd.
6. Doorloop de open rijen uit de tabel, inclusief restart na commit,
   verbindingsverlies, regieovername, uitslag en gesprek. Gebruik dezelfde
   WHIP-/tv-operatorflow en HLS-meetcondities als in de handleiding. Noteer
   op fysieke Cast-/AirPlay-apparaten merk/model, netwerk, vertraging,
   haperingen en herstel afzonderlijk.

Het wijzigingsvoorstel is de nieuwe 3D-functionaliteit op staging te
repetiteren met 2D als standaard en beschikbare fallback. Schakel 3D pas
als live programmabron in na een geslaagde native build en opnameproef.
De concrete bediening en rollback staan in [de operatorhandleiding](GRAND-STUDIO-3D.md)
en [de native bouwhandleiding](../unreal/GrandStudioV2/README.md).
