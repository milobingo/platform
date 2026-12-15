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
| V22-profiel en capaciteit | Geslaagd | Zeven native codes, vijf nieuwe expliciete codes; capaciteit bewaart alle finalisten; geen passend spel verandert de winnaar niet |
| Vroege/late/valse/gelijke claims | Geslaagd | Bestaand servermodel, bevroren index 20; index 16 te laat, twee verschillende profielen op 17 met dezelfde naam, één troostprijs voor profiel op 18/19, onvolledige kaart ongeldig |
| Besloten uitslag en herstel | Geslaagd | Duurzame voorbereiding; generieke snapshot/output zonder winner-ID/seed; ontvangst/applied afzonderlijk; gebonden expliciete vrijgave en 2D-fallback |
| Gezinnen, boekjes, bestelling en herdruk | Geslaagd voor software | Eigendom, code-/kaartidentiteit, betaalbevestiging, herstel na uitgiftefout en PDF-regressies. Fulfilled refund is ook zonder eerdere reconciliation bereikbaar; geen echte order of provideractie |
| Restitutie | Geslaagd voor software | Kaarten en refund in één CAS; ook oude refunds worden in deelname, claims, bellen, loting en kijkrechten uitgesloten. Geen heruitgifte of heropende bevestigde refund; echte bankbetaling niet uitgevoerd |
| Kaartcontrole/prijs opnieuw afhalen | Geslaagd voor bestaande delivery | Hoofd- en troostprijs via canoniek resultId/awardId, ook in browser na herladen; uitgereikte prijs is geen tweede uitgifte. Beveiligde afhaalscan volgt afzonderlijk |
| Dossierpanelen en smalle weergave | Geslaagd | Echte App/router/engine/handlers op 1920, 1024 en 390 pixels, geen horizontale overloop; screenshots onder verification/vlampie-v5/browser |
| Afzonderlijke regieschermen | Geslaagd voor browser | Aangemeld bord/autocue/tijdlijn/techniek; dezelfde show, geen extra lease, mutatie of audio |
| Media-upload en afspeelherstel | Geslaagd voor lokale preview | Private opslag, magicbytes/type/grootte, immutable hash, queue/lease/ACK; echte fictieve WAV in Chromium, playing/ended, geen replay na herladen |
| Vlampie ontwerp/revisie/herstel | Geslaagd voor lokale werkversie | Vier serverproeven en echte browserreview/merge via bestaande ontwerpstore/compiler/revisie/herstel. De werkversie is herkenbaar lokaal; betaald modelantwoord niet getest of ingeschakeld |
| Native broncompilatie | Geslaagd | Alle 21 bronbestanden gebouwd en gelinkt met UE5.9 Preview2 CL60738873 op de bestaande RunPod-machine. Zie native-build-receipt.json; geen bewijs van een volledig V22-decor |
| Platform → sidecar → adapter → native | Geslaagd met nagebootste ontvanger | Echte loopbacktransporten, file-IPC-vorm, vier unieke onthullingen, restart en camera-ACK; echte GPU-runtime heeft eigen receipt nodig |
| Preview en TAKE | Geslaagd voor protocol | Voorbereiden verandert programma niet, ontvangst en native toepassing apart; eerste proef weigert 3D als programmabron |
| Vlampie WHIP/tv-adapter | Geslaagd met nagebootste providers | Zelfde programma-API, rooms en WHIP/HLS/cast-contracten; 6 nieuwe tests plus bestaande regressies. Alleen exact toegelaten fictief gezin met geldig boekje. Echte distributie en provider-POST blijven voor de eerste proef gesloten |
| Fysiek OBS / WHIP en 2D–V22–2D | Open | Werkelijke uitzendcomputer en volledige native studio nodig; één hoorbare mix en werkelijke OBS-bron controleren |
| Prepared Vlampie-gesprek | Geslaagd met nagebootste providers | Zes nieuwe serverproeven, bestaande callregressies en echte gezinsbrowser met fictieve profielen: expliciet live-akkoord, private/live-tokens, magiekeuze, direct stoppen en strenge YouTube-retourcontrole. Echte LiveKit-tracks/uitzendmix nog open; geen echt gezin gebeld |
| Chromecast / AirPlay | Open | Geen fysieke tv-ontvangers beschikbaar voor deze V5-repetitie |
| HLS-regressie | Open | Herhaal oude 720p-condities inclusief V22-bronwissel; historische 842 ms-hapering is geen nieuw meetresultaat |
| Volledige besloten repetities | Open | Twee volledige shows met echte apparatuur, één door operator zonder ontwikkelaar; geen technische fixturetest als menselijke repetitie tellen |
| Productie | Niet geactiveerd | Afzonderlijk besluit vereist; de V5-runtimegate weigert productie |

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
