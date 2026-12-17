# V5.1 — acceptatie en hervatten van de besloten proef

Tussenstand op 17 december 2026; dit document verleent geen spel- of
productievrijgave. `approvedGames=[]` blijft behouden. Werkelijke opnames,
private runtimebestanden en toegangsmiddelen staan buiten Git.

De **actuele proef is R4** op app `0753e2e`, generatie 15. Lees voor handelingen
uitsluitend [het actuele R4-uitvoeringslog](VLAMPIE-V51-R4-UITVOERING.md), de
werkelijke procesreceipts en de oorspronkelijke eindtijd. De opname loopt sinds
17 december 00:01 UTC; de eerste officiële Plingo-film, volledige show en het
7200-secondenvenster zijn op dit checkpoint nog open. De onderstaande R2/R3-
historie blijft bewaard en mag niet als actuele opdracht worden uitgevoerd.
De resterende afzonderlijke schaduwdiagnose staat in
[de VSM-bewijsmatrix](VLAMPIE-V51-VSM-BEWIJSMATRIX.md).

## Bronnen en grenzen

- App: `milobingo/platform`, oorspronkelijke stagingreferentie `8f0d8a3`,
  PR #20 uitsluitend als bewaarde referentie.
- Eigen werk: concept-PR #23, branch `codex/vlampie-v51-runtime-evidence`.
  Werkmap `/home/codex/.codex/worktrees/vlampie-v51/milobingo`.
- Historische R2-herstelcommit op main: `ce8b67ee8f83bce3733f8701f228e4128423d308`,
  samengevoegde PR #29. Beschermde staginguitrol `49852309481-1` is geslaagd;
  daadwerkelijke health gecontroleerd om 17:00:36 UTC, dezelfde R2-configuratie.
  Controleer vóór een volgende handeling opnieuw de werkelijke staginghealth.
- RunPod `4gfnut4nr5l0xr`, Unreal 5.9 Preview 2 CL60738873,
  eigen B5-module `08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6`.
  Origineel: `/workspace/Vlampie/DuindorpLiveV22/project`, 490 bestanden.
- Historische R2-show `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6`, producer-generatie 9.
  Deze proef is normaal afgesloten; de tijdelijke scope is op
  **16 december 2026, 19:11:50.363 UTC** vervallen. Heropen of verleng deze
  scope niet. Gebruik geen lopende echte show als vervanging.
- Afgesloten afzonderlijke R3-show `fe57ac30-6154-4f65-8c5a-59709715438b`, generatie 12.
  De oorspronkelijke scope is zonder verlenging vervallen op
  **16 december 2026, 23:06:36.789 UTC**.
