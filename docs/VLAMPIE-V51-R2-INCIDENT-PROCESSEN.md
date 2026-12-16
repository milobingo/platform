# R2: eigen native- en adapterprocessen onderbreken

Status: bron en9gerichte tests gereed; geen incident uitgevoerd en geen proces gesignaleerd. Het script staat afzonderlijk op de Pod in `/tmp/vlampie-v51-r2-incident-tools-20261216/video-r2-process-control.py`, SHA `92a9a254287a3d2fd17d61cf3feca5bf82e8b489a6b9c211e710abccc5cccfe9`, UID1000/0600. Alleen read-only AST-validatie en de `--help`-ingang zijn daadwerkelijk gecontroleerd; er is geen inspectie of signaal op een runtime gedaan. De definitieve38-bestandenbundel is daardoor niet gewijzigd. Dit hulpmiddel is uitsluitend voor de besloten R2-show `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6` na de eerste zeven bevestigde beslisspellen. Het start/herstart niets en vervangt geen platformautorisatie of showbediening.

`scripts/vlampie-v51/video-r2-process-control.py` accepteert alleen de nieuwe R2-runtime en de expliciet geverifieerde bundel uit `VLAMPIE-V51-NATIVE-R2-RUNTIME.md`. De bestaande volledige show en zijn nativePID218852 worden door de runtime-/argv-guard geweigerd. Node, B5-module, nieuwe adapter, bundelmanifest, UID1000, executable, volledige argv, PID en `/proc`-startticks worden gecontroleerd. De native-ingang moet geïntegreerd, stil en met de bestaande queue32/premiumA-route draaien.

De standaardactie leest alleen. Voor een SIGTERM zijn een direct vooraf verkregen inspectiehash, een tweede identieke proces-/metadata-/checkpointcontrole en Linux `pidfd_open` vereist. Er is geen PID-only fallback, forcekill, procesgroepactie, audio-/bronwissel, API-aanroep of automatisch herstarten. De wachttijd eindigt na maximaal15seconden; een proces dat nog leeft vereist inspectie, geen escalatie.

## Canoniek checkpoint

De vertrouwde repetitiepoort maakt het checkpoint uit **werkelijke** gewone ownerGET-antwoorden én onafhankelijke ontvangervideotelemetrie. Het hulpmiddel benadert de server niet zelf; het kan een lokale bewering dus niet in een geslaagde server- of ontvangstproef veranderen. De poort moet juist vóór de proceshandeling opnieuw controleren dat nog dezelfde bevoegde producer actief is en geen andere operator handelt. Er worden geen cookies, grants, streamkeys of providergegevens overgedragen.

Het checkpointbestand moet canoniek, UID1000,0600, enkel gelinkt en maximaal5seconden oud zijn. De externe2D-videoframe moet daadwerkelijk gedecodeerd zijn en hoogstens1,5seconde oud. Alle placeholders hieronder moeten uit actuele waarnemingen komen; dit voorbeeld is bewust ongeldig:

```json
{
  "version": 1,
  "profile": "vlampie-v51-r2-native-incident-checkpoint",
  "gameId": "ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6",
  "marker": "b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0",
  "origin": "https://milo-staging.dgwebservices.nl",
  "engineId": null,
  "generation": null,
  "expiresAt": null,
  "at": null,
  "simulated": false,
  "paused": true,
  "programmeSource": "2d",
  "programmeOutputStatus": "verified",
  "pending": false,
  "windowOpen": false,
  "resultOpen": false,
  "callActive": false,
  "drawHold": null,
  "officialResultsAcknowledged": 7,
  "roundIndex": 2,
  "goalIndex": 0,
  "epoch": null,
  "drawnSha256": null,
  "resultsSha256": null,
  "producer": {"id": null, "instanceId": null, "generation": null, "until": null},
  "externalFrame": {"gameId": "ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6", "source": "2d", "decoded": true, "simulated": false, "capturedAt": null, "sequence": null}
}
```

`drawnSha256` is de SHA-256 van dezelfde compacte `JSON.stringify(game.state.drawn)`-array die de bestaande repetitie gebruikt. `resultsSha256` beschermt de officiële uitslagen in het poortjournal. Het hulpmiddel controleert daarnaast een werkelijk actuele nativepacket/ACK-combinatie: juiste show/engine/generatie, dezelfde sessie/sequence, nativeACK hoogstens1,5seconde oud, dezelfde epoch/ronde/prijsstap/ballen, `hold='pause'`,2D-bron, B5-hash en `audioOwner='existing-output'/localAudio=false`. Een nativeACK blijft apart van onafhankelijk ontvangen uitzendbeeld.

## Bewuste incidenthandeling

Onderstaande metavariabelen zijn de echte, pas bij het starten geregistreerde procesgegevens. Voer geen voorbeeld-PID of oude startticks in.

```text
python3 video-r2-process-control.py --role adapter --pid ACTUAL_PID --start-ticks ACTUAL_TICKS --checkpoint /tmp/vlampie-v51-staging-full-show-r2-20261216/private/native-incident-checkpoint.json
python3 video-r2-process-control.py --role adapter --pid ACTUAL_PID --start-ticks ACTUAL_TICKS --checkpoint /tmp/vlampie-v51-staging-full-show-r2-20261216/private/native-incident-checkpoint.json --sigterm-own EXACT_INSPECT_IDENTITY_SHA256
```

Voor native geldt dezelfde flow met `--role native`. De R2-bundel en het hulpmiddel moeten vooraf afzonderlijk met hun exacte bron-/transferhash worden gecontroleerd. Als het checkpoint tussen inspectie en SIGTERM te oud is geworden, maak een nieuw daadwerkelijk checkpoint en inspecteer opnieuw. Wijzig geen tijden om een oude controle te laten slagen.

Na echte adapteruitval: behoud token, sidecarsequence, adapterjournal, metadata en serverholds; wacht de bestaande10seconden nativeInstancelease af, start bewust één adapter via dezelfde normale ingang en controleer nieuwe verse snapshot/nativeACK/ontvangervideo. Een andere generation of verlopen/ingetrokken grant vereist normale expliciete nieuwe koppeling. Oude onthullingen, audio, effecten en mondanimaties mogen niet opnieuw starten.

Na echte Unrealuitval: houd bewezen2D, pauze, actuele ronde/ballen/resultaten en audiobron in stand. Start pas na bevestigd einde van alleen de eigen nativePID dezelfde gepinde launcher. Verifieer nieuwe capture-ID en volledig herstelde stand; toon een oude resultaatgeometrie niet opnieuw als nieuwe presentatie. Controleer het herstel eerst als preview en neem pas daarna bewust3D op programma. Bevestig de bronwissel met echt ontvangen beeld; een studioshot-ACK is onvoldoende.

De bestaande showrunnerpoort vergelijkt na ieder incident epoch, ronde, prijsstap, getrokken nummers, officiële uitslagen en boekjes en vereist blijvende pauze. Een mislukte cleanup of een verlopen grant mag die blokkades niet wissen. De hervatting is een aparte gewone regieactie; de nieuwe15secondenklok begint pas daar.

Programma-uitval, netwerkverlies en producer-overname hebben eigen bestaande/pas geteste poorten nodig en vallen buiten dit proceshulpmiddel. De tool kan uitsluitend de twee exact geregistreerde R2-native-/adapterrollen onderbreken. De technische runtimeproeven moeten later met werkelijk waargenomen uitval en herstel worden gerapporteerd; de9puretests zijn daarvoor geen vervanging.
