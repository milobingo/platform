# V5.1 — twee besloten operatorrepetities en fysieke acceptatie

Status: voorbereid, **niet uitgevoerd door menselijke operators**. De automatische
proeven en hun exacte opnames staan afzonderlijk in [het repetitieverslag](VLAMPIE-V51-REPETITIE.md).
Er is in deze Codex-omgeving geen fysieke uitzendcomputer, Chromecast/Google TV
of AirPlay-ontvanger aangesloten. Vink onderstaande controles uitsluitend af
na werkelijke bediening en terugkijken van de betreffende opname.

## Voor beide repetities

Laat de stagingbeheerder een **nieuw, besloten** fictief showdossier met verse,
begrensde rechten voorbereiden. Hergebruik geen verlopen technische machtiging
of bestaande officiële uitslag. Gebruik twee volwassen testers met de bestaande
fictieve kindprofielen, hoofdtelefoons en aparte apparaten. Deel geen streamkeys,
OBS-links, cookies of privé-opnames in een publiek document. Geen echte gezinnen,
bestellingen, betalingen of externe uitnodigingen.

Noteer vóór de start appcommit/release/configuratie, Unreal-build, show-ID,
begin- en eindtijd van de machtiging en de gebruikte apparaten/versies.
Controleer de tien belteksten en twee reacties per spreker door te luisteren;
een technische fingerprintgoedkeuring is geen menselijke verstaanbaarheidscontrole.
Bereid audio bewust voor, controleer beide fictieve namen en alle clipstatussen.
Controleer dat geen eerdere gastcontext actief is en dat `approvedGames=[]` blijft.
Start Unreal ruim vooraf. Wacht tot shader-/PSO-opbouw werkelijk gereed is en
controleer minstens 30 seconden bewegend studiobeeld, materialen en schaduwen.
Een verbonden engine of een eerste capture is geen bewijs dat de studio warm
en geschikt voor programma is. Neem compilatiebeelden niet met TAKE op programma.

De operator opent hetzelfde dossier in **2D-regie** of **Vlampie Studio**.
`Regie verbinden` verkrijgt bediening; een tweede venster kijkt eerst mee.
`Bewust overnemen` vraagt een afzonderlijke bevestiging en pauzeert de show.
Alleen kijken, navigeren en herladen mogen de programmabron niet veranderen.

## Repetitie 1 — begeleide volledige show

| Stap | Bediening en werkelijk te controleren resultaat |
| --- | --- |
| Voorbereiden | Vier fictieve boekjes, vier rondekaarten per boekje, correcte patronen en prijzen. Download/open de echte PDFs. Geen echte order aanmaken. |
| Uitzending testen | Open één uitzendvenster, activeer beeld/geluid en speel testgeluid. Controleer Programma, Preview en de onafhankelijke ontvanger afzonderlijk. Een testtoon bewijst geen presentatorstem. |
| Start | Start via de gewone showroute. Controleer opening/uitleg en dat de eerste officiële bal gelijk is in regie, spelersapp, desk, rond scherm en gesproken audio. |
| Trekken | Meet minstens vijf intervallen vanaf officieel getoonde ballen. Pauzeer en hervat; er mag geen inhaalbal volgen. Test een ongeldige claim en daarna een geldige claim binnen het gewone meldvenster. |
| Uitslagen | Doorloop alle vier rondes en tien prijsstappen. Bewaar alle zeven volledige beslisspellen met officiële winnaar, eindbeeld, één bekendmaking en terugkeer naar 2D. Geen herhaling van een officiële onthulling voor de opname. |
| Beeldregie | Bereid een andere camera voor terwijl Programma gelijk blijft. TAKE bewust, controleer native toepassing én werkelijk ontvangen programmabeeld. Test 2D→3D→2D in dezelfde ronde met dezelfde ballen en één audiomix. |
| Gesprekken | Toestemming, privé met regie, geluidscheck, familie-liveakkoord en bewuste liveknop. Test tik- én gesproken keuze, aftellen, exact één effect, reactie van de tweede stem en bedanken. Controleer echte gezinsretour vóór hervatten. |
| Herstel | Na zeven veilig bewaarde spelopnames: een afzonderlijke gecontroleerde eigen proces-/netwerkuitval. Leg vóór/na ronde, ballen, holds, uitslagen en bron vast. Eerst pauze/2D, herstel, verse ontvangstcontrole en pas daarna bewust hervatten. |
| Finale | Vierde ronde sluit af; geen vijfde ronde of extra trekking. Bekijk de opname inclusief slot en noteer ontbrekende/haperende beeld- of geluidsmomenten. |

