# Vlampie Studio V5 — besloten platformintegratie

## Bron en afbakening

Gebouwd op `ec67da38b45593809a6a1cf7644a522015c9fbb3`, dezelfde hoofdbranchcommit als de meegeleverde bronmatrix. De 258 pakketchecksums en vier oorspronkelijke prototypeproeven zijn gecontroleerd. De browserdemo is ontwerpbron; lokale loting, voorbeeldbetalingen, sleutelinvoer en browseropslag zijn geen platformautoriteit geworden.

De branch is `codex/vlampie-studio-v5`. De werkkopie staat in `.local/vlampie-v5-platform`: de oorspronkelijke checkout bevatte 3.240 verwijderde tracked bestanden. Deze bestaande verwijderingen zijn niet hersteld of overschreven. Zie het releasebewijs onder `verification/vlampie-v5/2026-12-15` voor de werkelijk uitgerolde commit; een latere documentatiecommit kan daarvan verschillen.

V5 staat standaard uit. De beschermde runtimeconfiguratie laat precies één fictieve Vlampie-show en proefregisseur op de bestaande staginghost toe. Productie kan deze proefconfiguratie niet activeren. Er zijn geen schemawijzigingen, tweede spelserver, tweede trekking, bankopdrachten of echte deelnemersberichten toegevoegd.

## Operatorroute

1. Meld aan als de toegelaten proefregisseur en open `/#/vlampie-v5/<show-ID>`. De normale dossiernavigatie toont V5 alleen als de server het exacte dossier toelaat.
2. Controleer show, ronde, revisie, programmabron en bedienrecht. Openen, verversen en een tweede venster nemen de regie niet over. Gebruik **Regie verbinden**, of de expliciete overnamedialoog als een ander venster de regie heeft.
3. Houd **2D** op programma. **Studio** en **Techniek** tonen alleen werkelijk gemelde capabilities. Een camerareferentie is geen live preview. Ontvangst, native toepassing en werkelijk OBS-beeld zijn afzonderlijke statussen.
4. **Volgende bal** gebruikt de bestaande reserve/commit-route. Tijdens reserveren staat een nummerloze molen. Het bord en de officiële uitspraak volgen pas de bevestigde commit. Bij een onzekere aanvraag blijft dezelfde verzoekidentiteit bewaard.
5. Gebruik **Draaiboek**, **Kaarten**, **Spelers**, **Bestellingen**, **Prijzen**, **Spellen**, **Publiek** en **Show** voor dezelfde bestaande administratie. De bestellijst blijft op het geopende dossier gericht. De besloten proef blokkeert verzendingen en echte betaal-/call-/uitzendacties.
6. Bij een gelijkspel: bereid de officiële uitslag besloten voor. Kies een passend, ondersteund V22-spel of de gewone 2D-bekendmaking. Pas het gebonden onthullingsmoment maakt de uitslag publiek. Een engine-ACK is geen OBS-bewijs.
7. **Media** slaat compatibele bestanden privé op, met een duurzame cuewachtrij. Kies lokale preview of programma. Programma gebruikt eerst de echte decodercontrole van het bestaande uitzendvenster en daarna een bewuste TAKE. Playing/ended volgen echte media-events; een browser-ACK is geen fysieke OBS-controle. Een geïmporteerd bestand kan in een concept ook een eigen handmatig mediamoment in het draaiboek worden. Een afgeronde cue speelt na herladen niet opnieuw.
8. **Schermen** opent aangemelde, uitsluitend meelezende bord-, autocue-, tijdlijn- en techniekvensters. Ze krijgen geen eigen trekking, producent of audio-eigenaarschap.
9. **Noodstop** stopt lokale presentatie en vraagt de bestaande serverpauze. **Herstel stand** synchroniseert en pauzeert; claims, uitslagen en gespreksblokkades blijven staan. **2D-regie** opent het bestaande dossier met dezelfde officiële stand.

## Bestaande contracten en gerichte uitbreidingen

