# V5: native bediening, draaiboekmedia en repetitie

De V5-werkruimte gebruikt dezelfde StudioEngine, show, producentmachtiging en bestaande mediawachtrij. De besloten proef houdt de 2D-programmabron actief. Een aangeboden native opdracht, een toegepaste native scène en werkelijk ontvangen OBS-beeld blijven afzonderlijke statussen.

## Native bediening en opgeslagen cues

Studio toont blik, expressies, effecten en scènes uitsluitend wanneer de gekoppelde engine deze functies en waarden meldt. Deuracties blijven uitgeschakeld wanneer geen echte deurfunctie beschikbaar is. Er worden bij openen of herladen geen opdrachten verzonden. De gedeelde 3D-cue-editor staat in Draaiboek; de bestaande plan-PUT bewaart camera, licht, actie, expressie, effect en overgang. Een meelezend venster kan opgeslagen details openvouwen, maar geen instellingen wijzigen. Eigen shots gebruiken dezelfde bestaande typed commandroute; voorbereiden verandert het programmabeeld niet.

## Bestand als draaiboekmoment

1. Open Media en importeer een meegeleverd bankbestand of upload een eigen bestand.
2. Kies bij het bestand **Voeg toe aan draaiboek**. Dit kan alleen in een concept. Het moment komt na de gekozen cue, of vóór de finale. De bestaande voorbereiding bewaart de wijziging. Er wordt nog niets klaargezet, ingeladen of afgespeeld.
3. Het stille storyblok bevat uitsluitend `v5Media: {version:1, assetId, target:'program', advance:'manual'}`. De server accepteert dit alleen voor de exact toegestane V5-show, met de eigen onveranderlijke private asset. Er is geen externe media-URL of gesproken vervangtekst.
4. Wanneer de show dit moment werkelijk bereikt, zet de runtime het bestand in de bestaande programmawachtrij klaar. Open Media, kies **Inladen in uitzendvenster**, wacht op de echte gereedmelding en kies bewust **TAKE media**.
5. Het draaiboek wacht op het door de bestaande programma-output bevestigde einde. Voor een afbeelding of bewust vervallen fragment gebruikt de regie **Overslaan** of **Afbreken**. Een decoderfout geeft geen toestemming om verder te gaan: daarvoor is een bewuste stopactie nodig.
6. Kies daarna bewust **Volgende cue**. Voltooiing, refresh en herstel activeren nooit automatisch de volgende cue. Andere spel-, bingo- en belblokkades blijven behouden.

Bij herladen leest de runtime de bestaande wachtrij. Zij zet niets opnieuw klaar en start geen afspelen. Een nog ontbrekende herstelde cue kan uitsluitend via **Mediacue klaarzetten** worden toegevoegd. Verouderde of verloren producentmachtiging blokkeert klaarzetten en voortgang. De runtime heeft geen eigen media-element, AudioContext, spelklok of audiomix.

## Show en repetitie

Show bevat de duurzame repetitiechecklist en het archief. Een mislukte opslag behoudt de notitie; vernieuwen en opnieuw proberen blijven beschikbaar. Beoordelingen horen bij de showopzet en release en vormen geen productie- of uitzendgoedkeuring. Alleen een concept of afgelopen show kan worden gearchiveerd. Expliciete dossierlinks kunnen een archiefshow blijven openen; standaardselectie slaat archiefshows over.

## Uitgevoerde lokale controles

- 6 runtime-/runnerregressies: één bestaande queue, geen autoplay of speech, herstel zonder replay, werkelijk einde/bewuste stop, decoderfout/pauze, verloren of verlopen controle en ongewijzigde gewone Milo/Vlampie.
- 73 bestaande StudioEngine-regressies en 3 bestaande runner/castregressies.
- App-browserproef op 390 px: private bankasset als stil draaiboekmoment via echte plan-PUT, dubbele klik hoogstens één moment, na herladen bewaard, zonder queue of stem.
- App-browserproef op 390 px: mislukte reviewopslag behoudt invoer, herstel/retry, beoordeling na herladen, expliciete producentovername en concept archiveren/herstellen.
- Native UI-browserproef op 390 px: echte bestaande studio-commandroute en plan-PUT; beschikbaarheid komt uit een duidelijk gesimuleerde enginecatalogus. Geen native toepassing of OBS-beeld wordt verzonnen.
- Programma-browserproef: echte WAV-decoder en bestaande programma-output-ACK in één AudioContext, echte ShowRunner en bestaande activate-handler. De fictieve fixture wordt gecontroleerd naar een media-story gezet; afzonderlijke App-proef bewijst de daadwerkelijke planopslag. Het waargenomen einde geeft uitsluitend een bewuste volgende cue vrij. Herladen speelt het fragment niet opnieuw af.

Bewijs staat in `verification/vlampie-v5/browser/`, met programma-ACK's onder `program-media/`. Dit lokale bewijs omvat geen fysieke OBS-, Chromecast-, AirPlay- of GPU-weergave en geen betaalde provideractie.

De UI-regressie omvat 22 unieke browsercases: één volledige ronde van 21, de extra moderatiecase afzonderlijk en daarna de twee gewijzigde media-/Show-cases opnieuw. Zie `UI-NATIVE-RUNDOWN-OPERATIONS.json` voor de precieze opbouw; dit is geen claim van één volledige 22-case-run op één releasebuild.

De aanvullende shotproef is groen op 390 px: 151 cm wordt door de bestaande server geweigerd, een geldige kadrering blijft na herladen bewaard, bewaren maakt geen cameraopdracht en voorbereiden maakt uitsluitend één queued native opdracht. Zonder native ACK volgt geen applied-status; de private gate houdt TAKE naar 3D dicht en het programma op 2D. Daarmee zijn 23 unieke lokale V5/programmacases gecontroleerd, met de aanvullende case afzonderlijk uitgevoerd.