Bij twijfel: **Pauze**. Bij direct gevaar voor beeld/geluid: **Noodstop**.
Kies bewust **Naar 2D-uitzending**, controleer ontvangst en behoud alle bestaande
meldvenster-, uitslag- en belblokkades. Een stilstaand referentiebeeld is geen
herstelde videofeed. Een netwerkfout of timer is geen gezinsretourbevestiging.

## Repetitie 2 — operator zonder ontwikkelaar

Een andere operator voert dezelfde volledige show uit aan de hand van dit blad,
zonder ontwikkelaarbediening. De begeleider registreert uitsluitend observaties.
Plan een tweede meekijktab, bewuste overname, één onderbreking tijdens een
afzonderlijk beslisspel, een stem-/AI-fallback en een gezinsverbindingsverlies.
Gebruik geen lopende echte uitzending. Bewaar ook mislukte stappen en de reden;
een onvoltooide repetitie telt niet als volledige generale.

## Fysieke OBS-, tv- en HLS-controle

Volg de [bestaande OBS-route](OBS-UITZENDING.md): Uitzending testen →
Rechtstreeks uitzenden & tv → Eigen uitzending voorbereiden → gegevens overnemen
in OBS → Start tv-feed. Gebruik de bestaande beperkte showtoegang.

| Ontvanger | Vast te leggen controle |
| --- | --- |
| Echte OBS-computer | Model/OS/OBS-versie; 720p30-instelling; werkelijk bewegend 2D/Unreal/2D; één hoorbare mix; mixer én korte proefopname beluisteren. Programme- en privégesprekstracks afzonderlijk controleren. |
| Chromecast/Google TV | Model/firmware, telefoon/browser, beveiligde feed, geluid, livepunt, tijdcodevertraging, bronwissel, netwerkonderbreking en herstel. Geen uitslag op telefoon laten verklappen vóór het tv-beeld. |
| AirPlay | Model/OS van zender en ontvanger; dezelfde beeld-, geluids-, vertragings- en herstelcontroles. AirPlay apart beoordelen; Cast-succes telt hier niet voor. |
| HLS-decoder | Bewaar oorspronkelijke playlist-/segment-/framegegevens en echte PCM. Noteer aantal, tijdstip en duur van haperingen en het herstel. Vergelijk met de vindbare historische meting; maak van een ontbrekende 533ms-bron geen bewezen nulmeting. |

## Aftekening per repetitie

Noteer operator, begeleider, datum, show/build, werkelijke speelduur,
privé-opnamepad plus SHA-256 en de status **geslaagd / mislukt / geblokkeerd /
niet uitgevoerd** voor: alle tien prijzen; zeven spellen; beide gesprekken;
onafhankelijke Preview; bronwissel; regieovername; storingen; beeld/geluid;
gezinsretour; finale; OBS; Cast; AirPlay. Vermeld iedere open actie concreet.

Stop na afloop alleen eigen processen, trek uitsluitend de eigen tijdelijke
rechten in en herstel normale staging. Laat bestaande shows, uitslagen,
productie, originele Unreal-bron en eerdere opnames intact. Een aftekening
verleent geen productie- of spelvrijgave.