- [PR #31](https://github.com/milobingo/platform/pull/31) is samengevoegd naar
  `43db3e3672c5523e85276dbb513b5b017b30b23a`; de
  [exacte main-CI 49901814096](https://github.com/milobingo/platform/actions/runs/49901814096)
  is geslaagd. De
  [volledige PR23-CI 49905134931](https://github.com/milobingo/platform/actions/runs/49905134931)
  is geslaagd op `033d5802c8c02f4b2a7ff1d3fdada054742533f1`.
- [PR #32](https://github.com/milobingo/platform/pull/32) heeft de
  [volledige CI 49917753439](https://github.com/milobingo/platform/actions/runs/49917753439)
  doorlopen en is samengevoegd naar
  `35fb808bc8a2024b95fe5a007adfd0de20ca1ac8`. Exacte main-CI
  `49921379938` en de daaropvolgende R3-uitrol `49924526991` zijn geslaagd;
  de correctie is alleen voor de gewone afsluiting gebruikt.
- Productie blijft op de afzonderlijke release `d7d1495`; geen productie-uitrol.

## Afgesloten R3-proef, stand 23:37 UTC

De bewaarde stand heeft 66 bevestigde en werkelijk uitgesproken ballen,
nul uitslagen en nog geen volledige ontvangen Plingo-film. FULL4 en FULL5
stopten vóór hun balactie op respectievelijk lokale dependencyresolutie en
de oude alleen-lezen `SERIALIZABLE`-observatie. FULL6 gebruikte de afzonderlijk
getoetste `READ ONLY DEFERRABLE`-snapshot, vervolgde dezelfde bal eenmalig en
stopte daarna op `409/conflict` bij de gewone claim. Geen bal is herhaald.

De tweede ontvanger verloor opnieuw zijn programmamediatracks rond 22:02:33 UTC;
zijn oorspronkelijke strenge uurmeting blijft mislukt. Het oude opnamehoofdstuk
is afgesloten en met hash behouden. Na een afzonderlijk toegestane herstart van
uitsluitend programme/telemetry schreef dezelfde ontvanger echte nieuwe tracks
naar een nieuw hoofdstuk. De actuele controle om 22:14:48.039 UTC bevestigde
138 verse 720p-2D-frames en zes positieve PCM-monsters na gewoon testgeluid.
De werkelijk nieuwe acht procesidentiteiten en hashes zijn gecontroleerd.
Dit herstelt alleen de gemeten transportvoorbereiding: geen uur- of filmcredit.

FULL7-v2 hervatte daarna één keer bewust de door mediaverlies gepauzeerde
stand, zonder trekking of spraak, met een werkelijke lokale observatiewacht
van 15.373 ms. Het eerste nieuwe gewone meldverzoek eindigde opnieuw op
`409/conflict`, vóór een nieuwe claim of uitslag. Alle oude en nieuwe intenties,
vensters, counters en fouten blijven behouden. Er volgt geen automatische
legacyretry terwijl de afzonderlijke familieclaim-broncorrectie nog niet is
uitgerold. De elf echte lokale PostgreSQL-broncases omvatten zeven
familieclaim- en vier broadcastcases; zij bewijzen geen staging-uitkomst.

Om **22:21:59.552 UTC** trok de bestaande captureguard opnieuw de
programmabron in wegens `publication-stale` na 8.126 ms. De latere gewone
kernelobservatie om **22:36:06.029 UTC** bevestigde dat exact deze publisher
niet meer bestond; de zeven andere bekende kernprocessen leefden nog. Dit
is geen nauwkeurig gemeten proces-exittijd en geen uitgevoerde stopactie.
Het nieuwe opnamehoofdstuk eindigde daadwerkelijk met inactieve, niet meer
bij de actuele tracks passende ontvangst; de positieve controle van 22:14
blijft uitsluitend historisch transportbewijs.

De eerste volledige Plingo-film, alle zeven ontvangen spellen, de volledige
show en een werkelijk ononderbroken uur blijven open. Het beperkte
`goal(3,0)`-vervolg is alleen bronmatig voorbereid en **niet uitgevoerd**;
er is geen nieuwe app-/claimadmissie aangemaakt. R3 krijgt geen derde
publisher of nieuwe claimpoging. Het eerste Plingo-doel verhuist naar een
nieuwe zelfstandige R4-proef, pas na gecontroleerde afsluiting van R3.

Een afzonderlijke afsluitbron voor deze bewezen bronuitval bewaart beide
RAW-hoofdstukken en alle mislukte uurreports. Vijftien lokale controles
slagen, inclusief de echte gewone `StudioEngine.pause`-methode. Alleen na
review kan een zo nodig gewone pauze, werkelijke ontvangerflush en vier
gewone intrekkingen volgen. Deze variant rapporteert expliciet geen
actuele geverifieerde 2D, mediaherstel of geslaagde uurmeting. De bestaande
normale afsluitroute met werkelijk verse 2D blijft ongewijzigd. De bronvoorbereiding zelf voerde geen actie uit. Na volledige uitrol en
exacte healthbevestiging van `35fb808` is om **22:51:38.165 UTC** de gewone
afsluiting werkelijk bevestigd: vier HTTP200-intrekkingen, eigen views
gesloten en natuurlijk verlopen regie-/producerleases. De stand bleef
gepauzeerd op 66 ballen, nul uitslagen en geen open werk. Beide RAWs zijn
volledig geflusht en gehasht: 376.016.222 en 140.945.998 bytes. Het eindrapport
blijft mislukt. De nativeprocesafsluiting is daarna bevestigd voor zes
normaal gestopte eigen rollen en twee al afwezige rollen. De eigen DEV-helpers
en NTP-pulsloop zijn eveneens normaal beëindigd; metadata en 62 klokparen
blijven bewaard. De normale stagingrestore is vervolgens afzonderlijk
geslaagd; de oorspronkelijke scope is onverlengd op **23:06:36.789 UTC**
vervallen.
De familie-/broadcastcorrectie is via PR32 naar `35fb808` samengevoegd;
[exacte main-CI 49921379938](https://github.com/milobingo/platform/actions/runs/49921379938)
is volledig geslaagd bevestigd om 22:46 UTC. De daaropvolgende
[beschermde uitrol 49924526991](https://github.com/milobingo/platform/actions/runs/49924526991)
is eveneens volledig geslaagd, met health exact `35fb808` / release
`49924526991-1` en dezelfde R3-configuratie. De uitrol is gebruikt voor de
gewone afsluiting; geen nieuwe claim of mediaherstart.
De eerste normale stagingrestore `49925374832` mislukte om 22:55:20 UTC
na succesvolle bouw en vóór activatie. Health bleef op de R3-configuratie;
de exacte oorzaak is nog niet bewezen. Capaciteitsreview blijft nodig vóór
grote RAW-archivering naar de VPS, ook na een geslaagde normale uitrol.
Twee oude eigen CODE-kopieën zijn daarna volledig reconstrueerbaar
gearchiveerd en door root verwijderd; actuele release, normale baseline,
configuratie en alle media/data bleven behouden. Het nieuwe archief bevat
26.365.790 bytes en alle 6.611 leden/metadata zijn gecontroleerd.
[Normale hersteluitrol 49927192004](https://github.com/milobingo/platform/actions/runs/49927192004)
is volledig geslaagd; health om 23:06:37.768 UTC bevestigt `35fb808`, release
`49927192004-1` en `staging-vlampie-v5-2026-12-15`. Het afzonderlijke passieve
venster eindigde zelfstandig na 153,644 seconden: minimaal 4.633.399.296 vrije
bytes en na verdwenen eigen buildwerk 7.338.160.128 bytes. De asynchrone
metingen bewijzen geen exact guardmoment of oorzaak van de eerdere fout.
Beide RAWs zijn nu tevens duurzaam privé in Drive opgeslagen: 516.962.220
bytes in zes delen met reconstructiemanifesten, echte Google-SHA-256/grootte-
en eigenaarstoegangscontrole en mee opgeslagen geflushte finalisatie. Het
samengevoegde bewijs `74249678…` noemt beide hoofdstukken mislukt; geen film-
of uuracceptatie. De oorspronkelijke SHM-opnames zijn behouden en er is geen
hostkopie gemaakt. Daarna is uitsluitend de eigen verlopen R3-CODE-release
`49924526991-1` volledig reconstrueerbaar gearchiveerd en door root verwijderd:
3.306 leden/301.480.660 logische bytes, 13.272.962 bytes incrementeel archief.
Actuele normale release, oudere baseline en alle data blijven behouden.
Twee eerdere eigen CODE-archieven zijn met exacte delen en reconstructiemanifest
privé in Drive opgeslagen; Google-SHA-256, grootte en eigenaarstoegang zijn
voor ieder deel gecontroleerd. Alleen het door root opnieuw gecontroleerde
lokale duplicaat van het 1 GB-archief is verwijderd. Na herhash/remotecontrole
heeft root ook uitsluitend de dertien tijdelijke CODE-SHM-deelduplicaten
verwijderd (1.255.829.549 bytes); de deduplicatiereferentie en oorspronkelijke
opnames blijven behouden. Na bevestigde R4-health `0753e2e` / `49930657531-1`
is bovendien alleen de inmiddels inactieve normale codekopie `49927192004-1`
volledig gereconstrueerd/gearchiveerd en door root verwijderd: 3.306 leden,
301.480.623 logische bytes en een archief van 13.270.486 bytes (`5da44132…`).
Actuele R4-code, oude baseline, oorspronkelijke release, env en alle andere
data bleven behouden.
De HLS-retentie is 48 uur. De R4-helper vraagt slechts twee eerste vensters van
90 seconden en geen 7.200 seconden HLS-feed. Na daadwerkelijke 2D–3D–2D-proef
kan de gewone encoderstop de groei begrenzen terwijl WebRTC blijft opnemen.
De eigen afgesloten R3-HLS-namespace is alleen-lezen geïnventariseerd; er zijn
geen HLS-bestanden gearchiveerd, verwijderd of instellingen gewijzigd.

De eerste twee pogingen van
[beschermde uitrol 49904956465](https://github.com/milobingo/platform/actions/runs/49904956465)
zijn na de volledige bouw en vóór activatie mislukt. Vijf eigen verlopen
codekopieën zijn volledig gehasht/gearchiveerd/gecontroleerd en daarna
expliciet verwijderd; de actuele en vorige release, alle andere releases,
shows en opnames zijn behouden. De derde poging is volledig geslaagd;
de onafhankelijke healthcheck bevestigt app `43db3e3`, release
`49904956465-3` en de oorspronkelijke R3-configuratie. Een nieuw passief
venster bewaart de werkelijke bouwmetingen. De oorspronkelijke 4 GiB-vloer,
autorisatie- en looptijdcontroles blijven gelijk. Een geslaagde uitrol
bewijst nog geen herstel van native, programmabeeld, ontvangen audio of
uurmeting.

Zie [het actuele R3-uitvoeringsverslag](VLAMPIE-V51-R3-UITVOERING.md) voor de
volledige scheiding tussen bronbewijs, CI, uitrol en echte ontvangst.

## Wat de eerdere R2-bewijzen wel dekken

| Controle | Status | Bewijs en beperking |
| --- | --- | --- |
| Publicatie bij gelijktijdige spel-/uitvoerupdates | geslaagd | 58 gerichte tests met echte geïsoleerde PostgreSQL 17; runtimeherstel daarna afzonderlijk verifiëren. |
| Volledige app-CI op V5.1-revisie `a001d91` | geslaagd | [CI 49843105018](https://github.com/milobingo/platform/actions/runs/49843105018); geldt voor die exacte revisie. |
| Volledige app-CI op herstelrevisie `4c3cbb0` | geslaagd | [CI 49844209304](https://github.com/milobingo/platform/actions/runs/49844209304); main en staging hebben een eigen exacte gate. |
| Volledige app-CI op V5.1-revisie `bd1297d` | geslaagd | [CI 49853882410](https://github.com/milobingo/platform/actions/runs/49853882410), inclusief browser-, herstel-, type- en buildcontroles. |
| Volledige app-CI op V5.1-revisie `f39da41` | geslaagd | [CI 49861156335](https://github.com/milobingo/platform/actions/runs/49861156335), afgerond om 17:51:46 UTC. Latere helperwijzigingen hebben hun eigen checks nodig. |
| Herstel van een onuitgesproken bevestigde bal | geslaagd | Werkelijke staginguitspraak van dezelfde bal 38 afgerond om 17:37:25 UTC: verse private controle op ontbrekende audio-start, één gewone hervatting, 311 ontvangen frames en 20 positieve PCM-monsters. Volgende bal na 16,528 s vanaf hervatten; geen inhaaltrekking. [Bewijs](../verification/vlampie-v51/rehearsal/r2-official-ball38-recovery-2026-12-16.json). |
| 24 vaste clips, beide stemmen | geslaagd | Werkelijke voorbereiding, volledige private playback, sample-/hashcontrole en technische goedkeuring. Geen menselijke verstaanbaarheidsaftekening. |
| Nieuwe R2-gezinsvoorbereiding | geslaagd | Twee fictieve gezinnen met werkelijke microfoon-/LiveKit-proef en gewone toestemming. Geen echte gezinnen gebeld. |
| Eerste R2-balluitspraak | mislukt | Bevestigde bal 38, publicatieconflict; gewone pauze en dezelfde bal bewaard. |
| Eerste R2-duurproef | mislukt | 1518,409 seconden tot mediatracks wegvielen. De room bleef verbonden; latere containertijd bewijst geen ontvangst. |
| Tweede R2-programmavoorbereiding | mislukt | Testgeluid werkelijk ontvangen, daarna `publication-stale` na 8414 ms. Alle andere capturevoorwaarden bleven geldig. RAW en eerste fout behouden. |
| Tweede R2-duurproef | mislukt | Oorspronkelijke meting 27,511 s met 16 continuïteitsfouten. Containerduur 597,68 s is geen doorlopend videobewijs. |
| Derde R2-ontvangstvoorbereiding | geslaagd | Ontvangst werkelijk gestart om 17:36:22 UTC met actuele tracks, bewegend 720p-beeld en ontvangen testgeluid. Volledige show en een uur ontvangst zijn hiermee nog niet bewezen. |
| Afzonderlijk adapterherstel | geslaagd | Gewone bestaande enginegrant; 120 s na herstart nog gezond, native en stand behouden. Zonder actieve publisher: geen bewijs van de volledige mediaketen. |
| Twee vernieuwingen van bestaande gezins-/regielogins | geslaagd | Dezelfde drie fictieve identiteiten en rollen, geen paginaherlading, showactie of scopeverlenging. |
| Oorspronkelijke gevraagde Plingo-film met volledige programmamix | niet uitgevoerd | Eerdere testchimes en een gedeeltelijke R1-show voldoen hier niet aan. Een nieuwe volledige ontvangen film is vereist. |
| Alle zeven spellen, volledige nieuwe show, GPT-Live en storingen | niet uitgevoerd | Alleen werkelijk uitgevoerde runtimebewijzen mogen deze status veranderen. |
| Echte OBS-computer, Chromecast en AirPlay | geblokkeerd | Geen fysieke apparatuur verbonden met deze ontwikkelomgeving; operatorproeven zijn voorbereid. |
| Twee menselijke generales | geblokkeerd | Operators en fysieke uitzendopstelling nog nodig. Automatische softwareproeven tellen afzonderlijk. |
| Native tweede presentator/gastacteur | geblokkeerd | De gecontroleerde V22-build meldt deze actors niet als aanwezige capability. Stemvoorbereiding is geen bewijs van een tweede native acteur. |

De actuele detailbewijzen staan in
[de repetitie](VLAMPIE-V51-REPETITIE.md),
[de trackdiagnose](VLAMPIE-V51-UITZENDMIX-TRACKDIAGNOSE.md),
[de codecvergelijking](VLAMPIE-V51-DIRECTE-VIDEOROUTE.md) en
[de operatorrepetities](VLAMPIE-V51-OPERATORREPETITIES.md).

## Historisch hervatdocument R3 — niet opnieuw uitvoeren

De actuele private werkomgeving staat onder
`/home/codex/repos/milobingo/.local/v51-broadcast-private-20261216/full-runtime-r3`.
R2 blijft afgesloten en zijn historische bewijs wordt niet herschreven.
Lees de actuele intenties, daadwerkelijke procesreceipts en foutbestanden
vóór iedere vervolgstap. Toon of kopieer geen sessies, cookies of streamkeys.
Een geslaagde appuitrol geeft niet vanzelf toestemming om een onderbroken
uitspraak opnieuw af te spelen; actuele canonieke en audio-startcontroles,
werkelijk nieuw beeld/geluid en de afzonderlijke expliciete herstelactie
blijven nodig.

1. Verifieer main, staginghealth, actieve producer en het werkelijk nog
   draaiende eigen proces. Herstart geen proces op basis van alleen een oud PID.
2. Behoud de huidige regie- en gezinsvensters, show, ronde, bevestigde nummers
   en oorspronkelijke request-ID's. Een pagina herladen is geen neutrale
   herstelactie voor de regiehouder.
3. Gebruik voor programmeherstel de afzonderlijke herstelbundel, de laatste
   bewezen compositorvolgorde en uitsluitend de bestaande begrensde rechten.
   Controleer echte NVIDIA-rendering, verse ontvangst en programmamix.
4. Laat de bestaande ontvanger een echt nieuw trackpaar uitsluitend in een
   nieuw opnamehoofdstuk vastleggen, of gebruik een afzonderlijk geautoriseerde
   nieuwe ontvanger. Bewaar ieder eerder mislukt bestand en rapport. Controleer vóór de eerste
   uitspraak alle voorbereide clips in de daadwerkelijke outputclient.
5. Alle huidige 66 ballen hebben afspeelbewijs. Speel geen van die ballen
   opnieuw af en herhaal de al voltooide FULL7-hervatting niet. R3 is na de
   derde bronuitval voor normale afsluiting bestemd; materialiseer geen
   nieuwe claimadmissie en start geen derde publisher. Een nieuwe R4-show
   krijgt pas na afsluiting eigen boekjes, rechten, journals en meetvensters.
6. Exporteer de eerste volledige Plingo-film zodra echte animatie, audio,
   bronwissels en recorderflush bewezen zijn. Bewaar vóór processtoringen alle
   zeven werkelijke spelopnames én bewijs van de eerste werkelijk ononderbroken
   uurmeting. Geen van de bewaarde mislukte metingen kan die gate openen.
   Zie de [procesprocedure](VLAMPIE-V51-VEILIGE-PROCESSPROEVEN.md).
7. Laat de opname en ontvangstellingen doorlopen tot de echte finale.
   Rapporteer de afzonderlijke uurmeting én de volledige werkelijke showduur,
   inclusief onderbrekingen; één uur dekt niet automatisch een langere show.
8. Sluit vóór de oorspronkelijke R3-deadline tijdig af. De voltooide
   FULL7-hervatting kan de stand ongepauzeerd hebben achtergelaten: controleer
   eerst stilstand en geen open officieel werk, en gebruik zo nodig één gewone
   pauzeactie; al gepauzeerd betekent alleen-lezen bevestigen. Bij bewezen
   bronuitval gebruikt alleen de afzonderlijk gereviewde afsluitvariant het
   echte bronverliesbewijs, zonder actuele 2D te claimen. Daarna de ontvanger
   normaal flushen, nieuwe RAW met SHA in de eigen SHM-map bewaren, gewone
   intrekking van eigen tijdelijke rechten en alleen eigen processen normaal
   stoppen. Herstel daarna eerst normale staging via de beschermde deployroute.
   Kopieer een grote nieuwe RAW pas na geslaagde uitrol/health, verdwenen
   buildwerk én expliciete begroting van komende uitrollen en HLS-opslag naar
   de VPS, met behoud van de 4 GiB-vloer en hash/fsync/readback.
   Houd de bron totdat duurzame opslag bewezen is. Verifieer de oorspronkelijke
   shows, rollen, orders, uitslagen, opnames en alle 490 Unreal-bestanden.

Bij ontbrekend bewijs blijft een controle **niet uitgevoerd**, **mislukt** of
**geblokkeerd**. Vul geen ontvangst-, audio-, herstel- of hardwarebevestiging in
op basis van een klik, een timer, een verbonden room of een geslaagde build.
