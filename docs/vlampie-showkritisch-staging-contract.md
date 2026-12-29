# Vlampie showkritisch stagingcontract

Dit document beschrijft de afzonderlijke voorfase, de introfilm in de bestaande programmamix en kijken vóór de officiële bingostart. De semantische contractrevisie is `2026-12-29.2`. De implementatie wordt voorbereid op branch `codex/vlampie-showkritisch-staging`.

| Vastlegging | Betekenis |
| --- | --- |
| Contractrevisie | `2026-12-29.2` |
| Stagingomgeving | `https://milo-staging.dgwebservices.nl` |
| Draaiende applicatie | Lees `revision`, `releaseId` en `configVersion` uit `GET /api/health` op staging. |
| Bijbehorende bewijzen | Lees de definitieve Page- en CI-overdracht voor de na commit en finale CI vastgelegde applicatie-SHA, release en controle-uitkomsten. |

De [historische integratieoverdracht](https://chatgpt.com/space/page_5d6b570c1e7c819195b30fd8768996df) blijft achtergrond voor Windows, Unreal en OBS. De onderstaande nieuwe voorfasecontracten vullen die overdracht aan. Deze repositorytekst beschrijft het protocol. De definitieve Page- en CI-overdracht koppelt dat protocol aan de werkelijk gemeten stagingrelease, zonder daarvoor een nieuwe documentatie-uitrol te verlangen. Native Unreal-productietoegang blijft afgeschermd. Een werkende Windowsinstallatie, geschikte GPU of hoorbare OBS-uitzending is met deze implementatie nog onbewezen.

## Voorfase en officiële start

De gewone Vlampie-show blijft `draft` tijdens WACHTBEELD, AFTELLEN en INTROFILM. De voorfase is beschikbaar zolang `startedAt`, annulering en archivering ontbreken. Inschrijven en boekjes koppelen blijven binnen hun bestaande deelnamevoorwaarden beschikbaar. Alleen de afzonderlijke START BINGO gebruikt de bestaande officiële `start`-actie.

### Bestaande showmomentenroute

Gebruik `GET /api/bingo/games/{gameId}/moments` voor de bevestigde stand. Een wijziging gebruikt dezelfde route met `POST`, JSON, dezelfde oorsprong en header `X-Vlampie-Bingo` met waarde `1`.

| Aanvraagveld | Betekenis |
| --- | --- |
| `requestId` | Unieke aanvraagidentiteit van 8 tot 100 ASCII-letters, cijfers, underscores of streepjes. Transportherhalingen behouden dezelfde identiteit. |
| `regieId` | Bestaande regie-identiteit van de aangemelde eigenaar. De bestaande bedienlease blijft van toepassing. |
| `action.type` | `preshow` |
| `action.command` | Eén opdracht uit de onderstaande tabel |
| `action.expectedRevision` | De laatst ontvangen `moment.preShow.revision` |

| Opdracht | Bevestigd gevolg |
| --- | --- |
| `wait` | Wachtbeeld tonen en een lopende aftelling bevriezen |
| `countdown-start` | Een nog ongebruikte teller vanaf vijf minuten starten |
| `countdown-pause` | De lopende teller met resterende milliseconden bewaren |
| `countdown-resume` | Een gepauzeerde teller met positieve resterende tijd hervatten |
| `countdown-reset` | Vijf minuten in stilstaande toestand klaarzetten |
| `intro` | Een nieuwe intro-intentie vastleggen en een lopende teller bevriezen |

Iedere expliciete voorfaseovergang ontwapent bestaande mediaplanning en pauzeert lopende programmamedia in dezelfde showtransactie. De voorfase trekt geen bal en start geen loting of belgesprek.

### Antwoord en klok

Het antwoord bevat `moment` en `serverTime`. Alle tijden zijn milliseconden sinds de Unix-epoch. De server berekent de resterende tijd uit de opgeslagen deadline. Een GET schrijft geen klokovergang en start geen show.

| Projectie | Velden en waarden |
| --- | --- |
| `moment.preShow` | `version` gelijk aan `1`, `revision`, `mode`, `available`, `active`, `updatedAt` |
| `mode` | `wait`, `countdown` of `intro` |
| `countdown` | `durationMs` gelijk aan `300000`, `status`, `remainingMs`, `endsAt`, `startedAt`, `pausedAt` |
| `countdown.status` | `idle`, `running`, `paused` of `elapsed` |
| `intro` | Leeg of een object met `intentId`, `requestedAt`, `status`, `startedAt`, `endedAt` |
| `intro.status` | `requested`, `playing`, `paused`, `ended` of `failed` |
| Bestaande aliases | `introIntentId` en `introRequestedAt` verwijzen naar dezelfde intro |

Vóór de eerste wijziging wordt revisie `0` met een stilstaande teller van vijf minuten geprojecteerd. `display` blijft het bestaande `screen`-type met `screen` gelijk aan `start`. Het bevat de veilige `preShow`-projectie. `display.end` bestaat als deadline alleen bij een lopende aftelling.

De frontend compenseert de afwijking tussen browser- en servertijd. Een gepauzeerde klok blijft staan. Nul seconden vraagt een bewuste volgende actie. START BINGO is geblokkeerd zolang de intro-intentie `requested`, `playing` of `paused` is. Afronden of bewust WACHTBEELD kiezen maakt die voorfaseblokkade vrij. De overige startvoorwaarden blijven gelden.

Bij een gebruikte voorfase slaat de bestaande runner uitsluitend de aaneengesloten eerste countdownblokken over. Welkomstwoord, uitleg en rondes blijven in het opgeslagen draaiboek staan. Na de officiële start verdwijnen de voorfaseweergave en haar beschikbaarheid. De opgeslagen historie blijft behouden.

## Introfilm via bestaand Program

De gewone voorfase gebruikt de bestaande mediabestanden, cuewachtrij, outputbinding en audiografiek. De regiepagina maakt geen extra filmspeler of audiomix. De browseruitvoer blijft eigenaar van het programmageluid.

1. INTROFILM legt via showmomenten een servergebonden `intentId` vast.
2. Lees opgeslagen bestanden met `GET /api/vlampie-v5/media?game={gameId}`. Upload een eigen video met `PUT /api/vlampie-v5/media/assets?game={gameId}`. De upload bevat binaire inhoud, het werkelijke MIME-type, header `X-Vlampie-V5` met waarde `1`, `X-Vlampie-Media-Name` en de JSON-regiebinding in `X-Vlampie-V5-Control`.
3. Verbind de bestaande producer en bedienlease. De frontend gebruikt de bestaande heartbeat en `OutputBridge.connect()`. Voor laden en TAKE wordt de bestaande geluidsroute naar het geactiveerde uitzendvenster bevestigd.
4. Stuur `queue` naar de bestaande media-POST-route met `assetId`, `target` gelijk aan `program` en `cueId` gelijk aan `preshow-intro:` gevolgd door hetzelfde `intentId`.
5. Stuur `prepare` met die `cueId`. Wacht op `preparation.status` gelijk aan `ready` van het werkelijk ingeladen bestand in de huidige uitvoer.
6. Speel introfilm stuurt pas daarna `take` met dezelfde `cueId` en actuele `preparationId`. Een succesvolle TAKE-aanvraag bevestigt de afspeelintentie. De echte afspeelstatus volgt afzonderlijk.
7. Het bestaande uitzendvenster stuurt `program-poll` en `program-ack` naar `/api/vlampie-v5/media/program?game={gameId}`. De browser bevestigt laden en echte media-events. Alleen de gevalideerde uitvoer kan `playing`, `paused`, `ended` of `failed` voor deze intro vastleggen.

Media-POST-aanvragen bevatten `clientId`, `instanceId`, `generation`, `regieId` en een UUID-`requestId`. De uitvoer gebruikt haar eigen `outputId`, `generation` en aanvraagidentiteit. Een laadbevestiging bindt aan `preparationId`. Een afspeelbevestiging bindt aan `playbackId`, cue, uitvoer en generatie. Een einde vereist een eerdere afspeelbevestiging van dezelfde binding.

De server voegt voor de gewone intro een beperkte `preShowMedia`-marker met `version`, `gameId` en `intentId` aan de outputprojectie toe. Hiermee wordt uitsluitend de huidige introvideo toegelaten. De native V5-werkruimte, machinegrants en andere shows blijven afgeschermd. De bestaande OBS-machtiging kan uitsluitend haar eigen actuele programmabestand lezen.

De gewone voorfase accepteert MP4 of WebM tot 24 MiB. De browser controleert een afspeelduur van maximaal 30 minuten. De server controleert inhoud, MIME-type, bestandshash, showeigendom en regie-/uitvoerbinding. Bestanden blijven onveranderlijk op hun inhoudshash opgeslagen.

## Rechten, herhalen en herstel

- De eigenaar bedient de show via bestaande authenticatie en controllease. Een gezin kan deze regieacties niet uitvoeren. Een andere regietab neemt een bestaande lease niet stilzwijgend over.
- Een verouderde voorfaserevisie geeft een conflict. Lees de huidige stand opnieuw. De bestaande aanvraagreceipts voorkomen dubbele toepassing van dezelfde aanvraag.
- Na herladen worden stand, cue en voorbereiding teruggelezen. Er volgt geen automatische TAKE, oude audio of alsnog gestarte bingo.
- Na een gepauzeerde, mislukte of afgeronde intro vraagt Intro opnieuw voorbereiden een nieuwe bewuste intentie, cue en voorbereiding. Het opgeslagen videobestand kan opnieuw worden gekozen. De eerdere afspeelreceipt blijft behouden.
- Bij intrekken van de uitvoerbinding stopt de speler, wordt laden afgebroken en wordt de tijdelijke object-URL vrijgegeven. Sluiten van de regiecomponent breekt haar aanvragen af. Een laat antwoord veroorzaakt geen daaropvolgende prepare of TAKE.
- Onbevestigde aanvragen blijven zichtbaar als onzeker of mislukt. Een klik, browser-ACK of serverhealth bewijst nog geen hoorbaar beeld op een fysiek ontvangstapparaat.

De huidige gedelegeerde V5-tabletcommando's krijgen hiermee geen nieuwe voorfase-opcode. De bestaande aangemelde webregie kan op een tablet worden geopend. De server blijft de enige autoriteit voor start, nummers en uitslagen.

## Familieapp en distributie

Een aangemeld gezin kan de ingestelde YouTube-uitzending van een Vlampie-show al bekijken tijdens `draft`, naast de bestaande `running`-toestand. Andere showmerken behouden hun bestaande beperking tot `running`. Het video-ID moet elf geldige YouTube-tekens bevatten. Geannuleerde, afgelopen en gearchiveerde shows krijgen geen YouTube-voorstartspeler. De archiefprojectie voegt uitsluitend bij een bestaand archief `archivedAt` toe. Eigen boekjes en geschiedenis blijven leesbaar.

Wanneer de bestaande serverprojectie WebRTC voor die show toestaat, blijft die ontvanger geselecteerd. De familieapp toont dan één Program-ontvanger. Een onderbroken WebRTC-verbinding schakelt niet ongecontroleerd naar een tweede YouTube-speler. De bestaande onderbreking en terugkeer tijdens een toegestaan belmoment blijven behouden. Dit werk start zelf geen gesprek en verleent gewone Vlampie-productie geen extra WebRTC-rechten.

OBS kan dezelfde bestaande programmamix naar de gekozen distributie sturen. Een YouTube-video-ID of aanwezige WebRTC-code bevestigt nog geen encoder, publicatie of ontvangst.

## Windowsinstellingen voor de vervolgproef

Deze instellingen beschrijven de bestaande aansluiting. Er is hiermee geen Windowsinstallatie uitgevoerd of hardwaregeschiktheid bevestigd.

| Onderdeel | Concrete instelling of controle |
| --- | --- |
| Regie | Open de exacte stagingomgeving, meld de bevoegde eigenaar aan en selecteer de fictieve testshow. Houd de regietab open. |
| OBS-browserbron | Gebruik de afzonderlijk aangemaakte OBS-link van diezelfde staging-show. Stel de bestaande 2D-browserbron in op 1920 × 1080 en zet Audio beheren via OBS aan. |
| Audio | Behoud één bestaande programmabron. Zet algemene desktop- en microfoonopname voor deze uitzendroute uit. Controleer bronmeter, een korte proefopname en terugluisteren. |
| Bronactivatie | Gebruik bij een echte autoplayblokkade de bestaande OBS-interactie en Beeld & geluid activeren. Open geen tweede actieve geluidsuitvoer. |
| Latere compositorproef | OBS Studio Mode aan. OBS WebSocket uitsluitend op loopback, bijvoorbeeld `ws://127.0.0.1:4455`. Wachtwoord, grant, OBS-link en journal in afgeschermde lokale bestanden bewaren. |
| Latere 2D-/3D-scènes | Beide voorbereide scènes delen dezelfde bestaande browseraudio. Unreal-opname levert stille video. De compositor controleert scène, venster, mute, monitoring en beeldterugmelding. |
| Node | Gebruik de gepinde Node-versie `24.18.0`. |
| V22-profiel | De bestaande voorbereider verlangt de complete originele `DuindorpLive.uproject` met Source, Content en Config en UE 5.9 Preview 2, versie 5.9.0, CL60738873, branch `++UE5+Release-5.9`. |
| Native bewijs | Overlay, buildreceipt, actorstaat, GPU-frames, OBS-readback en onafhankelijke ontvangst afzonderlijk vaststellen. Native capture heeft haar eigen bestaande 1280 × 720-profiel. |

Bewaar volledige OBS-links, wachtwoorden en grants buiten dit document, Git en screenshots. De bestaande [OBS-handleiding](OBS-UITZENDING.md) beschrijft toegang en bronactivatie. De historische GrandStudio-5.8-overlay is een afzonderlijk profiel. De nieuwe voorfase opent geen native UE-productieroute en introduceert geen tweede showengine.

## Migratie en terugval met behoud van gegevens

Bij de stagingoverstap worden `revision`, `releaseId` en `configVersion` uit de werkelijke healthrespons vergeleken met de definitieve Page- en CI-overdracht. Gebruik de bestaande uitrolprocedure. De nieuwe voorfase gebruikt aanvullende velden in het bestaande showdocument en de bestaande private mediaopslag. Er is geen reden om boekjes, QR-codes, kaarten, families, orders of de show te regenereren.

Voor terugval naar een oudere applicatieversie worden eerst de volgende handelingen op de nieuwe versie afgerond.

1. Stop de intro en kies bewust WACHTBEELD. Controleer de actuele serverstand en de bestaande uitvoer. Geen cue mag nog `playing` of `requestedStatus` gelijk aan `playing` hebben. Mediaroosters moeten ontwapend zijn.
2. Bevestig dat de video en haar geluid werkelijk zijn gestopt. Een onzeker resultaat vraagt eerst herstel van de uitvoer. De voorfasehandeling verandert geen lopende bingostand of belblokkade.
3. Bewaar de actuele B-records, mediaobjecten en bestaande herstelgegevens. Leg de gekozen oude applicatierelease vast. Gebruik de bestaande terugvalprocedure voor de applicatie.
4. Herstel geen oude databasekopie over latere B-wijzigingen. Behoud nieuwe koppelingen, aanvragen, boekjes, uitslagen, QR-routes en voorfase-/mediareceipts. Onbekende aanvullende velden hoeven voor terugval niet te worden verwijderd.
5. Vernieuw oude regie- en OBS-tabs naar de gekozen release en controleer showbinding, stil beeld, geluidsroute en officiële stand. Een oude tab mag geen achtergebleven intro of trekking uitvoeren. Controleer de omkeerbaarheid eerst met fictieve staginggegevens.

Deze procedure is geen toestemming om productie of echte showdata te wijzigen.

## Bron en bewijs

| Gebied | Exacte bestanden |
| --- | --- |
| Release-identiteit | `app/api/health/route.ts` |
| Voorfase en showmomenten | `server/preshow.js`, `server/show-moments.js`, `momenten/live.js`, `momenten/Beeld.jsx`, `momenten/ShowDesk.jsx` |
| Regie en officiële start | `frontend/PreShowControls.jsx`, `frontend/PreShowIntro.jsx`, `frontend/preshow-view.js`, `frontend/RegieNext.jsx`, `frontend/engine.js`, `server/bingo.js` |
| Mediascope en uitvoering | `server/preshow-media-scope.js`, `server/vlampie-v5-media.js`, `server/vlampie-v5-program-media.js`, `server/vlampie-v5-program-media-api.js`, `public/vlampie-v5-program-output.js`, `public/output-bridge.js` |
| Output en OBS-toegang | `server/output.js`, `server/node-obs-access.js`, `scripts/studio-3d/obs-compositor.mjs` |
| Familieontvanger en archief | `frontend/FamilyApp.jsx`, `frontend/youtube-player.js`, `frontend/program-broadcast-player.js`, `server/bingo-model.js` |
| Windows en native grenzen | `scripts/vlampie-v5/prepare-unreal-project.mjs`, `server/vlampie-v5-policy.js`, `frontend/VlampieV5Remote.jsx` |
| Gerichte controles | `tests/preshow-server.test.mjs`, `tests/preshow-program-media.test.mjs`, `tests/preshow-ui.test.mjs`, `tests/preshow-family-ui.test.mjs`, `tests/check-vlampie-v5-program-output.mjs`, `tests/check-regie-next-live.mjs`, `tests/show-archive.test.mjs` |

De lokale browserproeven gebruiken echte React-componenten met fictieve aanvragen en deels echte geïsoleerde handlers. YouTube, WebRTC-ontvangst en afspeelreceipts worden in deze controles nagebootst. Een volledige hardwareproef met Windows, Unreal, OBS, audio, tv en de echte show is nog nodig. De definitieve Page- en CI-overdracht koppelt de controle-uitkomsten aan dezelfde applicatie-SHA en release-ID als de gemeten staginghealth.