| Onderdeel | Aansluiting |
| --- | --- |
| Aanmelding en rollen | Bestaande Supabase Auth `getUser`, private SQL-rol en eigenaarcontrole; geen rol uit browsermetadata |
| Spel en administratie | Bestaande `BingoStore`, CAS, gezinsprojecties, kaartcodes, bestel- en prijsroutes |
| V5-toegang | [Servercontract](VLAMPIE-V5-SERVER-CONTRACT.md), exact merk/show/owner/origin; verborgen fixture blijft ook bij uitgeschakelde vlag privé |
| Studio | Bestaande studio-3D-grants en producer-generatie; [Duindorp-overlay](../unreal/DuindorpV22/README.md) en `scripts/vlampie-v5/adapter.mjs` |
| Beslisspellen | Zeven expliciete V22-codes met capaciteit; geen finalist weggelaten; geen passend native spel geeft een gewone bekendmaking met dezelfde officiële winnaar |
| Uitslag | Duurzame private voorbereiding in bestaande outputopslag; generieke output en herstel bevatten geen nog verborgen winnaar/seed |
| Restitutie | Bestaande `orders/{id}/reconcile`, met afzonderlijk betaalbewijs. Start trekt uitgegeven kaarten in dezelfde spel-CAS in; een bevestigde restitutie heropent niet. Geen bankactie |
| Media | Private, op hash vastgelegde assets in bestaande objectopslag, beperkte bestandstypen/grootte, leasegebonden cue/ACK; geen externe download-URL |
| Ontwerp | Bestaande review/edit/merge/revisie/herstel; Vlampie-bronregels en rondes beschermd. Een lokale werkversie is herkenbaar lokaal, geen gegenereerd AI-antwoord |
| Audio en gasten | Bestaande eigenaar, nummerbinding en privé/livegrenzen. Deze proef gebruikt lokale spraakstubs en fictieve gesprekken; betaalde sessies en echte oproepen blijven uit |

## Installeren en terugzetten

De bestaande beschermde stagingdeploy blijft leidend: exact groen CI-bewijs, vaste hoofdbranchbron, afzonderlijke buildgebruiker, root-only runtimebundel en verzegelde artifacts. De SHA-gepinde legacyhelper blijft byte-identiek. Alleen de beoordeelde beschermde broker accepteert aanvullend `VLAMPIE_V5_REHEARSAL`; productie-origin, jokertekens, extra velden, dubbele JSON-sleutels en niet-canonieke UUID's worden geweigerd.

De eenmalige, herhaalbaar beschreven hoststappen:

```bash
# Lokaal: render naar een NIEUWE reviewmap, met geverifieerde UID/GID-metadata.
python3 infra/protected/render-deployer.py --output /private/review \
  --config-id staging-2026-11-11-v2 --config-id staging-vlampie-v5-2026-12-15 \
  --accounts-json /private/verified-accounts.json

# Op de bevestigde doelhost: de gebundelde helper gebruikt uitsluitend
# de bestaande private stagingruntime, nooit secrets uit CLI-argumenten.
sudo /opt/node-v24.18.0-linux-x64/bin/node /opt/milobingo-media-tools/vlampie-v5-staging-fixture-20261215.mjs prepare
# Kopieer de beoordeelde bestanden naar de genoemde root-only reviewmap.
# De installer weigert beschrijfbare ouders, symlinks, hardlinks of afwijkende pins.
# Na review van de gegenereerde brokerbestanden:
sudo python3 -I /etc/dg-sites/milobingo-staging/v5-review-20261215/install-config.py /etc/dg-sites/milobingo-staging/v5-review-20261215
# Eerst de nieuwe code uitrollen; daarna pas de verborgen DB-fixture maken.
sudo /opt/node-v24.18.0-linux-x64/bin/node /opt/milobingo-media-tools/vlampie-v5-staging-fixture-20261215.mjs create
```

