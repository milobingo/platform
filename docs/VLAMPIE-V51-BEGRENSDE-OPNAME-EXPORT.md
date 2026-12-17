# Begrensde invoer voor offline opname-export

Status: bron en bestandsprotocol getest; nog niet aangesloten op de echte M1- of zeven-filmexport. De bestaande exportwachters en hun opslaggrenzen blijven ongewijzigd.

`scripts/vlampie-v51/bounded-recording-prefix.mjs` opent een eigen privéopname alleen-lezen en controleert een expliciete bytegrens en SHA-256 vóór en na een offline bewerking. Alleen toevoegen achter die grens is toegestaan. Herschrijven, inkorten, padvervanging, symlinks, hardlinks en te ruime rechten worden afgewezen. De callback mag zijn tijdelijke uitvoer pas publiceren nadat de helper succesvol terugkeert.

Een geërfde descriptor op fd3 houdt hetzelfde inode vast. FFmpegs [subfile-protocol](https://ffmpeg.org/ffmpeg-protocols.html#subfile) begrenst de invoer tot `0..bytes-1` en behoudt seekmogelijkheden. Er ontstaat geen tweede kopie van de volledige opname en geen netwerklistener. De originele RAW blijft behouden. Deze aanpak vervangt op zichzelf geen vereiste ontvangermeting of filmcontrole.

FFmpeg 7.0.2 is daadwerkelijk lokaal getest met een synthetische bestandsfixture van 100.000 prefixbytes en 20.000 afwijkende suffixbytes: de echte `subfile`-demuxroute via fd3 retourneerde exact de 100.000 prefixbytes met gelijke hash. Daarbij draaide geen video-/audiodecoder of browser. Dit bewijst de bytegrens, geen Plingo- of uitzendkwaliteit. Vijf Node-tests controleren daarnaast daadwerkelijk geërfde descriptors, toegestaan toevoegen, gewijzigde bytes, inkorten, inodevervanging, onveilige bestanden, sluiten na fouten en begrensde tooluitvoer. ESLint slaagt.

Voor een latere versnelde clip kan `-ss` vóór `-i` staan. De [officiële FFmpeg-documentatie](https://ffmpeg.org/ffmpeg.html#Main-options) beschrijft dat input-seek bij transcoderen standaard nauwkeurig naar het gewenste begin decodeert; output-seek decodeert alles tot dat begin. Een echte WebM uit de ontvangende recorder moet deze route nog bevestigen. Behoud daarbij de bestaande codeckeuze, duurcontrole, audiotrackcontrole, tijdlijn en oorspronkelijke framerate. Een snellere export is geen verbeterde liveframerate.

Uitgevoerde broncontrole:

```sh
node --test tests/check-bounded-recording-prefix.mjs
node_modules/.bin/eslint scripts/vlampie-v51/bounded-recording-prefix.mjs tests/check-bounded-recording-prefix.mjs
```
