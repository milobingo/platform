# V5.1 — acceptatie en hervatten van de besloten proef

Tussenstand op 16 december 2026; dit document verleent geen spel- of
productievrijgave. `approvedGames=[]` blijft behouden. Werkelijke opnames,
private runtimebestanden en toegangsmiddelen staan buiten Git.

## Bronnen en grenzen

- App: `milobingo/platform`, oorspronkelijke stagingreferentie `8f0d8a3`,
  PR #20 uitsluitend als bewaarde referentie.
- Eigen werk: concept-PR #23, branch `codex/vlampie-v51-runtime-evidence`.
  Werkmap `/home/codex/.codex/worktrees/vlampie-v51/milobingo`.
- Herstelcommit op main: `ce8b67ee8f83bce3733f8701f228e4128423d308`,
  samengevoegde PR #29. Beschermde staginguitrol `49852309481-1` is geslaagd;
  daadwerkelijke health gecontroleerd om 17:00:36 UTC, dezelfde R2-configuratie.
  Controleer vóór een volgende handeling opnieuw de werkelijke staginghealth.
- RunPod `4gfnut4nr5l0xr`, Unreal 5.9 Preview 2 CL60738873,
  eigen B5-module `08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6`.
  Origineel: `/workspace/Vlampie/DuindorpLiveV22/project`, 490 bestanden.
- R2-show `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6`, producer-generatie 9.
  De tijdelijke scope vervalt op **16 december 2026, 19:11:50.363 UTC**.
  Verleng deze scope niet. Gebruik geen lopende echte show als vervanging.
- Productie blijft op de afzonderlijke release `d7d1495`; geen productie-uitrol.

## Wat de huidige bewijzen wel dekken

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

## Veilig hervatten

De private werkomgeving staat onder
`/home/codex/repos/milobingo/.local/v51-broadcast-private-20261216/full-runtime-r2`.
Lees de intenties, daadwerkelijke procesreceipts en eventuele foutbestanden
vóór iedere vervolgstap. Toon of kopieer geen sessies, cookies of streamkeys.

1. Verifieer main, staginghealth, actieve producer en het werkelijk nog
   draaiende eigen proces. Herstart geen proces op basis van alleen een oud PID.
2. Behoud de huidige regie- en gezinsvensters, show, ronde, bevestigde nummers
   en oorspronkelijke request-ID's. Een pagina herladen is geen neutrale
   herstelactie voor de regiehouder.
3. Gebruik voor programmeherstel de afzonderlijke herstelbundel, de laatste
   bewezen compositorvolgorde en uitsluitend de bestaande begrensde rechten.
   Controleer echte NVIDIA-rendering, verse ontvangst en programmamix.
4. Laat de nieuwe ontvanger in zijn eigen directory opnemen. Bewaar het
   oorspronkelijke mislukte bestand en rapport. Controleer vóór de eerste
   uitspraak alle voorbereide clips in de daadwerkelijke outputclient.
5. Gebruik de expliciete hervatpoort voor de nog onuitgesproken officiële bal.
   Die vereist een verse read-only privécontrole dat deze bal nog niet als
   afgespeeld is geregistreerd. Geen nieuwe trekking om een fout te omzeilen.
6. Exporteer de eerste volledige Plingo-film zodra echte animatie, audio,
   bronwissels en recorderflush bewezen zijn. Bewaar vóór processtoringen alle
   zeven werkelijke spelopnames én bewijs van de eerste werkelijk ononderbroken
   uurmeting. De mislukte eerste en tweede meting kunnen die gate niet openen.
   Zie de [procesprocedure](VLAMPIE-V51-VEILIGE-PROCESSPROEVEN.md).
7. Laat de opname en ontvangstellingen doorlopen tot de echte finale.
   Rapporteer de afzonderlijke uurmeting én de volledige werkelijke showduur,
   inclusief onderbrekingen; één uur dekt niet automatisch een langere show.
8. Sluit tijdig af: gewone intrekking van eigen tijdelijke rechten, alleen
   eigen processen normaal stoppen, eigen tv-feed stoppen en normale staging
   via de beschermde deployroute herstellen. Verifieer daarna de oorspronkelijke
   shows, rollen, orders, uitslagen, opnames en alle 490 Unreal-bestanden.

Bij ontbrekend bewijs blijft een controle **niet uitgevoerd**, **mislukt** of
**geblokkeerd**. Vul geen ontvangst-, audio-, herstel- of hardwarebevestiging in
op basis van een klik, een timer, een verbonden room of een geslaagde build.
