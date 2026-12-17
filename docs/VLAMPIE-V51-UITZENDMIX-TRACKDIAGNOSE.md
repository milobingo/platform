# R2: daadwerkelijk beëindigde audiotrack en afzonderlijke pacingcorrectie

De eerste R2-programmeclient is op 16 december 2026 omstreeks **16:04:05 UTC** daadwerkelijk gestopt. Dit is een mislukte continuïteitsproef en blijft als zodanig bewaard. Een groeiende WebM of een verbonden LiveKit-room is geen bewijs van voortgaand beeld.

Het eigen `publisher-failure-diagnostic.json` legt als eerste stopreden **`audio-track-ended`** vast. De latere fout in `updateEpoch` ontstond pas nadat de publisher al gestopt was. De laatste gevraagde epoch en de actuele epoch waren gelijk, met dezelfde show en generatie; de fout was dus geen aangetoonde verkeerde epoch. De Node-programmepublisher PID 228293 bleek bij onafhankelijke inspectie daadwerkelijk verdwenen. De losse native, adapter en telemetryprocessen leefden nog. Native programma- en previewmetadata bleven vers. De eigen cgroup-meting registreerde nul OOM- of OOM-kill-events.

De laatste kleine programme-observatie was van 16:04:04.225 UTC: 2D, verbinding actief, geen publishererror, encoder `qualityLimitationReason: none`. De interne RTP-decoder telde 47.763 frames, nul RTP-frame-drops; de afzonderlijke HTML-playbackcounter telde 510 drops. Die tellers hebben verschillende betekenissen. De gerapporteerde momentane encoderwaarde van 29 fps is **geen** bewijs van de vereiste werkelijke volledige 30fps-keten.

De onafhankelijke gezinsontvanger bevestigde later dat beide tracks waren afgemeld, terwijl zijn room verbonden bleef. Dit past bij de echte publisherstop. Het oorspronkelijke audio-/beeldmateriaal en de mislukte soakrapportage blijven bewaard. Het beperkte publieke bewijs met exacte bestands-SHA’s staat in `verification/vlampie-v51/rehearsal/r2-programme-audio-track-exit.json`.

## Wat de bron wel en niet bewijst

De bestaande `OutputPage` bindt de private capture in een React-effect met lege afhankelijkheden (`[]`). Een gewone pause of statere-render ruimt die capture dus niet via een effectdependency op. De capture heeft wel een bestaande 500ms-controle die de gedeelde **clonetracks** stopt zodra een van de vereiste toestemmings-/lease-/audio-/routing-/publicatiefreshnesscontroles vervalt. De publisher beëindigt vervolgens terecht zijn WHIP-programma wanneer die audiotrack eindigt.

De historische capture registreerde niet **welke** van die controles als eerste verviel. Een specifieke ontbrekende heartbeat, stale-publicatie, contextsluiting of bewuste machtigingsintrekking is daarom niet achteraf bewezen. Er is geen permissiecheck verwijderd en geen automatisch opnieuw koppelen toegevoegd om deze onzekerheid te verhullen.

Voor de volgende app-/helperversie bewaart `privateProgrammeGuardDiagnostic` uitsluitend een beperkte reden, booleans, tijden en show-/generatie-/outputidentiteit. Alle bestaande vereisten blijven verplicht. Bij het eerste stoppen worden reden en guardstand bewaard **vóór** het stoppen van de clonetracks. Later leaseherstel of een gewone `capture.release()` kan de oorspronkelijke reden niet overschrijven. De private publisher selecteert deze velden opnieuw, voegt alleen de zichtbaarheid van het bestaande activatiepaneel toe en bewaart de diagnose vóór zijn eigen opruiming. Namen, volledige snapshots, URLs, credentials en willekeurige extra velden worden niet overgenomen.

De bestaande capturetests zijn uitgebreid: 19 lokale tests geslaagd, inclusief alle 16 guardredenen, ingetrokken toestemming, stale-publicatie, renderlease, exact behouden eerste stopreden en sanitizing. De tests met media-doubles zijn geen nieuwe uitzendproef. Een nieuwe onafhankelijke uurmeting na de gewone gecontroleerde herstelroute moet de feitelijke continuïteit aantonen.

## Afzonderlijke R2-pacingcorrectie

De oude private programmebundel liet alleen de eerste Plingo- en R1-show de nativevideo direct bij ieder werkelijk gedecodeerd nieuw frame presenteren. De afzonderlijke R2-UUID ontbrak in die expliciete lijst. De werkelijke oude R2-observatie bevestigt daarom `nativePacing: independent-30hz`.

De broncorrectie voegt uitsluitend de expliciete R2-show toe. De bestaande geïsoleerde Chromium-test draait nu voor alle drie de betreffende fixtures: **3 geslaagd**. Ieder nieuw gedecodeerd JPEG-frame wordt precies eenmaal aangeboden; de losse timer dupliceert geen stilstaand nativeframe en de bestaande expirycontrole blijft werken. Andere shows en de uitsluitend 2D-belproef behouden hun bestaande gedrag. De oude Podbundel en de oude ontvangen bestanden zijn niet vervangen.

Dit corrigeert de selectie van de eerder gebouwde pacingfunctie. De daadwerkelijke nieuwe WebRTC-/HLS-beeldsnelheid, audio en continuïteit moeten opnieuw worden gemeten. Er wordt geen 30fps-winst uit de lokale test of uit bestandmetadata afgeleid.