`prepare` maakt alleen drie bevestigde `.invalid` proefaccounts, zonder e-mail; de show bestaat dan nog niet. Het root-only manifest staat in `/var/lib/milobingo-v5-rehearsal/fixture.json`. Gebruik het nooit als publiek downloadbestand. `create` controleert eerst de exacte fictieve Auth-identiteiten en zet uitsluitend hun rollen via de bestaande serversecret/API; de appdatabase behoudt SELECT-only toegang tot de rollentabel. Daarna maakt één speltransactie vier rondeboekjes voor twee fictieve kindprofielen, zonder bestelling of verkochte kaarten. Identieke herhaling bewaart kaartidentiteiten. `rehearse` accepteert uitsluitend deze lege conceptfixture, bevestigt één willekeurige officiële bal via HTTPS en laat haar gepauzeerd achter. Het kan geen vaste reeks in een echte server invoeren. `session` bereidt alleen de beperkte enginekoppeling en private browserproefsessie voor. Gebruik `session-maintain` voor een aansluitende native proef: dezelfde aanmelding claimt, koppelt en vernieuwt onmiddellijk gedurende maximaal tien minuten. Een losse `maintain` mag alleen een nog geldige sessie vernieuwen; een verlopen recht wordt nooit overgenomen. `close-session` trekt uitsluitend de opgeslagen eigen enginegrant in en verwijdert de private overdracht pas na bevestigde intrekking. De show moet gepauzeerd en 2D blijven.

Rollback: bevestig dat 2D nog de programmabron is, trek de enginegrant in via Techniek, zet V5 uit via een **nieuwe** verzegelde runtimebundel of rol met de bestaande wrapper terug naar de vorige release/configuratie. Hergebruik of wijzig een bestaande config-ID niet. De oorspronkelijke brokerbestanden staan root-only onder `/etc/dg-sites/milobingo-staging/v5-broker-backup-20261215`. De installer herstart geen app en verandert geen productie- of andere projectconfiguratie. Verwijder geen bestaande shows op grond van een titel of algemene testvlag.

## Verificatie en nog vereiste apparatuur

De [acceptatiematrix](VLAMPIE-V5-ACCEPTATIE.md) onderscheidt code-/browserproeven, echte staging-HTTP, native compilatie en fysieke uitvoer. De vaste reeks `1,15,16,31` wordt uitsluitend in geïsoleerde tests gezaaid; N31 is de laatste bal. Spraakstubs en gesimuleerde ontvangers zijn geen hoorbare OBS- of tv-repetitie.

Het volledige Duindorp Live V22-project is op 15 december aangewezen op `/workspace/Vlampie/DuindorpLiveV22/project/DuindorpLive.uproject`. Alle 490 oorspronkelijke projecthashes zijn opnieuw geverifieerd; de oorspronkelijke bron blijft ongemoeid. De V5-overlay wordt in een aparte kopie tegen deze echte Content gebouwd. Op de beschikbare GPU-machine staat Unreal 5.9 Preview 2 (`CL60738873`). De aanvankelijke Vulkan-initialisatiefout bleek een ontbrekende dynamisch geladen `libEGL.so.1`: een geverifieerde private GLVND-prefix herstelde de loader zonder driver- of systeemwijziging en de echte V22-scène kwam online. De reproduceerbare [runtimeherstelstappen](../unreal/DuindorpV22/runtime-deps/README.md) horen bij de overdracht.

De receipts onderscheiden native compilatie, echte game-thread/file-IPC met NullRHI, een geladen Vulkan-scène, vastgelegde GPU-frames en werkelijk OBS-beeld. Elk vereist eigen bewijs. De eindproef met de officiële stagingstand en GPU-frame staat afzonderlijk in [het overdrachtsrapport](VLAMPIE-V5-OVERDRACHT-2026-12-15.md). De bron voor de zeven geometriegeneratoren ontbreekt in het aangewezen V22-project. De native minigamecapaciteit blijft daarom leeg; de bestaande officiële uitslag kan via de 2D-bekendmaking worden getoond. De lokale Grand-camerabewegingen hebben bovendien geen afzonderlijke geïntegreerde functie zonder de standalone showrunner; ook deze worden niet als beschikbare capability gemeld.

De eerdere HLS-hapering staat in [het bestaande meetrapport](LIVEKIT-FIREWALL-HERTEST-2026-11-22.md): één niet-fatale `bufferStalledError`, circa 842 ms extra vertraging. Zonder actieve V22-programmabron en echte uitzendcomputer wordt geen nieuwe 2D–V22–2D HLS-meting geclaimd. Daarvoor moet dezelfde 720p-meetroute opnieuw draaien.

