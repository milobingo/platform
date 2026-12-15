# V5: afzonderlijke besloten uitzend- en beslisspelproef

Deze route is uitsluitend voor de expliciet toegelaten stagingfixture. Zij is geen productievrijgave. De oorspronkelijke V5-regieproef blijft op 2D; gewone Milo-shows en Vlampies eigen shows krijgen geen extra rechten.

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
verboden. De configuratie is verzegeld, maar op dit controlepunt nog niet als
stagingconfiguratie gedeployd. R3-UI-, Grand- en AV-proeven zijn daarom nog open.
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

Dit voorbeeld is bewust verlopen. De concrete installer stelt een periode van acht uur in. Productie, een gekopieerd origineel show-ID, een verkeerde marker of een verlopen configuratie worden geweigerd. De nieuwe fixture bewaart `technicalFixture.tag="vlampie-v5-rehearsal-v1"`, zodat ook een oudere release haar blijft afschermen, en krijgt daarnaast `technicalFixture.broadcastTag="vlampie-v5-private-broadcast-v1"`. Alleen de combinatie van configuratie, eigenaar, show, marker en beide tags geeft uitzendtoegang.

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

Stop met SIGTERM, stop daarna de tv-feed en de eigen uitzending via de bestaande regie, en trek alleen de eigen grants in. Een achtergebleven `publisher.lock` wordt nooit automatisch gestolen: controleer eerst dat de eigen geregistreerde PID niet meer draait. Bewaar een onzeker commandologboek voor diagnose. Verwijder eigen tijdelijke credentials en media na het bewaren van geschoond bewijs.
