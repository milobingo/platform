# Vlampie Studio V5 — overdracht 15 december 2026

**De volledige platformrelease staat op staging. De echte V5-regie en native V22-GPU-frames met dezelfde officiële spelstand zijn gecontroleerd; de eigen testsessies zijn afgesloten en gegevensbehoud is opnieuw bevestigd.** Dit document is geen productie- of uitzendgoedkeuring.

## Release en omgevingen

| Onderdeel | Vastgelegde identiteit en status |
| --- | --- |
| Bronbasis | `ec67da38b45593809a6a1cf7644a522015c9fbb3`; prototypepakket 258/258 checksums en vier oorspronkelijke proeven geslaagd |
| Platformbranch | `codex/vlampie-studio-v5`, aparte worktree `.local/vlampie-v5-platform`; de 3.240 bestaande tracked verwijderingen in de oorspronkelijke checkout zijn behouden |
| Eindcode op main | `2b83ef64efcf3a0747b282c33805982738a27648`; wijzigingen uit PR's [8](https://github.com/milobingo/platform/pull/8), [9](https://github.com/milobingo/platform/pull/9) en [10](https://github.com/milobingo/platform/pull/10) samengevoegd |
| Eind-CI | [49459012094](https://github.com/milobingo/platform/actions/runs/49459012094), geslaagd: 172/172 contractgroepen, 112/112 browserproeven, lint/typecheck/build en beschermde deploy-/rollbackcontroles |
| Staginghost | `dg-nxttrack-01`, bestaande Hetzner VPS NXTTRACK1; `https://milo-staging.dgwebservices.nl`; bestaande sites en diensten blijven behouden |
| Bewezen actieve stagingrelease | `2b83ef64efcf3a0747b282c33805982738a27648`, release `49463839577-1`, config `staging-vlampie-v5-2026-12-15`; echte HTTP-health en aangemelde browser bevestigd |
| Einddeploy | [49463839577](https://github.com/milobingo/platform/actions/runs/49463839577), alle jobs geslaagd. Pogingen 49460980815 en 49462826920 activeerden geen nieuwe release. Het bewezen ruimtetekort is reversibel opgelost; de beschermde ruimtecontrole bleef ongewijzigd |
| Productie | Ongewijzigd: `d7d14958afe1b000d6da4f4310c0aab02c88da36`, release `45229874387-1`; V5-proefgate accepteert productie niet |
| Native engine | Bestaande RunPod `4gfnut4nr5l0xr`, NVIDIA RTX PRO 4000 Blackwell 24 GB, Unreal 5.9 Preview 2 `CL60738873`, Clang 20.1.8 |
| Native eindmodule | SHA256 `773d0d7689819ba6d0485aacd1f5da65e254cf1ee692957c4b421515bd21f891`; echte build van 23 bronbestanden in 301,1 seconden |
| Echte gekoppelde GPU-beeldproef | Geslaagd voor twee vastgelegde native frames vóór/ná de stagingframingproef: echte 1280×720-V22-studio, bal 29 op bord/desk en Gepauzeerd; PNG-integriteit/SHA256 en visuele controle vastgelegd. Drie aanvullende stagingopdrachten toegepast. Geen OBS-, audio- of tv-bewijs |
| Gegevens na eindproef/opruiming | Verse read-only TLS1.3-controle op 04:44:53Z: productie 1/1 en staging 11/11 oorspronkelijke spellen gelijk; precies één extra besloten fixture. Eigen enginegrant ingetrokken; API bevestigt 29/pauze/2D en geen engine/grant. Oorspronkelijke 490 hashes en eigen bundle opnieuw gelijk na GPU-proef; eigen processen/credentials opgeruimd |

CI-bewijs: [platform-ci-final.json](../verification/vlampie-v5/2026-12-15/platform-ci-final.json). Het [einddeploybewijs](../verification/vlampie-v5/2026-12-15/staging-final-deploy.json) bindt alle geslaagde workflowjobs aan de werkelijke staginghealth en ongewijzigde productiehealth om 04:36:56Z. De eerste stagingstap staat in [staging-first-step.json](../verification/vlampie-v5/2026-12-15/staging-first-step.json). Een latere documentatie-/bewijscommit kan verschillen van de werkelijk gebouwde platformcommit; de release-identiteit hierboven blijft leidend.

## Opgeleverd in het bestaande platform

V5 gebruikt dezelfde aanmelding, eigenaarcontrole, spelserver, regie- en producerlease, kaart-/besteladministratie, draaiboek, live-callstatus en uitzendmix. Er is geen tweede spelstand, databasewijziging of parallelle trekking. De besloten runtimegate staat standaard uit en laat uitsluitend het vastgelegde fictieve Vlampie-dossier en de proefregisseur toe.

| Werkstroom | Geïmplementeerd gedrag en praktische grens |
| --- | --- |
| Regie en studio | Eigen V5-dossier, bedienrecht/overname, officieel bord, reserve/commit, pauze/noodstop/herstel, actuele en volgende cue, capabilitygestuurde camera-/licht-/acteurbediening, eigen opgeslagen shots en log/status. Openen of verversen verandert programma niet |
| Officiële spel- en prijsadministratie | Dezelfde claims, hoofd-/troostprijzen, gelijkspel, terugkijkbeleid, kaartcodes/PDF, uitgifte en expliciete afhaalbevestiging. Restitutie trekt deelname in dezelfde CAS in; geen echte bankactie |
| Draaiboek en media | Privé-upload op vaste bestandshash; lokale preview en afzonderlijke voorbereiding → echte decodecontrole → bewuste programma-TAKE. Zelfde OutputBridge en audiobus. Werkelijk einde en bewuste volgende stap; geen autoplay of oude cue bij herstel |
| Mediabank en presentator | 155 bytegelijke aangeleverde assets, zoeken/filter/favorieten/import. Goedgekeurde tekst, stem, snelheid, emotie, scène en opnamehash blijven gebonden; bewerken maakt oude goedkeuring ongeldig. Mond volgt actuele stemmeter van de bestaande programmamix. Geen betaalde TTS- of AI-sessie uitgevoerd |
| Ontwerpen en hergebruik | Bestaande review/edit/merge/revisie/herstel met Vlampie-bronregels; lokale werkversie herkenbaar als lokaal. Dossierkopie is een inactieve blauwdruk zonder verkochte kaarten, grants, fixturemarker of private assetrechten |
| Gezinnen, publiek en gesprekken | Bestaande deelname-/toestemmingsregels. Berichten wachten in V5 op moderatie; gerichte goedgekeurde tekst vervalt vanzelf, maakt geen spraak of trekking. Prepared fictieve belroute hergebruikt de bestaande privé/live-/retourcontrole; echte calls en externe verzending blijven voor de proef gesloten |
| Extra schermen en mobiel | Aangemelde alleen-lezen bord-, autocue-, tijdlijn-, techniek- en publieksschermen. Begrensde eenmalige mobiele delegatie voor dezelfde regisseur, zonder tweede audio-engine. Autocue met tekstgrootte, spiegeltekst en scrollstop bij verlies |
| Repetitie en archief | Zestien bronhashgebonden operatorbeoordelingen met export; gewijzigde bron maakt ze herkenbaar oud. Conceptarchief is omkeerbaar, wist geen boekjes/betalingen/uitslagen en blokkeert starten/bestellen. Geen automatische productiegoedkeuring |
| Uitzending en tv | De bestaande programma-/WHIP-/beveiligde HLS-/castcontracten zijn aangesloten en met nagebootste providers getest. Werkelijke OBS-, WHIP- en fysieke tv-proeven blijven apart open |

Bediening: [runbook](VLAMPIE-V5.md), [studio en media](VLAMPIE-V5-STUDIO.md), [draaiboekmedia](VLAMPIE-V5-RUNDOWN-MEDIA.md), [mobiel/presentator](VLAMPIE-V5-REMOTE-PRESENTER.md), [publiek](VLAMPIE-V5-COMMUNITY.md). De volledige scenarioverantwoording staat in [de acceptatiematrix](VLAMPIE-V5-ACCEPTATIE.md).

## Bewezen technische proeven

| Proef | Werkelijk gebruikt en bewezen | Geen claim over |
| --- | --- | --- |
| Geïsoleerde vaste trekking | Echte spelhandlers/tests met vaste reeks 1, 15, 16, 31: vier unieke commits, verborgen reserve, vier gebonden officiële afspeelrechten, retry/herladen zonder extra bal of geluid | Zaad/vaste reeks op staging, hoorbaarheid op een uitzendcomputer |
| Echte eerste stagingstap | Echte Supabase-aanmelding en HTTPS-spelserver op release 5489c0e: één willekeurige officiële bal **29**, ronde-index 0, daarna pauze en 2D; geen echte deelnemer of uitzending | Vier vaste nummers op de echte server, werkelijk afgespeelde officiële audio |
| Staging → volledige V22 | Echte beveiligde sidecar, adapter en volledige native acteur passen dezelfde epoch en 29 toe, met `hold:pause`, herstel zonder onthulling/audio | GPU-beeld bij deze eerdere NullRHI-proef |
| Native bediening | Twaalf echte stagingopdrachten voor camera/licht/blik/expressie/decor toegepast, met dezelfde 29/pauze/2D | OBS-ontvangst, zichtbare camerawissel op televisie |
| Native framing en herstel | Zestien geïsoleerde echte game-thread/IPC-stappen: voorbereiden verplaatst actuele camera niet; TAKE past positie/FOV toe; snapshot herstelt; Wide-reset; hold en duplicaat blokkeren herhaling | Afzonderlijke bewegende previewfeed; deze proef gebruikte NullRHI |
| Framing op echte eindrelease | Echte staging-API op 2b83ef64 en Vulkan-ontvanger: camera.framing, camera.prepare en camera.reset alle drie `applied`; versie game 183/studio 21, uitsluitend bal 29, pauze en 2D behouden | De API-receipt verklaart zelf `gpuFramesVerified:false`; frame-inhoud vereist apart beeldbewijs |
| Browser en audiobus | 112/112 eind-CI; 1920/1024/390 pixels; echte media-elementevents en opname uit dezelfde programmabus; fout, hold, herladen, overname, grantintrekking en readonly-weergave. Na einddeploy: echte aangemelde stagingregie en Studio op 1920/390 px, geen horizontale overloop, fouten of mutatiepogingen | Fysieke OBS-mixer, luidspreker-/telefoon-/tv-geluid of echte LiveKit-tracks |
| PostgreSQL en behoud | Echte eigen PostgreSQL17-testcontainer voor CAS/codec/regressies. Afzonderlijke verse TLS1.3-read-only snapshot controleert alle oorspronkelijke spelrijen op doelhost | Dat een lokale fixture een productiehandeling is |
| Vulkan-herstel | Loadertrace vindt ontbrekende `libEGL.so.1`; geverifieerde private Ubuntu libegl1/libglvnd0 1.7.0-1build1 herstellen ICD-negotiatie en `vkCreateInstance` naar 0. Echte Vulkan-scène ONLINE en native GPU-proces zichtbaar | Toegepaste officiële GPU-stand, PNG-inhoud, OBS/WHIP/TV; die hebben eigen proef nodig |
| Officiële stand in native GPU-frame | Twee werkelijk vastgelegde V22-PNG's, 1280×720, vóór/ná de framingproef, met presentator, publiek, machine, laatst bevestigde bal 29, bordmarkering en Gepauzeerd. Volledige PNG's met 197/195 gecontroleerde CRC-chunks en IEND; root en overdrachtagent bekeken beide beelden | Bewegende programmafeed, fysieke OBS-ontvangst, hoorbare audio of tv |

Belangrijk bewijs:

- [Volledig V22-inventaris](../verification/vlampie-v5/2026-12-15/native-full-v22-inventory.json), [eindbuild](../verification/vlampie-v5/2026-12-15/native-framing-build-receipt.json) en [blijvende eigen kopie](../verification/vlampie-v5/2026-12-15/native-persistent-copy-proof.json).
- [Twaalf echte stagingcontrols](../verification/vlampie-v5/2026-12-15/native-staging-controls-proof.json) en [zestien geïsoleerde framingstappen](../verification/vlampie-v5/2026-12-15/native-framing-isolated-proof.json).
- [Drie native framingopdrachten op de eindrelease](../verification/vlampie-v5/2026-12-15/native-staging-framing-proof.json). De [eerste geweigerde poging](../verification/vlampie-v5/2026-12-15/native-staging-framing-precondition-first-attempt.json) verstuurde geen opdrachten toen de reader na een koude GPU-readbacktimeout veilig was gestopt; die weigering is niet als geslaagd geteld.
- [Private Vulkan-oplossing](../verification/vlampie-v5/2026-12-15/native-vulkan-loader-private-deps.json), [Vulkan ONLINE vóór koppelen](../verification/vlampie-v5/2026-12-15/native-vulkan-online-before-grant.json), [repo-herstelproef](../verification/vlampie-v5/2026-12-15/native-vulkan-repo-runtime-repro-proof.json) en [negen runtimeguardproeven](../verification/vlampie-v5/2026-12-15/native-vulkan-runtime-handoff-guards-proof.json).
- [Verse behoudcontrole na einddeploy](../verification/vlampie-v5/2026-12-15/original-games-preserved-after-deploy.json) en [opnieuw na eindopruiming](../verification/vlampie-v5/2026-12-15/original-games-preserved-after-cleanup.json): alle oorspronkelijke productie- en stagingspelrijen gelijk, precies de toegelaten extra fixture.
- [Echte aangemelde stagingbrowser na deploy](../verification/vlampie-v5/browser/staging/deployed-workspace.json), met vier schermafbeeldingen van Regie/Studio op desktop en mobiel, dezelfde bal 29, pauze en 2D; uitsluitend leesverzoeken.
- Echte native GPU-frames [vóór](../verification/vlampie-v5/2026-12-15/native-gpu-before-staging-framing.png) en [ná de framingproef](../verification/vlampie-v5/2026-12-15/native-gpu-after-staging-framing.png), met gezamenlijke [integriteits-/visuele eindreview](../verification/vlampie-v5/2026-12-15/native-gpu-visual-review-final.json).
- [Volledige GPU-reader-/framereceipt](../verification/vlampie-v5/2026-12-15/native-gpu-final-proof.json): exact platform/native build, protocol 2, drie toegepaste opdrachten, 261 polls bij het eindframe en dezelfde bevestigde 29/pauze zonder onthullingsherhaling; geen geluids-, prestatie- of uitzendbewijs.
- [Eigen enginegrant ingetrokken](../verification/vlampie-v5/2026-12-15/native-session-revoked-final.json) en [alleen-lezen API-eindstand](../verification/vlampie-v5/2026-12-15/native-final-paused-state.json): 29/pauze/2D, engine leeg, geen grant of API-mutaties.
- [Native eindopruiming en 490/490-broncontrole](../verification/vlampie-v5/2026-12-15/native-final-cleanup-proof.json), plus [host-/lokale sessieopruiming](../verification/vlampie-v5/2026-12-15/temporary-session-cleanup.json): alleen eigen processen, tijdelijke credentials en eigen testcontainer verwijderd; pod en andere projecten behouden.
- [Laatste omgevingscontrole na opruiming](../verification/vlampie-v5/2026-12-15/final-environment-witness.json): staging 2b83ef64, productie ongewijzigd d7d14958, alle oorspronkelijke spelrijen en 3.240 bestaande checkoutverwijderingen behouden, eigen PostgreSQL-container afwezig.
- [Onafhankelijke privacy-/consistentie-eindcontrole](../verification/vlampie-v5/2026-12-15/independent-final-privacy-consistency-review.json) van publieke bewijsbestanden, documentlinks, PNG-integriteit, release-/behoudstatus en exacte runtime-dependencyhashes; geen secrets of echte deelnemersgegevens aangetroffen. De receipt benoemt exact welke bestanden zijn gecontroleerd.

## Origineel bewaren en native hervatten

Het door de gebruiker aangewezen origineel staat in `/workspace/Vlampie/DuindorpLiveV22/project`. Alle **490/490** manifestbestanden zijn gelijk gebleven, waaronder 467 Content-bestanden. De originele bouwscript- en enginekeuze zijn gerespecteerd; dit V22-project gebruikt 5.9 Preview 2, niet de eerdere Milo-5.8-versie.

De eigen hervatbare bundle staat op de bestaande pod in:

```text
/workspace/Vlampie/Codex-V5-Rehearsal-20261215/full-v22-773d0d76
```

De 40 bestanden in die bundle zijn geverifieerd; de eigen overlay bevat 23 bronbestanden en de modulehash hierboven. Vanwege de aanwezige volumequota is `Content` een gecontroleerde verwijzing naar het oorspronkelijke blijvende Content, geen tweede volledige kopie. De oorspronkelijke Content mag daarom niet worden verplaatst of verwijderd. `HERSTART.md`, `Persistent-Manifest.json` en `Persistent-Verification.json` beschrijven de bundle. De sidecar heeft daarnaast Node24 nodig; de tijdelijke Nodebinary is niet als blijvend dependencybestand opgenomen.

De repo levert [Unreal-bron-/buildstappen](../unreal/DuindorpV22/README.md) en de [private runtimeafhankelijkheden](../unreal/DuindorpV22/runtime-deps/README.md), inclusief manifest, downloadhashes, herstelprogramma en launcher. Die launcher controleert bronkopie, originele 490 hashes en module vóór starten. Een eigen nieuwe `/tmp/vlampie-*`-map voorkomt dat oude IPC of opdrachten worden hergebruikt.

Gebruik geen oude enginegrant. Maak via de bestaande serverflow een nieuwe beperkte show-/engine-/generatiegebonden machtiging, vervoer alleen de versleutelde engine-envelop en houd private sleutel, token en sidecarconfiguratie in eigen `/tmp` met 0700/0600. Zet geen eigenaarssessie, providerkey of plaintext grant op het blijvende gedeelde volume. Start maar één engine en reader per IPC-directory. Wacht op native ONLINE vóór de reader start; houd 2D en pauze behouden. Sluit de eigen grant via de bestaande `close-session`-route af voordat de regielease verloopt en stop alleen de eigen proefprocessen, niet de pod of andere projecten.

In de engine-/sidecarbinding betekent `environment` de exacte HTTPS-origin
`https://milo-staging.dgwebservices.nl`. Het deploymentlabel `staging` is geen
geldige waarde voor dit veld. Een afwijkende binding wordt veilig geweigerd;
verander geen servercontrole om zo'n configuratiefout te accepteren.

## Uitgevoerde eindproef

| Veld | Uitkomst |
| --- | --- |
| Einddeployrun, release-ID en HTTP-revisie | Geslaagd: [staging-final-deploy.json](../verification/vlampie-v5/2026-12-15/staging-final-deploy.json), 49463839577, release `49463839577-1`, HTTP-revisie `2b83ef64efcf3a0747b282c33805982738a27648`, config `staging-vlampie-v5-2026-12-15` |
| Reversibele ruimtehandeling en herstelbewijs | Geslaagd: zes oude inactieve stagingcode-releases offhost geverifieerd bewaard; 26 → 20 hostreleases en 7.452.905.472 → 9.245.302.784 beschikbare bytes. Actieve release en drie recentste overige terugvalreleases behouden. [Herstelhandleiding](VLAMPIE-V5-CODEARCHIEF-HERSTEL.md), [archiefbewijs](../verification/vlampie-v5/2026-12-15/staging-code-archive-backup.json), [bewaakte opschoning](../verification/vlampie-v5/2026-12-15/staging-code-archive-prune.json) |
| Echte browsercontrole van uitgerolde V5 op 1920/390 px | Geslaagd: aangemelde Regie en Studio, vier PNG's en [deployed-workspace.json](../verification/vlampie-v5/browser/staging/deployed-workspace.json), geen fouten, horizontale overloop of mutatiepoging; desktop/mobiel ook visueel gecontroleerd |
| Verse grant → API → sidecar → native GPU snapshot | Geslaagd: [native-gpu-final-proof.json](../verification/vlampie-v5/2026-12-15/native-gpu-final-proof.json), eindrelease 2b83ef64/module773d/protocol2. Drie API-opdrachten native toegepast, 261 polls bij het eindframe, eind-ACK game204/studio21, dezelfde 29/pauze/2D en geen replay of lokale audio |
| Bewijs bal 29, pauze en 2D na native framingopdrachten | Geslaagd: [native-staging-framing-proof.json](../verification/vlampie-v5/2026-12-15/native-staging-framing-proof.json), drie toegepaste opdrachten op eindrelease/Vulkan, game 183/studio 21; geen extra trekking of audio |
| Pad/afmetingen/SHA256 GPU-frame en visuele controle | Beide 1280×720 en visueel echte V22 met 29/Gepauzeerd: [vóór framing](../verification/vlampie-v5/2026-12-15/native-gpu-before-staging-framing.png), 1.593.550 bytes, SHA256 `c0b52ab77d252da78f155cbb77d4d884b2357020da350dd2c1d96d20e59b347b`; [ná framing/reset](../verification/vlampie-v5/2026-12-15/native-gpu-after-staging-framing.png), 1.576.703 bytes, SHA256 `238277301d398398f5a3a3b9f0b22117a0c0234da89ab674cecf68114a19cdc4`. Beide volledig CRC-/IEND- en visueel gecontroleerd, zie [eindreview](../verification/vlampie-v5/2026-12-15/native-gpu-visual-review-final.json) |
| Eigen grant ingetrokken, eigen reader/engine gestopt | Geslaagd: grant om 04:42:48Z ingetrokken en keeper gestopt; API om 04:43:34Z engine leeg/grant afwezig, 29/pauze/2D. Om 04:44:11Z zes eigen native/reader-PID's afwezig, eigen loopbackpoort dicht, zestien private transport-/grant-/configbestanden afwezig. Host/lokale sessiebestanden en uitsluitend eigen PostgreSQL-testcontainer verwijderd |
| Verse oorspronkelijke DB-rijen-/490-bronhashcontrole | Geslaagd: om 04:44:53Z, na opruiming, productie 1/1 en staging 11/11 gelijk, precies één extra fixture. Na GPU-proef om 04:43:46Z oorspronkelijke 490/490, bundle 40/40 en 23 bronnen/module773d gelijk |
| Productierevisie na afloop nog ongewijzigd | Geslaagd: [final-environment-witness.json](../verification/vlampie-v5/2026-12-15/final-environment-witness.json) om 04:44:54Z bevestigt productie d7d14958/release45229874387-1 en staging2b83ef64/release49463839577-1 |

De tweede deploy bouwde een geldig artifact van 301.309.606 bytes. De vaste
4 GiB-reserve vroeg daarmee 4.596.276.902 beschikbare bytes; op dat moment waren
4.485.206.016 bytes beschikbaar. De deploy werd dus terecht geweigerd met een
tekort van **111.070.886 bytes**. Zie de
[read-only capaciteitsdiagnose](../verification/vlampie-v5/2026-12-15/deploy-attempt2-capacity-diagnosis.json).
De reserve of beschermde helper is niet verlaagd of omzeild.

De eerste koude diagnostische GPU-framevastlegging blokkeerde een volgende
native ontvangstbevestiging langer dan de bestaande acht seconden. De reader
sloot daarop veilig en de eerste bedienpoging verstuurde geen opdrachten.
Na herstart van uitsluitend de reader met dezelfde nog geldige beperkte grant
kwam een stabiele ontvanger terug; de drie opdrachten en het tweede frame zijn
daarna bewezen. Spel en pauze bleven behouden. Deze twee framevastleggingen zijn
geen prestatie-/latentiebenchmark; gebruik de diagnostische screenshotflag niet
als bewijs van een geschikte live framerate.

Zes uitsluitend oude, inactieve Milo-stagingcode-releases zijn eerst naar
`.local/v5-staging-artifact-archive-20261215` op de ontwikkel-VPS gearchiveerd.
De gzip is 1.435.141.169 bytes en heeft SHA256
`0cd284b3c8b5385d3a174f1f470a84fdb12151445b9faea94ce95d86ac1b354e`.
Alle 18.484 entries zijn tegen de bron gecontroleerd: 15.106 bestanden met
SHA256, 3.150 mappen en 228 symlinks, inclusief UID/GID, rechten en linkdoelen.
De verwijzing naar `.runtime.env` is niet gevolgd; runtimebestanden en secrets
zijn niet meegekopieerd.

Pas na die verificatie verwijderde een bewaakte hosthandeling onder beide
bestaande deploylocks deze zes codekopieën. De actieve release en de drie
recentste overige terugvalreleases waren expliciet uitgesloten. Alle root-only
runtime-/configuratiebundels, databases, showgegevens en opslag van andere
projecten bleven behouden. De vorige app bleef gezond op 5489c0e. Het archief
wordt met de herstelhandleiding bewaard; het is geen te verwijderen buildcache.

## Open acceptatie en het benodigde uitvoerpunt

| Open proef/onderdeel | Benodigd en verwachte controle |
| --- | --- |
| Echte 2D–V22–2D-uitzendbronwissel | Werkelijke OBS-uitzendcomputer met voorbereide 2D-/Unrealbron; via bestaande operatorflow 720p WHIP/tv starten, hoorbaar testgeluid, één audiomix en behoud van ronde/nummers/holds aantonen. De huidige besloten fase houdt 2D op programma |
| Privé/live gesprek | Eigen afgeschermde LiveKit-proef met fictieve volwassenen; afzonderlijke tracks voor privé/live, geen backstage in uitzending/AI, één hoorbare mix, retour naar kijker en herstelde YouTube-/tv-audio controleren |
| Chromecast/Google TV | Fysieke ontvanger met huidige beveiligde playlist én segmenttoegang; beeld, geluid, omschakeling, onderbreking en herstel meten |
| AirPlay | Fysieke geschikte iPhone/iPad en ontvanger; dezelfde beeld-/geluid-/herstelcontrole, afzonderlijk rapporteren |
| HLS-regressie | Herhaal de oorspronkelijke 720p-condities tijdens een echte 2D–V22–2D-proef; noteer tijd/duur/frequentie en audio-/beeldherstel. Historisch was er één niet-fatale hapering van circa 842 ms, zie [bestaand rapport](LIVEKIT-FIREWALL-HERTEST-2026-11-22.md); dat is geen nieuwe V5-meting |
| GPU-prestatie-/latentieproef | Meet bewegend 720p-beeld, framegedrag, bronwissel en echte beeld-/audiolatenzen op de gebruikte GPU en uitzendcomputer. De twee geverifieerde native stills zijn geen framerate- of latentiebenchmark |
| Twee volledige besloten repetities | Complete shows met ingestelde rondes, claim/gelijkspel/belmoment en incidentherstel; één daarvan door een operator zonder ontwikkelaar. De technische fixture met één bal telt niet als deze menselijke repetities |
| Zeven native V22-beslisspellen | De echte volledige V22-geometriegeneratoren (`regie.py`/`media22.py` en bijbehorende V22-bronnen) ontbreken ook in de aangewezen volledige installatie. Geen V13-generator of fictieve driehoek als V22-productiebeeld gebruiken; `minigames:[]` blijft juist. Officiële 2D-bekendmaking blijft beschikbaar |
| Onafhankelijke Grand-camerabewegingen en bewegende preview | De huidige bewegingen hangen aan standalone `bPlaying`/showtijd; er is geen geteste zelfstandige geïntegreerde move. Er is geen aparte preview-renderfeed. Shots/framing zijn beschikbaar; ontbrekende functies blijven zichtbaar en worden niet geadverteerd |
| Gastdeur/gastmodel | Alleen aanwezige echte rigfuncties gebruiken. De aangewezen studio levert geen geteste gastdeur/nieuwe gastactor als beschikbare capability |
| Productie | Pas na bovenstaande operationele beoordeling en afzonderlijk besluit; geen bestaande productieopdracht gebruiken als stilzwijgende toestemming voor deze besloten V5-proef |

Er is voor de uitgevoerde proeven geen nieuwe VPS, pod of betaald streamingabonnement gemaakt. Er zijn geen echte kinderen benaderd, geen echte bestellingen/betalingen verwerkt, geen externe e-mail/push verstuurd en geen betaalde OpenAI-sessie gestart. Bestaande centrale providerconfiguratie blijft serverzijdig; de ontbrekende operationele proef vereist echte apparatuur en gecontroleerde accounts, geen secrets in Git.
