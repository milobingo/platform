# V5: afzonderlijke besloten uitzend- en beslisspelproef

Deze route is uitsluitend voor de expliciet toegelaten stagingfixture. Zij is geen productievrijgave. De oorspronkelijke V5-regieproef blijft op 2D; gewone Milo-shows en Vlampies eigen shows krijgen geen extra rechten.

## Actueel checkpoint: R4 gesloten, normale configuratie bevestigd

Staging draait definitief `8f0d8a3168d338036bc421ef290490c12381a6c7`,
release `49688491460-1`, normale configuratie
`staging-vlampie-v5-2026-12-15`.
[Exacte main-CI 49684668876](https://github.com/milobingo/platform/actions/runs/49684668876)
en [beschermde deploy 49688491460](https://github.com/milobingo/platform/actions/runs/49688491460)
zijn geslaagd. De [werkelijke eindcontrole](../verification/vlampie-v5/vervolg-2026-12-15/deployment/final-staging-normal-config.json)
bevestigt de publieke release/configuratie en een verse alleen-lezen
gegevenscontrole van 16 december 01:03:38.306 UTC: productie 1/1 en staging
11/11 oorspronkelijke shows ongewijzigd, exact vijf bekende technische
dossiers en nul R4-bestellingen. Productie bleef `d7d14958…`, release
`45229874387-1`. Alle tijdelijke R4-scopes en eigen media/eigenaarprocessen zijn
gesloten; de tijdelijke uitzendconfiguratie is niet meer actief. Dit is geen
integrale vrijgave. Voor de UI-herhaling was dezelfde bron eerst daadwerkelijk
uitgerold als [tijdelijke R4-release 49687049553-1](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-final-mobile-staging-deployment.json).

De [echte UI-herhaling op de nieuwe stagingrelease](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-post-update-ui-report.json)
is geslaagd op 320/390/1920 px: alle zes labels zichtbaar, tekst en kaarten binnen
alle bovenliggende inhoudsgrenzen, zonder writes, media-activatie of sockets.
Root heeft het [320px-monitorbeeld afzonderlijk bekeken](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-post-update-ui-root-review.json).
Dit was na mediastop een uitsluitend visuele controle, zonder nieuwe AV-claim.
De [eerdere echte verborgen mobiele bronlabels](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-observer-pre-label-fix.json)
blijven als mislukte meting bewaard. PR19 is gemerged; zijn ongewijzigde volledige
CI-poging 2 slaagde met 141/141 browserproeven en tien Chromium-tests. De
[diagnose](../verification/vlampie-v5/vervolg-2026-12-15/deployment/pr19-ci-rerun-diagnosis.json)
bewaart de eerdere 140/141-timeout en drie lokale geslaagde herhalingen; de
precieze eerste timeoutoorzaak blijft onbewezen.

De [werkelijke R4-A-oproep](../verification/vlampie-v5/vervolg-2026-12-15/calls/r4-actual-live-audio-and-return.json)
hoort afzonderlijk bij de eerdere app `f784543d83a2b6cb8d94bd2bfdbb2de526c75941`,
release `49676516521-1`. Privé-isolatie, gewone live-overgang met gedempte
presentator en verse hoorbare retour slaagden: 26 programmametingen over
7,868 s bij een achtsecondenactie, 1433 Hz op amplitude 0,08674 en 997/1877 Hz
afwezig, zonder eigen echo. Root las de retour op 1010 ms meetouderdom vóór de
gewone bevestigingen en bewuste holdvrijgave. Nul ballen, 2D en handmatige
pauze bleven behouden. De latere UI-herhaling bewijst deze audio niet opnieuw.
Vaste belspraak, naamuitspraak, magiekeuze, fysieke apparaten en volledige
operatorrepetities blijven open.

R4 is daarna [normaal gesloten en onafhankelijk gecontroleerd](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-ordinary-closure-root-verified.json).
De eerste sluitpoging weigerde vóór stop of intrekken door een ontbrekende
ESM-`createRequire`-banner; [fout en diagnose blijven behouden](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-closure-helper-packaging-failure-history.json).
De afzonderlijk beoordeelde helper `9f3d071e…` voegt uitsluitend de standaardbanner
van 109 bytes toe aan de bytegelijke `efb0495a…`-bedrijfslogica. Gewone sluiting
slaagde om 00:57:46 UTC; eigen media, eigenaar en zeven browserprocessen zijn
normaal gestopt. De [werkelijke providercontrole van 00:58:18.705 UTC](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-final-provider-closure.json)
bevestigt uitgeschakelde ingress, nul actieve egress en programme-rooms,
verlopen leases, afwezige beperkte scopes en een voltooid gesprek met gesloten
resources. Nul ballen, handmatige pauze en geen hold bleven behouden; er zijn
geen rechten verlengd of eerdere shows verwijderd.

De [volledige offline window7-reeks](../verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-window7.json)
voltooide 1 → 0 → 1 met Case82. Ondergrenzen van voltooide GPU-frames waren
29,909 / 29,907 / 29,870 fps; dit zijn geen ontvangen programmafps.
De initiële VSM-overflow staat in alle drie logs. Geen verbetering of
renderkandidaat is goedgekeurd of overgenomen; zie de
[bronverklaring](../unreal/DuindorpV22/V5-VSM-BRONANALYSE.md). De eerdere
R1/R2/R3-mislukkingen blijven afzonderlijk bewaard. Er is geen integrale
vrijgave of productie-uitrol.

## Afsluiting R3 en huidige grens

R3 is normaal afgesloten na bevestigde 2D-uitvoer en handmatige pauze. De eigen
uitzending en beperkte grants zijn gesloten; de eigen Unreal-, sidecar-, worker-,
JPEG- en observerprocessen zijn daarna normaal beëindigd. De
[afsluitingscontrole](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-final-native-cleanup.json)
en [hashcontrole van 22:51 UTC](../verification/vlampie-v5-vervolg/2026-12-15/native/originals-after-r3-final.json)
bewijzen 490 ongewijzigde originele bestanden, 36 bewaarde bundelbestanden,
26 native bronbestanden en de behouden a6dc-/773d-modules. Dit controlepunt
staat los van latere geïsoleerde offline VSM-proeven.

De [verse databasecontrole van 22:52 UTC](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-final-database-preservation.json)
behoudt productie 1/1 en staging 11/11 oorspronkelijke shows. Zij telde toen
vier technische dossiers; de latere R4-aanmaak valt niet onder die meting.
De werkelijke R3-live-audiopoging op b20 bleef mislukt. Er is
[geen nieuwe live-herproef op fd56 uitgevoerd](../verification/vlampie-v5-vervolg/2026-12-15/calls/r3-fd56-call-retest-cutoff.json).
De R3-vervaltijd is niet verlengd en dit runbook geeft geen recht om de
afgesloten sessies opnieuw te gebruiken.

De gewone omschakeling naar het normale configuratiepakket
[weigerde vóór activatie](../verification/vlampie-v5/vervolg-2026-12-15/r3-normal-config-retirement-first-refusal.json).
De toenmalige [publieke controle](../verification/vlampie-v5/vervolg-2026-12-15/r3-post-closure-public-health.json)
bevestigde fd56/release `49662940351-3` met de R3-configuratie-ID.
Dat is geen actieve R3-machtiging. De
[afzonderlijke roothelperupdate van 23:00 UTC](../verification/vlampie-v5-vervolg/2026-12-15/native/historical-bundle-helper-update.json)
installeerde helper f42be21a, de bijbehorende entry en sudoers onder beide
deploylocks, zonder appherstart. Alle vijf configuratiebundels, beleid,
UID/GID-identiteiten en `current` bleven gelijk. Historische integriteitscontrole
mag nu een verstreken timestamp behouden; nieuwe activatie en runtime blijven
die timestamp afdwingen. Zie [de precieze onderhoudsgrens](../infra/protected/HISTORICAL-BUNDLE-UPDATE.md).

R4 is een afzonderlijke **nog te testen 2D-bel-/audioproef**: show
`cedb402c-8da7-4b0f-87ce-b3743ab0b266`, marker
`a24da9e1-a555-45f4-9029-c2c6de0c435c`, hostroot
`/var/lib/milobingo-v5-private-broadcast-r4`. Het nieuwe dossier heeft vier eigen
codes en geen officiële uitslag. Het eigen pakket
`staging-vlampie-v5-broadcast-r4-2026-12-15` is op 23:16:40.154 UTC verzegeld
met verval op 16 december 01:16:40.154 UTC. Dit is een nieuwe twee-uursperiode,
geen verlenging van R1/R2/R3. Het niet-verlopende oorspronkelijke 2D-profiel
blijft behouden. Het pakket is inmiddels met de hierboven bewezen apprelease
geactiveerd. De hierboven gekoppelde echte A-oproep bewijst afzonderlijk
privé-/live-mutedtransport en gecontroleerde retour; aanmaak of uitrol alleen
bewijst die gesprekken niet. R4 krijgt geen native grant, GPU-runtime of
3D-resultaatproef.

## Herhaling met behoud van eerdere uitslagen

De eerste Plingo-proef leverde een officieel resultaat op, maar geen geslaagde eerste animatie. Verwijder dat resultaat niet en maak de prijsstap niet opnieuw open. De herhaling gebruikt een tweede, vast toegelaten technisch dossier:

| Onderdeel | Eerste uitzendproef | Herhaalproef R2 |
| --- | --- | --- |
| Show | `e3a59cb6-f6f5-4a92-aad8-24561316915c` | `c71bcd73-bc2b-4e05-b98a-34fc8b844a40` |
| Rootmap op staging | `/var/lib/milobingo-v5-private-broadcast` | `/var/lib/milobingo-v5-private-broadcast-r2` |
| Beschermd configuratiepakket | `staging-vlampie-v5-broadcast-2026-12-15` | `staging-vlampie-v5-broadcast-r2-2026-12-15` |
| GPU-runtime | `/tmp/vlampie-v5-staging-broadcast-20261215` | `/tmp/vlampie-v5-staging-broadcast-20261215-r2` |

De onveranderlijke doelmap in `scripts/vlampie-v5/private-fixture-targets.mjs` bevat de exacte markers, eigenaar en drie fictieve accounts. Dit geeft zelf geen apprechten. Serverconfiguratie, normale aanmelding en bestaande leases blijven verplicht.

Bundel met `build-staging-tools.mjs`. De nieuwe wrapper `fixture-r2.mjs` heeft `inspect-reuse` voor een read-only geschiktheidscontrole en `create-reuse` voor de afzonderlijke aanmaak. Die tweede actie schrijft uitsluitend één nieuwe show en vier unieke boekcodes. Zij hergebruikt de drie bestaande logins en twee bestaande kindprofielen, zonder Auth-aanroep, nieuwe toestemming of wijzigingen aan families, rollen, eerdere uitslagen en kaarten. De oude show moet veilig gepauzeerd op 2D staan, zonder open resultaat of gesprek. Revisiecontroles voorkomen aanmaak bij een gelijktijdige wijziging. Op R2 zijn de oude acties `prepare`, `create`, `bind-legacy-auth` en `prepare-families` geweigerd.

Na een geslaagde, gecontroleerde aanmaak kan root `install-repeat-staging-config.py` uitvoeren op de bevestigde host. Deze installer maakt alleen het nieuwe verzegelde pakket en voegt dat exacte configuratie-ID aan het bestaande beleid toe. De broker, sudoers, oude configuratie, providers en productie blijven behouden. De eerdere vervaltijd wordt nooit verlengd. `--verify-only` controleert de installatie zonder wijziging. Gebruik daarna de bestaande beschermde stagingworkflow met een exacte `main`-commit waarvoor CI is geslaagd.

Gebruik voor de nieuwe proef verse showgebonden grants en een leeg compositorjournal; kopieer geen oude sessiebinding of resultaatjournal. Alleen de eigen warme Unreal-cache mag naar de nieuwe runtime. `seed-plingo` maakt het technische beginpunt zonder resultaat. Verbind de echte regie via de UI en laat `adopt-broadcast` uitsluitend die bestaande controle overnemen in de private toolbestanden. Start het echte uitzendvenster, bevestig de bestaande audioroute zodra dat verbonden is en meet ontvangen beeld en testgeluid vóór de eerste officiële resultaatvrijgave.

Bij iedere herstart van de WHIP-publisher kunnen track-ID's veranderen. Stop en start de eigen tv-feed via de normale bediening voordat een nieuwe HLS-proef begint; een bestaande playlist is geen bewijs dat de nieuwe tracks zijn aangesloten. Gebruik verse korte ontvangertokens. Bewaar vóór en na een publisherherstart afzonderlijke opnamen: een recorder met gekloonde oude tracks bewijst geen ononderbroken opname van de nieuwe tracks.

Sluit af met bevestigd 2D-programma, handmatige pauze en afgeronde retourcontrole, en voer `fixture-r2.mjs close-broadcast` uit. Bewaar beide technische shows en alle officiële resultaten. Stop alleen de eigen processen. Voor terugrollen kan de beschermde workflow een eerdere exact geverifieerde release/configuratie activeren; herschrijf geen verzegeld pakket en zet geen privileges of databaseresultaten terug met handmatige edits.

### Afzonderlijke Plingo-herhaling R3

R3 is uitsluitend de vaste show `02704d1c-297c-473c-8765-0315e8a56f3d`, marker
`c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. Deze heeft één nieuwe Plingo-vollekaartronde
en vier nieuwe codes, met dezelfde fictieve accounts en kindprofielen. R1 en R2
blijven volledig bewaard: hun show-, uitslag- en kaarthashes worden opnieuw
gecontroleerd; een gewijzigde bron wordt geweigerd. R3 staat eveneens in de
onveranderlijke targetmap, maar krijgt daarmee geen runtime- of apprechten.

Gebruik uitsluitend `/var/lib/milobingo-v5-private-broadcast-r3`, configuratie-ID
`staging-vlampie-v5-broadcast-r3-2026-12-15` en GPU-runtime
`/tmp/vlampie-v5-staging-broadcast-20261215-r3`. De bundelentries zijn
`fixture-r3.mjs` en `result-r3.mjs`; Auth-aanmaak en `seed-next` zijn voor R3
verboden. Het verzegelde pakket is inmiddels op staging geactiveerd met release
`b20c23a785c144cc70b06c87796078d62de621ab` (`49647614532-1`). De functionele R3- en ontvangen Grand-proeven
hieronder horen bij die appversie. Inmiddels is dezelfde beschermde R3-config
werkelijk geactiveerd met `fd56eb04b2b88e3694cbd4b8ec5036c8eebe8f75`
(`49662940351-3`), na twee bewaarde weigeringen vóór activatie. De
[nieuwe gewone observer](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-final-fd56-actual.json)
verifieert die release, behoud van de oorspronkelijke eigenaar en alleen-lezen
320/390/1920. De 320px-monitor heeft nog een afzonderlijk vastgelegd
clippingprobleem; de echte foutfase van de monitor is alleen lokaal getest.
De afzonderlijke [acceptatiecontrole](VLAMPIE-V5-VERVOLG-ACCEPTATIECHECK.md) koppelt
werkelijk uitgevoerde R3-UI-/AV-proeven aan hun bewijs en noemt de nog open punten;
het target of dit runbook verleent geen integrale vrijgave.
De precieze inspectie, hashreview en uitvoering staan in
[de Plingo-herhaalproef](VLAMPIE-V5-PLINGO-HERHAALPROEF.md). Bestaande R2-bewijzen
worden hierdoor niet vervangen of opnieuw als R3-bewijs aangemerkt.

## Beschermde configuratie en toegang

Naast de bestaande `VLAMPIE_V5_REHEARSAL` staat één aparte, rootbeheerde `VLAMPIE_V5_BROADCAST_REHEARSAL`. Exacte velden:

```json
{
  "version": 1,
  "enabled": true,
  "environment": "https://milo-staging.dgwebservices.nl",
  "ownerId": "00000000-0000-4000-8000-000000000001",
  "gameId": "00000000-0000-4000-8000-000000000002",
  "profile": "duindorp-v22",
  "marker": "00000000-0000-4000-8000-000000000003",
  "expiresAt": 0
}
```

Dit voorbeeld is bewust verlopen. De eerste installer stelde een periode van acht uur in; R2/R3 verlengden die oorspronkelijke grens niet. De afzonderlijke R4-installer legt pas bij toepassen twee uur voor zijn eigen nieuwe dossier vast. Productie, een gekopieerd origineel show-ID, een verkeerde marker of een verlopen actieve configuratie worden geweigerd. De nieuwe fixture bewaart `technicalFixture.tag="vlampie-v5-rehearsal-v1"`, zodat ook een oudere release haar blijft afschermen, en krijgt daarnaast `technicalFixture.broadcastTag="vlampie-v5-private-broadcast-v1"`. Alleen de combinatie van configuratie, eigenaar, show, marker en beide tags geeft uitzendtoegang. Historische hashcontrole geeft geen nieuwe toegang.

De bestaande Supabase Auth en SQL-regierol blijven de aanmelding verzorgen. Alleen de aparte, bevestigde fictieve `.invalid`-gezinnen krijgen kijktoegang via hun eigen boekjes. Er zijn geen nieuwe tabellen, betalingen, mails of AI-sessies.

`scripts/vlampie-v5/install-staging-broadcast-config.py` installeert de gecontroleerde brokerwijziging en een nieuw configuratiepakket, met eigen herstelkopie `v5-broadcast-broker-backup-20261215`. Het oude configuratiepakket en de oude herstelkopie blijven behouden. De installer herstart de app niet. Gebruik daarna de bestaande beschermde stagingworkflow op een exact geslaagde CI-release.

## Eén programmamix en afzonderlijke terugmeldingen

De bestaande `/api/studio-3d`-bediening blijft de producer-, instantie-, generatie- en request-ID controleren. Een TAKE naar 3D wacht eerst op echte native toepassing. De bestaande OBS-koppeling kan daarna `kind:"obs-websocket"` terugmelden.

Een besloten softwarecompositor gebruikt uitsluitend voor deze fixture `kind:"private-whip-rehearsal"`. Dit betekent geen fysieke OBS-proef. De beperkte compositormachtiging moet een echt ontvangen LiveKit-videoframe melden, met `source`, `scene`, `videoActive`, `audioOwner:"existing-output"`, `width:1280`, `height:720`, `fps:30`, `frameCounter`, `receivedAt`, `videoTrackId` en `audioTrackId`. De ontvangen tijd moet actueel zijn en na het huidige broncommando liggen. Show, generatie, machine, command-ID en eenmalige claim blijven aan de bestaande ACK gebonden. Een native ACK zonder ontvangbewijs verandert de programmabron niet.

De actieve 3D-bron wordt bij ieder officieel reserveer-, commit-, ronde- of hervatverzoek gecontroleerd via dezelfde uitvoer-CAS. Uitgevallen Unreal, compositor of programmamix geeft `studio_source_lost`. De stand en andere holds blijven behouden. Regie herstelt de bron of schakelt bevestigd terug naar 2D en hervat bewust; er wordt geen bal ingehaald.

De bestaande uitzend-API maakt één WHIP-ingress en één HLS-egress voor de programme-room. Kijkertokens kunnen uitsluitend abonneren en zijn 120 seconden geldig. De afzonderlijke HLS-ontvangerlink is een overdraagbaar bearerrecht, geen bewezen hardwarebinding. Zij bindt account, show, uitzendgeneratie, serverontvanger-ID en maximaal vijf minuten. Iedere playlist en ieder segment controleert opnieuw de configuratie, deelname, blokkade en intrekking. `control` met `action:"revoke-receiver"` trekt één ontvanger direct in. Stoppen of opnieuw starten maakt oude generaties ongeldig. Een lange fysieke castproef vereist vernieuwing van de ontvangerlink; een korte proef bewijst dat niet automatisch.

## Afgeschermde gesprekken

Voor deze fixture hergebruikt de bestaande LiveKit-belketen de beschermde eigen uitzendserver. Een daadwerkelijke `ListRooms`-aanvraag bevestigt de verbinding. De self-hosted uitzondering bestaat alleen als intern serverobject; een opgeslagen JSON-kopie of browserpayload kan haar niet activeren. Gewone LiveKit Cloud-instellingen veranderen niet.

Alleen de toegelaten fictieve kindprofielen, met bestaande deelname, actuele toestemming, aanwezigheid en technische checks, kunnen worden voorbereid. Achter-de-schermen- en live-rooms, expliciet live-akkoord, de uitzendmix, uitschakelen van AI, directe stop, cleanup en bewezen terugkeer gebruiken de bestaande belstatus. Een oproep naar een ander account wordt geweigerd. De besloten outputmachtiging kan nooit backstage betreden, spelstand publiceren of als regie inloggen.

## Vaste technische fixture en privébestanden

De afzonderlijke entry is `scripts/vlampie-v5/staging-broadcast-fixture.mjs`. Bundel deze als Node 24 ESM met de bestaande serverdependency-opzet. Voeg geen extra `main()`-footer toe. De wrapper stelt vóór dynamische import een expliciete library-guard in; de regressietest bundelt en start de werkelijke entry om een tweede gelijktijdige CLI te voorkomen. Voor provisioning gebruikt de helper bovendien een exclusieve `provision.lock`; een achtergebleven lock vraagt bewuste rootcontrole.

De vaste root-only map is `/var/lib/milobingo-v5-private-broadcast/`. `prepare` maakt uitsluitend drie fictieve, rechtstreeks bevestigde Auth-accounts en bewaart de wachtwoorden in `fixture.json`. Controleer daarna de bestaande private rolbootstrap en gebruik `create`. Rootmanifest en alle sessiebestanden zijn 0600; de map is 0700. Toon deze bestanden nooit in terminaluitvoer of logs.

`session-broadcast` en `session-broadcast-maintain` maken via normale, geautoriseerde API-verzoeken:

| Bestand | Beperkt recht |
| --- | --- |
| `engine-session.json` | Showgebonden Unreal-grant en machine-ID |
| `compositor-session.json` | Showgebonden compositor-grant en machine-ID |
| `output-session.json` | Beperkte outputlink; geen regieaanmelding |
| `publisher-session.json` | WHIP-gegevens van uitsluitend deze programme-room |
| `viewer-session.json` | Abonneertoken van één fictief gezin, eventueel een tijdelijke HLS-link |
| `control-session.json` | Lokale producerbinding en IDs voor gecontroleerde intrekking |

Alleen de beperkte engine-, compositor-, output-, WHIP- en kijkrechten mogen naar de besloten testmachine. De regiecookies, Auth-wachtwoorden en providerkeys blijven op de beschermde host. De keeper duurt maximaal tien minuten, verlengt alleen de nog geldige eigen regie en vernieuwt het korte kijkertoken. Hij neemt nooit verlopen of andere regie over. Een afgesloten tab wordt niet als bewijs van mediastop beschouwd.

## Zeven officiële technische uitslagen

De nieuwe fictieve show heeft zeven eigen vollekaartrondes en zeven rondekaarten per boekje, met de vaste technische volgorde `plingo`, `race`, `stack`, `wheel`, `case`, `pusher`, `midnight`. Dit is een testdossier, geen bewijs van een volledige normale vier-rondenshow.

`seed-plingo` initialiseert alleen het eerste technische uitgangspunt: identieke fictieve rondekaarten en 24 reeds vastgelegde testballen, met pauze. Er is nog geen resultaat of winnaar. Laat daarna per fictief gezin één boekje melden en bevestigen via de gewone `begin`- en `claim`-API met actuele `claimContext`. Wacht op het echte 30-secondenvenster. De gewone serverafhandeling bepaalt de finalisten en kiest de canonieke winnaar. Meerdere werkelijk ingediende boekjes behouden de bestaande winkansen per boekje.

Bereid de uitslag bewust voor. Een gecontroleerde geometriebron mag in deze afzonderlijke proef als `rehearsalMinigames` worden aangeboden. De voorbereiding toont dan `rehearsalOnly:true`; `capabilities.minigames` blijft leeg totdat de geïntegreerde proef voor exact die native build is geslaagd. Winnaar-ID, index, seed en vaste duur gaan uitsluitend naar de private voorbereiding. De normale uitzendprojectie blijft verborgen tot de expliciete `finish-result`-vrijgave.

`seed-next` heeft geen winnaar- of spelargument. Het accepteert alleen de volgende vaste technische ronde, na officieel bevestigde vorige uitslag, pauze, bevestigd 2D-programma en zonder open meldvenster, resultaat, reservering, gesprek of andere onafhankelijke hold. Alle eerdere uitslagen, rondekaarten, events en historie blijven staan. Een achtste seed wordt geweigerd. Herhaal de gewone gezinsmeldingen en serverafhandeling voor iedere volgende ronde.

Voor afsluiten: schakel bevestigd terug naar 2D, pauzeer, rond eventuele gesprekken en retourcontrole af en gebruik `close-broadcast`. Deze actie stopt alleen de eigen programme-room/egress, trekt de exact bewaarde compositor- en outputmachtiging in, verifieert de intrekking en sluit vervolgens de eigen enginegrant. Een vervangen machtiging wordt nooit blind ingetrokken. Ruim alleen de eigen proefprocessen en beperkte sessiebestanden op.

## Betekenis van de controles

Gerichte automatische controles staan in `tests/vlampie-v5-private-broadcast.mjs`, `tests/vlampie-v5-grand-moves.mjs`, `tests/vlampie-v5-calls.mjs`, de bestaande fixture- en studiogroepen en de beschermde broker-/installertests. Provider-, media- en native-ACK-stubs in deze groepen zijn geen bewijs van werkelijke afspeelkwaliteit. De zeven-rondentest gebruikt de echte serverhandlers en een lokale venstertijdverschuiving; de echte stagingvensters moeten afzonderlijk worden afgewacht.

Werkelijke GPU-frames, extern ontvangen WHIP-beeld, hoorbaar geluid, een privé/live/retourgesprek, een HLS-decoder en fysieke OBS, Chromecast/Google TV en AirPlay zijn ieder aparte bewijspunten. Twee volledige besloten operatorrepetities, waaronder één zonder ontwikkelaar, en een aparte productiebeslissing blijven vereist. Noteer alleen proeven die daadwerkelijk met die componenten zijn uitgevoerd.

## Bediening en lokale programmabrug

Open het besloten showdossier → V5 → Studio voor Grand-bewegingen. Voorbereiden verandert alleen Preview; centrale TAKE neemt de voorbereide beweging. Pauze, hervat en stop richten zich op de bevestigde bewegings-ID. Een showblokkade of verbroken studiokoppeling pauzeert de beweging; herstellen hervat haar niet vanzelf.

Onder Techniek staat **Besloten uitzendproef · rechtstreeks & tv**. Deze gebruikt dezelfde voorbereiding, WHIP-ingang en tv-feed als het bestaande platform. Zet eerst de bestaande 2D-bron klaar, activeer het bestaande uitzendvenster en controleer de programmamix. Een 3D-bronwissel blijft wachten op native toepassing én werkelijk ontvangen programmabeeld. Gebruik **Naar 2D-uitzending** om bewust terug te schakelen; spelstand en blokkades blijven behouden.

## Technische softwareproef

De native runtime schrijft uitsluitend met expliciete opt-in een begrensde GPU-framefeed: drie raw-slots, één asynchrone schrijver, 1280×720 met een doeltempo van 30 fps. Geen netwerk of audio op de renderthread. Elk frame draagt de werkelijk toegepaste show-/engine-/generatie-/epochbinding, modulehash, capture-ID en UTC-tijd. Een oude of verkeerde binding is geen bruikbare bron.

Bouw de tijdelijke browsermodules vanaf de repositoryroot:

```sh
node scripts/vlampie-v5/build-private-programme.mjs /private/v5-programme
```

Gebruik de bestaande Node24-runtime en de vastgezette Playwright-versie uit package.json. Installeer op een studiomachine zo nodig Playwright alleen in een eigen tijdelijke map, met een eigen `PLAYWRIGHT_BROWSERS_PATH`. Verander geen globale GPU-drivers of andere applicaties.

Kopieer `scripts/vlampie-v5/private-programme.example.json` naar een 0600-bestand in een 0700-map. Vervang uitsluitend met de beperkte grants uit de eigen root-only fixtureprocedure: outputlink, compositorgrant, korte receive-only kijkertoken en showgebonden WHIP-sleutel. Geen eigenaarssessie, providerkey of serviceaccount gaat naar de GPU-machine. Vul de werkelijk gebouwde modulehash en de afzonderlijke native-/compositor-engine-ID's in.

```sh
node /private/v5-programme/run.mjs /private/publisher.json
```

De softwarecompositor leest de bestaande geautoriseerde `/uitzending`-canvas en één bestaande LiveCallAudio-programmamix. Achter-de-schermenaudio kan niet aan die exportbus worden toegevoegd. Een externe LiveKit-ontvanger decodeert het gepubliceerde beeld. De compositor bevestigt de nieuwe bron pas als die ontvanger de bronmarkering en een actuele tijdcode daadwerkelijk ziet. Bij onzekere TAKE wordt de opdracht niet opnieuw uitgevoerd. Controleer het private journal en kies een nieuwe bewuste handeling.

Schakel bevestigd terug naar 2D en pauzeer. Sluit daarna de eigen tv-feed,
uitzending en grants via de normale bediening; beëindig vervolgens alleen de
eigen bevestigde proefprocessen met SIGTERM. Een achtergebleven `publisher.lock`
wordt nooit automatisch gestolen: controleer eerst dat de eigen geregistreerde
PID niet meer draait. Bewaar een onzeker commandologboek voor diagnose.
Ruim eigen tijdelijke credentials en media alleen volgens het vastgelegde
bewaarbeleid op, na het bewaren van geschoond bewijs.

Bij ontbrekende native ACK tijdens een Grand-opdracht: stop de reeks en bewaar
het oorspronkelijke intent; herhaal TAKE niet. De gewone **Naar 2D-uitzending**
is de bewuste herstelroute zonder Unreal. Controleer bevestigde 2D-uitvoer en
dezelfde audiobron vóór gewone handmatige pauze; wis geen andere hold. Deze
[werkelijke R3-terugval](../verification/vlampie-v5/vervolg-2026-12-15/r3-native-loss-2d-fallback-actual.json)
is geslaagd, terwijl de Grand-TAKE zelf mislukte. De
[Grand-handleiding](VLAMPIE-V5-GRAND-BEDIENINGSPROEF.md) bewaart beide uitkomsten
afzonderlijk.


### Lokale vervolgcorrectie voor de smalste programmamonitor

De echte fd56-observer op 320px blijft als [clippingbewijs](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-final-fd56-actual.json)
bewaard. Een aparte lokale CSS-correctie begrenst de receiverbreedte tot zijn
kaart en laat alleen de mobiele niet-live status natuurlijk in hoogte groeien;
de liveweergave blijft 16:9. De [lokale Chromium-regressie](../verification/vlampie-v5/browser/programme-monitor/containment-fix-local-summary.json)
slaagde 14/14, inclusief 320/390/1920 en 26px appinsets. Receiver, label en tekst
passen in iedere ancestor tot HTML; de werkelijk bekeken foutfase-opname toont
264px receiver binnen 266px kaart. Dit is lokale browservalidatie, geen nieuwe
staging-/media-/rechtenproef en geen terugwerkende goedkeuring van het oude
320px-beeld.
