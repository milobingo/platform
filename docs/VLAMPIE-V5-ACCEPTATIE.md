# V5 — acceptatie en hervatpunten

Datum: 15 december 2026. Bronbasis: `ec67da38b45593809a6a1cf7644a522015c9fbb3`. Exacte test-/release-identiteiten worden in `verification/vlampie-v5/2026-12-15` vastgelegd. **Geslaagd** beschrijft uitsluitend de genoemde componenten; **open** betekent dat de vereiste runtime- of operationele proef nog ontbreekt.

| Scenario | Status | Uitgevoerde of nog vereiste proef |
| --- | --- | --- |
| Nulmeting | Geslaagd | 146 bestaande groepen; twee aanvankelijke omgevingsfouten herhaald met PostgreSQL 17-tools: 16/16, geen skips; pakketchecksums 258/258 en vier prototypeproeven |
| Default uit, merk, eigenaar, show, origin | Geslaagd | Echte Node-router met gecontroleerde Auth-testadapter en private SQL-rol; vervalste browserrollen afgewezen; productieconfiguratie geweigerd |
| Alleen 2D, Unreal uit | Geslaagd voor software | Bestaande 2D-regie/renderer, spel-/claim-/call- en audiocontracten; fysieke OBS-proef afzonderlijk open |
| Reserveren versus bevestigen | Geslaagd | Echte spelhandlers en SQLite: geen toekomstig nummer/token in familie-, V5- en studiosnapshot; vier unieke commits voor 1/15/16/31 |
| Officiële audio eenmaal | Geslaagd voor protocol | Vier gebonden afspeelrechten, geen extra na retry/herladen; lokale spreekstub. Verstaanbaarheid/uitzendmix op hardware blijft open |
| Twee regietabs en overname | Geslaagd | Gedeelde stand, gamelease + producerlease, stale generatie/gebruiker geblokkeerd, expliciete overname behoudt holds en pauze |
| Verlies na reserve/commit, oude ronde | Geslaagd | Stabiele verzoek-ID na netwerkfout; herhaalde/vertraagde events; oude epoch; snapshotherstel zonder oud geluid of effecten |
| Pauze, bingo, uitslag, minigame en call-hold | Geslaagd voor software | Bestaande blokkeringsregels op alle trekroutes; herstel en noodstop in echte browser/handlers, geen extra bal |
| V22-profiel en capaciteit | Geslaagd voor catalogus/contract | Zeven expliciete V22-spelcodes en capaciteitsgrenzen bewaren alle finalisten; geen passend spel verandert de winnaar niet. Dit bewijst geen zeven geladen native spelmachines; de echte geometriebron ontbreekt |
| Vroege/late/valse/gelijke claims | Geslaagd | Bestaand servermodel, bevroren index 20; index 16 te laat, twee verschillende profielen op 17 met dezelfde naam, één troostprijs voor profiel op 18/19, onvolledige kaart ongeldig |
| Besloten uitslag en herstel | Geslaagd | Duurzame voorbereiding; generieke snapshot/output zonder winner-ID/seed; ontvangst/applied afzonderlijk; gebonden expliciete vrijgave en 2D-fallback |
| Gezinnen, boekjes, bestelling en herdruk | Geslaagd voor software | Eigendom, code-/kaartidentiteit, betaalbevestiging, herstel na uitgiftefout en PDF-regressies. Fulfilled refund is ook zonder eerdere reconciliation bereikbaar; geen echte order of provideractie |
| Restitutie | Geslaagd voor software | Kaarten en refund in één CAS; ook oude refunds worden in deelname, claims, bellen, loting en kijkrechten uitgesloten. Geen heruitgifte of heropende bevestigde refund; echte bankbetaling niet uitgevoerd |
| Kaartcontrole/prijs opnieuw afhalen | Geslaagd voor software | Hoofd- en troostprijs via canoniek resultId/awardId; persoonlijk bewijs/QR, alleen-lezen scan en aparte bevestiging. Echte browsercontrole met herladen behoudt oorspronkelijke uitgiftetijd; geen tweede uitgifte |
| Dossierpanelen en smalle weergave | Geslaagd | Echte App/router/engine/handlers op 1920, 1024 en 390 pixels, geen horizontale overloop; screenshots onder verification/vlampie-v5/browser |
| Afzonderlijke regieschermen | Geslaagd voor browser | Aangemeld bord/autocue/tijdlijn/techniek/berichten/deelnemers; dezelfde show, geen extra lease, mutatie of audio. Autocue met tekstgrootte, spiegeltekst en regelbare scroll stopt bij verbindingsverlies |
| Media-upload en afspeelherstel | Geslaagd voor browser/handlers | Private opslag, magicbytes/type/grootte, immutable hash; lokale preview en afzonderlijke voorbereiding → echte decode-ACK → TAKE via bestaande OutputBridge/gain. WAV werkelijk opgenomen uit dezelfde programmebus; hold/verlies stopt, expliciete hervatting, geen replay na herladen |
| Mediaschema en trekking | Geslaagd voor software | Serverklok, pauze/holds, outputgeneratie en atomische game/output-CAS; geplande cue vereist echte readiness. Directe clienthold blokkeert handmatig/auto/AI; vrijgave start nieuw interval en behoudt onafhankelijke holds |
| Vaste mediabank | Geslaagd voor software/browser | 155 bytegelijke pakketassets (6.753.294 bytes), SHA256-catalogus, zoeken/filter/favorieten en import via bestaande beschermde PUT; werkelijke MP3-decode zonder automatische cue of afspelen |
| Mobiele delegatie | Geslaagd voor software/browser | Korte eenmalige code, dezelfde eigenaar, één device, huidige show/epoch/generatie en expliciet intrekken; telefoon krijgt geen tweede engine/audio. Twee echte browsertabs en ingetrokken grant getest |
| Presentatorreview en geplande spraak | Geslaagd voor software/browser | Tekst/voice/snelheid/emotie/scène/assethash binden goedkeuring. Werkelijk afgespeelde review, edit maakt oude goedkeuring ongeldig; geplande cue gebruikt dezelfde mediaqueue en mix. Geen betaalde TTS |
| Vlampie ontwerp/revisie/herstel | Geslaagd voor lokale werkversie | Vier serverproeven en echte browserreview/merge via bestaande ontwerpstore/compiler/revisie/herstel. De werkversie is herkenbaar lokaal; betaald modelantwoord niet getest of ingeschakeld |
| Draaiboekmedia | Geslaagd voor software/browser | Eigen immutable asset als handmatig mediamoment, geen cue of audio bij invoegen; echte decoder, bestaande OutputBridge-ACK en ShowRunner wachten op werkelijk einde, daarna bewuste Next; herladen speelt niets opnieuw |
| Archief en repetitiebeoordeling | Geslaagd voor software/browser | Zestien beoordelingen met bronhash, fout behoudt invoer, herladen/retry en reversibel conceptarchief; geen gegevensverlies, start/bestelblokkade in archief, geen automatische productiegoedkeuring |
| Eigen studioshots | Geslaagd voor opslagcontract en native bediening | Begrensde positie/FOV, maximaal dertig; opslaan beweegt geen camera. Zestien geïsoleerde native framingstappen en drie toegepaste framing/prepare/reset-opdrachten vanaf de echte eindrelease op Vulkan, met behoud van 29/pauze/2D. Frame-inhoud wordt apart bewezen |
| Publieksmoderatie en mededeling | Geslaagd voor software/browser | Bestaande ChatStore met beperkte V5-codec; pending privacy, delta/SSE-cursors, atomische goedkeuring/verwijderen en gerichte mededeling zonder audio. Echte PostgreSQL-CAS; gezinnen zien wachten op goedkeuring, ook na een late send-ACK |
| Native broncompilatie | Geslaagd voor controls en framing | Volledige V22-kopie met 23 overlaybronbestanden, UE5.9 Preview2 CL60738873 op de bestaande RunPod; eindmodule SHA256 773d0d76…891. Zie native-framing-build-receipt.json. Oorspronkelijke 490 bestanden gelijk; de aanvankelijke Vulkan-loaderfout is afzonderlijk opgelost |
| Vulkan-runtime herstellen | Geslaagd | Ontbrekende dynamisch geladen libEGL.so.1 gevonden; twee geverifieerde Ubuntu-pakketten uitsluitend privé uitgepakt. vkCreateInstance −9 → 0 en echte Vulkan-scène ONLINE. Geen driver-/systeeminstallatie. Repo-herstelstappen en 9/9 afwijzings-/integriteitscontroles vastgelegd; een geladen scène is nog geen beeldbewijs |
| Officiële stagingstand in GPU-frame | Geslaagd voor native frames | Verse beperkte koppeling en echte Vulkan-engine leveren twee volledige 1280×720-PNG's vóór/ná de framingproef: V22-studio/presentator/publiek/machine met 29 op bord/desk en Gepauzeerd. SHA256, 197/195 chunk-CRC's/IEND en visuele inspectie vastgelegd in native-gpu-visual-review-final.json. Geen OBS-, audio-, tv- of bewegende previewclaim |
| Platform → sidecar → adapter → native | Geslaagd voor protocol en native runtime | Vier unieke geïsoleerde commits met nagebootste ontvanger; echte UE-game-thread/file-IPC met één bevestigde bal, recovery en herhaald commit zonder replay. Vervolgens echte eindrelease → Vulkan/native protocol2, drie toegepaste studio-opdrachten, 261 polls bij het eindframe en eind-ACK game204/studio21 met 29/pauze/2D. Zie native-gpu-final-proof.json; geen audio-/OBS-claim |
| Eerste besloten stagingstap | Geslaagd | Release 5489c0e, deploy 49445097893; echte Auth/HTTPS/spelserver bevestigt uitsluitend bal 29, daarna pauze en 2D. Echte API→sidecar→checkpoint-native ontvangt dezelfde epoch/stand zonder onthulling of audioherhaling. Zie staging-first-step.json en native-staging-checkpoint-proof.json |
| Volledige platformrelease op staging | Geslaagd | Einddeploy 49463839577, exact 2b83ef64 en release 49463839577-1. Echte aangemelde Regie/Studio op 1920 en 390 pixels: vier PNG's, geen fouten, overloop of mutatiepoging, dezelfde 29/pauze/2D. Verse read-only DB-controle behoudt productie 1/1 en staging 11/11 oorspronkelijke spellen plus exact één fixture |
| Preview en TAKE | Geslaagd voor protocol/native NullRHI | Voorbereiden verandert programma niet, ontvangst en native toepassing apart. Twaalf echte stagingopdrachten toegepast met behoud van 29/pauze/2D; zestien geïsoleerde framing-/hold-/dedupe-/herstelstappen geslaagd. Echte aparte bewegende preview ontbreekt; voorbereiding wordt als metadata getoond. De besloten proef weigert 3D als programmabron |
| Vlampie WHIP/tv-adapter | Geslaagd met nagebootste providers | Zelfde programma-API, rooms en WHIP/HLS/cast-contracten; 6 nieuwe tests plus bestaande regressies. Alleen exact toegelaten fictief gezin met geldig boekje. Echte distributie en provider-POST blijven voor de eerste proef gesloten |
| Fysiek OBS / WHIP en 2D–V22–2D | Open | Werkelijke uitzendcomputer en volledige native studio nodig; één hoorbare mix en werkelijke OBS-bron controleren |
| Prepared Vlampie-gesprek | Geslaagd met nagebootste providers | Zes nieuwe serverproeven, bestaande callregressies en echte gezinsbrowser met fictieve profielen: expliciet live-akkoord, private/live-tokens, magiekeuze, direct stoppen en strenge YouTube-retourcontrole. Echte LiveKit-tracks/uitzendmix nog open; geen echt gezin gebeld |
| Chromecast / AirPlay | Open | Geen fysieke tv-ontvangers beschikbaar voor deze V5-repetitie |
| HLS-regressie | Open | Herhaal oude 720p-condities inclusief V22-bronwissel; historische 842 ms-hapering is geen nieuw meetresultaat |
| GPU-prestaties en uitzendlatentie | Open | Meet bewegend 720p-beeld/framerate en echte beeld-/audiolatenzen op GPU plus uitzendcomputer. Twee native stills bewijzen frame-inhoud, geen geschikte live framerate of latentie |
| Volledige besloten repetities | Open | Twee volledige shows met echte apparatuur, één door operator zonder ontwikkelaar; geen technische fixturetest als menselijke repetitie tellen |
| Oorspronkelijke bronnen en proefopruiming | Geslaagd | Na GPU-proef 490/490 oorspronkelijke projecthashes en 40/40 eigen bundlebestanden gelijk, module773d/23 bronnen gecontroleerd. Eigen enginegrant ingetrokken, zes eigen native/readerprocessen gestopt, private transportbestanden en eigen testcontainer verwijderd; pod/andere projecten behouden. API-eindstand 29/pauze/2D zonder enginegrant. Laatste verse DB-controle behoudt productie 1/1 en staging 11/11 plus exact één fixture; productiehealth/release ongewijzigd |
| Productie | Niet geactiveerd | Afzonderlijk besluit vereist; de V5-runtimegate weigert productie |