Twee volledige besloten repetities, waarvan één zonder ontwikkelaar, en een afzonderlijk besluit over productie blijven vereiste operationele bewijzen. Dit document verleent geen toestemming voor een echte uitzending, incasso, e-mail, push of betaalde AI-sessie.

Mobiele delegatie, vertrouwelijke schermen, presentatorreview, prijsbewijs/scan, vaste mediabank en autocuegereedschappen staan beschreven in [de aanvullende operatorhandleiding](VLAMPIE-V5-REMOTE-PRESENTER.md).

De eerste besloten stagingstap is uitgevoerd op release `5489c0ec9da77d13d287df4d722fcb35ac711e34`: één officiële bal 29, daarna pauze, 2D blijft programma en de echte native checkpointontvanger herstelt uitsluitend die stand. De exacte receipts staan onder `verification/vlampie-v5/2026-12-15`. Voor proefaccounts van de oudste preparer bestaat uitsluitend root-only `bind-legacy-auth`: alle drie vastgelegde Auth-identiteiten én wachtwoorden worden vóór een metadatawijziging gecontroleerd; rollen en speldata blijven buiten die migratiestap.

De volledige platformrelease staat inmiddels op staging als `2b83ef64efcf3a0747b282c33805982738a27648`, release `49463839577-1`, na geslaagde [einddeploy](https://github.com/milobingo/platform/actions/runs/49463839577). De echte aangemelde Regie/Studio is op desktop en mobiel gecontroleerd, met behoud van bal 29, pauze en 2D. Verse read-only controles bevestigen dat alle oorspronkelijke productie- en stagingspellen gelijk zijn gebleven. Het [overdrachtsrapport](VLAMPIE-V5-OVERDRACHT-2026-12-15.md) onderscheidt deze uitgerolde software van de nog vereiste fysieke repetities.

## Opgeslagen studiobediening en beoordeling

**Studio → Eigen studioshots** bewaart maximaal dertig kadreringen per show. Een verschuiving is beperkt tot 150 cm per as, de beeldhoek tot 15–100 graden. Bewaren verandert geen camera. Voorbereiden vereist de werkelijk gemelde `camera.framing`-functie; preview en programma worden afzonderlijk bevestigd. Ontbrekende gastdeur of spelgeometrie blijft als ontbrekend zichtbaar.

**Show → Repetitie & showarchief** bewaart zestien handmatige beoordelingen, notities en een export. Een gewijzigde showopzet of release maakt oude beoordelingen herkenbaar verouderd. Geslaagd of mislukt is een waarneming van de operator, nooit een automatische productie- of uitzendgoedkeuring. Archiveren en herstellen wijzigen uitsluitend metadata; ze verwijderen geen boekjes, betalingen of uitslagen. Een lopende show kan niet naar het archief, een gearchiveerd concept kan niet worden besteld of gestart.

Een kopie van het besloten V5-dossier neemt de studio-opzet, eigen shots en mediaverwijzingen over als **inactieve blauwdruk**. De kopie krijgt geen fixturemarker, enginegrant, private assettoegang, eerdere beoordelingen of verkochte kaarten. Eigen mediamomenten reserveren een stille, handmatige pauze tot de bestanden bewust opnieuw zijn gekoppeld. De exacte één-show-runtimegate blijft behouden.

**Publiek → Berichten beoordelen & tonen** gebruikt dezelfde ChatStore. Bij de toegelaten V5-show wachten gezinsberichten op goedkeuring. Een intern versie1-berichtdocument in de bestaande bodykolom bewaart uitsluitend tekst en moderatiestatus; alle publieke leesroutes projecteren eerst de gecontroleerde tekst. Gewone Milo- en Vlampie-berichten blijven platte tekst met bestaand gedrag. Er is geen schemamigratie nodig. Een goedgekeurd bericht tonen op programma, spelersschermen of beide vraagt een aparte actie en vervalt na 5–120 seconden. Dit maakt geen spraak, cue of trekking.
