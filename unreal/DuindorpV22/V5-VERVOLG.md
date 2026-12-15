# V22 V5 vervolg: native kwalificatie en besloten bewegend beeld

Deze overlay is een voortzetting naast de behouden module `773d0d76`. Het
originele project en de oorspronkelijke geometriegeneratoren blijven intact.
De bestaande engine is Unreal 5.9 Preview 2 CL60738873. Een module-ACK zegt
uitsluitend dat echte actors de opdracht hebben toegepast. OBS, WHIP, HLS en
televisies hebben afzonderlijke bewijzen nodig.

## Grand-camera's

De drie aanwezige V22-partituren zijn `grand-opening` (30 s), `grand-intro`
(45 s) en `grand-finale` (20 s). De posecurves komen uit `V22Camera.inl`, maar de
geïntegreerde bediening gebruikt geen `bPlaying`, standalone cuebestand, lokale
showklok of spelautoriteit. De server levert de duurzame move-ID en positie.

| Opdracht | Canonieke native payload | Gevolg |
| --- | --- | --- |
| `camera.move.prepare` | `move`, `moveId` | Alleen voorbereidingsmetadata; programma blijft staan |
| `camera.move.take` | `moveId`, `move`, `durationMs` | Exact de voorbereide move bewust op programma nemen |
| `camera.move.pause` | `moveId` | Huidige positie bevriezen |
| `camera.move.resume` | `moveId` | Dezelfde move bewust hervatten |
| `camera.move.cancel` | `moveId` | Stoppen en terugvallen op de bevestigde vaste camera |

`previewMove` en `cameraMove` in het snapshot herstellen metadata en positie.
Een verkeerde move-ID wordt afgewezen. Bij verlies, spelhold of herstel beweegt
het shot niet vanzelf verder. Herstellen start geen oude move opnieuw.
Voorbereiding heeft geen eigen bewegende previewfeed: het programma wordt wel
werkelijk gerenderd, de voorbereide move blijft herkenbare metadata.

## Resultaatbestanden

De native afspeler controleert formaat 13009, exact 30 fps en een exclusief einde:
`frameCount == (durationSeconds + 22) * 30`. Hij controleert ieder object en ieder
frame vóór actorallocatie, plus bestandsgrootte, CRC32 en SHA-256. Winnaar-ID,
unieke winnaarindex, deelnemersvolgorde, seed en speelduur zijn gebonden aan de
canonieke private opdracht. De fingerprint wordt opnieuw berekend met compacte
UTF-8-JSON in dezelfde expliciete veldvolgorde als Node.

Tijdens voorbereiding staan alle meshes al vóór registratie verborgen. Ook
`Advance(0)` mag ze niet zichtbaar maken. Alleen een vrijgegeven canoniek
resultaat én de passende presentatiecue kunnen de geometrie tonen. Een duplicaat
laadt geen nieuwe winnaar, cue, loting of geluid. Herstel gebruikt een eindstill.
De native module kan zeven bestandsformaten afspelen. De app adverteert een spel
pas na een afzonderlijk bron-, exporter- en modulegebonden geïntegreerd bewijs.

Elke native receipt bevat `controlProtocolVersion:3`, `resultProtocolVersion:1`,
de SHA-256 van het werkelijk geladen modulebestand en de feitelijke functie- en
movecatalogus. Een oud modulebestand kan geen nieuwe knoppen of spellen vrijgeven
door alleen een nieuwe Node-configuratie te lezen.

## Besloten 720p30-videobron

`Start-Private-Rehearsal.sh` is apart van de oude diagnostische launcher. Hij
controleert buildreceipt, bronbestanden, engine en private GLVND-bibliotheken.
Een nieuwe runtime heeft `ipc/`, `capture/` en `xdg/`, alle mode 0700.
`-VlampiePlatformProof` wordt hierbij niet gebruikt: screenshotreadbacks zijn
uitsluitend diagnostiek en geen bewegende feed.

De capture gebruikt drie asynchrone GPU-readbacks en maximaal één asynchrone
bestandswriter. Hij doet geen netwerk-, audio- of encoderwerk op de game- of
renderthread. Een achterblijvende afnemer veroorzaakt gemelde drops. Uitsluitend
het bestaande programma wordt geleverd: 1280×720 BGRA8/RGBA8, nominaal 30 fps,
zonder geluid. Vóór een geldige native-ACK en na verlopen binding komt geen
uitzendbaar frame beschikbaar.

`frame.json` beschrijft de laatste voltooide `frame-{0,1,2}.bgra` of `.rgba`.
De afnemer controleert metadata vóór én na lezen en laat verouderde frames vallen.
`capturedAt` is UTC Unix-milliseconden bij de GPU-copyopdracht; `writtenAt` is de
UTC-tijd bij de writer. `monotonicSeconds` is apart voor lokale intervallen.
De per-framebinding bevat show-ID, engine-ID, omgeving, producer-generatie,
epoch, werkelijk toegepaste versie, verloop en modulehash. De metadata wordt
met het specifieke GPU-slot meegenomen. `captureId` is een nieuwe UUID per native proces, met een eigen sequence.
Een bronwissel verandert deze identiteit niet. `sequence` en `droppedFrames` maken
werkelijke meting mogelijk. Deze directory is geen publieke HTTP-feed.

3D-programmaprojecties vereisen bovendien `-VlampiePrivateBroadcastV5` én het
serverenvelope `privateBroadcast`: versie, beperkte grant-ID, show-ID, engine-ID,
producer-generatie, modus `private-rehearsal` en verloop. De gewone V5-proef houdt
haar 2D-afscherming. Ook in de besloten proef blijft de bestaande platformmix de
enige audio-eigenaar. Native start nooit TTS, muziek of een gesprek.

## Herhalen

Bouw eerst de ongewijzigde engine met de nieuwe projectkopie via
`Build-PlatformStudio.sh`. Start daarna met de gecontroleerde module en een
nieuwe runtime:

```sh
bash unreal/DuindorpV22/Start-Private-Rehearsal.sh \
  /privé/V22-platform-proef /tmp/vlampie-nieuwe-besloten-proef \
  /tmp/vlampie-loader/deps/usr/lib/x86_64-linux-gnu --private-broadcast
```

`tests/native-protocol-rehearsal.py` gebruikt herkenbare fictieve gezinnen en
uitsluitend private file-IPC. Hij weigert een andere showbinding. Zijn bewijs
vermeldt `officialServerResult:false`: een echte staging-API-repetitie blijft
nodig. `--full-duration` meet de complete echte tijdlijn. Zonder die optie
controleert hij het verborgen begin, pauze, duplicaten en de herstelde eindstill.
Geef `--render-mode nullrhi` of `--render-mode gpu` mee om de gebruikte runtime
expliciet te registreren. Een GPU-runtime alleen bewijst nog geen ontvangen
uitzendbeeld. De exacte laatste V22-frame laat het podium bewust terugzakken;
de verwachte meshzichtbaarheid komt uit de originele sparse geometry-stream,
terwijl de officiële winnaar in het HUD blijft. Een eis dat er op de eindframe
altijd meshes zichtbaar zijn, zou de bestaande V22-tijdlijn onterecht afkeuren.

De bestaande 2D-uitvoer, spelregels, showstanden en privé-audiogrenzen blijven bij
de platformserver. Een bronwissel of camerabeweging start geen nieuwe ronde en
geen tweede audio-outputclient.