## Laatste releasecontrole

De beslissende hoofdbranch-CI [49459012094](https://github.com/milobingo/platform/actions/runs/49459012094) is in één ononderbroken run geslaagd op exact `2b83ef64efcf3a0747b282c33805982738a27648`: **172/172 contractgroepen en 112/112 browserproeven**, plus lint, typecheck, Next-build en de beschermde deploy-/rollbackgrenzen. Zie [platform-ci-final.json](../verification/vlampie-v5/2026-12-15/platform-ci-final.json).

De eerdere lokale run had 170/172 groepen groen terwijl twee framinggroepen een gelijktijdige wijziging raakten; de gerichte herhalingen waren groen. Een latere CI vond een te brede testmeting die normale hartslagen als knopmutatie telde. De correctie meet de bedoelde studio-opdracht en controleert afzonderlijk dat de canonieke opdrachtwachtrij gelijk blijft terwijl een normale hartslag passeert. Deze geschiedenis blijft in de oorspronkelijke logs zichtbaar; het bovenstaande eindresultaat komt van de nieuwe volledige run.

De eerste stagingrelease `5489c0e` en eindrelease `2b83ef64` zijn beide met hun werkelijke deploy-/HTTP-identiteit bewezen. Beide echte native GPU-frames en de laatste opruiming zijn apart gecontroleerd en staan in [het overdrachtsrapport](VLAMPIE-V5-OVERDRACHT-2026-12-15.md). Een groene CI of native screenshot is geen bewijs dat OBS beeld ontvangt.

## Reproduceerbare controles

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
MILO_TEST_DATABASE_URL=<eigen-loopback-testdatabase> \
MILO_TEST_POSTGRES_CONTAINER=<eigen-PostgreSQL17-testcontainer> pnpm test
pnpm build
pnpm test:browser
python3 -I tests/check-protected-deployer.py
```

De testcontainer is een eigen, op digest vastgelegde `postgres:17-alpine` CI-image. Gebruik geen productie- of stagingdatabase voor `MILO_TEST_DATABASE_URL`. Het testscript gebruikt PostgreSQL backup/restore binnen de eigen container en maakt geïsoleerde testdatabases. De pakketversies blijven onveranderd; lokale Node was 24.22.1, de CI-/doelversie is 24.18.0.

De server-, client-, adapter-, media-, fixture- en restitutieproeven zijn in de gewone runner opgenomen. Browserproeven gebruiken herkenbare fictieve gegevens en onderscheppen externe providers. Zie [runbook](VLAMPIE-V5.md), [servercontract](VLAMPIE-V5-SERVER-CONTRACT.md) en [native buildstappen](../unreal/DuindorpV22/README.md).
